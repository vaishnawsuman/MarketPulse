'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createAiRouter } = require('../../src/modules/ai/ai.routes');

test('AI route requires auth, trusted origin, CSRF and explicit per-generation consent', async (t) => {
  const seen = [];
  const middleware = {
    requireAuthenticated(req, res, next) { if (req.get('x-test-user') !== 'yes') return res.status(401).end(); req.authUser = { _id: 'user-1' }; next(); },
    requireTrustedOrigin(req, res, next) { if (req.get('origin') !== 'http://localhost') return res.status(403).end(); next(); },
    requireCsrfToken(req, res, next) { if (req.get('x-csrf-token') !== 'valid') return res.status(403).end(); next(); },
  };
  const app = express(); app.use(express.json());
  app.use('/api/v1/ai', createAiRouter(middleware, {}, { service: { generate: async (...args) => { seen.push(args); return { summary: 'Generated' }; } } }));
  app.use((error, _req, res, _next) => res.status(error.statusCode || 500).json({ error: { code: error.code } }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const url = `http://127.0.0.1:${server.address().port}/api/v1/ai/accounts/0123456789abcdef01234567/brief`;
  assert.equal((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ consent: true }) })).status, 401);
  const headers = { 'content-type': 'application/json', 'x-test-user': 'yes', origin: 'http://localhost', 'x-csrf-token': 'valid' };
  const noConsent = await fetch(url, { method: 'POST', headers, body: JSON.stringify({}) });
  assert.equal(noConsent.status, 400);
  assert.equal(seen.length, 0);
  const generated = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ consent: true }) });
  assert.equal(generated.status, 200);
  assert.deepEqual(await generated.json(), { data: { summary: 'Generated' } });
  assert.deepEqual(seen, [['0123456789abcdef01234567', 'user-1']]);
});

test('AI status is authenticated and never exposes provider secrets', async (t) => {
  const app = express();
  const middleware = {
    requireAuthenticated(_req, _res, next) { next(); },
    requireTrustedOrigin(_req, _res, next) { next(); },
    requireCsrfToken(_req, _res, next) { next(); },
  };
  app.use('/api/v1/ai', createAiRouter(middleware, { aiProviderRequestsEnabled: false, openAiApiKey: 'secret' }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/ai/status`);
  assert.deepEqual(await response.json(), { data: { available: false } });
});
