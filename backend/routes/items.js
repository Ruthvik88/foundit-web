const express = require('express');
const multer = require('multer');
const pool = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { uploadImage } = require('../services/cloudinary');
const { sendClaimNotification } = require('../services/email');

const router = express.Router();

// Multer — store in memory for Cloudinary upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
});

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

    let baseQuery = `FROM items WHERE 1=1`;
    const params = [];
    let paramIndex = 1;

    // Filter by status
    if (status && status !== 'all') {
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
    console.error('GET /api/items error:', err);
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
    console.error('GET /api/items/stats error:', err);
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
    console.error('GET item suggestions error:', err);
    res.status(500).json({ error: 'Failed to load suggested matches' });
  }
});

// GET /api/items/:id
router.get('/:id', async (req, res) => {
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
    console.error('GET /api/items/:id error:', err);
    res.status(500).json({ error: 'Failed to fetch item' });
  }
});

// POST /api/items
router.post('/', requireAuth, upload.single('image'), async (req, res) => {
  try {
    const {
      type,
      title,
      description,
      category,
      location,
      contact_info,
      verification_question,
      secret_answer,
      emoji,
      date_reported,
    } = req.body;

    // Validation
    if (!type || !title || !category || !location || !contact_info || !secret_answer) {
      return res.status(400).json({
        error: 'Required fields: type, title, category, location, contact_info, secret_answer',
      });
    }

    if (!['lost', 'found'].includes(type)) {
      return res.status(400).json({ error: 'Type must be "lost" or "found"' });
    }

    // Upload image to Cloudinary if present
    let imageUrl = null;
    if (req.file) {
      imageUrl = await uploadImage(req.file.buffer, req.file.originalname);
    }

    const result = await pool.query(
      `INSERT INTO items
        (type, title, description, category, location, date_reported,
         contact_name, contact_info, verification_question, secret_answer,
         image_url, emoji, reported_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING ${PUBLIC_COLUMNS}`,
      [
        type,
        title.trim(),
        description ? description.trim() : null,
        category,
        location.trim(),
        date_reported || new Date().toISOString().split('T')[0],
        req.user.name,                       // contact_name from auth user
        contact_info.trim(),
        verification_question || null,
        secret_answer.trim(),
        imageUrl,
        emoji || null,
        req.user.id,
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('POST /api/items error:', err);
    res.status(500).json({ error: 'Failed to create item' });
  }
});

// PATCH /api/items/:id/claim
router.patch('/:id/claim', requireAuth, async (req, res) => {
  try {
    const { answer } = req.body;

    if (typeof answer !== 'string' || !answer.trim()) {
      return res.status(400).json({ error: 'Answer is required' });
    }

    const itemResult = await pool.query(
      'SELECT id, title, status, reported_by, secret_answer, expires_at <= NOW() AS expired FROM items WHERE id = $1',
      [req.params.id]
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

    // Case-insensitive answer comparison
    const userAnswer = answer.trim().toLowerCase();
    const correctAnswer = (item.secret_answer || '').trim().toLowerCase();

    if (userAnswer !== correctAnswer) {
      return res.status(400).json({ error: 'Incorrect answer' });
    }

    // One statement commits both writes. A concurrent claim can no longer update the row.
    const { rows: [claimed] } = await pool.query(
      `WITH claimed_item AS (
         UPDATE items SET status = 'claimed'
         WHERE id = $1 AND status = 'active' AND expires_at > NOW()
         RETURNING ${PUBLIC_COLUMNS}, contact_name, contact_info
       ), saved_match AS (
         INSERT INTO matches (item_id, claimed_by)
         SELECT id, $2 FROM claimed_item RETURNING item_id
       )
       SELECT claimed_item.* FROM claimed_item JOIN saved_match ON id = item_id`,
      [item.id, req.user.id]
    );
    if (!claimed) {
      return res.status(409).json({ error: 'This item is no longer available to claim' });
    }

    sendClaimNotification(claimed.contact_info, claimed.title, req.user.name).catch((err) => {
      console.error('Email notification failed:', err);
    });

    res.set('Cache-Control', 'private, no-store').json({ success: true, item: claimed });
  } catch (err) {
    console.error('PATCH /api/items/:id/claim error:', err);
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
    console.error('PATCH item return error:', err);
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
    console.error('DELETE /api/items/:id error:', err);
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
    console.error('PATCH /api/items/:id/expire error:', err);
    res.status(500).json({ error: 'Failed to expire item' });
  }
});

module.exports = router;
