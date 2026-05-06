'use strict';

const express = require('express');
const ctl = require('../controllers/users.controller');
const subs = require('../controllers/subscriptions.controller');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * @openapi
 * /api/users/me/subscriptions:
 *   get:
 *     summary: List the authenticated user's subscriptions plus recent videos
 *     tags: [users]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/me/subscriptions', requireAuth, subs.mySubscriptions);

/**
 * @openapi
 * /api/users/{id}/subscribe:
 *   post:
 *     summary: Subscribe to a channel
 *     tags: [users]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/:id/subscribe', requireAuth, subs.subscribe);

/**
 * @openapi
 * /api/users/{id}/subscribe:
 *   delete:
 *     summary: Unsubscribe from a channel
 *     tags: [users]
 *     security: [{ bearerAuth: [] }]
 */
router.delete('/:id/subscribe', requireAuth, subs.unsubscribe);

/**
 * @openapi
 * /api/users/{id}/subscribe:
 *   get:
 *     summary: Check whether the current user is subscribed to a channel
 *     tags: [users]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/:id/subscribe', requireAuth, subs.isSubscribed);

/**
 * @openapi
 * /api/users/{username}:
 *   get:
 *     summary: Public channel page (creator profile + recent videos)
 *     tags: [users]
 */
router.get('/:username', optionalAuth, ctl.getChannel);

module.exports = router;
