'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../../src/app');
const { createAuthRuntime } = require('../../src/modules/auth');
const { hashPassword } = require('../../src/modules/auth/password.service');
const { User, Account, Contact, Task, ActivityEvent } = require('../../src/database/models');

const origin = 'http://localhost:5173';
const sessionSecret = 'stage8-business-integration-secret-0123456789';

async function listen(auth) {
  const server = createApp({ auth }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function stop(server) {
  if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

async function json(base, pathName, options = {}) {
  const response = await fetch(`${base}/api/v1${pathName}`, options);
  const body = response.status === 204 ? null : await response.json();
  return { response, body };
}

test('Stage 8 business workflows enforce auth, persist records, validate relations, and preserve archive history', async () => {
  const memoryServer = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.14', downloadDir: path.join(os.tmpdir(), 'marketpulse-mongodb-binaries') },
  });
  const mongoUri = memoryServer.getUri('marketpulse_test');
  let auth;
  let server;
  try {
    await mongoose.connect(mongoUri);
    auth = await createAuthRuntime({ nodeEnv: 'test', sessionSecret, appOrigin: origin });
    ({ server } = await listen(auth));
    const password = 'stage eight integration passphrase';
    const owner = await User.create({ name: 'Primary User', email: 'primary@example.test', role: 'unmapped-role', passwordHash: await hashPassword(password) });
    const colleague = await User.create({ name: 'Colleague User', email: 'colleague@example.test', role: 'different-label', passwordHash: await hashPassword(password) });
    const inactive = await User.create({ name: 'Inactive User', email: 'inactive@example.test', role: 'operator', passwordHash: await hashPassword(password), isActive: false });

    const unauthenticated = await json(`http://127.0.0.1:${server.address().port}`, '/accounts');
    assert.equal(unauthenticated.response.status, 401);

    async function login(userEmail) {
      const base = `http://127.0.0.1:${server.address().port}`;
      const csrf = await json(base, '/auth/csrf');
      const anonymousCookie = csrf.response.headers.get('set-cookie').split(';')[0];
      const result = await json(base, '/auth/login', {
        method: 'POST', headers: { 'content-type': 'application/json', origin, cookie: anonymousCookie, 'x-csrf-token': csrf.body.data.csrfToken },
        body: JSON.stringify({ email: userEmail, password }),
      });
      assert.equal(result.response.status, 200);
      return { base, cookie: result.response.headers.get('set-cookie').split(';')[0], csrfToken: result.body.data.csrfToken };
    }
    const primary = await login(owner.email);
    const colleagueSession = await login(colleague.email);

    async function call(session, method, url, payload, withCsrf = true) {
      const headers = { cookie: session.cookie, origin };
      if (payload !== undefined) headers['content-type'] = 'application/json';
      if (withCsrf && !['GET', 'HEAD'].includes(method)) headers['x-csrf-token'] = session.csrfToken;
      return json(session.base, url, { method, headers, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) });
    }

    const csrfRejected = await call(primary, 'POST', '/accounts', { name: 'No CSRF', status: 'prospect' }, false);
    assert.equal(csrfRejected.response.status, 403);

    const accountResult = await call(primary, 'POST', '/accounts', {
      name: 'Northstar   Labs', website: 'https://www.northstar.example/path', industry: 'Technology', size: '51-200', status: 'prospect', ownerUserId: String(colleague._id),
    });
    assert.equal(accountResult.response.status, 201);
    const account = accountResult.body.data.account;
    assert.equal(account.nameKey, undefined);
    assert.equal(String(account.ownerUserId), String(colleague._id));

    const duplicateAccount = await call(primary, 'POST', '/accounts', { name: ' northstar labs ', website: 'northstar.example', status: 'qualified' });
    assert.equal(duplicateAccount.response.status, 201);
    assert.equal(duplicateAccount.body.data.possibleDuplicates.length, 1);

    const contactResult = await call(primary, 'POST', '/contacts', {
      accountId: String(account._id), firstName: 'Ada', lastName: 'Lovelace', email: ' ADA@Example.test ', lifecycleStage: 'lead', ownerUserId: String(owner._id),
    });
    assert.equal(contactResult.response.status, 201);
    const contact = contactResult.body.data.contact;
    assert.equal(contact.email, 'ada@example.test');
    const duplicateContact = await call(primary, 'POST', '/contacts', {
      accountId: String(account._id), firstName: 'A.', lastName: 'Lovelace', email: 'ada@example.test', lifecycleStage: 'qualified',
    });
    assert.equal(duplicateContact.response.status, 201);
    assert.equal(duplicateContact.body.data.possibleDuplicates.length, 1);
    assert.equal(await Contact.countDocuments({ accountId: account._id, email: 'ada@example.test' }), 2);

    const inactiveAssignment = await call(primary, 'POST', '/tasks', {
      title: 'Invalid assignment', assignedToUserId: String(inactive._id),
    });
    assert.equal(inactiveAssignment.response.status, 400);
    const taskResult = await call(primary, 'POST', '/tasks', {
      title: 'Prepare follow-up', description: 'Send the summary', assignedToUserId: String(colleague._id),
      accountId: String(account._id), contactId: String(contact._id), dueAt: new Date(Date.now() - 60_000).toISOString(),
    });
    assert.equal(taskResult.response.status, 201);
    const task = taskResult.body.data;
    assert.equal(task.createdByUserId, String(owner._id));
    const forgedActor = await call(primary, 'POST', '/tasks', {
      title: 'Spoof attempt', assignedToUserId: String(colleague._id), createdByUserId: String(colleague._id),
    });
    assert.equal(forgedActor.response.status, 400);

    const completed = await call(primary, 'PATCH', `/tasks/${task._id}`, { status: 'completed' });
    assert.equal(completed.response.status, 200);
    assert.ok(completed.body.data.completedAt);
    const reopened = await call(primary, 'PATCH', `/tasks/${task._id}`, { status: 'open' });
    assert.equal(reopened.response.status, 200);
    assert.equal(reopened.body.data.completedAt, undefined);

    const note = await call(primary, 'POST', `/contacts/${contact._id}/activity`, { eventType: 'note', summary: 'Discovery conversation', details: 'Needs a follow-up next week.' });
    assert.equal(note.response.status, 201);
    assert.equal(note.body.data.createdByUserId, String(owner._id));
    assert.ok(note.body.data.occurredAt);
    const accountTimeline = await call(primary, 'GET', `/accounts/${account._id}/activity`);
    const contactTimeline = await call(primary, 'GET', `/contacts/${contact._id}/activity`);
    assert.equal(accountTimeline.body.data.total, 1);
    assert.equal(contactTimeline.body.data.total, 1);
    const accountEvent = await call(primary, 'POST', `/accounts/${account._id}/activity`, { eventType: 'email', summary: 'Email logged', contactId: String(contact._id) });
    assert.equal(accountEvent.response.status, 201);
    assert.equal((await call(primary, 'GET', `/accounts/${account._id}/activity`)).body.data.total, 2);

    const invalidActivityLink = await call(primary, 'POST', `/accounts/${duplicateAccount.body.data.account._id}/activity`, { eventType: 'call', summary: 'Wrong account', contactId: String(contact._id) });
    assert.equal(invalidActivityLink.response.status, 400);

    const activeDirectory = await call(primary, 'GET', '/users/assignable');
    assert.equal(activeDirectory.response.status, 200);
    assert.equal(activeDirectory.body.data.items.length, 2);
    assert.deepEqual(Object.keys(activeDirectory.body.data.items[0]).sort(), ['id', 'name']);

    const colleagueAccess = await call(colleagueSession, 'GET', `/accounts/${account._id}`);
    assert.equal(colleagueAccess.response.status, 200);
    const colleagueEdit = await call(colleagueSession, 'PATCH', `/accounts/${account._id}`, { description: 'Updated by another active user.' });
    assert.equal(colleagueEdit.response.status, 200);

    const overview = await call(primary, 'GET', '/overview/summary');
    assert.equal(overview.response.status, 200);
    assert.equal(overview.body.data.accountCount, 2);
    assert.equal(overview.body.data.contactCount, 2);
    assert.equal(overview.body.data.openTaskCount, 1);
    assert.equal(overview.body.data.overdueTaskCount, 1);

    await call(primary, 'POST', `/accounts/${account._id}/archive`);
    const defaultAccounts = await call(primary, 'GET', '/accounts');
    assert.equal(defaultAccounts.body.data.items.length, 1);
    assert.equal(await Contact.countDocuments({ accountId: account._id }), 2);
    const archivedAccountLink = await call(primary, 'POST', '/contacts', {
      accountId: String(account._id), firstName: 'New', lastName: 'Person', lifecycleStage: 'lead',
    });
    assert.equal(archivedAccountLink.response.status, 400);
    const retainedContact = await call(primary, 'GET', `/contacts/${contact._id}`);
    assert.equal(retainedContact.response.status, 200);
    await call(primary, 'POST', `/accounts/${account._id}/restore`);
    assert.equal((await Account.findById(account._id)).archivedAt, undefined);

    await call(primary, 'POST', `/contacts/${contact._id}/archive`);
    const archivedContactActivity = await call(primary, 'POST', `/contacts/${contact._id}/activity`, { eventType: 'note', summary: 'Should fail' });
    assert.equal(archivedContactActivity.response.status, 400);
    await call(primary, 'POST', `/contacts/${contact._id}/restore`);
    await call(primary, 'POST', `/tasks/${task._id}/archive`);
    const taskList = await call(primary, 'GET', '/tasks');
    assert.equal(taskList.body.data.total, 0);
    await call(primary, 'POST', `/tasks/${task._id}/restore`);

    const excessivePage = await call(primary, 'GET', '/accounts?page=1001');
    assert.equal(excessivePage.response.status, 400);
    assert.equal(await ActivityEvent.countDocuments({ accountId: account._id }), 1);
  } finally {
    await stop(server);
    await auth?.store?.close();
    await mongoose.disconnect().catch(() => {});
    await memoryServer.stop();
  }
});
