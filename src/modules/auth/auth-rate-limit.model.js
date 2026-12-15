'use strict';

const mongoose = require('mongoose');

const authRateLimitSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: { type: Number, required: true, min: 1 },
  expiresAt: { type: Date, required: true },
}, {
  collection: 'authRateLimits',
  versionKey: false,
  timestamps: false,
});

authRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'auth_rate_limits_expiry' });

module.exports = mongoose.models.AuthRateLimit || mongoose.model('AuthRateLimit', authRateLimitSchema);
