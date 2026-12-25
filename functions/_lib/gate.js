// Daily publishing gate for the blog (see scripts/build-blog.mjs).
// Every post is built ahead of time with its publication day. Until that day (Europe/Sofia) its page answers 404,
// every list entry wrapped in <!--pub:DATE-->...<!--/pub--> (index, related posts, RSS, sitemap, llms.txt) is removed,
// and an in-text link to a later post (<!--pla:DATE-->) shows as plain text.
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function strip(text, day = today()) {
  const keep = (d, body) => (d <= day ? body : '');
  return text
    .replace(/<!--pubs:(\d{4}-\d{2}-\d{2})-->([\s\S]*?)<!--\/pubs-->/g, (m, d, b) => keep(d, b))
    .replace(/<!--pub:(\d{4}-\d{2}-\d{2})-->([\s\S]*?)<!--\/pub-->/g, (m, d, b) => keep(d, b))
    .replace(/<!--pla:(\d{4}-\d{2}-\d{2})-->([\s\S]*?)<!--\/pla-->/g, (m, d, b) => (d <= day ? b : b.replace(/<[^>]+>/g, '')));
}

export async function gated(context) {
  // HEAD has no body, so read the page with GET to apply the same rules (a future post must answer 404 to HEAD too).
  const head = context.request.method === 'HEAD';
  const res = head ? await context.env.ASSETS.fetch(new Request(context.request.url, { headers: context.request.headers })) : await context.next();
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || !/text\/html|xml|text\/plain/.test(type)) return res;
  const text = await res.text();
  const day = today();
  const m = text.match(/<meta name="pub-date" content="(\d{4}-\d{2}-\d{2})">/);
  if (m && m[1] > day) {
    const nf = await context.env.ASSETS.fetch(new URL('/404.html', context.request.url));
    return new Response(head ? null : nf.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  const headers = new Headers(res.headers);
  headers.delete('etag');
  const isXml = /xml/.test(type);
  if (isXml) headers.set('content-type', 'application/xml; charset=utf-8');
  // No X-Robots-Tag here: Google's help names a noindex header as the way to make it stop visiting a sitemap. We sent one
  // from 14 to 25 Dec 2026 and Search Console answered "Sitemap could not be read". A sitemap listed as indexed is harmless.
  headers.set('cache-control', isXml ? 'public, max-age=3600, must-revalidate' : 'public, max-age=0, must-revalidate');
  // The first two covers on a blog index are above the fold: load them right away (which ones depends on the day).
  let n = 0;
  const out = strip(text, day).replace(/(<a class="pcard" [^>]*><img [^>]*?) loading="lazy"/g, (m, a) => (n++ < 2 ? a + ' fetchpriority="high"' : m));
  headers.set('content-length', String(new TextEncoder().encode(out).byteLength));
  return new Response(head ? null : out, { status: 200, headers });
}
