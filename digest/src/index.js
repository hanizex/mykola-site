// Weekly Telegram digest for mykola.pages.dev. Separate free cron Worker (Pages cannot run schedules).
// Send-only: one sendMessage to the owner's chat. No webhook, no getUpdates, so it never disturbs the bot's other jobs.
//
// Schedule: Saturday 09:00 Sofia time. Cron runs in UTC and Sofia switches between UTC+2 and UTC+3,
// so two triggers (06:00 and 07:00 UTC) are registered and the code sends only when it is 09:xx in Sofia.
//
// Manual test:  npx wrangler dev --test-scheduled   then   curl "http://localhost:8787/__scheduled?cron=manual"
// (add --var DRY_RUN:1 to print the message instead of sending it)

import { sendTelegram } from '../../functions/_lib/telegram.js';
const DAY = 86400;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);

async function one(db, sql, ...binds) {
  const r = await db.prepare(sql).bind(...binds).first();
  return r ? Object.values(r)[0] || 0 : 0;
}

export async function buildReport(db, nowMs) {
  const today = dayStr(nowMs), from = dayStr(nowMs - 7 * DAY * 1000), last = dayStr(nowMs - DAY * 1000);
  const t0 = Math.floor(Date.parse(from + 'T00:00:00Z') / 1000), t1 = Math.floor(Date.parse(today + 'T00:00:00Z') / 1000);

  // "visits" = sum over days of distinct daily visitor hashes (the hash rotates daily, so this is visits, not people)
  const bySrc = await db.prepare(
    `SELECT src_type, SUM(c) n FROM (SELECT day, src_type, COUNT(DISTINCT vid) c FROM events WHERE src_type != 'qa' AND name='page_view' AND day>=? AND day<? GROUP BY day, src_type) GROUP BY src_type ORDER BY n DESC`
  ).bind(from, today).all();
  const visits = (bySrc.results || []).reduce((a, r) => a + r.n, 0);

  const daily = async (where, ...b) => one(db, `SELECT COALESCE(SUM(c),0) FROM (SELECT day, COUNT(DISTINCT vid) c FROM events WHERE src_type != 'qa' AND ${where} AND day>=? AND day<? GROUP BY day)`, ...b, from, today);
  const intro = await daily("name='intro_click'");
  const reqSent = await daily("name='request_sent'");
  const chStart = await daily("name='challenge_start'");
  const chDone = await daily("name='challenge_done'");
  const cta = await daily("name='cta_click'");   // any button marked cta (Express, examples, tools, request...), not only the request form
  const reqOpen = await daily("name='page_view' AND path IN ('/request/','/uk/request/')");

  const top = await db.prepare(
    `SELECT path, SUM(c) n FROM (SELECT day, path, COUNT(DISTINCT vid) c FROM events WHERE src_type != 'qa' AND name='page_view' AND day>=? AND day<? AND path NOT LIKE '/api/%' GROUP BY day, path) GROUP BY path ORDER BY n DESC LIMIT 6`
  ).bind(from, today).all();

  // Telegram delivery log (notify_log): how many messages to the owner went out this week and how many did not
  const tg = await db.prepare(
    `SELECT COALESCE(SUM(ok),0) sent, COUNT(*)-COALESCE(SUM(ok),0) failed FROM notify_log WHERE ts>=? AND ts<?`
  ).bind(t0 * 1000, t1 * 1000).first().catch(() => null);
  const lastFail = tg && tg.failed ? await db.prepare(
    `SELECT kind, status, note FROM notify_log WHERE ok=0 AND ts>=? AND ts<? ORDER BY ts DESC LIMIT 1`
  ).bind(t0 * 1000, t1 * 1000).first() : null;

  const src = (bySrc.results || []).map((r) => `${r.src_type} ${r.n}`).join(' · ') || 'no data';
  const pages = (top.results || []).map((r, i) => `${i + 1}. <code>${esc(r.path)}</code> – ${r.n}`).join('\n') || 'no page views yet';
  return [
    `📊 <b>Weekly digest</b> · ${from} – ${last}`,
    '',
    `<b>Visits</b> (daily unique): ${visits}`,
    `<i>By source:</i> ${esc(src)}`,
    '',
    '<b>Funnel</b>',
    `Free intro button clicks: ${intro}`,
    `Main buttons clicked (all CTAs): ${cta}`,
    `Consultation form opened: ${reqOpen}`,
    `Consultation requests sent: ${reqSent}`,
    `Challenge AI: started ${chStart}, finished ${chDone}`,
    '',
    '<b>Top pages</b>',
    pages,
    '',
    tg ? `<b>Telegram delivery</b>: sent ${tg.sent}, failed ${tg.failed}` + (lastFail ? ` (last: ${esc(lastFail.kind)} ${lastFail.status} ${esc(lastFail.note)})` : '') : '<b>Telegram delivery</b>: no log',
  ].join('\n');
}

async function run(env, event) {
  const manual = event.cron === 'manual';
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Sofia', hour: '2-digit', hourCycle: 'h23' }).format(new Date(event.scheduledTime)));
  if (!manual && hour !== 9) return; // the other DST trigger: skip

  const text = await buildReport(env.DB, event.scheduledTime || Date.now());
  if (env.DRY_RUN) { console.log(text); return; }
  const ok = await sendTelegram(env, { kind: 'digest', host: 'mykola-digest', text }); // logged in notify_log
  console.log('digest: telegram', ok ? 'sent' : 'failed'); // never log the token or the response body
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(run(env, event)); },
  async fetch() { return new Response('Not found', { status: 404 }); },
};
