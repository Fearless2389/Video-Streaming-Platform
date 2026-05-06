'use strict';

const express = require('express');
const ctl = require('../controllers/analytics.controller');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * @openapi
 * /api/analytics/events:
 *   post:
 *     summary: Batch-ingest client analytics events
 *     tags: [analytics]
 */
router.post('/analytics/events', optionalAuth, ctl.ingestEvents);

/**
 * @openapi
 * /api/creator/analytics/overview:
 *   get:
 *     summary: Creator dashboard totals
 *     tags: [analytics]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/creator/analytics/overview', requireAuth, ctl.overview);

/**
 * @openapi
 * /api/creator/analytics/views:
 *   get:
 *     summary: Views over time (line-chart series)
 *     tags: [analytics]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/creator/analytics/views', requireAuth, ctl.viewsTimeseries);

router.get('/creator/analytics/watch-time', requireAuth, ctl.watchTimeTimeseries);
router.get('/creator/analytics/subscribers', requireAuth, ctl.subscribersTimeseries);
router.get('/creator/analytics/videos', requireAuth, ctl.videosTable);
router.get('/creator/analytics/retention/:videoId', requireAuth, ctl.audienceRetention);
router.get('/creator/analytics/traffic-sources', requireAuth, ctl.trafficSources);

module.exports = router;
