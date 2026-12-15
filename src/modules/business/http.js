'use strict';

const AppError = require('../../errors/app-error');

const objectIdPattern = /^[a-f\d]{24}$/i;
const forbiddenKeyPattern = /[.$]/;

function badRequest(message, code = 'INVALID_REQUEST') {
  throw new AppError(message, { statusCode: 400, code });
}

function notFound(resource) {
  throw new AppError(`${resource} was not found.`, { statusCode: 404, code: 'RECORD_NOT_FOUND' });
}

function parseId(value, label = 'id') {
  if (typeof value !== 'string' || !objectIdPattern.test(value)) badRequest(`${label} must be a valid identifier.`, 'INVALID_ID');
  return value;
}

function requireBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) badRequest('Request body must be a JSON object.');
  for (const key of Object.keys(body)) {
    if (forbiddenKeyPattern.test(key) || key.startsWith('$')) badRequest('Request contains an unsupported field.');
  }
  return body;
}

function pickAllowed(body, allowed) {
  requireBody(body);
  const extra = Object.keys(body).filter((key) => !allowed.includes(key));
  if (extra.length) badRequest(`Unsupported field: ${extra[0]}.`, 'UNKNOWN_FIELD');
  return Object.fromEntries(Object.entries(body));
}

function parsePagination(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 25 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || page > 1000) badRequest('page must be an integer from 1 through 1000.');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) badRequest('limit must be an integer from 1 through 100.');
  return { page, limit, skip: (page - 1) * limit };
}

function parseBoolean(value, label) {
  if (value === undefined) return false;
  if (value === 'true') return true;
  if (value === 'false') return false;
  badRequest(`${label} must be true or false.`);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseSearch(value) {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.length > 100) badRequest('search must be 100 characters or fewer.');
  const normalized = value.trim();
  return normalized ? new RegExp(escapeRegExp(normalized), 'i') : undefined;
}

function requireEnum(value, values, label) {
  if (!values.includes(value)) badRequest(`${label} must be one of: ${values.join(', ')}.`);
  return value;
}

function parseDate(value, label, { optional = false } = {}) {
  if ((value === undefined || value === null || value === '') && optional) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) badRequest(`${label} must be a valid date.`, 'INVALID_DATE');
  return date;
}

function serialize(document) {
  return document?.toObject ? document.toObject() : document;
}

module.exports = { badRequest, notFound, parseId, requireBody, pickAllowed, parsePagination, parseBoolean, parseSearch, requireEnum, parseDate, serialize };
