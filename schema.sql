-- D1 schema. Free plan: 100k row-writes/day; each indexed insert counts twice,
-- so we keep ONE index on events. ~10 row-writes per visit => ~10k visits/day ceiling.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  vid TEXT,
  src TEXT, src_type TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT,
  lang TEXT, cc TEXT, order_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_day_name ON events (day, name);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_ts INTEGER NOT NULL,
  method TEXT, tx_id TEXT,
  src TEXT, src_type TEXT, utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, landing_path TEXT,
  paid_claimed_ts INTEGER, booked_ts INTEGER, confirmed_ts INTEGER
);

-- CSP violation log (9 Dec 2026): daily counters written by functions/api/csp-report.js, read by the daily
-- security report. No IP or user agent; at most 300 rows a day, rows older than 30 days are pruned.
CREATE TABLE IF NOT EXISTS csp_reports (
  day TEXT NOT NULL,
  directive TEXT NOT NULL,
  blocked TEXT NOT NULL,
  path TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  disposition TEXT NOT NULL DEFAULT 'enforce',
  n INTEGER NOT NULL DEFAULT 1,
  last_ts INTEGER NOT NULL,
  PRIMARY KEY (day, directive, blocked, path, source)
) WITHOUT ROWID;

-- Telegram delivery log (12 Dec 2026): one row per message to the owner (alerts, new public pages, consultation requests,
-- JSE relay, the weekly digest, the alert test), sent or not. Written by functions/_lib/telegram.js. Never the message
-- text or personal data: kind, host, a short reference (route or public page code), ok, HTTP status, Telegram's error.
-- Rows older than 90 days are pruned.
CREATE TABLE IF NOT EXISTS notify_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  host TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  ok INTEGER NOT NULL,
  status INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);
