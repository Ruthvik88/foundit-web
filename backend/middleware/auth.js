const { createHash, randomBytes } = require('node:crypto');
const pool = require('../db');

const campusDomains = (process.env.CAMPUS_EMAIL_DOMAINS || '')
  .split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
const campusExceptions = (process.env.CAMPUS_EMAIL_EXCEPTIONS || '')
  .split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
const requiresVerification = process.env.NODE_ENV === 'production' || campusDomains.length > 0 || campusExceptions.length > 0;

function isCampusEmail(email) {
  return campusDomains.includes(email.split('@')[1]) || campusExceptions.includes(email);
}

function accountDetails(user) {
  const campusEligible = isCampusEmail(user.email);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    is_admin: user.is_admin,
    campusEligible,
    verificationRequired: requiresVerification && (!campusEligible || !user.email_verified_at),
  };
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function createSession(userId) {
  const token = randomBytes(32).toString('hex');
  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '8 hours')",
    [hashToken(token), userId],
  );
  return token;
}

async function requireAuth(req, res, next) {
  const match = req.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/i);
  if (!match) return res.status(401).json({ error: 'Sign in to continue.' });

  try {
    req.sessionHash = hashToken(match[1]);
    const { rows: [user] } = await pool.query(
      `SELECT u.id, u.name, u.email, u.is_admin, u.email_verified_at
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

function requireCampusParticipation(req, res, next) {
  if (req.user.verificationRequired) {
    return res.status(403).json({
      code: 'CAMPUS_VERIFICATION_REQUIRED',
      error: 'Verify an eligible campus email before posting or claiming an item.',
    });
  }
  next();
}

module.exports = {
  accountDetails, createSession, isCampusEmail, requiresVerification,
  requireAuth, requireAdmin, requireCampusParticipation,
};
