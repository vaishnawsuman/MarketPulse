'use strict';

const readline = require('node:readline/promises');
const mongoose = require('mongoose');
const User = require('../src/database/models/user.model');
const { provisionUser, validateProvisioningIdentity } = require('../src/modules/auth/provision.service');

async function readHidden(label) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Provisioning requires an interactive terminal so the password can remain hidden.');
  }
  process.stdout.write(label);
  input.setEncoding('utf8');
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error) => {
      input.removeListener('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') return finish(new Error('Provisioning cancelled.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') {
          const points = Array.from(value);
          points.pop();
          value = points.join('');
        } else if (character >= ' ') {
          value += character;
        }
      }
    };
    input.on('data', onData);
  });
}

async function main() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) throw new Error('MONGODB_URI must be set.');
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Provisioning requires an interactive terminal so the password can remain hidden.');
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let name;
  let email;
  let role;
  try {
    name = (await rl.question('Name: ')).trim();
    email = (await rl.question('Email: ')).trim();
    role = (await rl.question('Role label (stored only; no permissions are attached): ')).trim();
    validateProvisioningIdentity({ name, email, role });
  } finally {
    rl.close();
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  try {
    await User.init();
    if (await User.exists({ email: email.toLowerCase() })) throw new Error('An account with that email already exists. No changes were made.');

    const password = await readHidden('Password (hidden): ');
    const confirmation = await readHidden('Confirm password (hidden): ');
    if (password !== confirmation) throw new Error('Passwords did not match. No account was created.');
    await provisionUser(User, { name, email, role, password });
    process.stdout.write(`Provisioned ${email}. No permissions were assigned.\n`);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch(async (error) => {
    const safeMessage = /cancelled|already exists|Passwords did not match|must be|valid email|characters|interactive terminal/i.test(error.message)
      ? error.message
      : 'Provisioning failed. Check database availability and user input.';
    process.stderr.write(`${safeMessage}\n`);
    try { await mongoose.disconnect(); } catch { /* best-effort cleanup */ }
    process.exitCode = 1;
  });
}

module.exports = { readHidden, main };
