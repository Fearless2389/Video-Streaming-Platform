'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const registerSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/, 'Letters, digits, underscore only'),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  channelName: z.string().max(100).optional(),
});

const loginSchema = z.object({
  emailOrUsername: z.string().min(3),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

function signAccess(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, username: user.username },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessTtl },
  );
}

function signRefresh(user) {
  return jwt.sign(
    { sub: user._id.toString(), v: user.refreshTokenVersion },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshTtl },
  );
}

async function register(req, res, next) {
  try {
    const body = registerSchema.parse(req.body);
    const existing = await User.findOne({ $or: [{ email: body.email.toLowerCase() }, { username: body.username }] });
    if (existing) throw AppError.conflict('Email or username already in use', 'user_exists');

    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await User.create({
      username: body.username,
      email: body.email.toLowerCase(),
      passwordHash,
      channelName: body.channelName || body.username,
      role: 'creator', // every signup gets creator + viewer perms; admins are seeded manually
    });

    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);
    res.status(201).json({ user: user.toSelf(), accessToken, refreshToken });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const body = loginSchema.parse(req.body);
    const isEmail = body.emailOrUsername.includes('@');
    const user = await User.findOne(
      isEmail ? { email: body.emailOrUsername.toLowerCase() } : { username: body.emailOrUsername },
    );
    if (!user) throw AppError.unauthorized('Invalid credentials', 'invalid_credentials');
    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) throw AppError.unauthorized('Invalid credentials', 'invalid_credentials');

    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);
    res.json({ user: user.toSelf(), accessToken, refreshToken });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const body = refreshSchema.parse(req.body);
    let payload;
    try {
      payload = jwt.verify(body.refreshToken, env.jwt.refreshSecret);
    } catch (_e) {
      throw AppError.unauthorized('Invalid refresh token', 'token_invalid');
    }
    const user = await User.findById(payload.sub);
    if (!user || user.refreshTokenVersion !== payload.v) {
      throw AppError.unauthorized('Refresh token revoked', 'token_revoked');
    }
    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);
    res.json({ accessToken, refreshToken });
  } catch (err) {
    if (err instanceof z.ZodError) return next(AppError.badRequest('Invalid input', 'validation_error', err.flatten()));
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    if (req.user) {
      // Bumping the version invalidates all outstanding refresh tokens for this user.
      await User.updateOne({ _id: req.user.id }, { $inc: { refreshTokenVersion: 1 } });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) throw AppError.notFound('User not found');
    res.json({ user: user.toSelf() });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, refresh, logout, me };
