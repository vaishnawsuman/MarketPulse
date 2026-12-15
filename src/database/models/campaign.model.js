'use strict';

const mongoose = require('mongoose');

const campaignSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 4000 },
  // Campaign lifecycle vocabulary is unresolved; no proposed enum is enforced.
  status: { type: String, required: true, trim: true, minlength: 1, maxlength: 64 },
  channel: { type: String, trim: true, maxlength: 120 },
  startAt: { type: Date },
  endAt: { type: Date },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  archivedAt: { type: Date },
}, { collection: 'campaigns', timestamps: true, strict: 'throw' });

campaignSchema.pre('validate', function validateCampaignDates() {
  if (this.startAt && this.endAt && this.startAt > this.endAt) {
    this.invalidate('endAt', 'endAt must be on or after startAt.');
  }
});

campaignSchema.index({ status: 1, startAt: -1 }, { name: 'campaigns_status_start' });

module.exports = mongoose.models.Campaign || mongoose.model('Campaign', campaignSchema);
