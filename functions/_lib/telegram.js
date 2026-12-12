// Every message to the owner's Telegram goes through here, and every attempt leaves one row in notify_log (D1 mykola-site),
// sent or not (owner, 12 Dec 2026: "without logs there is no proof, nothing to check and nothing to fix").
// The row keeps when, which host, what kind, a short reference (a route or a public page code), whether Telegram accepted
// it, its HTTP status and Telegram's error description. Never the message text, never the token, never personal data.
// One row per message (alerts are already rate-limited), rows older than 90 days are pruned now and then.
const KEEP_MS = 90 * 86400 * 1000;

export async function sendTelegram(env, { kind, host = '', ref = '', text }) {
  let ok = 0, status = 0, note = '';
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    note = 'secrets missing';
  } else {
    try {
      const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      });
      status = res.status; ok = res.ok ? 1 : 0;
      if (!res.ok) { try { note = String((await res.json()).description || ''); } catch (e) { /* not json */ } }
    } catch (e) { note = String((e && e.message) || e); }
  }
  await logSend(env, { t: Date.now(), host, kind, ref, ok, status, note });
  return ok === 1;
}

export async function logSend(env, { t, host, kind, ref, ok, status, note }) {
  if (!env.DB) return;
  try {
    const ins = env.DB.prepare('INSERT INTO notify_log (ts, host, kind, ref, ok, status, note) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(t, String(host).slice(0, 60), String(kind).slice(0, 30), String(ref).slice(0, 120), ok, status, String(note).slice(0, 200));
    if (Math.random() < 0.05) await env.DB.batch([ins, env.DB.prepare('DELETE FROM notify_log WHERE ts < ?').bind(t - KEEP_MS)]);
    else await ins.run();
  } catch (e) { console.log('notify_log write failed', kind, String((e && e.message) || e).slice(0, 120)); }
}
