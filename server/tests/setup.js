'use strict';

// Test bootstrapping: replace the real Mongo with an in-memory one so tests don't need a running mongod.

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access';
process.env.JWT_REFRESH_SECRET = 'test-refresh';
process.env.MONGO_URI = 'mongodb://placeholder/test'; // overridden below before any model use
process.env.REDIS_URL = 'redis://localhost:6379'; // not actually used in tests

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

let mem;

beforeAll(async () => {
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri(), { dbName: 'test' });
}, 60000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mem) await mem.stop();
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  for (const c of Object.values(collections)) {
    await c.deleteMany({});
  }
});
