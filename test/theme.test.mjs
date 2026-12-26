import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { OLD_THEME_BOOT, THEME_BOOT } from '../functions/_lib/theme-boot.js';

const code = THEME_BOOT.replace(/<\/?script>/g, '');
const run = ({ stored = null, device, noStorage }) => {
  let theme = null;
  const g = { document: { documentElement: { setAttribute: (k, v) => { theme = v; } } }, localStorage: { getItem: () => { if (noStorage) throw new Error('blocked'); return stored; } } };
  if (device) g.matchMedia = () => ({ matches: device === 'dark' });
  vm.runInNewContext(code, g);
  return theme;
};

test('the theme follows the device, the button wins, light when nothing is known', () => {
  assert.equal(run({ device: 'dark' }), 'dark');
  assert.equal(run({ device: 'light' }), 'light');
  assert.equal(run({ device: 'dark', stored: 'light' }), 'light');
  assert.equal(run({ device: 'light', stored: 'dark' }), 'dark');
  assert.equal(run({}), 'light');
  assert.equal(run({ device: 'dark', noStorage: true }), 'dark');
  assert.equal(run({ device: 'light', stored: 'junk' }), 'light');
});
test('the private page allows this script', () => {
  const hash = createHash('sha256').update(code).digest('base64');
  assert.ok(readFileSync(new URL('../functions/_lib/private-page.js', import.meta.url), 'utf8').includes(`'sha256-${hash}'`));
});
test('no committed page keeps the old script', () => {
  const root = new URL('..', import.meta.url);
  const old = execFileSync('git', ['ls-files', 'public/*.html', 'public/**/*.html'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && readFileSync(new URL(f, root), 'utf8').includes(OLD_THEME_BOOT));
  assert.deepEqual(old, []);
});
