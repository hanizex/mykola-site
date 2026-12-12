// node --test test/alerts.test.mjs : live alerts in functions/_middleware.js (Telegram and the edge cache are stand-ins)
import { test } from 'node:test';
import assert from 'node:assert/strict';
const sent = [];
const store = new Map();
globalThis.caches = { default: { match: async (r) => store.get(r.url), put: async (r, v) => { store.set(r.url, v); } } };
globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body).text); return new Response('{}'); };
const { onRequest } = await import('../functions/_middleware.js');
const env = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' }; // no DB: the delivery log is skipped (tested in telegram-log)
const run = async (url, res, method = 'POST') => {
  const jobs = [];
  const out = await onRequest({ request: new Request(url, { method }), env, waitUntil: (p) => jobs.push(p),
    next: async () => { if (res instanceof Error) throw res; return res; } });
  await Promise.all(jobs);
  return out;
};
const j = (o, status) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

test('a 500 on production alerts at once, with the route and code only; the same one again is quiet', async () => {
  sent.length = 0;
  const id = 'a'.repeat(32);
  const r = await run(`https://mykola.pp.ua/api/challenge/express/attempts/${id}/answer?x=secret`, j({ error: 'server_error' }, 500));
  assert.equal(r.status, 500);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /Помилка 500/); assert.match(sent[0], /attempts\/\*\/answer/); assert.match(sent[0], /server_error/);
  assert.ok(!sent[0].includes(id) && !sent[0].includes('secret'), 'no ids, no query');
  await run(`https://mykola.pp.ua/api/challenge/express/attempts/${'b'.repeat(32)}/answer`, j({ error: 'server_error' }, 500));
  assert.equal(sent.length, 1, 'quiet window');
});
test('busy is reported once as "at the limit"; a thrown error becomes 500 and alerts', async () => {
  sent.length = 0;
  await run('https://mykola.pp.ua/api/challenge/express/attempts/x/next', j({ error: 'busy' }, 503));
  await run('https://mykola.pp.ua/api/challenge/express/attempts/y/next', j({ error: 'busy' }, 503));
  assert.equal(sent.length, 1); assert.match(sent[0], /межі навантаження/);
  const r = await run('https://mykola.pp.ua/api/auth/me', new Error('boom'), 'GET');
  assert.equal(r.status, 500); assert.equal(sent.length, 2); assert.match(sent[1], /виняток/);
});
test('no alerts for previews, pages.dev or ordinary statuses; previews still get noindex', async () => {
  sent.length = 0;
  const p = await run('https://preview.mykola-5ut.pages.dev/api/challenge/express/visitor', j({ error: 'server_error' }, 500));
  assert.equal(p.headers.get('x-robots-tag'), 'noindex, nofollow');
  await run('https://mykola.pp.ua/api/challenge/express/visitor', j({ error: 'bot_check' }, 403));
  await run('https://mykola.pp.ua/uk/', new Response('ok', { status: 200 }), 'GET');
  assert.equal(sent.length, 0);
});
