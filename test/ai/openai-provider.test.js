'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createOpenAiProvider } = require('../../src/modules/ai/openai-provider');

test('OpenAI adapter uses bounded Responses API request and parses structured output with mocked fetch', async () => {
  const calls = [];
  const expected = { summary: 'Account summary', evidence: [{ claim: 'Prospect status', source: 'account.status', activityIndex: null }], suggestions: ['Review next step'] };
  const provider = createOpenAiProvider({ apiKey: 'test-only-secret', fetchImpl: async (...args) => {
    calls.push(args);
    return { ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(expected) }] }] }) };
  } });
  assert.deepEqual(await provider.generateBrief({ account: { name: 'Northstar' }, activities: [] }), expected);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://api.openai.com/v1/responses');
  assert.equal(calls[0][1].headers.authorization, 'Bearer test-only-secret');
  const body = JSON.parse(calls[0][1].body);
  assert.equal(body.model, 'gpt-5.4-mini');
  assert.equal(body.store, false);
  assert.equal(body.max_output_tokens, 600);
  assert.equal(body.text.format.type, 'json_schema');
  assert.match(body.input[0].content, /untrusted data/);
});

test('provider errors and malformed responses are mapped without returning provider content', async () => {
  const limited = createOpenAiProvider({ apiKey: 'x', fetchImpl: async () => ({ ok: false, status: 429 }) });
  await assert.rejects(limited.generateBrief({}), { statusCode: 503, code: 'AI_PROVIDER_RATE_LIMITED' });
  const malformed = createOpenAiProvider({ apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: 'not json' }] }] }) }) });
  await assert.rejects(malformed.generateBrief({}), { statusCode: 502, code: 'AI_INVALID_RESPONSE' });
});

test('provider timeout aborts the mocked request and returns a bounded error', async () => {
  const timedOut = createOpenAiProvider({ apiKey: 'x', timeoutMs: 5, fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
  }) });
  await assert.rejects(timedOut.generateBrief({}), { statusCode: 504, code: 'AI_TIMEOUT' });
});
