'use strict';

const { hashPassword, validatePassword } = require('./password.service');
const { normalizeEmail } = require('./auth.service');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateProvisioningIdentity({ name, email, role }) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) throw new Error('Name is required and must be at most 120 characters.');
  if (typeof email !== 'string' || email.trim().length > 254 || !EMAIL_PATTERN.test(normalizeEmail(email))) throw new Error('Enter a valid email address.');
  if (typeof role !== 'string' || !role.trim() || role.trim().length > 64) throw new Error('Role label is required and must be at most 64 characters.');
}

function validateProvisioningInput({ name, email, role, password }) {
  validateProvisioningIdentity({ name, email, role });
  validatePassword(password);
}

async function provisionUser(User, input) {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const role = input.role.trim();
  validateProvisioningInput({ ...input, name, email, role });
  if (await User.exists({ email })) throw new Error('An account with that email already exists. No changes were made.');
  const passwordHash = await hashPassword(input.password);
  try {
    return await User.create({ name, email, role, passwordHash, isActive: true });
  } catch (error) {
    if (error?.code === 11000) throw new Error('An account with that email already exists. No changes were made.');
    throw error;
  }
}

module.exports = { provisionUser, validateProvisioningInput, validateProvisioningIdentity, EMAIL_PATTERN };
