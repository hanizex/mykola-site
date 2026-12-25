// A one-time browser sign-in link for a tester account (owner, 25 Dec 2026): works once, for 60 seconds.
//   node scripts/tester-link.mjs <claude-tester|anty-tester|che-tester> --env preview|production [--path /uk/account/]
// Reads the token from ~/.config/mykola-site/service/<env>-<name>.token (never printed) and prints the link. Open it at
// once in the browser that runs the test. A browser where a person is signed in is refused (403).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2), name = argv[0];
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const env = opt('--env'), origin = { preview: 'https://preview.mykola-5ut.pages.dev', production: 'https://mykola.pp.ua' }[env];
if (!origin || !/^[a-z0-9-]{3,32}$/.test(name || '')) { console.error('usage: node scripts/tester-link.mjs <name> --env preview|production [--path /uk/account/]'); process.exit(2); }
const token = readFileSync(join(homedir(), '.config/mykola-site/service', `${env}-${name}.token`), 'utf8').trim();
const r = await fetch(origin + '/api/auth/service/ticket', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ return: opt('--path', '/uk/challenge/express/') }) });
const b = await r.json().catch(() => ({}));
if (!r.ok || !b.url) { console.error(`no link: ${r.status} ${b.error || ''}`); process.exit(1); }
console.log(origin + b.url);
