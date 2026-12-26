// Role pages (Anty handoffs 158-164): the start links must be understood by the test page and survive the sign-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { safeReturn } from '../account/src/providers.mjs';

const root = new URL('../', import.meta.url), text = (p) => readFileSync(new URL(p, root), 'utf8');
const START = new RegExp(text('public/assets/express.js').match(/const START_HASH = \/(.+)\/;/)[1]);
const roles = readdirSync(new URL('content/roles/', root)).map((f) => JSON.parse(text(`content/roles/${f}`)));

test('every start button of a role page opens a test, also after signing in with Google', () => {
  assert.equal(roles.length, 10);
  for (const r of roles) for (const pre of ['', 'uk/']) {
    const links = [...text(`public/${pre}roles/${r.slug}/index.html`).matchAll(/href="(\/[^"]*\/challenge\/express\/[^"]*|\/challenge\/express\/[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    assert.equal(links.length, 3, r.slug);
    assert.ok(links[0].endsWith(`#start-custom-30-${r.domains.join(',')}`)); assert.ok(links[1].endsWith(`#start-single-${r.domains[0]}-10`)); assert.ok(links[2].endsWith('#start-optimal'));
    for (const l of links) {
      const back = l.replace(/,/g, '.');
      assert.match(l.slice(l.indexOf('#')), START); assert.match(back.slice(back.indexOf('#')), START);
      assert.equal(safeReturn(back), back, 'the address survives the sign-in');
    }
  }
});
test('role pages link only to pages that exist, with the current names', () => {
  for (const r of roles) for (const l of ['en', 'uk']) {
    const html = text(`public/${l === 'uk' ? 'uk/' : ''}roles/${r.slug}/index.html`);
    for (const [, h] of html.matchAll(/href="(\/(?:uk\/)?(?:domains|archetypes|roles)\/[^"#?]*)"/g)) assert.ok(text(`public${h}index.html`), h);
  }
  if (existsSync(new URL('public/sitemap.xml', root))) assert.equal((text('public/sitemap.xml').match(/<loc>[^<]*\/roles\//g) || []).length, 2 * (roles.length + 1));
});
