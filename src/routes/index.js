'use strict';

const express = require('express');
const healthRoutes = require('../modules/health/health.routes');
const { createAccountsRouter } = require('../modules/accounts/accounts.routes');
const { createContactsRouter } = require('../modules/contacts/contacts.routes');
const { createTasksRouter } = require('../modules/tasks/tasks.routes');
const { createActivityRouter, createAccountActivityRouter, createContactActivityRouter } = require('../modules/activity/activity.routes');
const { createUsersRouter } = require('../modules/users/users.routes');
const { createOverviewRouter } = require('../modules/overview/overview.routes');
const { createSearchRouter } = require('../modules/search/search.routes');
const { createAiRouter } = require('../modules/ai/ai.routes');

function createApiRouter({ auth, aiConfig } = {}) {
  const router = express.Router();
  router.use('/health', healthRoutes);
  const authMiddleware = auth?.middleware;
  const sessionMiddleware = auth?.sessionMiddleware;
  if (sessionMiddleware && authMiddleware?.requireAuthenticated && authMiddleware?.requireTrustedOrigin && authMiddleware?.requireCsrfToken) {
    router.use('/accounts/:id/activity', sessionMiddleware, createAccountActivityRouter(authMiddleware));
    router.use('/contacts/:id/activity', sessionMiddleware, createContactActivityRouter(authMiddleware));
    router.use('/accounts', sessionMiddleware, createAccountsRouter(authMiddleware));
    router.use('/contacts', sessionMiddleware, createContactsRouter(authMiddleware));
    router.use('/tasks', sessionMiddleware, createTasksRouter(authMiddleware));
    router.use('/activity', sessionMiddleware, createActivityRouter(authMiddleware));
    router.use('/users', sessionMiddleware, createUsersRouter(authMiddleware));
    router.use('/overview', sessionMiddleware, createOverviewRouter(authMiddleware));
    router.use('/search', sessionMiddleware, createSearchRouter(authMiddleware));
    router.use('/ai', sessionMiddleware, createAiRouter(authMiddleware, aiConfig));
  }
  return router;
}

module.exports = createApiRouter;
