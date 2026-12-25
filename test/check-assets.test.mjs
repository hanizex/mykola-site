// node --test test/check-assets.test.mjs : the cache check after a release (the site is a stand-in)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advice, checkAssets, refsOf } from '../scripts/check-assets.mjs';
const REF = '/assets/site.js?v=a1', want = async () => Buffer.from('new');
const run = (answer) => { const asked = []; return checkAssets({ site: 'https://x.test', refs: [REF], want, wait: 1, tries: 3, get: async (u) => { asked.push(u); return new Response(answer(u, asked.length)); } }).then((r) => ({ ...r, asked })); };

test('versioned addresses are read from the page once each', () => {
  assert.deepEqual(refsOf('<script src="/assets/site.js?v=a1"></script><link href="/assets/a/b.css?v=02"><img src="/assets/x.png"><script src="/assets/site.js?v=a1">'), [REF, '/assets/a/b.css?v=02']);
});
test('the released file everywhere: nothing to report', async () => {
  const r = await run(() => 'new'); assert.deepEqual([r.stale, r.late], [[], []]);
});
test('an old file kept under the new address is found and named', async () => {
  const r = await run((u) => (u.includes('?v=') ? 'old' : 'new'));
  assert.deepEqual([r.stale, r.late], [[REF], []]);
  assert.match(advice('https://x.test', r), /OLD FILE IN THE CACHE: https:\/\/x\.test\/assets\/site\.js\?v=a1\n# Purge/);
});
test('the versioned address is not asked before the new file has arrived', async () => {
  const r = await run((u, n) => (n < 3 ? 'old' : 'new'));
  assert.deepEqual([r.stale, r.late], [[], []]);
  assert.ok(r.asked.slice(0, 3).every((u) => u.includes('?fresh=')) && r.asked[3].endsWith(REF));
  const never = await run(() => 'old');
  assert.deepEqual([never.stale, never.late], [[], [REF]]);
  assert.ok(never.asked.every((u) => !u.includes('?v=')));
});
