'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return null;
}

function requireAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) return next(AppError.unauthorized('Missing access token'));
  try {
    const payload = jwt.verify(token, env.jwt.accessSecret);
    req.user = { id: payload.sub, role: payload.role, username: payload.username };
    next();
  } catch (_err) {
    next(AppError.unauthorized('Invalid or expired access token', 'token_invalid'));
  }
}

function optionalAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.jwt.accessSecret);
    req.user = { id: payload.sub, role: payload.role, username: payload.username };
  } catch (_err) {
    /* ignore — treat as anonymous */
  }
  next();
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) return next(AppError.forbidden(`Requires role: ${roles.join('|')}`));
    next();
  };
}

module.exports = { requireAuth, optionalAuth, requireRole };
