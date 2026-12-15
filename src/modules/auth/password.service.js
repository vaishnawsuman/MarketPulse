'use strict';

const argon2 = require('argon2');
const { randomBytes } = require('node:crypto');

const PASSWORD_MIN_LENGTH = 15;
const PASSWORD_MAX_LENGTH = 128;
const ARGON2_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
});

function passwordLength(value) {
  return Array.from(value).length;
}

function validatePassword(value) {
  if (typeof value !== 'string' || passwordLength(value) < PASSWORD_MIN_LENGTH || passwordLength(value) > PASSWORD_MAX_LENGTH) {
    throw new Error(`Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`);
  }
}

async function hashPassword(password) {
  validatePassword(password);
  return argon2.hash(password, ARGON2_OPTIONS);
}

async function verifyPassword(encodedHash, password) {
  if (typeof encodedHash !== 'string' || typeof password !== 'string' || passwordLength(password) > PASSWORD_MAX_LENGTH) return false;
  try {
    return await argon2.verify(encodedHash, password, { type: argon2.argon2id });
  } catch {
    return false;
  }
}

async function createDummyHash() {
  return argon2.hash(randomBytes(32).toString('base64url'), ARGON2_OPTIONS);
}

module.exports = { hashPassword, verifyPassword, validatePassword, createDummyHash, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, ARGON2_OPTIONS };
