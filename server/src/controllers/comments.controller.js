'use strict';

const mongoose = require('mongoose');
const { z } = require('zod');
const Comment = require('../models/Comment');
const Video = require('../models/Video');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const listSchema = z.object({
  parentId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});

const createSchema = z.object({
  text: z.string().min(1).max(5000),
  parentCommentId: z.string().optional(),
});

async function listComments(req, res, next) {
  try {
    const q = listSchema.parse(req.query);
    const filter = {
      videoId: new mongoose.Types.ObjectId(req.params.id),
      isDeleted: false,
      parentCommentId: q.parentId ? new mongoose.Types.ObjectId(q.parentId) : null,
    };

    const items = await Comment.find(filter).sort({ createdAt: -1 }).limit(q.limit).lean();

    // Top-level: include up-to-3 latest replies inline.
    if (!q.parentId) {
      const ids = items.map((c) => c._id);
      const replies = await Comment.find({
        parentCommentId: { $in: ids },
        isDeleted: false,
      })
        .sort({ createdAt: 1 })
        .lean();

      const repliesByParent = new Map();
      const replyCountByParent = new Map();
      for (const r of replies) {
        const k = r.parentCommentId.toString();
        if (!repliesByParent.has(k)) repliesByParent.set(k, []);
        repliesByParent.get(k).push(r);
        replyCountByParent.set(k, (replyCountByParent.get(k) || 0) + 1);
      }
      for (const c of items) {
        const k = c._id.toString();
        c.replies = (repliesByParent.get(k) || []).slice(0, 3);
        c.replyCount = replyCountByParent.get(k) || 0;
      }
    }

    res.json({ items });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid query', 'validation_error', err.flatten()));
    next(err);
  }
}

async function createComment(req, res, next) {
  try {
    const body = createSchema.parse(req.body);
    const video = await Video.findById(req.params.id).lean();
    if (!video) throw AppError.notFound('Video not found');

    const author = await User.findById(req.user.id).lean();

    const comment = await Comment.create({
      videoId: video._id,
      userId: author._id,
      username: author.username,
      avatarUrl: author.avatarUrl,
      text: body.text,
      parentCommentId: body.parentCommentId ? new mongoose.Types.ObjectId(body.parentCommentId) : null,
    });

    await Video.updateOne({ _id: video._id }, { $inc: { commentCount: 1 } });

    // Realtime: notify the video owner of a new comment, unless they wrote it themselves.
    try {
      const { emitToUser } = require('../sockets');
      const ownerId = video.owner?.userId?.toString();
      if (ownerId && ownerId !== author._id.toString()) {
        emitToUser(ownerId, 'new-comment', {
          videoId: video._id.toString(),
          videoTitle: video.title,
          comment: { id: comment._id.toString(), text: comment.text, username: comment.username, createdAt: comment.createdAt },
        });
      }
    } catch (_e) {
      /* sockets are best-effort */
    }

    res.status(201).json({ comment });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

async function deleteComment(req, res, next) {
  try {
    const c = await Comment.findById(req.params.id);
    if (!c || c.isDeleted) throw AppError.notFound('Comment not found');
    if (c.userId.toString() !== req.user.id && req.user.role !== 'admin') throw AppError.forbidden();

    c.isDeleted = true;
    c.text = '[deleted]';
    await c.save();
    await Video.updateOne({ _id: c.videoId }, { $inc: { commentCount: -1 } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

module.exports = { listComments, createComment, deleteComment };
