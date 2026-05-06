'use strict';

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const required = (key, fallback) => {
  const v = process.env[key] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required env var: ${key}`);
  }
  return v;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  mongoUri: required('MONGO_URI', 'mongodb://localhost:27017/videoplatform'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),

  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev-access-secret'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-refresh-secret'),
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL || '7d',
  },

  storageDir: path.resolve(process.env.STORAGE_DIR || path.resolve(__dirname, '../../../storage')),
  publicStorageBaseUrl: process.env.PUBLIC_STORAGE_BASE_URL || 'http://localhost:4000/storage',

  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:5173',
  embedOrigin: process.env.EMBED_ORIGIN || 'http://localhost:8081',

  isProd: () => process.env.NODE_ENV === 'production',
};

module.exports = env;
