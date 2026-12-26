// Makes the 1200x630 social preview cards (public/assets/og/*.png) with headless Chrome.
// One card per page: titles and descriptions are read from the built HTML, so run it after `npm run build`.
//   npm run build && npm run og      (only some cards: node scripts/make-og.mjs --only archetypes)
// Commit the PNGs; re-run only when titles or descriptions change.
import http from 'node:http';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ogPath } from './config.mjs';

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) throw new Error('Google Chrome not found at ' + CHROME);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const TOKENS = JSON.parse(readFileSync(join(PUB, 'assets', 'tokens.json'), 'utf8'));
const D = TOKENS.light;   // a link has one preview for everyone and the network does not tell the reader's theme: light (owner, 26 Dec 2026)

const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const meta = (html, prop) => { const m = html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`)); return m ? unesc(m[1]) : ''; };
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

// Hand-written cards for the main pages; blog posts use their own title and description.
const FIXED = {
  '/': { kicker: 'Mykola Kalakutskyi', title: 'I help where your AI fails', sub: 'IT project and delivery manager, consultant, mentor. 400+ sessions. Free intro call.' },
  '/uk/': { kicker: 'Микола Калакуцький', title: 'Я вирішую ті проблеми, які ШІ не може', sub: 'IT project і delivery менеджер, консультант, ментор. 400+ сесій. Безкоштовне знайомство.' },
  '/cv/': { kicker: 'CV · open to EU-remote roles', title: 'Mykola Kalakutskyi', sub: 'Project, Delivery & Program Manager. 12+ years in IT, 18 teams built from scratch.' },
  '/uk/cv/': { kicker: 'Резюме', title: 'Микола Калакуцький', sub: 'Project, Delivery & Program Manager. 12+ років в IT, 18 команд з нуля.' },
  '/challenge/': { kicker: 'Managerial DNA · free', title: 'Discover your Managerial DNA', sub: 'Real-life decision scenarios across 18 management domains. Plus 17 management archetypes.' },
  '/pm-interview-prep/': { kicker: 'PM interview prep', title: 'Find the weak spots before the interviewer does', sub: 'Mock interview, CV and story review, written next steps. One hour, EUR 50.' },
  '/uk/pm-interview-prep/': { kicker: 'Підготовка до співбесіди на PM', title: 'Знайдіть слабкі місця раніше, ніж інтерв\'юер', sub: 'Пробна співбесіда, розбір резюме й історії, письмові наступні кроки. Година, EUR 50.' },
  '/examples/': { kicker: 'Examples of feedback', title: 'Real feedback, in full', sub: 'Feedback after mock interviews and consultations, plus advice messages. Anonymised.' },
  '/uk/examples/': { kicker: 'Приклади відгуків', title: 'Реальні відгуки, повністю', sub: 'Відгуки після співбесід і консультацій та поради в чаті. Знеособлені.' },
  '/tools/': { kicker: 'Tools', title: 'Tools I built for my own work', sub: 'Job Search Engine and Managerial DNA. Free to try.' },
  '/uk/tools/': { kicker: 'Інструменти', title: 'Інструменти для власної роботи', sub: 'Job Search Engine і Менеджерська ДНК. Безкоштовно спробувати.' },
  '/tools/job-search-engine/': { kicker: 'Job Search Engine (JSE)', title: 'A job search run like a delivery project', sub: 'Daily collection, ad screening, a CV method with an ATS gate and a tracker. Live demo.' },
  '/uk/tools/job-search-engine/': { kicker: 'Job Search Engine (JSE)', title: 'Пошук роботи як проєкт доставки', sub: 'Щоденний збір, перевірка оголошень, метод резюме з ATS-бар\'єром і трекер. Живе демо.' },
  '/tools/job-search-engine/setup/': { kicker: 'JSE setup guide', title: 'From zero to your first screened job', sub: 'Fact Bank, Master CV, preferences, first run. Interactive screens and diagrams.' },
  '/uk/tools/job-search-engine/setup/': { kicker: 'Посібник JSE', title: 'Від нуля до першої перевіреної вакансії', sub: 'Fact Bank, базове резюме, вподобання, перший запуск. Інтерактивні екрани та схеми.' },
  '/tools/job-search-engine/hosted/': { kicker: 'JSE online tracker', title: 'Set up the online tracker', sub: 'Claude and ChatGPT by connector, Gemini and others by copy and paste. Free during the test.' },
  '/uk/tools/job-search-engine/hosted/': { kicker: 'Онлайн трекер JSE', title: 'Налаштування онлайн трекера', sub: 'Claude і ChatGPT через конектор, Gemini та інші копіюванням. Безкоштовно на час тесту.' },
  '/tools/job-search-engine/demo/': { kicker: 'JSE demo', title: 'Try the job tracker', sub: 'Invented data. Your changes stay in your browser.' },
  '/uk/tools/job-search-engine/demo/': { kicker: 'Демо JSE', title: 'Спробуйте трекер вакансій', sub: 'Вигадані дані. Ваші зміни лишаються у вашому браузері.' },
  '/uk/challenge/': { kicker: 'Менеджерська ДНК · безкоштовно', title: 'Відкрийте свою Менеджерську ДНК', sub: 'Життєві сценарії рішень у 18 доменах менеджменту. І 17 управлінських архетипів.' },
};

async function pages() {
  const list = [['/', 'index.html'], ['/uk/', 'uk/index.html'], ['/cv/', 'cv/index.html'], ['/uk/cv/', 'uk/cv/index.html'], ['/challenge/', 'challenge/index.html'], ['/uk/challenge/', 'uk/challenge/index.html'], ['/examples/', 'examples/index.html'], ['/uk/examples/', 'uk/examples/index.html'], ['/pm-interview-prep/', 'pm-interview-prep/index.html'], ['/uk/pm-interview-prep/', 'uk/pm-interview-prep/index.html'], ['/blog/', 'blog/index.html'], ['/uk/blog/', 'uk/blog/index.html'], ['/tools/', 'tools/index.html'], ['/uk/tools/', 'uk/tools/index.html'], ['/tools/job-search-engine/', 'tools/job-search-engine/index.html'], ['/uk/tools/job-search-engine/', 'uk/tools/job-search-engine/index.html'], ['/tools/job-search-engine/setup/', 'tools/job-search-engine/setup/index.html'], ['/uk/tools/job-search-engine/setup/', 'uk/tools/job-search-engine/setup/index.html'], ['/tools/job-search-engine/hosted/', 'tools/job-search-engine/hosted/index.html'], ['/uk/tools/job-search-engine/hosted/', 'uk/tools/job-search-engine/hosted/index.html'], ['/tools/job-search-engine/demo/', 'tools/job-search-engine/demo/index.html'], ['/uk/tools/job-search-engine/demo/', 'uk/tools/job-search-engine/demo/index.html']];
  for (const base of ['blog', 'uk/blog']) {
    for (const d of await readdir(join(PUB, base), { withFileTypes: true })) {
      if (d.isDirectory() && existsSync(join(PUB, base, d.name, 'index.html'))) list.push([`/${base}/${d.name}/`, `${base}/${d.name}/index.html`]);
    }
  }
  // Archetype pages (scripts/build-archetypes.mjs): the hub gets a standard card, each archetype its quote poster.
  const ARC = join(ROOT, 'content', 'archetypes');
  const arcs = existsSync(ARC) ? (await readdir(ARC)).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => JSON.parse(readFileSync(join(ARC, f), 'utf8')))
    .filter((a) => existsSync(join(PUB, 'assets', 'archetypes', `${a.slug}-dark.jpg`))) : []; // no portrait yet = no page yet
  const out = [];
  if (arcs.length) {
    out.push({ path: '/archetypes/', card: { kicker: 'Managerial DNA · archetypes', title: 'Managerial DNA archetypes', sub: 'How each archetype works in real tasks, behaves under pressure and handles a work dilemma.' } });
    out.push({ path: '/uk/archetypes/', card: { kicker: 'Менеджерська ДНК · архетипи', title: 'Архетипи Менеджерської ДНК', sub: 'Як кожен архетип працює в реальних задачах, діє під тиском і розв\'язує робочу дилему.' } });
    for (const a of arcs) for (const l of ['en', 'uk']) {
      out.push({ path: `${l === 'uk' ? '/uk' : ''}/archetypes/${a.slug}/`, card: { poster: true, img: `/assets/archetypes/${a.slug}-dark.jpg`, accent: a.accent.dark, quote: a.quote[l], name: a.name[l],
        pill: l === 'uk' ? 'МЕНЕДЖЕРСЬКА ДНК · АРХЕТИП' : 'MANAGERIAL DNA · ARCHETYPE', author: l === 'uk' ? 'Микола Калакуцький' : 'Mykola Kalakutskyi' } });
    }
  }
  // Domain pages (scripts/build-domains.mjs)
  const DOM = join(ROOT, 'content', 'domains');
  if (existsSync(DOM)) {
    out.push({ path: '/domains/', card: { kicker: 'Managerial DNA · domains', title: '18 domains of management', sub: 'A map of 900 competencies: what each domain covers and how managers grow in it.' } });
    out.push({ path: '/uk/domains/', card: { kicker: 'Менеджерська ДНК · домени', title: '18 доменів управління', sub: 'Карта 900 компетенцій: що входить у кожен домен і як зростає рівень керівника.' } });
    const map = JSON.parse(readFileSync(join(DOM, '_map.json'), 'utf8'));
    for (const f of (await readdir(DOM)).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
      const d = JSON.parse(readFileSync(join(DOM, f), 'utf8')), n = map[d.id].reduce((k, a) => k + a.items.length, 0);
      for (const l of ['en', 'uk']) out.push({ path: `${l === 'uk' ? '/uk' : ''}/domains/${d.slug}/`, card: { poster: true, img: `/assets/domains/${d.slug}-dark.webp`, accent: '#00D4FF', quote: d[l].name, name: l === 'uk' ? `Компетенцій: ${n}` : `${n} competencies`,
        pill: l === 'uk' ? 'МЕНЕДЖЕРСЬКА ДНК · ДОМЕН' : 'MANAGERIAL DNA · DOMAIN', author: l === 'uk' ? 'Микола Калакуцький' : 'Mykola Kalakutskyi' } });
    }
  }
  // Role pages (scripts/build-roles.mjs)
  const ROL = join(ROOT, 'content', 'roles');
  if (existsSync(ROL)) {
    out.push({ path: '/roles/', card: { kicker: 'Managerial DNA · roles', title: 'Management roles', sub: '6 core domains for each role, how the levels differ, and a test on real scenarios.' } });
    out.push({ path: '/uk/roles/', card: { kicker: 'Менеджерська ДНК · ролі', title: 'Управлінські ролі', sub: '6 ключових доменів кожної ролі, різниця між рівнями й тест на реальних кейсах.' } });
    for (const f of (await readdir(ROL)).filter((x) => x.endsWith('.json'))) {
      const r = JSON.parse(readFileSync(join(ROL, f), 'utf8'));
      for (const l of ['en', 'uk']) out.push({ path: `${l === 'uk' ? '/uk' : ''}/roles/${r.slug}/`, card: { poster: true, soft: true, shift: r.ogShift, img: `/assets/roles/${r.slug}-dark.webp`, accent: '#00D4FF', quote: r[l].name, name: l === 'uk' ? 'Компетенції за рівнями' : 'Competencies by level',
        pill: l === 'uk' ? 'МЕНЕДЖЕРСЬКА ДНК · РОЛЬ' : 'MANAGERIAL DNA · ROLE', author: l === 'uk' ? 'Микола Калакуцький' : 'Mykola Kalakutskyi' } });
    }
  }
  for (const [path, file] of list) {
    const html = await readFile(join(PUB, file), 'utf8');
    const uk = path.startsWith('/uk/');
    let card = FIXED[path];
    if (!card) {
      const title = meta(html, 'og:title').replace(/\s+[–-]\s+(Mykola Kalakutskyi|Микола Калакуцький)\s*$/, '');
      card = { kicker: (uk ? 'Блог · ' : 'Blog · ') + (uk ? 'Микола Калакуцький' : 'Mykola Kalakutskyi'), title: clip(title, 90), sub: clip(meta(html, 'og:description'), 150) };
    }
    out.push({ path, card });
  }
  return out;
}

const cardHtml = (c) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/assets/fonts/fonts.css"><style>
*{box-sizing:border-box;margin:0;border-radius:0}
body{width:1200px;height:630px;background:${D.bgCanvas};background-image:linear-gradient(to right,${D.borderHairline} 1px,transparent 1px),linear-gradient(to bottom,${D.borderHairline} 1px,transparent 1px);background-size:64px 64px;font-family:${TOKENS.meta.fonts.sans};color:${D.textPrimary};position:relative;overflow:hidden}
.frame{position:absolute;inset:24px;border:1px solid ${D.borderHairline};background:linear-gradient(135deg,rgba(255,255,255,.95) 0%,rgba(241,245,249,.95) 100%)}
.frame::before,.frame::after,.fc::before,.fc::after{content:"";position:absolute;width:18px;height:18px;border-color:${D.accentPrimary}}
.frame::before{top:-1px;left:-1px;border-top:3px solid ${D.accentPrimary};border-left:3px solid ${D.accentPrimary}}
.frame::after{top:-1px;right:-1px;border-top:3px solid ${D.accentPrimary};border-right:3px solid ${D.accentPrimary}}
.fc::before{bottom:-1px;left:-1px;border-bottom:3px solid ${D.accentPrimary};border-left:3px solid ${D.accentPrimary}}
.fc::after{bottom:-1px;right:-1px;border-bottom:3px solid ${D.accentPrimary};border-right:3px solid ${D.accentPrimary}}
.glow{position:absolute;right:-80px;top:-120px;width:540px;height:540px;background:radial-gradient(circle,${D.accentGlow} 0%,transparent 70%)}
.bar{position:absolute;left:72px;top:68px;width:72px;height:4px;background:${D.accentPrimary}}
.txt{position:absolute;left:72px;top:96px;width:700px}
.k{font-family:${TOKENS.meta.fonts.mono};font-size:21px;letter-spacing:.08em;text-transform:uppercase;color:${D.accentPrimary};font-weight:700}
h1{font-family:${TOKENS.meta.fonts.display};font-size:${c.title.length > 48 ? 50 : 60}px;line-height:1.1;margin-top:20px;letter-spacing:-.02em;font-weight:700;color:${D.textPrimary}}
p{font-size:26px;line-height:1.38;color:${D.textSecondary};margin-top:22px}
.ph{position:absolute;right:72px;top:148px;width:316px;height:316px;border:2px solid ${D.accentPrimary};box-shadow:0 0 36px ${D.accentGlow};background:url(/assets/mykola-hero-light-512.jpg) center 25%/cover}
.u{position:absolute;left:72px;bottom:52px;font-family:${TOKENS.meta.fonts.mono};font-size:20px;letter-spacing:.08em;color:${D.textMuted};text-transform:uppercase}
.u b{color:${D.accentPrimary}}
</style></head><body><div class="frame"><span class="fc"></span></div><div class="glow"></div><div class="bar"></div>
<div class="txt"><div class="k">${esc(c.kicker)}</div><h1>${esc(c.title)}</h1><p>${esc(c.sub)}</p></div>
<div class="ph"></div><div class="u"><b>MYKOLA.PP.UA</b></div></body></html>`;

// Approved poster layout (Anty entry 71): portrait on the right, left 55% scrim, pill, quote, 64px accent bar + name, footer.
const posterHtml = (c) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/assets/fonts/fonts.css"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;background:#0a0d12 url(${c.img}) right ${-(c.shift || 0)}px center/cover no-repeat;font-family:${TOKENS.meta.fonts.sans};color:#f1f5f9}
.s{position:absolute;inset:0;background:linear-gradient(90deg,${c.soft ? 'rgba(10,13,18,.9) 0%,rgba(10,13,18,.55) 32%,rgba(10,13,18,0) 44%' : 'rgba(10,13,18,.97) 0%,rgba(10,13,18,.92) 40%,rgba(10,13,18,.4) 56%,rgba(10,13,18,0) 68%'})}
.t{position:absolute;left:64px;top:56px;bottom:52px;width:600px;display:flex;flex-direction:column;justify-content:center;gap:22px}
.p{align-self:flex-start;font-family:${TOKENS.meta.fonts.mono};font-size:17px;letter-spacing:.12em;font-weight:700;color:${c.accent};border:2px solid ${c.accent};padding:7px 14px}
q{quotes:none;font-family:${TOKENS.meta.fonts.display};font-weight:800;font-size:${c.quote && c.quote.length > 70 ? 38 : 48}px;line-height:1.18;letter-spacing:-.01em}
.b{width:64px;height:5px;background:${c.accent}}
h1{font-family:${TOKENS.meta.fonts.display};font-size:32px;color:${c.accent};font-weight:700}
.f{position:absolute;left:64px;bottom:40px;font-family:${TOKENS.meta.fonts.mono};font-size:17px;letter-spacing:.08em;text-transform:uppercase;color:#cbd5e1}
</style></head><body><div class="s"></div><div class="t"><span class="p">${esc(c.pill || '')}</span><q>${esc(c.quote || '')}</q><span class="b"></span><h1>${esc(c.name || '')}</h1></div>
<div class="f">${esc(c.author || '')} · mykola.pp.ua</div></body></html>`;

const onlyAt = process.argv.indexOf('--only');
const only = onlyAt > 0 ? process.argv[onlyAt + 1] : '';
const cards = (await pages()).filter((c) => !only || c.path.includes(only));
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__card') { res.writeHead(200, { 'content-type': TYPES['.html'] }); const c = JSON.parse(u.searchParams.get('c')); return res.end(c.poster ? posterHtml(c) : cardHtml(c)); }
  try { const buf = await readFile(join(PUB, decodeURIComponent(u.pathname))); res.writeHead(200, { 'content-type': TYPES[extname(u.pathname)] || 'application/octet-stream' }); res.end(buf); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
await mkdir(join(PUB, 'assets', 'og'), { recursive: true });
// four at a time, each with its own Chrome profile
await Promise.all(Array.from({ length: 4 }, async () => { const profile = mkdtempSync(join(tmpdir(), 'og-'));
for (let next; (next = cards.shift());) {
  const { path, card } = next;
  const file = join(PUB, ogPath(path));
  await run(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--window-size=1200,630', '--force-device-scale-factor=1', '--virtual-time-budget=3000', `--screenshot=${file}`, `http://127.0.0.1:${port}/__card?c=${encodeURIComponent(JSON.stringify(card))}`], { timeout: 60000 });
  console.log('og:', ogPath(path));
}
}));
server.close();
