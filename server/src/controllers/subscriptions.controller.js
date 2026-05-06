'use strict';

const mongoose = require('mongoose');
const Subscription = require('../models/Subscription');
const User = require('../models/User');
const Video = require('../models/Video');
const AppError = require('../utils/AppError');

async function subscribe(req, res, next) {
  try {
    const channelId = new mongoose.Types.ObjectId(req.params.id);
    const subscriberId = new mongoose.Types.ObjectId(req.user.id);
    if (channelId.equals(subscriberId)) throw AppError.badRequest('Cannot subscribe to yourself');

    const channel = await User.findById(channelId);
    if (!channel) throw AppError.notFound('Channel not found');

    try {
      await Subscription.create({ subscriberId, channelId });
      await User.updateOne({ _id: channelId }, { $inc: { subscriberCount: 1 } });
      await User.updateOne({ _id: subscriberId }, { $inc: { subscriptionCount: 1 } });
    } catch (e) {
      if (e.code === 11000) {
        // already subscribed — idempotent
      } else {
        throw e;
      }
    }
    const updated = await User.findById(channelId);
    res.json({ subscribed: true, subscriberCount: updated.subscriberCount });
  } catch (err) {
    next(err);
  }
}

async function unsubscribe(req, res, next) {
  try {
    const channelId = new mongoose.Types.ObjectId(req.params.id);
    const subscriberId = new mongoose.Types.ObjectId(req.user.id);
    const r = await Subscription.deleteOne({ subscriberId, channelId });
    if (r.deletedCount > 0) {
      await User.updateOne({ _id: channelId }, { $inc: { subscriberCount: -1 } });
      await User.updateOne({ _id: subscriberId }, { $inc: { subscriptionCount: -1 } });
    }
    const updated = await User.findById(channelId);
    res.json({ subscribed: false, subscriberCount: updated?.subscriberCount || 0 });
  } catch (err) {
    next(err);
  }
}

async function isSubscribed(req, res, next) {
  try {
    const channelId = new mongoose.Types.ObjectId(req.params.id);
    const subscriberId = new mongoose.Types.ObjectId(req.user.id);
    const exists = await Subscription.findOne({ subscriberId, channelId }).lean();
    res.json({ subscribed: !!exists });
  } catch (err) {
    next(err);
  }
}

async function mySubscriptions(req, res, next) {
  try {
    const subs = await Subscription.find({ subscriberId: req.user.id }).sort({ createdAt: -1 }).lean();
    const channelIds = subs.map((s) => s.channelId);
    const channels = await User.find({ _id: { $in: channelIds } }).lean();
    const byId = new Map(channels.map((c) => [c._id.toString(), c]));

    // Recent videos from those channels
    const recent = await Video.find({
      'owner.userId': { $in: channelIds },
      status: 'ready',
      visibility: 'public',
    })
      .sort({ publishedAt: -1 })
      .limit(40)
      .lean();

    res.json({
      channels: subs.map((s) => {
        const c = byId.get(s.channelId.toString());
        return c
          ? {
              id: c._id.toString(),
              username: c.username,
              channelName: c.channelName,
              avatarUrl: c.avatarUrl,
              subscriberCount: c.subscriberCount,
              subscribedAt: s.createdAt,
            }
          : null;
      }).filter(Boolean),
      recent: recent.map((v) => ({
        id: v._id.toString(),
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        duration: v.duration,
        viewCount: v.viewCount,
        owner: v.owner,
        publishedAt: v.publishedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { subscribe, unsubscribe, isSubscribed, mySubscriptions };
