'use strict';

const { User } = require('../../database/models');
const { parsePagination, parseSearch } = require('../business/http');

async function listAssignable(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const search = parseSearch(query.search);
  const filter = { isActive: true };
  if (search) filter.name = search;
  const [users, total] = await Promise.all([
    User.find(filter).select('_id name').sort({ name: 1, _id: 1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return { items: users.map((user) => ({ id: String(user._id), name: user.name })), page, limit, total };
}

module.exports = { listAssignable };
