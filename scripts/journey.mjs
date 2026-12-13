#!/usr/bin/env node
// Person journeys (owner, 13 Dec 2026): who came, from where, on what device, and exactly where each person stopped in
// Managerial DNA. One person = account (aid) or visitor cookie (mk_d, did) or tab session (sid), joined in that order.
// Express steps come from the site's own events (express.js sends the attempt id with every step: detail "a=<id> ...")
// and are checked against the Express database (answers, finish).
//
//   node scripts/journey.mjs [--path /asta-samurai/] [--since 2026-12-13T15:00] [--all]
//
// --path   only people who opened this page (default: everyone with Express activity)
// --since  ISO time, UTC (default: last 24 hours)
// --all    include agent tests (?qa=), the owner and previews
// --preview  read attempts from the preview Express database (with --all, for testing)
import { execFileSync } from 'node:child_process';

const W = ['--yes', 'wrangler@4.168.0', 'd1', 'execute'];
const esc = (v) => `'${String(v).replace(/'/g, "''")}'`;
function sql(db, command) {
  const out = execFileSync('npx', [...W, db, '--remote', '--json', '--command', command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results || [];
}
const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const since = Math.floor((opt.since ? Date.parse(opt.since.endsWith('Z') ? opt.since : opt.since + 'Z') : Date.now() - 864e5) / 1000);
const real = opt.all ? '' : "AND env = 'prod' AND src_type != 'qa' AND role NOT IN ('tester', 'owner')";

// 1. Who: sessions that opened --path, or that touched Express.
const seed = opt.path
  ? `path = ${esc(opt.path)}`
  : "(path LIKE '%/challenge/express/%' OR name LIKE 'challenge_%')";
const sids = sql('mykola-site', `SELECT DISTINCT sid FROM events WHERE ts >= ${since} AND ${seed} ${real} AND sid != ''`).map((r) => r.sid);
if (!sids.length) { console.log('nobody yet'); process.exit(0); }

// 2. Everything those sessions did, plus other sessions of the same visitor or account.
const keys = sql('mykola-site', `SELECT DISTINCT sid, did, aid FROM events WHERE ts >= ${since} AND sid IN (${sids.map(esc).join(',')})`);
const dids = [...new Set(keys.map((k) => k.did).filter(Boolean))], aids = [...new Set(keys.map((k) => k.aid).filter(Boolean))];
const or = [`sid IN (${sids.map(esc).join(',')})`];
if (dids.length) or.push(`did IN (${dids.map(esc).join(',')})`);
if (aids.length) or.push(`aid IN (${aids.map(esc).join(',')})`);
const rows = sql('mykola-site', `SELECT ts, name, path, sid, did, aid, src, src_type, utm_source, utm_campaign, cc, city, org, device, os, browser, screen, detail
  FROM events WHERE ts >= ${since} AND (${or.join(' OR ')}) ORDER BY ts`);

// 3. Join sessions into people: union-find over sid, did, aid.
const parent = {};
const find = (x) => (parent[x] === undefined ? (parent[x] = x) : parent[x] === x ? x : (parent[x] = find(parent[x])));
const join = (a, b) => { if (a && b) parent[find(a)] = find(b); };
for (const r of rows) { const s = 's:' + r.sid; find(s); if (r.did) join(s, 'd:' + r.did); if (r.aid) join(s, 'a:' + r.aid); }
const people = new Map();
for (const r of rows) {
  const k = find('s:' + r.sid);
  if (!people.has(k)) people.set(k, { ev: [], sids: new Set(), attempts: new Map() });
  const p = people.get(k); p.ev.push(r); p.sids.add(r.sid); if (r.aid) p.aid = r.aid;
  const m = /^a=([0-9a-f-]{8,64})/.exec(r.detail || '');
  if (m) { const a = p.attempts.get(m[1]) || { steps: [] }; a.steps.push(r); p.attempts.set(m[1], a); }
}

// 4. The Express database: the truth on answers and finish.
const allAttempts = [...people.values()].flatMap((p) => [...p.attempts.keys()]);
const db = new Map();
if (allAttempts.length) {
  for (const a of sql(opt.preview ? 'mdna-express-preview' : 'mdna-express', `SELECT a.id, a.status, a.plan, a.synthetic, a.finished_at,
      (SELECT COUNT(*) FROM responses r WHERE r.attempt_id = a.id) answers, (SELECT MAX(accepted_at) FROM responses r WHERE r.attempt_id = a.id) last_answer
      FROM attempts a WHERE a.id IN (${allAttempts.map(esc).join(',')})`)) db.set(a.id, a);
}

// 5. Print: one block per person, newest first.
const t = (s) => new Date(s * 1000).toISOString().slice(5, 16).replace('T', ' ');
const ago = (s) => { const m = Math.round((Date.now() / 1000 - s) / 60); return m < 60 ? `${m} min ago` : `${Math.round(m / 6) / 10} h ago`; };
const list = [...people.values()].sort((a, b) => b.ev.at(-1).ts - a.ev.at(-1).ts);
const funnel = { people: 0, express: 0, started: 0, answered1: 0, half: 0, done: 0, report: 0 };
for (const p of list) {
  const f = p.ev[0], last = p.ev.at(-1);
  const src = f.utm_source || f.src || f.src_type || 'direct';
  const has = (n) => p.ev.some((e) => e.name === n);
  funnel.people++;
  if (p.ev.some((e) => e.path.includes('/challenge/express/'))) funnel.express++;
  console.log(`\n● ${f.device || '?'} · ${f.os || '?'} · ${f.browser || '?'} · ${f.city || '?'}, ${f.cc || '?'} · ${f.org || ''}`);
  console.log(`  came ${t(f.ts)} UTC from ${src}${f.utm_campaign ? ' / ' + f.utm_campaign : ''} to ${f.path} · ${p.sids.size} session(s)${p.aid ? ' · signed in' : ''} · last seen ${ago(last.ts)}`);
  console.log(`  path: ${[...new Set(p.ev.filter((e) => e.name === 'page_view').map((e) => e.path))].join(' → ')}`);
  if (has('challenge_click')) console.log('  clicked the start button');
  if (!p.attempts.size && p.ev.some((e) => e.path.includes('/challenge/express/'))) console.log('  ⚠ opened Express but no attempt recorded (left before starting, or started before journey tracking)');
  for (const [id, a] of p.attempts) {
    const x = db.get(id) || {}, steps = a.steps;
    const lastQ = [...steps].reverse().find((s) => s.name === 'challenge_question');
    const lastA = [...steps].reverse().find((s) => s.name === 'challenge_answer');
    const fails = steps.filter((s) => s.name === 'challenge_fail');
    const plan = Number(/\/(\d+)/.exec(lastQ?.detail || lastA?.detail || '')?.[1]) || '';
    funnel.started++;
    if (x.answers >= 1) funnel.answered1++;
    if (plan && x.answers >= plan / 2) funnel.half++;
    if (x.status === 'finished') funnel.done++;
    if (steps.some((s) => s.name === 'challenge_report')) funnel.report++;
    let where;
    if (x.status === 'finished') where = steps.some((s) => s.name === 'challenge_report') ? 'finished and opened the report' : 'finished, report not opened';
    else if (lastQ && (!lastA || lastQ.ts > lastA.ts)) where = `stopped on question ${/q=(\d+)/.exec(lastQ.detail)?.[1] ?? '?'} (shown ${ago(lastQ.ts)}, not answered)`;
    else where = `stopped after ${x.answers ?? '?'} answers`;
    console.log(`  attempt ${id.slice(0, 8)} · ${x.plan || '?'} · ${x.answers ?? '?'}${plan ? '/' + plan : ''} answers · ${x.status || '?'}${x.synthetic ? ' (test)' : ''} · ${where}`);
    for (const s of fails) console.log(`    ✖ ${t(s.ts)} ${s.detail.replace(/^a=\S+ /, '')}`);
  }
  for (const e of p.ev.filter((e) => e.name === 'challenge_fail' && !/^a=/.test(e.detail || ''))) console.log(`  ✖ ${t(e.ts)} before the attempt: ${e.detail} (bot check or server)`);
  for (const e of p.ev.filter((e) => e.name === 'js_error')) console.log(`  ✖ js error ${t(e.ts)} on ${e.path}: ${e.detail}`);
}
console.log(`\nFunnel: ${funnel.people} people · ${funnel.express} opened Express · ${funnel.started} started · ${funnel.answered1} answered ≥1 · ${funnel.half} past half · ${funnel.done} finished · ${funnel.report} opened the report`);
