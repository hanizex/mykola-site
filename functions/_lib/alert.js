// Live alerts to the owner's Telegram (owner, 12 Dec 2026: "critical errors such as 500 must be reported at once, not once
// a day"). One message per kind and route, then quiet for a while, so an outage is one message and not hundreds:
// the quiet window is kept per Worker instance and in the edge cache (shared by the instances of one data centre).
// Only paths and error codes are sent, never query strings, bodies or personal data.
const QUIET = { error: 600, busy: 1800 };   // seconds
const seen = new Map();
export const routeOf = (path) => path.replace(/\/[0-9a-f]{16,}(?=\/|$)/gi, '/*').slice(0, 120);
import { sendTelegram } from './telegram.js';
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export function alertOnce({ env, waitUntil, origin }, kind, key, lines) {
  const ttl = QUIET[kind] || 600, id = `${kind}:${key}`, t = Date.now();
  if ((seen.get(id) || 0) > t) return;
  seen.set(id, t + ttl * 1000);
  const job = (async () => {
    try {
      const cache = caches.default, ck = new Request(`${origin}/__alert/${encodeURIComponent(id)}`);
      if (await cache.match(ck)) return;
      await cache.put(ck, new Response('1', { headers: { 'cache-control': `max-age=${ttl}` } }));
    } catch (e) { /* no edge cache here: the per-instance window still applies */ }
    const text = [...lines.map(esc), `<i>Такі самі сповіщення приглушено на ${Math.round(ttl / 60)} хв.</i>`].join('\n');
    await sendTelegram(env, { kind: `alert_${kind}`, host: new URL(origin).hostname, ref: key, text });
  })().catch(() => {});
  if (waitUntil) waitUntil(job);
  return job;
}
