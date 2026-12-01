BEGIN;

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_credentials_check;
ALTER TABLE users ADD CONSTRAINT users_credentials_check CHECK (
  (is_guest AND email IS NULL AND password_hash IS NULL AND email_verified_at IS NULL AND NOT is_admin)
  OR (NOT is_guest AND email IS NOT NULL AND password_hash IS NOT NULL)
);

COMMIT;
