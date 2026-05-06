'use strict';

class AppError extends Error {
  constructor(code, message, status = 400, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    if (details !== undefined) this.details = details;
  }

  static notFound(message = 'Not found', code = 'not_found') {
    return new AppError(code, message, 404);
  }

  static unauthorized(message = 'Unauthorized', code = 'unauthorized') {
    return new AppError(code, message, 401);
  }

  static forbidden(message = 'Forbidden', code = 'forbidden') {
    return new AppError(code, message, 403);
  }

  static badRequest(message, code = 'bad_request', details) {
    return new AppError(code, message, 400, details);
  }

  static conflict(message, code = 'conflict') {
    return new AppError(code, message, 409);
  }
}

module.exports = AppError;
