'use strict';

const mongoose = require('mongoose');

const ResolutionSchema = new mongoose.Schema(
  {
    height: Number,
    width: Number,
    bitrate: Number,
    fileSize: Number,
    playlistUrl: String,
  },
  { _id: false },
);

const VideoSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 5000 },
    tags: { type: [String], default: [] },
    category: { type: String, default: 'general', index: true },

    thumbnailUrl: { type: String, default: '' },
    thumbnails: { type: [String], default: [] }, // 25/50/75% timestamps

    duration: { type: Number, default: 0 }, // seconds
    sourceWidth: Number,
    sourceHeight: Number,
    sourceCodec: String,
    sourceBitrate: Number,
    sourceFileSize: Number,

    viewCount: { type: Number, default: 0, index: true },
    likeCount: { type: Number, default: 0 },
    dislikeCount: { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },

    owner: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      username: String,
      avatarUrl: String,
    },

    status: {
      type: String,
      enum: ['uploading', 'processing', 'ready', 'failed'],
      default: 'uploading',
      index: true,
    },
    failureReason: String,

    hlsManifestUrl: { type: String, default: '' },
    resolutions: { type: [ResolutionSchema], default: [] },

    visibility: { type: String, enum: ['public', 'unlisted', 'private'], default: 'public', index: true },

    publishedAt: { type: Date, default: null, index: true },

    // Phase 3 trending; updated by worker cron.
    trendingScore: { type: Number, default: 0, index: true },
  },
  { timestamps: true },
);

VideoSchema.index({ title: 'text', description: 'text', tags: 'text' }, { weights: { title: 5, tags: 3, description: 1 } });
VideoSchema.index({ status: 1, visibility: 1, publishedAt: -1 });

VideoSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    title: this.title,
    description: this.description,
    tags: this.tags,
    category: this.category,
    thumbnailUrl: this.thumbnailUrl,
    thumbnails: this.thumbnails,
    duration: this.duration,
    viewCount: this.viewCount,
    likeCount: this.likeCount,
    dislikeCount: this.dislikeCount,
    commentCount: this.commentCount,
    owner: this.owner,
    status: this.status,
    hlsManifestUrl: this.hlsManifestUrl,
    resolutions: this.resolutions,
    visibility: this.visibility,
    publishedAt: this.publishedAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('Video', VideoSchema);
