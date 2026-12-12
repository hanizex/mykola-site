// node --test test/telegram-log.test.mjs : every message to the owner leaves a row in notify_log, sent or not,
// without the message text; the alert test endpoint sends at most once a day (Telegram and D1 are stand-ins)
import { test } from 'node:test';
import assert from 'node:assert/strict';
let reply = () => new Response('{"ok":true}');
const sent = [];
globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body).text); return reply(); };
const rows = [];
const DB = {
  prepare(sql) {
    const st = { sql, args: [], bind(...a) { st.args = a; return st; },
      async run() { if (/INSERT INTO notify_log/.test(sql)) { const [ts, host, kind, ref, ok, status, note] = st.args; rows.push({ ts, host, kind, ref, ok, status, note }); } return {}; },
      async first() { if (/max\(ts\)/.test(sql)) { const t = rows.filter((r) => r.kind === 'test').map((r) => r.ts); return { ts: t.length ? Math.max(...t) : null }; } return null; } };
    return st;
  },
  async batch(sts) { for (const s of sts) await s.run(); return []; },
};
const { sendTelegram } = await import('../functions/_lib/telegram.js');
const { onRequestPost: alertTest } = await import('../functions/api/alert-test.js');
const env = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c', DB };

test('a delivered message is logged without its text', async () => {
  rows.length = 0;
  assert.equal(await sendTelegram(env, { kind: 'request', host: 'mykola.pp.ua', text: 'Name: Secret Person' }), true);
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0], ts: 0 }, { ts: 0, host: 'mykola.pp.ua', kind: 'request', ref: '', ok: 1, status: 200, note: '' });
  assert.ok(!JSON.stringify(rows).includes('Secret'));
});
test('a refused message, a network failure and missing secrets are all logged as failures with the reason', async () => {
  rows.length = 0;
  reply = () => new Response('{"ok":false,"description":"Forbidden: bot was blocked by the user"}', { status: 403 });
  assert.equal(await sendTelegram(env, { kind: 'alert_error', ref: 'GET /x', text: 'x' }), false);
  reply = () => { throw new Error('network down'); };
  assert.equal(await sendTelegram(env, { kind: 'public_page', ref: 'abc', text: 'x' }), false);
  assert.equal(await sendTelegram({ DB }, { kind: 'digest', text: 'x' }), false);
  reply = () => new Response('{"ok":true}');
  assert.deepEqual(rows.map((r) => [r.kind, r.ok, r.status, r.note]), [
    ['alert_error', 0, 403, 'Forbidden: bot was blocked by the user'], ['public_page', 0, 0, 'network down'], ['digest', 0, 0, 'secrets missing']]);
});
test('alert test: live site only, at most once a day', async () => {
  rows.length = 0; sent.length = 0;
  const call = (url) => alertTest({ request: new Request(url, { method: 'POST' }), env });
  assert.equal((await call('https://preview.mykola-5ut.pages.dev/api/alert-test')).status, 404);
  const a = await call('https://mykola.pp.ua/api/alert-test');
  assert.equal(a.status, 200); assert.deepEqual(await a.json(), { sent: true });
  assert.equal((await call('https://mykola.pp.ua/api/alert-test')).status, 429);
  assert.equal(sent.length, 1); assert.match(sent[0], /Перевірка сповіщень/);
  assert.equal(rows.filter((r) => r.kind === 'test').length, 1);
});
