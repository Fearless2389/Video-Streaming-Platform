'use strict';

const IORedis = require('ioredis');
const env = require('./env');

// BullMQ requires maxRetriesPerRequest:null and enableReadyCheck:false on its connections.
function createRedis(opts = {}) {
  return new IORedis(env.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: false,
    ...opts,
  });
}

let _shared;
function getSharedRedis() {
  if (!_shared) _shared = createRedis();
  return _shared;
}

module.exports = { createRedis, getSharedRedis };
