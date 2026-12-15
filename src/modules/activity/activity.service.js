'use strict';

const { Account, ActivityEvent, Contact } = require('../../database/models');
const { MANUAL_ACTIVITY_TYPES, ALL_ACTIVITY_TYPES } = require('../../database/models/activity-event.model');
const { badRequest, notFound, parseId, parsePagination, parseSearch, parseDate, serialize, pickAllowed } = require('../business/http');

const WRITABLE = ['eventType', 'summary', 'details', 'occurredAt', 'contactId'];

function validateInput(input) {
  const data = pickAllowed(input, WRITABLE);
  if (!MANUAL_ACTIVITY_TYPES.includes(data.eventType)) badRequest('eventType must be one of: note, call, email, meeting.');
  if (typeof data.summary !== 'string' || !data.summary.trim()) badRequest('summary is required.');
  if (data.details !== undefined && data.details !== null && typeof data.details !== 'string') badRequest('details must be a string.');
  if (data.contactId !== undefined && data.contactId !== null) parseId(data.contactId, 'contactId');
  if (data.occurredAt !== undefined) data.occurredAt = parseDate(data.occurredAt, 'occurredAt');
  return data;
}

function eventFilter(query) {
  const filter = {};
  const search = parseSearch(query.search);
  if (query.eventType) {
    if (!ALL_ACTIVITY_TYPES.includes(query.eventType)) badRequest('eventType filter is invalid.');
    filter.eventType = query.eventType;
  }
  if (search) filter.summary = search;
  return filter;
}

async function list(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = eventFilter(query);
  const [items, total] = await Promise.all([
    ActivityEvent.find(filter).sort({ occurredAt: -1, _id: -1 }).skip(skip).limit(limit).populate('createdByUserId', 'name').populate('accountId', 'name status archivedAt').populate('contactId', 'firstName lastName accountId archivedAt').lean(),
    ActivityEvent.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

async function accountTimeline(value, query = {}) {
  const accountId = parseId(value, 'accountId');
  if (!await Account.exists({ _id: accountId })) notFound('Account');
  const { page, limit, skip } = parsePagination(query);
  const filter = eventFilter(query);
  const contactIds = await Contact.find({ accountId }).distinct('_id');
  filter.$or = [{ accountId }, ...(contactIds.length ? [{ contactId: { $in: contactIds } }] : [])];
  const [items, total] = await Promise.all([
    ActivityEvent.find(filter).sort({ occurredAt: -1, _id: -1 }).skip(skip).limit(limit).populate('createdByUserId', 'name').populate('contactId', 'firstName lastName').lean(),
    ActivityEvent.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

async function contactTimeline(value, query = {}) {
  const contactId = parseId(value, 'contactId');
  if (!await Contact.exists({ _id: contactId })) notFound('Contact');
  const { page, limit, skip } = parsePagination(query);
  const filter = { contactId, ...eventFilter(query) };
  const [items, total] = await Promise.all([
    ActivityEvent.find(filter).sort({ occurredAt: -1, _id: -1 }).skip(skip).limit(limit).populate('createdByUserId', 'name').lean(),
    ActivityEvent.countDocuments(filter),
  ]);
  return { items, page, limit, total };
}

async function createForAccount(value, input, actorId) {
  const accountId = parseId(value, 'accountId');
  if (!await Account.exists({ _id: accountId, archivedAt: null })) badRequest('New activities cannot target an archived or missing account.', 'ARCHIVED_REFERENCE');
  const data = validateInput(input);
  if (data.contactId) {
    const contact = await Contact.findOne({ _id: data.contactId, archivedAt: null }).select('accountId');
    if (!contact) badRequest('New activities cannot target an archived or missing contact.', 'ARCHIVED_REFERENCE');
    if (String(contact.accountId) !== String(accountId)) badRequest('contactId does not belong to accountId.', 'INCONSISTENT_RELATIONSHIP');
  }
  return serialize(await ActivityEvent.create({ ...data, accountId, createdByUserId: actorId }));
}

async function createForContact(value, input, actorId) {
  const contactId = parseId(value, 'contactId');
  if (!await Contact.exists({ _id: contactId, archivedAt: null })) badRequest('New activities cannot target an archived or missing contact.', 'ARCHIVED_REFERENCE');
  const data = validateInput(input);
  if (Object.hasOwn(data, 'contactId')) badRequest('contactId is set by the route.');
  return serialize(await ActivityEvent.create({ ...data, contactId, createdByUserId: actorId }));
}

module.exports = { list, accountTimeline, contactTimeline, createForAccount, createForContact, validateInput };
