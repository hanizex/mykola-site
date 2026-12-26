// /api/auth/* -> the site-wide account service through the service binding ACCOUNT (production: mykola-account,
// previews: mykola-account-preview). Same-site requests only, except the sign-in callbacks: Google and Telegram send the
// person back with a top-level GET navigation (the service checks the one-time state cookie set when the sign-in started).
import { forgetComments, sessionOf } from '../../_lib/blog.js';
export async function onRequest({ request, env }) {
  const path = new URL(request.url).pathname;
  const cb = /^\/api\/auth\/(google|telegram)\/callback$/.test(path) && request.method === 'GET' && request.headers.get('sec-fetch-mode') === 'navigate';
  if (request.headers.get('sec-fetch-site') === 'cross-site' && !cb) return new Response(null, { status: 403 });
  if (!env.ACCOUNT) {
    // not configured: the site works signed out
    if (path === '/api/auth/me') return new Response(JSON.stringify({ signed_in: false, linked: [], available: { google: false, telegram: false } }), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
    return new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
  }
  // Deleting the account also removes the person's blog comments (they live in the site's database, not in the account service).
  if (path === '/api/auth/delete' && request.method === 'POST') {
    const who = await sessionOf(env, request);
    const res = await env.ACCOUNT.fetch(request);
    if (res.ok && who) await forgetComments(env, who.aid);
    return res;
  }
  return env.ACCOUNT.fetch(request);
}
