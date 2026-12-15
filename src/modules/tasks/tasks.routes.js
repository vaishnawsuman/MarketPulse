'use strict';

const express = require('express');
const service = require('./tasks.service');

function createTasksRouter(middleware) {
  const router = express.Router();
  router.use(middleware.requireAuthenticated);
  router.get('/', async (req, res) => res.json({ data: await service.list(req.query) }));
  router.post('/', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res) => res.status(201).json({ data: await service.create(req.body, req.authUser._id) }));
  router.get('/:id', async (req, res) => res.json({ data: await service.findById(req.params.id) }));
  router.patch('/:id', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res) => res.json({ data: await service.update(req.params.id, req.body) }));
  router.post('/:id/archive', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res) => res.json({ data: await service.setArchived(req.params.id, true) }));
  router.post('/:id/restore', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res) => res.json({ data: await service.setArchived(req.params.id, false) }));
  return router;
}

module.exports = { createTasksRouter };
