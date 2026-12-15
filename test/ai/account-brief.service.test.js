'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildContext, createAccountBriefService, createRateLimiter } = require('../../src/modules/ai/account-brief.service');

const account = { name: 'Northstar', industry: 'Technology', size: '51-200', status: 'prospect', description: 'secret description', ownerUserId: 'user-secret', website: 'https://private.test' };

test('allowlist bounds activities and redacts email, phone and URL from summary text', () => {
  const context = buildContext(account, [{ eventType: 'call', occurredAt: new Date('2026-01-01T00:00:00Z'), summary: 'Talked to alex@example.com at +1 (415) 555-0134 https://private.test' }]);
  assert.deepEqual(Object.keys(context.account), ['name', 'industry', 'size', 'status']);
  assert.deepEqual(Object.keys(context.activities[0]), ['eventType', 'occurredAt', 'summary']);
  assert.doesNotMatch(JSON.stringify(context), /alex@example\.com|415|private\.test/);
  assert.equal(buildContext(account, Array.from({ length: 10 }, (_, index) => ({ eventType: 'note', occurredAt: new Date(index), summary: 'x'.repeat(500) }))).activities.length, 8);
  assert.equal(buildContext(account, []).account.name, 'Northstar');
});

test('redacts email and phone values that cross the summary truncation boundary', () => {
  const emailAtBoundary = `${'x'.repeat(235)}alex@example.com`;
  const phoneAtBoundary = `${'x'.repeat(235)}+1 (415) 555-0134`;
  const context = buildContext(account, [
    { eventType: 'note', occurredAt: new Date('2026-01-01T00:00:00Z'), summary: emailAtBoundary },
    { eventType: 'call', occurredAt: new Date('2026-01-02T00:00:00Z'), summary: phoneAtBoundary },
  ]);

  assert.ok(context.activities[0].summary.length <= 240);
  assert.ok(context.activities[1].summary.length <= 240);
  assert.doesNotMatch(context.activities[0].summary, /alex@example\.com/);
  assert.doesNotMatch(context.activities[0].summary, /alex@/);
  assert.doesNotMatch(context.activities[1].summary, /415|555-0134/);
  assert.doesNotMatch(context.activities[1].summary, /\+1\s*\(4/);
});

test('redacts bare domains, domain paths, HTTP and HTTPS URLs, and www domains', () => {
  const summary = 'internal.example.com docs.example.org/path/a https://secure.example.net/x http://legacy.example.io www.example.co/help';
  const redacted = buildContext(account, [{ eventType: 'note', occurredAt: new Date('2026-01-01T00:00:00Z'), summary }]).activities[0].summary;

  assert.doesNotMatch(redacted, /internal\.example\.com|docs\.example\.org|secure\.example\.net|legacy\.example\.io|www\.example\.co/);
  assert.equal((redacted.match(/\[URL removed\]/gu) || []).length, 5);
});

test('redacts bare domains that begin at the summary truncation boundary', () => {
  const summary = `${'x'.repeat(235)}internal.example.com/path`;
  const redacted = buildContext(account, [{ eventType: 'note', occurredAt: new Date('2026-01-01T00:00:00Z'), summary }]).activities[0].summary;

  assert.ok(redacted.length <= 240);
  assert.doesNotMatch(redacted, /internal\.example\.com|internal\./);
});

test('does not redact ordinary dotted text or unrelated identifiers as domains', () => {
  const summary = 'Discuss e.g. the draft.final and release.v2 notes; neither is a host name.';
  const redacted = buildContext(account, [{ eventType: 'note', occurredAt: new Date('2026-01-01T00:00:00Z'), summary }]).activities[0].summary;

  assert.equal(redacted, summary);
});

test('brief service excludes archived accounts and sends only the bounded context to provider', async () => {
  const query = (value) => ({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => value }) }) }) });
  const seen = [];
  const service = createAccountBriefService({
    enabled: true,
    Account: { findOne: (filter) => { assert.deepEqual(filter, { _id: '0123456789abcdef01234567', archivedAt: null }); return { select: () => ({ lean: async () => account }) }; } },
    Contact: { find: () => ({ select: () => ({ lean: async () => [{ _id: 'contact-1' }] }) }) },
    ActivityEvent: { find: (filter) => { assert.deepEqual(filter, { $or: [{ accountId: '0123456789abcdef01234567' }, { contactId: { $in: ['contact-1'] } }] }); return query([{ eventType: 'note', occurredAt: new Date('2026-01-01'), summary: 'Follow-up' }]); } },
    provider: { generateBrief: async (context) => { seen.push(context); return { summary: 'Summary', evidence: [], suggestions: [] }; } },
    rateLimiter: { consume() {} },
  });
  const result = await service.generate('0123456789abcdef01234567', 'user-1');
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], { account: { name: 'Northstar', industry: 'Technology', size: '51-200', status: 'prospect' }, activities: [{ eventType: 'note', occurredAt: '2026-01-01T00:00:00.000Z', summary: 'Follow-up' }] });
  assert.match(result.disclaimer, /AI-generated/);

  const missing = createAccountBriefService({ enabled: true,
    Account: { findOne: () => ({ select: () => ({ lean: async () => null }) }) }, Contact: {}, ActivityEvent: {}, provider: { generateBrief() { throw new Error('should not run'); } }, rateLimiter: { consume() {} },
  });
  await assert.rejects(missing.generate('0123456789abcdef01234567', 'user-1'), { statusCode: 404 });
});

test('per-user rate limit allows five requests per window and resets after expiry', () => {
  let time = 100;
  const limiter = createRateLimiter({ now: () => time, windowMs: 50 });
  for (let i = 0; i < 5; i += 1) limiter.consume('user-1');
  assert.throws(() => limiter.consume('user-1'), { statusCode: 429 });
  limiter.consume('user-2');
  time += 51;
  limiter.consume('user-1');
});
