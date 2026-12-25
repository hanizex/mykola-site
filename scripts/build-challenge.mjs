// Managerial DNA hub: the Express card. The AI quiz (content/challenge.json, public/assets/challenge.js) was taken off the
// page on 16 Dec 2026 (owner: it did not work; a better one will live outside Managerial DNA). Its content is kept.
//   /challenge/  and  /uk/challenge/
// The quiz runs fully in the browser; answers are never sent. Only start/finish counts are posted by public/assets/challenge.js.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { introLink, ogPath, CHANNEL, siteHeader } from './config.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mykola.pp.ua';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const Q = JSON.parse(readFileSync(join(ROOT, 'content', 'challenge.json'), 'utf8'));

// --- validate the content so a bad edit fails the build, not the visitor ---
const max = Q.questions.reduce((a, q) => a + Math.max(...q.options.map((o) => o.human)), 0);
const seen = new Set();
for (const b of Q.bands) for (let i = b.min; i <= b.max; i++) { if (seen.has(i)) throw new Error(`challenge: score ${i} in two bands`); seen.add(i); }
for (let i = 0; i <= max; i++) if (!seen.has(i)) throw new Error(`challenge: score ${i} not in any band`);
for (const k of ['en', 'uk']) for (const q of Q.questions) for (const o of q.options) if (!o.label[k] || !o.signal[k]) throw new Error(`challenge: missing ${k} text in ${q.id}/${o.id}`);

const UI = {
  en: {
    lang: 'en', hub: 'Managerial DNA', pre: '', home: '/', other: '/uk/challenge/', otherLabel: 'UA', otherHl: 'uk', otherTitle: 'Читати українською', name: 'Mykola Kalakutskyi',
    cv: 'CV', cvPath: '/cv/', blog: 'Blog', blogPath: '/blog/', privacy: 'Privacy', privacyPath: '/privacy/', terms: 'Terms', termsPath: '/terms/', footOther: 'Українською',
    title: 'Managerial DNA: management tools by Mykola Kalakutskyi',
    desc: 'Managerial DNA tools: Express (10 questions, management archetypes and domains), Optimal (24 real-life decision scenarios across 18 management domains), Standard, Deep, Single-domain and Custom formats, and 17 management archetypes.',
    hubLead: 'Tools that find real evidence of your strengths.',
    dnaTitle: 'Managerial DNA (Express, Optimal, Standard, Deep & Custom)', dnaText: 'Everyone manages something in life. Built on 18 management domains, 12 cross-cutting capabilities (36 facets) and 900 competencies. Start Express (10 questions) with no account, or sign in for Optimal (24 questions), Standard (90 questions), Deep (180 questions), and Custom (1–18 domains).', dnaCta: 'Discover my DNA', dnaNote: 'Express needs no account. Optimal, Standard, Deep, and Custom are saved in your account.',
    quizH: 'Can AI solve your problem?',
    progress: 'Question {n} of {t}', back: 'Back', why: 'Why this verdict', steps: 'Next steps', promptTitle: 'Prompt for your chatbot', promptHint: 'Copy it into the AI tool you use. Add one or two lines about your situation.',
    copy: 'Copy prompt', copied: 'Copied', shareCopy: 'Copy result text', again: 'Take the quiz again', intro: 'Book a free intro call', tried: 'Tried it and still stuck?', triedLink: 'Book a free intro call',
    noscript: 'This quiz needs JavaScript. You can still book a free intro call or read the blog.', tryAi: 'Prefer to try AI first? Open the prompt',
    send: 'Send my result to Mykola', sendHint: 'Opens the request form with your result filled in. Nothing is sent until you press Send there.',
    follow: 'Not ready for a call? I share short management notes in my Telegram channel.', followLink: 'Outstanding PM on Telegram',
    prefill: 'My AI quiz result: {verdict}.\nWhat pointed that way: {signals}.\nWhat I need help with: ', reqPath: '/request/',
  },
  uk: {
    lang: 'uk', hub: 'Менеджерська ДНК', pre: '/uk', home: '/uk/', other: '/challenge/', otherLabel: 'EN', otherHl: 'en', otherTitle: 'Read in English', name: 'Микола Калакуцький',
    cv: 'Резюме', cvPath: '/uk/cv/', blog: 'Блог', blogPath: '/uk/blog/', privacy: 'Конфіденційність', privacyPath: '/uk/privacy/', terms: 'Умови', termsPath: '/uk/terms/', footOther: 'English',
    title: 'Менеджерська ДНК: інструменти для менеджерів від Миколи Калакуцького',
    desc: 'Інструменти «Менеджерська ДНК»: Експрес (10 запитань, управлінські архетипи й сфери), Оптимальний (24 життєві сценарії рішень у 18 доменах менеджменту), формати Стандарт, Глибокий і Кастомний та 17 управлінських архетипів.',
    hubLead: 'Інструменти, що знаходять реальні докази ваших сильних сторін.',
    dnaTitle: 'Менеджерська ДНК (Експрес, Оптимальний, Стандарт, Глибокий і Кастомний)', dnaText: 'Кожен чимось управляє у своєму житті. У базі 18 управлінських доменів, 12 наскрізних навичок (36 граней) і 900 компетенцій. Почніть Експрес (10 запитань) без акаунту або увійдіть для Оптимального (24 запитання), Стандарту (90 запитань), Глибокого аналізу (180 запитань) і Кастомного режиму (1–18 доменів).', dnaCta: 'Дізнатися свою ДНК', dnaNote: 'Експрес доступний без акаунту. Оптимальний, Стандарт, Глибокий і Кастомний зберігаються у вашому акаунті.',
    quizH: 'Чи вирішить ШІ вашу проблему?',
    progress: 'Запитання {n} з {t}', back: 'Назад', why: 'Чому такий висновок', steps: 'Наступні кроки', promptTitle: 'Промпт для вашого чатбота', promptHint: 'Скопіюйте його в ШІ-інструмент, яким користуєтеся. Додайте один-два рядки про свою ситуацію.',
    copy: 'Копіювати промпт', copied: 'Скопійовано', shareCopy: 'Копіювати текст результату', again: 'Пройти тест ще раз', intro: 'Записатися на безкоштовне знайомство', tried: 'Спробували, а проблема лишилась?', triedLink: 'Запишіться на безкоштовне знайомство',
    noscript: 'Для тесту потрібен JavaScript. Ви все одно можете записатися на безкоштовне знайомство або почитати блог.', tryAi: 'Хочете спершу спробувати ШІ? Відкрити промпт',
    send: 'Надіслати результат Миколі', sendHint: 'Відкриє форму запиту з вашим результатом. Нічого не надсилається, доки ви самі не натиснете «Надіслати» у формі.',
    follow: 'Ще не час для розмови? Короткі нотатки про менеджмент я публікую в Telegram-каналі.', followLink: 'Outstanding PM у Telegram',
    prefill: 'Мій результат у тесті про ШІ: {verdict}.\nНа що це вказує: {signals}.\nЗ чим мені потрібна допомога: ', reqPath: '/uk/request/',
  },
};

function page(k) {
  const u = UI[k];
  const pick = (o) => o[k];
  const cfg = {
    ui: { progress: u.progress, back: u.back, why: u.why, steps: u.steps, promptTitle: u.promptTitle, promptHint: u.promptHint, copy: u.copy, copied: u.copied, shareCopy: u.shareCopy, again: u.again, intro: u.intro, tried: u.tried, triedLink: u.triedLink, tryAi: u.tryAi, send: u.send, sendHint: u.sendHint, follow: u.follow, followLink: u.followLink, prefill: u.prefill },
    reqUrl: u.reqPath, channel: CHANNEL,
    url: `${SITE}${u.pre}/challenge/`,
    questions: Q.questions.map((q) => ({ id: q.id, text: pick(q.text), options: q.options.map((o) => ({ id: o.id, label: pick(o.label), human: o.human, signal: pick(o.signal) })) })),
    bands: Q.bands.map((b) => ({ id: b.id, min: b.min, max: b.max, title: pick(b.title), analysis: pick(b.analysis), steps: b.steps[k], cta: b.cta, introUrl: introLink('challenge-' + b.id) })),
    overrides: Q.overrides.map((o) => ({ if: o.if, minBand: o.minBand })),
    aiPrompt: Q.aiPrompt[k], share: Q.share[k],
  };
  const ld = { '@context': 'https://schema.org', '@type': 'WebApplication', name: u.hub, url: cfg.url, description: u.desc, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', inLanguage: k, isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, author: { '@type': 'Person', name: u.name, url: `${SITE}${u.home}` } };
  const intro = Q.intro[k];
  return `<!doctype html>
<html lang="${k}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(u.title)}</title>
  <meta name="description" content="${esc(u.desc)}">
  <link rel="canonical" href="${cfg.url}">
  <link rel="alternate" hreflang="en" href="${SITE}/challenge/">
  <link rel="alternate" hreflang="uk" href="${SITE}/uk/challenge/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/challenge/">
  <meta property="og:title" content="${esc(u.title)}">
  <meta property="og:description" content="${esc(u.desc)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${cfg.url}">
  <meta property="og:image" content="${SITE}${ogPath(cfg.url.replace(SITE, ''))}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/style.css">
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
  ${siteHeader(k, { current: 'challenge', otherPath: u.other })}
  <main class="wrap hub">
    <h1>${u.hub}</h1>
    <p class="lead">${esc(u.hubLead)}</p>
    <section class="tool-card" aria-labelledby="dna-h">
      <h2 id="dna-h">${esc(u.dnaTitle)}</h2>
      <p>${esc(u.dnaText)}</p>
      <p><a class="btn" href="${u.pre}/challenge/express/">${esc(u.dnaCta)}</a></p>
      <p class="note anon-only">${esc(u.dnaNote)}</p>
      <p class="note"><a href="${u.pre}/archetypes/" data-ev="archetype_hub">${k === 'uk' ? '17 управлінських архетипів: як кожен працює в нормальному стані та під час кризи' : '17 management archetypes: how each one works in normal work and during a crisis'} →</a></p>
      <p class="note"><a href="${u.pre}/domains/">${k === 'uk' ? '18 доменів управління: карта 900 компетенцій' : '18 management domains: a map of 900 competencies'} →</a></p>
      <p class="note"><a href="${u.pre}/roles/">${k === 'uk' ? 'Управлінські ролі: 6 ключових доменів і рівні кожної' : 'Management roles: 6 core domains and the levels of each'} →</a></p>
    </section>
  </main>
  <footer class="site"><div class="wrap">© <span id="y">2026</span> ${esc(u.name)} · <a href="${u.cvPath}">${u.cv}</a> · <a href="${u.blogPath}">${u.blog}</a> · <a href="${u.other}" hreflang="${u.otherHl}" lang="${u.otherHl}">${u.footOther}</a> · <a href="${u.privacyPath}">${u.privacy}</a> · <a href="${u.termsPath}">${u.terms}</a></div></footer>
  <script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

// ---------------------------------------------------------------- Managerial DNA (Express) UI
// The page is a shell; public/assets/express.js talks to /api/challenge/express/* (private Worker, owner session).
// Nothing private is in this HTML: strings and domain names only. Not indexed, not in the sitemap.
// the Ukrainian domain names live with the public result page strings (one source for the build and the page)
import { DOMAINS_UK } from '../functions/_lib/result-l10n.js';
const X = JSON.parse(readFileSync(join(ROOT, 'content', 'express.json'), 'utf8'));

// Asset version for the Express page: a content hash, so a deploy reaches the browser at once despite the asset cache.
const ASSET_V = createHash('sha256').update(readFileSync(join(ROOT, 'public', 'assets', 'express.js'))).update(readFileSync(join(ROOT, 'public', 'assets', 'style.css'))).digest('hex').slice(0, 10);
function expressPage(k) {
  const u = UI[k];
  const t = X[k];
  const cfg = { lang: k, api: '/api/challenge/express', home: u.home, consultPage: `${u.pre}/consult/management-dna/`, other: k === 'uk' ? '/challenge/express/' : '/uk/challenge/express/', hub: `${u.pre}/challenge/`, privacy: `${u.privacyPath}#express`, t, domainsUk: DOMAINS_UK };
  const xUrl = `${SITE}${u.pre}/challenge/express/`;
  const ld = [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: t.pageTitle, url: xUrl, description: t.pageDesc, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', inLanguage: k, isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, author: { '@type': 'Person', name: u.name, url: `${SITE}${u.home}` } },
  { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[u.name, `${SITE}${u.home}`], [u.hub, `${SITE}${u.pre}/challenge/`], [t.pageTitle, xUrl]]
    .map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }];
  return `<!doctype html>
<html lang="${k}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(t.pageTitle)}</title>
  <meta name="description" content="${esc(t.pageDesc)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${SITE}${u.pre}/challenge/express/">
  <link rel="alternate" hreflang="en" href="${SITE}/challenge/express/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/challenge/express/">
  <link rel="alternate" hreflang="uk" href="${SITE}/uk/challenge/express/">
  <meta property="og:title" content="${esc(t.pageTitle)}">
  <meta property="og:description" content="${esc(t.pageDesc)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE}${u.pre}/challenge/express/">
  <meta property="og:image" content="${SITE}${ogPath(`${u.pre}/challenge/`)}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/style.css?v=${ASSET_V}">
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
  ${siteHeader(k, { current: 'challenge', otherPath: cfg.other, otherId: 'mx-lang' })}
  <main class="wrap mx">
    <p class="note"><a href="${u.pre}/challenge/">${u.hub}</a></p>
    <h1 id="mx-title" tabindex="-1">${esc(t.heroTitle)}</h1>
    <p class="lead mx-intro"><span class="mx-lead-more">${esc(t.heroLeadMore)} </span>${esc(t.heroLead)}<span class="mx-lead-more"> ${esc(t.heroLeadEnd)}</span></p>
    <section class="mx-intro mx-teaser" id="mx-formats" aria-label="${esc(t.teaserH)}">
      <ul>${t.teaser.map(([n, tag, x], i) => `<li data-mode="${['express', 'optimal', 'standard', 'single', 'custom'][i]}">${i === 1 ? `<p class="mx-fmt-rec">${esc(t.fmtRec)}</p>` : ''}<div class="mx-line"><h2>${esc(n)}</h2><p class="mx-fmt-tag ${i ? 'is-signin' : 'is-on'}">${esc(tag)}</p></div><p class="note">${esc(x)}</p><p class="mx-fmt-go">${i ? '' : `<a class="btn" href="#start">${esc(t.fmtStart)}</a>`}</p></li>`).join('')}</ul>
    </section>
    <div id="mx" aria-live="polite"><p class="note">${esc(t.loading)}</p></div>
    <noscript><p class="note">${esc(t.noscript)}</p></noscript>
    <div id="mx-more" class="mx-intro"></div>
  </main>
  <footer class="site"><div class="wrap">© <span id="y">2026</span> ${esc(u.name)} · <a href="${u.pre}/challenge/">${u.hub}</a> · <a href="${u.privacyPath}">${u.privacy}</a> · <a href="${u.termsPath}">${u.terms}</a></div></footer>
  <script type="application/json" id="mx-cfg">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>
  <script src="/assets/site.js" defer></script>
  <script src="/assets/express.js?v=${ASSET_V}" defer></script>
</body>
</html>
`;
}

// Public final result page (/r/<code>, M3-M5): this template is filled by functions/r/[[path]].js from the Worker's public
// snapshot. English only (the Express tool is English-only). Not indexed; the placeholders are {{...}}.
function resultTemplate(k = 'en') {   // M5.3: one template per language (/r/<code> and /uk/r/<code>)
  const u = UI[k];
  return `<!doctype html>
<html lang="${k}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{TITLE}}</title>
  <meta name="description" content="{{DESC}}">
  <meta name="robots" content="{{ROBOTS}}">
  <link rel="canonical" href="{{URL}}">
  <meta property="og:title" content="{{TITLE}}">
  <meta property="og:description" content="{{DESC}}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="{{URL}}">
  <meta property="og:image" content="{{OG_IMAGE}}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/style.css?v=${ASSET_V}">
</head>
<body class="r-page">
  ${siteHeader(k, { current: 'challenge', otherHtml: '{{SWITCH}}' })}
  <main class="wrap">
{{MAIN}}
  </main>
  <footer class="site"><div class="wrap">© <span id="y">2026</span> ${esc(u.name)} · <a href="${u.pre}/challenge/">${u.hub}</a> · <a href="${u.privacyPath}#express">${u.privacy}</a> · <a href="${u.termsPath}">${u.terms}</a></div></footer>
  <script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

// M6 variant B: a page for people who finished a Managerial DNA assessment (linked only from the private report).
// Offers the free intro call, like variant A (the home page's consultation section). Not indexed.
const CONSULT = {
  en: {
    title: 'Managerial DNA: turn your result into a plan',
    desc: 'You have your Managerial DNA result. Book a free 20-minute intro call with Mykola Kalakutskyi and turn one finding into a practical next step.',
    h1: 'You have seen your Managerial DNA. Now turn it into a plan.',
    lead: 'A report shows where you stand. It does not tell you what to do on Monday. That is what the call is for.',
    coverH: 'What we cover in 20 minutes',
    cover: ['Your strongest instinct, and how to use it on purpose.', 'The one thing to try from your report, on a real case from your work.', 'A practical next step you can start this week.'],
    privacy: 'The call is free and online. Your report stays private: I see only what you choose to show me.',
    cta: 'Book a free intro call',
    more: 'Need a full hour on a concrete problem?', moreLink: 'See the one-hour consultation',
    back: 'Back to Managerial DNA',
  },
  uk: {
    title: 'Менеджерська ДНК: перетворіть результат на план',
    desc: 'У вас є результат Менеджерської ДНК. Запишіться на безкоштовну 20-хвилинну розмову з Миколою Калакуцьким і перетворіть один висновок на практичний наступний крок.',
    h1: 'Ви побачили свою Менеджерську ДНК. Тепер перетворімо її на план.',
    lead: 'Звіт показує, де ви зараз. Він не каже, що робити в понеділок. Для цього й потрібна розмова.',
    coverH: 'Що встигнемо за 20 хвилин',
    cover: ['Ваш найсильніший інстинкт і як застосовувати його свідомо.', 'Одне, що варто спробувати зі звіту, на реальному кейсі з вашої роботи.', 'Практичний наступний крок, який можна почати цього тижня.'],
    privacy: 'Розмова безкоштовна й онлайн. Ваш звіт лишається приватним: я бачу лише те, що ви самі покажете.',
    cta: 'Записатися на безкоштовну розмову',
    more: 'Потрібна ціла година на конкретну проблему?', moreLink: 'Дивіться годинну консультацію',
    back: 'Назад до Менеджерської ДНК',
  },
};
// The service ladder under the free call (Anty Entry 87, owner approved 16 Dec 2026): content/mdna-packages.json
const PK = JSON.parse(readFileSync(join(ROOT, 'content', 'mdna-packages.json'), 'utf8'));
function ladder(k, pre) {
  const p = PK[k];
  return `    <h2 style="margin-top:36px">${esc(p.h)}</h2>
    <p>${esc(p.text)}</p>
    <div class="pk-grid">
${p.items.map((x) => `      <section class="pk"><h3>${esc(x.name)}</h3><p class="pk-price">${esc(x.price)}${x.per ? ` <span class="pk-per">${esc(x.per)}</span>` : ''}</p><p class="note">${esc(x.meta)}</p><ul class="tick">${x.points.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><p class="pk-go"><a class="btn ghost" href="${pre}/request/?pkg=${x.id}" data-ev="cta_click">${esc(p.choose)}</a></p></section>`).join('\n')}
    </div>
`;
}
function consultPage(k) {
  const u = UI[k], c = CONSULT[k];
  return `<!doctype html>
<html lang="${k}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(c.title)}</title>
  <meta name="description" content="${esc(c.desc)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${SITE}${u.pre}/consult/management-dna/">
  <link rel="alternate" hreflang="en" href="${SITE}/consult/management-dna/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/consult/management-dna/">
  <link rel="alternate" hreflang="uk" href="${SITE}/uk/consult/management-dna/">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/style.css?v=${ASSET_V}">
</head>
<body>
  ${siteHeader(k, { current: 'challenge', otherPath: k === 'uk' ? '/consult/management-dna/' : '/uk/consult/management-dna/' })}
  <main class="wrap">
    <h1 style="font-size:2rem">${esc(c.h1)}</h1>
    <p class="lead">${esc(c.lead)}</p>
    <div class="panel"><h2 class="sub" style="font-size:1.1rem">${esc(c.coverH)}</h2><ul class="tick">${c.cover.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <p style="margin-top:22px"><a class="btn" href="${introLink('mdna-report-b-' + k)}" target="_blank" rel="noopener noreferrer" data-ev="intro_click">${esc(c.cta)}</a></p>
    <p class="note">${esc(c.privacy)}</p>
${ladder(k, u.pre)}    <p class="note">${esc(c.more)} <a href="${u.home}#consult">${esc(c.moreLink)}</a></p>
    <p class="note"><a href="${u.pre}/challenge/express/">${esc(c.back)}</a></p>
  </main>
  <footer class="site"><div class="wrap">© <span id="y">2026</span> ${esc(u.name)} · <a href="${u.pre}/challenge/">${u.hub}</a> · <a href="${u.privacyPath}">${u.privacy}</a> · <a href="${u.termsPath}">${u.terms}</a></div></footer>
  <script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

// `--express` writes only the two Express pages (npm run build:express): safe for Express-only changes, because the hub
// pages are finished later in the full build (finalize-uk, finalize-html) and must not be rewritten on their own.
const expressOnly = process.argv.includes('--express');
for (const k of ['en', 'uk']) {
  const d = join(ROOT, 'public', k === 'uk' ? 'uk' : '', 'challenge');
  mkdirSync(join(d, 'express'), { recursive: true });
  if (!expressOnly) writeFileSync(join(d, 'index.html'), page(k));
  writeFileSync(join(d, 'express', 'index.html'), expressPage(k));
}
writeFileSync(join(ROOT, 'public', 'challenge', 'express', 'result-template.html'), resultTemplate('en'));
mkdirSync(join(ROOT, 'public', 'uk', 'challenge', 'express'), { recursive: true });
writeFileSync(join(ROOT, 'public', 'uk', 'challenge', 'express', 'result-template.html'), resultTemplate('uk'));
for (const k of ['en', 'uk']) {   // M6 variant B page
  const d = join(ROOT, 'public', k === 'uk' ? 'uk' : '', 'consult', 'management-dna');
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'index.html'), consultPage(k));
}
console.log(expressOnly ? `challenge: Managerial DNA (Express) pages only, en + uk written (assets v=${ASSET_V})`
  : 'challenge: hub + Managerial DNA (Express) pages, en + uk written');
