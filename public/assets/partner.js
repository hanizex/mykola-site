// Partner landing (/p/, /uk/p/; scripts/build-partner.mjs). The head script already chose the variant (html[data-ab]).
// Here: the partner campaign from the URL (allowlist, else "other"; no campaign: "direct") goes into the Express link with
// the variant, and the page reports partner_view and challenge_click with "ab=<a|b> camp=<campaign>". site.js keeps the
// first-touch utm_source/utm_campaign for the visit, so the Express start and finish join this landing in D1.
(() => {
  const q = new URLSearchParams(location.search);
  const ab = document.documentElement.getAttribute('data-ab') === 'b' ? 'b' : 'a';
  const raw = (q.get('utm_campaign') || '').toLowerCase();
  const camp = !raw ? 'direct' : ['topvoice', 'notero', 'uprefs', 'embedify'].includes(raw) ? raw : 'other';
  const source = (q.get('utm_source') || 'partner').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40) || 'partner';
  const detail = `ab=${ab} camp=${camp}`;
  const cta = document.getElementById('pt-start');
  if (cta) {
    const u = new URL(cta.getAttribute('href'), location.origin);
    u.searchParams.set('utm_source', source);
    u.searchParams.set('utm_medium', 'landing');
    u.searchParams.set('utm_campaign', camp);
    u.searchParams.set('utm_content', 'ab-' + ab);
    u.searchParams.set('ab', ab);
    cta.setAttribute('href', u.pathname + u.search + u.hash);
    cta.addEventListener('click', () => { try { window.__send && window.__send('challenge_click', { e: detail }); } catch (e) { /* tracking only */ } });
  }
  const view = () => { try { window.__send && window.__send('partner_view', { e: detail }); } catch (e) { /* tracking only */ } };
  if (window.__send) view(); else addEventListener('load', view);
})();
