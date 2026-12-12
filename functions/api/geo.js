// GET /api/geo - tells the page whether to ask for analytics consent.
// The banner is shown only to visitors from the EU, the EEA, the UK and Switzerland, where the law asks for consent
// before analytics cookies. Elsewhere analytics loads without a question. Unknown country = ask (safe side).
// Nothing is stored; the country comes from Cloudflare's request data. The list lives in _lib/identity.js (also used to
// decide when the site's own visitor cookie may be set).
import { askConsent } from '../_lib/identity.js';

export function onRequestGet({ request }) {
  const cc = (request.cf && request.cf.country) || '';
  return new Response(JSON.stringify({ consent: askConsent(cc) }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
  });
}
