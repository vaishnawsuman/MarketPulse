'use strict';

const express = require('express');
const service = require('./activity.service');

function createActivityRouter(middleware) {
  const router = express.Router();
  router.use(middleware.requireAuthenticated);
  router.get('/', async (req, res) => res.json({ data: await service.list(req.query) }));
  return router;
}

function createAccountActivityRouter(middleware) {
  const router = express.Router({ mergeParams: true });
  router.use(middleware.requireAuthenticated);
  router.get('/', async (req, res) => res.json({ data: await service.accountTimeline(req.params.id, req.query) }));
  router.post('/', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res) => res.status(201).json({ data: await service.createForAccount(req.params.id, req.body, req.authUser._id) }));
  return router;
}

function createContactActivityRouter(middleware) {
  const router = express.Router({ mergeParams: true });
  router.use(middleware.requireAuthenticated);
  router.get('/', async (req, res) => res.json({ data: await service.contactTimeline(req.params.id, req.query) }));
  router.post('/', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res) => res.status(201).json({ data: await service.createForContact(req.params.id, req.body, req.authUser._id) }));
  return router;
}

module.exports = { createActivityRouter, createAccountActivityRouter, createContactActivityRouter };
