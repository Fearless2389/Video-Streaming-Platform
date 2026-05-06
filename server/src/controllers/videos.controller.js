'use strict';

const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const mongoose = require('mongoose');
const { z } = require('zod');
const { customAlphabet } = require('nanoid');

const Video = require('../models/Video');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const upload = require('../services/upload.service');
const { enqueueTranscode } = require('../queues/transcode.queue');
const { personalizedFeed } = require('../services/recommendation.service');

const id20 = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 20);

const initSchema = z.object({
  filename: z.string().min(1).max(255),
  fileSize: z.number().int().positive().max(10 * 1024 * 1024 * 1024), // 10 GB cap
  totalChunks: z.number().int().positive().max(20000),
  chunkSize: z.number().int().positive().max(50 * 1024 * 1024),
  mimeType: z.string().max(100).optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional().default(''),
  tags: z.array(z.string().max(40)).max(20).optional().default([]),
  category: z.string().max(40).optional().default('general'),
  visibility: z.enum(['public', 'unlisted', 'private']).optional().default('public'),
});

async function initUpload(req, res, next) {
  try {
    const body = initSchema.parse(req.body);
    const uploadId = id20();
    const videoObjectId = new mongoose.Types.ObjectId();

    await upload.initUpload(uploadId, {
      uploadId,
      videoId: videoObjectId.toString(),
      ...body,
      ownerId: req.user.id,
      createdAt: new Date().toISOString(),
    });

    const owner = await User.findById(req.user.id).lean();
    await Video.create({
      _id: videoObjectId,
      title: body.title,
      description: body.description,
      tags: body.tags,
      category: body.category,
      visibility: body.visibility,
      status: 'uploading',
      owner: { userId: owner._id, username: owner.username, avatarUrl: owner.avatarUrl },
    });

    res.status(201).json({ uploadId, videoId: videoObjectId.toString() });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

async function uploadStatus(req, res, next) {
  try {
    const { uploadId } = req.params;
    const manifest = await upload.readManifest(uploadId);
    if (manifest.ownerId !== req.user.id) throw AppError.forbidden();
    const received = await upload.listReceivedChunks(uploadId);
    const expected = Array.from({ length: manifest.totalChunks }, (_, i) => i);
    const missing = expected.filter((i) => !received.includes(i));
    res.json({ uploadId, totalChunks: manifest.totalChunks, received, missing });
  } catch (err) {
    next(err);
  }
}

async function uploadChunk(req, res, next) {
  try {
    const { uploadId } = req.params;
    const chunkIndex = Number(req.query.index);
    if (!Number.isFinite(chunkIndex) || chunkIndex < 0) throw AppError.badRequest('Invalid chunk index');

    const manifest = await upload.readManifest(uploadId);
    if (manifest.ownerId !== req.user.id) throw AppError.forbidden();
    if (chunkIndex >= manifest.totalChunks) throw AppError.badRequest('Chunk index out of range');

    const bytes = await upload.writeChunkFromStream(uploadId, chunkIndex, req);
    res.json({ ok: true, chunkIndex, bytes });
  } catch (err) {
    next(err);
  }
}

async function completeUpload(req, res, next) {
  try {
    const { uploadId } = req.params;
    const manifest = await upload.readManifest(uploadId);
    if (manifest.ownerId !== req.user.id) throw AppError.forbidden();

    const { sourcePath, fileSize } = await upload.assembleUpload(uploadId, manifest.videoId);

    await Video.findByIdAndUpdate(manifest.videoId, {
      status: 'processing',
      sourceFileSize: fileSize,
    });

    await enqueueTranscode({ videoId: manifest.videoId, sourcePath });

    const video = await Video.findById(manifest.videoId);
    res.json({ video: video.toPublic() });
  } catch (err) {
    next(err);
  }
}

async function getVideo(req, res, next) {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) throw AppError.notFound('Video not found');
    if (video.visibility === 'private') {
      if (!req.user || req.user.id !== video.owner.userId.toString()) {
        throw AppError.notFound('Video not found');
      }
    }
    res.json({ video: video.toPublic() });
  } catch (err) {
    next(err);
  }
}

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  category: z.string().max(40).optional(),
  visibility: z.enum(['public', 'unlisted', 'private']).optional(),
});

async function updateVideo(req, res, next) {
  try {
    const body = updateSchema.parse(req.body);
    const video = await Video.findById(req.params.id);
    if (!video) throw AppError.notFound('Video not found');
    if (video.owner.userId.toString() !== req.user.id && req.user.role !== 'admin') {
      throw AppError.forbidden();
    }
    Object.assign(video, body);
    await video.save();
    res.json({ video: video.toPublic() });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

async function deleteVideo(req, res, next) {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) throw AppError.notFound('Video not found');
    if (video.owner.userId.toString() !== req.user.id && req.user.role !== 'admin') {
      throw AppError.forbidden();
    }
    await upload.deleteVideoFiles(video._id.toString());
    await video.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

const feedQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  category: z.string().optional(),
  sort: z.enum(['recent', 'trending', 'views', 'foryou', 'subscriptions']).optional().default('recent'),
});

function publicVideoListItem(v) {
  return {
    id: v._id.toString(),
    title: v.title,
    description: v.description,
    thumbnailUrl: v.thumbnailUrl,
    duration: v.duration,
    viewCount: v.viewCount,
    likeCount: v.likeCount,
    owner: v.owner,
    publishedAt: v.publishedAt,
    createdAt: v.createdAt,
    category: v.category,
    tags: v.tags,
  };
}

async function feed(req, res, next) {
  try {
    const q = feedQuerySchema.parse(req.query);

    if (q.sort === 'foryou' && req.user) {
      const result = await personalizedFeed(req.user.id, { limit: q.limit, cursor: q.cursor });
      return res.json({ items: result.items.map(publicVideoListItem), nextCursor: result.nextCursor });
    }

    const filter = { status: 'ready', visibility: 'public' };
    if (q.category) filter.category = q.category;

    if (q.sort === 'subscriptions' && req.user) {
      const Subscription = require('../models/Subscription');
      const subs = await Subscription.find({ subscriberId: req.user.id }).lean();
      filter['owner.userId'] = { $in: subs.map((s) => s.channelId) };
    }

    let sort = { publishedAt: -1, _id: -1 };
    if (q.sort === 'trending') sort = { trendingScore: -1, _id: -1 };
    if (q.sort === 'views') sort = { viewCount: -1, _id: -1 };

    if (q.cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(q.cursor, 'base64url').toString('utf8'));
        if (decoded.id) filter._id = { $lt: new mongoose.Types.ObjectId(decoded.id) };
      } catch (_e) {
        /* ignore bad cursor */
      }
    }

    const items = await Video.find(filter)
      .sort(sort)
      .limit(q.limit + 1)
      .lean();

    const hasMore = items.length > q.limit;
    const slice = items.slice(0, q.limit);
    const nextCursor = hasMore
      ? Buffer.from(JSON.stringify({ id: slice[slice.length - 1]._id.toString() })).toString('base64url')
      : null;

    res.json({ items: slice.map(publicVideoListItem), nextCursor });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid query', 'validation_error', err.flatten()));
    next(err);
  }
}

const searchSchema = z.object({
  q: z.string().min(1).max(200),
  category: z.string().optional(),
  sort: z.enum(['relevance', 'recent', 'views']).optional().default('relevance'),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

async function search(req, res, next) {
  try {
    const q = searchSchema.parse(req.query);
    const filter = {
      status: 'ready',
      visibility: 'public',
      $text: { $search: q.q },
    };
    if (q.category) filter.category = q.category;

    let projection = {};
    let sort = { publishedAt: -1 };
    if (q.sort === 'relevance') {
      projection = { score: { $meta: 'textScore' } };
      sort = { score: { $meta: 'textScore' } };
    }
    if (q.sort === 'views') sort = { viewCount: -1 };

    const items = await Video.find(filter, projection).sort(sort).limit(q.limit).lean();
    res.json({
      items: items.map((v) => ({
        id: v._id.toString(),
        title: v.title,
        description: v.description,
        thumbnailUrl: v.thumbnailUrl,
        duration: v.duration,
        viewCount: v.viewCount,
        owner: v.owner,
        createdAt: v.createdAt,
      })),
    });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid query', 'validation_error', err.flatten()));
    next(err);
  }
}

async function searchSuggest(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ items: [] });

    // Cheap autocomplete: prefix-match popular video titles + tags.
    const titles = await Video.find(
      { status: 'ready', visibility: 'public', title: new RegExp(`^${q.replace(/[\\.+*?^$()[\]{}|]/g, '\\$&')}`, 'i') },
      'title',
    )
      .sort({ viewCount: -1 })
      .limit(8)
      .lean();

    const fromTags = await Video.aggregate([
      { $match: { status: 'ready', visibility: 'public', tags: { $regex: `^${q}`, $options: 'i' } } },
      { $unwind: '$tags' },
      { $match: { tags: { $regex: `^${q}`, $options: 'i' } } },
      { $group: { _id: '$tags', n: { $sum: '$viewCount' } } },
      { $sort: { n: -1 } },
      { $limit: 5 },
    ]);

    const set = new Set();
    for (const t of titles) set.add(t.title);
    for (const t of fromTags) set.add(`#${t._id}`);
    res.json({ items: [...set].slice(0, 10) });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  initUpload,
  uploadStatus,
  uploadChunk,
  completeUpload,
  getVideo,
  updateVideo,
  deleteVideo,
  feed,
  search,
  searchSuggest,
};
