'use strict';

const healthService = require('./health.service');

function liveness(_req, res) {
  res.status(200).json({ data: healthService.getLiveness() });
}

function readiness(_req, res) {
  const result = healthService.getReadiness();
  res.status(result.ready ? 200 : 503).json({ data: result });
}

module.exports = { liveness, readiness };
