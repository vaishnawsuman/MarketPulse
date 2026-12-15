'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createSearchRouter } = require('../../src/modules/search/search.routes');

test('search route requires authentication and returns the normalized service response', async (t) => {
  const seen = [];
  const app = express();
  const middleware = {
    requireAuthenticated(req, res, next) {
      if (req.get('x-test-user') !== 'active') return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED' } });
      next();
    },
  };
  const searchService = { async search(query) { seen.push(query); return { items: [{ type: 'account', id: 'a1', title: 'Northstar', subtitle: 'Technology' }], total: 1 }; } };
  app.use('/api/v1/search', createSearchRouter(middleware, searchService));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const url = `http://127.0.0.1:${server.address().port}/api/v1/search?q=Northstar`;

  const denied = await fetch(url);
  assert.equal(denied.status, 401);
  assert.deepEqual(seen, []);

  const allowed = await fetch(url, { headers: { 'x-test-user': 'active' } });
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), { data: { items: [{ type: 'account', id: 'a1', title: 'Northstar', subtitle: 'Technology' }], total: 1 } });
  assert.deepEqual(seen, ['Northstar']);
});
