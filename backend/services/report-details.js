const { uploadImage } = require('./cloudinary');
const { prepareImage } = require('./images');

const categories = ['electronics', 'clothing', 'accessories', 'keys', 'other'];

function readReportDetails(body, type, editing = false) {
  const fields = [
    ['title', 'itemName', 'Item name', 120, true],
    ['description', 'itemDesc', 'Description', 2000, false],
    ['location', 'itemLocation', 'Location', 160, true],
    ['contact_info', 'contactInfo', 'Contact information', 254, true],
  ];
  if (type === 'found') {
    fields.push(
      ['verification_question', 'verificationQuestion', 'Verification question', 240, true],
      ['secret_answer', 'verificationAnswer', 'Verification answer', 240, !editing],
    );
  }
  const details = { verification_question: null, secret_answer: null };
  if (!categories.includes(body.category)) {
    return { error: { field: 'itemCategory', error: 'Select an item category.' } };
  }
  details.category = body.category;

  for (const [key, field, label, max, required] of fields) {
    const value = body[key];
    const trimmed = typeof value === 'string' ? value.trim() : null;
    if ((required && !trimmed) || (value != null && trimmed === null) || trimmed?.length > max) {
      return { error: { field, error: `${label} must ${required ? 'be filled in and ' : ''}have at most ${max} characters.` } };
    }
    details[key] = trimmed || null;
  }

  const date = body.date_reported || (!editing && new Date().toISOString().slice(0, 10));
  const parsed = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date) : null;
  if (!parsed || !Number.isFinite(parsed.getTime()) || date.startsWith('0000')
    || parsed.toISOString().slice(0, 10) !== date) {
    return { error: { field: 'itemDate', error: 'Enter a valid calendar date.' } };
  }
  details.date_reported = date;
  details.emoji = typeof body.emoji === 'string' ? body.emoji.slice(0, 1000) : null;
  return { details };
}

async function storeReportImage(file) {
  if (!file) return { imageUrl: null };
  const image = await prepareImage(file.buffer);
  if (!image) {
    return { status: 400, error: 'Choose a valid JPEG, PNG, or WebP photo under 24 megapixels.' };
  }

  try {
    const imageUrl = await uploadImage(image);
    if (imageUrl) return { imageUrl };
  } catch (err) {
    console.error('Cloudinary upload failed:', err.http_code || err.name);
  }
  return { status: 503, error: 'The photo could not be stored. Retry or remove it and save the report.' };
}

module.exports = { readReportDetails, storeReportImage };
