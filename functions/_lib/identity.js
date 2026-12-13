// Who is this? (owner, 12 Dec 2026: "a person signed in on several devices is one person; several people on one device are
// different people; we need first visit vs return for the funnel, CAC and LTV").
//
// Three levels, from strongest to weakest:
//   aid  - the site account (mykola-account), from the sign-in cookie mk_s. The same person on every device where they
//          signed in. Two people sharing one browser are told apart as soon as they sign in.
//   did  - this browser: a random id in the first-party cookie mk_d (HttpOnly, 395 days, set by the server, so Safari's
//          7-day cap on script cookies does not apply). Set only with consent where the law asks for it (EU, EEA, UK,
//          Switzerland, unknown country) and never after "Decline". Without it: the old daily hash (vid) only.
//   sid  - one browser tab session (sessionStorage), so visits can be counted.
// role: 'owner' (the superadmin account, or a browser marked with ?me=1), 'tester' (Claude, Anty, Che service accounts or a
// ?qa= browser), '' for everyone else. Owner and tester activity is stored like everyone's, and left out of business numbers.
// Never stored: IP addresses, MAC addresses (browsers do not expose them), names in events.

export const ASK = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',            // EU
  'IS', 'LI', 'NO',                                    // EEA
  'GB', 'CH',                                          // UK, Switzerland
]);
export const askConsent = (cc) => !cc || cc === 'XX' || cc === 'T1' || ASK.has(cc);

export const DEVICE_COOKIE = 'mk_d';
const DEVICE_DAYS = 395;
const ID_RE = /^[0-9a-f]{32}$/;

export function readCookies(request) {
  const out = {};
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

// consent: the page's stored answer ('granted' | 'denied' | '') ; qa browsers are ours and always get a device id
export function deviceAllowed({ cc, consent, qa }) {
  if (qa) return true;
  if (consent === 'denied') return false;
  return consent === 'granted' || !askConsent(cc);
}

// Returns { did, setCookie }: the existing id, a new one (with the Set-Cookie header value) or '' (and a clearing header
// when an id exists but is no longer allowed, e.g. after "Decline").
export function deviceId(request, allowed, secure = true) {
  const have = readCookies(request)[DEVICE_COOKIE];
  const ok = have && ID_RE.test(have) ? have : '';
  const attrs = `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  if (!allowed) return { did: '', setCookie: ok ? `${DEVICE_COOKIE}=; Max-Age=0; ${attrs}` : '' };
  if (ok) return { did: ok, setCookie: '' };
  const did = newId();
  return { did, setCookie: `${DEVICE_COOKIE}=${did}; Max-Age=${DEVICE_DAYS * 86400}; ${attrs}` };
}

// The signed-in account behind mk_s, through the account service's internal endpoint (service binding ACCOUNT).
// Cached per Worker instance for 5 minutes, keyed by a hash of the cookie, so a page with several events costs one lookup.
const WHO_TTL = 5 * 60 * 1000;
const whoCache = new Map();
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function whoAmI(env, request) {
  const token = readCookies(request).mk_s;
  if (!token || !env.ACCOUNT) return null;
  const key = await sha(token), t = Date.now(), hit = whoCache.get(key);
  if (hit && hit.exp > t) return hit.who;
  let who = null;
  try {
    const r = await env.ACCOUNT.fetch('https://account/internal/session', { headers: { 'x-session': token } });
    if (r.ok) {
      const d = await r.json();
      if (d && ID_RE.test(String(d.account_id || ''))) {
        who = { aid: d.account_id, role: d.owner ? 'owner' : d.service ? 'tester' : '' };
      }
    }
  } catch (e) { /* the account service is down: count the event without the account */ }
  if (whoCache.size > 5000) whoCache.clear();
  whoCache.set(key, { who, exp: t + WHO_TTL });
  return who;
}

// One row per (device, account) pair, so "this device was used by these accounts" is known; refreshed at most hourly per
// instance (one write per pair, not per event).
const linkSeen = new Map();
export async function linkDevice(env, did, who, t) {
  if (!did || !who || !env.DB) return;
  const k = did + who.aid;
  if ((linkSeen.get(k) || 0) > t) return;
  linkSeen.set(k, t + 3600 * 1000);
  if (linkSeen.size > 5000) linkSeen.clear();
  try {
    await env.DB.prepare(`INSERT INTO device_accounts (did, aid, role, first_ts, last_ts) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (did, aid) DO UPDATE SET last_ts = excluded.last_ts, role = excluded.role`).bind(did, who.aid, who.role, t, t).run();
  } catch (e) { console.log('device link failed', String((e && e.message) || e).slice(0, 120)); }
}

// Network facts of a request (owner, 13 Dec 2026: "maximum statistics": full IP, city, region, network on every event and
// request). Order matches the columns ip, city, region, asn, org. The IP is shortened after 36 months by the digest.
export function netOf(request) {
  const cf = request.cf || {}, c = (v, n) => String(v == null ? '' : v).slice(0, n);
  return [c(request.headers.get('cf-connecting-ip'), 45), c(cf.city, 80), c(cf.region, 80), Number(cf.asn) || 0, c(cf.asOrganization, 120)];
}

// Device facts (owner, 13 Dec 2026: "if someone hits an error, we know: laptop, phone or a big monitor, which browser").
// From the User-Agent (browser, OS, device type) and from the page (dv: screen "1920x1080@2", viewport "1280x720",
// IANA time zone). Order matches the columns ua, browser, os, device, screen, viewport, tz.
export function deviceOf(request, dv) {
  const ua = String(request.headers.get('user-agent') || '');
  const m = (re) => { const x = ua.match(re); return x ? x[1] : ''; };
  const v = (name, re) => { const x = m(re); return x ? `${name} ${x.split('.')[0]}` : ''; };
  const browser = v('Edge', /Edg(?:A|iOS)?\/([\d.]+)/) || v('Opera', /OPR\/([\d.]+)/) || v('Samsung Internet', /SamsungBrowser\/([\d.]+)/)
    || v('Yandex', /YaBrowser\/([\d.]+)/) || v('Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/) || v('Chrome', /(?:Chrome|CriOS)\/([\d.]+)/)
    || (/Safari\//.test(ua) ? v('Safari', /Version\/([\d.]+)/) || 'Safari' : '') || 'other';
  const os = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows/.test(ua) ? 'Windows'
    : m(/Android ([\d.]+)/) ? `Android ${m(/Android ([\d.]+)/).split('.')[0]}`
    : /iPad/.test(ua) ? `iPadOS ${m(/OS (\d+)_/)}`.trim() : /iPhone/.test(ua) ? `iOS ${m(/OS (\d+)_/)}`.trim()
    : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  const chMobile = request.headers.get('sec-ch-ua-mobile');
  const device = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet'
    : chMobile === '?1' || /Mobi|iPhone|Android/.test(ua) ? 'mobile' : 'desktop';
  const d = dv && typeof dv === 'object' ? dv : {};
  const f = (x, re, n) => (typeof x === 'string' && re.test(x) ? x.slice(0, n) : '');
  return [ua.slice(0, 300), browser, os, device, f(d.sc, /^\d{2,5}x\d{2,5}(@[\d.]{1,5})?$/, 24), f(d.vp, /^\d{2,5}x\d{2,5}$/, 16), f(d.tz, /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/, 40)];
}
