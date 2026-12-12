// POST /api/alert-test - end-to-end check of the owner's Telegram alerts on the live site (owner, 12 Dec 2026: alerts need
// proof). It sends one clearly marked test message through the same path as real alerts and logs it in notify_log.
// At most one per 24 hours for the whole site, whoever calls it (checked in notify_log), so it can never flood the owner.
// The answer says only whether Telegram accepted the message; never the token or Telegram's reply.
import { sendTelegram } from '../_lib/telegram.js';
const DAY_MS = 86400 * 1000;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });

export async function onRequestPost({ request, env }) {
  const host = new URL(request.url).hostname;
  if (request.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'forbidden' }, 403);
  if (host !== 'mykola.pp.ua') return json({ error: 'live_site_only' }, 404);
  if (!env.DB) return json({ error: 'unavailable' }, 503);
  const t = Date.now();
  const last = await env.DB.prepare("SELECT max(ts) AS ts FROM notify_log WHERE kind = 'test'").first();
  if (last && last.ts && last.ts > t - DAY_MS) return json({ error: 'already_sent_today', next_after: new Date(last.ts + DAY_MS).toISOString() }, 429);
  const text = ['🧪 <b>Перевірка сповіщень сайту</b>', 'Якщо ти це бачиш, термінові сповіщення з mykola.pp.ua доходять. Нічого робити не треба.',
    '<i>Не частіше одного разу на добу.</i>'].join('\n');
  const sent = await sendTelegram(env, { kind: 'test', host, ref: 'alert-test', text });
  return json({ sent }, sent ? 200 : 502);
}
export async function onRequest() {
  return new Response('method not allowed', { status: 405, headers: { Allow: 'POST' } });
}
