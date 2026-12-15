'use strict';

const { Account, Contact, Task, User } = require('../../database/models');
const { badRequest, notFound, parseId, parsePagination, parseBoolean, parseSearch, parseDate, serialize, pickAllowed } = require('../business/http');
const { TASK_STATUSES, TASK_PRIORITIES } = require('../../database/models/task.model');

const WRITABLE = ['title', 'description', 'status', 'priority', 'dueAt', 'assignedToUserId', 'accountId', 'contactId'];
const OPEN_STATUSES = ['open', 'in_progress'];

function validateFields(body, isCreate = false) {
  const data = pickAllowed(body, WRITABLE);
  if (isCreate && (typeof data.title !== 'string' || !data.title.trim())) badRequest('title is required.');
  if (isCreate && !data.assignedToUserId) badRequest('assignedToUserId is required.');
  if (data.status !== undefined && !TASK_STATUSES.includes(data.status)) badRequest('status is invalid.');
  if (data.priority !== undefined && data.priority !== null && !TASK_PRIORITIES.includes(data.priority)) badRequest('priority is invalid.');
  if (data.assignedToUserId !== undefined && data.assignedToUserId !== null) parseId(data.assignedToUserId, 'assignedToUserId');
  for (const field of ['accountId', 'contactId']) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== '') parseId(data[field], field);
    if (data[field] === '') data[field] = null;
  }
  for (const field of ['title', 'description']) {
    if (data[field] !== undefined && data[field] !== null && typeof data[field] !== 'string') badRequest(`${field} must be a string.`);
  }
  if (data.dueAt !== undefined) data.dueAt = parseDate(data.dueAt, 'dueAt', { optional: true });
  return data;
}

async function requireActiveUser(value) {
  const userId = parseId(String(value), 'assignedToUserId');
  const user = await User.findOne({ _id: userId, isActive: true }).select('_id');
  if (!user) badRequest('assignedToUserId must identify an active user.', 'INVALID_USER_REFERENCE');
  return user._id;
}

async function validateRelationships(data, existing) {
  const targetAccountId = Object.hasOwn(data, 'accountId') ? data.accountId : existing?.accountId;
  const targetContactId = Object.hasOwn(data, 'contactId') ? data.contactId : existing?.contactId;
  const accountChanged = Object.hasOwn(data, 'accountId') && String(data.accountId || '') !== String(existing?.accountId || '');
  const contactChanged = Object.hasOwn(data, 'contactId') && String(data.contactId || '') !== String(existing?.contactId || '');
  const isCreate = !existing;
  let contact = null;
  let account = null;
  if (targetContactId) {
    contact = await Contact.findById(targetContactId).select('accountId archivedAt');
    if (!contact) badRequest('contactId must identify an existing contact.', 'INVALID_CONTACT_REFERENCE');
    if ((isCreate || contactChanged) && contact.archivedAt) badRequest('New task relationships cannot use an archived contact.', 'ARCHIVED_REFERENCE');
  }
  if (targetAccountId) {
    account = await Account.findById(targetAccountId).select('archivedAt');
    if (!account) badRequest('accountId must identify an existing account.', 'INVALID_ACCOUNT_REFERENCE');
    if ((isCreate || accountChanged) && account.archivedAt) badRequest('New task relationships cannot use an archived account.', 'ARCHIVED_REFERENCE');
  }
  if (!isCreate && contactChanged && targetContactId && targetAccountId && account?.archivedAt) {
    badRequest('New task relationships cannot use an archived account.', 'ARCHIVED_REFERENCE');
  }
  if (!isCreate && accountChanged && targetAccountId && targetContactId && contact?.archivedAt) {
    badRequest('New task relationships cannot use an archived contact.', 'ARCHIVED_REFERENCE');
  }
  if (targetAccountId && targetContactId && contact && String(contact.accountId) !== String(targetAccountId)) {
    badRequest('contactId does not belong to accountId.', 'INCONSISTENT_RELATIONSHIP');
  }
}

async function list(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const includeArchived = parseBoolean(query.includeArchived, 'includeArchived');
  const search = parseSearch(query.search);
  const filter = includeArchived ? {} : { archivedAt: null };
  if (query.status) {
    if (!TASK_STATUSES.includes(query.status)) badRequest('status filter is invalid.');
    filter.status = query.status;
  }
  if (query.assignedToUserId) filter.assignedToUserId = parseId(query.assignedToUserId, 'assignedToUserId');
  if (query.accountId) filter.accountId = parseId(query.accountId, 'accountId');
  if (query.contactId) filter.contactId = parseId(query.contactId, 'contactId');
  if (query.overdue !== undefined && parseBoolean(query.overdue, 'overdue')) {
    if (query.status && !OPEN_STATUSES.includes(query.status)) badRequest('overdue can only be combined with open task statuses.');
    filter.status = { $in: OPEN_STATUSES };
    filter.dueAt = { $lt: new Date() };
  }
  if (search) filter.title = search;
  const [items, total] = await Promise.all([
    Task.find(filter).sort({ dueAt: 1, _id: 1 }).skip(skip).limit(limit).populate('assignedToUserId', 'name').populate('createdByUserId', 'name').populate('accountId', 'name status archivedAt').populate('contactId', 'firstName lastName email archivedAt').lean(),
    Task.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

async function findById(value) {
  const task = await Task.findById(parseId(value)).populate('assignedToUserId', 'name').populate('createdByUserId', 'name').populate('accountId', 'name status archivedAt').populate('contactId', 'firstName lastName email archivedAt');
  if (!task) notFound('Task');
  return serialize(task);
}

async function create(input, actorId) {
  const data = validateFields(input, true);
  data.assignedToUserId = await requireActiveUser(data.assignedToUserId);
  await validateRelationships(data);
  if (data.status === 'completed') data.completedAt = new Date();
  const task = await Task.create({ ...data, createdByUserId: actorId });
  return serialize(task);
}

async function update(value, input) {
  const task = await Task.findById(parseId(value));
  if (!task) notFound('Task');
  const data = validateFields(input);
  if (!Object.keys(data).length) badRequest('At least one field is required.');
  const assignmentChanged = Object.hasOwn(data, 'assignedToUserId') && String(data.assignedToUserId || '') !== String(task.assignedToUserId || '');
  const accountChanged = Object.hasOwn(data, 'accountId') && String(data.accountId || '') !== String(task.accountId || '');
  const contactChanged = Object.hasOwn(data, 'contactId') && String(data.contactId || '') !== String(task.contactId || '');
  if (task.archivedAt && (assignmentChanged || accountChanged || contactChanged)) badRequest('Restore the task before changing its assignment or relationships.', 'ARCHIVED_RECORD');
  if (Object.hasOwn(data, 'assignedToUserId')) data.assignedToUserId = await requireActiveUser(data.assignedToUserId);
  await validateRelationships(data, task);
  Object.assign(task, data);
  if (data.status === 'completed' && task.completedAt == null) task.completedAt = new Date();
  if (data.status === 'open' || data.status === 'in_progress' || data.status === 'cancelled') task.completedAt = undefined;
  await task.save();
  return serialize(task);
}

async function setArchived(value, archived) {
  const task = await Task.findById(parseId(value));
  if (!task) notFound('Task');
  task.archivedAt = archived ? (task.archivedAt || new Date()) : undefined;
  await task.save();
  return serialize(task);
}

module.exports = { list, findById, create, update, setArchived, validateRelationships };
