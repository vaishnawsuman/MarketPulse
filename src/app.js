'use strict';

const express = require('express');
const helmet = require('helmet');
const path = require('node:path');
const createApiRouter = require('./routes');
const requestContext = require('./middleware/request-context');
const notFound = require('./middleware/not-found');
const errorHandler = require('./middleware/error-handler');

const DEFAULT_FRONTEND_DIST_DIR = path.resolve(__dirname, '..', 'dist');

function createApp({
  jsonBodyLimit = '32kb',
  trustProxyHops = 0,
  auth,
  aiConfig,
  serveFrontend = false,
  frontendDistDir = DEFAULT_FRONTEND_DIST_DIR,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);
  app.use(helmet());
  app.use(requestContext);
  app.use(express.json({ limit: jsonBodyLimit, strict: true }));
  if (auth) {
    app.use('/api/v1/auth', auth.sessionMiddleware, auth.router);
  }
  app.use('/api/v1', createApiRouter({ auth, aiConfig }));
  app.use('/api', notFound);
  if (serveFrontend) {
    app.use(express.static(frontendDistDir, {
      dotfiles: 'ignore',
      fallthrough: true,
      index: false,
    }));
    app.get(/^(?!\/api(?:\/|$)).*/, (req, res, next) => {
      if (!req.accepts('html')) return next();
      return res.sendFile(path.join(frontendDistDir, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
