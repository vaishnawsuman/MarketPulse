'use strict';

const { timingSafeEqual, randomBytes } = require('node:crypto');
const AppError = require('../../errors/app-error');
const { callbackPromise, publicUser } = require('./auth.service');

function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function createAuthMiddleware({ User, appOrigin, cookieName, cookieSecure, rateLimiter }) {
  async function requireAuthenticated(req, res, next) {
    try {
      const session = req.session;
      if (!session?.userId || !Number.isFinite(session.authExpiresAt) || Date.now() >= session.authExpiresAt) {
        if (session) await callbackPromise((done) => session.destroy(done));
        res.clearCookie(cookieName, { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: '/' });
        throw new AppError('Authentication is required.', { statusCode: 401, code: 'AUTHENTICATION_REQUIRED' });
      }

      const user = await User.findById(session.userId);
      if (!user || !user.isActive || (user.authVersion ?? 0) !== session.authVersion) {
        await callbackPromise((done) => session.destroy(done));
        res.clearCookie(cookieName, { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: '/' });
        throw new AppError('Authentication is required.', { statusCode: 401, code: 'AUTHENTICATION_REQUIRED' });
      }
      req.authUser = user;
      return next();
    } catch (error) {
      return next(error);
    }
  }

  function requireTrustedOrigin(req, _res, next) {
    if (req.get('origin') !== appOrigin) {
      return next(new AppError('Request origin is not allowed.', { statusCode: 403, code: 'CSRF_REJECTED' }));
    }
    return next();
  }

  function requireCsrfToken(req, _res, next) {
    const token = req.get('x-csrf-token');
    if (!safeEqual(token, req.session?.csrfToken)) {
      return next(new AppError('Request could not be verified.', { statusCode: 403, code: 'CSRF_REJECTED' }));
    }
    return next();
  }

  async function issueCsrfToken(req, res, next) {
    try {
      if (!req.session.csrfToken) {
        const limit = await rateLimiter.reserveCsrf(req.ip || 'unknown');
        if (!limit.allowed) {
          res.setHeader('Retry-After', String(limit.retryAfterSeconds));
          throw new AppError('Too many requests. Try again later.', { statusCode: 429, code: 'AUTH_RATE_LIMITED' });
        }
        req.session.csrfToken = randomBytes(32).toString('base64url');
      }
      return res.json({ data: { csrfToken: req.session.csrfToken } });
    } catch (error) {
      return next(error);
    }
  }

  function currentUser(req, res) {
    res.json({ data: { user: publicUser(req.authUser), expiresAt: req.session.authExpiresAt } });
  }

  async function logout(req, res, next) {
    try {
      await callbackPromise((done) => req.session.destroy(done));
      res.clearCookie(cookieName, { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: '/' });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  }

  return { requireAuthenticated, requireTrustedOrigin, requireCsrfToken, issueCsrfToken, currentUser, logout };
}

module.exports = { createAuthMiddleware, safeEqual };
