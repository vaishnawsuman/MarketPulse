'use strict';

const mongoose = require('mongoose');

async function connectDatabase(uri = process.env.MONGODB_URI) {
  if (typeof uri !== 'string' || uri.trim() === '') {
    throw new Error('MONGODB_URI must be set before connecting to MongoDB.');
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    return mongoose.connection;
  } catch {
    // Do not include the driver error: it can contain the credential-bearing URI.
    throw new Error('MongoDB connection failed. Check the configured URI and database availability.');
  }
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase };
