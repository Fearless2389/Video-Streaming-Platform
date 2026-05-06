'use strict';

const { Queue, QueueEvents } = require('bullmq');
const { createRedis } = require('../config/redis');

const QUEUE_NAME = 'transcode';

let _queue;
let _events;

function getQueue() {
  if (!_queue) {
    _queue = new Queue(QUEUE_NAME, {
      connection: createRedis(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 1000 },
      },
    });
  }
  return _queue;
}

function getQueueEvents() {
  if (!_events) {
    _events = new QueueEvents(QUEUE_NAME, { connection: createRedis() });
  }
  return _events;
}

async function enqueueTranscode({ videoId, sourcePath }) {
  const q = getQueue();
  return q.add(
    'transcode-video',
    { videoId, sourcePath },
    { jobId: `transcode:${videoId}` }, // dedupe by videoId
  );
}

module.exports = { QUEUE_NAME, getQueue, getQueueEvents, enqueueTranscode };
