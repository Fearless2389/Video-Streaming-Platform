'use strict';

const express = require('express');
const ctl = require('../controllers/videos.controller');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// JSON-typed (init/complete/update) routes use the global express.json parser from index.js.
// The chunk endpoint accepts a raw octet stream and bypasses that parser.

/**
 * @openapi
 * /api/videos/feed:
 *   get:
 *     summary: Personalized / recent video feed (paginated)
 *     tags: [videos]
 */
router.get('/feed', optionalAuth, ctl.feed);

/**
 * @openapi
 * /api/videos/search:
 *   get:
 *     summary: Full-text search over title, description, and tags
 *     tags: [videos]
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema: { type: string }
 */
router.get('/search', optionalAuth, ctl.search);

/**
 * @openapi
 * /api/videos/search/suggest:
 *   get:
 *     summary: Autocomplete suggestions
 *     tags: [videos]
 */
router.get('/search/suggest', ctl.searchSuggest);

/**
 * @openapi
 * /api/videos/upload/init:
 *   post:
 *     summary: Begin a chunked upload session
 *     tags: [videos]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/upload/init', requireAuth, uploadLimiter, ctl.initUpload);

/**
 * @openapi
 * /api/videos/upload/{uploadId}/status:
 *   get:
 *     summary: List received and missing chunk indices for a session (used to resume)
 *     tags: [videos]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/upload/:uploadId/status', requireAuth, ctl.uploadStatus);

/**
 * @openapi
 * /api/videos/upload/{uploadId}/chunk:
 *   post:
 *     summary: Upload a single chunk (raw octet stream)
 *     tags: [videos]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: index
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/octet-stream:
 *           schema: { type: string, format: binary }
 */
router.post('/upload/:uploadId/chunk', requireAuth, ctl.uploadChunk);

/**
 * @openapi
 * /api/videos/upload/{uploadId}/complete:
 *   post:
 *     summary: Concatenate chunks and enqueue transcode
 *     tags: [videos]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/upload/:uploadId/complete', requireAuth, ctl.completeUpload);

/**
 * @openapi
 * /api/videos/{id}:
 *   get:
 *     summary: Get a single video
 *     tags: [videos]
 */
router.get('/:id', optionalAuth, ctl.getVideo);

/**
 * @openapi
 * /api/videos/{id}:
 *   put:
 *     summary: Update video metadata (owner or admin)
 *     tags: [videos]
 *     security: [{ bearerAuth: [] }]
 */
router.put('/:id', requireAuth, ctl.updateVideo);

/**
 * @openapi
 * /api/videos/{id}:
 *   delete:
 *     summary: Delete a video and all its files (owner or admin)
 *     tags: [videos]
 *     security: [{ bearerAuth: [] }]
 */
router.delete('/:id', requireAuth, ctl.deleteVideo);

module.exports = router;
