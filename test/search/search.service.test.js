'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { search, RESULTS_PER_ENTITY } = require('../../src/modules/search/search.service');

function modelWith(rows) {
  const calls = [];
  return {
    calls,
    find(filter) {
      const call = { filter };
      calls.push(call);
      const query = {
        select(projection) { call.projection = projection; return this; },
        limit(value) { call.limit = value; return this; },
        maxTimeMS(value) { call.maxTimeMS = value; return this; },
        lean() { return Promise.resolve(rows); },
      };
      return query;
    },
  };
}

test('search validates the query and applies bounded active-record projections across all entity types', async () => {
  const Account = modelWith([{ _id: 'account-1', name: 'Northstar Labs', industry: 'Technology', website: 'northstar.example' }]);
  const Contact = modelWith([{ _id: 'contact-1', firstName: 'Ada', lastName: 'Lovelace', jobTitle: 'Director', email: 'ada@example.test' }]);
  const Task = modelWith([{ _id: 'task-1', title: 'Review Northstar plan', status: 'in_progress' }]);

  const result = await search('  Northstar  ', { Account, Contact, Task });
  assert.deepEqual(result, { items: [
    { type: 'account', id: 'account-1', title: 'Northstar Labs', subtitle: 'Technology · northstar.example' },
    { type: 'contact', id: 'contact-1', title: 'Ada Lovelace', subtitle: 'Director · ada@example.test' },
    { type: 'task', id: 'task-1', title: 'Review Northstar plan', subtitle: 'in progress' },
  ], total: 3 });

  for (const model of [Account, Contact, Task]) {
    assert.equal(model.calls.length, 1);
    assert.equal(model.calls[0].filter.archivedAt, null);
    assert.equal(model.calls[0].limit, RESULTS_PER_ENTITY);
    assert.equal(model.calls[0].maxTimeMS, 1000);
    const regexes = Object.values(model.calls[0].filter).flatMap(value => Array.isArray(value) ? value.map(condition => Object.values(condition)[0]) : []);
    assert.ok(regexes.every(value => value instanceof RegExp && !value.global));
  }
  assert.match(Account.calls[0].filter.$or[0].name.source, /Northstar/);
  assert.equal(Account.calls[0].projection, '_id name website industry');
  assert.equal(Contact.calls[0].projection, '_id firstName lastName email jobTitle');
  assert.equal(Task.calls[0].projection, '_id title status dueAt');
});

test('search rejects missing, short, whitespace-only, and overlong queries before database reads', async () => {
  const models = { Account: modelWith([]), Contact: modelWith([]), Task: modelWith([]) };
  for (const query of [undefined, '', '  ', 'x', 'x'.repeat(101)]) {
    await assert.rejects(search(query, models), { code: 'INVALID_SEARCH_QUERY' });
  }
  assert.equal(models.Account.calls.length + models.Contact.calls.length + models.Task.calls.length, 0);
});

test('search treats regex metacharacters as literal input', async () => {
  const models = { Account: modelWith([]), Contact: modelWith([]), Task: modelWith([]) };
  await search('a.*', models);
  assert.equal(models.Account.calls[0].filter.$or[0].name.source, 'a\\.\\*');
});
