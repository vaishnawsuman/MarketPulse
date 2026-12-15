'use strict';

const AppError = require('../../errors/app-error');
const { parseId } = require('../business/http');

const MAX_ACTIVITIES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 5;
const COMMON_DOMAIN_SUFFIXES = '(?:com|org|net|edu|gov|mil|int|biz|info|name|pro|aero|coop|museum|travel|jobs|mobi|asia|cat|tel|xxx|xyz|online|site|tech|cloud|app|dev|ai|io|co|me|tv|us|uk|ca|au|nz|in|de|fr|es|it|nl|se|no|dk|fi|ch|jp|cn|sg|br|mx)';
const BARE_DOMAIN_PATTERN = new RegExp(`\\b(?:[a-z\\d](?:[a-z\\d-]{0,61}[a-z\\d])?\\.)+${COMMON_DOMAIN_SUFFIXES}\\b(?::\\d{1,5})?(?:/[^\\s]*)?`, 'giu');

function redactSummary(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gu, '[email removed]')
    .replace(/https?:\/\/\S+|\bwww\.\S+/giu, '[URL removed]')
    .replace(BARE_DOMAIN_PATTERN, '[URL removed]')
    .replace(/\+?\d[\d\s().-]{7,}\d/gu, '[phone removed]')
    .slice(0, 240);
}

function buildContext(account, activities) {
  return {
    account: {
      name: String(account.name || '').slice(0, 200),
      industry: String(account.industry || '').slice(0, 120),
      size: String(account.size || '').slice(0, 80),
      status: String(account.status || '').slice(0, 20),
    },
    activities: activities.slice(0, MAX_ACTIVITIES).map((event) => ({
      eventType: String(event.eventType || '').slice(0, 40),
      occurredAt: event.occurredAt instanceof Date ? event.occurredAt.toISOString() : new Date(event.occurredAt).toISOString(),
      summary: redactSummary(event.summary),
    })),
  };
}

function createRateLimiter({ now = Date.now, maxRequests = MAX_REQUESTS, windowMs = WINDOW_MS } = {}) {
  const buckets = new Map();
  return {
    consume(userId) {
      const time = now();
      for (const [key, bucket] of buckets) if (bucket.expiresAt <= time) buckets.delete(key);
      const key = String(userId);
      const bucket = buckets.get(key);
      if (!bucket || bucket.expiresAt <= time) {
        buckets.set(key, { count: 1, expiresAt: time + windowMs });
        return;
      }
      if (bucket.count >= maxRequests) throw new AppError('Too many AI brief requests. Try again later.', { statusCode: 429, code: 'AI_RATE_LIMITED' });
      bucket.count += 1;
    },
  };
}

function createAccountBriefService({ Account, Contact, ActivityEvent, provider, enabled, rateLimiter = createRateLimiter() }) {
  return {
    async generate(accountValue, userId) {
      if (!enabled || !provider) throw new AppError('AI account briefs are not enabled on this server.', { statusCode: 503, code: 'AI_NOT_ENABLED' });
      const accountId = parseId(accountValue, 'accountId');
      rateLimiter.consume(userId);
      const account = await Account.findOne({ _id: accountId, archivedAt: null }).select('name industry size status').lean();
      if (!account) throw new AppError('Active Account was not found.', { statusCode: 404, code: 'RECORD_NOT_FOUND' });
      const contactIds = await Contact.find({ accountId, archivedAt: null }).select('_id').lean();
      const ids = contactIds.map((contact) => contact._id);
      const criteria = [{ accountId }];
      if (ids.length) criteria.push({ contactId: { $in: ids } });
      const activities = await ActivityEvent.find({ $or: criteria })
        .select('eventType occurredAt summary')
        .sort({ occurredAt: -1, _id: -1 }).limit(MAX_ACTIVITIES).lean();
      const result = await provider.generateBrief(buildContext(account, activities));
      return { ...result, generatedAt: new Date().toISOString(), disclaimer: 'AI-generated suggestions; verify all statements against CRM records.' };
    },
  };
}

module.exports = { createAccountBriefService, createRateLimiter, buildContext, redactSummary, MAX_ACTIVITIES };
