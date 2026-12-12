#!/usr/bin/env node
// Lead journal (D1 mykola-site, table leads) from the terminal. Used by Claude when the owner reports a lead or an outcome
// (owner, 12 Dec 2026: Calendly bookings are not visible to the site on the free Calendly plan, so the owner tells which
// email booked and Claude adds it here).
//
//   node scripts/lead.mjs list [--all]                        recent leads (production, real people; --all adds tests/preview)
//   node scripts/lead.mjs add --source calendly --contact a@b.c [--name "..."] [--date 2026-12-12] [--note "..."]
//   node scripts/lead.mjs set <id> [--status replied|booked|paid|lost|done] [--amount 50] [--note "..."]
//
// `add` looks the email up in the account service (mykola-account, identities.email): when that person has a site account,
// the lead is tied to it, so their visits, Managerial DNA and earlier requests join up. Reads and one write per command.
import { execFileSync } from 'node:child_process';

const W = ['--yes', 'wrangler@4.168.0', 'd1', 'execute'];
const q = (v) => (v === null || v === undefined || v === '' ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
function sql(db, command) {
  const out = execFileSync('npx', [...W, db, '--remote', '--json', '--command', command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const j = JSON.parse(out.slice(out.indexOf('[')));
  return j[0].results || [];
}
const args = process.argv.slice(2);
const cmd = args.shift();
const opt = {};
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) { const k = args[i].slice(2); opt[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; } else pos.push(args[i]);
}
const STATUSES = ['new', 'replied', 'booked', 'paid', 'done', 'lost'];
const day = (ms) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');

if (cmd === 'list') {
  const where = opt.all ? '' : "WHERE env = 'prod' AND role = ''";
  const rows = sql('mykola-site', `SELECT id, ts, source, status, amount_eur, name, contact, from_page, visits, utm_source, src, role, env, note FROM leads ${where} ORDER BY id DESC LIMIT 50`);
  for (const r of rows) console.log(`#${r.id} ${day(r.ts)} ${r.source.padEnd(8)} ${r.status.padEnd(7)} ${r.amount_eur ?? '-'}€  ${r.name || '-'} <${r.contact || '-'}>  visits ${r.visits}  ${r.utm_source || r.src || 'direct'}${r.from_page ? ' from ' + r.from_page : ''}${r.role ? ' [' + r.role + ']' : ''}${r.env !== 'prod' ? ' [' + r.env + ']' : ''}${r.note ? '  // ' + r.note : ''}`);
  if (!rows.length) console.log('no leads');
} else if (cmd === 'add') {
  const source = String(opt.source || 'manual');
  const contact = String(opt.contact || '').trim();
  if (!contact) throw new Error('--contact is required');
  const ts = opt.date ? Date.parse(opt.date + 'T12:00:00Z') : Date.now();
  if (!Number.isFinite(ts)) throw new Error('bad --date');
  let aid = '';
  if (/@/.test(contact)) {
    const hit = sql('mykola-account', `SELECT account_id FROM identities WHERE lower(email) = lower(${q(contact)}) LIMIT 1`);
    aid = hit[0] ? hit[0].account_id : '';
  }
  const status = source === 'calendly' ? 'booked' : 'new';
  const r = sql('mykola-site', `INSERT INTO leads (ts, source, env, name, contact, aid, status, note, updated_ts) VALUES (${ts}, ${q(source)}, 'prod', ${q(opt.name || '')}, ${q(contact)}, ${q(aid)}, ${q(status)}, ${q(opt.note || '')}, ${Date.now()}) RETURNING id`);
  console.log(`lead #${r[0].id} added (${source}, ${status})${aid ? ', tied to site account ' + aid.slice(0, 8) + '…' : ', no site account with this email'}`);
} else if (cmd === 'set') {
  const id = Number(pos[0]);
  if (!Number.isInteger(id)) throw new Error('usage: set <id> ...');
  const sets = [];
  if (opt.status) { if (!STATUSES.includes(opt.status)) throw new Error('status: ' + STATUSES.join('|')); sets.push(`status = ${q(opt.status)}`); if (opt.status === 'paid') sets.push(`paid_ts = COALESCE(paid_ts, ${Date.now()})`); }
  if (opt.amount !== undefined) { const a = Number(opt.amount); if (!Number.isFinite(a)) throw new Error('bad --amount'); sets.push(`amount_eur = ${a}`); }
  if (opt.note) sets.push(`note = ${q(opt.note)}`);
  if (!sets.length) throw new Error('nothing to change');
  const r = sql('mykola-site', `UPDATE leads SET ${sets.join(', ')}, updated_ts = ${Date.now()} WHERE id = ${id} RETURNING id, status, amount_eur`);
  console.log(r[0] ? `lead #${r[0].id}: ${r[0].status}, ${r[0].amount_eur ?? '-'}€` : `no lead #${id}`);
} else {
  console.log('usage: lead.mjs list [--all] | add --source calendly --contact <email> [--name] [--date] [--note] | set <id> [--status] [--amount] [--note]');
}
