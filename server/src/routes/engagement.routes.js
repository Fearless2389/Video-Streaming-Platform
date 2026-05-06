'use strict';

const express = require('express');
const comments = require('../controllers/comments.controller');
const eng = require('../controllers/engagement.controller');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Comment list/create live under a video.
/**
 * @openapi
 * /api/videos/{id}/comments:
 *   get:
 *     summary: List comments for a video (top-level by default; pass parentId for replies)
 *     tags: [comments]
 */
router.get('/videos/:id/comments', optionalAuth, comments.listComments);

/**
 * @openapi
 * /api/videos/{id}/comments:
 *   post:
 *     summary: Create a comment or reply
 *     tags: [comments]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/videos/:id/comments', requireAuth, comments.createComment);

/**
 * @openapi
 * /api/comments/{id}:
 *   delete:
 *     summary: Soft-delete a comment (owner or admin)
 *     tags: [comments]
 *     security: [{ bearerAuth: [] }]
 */
router.delete('/comments/:id', requireAuth, comments.deleteComment);

/**
 * @openapi
 * /api/comments/{id}/like:
 *   post:
 *     summary: Toggle a like on a comment
 *     tags: [comments]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/comments/:id/like', requireAuth, eng.likeComment);

// Video engagement
/**
 * @openapi
 * /api/videos/{id}/like:
 *   post:
 *     summary: Toggle like on a video
 *     tags: [engagement]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/videos/:id/like', requireAuth, eng.likeVideo);

/**
 * @openapi
 * /api/videos/{id}/dislike:
 *   post:
 *     summary: Toggle dislike on a video
 *     tags: [engagement]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/videos/:id/dislike', requireAuth, eng.dislikeVideo);

/**
 * @openapi
 * /api/videos/{id}/my-vote:
 *   get:
 *     summary: Get the current user's vote on a video (1, -1, or 0)
 *     tags: [engagement]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/videos/:id/my-vote', requireAuth, eng.getMyVote);

/**
 * @openapi
 * /api/videos/{id}/views:
 *   post:
 *     summary: Record a view (debounced server-side per user/session)
 *     tags: [engagement]
 */
router.post('/videos/:id/views', optionalAuth, eng.recordView);

module.exports = router;
