// Managerial DNA role pages (Anty handoffs 158-164, copy approved by the owner on 25 and 26 Dec 2026).
//   content/roles/<slug>.json   one role: 6 core domains, 3 grades, 2 archetypes, EN + UK copy
//   -> /roles/ and /uk/roles/ (hub) + /roles/<slug>/ and /uk/roles/<slug>/
// Domain and archetype names come from their own content, never from the role copy. Runs after build-domains.mjs (it appends
// to sitemap.xml and llms.txt). Without JavaScript all three grades are shown; public/assets/role.js turns them into tabs.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ogPath, siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public'), CONTENT = join(ROOT, 'content');
const SITE = 'https://mykola.pp.ua', CHANNEL = 'https://t.me/outstanding_pm', DATE = '2026-12-26';
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const load = (d) => readdirSync(join(CONTENT, d)).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => read(join(CONTENT, d, f)));

const T = {
  en: {
    name: 'Mykola Kalakutskyi', locale: 'en_US', pre: '', hub: 'Roles', dna: 'Managerial DNA', pill: 'MANAGERIAL DNA · ROLE',
    h1: (n) => `${n} competencies`, tabs: 'Level',
    ctaH: 'Check yourself on real scenarios', ctaP: 'The first question opens right away. For 10 and 30 questions, sign in with Google first if you have not yet.',
    custom: '30 questions on the 6 domains of the role', single: (d) => `10 questions: ${d}`, optimal: '24 questions on all 18 domains',
    arch: 'Related archetypes', others: 'Related roles', all: 'All roles', domains: 'All 18 domains',
    hubTitle: 'Management Roles in IT: Competencies by Level', hubDesc: 'From Scrum Master and Team Lead to Program Manager and Business Development Manager: 6 core domains for each role, how the levels differ, and a test on real scenarios.',
    hubH1: 'Management roles', hubLead: 'Each page shows what the role owns in real work, its 6 core domains out of 18, how the levels differ, and tests that open right away.',
    other: 'Читати українською', privacy: 'Privacy', terms: 'Terms',
  },
  uk: {
    name: 'Микола Калакуцький', locale: 'uk_UA', pre: '/uk', hub: 'Ролі', dna: 'Менеджерська ДНК', pill: 'МЕНЕДЖЕРСЬКА ДНК · РОЛЬ',
    h1: (n) => `Компетенції ${n}`, tabs: 'Рівень',
    ctaH: 'Перевірте себе на реальних кейсах', ctaP: 'Перше запитання відкриється одразу. Для 10 і 30 запитань спершу буде вхід через Google, якщо ви ще не увійшли.',
    custom: '30 запитань за 6 доменами ролі', single: (d) => `10 запитань: ${d}`, optimal: '24 запитання за всіма 18 доменами',
    arch: 'Пов\'язані архетипи', others: 'Близькі ролі', all: 'Усі ролі', domains: 'Усі 18 доменів',
    hubTitle: 'Управлінські ролі в ІТ: компетенції за рівнями', hubDesc: 'Від Scrum Master і Team Lead до Program Manager і Business Development Manager: 6 ключових доменів кожної ролі, різниця між рівнями й тест на реальних кейсах.',
    hubH1: 'Управлінські ролі', hubLead: 'На сторінці кожної ролі: за що вона відповідає в реальній роботі, 6 ключових доменів із 18, чим відрізняються рівні, і тести, які відкриваються одразу.',
    other: 'Read in English', privacy: 'Конфіденційність', terms: 'Умови',
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const dom = Object.fromEntries(load('domains').map((d) => [d.id, d]));
const arch = Object.fromEntries(read(join(CONTENT, 'archetypes', '_registry.json')).archetypes.map((a) => [a.slug, a]));
const roles = load('roles').sort((a, b) => a.order - b.order);
const img = (r, theme, w = '') => `/assets/roles/${r.slug}-${theme}${w}.webp`;

// Checks: the build fails rather than ship a gap
for (const r of roles) {
  if (r.domains.length !== 6 || new Set(r.domains).size !== 6 || r.domains.some((d) => !dom[d])) throw new Error(`${r.slug}: 6 known domains are expected`);
  if (r.archetypes.length !== 2 || r.archetypes.some((a) => !arch[a])) throw new Error(`${r.slug}: 2 known archetypes are expected`);
  for (const th of ['dark', 'light']) for (const w of ['', '-640']) if (!existsSync(join(PUBLIC, img(r, th, w)))) throw new Error(`${r.slug}: no image ${img(r, th, w)}`);
  for (const l of ['en', 'uk']) {
    const c = r[l];
    if (/[—–«»`]|\*\*/.test(JSON.stringify(c))) throw new Error(`${r.slug} ${l}: dash, guillemets or markdown in the copy`);
    if (c.focus?.length !== 6 || c.grades?.length !== 3 || !c.about || !c.title || !c.description) throw new Error(`${r.slug} ${l}: incomplete copy`);
  }
}

// The four roles that share the most domains, the first domains of a role weigh more
const near = (r) => roles.filter((q) => q !== r).map((q) => [q, r.domains.reduce((s, d, i) => s + (q.domains.includes(d) ? 7 - i : 0), 0)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([q]) => q);
const hubPath = (l) => `${T[l].pre}/roles/`, pathOf = (r, l) => `${hubPath(l)}${r.slug}/`;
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
  <link rel="stylesheet" href="/assets/role.css">
  ${extra}
</head>`;
const footer = (l) => `<footer class="site"><div class="wrap">© ${new Date().getFullYear()} ${T[l].name} · <a href="${hubPath(l)}">${T[l].hub}</a> · <a href="${T[l].pre}/challenge/">${T[l].dna}</a> · <a href="${CHANNEL}" rel="noopener">Telegram</a> · <a href="${T[l].pre}/privacy/">${T[l].privacy}</a> · <a href="${T[l].pre}/terms/">${T[l].terms}</a></div></footer>
  <script src="/assets/site.js" defer></script>`;
const pic = (r, th, eager, alt = '') => `<img class="theme-img-${th}" src="${img(r, th, eager ? '' : '-640')}"${eager ? ` srcset="${img(r, th, '-640')} 640w, ${img(r, th)} 1024w" sizes="(max-width: 720px) 100vw, 1024px"` : ''} alt="${esc(alt)}" width="${eager ? 1024 : 640}" height="${eager ? 576 : 360}"${eager ? '' : ' loading="lazy"'} decoding="async">`;
const card = (r, l) => `<a class="at-card" href="${pathOf(r, l)}">${pic(r, 'dark', false, r[l].name)}${pic(r, 'light', false, r[l].name)}<span class="at-card-b"><strong>${esc(r[l].name)}</strong><span>${r.domains.slice(0, 3).map((d) => esc(dom[d][l].name)).join(', ')}</span></span></a>`;
const crumbs = (l, rows) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[T[l].name, `${T[l].pre}/`], [T[l].dna, `${T[l].pre}/challenge/`], ...rows].map(([name, h], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + h })) });

function page(r, l) {
  const t = T[l], c = r[l], o = l === 'en' ? 'uk' : 'en', path = pathOf(r, l);
  const start = (h) => `${t.pre}/challenge/express/?utm_source=role_page&utm_medium=cta&utm_campaign=${r.slug}#start-${h}`;
  const btn = (cls, h, text) => `<a class="btn${cls}" href="${start(h)}" rel="nofollow" data-ev="challenge_click">${esc(text)}</a>`;
  const ld = [{
    '@context': 'https://schema.org', '@type': 'Article', headline: c.title, description: c.description, image: `${SITE}${ogPath(path)}`, datePublished: `${DATE}T00:00:00Z`, dateModified: `${r.updated || DATE}T00:00:00Z`, inLanguage: l,
    mainEntityOfPage: SITE + path, url: SITE + path, author: { '@type': 'Person', name: t.name, url: `${SITE}/` }, publisher: { '@type': 'Person', name: t.name, url: `${SITE}/` },
    isPartOf: { '@type': 'CollectionPage', name: t.hubH1, url: SITE + hubPath(l) }, about: { '@type': 'Thing', name: c.name },
  }, crumbs(l, [[t.hub, hubPath(l)], [c.name, path]])];
  return `${head({ l, title: c.title, description: c.description, path, type: 'article', altList: alts(pathOf(r, 'en'), pathOf(r, 'uk')), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${siteHeader(l, { current: 'challenge', otherPath: pathOf(r, o) })}
  <main class="wrap at-page dm-page rl-page">
    <p class="note at-crumbs"><a href="${t.pre}/challenge/">${t.dna}</a> · <a href="${hubPath(l)}">${t.hub}</a> · <a href="${pathOf(r, o)}" hreflang="${o}" lang="${o}">${t.other} →</a></p>
    <div class="dm-hero">
      ${pic(r, 'dark', true, r[l].name)}${pic(r, 'light', true, r[l].name)}
      <div class="dm-over"><span class="at-pill">${t.pill}</span><h1>${esc(t.h1(c.name))}</h1></div>
    </div>
    <section class="at-sec"><h2>${esc(c.aboutH)}</h2><p class="at-lead">${esc(c.about)}</p></section>
    <section class="at-sec"><h2>${esc(c.domainsH)}</h2><div class="rl-doms">${r.domains.map((d, i) => `<a href="${t.pre}/domains/${dom[d].slug}/"><span class="dm-code">${d}</span><strong>${esc(dom[d][l].name)}</strong><span>${esc(cap(c.focus[i]))}</span></a>`).join('')}</div></section>
    <section class="at-sec rl-grades" data-rl-tabs><h2>${esc(c.gradesH)}</h2>
      <div class="rl-tabs" role="tablist" aria-label="${t.tabs}">${c.grades.map((g, i) => `<button type="button" role="tab" id="rl-t${i}" aria-controls="rl-p${i}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}>${esc(g.label)}</button>`).join('')}</div>
      ${c.grades.map((g, i) => `<div class="rl-panel" id="rl-p${i}"><h3>${esc(g.label)}</h3><p>${esc(cap(g.text))}</p></div>`).join('\n      ')}
    </section>
    <section class="at-sec at-cta rl-cta"><h2>${t.ctaH}</h2><p class="note">${t.ctaP}</p>
      <div class="rl-act">${btn('', `custom-30-${r.domains.join(',')}`, t.custom)}${btn(' ghost', `single-${r.domains[0]}-10`, t.single(dom[r.domains[0]][l].name))}${btn(' ghost', 'optimal', t.optimal)}</div></section>
    <p class="dm-arch">${t.arch}: ${r.archetypes.map((a) => `<a href="${t.pre}/archetypes/${a}/" data-ev="archetype_hub">${esc(arch[a].name[l])}</a>`).join(', ')}</p>
    <section class="at-sec"><h2>${t.others}</h2><div class="at-grid rl-grid">${near(r).map((q) => card(q, l)).join('')}</div><p class="note"><a href="${hubPath(l)}">${t.all} →</a> · <a href="${t.pre}/domains/">${t.domains} →</a></p></section>
  </main>
  ${footer(l)}
  <script src="/assets/role.js" defer></script>
</body>
</html>
`;
}

function hub(l) {
  const t = T[l], o = l === 'en' ? 'uk' : 'en', path = hubPath(l);
  const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.hubH1, description: t.hubDesc, url: SITE + path, inLanguage: l,
    mainEntity: { '@type': 'ItemList', itemListElement: roles.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r[l].name, url: SITE + pathOf(r, l) })) } }, crumbs(l, [[t.hub, path]])];
  return `${head({ l, title: t.hubTitle, description: t.hubDesc, path, type: 'website', altList: alts(hubPath('en'), hubPath('uk')), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${siteHeader(l, { current: 'challenge', otherPath: hubPath(o) })}
  <main class="wrap at-page at-hub dm-page rl-page">
    <p class="note at-crumbs"><a href="${t.pre}/challenge/">${t.dna}</a> · <a href="${hubPath(o)}" hreflang="${o}" lang="${o}">${t.other} →</a></p>
    <h1>${t.hubH1}</h1>
    <p class="lead">${t.hubLead}</p>
    <div class="at-grid dm-grid">${roles.map((r) => card(r, l)).join('')}</div>
    <p class="note"><a href="${t.pre}/domains/">${t.domains} →</a></p>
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
  for (const r of roles) { mkdirSync(join(base, r.slug)); writeFileSync(join(base, r.slug, 'index.html'), page(r, l)); }
}

// Sitemap and llms.txt (written by build-blog.mjs, extended by build-archetypes.mjs and build-domains.mjs)
const sm = join(PUBLIC, 'sitemap.xml');
if (existsSync(sm)) {
  const row = (loc, last, al) => `  <url><loc>${loc}</loc><lastmod>${last}</lastmod>${al.map((a) => `<xhtml:link rel="alternate" hreflang="${a.l}" href="${a.h}"/>`).join('')}</url>`;
  const rows = [null, ...roles].flatMap((r) => ['en', 'uk'].map((l) => row(SITE + (r ? pathOf(r, l) : hubPath(l)), r?.updated || DATE, r ? alts(pathOf(r, 'en'), pathOf(r, 'uk')) : alts(hubPath('en'), hubPath('uk')))));
  const xml = readFileSync(sm, 'utf8').replace(/\n?<!--rol-->[\s\S]*<!--\/rol-->/, '');
  writeFileSync(sm, xml.replace('</urlset>', `<!--rol-->\n${rows.join('\n')}\n<!--/rol-->\n</urlset>`));
}
const llms = join(PUBLIC, 'llms.txt');
if (existsSync(llms)) {
  const txt = readFileSync(llms, 'utf8').replace(/\n*## Management roles\n[\s\S]*$/, '');
  writeFileSync(llms, `${txt.trimEnd()}\n\n## Management roles\n${['en', 'uk'].flatMap((l) => [`- [${T[l].hubH1}](${SITE}${hubPath(l)}): ${T[l].hubDesc}`, ...roles.map((r) => `- [${r[l].name}](${SITE}${pathOf(r, l)}): ${r[l].description}`)]).join('\n')}\n`);
}
console.log(`roles: ${roles.length} roles, 2 hubs`);
