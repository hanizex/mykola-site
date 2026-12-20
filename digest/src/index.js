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
// Real visitors only: no agent QA, no owner or tester accounts, no previews, and no browser ever signed in by the owner or a
// tester (device_accounts), even when that browser is signed out now.
const REAL = "src_type != 'qa' AND role = '' AND env = 'prod' AND (did = '' OR did NOT IN (SELECT did FROM device_accounts WHERE role != ''))";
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
    `SELECT src_type, SUM(c) n FROM (SELECT day, src_type, COUNT(DISTINCT vid) c FROM events WHERE ${REAL} AND name='page_view' AND day>=? AND day<? GROUP BY day, src_type) GROUP BY src_type ORDER BY n DESC`
  ).bind(from, today).all();
  const visits = (bySrc.results || []).reduce((a, r) => a + r.n, 0);

  const daily = async (where, ...b) => one(db, `SELECT COALESCE(SUM(c),0) FROM (SELECT day, COUNT(DISTINCT vid) c FROM events WHERE ${REAL} AND ${where} AND day>=? AND day<? GROUP BY day)`, ...b, from, today);
  const intro = await daily("name='intro_click'");
  const reqSent = await daily("name='request_sent'");
  // the AI quiz on /challenge/ (Express sends the same names from /challenge/express/ since 13 Dec 2026: kept apart)
  const chStart = await daily("name='challenge_start' AND path NOT LIKE '%/challenge/express/%'");
  const chDone = await daily("name='challenge_done' AND path NOT LIKE '%/challenge/express/%'");
  const cta = await daily("name='cta_click'");   // any button marked cta (Express, examples, tools, request...), not only the request form
  const reqOpen = await daily("name='page_view' AND path IN ('/request/','/uk/request/')");

  const top = await db.prepare(
    `SELECT path, SUM(c) n FROM (SELECT day, path, COUNT(DISTINCT vid) c FROM events WHERE ${REAL} AND name='page_view' AND day>=? AND day<? AND path NOT LIKE '/api/%' GROUP BY day, path) GROUP BY path ORDER BY n DESC LIMIT 6`
  ).bind(from, today).all();

  // People (12 Dec 2026): a person = the site account when signed in, else the browser's visitor cookie. "Returning" = seen
  // before this week. Browsers without the cookie (no consent) are not in these two numbers, only in visits above.
  const ppl = await db.prepare(
    `SELECT COUNT(*) n, SUM(first_ts < ?) back FROM (SELECT CASE WHEN aid != '' THEN aid ELSE did END p, MIN(ts) first_ts FROM events
     WHERE ${REAL} AND (aid != '' OR did != '') GROUP BY p HAVING MAX(ts) >= ? AND MIN(ts) < ?)`
  ).bind(t0, t0, t1).first().catch(() => null);
  const leads = await db.prepare(
    `SELECT COUNT(*) n, SUM(source = 'form') form, SUM(source = 'calendly') cal FROM leads WHERE env = 'prod' AND role = '' AND ts >= ? AND ts < ?`
  ).bind(t0 * 1000, t1 * 1000).first().catch(() => null);

  // JavaScript errors of real visitors this week, with the most affected browser / OS / device (owner, 13 Dec 2026)
  const jsErr = await db.prepare(
    `SELECT COUNT(*) n, COUNT(DISTINCT COALESCE(NULLIF(did,''), vid)) people FROM events WHERE name = 'js_error' AND ${REAL} AND ts >= ? AND ts < ?`
  ).bind(t0, t1).first().catch(() => null);
  const jsTop = jsErr && jsErr.n ? await db.prepare(
    `SELECT device || ' · ' || os || ' · ' || browser k, COUNT(*) n FROM events WHERE name = 'js_error' AND ${REAL} AND ts >= ? AND ts < ? GROUP BY k ORDER BY n DESC LIMIT 1`
  ).bind(t0, t1).first().catch(() => null) : null;

  // Express growth funnel (Anty 68, owner 13 Dec 2026): attempts by their id in detail ("a=<id> ..."), not by clicks.
  const ATT = "substr(detail, 3, instr(detail || ' ', ' ') - 3)";
  const xp = await db.prepare(
    `SELECT COUNT(DISTINCT CASE WHEN name='challenge_start' THEN ${ATT} END) started, COUNT(DISTINCT CASE WHEN name='challenge_done' THEN ${ATT} END) done
     FROM events WHERE ${REAL} AND path LIKE '%/challenge/express/%' AND name IN ('challenge_start','challenge_done') AND detail LIKE 'a=%' AND ts >= ? AND ts < ?`
  ).bind(t0, t1).first().catch(() => null);
  const xpSrc = await db.prepare(
    `SELECT COALESCE(NULLIF(utm_source,''), NULLIF(src,''), src_type) k, COUNT(DISTINCT ${ATT}) n FROM events
     WHERE ${REAL} AND name='challenge_done' AND path LIKE '%/challenge/express/%' AND detail LIKE 'a=%' AND ts >= ? AND ts < ? GROUP BY k ORDER BY n DESC LIMIT 3`
  ).bind(t0, t1).all().catch(() => null);
  const shr = await db.prepare(
    `SELECT SUM(name='share_download_png') png, SUM(name='share_publish' AND detail NOT LIKE '% off') pub, SUM(name='share_copy_link') copy,
     SUM(name='share_social') social, SUM(name='share_certificate') cert FROM events WHERE ${REAL} AND name LIKE 'share_%' AND COALESCE(detail,'') NOT LIKE 'archetype %' AND ts >= ? AND ts < ?`
  ).bind(t0, t1).first().catch(() => null);
  // Archetype SEO pages (Anty 68-71, from 13 Dec 2026): views, dilemma answers, shares and clicks on to Express.
  const arc = await db.prepare(
    `SELECT SUM(name='page_view') views, COUNT(DISTINCT CASE WHEN name='page_view' THEN sid END) people, SUM(name='archetype_dilemma' AND detail NOT LIKE '% changed') picks,
     SUM(name IN ('share_copy_link','share_social')) shares, SUM(name='challenge_click') toExpress FROM events
     WHERE ${REAL} AND path LIKE '%/archetypes/%' AND ts >= ? AND ts < ?`
  ).bind(t0, t1).first().catch(() => null);

  // Channel funnel (Anty 93, owner 19 Dec 2026): per visit (sid), keyed by the visit's campaign, else its source, else the
  // source type. People who reached each step; Q1 = answered at least one question.
  const CH = "COALESCE(NULLIF(utm_campaign,''), NULLIF(utm_source,''), CASE WHEN src_type IN ('direct','') THEN 'direct' ELSE src_type END)";
  const chan = await db.prepare(
    `SELECT ${CH} k, COUNT(DISTINCT CASE WHEN name='page_view' THEN sid END) views, COUNT(DISTINCT CASE WHEN name='challenge_click' THEN sid END) clicks,
     COUNT(DISTINCT CASE WHEN name='challenge_answer' THEN sid END) q1, COUNT(DISTINCT CASE WHEN name='challenge_done' THEN sid END) done,
     COUNT(DISTINCT CASE WHEN name='auth_signin_complete' THEN sid END) signin, COUNT(DISTINCT CASE WHEN name IN ('share_publish','share_download_png','share_copy_link','share_social') THEN sid END) shares,
     COUNT(DISTINCT CASE WHEN name='consult_click' THEN sid END) consult
     FROM events WHERE ${REAL} AND sid != '' AND ts >= ? AND ts < ? GROUP BY k ORDER BY views DESC LIMIT 10`
  ).bind(t0, t1).all().catch(() => null);
  // Retention snapshot: signed-in Express finishers of the last 30 days, how many went on to Standard, Deep or Custom within
  // 7 and 30 days of their first finish, and people (account, else browser) seen on 2+ days this week.
  const ret = await db.prepare(
    `WITH f AS (SELECT aid, MIN(ts) t FROM events WHERE ${REAL} AND aid != '' AND name='challenge_done' AND ts >= ? AND ts < ? GROUP BY aid),
     g AS (SELECT f.aid, MIN(e.ts) - f.t d FROM f JOIN events e ON e.aid = f.aid AND e.name='challenge_start' AND e.detail NOT LIKE '%plan=express%' AND e.ts > f.t GROUP BY f.aid)
     SELECT (SELECT COUNT(*) FROM f) fin, (SELECT COUNT(*) FROM g WHERE d <= 7*86400) p7, (SELECT COUNT(*) FROM g WHERE d <= 30*86400) p30`
  ).bind(t1 - 30 * DAY, t1).first().catch(() => null);
  const back = await one(db,
    `SELECT COUNT(*) FROM (SELECT CASE WHEN aid != '' THEN aid ELSE did END p FROM events WHERE ${REAL} AND (aid != '' OR did != '') AND ts >= ? AND ts < ? GROUP BY p HAVING COUNT(DISTINCT day) >= 2)`, t0, t1).catch(() => '?');
  const si = await db.prepare(
    `SELECT SUM(name='auth_signin_start') st, SUM(name='auth_signin_complete') ok, SUM(name='auth_signin_failed') bad, SUM(name='auth_signin_abandoned') gone
     FROM events WHERE ${REAL} AND name LIKE 'auth_signin_%' AND ts >= ? AND ts < ?`
  ).bind(t0, t1).first().catch(() => null);

  // Telegram delivery log (notify_log): how many messages to the owner went out this week and how many did not. Production
  // only: previews have no Telegram secrets on purpose (tests never message the owner), so their rows are not failures.
  const tg = await db.prepare(
    `SELECT COALESCE(SUM(ok),0) sent, COUNT(*)-COALESCE(SUM(ok),0) failed FROM notify_log WHERE host NOT LIKE '%.pages.dev' AND ts>=? AND ts<?`
  ).bind(t0 * 1000, t1 * 1000).first().catch(() => null);
  const lastFail = tg && tg.failed ? await db.prepare(
    `SELECT kind, status, note FROM notify_log WHERE ok=0 AND host NOT LIKE '%.pages.dev' AND ts>=? AND ts<? ORDER BY ts DESC LIMIT 1`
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
    `Leads: ${leads ? leads.n : '?'}${leads && leads.n ? ` (form ${leads.form}, Calendly ${leads.cal})` : ''}`,
    `People with a visitor id: ${ppl ? ppl.n : '?'}${ppl && ppl.n ? `, of them returning ${ppl.back || 0}` : ''}`,
    `Consultation requests sent: ${reqSent}`,
    `Challenge AI: started ${chStart}, finished ${chDone}`,
    '',
    '<b>Managerial DNA (Express)</b>',
    xp ? `Attempts: started ${xp.started}, finished ${xp.done}` + (xp.started ? ` (${Math.round((xp.done / xp.started) * 100)}%)` : '') : 'Attempts: ?',
    `Top sources by finishes: ${(xpSrc && xpSrc.results && xpSrc.results.length) ? xpSrc.results.map((r) => `${esc(r.k)} ${r.n}`).join(' · ') : 'none yet'}`,
    shr ? `Shares: PNG ${shr.png || 0}, public links ${shr.pub || 0}, copied links ${shr.copy || 0}, social ${shr.social || 0}, certificates ${shr.cert || 0}` : 'Shares: ?',
    arc ? `Archetype pages: ${arc.views || 0} views (${arc.people || 0} people), dilemma answers ${arc.picks || 0}, shares ${arc.shares || 0}, on to Express ${arc.toExpress || 0}` : 'Archetype pages: ?',
    '',
    '<b>Channels</b> (visits: views · Express clicks · Q1 · done · sign-ins · shares · consult)',
    (chan && chan.results && chan.results.length) ? chan.results.map((r) => `${esc(r.k)}: ${r.views} · ${r.clicks} · ${r.q1} · ${r.done} · ${r.signin} · ${r.shares} · ${r.consult}`).join('\n') : 'no data',
    si ? `Sign-in: started ${si.st || 0}, completed ${si.ok || 0}, failed ${si.bad || 0}, abandoned ${si.gone || 0}` : 'Sign-in: ?',
    ret ? `<b>Retention</b>: signed-in finishers (30 days) ${ret.fin || 0}, went on to Standard/Deep/Custom ${ret.p7 || 0} in 7d, ${ret.p30 || 0} in 30d; people back on 2+ days this week ${back}` : `<b>Retention</b>: ?; people back on 2+ days this week ${back}`,
    '',
    '<b>Top pages</b>',
    pages,
    '',
    `<b>Page errors (JavaScript)</b>: ${jsErr ? jsErr.n : '?'}` + (jsErr && jsErr.n ? `, people ${jsErr.people}` + (jsTop ? `; most on ${esc(jsTop.k)} (${jsTop.n})` : '') : ''),
    tg ? `<b>Telegram delivery</b>: sent ${tg.sent}, failed ${tg.failed}` + (lastFail ? ` (last: ${esc(lastFail.kind)} ${lastFail.status} ${esc(lastFail.note)})` : '') : '<b>Telegram delivery</b>: no log',
  ].join('\n');
}

// IPv4 in one statement; IPv6 in batches of 500 (a weekly run catches up quickly, with few writes).
export const shortIp = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') + '::' : ip.replace(/\.\d+$/, '.0'));
async function shortenIps(db, table, before) {
  await db.prepare(`UPDATE ${table} SET ip = rtrim(ip, '0123456789') || '0' WHERE ts < ? AND ip LIKE '%.%' AND ip NOT LIKE '%:%' AND ip NOT LIKE '%.0'`).bind(before).run();
  const { results } = await db.prepare(`SELECT rowid AS r, ip FROM ${table} WHERE ts < ? AND ip LIKE '%:%' AND ip NOT LIKE '%::' LIMIT 500`).bind(before).all();
  if (results.length) await db.batch(results.map((x) => db.prepare(`UPDATE ${table} SET ip = ? WHERE rowid = ?`).bind(shortIp(x.ip), x.r)));
}

async function run(env, event) {
  const manual = event.cron === 'manual';
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Sofia', hour: '2-digit', hourCycle: 'h23' }).format(new Date(event.scheduledTime)));
  if (!manual && hour !== 9) return; // the other DST trigger: skip

  // Statistics are kept forever (owner, 13 Dec 2026: year-to-year comparisons). Only the IP address is shortened after 36 months (owner, 13 Dec 2026)
  // (IPv4: last number -> 0; IPv6: first 4 groups + ::); city, region and network stay. Leads keep their
  // contacts (deleted only on the person's request, by hand).
  try { await shortenIps(env.DB, 'events', Math.floor(Date.now() / 1000) - 1096 * DAY); await shortenIps(env.DB, 'leads', Date.now() - 1096 * DAY * 1000); }
  catch (e) { console.log('digest: IP shortening failed', String((e && e.message) || e).slice(0, 120)); }
  const text = await buildReport(env.DB, event.scheduledTime || Date.now());
  if (env.DRY_RUN) { console.log(text); return; }
  const ok = await sendTelegram(env, { kind: 'digest', host: 'mykola-digest', text }); // logged in notify_log
  console.log('digest: telegram', ok ? 'sent' : 'failed'); // never log the token or the response body
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(run(env, event)); },
  async fetch() { return new Response('Not found', { status: 404 }); },
};
