'use strict';

const User = require('../models/User');
const Video = require('../models/Video');
const Subscription = require('../models/Subscription');
const AppError = require('../utils/AppError');

async function getChannel(req, res, next) {
  try {
    const user = await User.findOne({ username: req.params.username });
    if (!user) throw AppError.notFound('Channel not found');

    let subscribed = false;
    if (req.user) {
      subscribed = !!(await Subscription.findOne({ subscriberId: req.user.id, channelId: user._id }).lean());
    }

    const videos = await Video.find({
      'owner.userId': user._id,
      status: 'ready',
      visibility: 'public',
    })
      .sort({ publishedAt: -1, _id: -1 })
      .limit(30)
      .lean();

    res.json({
      channel: user.toPublic(),
      subscribed,
      videos: videos.map((v) => ({
        id: v._id.toString(),
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        duration: v.duration,
        viewCount: v.viewCount,
        publishedAt: v.publishedAt,
        createdAt: v.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getChannel };
