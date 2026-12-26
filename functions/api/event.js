// POST /api/event — first-party analytics. One row per event, with full IP, network and device (owner, 13 Dec 2026).
// vid: daily-rotating hash (always). did / aid / sid / role: who this is (see _lib/identity.js): the browser's own visitor
// cookie (only with consent where the law asks), the signed-in account, the tab session, owner/tester marks.
// env: 'prod' for mykola.pp.ua, 'preview' for pages.dev hosts (testers' runs are kept, never counted as visitors).
import { countView } from '../_lib/blog.js';
import { deviceAllowed, deviceId, whoAmI, linkDevice, netOf, deviceOf } from '../_lib/identity.js';

const ALLOWED = new Set(['auth_signin_start', 'auth_signin_complete', 'auth_signin_failed', 'auth_signin_abandoned', 'consult_click', 'page_view', 'scroll_50', 'cta_click', 'repo_click', 'book_open', 'channel_click', 'project_click', 'cv_download', 'cv_contact', 'intro_click', 'request_sent', 'challenge_click', 'challenge_start_click', 'challenge_start', 'challenge_done', 'js_error', 'archetype_toggle', 'archetype_dilemma', 'archetype_pair', 'archetype_hub', 'partner_view',
  'challenge_open', 'challenge_icebreaker', 'challenge_question', 'challenge_answer', 'challenge_skip', 'challenge_pause', 'challenge_unfinished', 'challenge_resume', 'challenge_planned_end', 'challenge_report', 'challenge_fail', 'challenge_gate',
  'share_download_png', 'share_copy_link', 'share_publish', 'share_social', 'share_open_page', 'share_certificate', 'blog_search', 'blog_tag', 'blog_comment']);
const AI = ['chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'gemini.google.com', 'copilot.microsoft.com', 'claude.ai', 'you.com', 'phind.com'];
const SEARCH = ['google.', 'bing.com', 'duckduckgo.com', 'yahoo.', 'ecosia.org', 'search.brave.com', 'yandex.'];
const SOCIAL = ['t.me', 'telegram.org', 'linkedin.com', 'lnkd.in', 'facebook.com', 'x.com', 'twitter.com', 'instagram.com', 'youtube.com'];
const BOT_UA = /bot|crawl|spider|headless|preview|monitor|curl|wget|ai-search/i; // ai-search: Cloudflare-AI-Search-External (15 Dec 2026)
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
  let row, cookie = '', who = null, did = '', tms = 0;
  const done = () => new Response(null, { status: 204, headers: cookie ? { 'set-cookie': cookie } : {} });
  try {
    const ua = request.headers.get('user-agent') || '';
    if (BOT_UA.test(ua) || !env.DB) return done();
    // Facebook's link checkers (AS32934, Meta Platforms) open a shared link in a normal-looking Chrome or Safari and run
    // its JavaScript; they are not people (14 Dec 2026: 5 "US visitors" of an archetype page right after a Facebook share).
    if (Number(request.cf && request.cf.asn) === 32934) return done();

    const b = await request.json();
    if (!ALLOWED.has(b.n)) return done();
    const path = clip(b.p, 100);
    if (!path.startsWith('/')) return done();

    const t = b.t && typeof b.t === 'object' ? b.t : {};
    const src = clip(t.r, 100).toLowerCase();
    const qa = QA_NAMES.has(b.qa) ? b.qa : '';
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const ip = request.headers.get('cf-connecting-ip') || '';
    const vid = await dailyHash([day, env.DAILY_SALT || 'dev-salt', ip, ua]);
    const cc = request.cf && request.cf.country ? request.cf.country : '';
    const host = new URL(request.url).hostname;
    const dev = deviceId(request, deviceAllowed({ cc, consent: clip(b.cs, 10), qa }), host !== 'localhost');
    did = dev.did; cookie = dev.setCookie;
    who = await whoAmI(env, request);
    const role = who && who.role ? who.role : qa ? 'tester' : b.me === 1 ? 'owner' : '';
    const sid = /^[0-9a-f]{16}$/.test(String(b.s || '')) ? b.s : '';
    tms = now.getTime();

    row = [
      Math.floor(now.getTime() / 1000), day, b.n, path, vid, qa ? qa : src, qa ? 'qa' : classify(src),
      clip(t.s, 60), clip(t.m, 60), clip(t.c, 60), clip(b.l, 8),
      cc, clip(b.o, 40), did, who ? who.aid : '', sid, role, host === 'mykola.pp.ua' ? 'prod' : 'preview',
      ...netOf(request), ...deviceOf(request, b.dv),
      (b.n === 'js_error' || b.n === 'consult_click' || b.n.startsWith('auth_') || b.n.startsWith('challenge_') || b.n.startsWith('share_') || b.n.startsWith('archetype_') || b.n.startsWith('blog_') || b.n === 'partner_view') ? clip(b.e, 300) : '',
      clip(t.u, 60)
    ];
  } catch (e) {
    return done(); // malformed input is ignored quietly
  }
  // A failed write is reported, not hidden (owner, 9 Dec 2026: the D1 write limit silently dropped visits behind a 204).
  // The browser sends this with sendBeacon and ignores the answer, so the 503 never breaks the page; it shows up in
  // the logs and in the zone's 5xx counts.
  try {
    await env.DB.prepare(
      'INSERT INTO events (ts, day, name, path, vid, src, src_type, utm_source, utm_medium, utm_campaign, lang, cc, order_id, did, aid, sid, role, env, ip, city, region, asn, org, ua, browser, os, device, screen, viewport, tz, detail, utm_content) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(...row).run();
  } catch (e) {
    console.error('event write failed:', String(e && e.message || e).slice(0, 200));
    return new Response(JSON.stringify({ error: 'store_failed' }), { status: 503, headers: { 'content-type': 'application/json', 'retry-after': '3600' } });
  }
  if (row[2] === 'page_view' && !row[16] && row[17] === 'prod') await countView(env, row[3]);   // real visitors only: not the owner, not testers
  await linkDevice(env, did, who, tms);
  return done();
}
