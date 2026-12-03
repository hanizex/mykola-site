-- Site-wide account (owner, 3 Dec 2026): one account per person for every feature of mykola.pages.dev.
-- Stored: a random account id, the providers linked to it (as a keyed hash of the provider's account id) and sessions
-- (as a hash of the cookie token). No email, name or photo.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,               -- 32 hex, random
  created_at TEXT NOT NULL,
  last_seen_at TEXT
);
CREATE TABLE IF NOT EXISTS identities (
  provider TEXT NOT NULL,            -- google | telegram
  subject_hash TEXT NOT NULL,        -- HMAC-SHA256(ACCOUNT_PEPPER, 'provider|account id')
  account_id TEXT NOT NULL REFERENCES accounts (id),
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  PRIMARY KEY (provider, subject_hash)
);
CREATE INDEX IF NOT EXISTS identities_account ON identities (account_id);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,       -- sha256 of the cookie token
  account_id TEXT NOT NULL REFERENCES accounts (id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);
-- A sign-in in progress: started on this site, finished at the provider's callback within 10 minutes. One use.
CREATE TABLE IF NOT EXISTS auth_states (
  state_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  account_id TEXT,                   -- set when the person is already signed in (the provider is added to that account)
  return_to TEXT NOT NULL,
  verifier TEXT,                     -- PKCE verifier (Google)
  ip_hash TEXT NOT NULL,             -- daily-salted, only to limit sign-in starts per IP
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_states_ip ON auth_states (ip_hash, created_at);
