'use strict';

const { Account, Contact, User } = require('../../database/models');
const { badRequest, notFound, parseId, parsePagination, parseBoolean, parseSearch, serialize, pickAllowed } = require('../business/http');
const { CONTACT_LIFECYCLE_STAGES } = require('../../database/models/contact.model');

const WRITABLE = ['accountId', 'firstName', 'lastName', 'email', 'phone', 'jobTitle', 'lifecycleStage', 'ownerUserId'];

function validateFields(body, isCreate = false) {
  const data = pickAllowed(body, WRITABLE);
  if (isCreate && !data.accountId) badRequest('accountId is required.');
  if (isCreate && (typeof data.firstName !== 'string' || !data.firstName.trim())) badRequest('firstName is required.');
  if (isCreate && (typeof data.lastName !== 'string' || !data.lastName.trim())) badRequest('lastName is required.');
  if (isCreate && !data.lifecycleStage) badRequest('lifecycleStage is required.');
  if (data.accountId !== undefined && data.accountId !== null) parseId(data.accountId, 'accountId');
  if (data.ownerUserId !== undefined && data.ownerUserId !== null && data.ownerUserId !== '') parseId(data.ownerUserId, 'ownerUserId');
  if (data.ownerUserId === '') data.ownerUserId = null;
  if (data.lifecycleStage !== undefined && !CONTACT_LIFECYCLE_STAGES.includes(data.lifecycleStage)) badRequest('lifecycleStage is invalid.');
  for (const field of ['firstName', 'lastName', 'email', 'phone', 'jobTitle']) {
    if (data[field] !== undefined && data[field] !== null && typeof data[field] !== 'string') badRequest(`${field} must be a string.`);
  }
  if (typeof data.email === 'string') data.email = data.email.trim().toLowerCase() || undefined;
  return data;
}

async function requireActiveAccount(accountId) {
  const account = await Account.findOne({ _id: accountId, archivedAt: null }).select('_id');
  if (!account) badRequest('accountId must identify an active account.', 'INVALID_ACCOUNT_REFERENCE');
  return account._id;
}

async function requireActiveOwner(ownerUserId) {
  if (!ownerUserId) return null;
  const user = await User.findOne({ _id: ownerUserId, isActive: true }).select('_id');
  if (!user) badRequest('ownerUserId must identify an active user.', 'INVALID_USER_REFERENCE');
  return user._id;
}

async function list(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const includeArchived = parseBoolean(query.includeArchived, 'includeArchived');
  const search = parseSearch(query.search);
  const filter = includeArchived ? {} : { archivedAt: null };
  if (query.accountId) filter.accountId = parseId(query.accountId, 'accountId');
  if (query.lifecycleStage) {
    if (!CONTACT_LIFECYCLE_STAGES.includes(query.lifecycleStage)) badRequest('lifecycleStage filter is invalid.');
    filter.lifecycleStage = query.lifecycleStage;
  }
  if (query.ownerUserId) filter.ownerUserId = parseId(query.ownerUserId, 'ownerUserId');
  if (search) filter.$or = [{ firstName: search }, { lastName: search }, { email: search }, { jobTitle: search }];
  const [items, total] = await Promise.all([
    Contact.find(filter).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(limit).populate('accountId', 'name status archivedAt').populate('ownerUserId', 'name').lean(),
    Contact.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

async function findById(value) {
  const contact = await Contact.findById(parseId(value)).populate('accountId', 'name status archivedAt').populate('ownerUserId', 'name');
  if (!contact) notFound('Contact');
  return serialize(contact);
}

async function possibleDuplicates(accountId, email, exceptId) {
  if (!email) return [];
  const filter = { accountId, email: email.trim().toLowerCase(), archivedAt: null };
  if (exceptId) filter._id = { $ne: exceptId };
  const found = await Contact.find(filter).select('_id firstName lastName email jobTitle').limit(5).lean();
  return found.map((item) => ({ id: String(item._id), firstName: item.firstName, lastName: item.lastName, email: item.email, jobTitle: item.jobTitle }));
}

async function create(input) {
  const data = validateFields(input, true);
  data.accountId = await requireActiveAccount(data.accountId);
  data.ownerUserId = await requireActiveOwner(data.ownerUserId);
  const duplicates = await possibleDuplicates(data.accountId, data.email);
  const contact = await Contact.create(data);
  return { contact: serialize(contact), possibleDuplicates: duplicates };
}

async function update(value, input) {
  const contact = await Contact.findById(parseId(value));
  if (!contact) notFound('Contact');
  const data = validateFields(input);
  if (!Object.keys(data).length) badRequest('At least one field is required.');
  if (contact.archivedAt && Object.hasOwn(data, 'ownerUserId') && String(data.ownerUserId || '') !== String(contact.ownerUserId || '')) {
    badRequest('Restore the contact before changing its owner.', 'ARCHIVED_RECORD');
  }
  if (Object.hasOwn(data, 'accountId') && String(data.accountId) !== String(contact.accountId)) data.accountId = await requireActiveAccount(data.accountId);
  if (Object.hasOwn(data, 'ownerUserId')) data.ownerUserId = await requireActiveOwner(data.ownerUserId);
  Object.assign(contact, data);
  await contact.save();
  return { contact: serialize(contact), possibleDuplicates: await possibleDuplicates(contact.accountId, contact.email, contact._id) };
}

async function setArchived(value, archived) {
  const contact = await Contact.findById(parseId(value));
  if (!contact) notFound('Contact');
  contact.archivedAt = archived ? (contact.archivedAt || new Date()) : undefined;
  await contact.save();
  return serialize(contact);
}

module.exports = { list, findById, create, update, setArchived, possibleDuplicates };
