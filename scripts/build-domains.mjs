// Managerial DNA domain pages (Anty handoffs 152-155, copy and map approved by the owner on 25 Dec 2026).
//   content/domains/<slug>.json   one page: EN + UK copy, order, related archetype
//   content/domains/_map.json     the 215 aspects and 900 competency names of the live bank (names only: no questions, no keys)
//   -> /domains/ and /uk/domains/ (hub) + /domains/<slug>/ and /uk/domains/<slug>/
// When names change in the bank, _map.json is exported again. Runs after build-archetypes.mjs (it appends to sitemap.xml and
// llms.txt). The map works without JavaScript; public/assets/domain.js adds search, filter, "expand all" and anchors.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ogPath, siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public'), DIR = join(ROOT, 'content', 'domains');
const SITE = 'https://mykola.pp.ua', CHANNEL = 'https://t.me/outstanding_pm', DATE = '2026-12-25';
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));

const T = {
  en: {
    name: 'Mykola Kalakutskyi', locale: 'en_US', pre: '', hub: 'Domains', dna: 'Managerial DNA', pill: 'MANAGERIAL DNA · DOMAIN',
    about: 'What this domain looks like in real work', levels: 'How managers grow in this domain (L1-L5)', signs: '3 common signs this domain is weak',
    map: 'Interactive domain map', mapLead: 'Search by keyword, filter Core and Specialist skills, or open a direct link to any competency.',
    aspects: 'Aspects', comps: 'Competencies', shown: 'Shown', search: 'Search by name or code', ph: (d) => `Search, e.g. ${d}.05`,
    all: 'All', core: 'Core', sup: 'Specialist', coreTag: 'Core', supTag: 'Spec', exp: 'Expand all', col: 'Collapse all', empty: 'No matching competencies. Clear your filter or search.', link: 'Link to this competency',
    count: (n) => `${n} ${n === 1 ? 'competency' : 'competencies'}`, stats: (a, c) => `${a} aspects · ${c} competencies`,
    ctaH: 'Test this domain on real scenarios', ctaP: '10 questions, the first one opens right away. Sign in with Google first if you have not yet. Sessions of 30 and 60 questions are on the test page.', cta: 'Start 10 questions',
    arch: 'Related archetype', others: 'Other domains', allD: 'All 18 domains',
    hubTitle: '18 Management Domains: a Map of 900 Competencies', hubDesc: '18 management domains, 215 aspects and 900 competencies: what each domain covers in real work, how managers grow from L1 to L5, and a short test for each one.',
    hubH1: '18 domains of management', hubLead: 'Managerial DNA describes the work of a manager in 18 domains, 215 aspects and 900 competencies. Each page shows what the domain covers, how managers grow in it, the common signs that it is weak, and a searchable map of competencies.',
    other: { label: 'UA', title: 'Читати українською' }, privacy: 'Privacy', terms: 'Terms',
  },
  uk: {
    name: 'Микола Калакуцький', locale: 'uk_UA', pre: '/uk', hub: 'Домени', dna: 'Менеджерська ДНК', pill: 'МЕНЕДЖЕРСЬКА ДНК · ДОМЕН',
    about: 'Про що цей домен у реальній роботі', levels: 'Як зростає рівень керівника (L1-L5)', signs: '3 типові проблеми, коли цей домен просідає',
    map: 'Інтерактивна карта домену', mapLead: 'Шукайте за ключовим словом, фільтруйте базові (Core) та спеціалізовані компетенції або відкрийте пряме посилання на будь-яку з них.',
    aspects: 'Напрямів', comps: 'Компетенцій', shown: 'Показано', search: 'Пошук за назвою або кодом', ph: (d) => `Пошук, напр. ${d}.05`,
    all: 'Усі', core: 'Core', sup: 'Спеціалізовані', coreTag: 'Core', supTag: 'Спец.', exp: 'Розгорнути все', col: 'Згорнути все', empty: 'Нічого не знайдено. Змініть фільтр або запит.', link: 'Посилання на цю компетенцію',
    count: (n) => `${n} ${plural(n, 'компетенція', 'компетенції', 'компетенцій')}`, stats: (a, c) => `${a} ${plural(a, 'напрям', 'напрями', 'напрямів')} · ${c} ${plural(c, 'компетенція', 'компетенції', 'компетенцій')}`,
    ctaH: 'Перевірте цей домен на реальних кейсах', ctaP: '10 запитань, перше відкриється одразу. Якщо ви ще не увійшли, спершу буде вхід через Google. Тести на 30 і 60 запитань є на сторінці тесту.', cta: 'Почати 10 запитань',
    arch: 'Пов\'язаний архетип', others: 'Інші домени', allD: 'Усі 18 доменів',
    hubTitle: '18 доменів управління: карта 900 компетенцій керівника', hubDesc: '18 доменів управління, 215 напрямів і 900 компетенцій: що входить у кожен домен, як зростає рівень керівника від L1 до L5, і короткий тест з кожного домену.',
    hubH1: '18 доменів управління', hubLead: 'Менеджерська ДНК описує роботу керівника через 18 доменів, 215 напрямів і 900 компетенцій. На сторінці кожного домену: що в нього входить, як зростає рівень керівника, типові проблеми, коли домен просідає, і карта компетенцій з пошуком.',
    other: { label: 'EN', title: 'Read in English' }, privacy: 'Конфіденційність', terms: 'Умови',
  },
};
function plural(n, one, few, many) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const map = read(join(DIR, '_map.json'));
const arch = Object.fromEntries(read(join(ROOT, 'content', 'archetypes', '_registry.json')).archetypes.map((a) => [a.slug, a]));
const pages = readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => read(join(DIR, f))).sort((a, b) => a.order - b.order);
const size = (p) => ({ a: map[p.id].length, c: map[p.id].reduce((n, x) => n + x.items.length, 0) });
const img = (p, theme, w = '') => `/assets/domains/${p.slug}-${theme}${w}.webp`;

// Checks: the build fails rather than ship a gap or a number that the bank does not confirm
if (pages.length !== 18 || Object.keys(map).length !== 18) throw new Error('domains: 18 pages and 18 maps are expected');
for (const p of pages) {
  const { a, c } = size(p);
  if (!arch[p.archetype]) throw new Error(`${p.slug}: unknown archetype ${p.archetype}`);
  for (const th of ['dark', 'light']) for (const w of ['', '-640']) if (!existsSync(join(PUBLIC, img(p, th, w)))) throw new Error(`${p.slug}: no image ${img(p, th, w)}`);
  for (const x of map[p.id]) for (const i of [x, ...x.items]) if (!i.en || !i.uk || !i.id.startsWith(p.id + '.')) throw new Error(`${p.slug}: incomplete map at ${i.id}`);
  for (const l of ['en', 'uk']) {
    const t = p[l], text = JSON.stringify(t);
    if (/[—–«»`]|\*\*/.test(text)) throw new Error(`${p.slug} ${l}: dash, guillemets or markdown in the copy`);
    if (t.levels?.length !== 3 || t.signs?.length !== 3 || !t.about || !t.title || !t.description) throw new Error(`${p.slug} ${l}: incomplete copy`);
    for (const [, n] of text.matchAll(/(\d+)\s+(?:компетенц|(?:\p{L}+ )?competenc)/giu)) if (+n !== c) throw new Error(`${p.slug} ${l}: the copy says ${n} competencies, the map has ${c}`);
    for (const [, n] of text.matchAll(/(\d+)\s+(?:(?:ключових )?напрям|aspects)/giu)) if (+n !== a) throw new Error(`${p.slug} ${l}: the copy says ${n} aspects, the map has ${a}`);
  }
}

const hubPath = (l) => `${T[l].pre}/domains/`, pathOf = (p, l) => `${hubPath(l)}${p.slug}/`;
const alts = (en, uk) => [{ l: 'en', h: SITE + en }, { l: 'uk', h: SITE + uk }, { l: 'x-default', h: SITE + en }];

const head = ({ l, title, description, path, type, extra, altList }) => `<!doctype html>
<html lang="${l}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="author" content="${T[l].name}">
  <link rel="canonical" href="${SITE}${path}">
  ${altList.map((a) => `<link rel="alternate" hreflang="${a.l}" href="${a.h}">`).join('\n  ')}
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="${type}">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:locale" content="${T[l].locale}">
  <meta property="og:image" content="${SITE}${ogPath(path)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/archetype.css">
  <link rel="stylesheet" href="/assets/domain.css">
  ${extra}
</head>`;
const footer = (l) => `<footer class="site"><div class="wrap">© ${new Date().getFullYear()} ${T[l].name} · <a href="${hubPath(l)}">${T[l].hub}</a> · <a href="${T[l].pre}/challenge/">${T[l].dna}</a> · <a href="${CHANNEL}" rel="noopener">Telegram</a> · <a href="${T[l].pre}/privacy/">${T[l].privacy}</a> · <a href="${T[l].pre}/terms/">${T[l].terms}</a></div></footer>
  <script src="/assets/site.js" defer></script>`;

const pic = (p, th, eager, alt = '') => `<img class="theme-img-${th}" src="${img(p, th, eager ? '' : '-640')}"${eager ? ` srcset="${img(p, th, '-640')} 640w, ${img(p, th)} 1024w" sizes="(max-width: 720px) 100vw, 1024px"` : ''} alt="${esc(alt)}" width="${eager ? 1024 : 640}" height="${eager ? 576 : 360}"${eager ? '' : ' loading="lazy"'} decoding="async">`;
const card = (p, l) => { const s = size(p); return `<a class="at-card" href="${pathOf(p, l)}">${pic(p, 'dark', false, p[l].name)}${pic(p, 'light', false, p[l].name)}<span class="at-card-b"><strong>${esc(p[l].name)}</strong><span>${T[l].stats(s.a, s.c)}</span></span></a>`; };

const isCore = (id) => /\.C\d+\./.test(id);
function mapSection(p, l) {
  const t = T[l], s = size(p);
  const asp = map[p.id].map((a, n) => `<details class="dm-asp" id="${a.id}"${n ? '' : ' open'}>
        <summary><span class="dm-code">${a.id}</span><span class="dm-asp-n">${esc(a[l])}</span><span class="dm-count">${t.count(a.items.length)}</span></summary>
        <ul>${a.items.map((c) => `<li id="${c.id}" data-k="${isCore(c.id) ? 'core' : 'sup'}"><span class="dm-n">${esc(c[l])}</span><span class="dm-tag${isCore(c.id) ? '' : ' is-sup'}">${isCore(c.id) ? t.coreTag : t.supTag}</span><a class="dm-id" href="#${c.id}" title="${t.link}">${c.id}</a></li>`).join('')}</ul>
      </details>`).join('\n      ');
  return `<section class="at-sec dm-map" id="map" data-dm-map aria-labelledby="dm-map-h">
      <h2 id="dm-map-h">${t.map}</h2>
      <p>${t.mapLead}</p>
      <dl class="dm-stats"><div><dt>${t.aspects}</dt><dd>${s.a}</dd></div><div><dt>${t.comps}</dt><dd>${s.c}</dd></div><div class="dm-js"><dt>${t.shown}</dt><dd data-dm-shown aria-live="polite">${s.c}</dd></div></dl>
      <div class="dm-bar dm-js">
        <input type="search" data-dm-q aria-label="${t.search}" placeholder="${t.ph(p.id)}" autocomplete="off">
        <div class="dm-btns" role="group"><button type="button" data-dm-f="all" aria-pressed="true">${t.all}</button><button type="button" data-dm-f="core" aria-pressed="false">${t.core}</button><button type="button" data-dm-f="sup" aria-pressed="false">${t.sup}</button><button type="button" data-dm-all data-exp="${t.exp}" data-col="${t.col}">${t.exp}</button></div>
      </div>
      ${asp}
      <p class="dm-empty" data-dm-empty hidden>${t.empty}</p>
    </section>`;
}

function page(p, l) {
  const t = T[l], c = p[l], o = l === 'en' ? 'uk' : 'en', path = pathOf(p, l), s = size(p), ar = arch[p.archetype];
  const start = `${t.pre}/challenge/express/?utm_source=domain_page&utm_medium=cta&utm_campaign=${p.slug}#start-single-${p.id}-10`;
  const ld = [{
    '@context': 'https://schema.org', '@type': 'Article', headline: c.title, description: c.description, image: `${SITE}${ogPath(path)}`, datePublished: `${DATE}T00:00:00Z`, dateModified: `${p.updated || DATE}T00:00:00Z`, inLanguage: l,
    mainEntityOfPage: SITE + path, url: SITE + path, author: { '@type': 'Person', name: t.name, url: `${SITE}/` }, publisher: { '@type': 'Person', name: t.name, url: `${SITE}/` },
    isPartOf: { '@type': 'CollectionPage', name: t.hubH1, url: SITE + hubPath(l) }, about: { '@type': 'Thing', name: c.name },
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[t.name, `${t.pre}/`], [t.dna, `${t.pre}/challenge/`], [t.hub, hubPath(l)], [c.name, path]].map(([name, h], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + h })),
  }];
  return `${head({ l, title: c.title, description: c.description, path, type: 'article', altList: alts(pathOf(p, 'en'), pathOf(p, 'uk')), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${siteHeader(l, { current: 'challenge', otherPath: pathOf(p, o) })}
  <main class="wrap at-page dm-page">
    <p class="note at-crumbs"><a href="${t.pre}/challenge/">${t.dna}</a> · <a href="${hubPath(l)}">${t.hub}</a> · <a href="${pathOf(p, o)}" hreflang="${o}" lang="${o}">${t.other.title} →</a></p>
    <div class="dm-hero">
      ${pic(p, 'dark', true, p[l].name)}${pic(p, 'light', true, p[l].name)}
      <div class="dm-over"><span class="at-pill">${t.pill} ${p.id}</span><h1>${esc(c.name)}</h1><p>${t.stats(s.a, s.c)}</p></div>
    </div>
    <section class="at-sec"><h2>${t.about}</h2><p class="at-lead">${esc(c.about)}</p></section>
    <section class="at-sec"><h2>${t.levels}</h2><ol class="dm-levels">${c.levels.map((x) => `<li><h3>${esc(x.label)}</h3><p>${esc(x.text)}</p></li>`).join('')}</ol></section>
    <section class="at-sec"><h2>${t.signs}</h2><ol class="at-moves">${c.signs.map((x) => `<li><strong>${esc(x.lead)}</strong> ${esc(x.text)}</li>`).join('')}</ol></section>
    ${mapSection(p, l)}
    <section class="at-sec at-cta dm-cta"><div><h2>${t.ctaH}</h2><p class="note">${t.ctaP}</p></div><a class="btn" href="${start}" rel="nofollow" data-ev="challenge_click">${t.cta}</a></section>
    <p class="dm-arch">${t.arch}: <a href="${t.pre}/archetypes/${p.archetype}/" data-ev="archetype_hub">${esc(ar.name[l])}</a></p>
    <section class="at-sec"><h2>${t.others}</h2><div class="at-grid dm-grid">${pages.filter((q) => q !== p).map((q) => ({ q, d: (q.order - p.order + 18) % 18 })).sort((a, b) => a.d - b.d).slice(0, 6).map(({ q }) => card(q, l)).join('')}</div><p class="note"><a href="${hubPath(l)}">${t.allD} →</a></p></section>
  </main>
  ${footer(l)}
  <script src="/assets/domain.js" defer></script>
</body>
</html>
`;
}

function hub(l) {
  const t = T[l], o = l === 'en' ? 'uk' : 'en', path = hubPath(l);
  const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.hubH1, description: t.hubDesc, url: SITE + path, inLanguage: l,
    mainEntity: { '@type': 'ItemList', itemListElement: pages.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p[l].name, url: SITE + pathOf(p, l) })) } },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[t.name, `${t.pre}/`], [t.dna, `${t.pre}/challenge/`], [t.hub, path]].map(([name, h], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + h })) }];
  return `${head({ l, title: t.hubTitle, description: t.hubDesc, path, type: 'website', altList: alts(hubPath('en'), hubPath('uk')), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${siteHeader(l, { current: 'challenge', otherPath: hubPath(o) })}
  <main class="wrap at-page at-hub dm-page">
    <p class="note at-crumbs"><a href="${t.pre}/challenge/">${t.dna}</a> · <a href="${hubPath(o)}" hreflang="${o}" lang="${o}">${t.other.title} →</a></p>
    <h1>${t.hubH1}</h1>
    <p class="lead">${t.hubLead}</p>
    <div class="at-grid dm-grid">${pages.map((q) => card(q, l)).join('')}</div>
  </main>
  ${footer(l)}
</body>
</html>
`;
}

for (const l of ['en', 'uk']) {
  const base = join(PUBLIC, hubPath(l));
  rmSync(base, { recursive: true, force: true }); mkdirSync(base, { recursive: true });
  writeFileSync(join(base, 'index.html'), hub(l));
  for (const p of pages) { mkdirSync(join(base, p.slug)); writeFileSync(join(base, p.slug, 'index.html'), page(p, l)); }
}

// Sitemap and llms.txt (written by build-blog.mjs, extended by build-archetypes.mjs)
const sm = join(PUBLIC, 'sitemap.xml');
if (existsSync(sm)) {
  const row = (loc, last, al) => `  <url><loc>${loc}</loc><lastmod>${last}</lastmod>${al.map((a) => `<xhtml:link rel="alternate" hreflang="${a.l}" href="${a.h}"/>`).join('')}</url>`;
  const rows = [null, ...pages].flatMap((p) => ['en', 'uk'].map((l) => row(SITE + (p ? pathOf(p, l) : hubPath(l)), p?.updated || DATE, p ? alts(pathOf(p, 'en'), pathOf(p, 'uk')) : alts(hubPath('en'), hubPath('uk')))));
  const xml = readFileSync(sm, 'utf8').replace(/\n?<!--dom-->[\s\S]*<!--\/dom-->/, '');
  writeFileSync(sm, xml.replace('</urlset>', `<!--dom-->\n${rows.join('\n')}\n<!--/dom-->\n</urlset>`));
}
const llms = join(PUBLIC, 'llms.txt');
if (existsSync(llms)) {
  const txt = readFileSync(llms, 'utf8').replace(/\n*## Management domains\n[\s\S]*$/, '');
  writeFileSync(llms, `${txt.trimEnd()}\n\n## Management domains\n${['en', 'uk'].flatMap((l) => [`- [${T[l].hubH1}](${SITE}${hubPath(l)}): ${T[l].hubDesc}`, ...pages.map((p) => `- [${p[l].name}](${SITE}${pathOf(p, l)}): ${p[l].description}`)]).join('\n')}\n`);
}
console.log(`domains: ${pages.length} domains, ${pages.reduce((n, p) => n + size(p).c, 0)} competencies, 2 hubs`);
