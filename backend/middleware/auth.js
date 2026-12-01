const { createHash, randomBytes } = require('node:crypto');
const pool = require('../db');

const SESSION_LIFETIME = '8 hours';

function accountDetails(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    is_admin: user.is_admin,
    is_guest: user.is_guest,
    emailVerified: Boolean(user.email_verified_at),
  };
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  await pool.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + $3::interval)',
    [hashToken(token), userId, SESSION_LIFETIME],
  );
  return token;
}

async function createGuestSession() {
  const token = randomBytes(32).toString('hex');
  const { rows: [user] } = await pool.query(
    `WITH guest AS (
       INSERT INTO users (name, is_guest) VALUES ('Guest', TRUE)
       RETURNING id, name, email, is_admin, is_guest, email_verified_at
     ), new_session AS (
       INSERT INTO sessions (token_hash, user_id, expires_at)
       SELECT $1, id, NOW() + $2::interval FROM guest RETURNING user_id
     )
     SELECT guest.* FROM guest JOIN new_session ON guest.id = new_session.user_id`,
    [hashToken(token), SESSION_LIFETIME],
  );
  return { token, user: accountDetails(user) };
}

async function requireAuth(req, res, next) {
  const match = req.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/i);
  if (!match) return res.status(401).json({ error: 'Sign in to continue.' });

  try {
    req.sessionHash = hashToken(match[1]);
    const { rows: [user] } = await pool.query(
      `SELECT u.id, u.name, u.email, u.is_admin, u.is_guest, u.email_verified_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
      [req.sessionHash],
    );
    if (!user) return res.status(401).json({ error: 'Your session expired. Sign in again.' });

    req.user = accountDetails(user);
    res.set('Cache-Control', 'private, no-store');
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin access required' });
  next();
}

module.exports = {
  accountDetails, createSession, createGuestSession, requireAuth, requireAdmin,
};
