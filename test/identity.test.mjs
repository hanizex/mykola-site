// node --test test/identity.test.mjs : visitor id, account link, roles, env, lead journal (D1, account service, Telegram are stand-ins)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceAllowed, deviceId } from '../functions/_lib/identity.js';
const calls = [];
let tgOk = true;
globalThis.fetch = async () => (tgOk ? new Response('{"ok":true}') : new Response('{"ok":false,"description":"down"}', { status: 500 }));
const DB = {
  prepare(sql) {
    const st = { sql, args: [], bind(...a) { st.args = a; return st; },
      async run() { calls.push(st); return {}; },
      async first() { calls.push(st); if (/INSERT INTO leads/.test(sql)) return { id: 7 };
        if (/COUNT\(DISTINCT/.test(sql)) return { visits: 3, first: 1764500000, pages: 9, dna: 1 };
        if (/ORDER BY ts LIMIT 1/.test(sql)) return { src_type: 'social', src: 'linkedin.com', utm_source: 'linkedin', utm_campaign: 'post1' };
        if (/FROM leads WHERE/.test(sql)) return { n: 0 }; return null; } };
    return st;
  },
  async batch(sts) { for (const s of sts) await s.run(); return []; },
};
const OWNER = 'a'.repeat(32), USER = 'b'.repeat(32), DID = 'c'.repeat(32);
const ACCOUNT = { fetch: async (u, o) => {
  const tok = o.headers['x-session'];
  if (tok === 'owner-tok') return new Response(JSON.stringify({ account_id: OWNER, owner: true, role: 'superadmin', service: null }));
  if (tok === 'user-tok') return new Response(JSON.stringify({ account_id: USER, owner: false, role: null, service: null }));
  return new Response('{}', { status: 401 });
} };
const env = { DB, ACCOUNT, TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c' };
const { onRequestPost: event } = await import('../functions/api/event.js');
const { onRequestPost: req } = await import('../functions/api/request.js');
const post = (url, body, cookie = '', cc = 'UA') => { const r = new Request(url, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'cf-connecting-ip': '85.130.12.201', ...(cookie ? { cookie } : {}) } }); Object.defineProperty(r, 'cf', { value: { country: cc, city: 'Sofia', region: 'Sofia-Capital', asn: 8866, asOrganization: 'A1 Bulgaria' } }); return r; };
const ev = (n, extra = {}) => ({ n, p: '/uk/', l: 'uk', t: {}, s: '0123456789abcdef', ...extra });
const lastEvent = () => { const c = calls.filter((x) => /INSERT INTO events/.test(x.sql)).at(-1); return c.args; };
// columns: ts day name path vid src src_type utm_s utm_m utm_c lang cc order did aid sid role env
const COL = { did: 13, aid: 14, sid: 15, role: 16, env: 17, ip: 18, city: 19, region: 20, asn: 21, org: 22 };

test('consent rules for the visitor cookie', () => {
  assert.equal(deviceAllowed({ cc: 'UA', consent: '' }), true);
  assert.equal(deviceAllowed({ cc: 'DE', consent: '' }), false);
  assert.equal(deviceAllowed({ cc: 'DE', consent: 'granted' }), true);
  assert.equal(deviceAllowed({ cc: 'UA', consent: 'denied' }), false);
  assert.equal(deviceAllowed({ cc: '', consent: '' }), false, 'unknown country: ask first');
  const fresh = deviceId(new Request('https://x/'), true);
  assert.match(fresh.did, /^[0-9a-f]{32}$/); assert.match(fresh.setCookie, /mk_d=.+HttpOnly.+Secure/);
  const keep = deviceId(new Request('https://x/', { headers: { cookie: `mk_d=${DID}` } }), true);
  assert.deepEqual(keep, { did: DID, setCookie: '' });
  const drop = deviceId(new Request('https://x/', { headers: { cookie: `mk_d=${DID}` } }), false);
  assert.equal(drop.did, ''); assert.match(drop.setCookie, /Max-Age=0/);
});
test('an anonymous visitor outside the EU gets a cookie; in the EU only after consent', async () => {
  const r = await event({ request: post('https://mykola.pp.ua/api/event', ev('page_view')), env });
  assert.equal(r.status, 204); assert.match(r.headers.get('set-cookie') || '', /^mk_d=[0-9a-f]{32}/);
  assert.match(lastEvent()[COL.did], /^[0-9a-f]{32}$/); assert.equal(lastEvent()[COL.env], 'prod'); assert.equal(lastEvent()[COL.role], '');
  const eu = await event({ request: post('https://mykola.pp.ua/api/event', ev('page_view'), '', 'DE'), env });
  assert.equal(eu.headers.get('set-cookie'), null); assert.equal(lastEvent()[COL.did], '');
});
test('a signed-in person is the same account on every device; the owner is marked; the device is linked', async () => {
  await event({ request: post('https://mykola.pp.ua/api/event', ev('page_view'), `mk_d=${DID}; mk_s=user-tok`), env });
  assert.equal(lastEvent()[COL.aid], USER); assert.equal(lastEvent()[COL.did], DID);
  assert.ok(calls.some((c) => /INSERT INTO device_accounts/.test(c.sql) && c.args[0] === DID && c.args[1] === USER));
  await event({ request: post('https://mykola.pp.ua/api/event', ev('page_view'), `mk_d=${'d'.repeat(32)}; mk_s=owner-tok`), env });
  assert.equal(lastEvent()[COL.aid], OWNER); assert.equal(lastEvent()[COL.role], 'owner');
  await event({ request: post('https://mykola.pp.ua/api/event', ev('page_view', { me: 1 })), env });
  assert.equal(lastEvent()[COL.role], 'owner', '?me=1 browser');
  await event({ request: post('https://preview.mykola-5ut.pages.dev/api/event', ev('page_view', { qa: 'claude' })), env });
  assert.equal(lastEvent()[COL.role], 'tester'); assert.equal(lastEvent()[COL.env], 'preview');
  assert.deepEqual(lastEvent().slice(COL.ip, COL.ip + 5), ['85.130.12.201', 'Sofia', 'Sofia-Capital', 8866, 'A1 Bulgaria'], 'full IP and network on every event');
  await event({ request: post('https://mykola.pp.ua/api/event', ev('js_error', { e: 'TypeError: x is undefined @ /assets/site.js:10:5', dv: { sc: '412x915@2.63', vp: '412x780', tz: 'Europe/Sofia' } })), env });
  assert.deepEqual(lastEvent().slice(COL.ip + 6), ['Chrome 131', 'Android 14', 'mobile', '412x915@2.63', '412x780', 'Europe/Sofia', 'TypeError: x is undefined @ /assets/site.js:10:5', ''], 'device, error text and utm_content');
});
const form = { name: 'Test Person', contact: '@someone_x', msg: 'A problem with my team, ten chars+', ms: 5000, l: 'uk', t: { r: 'l.facebook.com', s: 'fb' }, f: '/uk/?src=mdna_report&v=a', s: '0123456789abcdef', cs: '' };
test('a request is stored as a lead with its history and the Telegram message says so', async () => {
  calls.length = 0; let sent = '';
  globalThis.fetch = async (u, o) => { sent = JSON.parse(o.body).text; return new Response('{"ok":true}'); };
  const r = await req({ request: post('https://mykola.pp.ua/api/request', form, `mk_d=${DID}; mk_s=user-tok`), env });
  assert.deepEqual(await r.json(), { ok: true });
  const ins = calls.find((c) => /INSERT INTO leads/.test(c.sql));
  assert.ok(ins.args.includes('Test Person') && ins.args.includes(DID) && ins.args.includes(USER) && ins.args.includes('/uk/?src=mdna_report&v=a'));
  assert.match(sent, /Lead #7/); assert.match(sent, /visit 3/); assert.match(sent, /did Managerial DNA/); assert.match(sent, /linkedin \/ post1/); assert.match(sent, /From page: \/uk\/\?src=mdna_report/);
  assert.ok(ins.args.includes('85.130.12.201') && ins.args.includes('A1 Bulgaria')); assert.match(sent, /Device: mobile · Android 14 · Chrome 131/); assert.match(sent, /Where: Sofia, Sofia-Capital, UA · A1 Bulgaria \(AS8866\) · IP 85\.130\.12\.201/);
  assert.ok(calls.some((c) => /UPDATE leads SET tg_ok/.test(c.sql) && c.args[0] === 1));
});
test('Telegram down: the stored lead still counts as sent (never lost), tg_ok = 0', async () => {
  calls.length = 0;
  globalThis.fetch = async () => new Response('{"ok":false,"description":"down"}', { status: 500 });
  const r = await req({ request: post('https://mykola.pp.ua/api/request', form, `mk_d=${DID}`), env });
  assert.deepEqual(await r.json(), { ok: true });
  assert.ok(calls.some((c) => /UPDATE leads SET tg_ok/.test(c.sql) && c.args[0] === 0));
});
