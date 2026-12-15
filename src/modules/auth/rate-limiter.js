'use strict';

const { createHmac } = require('node:crypto');

const WINDOW_MS = 15 * 60 * 1000;
const PAIR_LIMIT = 5;
const IP_LIMIT = 50;
const CSRF_LIMIT = 100;

class MongoLoginRateLimiter {
  constructor(collection, keySecret, now = Date.now) {
    this.collection = collection;
    this.keySecret = keySecret;
    this.now = now;
  }

  async increment(scope, identity, bucket) {
    const digest = createHmac('sha256', this.keySecret).update(`${scope}:${identity}`).digest('hex');
    const id = `${bucket}:${digest}`;
    const now = this.now();
    const expiresAt = new Date((bucket + 2) * WINDOW_MS);
    let row;
    try {
      row = await this.collection.findOneAndUpdate(
        { _id: id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: 'after', includeResultMetadata: false },
      );
    } catch (error) {
      // Two first requests can race to upsert the same deterministic key.
      // After the unique _id collision, the increment itself remains atomic.
      if (error?.code !== 11000) throw error;
      row = await this.collection.findOneAndUpdate(
        { _id: id },
        { $inc: { count: 1 } },
        { returnDocument: 'after', includeResultMetadata: false },
      );
      if (!row) {
        row = await this.collection.findOneAndUpdate(
          { _id: id },
          { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
          { upsert: true, returnDocument: 'after', includeResultMetadata: false },
        );
      }
    }
    const limit = scope === 'pair' ? PAIR_LIMIT : scope === 'csrf' ? CSRF_LIMIT : IP_LIMIT;
    return { id, allowed: row.count <= limit, retryAfterSeconds: Math.max(1, Math.ceil(((bucket + 1) * WINDOW_MS - now) / 1000)) };
  }

  async reserve(email, ip) {
    const now = this.now();
    const bucket = Math.floor(now / WINDOW_MS);
    const [pair, address] = await Promise.all([
      this.increment('pair', `${email}\u0000${ip}`, bucket),
      this.increment('ip', ip, bucket),
    ]);
    return {
      allowed: pair.allowed && address.allowed,
      retryAfterSeconds: Math.max(pair.retryAfterSeconds, address.retryAfterSeconds),
      reservations: [pair.id, address.id],
    };
  }

  async reserveCsrf(ip) {
    const bucket = Math.floor(this.now() / WINDOW_MS);
    return this.increment('csrf', ip, bucket);
  }

  async releaseSuccessfulAttempt(reservations) {
    await Promise.all(reservations.map(id => this.collection.updateOne({ _id: id, count: { $gt: 0 } }, { $inc: { count: -1 } })));
  }
}

module.exports = { MongoLoginRateLimiter, WINDOW_MS, PAIR_LIMIT, IP_LIMIT, CSRF_LIMIT };
