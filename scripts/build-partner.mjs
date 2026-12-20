// Partner landing pages (Anty Entry 89, owner approved 16 Dec 2026; PREVIEW ONLY until the owner approves production).
//   /p/ (EN) and /uk/p/ (UK): one page for traffic from partner sites (Oleh Meleshko's network: topvoice, notero, uprefs,
//   embedify), with a 50/50 hero test. Variant A: diagnostic framing; variant B: strengths framing. Only the hero headline,
//   subheadline and button label differ, so the test is clean.
// The variant is chosen before the first paint by the small head script (stored in localStorage mdna_p_ab; ?ab=a|b forces
// one for QA without changing the stored choice) and shown with CSS, so the page never jumps. Without scripts the page
// shows variant A. public/assets/partner.js carries utm_source, utm_campaign and ab into the Express link and reports
// partner_view and challenge_click with "ab=<a|b> camp=<campaign>".
// noindex, follow; not in the sitemap or llms.txt. The sample cards are SVG snapshots of the Express sample award
// (public/assets/partner/sample-<lang>-<theme>.svg, exported from the Express page), inlined so the site fonts apply.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ogPath, siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const SITE = 'https://mykola.pp.ua';
// content hashes, so a deploy reaches the browser at once despite the asset cache
const V = (f) => createHash('sha256').update(readFileSync(join(PUBLIC, 'assets', f))).digest('hex').slice(0, 10);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const C = {
  uk: {
    pre: '/uk', name: 'Микола Калакуцький', hub: 'Менеджерська ДНК', privacy: 'Конфіденційність', terms: 'Умови', archetypes: 'Архетипи',
    title: 'Менеджерська ДНК: безкоштовна діагностика управлінських навичок',
    desc: 'Безкоштовна діагностика менеджерських та управлінських навичок у 18 доменах: реальні робочі ситуації, візуальний звіт і картка сильних сторін.',
    eyebrow: 'Менеджерська ДНК',
    a: { h1: 'Перевірте свою Менеджерську ДНК у 18 доменах', sub: 'Безкоштовна діагностика менеджерських та управлінських навичок. Реальні робочі ситуації, візуальний звіт і прозорий розбір доказів.', cta: 'Почати Експрес' },
    b: { h1: 'Дізнайтеся свої сильні управлінські грані', sub: 'Безкоштовна діагностика менеджерських та управлінських навичок. Отримайте візуальний звіт і картку підтверджених сильних сторін для LinkedIn.', cta: 'Дослідити свої сильні сторони' },
    micro: 'У вас усе вийде! Поділитесь потім результатом із нами?',
    sampleAlt: 'Приклад картки результату Менеджерської ДНК',
    getsH: 'Що ви отримаєте',
    gets: ['Додаткові спроби покращують ваш профіль! Можна проходити тест не один раз, щоб розкрити більше сильних сторін.',
      'У кожному питанні є можливість доповнити відповідь своїми словами й отримати найвищі оцінки.',
      'Після створення акаунту стають доступними інші режими: Оптимальний, Стандартний, Глибокий і Кастомний, а також збереження результатів назавжди.'],
    explore: 'Хочете спершу подивитися приклади?', exploreLink: 'Переглянути 17 управлінських архетипів',
  },
  en: {
    pre: '', name: 'Mykola Kalakutskyi', hub: 'Managerial DNA', privacy: 'Privacy', terms: 'Terms', archetypes: 'Archetypes',
    title: 'Managerial DNA: a free diagnostic of management skills',
    desc: 'A free diagnostic of management and leadership skills across 18 domains: real workplace trade-offs, a visual report and a shareable strengths card.',
    eyebrow: 'Managerial DNA',
    a: { h1: 'Check your Managerial DNA across 18 domains', sub: 'Free diagnostic of management and leadership skills. Real workplace trade-offs, a visual report, and transparent evidence.', cta: 'Start Express' },
    b: { h1: 'Discover your top management strengths', sub: 'Free diagnostic of management and leadership skills. Get a visual report and a shareable strengths card for LinkedIn.', cta: 'Explore my strengths' },
    micro: "You've got this! Will you share your result with us after?",
    sampleAlt: 'Sample Managerial DNA result card',
    getsH: 'What you get',
    gets: ['Extra attempts improve your profile! You can take the test more than once to reveal more strengths.',
      'On every question, you can add your own words to earn the highest scores.',
      'Creating an account unlocks Optimal, Standard, Deep, and Custom modes and saves your results permanently.'],
    explore: 'Want to explore first?', exploreLink: 'Explore all 17 management archetypes',
  },
};

// editorial rules (Anty brief): no em or en dashes, no guillemets, no minute promises
for (const [k, c] of Object.entries(C)) {
  const m = JSON.stringify(c).match(/[—–«»]|\d+\s*(хв|min)/i);
  if (m) throw new Error(`partner ${k}: banned wording "${m[0]}"`);
}

// The sample award as inline SVG; ids get a per-copy prefix so the dark and light copies never share a clip path.
function sampleSvg(k, theme) {
  const f = join(PUBLIC, 'assets', 'partner', `sample-${k}-${theme}.svg`);
  if (!existsSync(f)) return '';
  const p = `p${theme[0]}`;
  return readFileSync(f, 'utf8')
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/id="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`).replace(/href="#([^"]+)"/g, `href="#${p}$1"`)
    .replace('<svg ', `<svg class="theme-img-${theme}" `);
}

// Runs before the first paint: picks and remembers the variant (?ab= forces one without storing it).
const HEAD_AB = `<script>try{var q=new URLSearchParams(location.search).get('ab'),v=localStorage.getItem('mdna_p_ab');if(v!=='a'&&v!=='b'){v=Math.random()<.5?'a':'b';localStorage.setItem('mdna_p_ab',v);}document.documentElement.setAttribute('data-ab',q==='a'||q==='b'?q:v);}catch(e){document.documentElement.setAttribute('data-ab','a');}</script>`;
const THEME = `<script>try{var t=localStorage.getItem('mk-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}</script>`;

function page(k) {
  const c = C[k], path = `${c.pre}/p/`, start = `${c.pre}/challenge/express/?utm_source=partner&amp;utm_medium=landing&amp;utm_campaign=direct#start`;
  const both = (key) => `<span class="ab-a">${esc(c.a[key])}</span><span class="ab-b">${esc(c.b[key])}</span>`;
  const dark = sampleSvg(k, 'dark'), light = sampleSvg(k, 'light');
  return `<!doctype html>
<html lang="${k}" data-ab="a">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${THEME}
  ${HEAD_AB}
  <title>${esc(c.title)}</title>
  <meta name="description" content="${esc(c.desc)}">
  <meta name="author" content="${esc(c.name)}">
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${SITE}${path}">
  <link rel="alternate" hreflang="en" href="${SITE}/p/">
  <link rel="alternate" hreflang="uk" href="${SITE}/uk/p/">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta property="og:title" content="${esc(c.title)}">
  <meta property="og:description" content="${esc(c.desc)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:image" content="${SITE}${ogPath(`${c.pre}/challenge/`)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/partner.css?v=${V('partner.css')}">
</head>
<body>
  ${siteHeader(k, { current: 'challenge', otherPath: k === 'uk' ? '/p/' : '/uk/p/' })}
  <main class="wrap pt-page" id="main">
    <section class="pt-hero" aria-labelledby="pt-h1">
      <div class="pt-copy">
        <p class="pt-eyebrow">${esc(c.eyebrow)}</p>
        <h1 id="pt-h1">${both('h1')}</h1>
        <p class="pt-sub">${both('sub')}</p>
        <p class="pt-cta"><a class="btn" id="pt-start" href="${start}">${both('cta')}</a></p>
        <p class="pt-micro">${esc(c.micro)}</p>
      </div>
      ${dark || light ? `<figure class="pt-card" role="img" aria-label="${esc(c.sampleAlt)}">${dark}${light}</figure>` : ''}
    </section>
    <section class="pt-gets" aria-labelledby="pt-gets-h">
      <h2 id="pt-gets-h">${esc(c.getsH)}</h2>
      <ul>${c.gets.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </section>
    <p class="pt-explore">${esc(c.explore)} <a href="${c.pre}/archetypes/" data-ev="archetype_hub">${esc(c.exploreLink)}</a></p>
  </main>
  <footer class="site"><div class="wrap">© ${new Date().getFullYear()} ${esc(c.name)} · <a href="${c.pre}/challenge/">${esc(c.hub)}</a> · <a href="${c.pre}/archetypes/">${esc(c.archetypes)}</a> · <a href="${c.pre}/privacy/">${esc(c.privacy)}</a> · <a href="${c.pre}/terms/">${esc(c.terms)}</a></div></footer>
  <script src="/assets/site.js" defer></script>
  <script src="/assets/partner.js?v=${V('partner.js')}" defer></script>
</body>
</html>
`;
}

for (const k of ['en', 'uk']) {
  const d = join(PUBLIC, k === 'uk' ? 'uk' : '', 'p');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'index.html'), page(k));
}
console.log('partner: /p/ and /uk/p/ written (noindex, A/B hero)');
