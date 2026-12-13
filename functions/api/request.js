import { turnstile } from '../_lib/turnstile.js';
import { sendTelegram } from '../_lib/telegram.js';
import { readCookies, whoAmI, DEVICE_COOKIE, netOf, deviceOf } from '../_lib/identity.js';

// POST /api/request — consultation request form (name, contact, LinkedIn link, a few words about the problem).
// Lead journal (owner, 12 Dec 2026): every request is stored in D1 `leads` with who sent it (account, browser, visit history)
// and its source, then sent to the owner's Telegram with a one-line history. The visitor sees "sent" when the request was
// stored or Telegram accepted it, so it is never lost when one of the two fails. Personal fields (name, contact, LinkedIn,
// message) are erased after 12 months (privacy page); status, amount and source stay for CAC / LTV.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  // Fetch Metadata: browsers mark requests from other websites as cross-site; only this site may post here.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'bad_request' }, 400); }

  // Bots: a filled hidden field or a form submitted within 2.5 s gets a fake "ok" and nothing is sent.
  if (clip(b.hp, 50) || !(Number(b.ms) >= 2500)) return json({ ok: true });
  // Turnstile (12 Dec 2026): every request lands in the owner's Telegram, so a script must not be able to flood it.
  // A rejected token is refused; when Turnstile cannot be reached the request goes through (never lose a real request).
  if (env.TURNSTILE_WIDGET && (await turnstile(env.TURNSTILE_WIDGET, b.ts, request.headers.get('cf-connecting-ip'))) === false) return json({ error: 'bot_check' }, 403);

  const name = clip(b.name, 80).replace(/\s+/g, ' ');
  let li = clip(b.li, 200);
  let contact = clip(b.contact, 120).replace(/\s+/g, '');
  const msg = clip(b.msg, 1000);
  li = li.replace(/\s+/g, '');
  // A bare LinkedIn handle ("name", "@name", "in/name") becomes the profile link (the form does the same).
  const handle = !/linkedin\.com\//i.test(li) && li.match(/^@?(?:in\/)?([A-Za-z0-9_%.-]{3,100})\/?$/);
  if (handle) li = 'https://www.linkedin.com/in/' + handle[1];
  if (li && !/^https?:\/\//i.test(li)) li = 'https://' + li;
  // Contact: an email or a Telegram @username / t.me link. LinkedIn: optional when a contact is given.
  const isMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact);
  const tg = contact.match(/^(?:@|(?:https?:\/\/)?t\.me\/)([A-Za-z0-9_]{4,32})$/i);
  if (tg) contact = '@' + tg[1];
  const contactOk = isMail || !!tg;
  const liOk = /^https?:\/\/([\w-]+\.)?linkedin\.com\/\S{2,}$/i.test(li);
  if (contact && !contactOk) return json({ error: 'invalid' }, 400);
  if (li && !liOk) return json({ error: 'invalid' }, 400);
  if (!contactOk && !liOk) return json({ error: 'invalid' }, 400);
  if (name.length < 2 || msg.length < 10) return json({ error: 'invalid' }, 400);

  const lang = b.l === 'uk' ? 'UA' : 'EN';
  const t = b.t && typeof b.t === 'object' ? b.t : {};
  const src = [clip(t.r, 60), clip(t.s, 40)].filter(Boolean).join(' / ') || 'direct';
  const from = /^\/[\w\-./?=&%#]*$/.test(clip(b.f, 120)) ? clip(b.f, 120) : '';
  const lines = [`📝 <b>Consultation request</b> (${lang})`, `Name: ${esc(name)}`];
  if (contact) lines.push(`Contact: ${esc(contact)}${tg ? ` (https://t.me/${tg[1]})` : ''}`);
  if (li) lines.push(`LinkedIn: ${esc(li)}`);

  const now = Date.now(), host = new URL(request.url).hostname;
  // the browser's visitor cookie as it is (set by /api/event only where allowed, removed there after "Decline"); never set here
  const dc = readCookies(request)[DEVICE_COOKIE] || '';
  const did = /^[0-9a-f]{32}$/.test(dc) ? dc : '';
  const who = await whoAmI(env, request);
  const role = who && who.role ? who.role : ['claude', 'anty', 'che'].includes(b.qa) ? 'tester' : b.me === 1 ? 'owner' : '';
  const sid = /^[0-9a-f]{16}$/.test(String(b.s || '')) ? b.s : '';
  const hist = await history(env, did, who && who.aid, request.headers.get('cf-connecting-ip') || '');
  const [ip, city, region, asn, org] = netOf(request);
  const dev = deviceOf(request, b.dv);
  const devLine = `Device: ${dev[3]} · ${esc(dev[2])} · ${esc(dev[1])}${dev[4] ? ` · screen ${esc(dev[4])}` : ''}${dev[6] ? ` · ${esc(dev[6])}` : ''}.\n`;
  const whereLine = ip ? `Where: ${esc([city, region, request.cf && request.cf.country].filter(Boolean).join(', ') || '?')} · ${esc(org || '?')}${asn ? ` (AS${asn})` : ''} · IP ${esc(ip)}.\n` : '';
  const histLine = hist ? `History${hist.byIp ? ' (same IP, 30 days)' : ''}: visit ${hist.visits || 1}${hist.first ? `, first seen ${new Date(hist.first * 1000).toISOString().slice(0, 10)}` : ''}${hist.firstSrc ? ` (${esc(hist.firstSrc)})` : ''}, ${hist.pages} pages${hist.dna ? ', did Managerial DNA' : ''}${hist.leads ? `, ${hist.leads} earlier request(s)` : ''}.` : 'History: unknown (no visitor cookie).';
  let leadId = null;
  if (env.DB) {
    try {
      const r = await env.DB.prepare(`INSERT INTO leads (ts, source, env, lang, name, contact, li, msg, did, aid, sid, role, src, utm_source, utm_medium, utm_campaign, from_page, visits, first_ts, status, updated_ts, ip, city, region, asn, org, ua, browser, os, device, screen, viewport, tz)
        VALUES (?, 'form', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`).bind(
        now, host === 'mykola.pp.ua' ? 'prod' : 'preview', lang, name, contact, li, msg, did, who ? who.aid : '', sid, role,
        clip(t.r, 100), clip(t.s, 60), clip(t.m, 60), clip(t.c, 60), from, hist ? hist.visits : 0, hist ? hist.first * 1000 : null, now, ...netOf(request), ...dev).first();
      leadId = r ? r.id : null;
    } catch (e) { console.log('lead store failed', String((e && e.message) || e).slice(0, 160)); }
  }
  const text = `${lines.join('\n')}\n\n${esc(msg)}\n\n<i>${leadId ? `Lead #${leadId}${role ? ` (${role})` : ''}. ` : ''}${histLine}\n${whereLine}${devLine}Source: ${esc(src)}.${from ? ` From page: ${esc(from)}.` : ''} Reply within 1-2 working days: payment link + time slots (or a question / the free intro call).</i>`;

  const sent = await sendTelegram(env, { kind: 'request', host, ref: leadId ? `lead ${leadId}` : '', text });
  if (leadId) { try { await env.DB.prepare('UPDATE leads SET tg_ok = ? WHERE id = ?').bind(sent ? 1 : 0, leadId).run(); } catch (e) { /* the log row already says it */ } }
  if (!sent && !leadId) return json({ error: 'unavailable' }, 502);
  return json({ ok: true });
}

// What we know about this person before the request: visits (tab sessions), first visit and its source, pages, whether they
// finished Managerial DNA, earlier requests. By account when signed in (all their devices), else by this browser.
async function history(env, did, aid, ip) {
  if (!env.DB || (!did && !aid && !ip)) return null;
  // No visitor cookie and no account: the same IP address over the last 30 days (a household or office may share it).
  if (!did && !aid) {
    try {
      const r = await env.DB.prepare(`SELECT COUNT(DISTINCT NULLIF(sid, '')) AS visits, MIN(ts) AS first, SUM(name = 'page_view') AS pages, MAX(name = 'challenge_done') AS dna
        FROM events WHERE ip = ?1 AND ts > ?2`).bind(ip, Math.floor(Date.now() / 1000) - 30 * 86400).first();
      const l = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE ip = ?1').bind(ip).first();
      return { visits: r ? r.visits : 0, first: r ? r.first || 0 : 0, pages: r ? r.pages || 0 : 0, dna: r && r.dna ? 1 : 0, leads: l ? l.n : 0, firstSrc: '', byIp: true };
    } catch (e) { return null; }
  }
  const devs = aid ? "SELECT did FROM device_accounts WHERE aid = ?2 UNION SELECT ?1" : "SELECT ?1";
  try {
    const r = await env.DB.prepare(`SELECT COUNT(DISTINCT NULLIF(sid, '')) AS visits, MIN(ts) AS first, SUM(name = 'page_view') AS pages,
        MAX(name = 'challenge_done') AS dna FROM events WHERE (did <> '' AND did IN (${devs})) OR (?2 <> '' AND aid = ?2)`).bind(did || '', aid || '').first();
    const f = await env.DB.prepare(`SELECT src_type, src, utm_source, utm_campaign FROM events WHERE (did <> '' AND did IN (${devs})) OR (?2 <> '' AND aid = ?2) ORDER BY ts LIMIT 1`).bind(did || '', aid || '').first();
    const l = await env.DB.prepare(`SELECT COUNT(*) AS n FROM leads WHERE (did <> '' AND did = ?1) OR (?2 <> '' AND aid = ?2)`).bind(did || '', aid || '').first();
    if (!r || !r.first) return { visits: 0, first: 0, pages: 0, dna: 0, leads: l ? l.n : 0, firstSrc: '' };
    const firstSrc = f ? [f.src_type, f.utm_source || f.src, f.utm_campaign].filter(Boolean).join(' / ') : '';
    return { visits: r.visits, first: r.first, pages: r.pages || 0, dna: r.dna ? 1 : 0, leads: l ? l.n : 0, firstSrc };
  } catch (e) { console.log('lead history failed', String((e && e.message) || e).slice(0, 160)); return null; }
}
