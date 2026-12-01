const express = require('express');
const pool = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { reviewResponse } = require('../services/handoffs');

const router = express.Router();
const MATCH_COLUMNS = `
  m.id AS match_id, m.item_id, m.claimed_at, m.reviewed_at, m.kind, m.note, m.moderation_note,
  CASE WHEN m.state = 'approved' AND i.status = 'returned' THEN 'returned' ELSE m.state END AS match_state,
  i.id, i.type, i.title, i.status, i.returned_at,
  COALESCE(i.status = 'active' AND i.expires_at > NOW(), FALSE) AS available
`;
const HANDOFF_OPEN = "m.state = 'approved' AND i.status = 'claimed'";
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

router.get('/my', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${MATCH_COLUMNS},
         CASE WHEN ${HANDOFF_OPEN} THEN i.contact_name END AS contact_name,
         CASE WHEN ${HANDOFF_OPEN} THEN i.contact_info END AS contact_info
       FROM item_responses m JOIN items i ON i.id = m.item_id
       WHERE m.claimed_by = $1 ORDER BY m.claimed_at DESC, m.id DESC`,
      [req.user.id],
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/incoming', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${MATCH_COLUMNS}, u.name AS claimed_by_name,
         CASE WHEN ${HANDOFF_OPEN}
           THEN COALESCE(m.response_contact, CASE WHEN m.kind = 'legacy' AND u.email_verified_at IS NOT NULL THEN u.email END)
         END AS responder_contact,
         COALESCE(m.kind <> 'claim' OR m.proof_version = i.proof_version, FALSE) AS proof_current
       FROM item_responses m JOIN items i ON i.id = m.item_id
       LEFT JOIN users u ON u.id = m.claimed_by
       WHERE i.reported_by = $1 ORDER BY m.claimed_at DESC, m.id DESC`,
      [req.user.id],
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/queue', requireAuth, requireAdmin, async (req, res, next) => {
  const { offset = '0' } = req.query;
  if (typeof offset !== 'string' || !/^\d{1,6}$/.test(offset)) {
    return res.status(400).json({ error: 'Check pagination values.' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT m.id AS match_id, m.item_id, m.claimed_at, m.kind, m.state, i.title, i.type
       FROM item_responses m JOIN items i ON i.id = m.item_id
       WHERE m.state IN ('pending', 'approved')
         AND (i.status = 'claimed' OR (i.status = 'active' AND i.expires_at > NOW()))
       ORDER BY m.claimed_at DESC, m.id DESC LIMIT 31 OFFSET $1`,
      [Number(offset)],
    );
    res.json({ responses: rows.slice(0, 30), hasMore: rows.length > 30 });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/:action', requireAuth, async (req, res, next) => {
  const { id, action } = req.params;
  if (!UUID.test(id) || !['approve', 'decline', 'withdraw', 'dismiss'].includes(action)) {
    return res.status(404).json({ error: 'Response not found.' });
  }
  if (action === 'dismiss' && !req.user.is_admin) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  try {
    const result = await reviewResponse(id, req.user, action);
    res.status(result.status).json(result.body);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
