BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION foundit_hash_answer(answer text) RETURNS text
LANGUAGE sql STRICT SET search_path = pg_catalog, public, extensions
AS $$ SELECT crypt(encode(digest(lower(btrim(answer)), 'sha256'), 'hex'), gen_salt('bf', 10)) $$;

CREATE OR REPLACE FUNCTION foundit_answer_matches(answer text, answer_hash text) RETURNS boolean
LANGUAGE sql STRICT SET search_path = pg_catalog, public, extensions
AS $$ SELECT answer_hash = crypt(encode(digest(lower(btrim(answer)), 'sha256'), 'hex'), answer_hash) $$;

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE items ADD COLUMN IF NOT EXISTS secret_answer_hash TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'items' AND column_name = 'secret_answer'
  ) THEN
    UPDATE items SET secret_answer_hash = foundit_hash_answer(secret_answer)
    WHERE secret_answer_hash IS NULL;
    ALTER TABLE items DROP COLUMN secret_answer;
  END IF;
END $$;

ALTER TABLE items ALTER COLUMN secret_answer_hash SET NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS email_verifications (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE EXECUTE ON FUNCTION foundit_hash_answer(text), foundit_answer_matches(text, text) FROM PUBLIC;

COMMIT;
