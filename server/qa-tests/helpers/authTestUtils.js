const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { AdminUser } = require('../../models');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required for auth tests');
  }
  return secret;
}

function signTestToken(payload = {}, options = {}) {
  const { id = 999001, username = 'qa_security_admin' } = payload;
  return jwt.sign({ id, username }, getJwtSecret(), {
    expiresIn: '1h',
    ...options,
  });
}

function signExpiredToken(payload = {}) {
  return signTestToken(payload, { expiresIn: '-1s' });
}

function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}

/**
 * Ensure a disposable admin exists for password-change / login tests.
 * @returns {Promise<{ username: string, password: string, id: number, cleanup: () => Promise<void> }>}
 */
async function ensureTestAdmin(overrides = {}) {
  const username = overrides.username || `qa_sec_${Date.now()}`;
  const password = overrides.password || 'TestPass1';
  const hash = await bcrypt.hash(password, 10);

  const existing = await AdminUser.findOne({ where: { username } });
  if (existing) {
    await existing.update({ password: hash });
    return {
      id: existing.id,
      username,
      password,
      cleanup: async () => {
        await AdminUser.destroy({ where: { username } });
      },
    };
  }

  const created = await AdminUser.create({ username, password: hash });
  return {
    id: created.id,
    username,
    password,
    cleanup: async () => {
      await AdminUser.destroy({ where: { username } });
    },
  };
}

module.exports = {
  signTestToken,
  signExpiredToken,
  authHeader,
  ensureTestAdmin,
  getJwtSecret,
};
