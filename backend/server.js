require('dotenv').config();

const path = require('node:path');
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const { initEmailTransporter } = require('./services/email');

const authRoutes = require('./routes/auth');
const itemsRoutes = require('./routes/items');
const matchesRoutes = require('./routes/matches');

const app = express();
const PORT = process.env.PORT || 3000;
const frontendDirectory = path.join(__dirname, '..', 'frontend');
if (process.env.RENDER === 'true') app.set('trust proxy', 1);

// ── CORS ─────────────────────────────────────────────────────────────
const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.RENDER_EXTERNAL_URL,
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:5501',
  'http://127.0.0.1:5501',
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, Postman, server-to-server)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(Object.assign(new Error('This website is not allowed to use the API.'), { status: 403 }));
  },
}));

// ── Body parsers ────────────────────────────────────────────────────
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb', parameterLimit: 20 }));

// ── Health check ────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Routes ──────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/items', itemsRoutes);
app.use('/api/matches', matchesRoutes);

// Use the current origin when Express serves both the site and the API.
app.get('/api-config.js', (_req, res) => {
  res.type('js').send("window.FOUNDIT_API_BASE = '';\n");
});
app.get('/admin', (req, res) => {
  if (req.path.endsWith('/')) return res.redirect('/admin');
  return res.sendFile(path.join(frontendDirectory, 'admin.html'));
});
app.get(['/items/:id', '/activity', '/profile'], (_req, res) => {
  res.sendFile(path.join(frontendDirectory, 'index.html'));
});
app.use(express.static(frontendDirectory));

// ── Global error handler ────────────────────────────────────────────
app.use((err, req, res, _next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File too large. Maximum size is 5 MB.' });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({ error: 'The report has too many fields, or one of the fields is too long.' });
  }
  if (err.status === 403) return res.status(403).json({ error: err.message });
  if (err.status === 413) return res.status(413).json({ error: 'The request is too large.' });
  if (err.status === 400) return res.status(400).json({ error: 'The request could not be read.' });

  console.error('Unhandled request error:', err.code || err.name);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Auto-expire job ─────────────────────────────────────────────────
const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

async function expireOldItems() {
  try {
    const result = await pool.query(
      "UPDATE items SET status = 'expired' WHERE expires_at < NOW() AND status = 'active'"
    );
    if (result.rowCount > 0) {
      console.log(`⏰  Auto-expired ${result.rowCount} item(s)`);
    }
  } catch (err) {
    console.error('Auto-expire job error:', err.code || err.name);
  }
}

async function pruneExpiredAuthData() {
  try {
    await Promise.all([
      pool.query('DELETE FROM sessions WHERE expires_at <= NOW()'),
      pool.query('DELETE FROM email_verifications WHERE expires_at <= NOW()'),
      pool.query('DELETE FROM rate_limits WHERE expires_at <= NOW()'),
    ]);
  } catch (err) {
    console.error('Auth cleanup error:', err.code || err.name);
  }
}

// ── Start server ────────────────────────────────────────────────────
async function start() {
  // Verify database connection
  try {
    await pool.query('SELECT returned_at, secret_answer_hash, proof_version FROM items LIMIT 0');
    await pool.query('SELECT state, kind, response_contact FROM item_responses LIMIT 0');
    await pool.query('SELECT token_hash FROM sessions LIMIT 0');
    await pool.query('SELECT is_guest FROM users LIMIT 0');
    console.log('🗄️  Database connected');
  } catch (err) {
    console.error('Database startup check failed:', err.code || err.name);
    console.error('Check DATABASE_URL, database TLS, and the migrations in backend/migrations.');
    process.exit(1);
  }

  // Initialize email transporter
  initEmailTransporter();

  // Run expire job once on startup, then every 24 hours
  expireOldItems();
  setInterval(expireOldItems, TWENTY_FOUR_HOURS);
  pruneExpiredAuthData();
  setInterval(pruneExpiredAuthData, 60 * 60 * 1000);

  app.listen(PORT, () => {
    console.log(`\n🚀  CampusClaim API running on http://localhost:${PORT}`);
    console.log(`   Health check: http://localhost:${PORT}/api/health\n`);
  });
}

start();
