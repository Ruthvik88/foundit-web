const jwt = require('jsonwebtoken');
const pool = require('../db');

/**
 * Require a valid JWT. Attaches req.user = { id, name, email }.
 * Returns 401 if token is missing or invalid.
 */
function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = {
      id: decoded.id,
      name: decoded.name,
      email: decoded.email,
    };

    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Optional auth — attaches req.user if a valid token is present,
 * but does not block the request if missing.
 */
function optionalAuth(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const token = header.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = {
        id: decoded.id,
        name: decoded.name,
        email: decoded.email,
      };
    }
  } catch (_) {
    // Token invalid — continue without user
  }
  next();
}

async function requireAdmin(req, res, next) {
  try {
    const { rows } = await pool.query('SELECT is_admin FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]?.is_admin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
  } catch (err) {
    return next(err);
  }
  next();
}

module.exports = { requireAuth, optionalAuth, requireAdmin };
