'use strict';

const express = require('express');
const AppError = require('../../errors/app-error');
const { Account, Contact, ActivityEvent } = require('../../database/models');
const { createOpenAiProvider } = require('./openai-provider');
const { createAccountBriefService } = require('./account-brief.service');

function createAiRouter(middleware, config = {}, dependencies = {}) {
  const router = express.Router();
  router.use(middleware.requireAuthenticated);
  const enabled = Boolean(config.aiProviderRequestsEnabled && config.openAiApiKey);
  const provider = dependencies.provider || (enabled ? createOpenAiProvider({
    apiKey: config.openAiApiKey, model: config.openAiModel, timeoutMs: config.aiRequestTimeoutMs,
  }) : null);
  const service = dependencies.service || createAccountBriefService({
    Account, Contact, ActivityEvent, provider, enabled,
  });
  router.get('/status', (_req, res) => res.json({ data: { available: enabled } }));
  router.post('/accounts/:id/brief', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res, next) => {
    try {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || req.body.consent !== true || Object.keys(req.body).length !== 1) {
        throw new AppError('Confirm the data disclosure before generating an account brief.', { statusCode: 400, code: 'AI_CONSENT_REQUIRED' });
      }
      const brief = await service.generate(req.params.id, String(req.authUser._id));
      return res.json({ data: brief });
    } catch (error) { return next(error); }
  });
  return router;
}

module.exports = { createAiRouter };
