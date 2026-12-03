// /api/auth/* -> the site-wide account service through the service binding ACCOUNT (production: mykola-account,
// previews: mykola-account-preview). Same-site requests only, except the sign-in callbacks: Google and Telegram send the
// person back with a top-level GET navigation (the service checks the one-time state cookie set when the sign-in started).
export async function onRequest({ request, env }) {
  const path = new URL(request.url).pathname;
  const cb = /^\/api\/auth\/(google|telegram)\/callback$/.test(path) && request.method === 'GET' && request.headers.get('sec-fetch-mode') === 'navigate';
  if (request.headers.get('sec-fetch-site') === 'cross-site' && !cb) return new Response(null, { status: 403 });
  if (!env.ACCOUNT) {
    // not configured: the site works signed out
    if (path === '/api/auth/me') return new Response(JSON.stringify({ signed_in: false, linked: [], available: { google: false, telegram: false } }), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
    return new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
  }
  return env.ACCOUNT.fetch(request);
}
