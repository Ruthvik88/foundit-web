/**
 * FoundIt demo seed script.
 *
 * Creates 2 demo users (if missing) and inserts 14 realistic campus items
 * with verification Q&A, recent dates, Cloudinary images and reported_by
 * set to one of the demo users.
 *
 * Idempotent: items whose title already exists are skipped.
 *
 * Usage:
 *   npm run seed
 *
 * Env (via backend/.env — never hardcoded):
 *   DATABASE_URL, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const fs = require('fs');
const bcrypt = require('bcryptjs');
const cloudinary = require('cloudinary').v2;
const pool = require('../db');

const SEED_IMAGE_DIR = path.join(__dirname, '..', 'seed-images');

// Fallback demo images (already hosted on Cloudinary's public demo cloud).
// Rotated so every seeded item gets a valid image_url even when no local
// seed image exists for it.
const DEMO_IMAGES = [
  'https://res.cloudinary.com/demo/image/upload/sample.jpg',
  'https://res.cloudinary.com/demo/image/upload/cld-sample.jpg',
  'https://res.cloudinary.com/demo/image/upload/cld-sample-2.jpg',
  'https://res.cloudinary.com/demo/image/upload/cld-sample-3.jpg',
  'https://res.cloudinary.com/demo/image/upload/cld-sample-4.jpg',
  'https://res.cloudinary.com/demo/image/upload/cld-sample-5.jpg',
];

const DEMO_USERS = [
  { name: 'Demo Student One', email: 'demo1@college.edu', password: 'Demo@1234' },
  { name: 'Demo Student Two', email: 'demo2@college.edu', password: 'Demo@1234' },
];

// daysAgo keeps every date_reported within the last 10 days.
const ITEMS = [
  {
    slug: 'silver-macbook-air-m2', type: 'lost', category: 'electronics', emoji: '💻', daysAgo: 1, reporter: 0,
    title: 'Silver MacBook Air M2 13-inch',
    description: 'Silver MacBook Air M2 with a small dent on the front-left corner. Has a blue rocket sticker on the lid.',
    location: 'Main Library, Floor 2',
    contactInfo: 'demo1@college.edu',
    verificationQuestion: 'What sticker is on the lid of the laptop?',
    secretAnswer: 'blue rocket sticker',
  },
  {
    slug: 'black-jbl-flip-6-speaker', type: 'found', category: 'electronics', emoji: '🔊', daysAgo: 2, reporter: 1,
    title: 'Black JBL Flip 6 Speaker',
    description: 'Black portable Bluetooth speaker left on the bleachers. Still powers on and holds a charge.',
    location: 'Recreation Center, Court 3',
    contactInfo: 'demo2@college.edu',
    verificationQuestion: 'What color is the carabiner clipped to the speaker?',
    secretAnswer: 'red',
  },
  {
    slug: 'dorm-keys-blue-lanyard', type: 'lost', category: 'keys', emoji: '🔑', daysAgo: 0, reporter: 0,
    title: 'Dorm Keys with Blue Lanyard',
    description: 'Two brass dorm keys and a mailbox key on a faded blue campus lanyard with a bottle opener.',
    location: 'Engineering Hall Lobby',
    contactInfo: '555-0142',
    verificationQuestion: 'How many keys are on the ring in total?',
    secretAnswer: 'three',
  },
  {
    slug: 'toyota-car-key-gym-tag', type: 'found', category: 'keys', emoji: '🚗', daysAgo: 3, reporter: 1,
    title: 'Toyota Car Key with Gym Tag',
    description: 'Single Toyota fob key with a black rubber cover and a white plastic gym membership tag.',
    location: 'North Campus Parking Lot',
    contactInfo: 'Campus Security Desk',
    verificationQuestion: 'What is written on the gym membership tag?',
    secretAnswer: 'FitZone 042',
  },
  {
    slug: 'navy-north-face-puffer', type: 'lost', category: 'clothing', emoji: '🧥', daysAgo: 1, reporter: 1,
    title: 'Navy North Face Puffer Jacket',
    description: 'Navy blue puffer jacket, size M, with a torn left pocket and initials embroidered inside the collar.',
    location: 'Student Union Food Court',
    contactInfo: 'demo2@college.edu',
    verificationQuestion: 'What is embroidered inside the collar?',
    secretAnswer: 'initials J.K.',
  },
  {
    slug: 'gray-chess-club-hoodie', type: 'found', category: 'clothing', emoji: '👕', daysAgo: 4, reporter: 0,
    title: 'Gray Hoodie with Chess Club Logo',
    description: 'Heather gray hoodie with a black knight chess piece logo and white drawstrings. Size L.',
    location: 'Science Building, Room 204',
    contactInfo: 'demo1@college.edu',
    verificationQuestion: 'What color are the drawstrings?',
    secretAnswer: 'white',
  },
  {
    slug: 'silver-casio-vintage-watch', type: 'lost', category: 'accessories', emoji: '⌚', daysAgo: 2, reporter: 0,
    title: 'Silver Casio Vintage Watch A158',
    description: 'Silver digital Casio A158 with a slightly scratched band and a cracked corner on the case.',
    location: 'Art Studio B',
    contactInfo: 'demo1@college.edu',
    verificationQuestion: 'What is cracked on the watch?',
    secretAnswer: 'corner of the case',
  },
  {
    slug: 'teal-hydro-flask-stickers', type: 'found', category: 'accessories', emoji: '💧', daysAgo: 5, reporter: 1,
    title: 'Teal Hydro Flask with Stickers',
    description: 'Teal 32oz bottle covered in national-park stickers, with a small dent near the base.',
    location: 'Science Building, Room 104',
    contactInfo: '555-0198',
    verificationQuestion: 'Where is the dent on the bottle?',
    secretAnswer: 'near the base',
  },
  {
    slug: 'calculus-textbook-stewart', type: 'lost', category: 'books', emoji: '📚', daysAgo: 6, reporter: 0,
    title: 'Calculus Textbook (Stewart 9th)',
    description: 'Hardcover Stewart Calculus 9th edition with highlighted chapter 4 and a name on the first page.',
    location: 'Math Building, Lecture Hall 1',
    contactInfo: 'demo1@college.edu',
    verificationQuestion: 'Whose name is written on the first page?',
    secretAnswer: 'Property of Maya R',
  },
  {
    slug: 'organic-chemistry-model-kit', type: 'found', category: 'books', emoji: '🧪', daysAgo: 3, reporter: 1,
    title: 'Organic Chemistry Model Kit',
    description: 'Clear plastic box with molecular model atoms and bonds. A few pieces may be missing.',
    location: 'Chemistry Lab 3',
    contactInfo: 'demo2@college.edu',
    verificationQuestion: 'How many black bonds are inside the box?',
    secretAnswer: 'twelve',
  },
  {
    slug: 'student-id-card-priya', type: 'lost', category: 'ID cards', emoji: '🪪', daysAgo: 0, reporter: 1,
    title: 'Student ID Card — Priya S.',
    description: 'Laminated student ID card with a blue strap clip, photo slightly faded on the right edge.',
    location: 'Dining Hall Entrance',
    contactInfo: 'demo2@college.edu',
    verificationQuestion: 'What is the student ID number on the card?',
    secretAnswer: 'LUM-2024-1138',
  },
  {
    slug: 'bus-pass-black-wallet', type: 'found', category: 'ID cards', emoji: '👛', daysAgo: 7, reporter: 0,
    title: 'Bus Pass in Black Wallet',
    description: 'Monthly bus pass inside a small black bifold wallet with one library card tucked behind it.',
    location: 'Bus Stop — West Gate',
    contactInfo: 'demo1@college.edu',
    verificationQuestion: 'Which bus route is printed on the pass?',
    secretAnswer: 'Route 7',
  },
  {
    slug: 'ray-ban-aviator-sunglasses', type: 'lost', category: 'accessories', emoji: '🕶️', daysAgo: 8, reporter: 0,
    title: 'Ray-Ban Aviator Sunglasses',
    description: 'Gold-frame aviators with green lenses in a brown hard case. Engraving on the left arm.',
    location: 'Main Quad Fountain',
    contactInfo: '555-0117',
    verificationQuestion: 'What is engraved on the left arm?',
    secretAnswer: 'RB 3025',
  },
  {
    slug: 'red-wool-scarf', type: 'found', category: 'clothing', emoji: '🧣', daysAgo: 9, reporter: 1,
    title: 'Red Wool Scarf',
    description: 'Long red wool scarf with striped gold trim on the fringe. Found folded on the steps.',
    location: 'Old Chapel Steps',
    contactInfo: 'demo2@college.edu',
    verificationQuestion: 'What trim is on the fringe of the scarf?',
    secretAnswer: 'striped gold trim',
  },
];

const cloudinaryConfigured =
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET;

if (cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
} else {
  console.warn('Cloudinary not configured — seed images will use remote demo URLs as-is.');
}

function findLocalSeedImage(slug) {
  for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
    const candidate = path.join(SEED_IMAGE_DIR, slug + ext);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Resolve an image_url for an item:
 *  1. Upload backend/seed-images/<slug>.jpg (if present) to folder "foundit-seed".
 *  2. Otherwise upload a rotating Cloudinary demo image into "foundit-seed".
 *  3. If any upload fails, fall back to the remote demo URL string so
 *     image_url is still never null.
 */
async function resolveImageUrl(slug, fallbackIndex) {
  const demoUrl = DEMO_IMAGES[fallbackIndex % DEMO_IMAGES.length];
  if (!cloudinaryConfigured) return demoUrl;

  const localFile = findLocalSeedImage(slug);
  try {
    if (localFile) {
      const result = await cloudinary.uploader.upload(localFile, { folder: 'foundit-seed' });
      return { url: result.secure_url, source: 'local' };
    }
    const result = await cloudinary.uploader.upload(demoUrl, { folder: 'foundit-seed' });
    return { url: result.secure_url, source: 'demo-upload' };
  } catch (err) {
    console.warn(`Image upload failed for "${slug}" (${err.message}) — using remote URL fallback.`);
    return { url: demoUrl, source: 'demo-url' };
  }
}

function dateDaysAgo(daysAgo) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
}

async function ensureDemoUsers() {
  const ids = [];
  let created = 0;
  for (const demo of DEMO_USERS) {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [demo.email]);
    if (existing.rows.length > 0) {
      ids.push(existing.rows[0].id);
      continue;
    }
    const passwordHash = await bcrypt.hash(demo.password, 10);
    const inserted = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
      [demo.name, demo.email, passwordHash]
    );
    ids.push(inserted.rows[0].id);
    created += 1;
  }
  return { ids, created };
}

async function main() {
  console.log('Seeding FoundIt demo data…');

  const { ids: reporterIds, created: usersCreated } = await ensureDemoUsers();
  console.log(`Demo users: ${usersCreated} created, ${DEMO_USERS.length - usersCreated} already existed.`);

  let inserted = 0;
  let skipped = 0;
  let withImages = 0;
  const imageSources = { local: 0, 'demo-upload': 0, 'demo-url': 0 };

  for (let i = 0; i < ITEMS.length; i += 1) {
    const item = ITEMS[i];

    const existing = await pool.query('SELECT id FROM items WHERE title = $1', [item.title]);
    if (existing.rows.length > 0) {
      skipped += 1;
      continue;
    }

    const resolved = await resolveImageUrl(item.slug, i);
    const imageUrl = typeof resolved === 'string' ? resolved : resolved.url;
    const source = typeof resolved === 'string' ? 'demo-url' : resolved.source;
    imageSources[source] = (imageSources[source] || 0) + 1;
    if (imageUrl) withImages += 1;

    const reporterId = reporterIds[item.reporter];
    const reporter = DEMO_USERS[item.reporter];

    // Parameterized query so UTF-8 emojis and special characters save correctly.
    await pool.query(
      `INSERT INTO items
        (type, title, description, category, location, date_reported,
         contact_name, contact_info, verification_question, secret_answer_hash,
         image_url, emoji, status, reported_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, foundit_hash_answer($10), $11, $12, 'active', $13, NOW() + INTERVAL '30 days')`,
      [
        item.type,
        item.title,
        item.description,
        item.category,
        item.location,
        dateDaysAgo(item.daysAgo),
        reporter.name,
        item.contactInfo,
        item.verificationQuestion,
        item.secretAnswer,
        imageUrl,
        item.emoji,
        reporterId,
      ]
    );
    inserted += 1;
  }

  console.log('— Seed summary —');
  console.log(`Users:    ${usersCreated} created, ${DEMO_USERS.length - usersCreated} already existed`);
  console.log(`Items:    ${inserted} inserted, ${skipped} skipped (title already exists)`);
  console.log(`Images:   ${withImages}/${ITEMS.length} items have a non-null image_url`);
  console.log(`Sources:  local=${imageSources.local || 0}, cloudinary-demo-upload=${imageSources['demo-upload'] || 0}, remote-url-fallback=${imageSources['demo-url'] || 0}`);
}

main()
  .then(() => pool.end())
  .then(() => console.log('Done.'))
  .catch((err) => {
    console.error('Seed failed:', err);
    pool.end().finally(() => process.exit(1));
  });
