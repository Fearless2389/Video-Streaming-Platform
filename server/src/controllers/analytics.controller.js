'use strict';

const mongoose = require('mongoose');
const { z } = require('zod');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const Video = require('../models/Video');
const Subscription = require('../models/Subscription');
const AppError = require('../utils/AppError');

const eventSchema = z.object({
  videoId: z.string().min(8),
  eventType: z.enum(['view', 'watch_time', 'engagement']),
  metadata: z
    .object({
      duration: z.number().optional(),
      quality: z.string().optional(),
      device: z.string().optional(),
      referrer: z.string().optional(),
      action: z.string().optional(),
      completedPercentage: z.number().min(0).max(100).optional(),
    })
    .optional(),
});

const batchSchema = z.object({
  events: z.array(eventSchema).min(1).max(100),
});

async function ingestEvents(req, res, next) {
  try {
    const body = batchSchema.parse(req.body);
    const ids = [...new Set(body.events.map((e) => e.videoId))];
    const videos = await Video.find({ _id: { $in: ids.filter((s) => mongoose.isValidObjectId(s)) } }, '_id owner.userId').lean();
    const ownerByVideo = new Map(videos.map((v) => [v._id.toString(), v.owner?.userId]));

    const docs = body.events
      .filter((e) => ownerByVideo.has(e.videoId))
      .map((e) => ({
        videoId: new mongoose.Types.ObjectId(e.videoId),
        ownerId: ownerByVideo.get(e.videoId),
        userId: req.user ? new mongoose.Types.ObjectId(req.user.id) : null,
        eventType: e.eventType,
        metadata: e.metadata || {},
        timestamp: new Date(),
      }));

    if (docs.length) await AnalyticsEvent.insertMany(docs, { ordered: false });
    res.json({ accepted: docs.length });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

const rangeSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  granularity: z.enum(['day', 'week', 'month']).optional().default('day'),
  videoId: z.string().optional(),
});

function parseRange(q) {
  const end = q.endDate ? new Date(q.endDate) : new Date();
  const start = q.startDate ? new Date(q.startDate) : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { start, end };
}

function dateBucket(granularity) {
  if (granularity === 'month') return { $dateToString: { format: '%Y-%m', date: '$timestamp' } };
  if (granularity === 'week') {
    return {
      $dateToString: {
        format: '%Y-%m-%d',
        date: { $dateTrunc: { date: '$timestamp', unit: 'week', startOfWeek: 'monday' } },
      },
    };
  }
  return { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } };
}

async function overview(req, res, next) {
  try {
    const ownerId = new mongoose.Types.ObjectId(req.user.id);
    const facets = await Video.aggregate([
      { $match: { 'owner.userId': ownerId } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                videos: { $sum: 1 },
                totalViews: { $sum: '$viewCount' },
                totalLikes: { $sum: '$likeCount' },
                totalComments: { $sum: '$commentCount' },
              },
            },
          ],
          ready: [{ $match: { status: 'ready' } }, { $count: 'n' }],
        },
      },
    ]);

    const totals = facets[0]?.totals?.[0] || {};
    const ready = facets[0]?.ready?.[0]?.n || 0;

    const subsCount = await Subscription.countDocuments({ channelId: ownerId });

    const watch = await AnalyticsEvent.aggregate([
      { $match: { ownerId, eventType: 'watch_time' } },
      { $group: { _id: null, total: { $sum: { $ifNull: ['$metadata.duration', 0] } } } },
    ]);
    const totalWatchTime = watch[0]?.total || 0;

    const recent7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentViews = await AnalyticsEvent.countDocuments({ ownerId, eventType: 'view', timestamp: { $gte: recent7 } });
    const newSubs = await Subscription.countDocuments({ channelId: ownerId, createdAt: { $gte: recent7 } });

    res.json({
      videos: totals.videos || 0,
      readyVideos: ready,
      totalViews: totals.totalViews || 0,
      totalLikes: totals.totalLikes || 0,
      totalComments: totals.totalComments || 0,
      totalWatchTime,
      subscribers: subsCount,
      last7d: { views: recentViews, newSubscribers: newSubs },
    });
  } catch (err) {
    next(err);
  }
}

async function viewsTimeseries(req, res, next) {
  try {
    const q = rangeSchema.parse(req.query);
    const { start, end } = parseRange(q);
    const ownerId = new mongoose.Types.ObjectId(req.user.id);
    const match = { ownerId, eventType: 'view', timestamp: { $gte: start, $lte: end } };
    if (q.videoId && mongoose.isValidObjectId(q.videoId)) match.videoId = new mongoose.Types.ObjectId(q.videoId);

    const rows = await AnalyticsEvent.aggregate([
      { $match: match },
      { $group: { _id: dateBucket(q.granularity), count: { $sum: 1 } } },
      { $project: { _id: 0, date: '$_id', views: '$count' } },
      { $sort: { date: 1 } },
    ]);
    res.json({ items: rows });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid query', 'validation_error', err.flatten()));
    next(err);
  }
}

async function watchTimeTimeseries(req, res, next) {
  try {
    const q = rangeSchema.parse(req.query);
    const { start, end } = parseRange(q);
    const ownerId = new mongoose.Types.ObjectId(req.user.id);
    const match = { ownerId, eventType: 'watch_time', timestamp: { $gte: start, $lte: end } };
    if (q.videoId && mongoose.isValidObjectId(q.videoId)) match.videoId = new mongoose.Types.ObjectId(q.videoId);

    const rows = await AnalyticsEvent.aggregate([
      { $match: match },
      {
        $group: {
          _id: dateBucket(q.granularity),
          seconds: { $sum: { $ifNull: ['$metadata.duration', 0] } },
        },
      },
      { $project: { _id: 0, date: '$_id', seconds: 1, minutes: { $round: [{ $divide: ['$seconds', 60] }, 1] } } },
      { $sort: { date: 1 } },
    ]);
    res.json({ items: rows });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid query', 'validation_error', err.flatten()));
    next(err);
  }
}

async function subscribersTimeseries(req, res, next) {
  try {
    const q = rangeSchema.parse(req.query);
    const { start, end } = parseRange(q);
    const channelId = new mongoose.Types.ObjectId(req.user.id);

    const rows = await Subscription.aggregate([
      { $match: { channelId, createdAt: { $gte: start, $lte: end } } },
      {
        $group: {
          _id: q.granularity === 'month'
            ? { $dateToString: { format: '%Y-%m', date: '$createdAt' } }
            : q.granularity === 'week'
              ? {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: { $dateTrunc: { date: '$createdAt', unit: 'week', startOfWeek: 'monday' } },
                  },
                }
              : { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          newSubscribers: { $sum: 1 },
        },
      },
      { $project: { _id: 0, date: '$_id', newSubscribers: 1 } },
      { $sort: { date: 1 } },
    ]);
    res.json({ items: rows });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid query', 'validation_error', err.flatten()));
    next(err);
  }
}

async function videosTable(req, res, next) {
  try {
    const ownerId = new mongoose.Types.ObjectId(req.user.id);
    const videos = await Video.find({ 'owner.userId': ownerId })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    res.json({
      items: videos.map((v) => ({
        id: v._id.toString(),
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        status: v.status,
        visibility: v.visibility,
        viewCount: v.viewCount,
        likeCount: v.likeCount,
        dislikeCount: v.dislikeCount,
        commentCount: v.commentCount,
        duration: v.duration,
        publishedAt: v.publishedAt,
        createdAt: v.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function audienceRetention(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.videoId)) throw AppError.badRequest('Invalid video id');
    const videoId = new mongoose.Types.ObjectId(req.params.videoId);
    const ownerId = new mongoose.Types.ObjectId(req.user.id);

    const video = await Video.findById(videoId, 'owner.userId duration').lean();
    if (!video) throw AppError.notFound('Video not found');
    if (video.owner.userId.toString() !== req.user.id) throw AppError.forbidden();

    // Bucket completedPercentage in 10% bins; count distinct sessions per bucket.
    const rows = await AnalyticsEvent.aggregate([
      { $match: { videoId, ownerId, eventType: 'watch_time' } },
      {
        $group: {
          _id: {
            $multiply: [
              {
                $floor: {
                  $divide: [
                    { $multiply: [{ $ifNull: ['$metadata.duration', 0] }, 100] },
                    Math.max(1, video.duration || 1) * 10, // 10 buckets
                  ],
                },
              },
              10,
            ],
          },
          views: { $sum: 1 },
        },
      },
      { $project: { _id: 0, percent: '$_id', views: 1 } },
      { $sort: { percent: 1 } },
    ]);

    // Pad to all 10 buckets
    const filled = Array.from({ length: 11 }, (_, i) => i * 10).map((p) => {
      const r = rows.find((x) => x.percent === p);
      return { percent: p, views: r ? r.views : 0 };
    });

    res.json({ items: filled });
  } catch (err) {
    next(err);
  }
}

async function trafficSources(req, res, next) {
  try {
    const ownerId = new mongoose.Types.ObjectId(req.user.id);
    const rows = await AnalyticsEvent.aggregate([
      { $match: { ownerId, eventType: 'view' } },
      { $group: { _id: { $ifNull: ['$metadata.referrer', 'direct'] }, value: { $sum: 1 } } },
      { $project: { _id: 0, name: '$_id', value: 1 } },
      { $sort: { value: -1 } },
      { $limit: 8 },
    ]);
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ingestEvents,
  overview,
  viewsTimeseries,
  watchTimeTimeseries,
  subscribersTimeseries,
  videosTable,
  audienceRetention,
  trafficSources,
};
