'use strict';

const mongoose = require('mongoose');
const Like = require('../models/Like');
const Video = require('../models/Video');
const Comment = require('../models/Comment');
const WatchHistory = require('../models/WatchHistory');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const AppError = require('../utils/AppError');

// Toggle a like / dislike on a target. value = 1 (like) | -1 (dislike).
// If user already has the same value, remove it (toggle off). If opposite, switch.
async function toggleVote(targetType, targetId, userId, value) {
  const existing = await Like.findOne({ userId, targetType, targetId });
  let likeDelta = 0;
  let dislikeDelta = 0;
  if (!existing) {
    await Like.create({ userId, targetType, targetId, value });
    if (value === 1) likeDelta = 1;
    else dislikeDelta = 1;
  } else if (existing.value === value) {
    await existing.deleteOne();
    if (value === 1) likeDelta = -1;
    else dislikeDelta = -1;
  } else {
    existing.value = value;
    await existing.save();
    if (value === 1) {
      likeDelta = 1;
      dislikeDelta = -1;
    } else {
      likeDelta = -1;
      dislikeDelta = 1;
    }
  }
  return { likeDelta, dislikeDelta, removed: !!existing && existing.value === value };
}

async function likeVideo(req, res, next) {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const { likeDelta, dislikeDelta } = await toggleVote('video', id, userId, 1);
    const update = {};
    if (likeDelta) update.likeCount = likeDelta;
    if (dislikeDelta) update.dislikeCount = dislikeDelta;
    await Video.updateOne({ _id: id }, { $inc: update });
    const v = await Video.findById(id, 'likeCount dislikeCount');
    res.json({ likeCount: v.likeCount, dislikeCount: v.dislikeCount });
  } catch (err) {
    next(err);
  }
}

async function dislikeVideo(req, res, next) {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const { likeDelta, dislikeDelta } = await toggleVote('video', id, userId, -1);
    const update = {};
    if (likeDelta) update.likeCount = likeDelta;
    if (dislikeDelta) update.dislikeCount = dislikeDelta;
    await Video.updateOne({ _id: id }, { $inc: update });
    const v = await Video.findById(id, 'likeCount dislikeCount');
    res.json({ likeCount: v.likeCount, dislikeCount: v.dislikeCount });
  } catch (err) {
    next(err);
  }
}

async function likeComment(req, res, next) {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const { likeDelta } = await toggleVote('comment', id, userId, 1);
    if (likeDelta) await Comment.updateOne({ _id: id }, { $inc: { likeCount: likeDelta } });
    const c = await Comment.findById(id, 'likeCount');
    res.json({ likeCount: c?.likeCount || 0 });
  } catch (err) {
    next(err);
  }
}

async function getMyVote(req, res, next) {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const like = await Like.findOne({ userId, targetType: 'video', targetId: id });
    res.json({ value: like?.value || 0 });
  } catch (err) {
    next(err);
  }
}

// Debounced view tracking. We count one view per (user|sessionId, video) per 30 min.
const VIEW_WINDOW_MS = 30 * 60 * 1000;

async function logAnalytics({ video, userId, eventType, metadata }) {
  try {
    await AnalyticsEvent.create({
      videoId: video._id,
      ownerId: video.owner?.userId,
      userId: userId || null,
      eventType,
      metadata: metadata || {},
    });
  } catch (_e) {
    /* analytics is best-effort */
  }
}

async function recordView(req, res, next) {
  try {
    const videoId = new mongoose.Types.ObjectId(req.params.id);
    const userKey = req.user ? req.user.id : (req.body?.sessionId || req.ip || 'anon');
    const meta = {
      duration: req.body?.watchedDuration || 0,
      quality: req.body?.quality,
      device: req.body?.device,
      referrer: req.body?.referrer || req.get('referer') || 'direct',
    };

    const video = await Video.findById(videoId, '_id owner.userId').lean();
    if (!video) throw AppError.notFound('Video not found');

    const now = new Date();
    let counted = false;

    if (req.user) {
      const userId = new mongoose.Types.ObjectId(req.user.id);
      const recent = await WatchHistory.findOne({ userId, videoId });
      const completedPct = req.body?.completedPercentage || 0;
      await WatchHistory.findOneAndUpdate(
        { userId, videoId },
        {
          $set: {
            lastWatchedAt: now,
            watchedDuration: req.body?.watchedDuration || 0,
            completedPercentage: completedPct,
          },
        },
        { upsert: true },
      );
      if (!recent || now - new Date(recent.lastWatchedAt) > VIEW_WINDOW_MS) {
        await Video.updateOne({ _id: videoId }, { $inc: { viewCount: 1 } });
        counted = true;
      }
      // Always log a watch_time event so analytics retention curves get data.
      await logAnalytics({ video, userId: req.user.id, eventType: 'watch_time', metadata: meta });
    } else {
      // Anonymous: in-memory dedupe per process.
      if (!recordView._cache) recordView._cache = new Map();
      const cache = recordView._cache;
      const key = `${userKey}:${videoId.toString()}`;
      const last = cache.get(key);
      if (!last || now - last > VIEW_WINDOW_MS) {
        cache.set(key, now);
        await Video.updateOne({ _id: videoId }, { $inc: { viewCount: 1 } });
        counted = true;
        if (cache.size > 5000) {
          const toDelete = Array.from(cache.keys()).slice(0, cache.size - 4000);
          for (const k of toDelete) cache.delete(k);
        }
      }
      await logAnalytics({ video, eventType: 'watch_time', metadata: meta });
    }

    if (counted) {
      await logAnalytics({ video, userId: req.user?.id, eventType: 'view', metadata: meta });
    }

    res.json({ ok: true, counted });
  } catch (err) {
    next(err);
  }
}

module.exports = { likeVideo, dislikeVideo, likeComment, getMyVote, recordView };
