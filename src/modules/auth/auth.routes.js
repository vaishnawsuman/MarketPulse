'use strict';

const express = require('express');
const AppError = require('../../errors/app-error');

function createAuthRouter({ authService, middleware }) {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/csrf', middleware.issueCsrfToken);
  router.post('/register', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res, next) => {
    const { name, email, password, passwordConfirmation } = req.body || {};
    if (req.session?.userId) {
      return next(new AppError('You are already signed in.', { statusCode: 409, code: 'ALREADY_AUTHENTICATED' }));
    }
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 || typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password || typeof passwordConfirmation !== 'string') {
      return next(new AppError('Name, email, password, and password confirmation are required.', { statusCode: 400, code: 'INVALID_REQUEST' }));
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || Array.from(password).length > 128) {
      return next(new AppError('Enter a valid email and password.', { statusCode: 400, code: 'INVALID_REQUEST' }));
    }
    if (password !== passwordConfirmation) {
      return next(new AppError('Passwords do not match.', { statusCode: 400, code: 'PASSWORD_MISMATCH' }));
    }
    try {
      const data = await authService.register({ req, name, email, password });
      return res.status(201).json({ data });
    } catch (error) {
      if (error.statusCode === 429) res.setHeader('Retry-After', String(error.retryAfterSeconds));
      return next(error);
    }
  });
  router.post('/login', middleware.requireTrustedOrigin, middleware.requireCsrfToken, async (req, res, next) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return next(new AppError('Email and password are required.', { statusCode: 400, code: 'INVALID_REQUEST' }));
    }
    if (email.length > 254 || Array.from(password).length > 128) {
      return next(new AppError('Email or password is invalid.', { statusCode: 400, code: 'INVALID_REQUEST' }));
    }
    try {
      const data = await authService.login({ req, email, password });
      return res.json({ data });
    } catch (error) {
      if (error.statusCode === 429) res.setHeader('Retry-After', String(error.retryAfterSeconds));
      return next(error);
    }
  });
  router.get('/me', middleware.requireAuthenticated, middleware.currentUser);
  router.post('/logout', middleware.requireTrustedOrigin, middleware.requireAuthenticated, middleware.requireCsrfToken, middleware.logout);

  return router;
}

module.exports = { createAuthRouter };
