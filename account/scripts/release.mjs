// Release the account Worker from a clean checkout of one commit.
//   node scripts/release.mjs preview                 # mykola-account-preview from origin/main
//   node scripts/release.mjs production --ref <sha>  # mykola-account from that commit
// Steps: temporary git worktree -> all tests -> stop if the remote D1 has pending migrations -> wrangler deploy ->
// /api/auth/me on the site answers -> remove the worktree. Prints the version id for rollback.
// Options: --ref <git ref> (default origin/main), --skip-tests, --dry-run. Wrangler: $WRANGLER, else `npx wrangler@4.168.0`.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGETS = {
  preview: { env: ['--env', 'preview'], db: 'mykola-account-preview', me: 'https://express-debug-v2.mykola.pages.dev/api/auth/me' },
  production: { env: [], db: 'mykola-account', me: 'https://mykola.pages.dev/api/auth/me' },
};
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const target = TARGETS[argv[0]];
if (!target) { console.error('usage: node scripts/release.mjs preview|production [--ref <git ref>] [--skip-tests] [--dry-run]'); process.exit(2); }
const ref = opt('--ref', 'origin/main'), dry = argv.includes('--dry-run');
const wrangler = (process.env.WRANGLER || 'npx --yes wrangler@4.168.0').split(' ');
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sh = (cmd, args, cwd, capture = false) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`);
  return capture ? r.stdout : '';
};
const wr = (args, cwd, capture) => sh(wrangler[0], [...wrangler.slice(1), ...args, '-c', 'wrangler.toml'], cwd, capture);

sh('git', ['fetch', '-q', 'origin'], REPO);
const sha = sh('git', ['rev-parse', '--short=12', ref + '^{commit}'], REPO, true).trim();
const tree = join(mkdtempSync(join(tmpdir(), 'mykola-account-release-')), 'repo');
console.log(`# ${argv[0]}: ${ref} = ${sha}, checkout in ${tree}`);
sh('git', ['worktree', 'add', '-q', '--detach', tree, sha], REPO);
let code = 0;
try {
  const W = join(tree, 'account');
  if (!argv.includes('--skip-tests')) sh(process.execPath, ['scripts/test.mjs'], W);
  const pending = wr(['d1', 'migrations', 'list', target.db, '--remote', ...target.env], W, true);
  if (!/No migrations to apply/i.test(pending)) {
    console.error(pending + '\n# remote D1 has pending migrations: apply them first, then rerun.');
    throw new Error('pending migrations');
  }
  if (dry) console.log('# dry run: stopping before the deploy');
  else {
    const out = wr(['deploy', ...target.env, '--message', sha], W, true);
    process.stdout.write(out);
    const version = (out.match(/Current Version ID:\s*([0-9a-f-]+)/i) || [])[1] || '(see output above)';
    let ok = false;
    for (let i = 0; i < 10 && !ok; i++) {
      try { const r = await fetch(target.me); ok = r.status === 200 && 'available' in (await r.json()); } catch {}
      if (!ok) await new Promise((r) => setTimeout(r, 3000));
    }
    console.log(`# deployed version ${version}; ${target.me} ${ok ? 'answers' : 'does NOT answer yet (is the site released with the ACCOUNT binding?)'}`);
  }
} catch (e) {
  console.error('# release stopped: ' + e.message);
  code = 1;
} finally {
  sh('git', ['worktree', 'remove', '--force', tree], REPO);
  rmSync(dirname(tree), { recursive: true, force: true });
}
process.exit(code);
