// Managerial DNA archetype pages (Anty entries 68-78, owner-approved copy of 13-14 Dec 2026).
//   content/archetypes/_registry.json   all 17 Framework v1.0 archetypes: names, 3 core aspects, domain
//   content/archetypes/<slug>.json      one approved page (EN + UK copy, poster quote, accents, ally, friction, date)
//   -> /archetypes/ and /uk/archetypes/ (hub) + /archetypes/<slug>/ and /uk/archetypes/<slug>/
// To add an archetype: drop its <slug>.json here (and its portraits in public/assets/archetypes/), run the build and
// `node scripts/make-og.mjs --only archetypes`. No code changes.
// Weekly publishing: each page carries its `date`. Until then the gate (functions/_lib/gate.js) answers 404 and removes it
// from the hub, sibling links, the sitemap and llms.txt. Runs after build-blog.mjs (it appends to sitemap.xml and llms.txt).
// Widgets: public/assets/archetype.js (external file, CSP-safe), styles in public/assets/archetype.css.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ogPath, siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const DIR = join(ROOT, 'content', 'archetypes');
const SITE = 'https://mykola.pp.ua';
const CHANNEL = 'https://t.me/outstanding_pm';
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const HUB_DATE = '2026-12-13';

const T = {
  en: {
    name: 'Mykola Kalakutskyi', locale: 'en_US', pre: '', hub: 'Archetypes', dna: 'Managerial DNA',
    pill: 'MANAGERIAL DNA · ARCHETYPE', real: 'In real work', moves: 'Key moves', where: 'Where they win',
    modes: 'Normal state and crisis', normal: 'Normal state', pressure: 'During a crisis',
    profile: 'Archetype DNA profile', profileNote: 'The three core aspects of the Managerial DNA framework behind this archetype, and the area that is easy to underweight under pressure.',
    core: 'Core aspect', blind: 'Under pressure, easy to underweight',
    dilemma: 'Work dilemma: what would you do?', pick: 'Pick an option to see which archetype it reflects.',
    yourPick: 'Your choice', copy: 'Copy my choice', copied: 'Copied', share: 'Share', shareText: (o, n) => `I chose ${o} in the ${n} dilemma. What would you do?`,
    map: 'Allies and tension', ally: 'Best ally', friction: 'Productive friction', soon: 'page coming soon',
    cta: 'Check your Managerial DNA', ctaNote: 'Free, about 10 minutes, no sign-up needed to start.',
    others: 'Other archetypes', all: 'All archetypes',
    hubTitle: '17 Management Archetypes of Managerial DNA',
    hubDesc: 'Archetypes of the Managerial DNA framework: how each one works in real tasks, in normal work and during a crisis, and how it handles a work dilemma.',
    hubH1: 'Managerial DNA archetypes',
    hubLead: 'The Managerial DNA framework describes 17 management archetypes. Each page shows how the archetype works in real tasks, how it behaves in normal work and during a crisis, and a work dilemma you can try yourself.',
    hubMore: (n) => `${n} more archetypes are on the way, a few every week.`,
    other: { label: 'UA', title: 'Читати українською' }, privacy: 'Privacy', terms: 'Terms',
  },
  uk: {
    name: 'Микола Калакуцький', locale: 'uk_UA', pre: '/uk', hub: 'Архетипи', dna: 'Менеджерська ДНК',
    pill: 'МЕНЕДЖЕРСЬКА ДНК · АРХЕТИП', real: 'Як це виглядає в реальній роботі', moves: 'Типові управлінські ходи', where: 'Де цей архетип дає максимальний результат',
    modes: 'Нормальний стан і криза', normal: 'Нормальний стан', pressure: 'Під час кризи',
    profile: 'ДНК-профіль архетипу', profileNote: 'Три ключові аспекти фреймворку Менеджерської ДНК, на яких стоїть цей архетип, і зона, яку під тиском легко недооцінити.',
    core: 'Ключовий аспект', blind: 'Під тиском легко недооцінити',
    dilemma: 'Робоча дилема: як вчинили б ви?', pick: 'Оберіть варіант, щоб побачити, який архетип за ним стоїть.',
    yourPick: 'Ваш вибір', copy: 'Скопіювати мій вибір', copied: 'Скопійовано', share: 'Поділитися', shareText: (o, n) => `Я обрав варіант ${o} у дилемі архетипу "${n}". А ви що б зробили?`,
    map: 'Союзники і тертя', ally: 'Найкращий союзник', friction: 'Продуктивне тертя', soon: 'сторінка готується',
    cta: 'Перевірити свою Менеджерську ДНК', ctaNote: 'Безкоштовно, близько 10 хвилин, почати можна без реєстрації.',
    others: 'Інші архетипи', all: 'Усі архетипи',
    hubTitle: '17 управлінських архетипів Менеджерської ДНК',
    hubDesc: 'Архетипи фреймворку Менеджерської ДНК: як кожен працює в реальних задачах, в нормальному стані та під час кризи, і як розв\'язує робочу дилему.',
    hubH1: 'Архетипи Менеджерської ДНК',
    hubLead: 'Фреймворк Менеджерської ДНК описує 17 управлінських архетипів. На сторінці кожного: як він працює в реальних задачах, як діє в нормальному стані та під час кризи, і робоча дилема, яку можна спробувати самому.',
    hubMore: (n) => `Ще ${n} архетипів на підході, кілька щотижня.`,
    other: { label: 'EN', title: 'Read in English' }, privacy: 'Конфіденційність', terms: 'Умови',
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const pub = (d, s) => `<!--pub:${d}-->${s}<!--/pub-->`;
const pla = (d, s) => `<!--pla:${d}-->${s}<!--/pla-->`;
const isoDay = (d) => `${d}T00:00:00Z`;

const DOMS = join(ROOT, 'content', 'domains');
const domainPage = Object.fromEntries((existsSync(DOMS) ? readdirSync(DOMS) : []).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => JSON.parse(readFileSync(join(DOMS, f), 'utf8'))).map((d) => [d.id, d]));
const registry = JSON.parse(readFileSync(join(DIR, '_registry.json'), 'utf8')).archetypes;
const reg = Object.fromEntries(registry.map((a) => [a.slug, a]));
const img = (p, theme, w = '') => `/assets/archetypes/${p.slug}-${theme}${w ? '-' + w : ''}.jpg`;
const hasLight = (p) => existsSync(join(PUBLIC, img(p, 'light')));
// An approved page waits for its portrait: without the dark version it is not built yet (its pairs show "page coming soon").
const waiting = [];
const pages = readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')))
  .filter((p) => existsSync(join(PUBLIC, img(p, 'dark'))) || (waiting.push(p.slug), false));
// Order: the framework order (AR.01..AR.17), so the hub reads the same way every week.
pages.sort((a, b) => a.id.localeCompare(b.id));
const bySlug = Object.fromEntries(pages.map((p) => [p.slug, p]));

// Checks: approved-copy rules (Anty's editorial guide) and data completeness. Fails the build rather than ship a gap.
const BANNED = /[—–«»]/;
// Ukrainian lexicon banlist from archetype-editorial-rules.md section 5 (v2, 14 Dec 2026).
const BANNED_UK = /,\s*а не\s|тінь|хаос|пожеж|вигоран|правила гри|тверез|без зайвої драми|сильні питання|виклик|ще на березі|на стіл|без прикрас|сліпого виконання|не чекає ескалації|Нормальний стан \(Сила\)|Сфокусований контроль/i;
for (const p of pages) {
  if (!reg[p.slug]) throw new Error(`${p.slug}: not in _registry.json`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) throw new Error(`${p.slug}: date must be YYYY-MM-DD`);
  for (const l of ['en', 'uk']) {
    const c = p[l];
    for (const k of ['title', 'description', 'real', 'normal', 'pressure']) if (!c[k]) throw new Error(`${p.slug} ${l}: missing ${k}`);
    if (c.dilemma?.options?.length !== 3) throw new Error(`${p.slug} ${l}: the dilemma needs 3 options`);
    if (BANNED.test(JSON.stringify(c) + p.quote[l])) throw new Error(`${p.slug} ${l}: em dash, en dash or guillemets in the copy`);
    if (l === 'uk') { const m = (JSON.stringify(c) + p.quote.uk).match(BANNED_UK); if (m) throw new Error(`${p.slug} uk: banned phrase "${m[0]}" (editorial rules)`); }
    for (const a of reg[p.slug].aspects) if (!a[l]) throw new Error(`${p.slug}: aspect ${a.id} has no ${l} name in _registry.json`);
  }
  for (const s of [p.ally, p.friction]) if (!reg[s]) throw new Error(`${p.slug}: unknown pair ${s}`);
}

const pathOf = (slug, l) => `${T[l].pre}/archetypes/${slug}/`;
const hubPath = (l) => `${T[l].pre}/archetypes/`;
const expressHref = (l, slug) => `${T[l].pre}/challenge/express/?utm_source=archetype&utm_medium=site&utm_campaign=${slug}#start`;
const nameOf = (slug, l) => (bySlug[slug] ? bySlug[slug].name[l] : reg[slug].name[l]);
const alts = (en, uk) => [{ l: 'en', h: SITE + en }, { l: 'uk', h: SITE + uk }, { l: 'x-default', h: SITE + en }];

const head = ({ l, title, description, path, type, extra, pubDate, altList }) => `<!doctype html>
<html lang="${l}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="author" content="${T[l].name}">${pubDate ? `\n  <meta name="pub-date" content="${pubDate}">` : ''}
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
  ${extra}
</head>`;

const footer = (l) => `<footer class="site"><div class="wrap">© ${new Date().getFullYear()} ${T[l].name} · <a href="${hubPath(l)}">${T[l].hub}</a> · <a href="${T[l].pre}/challenge/">${T[l].dna}</a> · <a href="${CHANNEL}" rel="noopener">Telegram</a> · <a href="${T[l].pre}/privacy/">${T[l].privacy}</a> · <a href="${T[l].pre}/terms/">${T[l].terms}</a></div></footer>
  <script src="/assets/site.js" defer></script>`;

// Poster hero: the text-free portrait (dark and light theme versions) with the quote set in HTML over the left side.
function poster(p, l, { h1 = true, eager = true } = {}) {
  const t = T[l], light = hasLight(p);
  const pic = (theme) => `<img class="at-img${light ? ` theme-img-${theme}` : ''}" src="${img(p, theme)}" srcset="${img(p, theme, '768')} 768w, ${img(p, theme)} 1344w" sizes="(max-width: 1120px) 100vw, 1120px" alt="${esc(p.name[l])}" width="1344" height="756"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
  const tag = h1 ? 'h1' : 'h2';
  return `<figure class="at-poster${light ? '' : ' at-dark'}">
      ${pic('dark')}${light ? pic('light') : ''}
      <figcaption class="at-over">
        <span class="at-pill">${t.pill}</span>
        <blockquote class="at-quote">${esc(p.quote[l])}</blockquote>
        <span class="at-bar"></span>
        <${tag} class="at-name">${esc(p.name[l])}</${tag}>
        <span class="at-foot">${t.name} · mykola.pp.ua</span>
      </figcaption>
    </figure>`;
}

// DNA mini-profile: three core aspects (full axes) and the friction archetype's domain (a short dashed axis).
function profile(p, l) {
  const t = T[l], r = reg[p.slug], blind = reg[p.friction].domain[l];
  const cx = 130, cy = 120, R = 92;
  const pts = [[cx, cy - R], [cx + R, cy], [cx, cy + R]];
  const bl = [cx - R * 0.42, cy];
  const poly = [...pts, bl].map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ');
  const axis = (q, dash) => `<line x1="${cx}" y1="${cy}" x2="${q[0]}" y2="${q[1]}" class="at-ax"${dash ? ' stroke-dasharray="4 4"' : ''}/>`;
  const dot = (q, n) => `<circle cx="${q[0]}" cy="${q[1]}" r="13" class="at-dot"/><text x="${q[0]}" y="${q[1] + 4.5}" class="at-dn">${n}</text>`;
  const svg = `<svg class="at-radar" viewBox="0 0 260 240" role="img" aria-label="${esc(t.profile)}">
        <circle cx="${cx}" cy="${cy}" r="${R}" class="at-ring"/><circle cx="${cx}" cy="${cy}" r="${R / 2}" class="at-ring"/>
        ${[...pts.map((q) => axis(q)), axis([cx - R, cy], true)].join('')}
        <polygon points="${poly}" class="at-shape"/>
        ${pts.map((q, i) => dot(q, i + 1)).join('')}
        <circle cx="${bl[0]}" cy="${bl[1]}" r="11" class="at-dot at-dot-b"/><text x="${bl[0]}" y="${bl[1] + 4.5}" class="at-dn at-dn-b">!</text>
      </svg>`;
  const items = r.aspects.map((a, i) => `<li><span class="at-k">${i + 1}</span><span><small>${t.core}</small>${esc(a[l])}</span></li>`).join('');
  return `<section class="at-sec at-profile" aria-labelledby="at-prof">
      <h2 id="at-prof">${t.profile}</h2>
      <div class="at-prof-row">
        ${svg}
        <ol class="at-legend">${items}<li class="at-b"><span class="at-k">!</span><span><small>${t.blind}</small>${esc(blind)}</span></li></ol>
      </div>
      <p class="note">${t.profileNote}</p>${domainPage[r.domain.id] ? `\n      <p class="note">${l === 'uk' ? 'Домен' : 'Domain'}: <a href="${t.pre}/domains/${domainPage[r.domain.id].slug}/">${esc(domainPage[r.domain.id][l].name)} →</a></p>` : ''}
    </section>`;
}

// Normal mode <-> pressure mode. Without JavaScript both panels show; archetype.js turns it into a two-way switch.
const modes = (p, l) => {
  const t = T[l], c = p[l];
  return `<section class="at-sec at-modes" data-at-modes aria-labelledby="at-modes-h">
      <h2 id="at-modes-h">${t.modes}</h2>
      <div class="at-switch" role="group" aria-label="${esc(t.modes)}" hidden>
        <button type="button" data-at-mode-btn="normal" aria-pressed="true">${t.normal}</button>
        <button type="button" data-at-mode-btn="pressure" aria-pressed="false">${t.pressure}</button>
      </div>
      <div class="at-panel" data-at-mode="normal"><h3>${t.normal}</h3><p>${esc(c.normal)}</p></div>
      <div class="at-panel at-panel-p" data-at-mode="pressure"><h3>${t.pressure}</h3><p>${esc(c.pressure)}</p></div>
    </section>`;
};

// One-question dilemma: three options, the archetype behind each one shows after a click, then copy or share the choice.
function dilemma(p, l) {
  const t = T[l], d = p[l].dilemma;
  const opts = d.options.map((o) => `<li class="at-opt" data-at-opt="${o.key}">
          <button type="button" class="at-opt-b" aria-expanded="false"><b>${o.key}</b><span>${esc(o.text)}</span></button>
          <p class="at-why" data-at-why><strong>${esc(o.who)}:</strong> ${esc(o.why)}</p>
        </li>`).join('');
  return `<section class="at-sec at-dilemma" data-at-dilemma data-slug="${p.slug}" data-name="${esc(p.name[l])}" data-l-copy="${esc(t.copy)}" data-l-copied="${esc(t.copied)}" data-l-text="${esc(t.shareText('{o}', p.name[l]))}" aria-labelledby="at-dil">
      <h2 id="at-dil">${t.dilemma}</h2>
      <p class="at-q">${esc(d.q)}</p>
      <p class="note at-hint">${t.pick}</p>
      <ol class="at-opts">${opts}</ol>
      <div class="at-share" hidden>
        <span class="at-mine">${t.yourPick}: <b data-at-mine></b></span>
        <button type="button" class="btn ghost" data-at-copy>${t.copy}</button>
        <button type="button" class="btn ghost" data-at-native hidden>${t.share}</button>
        <a class="btn" href="${expressHref(l, p.slug)}" data-ev="challenge_click">${t.cta} →</a>
      </div>
    </section>`;
}

// Ally and tension map: this archetype in the middle, its best ally and its productive friction linked on each side.
function pairs(p, l) {
  const t = T[l];
  const node = (slug, label, cls) => {
    const q = bySlug[slug], nm = esc(nameOf(slug, l));
    const inner = q ? pla(q.date, `<a href="${pathOf(slug, l)}" data-ev="archetype_pair">${nm}</a>`) : `${nm} <small>(${t.soon})</small>`;
    return `<div class="at-node ${cls}"><small>${label}</small><strong>${inner}</strong></div>`;
  };
  return `<section class="at-sec at-map" aria-labelledby="at-map-h">
      <h2 id="at-map-h">${t.map}</h2>
      <div class="at-map-row">
        ${node(p.ally, t.ally, 'at-n-ally')}
        <svg class="at-link" viewBox="0 0 60 20" aria-hidden="true"><line x1="0" y1="10" x2="60" y2="10"/></svg>
        <div class="at-node at-n-self"><small>${T[l].hub}</small><strong>${esc(p.name[l])}</strong></div>
        <svg class="at-link at-link-f" viewBox="0 0 60 20" aria-hidden="true"><line x1="0" y1="10" x2="60" y2="10"/></svg>
        ${node(p.friction, t.friction, 'at-n-fr')}
      </div>
    </section>`;
}

const card = (q, l) => pub(q.date, `<a class="at-card" href="${pathOf(q.slug, l)}" style="--at-a:${q.accent.dark};--at-al:${q.accent.light}"><img class="${hasLight(q) ? 'theme-img-dark' : ''}" src="${img(q, 'dark', '768')}" alt="${esc(q.name[l])}" width="768" height="432" loading="lazy" decoding="async">${hasLight(q) ? `<img class="theme-img-light" src="${img(q, 'light', '768')}" alt="${esc(q.name[l])}" width="768" height="432" loading="lazy" decoding="async">` : ''}<span class="at-card-b"><strong>${esc(q.name[l])}</strong><span>${esc(q.quote[l])}</span></span></a>`);

function page(p, l) {
  const t = T[l], c = p[l], o = l === 'en' ? 'uk' : 'en', path = pathOf(p.slug, l);
  const ld = [{
    '@context': 'https://schema.org', '@type': 'Article', headline: p.name[l], description: c.description, image: `${SITE}${ogPath(path)}`,
    datePublished: isoDay(p.date), dateModified: isoDay(p.updated || p.date), inLanguage: l, mainEntityOfPage: SITE + path, url: SITE + path,
    author: { '@type': 'Person', name: t.name, url: `${SITE}/` }, publisher: { '@type': 'Person', name: t.name, url: `${SITE}/` },
    isPartOf: { '@type': 'CollectionPage', name: t.hubH1, url: SITE + hubPath(l) }, about: { '@type': 'Thing', name: `${p.name[l]} (${t.dna})` },
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.name, item: `${SITE}${t.pre}/` },
      { '@type': 'ListItem', position: 2, name: t.hub, item: SITE + hubPath(l) },
      { '@type': 'ListItem', position: 3, name: p.name[l], item: SITE + path },
    ],
  }];
  const moves = c.moves.map((m) => `<li>${m.lead ? `<strong>${esc(m.lead)}</strong> ` : ''}${esc(m.text)}</li>`).join('');
  const others = pages.filter((q) => q !== p);
  const first = others.map((q) => q.date).sort()[0];
  const othersSec = others.length ? `<!--pubs:${first}--><section class="at-sec"><h2>${t.others}</h2><div class="at-grid">${others.map((q) => card(q, l)).join('')}</div></section><!--/pubs-->` : '';
  return `${head({ l, title: c.title, description: c.description, path, type: 'article', pubDate: p.date, altList: alts(pathOf(p.slug, 'en'), pathOf(p.slug, 'uk')), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${siteHeader(l, { current: 'challenge', otherPath: pathOf(p.slug, o) })}
  <main class="wrap at-page" style="--at-a:${p.accent.dark};--at-al:${p.accent.light}">
    <p class="note at-crumbs"><a href="${t.pre}/challenge/">${t.dna}</a> · <a href="${hubPath(l)}">${t.hub}</a> · <a href="${pathOf(p.slug, o)}" hreflang="${o}" lang="${o}">${t.other.title} →</a></p>
    ${poster(p, l)}
    <section class="at-sec"><h2>${t.real}</h2><p class="at-lead">${esc(c.real)}</p></section>
    <section class="at-sec"><h2>${t.moves}</h2><ul class="at-moves">${moves}</ul></section>
    <section class="at-sec"><h2>${t.where}</h2><ul class="at-where">${c.where.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>
    ${modes(p, l)}
    ${profile(p, l)}
    ${dilemma(p, l)}
    ${pairs(p, l)}
    <section class="at-sec at-cta"><p><a class="btn" href="${expressHref(l, p.slug)}" data-ev="challenge_click">${t.cta} →</a></p><p class="note">${t.ctaNote}</p></section>
    ${othersSec}
    <p class="note"><a href="${hubPath(l)}">${t.all} →</a></p>
  </main>
  ${footer(l)}
  <script src="/assets/archetype.js" defer></script>
</body>
</html>
`;
}

function hub(l) {
  const t = T[l], o = l === 'en' ? 'uk' : 'en', path = hubPath(l);
  const live = pages.filter((p) => p.date <= TODAY);
  const ld = [{
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.hubH1, description: t.hubDesc, url: SITE + path, inLanguage: l,
    mainEntity: { '@type': 'ItemList', itemListElement: live.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name[l], url: SITE + pathOf(p.slug, l) })) },
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.name, item: `${SITE}${t.pre}/` },
      { '@type': 'ListItem', position: 2, name: t.dna, item: `${SITE}${t.pre}/challenge/` },
      { '@type': 'ListItem', position: 3, name: t.hub, item: SITE + path },
    ],
  }];
  return `${head({ l, title: t.hubTitle, description: t.hubDesc, path, type: 'website', pubDate: HUB_DATE, altList: alts(hubPath('en'), hubPath('uk')), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${siteHeader(l, { current: 'challenge', otherPath: hubPath(o) })}
  <main class="wrap at-page at-hub">
    <p class="note at-crumbs"><a href="${t.pre}/challenge/">${t.dna}</a> · <a href="${hubPath(o)}" hreflang="${o}" lang="${o}">${t.other.title} →</a></p>
    <h1>${t.hubH1}</h1>
    <p class="lead">${t.hubLead}</p>
    <div class="at-grid">${pages.map((q) => card(q, l)).join('')}</div>
    ${registry.length > live.length ? `<p class="note">${t.hubMore(registry.length - live.length)}</p>` : ''}
    <section class="at-sec at-cta"><p><a class="btn" href="${T[l].pre}/challenge/express/?utm_source=archetype&utm_medium=site&utm_campaign=hub#start" data-ev="challenge_click">${t.cta} →</a></p><p class="note">${t.ctaNote}</p></section>
  </main>
  ${footer(l)}
</body>
</html>
`;
}

for (const l of ['en', 'uk']) {
  const base = join(PUBLIC, hubPath(l));
  rmSync(base, { recursive: true, force: true });
  mkdirSync(base, { recursive: true });
  writeFileSync(join(base, 'index.html'), hub(l));
  for (const p of pages) { mkdirSync(join(PUBLIC, pathOf(p.slug, l)), { recursive: true }); writeFileSync(join(PUBLIC, pathOf(p.slug, l), 'index.html'), page(p, l)); }
}

// Sitemap and llms.txt (written by build-blog.mjs): add the hub and each page, gated by its date.
const sm = join(PUBLIC, 'sitemap.xml');
if (existsSync(sm)) {
  const x = (loc, last, al) => `  <url><loc>${loc}</loc><lastmod>${last}</lastmod>${al.map((a) => `<xhtml:link rel="alternate" hreflang="${a.l}" href="${a.h}"/>`).join('')}</url>`;
  const hubAl = alts(hubPath('en'), hubPath('uk'));
  const rows = [pub(HUB_DATE, x(SITE + hubPath('en'), HUB_DATE, hubAl)), pub(HUB_DATE, x(SITE + hubPath('uk'), HUB_DATE, hubAl))];
  for (const p of pages) { const al = alts(pathOf(p.slug, 'en'), pathOf(p.slug, 'uk')); for (const l of ['en', 'uk']) rows.push(pub(p.date, x(SITE + pathOf(p.slug, l), p.updated || p.date, al))); }
  const xml = readFileSync(sm, 'utf8').replace(/\n?<!--arch-->[\s\S]*<!--\/arch-->/, '');
  writeFileSync(sm, xml.replace('</urlset>', `<!--arch-->\n${rows.join('\n')}\n<!--/arch-->\n</urlset>`));
}
const llmsFile = join(PUBLIC, 'llms.txt');
if (existsSync(llmsFile)) {
  const txt = readFileSync(llmsFile, 'utf8').replace(/\n*## Managerial DNA archetypes\n[\s\S]*$/, '');
  const lines = ['## Managerial DNA archetypes', `- [Archetypes hub](${SITE}/archetypes/): ${T.en.hubDesc}`,
    ...pages.map((p) => pub(p.date, `- [${p.name.en}](${SITE}${pathOf(p.slug, 'en')}): ${p.en.description}`)),
    `- [Архетипи Менеджерської ДНК](${SITE}/uk/archetypes/): ${T.uk.hubDesc}`,
    ...pages.map((p) => pub(p.date, `- [${p.name.uk}](${SITE}${pathOf(p.slug, 'uk')}): ${p.uk.description}`))];
  writeFileSync(llmsFile, `${txt.replace(/\s*$/, '')}\n\n${lines.join('\n')}\n`);
}
const later = pages.filter((p) => p.date > TODAY).length;
console.log(`archetypes: ${pages.length} page(s) x 2 languages + hub${later ? ` (${later} scheduled after ${TODAY})` : ''}${waiting.length ? `; waiting for a portrait: ${waiting.join(', ')}` : ''}`);
