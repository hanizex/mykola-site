// Account service API tests (run by scripts/test.mjs against a local Worker; ACCOUNT_BASE is its address).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';

const BASE = process.env.ACCOUNT_BASE || 'http://127.0.0.1:8791';
const req = async (method, path, headers = {}) => {
  const r = await fetch(BASE + path, { method, headers, redirect: 'manual' });
  const text = await r.text();
  let body = null; try { body = JSON.parse(text); } catch {}
  return { status: r.status, headers: r.headers, text, body, location: r.headers.get('location') || '' };
};
const cookies = (h) => (h.getSetCookie ? h.getSetCookie() : []).map((c) => c.split(';')[0]);
const cookieVal = (h, name) => cookies(h).find((c) => c.startsWith(name + '='));
const tgParams = (id, token = 'local-test-bot-token') => {
  const d = { id: String(id), first_name: 'Test', auth_date: String(Math.floor(Date.now() / 1000)) };
  const check = Object.keys(d).sort().map((k) => `${k}=${d[k]}`).join('\n');
  return new URLSearchParams({ ...d, hash: createHmac('sha256', createHash('sha256').update(token).digest()).update(check).digest('hex') });
};
let ipN = 0; const ip = () => `10.1.0.${++ipN}`;
// One sign-in round trip. `session` = the browser's mk_s cookie (or none). Returns the new mk_s cookie and the redirect.
async function signIn(provider, id, { session, ret = '/challenge/express/' } = {}) {
  const h = { 'cf-connecting-ip': ip(), ...(session ? { cookie: session } : {}) };
  const st = await req('GET', `/api/auth/${provider}/start?return=${encodeURIComponent(ret)}`, h);
  const state = cookieVal(st.headers, 'mk_auth');
  assert.ok(state, 'state cookie');
  const cookie = [state, session].filter(Boolean).join('; ');
  let cb;
  if (provider === 'google') {
    assert.equal(st.status, 302);
    const u = new URL(st.location);
    assert.equal(u.origin, 'https://accounts.example');
    assert.equal(u.searchParams.get('scope'), 'openid profile email');
    assert.equal(u.searchParams.get('redirect_uri'), `${BASE}/api/auth/google/callback`);
    cb = await req('GET', `/api/auth/google/callback?code=${id}&state=${u.searchParams.get('state')}`, { cookie });
  } else {
    assert.equal(st.status, 200);
    assert.match(st.text, /data-telegram-login="TestLoginBot"/);
    assert.match(st.text, new RegExp(`data-auth-url="${BASE}/api/auth/telegram/callback"`));
    cb = await req('GET', '/api/auth/telegram/callback?' + tgParams(id), { cookie });
  }
  assert.equal(cb.status, 302);
  return { session: cookieVal(cb.headers, 'mk_s'), hint: cookieVal(cb.headers, 'mk_in'), location: cb.location, all: cookies(cb.headers) };
}
const me = async (session) => (await req('GET', '/api/auth/me', session ? { cookie: session } : {})).body;
const accountId = async (session) => {
  const r = await req('GET', '/internal/session', { 'x-session': (session || '').split('=')[1] || '' });
  return r.status === 200 ? r.body.account_id : null;
};

test('signed out: /me says so and lists the available providers; internal lookup refuses', async () => {
  assert.deepEqual(await me(), { signed_in: false, linked: [], available: { google: true, telegram: true } });
  assert.equal((await req('GET', '/internal/session')).status, 401);
  assert.equal((await req('GET', '/internal/session', { 'x-session': 'f'.repeat(64) })).status, 401);
  assert.equal((await req('GET', '/api/auth/apple/start')).status, 404, 'unknown provider');
  assert.equal((await req('GET', '/api/auth/me', {})).headers.get('cache-control'), 'private, no-store');
});

test('Telegram sign-in: a site-wide session and a readable hint; the return path keeps its hash', async () => {
  const r = await signIn('telegram', 1001, { ret: '/uk/challenge/express/#a=' + 'a'.repeat(32) });
  assert.equal(r.location, `${BASE}/uk/challenge/express/#a=${'a'.repeat(32)}`, 'own hash kept, no flag added');
  assert.match(r.session, /^mk_s=[0-9a-f]{64}$/);
  assert.equal(r.hint, 'mk_in=1');
  assert.ok(r.all.includes('mk_auth=0'), 'state cookie cleared');
  const m = await me(r.session);
  assert.equal(m.signed_in, true); assert.deepEqual(m.linked, ['telegram']);
  assert.match(await accountId(r.session), /^[0-9a-f]{32}$/);
});

test('Google added to a signed-in account; Google alone on another browser opens the same account', async () => {
  const t = await signIn('telegram', 2002, { ret: '/' });
  assert.equal(t.location, `${BASE}/#signin=ok`);
  const id = await accountId(t.session);
  const g = await signIn('google', 'g-2002', { session: t.session, ret: '/blog/' });
  assert.equal(g.location, `${BASE}/blog/#signin=ok`);
  assert.equal(await accountId(g.session), id, 'same account');
  assert.deepEqual((await me(g.session)).linked, ['telegram', 'google']);
  assert.deepEqual((await me(g.session)).emails, { google: 'g-2002@example.com' }, 'the Google email, only on /me');
  assert.equal(await accountId(t.session), null, 'the session before sign-in ended');
  const other = await signIn('google', 'g-2002');
  assert.equal(await accountId(other.session), id, 'returning person, another browser');
});

test('a forged, replayed, foreign or stateless callback fails; bad return paths go home', async () => {
  const st = await req('GET', '/api/auth/telegram/start', { 'cf-connecting-ip': ip() });
  const state = cookieVal(st.headers, 'mk_auth');
  const forged = tgParams(3003); forged.set('id', '1');
  assert.equal((await req('GET', '/api/auth/telegram/callback?' + forged, { cookie: state })).location, `${BASE}/#signin=failed`);
  assert.equal((await req('GET', '/api/auth/telegram/callback?' + tgParams(3003), { cookie: state })).location, `${BASE}/#signin=failed`, 'state used once');
  assert.equal((await req('GET', '/api/auth/telegram/callback?' + tgParams(3003))).location, `${BASE}/#signin=failed`, 'no state cookie');
  assert.equal((await req('GET', '/api/auth/telegram/callback?' + tgParams(3003, 'other-bot'), { cookie: cookieVal((await req('GET', '/api/auth/telegram/start', { 'cf-connecting-ip': ip() })).headers, 'mk_auth') })).location,
    `${BASE}/#signin=failed`, 'another bot');
  // Google: the state in the URL must match the cookie, and a refused code fails
  const gs = await req('GET', '/api/auth/google/start?return=/cv/', { 'cf-connecting-ip': ip() });
  const gstate = new URL(gs.location).searchParams.get('state');
  assert.equal((await req('GET', `/api/auth/google/callback?code=x&state=${'0'.repeat(64)}`, { cookie: cookieVal(gs.headers, 'mk_auth') })).location, `${BASE}/#signin=failed`);
  const gs2 = await req('GET', '/api/auth/google/start?return=/cv/', { 'cf-connecting-ip': ip() });
  assert.equal((await req('GET', `/api/auth/google/callback?code=bad&state=${new URL(gs2.location).searchParams.get('state')}`, { cookie: cookieVal(gs2.headers, 'mk_auth') })).location, `${BASE}/cv/#signin=failed`);
  assert.ok(gstate);
  for (const bad of ['https://evil.example/', '//evil.example/', '/api/auth/logout'])
    assert.equal((await signIn('telegram', 3004, { ret: bad })).location, `${BASE}/#signin=ok`, bad);
});

test('sign-in starts are limited per IP', async () => {
  const h = { 'cf-connecting-ip': '10.9.9.9' };
  for (let i = 0; i < 20; i++) assert.equal((await req('GET', '/api/auth/telegram/start', h)).status, 200);
  assert.equal((await req('GET', '/api/auth/telegram/start', h)).status, 429);
  assert.equal((await req('GET', '/api/auth/telegram/start', { 'cf-connecting-ip': '10.9.9.8' })).status, 200, 'another IP is not affected');
});

test('sign out here, sign out everywhere, delete the account', async () => {
  const a = await signIn('telegram', 4004), b = await signIn('telegram', 4004);
  const id = await accountId(a.session);
  assert.equal(await accountId(b.session), id);
  const out = await req('POST', '/api/auth/logout', { cookie: a.session });
  assert.ok(cookies(out.headers).includes('mk_in=0'));
  assert.equal(await accountId(a.session), null); assert.equal(await accountId(b.session), id, 'other device still signed in');
  const c = await signIn('telegram', 4004);
  await req('POST', '/api/auth/logout-all', { cookie: c.session });
  assert.equal(await accountId(b.session), null); assert.equal(await accountId(c.session), null);
  const d = await signIn('telegram', 4004);
  assert.equal(await accountId(d.session), id);
  await req('POST', '/api/auth/delete', { cookie: d.session });
  assert.equal(await accountId(d.session), null);
  const e = await signIn('telegram', 4004);
  assert.notEqual(await accountId(e.session), id, 'after deletion the same Telegram account starts a new account');
  const stale = await req('GET', '/api/auth/me', { cookie: 'mk_in=1; ' + d.session });
  assert.equal(stale.body.signed_in, false); assert.ok(cookies(stale.headers).includes('mk_in=0'), 'a stale hint is cleared');
});

test('owner flag: only the account with the owner\'s Google identity, also after Telegram is added; nobody else', async () => {
  const flag = async (session) => (await req('GET', '/internal/session', { 'x-session': session.split('=')[1] })).body.owner;
  const o = await signIn('google', 'g-owner');
  assert.equal(await flag(o.session), true);
  const t = await signIn('telegram', 7007, { session: o.session });
  assert.equal(await flag(t.session), true, 'same account, another provider');
  assert.equal(await flag((await signIn('google', 'g-someone')).session), false);
  assert.equal(await flag((await signIn('telegram', 7008)).session), false);
  assert.equal((await me(o.session)).owner, undefined, 'the public /me does not say who the owner is');
});

test('service accounts: token sign-in, roles, disabled, never the owner, never linked to a provider', async () => {
  const svcIn = (tok, extra = {}) => req('POST', '/api/auth/service', { authorization: 'Bearer ' + tok, 'cf-connecting-ip': ip(), ...extra });
  const info = async (session) => (await req('GET', '/internal/session', { 'x-session': session.split('=')[1] })).body;
  assert.equal((await svcIn('0'.repeat(64))).status, 401, 'unknown token');
  assert.equal((await svcIn(process.env.SVC_OFF)).status, 401, 'disabled account');
  assert.equal((await req('POST', '/api/auth/service', { authorization: 'Bearer short' })).status, 401);
  const t = await svcIn(process.env.SVC_TESTER);
  assert.equal(t.status, 200); assert.equal(t.body.role, 'tester');
  const ts = cookieVal(t.headers, 'mk_s');
  assert.match(t.headers.get('set-cookie'), /Max-Age=86400/, 'a one-day session');
  assert.deepEqual(await info(ts), { account_id: '1'.repeat(32), owner: false, role: 'tester', service: 'test-tester', display_name: null, avatar_url: null, premium_until: null });
  const a = await svcIn(process.env.SVC_ADMIN);
  assert.deepEqual(await info(cookieVal(a.headers, 'mk_s')), { account_id: '2'.repeat(32), owner: false, role: 'admin', service: 'test-admin', display_name: null, avatar_url: null, premium_until: null });
  // signed in as a service account, a Google sign-in (even the owner's) makes a separate person account
  const o = await signIn('google', 'g-owner', { session: ts });
  const oi = await info(o.session);
  assert.equal(oi.role, 'superadmin'); assert.equal(oi.owner, true); assert.equal(oi.service, null);
  assert.notEqual(oi.account_id, '1'.repeat(32), 'the owner identity never joins a service account');
  const fresh = await svcIn(process.env.SVC_TESTER);
  assert.equal((await info(cookieVal(fresh.headers, 'mk_s'))).role, 'tester', 'the service account is unchanged');
  // a person (not superadmin) has no role
  assert.equal((await info((await signIn('google', 'g-plain')).session)).role, null);
});

test('browser ticket: testers only, one use, 60 seconds, never over a person\'s session', async () => {
  const post = (tok, body) => fetch(BASE + '/api/auth/service/ticket', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
    .then(async (r) => ({ status: r.status, body: await r.json() }));
  const info = async (session) => { const r = await req('GET', '/internal/session', { 'x-session': session.split('=')[1] }); return r.status === 200 ? r.body : null; };
  const link = (c) => '/api/auth/service/redeem?ticket=' + c.repeat(64);
  assert.equal((await post('0'.repeat(64))).status, 401, 'unknown token');
  assert.equal((await post(process.env.SVC_OFF)).status, 401, 'disabled account');
  assert.equal((await post(process.env.SVC_ADMIN)).status, 403, 'an admin account gets no ticket');
  const person = await signIn('google', 'g-ticket');
  assert.equal((await fetch(BASE + '/api/auth/service/ticket', { method: 'POST', headers: { cookie: person.session } })).status, 401, 'a session is not enough');
  const t = await post(process.env.SVC_TESTER, { return: '/uk/account/?tab=1' });
  assert.equal(t.status, 200); assert.equal(t.body.expires_in, 60);
  assert.match(t.body.url, /^\/api\/auth\/service\/redeem\?ticket=[0-9a-f]{64}$/);
  // a person's browser is refused and keeps its session; the ticket still works elsewhere, once
  const refused = await req('GET', t.body.url, { cookie: person.session });
  assert.equal(refused.status, 403); assert.deepEqual(cookies(refused.headers), []);
  assert.equal((await me(person.session)).signed_in, true);
  const two = await Promise.all([req('GET', t.body.url), req('GET', t.body.url)]);
  assert.deepEqual(two.map((r) => r.status).sort(), [302, 401], 'one use, also for two requests at once');
  const ok = two.find((r) => r.status === 302);
  assert.equal(ok.location, BASE + '/uk/account/?tab=1');
  for (const c of ok.headers.getSetCookie().filter((x) => x.startsWith('mk_s='))) assert.match(c, /HttpOnly; Secure; SameSite=Lax; Max-Age=86400/);
  const s1 = cookieVal(ok.headers, 'mk_s'), i1 = await info(s1);
  assert.equal(i1.service, 'test-tester'); assert.equal(i1.role, 'tester'); assert.equal(i1.owner, false);
  assert.equal((await req('POST', '/api/auth/delete', { cookie: s1 })).status, 403, 'a tester cannot delete its own account');
  assert.equal((await info(s1)).service, 'test-tester');
  // signed in as a tester: a new ticket replaces the session; other sites are not a return path
  const b = await post(process.env.SVC_TESTER, { return: 'https://evil.example/' });
  const again = await req('GET', b.body.url, { cookie: s1 });
  assert.equal(again.location, BASE + '/');
  assert.equal(await info(s1), null, 'the earlier tester session ended');
  assert.equal((await post(process.env.SVC_TESTER)).status, 200, 'no body: the default page');
  assert.equal((await req('GET', link('1'))).status, 401, 'expired');
  assert.equal((await req('GET', link('2'))).status, 403, 'an admin account never signs in with a ticket');
  assert.equal((await req('GET', link('3'))).status, 401, 'unknown');
  assert.equal((await req('GET', '/api/auth/service/redeem?ticket=x')).status, 401);
  assert.equal((await req('POST', link('3'))).status, 404);
  const many = []; for (let i = 0; i < 11; i++) many.push((await post(process.env.SVC_BUSY)).status);
  assert.deepEqual(many, [...Array(10).fill(200), 429], 'ten a minute');
});

test('premium grant: by Google email, only while active, on /me and the internal lookup', async () => {
  const info = async (session) => (await req('GET', '/internal/session', { 'x-session': session.split('=')[1] })).body;
  const p = await signIn('google', 'g-prem');
  const until = (await info(p.session)).premium_until;
  assert.ok(until && until > new Date().toISOString(), 'active grant');
  assert.equal((await me(p.session)).premium_until, until);
  assert.deepEqual((await me(p.session)).premium_greeting, { uk: 'Вітаємо', en: 'Congrats' }, 'the greeting, only on /me');
  assert.equal((await info(p.session)).premium_greeting, undefined);
  for (const who of ['g-old', 'g-later', 'g-none']) assert.equal((await info((await signIn('google', who)).session)).premium_until, null, who);
  assert.equal((await info((await signIn('telegram', 7007)).session)).premium_until, null, 'no Google email, no grant');
});
