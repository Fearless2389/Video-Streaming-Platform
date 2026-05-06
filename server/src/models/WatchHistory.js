'use strict';

const mongoose = require('mongoose');

const WatchHistorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true, index: true },
    watchedDuration: { type: Number, default: 0 },
    completedPercentage: { type: Number, default: 0 },
    lastWatchedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true },
);

WatchHistorySchema.index({ userId: 1, videoId: 1 }, { unique: true });

module.exports = mongoose.model('WatchHistory', WatchHistorySchema);
