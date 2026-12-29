// Community landing pages (Che, issue hanizex/Management_DNA#2, owner approved 14 Dec 2026 for preview only).
//   content/community/<slug>.json  ->  /uk/community/<slug>/
// One generator, one content record per community. Ukrainian only. Personal invitation from Mykola as a member of the
// community: not a partnership, not an endorsement by the community's admins, no copied branding (accent colour only).
// No JavaScript of its own: the report sample opens with <details>, so everything works without scripts and the page
// sends nothing beyond the site's usual measurement (page view, scroll, CTA click with utm_campaign=<slug>).
// noindex until the owner approves the pages for production. Runs after build-archetypes.mjs (reads archetype records).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ogPath, siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const DIR = join(ROOT, 'content', 'community');
const ARC = join(ROOT, 'content', 'archetypes');
const SITE = 'https://mykola.pp.ua';
const CHANNEL = 'https://t.me/outstanding_pm';
const NAME = 'Микола Калакуцький';

// Real labels of the Ukrainian Express report (content/express.json, uk), so the sample shows the report as it is.
const EX = JSON.parse(readFileSync(join(ROOT, 'content', 'express.json'), 'utf8')).uk;
const R = { report: EX.reportTitle, strengths: EX.strengthsV2H, grow: 'Показати зони для росту?', dev: EX.devH, themes: EX.themesUserH, how: EX.howH, howText: EX.howText };
for (const [k, v] of Object.entries(R)) if (!v) throw new Error(`community: Express label ${k} is missing in content/express.json`);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BANNED = /[—–«»]|,\s*а не\s|тінь|хаос|пожеж|вигоран|правила гри|тверез|без зайвої драми|сильні питання|виклик|ще на березі|на стіл|без прикрас|атестац|придатн/i;
const cta = (slug, where) => `<a class="btn" href="/uk/challenge/express/?utm_source=community&amp;utm_medium=landing&amp;utm_campaign=${slug}&amp;utm_content=${where}#start" data-ev="challenge_click">Почати Експрес‑24 →</a>`;

const pages = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8'))) : [];
// "production": false keeps a page on preview only: release.mjs sets RELEASE_TARGET, and a production build skips it
const PROD = process.env.RELEASE_TARGET === 'production';
for (let i = pages.length - 1; i >= 0; i--) if (PROD && pages[i].production === false) pages.splice(i, 1);
for (const p of pages) {
  for (const k of ['slug', 'tag', 'title', 'description', 'greeting', 'archetype']) if (!p[k]) throw new Error(`community ${p.slug}: missing ${k}`);
  if (p.layout === 'v2') {
    for (const k of ['pill', 'h1', 'intro', 'alt', 'div1', 'whyH', 'why', 'div2', 'helpH', 'help', 'div3', 'note']) if (!p.v2 || !p.v2[k]) throw new Error(`community ${p.slug}: v2 missing ${k}`);
    for (const t of ['dark', 'light']) for (const w of ['', '-768']) if (!existsSync(join(PUBLIC, 'assets', 'community', `${p.v2.img || p.slug + '-dna'}-${t}${w}.jpg`))) throw new Error(`community ${p.slug}: hero image ${t}${w} missing`);
  }
  if (p.sample.strengths.length < 2) throw new Error(`community ${p.slug}: the sample needs at least 2 strengths`);
  const m = JSON.stringify(p).match(BANNED);
  if (m) throw new Error(`community ${p.slug}: banned wording "${m[0]}" (editorial rules)`);
  if (!existsSync(join(ARC, p.archetype + '.json'))) throw new Error(`community ${p.slug}: unknown archetype ${p.archetype}`);
}

// 24 situations -> strengths -> where to grow: the promise of the first screen, as a three-step scheme.
const flow = `<ol class="cm-flow" aria-label="Як це працює">
        <li><span class="cm-n">24</span><span><strong>Рішення у 24 ситуаціях</strong><small>робочі сценарії з 18 доменів менеджменту</small></span></li>
        <li><span class="cm-n" aria-hidden="true">✦</span><span><strong>Ваші сильні сторони</strong><small>що найкраще виходить у ваших рішеннях</small></span></li>
        <li><span class="cm-n" aria-hidden="true">→</span><span><strong>Куди розвиватися</strong><small>одна конкретна порада на наступний крок</small></span></li>
      </ol>`;

// "What you get", the same block for every community.
const gets = `<section class="at-sec cm-gets" aria-labelledby="cm-gets-h">
      <h2 id="cm-gets-h">Що ви отримаєте</h2>
      <ol class="cm-steps">
        <li><strong>24 сценарії</strong><span>Ситуації, з якими менеджери стикаються щотижня: обираєте варіант або пишете власну відповідь.</span></li>
        <li><strong>Звіт про сильні сторони й зони розвитку</strong><span>Приватний: його бачите тільки ви, а ділитися результатом чи ні, вирішуєте самі.</span></li>
        <li><strong>Конкретний наступний крок</strong><span>Не загальна порада, а дія, яку можна спробувати вже в поточному проєкті.</span></li>
      </ol>
    </section>`;

// The report sample: the real section order and labels of the Ukrainian Express report, with the community's example.
function sample(p) {
  const s = p.sample;
  const item = (x, open) => `<li><details class="cm-x"${open ? ' open' : ''}><summary><span class="cm-st">${esc(x.text)}</span><span class="note">${esc(x.domain)} · видно в незалежних сценаріях</span></summary><p class="cm-why"><small>Пояснення до прикладу</small>${esc(x.why)}</p></details></li>`;
  return `<section class="at-sec cm-sample" id="sample" aria-labelledby="cm-sample-h">
      <h2 id="cm-sample-h">Приклад звіту</h2>
      <p class="cm-demo" role="note">Демонстраційний приклад. Це не ваш результат.</p>
      <div class="cm-report">
        <p class="cm-rep-h">${esc(R.report)}</p>
        <h3>${esc(R.strengths)}</h3>
        <p class="cm-sum">${esc(s.summary)}</p>
        <ol class="cm-strengths">${s.strengths.map((x, i) => item(x, i === 0)).join('')}</ol>
        <details class="cm-grow">
          <summary class="btn ghost">${esc(R.grow)}</summary>
          <div class="cm-grow-b"><h4>${esc(R.dev)}</h4><p class="cm-st">${esc(s.develop.text)}</p><p class="note">${esc(s.develop.domain)}</p><p class="cm-why"><small>Пояснення до прикладу</small>${esc(s.develop.why)}</p></div>
        </details>
        <h3>${esc(R.themes)}</h3>
        <ul class="cm-themes">${s.themes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <details class="cm-how"><summary>${esc(R.how)}</summary><p>${esc(R.howText)}</p></details>
      </div>
      <p class="note cm-sit"><strong>Як інструмент збирає докази.</strong> ${esc(s.situation)}</p>
      <p class="cm-cta">${cta(p.slug, 'sample')}</p>
    </section>`;
}

// One archetype as a separate example of a work style (archetypes are not part of the Express report).
function archetype(p) {
  const a = JSON.parse(readFileSync(join(ARC, p.archetype + '.json'), 'utf8'));
  const img = (t, w) => `/assets/archetypes/${a.slug}-${t}${w ? '-' + w : ''}.jpg`;
  const light = existsSync(join(PUBLIC, img('light')));
  const pic = (t) => `<img${light ? ` class="theme-img-${t}"` : ''} src="${img(t, '768')}" alt="${esc(a.name.uk)}" width="768" height="432" loading="lazy" decoding="async">`;
  return `<section class="at-sec cm-arch" aria-labelledby="cm-arch-h" style="--at-a:${a.accent.dark};--at-al:${a.accent.light}">
      <h2 id="cm-arch-h">Приклад архетипу</h2>
      <a class="at-card cm-arch-card" href="/uk/archetypes/${a.slug}/">${pic('dark')}${light ? pic('light') : ''}<span class="at-card-b"><strong>${esc(a.name.uk)}</strong><span>${esc(a.quote.uk)}</span></span></a>
      <p>Архетипи Менеджерської ДНК описують стиль роботи: як людина діє в реальних задачах і коли обставини тиснуть. Це не тип особистості і не грейд. У звіт Експрес‑24 архетип не входить: це окремий опис, який допомагає назвати свій спосіб працювати.</p>
      <p class="note"><a href="/uk/archetypes/${a.slug}/">Сторінка архетипу «${esc(a.name.uk)}» →</a> · <a href="/uk/archetypes/">Усі архетипи →</a></p>
    </section>`.replace(/«|»/g, '"');
}

// V2 (Anty Entry 90, owner approved copy and artwork 17 Dec 2026): a personal page for the community with a Dark/Light
// hero artwork, three CTA dividers (the shared profile's gold bar with the community's lavender) and a plain co-creation ask.
// Express links carry utm_source=community&utm_campaign=<slug>; the last divider signs in with Google (signed in: all modes).
function bodyV2(p) {
  const v = p.v2;
  const ex = (where) => `/uk/challenge/express/?utm_source=community&amp;utm_medium=landing&amp;utm_campaign=${p.slug}&amp;utm_content=${where}#start`;
  const img = (t, w) => `/assets/community/${v.img || p.slug + '-dna'}-${t}${w ? '-' + w : ''}.jpg`;
  // full-size width per theme (16:9); the 768 copy serves phones
  const W = (t) => (v.art && v.art[t]) || 1344;
  const pic = (t) => `<img class="theme-img-${t}" src="${img(t)}" srcset="${img(t, '768')} 768w, ${img(t)} ${W(t)}w" sizes="(max-width: 960px) 100vw, 600px" alt="${esc(v.alt)}" width="${W(t)}" height="${Math.round(W(t) * 9 / 16)}" decoding="async"${t === 'dark' ? ' fetchpriority="high"' : ''}>`;
  const bar = (text, btn) => `<div class="cm-bar"><p class="cm-bar-text">${esc(text)}</p>${btn}</div>`;
  const signIn = `/api/auth/google/start?return=${encodeURIComponent('/uk/challenge/express/')}`;
  return `<section class="cm2-hero" aria-labelledby="cm-h1">
      <div class="cm2-copy">
        <h1 id="cm-h1">${esc(v.h1)}</h1>
        <p class="cm-greet">${esc(v.intro)}</p>
      </div>
      <div class="cm2-side">
        <figure class="cm2-art">${pic('dark')}${pic('light')}</figure>
        <span class="at-pill cm2-pill">${esc(v.pill)}</span>
      </div>
    </section>
    ${bar(v.div1[0], `<a class="btn cm2-go" href="${ex('divider1')}" data-ev="challenge_click">${esc(v.div1[1])}</a>`)}
    <section class="at-sec cm2-why" aria-labelledby="cm-why-h">
      <h2 id="cm-why-h">${esc(v.whyH)}</h2>
      <ol class="cm-steps">${v.why.map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ol>
    </section>
    ${bar(v.div2[0], `<a class="btn cm2-go" href="${ex('divider2')}" data-ev="challenge_click">${esc(v.div2[1])}</a>`)}
    <section class="at-sec cm2-help" aria-labelledby="cm-help-h">
      <h2 id="cm-help-h">${esc(v.helpH)}</h2>
      <ol class="cm2-list">${v.help.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
    </section>
    ${bar(v.div3[0], `<a class="btn cm2-go anon-only" href="${signIn}" rel="nofollow" data-ev="cta_click">${esc(v.div3[1])}</a><a class="btn cm2-go in-only" href="/uk/challenge/express/" data-ev="cta_click">${esc(v.div3[2])}</a>`)}
    <p class="note cm-own">${esc(v.note)}</p>`;
}

function page(p) {
  const path = `/uk/community/${p.slug}/`;
  return `<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(p.title)}</title>
  <meta name="description" content="${esc(p.description)}">
  <meta name="author" content="${NAME}">
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${SITE}${path}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta property="og:title" content="${esc(p.title)}">
  <meta property="og:description" content="${esc(p.description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:locale" content="uk_UA">
  <meta property="og:image" content="${SITE}${ogPath('/uk/challenge/')}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/archetype.css">
  <link rel="stylesheet" href="/assets/community.css">
</head>
<body>
  ${siteHeader('uk', { current: 'challenge' })}
  <main class="wrap at-page cm-page cm-${p.style || 'warm'}${p.layout === 'v2' ? ' cm-v2' : ''}" style="--at-a:${p.accent.dark};--at-al:${p.accent.light}${p.layout === 'v2' && p.v2.edge ? `;--cm-lav:${p.v2.edge}` : ''}">
    ${p.layout === 'v2' ? bodyV2(p) : `<section class="cm-hero" aria-labelledby="cm-h1">
      <span class="at-pill">${esc(p.tag.toUpperCase())} · СПІЛЬНОТА</span>
      <h1 id="cm-h1">Ваші сильні сторони в менеджменті</h1>
      <p class="cm-greet">${esc(p.greeting)}</p>
      <p class="cm-sign">${NAME}, автор Менеджерської ДНК</p>
      ${flow}
      <p class="cm-cta">${cta(p.slug, 'hero')} <a class="btn ghost" href="#sample">Подивитися приклад звіту</a></p>
      <p class="note">Безкоштовно, почати можна без реєстрації. Ваші відповіді приватні, а ділитися результатом чи ні, вирішуєте ви.</p>
    </section>
    ${gets}
    ${sample(p)}
    ${archetype(p)}
    <p class="note cm-own">Це особисте запрошення від учасника спільноти ${esc(p.tag)}. Сторінка не є партнерством чи рекомендацією адміністраторів спільноти.</p>`}
  </main>
  <footer class="site"><div class="wrap">© ${new Date().getFullYear()} ${NAME} · <a href="/uk/challenge/">Менеджерська ДНК</a> · <a href="/uk/archetypes/">Архетипи</a> · <a href="${CHANNEL}" rel="noopener">Telegram</a> · <a href="/uk/privacy/">Конфіденційність</a> · <a href="/uk/terms/">Умови</a></div></footer>
  <script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

const base = join(PUBLIC, 'uk', 'community');
rmSync(base, { recursive: true, force: true });
for (const p of pages) { mkdirSync(join(base, p.slug), { recursive: true }); writeFileSync(join(base, p.slug, 'index.html'), page(p)); }
console.log(`community: ${pages.length} page(s) written (${pages.map((p) => p.slug).join(', ')}), noindex`);
