'use strict';

const express = require('express');
const { register, login, refresh, logout, me } = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

const router = express.Router();

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     summary: Create a new account
 *     tags: [auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, email, password]
 *             properties:
 *               username: { type: string }
 *               email: { type: string }
 *               password: { type: string }
 *               channelName: { type: string }
 *     responses:
 *       201: { description: Created }
 */
router.post('/register', authLimiter, register);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     summary: Log in with email-or-username + password
 *     tags: [auth]
 */
router.post('/login', authLimiter, login);

/**
 * @openapi
 * /api/auth/refresh-token:
 *   post:
 *     summary: Exchange a refresh token for a new access+refresh pair
 *     tags: [auth]
 */
router.post('/refresh-token', authLimiter, refresh);

/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     summary: Invalidate all refresh tokens for the current user
 *     tags: [auth]
 *     security: [{ bearerAuth: [] }]
 */
router.post('/logout', requireAuth, logout);

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     summary: Get the current authenticated user
 *     tags: [auth]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/me', requireAuth, me);

module.exports = router;
