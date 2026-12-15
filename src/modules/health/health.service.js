'use strict';

const mongoose = require('mongoose');

function getLiveness() {
  return { status: 'ok' };
}

function getReadiness() {
  const databaseReady = mongoose.connection.readyState === 1;
  return { ready: databaseReady, checks: { database: databaseReady ? 'connected' : 'disconnected' } };
}

module.exports = { getLiveness, getReadiness };
