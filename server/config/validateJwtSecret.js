const MIN_JWT_SECRET_LENGTH = 32;

/**
 * Fail fast if JWT_SECRET is missing or too weak.
 * Call once at process startup (before serving requests).
 */
function validateJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || typeof secret !== 'string' || !secret.trim()) {
    throw new Error(
      'JWT_SECRET is missing. Set a strong secret (at least 32 characters) in the environment.'
    );
  }

  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters (got ${secret.length}).`
    );
  }
}

module.exports = { validateJwtSecret, MIN_JWT_SECRET_LENGTH };
