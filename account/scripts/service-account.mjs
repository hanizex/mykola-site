// Service accounts of the site account service (owner, 4 Dec 2026): Claude's test accounts. Run from account/.
//   node scripts/service-account.mjs list                      --env preview|production
//   node scripts/service-account.mjs create <name> <role>      --env ...   role: tester | admin
//   node scripts/service-account.mjs role <name> <role>        --env ...
//   node scripts/service-account.mjs disable <name> | enable <name> | rotate <name>   --env ...
// The token is written to ~/.config/mykola-site/service/<env>-<name>.token (mode 600) and never printed. Sign-in works
// only where SERVICE_SIGNIN is "true" (preview). This script changes service_accounts rows only: it cannot touch a
// person's account, and the owner (superadmin) comes from the Worker secret OWNER_GOOGLE_HASH, not from the database, so
// nothing here can remove or reduce it. The database triggers refuse a service row for an account with an identity.
// Wrangler: $WRANGLER if set, else `npx wrangler@4.168.0`.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wrangler = (process.env.WRANGLER || 'npx --yes wrangler@4.168.0').split(' ');
const argv = process.argv.slice(2);
const envName = argv[argv.indexOf('--env') + 1];
const pos = argv.filter((a, i) => a !== '--env' && argv[i - 1] !== '--env');
const [cmd, name, role] = pos;
const TARGET = { preview: { db: 'mykola-account-preview', env: ['--env', 'preview'] }, production: { db: 'mykola-account', env: [] } }[envName];
const ROLES = ['tester', 'admin'];
const usage = () => { console.error('usage: node scripts/service-account.mjs list|create|role|disable|enable|rotate [name] [role] --env preview|production'); process.exit(2); };
if (!TARGET || !argv.includes('--env')) usage();
if (cmd !== 'list' && !/^[a-z0-9-]{3,32}$/.test(name || '')) usage();
if (['create', 'role'].includes(cmd) && !ROLES.includes(role)) usage();

const rows = (command) => {
  const r = spawnSync(wrangler[0], [...wrangler.slice(1), 'd1', 'execute', TARGET.db, '-c', 'wrangler.toml', '--remote', '--json', ...TARGET.env, '--command', command],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  if (r.status !== 0) throw new Error('d1 execute failed');
  const out = JSON.parse(r.stdout);
  return { results: out[0]?.results || [], changes: out.reduce((n, x) => n + (x.meta?.changes || 0), 0) };
};
const now = new Date().toISOString();
const sha = (x) => createHash('sha256').update(x).digest('hex');
function saveToken(token) {
  const dir = join(homedir(), '.config', 'mykola-site', 'service');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `${envName}-${name}.token`);
  writeFileSync(file, token + '\n', { mode: 0o600 }); chmodSync(file, 0o600);
  return file;
}
// only a service row whose account holds no provider identity (never a person, never the owner)
const SERVICE = `name = '${name}' AND account_id NOT IN (SELECT account_id FROM identities)`;
const one = (r, what) => { if (r.changes < 1) { console.error(`no service account "${name}" in ${envName}${what ? ' (' + what + ')' : ''}`); process.exit(1); } };

if (cmd === 'list') {
  console.table(rows('SELECT name, role, created_at, updated_at, disabled_at FROM service_accounts ORDER BY name').results);
} else if (cmd === 'create') {
  const id = randomBytes(16).toString('hex'), token = randomBytes(32).toString('hex');
  rows(`INSERT INTO accounts (id, created_at, last_seen_at) VALUES ('${id}', '${now}', NULL); INSERT INTO service_accounts (account_id, name, role, token_hash, created_at, updated_at) VALUES ('${id}', '${name}', '${role}', '${sha('svc|' + token)}', '${now}', '${now}')`);
  console.log(`created ${name} (${role}) in ${envName}; token saved to ${saveToken(token)}`);
} else if (cmd === 'role') {
  one(rows(`UPDATE service_accounts SET role = '${role}', updated_at = '${now}' WHERE ${SERVICE}`));
  console.log(`${name}: role ${role}`);
} else if (cmd === 'disable' || cmd === 'enable') {
  one(rows(`UPDATE service_accounts SET disabled_at = ${cmd === 'disable' ? `'${now}'` : 'NULL'}, updated_at = '${now}' WHERE ${SERVICE}`));
  console.log(`${name}: ${cmd}d`);
} else if (cmd === 'rotate') {
  const token = randomBytes(32).toString('hex');
  one(rows(`UPDATE service_accounts SET token_hash = '${sha('svc|' + token)}', updated_at = '${now}' WHERE ${SERVICE}`));
  rows(`UPDATE sessions SET revoked_at = '${now}' WHERE revoked_at IS NULL AND account_id = (SELECT account_id FROM service_accounts WHERE name = '${name}')`);
  console.log(`${name}: new token saved to ${saveToken(token)}; old sessions ended`);
} else usage();
