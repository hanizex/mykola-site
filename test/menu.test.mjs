// The CV is hidden from the menu for now (owner, 25 Dec 2026); the page stays and the footer still links to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteHeader } from '../scripts/config.mjs';

test('the menu has no CV in either language, on every kind of page', () => {
  for (const lang of ['en', 'uk']) for (const current of [null, 'home', 'cv']) {
    const h = siteHeader(lang, { current });
    assert.doesNotMatch(h, /\/cv\//); assert.equal((h.match(/<nav>.*<\/nav>/)[0].match(/<a /g) || []).length, 4);
  }
});
test('the pages the common build does not rewrite have no CV in the menu either', () => {
  for (const f of ['404.html', 'cv/index.html', 'uk/cv/index.html']) {
    const h = readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(h.match(/<nav>.*?<\/nav>/)[0], />(CV|Резюме)</, f);
  }
});
