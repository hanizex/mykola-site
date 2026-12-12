import { alertOnce, routeOf } from './_lib/alert.js';

// 1) Live alerts (owner, 12 Dec 2026): any 5xx from a site function or the services behind it (Express, the account
//    service, Mimeon) on mykola.pp.ua reaches the owner's Telegram at once; a busy database (503 busy, capacity 1.0) is
//    reported separately as "at the limit". Previews and pages.dev hosts never alert (load tests run there).
// 2) Production host guard: only mykola.pp.ua is indexable by search engines.
//    Staging (mykola-5ut.pages.dev) and preview (*.mykola-5ut.pages.dev) receive X-Robots-Tag: noindex, nofollow
//    so Google never indexes staging or treats it as duplicate content.
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const live = host === 'mykola.pp.ua' || env.ALERTS_ANY_HOST === 'true';
  const ctx = { env, waitUntil: context.waitUntil && context.waitUntil.bind(context), origin: url.origin };
  const where = `${request.method} ${routeOf(url.pathname)}`;
  let res;
  try {
    res = await context.next();
  } catch (e) {
    if (live) alertOnce(ctx, 'error', where, ['🔴 Збій на сайті (виняток у функції)', where, String((e && e.message) || e).slice(0, 200)]);
    res = new Response('Server error', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
  if (live && res.status >= 500) {
    let code = '';
    if ((res.headers.get('content-type') || '').includes('json')) {
      try { code = String((await res.clone().json()).error || ''); } catch (e) { /* not json */ }
    }
    if (res.status === 503 && code === 'busy') {
      alertOnce(ctx, 'busy', 'd1', ['🟠 Сервер на межі навантаження', 'База просить почекати (503 busy). Люди бачать картку очікування, атестації тривають.', where]);
    } else {
      alertOnce(ctx, 'error', where, [`🔴 Помилка ${res.status} на ${host}`, where, code ? `Код: ${code}` : 'Без коду помилки']);
    }
  }
  if (host === 'mykola.pp.ua') return res;
  const headers = new Headers(res.headers);
  headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
