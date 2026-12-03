// /api/challenge/express/* -> the private Managerial DNA (Express) Worker through the service binding EXPRESS
// (production: mdna-express, previews: mdna-express-preview). The Worker checks the owner session on every request;
// the question bank and scoring never leave it. Without the binding the hub keeps working and Express reports "unavailable".
export async function onRequest({ request, env }) {
  // Cross-site requests are refused, except the sign-in callbacks: Google and Telegram send the person back with a top-level
  // GET navigation (the Worker checks the one-time state cookie set when the sign-in started on this site)
  const cb = /^\/api\/challenge\/express\/auth\/(google|telegram)\/callback$/.test(new URL(request.url).pathname)
    && request.method === 'GET' && request.headers.get('sec-fetch-mode') === 'navigate';
  if (request.headers.get('sec-fetch-site') === 'cross-site' && !cb) return new Response(null, { status: 403 });
  if (!env.EXPRESS) {
    return new Response(JSON.stringify({ error: 'unavailable', reason: 'not_configured' }), {
      status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
    });
  }
  return env.EXPRESS.fetch(request);
}
