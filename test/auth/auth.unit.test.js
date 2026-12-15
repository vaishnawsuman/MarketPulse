'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../../src/config');
const { hashPassword, verifyPassword, validatePassword, PASSWORD_MIN_LENGTH } = require('../../src/modules/auth/password.service');
const { MongoLoginRateLimiter, WINDOW_MS } = require('../../src/modules/auth/rate-limiter');
const { provisionUser } = require('../../src/modules/auth/provision.service');
const { publicUser } = require('../../src/modules/auth/auth.service');

function atomicMemoryCollection() {
  const rows = new Map();
  return {
    rows,
    async findOneAndUpdate(filter, update, options) {
      let row = rows.get(filter._id);
      if (!row && !options.upsert) return null;
      if (!row) row = { _id: filter._id, ...update.$setOnInsert };
      row.count = (row.count || 0) + update.$inc.count;
      rows.set(row._id, row);
      return { ...row };
    },
    async updateOne(filter, update) {
      const row = rows.get(filter._id);
      if (row && row.count > filter.count.$gt) row.count += update.$inc.count;
    },
  };
}

test('requires strong session configuration and validates the trusted origin', () => {
  const base = { MONGODB_URI: 'mongodb://localhost/marketpulse', SESSION_SECRET: 's'.repeat(48) };
  assert.throws(() => loadConfig({ ...base, NODE_ENV: 'production' }), /APP_ORIGIN/);
  assert.throws(() => loadConfig({ ...base, SESSION_SECRET: 'short' }), /SESSION_SECRET/);
  assert.throws(() => loadConfig({ ...base, APP_ORIGIN: 'https://example.com/path' }), /only the scheme/);
  assert.equal(loadConfig({ ...base, APP_ORIGIN: 'http://localhost:5173' }).appOrigin, 'http://localhost:5173');
});

test('hashes passwords with Argon2id and verifies only the original password', async () => {
  const password = 'correct horse battery staple';
  const hash = await hashPassword(password);
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await verifyPassword(hash, password), true);
  assert.equal(await verifyPassword(hash, 'incorrect passphrase'), false);
  assert.equal(hash.includes(password), false);
  assert.throws(() => validatePassword('short'), /between/);
  assert.equal(PASSWORD_MIN_LENGTH, 15);
});

test('atomic Mongo-style counter model cannot admit more than the configured concurrent pair limit', async () => {
  const now = 1_900_000_000_000;
  const collection = atomicMemoryCollection();
  const limiter = new MongoLoginRateLimiter(collection, 'secret-for-tests', () => now);
  const results = await Promise.all(Array.from({ length: 40 }, () => limiter.reserve('person@example.com', '192.0.2.5')));
  assert.equal(results.filter(result => result.allowed).length, 5);
  assert.equal([...collection.rows.values()].find(row => row._id.startsWith(`${Math.floor(now / WINDOW_MS)}:`)).count, 40);
  assert.ok([...collection.rows.values()].every(row => row.expiresAt instanceof Date));
});

test('a successful reservation is released so only failed sign-ins consume the attempt budget', async () => {
  const collection = atomicMemoryCollection();
  const limiter = new MongoLoginRateLimiter(collection, 'secret-for-tests', () => 1_900_000_000_000);
  const success = await limiter.reserve('person@example.com', '192.0.2.7');
  await limiter.releaseSuccessfulAttempt(success.reservations);
  const attempts = await Promise.all(Array.from({ length: 5 }, () => limiter.reserve('person@example.com', '192.0.2.7')));
  assert.ok(attempts.every(result => result.allowed));
});

test('provisioning normalizes email, hashes credentials, and refuses an existing account before hashing', async () => {
  const users = new Map();
  let createCalls = 0;
  const User = {
    async exists({ email }) { return users.has(email); },
    async create(value) {
      createCalls += 1;
      users.set(value.email, value);
      return value;
    },
  };
  const first = await provisionUser(User, {
    name: 'Ada Lovelace', email: ' ADA@EXAMPLE.COM ', role: 'operator-label', password: 'an extra long passphrase',
  });
  assert.equal(first.email, 'ada@example.com');
  assert.match(first.passwordHash, /^\$argon2id\$/);
  assert.equal(first.passwordHash.includes('an extra long passphrase'), false);
  assert.equal(first.role, 'operator-label');
  await assert.rejects(provisionUser(User, {
    name: 'Replacement', email: 'ada@example.com', role: 'other', password: 'another long passphrase',
  }), /already exists/);
  assert.equal(createCalls, 1);
});

test('public user response never includes role, password hash, or authentication version', () => {
  const response = publicUser({ _id: 'u1', name: 'Ada', email: 'ada@example.com', role: 'operator', passwordHash: 'hash', authVersion: 4 });
  assert.deepEqual(response, { id: 'u1', name: 'Ada', email: 'ada@example.com' });
});
