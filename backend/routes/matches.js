const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/matches/my — items claimed by the current user
router.get('/my', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        m.id AS match_id,
        m.claimed_at,
        i.id, i.type, i.title, i.description, i.category, i.location,
        i.date_reported, i.contact_name, i.contact_info,
        i.verification_question, i.image_url, i.emoji, i.status,
        i.created_at, i.returned_at
      FROM matches m
      JOIN items i ON m.item_id = i.id
      WHERE m.claimed_by = $1
      ORDER BY m.claimed_at DESC`,
      [req.user.id]
    );

    res.set('Cache-Control', 'private, no-store').json(result.rows);
  } catch (err) {
    console.error('GET /api/matches/my error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to fetch your claims' });
  }
});

// GET /api/matches/incoming — claims on items reported by the current user.
// Only the reporter sees these; other users get an empty list.
router.get('/incoming', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        m.id AS match_id,
        m.claimed_at,
        m.item_id,
        i.id, i.type, i.title, i.description, i.category, i.location,
        i.date_reported,
        i.verification_question, i.image_url, i.emoji, i.status,
        i.created_at, i.returned_at,
        u.id AS claimed_by_id, u.name AS claimed_by_name,
        CASE WHEN u.email_verified_at IS NOT NULL THEN u.email END AS claimed_by_email
      FROM matches m
      JOIN items i ON m.item_id = i.id
      LEFT JOIN users u ON m.claimed_by = u.id
      WHERE i.reported_by = $1
      ORDER BY m.claimed_at DESC`,
      [req.user.id]
    );

    res.set('Cache-Control', 'private, no-store').json(result.rows);
  } catch (err) {
    console.error('GET /api/matches/incoming error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to fetch incoming claims' });
  }
});

module.exports = router;
