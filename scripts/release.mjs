// Release the site from a clean checkout of one commit. Only after the owner approves.
//   node scripts/release.mjs preview                  # https://preview.mykola-5ut.pages.dev from origin/main
//   node scripts/release.mjs production --ref <sha>   # https://mykola.pp.ua from that commit
// Steps: temporary git worktree (never the working folder) -> full build (production also renders the social images)
// -> wrangler pages deploy -> key pages answer 200 and the Express pages load the current assets -> every versioned file on
// the site is the released one (check-assets.mjs; an old file in the cache fails the release) -> remove the worktree.
// Options: --ref <git ref> (default origin/main), --dry-run (build only). The JSE guide text comes from
// ../job-search-automation/assistant next to this repo (or $JSE_PACK_DIR). Wrangler: $WRANGLER, else `npx wrangler@4.168.0`.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { advice, checkAssets, refsIn } from './check-assets.mjs';

const TARGETS = { preview: { branch: 'preview', url: 'https://preview.mykola-5ut.pages.dev' }, production: { branch: 'main', url: 'https://mykola.pp.ua' } };
const PAGES = ['/', '/uk/', '/challenge/', '/uk/challenge/', '/challenge/express/', '/uk/challenge/express/', '/cv/', '/uk/cv/', '/tools/', '/uk/tools/', '/blog/', '/uk/blog/'];
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const name = argv[0], target = TARGETS[name];
if (!target) { console.error('usage: node scripts/release.mjs preview|production [--ref <git ref>] [--dry-run]'); process.exit(2); }
const ref = opt('--ref', 'origin/main'), dry = argv.includes('--dry-run');
process.env.RELEASE_TARGET = name;   // generators may hold preview-only pages out of production (build-community.mjs)
const wrangler = (process.env.WRANGLER || 'npx --yes wrangler@4.168.0').split(' ');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// the main checkout (also when this runs from a git worktree): it holds node_modules and sits next to job-search-automation
const MAIN = dirname(spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim());
const pack = process.env.JSE_PACK_DIR || join(MAIN, '..', 'job-search-automation', 'assistant');
if (!existsSync(pack)) { console.error(`# missing ${pack}: the JSE guide pages need it (clone job-search-automation next to this repo or set JSE_PACK_DIR)`); process.exit(1); }
if (!existsSync(join(MAIN, 'node_modules'))) { console.error(`# run npm install in ${MAIN} first`); process.exit(1); }

const sh = (cmd, args, cwd, capture = false) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...process.env, JSE_PACK_DIR: pack }, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`);
  return capture ? r.stdout : '';
};

sh('git', ['fetch', '-q', 'origin'], ROOT);
const sha = sh('git', ['rev-parse', ref + '^{commit}'], ROOT, true).trim();
const subject = sh('git', ['log', '-1', '--format=%s', sha], ROOT, true).trim();
const tree = join(mkdtempSync(join(tmpdir(), 'mykola-release-')), 'site');
console.log(`# ${name}: ${ref} = ${sha.slice(0, 12)}, checkout in ${tree}`);
sh('git', ['worktree', 'add', '-q', '--detach', tree, sha], ROOT);
let code = 0;
try {
  symlinkSync(join(MAIN, 'node_modules'), join(tree, 'node_modules'));
  sh('npm', ['run', 'build', '--silent'], tree);
  if (name === 'production') sh('npm', ['run', 'og', '--silent'], tree);
  const asset = (readFileSync(join(tree, 'public/challenge/express/index.html'), 'utf8').match(/express\.js\?v=([0-9a-f]+)/) || [])[1];
  console.log(`# built; Express assets v=${asset}`);
  if (dry) console.log('# dry run: stopping before the deploy');
  else {
    const out = sh(wrangler[0], [...wrangler.slice(1), 'pages', 'deploy', 'public', '--project-name', 'mykola', '--branch', target.branch,
      '--commit-hash', sha, '--commit-message', subject.slice(0, 200), '--commit-dirty=true'], tree, true);
    process.stdout.write(out);
    const deployment = (out.match(/https:\/\/([0-9a-f]{8})\.mykola[\w-]*\.pages\.dev/) || [])[1] || '(see output above)';
    const bad = [];
    for (const p of PAGES) {
      let ok = false;
      for (let i = 0; i < 5 && !ok; i++) {
        try {
          const r = await fetch(target.url + p, { headers: { 'cache-control': 'no-cache' } });
          const body = await r.text();
          ok = r.status === 200 && (!p.includes('/express/') || body.includes(`express.js?v=${asset}`));
        } catch {}
        if (!ok) await new Promise((r) => setTimeout(r, 3000));
      }
      if (!ok) bad.push(p);
    }
    console.log(`# deployment ${deployment}; ${bad.length ? 'NOT OK: ' + bad.join(', ') : `all ${PAGES.length} key pages answer 200, Express pages load v=${asset}`}`);
    const refs = refsIn(join(tree, 'public')), files = await checkAssets({ site: target.url, refs, want: (p) => readFileSync(join(tree, 'public', p)) });
    const wrong = files.stale.length + files.late.length;
    console.log(wrong ? advice(target.url, files) : `# all ${refs.length} versioned files on ${target.url} are the released ones`);
    if (bad.length || wrong) code = 1;
  }
} catch (e) {
  console.error('# release stopped: ' + e.message);
  code = 1;
} finally {
  sh('git', ['worktree', 'remove', '--force', tree], ROOT);
  rmSync(dirname(tree), { recursive: true, force: true });
}
process.exit(code);
