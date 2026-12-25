// Account service tests: `npm test` in account/. Unit tests, then API tests against a throwaway local Worker (own D1 in a
// temp folder) with a local stand-in for Google's token endpoint and a test Telegram bot token. Never touches real data.
// Wrangler: $WRANGLER if set, else `npx wrangler@4.168.0`.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { createHash, createHmac } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wrangler = (process.env.WRANGLER || 'npx --yes wrangler@4.168.0').split(' ');
const run = (cmd, argv, opts = {}) => spawnSync(cmd, argv, { stdio: 'inherit', cwd: ROOT, ...opts }).status ?? 1;
const unitFiles = readdirSync(join(ROOT, 'test')).filter((f) => f.endsWith('-unit.test.mjs')).map((f) => join(ROOT, 'test', f));
let failed = run(process.execPath, ['--test', ...unitFiles]);

const port = await new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const state = mkdtempSync(join(tmpdir(), 'mykola-account-test-'));
const persist = ['--persist-to', state];
if (run(wrangler[0], [...wrangler.slice(1), 'd1', 'migrations', 'apply', 'mykola-account-preview', '-c', 'wrangler.toml', '--local', '--env', 'preview', ...persist], { stdio: ['ignore', 'ignore', 'inherit'] })) process.exit(1);
// service accounts for the tests: a tester, an admin and a disabled one (tokens only in this process); then the triggers:
// a person account can never become a service account, and a service account can never get a provider identity
const svc = { tester: 'c'.repeat(64), admin: 'd'.repeat(64), off: 'b'.repeat(64), busy: 'f'.repeat(64) };
const sh256 = (x) => createHash('sha256').update(x).digest('hex');
const d1 = (sql, stdio = ['ignore', 'ignore', 'inherit']) => run(wrangler[0], [...wrangler.slice(1), 'd1', 'execute', 'mykola-account-preview', '-c', 'wrangler.toml', '--local', '--env', 'preview', ...persist, '--command', sql], { stdio });
const t0 = new Date().toISOString();
const rows = Object.entries(svc).map(([name, tok], i) => {
  const id = String(i + 1).repeat(32);
  return `INSERT INTO accounts (id, created_at) VALUES ('${id}', '${t0}'); INSERT INTO service_accounts (account_id, name, role, token_hash, created_at, updated_at, disabled_at) VALUES ('${id}', 'test-${name}', '${name === 'admin' ? 'admin' : 'tester'}', '${sh256('svc|' + tok)}', '${t0}', '${t0}', ${name === 'off' ? `'${t0}'` : 'NULL'});`;
}).join(' ');
if (d1(rows)) process.exit(1);
const person = `INSERT INTO accounts (id, created_at) VALUES ('${'9'.repeat(32)}', '${t0}'); INSERT INTO identities (provider, subject_hash, account_id, created_at) VALUES ('google', '${'9'.repeat(64)}', '${'9'.repeat(32)}', '${t0}');`;
if (d1(person)) process.exit(1);
// browser tickets made by hand: one older than 60 seconds, one of an admin account (the API never makes either)
const ticket = (c, account, ago) => `INSERT INTO auth_states (state_hash, provider, account_id, return_to, ip_hash, created_at) VALUES ('${sh256('t|' + c.repeat(64))}', 'service', '${account.repeat(32)}', '/uk/', 'service', '${new Date(Date.now() + ago).toISOString()}');`;
if (d1(ticket('1', '1', -120e3) + ticket('2', '2', 600e3))) process.exit(1);
// premium grants: active (stored lowercase, Google returns the same address), ended, not started yet
const day = 86400e3, iso = (ms) => new Date(Date.now() + ms).toISOString();
if (d1(`INSERT INTO grants (email, plan, starts_at, ends_at, note, created_at, greeting_uk, greeting_en) VALUES ('g-prem@example.com', 'premium', '${iso(-day)}', '${iso(day)}', 'test', '${t0}', 'Вітаємо', 'Congrats'), ('g-old@example.com', 'premium', '${iso(-2 * day)}', '${iso(-day)}', 'test', '${t0}', NULL, NULL), ('g-later@example.com', 'premium', '${iso(day)}', '${iso(2 * day)}', 'test', '${t0}', NULL, NULL)`)) process.exit(1);
const quiet = ['ignore', 'ignore', 'ignore'];
if (!d1(`INSERT INTO service_accounts (account_id, name, role, token_hash, created_at, updated_at) VALUES ('${'9'.repeat(32)}', 'test-person', 'admin', '${'e'.repeat(64)}', '${t0}', '${t0}')`, quiet)) { console.error('# trigger missing: a person account became a service account'); failed = 1; }
if (!d1(`INSERT INTO identities (provider, subject_hash, account_id, created_at) VALUES ('google', '${'8'.repeat(64)}', '${'1'.repeat(32)}', '${t0}')`, quiet)) { console.error('# trigger missing: a service account got a provider identity'); failed = 1; }
if (!d1(`UPDATE service_accounts SET account_id = '${'9'.repeat(32)}' WHERE name = 'test-admin'`, quiet)) { console.error('# trigger missing: a service account moved to a person account'); failed = 1; }
// Google's token endpoint stand-in: the code is the Google account id; the id_token is for client "test-client"
const stub = createHttpServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const q = new URLSearchParams(body);
    if (q.get('code') === 'bad' || !q.get('code_verifier')) { res.writeHead(400); return res.end('{}'); }
    const claims = { iss: 'https://accounts.google.com', aud: 'test-client', exp: Math.floor(Date.now() / 1000) + 300, sub: q.get('code'), email: `${q.get('code')}@example.com`, email_verified: true };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id_token: 'h.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.s' }));
  });
}).listen(0, '127.0.0.1');
await new Promise((ok) => stub.on('listening', ok));
const vars = ['ACCOUNT_PEPPER:test-pepper', 'GOOGLE_CLIENT_ID:test-client', 'GOOGLE_CLIENT_SECRET:test-secret', 'GOOGLE_AUTH_BASE:https://accounts.example',
  `GOOGLE_TOKEN_BASE:http://127.0.0.1:${stub.address().port}`, 'TELEGRAM_BOT_USERNAME:TestLoginBot', 'TELEGRAM_BOT_TOKEN:local-test-bot-token',
  // the owner's Google identity in the tests: Google account id "g-owner"
  'OWNER_GOOGLE_HASH:' + createHmac('sha256', 'test-pepper').update('google|g-owner').digest('hex')].flatMap((v) => ['--var', v]);
const dev = spawn(wrangler[0], [...wrangler.slice(1), 'dev', '-c', 'wrangler.toml', '--env', 'preview', '--port', String(port), '--ip', '127.0.0.1', ...persist, ...vars],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; dev.stdout.on('data', (d) => { log += d; }); dev.stderr.on('data', (d) => { log += d; });
const stop = () => { try { process.kill(-dev.pid, 'SIGTERM'); } catch {} stub.close(); };
process.on('exit', stop); process.on('SIGINT', () => process.exit(130));
const base = `http://127.0.0.1:${port}`;
let up = false;
for (let i = 0; i < 120 && !up && dev.exitCode === null; i++) {
  try { up = (await fetch(base + '/api/auth/me')).ok; } catch {}
  if (!up) await new Promise((r) => setTimeout(r, 500));
}
if (!up) { console.error('# the local Worker did not start:\n' + log.slice(-3000)); stop(); process.exit(1); }
failed |= await new Promise((ok) => spawn(process.execPath, ['--test', join(ROOT, 'test/api.test.mjs')], { stdio: 'inherit', cwd: ROOT, env: { ...process.env, ACCOUNT_BASE: base, SVC_TESTER: svc.tester, SVC_ADMIN: svc.admin, SVC_OFF: svc.off, SVC_BUSY: svc.busy } }).on('exit', (c) => ok(c ?? 1)));
stop();
rmSync(state, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
