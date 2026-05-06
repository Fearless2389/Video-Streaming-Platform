'use strict';

const mongoose = require('mongoose');
const Video = require('../models/Video');
const Subscription = require('../models/Subscription');
const WatchHistory = require('../models/WatchHistory');

// Build a personalized feed for a user.
// Score = 0.4 * subscribed_recency + 0.3 * tag_overlap + 0.2 * trending + 0.1 * randomness
async function personalizedFeed(userId, { limit = 20, cursor = null } = {}) {
  const uid = new mongoose.Types.ObjectId(userId);

  // 1) Subscribed channels
  const subs = await Subscription.find({ subscriberId: uid }).lean();
  const channelIds = subs.map((s) => s.channelId);

  // 2) Recently watched videos → derive top tags + skip set
  const recent = await WatchHistory.find({ userId: uid })
    .sort({ lastWatchedAt: -1 })
    .limit(50)
    .lean();
  const skipIds = new Set(recent.map((r) => r.videoId.toString()));

  const recentVideoIds = recent.map((r) => r.videoId);
  const recentVideos = await Video.find({ _id: { $in: recentVideoIds } }, 'tags category').lean();
  const tagFreq = new Map();
  const catFreq = new Map();
  for (const v of recentVideos) {
    for (const t of v.tags || []) tagFreq.set(t, (tagFreq.get(t) || 0) + 1);
    if (v.category) catFreq.set(v.category, (catFreq.get(v.category) || 0) + 1);
  }
  const topTags = [...tagFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);

  // 3) Pull a candidate pool: most recent ready public videos, excluding watched.
  const filter = { status: 'ready', visibility: 'public' };
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
      if (decoded.id && mongoose.isValidObjectId(decoded.id)) filter._id = { $lt: new mongoose.Types.ObjectId(decoded.id) };
    } catch (_e) {
      /* ignore */
    }
  }

  const pool = await Video.find(filter)
    .sort({ publishedAt: -1, _id: -1 })
    .limit(limit * 5) // oversample
    .lean();

  const now = Date.now();
  const channelSet = new Set(channelIds.map((id) => id.toString()));

  const ranked = pool
    .filter((v) => !skipIds.has(v._id.toString()))
    .map((v) => {
      let score = 0;

      // subscription recency: subscribed channel and published recently
      if (channelSet.has(v.owner.userId.toString())) {
        const ageHours = (now - new Date(v.publishedAt || v.createdAt).getTime()) / 3_600_000;
        const recencyBoost = 1 / Math.log2(Math.max(2, ageHours + 2));
        score += 0.4 * recencyBoost;
      }

      // tag overlap with watch history
      const overlap = (v.tags || []).filter((t) => topTags.includes(t)).length;
      const tagScore = topTags.length ? overlap / topTags.length : 0;
      score += 0.3 * tagScore;

      // trending
      score += 0.2 * Math.min(1, (v.trendingScore || 0) / 100);

      // randomness for serendipity
      score += 0.1 * Math.random();

      return { v, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit + 1);

  const hasMore = ranked.length > limit;
  const slice = ranked.slice(0, limit).map((x) => x.v);
  const nextCursor = hasMore
    ? Buffer.from(JSON.stringify({ id: slice[slice.length - 1]._id.toString() })).toString('base64url')
    : null;

  return { items: slice, nextCursor };
}

module.exports = { personalizedFeed };
