'use strict';

const mongoose = require('mongoose');

const ACCOUNT_STATUSES = Object.freeze(['prospect', 'qualified', 'customer', 'inactive']);

function normalizeNameKey(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US') : undefined;
}

function normalizeWebsiteHost(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`;
    const host = new URL(candidate).hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
    return host || undefined;
  } catch {
    return undefined;
  }
}

function isWebAddress(value) {
  if (value == null || value === '') return true;
  try {
    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`;
    const parsed = new URL(candidate);
    return Boolean(parsed.hostname) && !/\s/.test(value);
  } catch {
    return false;
  }
}

const accountSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
  nameKey: { type: String, select: false, maxlength: 256 },
  website: { type: String, trim: true, maxlength: 2048, validate: { validator: isWebAddress, message: 'Website must be a valid URL or hostname.' } },
  websiteHostKey: { type: String, select: false, maxlength: 253 },
  industry: { type: String, trim: true, maxlength: 120 },
  size: { type: String, trim: true, maxlength: 80 },
  status: { type: String, required: true, enum: ACCOUNT_STATUSES },
  ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  description: { type: String, trim: true, maxlength: 4000 },
  archivedAt: { type: Date },
}, { collection: 'accounts', timestamps: true, strict: 'throw' });

accountSchema.pre('validate', function setDuplicateKeys() {
  this.nameKey = normalizeNameKey(this.name);
  this.websiteHostKey = normalizeWebsiteHost(this.website);
});

accountSchema.set('toJSON', { transform: (_doc, ret) => { delete ret.nameKey; delete ret.websiteHostKey; return ret; } });
accountSchema.set('toObject', { transform: (_doc, ret) => { delete ret.nameKey; delete ret.websiteHostKey; return ret; } });

accountSchema.index({ archivedAt: 1, name: 1 }, { name: 'accounts_archive_name' });
accountSchema.index({ ownerUserId: 1, archivedAt: 1, updatedAt: -1 }, { name: 'accounts_owner_recent' });
accountSchema.index({ nameKey: 1, archivedAt: 1 }, { name: 'accounts_duplicate_name' });
accountSchema.index({ websiteHostKey: 1, archivedAt: 1 }, { name: 'accounts_duplicate_website' });

module.exports = mongoose.models.Account || mongoose.model('Account', accountSchema);
module.exports.ACCOUNT_STATUSES = ACCOUNT_STATUSES;
module.exports.normalizeNameKey = normalizeNameKey;
module.exports.normalizeWebsiteHost = normalizeWebsiteHost;
