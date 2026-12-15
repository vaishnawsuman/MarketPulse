'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../../src/app');

async function createFrontendFixture(t) {
  const fixtureRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'marketpulse-static-test-'));
  const distDir = path.join(fixtureRoot, 'dist');
  await fs.mkdir(path.join(distDir, 'assets'), { recursive: true });
  await fs.writeFile(path.join(distDir, 'index.html'), '<!doctype html><html><body>fixture app</body></html>');
  await fs.writeFile(path.join(distDir, 'assets', 'app.js'), 'window.fixtureLoaded = true;');
  await fs.writeFile(path.join(fixtureRoot, 'outside.txt'), 'outside fixture secret');
  t.after(() => fs.rm(fixtureRoot, { recursive: true, force: true }));
  return { distDir };
}

async function listen(app, t) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('listening', resolve);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test('production frontend serves static assets and SPA navigation without exposing files outside dist', async (t) => {
  const { distDir } = await createFrontendFixture(t);
  const base = await listen(createApp({ serveFrontend: true, frontendDistDir: distDir }), t);

  const asset = await fetch(`${base}/assets/app.js`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);
  assert.equal(await asset.text(), 'window.fixtureLoaded = true;');

  const navigation = await fetch(`${base}/accounts/account-123`, { headers: { accept: 'text/html' } });
  assert.equal(navigation.status, 200);
  assert.match(navigation.headers.get('content-type'), /text\/html/);
  assert.match(await navigation.text(), /fixture app/);

  for (const filePath of ['/outside.txt', '/.env', '/src/app.js']) {
    const response = await fetch(`${base}${filePath}`, { headers: { accept: 'text/html' } });
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.doesNotMatch(body, /outside fixture secret|createApiRouter|SESSION_SECRET/);
  }
});

test('production API misses remain JSON 404s and never fall through to frontend HTML', async (t) => {
  const { distDir } = await createFrontendFixture(t);
  const base = await listen(createApp({ serveFrontend: true, frontendDistDir: distDir }), t);

  for (const apiPath of ['/api/unknown', '/api/v1/unknown']) {
    for (const method of ['GET', 'POST']) {
      const response = await fetch(`${base}${apiPath}`, { method, headers: { accept: 'text/html' } });
      assert.equal(response.status, 404);
      assert.match(response.headers.get('content-type'), /application\/json/);
      const body = await response.json();
      assert.equal(body.error.code, 'ROUTE_NOT_FOUND');
      assert.equal(body.data, undefined);
    }
  }
});

test('production SPA fallback handles HEAD but does not handle non-GET requests', async (t) => {
  const { distDir } = await createFrontendFixture(t);
  const base = await listen(createApp({ serveFrontend: true, frontendDistDir: distDir }), t);

  const head = await fetch(`${base}/accounts/account-123`, { method: 'HEAD', headers: { accept: 'text/html' } });
  assert.equal(head.status, 200);
  assert.match(head.headers.get('content-type'), /text\/html/);
  assert.equal(await head.text(), '');

  const post = await fetch(`${base}/accounts/account-123`, {
    method: 'POST',
    headers: { accept: 'text/html' },
  });
  assert.equal(post.status, 404);
  assert.match(post.headers.get('content-type'), /application\/json/);
});

test('development app does not serve production assets or SPA fallback', async (t) => {
  const { distDir } = await createFrontendFixture(t);
  const base = await listen(createApp({ frontendDistDir: distDir }), t);

  const asset = await fetch(`${base}/assets/app.js`);
  assert.equal(asset.status, 404);
  assert.match(asset.headers.get('content-type'), /application\/json/);

  const navigation = await fetch(`${base}/accounts/account-123`, { headers: { accept: 'text/html' } });
  assert.equal(navigation.status, 404);
  assert.match(navigation.headers.get('content-type'), /application\/json/);
});
