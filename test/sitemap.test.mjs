// node --test test/sitemap.test.mjs : /sitemap.xml must stay readable for search engines (functions/_lib/gate.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gated } from '../functions/_lib/gate.js';

const row = (day, slug) => `<!--pub:${day}--><url><loc>https://mykola.pp.ua/blog/${slug}/</loc></url><!--/pub-->`;
const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset>${row('2026-01-01', 'out')}${row('2999-01-01', 'later')}</urlset>`;
const file = () => new Response(xml, { headers: { 'content-type': 'application/xml', etag: 'x' } });
const ask = (method) => gated({ request: new Request('https://mykola.pp.ua/sitemap.xml', { method }), next: async () => file(), env: { ASSETS: { fetch: async () => file() } } });

test('the sitemap has no noindex header, for GET and HEAD', async () => {
  for (const method of ['GET', 'HEAD']) {
    const r = await ask(method);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-robots-tag'), null);
    assert.equal(r.headers.get('content-type'), 'application/xml; charset=utf-8');
  }
});
test('posts that are not out yet stay out of the sitemap', async () => {
  const body = await (await ask('GET')).text();
  assert.match(body, /\/blog\/out\//);
  assert.doesNotMatch(body, /later/);
});
