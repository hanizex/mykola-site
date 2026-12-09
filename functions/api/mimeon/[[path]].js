// /api/mimeon/* -> the Mimeon bot Worker through the service binding MIMEON (production: mimeon-bot, previews: mimeon-v2).
// Read-only dashboard data for /admin/mimeon/. The Worker checks the site session on every request (owner, or a service
// account it allows); this function only forwards GET requests from this site.
export async function onRequest({ request, env }) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  if (!env.MIMEON) {
    return new Response(JSON.stringify({ error: 'unavailable', reason: 'not_configured' }), {
      status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
    });
  }
  return env.MIMEON.fetch(request);
}
