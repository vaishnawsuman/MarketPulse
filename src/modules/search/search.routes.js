'use strict';

const express = require('express');
const service = require('./search.service');

function createSearchRouter(middleware, searchService = service) {
  const router = express.Router();
  router.use(middleware.requireAuthenticated);
  router.get('/', async (req, res) => res.json({ data: await searchService.search(req.query.q) }));
  return router;
}

module.exports = { createSearchRouter };
