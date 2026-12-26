// node --test test/blog.test.mjs : views, comments (who may write, read and delete), topics, covers
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/blog/[[path]].js';
import { onRequest as auth } from '../functions/api/auth/[[path]].js';
import { onRequestPost as event } from '../functions/api/event.js';
import { strip } from '../functions/_lib/gate.js';
import { coverSvg, MOTIFS, motifGroups } from '../scripts/blog-visuals.mjs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
function d1() {
  const db = new DatabaseSync(':memory:');
  // D1 numbers its parameters like SQLite: ?1 may be used several times
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }), first: async () => db.prepare(sql).get(...a) || null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { db, prepare: (sql) => st(sql), batch: async (l) => Promise.all(l.map((x) => x.all())) };
}
const id = (c) => c.repeat(32), PEOPLE = { a: { account_id: id('a'), display_name: 'Олена' }, b: { account_id: id('b'), display_name: null }, o: { account_id: id('0'), owner: true, display_name: 'Микола' }, t: { account_id: id('c'), service: 'claude-tester', display_name: 'T' } };
const PAGE = (day) => `<meta name="pub-date" content="${day}"><section class="comments" id="comments" data-k="post-one" data-path="x" hidden>`;
function site() {
  const DB = d1();
  DB.db.exec(read('schema.sql').slice(read('schema.sql').indexOf('CREATE TABLE IF NOT EXISTS blog_views')));
  const env = { DB,
    ACCOUNT: { fetch: async (u, o) => { const url = typeof u === 'string' ? u : u.url; if (/\/delete$/.test(url)) return new Response('{"ok":true}'); const p = PEOPLE[o.headers['x-session'][0]]; return p ? new Response(JSON.stringify(p)) : new Response('{}', { status: 401 }); } },
    ASSETS: { fetch: async (u) => (/\/blog\/one\//.test(u) ? new Response(PAGE('2026-12-01')) : /\/blog\/later\//.test(u) ? new Response(PAGE('2999-01-01')) : new Response('', { status: 404 })) } };
  const call = async (who, method, path, body, { host = 'mykola.pp.ua', headers = {} } = {}) => {
    const request = new Request(`https://${host}/api/blog/${path}`, { method, headers: { ...(who ? { cookie: 'mk_s=' + who.repeat(64) } : {}), ...(body ? { 'content-type': 'application/json', origin: `https://${host}` } : {}), ...headers }, body: body && JSON.stringify(body) });
    const r = await onRequest({ request, env, waitUntil: () => {} });
    return { s: r.status, b: await r.json().catch(() => null) };
  };
  return { env, DB, call };
}
const say = (body, path = '/uk/blog/one/', name = 'Олена') => ({ path, name, body });

test('comments: only signed-in people write; the text is kept as typed; both languages share one list', async () => {
  const { call } = site();
  assert.equal((await call('', 'POST', 'comments', say('Привіт'))).s, 401);
  assert.equal((await call('a', 'POST', 'comments', say('<b>Привіт</b>\n\n\n\nдруже\u202e'))).s, 200);
  assert.equal((await call('b', 'POST', 'comments', say('Hello', '/blog/one/', 'Ben'))).s, 200);
  const l = (await call('a', 'GET', 'comments?post=post-one')).b;
  assert.deepEqual(l.list.map((c) => [c.name, c.body, c.mine, c.owner]), [['Олена', '<b>Привіт</b>\n\nдруже', true, false], ['Ben', 'Hello', false, false]]);
  assert.deepEqual(Object.keys(l.list[0]).sort(), ['body', 'id', 'mine', 'name', 'owner', 'ts']);   // never the account id
  assert.equal((await call('', 'GET', 'comments?post=post-one')).b.me, null);
  assert.deepEqual((await call('', 'GET', 'stats')).b.c, { 'post-one': 2 });
});
test('comments: other sites, plain forms, unknown and future posts, empty and long texts are refused', async () => {
  const { call } = site();
  assert.equal((await call('a', 'POST', 'comments', say('Hi'), { headers: { origin: 'https://evil.example' } })).s, 403);
  assert.equal((await call('a', 'POST', 'comments', say('Hi'), { headers: { 'content-type': 'text/plain' } })).s, 403);
  assert.equal((await call('a', 'POST', 'comments', say('Hi'), { headers: { 'sec-fetch-site': 'cross-site' } })).s, 403);
  for (const p of ['/uk/blog/none/', '/uk/blog/later/']) assert.equal((await call('a', 'POST', 'comments', say('Hi', p))).s, 404, p);
  for (const x of [say('Hi', '/uk/account/'), say('Hi', 'https://evil.example/blog/one/'), say(' '), say('x'.repeat(2001)), say('Hi', undefined, ' ')]) assert.equal((await call('a', 'POST', 'comments', x)).s, 400);
});
test('comments: the author deletes their own, the owner any, nobody else', async () => {
  const { call } = site();
  const one = (await call('a', 'POST', 'comments', say('one'))).b.id, two = (await call('a', 'POST', 'comments', say('two'))).b.id;
  assert.equal((await call('b', 'POST', 'comments/delete', { id: one })).s, 404);
  assert.equal((await call('', 'POST', 'comments/delete', { id: one })).s, 401);
  assert.equal((await call('a', 'POST', 'comments/delete', { id: one })).s, 200);
  assert.equal((await call('o', 'POST', 'comments/delete', { id: two })).s, 200);
  assert.equal((await call('', 'GET', 'comments?post=post-one')).b.list.length, 0);
});
test('comments: a double press is one comment; five in ten minutes, the owner without a limit', async () => {
  const { call } = site();
  const a = await call('a', 'POST', 'comments', say('same')), b = await call('a', 'POST', 'comments', say('same'));
  assert.equal(a.b.id, b.b.id);
  for (let i = 0; i < 4; i++) assert.equal((await call('a', 'POST', 'comments', say('n' + i))).s, 200);
  assert.equal((await call('a', 'POST', 'comments', say('n9'))).s, 429);
  for (let i = 0; i < 7; i++) assert.equal((await call('o', 'POST', 'comments', say('o' + i))).s, 200);
});
test('comments of testers and previews are never public and never counted', async () => {
  const { call } = site();
  await call('t', 'POST', 'comments', say('test on production'));
  await call('a', 'POST', 'comments', say('on a preview'), { host: 'x.mykola-5ut.pages.dev' });
  for (const w of ['', 'a', 'o']) assert.equal((await call(w, 'GET', 'comments?post=post-one')).b.list.length, 0, w);
  assert.equal((await call('t', 'GET', 'comments?post=post-one')).b.list.length, 2);
  assert.deepEqual((await call('', 'GET', 'stats')).b.c, {});
});
test('deleting the account deletes its comments, other people keep theirs', async () => {
  const { call, env } = site();
  await call('a', 'POST', 'comments', say('mine')); await call('b', 'POST', 'comments', say('theirs', undefined, 'Ben'));
  await auth({ request: new Request('https://mykola.pp.ua/api/auth/delete', { method: 'POST', headers: { cookie: 'mk_s=' + 'a'.repeat(64) } }), env });
  assert.deepEqual((await call('', 'GET', 'comments?post=post-one')).b.list.map((c) => c.body), ['theirs']);
});
test('without the tables a page still works: no numbers, no comments block', async () => {
  const { call, DB } = site(); DB.db.exec('DROP TABLE blog_views; DROP TABLE blog_comments');
  assert.deepEqual((await call('', 'GET', 'stats')).b, { v: {}, c: {} });
  assert.equal((await call('', 'GET', 'comments?post=post-one')).s, 404);
});
test('views: real visitors on production only, posts only', async () => {
  const { env, call, DB } = site(); const prep = DB.prepare;
  DB.prepare = (sql) => (/INSERT INTO events/.test(sql) ? { bind: () => ({ run: async () => {} }) } : prep(sql));
  const view = (o = {}, host = 'mykola.pp.ua') => event({ env, request: new Request(`https://${host}/api/event`, { method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 Chrome/140.0' }, body: JSON.stringify({ n: 'page_view', p: '/uk/blog/one/', t: {}, ...o }) }) });
  await view(); await view(); await view({ p: '/blog/one/' });
  for (const o of [{ qa: 'claude' }, { me: 1 }, { n: 'scroll_50' }, { p: '/uk/blog/' }, { p: '/uk/cv/' }]) await view(o);
  await view({}, 'x.mykola-5ut.pages.dev');
  assert.deepEqual((await call('', 'GET', 'stats')).b.v, { '/uk/blog/one/': 2, '/blog/one/': 1 });
});
test('every post has known topics, the same in both languages', () => {
  const of = (dir) => Object.fromEntries(readdirSync(new URL('../' + dir, import.meta.url)).filter((f) => f.endsWith('.md')).map((f) => { const s = read(dir + f); return [s.match(/^key: *(\S+)/m)[1], (s.match(/^topics: *(.+)$/m) || [, 'other'])[1]]; }));
  assert.deepEqual(of('content/blog/'), of('content/uk/blog/'));
});
test('covers: every motif splits into groups without losing an element', () => {
  const count = (s) => (s.match(/<[a-z]/g) || []).length;
  for (const [k, v] of Object.entries(MOTIFS)) { const g = motifGroups(v); assert.equal(count(g.join('')), count(v), k); }
  const n = (coverSvg('fear-is-not-respect', 'warning').match(/class="cg/g) || []).length;
  assert.ok(n >= 3 && n <= 7, String(n));
});
test('a future post stays out of the search index', () => {
  assert.equal(strip('<!--pub:2999-01-01-->{"p":"/x/"}\n<!--/pub--><!--pub:2026-01-01-->{"p":"/y/"}\n<!--/pub-->', '2026-12-26'), '{"p":"/y/"}\n');
});
