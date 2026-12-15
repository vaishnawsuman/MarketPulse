'use strict';

const mongoose = require('mongoose');

const CONTACT_LIFECYCLE_STAGES = Object.freeze(['lead', 'qualified', 'customer', 'inactive']);

const contactSchema = new mongoose.Schema({
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
  firstName: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  lastName: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  phone: { type: String, trim: true, maxlength: 40 },
  jobTitle: { type: String, trim: true, maxlength: 160 },
  lifecycleStage: { type: String, required: true, enum: CONTACT_LIFECYCLE_STAGES },
  ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  archivedAt: { type: Date },
}, { collection: 'contacts', timestamps: true, strict: 'throw' });

contactSchema.index({ accountId: 1, archivedAt: 1, lastName: 1 }, { name: 'contacts_account_name' });
contactSchema.index({ ownerUserId: 1, archivedAt: 1, updatedAt: -1 }, { name: 'contacts_owner_recent' });
contactSchema.index({ accountId: 1, email: 1, archivedAt: 1 }, { name: 'contacts_duplicate_email' });

module.exports = mongoose.models.Contact || mongoose.model('Contact', contactSchema);
module.exports.CONTACT_LIFECYCLE_STAGES = CONTACT_LIFECYCLE_STAGES;
