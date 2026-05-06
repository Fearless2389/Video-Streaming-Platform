'use strict';

const mongoose = require('mongoose');

const SubscriptionSchema = new mongoose.Schema(
  {
    subscriberId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    channelId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

SubscriptionSchema.index({ subscriberId: 1, channelId: 1 }, { unique: true });

module.exports = mongoose.model('Subscription', SubscriptionSchema);
