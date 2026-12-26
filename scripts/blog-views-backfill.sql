-- One run at the release that adds the counter: tables, then views since 18 Nov 2026 from events. Safe to run again:
-- it recounts from events, which hold every view the counter has seen.
CREATE TABLE IF NOT EXISTS blog_views (path TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS blog_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, post TEXT NOT NULL, path TEXT NOT NULL, aid TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL,
  ts INTEGER NOT NULL, owner INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ok'
);
CREATE INDEX IF NOT EXISTS idx_blog_comments_post ON blog_comments (post, ts);
CREATE INDEX IF NOT EXISTS idx_blog_comments_aid ON blog_comments (aid, ts);
INSERT INTO blog_views (path, n)
  SELECT path, count(*) FROM events
  WHERE name = 'page_view' AND role = '' AND env = 'prod' AND src_type <> 'qa' AND (path GLOB '/blog/?*/' OR path GLOB '/uk/blog/?*/')
  GROUP BY path
  ON CONFLICT (path) DO UPDATE SET n = excluded.n;
