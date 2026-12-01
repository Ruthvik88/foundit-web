const express = require('express');
const multer = require('multer');
const pool = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { limitAttempts } = require('../middleware/rate-limit');
const { readReportDetails, storeReportImage } = require('../services/report-details');
const { sendClaimNotification } = require('../services/email');

const router = express.Router();

// Multer — store in memory for Cloudinary upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, fieldSize: 8192, fields: 11, files: 1, parts: 12 },
});

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function validateItemId(req, res, next) {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Item not found' });
  next();
}

// Public responses exclude reporter contact details and verification answers.
const PUBLIC_COLUMNS = `
  id, type, title, description, category, location, date_reported,
  verification_question, image_url, emoji,
  status, reported_by, expires_at, returned_at, created_at
`;

// GET /api/items
router.get('/', async (req, res) => {
  try {
    const { type, category, q, status = 'active', location, limit = 12, offset = 0 } = req.query;
    if ([type, category, q, status, location].some(value =>
      value !== undefined && (typeof value !== 'string' || value.length > 200))
      || (type && !['lost', 'found', 'all'].includes(type))
      || !['active', 'claimed', 'returned', 'expired', 'closed', 'all'].includes(status)
      || !/^\d{1,3}$/.test(String(limit)) || typeof limit === 'object' || Number(limit) < 1 || Number(limit) > 100
      || !/^\d{1,6}$/.test(String(offset)) || typeof offset === 'object') {
      return res.status(400).json({ error: 'Check the filters and pagination values.' });
    }

    let baseQuery = `FROM items WHERE 1=1`;
    const params = [];
    let paramIndex = 1;

    // Filter by status
    if (status === 'expired') {
      baseQuery += " AND (status = 'expired' OR (status = 'active' AND (expires_at IS NULL OR expires_at <= NOW())))";
    } else if (status && status !== 'all') {
      baseQuery += ` AND status = $${paramIndex++}`;
      params.push(status);
    }
    if (status === 'active') baseQuery += ' AND expires_at > NOW()';

    // Filter by type (lost / found)
    if (type && type !== 'all') {
      baseQuery += ` AND type = $${paramIndex++}`;
      params.push(type);
    }

    // Filter by category
    if (category && category !== 'all') {
      baseQuery += ` AND category = $${paramIndex++}`;
      params.push(category);
    }

    // Full-text search on title + description
    if (q && q.trim()) {
      baseQuery += ` AND (title ILIKE $${paramIndex} OR description ILIKE $${paramIndex} OR location ILIKE $${paramIndex})`;
      params.push(`%${q.trim()}%`);
      paramIndex++;
    }

    // Location filter
    if (location && location.trim()) {
      baseQuery += ` AND location ILIKE $${paramIndex}`;
      params.push(`%${location.trim()}%`);
      paramIndex++;
    }

    // First get the total count for pagination
    const countQuery = `SELECT COUNT(*) ${baseQuery}`;
    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0].count, 10);

    // Then get the items with pagination
    let itemsQuery = `SELECT ${PUBLIC_COLUMNS} ${baseQuery} ORDER BY created_at DESC, id DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    params.push(parseInt(limit, 10));
    params.push(parseInt(offset, 10));

    const result = await pool.query(itemsQuery, params);
    const hasMore = (parseInt(offset, 10) + parseInt(limit, 10)) < total;

    res.json({
        items: result.rows,
        total: total,
        hasMore: hasMore
    });
  } catch (err) {
    console.error('GET /api/items error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT COUNT(*) FILTER (WHERE status = 'active' AND expires_at > NOW())::int AS active,
             COUNT(*) FILTER (WHERE status = 'returned')::int AS returned
      FROM items
    `);
    res.json(rows[0]);
  } catch (err) {
    console.error('GET /api/items/stats error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to load item totals' });
  }
});

router.get('/:id/suggestions', requireAuth, async (req, res) => {
  try {
    const { rows: [report] } = await pool.query(
      "SELECT title, category, location FROM items WHERE id = $1 AND reported_by = $2 AND type = 'lost'",
      [req.params.id, req.user.id]
    );
    if (!report) return res.status(404).json({ error: 'Lost report not found' });

    const { rows } = await pool.query(`
      WITH title_words AS (
        SELECT DISTINCT word
        FROM regexp_split_to_table(lower($1), '[^[:alnum:]]+') AS words(word)
        WHERE length(word) >= 3
      ), candidates AS (
        SELECT ${PUBLIC_COLUMNS},
          3 * (SELECT COUNT(*) FROM title_words
               WHERE word = ANY(regexp_split_to_array(lower(items.title), '[^[:alnum:]]+')))
          + CASE WHEN category = $2 AND category <> 'other' THEN 1 ELSE 0 END
          + CASE WHEN lower(trim(location)) = lower(trim($3)) THEN 2 ELSE 0 END AS score
        FROM items
        WHERE type = 'found' AND status = 'active' AND expires_at > NOW()
          AND created_at >= NOW() - INTERVAL '30 days'
          AND reported_by IS DISTINCT FROM $4
      )
      SELECT ${PUBLIC_COLUMNS} FROM candidates WHERE score > 0
      ORDER BY score DESC, created_at DESC, id DESC LIMIT 5
    `, [report.title, report.category, report.location, req.user.id]);
    res.json(rows);
  } catch (err) {
    console.error('GET item suggestions error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to load suggested matches' });
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  const { limit = '12', offset = '0' } = req.query;
  if (typeof limit !== 'string' || !/^\d{1,2}$/.test(limit) || Number(limit) < 1
    || typeof offset !== 'string' || !/^\d{1,6}$/.test(offset)) {
    return res.status(400).json({ error: 'Check pagination values.' });
  }

  try {
    const { rows } = await pool.query(
      `SELECT ${PUBLIC_COLUMNS} FROM items WHERE reported_by = $1
       ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [req.user.id, Number(limit) + 1, Number(offset)],
    );
    res.json({ items: rows.slice(0, Number(limit)), hasMore: rows.length > Number(limit) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/manage', requireAuth, validateItemId, async (req, res, next) => {
  try {
    const { rows: [item] } = await pool.query(
      `SELECT ${PUBLIC_COLUMNS}, contact_info FROM items WHERE id = $1 AND reported_by = $2`,
      [req.params.id, req.user.id],
    );
    if (!item) return res.status(404).json({ error: 'Your report was not found.' });
    res.json(item);
  } catch (err) {
    next(err);
  }
});

// GET /api/items/:id
router.get('/:id', validateItemId, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${PUBLIC_COLUMNS} FROM items WHERE id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('GET /api/items/:id error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to fetch item' });
  }
});

// POST /api/items
router.post('/', requireAuth,
  limitAttempts('report-ip', req => req.ip, 40, 3600),
  limitAttempts('report-account', req => req.user.id, 15, 3600),
  upload.single('image'), async (req, res, next) => {
    const { type } = req.body || {};
    if (!['lost', 'found'].includes(type)) {
      return res.status(400).json({ field: 'reportType', error: 'Select Lost or Found.' });
    }
    const { details, error } = readReportDetails(req.body);
    if (error) return res.status(400).json(error);

    try {
      const photo = await storeReportImage(req.file);
      if (photo.error) return res.status(photo.status).json({ field: 'itemImage', error: photo.error });

      const { rows: [item] } = await pool.query(
        `INSERT INTO items (type, title, description, category, location, date_reported,
           contact_name, contact_info, verification_question, secret_answer_hash,
           image_url, emoji, reported_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, foundit_hash_answer($10), $11, $12, $13)
         RETURNING ${PUBLIC_COLUMNS}`,
        [
          type, details.title, details.description, details.category, details.location,
          details.date_reported, req.user.name, details.contact_info, details.verification_question,
          details.secret_answer, photo.imageUrl, details.emoji, req.user.id,
        ],
      );
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  },
);

router.patch('/:id', requireAuth, validateItemId,
  limitAttempts('edit-report-account', req => req.user.id, 40, 3600),
  upload.single('image'), async (req, res, next) => {
    const { details, error } = readReportDetails(req.body || {}, true);
    if (error) return res.status(400).json(error);
    const removeImage = req.body.remove_image === 'true';
    if (req.file && removeImage) {
      return res.status(400).json({ field: 'itemImage', error: 'Choose whether to replace or remove the photo.' });
    }

    try {
      const { rows: [existing] } = await pool.query(
        'SELECT status, verification_question FROM items WHERE id = $1 AND reported_by = $2',
        [req.params.id, req.user.id],
      );
      if (!existing) return res.status(404).json({ error: 'Your report was not found.' });
      if (existing.status === 'claimed' || existing.status === 'returned') {
        return res.status(409).json({ error: 'This report already has a claim. Open claim activity to manage the handoff.' });
      }
      if (!details.secret_answer && details.verification_question !== existing.verification_question) {
        return res.status(400).json({
          field: 'verificationAnswer',
          error: 'Enter a new answer when you change the verification question.',
        });
      }
      const photo = await storeReportImage(req.file);
      if (photo.error) return res.status(photo.status).json({ field: 'itemImage', error: photo.error });

      const { rows: [item] } = await pool.query(
        `UPDATE items SET title = $3, description = $4, category = $5, location = $6,
           date_reported = $7, contact_info = $8, verification_question = $9,
           secret_answer_hash = COALESCE(foundit_hash_answer($10), secret_answer_hash),
           image_url = CASE WHEN $11 THEN NULL ELSE COALESCE($12, image_url) END,
           emoji = COALESCE($13, emoji)
         WHERE id = $1 AND reported_by = $2 AND status IN ('active', 'expired', 'closed')
           AND ($10::text IS NOT NULL OR verification_question IS NOT DISTINCT FROM $9)
         RETURNING ${PUBLIC_COLUMNS}`,
        [
          req.params.id, req.user.id, details.title, details.description, details.category,
          details.location, details.date_reported, details.contact_info, details.verification_question,
          details.secret_answer, removeImage, photo.imageUrl, details.emoji,
        ],
      );
      if (!item) return res.status(409).json({ error: 'The report changed while you were editing. Reopen it and try again.' });
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

for (const [action, change] of [
  ['close', "status = 'closed'"],
  ['renew', "status = 'active', expires_at = GREATEST(expires_at, NOW() + INTERVAL '30 days')"],
]) {
  router.patch(`/:id/${action}`, requireAuth, validateItemId, async (req, res, next) => {
    try {
      const { rows: [item] } = await pool.query(
        `UPDATE items SET ${change}
         WHERE id = $1 AND reported_by = $2 AND status IN ('active', 'expired', 'closed')
         RETURNING ${PUBLIC_COLUMNS}`,
        [req.params.id, req.user.id],
      );
      if (item) return res.json(item);

      const { rowCount } = await pool.query(
        'SELECT 1 FROM items WHERE id = $1 AND reported_by = $2',
        [req.params.id, req.user.id],
      );
      if (!rowCount) return res.status(404).json({ error: 'Your report was not found.' });
      res.status(409).json({ error: 'This report already has a claim. Open claim activity to manage the handoff.' });
    } catch (err) {
      next(err);
    }
  });
}

// PATCH /api/items/:id/claim
router.patch('/:id/claim', requireAuth, validateItemId,
  limitAttempts('claim-ip', req => req.ip, 120, 900),
  limitAttempts('claim-item-ip', req => `${req.ip}:${req.params.id.toLowerCase()}`, 10, 900),
  limitAttempts('claim-account', req => req.user.id, 20, 900),
  limitAttempts('claim-item', req => `${req.user.id}:${req.params.id.toLowerCase()}`, 5, 900),
  async (req, res) => {
  try {
    const { answer } = req.body || {};

    if (typeof answer !== 'string' || !answer.trim() || answer.trim().length > 240) {
      return res.status(400).json({ error: 'Answer is required' });
    }
    const itemResult = await pool.query(
      `SELECT id, status, reported_by, secret_answer_hash, COALESCE(expires_at <= NOW(), TRUE) AS expired,
         CASE WHEN status = 'active' AND expires_at > NOW() AND reported_by IS DISTINCT FROM $3::uuid
           THEN foundit_answer_matches($2, secret_answer_hash) ELSE FALSE END AS answer_matches
       FROM items WHERE id = $1`,
      [req.params.id, answer.trim(), req.user.id],
    );

    if (itemResult.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const item = itemResult.rows[0];

    if (item.status !== 'active' || item.expired) {
      return res.status(400).json({ error: 'This item has already been claimed or expired' });
    }

    // Users cannot claim items they reported themselves.
    if (item.reported_by && item.reported_by === req.user.id) {
      return res.status(403).json({ error: 'You cannot claim an item you reported yourself' });
    }

    if (!item.answer_matches) {
      return res.status(400).json({ error: 'Incorrect answer' });
    }

    // One statement commits both writes. A concurrent claim can no longer update the row.
    const { rows: [claimed] } = await pool.query(
      `WITH claimed_item AS (
         UPDATE items SET status = 'claimed'
         WHERE id = $1 AND status = 'active' AND expires_at > NOW() AND secret_answer_hash = $3
         RETURNING ${PUBLIC_COLUMNS}, contact_name, contact_info
       ), saved_match AS (
         INSERT INTO matches (item_id, claimed_by)
         SELECT id, $2 FROM claimed_item RETURNING item_id
       )
       SELECT claimed_item.* FROM claimed_item JOIN saved_match ON id = item_id`,
      [item.id, req.user.id, item.secret_answer_hash]
    );
    if (!claimed) {
      return res.status(409).json({ error: 'This item is no longer available to claim' });
    }

    pool.query('SELECT email FROM users WHERE id = $1 AND email_verified_at IS NOT NULL', [claimed.reported_by])
      .then(({ rows: [reporter] }) => reporter && sendClaimNotification(reporter.email, claimed.title, req.user.name))
      .catch(err => {
        console.error('Claim notification failed:', err.code || err.name);
    });

    res.set('Cache-Control', 'private, no-store').json({ success: true, item: claimed });
  } catch (err) {
    console.error('PATCH /api/items/:id/claim error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to process claim' });
  }
});

router.patch('/:id/return', requireAuth, async (req, res) => {
  try {
    const { rows: [item] } = await pool.query(
      `UPDATE items SET status = 'returned', returned_at = COALESCE(returned_at, NOW())
       WHERE id = $1 AND reported_by = $2 AND status IN ('claimed', 'returned')
       RETURNING ${PUBLIC_COLUMNS}`,
      [req.params.id, req.user.id]
    );
    if (!item) {
      return res.status(404).json({ error: 'Claimed report not found' });
    }
    res.json({ success: true, item });
  } catch (err) {
    console.error('PATCH item return error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to confirm return' });
  }
});

// DELETE /api/items/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM items WHERE id = $1 RETURNING id', [req.params.id]);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/items/:id error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

// PATCH /api/items/:id/expire
router.patch('/:id/expire', requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE items SET status = 'expired' WHERE id = $1 AND status = 'active'
       RETURNING ${PUBLIC_COLUMNS}`,
      [req.params.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Active item not found' });
    }

    res.json({ success: true, item: result.rows[0] });
  } catch (err) {
    console.error('PATCH /api/items/:id/expire error:', err.code || err.name);
    res.status(500).json({ error: 'Failed to expire item' });
  }
});

module.exports = router;
