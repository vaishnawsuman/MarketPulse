'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const models = require('../../src/database/models');
const {
  runPreflight,
  validateTarget,
  buildAccountPipeline,
  buildContactPipeline,
  buildTaskPipeline,
} = require('../../scripts/stage-8-preflight');

const localUri = 'mongodb://localhost:27017/marketpulse?directConnection=true';
const target = validateTarget(localUri, 'development');

function accountCounts(overrides = {}) {
  return { accountCount: 0, incompatibleAccountStatusCount: 0, accountsMissingDuplicateKeys: 0, ...overrides };
}

function contactCounts(overrides = {}) {
  return {
    contactCount: 0,
    incompatibleContactLifecycleStageCount: 0,
    contactsMissingAccountReferenceCount: 0,
    contactsWithDanglingAccountReferenceCount: 0,
    ...overrides,
  };
}

function taskCounts(overrides = {}) {
  return {
    taskCount: 0,
    incompatibleTaskStatusCount: 0,
    tasksMissingAssigneeCount: 0,
    tasksWithDanglingAssigneeCount: 0,
    tasksWithInactiveAssigneeCount: 0,
    tasksWithMissingAssigneeIsActiveCount: 0,
    tasksWithInvalidAssigneeIsActiveCount: 0,
    tasksMissingCreatorCount: 0,
    tasksWithDanglingCreatorCount: 0,
    tasksWithDanglingAccountReferenceCount: 0,
    tasksWithDanglingContactReferenceCount: 0,
    tasksWithInconsistentAccountContactCount: 0,
    ...overrides,
  };
}

function createMockDatabase({ collections = ['accounts', 'contacts', 'tasks'], rows = {}, failCollection } = {}) {
  const calls = [];
  const db = {
    listCollections: (filter, options) => {
      calls.push({ method: 'listCollections', filter, options });
      return { toArray: async () => collections.map((name) => ({ name })) };
    },
    collection: (name) => ({
      aggregate: (pipeline, options) => {
        calls.push({ method: 'aggregate', name, pipeline, options });
        return {
          toArray: async () => {
            if (name === failCollection) throw new Error('private mongodb://user:secret@host/private');
            if (rows[name] === undefined) return [];
            return Array.isArray(rows[name]) ? rows[name] : [rows[name]];
          },
        };
      },
      insertOne: () => { throw new Error('writes are forbidden'); },
      updateOne: () => { throw new Error('writes are forbidden'); },
      deleteOne: () => { throw new Error('writes are forbidden'); },
      bulkWrite: () => { throw new Error('writes are forbidden'); },
    }),
  };
  return { db, calls };
}

async function runMock({ database, connectionError, ...options } = {}) {
  let connectCalls = 0;
  let disconnectCalls = 0;
  const report = await runPreflight({
    uri: localUri,
    nodeEnv: 'development',
    confirmation: target.confirmation,
    connect: async () => {
      connectCalls += 1;
      if (connectionError) throw connectionError;
    },
    getDatabase: () => database,
    disconnect: async () => { disconnectCalls += 1; },
    ...options,
  });
  return { report, connectCalls, disconnectCalls };
}

async function validationError(model, value) {
  try { await new model(value).validate(); } catch (error) { return error; }
  assert.fail(`Expected ${model.modelName} validation to fail.`);
}

test('accounts validate approved lifecycle values and derive hidden duplicate keys', async () => {
  const account = new models.Account({ name: '  Northstar   Labs ', website: 'https://www.Example.com/path', status: 'prospect' });
  await account.validate();
  assert.equal(account.nameKey, 'northstar labs');
  assert.equal(account.websiteHostKey, 'example.com');
  assert.equal(account.toJSON().nameKey, undefined);
  assert.ok((await validationError(models.Account, { name: 'Unknown', status: 'new' })).errors.status);
});

test('contacts enforce lifecycle values without a unique email index', async () => {
  const contact = new models.Contact({ accountId: new mongoose.Types.ObjectId(), firstName: 'Ada', lastName: 'Lovelace', email: ' ADA@example.com ', lifecycleStage: 'lead' });
  await contact.validate();
  assert.equal(contact.email, 'ada@example.com');
  assert.ok((await validationError(models.Contact, { accountId: new mongoose.Types.ObjectId(), firstName: 'Ada', lastName: 'Lovelace', lifecycleStage: 'prospect' })).errors.lifecycleStage);
  const emailIndex = models.Contact.schema.indexes().find(([keys]) => keys.email === 1);
  assert.ok(emailIndex);
  assert.notEqual(emailIndex[1]?.unique, true);
});

test('tasks require an assignee and enforce approved status and priority values', async () => {
  const base = { title: 'Follow up', createdByUserId: new mongoose.Types.ObjectId(), assignedToUserId: new mongoose.Types.ObjectId() };
  const task = new models.Task(base);
  await task.validate();
  assert.equal(task.status, 'open');
  assert.equal(task.priority, 'normal');
  assert.ok((await validationError(models.Task, { ...base, assignedToUserId: undefined })).errors.assignedToUserId);
  assert.ok((await validationError(models.Task, { ...base, priority: 'urgent' })).errors.priority);
});

test('manual activity requires a summary and defaults its occurrence time', async () => {
  const event = new models.ActivityEvent({ eventType: 'note', accountId: new mongoose.Types.ObjectId(), createdByUserId: new mongoose.Types.ObjectId(), summary: 'Discovery call' });
  await event.validate();
  assert.ok(event.occurredAt instanceof Date);
  assert.ok((await validationError(models.ActivityEvent, { eventType: 'meeting', accountId: new mongoose.Types.ObjectId() })).errors.summary);
  assert.equal(models.ActivityEvent.schema.path('summary').options.immutable, true);
});

test('preflight aggregation schemas cover lifecycle, duplicate, assignee, creator, and relationship checks', () => {
  const accountPipeline = buildAccountPipeline();
  assert.deepEqual(Object.keys(accountPipeline[0].$project).sort(), ['_id', 'hasWebsite', 'nameKey', 'status', 'websiteHostKey'].sort());
  assert.ok(Object.hasOwn(accountPipeline.at(-1).$group, 'incompatibleAccountStatusCount'));
  assert.ok(Object.hasOwn(accountPipeline.at(-1).$group, 'accountsMissingDuplicateKeys'));

  const contactPipeline = buildContactPipeline();
  assert.deepEqual(Object.keys(contactPipeline[0].$project).sort(), ['_id', 'accountId', 'lifecycleStage'].sort());
  assert.equal(contactPipeline[1].$lookup.from, 'accounts');
  assert.deepEqual(contactPipeline[1].$lookup.pipeline.at(-1).$project, { _id: 1 });
  assert.ok(Object.hasOwn(contactPipeline.at(-1).$group, 'contactsMissingAccountReferenceCount'));
  assert.ok(Object.hasOwn(contactPipeline.at(-1).$group, 'contactsWithDanglingAccountReferenceCount'));

  const taskPipeline = buildTaskPipeline();
  assert.deepEqual(Object.keys(taskPipeline[0].$project).sort(), ['_id', 'status', 'assignedToUserId', 'createdByUserId', 'accountId', 'contactId'].sort());
  assert.deepEqual(taskPipeline.slice(1, 5).map((stage) => stage.$lookup.from), ['users', 'users', 'accounts', 'contacts']);
  assert.deepEqual(taskPipeline[1].$lookup.pipeline.at(-1).$project, { _id: 1, isActive: 1 });
  assert.deepEqual(taskPipeline[2].$lookup.pipeline.at(-1).$project, { _id: 1 });
  assert.deepEqual(taskPipeline[3].$lookup.pipeline.at(-1).$project, { _id: 1 });
  assert.deepEqual(taskPipeline[4].$lookup.pipeline.at(-1).$project, { _id: 1, accountId: 1 });
  const taskGroup = taskPipeline.at(-1).$group;
  for (const key of Object.keys(taskCounts())) assert.ok(Object.hasOwn(taskGroup, key), `pipeline must compute ${key}`);
  assert.equal(JSON.stringify(taskPipeline).includes('archivedAt'), false, 'archived targets remain valid historical references');
  assert.equal(JSON.stringify(taskPipeline).includes('email'), false);
  assert.equal(JSON.stringify(taskPipeline).includes('phone'), false);
  assert.deepEqual(taskGroup.tasksWithDanglingAccountReferenceCount.$sum.$cond[0].$and[0], { $ne: [{ $ifNull: ['$accountId', null] }, null] }, 'absent optional account references are not dangling');
  assert.deepEqual(taskGroup.tasksWithDanglingContactReferenceCount.$sum.$cond[0].$and[0], { $ne: [{ $ifNull: ['$contactId', null] }, null] }, 'absent optional contact references are not dangling');
  assert.deepEqual(taskGroup.tasksWithInconsistentAccountContactCount.$sum.$cond[0].$and.slice(0, 2), [
    { $ne: [{ $ifNull: ['$accountId', null] }, null] },
    { $ne: [{ $ifNull: ['$contactId', null] }, null] },
  ], 'consistency is checked only when both optional references are supplied');
});

test('mocked aggregates report every compatibility category as counts only', async () => {
  const { db, calls } = createMockDatabase({
    rows: {
      accounts: accountCounts({ accountCount: 4, incompatibleAccountStatusCount: 1, accountsMissingDuplicateKeys: 1 }),
      contacts: contactCounts({ contactCount: 5, incompatibleContactLifecycleStageCount: 1, contactsMissingAccountReferenceCount: 1, contactsWithDanglingAccountReferenceCount: 1 }),
      tasks: taskCounts({
        taskCount: 8,
        incompatibleTaskStatusCount: 1,
        tasksMissingAssigneeCount: 1,
        tasksWithDanglingAssigneeCount: 1,
        tasksWithInactiveAssigneeCount: 1,
        tasksWithMissingAssigneeIsActiveCount: 1,
        tasksWithInvalidAssigneeIsActiveCount: 1,
        tasksMissingCreatorCount: 1,
        tasksWithDanglingCreatorCount: 1,
        tasksWithDanglingAccountReferenceCount: 1,
        tasksWithDanglingContactReferenceCount: 1,
        tasksWithInconsistentAccountContactCount: 1,
      }),
    },
  });
  const { report, connectCalls, disconnectCalls } = await runMock({ database: db });
  assert.equal(connectCalls, 1);
  assert.equal(disconnectCalls, 1);
  assert.equal(report.tasksWithMissingAssigneeIsActiveCount, 1, 'missing isActive remains a separate unresolved category');
  assert.equal(report.tasksWithInactiveAssigneeCount, 1);
  assert.equal(report.tasksWithInvalidAssigneeIsActiveCount, 1);
  assert.equal(report.contactsWithDanglingAccountReferenceCount, 1);
  assert.equal(report.tasksWithInconsistentAccountContactCount, 1);
  assert.equal(report.readOnly, true);
  assert.deepEqual(calls.filter((call) => call.method === 'aggregate').map((call) => call.name).sort(), ['accounts', 'contacts', 'tasks']);
  assert.equal(JSON.stringify(report).includes('email'), false);
  assert.equal(JSON.stringify(report).includes('phone'), false);
  assert.equal(JSON.stringify(report).includes('customer name'), false);
  assert.equal(Object.values(report).some((value) => value && typeof value === 'object' && !Array.isArray(value)), false);
});

test('empty or absent collections produce complete zero-count reports', async () => {
  const emptyDb = createMockDatabase({ rows: { accounts: [], contacts: [], tasks: [] } });
  const empty = await runMock({ database: emptyDb.db });
  for (const [key, value] of Object.entries(empty.report)) {
    if (key.endsWith('Count')) assert.equal(value, 0, `${key} should be zero`);
  }

  const absentDb = createMockDatabase({ collections: [], rows: {} });
  const absent = await runMock({ database: absentDb.db });
  assert.equal(absentDb.calls.some((call) => call.method === 'aggregate'), false);
  for (const [key, value] of Object.entries(absent.report)) {
    if (key.endsWith('Count')) assert.equal(value, 0, `${key} should be zero when collection is absent`);
  }
});

test('aggregate failures are sanitized and do not return partial reports', async () => {
  const { db, calls } = createMockDatabase({
    rows: { accounts: accountCounts({ accountCount: 8 }), contacts: contactCounts(), tasks: taskCounts() },
    failCollection: 'tasks',
  });
  let disconnectCalls = 0;
  await assert.rejects(runPreflight({
    uri: localUri,
    nodeEnv: 'development',
    confirmation: target.confirmation,
    connect: async () => {},
    getDatabase: () => db,
    disconnect: async () => { disconnectCalls += 1; },
  }), (error) => {
    assert.match(error.message, /no complete report was produced/);
    assert.match(error.message, /compatibility remains undetermined/);
    assert.equal(error.message.includes('secret'), false);
    assert.equal(error.message.includes('mongodb://'), false);
    assert.equal(JSON.stringify(error).includes('customer name'), false);
    return true;
  });
  assert.equal(disconnectCalls, 1);
  assert.equal(calls.filter((call) => call.method === 'aggregate').length, 3);
});

test('collection-list failure is sanitized and no report is emitted', async () => {
  const db = {
    listCollections: () => ({ toArray: async () => { throw new Error('private mongodb://user:secret@host/private'); } }),
  };
  await assert.rejects(runPreflight({
    uri: localUri,
    nodeEnv: 'development',
    confirmation: target.confirmation,
    connect: async () => {},
    getDatabase: () => db,
    disconnect: async () => {},
  }), (error) => {
    assert.match(error.message, /compatibility remains undetermined/);
    assert.equal(error.message.includes('secret'), false);
    assert.equal(error.message.includes('mongodb://'), false);
    return true;
  });
});

test('preflight performs aggregate reads only and never invokes write operations', async () => {
  const { db, calls } = createMockDatabase({ rows: { accounts: accountCounts(), contacts: contactCounts(), tasks: taskCounts() } });
  await runMock({ database: db });
  assert.deepEqual(calls.map((call) => call.method), ['listCollections', 'aggregate', 'aggregate', 'aggregate']);
  for (const call of calls.filter((item) => item.method === 'aggregate')) {
    assert.deepEqual(call.options, { allowDiskUse: false, maxTimeMS: 60000 });
  }
});

test('local-only URI and target confirmation guards remain fail-closed', async () => {
  assert.equal(validateTarget(localUri, 'development').identity, 'localhost:27017/marketpulse');
  assert.equal(validateTarget('mongodb://127.0.0.2:27018/marketpulse_local?directConnection=true', 'development').identity, '127.0.0.2:27018/marketpulse_local');
  assert.equal(validateTarget('mongodb://[::1]:27019/marketpulse_dev?directConnection=true', 'development').identity, '[::1]:27019/marketpulse_dev');

  for (const [uri, environment] of [
    [localUri, 'production'],
    [localUri, undefined],
    ['', 'development'],
    ['mongodb://[not-an-ip]/marketpulse?directConnection=true', 'development'],
    ['mongodb+srv://cluster.example/marketpulse', 'development'],
    ['mongodb://localhost/marketpulse', 'development'],
    ['mongodb://localhost/marketpulse?directConnection=true&replicaSet=rs0', 'development'],
    ['mongodb://db.example.test/marketpulse_dev?directConnection=true', 'development'],
    ['mongodb://marketpulse.localhost/marketpulse?directConnection=true', 'development'],
    ['mongodb://localhost,127.0.0.1/marketpulse?directConnection=true', 'development'],
    ['mongodb://localhost/marketpulse_prod?directConnection=true', 'development'],
    ['mongodb://localhost/MarketPulse?directConnection=true', 'development'],
  ]) {
    assert.throws(() => validateTarget(uri, environment));
    let connectCalls = 0;
    await assert.rejects(runPreflight({ uri, nodeEnv: environment, confirmation: target.confirmation, connect: async () => { connectCalls += 1; } }));
    assert.equal(connectCalls, 0, 'invalid targets must be rejected before a connection attempt');
  }

  let connectCalls = 0;
  await assert.rejects(runPreflight({ uri: localUri, nodeEnv: 'development', connect: async () => { connectCalls += 1; } }), /confirmation/);
  await assert.rejects(runPreflight({ uri: localUri, nodeEnv: 'development', confirmation: 'READ ONLY localhost:27017/marketpulse_dev', connect: async () => { connectCalls += 1; } }), /confirmation/);
  assert.equal(connectCalls, 0);
});

test('connection failures redact driver details and do not start scans', async () => {
  let disconnectCalls = 0;
  await assert.rejects(runPreflight({
    uri: 'mongodb://user_name:verySecret%40value@localhost:27017/marketpulse?directConnection=true',
    nodeEnv: 'development',
    confirmation: target.confirmation,
    connect: async () => { throw new Error('driver includes mongodb://user_name:verySecret@localhost'); },
    getDatabase: () => { throw new Error('must not scan after failed connect'); },
    disconnect: async () => { disconnectCalls += 1; },
  }), (error) => {
    assert.match(error.message, /connection details withheld/);
    assert.equal(error.message.includes('verySecret'), false);
    assert.equal(error.message.includes('mongodb://'), false);
    return true;
  });
  assert.equal(disconnectCalls, 0);
});
