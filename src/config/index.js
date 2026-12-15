'use strict';

function parsePort(value) {
  const port = Number(value ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return port;
}

function parseTrustProxyHops(value) {
  if (value == null || value === '') return 0;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 10.');
  }
  return hops;
}

function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  const mongoUri = env.MONGODB_URI?.trim();
  if (!mongoUri) throw new Error('MONGODB_URI must be set before starting the API.');
  const sessionSecret = env.SESSION_SECRET;
  if (typeof sessionSecret !== 'string' || Buffer.byteLength(sessionSecret, 'utf8') < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 bytes.');
  }
  const appOrigin = env.APP_ORIGIN || (nodeEnv === 'production' ? '' : 'http://localhost:5173');
  const aiRequestTimeoutMs = env.AI_REQUEST_TIMEOUT_MS === undefined ? 15000 : Number(env.AI_REQUEST_TIMEOUT_MS);
  if (!Number.isInteger(aiRequestTimeoutMs) || aiRequestTimeoutMs < 1000 || aiRequestTimeoutMs > 30000) {
    throw new Error('AI_REQUEST_TIMEOUT_MS must be an integer between 1000 and 30000.');
  }
  const aiProviderRequestsEnabled = env.AI_PROVIDER_REQUESTS_ENABLED === 'true';
  if (env.AI_PROVIDER_REQUESTS_ENABLED !== undefined && !['true', 'false'].includes(env.AI_PROVIDER_REQUESTS_ENABLED)) {
    throw new Error('AI_PROVIDER_REQUESTS_ENABLED must be true or false.');
  }
  const openAiModel = env.OPENAI_MODEL?.trim() || 'gpt-5.4-mini';
  if (openAiModel.length > 100) throw new Error('OPENAI_MODEL must be 100 characters or fewer.');
  let parsedOrigin;
  try {
    parsedOrigin = new URL(appOrigin);
  } catch {
    throw new Error('APP_ORIGIN must be a valid origin URL.');
  }
  if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== appOrigin) {
    throw new Error('APP_ORIGIN must contain only the scheme, host, and optional port.');
  }
  if (nodeEnv === 'production' && parsedOrigin.protocol !== 'https:') {
    throw new Error('APP_ORIGIN must use HTTPS in production.');
  }
  return Object.freeze({
    nodeEnv,
    port: parsePort(env.PORT),
    mongoUri,
    sessionSecret,
    appOrigin,
    trustProxyHops: parseTrustProxyHops(env.TRUST_PROXY_HOPS),
    jsonBodyLimit: env.JSON_BODY_LIMIT || '32kb',
    shutdownTimeoutMs: 10000,
    openAiApiKey: env.OPENAI_API_KEY?.trim() || '',
    openAiModel,
    aiRequestTimeoutMs,
    aiProviderRequestsEnabled,
  });
}

module.exports = { loadConfig, parsePort, parseTrustProxyHops };
