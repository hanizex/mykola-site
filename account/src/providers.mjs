// Sign-in providers for the site-wide account (owner, 3 Dec 2026): Google (OpenID Connect, code flow with PKCE, scope
// openid profile email) and Telegram Login. Each gives a stable account id; Google also the name, photo and email.
// 9 Dec 2026 (owner): the Google email is kept so the account page can show which address a person signed in with;
// it is shown only to that person, never on cards, public links or to other features.

// Where a sign-in may return: a path on this site (with an optional query and hash), never another site, never /api/.
export function safeReturn(value) {
  const v = String(value || '');
  const ok = /^\/(?!\/)[A-Za-z0-9\-._~\/%]*(\?[A-Za-z0-9\-._~=&%+]*)?(#[A-Za-z0-9\-._~=&%+]*)?$/.test(v) && v.length <= 300
    && !/(^|\/)\.\.?(\/|$|[?#])/.test(v.split(/[?#]/)[0]) && !/^\/api(\/|$)/.test(v);
  return ok ? v : '/';
}

export const providersOn = (env) => ({
  google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  telegram: !!(env.TELEGRAM_BOT_USERNAME && env.TELEGRAM_BOT_TOKEN),
});

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function pkcePair() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', enc.encode(verifier)));
  return { verifier, challenge };
}

// Google: the authorization URL (openid profile email: stable account id, display name, avatar, verified email) and id_token checks.
export function googleAuthUrl(env, { redirectUri, state, challenge }) {
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code', scope: 'openid profile email',
    state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  return `${env.GOOGLE_AUTH_BASE || 'https://accounts.google.com'}/o/oauth2/v2/auth?${q}`;
}
const cleanName = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : null);
// a verified address only, lower-cased, at most 254 characters
export const cleanEmail = (v, verified) => (verified === true || verified === 'true') && typeof v === 'string' && /^[^\s@<>"']{1,64}@[^\s@<>"']{3,189}$/.test(v.trim()) ? v.trim().toLowerCase() : null;
const cleanAvatar = (v) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]{8,500}$/.test(v.trim()) ? v.trim() : null);
// The id_token comes straight from Google's token endpoint over TLS (code flow), so its claims are checked, not its
// signature (OpenID Connect Core 3.1.3.7, point 6).
export function googleProfile(idToken, clientId, nowSec = Math.floor(Date.now() / 1000)) {
  const part = String(idToken || '').split('.')[1];
  if (!part) return null;
  let c;
  // atob gives one char per byte: decode the bytes as UTF-8, or Cyrillic names arrive garbled ("Ð¥Ð°Ð½...").
  try { c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0)))); } catch { return null; }
  const issOk = c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com';
  const audOk = c.aud === clientId || (Array.isArray(c.aud) && c.aud.includes(clientId));
  if (!(issOk && audOk && typeof c.exp === 'number' && c.exp > nowSec && typeof c.sub === 'string' && c.sub)) return null;
  return { sub: c.sub, name: cleanName(c.name || [c.given_name, c.family_name].filter(Boolean).join(' ')), picture: cleanAvatar(c.picture), email: cleanEmail(c.email, c.email_verified) };
}
export function googleSubject(idToken, clientId, nowSec = Math.floor(Date.now() / 1000)) {
  const p = googleProfile(idToken, clientId, nowSec);
  return p ? p.sub : null;
}
export async function googleExchangeProfile(env, { code, verifier, redirectUri }, fetcher = fetch) {
  const r = await fetcher(`${env.GOOGLE_TOKEN_BASE || 'https://oauth2.googleapis.com'}/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri,
      grant_type: 'authorization_code', code_verifier: verifier }),
  });
  if (!r.ok) return null;
  const d = await r.json();
  return googleProfile(d.id_token, env.GOOGLE_CLIENT_ID);
}
export async function googleExchange(env, opts, fetcher = fetch) {
  const p = await googleExchangeProfile(env, opts, fetcher);
  return p ? p.sub : null;
}

// Telegram Login: the fields Telegram signs, the check string and the HMAC with SHA-256(bot token) as the key.
const TG_FIELDS = ['auth_date', 'first_name', 'id', 'last_name', 'photo_url', 'username'];
export async function telegramProfile(params, botToken, nowSec = Math.floor(Date.now() / 1000)) {
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash) || !botToken) return null;
  const check = TG_FIELDS.filter((k) => params.has(k)).map((k) => `${k}=${params.get(k)}`).join('\n');
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(botToken)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mine = hex(await crypto.subtle.sign('HMAC', key, enc.encode(check)));
  let d = mine.length ^ hash.length; for (let i = 0; i < mine.length; i++) d |= mine.charCodeAt(i) ^ hash.charCodeAt(i);
  const age = nowSec - Number(params.get('auth_date'));
  if (!(d === 0 && age >= 0 && age < 86400 && /^\d+$/.test(params.get('id') || ''))) return null;
  const full = [params.get('first_name'), params.get('last_name')].filter(Boolean).join(' ').trim();
  return { sub: params.get('id'), name: cleanName(full || params.get('username')), picture: cleanAvatar(params.get('photo_url')) };
}
export async function telegramSubject(params, botToken, nowSec = Math.floor(Date.now() / 1000)) {
  const p = await telegramProfile(params, botToken, nowSec);
  return p ? p.sub : null;
}

// The page that shows Telegram's own login button (it must be served from the domain set with /setdomain).
export function telegramPage(env, { authUrl, lang }) {
  const t = lang === 'uk' ? { h: 'Увійти через Telegram', p: 'Telegram передає лише ваш ідентифікатор. Ми зберігаємо тільки його зашифрований відбиток.' }
    : { h: 'Sign in with Telegram', p: 'Telegram shares only your account id. We store only a scrambled form of it.' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html lang="${lang === 'uk' ? 'uk' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(t.h)}</title><style>body{font:16px system-ui,sans-serif;background:#0b1020;color:#e6edf3;display:grid;place-items:center;min-height:100vh;margin:0}main{max-width:360px;padding:24px;text-align:center}p{color:#94a3b8;font-size:14px}</style></head>
<body><main><h1 style="font-size:20px">${esc(t.h)}</h1>
<script async src="https://telegram.org/js/telegram-widget.js?22" data-telegram-login="${esc(env.TELEGRAM_BOT_USERNAME)}" data-size="large" data-auth-url="${esc(authUrl)}" data-request-access=""></script>
<p>${esc(t.p)}</p></main></body></html>`;
}
