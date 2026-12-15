'use strict';

const ACTIVITY_EVENT_TYPES = Object.freeze([
  'homepage_visit',
  'product_page_visit',
  'pricing_page_visit',
  'brochure_download',
  'contact_form_submission',
]);

const ACTIVITY_POINTS = Object.freeze({
  homepage_visit: 5,
  product_page_visit: 10,
  pricing_page_visit: 20,
  brochure_download: 15,
  contact_form_submission: 30,
});

const REPEATED_VISIT_BONUS_POINTS = 10;
const MAX_INTENT_SCORE = 100;

const INTENT_TIERS = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
});

function getIntentTier(score) {
  if (!Number.isInteger(score) || score < 0 || score > MAX_INTENT_SCORE) {
    throw new RangeError('Intent score must be an integer from 0 through 100.');
  }

  if (score <= 39) return INTENT_TIERS.LOW;
  if (score <= 69) return INTENT_TIERS.MEDIUM;
  return INTENT_TIERS.HIGH;
}

module.exports = {
  ACTIVITY_EVENT_TYPES,
  ACTIVITY_POINTS,
  REPEATED_VISIT_BONUS_POINTS,
  MAX_INTENT_SCORE,
  INTENT_TIERS,
  getIntentTier,
};
