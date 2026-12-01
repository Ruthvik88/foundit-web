BEGIN;

-- Retire the previous backend’s direct claim table name to guard pending contact details.
ALTER TABLE IF EXISTS matches RENAME TO item_responses;

ALTER TABLE items
  ALTER COLUMN secret_answer_hash DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS proof_version UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE items DROP CONSTRAINT IF EXISTS items_found_answer_check;
ALTER TABLE items ADD CONSTRAINT items_found_answer_check
  CHECK (type <> 'found' OR secret_answer_hash IS NOT NULL);

ALTER TABLE item_responses
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'legacy' CHECK (kind IN ('legacy', 'claim', 'sighting')),
  ADD COLUMN IF NOT EXISTS state TEXT CHECK (state IN ('pending', 'approved', 'rejected', 'withdrawn', 'returned')),
  ADD COLUMN IF NOT EXISTS note TEXT,
  ADD COLUMN IF NOT EXISTS response_contact TEXT,
  ADD COLUMN IF NOT EXISTS proof_version UUID,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS moderation_note TEXT;

WITH existing AS (
  SELECT m.id, i.status, row_number() OVER (
    PARTITION BY m.item_id ORDER BY m.claimed_at DESC NULLS LAST, m.id DESC
  ) AS newest
  FROM item_responses m JOIN items i ON i.id = m.item_id
  WHERE m.state IS NULL
)
UPDATE item_responses m SET state = CASE
  WHEN existing.newest = 1 AND existing.status = 'claimed' THEN 'approved'
  WHEN existing.newest = 1 AND existing.status = 'returned' THEN 'returned'
  ELSE 'rejected'
END
FROM existing WHERE m.id = existing.id;

ALTER TABLE item_responses
  ALTER COLUMN kind DROP DEFAULT,
  ALTER COLUMN state SET DEFAULT 'pending',
  ALTER COLUMN state SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_one_approval ON item_responses (item_id) WHERE state = 'approved';
CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_open_per_responder ON item_responses (item_id, claimed_by)
  WHERE state IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS idx_matches_responder_recent ON item_responses (claimed_by, claimed_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_item ON item_responses (item_id);
CREATE INDEX IF NOT EXISTS idx_matches_review_queue ON item_responses (claimed_at, id) WHERE state IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS idx_items_found_event_date ON items (date_reported) WHERE type = 'found' AND status = 'active';

COMMIT;
