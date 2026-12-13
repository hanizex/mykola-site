// Last build step for every page (after all generators): the same modern <head> and skip link everywhere,
// so the ten page generators do not each need to carry them. Safe to run twice (each insert checks first).
//   - <meta name="color-scheme" content="dark">, theme-color for the browser bar, text-scale (OS font size on phones)
//   - Speculation Rules: prefetch same-site pages when a link is hovered or pressed (not /api/, not prerender:
//     a prerendered page would count a page view that never happened)
//   - a "skip to content" link before the header and id="main" on <main>
//   - link previews (LinkedIn, Telegram, Facebook, X, Slack, WhatsApp): full Open Graph + Twitter tags on every page;
//     pages without their own card get the home card of their language
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const META = '<meta name="color-scheme" content="dark light">\n  <meta name="theme-color" content="#05080F">\n  <meta name="text-scale" content="scale">';
const THEME_BOOT = "<script>try{var t=localStorage.getItem('mk-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}</script>";
const RULES = '<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/api/*"}}]},"eagerness":"moderate"}]}</script>';
const SKIP = { uk: 'Перейти до змісту', en: 'Skip to content' };
const SITE = 'https://mykola.pp.ua';
const NAME = { uk: 'Микола Калакуцький', en: 'Mykola Kalakutskyi' };
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const unattr = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const metaVal = (html, key) => { const m = html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`, 'i')); return m ? unattr(m[1]) : ''; };

function previewTags(html, rel, lang) {
  const add = [];
  const title = metaVal(html, 'og:title') || unattr((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || NAME[lang]);
  const desc = metaVal(html, 'og:description') || metaVal(html, 'description') || title;
  if (!metaVal(html, 'og:title')) {
    const path = '/' + rel.replace(/index\.html$/, '').replace(/\\/g, '/');
    add.push(`<meta property="og:title" content="${attr(title)}">`, `<meta property="og:description" content="${attr(desc)}">`, '<meta property="og:type" content="website">',
      `<meta property="og:url" content="${SITE}${path}">`, `<meta property="og:locale" content="${lang === 'uk' ? 'uk_UA' : 'en_US'}">`,
      `<meta property="og:image" content="${SITE}/assets/og/${lang === 'uk' ? 'uk' : 'home'}.png">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">');
  }
  const img = metaVal(html, 'og:image') || `${SITE}/assets/og/${lang === 'uk' ? 'uk' : 'home'}.png`;
  if (!metaVal(html, 'og:site_name')) add.push(`<meta property="og:site_name" content="${NAME[lang]}">`);
  if (!metaVal(html, 'og:image:alt')) add.push(`<meta property="og:image:alt" content="${attr(title)}">`);
  if (!metaVal(html, 'og:image:type') && /\.png$/i.test(img)) add.push('<meta property="og:image:type" content="image/png">');
  if (!metaVal(html, 'twitter:card')) add.push('<meta name="twitter:card" content="summary_large_image">');
  if (!metaVal(html, 'twitter:title')) add.push(`<meta name="twitter:title" content="${attr(title)}">`);
  if (!metaVal(html, 'twitter:description')) add.push(`<meta name="twitter:description" content="${attr(desc)}">`);
  if (!metaVal(html, 'twitter:image')) add.push(`<meta name="twitter:image" content="${img}">`);
  return add;
}

function* walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* walk(p); else if (n.endsWith('.html')) yield p;
  }
}

const hashOf = (f) => createHash('sha256').update(readFileSync(join(PUBLIC, 'assets', f))).digest('hex').slice(0, 10);
const SITE_JS_V = hashOf('site.js'), STYLE_V = hashOf('style.css'), ACCOUNT_JS_V = hashOf('account.js');
// which section stylesheet a page needs: the class prefixes the rules of that file are written for (see the file headers)
const SECTION_CSS = {
  dna: /(?<![\w-])(?:mx|acc|dna)-[a-z0-9]|class="(?:[^"]*\s)?mx[\s"]/,
  tools: /(?<![\w-])(?:jg|jse|seq|hp|m)-[a-z0-9]/,
  blog: /(?<![\w-])(?:dg-|vx-|pcard|author-box)/,
};
let changed = 0;
for (const f of walk(PUBLIC)) {
  const html = readFileSync(f, 'utf8');
  if (!/<head[\s>]/i.test(html)) continue; // fragments and verification files
  let out = html;
  if (!out.includes('name="color-scheme"')) out = out.replace(/(<meta name="viewport"[^>]*>)/i, (m, v) => `${v}\n  ${META}`);
  else out = out.replace(/<meta name="color-scheme" content="dark">/i, '<meta name="color-scheme" content="dark light">').replace(/<meta name="theme-color" content="#0a0d12">/i, '<meta name="theme-color" content="#05080F">');
  if (!out.includes("localStorage.getItem('mk-theme')")) out = out.replace(/(<meta name="text-scale"[^>]*>)/i, (m, v) => `${v}\n  ${THEME_BOOT}`);
  const lang0 = /<html[^>]*lang="uk"/i.test(out) ? 'uk' : 'en';
  if (!f.endsWith('404.html')) { const tags = previewTags(out, relative(PUBLIC, f), lang0); if (tags.length) out = out.replace(/<\/head>/i, () => `  ${tags.join('\n  ')}\n</head>`); }
  if (!out.includes('type="speculationrules"')) out = out.replace(/<\/head>/i, () => `  ${RULES}\n</head>`);
  if (/<main[\s>]/i.test(out) && !out.includes('class="skip"')) {
    const lang = /<html[^>]*lang="uk"/i.test(out) ? 'uk' : 'en';
    out = out.replace(/<main(?![^>]*\bid=)([\s>])/i, '<main id="main"$1');
    const id = (out.match(/<main[^>]*\bid="([^"]+)"/i) || [])[1] || 'main';
    out = out.replace(/(<body[^>]*>)/i, (m, b) => `${b}\n  <a class="skip" href="#${id}">${SKIP[lang]}</a>`);
  }
  // Section stylesheets (owner, 9 Dec 2026): style.css is common to every page; dna.css, tools.css and blog.css hold the
  // rules of one section each and load right after it, only on pages whose HTML or local scripts use that section's classes
  out = out.replace(/\n?[ \t]*<link rel="stylesheet" href="\/assets\/(?:dna|tools|blog)\.css[^"]*">/g, '');
  const used = out + [...out.matchAll(/src="\/assets\/([^"?]+\.js)/g)].map((m) => (existsSync(join(PUBLIC, 'assets', m[1])) ? readFileSync(join(PUBLIC, 'assets', m[1]), 'utf8') : '')).join('\n');
  const sections = Object.entries(SECTION_CSS).filter(([, re]) => re.test(used)).map(([name]) => name);
  if (sections.length) out = out.replace(/(<link[^>]+href="\/assets\/style\.css[^"]*"[^>]*>)/, (m) => m + sections.map((n) => `\n  <link rel="stylesheet" href="/assets/${n}.css">`).join(''));
  out = out.replace(/\/assets\/site\.js(\?v=[0-9a-f]+)?"/g, `/assets/site.js?v=${SITE_JS_V}"`).replace(/\/assets\/style\.css(\?v=[0-9a-f]+)?"/g, `/assets/style.css?v=${STYLE_V}"`).replace(/\/assets\/account\.js(\?v=[0-9a-f]+)?"/g, `/assets/account.js?v=${ACCOUNT_JS_V}"`);
  // every other local script or stylesheet without a version gets its content hash, so a long browser cache is safe
  // for all versioned asset URLs (Cloudflare cache rule: /assets/* with ?v= -> one year; 9 Dec 2026)
  out = out.replace(/((?:src|href)="\/assets\/)([^"?]+\.(?:js|css))"/g, (m, pre, f) => existsSync(join(PUBLIC, 'assets', f)) ? `${pre}${f}?v=${hashOf(f)}"` : m);
  if (out !== html) { writeFileSync(f, out); changed++; }
}
console.log(`finalize-html: ${changed} pages updated`);

// Content-Security-Policy (owner, 4 Dec 2026), written into public/_headers (the /* rules) on every build.
//   - the full policy is enforced (owner, 9 Dec 2026: keep Google Analytics, collect logs, report daily).
//     Inline scripts are allowed by their SHA-256 hash, collected here from the built pages, so each build stays exact.
//   - every blocked load is posted to /api/csp-report and counted in D1 csp_reports; the daily security report reads it.
//     Only report-uri: with report-to present Chrome ignores report-uri and batches reports for up to a minute
//     (none arrived in the local test), while report-uri is sent at once by every current browser.
const inline = new Set();
for (const f of walk(PUBLIC)) {
  for (const m of readFileSync(f, 'utf8').matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1] || '', type = (attrs.match(/\btype="([^"]*)"/i) || [])[1] || '';
    if (/\bsrc=/i.test(attrs) || !m[2].trim()) continue;
    if (type && !/^(text\/javascript|module|speculationrules)$/i.test(type)) continue;   // data blocks (ld+json, config JSON)
    inline.add(`'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`);
  }
}
// Google Analytics 4, plus Google Signals hosts (doubleclick, google.com, google.com.ua) in case signals are on
const GA = 'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com';
const GA_SIGNALS = 'https://*.g.doubleclick.net https://*.google.com https://*.google.com.ua';
const SAFE = "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";
const REPORT = 'report-uri /api/csp-report';
// Cloudflare Turnstile (capacity plan 0.5, 12 Dec 2026): its script and its challenge frame
const TS = 'https://challenges.cloudflare.com';
// Google profile photos on the account page (owner, 13 Dec 2026: the avatar was blocked by CSP)
const AVATARS = 'https://*.googleusercontent.com';
const FULL = ["default-src 'self'", `script-src 'self' 'inline-speculation-rules' https://www.googletagmanager.com https://static.cloudflareinsights.com ${TS} ${[...inline].sort().join(' ')}`,
  "style-src 'self' 'unsafe-inline'", `img-src 'self' data: blob: ${GA} ${GA_SIGNALS} ${AVATARS}`, `connect-src 'self' ${GA} ${GA_SIGNALS} https://cloudflareinsights.com`,
  "font-src 'self'", `frame-src ${TS}`, "worker-src 'self'", "manifest-src 'self'", SAFE, 'upgrade-insecure-requests', REPORT].join('; ');
const HEADERS = join(PUBLIC, '_headers');
const hdr = readFileSync(HEADERS, 'utf8');
const block = `  Content-Security-Policy: ${FULL}\n`;
// the CSP lines are replaced in place (no comments inside a header block); first build: added after the /* rules
const bare = hdr.replace(/^  (Content-Security-Policy(-Report-Only)?|Reporting-Endpoints): .*\n/gm, '');
const nextHdr = bare.replace(/(\/\*\n(?:  .*\n)*)/, (m) => m + block);
if (nextHdr !== hdr) writeFileSync(HEADERS, nextHdr);
console.log(`finalize-html: CSP with ${inline.size} inline script hashes`);
