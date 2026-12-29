// Tiny static blog generator (English + Ukrainian).
//   content/blog/*.md       English posts       -> /blog/<slug>/
//   content/uk/blog/*.md    Ukrainian posts     -> /uk/blog/<slug>/
//   content/drafts, content/uk/drafts: never built for production.
//   node scripts/build-blog.mjs             production: published posts only
//   node scripts/build-blog.mjs --drafts    local preview: also renders drafts (noindex + DRAFT banner)
// Posts are paired across languages by the front-matter `key`; hreflang is emitted only when BOTH versions are rendered.
// Also writes: sitemap.xml (with hreflang alternates), rss.xml per language, llms.txt.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { introLink, ogPath, PREP, siteHeader } from './config.mjs';
import { createHash } from 'node:crypto';
import { marked } from 'marked';
import { coverSvg, diagram } from './blog-visuals.mjs';
import { visual } from './blog-infographics.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mykola.pp.ua';
const NAME = 'Mykola Kalakutskyi';
const NAME_UK = 'Микола Калакуцький';
const CHANNEL = 'https://t.me/outstanding_pm';
const GITHUB = 'https://github.com/hanizex';
const PHOTO = `${SITE}/assets/mykola.jpg`;
const PUBLIC = join(ROOT, 'public');
const withDrafts = process.argv.includes('--drafts');
const checkOnly = process.argv.includes('--check'); // render everything, write nothing (for checking new posts)
// Daily publishing: a post whose date is in the future is built but hidden until that day (Europe/Sofia) by the
// Pages Functions gate (functions/_lib/gate.js). Lists wrap each entry in <!--pub:DATE-->...<!--/pub--> markers.
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const gate = (p, s) => (p.draft ? s : `<!--pub:${p.date}-->${s}<!--/pub-->`);
const live = (p) => !p.draft && p.date <= TODAY;
const coverUrl = (p) => `/assets/blog/covers/${p.key}.svg?v=${createHash('sha256').update(coverSvg(p.key, p.cover)).digest('hex').slice(0, 10)}`;

// Topics for the filter (owner, 26 Dec 2026): front matter `topics: work, team`, a short fixed list. `tags` stay as they are:
// search phrases for JSON-LD and the site search. A post without topics goes to "other". A topic with no posts is not shown.
export const TOPICS = {
  work: ['Робота', 'Work'], business: ['Бізнес', 'Business'], management: ['Менеджмент', 'Management'], team: ['Команда', 'Team'], ai: ['ШІ', 'AI'],
  it: ['ІТ', 'IT'], research: ['Дослідження', 'Research'], cases: ['Кейси', 'Cases'], other: ['Інше', 'Other'],
};
const topicName = (id, lang) => TOPICS[id][lang === 'uk' ? 0 : 1];

const T = {
  en: {
    code: 'en', name: NAME, pay: '/pay/', privacy: '/privacy/', terms: '/terms/', termsLabel: 'Terms', locale: 'en_US', dateLocale: 'en-GB', base: '/blog/', wpm: 200,
    blog: 'Blog', consult: 'Consultation', min: 'min read', short: 'In short:', topics: 'Topics', privacyLabel: 'Privacy', draft: 'DRAFT: not published.',
    cta: { consult: 'Discuss your case in a free intro call', comment: 'Argue with me in the Telegram channel' },
    follow: 'Not ready for a call? I share short management notes in my Telegram channel:', followLink: 'Outstanding PM', lane: 'Preparing for a PM interview?', laneLink: 'Mock interview and CV review, one hour',
    search: 'Search the blog', all: 'All', none: 'Nothing found.', reset: 'Show all posts', comments: 'Comments',
    related: 'Read next', author: 'Mykola Kalakutskyi: IT project and delivery manager, 12+ years in IT, 400+ consultation and mentorship sessions.', aCv: 'My CV', aTools: 'Job Search Engine: a free job-search tracker', aDna: 'Managerial DNA: a free test of your management strengths', aPrep: 'PM interview prep', aEx: 'Real feedback examples',
    idxTitle: `Blog – ${NAME}`, idxH1: 'Blog',
    idxDesc: 'Practical, sharp notes on project, product, delivery and operational management, for managers, founders and people starting out.',
    idxLead: 'Practical notes on project, product, delivery and operational management.',
    feedDesc: 'Practical notes on management.', other: { label: 'UA', title: 'Читати українською' },
  },
  uk: {
    code: 'uk', name: NAME_UK, pay: '/uk/pay/', privacy: '/uk/privacy/', terms: '/uk/terms/', termsLabel: 'Умови', locale: 'uk_UA', dateLocale: 'uk-UA', base: '/uk/blog/', wpm: 170,
    blog: 'Блог', consult: 'Консультація', min: 'хв читання', short: 'Коротко:', topics: 'Теми', privacyLabel: 'Конфіденційність', draft: 'ЧЕРНЕТКА: не опубліковано.',
    cta: { consult: 'Обговорити мій кейс на безкоштовному знайомстві', comment: 'Посперечатися в Telegram-каналі' },
    follow: 'Ще не час для розмови? Короткі нотатки про менеджмент я публікую в Telegram-каналі:', followLink: 'Outstanding PM', lane: 'Готуєтесь до співбесіди на PM?', laneLink: 'Пробна співбесіда й розбір резюме, одна година',
    search: 'Пошук у блозі', all: 'Усі', none: 'Нічого не знайдено.', reset: 'Показати всі публікації', comments: 'Коментарі',
    related: 'Читайте також', author: 'Микола Калакуцький: IT project і delivery менеджер, 12+ років в IT, 400+ консультацій і менторських сесій.', aCv: 'Моє резюме', aTools: 'Job Search Engine: безкоштовний трекер пошуку роботи', aDna: 'Менеджерська ДНК: безкоштовний тест ваших сильних сторін', aPrep: 'Підготовка до співбесіди на PM', aEx: 'Приклади реальних відгуків',
    idxTitle: `Блог – ${NAME_UK}`, idxH1: 'Блог',
    idxDesc: 'Практичні й різкі нотатки про проєктний, продуктовий, delivery та операційний менеджмент: для менеджерів, засновників і тих, хто тільки починає.',
    idxLead: 'Практичні нотатки про проєктний, продуктовий, delivery та операційний менеджмент.',
    feedDesc: 'Практичні нотатки про менеджмент.', other: { label: 'EN', title: 'Read in English' },
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const LINKEDIN = 'https://www.linkedin.com/in/hanizex/';
const authorFor = (lang) => ({ '@type': 'Person', name: T[lang].name, alternateName: lang === 'uk' ? NAME : NAME_UK, url: `${SITE}/`, sameAs: [GITHUB, CHANNEL, LINKEDIN] });

marked.setOptions({ gfm: true, breaks: true }); // the author writes short lines: keep single line breaks
let curLang = 'en', curKey = 'x';
// Size of a JPEG/PNG under public/ (for width/height on <img>, so the page does not jump while loading).
function imgSize(src) {
  try {
    const b = readFileSync(join(PUBLIC, src.replace(/^\//, '')));
    if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    for (let i = 2; i < b.length;) { const len = b.readUInt16BE(i + 2); if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; }
  } catch (e) { /* missing file: no size */ }
  return null;
}
marked.use({ renderer: { image(token) {
  const sz = token.href.startsWith('/') ? imgSize(token.href) : null;
  if (token.href.startsWith('/') && !sz) throw new Error(`image not found: ${token.href}`);
  return `<img class="pimg" src="${esc(token.href)}" alt="${esc(token.text || '')}"${sz ? ` width="${sz[0]}" height="${sz[1]}"` : ''} loading="lazy" decoding="async">`;
} } });
marked.use({ renderer: { code(token) { return token.lang === 'diagram' ? diagram(token.text, curLang) : token.lang === 'visual' ? visual(token.text, curKey) : false; } } });

function parse(file, lang, draft) {
  const raw = readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 1) continue;
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  for (const k of ['title', 'description', 'date', 'slug', 'key']) if (!meta[k]) throw new Error(`${file}: front matter needs "${k}"`);
  if (!/^[a-z0-9-]+$/.test(meta.slug)) throw new Error(`${file}: slug must be lowercase letters, digits, hyphens`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${file}: date must be YYYY-MM-DD`);
  const lane = meta.lane === 'prep' ? 'prep' : '';
  const cta = meta.cta || 'consult';
  if (!['consult', 'comment', 'none'].includes(cta)) throw new Error(`${file}: cta must be consult, comment or none`);
  const words = m[2].replace(/```(?:diagram|visual)[\s\S]*?```/g, ' ').trim().split(/\s+/).length;
  curLang = lang; curKey = meta.key;
  const topics = (meta.topics || 'other').split(',').map((t) => t.trim()).filter(Boolean);
  for (const t of topics) if (!TOPICS[t]) throw new Error(`${file}: unknown topic "${t}" (use: ${Object.keys(TOPICS).join(', ')})`);
  if (!meta.topics) console.warn(`warning: ${file} has no topics, shown under "other"`);
  return {
    ...meta, lang, draft, cta, lane,
    tags: (meta.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
    topics,
    updated: meta.updated || meta.date,
    minutes: Math.max(1, Math.round(words / T[lang].wpm)),
    html: marked.parse(m[2]),
    path: `${T[lang].base}${meta.slug}/`,
  };
}

function load(dir, lang, draft) {
  const d = join(ROOT, dir);
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => parse(join(d, f), lang, draft));
}

const posts = [
  ...load('content/blog', 'en', false), ...load('content/uk/blog', 'uk', false),
  ...(withDrafts ? [...load('content/drafts', 'en', true), ...load('content/uk/drafts', 'uk', true)] : []),
].sort((a, b) => b.date.localeCompare(a.date));
const seen = new Set();
for (const p of posts) { const id = p.path; if (seen.has(id)) throw new Error(`duplicate path ${id}`); seen.add(id); }
const byLang = (lang) => posts.filter((p) => p.lang === lang);
const twin = (p) => posts.find((q) => q.key === p.key && q.lang !== p.lang);
const published = (lang) => byLang(lang).filter((p) => !p.draft);
const hasLang = (lang) => byLang(lang).length > 0;

const fullTitle = (t, lang) => { const sfx = ` – ${T[lang].name}`; return t.length + sfx.length <= 70 ? t + sfx : t; };
const fmt = (d, lang) => new Date(d + 'T00:00:00Z').toLocaleDateString(T[lang].dateLocale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

// alternates: [{lang:'en'|'uk'|'x-default', href}]
function alternates(self, other) {
  if (!other) return [];
  const en = self.lang === 'en' ? self : other, uk = self.lang === 'uk' ? self : other;
  return [{ l: 'en', h: SITE + en.path }, { l: 'uk', h: SITE + uk.path }, { l: 'x-default', h: SITE + en.path }];
}

const head = ({ lang, title, description, path, type = 'website', extra = '', noindex = false, alts = [], pub = '' }) => `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="author" content="${T[lang].name}">${pub ? `\n  <meta name="pub-date" content="${pub}">` : ''}
  <link rel="canonical" href="${SITE}${path}">
  ${alts.map((a) => `<link rel="alternate" hreflang="${a.l}" href="${a.h}">`).join('\n  ')}
  ${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${T[lang].name} – ${T[lang].blog}" href="${T[lang].base}rss.xml">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="${type}">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:locale" content="${T[lang].locale}">
  <meta property="og:image" content="${SITE}${ogPath(path)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/assets/style.css">
  ${extra}
</head>`;

function header(lang, switchHref) {
  return siteHeader(lang, { current: 'blog', otherPath: switchHref || '' });
}
const footer = (lang) => `<footer class="site"><div class="wrap">© ${new Date().getFullYear()} ${T[lang].name} · <a href="${T[lang].base}">${T[lang].blog}</a> · <a href="${CHANNEL}" rel="noopener">Telegram</a> · <a href="${T[lang].privacy}">${T[lang].privacyLabel}</a> · <a href="${T[lang].terms}">${T[lang].termsLabel}</a> · <a href="${T[lang].base}rss.xml">RSS</a></div></footer>
  <script src="/assets/site.js" defer></script>`;

function ctaBlock(p) {
  const t = T[p.lang];
  if (p.cta === 'consult') return `<p class="cta-line"><a class="btn" href="${introLink('blog-' + p.slug)}" target="_blank" rel="noopener noreferrer" data-ev="intro_click">${t.cta.consult}</a></p>`;
  if (p.cta === 'comment') return `<p class="cta-line"><a class="btn" href="${CHANNEL}" data-ev="channel_click" rel="noopener">${t.cta.comment}</a></p>`;
  return '';
}

// A5: one follow-the-channel line per post; the Lane A link only on posts tagged `lane: prep`.
function followBlock(p) {
  const t = T[p.lang];
  const lane = p.lane ? `<p class="note"><strong>${t.lane}</strong> <a href="${PREP[p.lang]}" data-ev="cta_click">${t.laneLink} →</a></p>` : '';
  if (p.cta === 'comment') return lane; // that post already ends with a channel button
  return `${lane}<p class="note follow">${t.follow} <a href="${CHANNEL}" target="_blank" rel="noopener" data-ev="channel_click">${t.followLink}</a></p>`;
}

function body(p) {
  // The summary box goes right AFTER the hook (the first paragraph), never before it.
  const t = T[p.lang];
  const box = p.summary ? `<p class="lead tldr"><strong>${t.short}</strong> ${esc(p.summary)}</p>` : '';
  const html = gateLinks(p);
  return html.startsWith('<p>') ? html.replace('</p>', () => '</p>\n' + box) : box + html;
}

// In-text links to a post that comes out later than this one: until that day the gate shows the link text only.
function gateLinks(p) {
  return p.html.replace(/<a href="(\/(?:uk\/)?blog\/[a-z0-9-]+\/)"[^>]*>([\s\S]*?)<\/a>/g, (m, href, text) => {
    const q = posts.find((x) => x.path === href);
    if (!q) { if (!withDrafts) console.warn(`warning: ${p.path} links to missing post ${href}`); return m; }
    return !p.draft && !q.draft && q.date > p.date ? `<!--pla:${q.date}-->${m}<!--/pla-->` : m;
  });
}

// Views and comments belong to the post, not to one language version: the counters of both pages are added up (blog.js).
const statAttrs = (p) => ` data-k="${p.key}" data-p="${[p, twin(p)].filter(Boolean).map((x) => x.path).join(' ')}"`;

function postCard(p, cls = '') {
  const t = T[p.lang];
  return gate(p, `<a class="pcard${cls}" href="${p.path}" data-t="${p.topics.join(' ')}"${statAttrs(p)}><img src="${coverUrl(p)}" alt="${esc(p.cover_alt || p.title)}" width="1200" height="630" loading="lazy"><span class="pc-b"><strong>${esc(p.title)}${p.draft ? ' (draft)' : ''}</strong><span>${esc(p.description)}</span><span class="note">${fmt(p.date, p.lang)} · ${p.minutes} ${t.min}<span class="pstat"></span></span><span class="note ptags">${p.topics.map((x) => topicName(x, p.lang)).join(' · ')}</span></span></a>`);
}

// Read next: same language, most shared topics first, then the same lane, then the newest. Future posts are hidden by the gate.
function relatedBlock(p) {
  const pool = byLang(p.lang).filter((q) => q !== p && (withDrafts || !q.draft));
  const score = (q) => q.tags.filter((x) => p.tags.includes(x)).length * 3 + (q.lane && q.lane === p.lane ? 2 : 0);
  const rank = (l) => l.sort((a, b) => score(b) - score(a) || b.date.localeCompare(a.date));
  const older = rank(pool.filter((q) => q.date <= p.date)), newer = rank(pool.filter((q) => q.date > p.date));
  const pick = [...older.slice(0, 3), ...newer].slice(0, 4);
  if (!pick.length) return '';
  const first = pick.map((q) => q.date).sort()[0]; // the block shows once at least one of its posts is out
  const sec = `<section class="related"><h2>${T[p.lang].related}</h2><div class="pgrid">${pick.map((q) => postCard(q, ' sm')).join('')}</div></section>`;
  return p.draft ? sec : `<!--pubs:${first}-->${sec}<!--/pubs-->`;
}

function authorBox(p) {
  const t = T[p.lang], uk = p.lang === 'uk' ? '/uk' : '';
  return `<aside class="author-box"><img class="theme-img-dark" src="/assets/mykola-hero-dark-320.jpg" alt="${t.name}" width="64" height="64" loading="lazy" decoding="async"><img class="theme-img-light" src="/assets/mykola-hero-light-320.jpg" alt="${t.name}" width="64" height="64" loading="lazy" decoding="async"><div><p>${t.author}</p><p class="ab-links"><a href="${uk}/cv/">${t.aCv} →</a><a href="${uk}/challenge/express/" data-ev="challenge_click">${t.aDna} →</a><a href="${uk}/tools/job-search-engine/">${t.aTools} →</a><a href="${uk}/pm-interview-prep/" data-ev="cta_click">${t.aPrep} →</a><a href="${uk}/examples/">${t.aEx} →</a></p></div></aside>`;
}

const isoDay = (d) => (d && !String(d).includes('T') ? `${d}T00:00:00Z` : d);

function postPage(p) {
  const t = T[p.lang], other = twin(p);
  const ld = [{
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description,
    image: `${SITE}${ogPath(p.path)}`, datePublished: isoDay(p.date), dateModified: isoDay(p.updated || p.date), mainEntityOfPage: `${SITE}${p.path}`, url: `${SITE}${p.path}`,
    author: authorFor(p.lang), publisher: authorFor(p.lang), inLanguage: p.lang, isPartOf: { '@type': 'Blog', name: `${t.name} – ${t.blog}`, url: `${SITE}${t.base}` },
    ...(p.tags.length ? { keywords: p.tags.join(', ') } : {}),
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.name, item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: t.blog, item: `${SITE}${t.base}` },
      { '@type': 'ListItem', position: 3, name: p.title, item: `${SITE}${p.path}` },
    ],
  }];
  return `${head({ lang: p.lang, title: fullTitle(p.title, p.lang), description: p.description, path: p.path, type: 'article', noindex: p.draft, pub: p.draft ? '' : p.date,
    alts: alternates(p, other), extra: ld.map(jsonLd).join('\n  ') })}
<body>
  ${header(p.lang, other ? other.path : '')}
  <main class="wrap">
    ${p.draft ? `<p class="note" style="background:#fff3cd;padding:8px 12px;border-radius:8px"><strong>${t.draft}</strong></p>` : ''}
    <article class="post">
      <p class="note" style="margin-bottom:6px"${statAttrs(p)}><a href="${t.base}">${t.blog}</a> · <time datetime="${p.date}">${fmt(p.date, p.lang)}</time> · ${p.minutes} ${t.min}<span class="pstat"></span>${other ? ` · <a href="${other.path}" hreflang="${other.lang}" lang="${other.lang}">${t.other.title} →</a>` : ''}</p>
      <h1>${esc(p.title)}</h1>
      <figure class="cover"><img src="${coverUrl(p)}" alt="${esc(p.cover_alt || p.title)}" width="1200" height="630" fetchpriority="high"></figure>
      ${body(p)}
      <p class="note">${t.topics}: ${p.topics.map((x) => `<a href="${t.base}?tag=${x}">${topicName(x, p.lang)}</a>`).join(' · ')}</p>
    </article>
    ${ctaBlock(p)}
    ${authorBox(p)}
    ${followBlock(p)}
    ${p.draft ? '' : `<section class="comments" id="comments" data-k="${p.key}" data-path="${p.path}" hidden><h2>${t.comments}</h2></section>`}
    ${relatedBlock(p)}
  </main>
  ${footer(p.lang)}
  <script src="/assets/blog.js" defer></script>
</body>
</html>
`;
}

function indexPage(lang) {
  const t = T[lang], list = byLang(lang);
  const otherLang = lang === 'en' ? 'uk' : 'en';
  const sw = hasLang(otherLang) ? T[otherLang].base : '';
  const cards = list.map((p) => postCard(p)).join('\n        ');
  const ld = { '@context': 'https://schema.org', '@type': 'Blog', name: `${t.name} – ${t.blog}`, url: `${SITE}${t.base}`, inLanguage: lang, author: authorFor(lang),
    blogPost: list.filter(live).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: SITE + p.path, datePublished: isoDay(p.date) })) };
  const alts = sw ? [{ l: 'en', h: `${SITE}/blog/` }, { l: 'uk', h: `${SITE}/uk/blog/` }, { l: 'x-default', h: `${SITE}/blog/` }] : [];
  return `${head({ lang, title: t.idxTitle, description: t.idxDesc, path: t.base, noindex: list.every((p) => p.draft), alts, extra: jsonLd(ld) })}
<body>
  ${header(lang, sw)}
  <main class="wrap">
    <h1 style="font-size:2rem">${t.idxH1}</h1>
    <p class="lead">${t.idxLead}</p>
    ${sw ? `<p class="note"><a href="${sw}" hreflang="${otherLang}" lang="${otherLang}">${t.other.title} →</a></p>` : ''}
    <div class="bfind" role="search" data-src="${t.base}search.txt" hidden>
      <input type="search" id="bq" placeholder="${t.search}" aria-label="${t.search}" autocomplete="off" enterkeyhint="search" maxlength="80">
      <div class="btags" role="group" aria-label="${t.topics}"><button type="button" data-t="" aria-pressed="true">${t.all}</button>${Object.keys(TOPICS).filter((x) => list.some((p) => p.topics.includes(x) && (withDrafts || live(p)))).map((x) => `<button type="button" data-t="${x}" aria-pressed="false">${topicName(x, lang)}</button>`).join('')}</div>
    </div>
    <p class="note bnone" role="status" hidden>${t.none} <button type="button" class="linkish">${t.reset}</button></p>
    <div class="pgrid">
        ${cards}
    </div>
  </main>
  ${footer(lang)}
  <script src="/assets/blog.js" defer></script>
</body>
</html>
`;
}

// Search index: one line of JSON per post, loaded only when someone starts a search. Plain text with the same day markers as
// the lists, so the gate hides a future post here too.
const plain = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const searchIndex = (lang) => byLang(lang).map((p) => gate(p, JSON.stringify({ p: p.path, t: p.title, m: [p.description, p.summary, p.tags.join(', '), p.topics.map((x) => TOPICS[x].join(' ')).join(' ')].filter(Boolean).join(' \n '), b: plain(p.html) }).replace(/<!--/g, '') + '\n')).join('') + '\n';

const rss = (lang) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${T[lang].name} – ${T[lang].blog}</title><link>${SITE}${T[lang].base}</link><description>${T[lang].feedDesc}</description><language>${lang}</language>
${published(lang).map((p) => gate(p, `<item><title>${esc(p.title)}</title><link>${SITE}${p.path}</link><guid>${SITE}${p.path}</guid><pubDate>${new Date(p.date + 'T09:00:00Z').toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`)).join('\n')}
</channel></rss>
`;

// Sitemap: only published pages; hreflang alternates only when both language versions are published.
const pubAll = posts.filter((p) => !p.draft);
function sitemap() {
  const x = (loc, lastmod, alts) => `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${(alts || []).map((a) => `<xhtml:link rel="alternate" hreflang="${a.l}" href="${a.h}"/>`).join('')}</url>`;
  const homeAlts = existsSync(join(PUBLIC, 'uk', 'index.html')) ? [{ l: 'en', h: `${SITE}/` }, { l: 'uk', h: `${SITE}/uk/` }, { l: 'x-default', h: `${SITE}/` }] : [];
  const cvAlts = [{ l: 'en', h: `${SITE}/cv/` }, { l: 'uk', h: `${SITE}/uk/cv/` }, { l: 'x-default', h: `${SITE}/cv/` }];
  const chAlts = [{ l: 'en', h: `${SITE}/challenge/` }, { l: 'uk', h: `${SITE}/uk/challenge/` }, { l: 'x-default', h: `${SITE}/challenge/` }];
  const termsAlts = [{ l: 'en', h: `${SITE}/terms/` }, { l: 'uk', h: `${SITE}/uk/terms/` }, { l: 'x-default', h: `${SITE}/terms/` }];
  const privAlts = existsSync(join(PUBLIC, 'uk', 'privacy', 'index.html')) ? [{ l: 'en', h: `${SITE}/privacy/` }, { l: 'uk', h: `${SITE}/uk/privacy/` }, { l: 'x-default', h: `${SITE}/privacy/` }] : [];
  const rows = [x(`${SITE}/`, '', homeAlts), ...(homeAlts.length ? [x(`${SITE}/uk/`, '', homeAlts)] : []), ...(existsSync(join(PUBLIC, 'uk', 'cv', 'index.html')) ? [x(`${SITE}/cv/`, '2026-11-11', cvAlts), x(`${SITE}/uk/cv/`, '2026-11-11', cvAlts)] : []), x(`${SITE}/privacy/`, '', privAlts), ...(existsSync(join(PUBLIC, 'uk', 'privacy', 'index.html')) ? [x(`${SITE}/uk/privacy/`, '', privAlts)] : []), ...(existsSync(join(PUBLIC, 'uk', 'challenge', 'index.html')) ? [x(`${SITE}/challenge/`, '2026-11-12', chAlts), x(`${SITE}/uk/challenge/`, '2026-11-12', chAlts)] : []), ...(existsSync(join(PUBLIC, 'uk', 'terms', 'index.html')) ? [x(`${SITE}/terms/`, '2026-11-12', termsAlts), x(`${SITE}/uk/terms/`, '2026-11-12', termsAlts)] : [])];
  if (existsSync(join(PUBLIC, 'pm-interview-prep', 'index.html')) && existsSync(join(PUBLIC, 'uk', 'pm-interview-prep', 'index.html'))) {
    const prepAlts = [{ l: 'en', h: `${SITE}/pm-interview-prep/` }, { l: 'uk', h: `${SITE}/uk/pm-interview-prep/` }, { l: 'x-default', h: `${SITE}/pm-interview-prep/` }];
    rows.push(x(`${SITE}/pm-interview-prep/`, '', prepAlts), x(`${SITE}/uk/pm-interview-prep/`, '', prepAlts));
  }
  if (existsSync(join(PUBLIC, 'examples', 'index.html')) && existsSync(join(PUBLIC, 'uk', 'examples', 'index.html'))) {
    const exAlts = [{ l: 'en', h: `${SITE}/examples/` }, { l: 'uk', h: `${SITE}/uk/examples/` }, { l: 'x-default', h: `${SITE}/examples/` }];
    rows.push(x(`${SITE}/examples/`, '', exAlts), x(`${SITE}/uk/examples/`, '', exAlts));
  }
  if (existsSync(join(PUBLIC, 'tools', 'index.html')) && existsSync(join(PUBLIC, 'uk', 'tools', 'index.html'))) {
    for (const t of ['/tools/', '/tools/job-search-engine/', '/tools/job-search-engine/setup/', '/tools/job-search-engine/hosted/', '/tools/job-search-engine/demo/', '/tools/job-search-engine/demo/ad/']) {
      const al = [{ l: 'en', h: `${SITE}${t}` }, { l: 'uk', h: `${SITE}/uk${t}` }, { l: 'x-default', h: `${SITE}${t}` }];
      rows.push(x(`${SITE}${t}`, '', al), x(`${SITE}/uk${t}`, '', al));
    }
  }
  for (const t of ['/challenge/express/', '/consult/management-dna/', '/request/']) {   // opened to search 30 Nov 2026 (owner)
    if (!existsSync(join(PUBLIC, t.slice(1), 'index.html')) || !existsSync(join(PUBLIC, 'uk', t.slice(1), 'index.html'))) continue;
    const al = [{ l: 'en', h: `${SITE}${t}` }, { l: 'uk', h: `${SITE}/uk${t}` }, { l: 'x-default', h: `${SITE}${t}` }];
    rows.push(x(`${SITE}${t}`, '', al), x(`${SITE}/uk${t}`, '', al));
  }
  const enIdx = published('en'), ukIdx = published('uk');
  const idxAlts = enIdx.length && ukIdx.length ? [{ l: 'en', h: `${SITE}/blog/` }, { l: 'uk', h: `${SITE}/uk/blog/` }, { l: 'x-default', h: `${SITE}/blog/` }] : [];
  const lastLive = (l) => (l.find(live) || l[l.length - 1]).updated;
  if (enIdx.length) rows.push(x(`${SITE}/blog/`, lastLive(enIdx), idxAlts));
  if (ukIdx.length) rows.push(x(`${SITE}/uk/blog/`, lastLive(ukIdx), idxAlts));
  for (const p of pubAll) { const o = twin(p); rows.push(gate(p, x(SITE + p.path, p.updated, o && !o.draft ? alternates(p, o) : []))); }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rows.join('\n')}
</urlset>
`;
}

const llms = () => `# ${NAME}

> IT project and delivery manager, consultant and mentor. Free intro calls, one-hour online consultations (€50, on request) and a practical management blog by the author himself. Telegram channel: ${CHANNEL}

## Pages
- [CV](${SITE}/cv/): full career history, results with dates and money figures, skills, ventures; PDF: ${SITE}/assets/cv/Mykola_Kalakutskyi_CV_EN.pdf
- [Home and consultation](${SITE}/): who I am, projects and activities, 400+ consultation and mentorship sessions, how to book a free intro call or request a consultation
- [PM interview prep](${SITE}/pm-interview-prep/): one-hour online mock interview and CV/story review for project managers, EUR 50, request form
- [Examples of feedback](${SITE}/examples/): full anonymised written feedback from real sessions and advice messages (mock interview feedback, consultation review, project problems, resume and post reviews, job search)
- [Tools](${SITE}/tools/): small tools built for my own work and shared
- [Job Search Engine (JSE)](${SITE}/tools/job-search-engine/): a free online tracker (test access, write to me) that finds fitting jobs every morning and works with your AI chat, plus the method behind it: daily collection from company career systems, filters, ad screening, deduplication, a CV method with an ATS gate and a tracker; code free for personal use and a live demo with invented data ([online tracker guide](${SITE}/tools/job-search-engine/hosted/), [setup guide](${SITE}/tools/job-search-engine/setup/), [demo](${SITE}/tools/job-search-engine/demo/))
- [Managerial DNA](${SITE}/challenge/express/): Express (10 questions, open to everyone, no account: your management archetypes and domains), then Optimal, Standard and Deep with an account: real-life decision scenarios across 18 management domains, at your own pace with pause anytime; start without signing up (sign in with Google or Telegram to save progress), get a report and a shareable result card.
${pubAll.filter((p) => p.lang === 'en').map((p) => gate(p, `- [${p.title}](${SITE}${p.path}): ${p.description}`)).join('\n')}
${published('uk').length ? `\n## Ukrainian (Українською)\n- [Інструменти](${SITE}/uk/tools/): невеликі інструменти, зроблені для власної роботи\n- [Job Search Engine (JSE)](${SITE}/uk/tools/job-search-engine/): безкоштовний онлайн трекер (тестовий доступ, напишіть мені), який щоранку знаходить підхожі вакансії й працює з вашим AI-чатом, і метод за ним: код для особистого використання та живе демо з вигаданими даними ([посібник з онлайн трекера](${SITE}/uk/tools/job-search-engine/hosted/), [посібник з налаштування](${SITE}/uk/tools/job-search-engine/setup/), [демо](${SITE}/uk/tools/job-search-engine/demo/))\n- [Менеджерська ДНК](${SITE}/uk/challenge/express/): Експрес (10 запитань, без акаунту: ваші управлінські архетипи й сфери), далі з акаунтом Оптимальний, Стандарт і Глибокий: життєві сценарії рішень у 18 доменах менеджменту, у своєму темпі з паузою будь-коли (вхід через Google або Telegram зберігає прогрес), результат у звіті й картці, якою можна поділитися. На [сторінці Менеджерської ДНК](${SITE}/uk/challenge/) також є безкоштовний тест із 6 запитань: чи вистачить ШІ для робочої проблеми, чи потрібен погляд людини\n- [Резюме](${SITE}/uk/cv/): повна історія кар'єри, результати з датами й сумами, навички, власні проєкти; PDF: ${SITE}/assets/cv/Mykola_Kalakutskyi_CV_UA.pdf\n${published('uk').map((p) => gate(p, `- [${p.title}](${SITE}${p.path}): ${p.description}`)).join('\n')}\n` : ''}`;

if (checkOnly) {
  for (const p of posts) { const h = postPage(p); console.log(`${p.date} ${p.lang} ${p.slug}: ${(p.html.match(/<figure class="(?:dg|vx)/g) || []).length} figure(s), ${p.minutes} min${p.date > TODAY ? ' (scheduled)' : ''}`); if (/```|\{\{/.test(h)) throw new Error(p.slug + ': unrendered block'); }
  indexPage('en'); indexPage('uk'); rss('en'); rss('uk'); sitemap(); llms();
  console.log('check ok'); process.exit(0);
}
rmSync(join(PUBLIC, 'assets', 'blog', 'covers'), { recursive: true, force: true });
mkdirSync(join(PUBLIC, 'assets', 'blog', 'covers'), { recursive: true });
for (const p of posts) writeFileSync(join(PUBLIC, 'assets', 'blog', 'covers', `${p.key}.svg`), coverSvg(p.key, p.cover));
rmSync(join(PUBLIC, 'blog'), { recursive: true, force: true });
rmSync(join(PUBLIC, 'uk', 'blog'), { recursive: true, force: true }); // keep the hand-written /uk/ landing
for (const lang of ['en', 'uk']) {
  if (!hasLang(lang)) continue;
  const dir = join(PUBLIC, T[lang].base);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), indexPage(lang));
  writeFileSync(join(dir, 'rss.xml'), rss(lang));
  writeFileSync(join(dir, 'search.txt'), searchIndex(lang));
  for (const p of byLang(lang)) { mkdirSync(join(PUBLIC, p.path), { recursive: true }); writeFileSync(join(PUBLIC, p.path, 'index.html'), postPage(p)); }
}
writeFileSync(join(PUBLIC, 'sitemap.xml'), sitemap());
writeFileSync(join(PUBLIC, 'llms.txt'), llms());
const drafts = posts.length - pubAll.length;
const later = pubAll.filter((p) => p.date > TODAY).length;
console.log(`blog: ${published('en').length} en + ${published('uk').length} uk published${later ? ` (${later} scheduled after ${TODAY})` : ''}${drafts ? `, ${drafts} draft(s) rendered for preview` : ''}`);
