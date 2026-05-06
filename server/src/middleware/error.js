'use strict';

const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

function notFoundHandler(req, res, next) {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, 'route_not_found'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  // Mongoose validation
  if (err && err.name === 'ValidationError') {
    return res.status(400).json({
      error: { code: 'validation_error', message: err.message, details: err.errors },
    });
  }

  // Mongo duplicate key
  if (err && err.code === 11000) {
    return res.status(409).json({
      error: { code: 'duplicate_key', message: 'Resource already exists', details: err.keyValue },
    });
  }

  logger.error({ err, path: req.originalUrl }, 'unhandled error');
  return res.status(500).json({
    error: { code: 'internal_error', message: 'Something went wrong' },
  });
}

module.exports = { notFoundHandler, errorHandler };
