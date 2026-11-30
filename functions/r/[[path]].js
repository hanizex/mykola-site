// Public final result page of Managerial DNA (Express), marketing M3-M5.
//   /r/<code>                  the page (opt-in, revocable; indexed only while its owner allows it), filled from the Worker's public snapshot
//   /r/<code>/wide.jpg         1200x630 card (og:image) made in the owner's browser
//   /r/<code>/square.jpg       1080x1080 card
// The Worker (service binding EXPRESS) holds the data; this page shows only what the person chose to make public: the
// name or initials, titles, levels, domain names and the date. A turned-off or deleted result answers 404.
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SOURCES = new Set(['qr', 'png', 'link', 'social']);
// M7.2: share links stay short (?src=...), and a dense QR code stays easy to scan; the page adds the campaign tags with
// one redirect, so GA4 sees them for every link ever shared, with nothing typed by hand.
const UTM = { link: ['share_copy', 'referral'], social: ['linkedin', 'social'], qr: ['qr', 'image'], png: ['card_png', 'image'] };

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
  if (UTM[src] && !url.searchParams.has('utm_source')) {
    const to = new URL(url);
    to.searchParams.set('utm_source', UTM[src][0]); to.searchParams.set('utm_medium', UTM[src][1]); to.searchParams.set('utm_campaign', 'mdna_result');
    return new Response(null, { status: 302, headers: { location: to.pathname + to.search, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  }
  const r = await api(`?src=${src}`);
  if (r.status !== 200) return page(env, url, null, 404);
  return page(env, url, await r.json(), 200, src);
}

// The name in the Start box: the first name when the person shows the full name, the initials otherwise (M5.1).
const shortName = (n) => (/^(\p{Lu}\.\s?)+$/u.test(n) ? n : String(n).trim().split(/\s+/)[0]);
const possessive = (n) => `${n}'s`;

async function page(env, url, d, status, src = 'direct') {
  const tpl = await (await env.ASSETS.fetch(new URL('/challenge/express/result-template.html', url.origin))).text();
  const cta = `/challenge/express/?src=${src === 'qr' || src === 'png' ? src : 'result_cta'}`;
  const start = (h) => `      <section class="tool-card r-cta" aria-labelledby="r-cta-h">
        <h2 id="r-cta-h">${h}</h2>
        <ul>
          <li>Real decision scenarios across 18 management domains</li>
          <li>Free, and you can pause at any time</li>
          <li>No sign-up to start</li>
        </ul>
        <p><a class="btn" href="${cta}">Check my Managerial DNA (free)</a></p>
      </section>`;
  const explore = '    <p class="note"><a href="/challenge/express/">Explore Express, Standard and the 18 domain checks</a></p>';
  let fill;
  if (!d) {
    fill = { TITLE: 'Result not available | Managerial DNA', DESC: 'This final result is not public, or its owner turned the link off.',
      URL: url.origin + url.pathname, OG_IMAGE: `${url.origin}/assets/og/challenge.png`,
      MAIN: `    <p class="note"><a href="/challenge/">Challenge AI</a> · Managerial DNA</p>\n    <h1 class="r-h1">This result is not available</h1>\n    <p class="lead">It is not public, or its owner turned the link off.</p>\n${start('Check your own Managerial DNA')}\n${explore}` };
  } else {
    const first = d.items[0] || { title: '' };
    const summary = d.items.map((i) => `${i.title} (${i.level}, ${i.sub})`).join('; ');
    const date = new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
    const context = `${d.context.questions} answered questions across ${d.context.domains_sampled} of ${d.context.domains_total} management domains, ${date}`;
    // with the card image the card is the summary (its alt text carries it); without it, the list
    const left = d.images && d.images.wide
      ? `      <img class="r-card" src="/r/${esc(d.code)}/wide.jpg" width="1200" height="630" alt="${esc(`Managerial DNA final result of ${d.display_name}: ${summary}. ${context}.`)}">`
      : `      <div>
        <ul class="r-items">
${d.items.map((i) => `          <li><strong>${esc(i.title)}</strong><br><span class="tool-tag">${esc(i.level)}</span> <span class="note">${esc(i.sub)}</span></li>`).join('\n')}
        </ul>
        <p class="note">${esc(context)}</p>
      </div>`;
    fill = { TITLE: `${d.display_name}: ${first.title} | Managerial DNA`,
      DESC: 'A Managerial DNA (Express) final result. Check yours free: real decision scenarios, at your own pace.',
      URL: `${url.origin}/r/${d.code}`, OG_IMAGE: d.images && d.images.wide ? `${url.origin}/r/${d.code}/wide.jpg` : `${url.origin}/assets/og/challenge.png`,
      MAIN: `    <h1 class="r-h1">${esc(possessive(d.display_name))} Managerial DNA</h1>
    <div class="r-grid">
${left}
${start(`How does yours compare to ${esc(possessive(shortName(d.display_name)))}?`)}
    </div>
    <div class="r-foot">
      <p class="note">Scenario-based self-assessment shared by the participant. <a href="/challenge/">Challenge AI</a></p>
${explore}
    </div>` };
  }
  // search engines: only a page whose owner allows it (searchable, owner decision 30 Nov 2026); missing or off: noindex
  const robots = d && d.searchable === true ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';
  fill.ROBOTS = robots;
  const html = tpl.replace(/\{\{(TITLE|DESC|URL|OG_IMAGE|ROBOTS)\}\}/g, (m, k) => esc(fill[k])).replace('{{MAIN}}', fill.MAIN);
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': robots } });
}
