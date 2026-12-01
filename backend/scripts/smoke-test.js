/**
 * FoundIt API smoke test.
 *
 * Exercises the backend end-to-end with built-in fetch and prints
 * PASS / FAIL / MISSING (route not implemented) per check plus a summary
 * table. Exits 1 when any check FAILs.
 *
 * All generated data is prefixed with "[TEST]" and deleted at the end via
 * the admin delete route using a moderator account.
 *
 * Usage:
 *   npm run test:api
 *
 * Env (never hardcoded):
 *   API_BASE  (default http://localhost:3000)
 *   SMOKE_ADMIN_EMAIL and SMOKE_ADMIN_PASSWORD (test moderator credentials)
 */
const path = require('path');
// Load backend/.env so API_BASE and moderator credentials can be set locally.
// (explicit env vars still take precedence via process.env below).
try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch {
  // dotenv not installed — fall back to whatever is in process.env
}
const API_BASE = process.env.API_BASE || 'http://localhost:3000';
const { SMOKE_ADMIN_EMAIL, SMOKE_ADMIN_PASSWORD } = process.env;
const testCloudinary = process.env.SMOKE_CLOUDINARY === 'true';

const TAG = '[TEST]';
const ts = Date.now();
const results = [];
const createdItemIds = [];

let failures = 0;
let missing = 0;

function fail(message) {
  throw new Error(message);
}

function missingRoute(message) {
  const err = new Error(message);
  err.isMissing = true;
  throw err;
}

async function test(name, fn) {
  try {
    const detail = await fn();
    results.push({ check: name, status: 'PASS', detail: detail || '' });
    console.log(`PASS    ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    if (err && err.isMissing) {
      missing += 1;
      results.push({ check: name, status: 'MISSING', detail: err.message });
      console.log(`MISSING ${name} — ${err.message}`);
    } else {
      failures += 1;
      results.push({ check: name, status: 'FAIL', detail: err ? err.message : String(err) });
      console.log(`FAIL    ${name} — ${err ? err.message : err}`);
    }
  }
}

async function parseBody(res) {
  const text = await res.text();
  try {
    return { json: JSON.parse(text), text };
  } catch {
    return { json: null, text };
  }
}

// Express returns an HTML "Cannot GET /..." page for unknown routes, while
// every implemented API route returns JSON — use that to detect MISSING.
function routeMissing(res, parsed) {
  return res.status === 404 && parsed.json === null && /cannot (GET|POST|PATCH|PUT|DELETE)/i.test(parsed.text);
}

function expectStatus(res, parsed, expected, label) {
  if (routeMissing(res, parsed)) missingRoute(`${label}: route not implemented`);
  if (res.status !== expected) {
    fail(`${label}: expected ${expected}, got ${res.status} — ${parsed.text.slice(0, 200)}`);
  }
  return parsed.json;
}

function withTimeout(ms = 15000) {
  return AbortSignal.timeout(ms);
}

async function api(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const options = { method, headers, signal: withTimeout() };
  if (form) {
    options.body = form; // fetch sets multipart boundary automatically
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${path}`, options);
  return { res, parsed: await parseBody(res) };
}

function buildItemForm(title, secretAnswer) {
  const form = new FormData();
  form.set('type', 'found');
  form.set('title', title);
  form.set('description', `${TAG} smoke-test item ${title}`);
  form.set('category', 'electronics');
  form.set('location', `${TAG} Library`);
  form.set('contact_info', `smoke-${ts}@college.edu`);
  form.set('verification_question', `${TAG} What is the test answer?`);
  form.set('secret_answer', secretAnswer);
  form.set('emoji', '🔌');
  return form;
}

async function main() {
  console.log(`FoundIt smoke test → ${API_BASE}\n`);

  if (!SMOKE_ADMIN_EMAIL || !SMOKE_ADMIN_PASSWORD) {
    throw new Error('Set SMOKE_ADMIN_EMAIL and SMOKE_ADMIN_PASSWORD before running the smoke test.');
  }
  const moderatorLogin = await api('POST', '/api/auth/login', {
    body: { email: SMOKE_ADMIN_EMAIL, password: SMOKE_ADMIN_PASSWORD },
  });
  const { token: moderatorToken } = expectStatus(moderatorLogin.res, moderatorLogin.parsed, 200, 'admin login');
  const moderator = await api('GET', '/api/auth/me', { token: moderatorToken });
  if (!expectStatus(moderator.res, moderator.parsed, 200, 'admin identity').is_admin) {
    throw new Error('The smoke test account must have moderation access.');
  }

  const emailA = `${TAG}-a-${ts}@college.edu`.replace(/[\[\] ]/g, '').toLowerCase();
  const emailB = `${TAG}-b-${ts}@college.edu`.replace(/[\[\] ]/g, '').toLowerCase();
  let tokenA = null;
  let tokenB = null;
  let claimItemId = null; // reported by A, claimed by B
  let ownItemId = null; // reported by A, used for the own-claim check

  // 1. Health -------------------------------------------------------
  await test('GET /api/health', async () => {
    const { res, parsed } = await api('GET', '/api/health');
    const body = expectStatus(res, parsed, 200, 'health');
    if (body.status !== 'ok') fail(`unexpected body: ${parsed.text.slice(0, 120)}`);
    return 'status ok';
  });

  // 2. Auth ----------------------------------------------------------
  await test('Guest sessions can post and claim, and cannot moderate', async () => {
    const { res: reporterRes, parsed: reporterBody } = await api('POST', '/api/auth/guest');
    const reporter = expectStatus(reporterRes, reporterBody, 201, 'guest sign-in');
    if (!reporter.token || !reporter.user.is_guest || reporter.user.email !== null || reporter.user.is_admin) {
      fail('Guest identity had unexpected permissions or credentials');
    }

    const { res: itemRes, parsed: itemBody } = await api('POST', '/api/items', {
      token: reporter.token,
      form: buildItemForm(`${TAG} Guest Item ${ts}`, 'guest answer'),
    });
    const item = expectStatus(itemRes, itemBody, 201, 'guest report');
    createdItemIds.push(item.id);

    const claimGuestRes = await api('POST', '/api/auth/guest');
    const claimer = expectStatus(claimGuestRes.res, claimGuestRes.parsed, 201, 'claimant guest sign-in');
    const claim = await api('PATCH', `/api/items/${item.id}/claim`, {
      token: claimer.token, body: { answer: 'guest answer' },
    });
    const claimed = expectStatus(claim.res, claim.parsed, 200, 'guest claim');
    if (!claimed.item.contact_info) fail('Verified guest claim did not get private contact details');

    const moderation = await api('DELETE', `/api/items/${item.id}`, { token: reporter.token });
    expectStatus(moderation.res, moderation.parsed, 403, 'guest moderation');
    for (const { token } of [reporter, claimer]) {
      const signOut = await api('POST', '/api/auth/logout', { token });
      expectStatus(signOut.res, signOut.parsed, 204, 'guest sign-out');
      const current = await api('GET', '/api/auth/me', { token });
      expectStatus(current.res, current.parsed, 401, 'revoked guest session');
    }
    return 'post and claim succeeded, moderation blocked';
  });

  await test('POST /api/auth/register', async () => {
    const { res, parsed } = await api('POST', '/api/auth/register', {
      body: { name: `${TAG} User A`, email: emailA, password: 'Test@1234-foundit' },
    });
    const body = expectStatus(res, parsed, 201, 'register');
    if (!body.token) fail('no token returned');
    tokenA = body.token;
    return emailA;
  });

  await test('POST /api/auth/register duplicate → 400', async () => {
    const { res, parsed } = await api('POST', '/api/auth/register', {
      body: { name: `${TAG} User A`, email: emailA, password: 'Test@1234-foundit' },
    });
    expectStatus(res, parsed, 400, 'duplicate register');
    return 'duplicate rejected';
  });

  await test('POST /api/auth/register user B', async () => {
    const { res, parsed } = await api('POST', '/api/auth/register', {
      body: { name: `${TAG} User B`, email: emailB, password: 'Test@1234-foundit' },
    });
    const body = expectStatus(res, parsed, 201, 'register B');
    tokenB = body.token;
    return emailB;
  });

  await test('POST /api/auth/login', async () => {
    const { res, parsed } = await api('POST', '/api/auth/login', {
      body: { email: emailA, password: 'Test@1234-foundit' },
    });
    const body = expectStatus(res, parsed, 200, 'login');
    if (!body.token) fail('no token returned');
    tokenA = body.token;
    return 'token issued';
  });

  await test('POST /api/auth/login wrong password → 401', async () => {
    const { res, parsed } = await api('POST', '/api/auth/login', {
      body: { email: emailA, password: 'Wrong@1234' },
    });
    expectStatus(res, parsed, 401, 'wrong password');
    return 'rejected';
  });

  await test('GET /api/auth/me', async () => {
    const { res, parsed } = await api('GET', '/api/auth/me', { token: tokenA });
    const body = expectStatus(res, parsed, 200, 'me');
    if (body.email !== emailA) fail(`unexpected user: ${parsed.text.slice(0, 120)}`);
    return body.email;
  });

  // 3. Items listing + filters ----------------------------------------
  await test('GET /api/items', async () => {
    const { res, parsed } = await api('GET', '/api/items');
    const body = expectStatus(res, parsed, 200, 'list items');
    const list = body.items || body;
    if (!Array.isArray(list)) fail(`unexpected shape: ${parsed.text.slice(0, 120)}`);
    return `${list.length} item(s)`;
  });

  for (const [label, query] of [
    ['filter type=lost', 'type=lost&limit=5'],
    ['filter category=electronics', 'category=electronics&limit=5'],
    ['filter q=library', 'q=library&limit=5'],
    ['filter location=library', 'location=library&limit=5'],
    ['filter status=active', 'status=active&limit=5'],
    ['pagination limit/offset', 'status=all&limit=2&offset=0'],
  ]) {
    await test(`GET /api/items (${label})`, async () => {
      const { res, parsed } = await api('GET', `/api/items?${query}`);
      const body = expectStatus(res, parsed, 200, label);
      const list = body.items || body;
      if (!Array.isArray(list)) fail(`unexpected shape: ${parsed.text.slice(0, 120)}`);
      if (query.includes('limit=2') && body.items && typeof body.hasMore !== 'boolean') {
        fail('pagination response missing hasMore flag');
      }
      return `${list.length} item(s)`;
    });
  }

  // 4. Create with image -------------------------------------------------
  await test('POST /api/items multipart report', async () => {
    const form = buildItemForm(`${TAG} Multipart Item ${ts}`, 'plug answer');
    if (testCloudinary) {
      const png = await require('sharp')({ create: {
        width: 8, height: 8, channels: 3, background: 'blue',
      } }).png().toBuffer();
      form.set('image', new Blob([png], { type: 'image/png' }), 'fixture.png');
    }
    const { res, parsed } = await api('POST', '/api/items', {
      token: tokenA,
      form,
    });
    const body = expectStatus(res, parsed, 201, 'create multipart report');
    if (!body.id) fail('no id returned');
    createdItemIds.push(body.id);
    if (testCloudinary && (!body.image_url || !/cloudinary|res\.cloudinary\.com/i.test(body.image_url))) {
      fail(`image_url is not a Cloudinary URL: ${String(body.image_url).slice(0, 120)}`);
    }
    return testCloudinary ? body.image_url : 'report created';
  });

  await test('POST /api/items without auth → 401', async () => {
    const { res, parsed } = await api('POST', '/api/items', {
      form: buildItemForm(`${TAG} No Auth ${ts}`, 'nope'),
    });
    expectStatus(res, parsed, 401, 'unauthenticated create');
    return 'rejected';
  });

  // Items used for the claim + matches checks (reported by A).
  await test('setup: create claim fixtures', async () => {
    for (const [title, answer, store] of [
      [`${TAG} Claim Item ${ts}`, 'blue rocket', 'claim'],
      [`${TAG} Own Item ${ts}`, 'my own stuff', 'own'],
    ]) {
      const { res, parsed } = await api('POST', '/api/items', {
        token: tokenA,
        form: buildItemForm(title, answer),
      });
      const body = expectStatus(res, parsed, 201, `create ${store} fixture`);
      createdItemIds.push(body.id);
      if (store === 'claim') claimItemId = body.id;
      else ownItemId = body.id;
    }
    return '2 fixtures created';
  });

  // 5. Claim flow ----------------------------------------------------------
  await test('PATCH /api/items/:id/claim wrong answer → 400', async () => {
    const { res, parsed } = await api('PATCH', `/api/items/${claimItemId}/claim`, {
      token: tokenB,
      body: { answer: 'definitely wrong' },
    });
    expectStatus(res, parsed, 400, 'wrong answer');
    return 'rejected';
  });

  await test('PATCH /api/items/:id/claim correct answer', async () => {
    const { res, parsed } = await api('PATCH', `/api/items/${claimItemId}/claim`, {
      token: tokenB,
      body: { answer: 'Blue Rocket' }, // case-insensitive match
    });
    const body = expectStatus(res, parsed, 200, 'correct answer');
    if (!body.success) fail(`unexpected body: ${parsed.text.slice(0, 120)}`);
    return 'claimed';
  });

  await test('PATCH /api/items/:id/claim own item → blocked', async () => {
    const { res, parsed } = await api('PATCH', `/api/items/${ownItemId}/claim`, {
      token: tokenA,
      body: { answer: 'my own stuff' },
    });
    if (routeMissing(res, parsed)) missingRoute('claim route not implemented');
    if (![400, 403].includes(res.status)) {
      fail(`own claim not blocked: got ${res.status} — ${parsed.text.slice(0, 160)}`);
    }
    return `blocked (${res.status})`;
  });

  // 6. Matches ----------------------------------------------------------------
  await test('GET /api/matches/my (claimer sees claim)', async () => {
    const { res, parsed } = await api('GET', '/api/matches/my', { token: tokenB });
    const body = expectStatus(res, parsed, 200, 'matches/my');
    const list = Array.isArray(body) ? body : body.matches || body.items;
    if (!Array.isArray(list)) fail(`unexpected shape: ${parsed.text.slice(0, 120)}`);
    if (!list.some((m) => m.item_id === claimItemId || m.id === claimItemId)) {
      fail('claim not present in claimer matches');
    }
    return `${list.length} match(es)`;
  });

  await test('GET /api/matches/my (reporter has no claim)', async () => {
    const { res, parsed } = await api('GET', '/api/matches/my', { token: tokenA });
    const body = expectStatus(res, parsed, 200, 'matches/my reporter');
    const list = Array.isArray(body) ? body : body.matches || body.items;
    if (!Array.isArray(list)) fail(`unexpected shape: ${parsed.text.slice(0, 120)}`);
    if (list.some((m) => m.item_id === claimItemId || m.id === claimItemId)) {
      fail('reporter should not see the claim in /my');
    }
    return `${list.length} match(es)`;
  });

  await test('GET /api/matches/incoming (reporter sees claim)', async () => {
    const { res, parsed } = await api('GET', '/api/matches/incoming', { token: tokenA });
    const body = expectStatus(res, parsed, 200, 'matches/incoming');
    const list = Array.isArray(body) ? body : body.matches || body.items;
    if (!Array.isArray(list)) fail(`unexpected shape: ${parsed.text.slice(0, 120)}`);
    if (!list.some((m) => m.item_id === claimItemId || m.id === claimItemId)) {
      fail('claim not visible to reporter in incoming');
    }
    return `${list.length} match(es)`;
  });

  await test('GET /api/matches/incoming (others do not)', async () => {
    const { res, parsed } = await api('GET', '/api/matches/incoming', { token: tokenB });
    const body = expectStatus(res, parsed, 200, 'matches/incoming other');
    const list = Array.isArray(body) ? body : body.matches || body.items;
    if (!Array.isArray(list)) fail(`unexpected shape: ${parsed.text.slice(0, 120)}`);
    if (list.some((m) => m.item_id === claimItemId || m.id === claimItemId)) {
      fail('non-reporter should not see the claim in incoming');
    }
    return `${list.length} match(es)`;
  });

  // 7. Admin --------------------------------------------------------------------
    await test('PATCH /api/items/:id/expire without a session → 401', async () => {
      const { res, parsed } = await api('PATCH', `/api/items/${ownItemId}/expire`);
      expectStatus(res, parsed, 401, 'expire without a session');
      return 'rejected';
    });

    await test('PATCH /api/items/:id/expire as moderator', async () => {
      const { res, parsed } = await api('PATCH', `/api/items/${ownItemId}/expire`, {
        token: moderatorToken,
      });
      const body = expectStatus(res, parsed, 200, 'expire as moderator');
      if (!body.success) fail(`unexpected body: ${parsed.text.slice(0, 120)}`);
      return 'expired';
    });

    await test('DELETE /api/items/:id without a session → 401', async () => {
      const { res, parsed } = await api('DELETE', `/api/items/${ownItemId}`);
      expectStatus(res, parsed, 401, 'delete without a session');
      return 'rejected';
    });

    await test('DELETE /api/items/:id as moderator', async () => {
      // Create a throwaway item just for the delete check.
      const title = `${TAG} Delete Me ${ts}`;
      const created = await api('POST', '/api/items', {
        token: tokenA,
        form: buildItemForm(title, 'delete me'),
      });
      const createdBody = expectStatus(created.res, created.parsed, 201, 'create delete fixture');
      createdItemIds.push(createdBody.id);

      const { res, parsed } = await api('DELETE', `/api/items/${createdBody.id}`, {
        token: moderatorToken,
      });
      const body = expectStatus(res, parsed, 200, 'delete as moderator');
      if (!body.success) fail(`unexpected body: ${parsed.text.slice(0, 120)}`);
      const idx = createdItemIds.indexOf(createdBody.id);
      if (idx !== -1) createdItemIds.splice(idx, 1);
      return 'deleted';
    });

  await test('Report management is owner-only and follows the report lifecycle', async () => {
    const title = `${TAG} Manage Report ${ts}`;
    const created = await api('POST', '/api/items', { token: tokenA, form: buildItemForm(title, 'red lanyard') });
    const { id } = expectStatus(created.res, created.parsed, 201, 'management fixture');
    createdItemIds.push(id);
    const listing = `/api/items/${id}`;
    const mine = await api('GET', '/api/items/mine?limit=1', { token: tokenA });
    const ownerPage = expectStatus(mine.res, mine.parsed, 200, 'owner listing');
    if (ownerPage.items[0]?.id !== id || !ownerPage.hasMore) fail('Missing latest report or next-page flag');
    if ('contact_info' in ownerPage.items[0]) fail('Owner listing exposes private contact');
    const ownerDetails = await api('GET', `${listing}/manage`, { token: tokenA });
    const details = expectStatus(ownerDetails.res, ownerDetails.parsed, 200, 'owner details');
    if (!details.contact_info || 'secret_answer_hash' in details) fail('Owner details expose the wrong fields');
    const outsider = await api('GET', `${listing}/manage`, { token: tokenB });
    expectStatus(outsider.res, outsider.parsed, 404, 'private owner details');

    const changes = buildItemForm(`${title} edited`, '');
    changes.set('date_reported', details.date_reported);
    const unauthorized = await api('PATCH', listing, { token: tokenB, form: changes });
    expectStatus(unauthorized.res, unauthorized.parsed, 404, 'other user edit');
    const edited = await api('PATCH', listing, { token: tokenA, form: changes });
    if (expectStatus(edited.res, edited.parsed, 200, 'owner edit').title !== `${title} edited`) fail('Title update missing');
    changes.set('verification_question', 'What brand is it?');
    const incomplete = await api('PATCH', listing, { token: tokenA, form: changes });
    const validation = expectStatus(incomplete.res, incomplete.parsed, 400, 'changed question without answer');
    if (validation.field !== 'verificationAnswer') fail('Changed question did not require a new answer');

    const denied = await api('PATCH', `${listing}/close`, { token: tokenB });
    expectStatus(denied.res, denied.parsed, 404, 'other user close');
    const closed = await api('PATCH', `${listing}/close`, { token: tokenA });
    if (expectStatus(closed.res, closed.parsed, 200, 'owner close').status !== 'closed') fail('Report did not close');
    const active = await api('GET', `/api/items?q=${encodeURIComponent(title)}`);
    if (expectStatus(active.res, active.parsed, 200, 'active filters').total !== 0) fail('Closed report still on active board');
    const renewed = await api('PATCH', `${listing}/renew`, { token: tokenA });
    if (expectStatus(renewed.res, renewed.parsed, 200, 'owner renew').status !== 'active') fail('Report did not reopen');
    const publicListing = await api('GET', listing);
    if ('contact_info' in expectStatus(publicListing.res, publicListing.parsed, 200, 'public link')) fail('Public link exposes private contact');
    const claimed = await api('PATCH', `${listing}/claim`, { token: tokenB, body: { answer: 'red lanyard' } });
    expectStatus(claimed.res, claimed.parsed, 200, 'existing answer after edit');
    const blocked = await api('PATCH', `${listing}/renew`, { token: tokenA });
    expectStatus(blocked.res, blocked.parsed, 409, 'renewal during a claim');
    return 'edit, close, and renew verified';
  });

  // Cleanup -----------------------------------------------------------------------
  console.log('\nCleaning up test items…');
  {
    let deleted = 0;
    for (const id of [...createdItemIds]) {
      try {
        const { res } = await api('DELETE', `/api/items/${id}`, { token: moderatorToken });
        if (res.status === 200) {
          deleted += 1;
          createdItemIds.splice(createdItemIds.indexOf(id), 1);
        } else {
          console.log(`Cleanup: DELETE ${id} → ${res.status}`);
        }
      } catch (err) {
        console.log(`Cleanup: DELETE ${id} failed — ${err.message}`);
      }
    }
    console.log(`Cleanup: deleted ${deleted} item(s), ${createdItemIds.length} remaining.`);
  }

  // Summary -------------------------------------------------------------------------
  const passed = results.filter((r) => r.status === 'PASS').length;
  console.log('\n— Summary —');
  console.table(results.map(({ check, status, detail }) => ({ check, status, detail })));
  console.log(`PASS: ${passed}  FAIL: ${failures}  MISSING: ${missing}`);

  if (createdItemIds.length > 0) {
    console.log(`WARNING: ${createdItemIds.length} ${TAG} item(s) left in the database (cleanup incomplete).`);
  }

  process.exit(failures || missing ? 1 : 0);
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
