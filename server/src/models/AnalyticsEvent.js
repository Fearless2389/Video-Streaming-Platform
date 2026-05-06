'use strict';

const mongoose = require('mongoose');

const AnalyticsEventSchema = new mongoose.Schema(
  {
    videoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    eventType: { type: String, enum: ['view', 'watch_time', 'engagement'], required: true, index: true },
    timestamp: { type: Date, default: Date.now, index: true },
    metadata: {
      duration: Number,
      quality: String,
      device: String,
      referrer: String,
      action: String,
    },
  },
  { timestamps: false },
);

AnalyticsEventSchema.index({ ownerId: 1, eventType: 1, timestamp: -1 });
// Optional TTL of 90 days on raw events.
AnalyticsEventSchema.index({ timestamp: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

module.exports = mongoose.model('AnalyticsEvent', AnalyticsEventSchema);
