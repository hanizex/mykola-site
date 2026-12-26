// GET  /api/blog/stats                     { v: { path: views }, c: { post: comments } }, the same for everyone, kept for a minute
// GET  /api/blog/comments?post=<key>       { list: [{ id, name, body, ts, owner, mine }], me: { name, owner } | null }
// POST /api/blog/comments                  { path, name, body }   signed-in people only; shown at once, the owner gets a Telegram message
// POST /api/blog/comments/delete           { id }                 the author removes their own comment, the owner any
// Test accounts and preview hosts write with status "test": only testers and the owner on a preview see those, nobody counts them.
import { POST_PATH, sessionOf, cleanBody, cleanName } from '../../_lib/blog.js';
import { today } from '../../_lib/gate.js';
import { sendTelegram } from '../../_lib/telegram.js';

const json = (o, status = 200, cache = 'private, no-store') => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MAX = 2000, PER_10_MIN = 5, PER_DAY = 30;
const noTable = (e) => /no such table/i.test(String(e && e.message));

export async function onRequest({ request, env, waitUntil }) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, ''), prod = url.hostname === 'mykola.pp.ua';
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  if (!env.DB) return json({ error: 'unavailable' }, 503);

  if (path === '/api/blog/stats' && request.method === 'GET') {
    try {
      const [v, c] = await env.DB.batch([env.DB.prepare('SELECT path, n FROM blog_views'), env.DB.prepare("SELECT post, count(*) AS n FROM blog_comments WHERE status = 'ok' GROUP BY post")]);
      return json({ v: Object.fromEntries(v.results.map((r) => [r.path, r.n])), c: Object.fromEntries(c.results.map((r) => [r.post, r.n])) }, 200, 'public, max-age=60');
    } catch (e) { if (noTable(e)) return json({ v: {}, c: {} }); throw e; }
  }

  if (path === '/api/blog/comments' && request.method === 'GET') {
    const post = url.searchParams.get('post') || '';
    if (!/^[a-z0-9-]{1,80}$/.test(post)) return json({ error: 'bad_request' }, 400);
    const me = await sessionOf(env, request);
    const tests = me && (me.tester || !prod) ? 1 : 0;
    try {
      const { results } = await env.DB.prepare("SELECT id, name, body, ts, owner, aid FROM blog_comments WHERE post = ?1 AND (status = 'ok' OR (status = 'test' AND ?2 = 1)) ORDER BY ts LIMIT 500").bind(post, tests).all();
      return json({ list: results.map((r) => ({ id: r.id, name: r.name, body: r.body, ts: r.ts, owner: !!r.owner, mine: !!me && r.aid === me.aid })), me: me && { name: me.name, owner: me.owner } });
    } catch (e) { if (noTable(e)) return json({ error: 'unavailable' }, 404); throw e; }
  }

  if (request.method !== 'POST') return json({ error: 'not_found' }, 404);
  // A browser always names the origin of a POST; together with application/json this keeps other sites out.
  if (request.headers.get('origin') !== url.origin || !/^application\/json/.test(request.headers.get('content-type') || '')) return new Response(null, { status: 403 });
  const me = await sessionOf(env, request);
  if (!me) return json({ error: 'sign_in' }, 401);
  let b;
  try { b = await request.json(); } catch (e) { b = null; }
  if (!b || typeof b !== 'object') return json({ error: 'bad_request' }, 400);

  if (path === '/api/blog/comments/delete') {
    const r = await env.DB.prepare('DELETE FROM blog_comments WHERE id = ?1 AND (aid = ?2 OR ?3 = 1)').bind(Number(b.id) || 0, me.aid, me.owner ? 1 : 0).run();
    return r.meta.changes ? json({ ok: true }) : json({ error: 'not_found' }, 404);
  }

  if (path !== '/api/blog/comments') return json({ error: 'not_found' }, 404);
  const name = cleanName(b.name), body = cleanBody(b.body), page = String(b.path || '');
  if (name.length < 2 || body.length < 2 || body.length > MAX || !POST_PATH.test(page)) return json({ error: 'invalid' }, 400);
  // the post must exist and be out already; its key comes from the page itself, never from the browser
  const res = await env.ASSETS.fetch(new URL(page, url.origin)), html = res.ok ? await res.text() : '';
  const post = (html.match(/id="comments" data-k="([a-z0-9-]+)"/) || [])[1], day = (html.match(/<meta name="pub-date" content="([\d-]+)">/) || [])[1];
  if (!post || !day || day > today()) return json({ error: 'not_found' }, 404);

  const now = Date.now();
  const lim = await env.DB.prepare('SELECT count(*) AS d, sum(ts > ?2) AS m, max(CASE WHEN post = ?3 AND body = ?4 THEN id END) AS same FROM blog_comments WHERE aid = ?1 AND ts > ?5')
    .bind(me.aid, now - 600000, post, body, now - 86400000).first();
  if (lim.same) return json({ ok: true, id: lim.same });                       // a double press sends the same text twice: one comment
  if (!me.owner && (lim.m >= PER_10_MIN || lim.d >= PER_DAY)) return json({ error: 'too_many' }, 429);
  const status = prod && !me.tester ? 'ok' : 'test';
  const row = await env.DB.prepare('INSERT INTO blog_comments (post, path, aid, name, body, ts, owner, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id').bind(post, page, me.aid, name, body, now, me.owner ? 1 : 0, status).first();
  if (status === 'ok' && !me.owner) {
    waitUntil(sendTelegram(env, { kind: 'comment', host: url.hostname, ref: `comment ${row.id}`, text: `💬 <b>Коментар у блозі</b>\n${esc(name)}\n\n${esc(body)}\n\n${url.origin}${page}#c${row.id}\n<i>Видалити можна на сторінці, коли ви увійшли у свій акаунт.</i>` }));
  }
  return json({ ok: true, id: row.id });
}
