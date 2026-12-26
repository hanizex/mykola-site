// Blog counters and comments (owner, 26 Dec 2026). Tables: schema.sql, blog_views and blog_comments.
// Everything here works without the tables too (numbers and comments are then simply absent), so a release cannot break a page.
import { readCookies } from './identity.js';

export const POST_PATH = /^\/(?:uk\/)?blog\/[a-z0-9-]{1,80}\/$/;
const oops = (what, e) => console.log(`blog ${what} failed`, String((e && e.message) || e).slice(0, 120));

export async function countView(env, path) {
  if (!env.DB || !POST_PATH.test(path)) return;
  try { await env.DB.prepare('INSERT INTO blog_views (path, n) VALUES (?, 1) ON CONFLICT (path) DO UPDATE SET n = n + 1').bind(path).run(); } catch (e) { oops('view', e); }
}

// The signed-in person, asked fresh every time (whoAmI keeps answers for 5 minutes, too long after a sign-out).
export async function sessionOf(env, request) {
  const token = readCookies(request).mk_s;
  if (!token || !env.ACCOUNT) return null;
  try {
    const r = await env.ACCOUNT.fetch('https://account/internal/session', { headers: { 'x-session': token } });
    if (!r.ok) return null;
    const d = await r.json();
    return /^[0-9a-f]{32}$/.test(String(d.account_id || '')) ? { aid: d.account_id, owner: !!d.owner, tester: !!d.service, name: String(d.display_name || '').slice(0, 40) } : null;
  } catch (e) { return null; }
}

export async function forgetComments(env, aid) {
  if (!env.DB) return;
  try { await env.DB.prepare('DELETE FROM blog_comments WHERE aid = ?').bind(aid).run(); } catch (e) { oops('forget', e); }
}

// Text as typed, without control and invisible direction characters; no more than one empty line in a row.
export const cleanBody = (v) => (typeof v === 'string' ? v : '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
export const cleanName = (v) => cleanBody(v).replace(/\s+/g, ' ').slice(0, 40).trim();
