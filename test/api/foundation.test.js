'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../../src/app');
const { loadConfig, parsePort } = require('../../src/config');
const { normalizeError } = require('../../src/middleware/error-handler');

test('requires database configuration and validates the listen port', () => {
  assert.throws(() => loadConfig({}), /MONGODB_URI must be set/);
  const base = { MONGODB_URI: 'mongodb://localhost/db', SESSION_SECRET: 'a'.repeat(48) };
  assert.throws(() => loadConfig({ ...base, PORT: '70000' }), /PORT must be/);
  assert.equal(parsePort(undefined), 3000);
  assert.equal(loadConfig({ ...base, PORT: '4000' }).port, 4000);
});

test('maps parser and persistence errors to safe API errors', () => {
  assert.equal(normalizeError({ type: 'entity.parse.failed' }).statusCode, 400);
  assert.equal(normalizeError({ type: 'entity.too.large' }).statusCode, 413);
  assert.equal(normalizeError({ name: 'ValidationError' }).code, 'VALIDATION_ERROR');
  assert.equal(normalizeError({ code: 11000 }).statusCode, 409);
  const unknown = normalizeError(new Error('mongodb://user:secret@host/database'));
  assert.equal(unknown.statusCode, 500);
  assert.equal(unknown.message, 'An unexpected error occurred.');
  assert.equal(JSON.stringify(unknown).includes('secret'), false);
});

test('serves liveness/readiness and returns stable not-found and malformed JSON responses', async (t) => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const live = await fetch(`${baseUrl}/api/v1/health/live`);
  assert.equal(live.status, 200);
  assert.equal((await live.json()).data.status, 'ok');
  assert.ok(live.headers.get('x-request-id'));
  assert.ok(live.headers.get('x-content-type-options'));
  assert.equal(live.headers.get('x-powered-by'), null);

  const ready = await fetch(`${baseUrl}/api/v1/health/ready`);
  assert.equal(ready.status, 503);
  assert.equal((await ready.json()).data.checks.database, 'disconnected');

  const missing = await fetch(`${baseUrl}/api/v1/does-not-exist`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, 'ROUTE_NOT_FOUND');

  const malformed = await fetch(`${baseUrl}/api/v1/health/live`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, 'INVALID_JSON');
});
