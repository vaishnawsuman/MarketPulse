'use strict';

const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Notification event vocabulary is not established; no enum is imposed.
  type: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 240 },
  body: { type: String, trim: true, maxlength: 2000 },
  readAt: { type: Date },
  relatedEntityType: { type: String, trim: true, maxlength: 64 },
  relatedEntityId: { type: mongoose.Schema.Types.ObjectId },
  expiresAt: { type: Date },
}, { collection: 'notifications', timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });

notificationSchema.pre('validate', function validateRelatedEntityPair() {
  const hasType = this.relatedEntityType != null && this.relatedEntityType !== '';
  const hasId = this.relatedEntityId != null;
  if (hasType !== hasId) {
    this.invalidate('relatedEntityId', 'relatedEntityType and relatedEntityId must be provided together.');
  }
});

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 }, { name: 'notifications_user_inbox' });

module.exports = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
