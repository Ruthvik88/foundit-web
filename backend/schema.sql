-- CampusClaim Database Schema
-- Run: psql -d campusclaim -f schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE FUNCTION foundit_hash_answer(answer text) RETURNS text
LANGUAGE sql STRICT SET search_path = pg_catalog, public, extensions
AS $$ SELECT crypt(encode(digest(lower(btrim(answer)), 'sha256'), 'hex'), gen_salt('bf', 10)) $$;

CREATE FUNCTION foundit_answer_matches(answer text, answer_hash text) RETURNS boolean
LANGUAGE sql STRICT SET search_path = pg_catalog, public, extensions
AS $$ SELECT answer_hash = crypt(encode(digest(lower(btrim(answer)), 'sha256'), 'hex'), answer_hash) $$;

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_guest BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT users_credentials_check CHECK (
    (is_guest AND email IS NULL AND password_hash IS NULL AND email_verified_at IS NULL AND NOT is_admin)
    OR (NOT is_guest AND email IS NOT NULL AND password_hash IS NOT NULL)
  )
);

CREATE TABLE items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  location TEXT NOT NULL,
  date_reported DATE NOT NULL DEFAULT CURRENT_DATE,
  contact_name TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  verification_question TEXT,
  secret_answer_hash TEXT NOT NULL,
  image_url TEXT,
  emoji TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'claimed', 'returned', 'expired', 'closed')),
  returned_at TIMESTAMPTZ,
  reported_by UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '30 days',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  claimed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE email_verifications (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE rate_limits (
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

CREATE INDEX idx_items_type ON items(type);
CREATE INDEX idx_items_status ON items(status);
CREATE INDEX idx_items_category ON items(category);
CREATE INDEX idx_items_expires_at ON items(expires_at);
CREATE INDEX idx_items_reporter_recent ON items (reported_by, created_at DESC, id DESC);
