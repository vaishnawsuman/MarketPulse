'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../../src/config');

const base = { MONGODB_URI: 'mongodb://localhost/marketpulse', SESSION_SECRET: 's'.repeat(48) };

test('AI configuration is optional and provider requests remain disabled by default', () => {
  const config = loadConfig(base);
  assert.equal(config.openAiApiKey, '');
  assert.equal(config.openAiModel, 'gpt-5.4-mini');
  assert.equal(config.aiRequestTimeoutMs, 15000);
  assert.equal(config.aiProviderRequestsEnabled, false);
});

test('AI timeout and provider request flag are strictly validated', () => {
  assert.throws(() => loadConfig({ ...base, AI_REQUEST_TIMEOUT_MS: '10' }), /AI_REQUEST_TIMEOUT_MS/);
  assert.throws(() => loadConfig({ ...base, AI_PROVIDER_REQUESTS_ENABLED: 'yes' }), /AI_PROVIDER_REQUESTS_ENABLED/);
  const configured = loadConfig({ ...base, OPENAI_API_KEY: ' server-secret ', AI_PROVIDER_REQUESTS_ENABLED: 'false' });
  assert.equal(configured.openAiApiKey, 'server-secret');
  assert.equal(configured.aiProviderRequestsEnabled, false);
});
