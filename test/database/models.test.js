'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const models = require('../../src/database/models');
const { connectDatabase } = require('../../src/database/connect');
const {
  ACTIVITY_POINTS,
  ACTIVITY_EVENT_TYPES,
  REPEATED_VISIT_BONUS_POINTS,
  MAX_INTENT_SCORE,
  getIntentTier,
} = require('../../src/database/constants/scoring');

async function validationError(model, value) {
  try {
    await new model(value).validate();
  } catch (error) {
    return error;
  }
  assert.fail(`Expected ${model.modelName} validation to fail.`);
}

test('exports exactly the eight approved core models', () => {
  assert.deepEqual(Object.keys(models), [
    'User', 'Account', 'Contact', 'ActivityEvent', 'IntentScore', 'Campaign', 'Task', 'Notification',
  ]);
});

test('normalizes user email, applies active default, and hides password hash', async () => {
  const user = new models.User({
    name: '  Ada Lovelace  ',
    email: ' ADA@example.com ',
    passwordHash: '$2b$12$abcdefghijklmnopqrstuv12345678901234567890123456789012',
    role: 'unresolved-role',
  });
  await user.validate();
  assert.equal(user.name, 'Ada Lovelace');
  assert.equal(user.email, 'ada@example.com');
  assert.equal(user.isActive, true);
  assert.equal(user.authVersion, 0);
  assert.equal(models.User.schema.path('role').isRequired, true);
  assert.equal(user.toJSON().passwordHash, undefined);
  assert.equal(user.toObject().passwordHash, undefined);
  assert.equal(models.User.schema.path('passwordHash').options.select, false);
});

test('rejects missing required fields and invalid enum values', async () => {
  const userError = await validationError(models.User, {});
  assert.ok(userError.errors.name);
  assert.ok(userError.errors.email);
  assert.ok(userError.errors.passwordHash);
  assert.ok(userError.errors.role);

  const activityError = await validationError(models.ActivityEvent, {
    eventType: 'invented_event',
    occurredAt: new Date(),
  });
  assert.ok(activityError.errors.eventType);
});

test('preserves confirmed scoring constants and tier boundaries', () => {
  assert.deepEqual(ACTIVITY_POINTS, {
    homepage_visit: 5,
    product_page_visit: 10,
    pricing_page_visit: 20,
    brochure_download: 15,
    contact_form_submission: 30,
  });
  assert.equal(REPEATED_VISIT_BONUS_POINTS, 10);
  assert.equal(MAX_INTENT_SCORE, 100);
  assert.deepEqual(ACTIVITY_EVENT_TYPES, Object.keys(ACTIVITY_POINTS));
  assert.equal(getIntentTier(0), 'low');
  assert.equal(getIntentTier(39), 'low');
  assert.equal(getIntentTier(40), 'medium');
  assert.equal(getIntentTier(69), 'medium');
  assert.equal(getIntentTier(70), 'high');
  assert.equal(getIntentTier(100), 'high');
  assert.throws(() => getIntentTier(101), RangeError);
});

test('validates score range and matching tier', async () => {
  const score = new models.IntentScore({
    targetType: 'account',
    targetId: new mongoose.Types.ObjectId(),
    score: 70,
    tier: 'high',
    calculatedAt: new Date(),
  });
  await score.validate();

  const mismatch = await validationError(models.IntentScore, {
    targetType: 'account',
    targetId: new mongoose.Types.ObjectId(),
    score: 70,
    tier: 'medium',
    calculatedAt: new Date(),
  });
  assert.ok(mismatch.errors.tier);

  const outOfRange = await validationError(models.IntentScore, {
    targetType: 'contact',
    targetId: new mongoose.Types.ObjectId(),
    score: 101,
    tier: 'high',
    calculatedAt: new Date(),
  });
  assert.ok(outOfRange.errors.score);
});

test('validates required references, date order, and invalid ObjectId casts', async () => {
  const contactError = await validationError(models.Contact, { firstName: 'Grace', lastName: 'Hopper' });
  assert.ok(contactError.errors.accountId);

  const campaignError = await validationError(models.Campaign, {
    name: 'Campaign', status: 'draft', createdByUserId: new mongoose.Types.ObjectId(),
    startAt: new Date('2026-03-02'), endAt: new Date('2026-03-01'),
  });
  assert.ok(campaignError.errors.endAt);

  const taskError = await validationError(models.Task, { title: 'Call', status: 'open', createdByUserId: 'not-an-id' });
  assert.ok(taskError.errors.createdByUserId);
});

test('declares expected collection names and unique indexes', () => {
  assert.equal(models.ActivityEvent.collection.collectionName, 'activityEvents');
  assert.equal(models.IntentScore.collection.collectionName, 'intentScores');
  const userIndexes = models.User.schema.indexes();
  const scoreIndexes = models.IntentScore.schema.indexes();
  assert.ok(userIndexes.some(([keys, options]) => keys.email === 1 && options.unique));
  assert.ok(scoreIndexes.some(([keys, options]) => keys.targetType === 1 && keys.targetId === 1 && options.unique));
});

test('keeps activity events immutable and accepts only approved event types', async () => {
  const event = new models.ActivityEvent({ eventType: 'homepage_visit', occurredAt: new Date() });
  await event.validate();
  assert.equal(models.ActivityEvent.schema.options.timestamps.updatedAt, false);
  assert.equal(models.ActivityEvent.schema.path('eventType').options.immutable, true);
});

test('requires notification recipient and inbox fields', async () => {
  const notificationError = await validationError(models.Notification, { title: 'New task' });
  assert.ok(notificationError.errors.userId);
  assert.ok(notificationError.errors.type);

  const relatedEntityError = await validationError(models.Notification, {
    userId: new mongoose.Types.ObjectId(),
    type: 'task_assigned',
    title: 'New task',
    relatedEntityType: 'task',
  });
  assert.ok(relatedEntityError.errors.relatedEntityId);
});

test('rejects missing database URI without attempting a connection', async () => {
  await assert.rejects(connectDatabase(''), /MONGODB_URI must be set/);
});
