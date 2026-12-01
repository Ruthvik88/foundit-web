const pool = require('../db');

const problem = (status, error) => ({ status, body: { error } });
const changed = state => ({ status: 200, body: { success: true, state } });

// Lock the report first in every write. Approval, cancellation and return then
// see the latest response state and cannot overwrite one another.
async function withReport(where, id, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [item] } = await client.query(
      `SELECT id, type, title, status, reported_by, proof_version,
         COALESCE(expires_at > NOW(), FALSE) AS current
       FROM items WHERE ${where} FOR UPDATE`,
      [id],
    );
    const result = await work(client, item);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function submitResponse(itemId, userId, { kind, answer, note, contact }) {
  return withReport('id = $1', itemId, async (client, item) => {
    if (!item) return problem(404, 'Report not found.');
    if (item.reported_by === userId) return problem(403, 'You cannot respond to your own report.');
    if (!item.reported_by || item.status !== 'active' || !item.current) {
      return problem(409, 'This report is unavailable for responses.');
    }
    if (item.type !== (kind === 'claim' ? 'found' : 'lost')) {
      return problem(409, 'Open the report to choose the correct response.');
    }
    const existing = await client.query(
      "SELECT 1 FROM item_responses WHERE item_id = $1 AND claimed_by = $2 AND state IN ('pending', 'approved')",
      [item.id, userId],
    );
    if (existing.rowCount) return problem(409, 'You already have an open response. Check My Activity.');

    if (kind === 'claim') {
      const { rows: [proof] } = await client.query(
        'SELECT foundit_answer_matches($2, secret_answer_hash) AS valid FROM items WHERE id = $1',
        [item.id, answer],
      );
      if (!proof.valid) return problem(400, 'Incorrect answer');
    }

    const { rows: [response] } = await client.query(
      `INSERT INTO item_responses (item_id, claimed_by, kind, state, note, response_contact, proof_version)
       VALUES ($1, $2, $3, 'pending', $4, $5, $6) RETURNING id AS match_id, kind, state`,
      [item.id, userId, kind, note, contact, kind === 'claim' ? item.proof_version : null],
    );
    return {
      status: 200,
      body: { success: true, ...response },
      notification: { reporterId: item.reported_by, title: item.title, kind },
    };
  });
}

async function reviewResponse(responseId, user, action) {
  return withReport('id = (SELECT item_id FROM item_responses WHERE id = $1)', responseId, async (client, item) => {
    if (!item) return problem(404, 'Response not found.');
    const { rows: [response] } = await client.query('SELECT * FROM item_responses WHERE id = $1', [responseId]);
    const allowed = action === 'withdraw' ? response.claimed_by === user.id
      : action === 'dismiss' ? user.is_admin
        : item.reported_by === user.id;
    if (!allowed) return problem(404, 'Response not found.');

    if (action === 'approve') {
      if (response.state === 'approved' && item.status === 'claimed') return changed('approved');
      if (response.state !== 'pending' || item.status !== 'active' || !item.current || !response.claimed_by) {
        return problem(409, 'This response cannot be approved. Check the report and any active handoff.');
      }
      if (response.kind === 'claim' && response.proof_version !== item.proof_version) {
        return problem(409, 'The verification answer changed. Decline this claim so the claimant can try again.');
      }
      await client.query("UPDATE item_responses SET state = 'approved', reviewed_at = NOW() WHERE id = $1", [responseId]);
      await client.query("UPDATE items SET status = 'claimed' WHERE id = $1", [item.id]);
      return changed('approved');
    }

    const state = action === 'withdraw' ? 'withdrawn' : 'rejected';
    if (response.state === state) return changed(state);
    if (item.status === 'returned' || !['pending', 'approved'].includes(response.state)) {
      return problem(409, 'This response can no longer be changed.');
    }
    await client.query(
      'UPDATE item_responses SET state = $2, reviewed_at = NOW(), moderation_note = $3 WHERE id = $1',
      [responseId, state, action === 'dismiss' ? 'Dismissed by a moderator.' : null],
    );
    if (response.state === 'approved' && item.status === 'claimed') {
      await client.query(
        "UPDATE items SET status = 'active', expires_at = GREATEST(expires_at, NOW() + INTERVAL '7 days') WHERE id = $1",
        [item.id],
      );
    }
    return changed(state);
  });
}

async function confirmHandoff(itemId, userId, responseId) {
  return withReport('id = $1', itemId, async (client, item) => {
    if (item?.reported_by !== userId || !['claimed', 'returned'].includes(item.status)) {
      return problem(404, 'Approved handoff not found.');
    }
    const { rows: [handoff] } = await client.query(
      'SELECT state FROM item_responses WHERE id = $1 AND item_id = $2',
      [responseId, item.id],
    );
    const expected = item.status === 'claimed' ? 'approved' : 'returned';
    if (handoff?.state !== expected) {
      return problem(409, 'This handoff changed. Open My Activity and check the current handoff.');
    }
    if (item.status !== 'returned') {
      await client.query(
        `UPDATE item_responses SET state = CASE WHEN state = 'approved' THEN 'returned' ELSE 'rejected' END,
           reviewed_at = NOW() WHERE item_id = $1 AND state IN ('approved', 'pending')`,
        [item.id],
      );
    }
    const { rows: [result] } = await client.query(
      `UPDATE items SET status = 'returned', returned_at = COALESCE(returned_at, NOW()) WHERE id = $1
       RETURNING id, type, title, description, category, location, date_reported,
         CASE WHEN type = 'found' THEN verification_question END AS verification_question,
         image_url, emoji, status, reported_by, expires_at, returned_at, created_at`,
      [item.id],
    );
    return { status: 200, body: { success: true, item: result } };
  });
}

module.exports = { submitResponse, reviewResponse, confirmHandoff };
