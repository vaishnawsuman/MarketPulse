'use strict';

const { Account, User } = require('../../database/models');
const { badRequest, notFound, parseId, parsePagination, parseBoolean, parseSearch, serialize, pickAllowed } = require('../business/http');
const { ACCOUNT_STATUSES } = require('../../database/models/account.model');
const { normalizeNameKey, normalizeWebsiteHost } = require('../../database/models/account.model');

const WRITABLE = ['name', 'website', 'industry', 'size', 'status', 'ownerUserId', 'description'];

function validateFields(body, { isCreate } = {}) {
  const data = pickAllowed(body, WRITABLE);
  if (isCreate && (typeof data.name !== 'string' || !data.name.trim())) badRequest('name is required.');
  if (isCreate && !data.status) badRequest('status is required.');
  if (data.status !== undefined && !ACCOUNT_STATUSES.includes(data.status)) badRequest('status is invalid.');
  if (data.ownerUserId !== undefined && data.ownerUserId !== null && data.ownerUserId !== '') parseId(data.ownerUserId, 'ownerUserId');
  if (data.ownerUserId === '') data.ownerUserId = null;
  if (data.website !== undefined && data.website !== null && typeof data.website !== 'string') badRequest('website must be a string.');
  if (data.website === null) data.website = undefined;
  if (data.name !== undefined && (typeof data.name !== 'string' || !data.name.trim())) badRequest('name must be a non-empty string.');
  for (const field of ['industry', 'size', 'description']) {
    if (data[field] !== undefined && data[field] !== null && typeof data[field] !== 'string') badRequest(`${field} must be a string.`);
    if (data[field] === null) data[field] = undefined;
  }
  if (!isCreate && !Object.keys(data).length) badRequest('At least one field is required.');
  return data;
}

async function validateOwner(ownerUserId) {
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
  if (query.status) {
    if (!ACCOUNT_STATUSES.includes(query.status)) badRequest('status filter is invalid.');
    filter.status = query.status;
  }
  if (query.ownerUserId) filter.ownerUserId = parseId(query.ownerUserId, 'ownerUserId');
  if (search) filter.$or = [{ name: search }, { website: search }, { industry: search }];
  const [items, total] = await Promise.all([
    Account.find(filter).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(limit).populate('ownerUserId', 'name').lean(),
    Account.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

async function findById(value) {
  const id = parseId(value);
  const account = await Account.findById(id).populate('ownerUserId', 'name');
  if (!account) notFound('Account');
  return serialize(account);
}

async function possibleDuplicates(data, exceptId) {
  const clauses = [];
  const nameKey = normalizeNameKey(data.name);
  const websiteHostKey = normalizeWebsiteHost(data.website);
  if (nameKey) clauses.push({ nameKey });
  if (websiteHostKey) clauses.push({ websiteHostKey });
  if (!clauses.length) return [];
  const filter = { archivedAt: null, $or: clauses };
  if (exceptId) filter._id = { $ne: exceptId };
  const found = await Account.find(filter).select('_id name website status').limit(5).lean();
  return found.map((item) => ({ id: String(item._id), name: item.name, website: item.website, status: item.status }));
}

async function create(input) {
  const data = validateFields(input, { isCreate: true });
  data.ownerUserId = await validateOwner(data.ownerUserId);
  const duplicates = await possibleDuplicates(data);
  const account = await Account.create(data);
  return { account: serialize(account), possibleDuplicates: duplicates };
}

async function update(value, input) {
  const id = parseId(value);
  const account = await Account.findById(id);
  if (!account) notFound('Account');
  const data = validateFields(input);
  if (account.archivedAt && Object.hasOwn(data, 'ownerUserId') && String(data.ownerUserId || '') !== String(account.ownerUserId || '')) {
    badRequest('Restore the account before changing its owner.', 'ARCHIVED_RECORD');
  }
  if (Object.hasOwn(data, 'ownerUserId')) data.ownerUserId = await validateOwner(data.ownerUserId);
  Object.assign(account, data);
  await account.save();
  return { account: serialize(account), possibleDuplicates: await possibleDuplicates({ name: account.name, website: account.website }, id) };
}

async function setArchived(value, archived) {
  const id = parseId(value);
  const account = await Account.findById(id);
  if (!account) notFound('Account');
  account.archivedAt = archived ? (account.archivedAt || new Date()) : undefined;
  await account.save();
  return serialize(account);
}

module.exports = { list, findById, create, update, setArchived, possibleDuplicates };
