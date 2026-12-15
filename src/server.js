'use strict';

const http = require('node:http');
const { loadConfig } = require('./config');
const { connectDatabase, disconnectDatabase } = require('./database/connect');
const { createApp } = require('./app');
const logger = require('./utils/logger');
const { createAuthRuntime } = require('./modules/auth');

async function startServer() {
  const config = loadConfig();
  await connectDatabase(config.mongoUri);
  const auth = await createAuthRuntime(config);
  const app = createApp({
    jsonBodyLimit: config.jsonBodyLimit,
    trustProxyHops: config.trustProxyHops,
    auth,
    aiConfig: config,
    serveFrontend: config.nodeEnv === 'production',
  });
  const server = http.createServer(app);
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  logger.info('server_started', { port: config.port, environment: config.nodeEnv });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('shutdown_started', { signal });
    const forceExit = setTimeout(() => {
      logger.error('shutdown_timeout', { timeoutMs: config.shutdownTimeoutMs });
      process.exit(1);
    }, config.shutdownTimeoutMs);
    forceExit.unref();
    server.close(async (error) => {
      try {
        await auth.store.close();
        await disconnectDatabase();
        if (error) throw error;
        clearTimeout(forceExit);
        logger.info('shutdown_complete');
        process.exitCode = 0;
      } catch (shutdownError) {
        logger.error('shutdown_failed', { errorMessage: shutdownError.message });
        process.exitCode = 1;
      }
    });
  }
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  return { app, server, shutdown };
}

if (require.main === module) {
  startServer().catch((error) => {
    logger.error('startup_failed', { errorName: error.name });
    disconnectDatabase().catch(() => {}).finally(() => { process.exitCode = 1; });
  });
}

module.exports = { startServer };
