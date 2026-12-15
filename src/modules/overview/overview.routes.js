'use strict';

const express = require('express');
const { Account, Contact, Task } = require('../../database/models');

function createOverviewRouter(middleware) {
  const router = express.Router();
  router.use(middleware.requireAuthenticated);
  router.get('/summary', async (_req, res) => {
    const now = new Date();
    const open = { archivedAt: null, status: { $in: ['open', 'in_progress'] } };
    const [accountCount, contactCount, openTaskCount, overdueTaskCount] = await Promise.all([
      Account.countDocuments({ archivedAt: null }),
      Contact.countDocuments({ archivedAt: null }),
      Task.countDocuments(open),
      Task.countDocuments({ ...open, dueAt: { $lt: now } }),
    ]);
    return res.json({ data: { accountCount, contactCount, openTaskCount, overdueTaskCount } });
  });
  return router;
}

module.exports = { createOverviewRouter };
