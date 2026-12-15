'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const createApiRouter = require('../../src/routes');

test('mounts global search behind the existing session middleware', async (t) => {
  let sessionChecked = false;
  const middleware = {
    requireAuthenticated(_req, _res, next) { next(); },
    requireTrustedOrigin(_req, _res, next) { next(); },
    requireCsrfToken(_req, _res, next) { next(); },
  };
  const auth = {
    middleware,
    sessionMiddleware(_req, res) {
      sessionChecked = true;
      return res.status(401).json({ error: { code: 'SESSION_REQUIRED' } });
    },
  };
  const app = express();
  app.use('/api/v1', createApiRouter({ auth }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/search?q=Northstar`);
  assert.equal(response.status, 401);
  assert.equal(sessionChecked, true);
  assert.equal((await response.json()).error.code, 'SESSION_REQUIRED');
});
