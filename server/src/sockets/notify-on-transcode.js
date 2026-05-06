'use strict';

// Listens to BullMQ "transcode" queue completion events and pushes new-video
// notifications to every subscriber of the video's owner.

const { Job } = require('bullmq');
const { getQueue, getQueueEvents } = require('../queues/transcode.queue');
const Video = require('../models/Video');
const Subscription = require('../models/Subscription');
const { emitNewVideo } = require('./index');
const logger = require('../utils/logger');

function startTranscodeNotifier() {
  const events = getQueueEvents();

  events.on('completed', async ({ jobId }) => {
    try {
      const job = await Job.fromId(getQueue(), jobId);
      const videoId = job?.data?.videoId;
      if (!videoId) return;

      const video = await Video.findById(videoId).lean();
      if (!video || video.status !== 'ready') return;

      const subs = await Subscription.find({ channelId: video.owner.userId }).lean();
      if (!subs.length) return;

      emitNewVideo(
        subs.map((s) => s.subscriberId),
        {
          videoId: video._id.toString(),
          title: video.title,
          thumbnailUrl: video.thumbnailUrl,
          duration: video.duration,
          owner: video.owner,
          publishedAt: video.publishedAt,
        },
      );
      logger.debug({ videoId, recipients: subs.length }, 'new-video notifications fanned out');
    } catch (err) {
      logger.warn({ err }, 'transcode notifier failed');
    }
  });

  events.on('error', (err) => logger.warn({ err }, 'queue events error'));
}

module.exports = { startTranscodeNotifier };
