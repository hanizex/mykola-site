// Public final result page of Managerial DNA (Express), marketing M3-M5.3, in English (/r/<code>) and Ukrainian
// (/uk/r/<code>). Routes: functions/r/[[path]].js and functions/uk/r/[[path]].js.
//   /r/<code>, /uk/r/<code>         the page (opt-in, revocable; never in search engines)
//   .../<code>/wide.jpg, square.jpg  the card images made in the owner's browser (in the owner's language)
// The Worker (service binding EXPRESS) holds the data; this page shows only what the person chose to make public: the
// name or initials, titles, levels, domain names and the date. A turned-off or deleted result answers 404.
// Language (M5.3): a link opens in the language it was created in; /r/<code> of a Ukrainian link redirects to /uk/r/<code>
// unless ?lang=en (the EN | UK switch). Every text comes from one language: no English and Ukrainian mix.
import { DOMAINS_UK, LEVELS, PAGE } from './result-l10n.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SOURCES = new Set(['qr', 'png', 'link', 'social', 'fb', 'tg', 'li']);
// M7.2: share links stay short (?src=...), and a dense QR code stays easy to scan; the page adds the campaign tags with
// one redirect, so GA4 sees them for every link ever shared, with nothing typed by hand.
// 3 Dec 2026: one tag per network (fb, tg, li); 'social' stays for links shared before (most were LinkedIn)
const UTM = { link: ['share_copy', 'referral'], social: ['linkedin', 'social'], fb: ['facebook', 'social'], tg: ['telegram', 'social'], li: ['linkedin', 'social'], qr: ['qr', 'image'], png: ['card_png', 'image'] };

export async function handle({ request, env, params, waitUntil }, lang) {
  const url = new URL(request.url);
  const parts = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const code = parts[0] || '';
  if (!env.EXPRESS || !/^[0-9A-Za-z]{12}$/.test(code) || parts.length > 2 || (parts[1] && !/^(wide|square)\.jpg$/.test(parts[1]))) return page(env, url, null, 404, lang);
  const ua = request.headers.get('user-agent') || '';
  const api = (q) => env.EXPRESS.fetch(new Request(`${url.origin}/api/challenge/express/public/${code}${q}`, { headers: { 'user-agent': ua } }));
  if (parts[1]) {
    const img = await api('/' + parts[1]);
    return new Response(img.status === 200 ? img.body : null, { status: img.status === 200 ? 200 : 404,
      headers: { 'content-type': img.status === 200 ? 'image/jpeg' : 'text/plain', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' } });
  }
  const src = SOURCES.has(url.searchParams.get('src')) ? url.searchParams.get('src') : 'direct';
  const tagsMissing = UTM[src] && !url.searchParams.has('utm_source');
  const pinned = lang === 'uk' || url.searchParams.get('lang') === 'en';   // the language is already decided
  if (tagsMissing || !pinned) {
    // read the language without counting a view; one redirect fixes both the tags and the language
    const peek = await api(`?src=${src}&count=0`);
    if (peek.status !== 200) return page(env, url, null, 404, lang);
    const d = await peek.json();
    const want = pinned ? lang : d.locale === 'uk' ? 'uk' : 'en';
    if (tagsMissing || want !== lang) {
      const to = new URL(url);
      to.pathname = (want === 'uk' ? '/uk' : '') + `/r/${code}`;
      if (tagsMissing) { to.searchParams.set('utm_source', UTM[src][0]); to.searchParams.set('utm_medium', UTM[src][1]); to.searchParams.set('utm_campaign', 'mdna_result'); }
      return new Response(null, { status: 302, headers: { location: to.pathname + to.search, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    }
    waitUntil(api(`?src=${src}`));   // count this view (the page itself is drawn from the data read above)
    return page(env, url, d, 200, lang, src);
  }
  const r = await api(`?src=${src}`);
  if (r.status !== 200) return page(env, url, null, 404, lang);
  return page(env, url, await r.json(), 200, lang, src);
}

// The name in the English Start box: the first name when the person shows the full name, the initials otherwise (M5.1).
const shortName = (n) => (/^(\p{Lu}\.\s?)+$/u.test(n) ? n : String(n).trim().split(/\s+/)[0]);

async function page(env, url, d, status, lang, src = 'direct') {
  const P = PAGE[lang], pre = lang === 'uk' ? '/uk' : '';
  const tpl = await (await env.ASSETS.fetch(new URL(`${pre}/challenge/express/result-template.html`, url.origin))).text();
  // M7.1 (5 Dec 2026): the start link keeps the network tag (li, fb, tg) or a copied link, so a referral start keeps its channel
  const cta = `${pre}/challenge/express/?src=${['qr', 'png', 'li', 'fb', 'tg', 'link', 'social'].includes(src) ? src : 'result_cta'}`;
  const start = (h) => `      <section class="tool-card r-cta" aria-labelledby="r-cta-h">
        <h2 id="r-cta-h">${esc(h)}</h2>
        <ul>
${P.bullets.map((b) => `          <li>${esc(b)}</li>`).join('\n')}
        </ul>
        <p><a class="btn" href="${cta}">${esc(P.button)}</a></p>
      </section>`;
  const explore = `    <p class="note"><a href="${pre}/challenge/express/">${esc(P.explore)}</a></p>`;
  let fill, other = '';
  if (!d) {
    fill = { TITLE: P.goneTitle, DESC: P.goneDesc, URL: url.origin + url.pathname, OG_IMAGE: `${url.origin}/assets/og/challenge.png`,
      MAIN: `    <p class="note"><a href="${pre}/challenge/">${esc(P.hub)}</a></p>\n    <h1 class="r-h1">${esc(P.goneH)}</h1>\n    <p class="lead">${esc(P.goneLead)}</p>\n${start(P.ctaGeneric)}\n${explore}` };
  } else {
    const uk = lang === 'uk';
    // a Custom card stored before 25 Dec 2026 shows the round level: the list stands in until its owner's browser sends a new one
    if (d.mode === 'custom' && d.version === 'public-v5') d.images = null;
    const items = d.items.map((i) => ({
      title: (uk && i.title_uk) || i.title,
      // Express 10 (owner, 20 Dec 2026): no level words at all, praise or nothing; older snapshots carry words, ignored here
      level: d.mode === 'express10' ? '' : ((uk && i.level_uk) || LEVELS[lang][i.level_key] || i.level),
      // M5.5: the praise line when the snapshot has one (public-v3), otherwise the domain as before
      sub: uk ? (i.praise_uk || DOMAINS_UK[i.domain_id] || i.sub_uk || i.sub) : (i.praise || i.sub),
    }));
    const first = items[0] || { title: '' };
    const date = new Date(d.date + 'T12:00:00Z').toLocaleDateString(P.dateLocale, { dateStyle: 'long', timeZone: 'UTC' });
    const isCu = d.mode === 'custom';
    const isCum = d.mode === 'cumulative';
    const isE10 = d.mode === 'express10';   // Express 10 (owner, 20 Dec 2026): archetypes and domains, no counts
    const cuDom = isCu ? ((uk ? d.domain_label?.uk : d.domain_label?.en) || '') : '';
    const cuTitle = isCu ? ((uk ? d.scope_title?.uk : d.scope_title?.en) || cuDom || first.title) : first.title;
    const context = isE10 ? P.x10Context(date) : isCum
      ? P.cumContext(d.context?.completed_attempts ?? 1, d.context?.questions ?? 0, d.context?.strong_domains ?? items.length, date)
      : isCu
        ? P.customContext(d.context?.strong_count ?? 0, d.context?.competencies_explored ?? items.length, date)
        : P.context(d.context.questions, d.context.domains_sampled, d.context.domains_total, date);
    const summary = items.map((i) => `${i.title} (${[i.level, i.sub].filter(Boolean).join(', ')})`).join('; ');
    // with the card image the card is the summary (its alt text carries it); without it, the list
    const left = d.images && d.images.wide
      ? `      <img class="r-card" src="/r/${esc(d.code)}/wide.jpg" width="1200" height="630" alt="${esc(P.alt(d.display_name, summary, context))}">`
      : `      <div>
        <ul class="r-items">
${items.map((i) => `          <li><strong>${esc(i.title)}</strong><br>${i.level ? `<span class="tool-tag">${esc(i.level)}</span> ` : ''}<span class="note">${esc(i.sub)}</span></li>`).join('\n')}
        </ul>
        <p class="note">${esc(context)}</p>
      </div>`;
    const self = `${pre}/r/${d.code}`;
    other = uk ? `/r/${d.code}?lang=en` : `/uk/r/${d.code}`;
    const heading = isCum ? P.cumHeading(d.display_name) : isCu ? P.customHeading(d.display_name, d.scope_k || 1, cuDom) : P.heading(d.display_name);
    // A cumulative profile shared after 9 Dec 2026 carries a read-only profile: the page is the same interactive view
    // as /account/ (account.js in its public mode), with the card list as the no-script fallback (owner, 9 Dec 2026)
    const live = isCum && d.profile ? await profileView(env, url, pre, d, src, `    <h1 class="r-h1">${esc(heading)}</h1>
${left}`) : null;
    fill = { TITLE: `${d.display_name}: ${cuTitle} | ${P.brand}`, DESC: P.desc,
      URL: url.origin + self, OG_IMAGE: d.images && d.images.wide ? `${url.origin}/r/${d.code}/wide.jpg` : `${url.origin}/assets/og/challenge.png`,
      MAIN: live || `    <h1 class="r-h1">${esc(heading)}</h1>
    <div class="r-grid">
${left}
${start(P.cta(shortName(d.display_name)))}
    </div>
    <div class="r-foot">
      <p class="note">${esc(P.foot)} <a href="${pre}/challenge/">${esc(P.hub)}</a></p>
${explore}
    </div>` };
  }
  // anyone with the link can open the page; search engines never list it (owner, 25 Dec 2026)
  const robots = 'noindex, nofollow';
  fill.ROBOTS = robots;
  const sw = other ? `<a href="${esc(other)}" hreflang="${lang === 'uk' ? 'en' : 'uk'}" lang="${lang === 'uk' ? 'en' : 'uk'}">${esc(P.switchLabel)}</a>` : '';
  const html = tpl.replace(/\{\{(TITLE|DESC|URL|OG_IMAGE|ROBOTS)\}\}/g, (m, k) => esc(fill[k])).replace('{{SWITCH}}', () => sw).replace('{{MAIN}}', () => fill.MAIN);   // functions: a "$" in a name is never a pattern
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': robots } });
}

// The account page's own assets (its versioned dna.css and account.js, and its texts) read from the built page, so the
// shared profile always matches the current /account/. The profile goes in as JSON data, never as a script.
async function profileView(env, url, pre, d, src, fallback) {
  let acc = '';
  try { acc = await (await env.ASSETS.fetch(new URL(`${pre}/account/`, url.origin))).text(); } catch (e) { return null; }
  const css = acc.match(/<link rel="stylesheet" href="\/assets\/dna\.css\?v=[0-9a-f]+">/);
  const cfg = acc.match(/<script type="application\/json" id="acc-cfg">[\s\S]*?<\/script>/);
  const js = acc.match(/<script src="\/assets\/account\.js\?v=[0-9a-f]+" defer><\/script>/);
  if (!css || !cfg || !js) return null;
  const data = { code: d.code, name: d.display_name, tone: d.tone || 'direct', src: ['qr', 'png', 'li', 'fb', 'tg', 'link', 'social'].includes(src) ? src : 'result_cta', profile: d.profile };
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `    ${css[0]}
    <div id="acc" class="acc-public" aria-live="polite">
${fallback}
    </div>
    ${cfg[0]}
    <script type="application/json" id="acc-public">${json}</script>
    ${js[0]}`;
}
