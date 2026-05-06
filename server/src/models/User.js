'use strict';

const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 32, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String, default: '' },

    channelName: { type: String, default: '' },
    channelDescription: { type: String, default: '' },

    role: { type: String, enum: ['viewer', 'creator', 'admin'], default: 'viewer', index: true },
    isVerified: { type: Boolean, default: false },

    subscriberCount: { type: Number, default: 0 },
    subscriptionCount: { type: Number, default: 0 },

    refreshTokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

UserSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    username: this.username,
    avatarUrl: this.avatarUrl,
    channelName: this.channelName || this.username,
    channelDescription: this.channelDescription,
    subscriberCount: this.subscriberCount,
    role: this.role,
    isVerified: this.isVerified,
    createdAt: this.createdAt,
  };
};

UserSchema.methods.toSelf = function toSelf() {
  return { ...this.toPublic(), email: this.email, subscriptionCount: this.subscriptionCount };
};

module.exports = mongoose.model('User', UserSchema);
