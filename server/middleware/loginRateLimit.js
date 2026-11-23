const rateLimit = require('express-rate-limit');

/**
 * Limits brute-force attempts on POST /admin/login only.
 * Window allows normal Admin retries without locking out legitimate use.
 */
module.exports = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Please try again later.',
    status: 429,
  },
});
