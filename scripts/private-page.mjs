// Write a password-protected page into D1 `private_pages` (served by functions/_lib/private-page.js).
//   PAGE_PASSWORD='...' node scripts/private-page.mjs put /uk/demo/ private/demo/uk.html [--local]
// Keeps the current password when PAGE_PASSWORD is not set (the row must exist then). One row write per 20 000 characters.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const [cmd, path, file] = process.argv.slice(2);
const local = process.argv.includes('--local');
if (cmd !== 'put' || !path || !file || !path.startsWith('/') || !path.endsWith('/')) {
  console.error('usage: PAGE_PASSWORD=... node scripts/private-page.mjs put /path/ <html file> [--local]');
  process.exit(2);
}
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const html = readFileSync(file, 'utf8');
const pass = process.env.PAGE_PASSWORD;
// D1 refuses statements over 100 KB: write the page in chunks (first statement sets it, the rest append).
const CHUNK = 20000; // characters; Cyrillic is 2 bytes each in UTF-8
const parts = [];
for (let i = 0; i < html.length; i += CHUNK) parts.push(html.slice(i, i + CHUNK));
const first = parts.shift() || '';
const head = pass
  ? `INSERT INTO private_pages (path, html, pass_hash, updated_at) VALUES (${q(path)}, ${q(first)}, ${q(createHash('sha256').update(pass).digest('hex'))}, datetime('now'))
     ON CONFLICT(path) DO UPDATE SET html = excluded.html, pass_hash = excluded.pass_hash, updated_at = excluded.updated_at;`
  : `UPDATE private_pages SET html = ${q(first)}, updated_at = datetime('now') WHERE path = ${q(path)};`;
const sql = [head, ...parts.map((c) => `UPDATE private_pages SET html = html || ${q(c)} WHERE path = ${q(path)};`)].join('\n');
const dir = mkdtempSync(join(tmpdir(), 'private-page-'));
const f = join(dir, 'put.sql');
const schema = 'CREATE TABLE IF NOT EXISTS private_pages (path TEXT PRIMARY KEY, html TEXT NOT NULL, pass_hash TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')));\n';
writeFileSync(f, schema + sql);
const r = spawnSync('npx', ['--yes', 'wrangler@4.168.0', 'd1', 'execute', 'mykola-site', local ? '--local' : '--remote', '--file', f, '-y'], { stdio: 'inherit' });
rmSync(dir, { recursive: true, force: true });
console.log(r.status === 0 ? `# ${path} written (${(html.length / 1024).toFixed(1)} KB, ${local ? 'local' : 'remote'} D1${pass ? ', password set' : ', password kept'})` : '# failed');
process.exit(r.status || 0);
