import { turnstileVerdict } from '../../../_lib/turnstile.js';
import { sendTelegram } from '../../../_lib/telegram.js';
// /api/challenge/express/* -> the private Managerial DNA (Express) Worker through the service binding EXPRESS
// (production: mdna-express, previews: mdna-express-preview). The Worker checks the owner session on every request;
// the question bank and scoring never leave it. Without the binding the hub keeps working and Express reports "unavailable".
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// A new public result page (the Worker marks it with x-mdna-public: created): the owner gets a Telegram message with the
// link, so pages can be checked (and taken down) while there are few of them (owner, 4 Dec 2026). Never delays the reply.
async function tellOwner(env, origin, data) {
  const p = data && data.public;
  if (!p || !p.code) return;
  const s = p.snapshot || {};
  const items = Array.isArray(s.items) ? s.items : [];
  const lines = [
    '🆕 <b>Нова публічна сторінка Managerial DNA</b>',
    `${esc(origin)}${s.locale === 'uk' ? '/uk' : ''}/r/${esc(p.code)}`,
    `Ім'я: ${esc(s.display_name || '-')}${p.show_name ? '' : ' (ініціали)'}`,
    ...items.slice(0, 3).map((i) => `• ${esc(i.title)}${i.level ? ` (${esc(i.level)})` : ''}`),
    `Мова: ${s.locale === 'uk' ? 'UA' : 'EN'}.`,
    "<i>Картка-зображення з'являється за кілька секунд після публікації.</i>",
  ];
  // a lost alert never breaks publishing; sendTelegram never throws and logs the outcome
  await sendTelegram(env, { kind: 'public_page', host: new URL(origin).hostname, ref: p.code, text: lines.join('\n') });
}


export async function onRequest({ request, env, waitUntil }) {
  // Cross-site requests are refused, except the sign-in callbacks: Google and Telegram send the person back with a top-level
  // GET navigation (the Worker checks the one-time state cookie set when the sign-in started on this site)
  const cb = /^\/api\/challenge\/express\/auth\/(google|telegram)\/callback$/.test(new URL(request.url).pathname)
    && request.method === 'GET' && request.headers.get('sec-fetch-mode') === 'navigate';
  if (request.headers.get('sec-fetch-site') === 'cross-site' && !cb) return new Response(null, { status: 403 });
  if (!env.EXPRESS) {
    return new Response(JSON.stringify({ error: 'unavailable', reason: 'not_configured' }), {
      status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
    });
  }
  // Capacity plan 0.5 (12 Dec 2026), softened by the owner on 17 Dec 2026: a new anonymous account asks for a Cloudflare
  // Turnstile token, but only a token Cloudflare calls forged (invalid-input-response) is refused. No token (the check did
  // not load or finish in the browser, e.g. Samsung Internet, blockers, slow networks), an expired or duplicate token, or
  // Turnstile being down: the person goes on, and the reason is logged. Rate limits per IP and account and the daily start
  // limit stay. Signed-in people never pass here.
  if (request.method === 'POST' && /\/api\/challenge\/express\/visitor$/.test(new URL(request.url).pathname) && env.TURNSTILE_WIDGET) {
    let token = '', why = '';
    try { const b = await request.clone().json(); token = String(b.ts || ''); why = String(b.ts_err || '').slice(0, 40); } catch (e) { /* no body */ }
    const v = await turnstileVerdict(env.TURNSTILE_WIDGET, token, request.headers.get('cf-connecting-ip'));
    if (v && !v.success && v.codes.includes('invalid-input-response')) {
      console.warn(JSON.stringify({ gate: 'refused', codes: v.codes }));
      return new Response(JSON.stringify({ error: 'bot_check' }), { status: 403, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
    }
    if (!v || !v.success) console.log(JSON.stringify({ gate: 'soft_pass', codes: v ? v.codes : ['unreachable'], client: why || null }));
  }
  // a Worker that does not answer (a release in progress, a crash) is "busy": the page waits and asks again instead of failing
  let res;
  try { res = await env.EXPRESS.fetch(request); } catch (e) {
    console.warn(JSON.stringify({ express: 'unreachable', error: String(e && e.message).slice(0, 200) }));
    return new Response(JSON.stringify({ error: 'busy' }), { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'retry-after': '2' } });
  }
  if (res.headers.get('x-mdna-public') !== 'created') return res;
  const origin = new URL(request.url).origin;
  waitUntil(res.clone().json().then((d) => tellOwner(env, origin, d), () => {}));
  const out = new Response(res.body, res);
  out.headers.delete('x-mdna-public');
  return out;
}
