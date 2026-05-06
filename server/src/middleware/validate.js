'use strict';

const AppError = require('../utils/AppError');

// Build a middleware that validates a specific request part against a Zod schema.
// Usage:  router.post('/x', validate({ body: schema }), handler)
function validate(schemas) {
  return (req, _res, next) => {
    try {
      for (const part of ['body', 'query', 'params']) {
        if (!schemas[part]) continue;
        const result = schemas[part].safeParse(req[part]);
        if (!result.success) {
          return next(
            AppError.badRequest(`Invalid ${part}`, 'validation_error', result.error.flatten()),
          );
        }
        req[part] = result.data;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = validate;
