'use strict';

const { Worker } = require('bullmq');
const { createRedis } = require('../config/redis');
const { QUEUE_NAME } = require('./transcode.queue');
const Video = require('../models/Video');
const transcode = require('../services/transcode.service');
const logger = require('../utils/logger');

function startWorker() {
  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const { videoId, sourcePath } = job.data;
      logger.info({ videoId, sourcePath, jobId: job.id }, 'transcode start');

      const result = await transcode.transcodeAll({ videoId, sourcePath });

      await Video.findByIdAndUpdate(videoId, {
        status: 'ready',
        publishedAt: new Date(),
        duration: result.probe.duration,
        sourceWidth: result.probe.sourceWidth,
        sourceHeight: result.probe.sourceHeight,
        sourceCodec: result.probe.sourceCodec,
        sourceBitrate: result.probe.sourceBitrate,
        resolutions: result.resolutions,
        hlsManifestUrl: result.hlsManifestUrl,
        thumbnails: result.thumbnails,
        thumbnailUrl: result.thumbnailUrl,
        failureReason: undefined,
      });

      logger.info({ videoId, jobId: job.id }, 'transcode complete');
      return { videoId, status: 'ready' };
    },
    {
      connection: createRedis(),
      concurrency: Number(process.env.TRANSCODE_CONCURRENCY || 2),
    },
  );

  worker.on('failed', async (job, err) => {
    logger.error({ err, jobId: job?.id, attempts: job?.attemptsMade }, 'transcode failed');
    if (!job) return;
    const finalAttempt = job.attemptsMade >= (job.opts?.attempts || 1);
    if (finalAttempt && job.data?.videoId) {
      await Video.findByIdAndUpdate(job.data.videoId, {
        status: 'failed',
        failureReason: err?.message?.slice(0, 500) || 'unknown',
      });
    }
  });

  worker.on('error', (err) => logger.error({ err }, 'worker error'));

  return worker;
}

module.exports = { startWorker };
