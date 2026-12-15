'use strict';

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  passwordHash: { type: String, required: true, select: false, maxlength: 512 },
  // Role names and permissions are unresolved; do not encode an invented role enum.
  role: { type: String, required: true, trim: true, minlength: 1, maxlength: 64 },
  isActive: { type: Boolean, default: true },
  authVersion: { type: Number, required: true, default: 0, min: 0, validate: Number.isInteger },
  lastLoginAt: { type: Date },
}, {
  collection: 'users',
  timestamps: true,
  strict: 'throw',
  toJSON: { transform: (_doc, ret) => { delete ret.passwordHash; return ret; } },
  toObject: { transform: (_doc, ret) => { delete ret.passwordHash; return ret; } },
});

userSchema.index({ email: 1 }, { unique: true, name: 'users_email_unique' });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
