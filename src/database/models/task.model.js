'use strict';

const mongoose = require('mongoose');

const TASK_STATUSES = Object.freeze(['open', 'in_progress', 'completed', 'cancelled']);
const TASK_PRIORITIES = Object.freeze(['low', 'normal', 'high']);

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 240 },
  description: { type: String, trim: true, maxlength: 4000 },
  status: { type: String, required: true, enum: TASK_STATUSES, default: 'open' },
  priority: { type: String, enum: TASK_PRIORITIES, default: 'normal' },
  dueAt: { type: Date },
  assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  completedAt: { type: Date },
  archivedAt: { type: Date },
}, { collection: 'tasks', timestamps: true, strict: 'throw' });

taskSchema.index({ assignedToUserId: 1, status: 1, dueAt: 1 }, { name: 'tasks_assignee_due' });
taskSchema.index({ accountId: 1, status: 1, dueAt: 1 }, { name: 'tasks_account_due' });
taskSchema.index({ status: 1, dueAt: 1, _id: 1 }, { name: 'tasks_status_due' });

module.exports = mongoose.models.Task || mongoose.model('Task', taskSchema);
module.exports.TASK_STATUSES = TASK_STATUSES;
module.exports.TASK_PRIORITIES = TASK_PRIORITIES;
