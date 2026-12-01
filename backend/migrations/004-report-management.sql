BEGIN;

ALTER TABLE items DROP CONSTRAINT IF EXISTS items_status_check;
ALTER TABLE items ADD CONSTRAINT items_status_check
  CHECK (status IN ('active', 'claimed', 'returned', 'expired', 'closed'));

CREATE INDEX IF NOT EXISTS idx_items_reporter_recent ON items (reported_by, created_at DESC, id DESC);

COMMIT;
