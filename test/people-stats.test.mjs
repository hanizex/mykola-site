// node --test test/people-stats.test.mjs : the numbers of /admin/people/ and who may read them
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, modeOf, sourceOf, pageOf, median, kyivOffset } from '../functions/_lib/people-stats.js';
import { onRequest } from '../functions/api/admin/people.js';

const NOW = Date.UTC(2026, 11, 25, 12) / 1000, H = 3600, D = 86400;
const A = (c) => c.repeat(32);
const ev = (ts, name, who = {}, extra = {}) => ({ ts, name, path: '/uk/challenge/express/', vid: 'v', src: '', src_type: 'direct', utm_source: '', cc: 'UA', device: 'mobile', org: 'Kyivstar PJSC', did: '', aid: '', sid: '', role: '', detail: '', near: 0, ...who, ...extra });
const off = kyivOffset(NOW), ix = (ts) => Math.floor((ts + off) / D);
const histOf = (rows) => { const m = new Map(); for (const r of rows) { if (!r.did && !r.aid && !r.sid) continue; const k = [r.did, r.aid, r.sid, ix(r.ts)].join(), x = m.get(k) || { did: r.did, aid: r.aid, sid: r.sid, d: ix(r.ts), first_ts: r.ts, own: 0, done: 0, n: 0, org: r.org }; x.n++; if (r.role) x.own = 1; if (r.name === 'challenge_done') x.done = 1; m.set(k, x); } return [...m.values()]; };
const run = (rows, o = {}) => compute({ rows: [...rows].sort((a, b) => a.ts - b.ts), hist: histOf(rows), links: [], plans: rows.filter((r) => r.name === 'challenge_start'), now: NOW, days: 7, ...o });
const take = (id, who, t, answers, done, plan = 'express10-v5.1') => {
  const a = `a=${id}`, r = [ev(t, 'page_view', who), ev(t + 5, 'challenge_start', who, { detail: `${a} plan=${plan}` })];
  for (let i = 1; i <= answers; i++) r.push(ev(t + i * 60, 'challenge_question', who, { detail: `${a} n=${i - 1}/10 q=${i} d=x` }), ev(t + i * 60 + 30, 'challenge_answer', who, { detail: a }));
  if (done) r.push(ev(t + 800, 'challenge_done', who, { detail: a }), ev(t + 805, 'challenge_report', who, { detail: a }));
  else r.push(ev(t + (answers + 1) * 60, 'challenge_question', who, { detail: `${a} n=${answers}/10 q=${answers + 1} d=x` }));
  return r;
};

test('names: kinds of tests, sources, pages, median', () => {
  assert.deepEqual(['express10-v5.1', 'express-24-v2', 'standard-90-v1', 'deep-180-v1', 'custom-10-v1', ''].map(modeOf), ['express', 'optimal', 'standard', 'deep', 'custom', 'other']);
  assert.equal(sourceOf({ src: 'com.linkedin.android' }), 'linkedin');
  assert.equal(sourceOf({ src: 'accounts.google.com' }), 'direct');
  assert.equal(sourceOf({ src: 'www.google.com', src_type: 'search' }), 'search');
  assert.equal(sourceOf({ utm_source: 'outstanding_pm', src: 't.me' }), 'telegram');
  assert.equal(pageOf('/uk/'), '/'); assert.equal(pageOf('/uk/r/abc'), '/r/'); assert.equal(pageOf('/ukraine/'), '/ukraine/');
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2]), 1.5); assert.equal(median([]), null);
});
test('days follow Kyiv time, winter and summer', () => {
  assert.equal(kyivOffset(NOW), 2 * H); assert.equal(kyivOffset(Date.UTC(2026, 6, 1) / 1000), 3 * H);
  // 23:30 UTC on the 24th is already the 25th in Kyiv
  const d = run([ev(NOW - 12.5 * H, 'page_view', { did: A('a') })]);
  assert.equal(d.today.people, 1); assert.equal(d.yesterday.people, 0);
});
test('one person on two devices with an account is one person, back on another day', () => {
  const d = run([ev(NOW - 2 * D, 'page_view', { did: A('a'), aid: A('f') }), ev(NOW - H, 'page_view', { did: A('b'), aid: A('f') })]);
  assert.equal(d.total.people, 1); assert.equal(d.today.fresh, 0); assert.equal(d.today.back, 1);
});
test('steps, stops and pace', () => {
  const d = run([...take('aaaaaaaa', { did: A('a') }, NOW - 5 * H, 10, true), ...take('bbbbbbbb', { did: A('b') }, NOW - 5 * H, 2, false),
    ...take('cccccccc', { did: A('c') }, NOW - 5 * H, 0, false), ...take('dddddddd', { did: A('d') }, NOW - 300, 1, false), ev(NOW - 5 * H, 'page_view', { did: A('e') })]);
  assert.deepEqual(d.funnel.map((s) => s.people), [5, 4, 4, 3, 1, 1]);
  const t = d.tests[0]; assert.equal(d.tests.length, 1);
  assert.deepEqual([t.mode, t.started, t.done, t.going, t.stopped], ['express', 4, 1, 1, 2]);
  assert.equal(t.started, t.done + t.going + t.stopped);
  assert.deepEqual(t.stops, [{ q: 1, n: 1 }, { q: 3, n: 1 }]);
  assert.deepEqual(t.pace, [{ q: 1, sec: 30, n: 3 }]);
});
test('two presses of Start are one test, the one that went further; a press that led nowhere is seen', () => {
  const who = { did: A('a') }, t = NOW - 5 * H;
  const d = run([...take('aaaaaaaa', who, t, 0, false), ...take('bbbbbbbb', who, t + 5, 10, true), ...take('cccccccc', who, t + 7, 0, false), ...take('dddddddd', who, t + 2000, 1, false),
    ev(t, 'page_view', { did: A('b') }), ev(t + 4, 'challenge_start_click', { did: A('b') }, { detail: 'express' }), ev(t, 'page_view', { did: A('c') })]);
  const x = d.tests[0];
  assert.deepEqual([x.started, x.done, x.stopped], [2, 1, 1]);
  assert.deepEqual(d.funnel.map((s) => s.people), [3, 2, 1, 1, 1, 1]);
});
test('a skipped question counts as an answered step', () => {
  const who = { did: A('a') }, t = NOW - 5 * H, d = run([...take('aaaaaaaa', who, t, 0, false), ev(t + 90, 'challenge_skip', who, { detail: 'a=aaaaaaaa n=1/10' })]);
  assert.equal(d.funnel[3].people, 1);
});
test('opening an old result is not a lost start', () => {
  const d = run([ev(NOW - H, 'page_view', { did: A('a') }), ev(NOW - H + 1, 'challenge_open', { did: A('a') }, { detail: 'a=aaaaaaaa status=finished n=10/10' })]);
  assert.equal(d.funnel[0].people, 0); assert.equal(d.total.people, 1);
});
test('left out: owner on any joined device, agents, their network, single loads from data centres', () => {
  const d = run([ev(NOW - H, 'page_view', { did: A('a'), aid: A('f'), role: 'owner' }), ev(NOW - D, 'page_view', { did: A('a') }), ev(NOW - H, 'page_view', { sid: 's1' }, { src_type: 'qa', role: 'tester' }),
    ev(NOW - H, 'page_view', { sid: 's2' }, { near: 1 }), ev(NOW - H, 'page_view', { sid: 's3' }, { org: 'Google LLC' }), ev(NOW - H, 'page_view', { sid: 's4' })]);
  assert.equal(d.total.people, 1); assert.deepEqual(d.excluded, { bots: 1, near: 1 });
});
test('coming back: only people old enough are counted', () => {
  const d = run([ev(NOW - 3 * D, 'page_view', { did: A('a') }), ev(NOW - 2 * D, 'page_view', { did: A('a') }), ev(NOW - 3 * D, 'page_view', { did: A('b') }), ev(NOW - 60, 'page_view', { did: A('c') })]);
  assert.deepEqual(d.returns.others[0], { days: 1, people: 2, back: 1 }); assert.equal(d.returns.others[1].people, 0);
});
test('a day shows the same numbers in every period', () => {
  const old = [ev(NOW - 5 * D, 'page_view', { sid: 'tab1' }), ev(NOW - 5 * D, 'page_view', { did: A('a') })], cur = [ev(NOW - H, 'page_view', { sid: 'tab1' }), ev(NOW - H, 'page_view', { did: A('a') })];
  const long = run([...old, ...cur]), short = run(cur, { hist: histOf([...old, ...cur]), days: 1 });
  assert.deepEqual(short.today, long.today); assert.equal(long.today.back, 2);
  assert.equal(long.returns.others[0].people, 1); // the tab without a cookie is not in the comeback share
});
test('device filter', () => {
  const rows = [ev(NOW - H, 'page_view', { did: A('a') }), ev(NOW - H, 'page_view', { did: A('b') }, { device: 'desktop' })];
  assert.equal(run(rows, { device: 'desktop' }).total.people, 1); assert.equal(run(rows, { device: 'mobile' }).total.people, 1); assert.equal(run(rows).total.people, 2);
});
test('no period reaches behind 14 Dec 2026, when recording became complete', () => {
  const d = run([ev(NOW - 15 * D, 'page_view', { sid: 'old' }), ev(NOW - H, 'page_view', { did: A('a') })], { days: 30 });
  assert.equal(d.from, '2026-12-14'); assert.equal(d.cut, true); assert.equal(d.total.people, 1); assert.equal(run([]).cut, false);
});
test('no rows: zeros, not an error', () => { const d = run([]); assert.equal(d.total.people, 0); assert.equal(d.list.length, 7); });
test('the answer never carries ids, network or city', () => {
  const s = JSON.stringify(run(take('aaaaaaaa', { did: A('a'), aid: A('f'), sid: 'feedfeedfeedfeed' }, NOW - 5 * H, 3, false)));
  for (const x of [A('a'), A('f'), 'feedfeed', 'aaaaaaaa', 'Kyivstar']) assert.ok(!s.includes(x), x);
});

const ACCOUNT = { fetch: async (u, o) => { const t = o.headers['x-session'];
  return t === 'own' ? Response.json({ account_id: A('1'), owner: true }) : t === 'usr' ? Response.json({ account_id: A('2'), owner: false }) : t === 'svc' ? Response.json({ account_id: A('3'), owner: false, service: 'claude-tester' }) : new Response('{}', { status: 401 }); } };
let asked = 0, bound = [];
const DB = { prepare: (sql) => ({ sql, bind(...a) { bound.push(a); return this; } }), batch: async (l) => { asked++; return l.map(() => ({ results: [] })); } };
const call = (cookie, url = 'https://mykola.pp.ua/api/admin/people?days=7', init = {}) => onRequest({ env: { DB, ACCOUNT }, request: new Request(url, { ...init, headers: { ...(cookie ? { cookie: `mk_s=${cookie}` } : {}), ...(init.headers || {}) } }) });
test('only the owner gets numbers; nobody else reaches the database', async () => {
  for (const c of ['', 'usr', 'svc', 'bad']) assert.equal((await call(c)).status, 403, c);
  assert.equal(asked, 0);
  const r = await call('own'); assert.equal(r.status, 200); assert.equal(asked, 1); assert.match(r.headers.get('cache-control'), /no-store/);
  assert.equal((await call('own', undefined, { method: 'POST' })).status, 405);
  assert.equal((await call('own', undefined, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});
test('a strange period falls back to 7 days', async () => {
  assert.equal((await (await call('own', 'https://mykola.pp.ua/api/admin/people?days=9999&device=x')).json()).days, 7);
});
