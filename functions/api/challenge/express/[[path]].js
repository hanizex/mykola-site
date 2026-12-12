// /api/challenge/express/* -> the private Managerial DNA (Express) Worker through the service binding EXPRESS
// (production: mdna-express, previews: mdna-express-preview). The Worker checks the owner session on every request;
// the question bank and scoring never leave it. Without the binding the hub keeps working and Express reports "unavailable".
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// A new public result page (the Worker marks it with x-mdna-public: created): the owner gets a Telegram message with the
// link, so pages can be checked (and taken down) while there are few of them (owner, 4 Dec 2026). Never delays the reply.
async function tellOwner(env, origin, data) {
  const p = data && data.public;
  if (!p || !p.code || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  const s = p.snapshot || {};
  const items = Array.isArray(s.items) ? s.items : [];
  const lines = [
    '🆕 <b>Нова публічна сторінка Managerial DNA</b>',
    `${esc(origin)}${s.locale === 'uk' ? '/uk' : ''}/r/${esc(p.code)}`,
    `Ім'я: ${esc(s.display_name || '-')}${p.show_name ? '' : ' (ініціали)'}`,
    ...items.slice(0, 3).map((i) => `• ${esc(i.title)}${i.level ? ` (${esc(i.level)})` : ''}`),
    `Мова: ${s.locale === 'uk' ? 'UA' : 'EN'}. У пошуку: ${p.searchable ? 'так' : 'ні'}.`,
    "<i>Картка-зображення з'являється за кілька секунд після публікації.</i>",
  ];
  try {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: lines.join('\n'), parse_mode: 'HTML', disable_web_page_preview: true }),
    });
  } catch (e) { /* a lost alert never breaks publishing */ }
}

// true = passed, false = rejected (or no token), null = Turnstile could not be reached
async function turnstile(secret, token, ip) {
  if (!token) return false;
  try {
    const form = new FormData();
    form.append('secret', secret); form.append('response', token.slice(0, 2048));
    if (ip) form.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    return (await r.json()).success === true;
  } catch (e) { return null; }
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
  // Capacity plan 0.5 (12 Dec 2026): a new anonymous account needs a Cloudflare Turnstile token (the secret TURNSTILE_WIDGET
  // is set per Pages environment). A token Cloudflare rejects is refused; when Turnstile itself cannot be reached the
  // request goes on (a check that is down never locks people out). Signed-in people never pass here.
  if (request.method === 'POST' && /\/api\/challenge\/express\/visitor$/.test(new URL(request.url).pathname) && env.TURNSTILE_WIDGET) {
    let token = '';
    try { token = String((await request.clone().json()).ts || ''); } catch (e) { /* no body */ }
    const verdict = await turnstile(env.TURNSTILE_WIDGET, token, request.headers.get('cf-connecting-ip'));
    if (verdict === false) {
      return new Response(JSON.stringify({ error: 'bot_check' }), { status: 403, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
    }
  }
  const res = await env.EXPRESS.fetch(request);
  if (res.headers.get('x-mdna-public') !== 'created') return res;
  const origin = new URL(request.url).origin;
  waitUntil(res.clone().json().then((d) => tellOwner(env, origin, d), () => {}));
  const out = new Response(res.body, res);
  out.headers.delete('x-mdna-public');
  return out;
}
