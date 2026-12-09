// Production host guard: only mykola.pp.ua is indexable by search engines.
// Staging (mykola-5ut.pages.dev) and preview (*.mykola-5ut.pages.dev) receive X-Robots-Tag: noindex, nofollow
// so Google never indexes staging or treats it as duplicate content.
export async function onRequest(context) {
  const res = await context.next();
  const host = new URL(context.request.url).hostname.toLowerCase();
  if (host === 'mykola.pp.ua') return res;
  const headers = new Headers(res.headers);
  headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
