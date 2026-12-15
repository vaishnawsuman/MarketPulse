'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const expressSession = require('express-session');
const { createApp } = require('../../src/app');
const { AuthService } = require('../../src/modules/auth/auth.service');
const { createAuthMiddleware } = require('../../src/modules/auth/auth.middleware');
const { createAuthRouter } = require('../../src/modules/auth/auth.routes');
const errorHandler = require('../../src/middleware/error-handler');
const { createDummyHash, hashPassword } = require('../../src/modules/auth/password.service');
const { MongoLoginRateLimiter } = require('../../src/modules/auth/rate-limiter');

const SECRET = 'test-only-session-secret-0123456789abcdef';
const ORIGIN = 'http://localhost:5173';

function fakeAtomicCollection() {
  const rows = new Map();
  return {
    async findOneAndUpdate(filter, update, options) {
      let row = rows.get(filter._id);
      if (!row && !options.upsert) return null;
      if (!row) row = { _id: filter._id, ...update.$setOnInsert };
      row.count = (row.count || 0) + 1;
      rows.set(row._id, row);
      return { ...row };
    },
    async updateOne(filter, update) {
      const row = rows.get(filter._id);
      if (row && row.count > (filter.count?.$gt ?? -Infinity)) row.count += update.$inc.count;
      return { modifiedCount: row ? 1 : 0 };
    },
  };
}

function fakeUsers(seed) {
  const users = new Map(seed.map(user => [String(user._id), { authVersion: 0, isActive: true, ...user }]));
  return {
    users,
    async create(value) {
      if ([...users.values()].some(user => user.email === value.email)) throw Object.assign(new Error('duplicate'), { code: 11000 });
      const user = { _id: `user-${users.size + 1}`, authVersion: 0, ...value };
      users.set(String(user._id), user);
      return user;
    },
    findOne({ email }) {
      const user = [...users.values()].find(row => row.email === email);
      return { select: async () => user || null };
    },
    async findById(id) { return users.get(String(id)) || null; },
    async updateOne(filter, update) {
      const user = users.get(String(filter._id));
      if (!user || (filter.isActive !== undefined && user.isActive !== filter.isActive) || (filter.authVersion !== undefined && (user.authVersion ?? 0) !== filter.authVersion)) return { matchedCount: 0, modifiedCount: 0 };
      if (update.$set) Object.assign(user, update.$set);
      if (update.$inc) for (const [key, value] of Object.entries(update.$inc)) user[key] = (user[key] ?? 0) + value;
      return { matchedCount: 1, modifiedCount: 1 };
    },
  };
}

async function startHarness({ users = [], store = new expressSession.MemoryStore(), lookupFailure = false, cookieSecure = false, appOrigin = ORIGIN } = {}) {
  const User = fakeUsers(users);
  if (lookupFailure) User.findOne = () => ({ select: async () => { throw Object.assign(new Error('database credentials must not leak'), { name: 'MongoNetworkError' }); } });
  const rateLimiter = new MongoLoginRateLimiter(fakeAtomicCollection(), SECRET);
  const service = new AuthService({ User, dummyHash: await createDummyHash(), rateLimiter });
  const cookieName = cookieSecure ? '__Host-marketpulse.sid' : 'marketpulse.sid';
  const middleware = createAuthMiddleware({ User, appOrigin, cookieName, cookieSecure, rateLimiter });
  const router = createAuthRouter({ authService: service, middleware });
  const sessionMiddleware = expressSession({
    name: cookieName, secret: SECRET, store, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: '/', maxAge: 8 * 60 * 60 * 1000 },
  });
  const app = createApp({ auth: { sessionMiddleware, router }, trustProxyHops: cookieSecure ? 1 : 0 });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  return { User, service, store, server, base: `http://127.0.0.1:${server.address().port}` };
}

async function stopHarness(harness) {
  await new Promise((resolve, reject) => harness.server.close(error => error ? reject(error) : resolve()));
}

async function fetchJson(base, path, options = {}) {
  const response = await fetch(`${base}/api/v1/auth${path}`, options);
  const body = response.status === 204 ? null : await response.json();
  return { response, body };
}

async function beginLogin(base) {
  const csrf = await fetchJson(base, '/csrf');
  return { token: csrf.body.data.csrfToken, cookie: csrf.response.headers.get('set-cookie').split(';')[0] };
}

async function login(base, email, password) {
  const context = await beginLogin(base);
  const result = await fetchJson(base, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': context.token, cookie: context.cookie },
    body: JSON.stringify({ email, password }),
  });
  return { ...result, cookie: result.response.headers.get('set-cookie')?.split(';')[0], context };
}

test('mock-store API: login rotates the session, /me returns safe data, and logout invalidates it', async (t) => {
  const password = 'a sufficiently long passphrase';
  const user = { _id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com', role: 'operator-label', passwordHash: await hashPassword(password), isActive: true, authVersion: 0 };
  const harness = await startHarness({ users: [user] });
  t.after(() => stopHarness(harness));

  const initial = await beginLogin(harness.base);
  const authenticated = await fetchJson(harness.base, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': initial.token, cookie: initial.cookie },
    body: JSON.stringify({ email: ' ADA@EXAMPLE.COM ', password }),
  });
  assert.equal(authenticated.response.status, 200);
  const loginCookie = authenticated.response.headers.get('set-cookie').split(';')[0];
  assert.notEqual(loginCookie, initial.cookie);
  assert.match(authenticated.response.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(authenticated.response.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.equal(JSON.stringify(authenticated.body).includes(user.passwordHash), false);
  assert.equal(JSON.stringify(authenticated.body).includes('operator-label'), false);
  assert.equal(JSON.stringify(authenticated.body).includes(SECRET), false);

  const me = await fetchJson(harness.base, '/me', { headers: { cookie: loginCookie } });
  assert.equal(me.response.status, 200);
  assert.deepEqual(me.body.data.user, { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' });

  const loggedOut = await fetchJson(harness.base, '/logout', {
    method: 'POST', headers: { origin: ORIGIN, 'x-csrf-token': authenticated.body.data.csrfToken, cookie: loginCookie },
  });
  assert.equal(loggedOut.response.status, 204);
  assert.match(loggedOut.response.headers.get('set-cookie'), /Expires=/i);
  const rejected = await fetchJson(harness.base, '/me', { headers: { cookie: loginCookie } });
  assert.equal(rejected.response.status, 401);
});

test('mock-store API: invalid and missing users receive indistinguishable login errors', async (t) => {
  const user = { _id: 'user-1', name: 'Ada', email: 'ada@example.com', role: 'label', passwordHash: await hashPassword('a sufficiently long passphrase'), isActive: true, authVersion: 0 };
  const harness = await startHarness({ users: [user] });
  t.after(() => stopHarness(harness));
  const wrong = await login(harness.base, 'ada@example.com', 'a wrong long passphrase');
  const missing = await login(harness.base, 'nobody@example.com', 'a wrong long passphrase');
  assert.equal(wrong.response.status, 401);
  assert.equal(wrong.body.error.code, missing.body.error.code);
  assert.equal(wrong.body.error.message, missing.body.error.message);
  assert.equal(wrong.body.error.message, 'Email or password is incorrect.');
  const absentContext = await beginLogin(harness.base);
  const absent = await fetchJson(harness.base, '/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': absentContext.token, cookie: absentContext.cookie }, body: JSON.stringify({ email: 'ada@example.com' }),
  });
  assert.equal(absent.response.status, 400);
});

test('mock-store API: registration hashes and persists a member, establishes a session, and supports login', async (t) => {
  const harness = await startHarness();
  t.after(() => stopHarness(harness));
  const password = 'a newly created secure passphrase';
  const csrf = await beginLogin(harness.base);
  const created = await fetchJson(harness.base, '/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': csrf.token, cookie: csrf.cookie },
    body: JSON.stringify({ name: 'New User', email: ' NEW@EXAMPLE.COM ', password, passwordConfirmation: password }),
  });
  assert.equal(created.response.status, 201);
  assert.deepEqual(created.body.data.user, { id: 'user-1', name: 'New User', email: 'new@example.com' });
  assert.equal(JSON.stringify(created.body).includes('member'), false);
  const saved = harness.User.users.get('user-1');
  assert.equal(saved.role, 'member');
  assert.notEqual(saved.passwordHash, password);
  assert.match(saved.passwordHash, /^\$argon2id\$/);
  const cookie = created.response.headers.get('set-cookie').split(';')[0];
  assert.notEqual(cookie, csrf.cookie);
  const me = await fetchJson(harness.base, '/me', { headers: { cookie } });
  assert.equal(me.response.status, 200);
  assert.equal(me.body.data.user.email, 'new@example.com');

  const signedOut = await fetchJson(harness.base, '/logout', {
    method: 'POST', headers: { origin: ORIGIN, 'x-csrf-token': created.body.data.csrfToken, cookie },
  });
  assert.equal(signedOut.response.status, 204);
  const subsequentLogin = await login(harness.base, 'new@example.com', password);
  assert.equal(subsequentLogin.response.status, 200);
  assert.deepEqual(subsequentLogin.body.data.user, created.body.data.user);
});

test('mock-store API: registration rejects duplicates, weak passwords, mismatches, and untrusted requests', async (t) => {
  const harness = await startHarness({ users: [{ _id: 'existing', name: 'Existing', email: 'existing@example.com', role: 'preserved-role', passwordHash: 'hash' }] });
  t.after(() => stopHarness(harness));
  const csrf = await beginLogin(harness.base);
  const send = (overrides = {}, headers = {}) => fetchJson(harness.base, '/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': csrf.token, cookie: csrf.cookie, ...headers },
    body: JSON.stringify({ name: 'New User', email: 'existing@example.com', password: 'a sufficiently long passphrase', passwordConfirmation: 'a sufficiently long passphrase', ...overrides }),
  });
  const duplicate = await send();
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.body.error.code, 'ACCOUNT_ALREADY_EXISTS');
  assert.equal((await send({ email: 'new@example.com', password: 'short', passwordConfirmation: 'short' })).response.status, 400);
  assert.equal((await send({ email: 'new@example.com', passwordConfirmation: 'different passphrase' })).body.error.code, 'PASSWORD_MISMATCH');
  assert.equal((await send({ email: 'new@example.com' }, { origin: 'https://attacker.invalid' })).response.status, 403);
  assert.equal(harness.User.users.get('existing').role, 'preserved-role');
  assert.equal(harness.User.users.size, 1);
});

test('mock-store API: concurrent failed login requests cannot pass the pair limit', async (t) => {
  const harness = await startHarness();
  t.after(() => stopHarness(harness));
  const context = await beginLogin(harness.base);
  const attempts = await Promise.all(Array.from({ length: 20 }, () => fetchJson(harness.base, '/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': context.token, cookie: context.cookie },
    body: JSON.stringify({ email: 'unknown@example.com', password: 'a wrong long passphrase' }),
  })));
  assert.equal(attempts.filter(result => result.response.status === 401).length, 5);
  assert.equal(attempts.filter(result => result.response.status === 429).length, 15);
  assert.ok(attempts.filter(result => result.response.status === 429).every(result => result.response.headers.has('retry-after')));
});

test('mock-store API: inactive users cannot log in and origin/CSRF violations are rejected', async (t) => {
  const user = { _id: 'inactive', name: 'Ada', email: 'ada@example.com', role: 'label', passwordHash: await hashPassword('a sufficiently long passphrase'), isActive: false, authVersion: 0 };
  const harness = await startHarness({ users: [user] });
  t.after(() => stopHarness(harness));
  const context = await beginLogin(harness.base);
  const badOrigin = await fetchJson(harness.base, '/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://attacker.invalid', 'x-csrf-token': context.token, cookie: context.cookie },
    body: JSON.stringify({ email: user.email, password: 'a sufficiently long passphrase' }),
  });
  assert.equal(badOrigin.response.status, 403);
  const noToken = await fetchJson(harness.base, '/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: context.cookie },
    body: JSON.stringify({ email: user.email, password: 'a sufficiently long passphrase' }),
  });
  assert.equal(noToken.response.status, 403);
  const inactive = await fetchJson(harness.base, '/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': context.token, cookie: context.cookie },
    body: JSON.stringify({ email: user.email, password: 'a sufficiently long passphrase' }),
  });
  assert.equal(inactive.response.status, 401);
  assert.equal(inactive.body.error.message, 'Email or password is incorrect.');
});

test('mock-store API: production cookie uses Secure, HttpOnly, SameSite=Lax, Path=/, and no Domain', async (t) => {
  const harness = await startHarness({ cookieSecure: true, appOrigin: 'https://marketpulse.example' });
  t.after(() => stopHarness(harness));
  const response = await fetchJson(harness.base, '/csrf', { headers: { 'x-forwarded-proto': 'https' } });
  const cookie = response.response.headers.get('set-cookie');
  assert.match(cookie, /^__Host-marketpulse\.sid=/);
  assert.match(cookie, /; Path=\//i);
  assert.match(cookie, /; HttpOnly/i);
  assert.match(cookie, /; Secure/i);
  assert.match(cookie, /; SameSite=Lax/i);
  assert.equal(/; Domain=/i.test(cookie), false);
  assert.match(cookie, /; Expires=/i);
});

test('mock-store API: authentication version mismatch and absolute expiry reject old sessions', async (t) => {
  const password = 'a sufficiently long passphrase';
  const user = { _id: 'user-1', name: 'Ada', email: 'ada@example.com', role: 'label', passwordHash: await hashPassword(password), isActive: true, authVersion: 0 };
  const harness = await startHarness({ users: [user] });
  t.after(() => stopHarness(harness));
  const authenticated = await login(harness.base, user.email, password);
  const cookie = authenticated.cookie;
  assert.ok(cookie);

  await harness.service.revokeUserSessions(user._id);
  const mismatch = await fetchJson(harness.base, '/me', { headers: { cookie } });
  assert.equal(mismatch.response.status, 401);

  user.authVersion = 0;
  const second = await login(harness.base, user.email, password);
  const sid = decodeURIComponent(second.cookie.split('=')[1]).slice(2).split('.')[0];
  const storedSession = await new Promise((resolve, reject) => harness.store.get(sid, (error, value) => error ? reject(error) : resolve(value)));
  storedSession.authExpiresAt = Date.now() - 1;
  await new Promise((resolve, reject) => harness.store.set(sid, storedSession, error => error ? reject(error) : resolve()));
  const expired = await fetchJson(harness.base, '/me', { headers: { cookie: second.cookie } });
  assert.equal(expired.response.status, 401);
});

test('mock-store API: centralized account deactivation increments authVersion and does not revive old sessions', async (t) => {
  const password = 'a sufficiently long passphrase';
  const user = { _id: 'user-1', name: 'Ada', email: 'ada@example.com', role: 'label', passwordHash: await hashPassword(password), isActive: true, authVersion: 0 };
  const harness = await startHarness({ users: [user] });
  t.after(() => stopHarness(harness));
  const authenticated = await login(harness.base, user.email, password);
  const cookie = authenticated.cookie;
  assert.ok(cookie);

  await harness.service.deactivateUser(user._id);
  assert.equal(harness.User.users.get(user._id).isActive, false);
  assert.equal(harness.User.users.get(user._id).authVersion, 1);
  const deactivated = await fetchJson(harness.base, '/me', { headers: { cookie } });
  assert.equal(deactivated.response.status, 401);

  harness.User.users.get(user._id).isActive = true;
  const reactivated = await fetchJson(harness.base, '/me', { headers: { cookie } });
  assert.equal(reactivated.response.status, 401);
});

test('mock-store API: session-store and database failures return generic 503 responses', async (t) => {
  const valid = await startHarness();
  const anonymous = await beginLogin(valid.base);
  const cookie = anonymous.cookie;
  await stopHarness(valid);

  class FailedStore extends expressSession.Store {
    get(_sid, callback) { callback(Object.assign(new Error('private database detail'), { name: 'MongoServerSelectionError' })); }
    set(_sid, _value, callback) { callback(Object.assign(new Error('private database detail'), { name: 'MongoNetworkError' })); }
    destroy(_sid, callback) { callback(Object.assign(new Error('private database detail'), { name: 'MongoNetworkError' })); }
  }
  const failedStore = await startHarness({ store: new FailedStore() });
  t.after(() => stopHarness(failedStore));
  const unavailable = await fetchJson(failedStore.base, '/me', { headers: { cookie } });
  assert.equal(unavailable.response.status, 503);
  assert.equal(JSON.stringify(unavailable.body).includes('private database detail'), false);

  const databaseFailure = await startHarness({ lookupFailure: true });
  t.after(() => stopHarness(databaseFailure));
  const csrf = await beginLogin(databaseFailure.base);
  const badLookup = await fetchJson(databaseFailure.base, '/login', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': csrf.token, cookie: csrf.cookie },
    body: JSON.stringify({ email: 'ada@example.com', password: 'a sufficiently long passphrase' }),
  });
  assert.equal(badLookup.response.status, 503);
});

test('error responses and structured failure logs omit passwords, session secrets, and database messages', () => {
  const originalError = console.error;
  const captured = [];
  let responseBody;
  console.error = (line) => captured.push(line);
  try {
    const secretText = 'password=do-not-log SESSION_SECRET=also-private mongodb://db/private';
    const error = Object.assign(new Error(secretText), { name: 'MongoNetworkError', code: 'NETWORK_FAILURE' });
    const res = { headersSent: false, status() { return this; }, json(value) { responseBody = value; return this; } };
    errorHandler(error, { requestId: 'request-test' }, res, () => {});
  } finally {
    console.error = originalError;
  }
  assert.equal(JSON.stringify(responseBody).includes('do-not-log'), false);
  assert.equal(JSON.stringify(captured).includes('do-not-log'), false);
  assert.equal(JSON.stringify(captured).includes('SESSION_SECRET'), false);
});
