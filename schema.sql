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

-- Identity and lead journal (12 Dec 2026, see functions/_lib/identity.js and functions/api/request.js):
-- events.did = visitor cookie mk_d (with consent where required), aid = site account, sid = tab session, role = owner|tester|'',
-- env = prod|preview. device_accounts: which accounts used which browser. leads: every consultation request and every
-- lead the owner adds by hand (Calendly); personal fields erased after 12 months, status/amount/source kept.
ALTER TABLE events ADD COLUMN did TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN aid TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN sid TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN role TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN env TEXT NOT NULL DEFAULT 'prod';
CREATE TABLE IF NOT EXISTS device_accounts (
  did TEXT NOT NULL,
  aid TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  first_ts INTEGER NOT NULL,
  last_ts INTEGER NOT NULL,
  PRIMARY KEY (did, aid)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_device_accounts_aid ON device_accounts (aid);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  source TEXT NOT NULL,
  env TEXT NOT NULL DEFAULT 'prod',
  lang TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  li TEXT NOT NULL DEFAULT '',
  msg TEXT NOT NULL DEFAULT '',
  did TEXT NOT NULL DEFAULT '',
  aid TEXT NOT NULL DEFAULT '',
  sid TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  src TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  from_page TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 0,
  first_ts INTEGER,
  tg_ok INTEGER,
  status TEXT NOT NULL DEFAULT 'new',
  amount_eur REAL,
  paid_ts INTEGER,
  note TEXT NOT NULL DEFAULT '',
  updated_ts INTEGER NOT NULL,
  anonymized_ts INTEGER
);

-- 13 Dec 2026 (owner: "maximum statistics"): full IP, city, region and network on every event and request. Events are
-- kept forever; the weekly digest shortens IPs older than 36 months.
ALTER TABLE events ADD COLUMN ip TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN city TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN region TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN asn INTEGER NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN org TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN ip TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN city TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN region TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN asn INTEGER NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN org TEXT NOT NULL DEFAULT '';

-- 13 Dec 2026 (owner): device facts on every event and request, JavaScript errors (event 'js_error', detail = message).
ALTER TABLE events ADD COLUMN ua TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN browser TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN os TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN device TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN screen TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN viewport TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN tz TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN detail TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN ua TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN browser TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN os TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN device TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN screen TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN viewport TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN tz TEXT NOT NULL DEFAULT '';

-- Password-protected pages (functions/_lib/private-page.js). Content is kept out of the public repo:
-- written by `node scripts/private-page.mjs put <path> <file>` from a git-ignored file in private/.
CREATE TABLE IF NOT EXISTS private_pages (
  path TEXT PRIMARY KEY,
  html TEXT NOT NULL,
  pass_hash TEXT NOT NULL,          -- SHA-256 hex of the password
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- utm_content of the visit's first touch (Anty 93, 20 Dec 2026): landing button position, partner placement.
ALTER TABLE events ADD COLUMN utm_content TEXT NOT NULL DEFAULT '';

-- Blog (owner, 26 Dec 2026), see functions/_lib/blog.js. blog_views: page views per page, real visitors only, +1 in
-- /api/event; both language versions are added up on the page. First filled from events (scripts/blog-views-backfill.sql).
-- blog_comments: one list per post (post = front-matter key). status: ok | test (previews and testers, never public) | gone.
CREATE TABLE IF NOT EXISTS blog_views (path TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS blog_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post TEXT NOT NULL,
  path TEXT NOT NULL,
  aid TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  ts INTEGER NOT NULL,
  owner INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok'
);
CREATE INDEX IF NOT EXISTS idx_blog_comments_post ON blog_comments (post, ts);
CREATE INDEX IF NOT EXISTS idx_blog_comments_aid ON blog_comments (aid, ts);
