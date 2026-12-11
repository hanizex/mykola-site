-- Capacity plan 0.8 (12 Dec 2026): the clean-ups on every sign-in and sign-in start scanned whole tables.
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS auth_states_created ON auth_states (created_at);
