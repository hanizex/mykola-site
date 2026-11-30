// Public final result page of Managerial DNA (Express), marketing M3-M5.
//   /r/<code>                  the page (opt-in, revocable, noindex), filled from the Worker's public snapshot
//   /r/<code>/wide.jpg         1200x630 card (og:image) made in the owner's browser
//   /r/<code>/square.jpg       1080x1080 card
// The Worker (service binding EXPRESS) holds the data; this page shows only what the person chose to make public: the
// name or initials, titles, levels, domain names and the date. A turned-off or deleted result answers 404.
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SOURCES = new Set(['qr', 'png', 'link', 'social']);

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url);
  const parts = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const code = parts[0] || '';
  if (!env.EXPRESS || !/^[0-9A-Za-z]{12}$/.test(code) || parts.length > 2 || (parts[1] && !/^(wide|square)\.jpg$/.test(parts[1]))) return page(env, url, null, 404);
  const ua = request.headers.get('user-agent') || '';
  const api = (path) => env.EXPRESS.fetch(new Request(`${url.origin}/api/challenge/express/public/${code}${path}`, { headers: { 'user-agent': ua } }));
  if (parts[1]) {
    const img = await api('/' + parts[1]);
    return new Response(img.status === 200 ? img.body : null, { status: img.status === 200 ? 200 : 404,
      headers: { 'content-type': img.status === 200 ? 'image/jpeg' : 'text/plain', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' } });
  }
  const src = SOURCES.has(url.searchParams.get('src')) ? url.searchParams.get('src') : 'direct';
  const r = await api(`?src=${src}`);
  if (r.status !== 200) return page(env, url, null, 404);
  return page(env, url, await r.json(), 200, src);
}

async function page(env, url, d, status, src = 'direct') {
  const tpl = await (await env.ASSETS.fetch(new URL('/challenge/express/result-template.html', url.origin))).text();
  const cta = `/challenge/express/?src=${src === 'qr' || src === 'png' ? src : 'result_cta'}`;
  const invite = `    <section class="tool-card r-cta" aria-labelledby="r-cta-h">
      <h2 id="r-cta-h">Check your own Managerial DNA</h2>
      <p>Real decision scenarios across 18 management domains. Free, fast, and you can pause at any time. No sign-up.</p>
      <p><a class="btn" href="${cta}">Check my Managerial DNA (free)</a></p>
      <p class="note"><a href="/challenge/express/">Explore Express, Standard and the 18 domain checks</a></p>
    </section>`;
  let fill;
  if (!d) {
    fill = { TITLE: 'Result not available | Managerial DNA', DESC: 'This final result is not public, or its owner turned the link off.',
      URL: url.origin + url.pathname, OG_IMAGE: `${url.origin}/assets/og/challenge.png`,
      MAIN: `    <p class="note"><a href="/challenge/">Challenge AI</a> · Managerial DNA</p>\n    <h1>This result is not available</h1>\n    <p class="lead">It is not public, or its owner turned the link off.</p>\n${invite}` };
  } else {
    const first = d.items[0] || { title: '' };
    const img = d.images && d.images.wide ? `    <p><img class="r-card" src="/r/${esc(d.code)}/wide.jpg" width="1200" height="630" alt="${esc(`Managerial DNA final result of ${d.display_name}: ${d.items.map((i) => i.title).join(', ')}`)}"></p>\n` : '';
    const items = d.items.map((i) => `      <li><strong>${esc(i.title)}</strong><br><span class="tool-tag">${esc(i.level)}</span> <span class="note">${esc(i.sub)}</span></li>`).join('\n');
    const date = new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
    fill = { TITLE: `${d.display_name}: ${first.title} | Managerial DNA`,
      DESC: 'A Managerial DNA (Express) final result. Check yours free: real decision scenarios, at your own pace.',
      URL: `${url.origin}/r/${d.code}`, OG_IMAGE: d.images && d.images.wide ? `${url.origin}/r/${d.code}/wide.jpg` : `${url.origin}/assets/og/challenge.png`,
      MAIN: `    <p class="note"><a href="/challenge/">Challenge AI</a> · Managerial DNA (Express)</p>
    <h1>${esc(d.display_name)}</h1>
    <p class="lead">Final result · Managerial DNA (Express)</p>
${img}    <ul class="r-items">
${items}
    </ul>
    <p class="note">Based on ${esc(d.context.questions)} answered questions across ${esc(d.context.domains_sampled)} of ${esc(d.context.domains_total)} management domains · ${esc(date)}</p>
    <p class="note">A snapshot from a pilot assessment, published by its owner. Not an accreditation; no grade.</p>
${invite}` };
  }
  const html = tpl.replace(/\{\{(TITLE|DESC|URL|OG_IMAGE)\}\}/g, (m, k) => esc(fill[k])).replace('{{MAIN}}', fill.MAIN);
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
