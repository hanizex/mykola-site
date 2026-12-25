// Cloudflare Turnstile check on the server (capacity plan 0.5, 12 Dec 2026), shared by every form that uses it.
// true = passed, false = rejected (or no token), null = Turnstile could not be reached (callers let the request through:
// a check that is down never locks people out). The secret TURNSTILE_WIDGET is set per Pages environment.
export async function turnstile(secret, token, ip) {
  if (!token) return false;
  try {
    const form = new FormData();
    form.append('secret', secret); form.append('response', String(token).slice(0, 2048));
    if (ip) form.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    return (await r.json()).success === true;
  } catch (e) { return null; }
}

// Express gate (owner, 17 Dec 2026: "we are defending ourselves against real people"): the codes too, so the gate can
// (1.5 s at most: a person is waiting) refuse only a token that is forged, and let through a missing, expired or duplicate one (rate limits stay on).
export async function turnstileVerdict(secret, token, ip) {
  if (!token) return { success: false, codes: ['missing-input-response'] };
  try {
    const form = new FormData();
    form.append('secret', secret); form.append('response', String(token).slice(0, 2048));
    if (ip) form.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(1500) });
    if (!r.ok) return null;
    const d = await r.json();
    return { success: d.success === true, codes: Array.isArray(d['error-codes']) ? d['error-codes'] : [] };
  } catch (e) { return null; }
}
