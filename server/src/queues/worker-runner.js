'use strict';

// Entry point for the transcode worker process.
// Run with:  npm run dev:worker  (from server/) or:  npm run dev  (from worker/)

const { connectDb } = require('../config/db');
const { startWorker } = require('./transcode.worker');
const { startCronJobs } = require('./cron');
const logger = require('../utils/logger');

async function main() {
  await connectDb();
  const worker = startWorker();
  const stopCron = startCronJobs();
  logger.info('transcode worker ready (cron jobs scheduled)');

  const shutdown = async (signal) => {
    logger.info({ signal }, 'worker shutting down');
    stopCron();
    await worker.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error({ err }, 'worker failed to start');
  process.exit(1);
});
