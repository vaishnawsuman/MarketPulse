'use strict';

const { randomBytes } = require('node:crypto');
const AppError = require('../../errors/app-error');
const { verifyPassword, hashPassword, validatePassword } = require('./password.service');

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email };
}

function callbackPromise(run) {
  return new Promise((resolve, reject) => run((error, value) => error ? reject(error) : resolve(value)));
}

class AuthService {
  constructor({ User, dummyHash, rateLimiter }) {
    this.User = User;
    this.dummyHash = dummyHash;
    this.rateLimiter = rateLimiter;
  }

  async login({ req, email, password }) {
    const normalizedEmail = normalizeEmail(email);
    const limit = await this.rateLimiter.reserve(normalizedEmail, req.ip || 'unknown');
    if (!limit.allowed) {
      const error = new AppError('Too many sign-in attempts. Try again later.', { statusCode: 429, code: 'AUTH_RATE_LIMITED' });
      error.retryAfterSeconds = limit.retryAfterSeconds;
      throw error;
    }

    const user = await this.User.findOne({ email: normalizedEmail }).select('+passwordHash');
    const passwordMatches = await verifyPassword(user?.passwordHash || this.dummyHash, password);
    if (!user || !passwordMatches || !user.isActive) {
      throw new AppError('Email or password is incorrect.', { statusCode: 401, code: 'INVALID_CREDENTIALS' });
    }

    await this.rateLimiter.releaseSuccessfulAttempt(limit.reservations);

    const updated = await this.User.updateOne(
      { _id: user._id, isActive: true, authVersion: user.authVersion ?? 0 },
      { $set: { lastLoginAt: new Date() } },
    );
    if (updated.matchedCount !== 1) {
      throw new AppError('Email or password is incorrect.', { statusCode: 401, code: 'INVALID_CREDENTIALS' });
    }

    await this.establishSession(req, user);
    return { user: publicUser(user), csrfToken: req.session.csrfToken, expiresAt: req.session.authExpiresAt };
  }

  async register({ req, name, email, password }) {
    try {
      validatePassword(password);
    } catch (error) {
      throw new AppError(error.message, { statusCode: 400, code: 'INVALID_PASSWORD' });
    }
    const normalizedEmail = normalizeEmail(email);
    const limit = await this.rateLimiter.reserve(normalizedEmail, req.ip || 'unknown');
    if (!limit.allowed) {
      const error = new AppError('Too many sign-in attempts. Try again later.', { statusCode: 429, code: 'AUTH_RATE_LIMITED' });
      error.retryAfterSeconds = limit.retryAfterSeconds;
      throw error;
    }

    let user;
    try {
      user = await this.User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        role: 'member',
        isActive: true,
      });
    } catch (error) {
      if (error?.code === 11000) {
        throw new AppError('An account with that email already exists.', { statusCode: 409, code: 'ACCOUNT_ALREADY_EXISTS' });
      }
      throw error;
    }

    await this.rateLimiter.releaseSuccessfulAttempt(limit.reservations);
    await this.establishSession(req, user);
    return { user: publicUser(user), csrfToken: req.session.csrfToken, expiresAt: req.session.authExpiresAt };
  }

  async establishSession(req, user) {
    await callbackPromise((done) => req.session.regenerate(done));
    req.session.userId = String(user._id);
    req.session.authVersion = user.authVersion ?? 0;
    req.session.authExpiresAt = Date.now() + 8 * 60 * 60 * 1000;
    req.session.csrfToken = randomBytes(32).toString('base64url');
    await callbackPromise((done) => req.session.save(done));
  }

  async revokeUserSessions(userId) {
    const result = await this.User.updateOne({ _id: userId }, { $inc: { authVersion: 1 } });
    if (result.matchedCount !== 1) {
      throw new AppError('User was not found.', { statusCode: 404, code: 'USER_NOT_FOUND' });
    }
    return { revoked: true };
  }

  async deactivateUser(userId) {
    const result = await this.User.updateOne({ _id: userId }, { $set: { isActive: false }, $inc: { authVersion: 1 } });
    if (result.matchedCount !== 1) {
      throw new AppError('User was not found.', { statusCode: 404, code: 'USER_NOT_FOUND' });
    }
    return { deactivated: true, sessionsRevoked: true };
  }
}

module.exports = { AuthService, publicUser, normalizeEmail, callbackPromise };
