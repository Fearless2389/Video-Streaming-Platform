'use strict';

// Lightweight cron-like jobs that the worker process owns.
//
// We don't pull in node-cron — a setInterval is sufficient at this scale.
// Jobs:
//   - recomputeTrending: every 10 min, recompute Video.trendingScore from view events in last 72h.

const Video = require('../models/Video');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const logger = require('../utils/logger');

const TRENDING_INTERVAL_MS = 10 * 60 * 1000;
const TRENDING_WINDOW_MS = 72 * 60 * 60 * 1000;

async function recomputeTrending() {
  const cutoff = new Date(Date.now() - TRENDING_WINDOW_MS);
  try {
    const rows = await AnalyticsEvent.aggregate([
      { $match: { eventType: 'view', timestamp: { $gte: cutoff } } },
      { $group: { _id: '$videoId', recentViews: { $sum: 1 } } },
    ]);

    const ops = [];
    const now = Date.now();
    for (const row of rows) {
      const v = await Video.findById(row._id, 'publishedAt createdAt').lean();
      if (!v) continue;
      const ageHours = Math.max(1, (now - new Date(v.publishedAt || v.createdAt).getTime()) / 3_600_000);
      const score = row.recentViews / Math.log2(ageHours + 2);
      ops.push({ updateOne: { filter: { _id: row._id }, update: { $set: { trendingScore: Math.round(score * 100) / 100 } } } });
    }
    if (ops.length) {
      await Video.bulkWrite(ops, { ordered: false });
    }
    logger.info({ updated: ops.length }, 'trending recomputed');
  } catch (err) {
    logger.warn({ err }, 'recomputeTrending failed');
  }
}

function startCronJobs() {
  // Run once on startup (delayed slightly so DB is warm), then every interval.
  const t1 = setTimeout(recomputeTrending, 30_000);
  const i1 = setInterval(recomputeTrending, TRENDING_INTERVAL_MS);

  return function stop() {
    clearTimeout(t1);
    clearInterval(i1);
  };
}

module.exports = { startCronJobs, recomputeTrending };
