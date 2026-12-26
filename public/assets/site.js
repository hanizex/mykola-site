/* First-party analytics (visitor cookie mk_d with consent where required) + gentle reveal.
   Do Not Track and GPC do not switch statistics off (owner, 13 Dec 2026). */
(() => {
  'use strict';

  // --- reveal on scroll (decorative) ---
  const els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach((el) => io.observe(el));
  } else {
    els.forEach((el) => el.classList.add('in'));
  }

  // --- site account: "Sign in" or "Account" in the header of every page (owner, 3 Dec 2026) ---
  // Reads only the readable mk_in flag cookie set at sign-in, so a page view makes no extra request.
  try {
    const head = document.querySelector('header.site .wrap');
    if (head && !location.pathname.startsWith('/r/') && !location.pathname.startsWith('/uk/r/')) {
      const uk = document.documentElement.lang === 'uk';
      const signed = /(?:^|;\s*)mk_in=1(?:;|$)/.test(document.cookie);
      const onAccount = /^\/(uk\/)?account\/$/.test(location.pathname);
      const a = document.createElement('a');
      a.className = signed ? 'acct in' : 'acct';
      if (signed) document.documentElement.classList.add('mk-in');   // M6.6: pages hide signed-out-only lines (.anon-only)
      // 17 Dec 2026 (owner): signed out, "Sign in" starts Google sign-in at once and comes back to this page. Inside the
      // LinkedIn app Google refuses its web view, so there the link keeps going to the account page with its hint.
      const back = location.pathname + (/^\?[A-Za-z0-9\-._~=&%+]*$/.test(location.search) ? location.search : '') + (/^#[A-Za-z0-9\-._~=&%+]*$/.test(location.hash) ? location.hash : '');
      a.href = !signed && !/LinkedInApp/i.test(navigator.userAgent)
        ? '/api/auth/google/start?return=' + encodeURIComponent(back)
        : (uk ? '/uk' : '') + '/account/' + (onAccount ? '' : '?return=' + encodeURIComponent(location.pathname + location.hash));
      a.rel = 'nofollow';   // 14 Dec 2026: the sign-in page is noindex; search engines need not follow it from every page
      a.textContent = signed ? (uk ? 'Акаунт' : 'Account') : (uk ? 'Увійти' : 'Sign in');
      if (onAccount) a.setAttribute('aria-current', 'page');
      let nav = head.querySelector('nav');
      if (!nav) { nav = document.createElement('nav'); head.append(nav); }
      const lang = nav.querySelector('a[hreflang]');
      nav.insertBefore(a, lang || null);
      // 11 Dec 2026 (owner): the flag alone could show "Account" while the sign-in was gone (expired or missing mk_s), and an
      // Express attempt then went to an anonymous account. With the flag set, the session is checked at most every 10
      // minutes per tab; /me clears the flag when there is no session, and the link turns back into "Sign in".
      // A network or service error changes nothing.
      if (signed) {
        let fresh = false;
        try { fresh = Date.now() - Number(sessionStorage.getItem('mk-chk') || 0) < 600000; } catch (e) { /* no storage: check */ }
        if (!fresh) fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
          if (!d) return;
          if (d.signed_in) { try { sessionStorage.setItem('mk-chk', String(Date.now())); } catch (e) { /* ignore */ } return; }
          a.className = 'acct'; a.textContent = uk ? 'Увійти' : 'Sign in';
          document.documentElement.classList.remove('mk-in');
          try { sessionStorage.removeItem('mk-chk'); } catch (e) { /* ignore */ }
        }).catch(() => {});
      }
    }
  } catch (e) { /* the header link is a convenience */ }

  // --- Oblivion HUD v5.0 theme toggle: the page follows the device (functions/_lib/theme-boot.js) until the button is used; that choice stays in localStorage ---
  try {
    const nav = document.querySelector('header.site nav');
    if (nav && !nav.querySelector('.theme-btn')) {
      const uk = document.documentElement.lang === 'uk';
      const root = document.documentElement;
      const getTheme = () => (root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-btn';
      const sync = () => {
        const light = getTheme() === 'light';
        btn.setAttribute('aria-pressed', String(light));
        btn.setAttribute('aria-label', light ? (uk ? 'Увімкнути темну тему' : 'Switch to dark theme') : (uk ? 'Увімкнути світлу тему' : 'Switch to light theme'));
        btn.textContent = light ? '☾ DARK' : '☀ LIGHT';
        const tc = document.querySelector('meta[name="theme-color"]');
        if (tc) tc.setAttribute('content', light ? '#F4F7FA' : '#05080F');
      };
      btn.addEventListener('click', () => {
        const next = getTheme() === 'light' ? 'dark' : 'light';
        root.setAttribute('data-theme', next);
        try { localStorage.setItem('mk-theme', next); } catch (e) { /* ignore */ }
        sync();
      });
      sync();
      // the device switched its theme while the page is open: follow it, unless the visitor chose one here
      window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
        try { if (/^(light|dark)$/.test(localStorage.getItem('mk-theme') || '')) return; } catch (err) { /* ignore */ }
        root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
        sync();
      });
      const lang = nav.querySelector('a[hreflang]');
      nav.insertBefore(btn, lang || null);
    }
  } catch (e) { /* theme toggle is progressive enhancement */ }

  // --- phones (under 640 px): a one-row header (name, language, menu button); the links open in a panel below ---
  // (owner's phone test, Anty entry 37). Links are moved, not copied, and move back on a wider screen.
  try {
    const header = document.querySelector('header.site'), nav = header && header.querySelector('nav');
    const links = nav ? [...nav.querySelectorAll('a:not([hreflang])')] : [];
    if (links.length >= 2) {
      const uk = document.documentElement.lang === 'uk', mq = matchMedia('(max-width: 960px)');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'navbtn'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'site-menu');
      btn.setAttribute('aria-label', uk ? 'Меню' : 'Menu');
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
      const panel = document.createElement('div'), inner = document.createElement('div');
      panel.id = 'site-menu'; panel.className = 'site-menu'; panel.hidden = true; inner.className = 'wrap'; panel.append(inner);
      const setOpen = (on) => { panel.hidden = !on; header.classList.toggle('open', on); btn.setAttribute('aria-expanded', String(on)); };
      btn.addEventListener('click', () => setOpen(panel.hidden));
      inner.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); } });
      const apply = () => {
        if (mq.matches) { inner.append(...links); nav.append(btn); header.append(panel); header.classList.add('has-menu'); }
        else { setOpen(false); nav.prepend(...links); btn.remove(); panel.remove(); header.classList.remove('has-menu'); }
      };
      mq.addEventListener('change', apply); apply();
    }
  } catch (e) { /* without it the header wraps as before */ }

  // --- analytics ---
  // Agent QA tag (owner, 9 Dec 2026): Claude, Anty and Che open the site once with ?qa=<name> before any test on
  // production (?qa=0 removes it). Their visits are still recorded, as source type "qa", so they never mix with real
  // visitors; Google Analytics and Cloudflare Web Analytics do not load; Express marks their attempts as synthetic.
  const QA_NAMES = ['claude', 'anty', 'che'];
  let qa = '';
  try {
    const v = new URLSearchParams(location.search).get('qa');
    if (v === '0') localStorage.removeItem('qa');
    else if (QA_NAMES.includes(v)) localStorage.setItem('qa', v);
    qa = localStorage.getItem('qa') || '';
    if (!QA_NAMES.includes(qa)) qa = '';
  } catch (e) { /* ignore */ }
  // Do Not Track and Global Privacy Control no longer switch statistics off (owner, 13 Dec 2026: "we need maximum statistics
  // about visitors"). The site's own events and Cloudflare Web Analytics (no cookies) run for everyone. GPC only changes one
  // thing: outside the EU/EEA/UK/CH, where Google Analytics would load without a question, a GPC browser is asked first
  // (US state laws treat GPC as an opt-out of sharing data with third parties).
  const gpc = !!navigator.globalPrivacyControl;
  // Skip analytics/geo/beacon requests for search crawlers (avoids blocked /api/* and beacon errors in GSC URL Inspection).
  if (/bot|crawl|spider|googlebot|google-inspectiontool|bingbot|yandex|duckduckbot|baiduspider|slurp|facebot|lighthouse/i.test(navigator.userAgent || '')) return;
  // Preview and deployment URLs (QA, tests) send events too: the server marks them env 'preview', so testers' runs are kept
  // and never mixed with real visitors (owner, 12 Dec 2026). Google Analytics and Cloudflare Web Analytics: production only.
  const prod = location.hostname === 'mykola.pp.ua';

  const q = new URLSearchParams(location.search);

  // Owner mark: open any page once with ?me=1 (?me=0 removes it). This browser's events are still stored, marked as the
  // owner's, and left out of visitor numbers; signing in with the owner's account marks them the same way on any device.
  let owner = false;
  try {
    if (q.get('me') === '1') localStorage.setItem('owner', '1');
    if (q.get('me') === '0') localStorage.removeItem('owner');
    owner = localStorage.getItem('owner') === '1';
  } catch (e) { /* ignore */ }
  const quiet = owner || qa || !prod;   // no third-party analytics for the owner, agents and previews

  // Cloudflare Web Analytics: free, cookieless, aggregate statistics (country, referrer, device, page speed).
  // Every visitor on production except the owner's browser and agents.
  // The token is a public site identifier, not a secret.
  if (!quiet) try {
    // The beacon reads its token from the data-cf-beacon attribute of its own (classic) script tag; with a module script or
    // a ?token= query it loads but never reports (no data from 21 to 30 Nov 2026).
    const cfa = document.createElement('script');
    cfa.defer = true;
    cfa.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    cfa.setAttribute('data-cf-beacon', '{"token":"058108edcba44790b91dce74928af8a5"}');
    document.head.appendChild(cfa);
  } catch (e) { /* analytics must never break the page */ }

  // Google Analytics 4. Visitors from the EU, the EEA, the UK and Switzerland are asked first (banner, Consent Mode starts
  // as denied); everywhere else it loads without a question (/api/geo decides, the answer is kept for the browser session).
  // Anyone can decline later with "Cookie settings" in the footer.
  // A GPC browser is asked everywhere (see above). The owner's browser, agents and previews never load it (quiet).
  // The measurement ID is a public identifier, not a secret. One GA4 property, "Mykola.pp.ua". The older G-2V8P5MMY2K was
  // removed on 25 Dec 2026 (owner): its Google tag also sent our visits to the PM Coffee Time property and picked up the
  // email address printed on the page as visitor data. Do not add it back.
  const GA_ID = 'G-F7F5KGERXE', CHOICE_KEY = 'ga-consent';
  let gaLoaded = false;
  // A link with utm_source but no utm_medium (?utm_source=telegram) shows as "telegram / (not set)" in Google Analytics
  // (25 Dec 2026). The page names the medium: "social" for our channels and networks, "referral" for any other source.
  const utmSource = q.get('utm_source') || '';
  const utmMedium = q.get('utm_medium') || (!utmSource ? '' : /telegram|outstanding_pm|aiforbusiness|facebook|linkedin|instagram|threads|^(tg|fb|li)([_.-]|$)/i.test(utmSource) ? 'social' : 'referral');
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
  const choiceGet = () => { try { return localStorage.getItem(CHOICE_KEY); } catch (e) { return null; } };
  const choiceSet = (v) => { try { localStorage.setItem(CHOICE_KEY, v); } catch (e) { /* ignore */ } };
  function loadGa() {
    if (gaLoaded || quiet) return;                            // agents, the owner and previews never reach Google Analytics
    gaLoaded = true;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    const s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    // 'set', not 'config': gtag.js ignores these fields in 'config' (checked in the requests it sends, 25 Dec 2026)
    if (utmSource && !q.get('utm_medium')) gtag('set', { campaign_source: utmSource, campaign_medium: utmMedium, ...(q.get('utm_campaign') ? { campaign_name: q.get('utm_campaign') } : {}), ...(q.get('utm_content') ? { campaign_content: q.get('utm_content') } : {}) });
    gtag('js', new Date());
    gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  }
  function dropGa() {
    gtag('consent', 'update', { analytics_storage: 'denied' });
    const parts = location.hostname.split('.'), doms = [''];          // GA writes its cookie on a parent domain: clear every level
    for (let i = 0; i < parts.length - 1; i++) { const d = parts.slice(i).join('.'); doms.push(d, '.' + d); }
    document.cookie.split(';').forEach((c) => {
      const n = c.split('=')[0].trim();
      if (!/^_ga/.test(n)) return;
      doms.forEach((d) => { document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : ''); });
    });
  }
  const uk = (document.documentElement.lang || 'en').slice(0, 2) === 'uk';
  // Owner, 25 Dec 2026: a cookie, a question mark and two buttons, so nothing on the page is covered. "Yes" stands out, "No"
  // is quieter; the word itself leads to the explanation on the privacy page.
  const CC = uk
    ? { t: 'Cookies для статистики відвідувань: погодитись?', p: 'Cookies?', a: 'Так', d: 'Ні', m: 'Cookies для статистики: мої та Google Analytics. Докладніше', s: 'Налаштування cookies', href: '/uk/privacy/' }
    : { t: 'Cookies for visit statistics: is that fine?', p: 'Cookies?', a: 'Yes', d: 'No', m: 'Cookies for statistics: my own and Google Analytics. Read more', s: 'Cookie settings', href: '/privacy/' };
  const COOKIE = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="#d99a4e" d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-4.6-4.6A4 4 0 0 1 12 2Z"/><g fill="#6b3f17"><circle cx="8.5" cy="9" r="1.5"/><circle cx="8" cy="15" r="1.4"/><circle cx="13.2" cy="12.6" r="1.4"/><circle cx="14.6" cy="17.4" r="1.3"/></g></svg>';
  function showBar() {
    if (document.getElementById('cc-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'cc-bar'; bar.className = 'cc-bar'; bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', CC.t);
    bar.innerHTML = COOKIE + '<a class="cc-q"></a><button type="button" data-cc="denied"></button><button type="button" data-cc="granted"></button>';
    const a = bar.querySelector('.cc-q'); a.href = CC.href; a.textContent = CC.p; a.title = CC.m; a.setAttribute('aria-label', CC.m);
    bar.querySelector('[data-cc=denied]').textContent = CC.d;
    bar.querySelector('[data-cc=granted]').textContent = CC.a;
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cc]'); if (!b) return;
      const v = b.getAttribute('data-cc');
      choiceSet(v);
      if (v === 'granted') loadGa(); else dropGa();
      bar.remove();
    });
    document.body.appendChild(bar);
  }
  function needConsent() {
    let cached = null;
    try { cached = sessionStorage.getItem('geo-consent'); } catch (e) { /* ignore */ }
    if (cached === '1' || cached === '0') return Promise.resolve(cached === '1');
    return fetch('/api/geo', { credentials: 'omit', signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((d) => {
      try { sessionStorage.setItem('geo-consent', d.consent ? '1' : '0'); } catch (e) { /* ignore */ }
      return !!d.consent;
    }).catch(() => true);                                    // unknown: ask
  }
  const choice = choiceGet();
  if (choice === 'granted') loadGa();
  else if (choice !== 'denied' && !quiet) needConsent().then((ask) => { if (ask || gpc) showBar(); else loadGa(); });
  const foot = document.querySelector('footer.site .wrap');
  if (foot) {
    foot.appendChild(document.createTextNode(' · '));
    const l = document.createElement('a'); l.href = '#cookie-settings'; l.textContent = CC.s;
    l.addEventListener('click', (e) => { e.preventDefault(); showBar(); });
    foot.appendChild(l);
  }

  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };

  // First-touch source for this browser session (kept so later pages / orders can carry it).
  let touch = null;
  try { touch = JSON.parse(store.get('ft') || 'null'); } catch (e) { /* ignore */ }
  if (!touch) {
    let ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { /* ignore */ }
    if (ref === location.hostname) ref = '';
    touch = { r: ref, s: q.get('utm_source') || q.get('src') || '', m: utmMedium, c: q.get('utm_campaign') || '', u: q.get('utm_content') || '', lp: location.pathname };
    store.set('ft', JSON.stringify(touch));
  } else if (!touch.s && !touch.c && q.get('utm_source')) {
    // The visit began without a source (Telegram sends no referrer) and now follows a tagged link, such as a community
    // landing button into Express: the session takes that campaign, keeping the original referrer and landing page.
    touch = { ...touch, s: q.get('utm_source'), m: utmMedium, c: q.get('utm_campaign') || '', u: q.get('utm_content') || '' };
    store.set('ft', JSON.stringify(touch));
  }
  window.__touch = touch; // used by pay/book pages when creating an order

  const orderId = q.get('o') || '';
  // Tab session id: counts visits; a new tab or a new day of browsing is a new visit.
  let sid = store.get('sid');
  if (!/^[0-9a-f]{16}$/.test(sid || '')) { sid = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join(''); store.set('sid', sid); }
  window.__sid = sid;
  // Device facts for every event and request (owner, 13 Dec 2026): screen with pixel ratio, window size, time zone.
  const dv = (() => { try { return { sc: screen.width + 'x' + screen.height + '@' + Math.round((devicePixelRatio || 1) * 100) / 100, vp: innerWidth + 'x' + innerHeight, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '' }; } catch (e) { return {}; } })();
  window.__dev = dv;
  const send = (name, extra) => {
    const body = JSON.stringify({ ...(extra || {}), n: name, p: location.pathname, l: document.documentElement.lang || 'en', o: orderId, t: touch, s: sid, dv, cs: choiceGet() || '', ...(owner ? { me: 1 } : {}), ...(qa ? { qa } : {}) });
    // fetch keepalive (not sendBeacon): it outlives the page like a beacon, and the answer can set the visitor cookie mk_d
    try { fetch('/api/event', { method: 'POST', body, keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' } }).catch(() => {}); } catch (e) { /* ignore */ }
    if (gaLoaded && name !== 'page_view') gtag('event', name, { page_path: location.pathname });
  };
  window.__send = send;
  // JavaScript errors on any page (owner, 13 Dec 2026): message and place, with the device of the event row. At most
  // 3 per page so a loop cannot flood the table.
  let errs = 0;
  const jsErr = (msg, where) => { if (errs++ >= 3) return; send('js_error', { e: (String(msg || 'error') + (where ? ' @ ' + where : '')).slice(0, 300) }); };
  addEventListener('error', (e) => { if (e && e.message) jsErr(e.message, (e.filename || '').replace(location.origin, '') + ':' + (e.lineno || 0) + ':' + (e.colno || 0)); });
  // A cancelled page-transition animation (the visitor clicked again or rotated the phone) rejects a promise but changes
  // nothing on the page: not an error (14 Dec 2026, it was most of the js_error rows).
  addEventListener('unhandledrejection', (e) => { const r = e && e.reason; if (r && (r.name === 'AbortError' || /^Transition was aborted|Transition was skipped/.test(r.message || ''))) return; jsErr('unhandled: ' + (r && (r.message || r)) , r && r.stack ? String(r.stack).split('\n')[1] || '' : ''); });

  send('page_view');

  let scrolled = false;
  addEventListener('scroll', () => {
    if (scrolled) return;
    const h = document.documentElement;
    if ((h.scrollTop + innerHeight) / h.scrollHeight >= 0.5) { scrolled = true; send('scroll_50'); }
  }, { passive: true });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-ev]');
    if (el) send(el.getAttribute('data-ev'));
    // Sign-in (Anty 93, owner 19 Dec 2026): which button started it. The visit's first touch (sessionStorage) survives the
    // Google round trip in this tab, so the result event below keeps the campaign of the visit.
    const au = e.target.closest('a[href*="/api/auth/"][href*="/start"]');
    if (au) {
      const where = au.dataset.si ? au.dataset.si.replace(/[^a-z_]/g, '').slice(0, 20) : au.closest('header.site') ? 'header' : /\/account\//.test(location.pathname) ? 'account'
        : /\/challenge\//.test(location.pathname) ? 'express_card' : /\/community\//.test(location.pathname) ? 'community' : 'other';
      const prov = (au.getAttribute('href').match(/\/api\/auth\/([a-z]+)\//) || [])[1] || '';
      store.set('si', JSON.stringify({ w: where, p: prov, t: Date.now() }));
      send('auth_signin_start', { e: `src=${where} p=${prov}` });
    }
  });
  // The result of a started sign-in, on the first page after it: complete (signed in now), failed (#signin=failed) or
  // abandoned (back without signing in). Older than 30 minutes: dropped without an event.
  try {
    const si = JSON.parse(store.get('si') || 'null');
    if (si && !/\/api\//.test(location.pathname)) {
      store.set('si', '');
      if (Date.now() - si.t < 1800000) {
        const ok = /(?:^|;\s*)mk_in=1(?:;|$)/.test(document.cookie) && !/#signin=failed/.test(location.hash);
        const res = ok ? 'auth_signin_complete' : /#signin=failed/.test(location.hash) ? 'auth_signin_failed' : 'auth_signin_abandoned';
        send(res, { e: `src=${si.w} p=${si.p} s=${Math.round((Date.now() - si.t) / 1000)}` });
      }
    }
  } catch (e) { /* tracking only */ }
})();

// Cross-document view transitions (style.css @view-transition): a skipped transition rejects its promises; nothing waits
// on them, so they are caught here instead of showing "Transition was skipped" in the console (Anty QA, M5.8).
for (const ev of ['pageswap', 'pagereveal']) addEventListener(ev, (e) => { const t = e.viewTransition; if (t) for (const k of ['ready', 'finished', 'updateCallbackDone']) t[k]?.catch(() => {}); });
