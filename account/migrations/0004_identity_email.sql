-- The Google sign-in email (owner, 9 Dec 2026): shown only to the signed-in person on the account page, so they can
-- tell which of their Google accounts they used. Never on cards, public links, or passed to other features.
-- Filled on the next Google sign-in; deleted with the account.
ALTER TABLE identities ADD COLUMN email TEXT;
