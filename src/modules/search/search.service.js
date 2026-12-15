'use strict';

const { Account, Contact, Task } = require('../../database/models');
const { badRequest, parseSearch } = require('../business/http');

const RESULTS_PER_ENTITY = 5;

function buildSubtitle(...parts) {
  return parts.filter(Boolean).join(' · ');
}

function normalizeDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(date);
}

async function search(value, models = { Account, Contact, Task }) {
  if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > 100) {
    badRequest('q must contain between 2 and 100 non-whitespace characters.', 'INVALID_SEARCH_QUERY');
  }
  const pattern = parseSearch(value.trim());

  const [accounts, contacts, tasks] = await Promise.all([
    models.Account.find({ archivedAt: null, $or: [{ name: pattern }, { website: pattern }, { industry: pattern }] })
      .select('_id name website industry').limit(RESULTS_PER_ENTITY).maxTimeMS(1000).lean(),
    models.Contact.find({ archivedAt: null, $or: [{ firstName: pattern }, { lastName: pattern }, { email: pattern }, { jobTitle: pattern }] })
      .select('_id firstName lastName email jobTitle').limit(RESULTS_PER_ENTITY).maxTimeMS(1000).lean(),
    models.Task.find({ archivedAt: null, title: pattern })
      .select('_id title status dueAt').limit(RESULTS_PER_ENTITY).maxTimeMS(1000).lean(),
  ]);

  const items = [
    ...accounts.map((item) => ({
      type: 'account',
      id: String(item._id),
      title: item.name,
      subtitle: buildSubtitle(item.industry, item.website),
    })),
    ...contacts.map((item) => ({
      type: 'contact',
      id: String(item._id),
      title: [item.firstName, item.lastName].filter(Boolean).join(' '),
      subtitle: buildSubtitle(item.jobTitle, item.email),
    })),
    ...tasks.map((item) => ({
      type: 'task',
      id: String(item._id),
      title: item.title,
      subtitle: buildSubtitle(item.status?.replaceAll('_', ' '), normalizeDate(item.dueAt)),
    })),
  ];

  return { items, total: items.length };
}

module.exports = { search, RESULTS_PER_ENTITY };
