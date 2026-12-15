'use strict';

const session = require('express-session');
const MongoStore = require('connect-mongo').default;
const mongoose = require('mongoose');
const User = require('../../database/models/user.model');
const AuthRateLimit = require('./auth-rate-limit.model');
const { createDummyHash } = require('./password.service');
const { MongoLoginRateLimiter } = require('./rate-limiter');
const { AuthService } = require('./auth.service');
const { createAuthMiddleware } = require('./auth.middleware');
const { createAuthRouter } = require('./auth.routes');
const logger = require('../../utils/logger');

const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

async function createAuthRuntime(config) {
  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    collectionName: 'sessions',
    ttl: Math.floor(SESSION_MAX_AGE_MS / 1000),
    autoRemove: 'native',
  });
  store.on('error', (error) => {
    logger.error('auth_session_store_error', { errorName: error?.name || 'Error' });
  });
  await new Promise((resolve, reject) => store.get('__marketpulse_startup_check__', (error) => error ? reject(error) : resolve()));
  await AuthRateLimit.init();

  const cookieSecure = config.nodeEnv === 'production';
  const cookieName = cookieSecure ? '__Host-marketpulse.sid' : 'marketpulse.sid';
  const sessionMiddleware = session({
    name: cookieName,
    secret: config.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    cookie: {
      httpOnly: true,
      secure: cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_MS,
    },
  });

  const dummyHash = await createDummyHash();
  const rateLimiter = new MongoLoginRateLimiter(AuthRateLimit.collection, config.sessionSecret);
  const authService = new AuthService({ User, dummyHash, rateLimiter });
  const middleware = createAuthMiddleware({ User, appOrigin: config.appOrigin, cookieName, cookieSecure, rateLimiter });
  const router = createAuthRouter({ authService, middleware });

  return { sessionMiddleware, router, middleware, authService, store, cookieName, cookieSecure };
}

module.exports = { createAuthRuntime, SESSION_MAX_AGE_MS };
