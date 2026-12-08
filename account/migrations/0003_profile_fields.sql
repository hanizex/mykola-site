-- Optional display name and avatar URL imported from Google / Telegram OAuth (8 Dec 2026).
-- Editable in Account Settings; avatars are never placed on certificates.
ALTER TABLE accounts ADD COLUMN display_name TEXT;
ALTER TABLE accounts ADD COLUMN avatar_url TEXT;
