// POST /api/event — cookieless first-party analytics.
// Stores one row per event. No raw IP is stored; `vid` is a daily-rotating hash.

const ALLOWED = new Set(['page_view', 'scroll_50', 'cta_click', 'repo_click', 'book_open', 'channel_click', 'project_click', 'cv_download', 'cv_contact', 'intro_click', 'request_sent', 'challenge_click', 'challenge_start', 'challenge_done']);
const AI = ['chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'gemini.google.com', 'copilot.microsoft.com', 'claude.ai', 'you.com', 'phind.com'];
const SEARCH = ['google.', 'bing.com', 'duckduckgo.com', 'yahoo.', 'ecosia.org', 'search.brave.com', 'yandex.'];
const SOCIAL = ['t.me', 'telegram.org', 'linkedin.com', 'lnkd.in', 'facebook.com', 'x.com', 'twitter.com', 'instagram.com', 'youtube.com'];
const BOT_UA = /bot|crawl|spider|headless|preview|monitor|curl|wget/i;
// Agent QA tag (site.js ?qa=<name>, owner 9 Dec 2026): stored as src_type 'qa' and src = the agent's name, never counted
// as a real visit (digest and queries.sql skip it).
const QA_NAMES = new Set(['claude', 'anty', 'che']);

export function classify(host) {
  if (!host) return 'direct';
  const h = host.toLowerCase();
  if (AI.some((d) => h === d || h.endsWith('.' + d))) return 'ai';
  if (SEARCH.some((d) => h.includes(d))) return 'search';
  if (SOCIAL.some((d) => h === d || h.endsWith('.' + d))) return 'social';
  return 'referral';
}

const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

async function dailyHash(parts) {
  const data = new TextEncoder().encode(parts.join('|'));
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  // Fetch Metadata: browsers mark requests from other websites as cross-site; only this site may post here.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  const done = new Response(null, { status: 204 });
  let row;
  try {
    const ua = request.headers.get('user-agent') || '';
    if (BOT_UA.test(ua) || !env.DB) return done;

    const b = await request.json();
    if (!ALLOWED.has(b.n)) return done;
    const path = clip(b.p, 100);
    if (!path.startsWith('/')) return done;

    const t = b.t && typeof b.t === 'object' ? b.t : {};
    const src = clip(t.r, 100).toLowerCase();
    const qa = QA_NAMES.has(b.qa) ? b.qa : '';
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const ip = request.headers.get('cf-connecting-ip') || '';
    const vid = await dailyHash([day, env.DAILY_SALT || 'dev-salt', ip, ua]);

    row = [
      Math.floor(now.getTime() / 1000), day, b.n, path, vid, qa ? qa : src, qa ? 'qa' : classify(src),
      clip(t.s, 60), clip(t.m, 60), clip(t.c, 60), clip(b.l, 8),
      request.cf && request.cf.country ? request.cf.country : '', clip(b.o, 40)
    ];
  } catch (e) {
    return done; // malformed input is ignored quietly
  }
  // A failed write is reported, not hidden (owner, 9 Dec 2026: the D1 write limit silently dropped visits behind a 204).
  // The browser sends this with sendBeacon and ignores the answer, so the 503 never breaks the page; it shows up in
  // the logs and in the zone's 5xx counts.
  try {
    await env.DB.prepare(
      'INSERT INTO events (ts, day, name, path, vid, src, src_type, utm_source, utm_medium, utm_campaign, lang, cc, order_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(...row).run();
  } catch (e) {
    console.error('event write failed:', String(e && e.message || e).slice(0, 200));
    return new Response(JSON.stringify({ error: 'store_failed' }), { status: 503, headers: { 'content-type': 'application/json', 'retry-after': '3600' } });
  }
  return done;
}
