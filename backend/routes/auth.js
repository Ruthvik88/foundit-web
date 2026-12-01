const { createHash, randomBytes } = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const {
  accountDetails, createSession, createGuestSession, requireAuth,
} = require('../middleware/auth');
const { limitAttempts } = require('../middleware/rate-limit');
const { sendVerificationCode } = require('../services/email');

const router = express.Router();
const EMAIL_PATTERN = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 255) : '';
}

function codeHash(code) {
  return createHash('sha256').update(code.toLowerCase()).digest('hex');
}

async function issueSession(res, user, status) {
  const token = await createSession(user.id);
  res.set('Cache-Control', 'private, no-store').status(status).json({ token, user: accountDetails(user) });
}

router.post('/register', limitAttempts('register-ip', req => req.ip, 12, 3600), async (req, res, next) => {
  try {
    const { name, password } = req.body || {};
    const email = normalizeEmail(req.body?.email);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120
      || !EMAIL_PATTERN.test(email) || email.length > 254 || typeof password !== 'string') {
      return res.status(400).json({ error: 'Enter your name, a valid email, and a password.' });
    }
    if (password.length < 12 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ error: 'Use a password of at least 12 characters and at most 72 bytes.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const { rows: [user] } = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, name, email, is_admin, is_guest, email_verified_at`,
      [name.trim(), email, passwordHash],
    );
    if (!user) return res.status(400).json({ error: 'An account with this email already exists. Sign in instead.' });
    await issueSession(res, user, 201);
  } catch (err) {
    next(err);
  }
});

router.post('/guest', limitAttempts('guest-ip', req => req.ip, 15, 3600), async (_req, res, next) => {
  try {
    const session = await createGuestSession();
    res.set('Cache-Control', 'private, no-store').status(201).json(session);
  } catch (err) {
    next(err);
  }
});

router.post('/login',
  limitAttempts('login-ip', req => req.ip, 30, 900),
  limitAttempts('login-account', req => normalizeEmail(req.body?.email), 10, 900),
  async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const { password } = req.body || {};
      if (!EMAIL_PATTERN.test(email) || email.length > 254 || typeof password !== 'string' || !password || password.length > 512) {
        return res.status(400).json({ error: 'Enter your email and password.' });
      }
      const { rows: [user] } = await pool.query(
        'SELECT id, name, email, password_hash, is_admin, is_guest, email_verified_at FROM users WHERE email = $1',
        [email],
      );
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      await issueSession(res, user, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/me', requireAuth, (req, res) => res.json(req.user));

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [req.sessionHash]);
    res.sendStatus(204);
  } catch (err) {
    next(err);
  }
});

router.post('/verification/send', requireAuth,
  limitAttempts('send-code-ip', req => req.ip, 25, 900),
  limitAttempts('send-code-account', req => req.user.id, 1, 60),
  async (req, res, next) => {
    if (req.user.is_guest) return res.status(403).json({ error: 'Sign in with an email address to enable email notifications.' });
    if (req.user.emailVerified) return res.status(400).json({ error: 'Your email is already verified.' });

    const code = randomBytes(16).toString('hex');
    const hash = codeHash(code);
    try {
      await pool.query(
        `INSERT INTO email_verifications (user_id, code_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '15 minutes')
         ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at`,
        [req.user.id, hash],
      );
    } catch (err) {
      return next(err);
    }
    try {
      if (await sendVerificationCode(req.user.email, code)) return res.sendStatus(204);
    } catch (err) {
      console.error('Verification email delivery failed:', err.code || err.name);
    }
    try {
      await pool.query('DELETE FROM email_verifications WHERE user_id = $1 AND code_hash = $2', [req.user.id, hash]);
    } catch (err) {
      return next(err);
    }
    res.status(503).json({ error: 'Could not send the verification email. Try again in a minute.' });
  },
);

router.post('/verification/confirm', requireAuth,
  limitAttempts('verify-code-ip', req => req.ip, 30, 900),
  limitAttempts('verify-code-account', req => req.user.id, 5, 900),
  async (req, res, next) => {
    const { code } = req.body || {};
    if (req.user.is_guest) return res.status(403).json({ error: 'Sign in with an email address to enable email notifications.' });
    if (typeof code !== 'string' || !/^[0-9a-f]{32}$/i.test(code.trim())) {
      return res.status(400).json({ error: 'Paste the full verification code from your email.' });
    }
    try {
      const { rows: [user] } = await pool.query(
        `WITH verified AS (
           DELETE FROM email_verifications WHERE user_id = $1 AND code_hash = $2 AND expires_at > NOW()
           RETURNING user_id
         )
         UPDATE users SET email_verified_at = NOW() FROM verified WHERE users.id = verified.user_id
         RETURNING users.id, name, email, is_admin, is_guest, email_verified_at`,
        [req.user.id, codeHash(code.trim())],
      );
      if (!user) return res.status(400).json({ error: 'The code is incorrect or expired. Request a new code if needed.' });
      res.json(accountDetails(user));
    } catch (err) {
      next(err);
    }
  },
);

module.exports = router;
