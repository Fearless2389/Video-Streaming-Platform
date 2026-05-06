'use strict';

const mongoose = require('mongoose');

const LikeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: { type: String, enum: ['video', 'comment'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    value: { type: Number, enum: [1, -1], default: 1 }, // 1 = like, -1 = dislike
  },
  { timestamps: true },
);

LikeSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });

module.exports = mongoose.model('Like', LikeSchema);
