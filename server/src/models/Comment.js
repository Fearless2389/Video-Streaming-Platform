'use strict';

const mongoose = require('mongoose');

const CommentSchema = new mongoose.Schema(
  {
    videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    username: String,
    avatarUrl: String,
    text: { type: String, required: true, maxlength: 5000 },
    parentCommentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null, index: true },
    likeCount: { type: Number, default: 0 },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true },
);

CommentSchema.index({ videoId: 1, parentCommentId: 1, createdAt: -1 });

module.exports = mongoose.model('Comment', CommentSchema);
