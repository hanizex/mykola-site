// Site-wide account service (owner, 3 Dec 2026): one sign-in for every feature of mykola.pages.dev (Express, Standard,
// Deep and whatever comes next). No passwords: Google or Telegram. It keeps only a random account id, a keyed hash of each
// linked provider's account id and hashed session tokens.
//
// Public routes (through the site's Pages function /api/auth/*, same site only, except the provider callbacks):
//   GET  /api/auth/me                     -> { signed_in, linked: [providers], available: { google, telegram } }
//   GET  /api/auth/<provider>/start?return=<path on this site>
//   GET  /api/auth/<provider>/callback    (the provider sends the person back here)
//   POST /api/auth/logout | /api/auth/logout-all | /api/auth/delete
//   POST /api/auth/service  with header authorization: Bearer <token>   (service accounts, only where SERVICE_SIGNIN="true")
//   POST /api/auth/service/ticket  same header, { "return": "/uk/account/" }  -> { url, expires_in } (testers only)
//   GET  /api/auth/service/redeem?ticket=<hex>   opens that tester's session in a browser: one use, 60 seconds
// Internal route (service binding only; the site never forwards it): any product asks "which account is this?"
//   GET  https://account/internal/session  with header x-session: <the mk_s cookie value>  -> { account_id, owner, role, service } or 401
// owner: true only for the account that holds the site owner's Google identity (secret OWNER_GOOGLE_HASH: the keyed hash
// of that identity as stored in identities; owner, 4 Dec 2026). role: 'superadmin' for that account; 'tester' or 'admin'
// for a service account (scripts/service-account.mjs); null for everyone else. The superadmin comes from the secret, so
// nothing in the database (and no service account) can remove or reduce it; a service account never holds an identity.
import { safeReturn, providersOn, pkcePair, googleAuthUrl, googleExchangeProfile, telegramProfile, telegramPage } from './providers.mjs';

const SESSION_COOKIE = 'mk_s';     // HttpOnly session for the whole site
const HINT_COOKIE = 'mk_in';       // readable "signed in" flag: pages ask /me only when it is set (no call per page view)
const STATE_COOKIE = 'mk_auth';            // one sign-in in progress, only for /api/auth
const SESSION_DAYS = 30;
const AUTH_TTL_MS = 10 * 60 * 1000;
const START_LIMIT = 20;                    // sign-in starts per IP in 10 minutes
const PROVIDERS = ['google', 'telegram'];

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const now = () => new Date().toISOString();
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmac(key, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s)));
}
const ipHash = (env, req) => hmac(env.ACCOUNT_PEPPER, `ip|${now().slice(0, 10)}|${req.headers.get('cf-connecting-ip') || 'local'}`);
function cookieOf(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([0-9a-f]{64})(?:;|$)`));
  return m ? m[1] : null;
}
const on = (env) => !!env.ACCOUNT_PEPPER && env.ACCOUNT_ENABLED !== 'false';
const available = (env) => (on(env) ? providersOn(env) : { google: false, telegram: false });
const sessionCookie = (v, maxAge) => `${SESSION_COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const hintCookie = (maxAge) => `${HINT_COOKIE}=${maxAge ? 1 : 0}; Path=/; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const stateCookie = (v, maxAge) => `${STATE_COOKIE}=${v}; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const signedOut = () => [sessionCookie('0'.repeat(64), 0), hintCookie(0)];

function json(data, status = 200, cookies = []) {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'private, no-store' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(JSON.stringify(data), { status, headers: h });
}
function back(url, to, cookies = []) {
  const h = new Headers({ location: new URL(to, url.origin).toString(), 'cache-control': 'no-store' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(null, { status: 302, headers: h });
}
const withFlag = (to, flag) => (to.includes('#') ? to : `${to}#signin=${flag}`);

// The account of a session token, or null (unknown, revoked, expired or deleted).
// A disabled service account has no working session.
async function accountOf(env, token) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const s = await env.DB.prepare(`SELECT s.account_id, s.expires_at, s.revoked_at, v.disabled_at FROM sessions s
    LEFT JOIN service_accounts v ON v.account_id = s.account_id WHERE s.token_hash = ?`).bind(await sha256(token)).first();
  return s && !s.revoked_at && !s.disabled_at && s.expires_at > now() ? s.account_id : null;
}
const serviceOf = (env, id) => env.DB.prepare('SELECT name, role, disabled_at FROM service_accounts WHERE account_id = ?').bind(id).first();
// superadmin (the owner's Google identity, from the secret) wins over anything stored. service: the service account's
// name (for the products' test-activity log), null for people.
async function roleOf(env, id) {
  if (await isOwnerAccount(env, id)) return { role: 'superadmin', service: null };
  const v = await serviceOf(env, id);
  return v && !v.disabled_at ? { role: v.role, service: v.name } : { role: null, service: null };
}
// The site owner: the account linked to the owner's Google identity. Without the secret nobody is the owner.
async function isOwnerAccount(env, id) {
  if (!/^[0-9a-f]{64}$/.test(env.OWNER_GOOGLE_HASH || '')) return false;
  return !!(await env.DB.prepare("SELECT 1 FROM identities WHERE account_id = ? AND provider = 'google' AND subject_hash = ?").bind(id, env.OWNER_GOOGLE_HASH).first());
}
async function newSession(env, accountId, days = SESSION_DAYS) {
  const token = randomHex(32), t = Date.now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), accountId, new Date(t).toISOString(), new Date(t + days * 86400e3).toISOString()).run();
  return token;
}
const linkedOf = async (env, accountId) => (await env.DB.prepare('SELECT provider FROM identities WHERE account_id = ? ORDER BY created_at').bind(accountId).all()).results.map((r) => r.provider);
// the sign-in email per provider (Google only today); only /me returns it, to the signed-in person themself
async function emailsOf(env, accountId) {
  try {
    const rows = (await env.DB.prepare('SELECT provider, email FROM identities WHERE account_id = ? AND email IS NOT NULL').bind(accountId).all()).results;
    return Object.fromEntries(rows.map((r) => [r.provider, r.email]));
  } catch (_) {
    return {};
  }
}
// premium (migrations 0006-0007): the active grant for one of this account's Google emails (latest end wins), or null
async function premiumOf(env, accountId) {
  try {
    const t = now();
    const r = await env.DB.prepare(`SELECT g.ends_at, g.greeting_uk, g.greeting_en FROM grants g JOIN identities i ON lower(i.email) = g.email
      WHERE i.account_id = ? AND g.plan = 'premium' AND g.starts_at <= ? AND g.ends_at > ? ORDER BY g.ends_at DESC LIMIT 1`).bind(accountId, t, t).first();
    return r ? { until: r.ends_at, greeting: r.greeting_uk || r.greeting_en ? { uk: r.greeting_uk || null, en: r.greeting_en || null } : null } : null;
  } catch (_) {
    return null;
  }
}
async function profileOf(env, accountId) {
  try {
    const r = await env.DB.prepare('SELECT display_name, avatar_url FROM accounts WHERE id = ?').bind(accountId).first();
    return { display_name: r?.display_name || null, avatar_url: r?.avatar_url || null };
  } catch (_) {
    return { display_name: null, avatar_url: null };
  }
}

async function me(env, req) {
  const id = await accountOf(env, cookieOf(req, SESSION_COOKIE));
  if (!id) return json({ signed_in: false, linked: [], available: available(env) }, 200, req.headers.get('cookie')?.includes(`${HINT_COOKIE}=1`) ? [hintCookie(0)] : []);
  const [{ role }, prof, premium] = await Promise.all([roleOf(env, id), profileOf(env, id), premiumOf(env, id)]);
  return json({ signed_in: true, owner: role === 'superadmin', linked: await linkedOf(env, id), emails: await emailsOf(env, id), display_name: prof.display_name, avatar_url: prof.avatar_url, premium_until: premium?.until || null, premium_greeting: premium?.greeting || null, available: available(env) });
}

async function start(env, req, url, provider) {
  if (!available(env)[provider]) return json({ error: 'not_found' }, 404);
  const ip = await ipHash(env, req), since = new Date(Date.now() - AUTH_TTL_MS).toISOString();
  await env.DB.prepare('DELETE FROM auth_states WHERE created_at < ?').bind(since).run();
  const n = await env.DB.prepare('SELECT count(*) AS n FROM auth_states WHERE ip_hash = ?').bind(ip).first();
  if (n.n >= START_LIMIT) return json({ error: 'too_many_attempts' }, 429);
  const state = randomHex(32), returnTo = safeReturn(url.searchParams.get('return'));
  let current = await accountOf(env, cookieOf(req, SESSION_COOKIE));   // signed in: the provider is added to this account
  if (current && await serviceOf(env, current)) current = null;          // never to a service account (a new person account)
  const pk = provider === 'google' ? await pkcePair() : null;
  await env.DB.prepare('INSERT INTO auth_states (state_hash, provider, account_id, return_to, verifier, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(await sha256('a|' + state), provider, current, returnTo, pk ? pk.verifier : null, ip, now()).run();
  const cookie = stateCookie(state, AUTH_TTL_MS / 1000);
  const callback = `${url.origin}/api/auth/${provider}/callback`;
  if (provider === 'google') return back(url, googleAuthUrl(env, { redirectUri: callback, state, challenge: pk.challenge }), [cookie]);
  const lang = /^\/uk(\/|$|[?#])/.test(returnTo) ? 'uk' : 'en';
  return new Response(telegramPage(env, { authUrl: callback, lang }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': cookie,
    'content-security-policy': "default-src 'none'; script-src https://telegram.org; frame-src https://oauth.telegram.org; style-src 'unsafe-inline'; img-src https://telegram.org data:" } });
}

async function callback(env, req, url, provider) {
  if (!available(env)[provider]) return json({ error: 'not_found' }, 404);
  const state = cookieOf(req, STATE_COOKIE), clear = stateCookie('0', 0);
  const fail = (to = '/') => back(url, withFlag(to, 'failed'), [clear]);
  if (!state) return fail();
  if (provider === 'google' && url.searchParams.get('state') !== state) return fail();   // the start and the callback in one browser
  const key = await sha256('a|' + state);
  const st = await env.DB.prepare('SELECT * FROM auth_states WHERE state_hash = ? AND provider = ?').bind(key, provider).first();
  await env.DB.prepare('DELETE FROM auth_states WHERE state_hash = ?').bind(key).run();   // one use
  if (!st || Date.parse(st.created_at) < Date.now() - AUTH_TTL_MS) return fail(st ? st.return_to : '/');
  let prof = null;
  try {
    prof = provider === 'google'
      ? (url.searchParams.get('code') ? await googleExchangeProfile(env, { code: url.searchParams.get('code'), verifier: st.verifier, redirectUri: `${url.origin}/api/auth/google/callback` }) : null)
      : await telegramProfile(url.searchParams, env.TELEGRAM_BOT_TOKEN);
  } catch (e) { prof = null; }
  if (!prof || !prof.sub) return fail(st.return_to);
  const accountId = await linkIdentity(env, provider, prof.sub, st.account_id, { name: prof.name, picture: prof.picture, email: prof.email || null });
  // a new session on every sign-in; the session this browser had before ends
  const old = cookieOf(req, SESSION_COOKIE);
  if (old) await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').bind(now(), await sha256(old)).run();
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(new Date(Date.now() - 86400e3).toISOString()).run();
  const token = await newSession(env, accountId);
  return back(url, withFlag(st.return_to, 'ok'), [clear, sessionCookie(token, SESSION_DAYS * 86400), hintCookie(SESSION_DAYS * 86400)]);
}

// The identity's own account wins (a returning person gets their account). A new identity joins the account this browser
// is signed in to (a second provider for the same person), or a new account.
async function linkIdentity(env, provider, subject, current, prof = {}) {
  const h = await hmac(env.ACCOUNT_PEPPER, `${provider}|${subject}`), t = now();
  const dn = prof.name || null, av = prof.picture || null, em = prof.email || null;
  const row = await env.DB.prepare('SELECT account_id FROM identities WHERE provider = ? AND subject_hash = ?').bind(provider, h).first();
  if (row) {
    await env.DB.batch([
      env.DB.prepare('UPDATE identities SET last_used_at = ?, email = COALESCE(?, email) WHERE provider = ? AND subject_hash = ?').bind(t, em, provider, h),
      env.DB.prepare("UPDATE accounts SET last_seen_at = ?, display_name = COALESCE(NULLIF(display_name, ''), ?), avatar_url = COALESCE(?, avatar_url) WHERE id = ?").bind(t, dn, av, row.account_id),
    ]);
    return row.account_id;
  }
  const exists = current ? await env.DB.prepare('SELECT 1 FROM accounts WHERE id = ?').bind(current).first() : null;
  const id = exists ? current : randomHex(16);
  const ops = [env.DB.prepare('INSERT INTO identities (provider, subject_hash, account_id, created_at, last_used_at, email) VALUES (?, ?, ?, ?, ?, ?)').bind(provider, h, id, t, t, em)];
  ops.unshift(exists
    ? env.DB.prepare("UPDATE accounts SET last_seen_at = ?, display_name = COALESCE(NULLIF(display_name, ''), ?), avatar_url = COALESCE(?, avatar_url) WHERE id = ?").bind(t, dn, av, id)
    : env.DB.prepare('INSERT INTO accounts (id, created_at, last_seen_at, display_name, avatar_url) VALUES (?, ?, ?, ?, ?)').bind(id, t, t, dn, av));
  await env.DB.batch(ops);
  return id;
}

// Service account sign-in (tests): the token from scripts/service-account.mjs, only where SERVICE_SIGNIN is "true".
// A 1-day session; the hint cookie is set too, so pages behave as signed in.
const SERVICE_DAYS = 1;
async function serviceSignIn(env, req) {
  if (env.SERVICE_SIGNIN !== 'true') return json({ error: 'not_found' }, 404);
  const m = (req.headers.get('authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  const v = m ? await env.DB.prepare('SELECT account_id, role, disabled_at FROM service_accounts WHERE token_hash = ?').bind(await sha256('svc|' + m[1])).first() : null;
  if (!v || v.disabled_at) return json({ error: 'unauthorized' }, 401);
  await env.DB.prepare('UPDATE accounts SET last_seen_at = ? WHERE id = ?').bind(now(), v.account_id).run();
  const token = await newSession(env, v.account_id, SERVICE_DAYS);
  return json({ ok: true, role: v.role }, 200, [sessionCookie(token, SERVICE_DAYS * 86400), hintCookie(SERVICE_DAYS * 86400)]);
}

// One-time browser sign-in for testers (owner, 25 Dec 2026): the agent asks for a ticket with its token outside the browser,
// then opens the link, so the token itself never enters a browser. Testers only: no admin accounts, and a person account
// has no service row at all. Tickets live in auth_states (provider 'service', only the hash is stored) and are deleted on use.
const TICKET_TTL_MS = 60 * 1000;
const TICKET_LIMIT = 10;                    // unused tickets plus new sessions per tester account in 60 seconds
const QA_TAGS = { claude: 'claude', anty: 'anty', che: 'che' };   // site.js QA_NAMES: visits of these browsers never count as real
async function serviceTicket(env, req) {
  if (env.SERVICE_SIGNIN !== 'true') return json({ error: 'not_found' }, 404);
  const m = (req.headers.get('authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
  const v = m ? await env.DB.prepare('SELECT account_id, name, role, disabled_at FROM service_accounts WHERE token_hash = ?').bind(await sha256('svc|' + m[1])).first() : null;
  if (!v || v.disabled_at) return json({ error: 'unauthorized' }, 401);
  if (v.role !== 'tester') return json({ error: 'testers_only' }, 403);
  const since = new Date(Date.now() - TICKET_TTL_MS).toISOString();
  await env.DB.prepare("DELETE FROM auth_states WHERE provider = 'service' AND created_at < ?").bind(since).run();
  const n = await env.DB.prepare(`SELECT (SELECT count(*) FROM auth_states WHERE provider = 'service' AND account_id = ?1)
    + (SELECT count(*) FROM sessions WHERE account_id = ?1 AND created_at >= ?2) AS n`).bind(v.account_id, since).first();
  if (n.n >= TICKET_LIMIT) return json({ error: 'too_many_attempts' }, 429);
  const b = await req.json().catch(() => null);
  const to = new URL(safeReturn((b && b.return) || '/uk/challenge/express/'), 'https://site.invalid');
  const tag = QA_TAGS[v.name.split('-')[0]];
  if (tag) to.searchParams.set('qa', tag);
  const ticket = randomHex(32);
  await env.DB.prepare("INSERT INTO auth_states (state_hash, provider, account_id, return_to, verifier, ip_hash, created_at) VALUES (?, 'service', ?, ?, NULL, 'service', ?)")
    .bind(await sha256('t|' + ticket), v.account_id, to.pathname + to.search + to.hash, now()).run();
  return json({ url: `/api/auth/service/redeem?ticket=${ticket}`, expires_in: TICKET_TTL_MS / 1000 });
}
async function serviceRedeem(env, req, url) {
  if (env.SERVICE_SIGNIN !== 'true') return json({ error: 'not_found' }, 404);
  const ticket = url.searchParams.get('ticket') || '';
  if (!/^[0-9a-f]{64}$/.test(ticket)) return json({ error: 'invalid_ticket' }, 401);
  // a browser where a person is signed in is never switched to a test account; the ticket stays unused
  const old = cookieOf(req, SESSION_COOKIE), current = await accountOf(env, old);
  if (current && !(await serviceOf(env, current))) return json({ error: 'person_signed_in' }, 403);
  const st = await env.DB.prepare("DELETE FROM auth_states WHERE state_hash = ? AND provider = 'service' RETURNING account_id, return_to, created_at").bind(await sha256('t|' + ticket)).first();   // one use, also for two requests at once
  if (!st || Date.parse(st.created_at) < Date.now() - TICKET_TTL_MS) return json({ error: 'invalid_ticket' }, 401);
  const v = await serviceOf(env, st.account_id);
  if (!v || v.disabled_at || v.role !== 'tester') return json({ error: 'testers_only' }, 403);
  if (current) await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL').bind(now(), await sha256(old)).run();
  await env.DB.prepare('UPDATE accounts SET last_seen_at = ? WHERE id = ?').bind(now(), st.account_id).run();
  const token = await newSession(env, st.account_id, SERVICE_DAYS);
  const res = back(url, st.return_to, [sessionCookie(token, SERVICE_DAYS * 86400), hintCookie(SERVICE_DAYS * 86400)]);
  res.headers.set('referrer-policy', 'no-referrer');
  return res;
}

async function logout(env, req, scope) {
  const token = cookieOf(req, SESSION_COOKIE);
  const id = await accountOf(env, token);
  if (id && scope === 'delete' && await serviceOf(env, id)) return json({ error: 'service_account' }, 403);   // a test must not remove its own account (service-account.mjs does)
  if (id && scope === 'all') await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now(), id).run();
  else if (token) await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?').bind(now(), await sha256(token)).run();
  if (id && scope === 'delete') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id),
      env.DB.prepare('DELETE FROM identities WHERE account_id = ?').bind(id),
      env.DB.prepare('DELETE FROM auth_states WHERE account_id = ?').bind(id),
      env.DB.prepare('DELETE FROM service_accounts WHERE account_id = ?').bind(id),
      env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(id),
    ]);
  }
  return json({ ok: true }, 200, signedOut());
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      // internal: only through a service binding (the site's Pages function forwards /api/auth/* only)
      if (url.pathname === '/internal/session' && req.method === 'GET') {
        const id = on(env) ? await accountOf(env, req.headers.get('x-session')) : null;
        if (!id) return json({ error: 'no_session' }, 401);
        const [{ role, service }, prof, premium] = await Promise.all([roleOf(env, id), profileOf(env, id), premiumOf(env, id)]);
        return json({ account_id: id, owner: role === 'superadmin', role, service, display_name: prof.display_name, avatar_url: prof.avatar_url, premium_until: premium?.until || null });
      }
      const path = url.pathname.startsWith('/api/auth/') ? url.pathname.slice('/api/auth'.length).replace(/\/+$/, '') : null;
      if (!path) return json({ error: 'not_found' }, 404);
      if (path === '/me' && req.method === 'GET') return on(env) ? await me(env, req) : json({ signed_in: false, linked: [], available: available(env) });
      const m = path.match(/^\/([a-z]+)\/(start|callback)$/);
      if (m && PROVIDERS.includes(m[1]) && req.method === 'GET') return await (m[2] === 'start' ? start : callback)(env, req, url, m[1]);
      if (path === '/service/redeem' && req.method === 'GET' && on(env)) return await serviceRedeem(env, req, url);
      if (req.method === 'POST' && on(env)) {
        if (path === '/logout') return await logout(env, req, 'this');
        if (path === '/logout-all') return await logout(env, req, 'all');
        if (path === '/delete') return await logout(env, req, 'delete');
        if (path === '/service') return await serviceSignIn(env, req);
        if (path === '/service/ticket') return await serviceTicket(env, req);
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      console.error('account error', e && e.stack || e);
      return json({ error: 'server_error' }, 500);
    }
  },
};
