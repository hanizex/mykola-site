-- Service accounts (owner, 4 Dec 2026): non-person accounts for automated tests run by Claude. A service account signs in
-- with a long random token (stored only as a hash), has a role ('tester' or 'admin') and never holds a provider identity,
-- so it can never be the owner: the owner (superadmin) is the account holding the owner's Google identity, named by the
-- Worker secret OWNER_GOOGLE_HASH, not by anything in this database.
CREATE TABLE IF NOT EXISTS service_accounts (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id),
  name TEXT NOT NULL UNIQUE,               -- [a-z0-9-], 3-32 characters
  role TEXT NOT NULL CHECK (role IN ('tester', 'admin')),
  token_hash TEXT NOT NULL UNIQUE,         -- sha256('svc|' + token)
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  disabled_at TEXT                         -- set: the account cannot sign in and its sessions stop working
);
-- an account that holds a provider identity (a person, the owner included) can never become a service account,
-- and a service account can never receive a provider identity
CREATE TRIGGER IF NOT EXISTS service_account_no_person BEFORE INSERT ON service_accounts
WHEN EXISTS (SELECT 1 FROM identities WHERE account_id = NEW.account_id)
BEGIN SELECT RAISE(ABORT, 'a person account cannot become a service account'); END;
CREATE TRIGGER IF NOT EXISTS service_account_no_identity BEFORE INSERT ON identities
WHEN EXISTS (SELECT 1 FROM service_accounts WHERE account_id = NEW.account_id)
BEGIN SELECT RAISE(ABORT, 'a service account cannot hold a provider identity'); END;
CREATE TRIGGER IF NOT EXISTS service_account_fixed_id BEFORE UPDATE OF account_id ON service_accounts
BEGIN SELECT RAISE(ABORT, 'the account of a service account cannot change'); END;
