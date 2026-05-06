'use strict';

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

mongoose.set('strictQuery', true);

async function connectDb() {
  await mongoose.connect(env.mongoUri, {
    autoIndex: !env.isProd(),
    serverSelectionTimeoutMS: 8000,
  });
  logger.info({ uri: env.mongoUri }, 'mongo connected');
}

async function disconnectDb() {
  await mongoose.disconnect();
}

module.exports = { connectDb, disconnectDb, mongoose };
