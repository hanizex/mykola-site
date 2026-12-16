-- Premium grants (owner, 16 Dec 2026): a person given premium access by the owner, e.g. a prize. Keyed by the Google
-- sign-in email (lowercase), so a grant can be made before the person ever signs in; it applies to any account whose
-- Google identity has that email (identities.email, filled on Google sign-in). Active while starts_at <= now < ends_at.
-- Premium today: no daily attempt cap and no per-account rate limits in Express (all modes are already open to signed-in
-- people). Removed with the grant row; an account deletion removes the identity, so the grant stops matching.
CREATE TABLE IF NOT EXISTS grants (
  email TEXT PRIMARY KEY,            -- lowercase Google email
  plan TEXT NOT NULL CHECK (plan IN ('premium')),
  starts_at TEXT NOT NULL,           -- ISO time
  ends_at TEXT NOT NULL,             -- ISO time, exclusive
  note TEXT,                         -- why (owner's words)
  created_at TEXT NOT NULL
);
