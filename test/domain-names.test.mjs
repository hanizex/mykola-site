// One Ukrainian name per domain (owner, 25 Dec 2026): the domain pages and the archetypes use the list of the result page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DOMAINS_UK } from '../functions/_lib/result-l10n.js';

const dir = new URL('../content/', import.meta.url), read = (p) => JSON.parse(readFileSync(new URL(p, dir), 'utf8'));
test('domain pages and archetypes name every domain the same way', () => {
  const pages = readdirSync(new URL('domains/', dir)).filter((f) => f.endsWith('.json') && f[0] !== '_').map((f) => read(`domains/${f}`));
  assert.equal(pages.length, 18);
  for (const p of pages) assert.equal(p.uk.name, DOMAINS_UK[p.id], p.id);
  for (const a of read('archetypes/_registry.json').archetypes) assert.equal(a.domain.uk, DOMAINS_UK[a.domain.id], a.slug);
});

test('the menu has no Tools section, the Job Search Engine stays linked from the home page (owner, 25 Dec 2026)', () => {
  assert.doesNotMatch(readFileSync(new URL('../scripts/config.mjs', import.meta.url), 'utf8'), /\/tools\/'/);
  const home = readFileSync(new URL('../scripts/build-landing.mjs', import.meta.url), 'utf8');
  assert.match(home, /'\/tools\/job-search-engine\/'/); assert.match(home, /'\/uk\/tools\/job-search-engine\/'/);
});
