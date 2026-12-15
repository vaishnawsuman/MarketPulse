'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../../src/app');
const { createAuthRuntime } = require('../../src/modules/auth');
const { connectDatabase, disconnectDatabase } = require('../../src/database/connect');
const User = require('../../src/database/models/user.model');
const { hashPassword } = require('../../src/modules/auth/password.service');
const { provisionUser } = require('../../src/modules/auth/provision.service');
const { WINDOW_MS } = require('../../src/modules/auth/rate-limiter');

const origin = 'http://localhost:5173';
const sessionSecret = 'integration-test-session-secret-0123456789';
const execFileAsync = promisify(execFile);

async function listen(auth) {
  const server = createApp({ auth }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function stop(server) {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

async function json(base, path, options = {}) {
  const response = await fetch(`${base}/api/v1/auth${path}`, options);
  const body = response.status === 204 ? null : await response.json();
  return { response, body };
}

function getSessionId(cookie) {
  return decodeURIComponent(cookie.split('=')[1]).slice(2).split('.')[0];
}

test('MongoDB integration: sessions persist in Mongo, revoke by authVersion, expire before TTL cleanup, and rate limits are atomic', async () => {
  let mongoUri = process.env.MONGODB_TEST_URI;
  let memoryServer;
  if (!mongoUri) {
    memoryServer = await MongoMemoryServer.create({
      binary: {
        version: process.env.MONGOMS_VERSION || '7.0.14',
        downloadDir: path.join(os.tmpdir(), 'marketpulse-mongodb-binaries'),
      },
    });
    mongoUri = memoryServer.getUri('marketpulse_test');
  }
  assert.match(new URL(mongoUri).pathname, /test/i, 'MONGODB_TEST_URI must target a database with "test" in its name');
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  let user;
  let inactiveUser;
  let firstRuntime;
  let secondRuntime;
  let firstServer;
  let secondServer;
  const sessionIds = [];
  let mongoStoppedForFailureCheck = false;

  try {
    await connectDatabase(mongoUri);
    firstRuntime = await createAuthRuntime({ nodeEnv: 'test', sessionSecret, appOrigin: origin });
    firstServer = await listen(firstRuntime);
    const registrationCsrf = await json(firstServer.base, '/csrf');
    const registrationCookie = registrationCsrf.response.headers.get('set-cookie').split(';')[0];
    const registrationPassword = 'integration registration passphrase';
    const registration = await json(firstServer.base, '/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie: registrationCookie, 'x-csrf-token': registrationCsrf.body.data.csrfToken },
      body: JSON.stringify({ name: 'Registration User', email: `registration-${suffix}@example.test`, password: registrationPassword, passwordConfirmation: registrationPassword }),
    });
    assert.equal(registration.response.status, 201);
    assert.equal(registration.body.data.user.email, `registration-${suffix}@example.test`);
    assert.equal(JSON.stringify(registration.body).includes('passwordHash'), false);
    const persistedRegistration = await User.findOne({ email: `registration-${suffix}@example.test` }).select('+passwordHash');
    assert.ok(persistedRegistration);
    assert.equal(persistedRegistration.role, 'member');
    assert.notEqual(persistedRegistration.passwordHash, registrationPassword);
    assert.match(persistedRegistration.passwordHash, /^\$argon2id\$/);
    sessionIds.push(getSessionId(registration.response.headers.get('set-cookie')));

    user = await User.create({ name: 'Integration User', email: `auth-${suffix}@example.test`, role: 'operator-label', passwordHash: await hashPassword('integration test passphrase'), isActive: true });
    inactiveUser = await User.create({ name: 'Inactive User', email: `inactive-${suffix}@example.test`, role: 'operator-label', passwordHash: await hashPassword('integration test passphrase'), isActive: false });

    const csrf = await json(firstServer.base, '/csrf');
    const anonymousCookie = csrf.response.headers.get('set-cookie').split(';')[0];
    const login = await json(firstServer.base, '/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie: anonymousCookie, 'x-csrf-token': csrf.body.data.csrfToken },
      body: JSON.stringify({ email: user.email, password: 'integration test passphrase' }),
    });
    assert.equal(login.response.status, 200);
    const cookie = login.response.headers.get('set-cookie').split(';')[0];
    assert.notEqual(cookie, anonymousCookie);
    sessionIds.push(getSessionId(cookie));
    assert.ok(login.body.data.expiresAt - Date.now() <= 8 * 60 * 60 * 1000);
    assert.ok(login.body.data.expiresAt - Date.now() > 7 * 60 * 60 * 1000);

    const sessionIndexes = await mongoose.connection.collection('sessions').indexes();
    assert.ok(sessionIndexes.some(index => index.key?.expires === 1 && index.expireAfterSeconds === 0), 'sessions must have MongoDB TTL cleanup');
    const rateLimitIndexes = await mongoose.connection.collection('authRateLimits').indexes();
    assert.ok(rateLimitIndexes.some(index => index.key?.expiresAt === 1 && index.expireAfterSeconds === 0), 'rate counters must have MongoDB TTL cleanup');

    await stop(firstServer.server);
    secondRuntime = await createAuthRuntime({ nodeEnv: 'test', sessionSecret, appOrigin: origin });
    secondServer = await listen(secondRuntime);
    const persisted = await json(secondServer.base, '/me', { headers: { cookie } });
    assert.equal(persisted.response.status, 200);

    await secondRuntime.authService.revokeUserSessions(user._id);
    const revoked = await json(secondServer.base, '/me', { headers: { cookie } });
    assert.equal(revoked.response.status, 401);

    const inactiveCsrf = await json(secondServer.base, '/csrf');
    const inactiveLogin = await json(secondServer.base, '/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie: inactiveCsrf.response.headers.get('set-cookie').split(';')[0], 'x-csrf-token': inactiveCsrf.body.data.csrfToken },
      body: JSON.stringify({ email: inactiveUser.email, password: 'integration test passphrase' }),
    });
    assert.equal(inactiveLogin.response.status, 401);
    assert.equal(inactiveLogin.body.error.message, 'Email or password is incorrect.');

    const freshLogin = await json(secondServer.base, '/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie: inactiveCsrf.response.headers.get('set-cookie').split(';')[0], 'x-csrf-token': inactiveCsrf.body.data.csrfToken },
      body: JSON.stringify({ email: user.email, password: 'integration test passphrase' }),
    });
    assert.equal(freshLogin.response.status, 200);
    const freshCookie = freshLogin.response.headers.get('set-cookie').split(';')[0];
    const sid = getSessionId(freshCookie);
    sessionIds.push(sid);
    const sessionData = await new Promise((resolve, reject) => secondRuntime.store.get(sid, (error, value) => error ? reject(error) : resolve(value)));
    sessionData.authExpiresAt = Date.now() - 1;
    await new Promise((resolve, reject) => secondRuntime.store.set(sid, sessionData, error => error ? reject(error) : resolve()));
    const expired = await json(secondServer.base, '/me', { headers: { cookie: freshCookie } });
    assert.equal(expired.response.status, 401);

    await assert.rejects(
      provisionUser(User, { name: 'Duplicate User', email: user.email, role: 'operator-label', password: 'different passphrase' }),
      /already exists/,
    );
    assert.equal(await User.countDocuments({ email: user.email }), 1);

    const burstEmail = `burst-${suffix}@example.test`;
    const burstCsrf = await json(secondServer.base, '/csrf');
    const burstCookie = burstCsrf.response.headers.get('set-cookie').split(';')[0];
    const burstRequests = await Promise.all(Array.from({ length: 20 }, () => json(secondServer.base, '/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie: burstCookie, 'x-csrf-token': burstCsrf.body.data.csrfToken },
      body: JSON.stringify({ email: burstEmail, password: 'incorrect passphrase' }),
    })));
    assert.equal(burstRequests.filter(result => result.response.status === 401).length, 5);
    assert.equal(burstRequests.filter(result => result.response.status === 429).length, 15);

    const email = `concurrent-${suffix}@example.test`;
    const ip = '198.51.100.27';
    const limiter = new (require('../../src/modules/auth/rate-limiter').MongoLoginRateLimiter)(
      require('../../src/modules/auth/auth-rate-limit.model').collection,
      sessionSecret,
    );
    const decisions = await Promise.all(Array.from({ length: 24 }, () => limiter.reserve(email, ip)));
    assert.equal(decisions.filter(result => result.allowed).length, 5);

    const processEmail = `process-burst-${suffix}@example.test`;
    const childScript = `
      const mongoose = require('mongoose');
      const { MongoLoginRateLimiter } = require('./src/modules/auth/rate-limiter');
      const AuthRateLimit = require('./src/modules/auth/auth-rate-limit.model');
      (async () => {
        await mongoose.connect(process.env.MONGODB_TEST_URI, { serverSelectionTimeoutMS: 10000 });
        await AuthRateLimit.init();
        const limiter = new MongoLoginRateLimiter(AuthRateLimit.collection, process.env.AUTH_TEST_SECRET);
        const decisions = await Promise.all(Array.from({ length: 12 }, () => limiter.reserve(process.env.AUTH_TEST_EMAIL, '203.0.113.17')));
        process.stdout.write(String(decisions.filter(result => result.allowed).length));
        await mongoose.disconnect();
      })().catch(async error => { process.stderr.write(error.name); await mongoose.disconnect().catch(() => {}); process.exitCode = 1; });
    `;
    const childOptions = {
      cwd: process.cwd(),
      timeout: 20000,
      env: { ...process.env, MONGODB_TEST_URI: mongoUri, AUTH_TEST_EMAIL: processEmail, AUTH_TEST_SECRET: sessionSecret },
    };
    const childResults = await Promise.all([
      execFileAsync(process.execPath, ['-e', childScript], childOptions),
      execFileAsync(process.execPath, ['-e', childScript], childOptions),
    ]);
    assert.equal(childResults.reduce((sum, result) => sum + Number(result.stdout.trim()), 0), 5, 'independent server processes must share one atomic MongoDB attempt budget');
    assert.ok(WINDOW_MS > 0);

    if (memoryServer) {
      await memoryServer.stop();
      memoryServer = null;
      mongoStoppedForFailureCheck = true;
      const unavailableSession = await json(secondServer.base, '/me', { headers: { cookie: freshCookie } });
      assert.equal(unavailableSession.response.status, 503, 'a real MongoDB session-store outage must fail closed');
      assert.equal(unavailableSession.body.error.code, 'SERVICE_UNAVAILABLE');
      const unavailableDatabase = await json(secondServer.base, '/csrf');
      assert.equal(unavailableDatabase.response.status, 503, 'a real MongoDB rate-limit/database outage must return unavailable');
      assert.equal(unavailableDatabase.body.error.code, 'SERVICE_UNAVAILABLE');
    }
  } finally {
    if (firstServer) await stop(firstServer.server).catch(() => {});
    if (secondServer) await stop(secondServer.server).catch(() => {});
    if (firstRuntime) await firstRuntime.store.close().catch(() => {});
    if (secondRuntime) await secondRuntime.store.close().catch(() => {});
    if (!mongoStoppedForFailureCheck) {
      if (user) await User.deleteOne({ _id: user._id }).catch(() => {});
      if (inactiveUser) await User.deleteOne({ _id: inactiveUser._id }).catch(() => {});
      if (sessionIds.length) await mongoose.connection.collection('sessions').deleteMany({ _id: { $in: sessionIds } }).catch(() => {});
      await mongoose.connection.collection('authRateLimits').deleteMany({ _id: { $regex: `^${Math.floor(Date.now() / WINDOW_MS)}:` } }).catch(() => {});
    }
    await disconnectDatabase().catch(() => {});
    if (memoryServer) await memoryServer.stop().catch(() => {});
  }
});
