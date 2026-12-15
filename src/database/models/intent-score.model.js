'use strict';

const mongoose = require('mongoose');
const { MAX_INTENT_SCORE, INTENT_TIERS, getIntentTier } = require('../constants/scoring');

const intentScoreSchema = new mongoose.Schema({
  // Supports either target type; it does not implement event attribution or roll-up.
  targetType: { type: String, enum: ['account', 'contact'], required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  score: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
    max: MAX_INTENT_SCORE,
    validate: { validator: Number.isInteger, message: 'Score must be an integer.' },
  },
  tier: {
    type: String,
    enum: Object.values(INTENT_TIERS),
    required: true,
    validate: {
      validator(value) {
        return Number.isInteger(this.score) && this.score >= 0 && this.score <= MAX_INTENT_SCORE && value === getIntentTier(this.score);
      },
      message: 'Tier must match the current score thresholds.',
    },
  },
  scoringVersion: { type: Number, required: true, default: 1, min: 1, validate: Number.isInteger },
  calculatedAt: { type: Date, required: true },
  eventCount: { type: Number, min: 0, validate: Number.isInteger },
  scoreBreakdown: { type: Map, of: Number },
}, { collection: 'intentScores', timestamps: true, strict: 'throw' });

intentScoreSchema.index({ targetType: 1, targetId: 1 }, { unique: true, name: 'scores_target_unique' });
intentScoreSchema.index({ tier: 1, score: -1, calculatedAt: -1 }, { name: 'scores_dashboard_rank' });

module.exports = mongoose.models.IntentScore || mongoose.model('IntentScore', intentScoreSchema);
