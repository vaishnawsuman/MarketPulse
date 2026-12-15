'use strict';

const mongoose = require('mongoose');
const { ACTIVITY_EVENT_TYPES } = require('../constants/scoring');

const MANUAL_ACTIVITY_TYPES = Object.freeze(['note', 'call', 'email', 'meeting']);
const ALL_ACTIVITY_TYPES = Object.freeze([...ACTIVITY_EVENT_TYPES, ...MANUAL_ACTIVITY_TYPES]);

function isBoundedMetadata(value) {
  if (value == null) return true;
  const entries = value instanceof Map ? [...value.entries()] : Object.entries(value);
  if (entries.length > 20) return false;
  for (const [key, item] of entries) {
    if (key.length > 100) return false;
    if (item !== null && !['string', 'number', 'boolean'].includes(typeof item)) return false;
    if (typeof item === 'string' && item.length > 1000) return false;
    if (typeof item === 'number' && !Number.isFinite(item)) return false;
  }
  try {
    return Buffer.byteLength(JSON.stringify(Object.fromEntries(entries)), 'utf8') <= 8192;
  } catch {
    return false;
  }
}

const activityEventSchema = new mongoose.Schema({
  eventType: { type: String, enum: ALL_ACTIVITY_TYPES, required: true },
  occurredAt: { type: Date, required: true, default: Date.now },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  summary: { type: String, trim: true, maxlength: 240, required() { return MANUAL_ACTIVITY_TYPES.includes(this.eventType); } },
  details: { type: String, trim: true, maxlength: 4000 },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  anonymousVisitorId: { type: String, trim: true, maxlength: 200 },
  pageUrl: { type: String, trim: true, maxlength: 2048 },
  source: { type: String, trim: true, maxlength: 120 },
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    validate: { validator: isBoundedMetadata, message: 'Metadata must contain at most 20 entries and be at most 8 KB.' },
  },
}, {
  collection: 'activityEvents',
  timestamps: { createdAt: true, updatedAt: false },
  strict: 'throw',
});

for (const path of ['eventType', 'occurredAt', 'accountId', 'contactId', 'summary', 'details', 'createdByUserId', 'anonymousVisitorId', 'pageUrl', 'source', 'metadata']) {
  activityEventSchema.path(path).options.immutable = true;
}

activityEventSchema.index({ accountId: 1, occurredAt: -1, _id: -1 }, { name: 'events_account_timeline' });
activityEventSchema.index({ contactId: 1, occurredAt: -1, _id: -1 }, { name: 'events_contact_timeline' });
activityEventSchema.index({ occurredAt: -1, _id: -1 }, { name: 'events_recent' });

module.exports = mongoose.models.ActivityEvent || mongoose.model('ActivityEvent', activityEventSchema);
module.exports.MANUAL_ACTIVITY_TYPES = MANUAL_ACTIVITY_TYPES;
module.exports.ALL_ACTIVITY_TYPES = ALL_ACTIVITY_TYPES;
