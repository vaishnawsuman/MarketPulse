'use strict';

const mongoose = require('mongoose');
const net = require('node:net');

const ACCOUNT_STATUSES = ['prospect', 'qualified', 'customer', 'inactive'];
const CONTACT_LIFECYCLE_STAGES = ['lead', 'qualified', 'customer', 'inactive'];
const TASK_STATUSES = ['open', 'in_progress', 'completed', 'cancelled'];
const APPROVED_DATABASE_NAMES = new Set(['marketpulse', 'marketpulse_local', 'marketpulse_dev', 'marketpulse_development']);
const ALLOWED_QUERY_OPTIONS = new Set([
  'directConnection', 'authSource', 'authMechanism', 'tls', 'tlsCAFile',
  'tlsCertificateKeyFile', 'appName',
]);
const AGGREGATE_OPTIONS = Object.freeze({ allowDiskUse: false, maxTimeMS: 60000 });
const ISSUE_COUNT_KEYS = Object.freeze([
  'incompatibleAccountStatusCount',
  'accountsMissingDuplicateKeys',
  'incompatibleContactLifecycleStageCount',
  'contactsMissingAccountReferenceCount',
  'contactsWithDanglingAccountReferenceCount',
  'incompatibleTaskStatusCount',
  'tasksMissingAssigneeCount',
  'tasksWithDanglingAssigneeCount',
  'tasksWithInactiveAssigneeCount',
  'tasksWithMissingAssigneeIsActiveCount',
  'tasksWithInvalidAssigneeIsActiveCount',
  'tasksMissingCreatorCount',
  'tasksWithDanglingCreatorCount',
  'tasksWithDanglingAccountReferenceCount',
  'tasksWithDanglingContactReferenceCount',
  'tasksWithInconsistentAccountContactCount',
]);

const ACCOUNT_ZERO_COUNTS = Object.freeze({
  accountCount: 0,
  incompatibleAccountStatusCount: 0,
  accountsMissingDuplicateKeys: 0,
});
const CONTACT_ZERO_COUNTS = Object.freeze({
  contactCount: 0,
  incompatibleContactLifecycleStageCount: 0,
  contactsMissingAccountReferenceCount: 0,
  contactsWithDanglingAccountReferenceCount: 0,
});
const TASK_ZERO_COUNTS = Object.freeze({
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
});

function fail(message) {
  throw new Error(message);
}

function isPresent(path) {
  return { $ne: [{ $ifNull: [path, null] }, null] };
}

function isAbsent(path) {
  return { $eq: [{ $ifNull: [path, null] }, null] };
}

function countIf(condition) {
  return { $sum: { $cond: [condition, 1, 0] } };
}

function buildAccountPipeline() {
  return [
    {
      $project: {
        _id: 0,
        status: 1,
        nameKey: 1,
        websiteHostKey: 1,
        hasWebsite: { $and: [isPresent('$website'), { $ne: ['$website', ''] }] },
      },
    },
    {
      $group: {
        _id: null,
        accountCount: { $sum: 1 },
        incompatibleAccountStatusCount: countIf({ $not: [{ $in: ['$status', ACCOUNT_STATUSES] }] }),
        accountsMissingDuplicateKeys: countIf({
          $or: [
            { $or: [isAbsent('$nameKey'), { $eq: ['$nameKey', ''] }] },
            { $and: ['$hasWebsite', { $or: [isAbsent('$websiteHostKey'), { $eq: ['$websiteHostKey', ''] }] }] },
          ],
        }),
      },
    },
  ];
}

function buildContactPipeline() {
  return [
    { $project: { _id: 0, lifecycleStage: 1, accountId: 1 } },
    {
      $lookup: {
        from: 'accounts',
        localField: 'accountId',
        foreignField: '_id',
        pipeline: [{ $match: { _id: { $ne: null } } }, { $project: { _id: 1 } }],
        as: 'accountMatch',
      },
    },
    {
      $group: {
        _id: null,
        contactCount: { $sum: 1 },
        incompatibleContactLifecycleStageCount: countIf({ $not: [{ $in: ['$lifecycleStage', CONTACT_LIFECYCLE_STAGES] }] }),
        contactsMissingAccountReferenceCount: countIf(isAbsent('$accountId')),
        contactsWithDanglingAccountReferenceCount: countIf({
          $and: [isPresent('$accountId'), { $eq: [{ $size: '$accountMatch' }, 0] }],
        }),
      },
    },
  ];
}

function lookupById(from, localField, as, projection) {
  return {
    $lookup: {
      from,
      localField,
      foreignField: '_id',
      pipeline: [{ $match: { _id: { $ne: null } } }, { $project: projection }],
      as,
    },
  };
}

function buildTaskPipeline() {
  const hasAssignee = isPresent('$assignedToUserId');
  const hasCreator = isPresent('$createdByUserId');
  const hasAccount = isPresent('$accountId');
  const hasContact = isPresent('$contactId');
  const assigneeIsActive = { $arrayElemAt: ['$assigneeMatch.isActive', 0] };
  const assigneeExists = { $gt: [{ $size: '$assigneeMatch' }, 0] };
  const contactExists = { $gt: [{ $size: '$contactMatch' }, 0] };

  return [
    { $project: { _id: 0, status: 1, assignedToUserId: 1, createdByUserId: 1, accountId: 1, contactId: 1 } },
    lookupById('users', 'assignedToUserId', 'assigneeMatch', { _id: 1, isActive: 1 }),
    lookupById('users', 'createdByUserId', 'creatorMatch', { _id: 1 }),
    lookupById('accounts', 'accountId', 'accountMatch', { _id: 1 }),
    lookupById('contacts', 'contactId', 'contactMatch', { _id: 1, accountId: 1 }),
    {
      $group: {
        _id: null,
        taskCount: { $sum: 1 },
        incompatibleTaskStatusCount: countIf({ $not: [{ $in: ['$status', TASK_STATUSES] }] }),
        tasksMissingAssigneeCount: countIf({ $not: [hasAssignee] }),
        tasksWithDanglingAssigneeCount: countIf({
          $and: [hasAssignee, { $eq: [{ $size: '$assigneeMatch' }, 0] }],
        }),
        tasksWithInactiveAssigneeCount: countIf({
          $and: [assigneeExists, { $eq: [assigneeIsActive, false] }],
        }),
        tasksWithMissingAssigneeIsActiveCount: countIf({
          $and: [assigneeExists, isAbsent(assigneeIsActive)],
        }),
        tasksWithInvalidAssigneeIsActiveCount: countIf({
          $and: [
            assigneeExists,
            isPresent(assigneeIsActive),
            { $not: [{ $in: [assigneeIsActive, [true, false]] }] },
          ],
        }),
        tasksMissingCreatorCount: countIf({ $not: [hasCreator] }),
        tasksWithDanglingCreatorCount: countIf({
          $and: [hasCreator, { $eq: [{ $size: '$creatorMatch' }, 0] }],
        }),
        tasksWithDanglingAccountReferenceCount: countIf({
          $and: [hasAccount, { $eq: [{ $size: '$accountMatch' }, 0] }],
        }),
        tasksWithDanglingContactReferenceCount: countIf({
          $and: [hasContact, { $eq: [{ $size: '$contactMatch' }, 0] }],
        }),
        tasksWithInconsistentAccountContactCount: countIf({
          $and: [
            hasAccount,
            hasContact,
            contactExists,
            { $ne: [{ $arrayElemAt: ['$contactMatch.accountId', 0] }, '$accountId'] },
          ],
        }),
      },
    },
  ];
}

function validateTarget(uri, nodeEnv = process.env.NODE_ENV) {
  if (nodeEnv === 'production') fail('Preflight refuses to run when NODE_ENV=production.');
  if (nodeEnv !== 'development') fail('Preflight requires NODE_ENV=development.');
  if (typeof uri !== 'string' || !uri.trim()) fail('MONGODB_URI is required for the read-only preflight.');

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    fail('MONGODB_URI is malformed or unsupported.');
  }
  if (parsed.protocol !== 'mongodb:' || parsed.hash) fail('Only a standard single-host mongodb:// URI is supported.');
  if (!parsed.hostname || parsed.host.includes(',')) fail('A single local MongoDB host is required.');

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isLocalhost = hostname === 'localhost';
  const ipVersion = net.isIP(hostname);
  const isLoopbackIp = (ipVersion === 4 && Number(hostname.split('.')[0]) === 127)
    || (ipVersion === 6 && hostname === '::1');
  if (!isLocalhost && !isLoopbackIp) fail('Remote and ambiguous MongoDB hosts are not permitted.');

  const path = parsed.pathname;
  if (!path || !path.startsWith('/') || path.length < 2 || path.slice(1).includes('/')) {
    fail('MONGODB_URI must identify exactly one database name.');
  }
  let databaseName;
  try {
    databaseName = decodeURIComponent(path.slice(1));
  } catch {
    fail('MONGODB_URI database name is malformed.');
  }
  if (!/^[A-Za-z0-9_-]+$/.test(databaseName) || !APPROVED_DATABASE_NAMES.has(databaseName)) {
    fail('Database name is not an approved MarketPulse local-development name.');
  }

  const optionNames = [...parsed.searchParams.keys()];
  if (optionNames.some((name) => !ALLOWED_QUERY_OPTIONS.has(name))) fail('MONGODB_URI contains an unsupported option.');
  if (new Set(optionNames).size !== optionNames.length) fail('MONGODB_URI contains duplicate options.');
  if (parsed.searchParams.get('directConnection') !== 'true') {
    fail('MONGODB_URI must set directConnection=true to prevent remote topology discovery.');
  }

  const host = hostname.includes(':') ? `[${hostname}]` : hostname;
  const port = parsed.port || '27017';
  const identity = `${host}:${port}/${databaseName}`;
  return { databaseName, host, port, identity, confirmation: `READ ONLY ${identity}` };
}

function zeroCounts(counts) {
  return { ...counts };
}

async function runAggregate(db, collections, collectionName, pipeline, emptyCounts) {
  if (!collections.has(collectionName)) return zeroCounts(emptyCounts);
  const rows = await db.collection(collectionName).aggregate(pipeline, AGGREGATE_OPTIONS).toArray();
  if (rows.length > 1) throw new Error('Unexpected aggregate result shape.');
  const result = rows[0] || {};
  return Object.fromEntries(Object.keys(emptyCounts).map((key) => {
    const value = result[key] ?? 0;
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid aggregate count result.');
    return [key, value];
  }));
}

async function runPreflight({
  uri = process.env.MONGODB_URI,
  nodeEnv = process.env.NODE_ENV,
  confirmation,
  connect = (connectionString, options) => mongoose.connect(connectionString, options),
  getDatabase = () => mongoose.connection.db,
  disconnect = () => mongoose.disconnect(),
} = {}) {
  const target = validateTarget(uri, nodeEnv);
  if (confirmation !== target.confirmation) fail('Explicit target confirmation did not match the sanitized target identity.');

  try {
    await connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch {
    fail(`Could not connect to approved local target ${target.identity}; connection details withheld.`);
  }

  try {
    const db = getDatabase();
    const collections = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name));
    const [accounts, contacts, tasks] = await Promise.all([
      runAggregate(db, collections, 'accounts', buildAccountPipeline(), ACCOUNT_ZERO_COUNTS),
      runAggregate(db, collections, 'contacts', buildContactPipeline(), CONTACT_ZERO_COUNTS),
      runAggregate(db, collections, 'tasks', buildTaskPipeline(), TASK_ZERO_COUNTS),
    ]);
    return {
      host: target.host,
      databaseName: target.databaseName,
      target: target.identity,
      readOnly: true,
      ...accounts,
      ...contacts,
      ...tasks,
    };
  } catch {
    fail(`Read-only compatibility scan failed for approved local target ${target.identity}; no complete report was produced and compatibility remains undetermined.`);
  } finally {
    await Promise.resolve().then(disconnect).catch(() => {});
  }
}

async function main() {
  let target;
  try {
    target = validateTarget(process.env.MONGODB_URI, process.env.NODE_ENV);
  } catch (error) {
    process.stderr.write(`Stage 8 preflight refused: ${error.message}\n`);
    process.exitCode = 1;
    return;
  }

  process.stdout.write(`Read-only local preflight target: ${target.identity}\n`);
  const readline = require('node:readline/promises');
  const { stdin, stdout } = require('node:process');
  const prompt = readline.createInterface({ input: stdin, output: stdout });
  let confirmation;
  try {
    confirmation = await prompt.question(`Type "${target.confirmation}" to continue: `);
  } finally {
    prompt.close();
  }

  try {
    const report = await runPreflight({ confirmation });
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    const hasIssues = ISSUE_COUNT_KEYS.some((key) => report[key] > 0);
    if (hasIssues) process.exitCode = 2;
  } catch (error) {
    process.stderr.write(`Stage 8 preflight not completed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = {
  runPreflight,
  validateTarget,
  buildAccountPipeline,
  buildContactPipeline,
  buildTaskPipeline,
};
