// "What people do on the site" for the owner's page /admin/people/ (owner, 25 Dec 2026: "I want to understand what users do,
// what they like, where they drop off and why they come back"). Pure calculations over rows of the events table, no
// database and no request here, so test/people-stats.test.mjs can check every number.
//
// One person = everything joined by account (aid), browser cookie (did) or tab session (sid); a row with none of them
// counts by its daily hash (vid). Left out: the owner, agent tests (role, ?qa=), visits without an account from an IP the
// owner or an agent used in the same period, and single page loads from data centres (speed tests, scanners).

const DAY = 86400;
const CLOUD = /amazon|aws|google (llc|cloud)|microsoft|digitalocean|hetzner|ovh|linode|akamai|tencent|alibaba|censys|contabo|datacamp|m247|leaseweb|oracle|facebook|meta plat|hosting|\bhost\b|server|cloud|data ?cent/i;
const EXPRESS_PAGE = /\/challenge\/express\/$/;
// Visitors are recognised and test steps are recorded since 13 Dec 2026; the 14th is the first full day. Earlier days would
// show everyone as new and every opened test page as a lost start, so no period reaches further back.
const FIRST_DAY = Date.UTC(2026, 11, 14) / 1000 / DAY;
const TWIN = 30;            // seconds
const IDLE = 3600;          // an attempt with no step for an hour is counted as stopped, not as still going
const LONG_THINK = 15 * 60; // a longer gap between a question and its answer is a break, not thinking

export function modeOf(plan) {
  const p = String(plan || '');
  if (/^express10/.test(p)) return 'express';
  if (/^express/.test(p)) return 'optimal';
  return (/^(standard|deep|custom|single)/.exec(p) || [])[1] || 'other';
}
export function sourceOf(r) {
  const s = String(r.utm_source || r.src || '').toLowerCase();
  if (!s || /(^|\.)mykola\.(pp\.ua|pages\.dev)$/.test(s) || /^accounts\.google\./.test(s)) return 'direct';
  if (/linkedin|lnkd/.test(s)) return 'linkedin';
  if (/telegram|^t\.me$|outstanding_pm/.test(s)) return 'telegram';
  if (/facebook|^fb$/.test(s)) return 'facebook';
  if (r.src_type === 'search' && !r.utm_source) return 'search';
  if (r.src_type === 'ai' && !r.utm_source) return 'ai';
  return s.slice(0, 40);
}
// Pages in plain groups; the Ukrainian and the English version of a page are one page.
export function pageOf(path) {
  const p = String(path || '/').replace(/^\/uk(?=\/)/, '') || '/';
  return /^\/r\/./.test(p) ? '/r/' : p;
}
export const median = (list) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Seconds that Kyiv is ahead of UTC at that moment (summer time included)
export function kyivOffset(ts) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - ts;
}

function unionFind() {
  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x; while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; }
    return r;
  };
  return { find, join: (a, b) => { parent.set(find(a), find(b)); } };
}
const keysOf = (r) => {
  const k = [];
  if (r.aid) k.push('a:' + r.aid);
  if (r.did) k.push('d:' + r.did);
  if (r.sid) k.push('s:' + r.sid);
  return k.length ? k : ['v:' + (r.vid || '')];
};

// rows: events of the loaded window, oldest first. hist: one row per (did, aid, sid, day index) over all time with first_ts, own,
// done, n (events), org. links: device_accounts. plans: detail of every challenge_start. now: unix seconds. days: 1 = today only.
export function compute({ rows, hist, links, plans, now, days, device = '' }) {
  const off = kyivOffset(now), dayIx = (ts) => Math.floor((ts + off) / DAY), today = dayIx(now), asked = today - days + 1, from = Math.min(today, Math.max(asked, FIRST_DAY));
  const iso = (d) => new Date(d * DAY * 1000).toISOString().slice(0, 10);

  const planOf = new Map();
  for (const p of plans) { const m = /^a=([0-9a-f-]{8,64}).*?plan=(\S+)/.exec(p.detail || ''); if (m) planOf.set(m[1], modeOf(m[2])); }

  // 1. people
  const uf = unionFind();
  for (const r of [...rows, ...hist]) { const k = keysOf(r); for (const x of k) uf.join(k[0], x); }
  for (const l of links) uf.join('d:' + l.did, 'a:' + l.aid);
  const own = new Set();
  for (const r of rows) if (r.role || r.src_type === 'qa') own.add(uf.find(keysOf(r)[0]));
  for (const h of hist) if (h.own) own.add(uf.find(keysOf(h)[0]));
  for (const l of links) if (l.role) own.add(uf.find('d:' + l.did));

  const all = new Map();
  for (const r of rows) {
    const id = uf.find(keysOf(r)[0]);
    if (own.has(id)) continue;
    if (!all.has(id)) all.set(id, { ev: [], days: new Set(), first: Infinity, account: false, near: false, known: false });
    const p = all.get(id), m = /^a=([0-9a-f-]{8,64})/.exec(r.detail || '');
    p.ev.push({ ...r, att: m ? m[1] : '', d: dayIx(r.ts) });
    p.days.add(dayIx(r.ts)); p.first = Math.min(p.first, r.ts);
    if (r.aid) p.account = true; if (r.near) p.near = true; if (r.did || r.aid) p.known = true;
  }
  const left = { bots: 0, near: 0 }, inPeriod = (p) => p.ev.some((e) => e.d >= from);
  for (const [id, p] of all) {
    if (p.near && !p.account) { if (inPeriod(p)) left.near++; all.delete(id); }
    else if (p.ev.length === 1 && !p.account && CLOUD.test(p.ev[0].org || '')) { if (inPeriod(p)) left.bots++; all.delete(id); }
    else if (device && (device === 'desktop') !== (p.ev[0].device === 'desktop')) all.delete(id);
  }
  // the whole history of known people: first day and later days
  const past = new Map();
  for (const h of hist) {
    const id = uf.find(keysOf(h)[0]);
    if (own.has(id)) continue;
    const x = past.get(id) || { days: new Set(), done: new Set(), n: 0, cloud: false, known: false };
    x.n += h.n || 0; if (h.did || h.aid) x.known = true; if (CLOUD.test(h.org || '')) x.cloud = true; x.days.add(h.d); if (h.done) x.done.add(h.d); past.set(id, x);
    const p = all.get(id); if (p) { p.first = Math.min(p.first, h.first_ts); p.days.add(h.d); }
  }
  const people = [...all.values()];

  // 2. attempts of real people
  const att = new Map();
  for (const p of people) for (const e of p.ev) {
    if (!e.att || !e.name.startsWith('challenge_')) continue;
    const a = att.get(e.att) || { id: e.att, p, mode: planOf.get(e.att) || 'other', start: 0, end: 0, last: 0, shown: 0, answers: 0, pace: [], q: null };
    a.last = Math.max(a.last, e.ts);
    if (e.name === 'challenge_start') a.start = a.start || e.ts;
    if (e.name === 'challenge_done') a.end = a.end || e.ts;
    if (e.name === 'challenge_question') { const q = Number((/ q=(\d+)/.exec(e.detail) || [])[1]) || 0; a.shown = Math.max(a.shown, q); if (!a.q || a.q.q !== q) a.q = { q, ts: e.ts }; }
    if (e.name === 'challenge_answer' || e.name === 'challenge_skip') { a.answers++; if (a.q && a.q.q && e.ts - a.q.ts <= LONG_THINK) a.pace.push([a.q.q, e.ts - a.q.ts]); a.q = null; }
    att.set(e.att, a);
  }
  // Until 25 Dec 2026 a second press of "Start" made a second test. Tests of one kind that one person started within 30 s
  // are one test: the one that went furthest counts, with the earliest start.
  const twins = new Map(), attempts = [];
  for (const a of [...att.values()].sort((x, y) => x.start - y.start)) {
    const k = twins.get(a.p) || {}, b = k[a.mode], far = (x) => (x.end ? 1e6 : 0) + x.answers * 1000 + x.shown;
    if (!a.start || !b || a.start - b.first > TWIN) { attempts.push(a); if (a.start) { k[a.mode] = { first: a.start, at: attempts.length - 1 }; twins.set(a.p, k); } continue; }
    const old = attempts[b.at], best = far(a) > far(old) ? a : old;
    best.last = Math.max(a.last, old.last); best.start = b.first; attempts[b.at] = best;
  }
  const byMode = (list) => { const o = {}; for (const a of list) o[a.mode] = (o[a.mode] || 0) + 1; return o; };

  // 3. days (always at least today and yesterday, for the two cards on top)
  const dayRow = (d) => {
    const here = people.filter((p) => p.ev.some((e) => e.d === d)), fresh = here.filter((p) => dayIx(p.first) === d).length;
    const st = attempts.filter((a) => a.start && dayIx(a.start) === d), dn = attempts.filter((a) => a.end && dayIx(a.end) === d);
    return { day: iso(d), people: here.length, fresh, back: here.length - fresh, started: st.length, started_by: byMode(st), done: dn.length, done_by: byMode(dn) };
  };
  const list = []; for (let d = today; d >= from; d--) list.push(dayRow(d));

  // 4. the period
  const now_ = people.map((p) => ({ p, ev: p.ev.filter((e) => e.d >= from) })).filter((x) => x.ev.length);
  const has = (x, n) => x.ev.some((e) => e.name === n);
  const opened = (x) => x.ev.some((e) => e.name === 'page_view' && EXPRESS_PAGE.test(e.path));
  // steps on the way to a result; each step only among those who made the one before. Whoever opened the page just to
  // read an old result or to go on with an older test is not on this way.
  const way = [
    ['opened', (x) => opened(x) && (has(x, 'challenge_start') || !has(x, 'challenge_open'))],
    ['pressed', (x) => has(x, 'challenge_start_click') || has(x, 'challenge_start')],
    ['started', (x) => has(x, 'challenge_start')], ['answered', (x) => has(x, 'challenge_answer') || has(x, 'challenge_skip') || has(x, 'challenge_done')],
    ['done', (x) => has(x, 'challenge_done')], ['report', (x) => has(x, 'challenge_report')],
  ];
  let rest = now_; const funnel = way.map(([k, f]) => { rest = rest.filter(f); return { step: k, people: rest.length }; });
  const after = rest, extra = {
    card: after.filter((x) => has(x, 'share_download_png') || has(x, 'share_publish') || has(x, 'share_copy_link') || has(x, 'share_social')).length,
    account: after.filter((x) => x.p.account).length, consult: after.filter((x) => has(x, 'consult_click')).length,
  };

  // 5. tests by kind, where they stop, how long a question takes
  const begun = attempts.filter((a) => a.start && dayIx(a.start) >= from), tests = {};
  for (const a of begun) {
    const t = tests[a.mode] || (tests[a.mode] = { started: 0, done: 0, going: 0, stopped: 0, who: new Set(), mins: [], stops: {}, pace: {} });
    t.started++; t.who.add(a.p);
    if (a.end) { t.done++; t.mins.push((a.end - a.start) / 60); }
    else if (now - a.last < IDLE) t.going++;
    else { t.stopped++; const q = a.answers || a.shown ? Math.max(a.shown, 1) : 0; t.stops[q] = (t.stops[q] || 0) + 1; }
    for (const [q, s] of a.pace) (t.pace[q] = t.pace[q] || []).push(s);
  }
  const testRows = Object.entries(tests).map(([mode, t]) => ({
    mode, started: t.started, people: t.who.size, done: t.done, going: t.going, stopped: t.stopped,
    minutes: t.mins.length ? Math.round(median(t.mins) * 10) / 10 : null,
    stops: Object.entries(t.stops).map(([q, n]) => ({ q: Number(q), n })).sort((a, b) => a.q - b.q),
    pace: Object.entries(t.pace).filter(([, s]) => s.length >= 3).map(([q, s]) => ({ q: Number(q), sec: Math.round(median(s)), n: s.length })),
  })).sort((a, b) => b.started - a.started);

  // 6. coming back: of the people first seen at least N days ago, how many came again on another day within N days
  const cohort = (want) => [1, 7, 30].map((n) => {
    let base = 0, back = 0;
    for (const x of past.values()) {
      // not recognisable on another day (no cookie, no account), or a single page load from a data centre
      if (!x.known || (x.n === 1 && x.cloud)) continue;
      const f = Math.min(...x.days);
      if (f > today - n || x.done.has(f) !== want) continue;
      base++; if ([...x.days].some((d) => d > f && d <= f + n)) back++;
    }
    return { days: n, people: base, back };
  });
  const why = { test_page: 0, own_result: 0, new_test: 0, done: 0, blog: 0, other: 0 }; let returned = 0;
  for (const x of now_) {
    const f = dayIx(x.p.first), e = x.ev.filter((v) => v.d > f); if (!e.length) continue;
    returned++; const y = { p: x.p, ev: e }, was = { test_page: opened(y), own_result: has(y, 'challenge_open') && !has(y, 'challenge_start'), new_test: has(y, 'challenge_start'), done: has(y, 'challenge_done'), blog: e.some((v) => v.name === 'page_view' && /\/blog\//.test(v.path)) };
    let any = false; for (const k of Object.keys(was)) if (was[k]) { why[k]++; any = true; }
    if (!any) why.other++;
  }

  // 7. sources and pages
  const src = new Map(), pages = new Map(), visits = new Map();
  for (const x of now_) {
    const k = sourceOf(x.ev[0]), s = src.get(k) || { source: k, people: 0, opened: 0, started: 0, done: 0 };
    s.people++; s.opened += opened(x); s.started += has(x, 'challenge_start'); s.done += has(x, 'challenge_done'); src.set(k, s);
    for (const e of x.ev) {
      const v = (e.sid || e.vid) + '|' + e.d, y = visits.get(v) || { x, ev: [] }; y.ev.push(e); visits.set(v, y);
      if (e.name !== 'page_view' && e.name !== 'scroll_50') continue;
      const g = pageOf(e.path), pg = pages.get(g) || { page: g, who: new Set(), half: new Set(), left: 0 };
      (e.name === 'page_view' ? pg.who : pg.half).add(x.p); pages.set(g, pg);
    }
  }
  for (const v of visits.values()) { const l = v.ev.filter((e) => e.name === 'page_view').at(-1); if (l) pages.get(pageOf(l.path)).left++; }

  // 8. the latest visits, step by step. No IP, no city, no account id.
  const feed = [...visits.values()].sort((a, b) => b.ev[0].ts - a.ev[0].ts).slice(0, 40).map(({ x, ev }) => {
    const steps = [], push = (k, v) => { const l = steps.at(-1); if (!l || l.k !== k || l.v !== v) steps.push(v === undefined ? { k } : { k, v }); };
    let answers = null;
    for (const e of ev) {
      if (e.name === 'challenge_answer') { if (!answers) { answers = { k: 'answers', v: 0 }; steps.push(answers); } answers.v++; continue; }
      if (e.name === 'challenge_question' || e.name === 'challenge_skip') continue;
      if (e.name === 'challenge_start_click') { push('press'); continue; }
      if (e.name === 'page_view') push('page', pageOf(e.path));
      else if (e.name === 'challenge_start') { answers = null; push('start', planOf.get(e.att) || 'other'); }
      else if (e.name === 'challenge_done') { answers = null; push('done', planOf.get(e.att) || 'other'); }
      else if (e.name === 'challenge_report') push('report');
      else if (e.name === 'challenge_resume') push('resume');
      else if (e.name.startsWith('share_')) push('share');
      else if (e.name === 'auth_signin_complete') push('signin');
      else if (e.name === 'consult_click' || e.name === 'intro_click') push('consult');
      else if (e.name === 'cv_download' || e.name === 'cv_contact') push('cv');
      else if (e.name === 'challenge_fail' || e.name === 'js_error') push('error');
    }
    const day = ev[0].d, nth = [...x.p.days].filter((d) => d <= day).length;
    return { ts: ev[0].ts, minutes: Math.round((ev.at(-1).ts - ev[0].ts) / 60), nth, device: ev[0].device || '', cc: ev[0].cc || '', source: sourceOf(ev[0]), steps: steps.slice(0, 14), more: Math.max(0, steps.length - 14) };
  });

  const total = { people: now_.length, fresh: now_.filter((x) => dayIx(x.p.first) >= from).length, unknown: now_.filter((x) => !x.p.known).length };
  total.back = total.people - total.fresh;
  return {
    generated_at: new Date(now * 1000).toISOString(), days, device, from: iso(from), to: iso(today), cut: from > asked,
    today: dayRow(today), yesterday: dayRow(today - 1), total, list, funnel, extra, tests: testRows,
    returns: { finished: cohort(true), others: cohort(false), people: returned, why },
    sources: [...src.values()].sort((a, b) => b.people - a.people).slice(0, 12),
    pages: [...pages.values()].map((p) => ({ page: p.page, people: p.who.size, half: [...p.half].filter((q) => p.who.has(q)).length, left: p.left })).sort((a, b) => b.people - a.people).slice(0, 15),
    feed, excluded: left,
  };
}
