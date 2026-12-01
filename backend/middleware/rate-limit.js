const { createHash } = require('node:crypto');
const pool = require('../db');

function limitAttempts(scope, identify, max, windowSeconds) {
  return async (req, res, next) => {
    const identity = identify(req);
    if (!identity) return next();

    const key = createHash('sha256').update(`${scope}:${identity}`).digest('hex');
    try {
      const { rowCount } = await pool.query(
        `INSERT INTO rate_limits (key, attempts, expires_at)
         VALUES ($1, 1, NOW() + $2 * INTERVAL '1 second')
         ON CONFLICT (key) DO UPDATE SET
           attempts = CASE WHEN rate_limits.expires_at <= NOW() THEN 1 ELSE rate_limits.attempts + 1 END,
           expires_at = CASE WHEN rate_limits.expires_at <= NOW() THEN EXCLUDED.expires_at ELSE rate_limits.expires_at END
         WHERE rate_limits.expires_at <= NOW() OR rate_limits.attempts < $3
         RETURNING 1`,
        [key, windowSeconds, max],
      );
      if (!rowCount) {
        return res.set('Retry-After', String(windowSeconds)).status(429)
          .json({ error: 'Too many attempts. Wait a little before trying again.' });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { limitAttempts };
