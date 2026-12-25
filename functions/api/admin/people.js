// GET /api/admin/people?days=1|7|14|30&device=mobile|desktop - the numbers of /admin/people/ (owner, 25 Dec 2026).
// Owner's account only, checked with the account service on every request. Read-only. The answer has no IP address,
// city, name or account id; the IP is used only inside the query, to leave out the owner's and the agents' own visits.
import { whoAmI } from '../../_lib/identity.js';
import { compute, kyivOffset } from '../../_lib/people-stats.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
const PERIODS = new Set([1, 7, 14, 30]);

export async function onRequest({ request, env }) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'forbidden' }, 403);
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  if (!env.DB || !env.ACCOUNT) return json({ error: 'unavailable' }, 503);
  const who = await whoAmI(env, request);
  if (!who || who.role !== 'owner') return json({ error: 'owner_only' }, 403);

  const q = new URL(request.url).searchParams, asked = Number(q.get('days')), days = PERIODS.has(asked) ? asked : 7;
  const device = ['mobile', 'desktop'].includes(q.get('device')) ? q.get('device') : '';
  const now = Math.floor(Date.now() / 1000), off = kyivOffset(now);
  // from midnight in Kyiv; yesterday is always loaded, for the card on top
  const since = (Math.floor((now + off) / 86400) - Math.max(days, 2) + 1) * 86400 - off;
  const [rows, hist, links, plans] = (await env.DB.batch([
    env.DB.prepare(`SELECT ts, name, path, vid, src, src_type, utm_source, cc, device, org, did, aid, sid, role, detail,
      (role = '' AND ip != '' AND ip IN (SELECT ip FROM events WHERE env = 'prod' AND ts >= ?1 AND role != '' AND ip != '')) AS near
      FROM events WHERE env = 'prod' AND ts >= ?1 ORDER BY ts, id`).bind(since),
    env.DB.prepare(`SELECT did, aid, sid, CAST((ts + ?1) / 86400 AS INTEGER) AS d, MIN(ts) AS first_ts, MAX(role != '' OR src_type = 'qa') AS own,
      MAX(name = 'challenge_done') AS done, COUNT(*) AS n, MAX(org) AS org FROM events WHERE env = 'prod' AND (did != '' OR aid != '' OR sid != '') GROUP BY did, aid, sid, d`).bind(off),
    env.DB.prepare('SELECT did, aid, role FROM device_accounts'),
    env.DB.prepare("SELECT detail FROM events WHERE name = 'challenge_start' AND detail != ''"),
  ])).map((r) => r.results || []);
  return json(compute({ rows, hist, links, plans, now, days, device }));
}
