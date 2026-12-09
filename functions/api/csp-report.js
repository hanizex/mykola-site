// POST /api/csp-report — Content-Security-Policy violation log (owner, 9 Dec 2026: collect logs, daily report).
// Browsers post here when the policy blocks something (report-uri: application/csp-report; report-to: application/reports+json).
// Stored as daily counters, one row per (day, directive, blocked origin, page path, source file): no IP, no user agent,
// no query strings, no script samples. Reports from browser extensions are dropped (they are not this site's code).
// Bounded: at most MAX_ROWS rows a day, rows older than KEEP_DAYS are pruned now and then.

const MAX_ROWS = 300;
const KEEP_DAYS = 30;
const OURS = (h) => h === 'mykola.pp.ua' || h === 'mykola.pages.dev' || h.endsWith('.mykola.pages.dev') || h === 'mykola-5ut.pages.dev' || h.endsWith('.mykola-5ut.pages.dev') || h === 'localhost' || h === '127.0.0.1';
const EXT = /^(chrome|moz|safari|safari-web|ms-browser)-extension:|^webkit-masked-url:|^about:/i;
const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

// a blocked resource is kept as a keyword ('inline', 'eval', 'data', ...) or as its origin, never the full URL
export function blockedOf(v) {
  const s = clip(v, 500).trim();
  if (!s) return 'unknown';
  if (/^(inline|eval|wasm-eval|trusted-types-policy|trusted-types-sink)$/i.test(s)) return s.toLowerCase();
  if (/^(data|blob|filesystem|mediastream):?$/i.test(s) || /^(data|blob|filesystem|mediastream):/i.test(s)) return s.split(':')[0].toLowerCase();
  try { return new URL(s).origin; } catch { return 'other'; }
}

const sourceOf = (v) => {
  const s = clip(v, 500);
  if (!s) return '';
  try { const u = new URL(s); return (u.origin + u.pathname).slice(0, 120); } catch { return ''; }
};

// one browser report (either format) -> a counter key, or null when it is not about this site
export function normalize(r) {
  if (!r || typeof r !== 'object') return null;
  const doc = r['document-uri'] ?? r.documentURL ?? '';
  let u;
  try { u = new URL(doc); } catch { return null; }
  if (!OURS(u.hostname.toLowerCase())) return null;
  const blockedRaw = r['blocked-uri'] ?? r.blockedURL ?? '';
  const sourceRaw = r['source-file'] ?? r.sourceFile ?? '';
  if (EXT.test(blockedRaw) || EXT.test(sourceRaw)) return null;
  const directive = clip(r['effective-directive'] ?? r.effectiveDirective ?? r['violated-directive'] ?? '', 40).split(' ')[0] || 'unknown';
  const disposition = /report/i.test(r.disposition || '') ? 'report' : 'enforce';
  return { directive, blocked: blockedOf(blockedRaw), path: u.pathname.slice(0, 100), source: sourceOf(sourceRaw), disposition };
}

export async function onRequestPost({ request, env }) {
  const done = new Response(null, { status: 204 });
  if (request.headers.get('sec-fetch-site') === 'cross-site') return done;
  let rows;
  try {
    if (!env.DB) return done;
    const len = Number(request.headers.get('content-length') || 0);
    if (len > 32768) return done;
    const text = await request.text();
    if (text.length > 32768) return done;
    const body = JSON.parse(text);
    // report-uri: { "csp-report": {...} }; report-to: [{ type: "csp-violation", body: {...} }, ...]
    const items = Array.isArray(body) ? body.filter((x) => x && x.type === 'csp-violation').map((x) => x.body) : [body && body['csp-report']];
    rows = items.slice(0, 10).map(normalize).filter(Boolean);
  } catch (e) {
    return done; // malformed reports are ignored quietly
  }
  if (!rows.length) return done;
  // A failed write is reported, not hidden (owner, 9 Dec 2026: see event.js). Browsers ignore the answer.
  try {
    const now = new Date(), day = now.toISOString().slice(0, 10), ts = Math.floor(now.getTime() / 1000);
    const sql = `INSERT INTO csp_reports (day, directive, blocked, path, source, disposition, n, last_ts)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, 1, ?7 WHERE (SELECT COUNT(*) FROM csp_reports WHERE day = ?1) < ${MAX_ROWS}
      ON CONFLICT (day, directive, blocked, path, source) DO UPDATE SET n = n + 1, last_ts = excluded.last_ts`;
    await env.DB.batch(rows.map((r) => env.DB.prepare(sql).bind(day, r.directive, r.blocked, r.path, r.source, r.disposition, ts)));
    if (Math.random() < 0.02) {
      const cut = new Date(now.getTime() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
      await env.DB.prepare('DELETE FROM csp_reports WHERE day < ?').bind(cut).run();
    }
  } catch (e) {
    console.error('csp-report write failed:', String(e && e.message || e).slice(0, 200));
    return new Response(JSON.stringify({ error: 'store_failed' }), { status: 503, headers: { 'content-type': 'application/json', 'retry-after': '3600' } });
  }
  return done;
}
