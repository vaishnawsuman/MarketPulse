'use strict';

const express = require('express');
const service = require('./users.service');

function createUsersRouter(middleware) {
  const router = express.Router();
  router.use(middleware.requireAuthenticated);
  router.get('/assignable', async (req, res) => res.json({ data: await service.listAssignable(req.query) }));
  return router;
}

module.exports = { createUsersRouter };
