const { Pool, types } = require('pg');

let url;
try {
  url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
} catch {
  throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
}
if (url && !['postgres:', 'postgresql:'].includes(url.protocol)) {
  throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
}
const local = !url || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, '\n');
// pg merges URI TLS flags over explicit options. Keep TLS verification under server control.
for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) {
  url?.searchParams.delete(key);
}
types.setTypeParser(1082, date => date); // PostgreSQL DATE has no timezone.

const pool = new Pool({
  connectionString: url?.toString(),
  ssl: local ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err.code || err.name);
});

module.exports = pool;
