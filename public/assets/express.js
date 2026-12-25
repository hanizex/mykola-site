/* Managerial DNA (Express) UI. Talks to /api/challenge/express/* (private Worker; session cookie). The owner is recognised
   by the owner's Google sign-in on the site account (no password; owner, 4 Dec 2026); when the Worker is open
   (EXPRESS_OPEN), anyone else starts in a private anonymous account of their own.
   No answer keys, rubrics or scoring here. DOM is built from text nodes only (no innerHTML).
   Views (location.hash): none = sign-in or attempt list, #a=<id> = an attempt, #r=<id> = its report. */
(() => {
  'use strict';
  const cfg = JSON.parse(document.getElementById('mx-cfg').textContent);
  const T = cfg.t, L = cfg.lang, API = cfg.api;
  const root = document.getElementById('mx');
  const title = document.getElementById('mx-title');
  const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined && o[k] !== null ? o[k] : m));
  const key = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).replace(/[^\w]/g, '').slice(0, 32);

  // tiny DOM builder: h('p', {class: 'note'}, 'text', child, ...)
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  }
  const show = (...nodes) => {   // drops any debug data still loading
    const flash = FLASH ? h('p', { class: FLASH === T.signedIn ? 'mx-half' : 'mx-err', role: 'status' }, FLASH) : '';
    FLASH = null; root.replaceChildren(...[flash, ...nodes].filter((x) => x !== '')); dbgToken++; debugPanel(null);
  };
  const say = (msg, cls = 'note') => h('p', { class: cls, role: cls.includes('err') ? 'alert' : null }, msg);
  // Content text from the server: this page's language when the server sent it, otherwise English.
  // While Ukrainian content is switched off (Worker setting), the Ukrainian page shows English questions and reports.
  const tx = (o) => (o ? (o[L] ?? o.en ?? '') : '');
  const enNote = (contentLocale) => (contentLocale && contentLocale !== L && T.contentEnNote ? say(T.contentEnNote) : '');
  const langOf = (contentLocale) => (contentLocale && contentLocale !== L ? contentLocale : null);

  // Owner, 12 Dec 2026: a pause should be used well (a tip, support or a nice effect), never a frozen screen. Shown only
  // while the server asks us to wait (503 busy), so an ordinary answer (~0.3 s) never flashes it. Nothing here hints at
  // an answer. Several waiting requests share one card.
  const WAIT_TEXT = L === 'uk' ? [
    'Зараз тут багато людей одночасно. Нічого не загубиться, ще мить.',
    'Поки чекаємо, зробіть повільний вдих. Добрі управлінські рішення рідко бувають поспішними.',
    'Порада: читайте умову до кінця. Часто ключова деталь у останньому реченні.',
    'Якщо сумніваєтеся, чесне «Не впевнений» корисніше за вгадування.',
    'Атестацію можна поставити на паузу і повернутися пізніше: прогрес збережено.',
    'Розімніть плечі. Ви вже пройшли частину шляху.',
    'Дякуємо за терпіння. Сервер вирівнює чергу, і ми продовжимо з того самого місця.',
  ] : [
    'Lots of people are here right now. Nothing will be lost, one moment.',
    'While we wait, take a slow breath. Good management decisions are rarely rushed.',
    'Tip: read the situation to the end. The key detail is often in the last sentence.',
    'When in doubt, an honest "Not sure" is more useful than a guess.',
    'You can pause the assessment and come back later: your progress is saved.',
    'Roll your shoulders. You are already part of the way through.',
    'Thanks for your patience. The server is evening out the queue and we will carry on from the same spot.',
  ];
  let waitCount = 0, waitBox = null, waitTimer = null;
  function waitOn() {
    if (waitCount++ > 0) return;
    const text = h('span', { class: 'mx-wait-text' });
    const fx = h('span', { class: 'mx-wait-fx', 'aria-hidden': 'true' }, ...Array.from({ length: 6 }, (_, i) => h('i', { style: `--i:${i}` })));
    let k = Math.floor(Math.random() * WAIT_TEXT.length);
    const next = () => { text.classList.remove('on'); setTimeout(() => { text.textContent = WAIT_TEXT[k++ % WAIT_TEXT.length]; text.classList.add('on'); }, 180); };
    waitBox = h('div', { class: 'mx-wait', role: 'status', 'aria-live': 'polite' }, fx, text);
    document.body.append(waitBox);
    next(); waitTimer = setInterval(next, 4500);
  }
  function waitOff() {
    if (--waitCount > 0) return;
    waitCount = 0; clearInterval(waitTimer);
    const box = waitBox; waitBox = null;
    if (box) { box.classList.add('out'); setTimeout(() => box.remove(), 250); }
  }

  async function api(method, path, body) {
    // /finish may re-score a written answer with Gemini first (up to 20 s on the Worker): it gets 60 s, every other call 15 s.
    // An aborted finish also cancels the Worker's work, so a short limit there left attempts unfinishable (10 Dec 2026).
    // Agent QA tag (site.js, ?qa=<name>): attempts started from an agent's browser are synthetic, so they stay out of
    // the results, the public lists and the statistics.
    let qa = '';
    try { qa = localStorage.getItem('qa') || ''; } catch (e) { /* ignore */ }
    if (method === 'POST' && path === '/attempts' && ['claude', 'anty', 'che'].includes(qa)) body = { ...(body || {}), synthetic: true };
    // capacity 1.0: a busy server (503 busy, Retry-After) is waited out and asked again, up to 3 times (about 2, 4 and
    // 8 s, with jitter so many browsers do not come back at once); answers are safe to repeat (idem_key). While it waits,
    // the person sees a small card (waitOn/waitOff below) instead of a frozen button.
    let waiting = false, r;
    try { r = await apiTry(method, path, body, () => { if (!waiting) { waiting = true; waitOn(); } }); }
    finally { if (waiting) waitOff(); }
    try { journey(method, path, body, r); } catch (e) { /* tracking never breaks the test */ }
    return r;
  }
  // Person journey (owner, 13 Dec 2026): every step of an attempt goes to the site's own events with the attempt id,
  // so one visitor (sid, mk_d, account) can be followed from the landing page to the exact question where they stopped.
  // detail: "a=<attempt> ..." (see scripts/journey.mjs). Failed calls are recorded too: a person stuck on an error.
  const seenReport = new Set();
  function journey(method, path, body, r) {
    const send = window.__send; if (!send || !r) return;
    const ok = r.status === 200, d = r.data || {};
    if (path === '/visitor') { const w = body && body.ts_err ? ` ts=${body.ts_err}` : ''; return send(ok ? 'challenge_gate' : 'challenge_fail', { e: (ok ? 'gate ok' + w : `gate ${r.status} ${d.error || d.detail || ''}`.trimEnd() + w).slice(0, 300) }); }
    if (path === '/me' && !ok) return send('challenge_fail', { e: `me ${r.status} ${d.error || ''}`.trimEnd().slice(0, 300) });
    const m = path.match(/^\/attempts(?:\/([0-9a-f-]{8,64})(\/[a-z]+)?)?(?:\?|$)/); if (!m) return;
    const id = m[1] || d.attempt_id || '', step = m[2] || '', p = d.progress || {};
    const pr = () => (p.answered != null ? ` n=${p.answered}` : '') + (p.plan ? `/${p.plan}` : '');
    const ev = (n, extra) => send(n, { e: (`a=${String(id).slice(0, 36)}` + (extra || '')).slice(0, 300) });
    // Sharing (Anty 68, owner): every share button already reports to /share (counted); publish and certificate are their own calls
    if (step === '/share' && body) {
      const c = body.channel || '';
      const n = /^png_/.test(c) ? 'share_download_png' : c === 'copy' ? 'share_copy_link' : c === 'open_page' ? 'share_open_page' : 'share_social';
      return send(n, { e: `a=${id} ${c}` });
    }
    if (ok && step === '/public' && method !== 'GET') return send('share_publish', { e: `a=${id} ${method === 'DELETE' ? 'off' : body && body.name ? 'on' : 'update'}` });
    if (!ok) { if (method !== 'GET' || step) ev('challenge_fail', ` ${method} ${step || '/attempts'} ${r.status} ${d.error || d.detail || ''}`.trimEnd()); return; }
    if (method === 'POST' && !m[1]) return ev('challenge_start', ` plan=${d.plan || (body && body.plan) || ''}`);
    if (method === 'GET' && !step && m[1]) return ev('challenge_open', ` status=${d.status || ''}` + pr());
    if (step === '/icebreaker') return ev('challenge_icebreaker');
    if (step === '/next') { const c = d.current || {}; return d.done ? ev('challenge_planned_end', pr()) : ev('challenge_question', pr() + ` q=${c.seq ?? ''} d=${c.display_id || ''}`); }
    if (step === '/answer') return ev('challenge_answer', pr() + (body && body.skip ? ' skip' : '') + (body && body.own_text ? ' written' : ''));
    if (step === '/pause' || step === '/resume') return ev('challenge_' + step.slice(1));
    if (step === '/finish') return ev('challenge_done', pr());
    if (step === '/report' && !seenReport.has(id)) { seenReport.add(id); return ev('challenge_report'); }
  }
  async function apiTry(method, path, body, onBusy) {
    for (let tries = 0; ; tries++) {
      let r;
      try {
        r = await fetch(API + path, { method, credentials: 'same-origin', headers: { 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout ? AbortSignal.timeout(/\/finish$/.test(path) ? 60000 : 15000) : undefined });
      } catch (e) {
        // owner, 17 Dec 2026: a dropped connection (a phone waking a background tab, a weak network) is asked again twice
        // (about 1.5 and 3 s) for reads and for the new-visitor call, instead of showing "not available" at once
        if (tries < 2 && (method === 'GET' || path === '/visitor')) { await new Promise((ok) => setTimeout(ok, 1500 * (tries + 1))); continue; }
        return { status: 0, data: { error: 'network' } };
      }
      let data = null;
      try { data = await r.json(); } catch (e) { /* empty */ }
      if (r.status === 503 && data && data.error === 'busy' && tries < 3) {
        onBusy();
        const wait = Math.max(1, Number(r.headers.get('retry-after')) || 2) * 1000 * 2 ** tries;
        await new Promise((ok) => setTimeout(ok, wait * (0.75 + Math.random() * 0.5)));
        continue;
      }
      if (r.ok && /\/answer$/.test(path)) touched();
      return { status: r.status, data: data || {} };
    }
  }

  // Came from a shared final result (/r/<code> -> ?src=...): only the source is sent with the first new attempt, never the
  // code of the result, so the two people are not linked. Kept in this tab until then.
  // M7.1: the utm_source the page was opened with goes with the first new attempt too; the server keeps only a channel
  // from a closed list (linkedin, telegram, facebook, peer_dm, direct, other), never the text itself.
  let SRC = null, UTM = null;
  try {
    const q = new URLSearchParams(location.search), v = q.get('src'), u = q.get('utm_source');
    if (/^(result_cta|qr|png|link|social|li|fb|tg)$/.test(v || '')) sessionStorage.setItem('mx-src', v);
    if (/^[\w.-]{1,40}$/.test(u || '')) sessionStorage.setItem('mx-utm', u);
    SRC = sessionStorage.getItem('mx-src');
    UTM = sessionStorage.getItem('mx-utm');
  } catch (e) { /* storage blocked: no source */ }
  // Cloudflare Turnstile (capacity plan 0.5). Owner, 25 Dec 2026: nobody waits for it. It runs quietly in the background once
  // the start page is open (first touch, or 4 s) and a start takes the token if there is one by then. The server lets a start
  // without a token through and logs why; the limits per address and per day are the real protection. Never shown: a person
  // Cloudflare is unsure about simply starts without a token. Previews use Cloudflare's always-pass test key.
  const TS_KEY = /\.pages\.dev$|^localhost$|^127\./.test(location.hostname) ? '1x00000000000000000000AA' : '0x4AAAAAAGr_ANWk8kXfxt7a';
  let tsToken = '', tsWhy = 'not_started', tsOn = false;
  function quietCheck() {
    if (tsOn) return;
    tsOn = true;
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    const go = () => {
      clearTimeout(timer); events.forEach((n) => removeEventListener(n, go));
      tsWhy = 'pending';
      const box = h('div', { id: 'mx-ts', class: 'mx-ts', 'aria-hidden': 'true' }); document.body.append(box);
      const src = document.createElement('script');
      src.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; src.async = true;
      src.onerror = () => { tsWhy = 'script_blocked'; };
      src.onload = () => {
        try {
          window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', language: L === 'uk' ? 'uk' : 'en',
            callback: (t) => { tsToken = t; tsWhy = ''; }, 'expired-callback': () => { tsToken = ''; tsWhy = 'expired'; },
            'error-callback': (code) => { tsWhy = 'error ' + String(code || '').slice(0, 20); return true; }, 'timeout-callback': () => { tsWhy = 'widget_timeout'; } });
        } catch (e) { tsWhy = 'render'; }
      };
      document.head.append(src);
    };
    const timer = setTimeout(go, 4000);
    events.forEach((n) => addEventListener(n, go, { passive: true }));
  }
  const newVisitor = async () => {
    const ts = tsToken; tsToken = '';   // a token works once
    const r = await sure('POST', '/visitor', ts ? { ts } : { ts: '', ts_err: tsWhy || 'used' });
    // a token Cloudflare calls invalid is not the person's fault: once more without it
    return r.status === 403 && r.data?.error === 'bot_check' ? sure('POST', '/visitor', { ts: '', ts_err: 'refused' }) : r;
  };

  // ---------------------------------------------------------------- a start always starts (owner, 25 Dec 2026)
  // From the press of Start to the first question one screen covers the page: it moves at once, takes no second press and
  // says what is going on. A dropped connection or a server that is being updated is asked again for about two minutes.
  let STARTING = false, bootBox = null, bootTimer = null;
  const BOOT = L === 'uk'
    ? { h: 'Готуємо ваш тест', soon: 'Ще мить, підбираємо запитання.', again: "Зв'язок перервався або ми саме оновлюємо сайт. Пробуємо ще раз, натискати нічого не потрібно.",
      failH: 'Тест поки не відкрився', fail: "Ми пробували кілька разів. Перевірте інтернет і натисніть «Спробувати ще».", many: "З вашої мережі щойно почали дуже багато тестів. Зачекайте кілька хвилин або перейдіть на мобільний інтернет.",
      cookies: 'Браузер не зберігає cookies цього сайту, а без них тест не запам\'ятає ваші відповіді. Відкрийте сторінку у звичайному вікні Chrome або Safari.', retry: 'Спробувати ще' }
    : { h: 'Preparing your test', soon: 'One moment, we are picking the questions.', again: 'The connection dropped or we are updating the site right now. Trying again, no need to press anything.',
      failH: 'The test did not open yet', fail: 'We tried several times. Check your connection and press "Try again".', many: 'Very many tests were just started from your network. Wait a few minutes or switch to mobile internet.',
      cookies: 'Your browser does not keep cookies of this site, and without them the test cannot remember your answers. Open the page in a normal Chrome or Safari window.', retry: 'Try again' };
  function startOn(mode) {
    if (!STARTING) { STARTING = true; try { window.__send && window.__send('challenge_start_click', { e: mode || '' }); } catch (e) { /* tracking only */ } }
    if (bootBox) return;
    const text = h('p', { class: 'mx-boot-text' });
    bootBox = h('div', { class: 'mx-boot', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'mx-boot-in' },
      h('span', { class: 'mx-wait-fx', 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, (_, i) => h('i', { style: `--i:${i}` }))), h('p', { class: 'mx-boot-h' }, BOOT.h), text));
    document.body.append(bootBox);
    bootTimer = setTimeout(() => bootSay(BOOT.soon), 2500);
  }
  const bootSay = (t) => { const p = bootBox && bootBox.querySelector('.mx-boot-text'); if (p && p.textContent !== t) p.textContent = t; };
  function bootHide() { clearTimeout(bootTimer); if (bootBox) bootBox.remove(); bootBox = null; }
  function startOff() { STARTING = false; bootHide(); }
  function startFail(r, again) {
    startOff();
    document.getElementById('mx-fail')?.remove();
    const why = r.status === 401 ? BOOT.cookies : r.status === 429 ? BOOT.many : BOOT.fail;
    const box = h('dialog', { class: 'mx-ask', id: 'mx-fail', 'aria-labelledby': 'mx-fail-h' }, h('h2', { id: 'mx-fail-h' }, BOOT.failH), h('p', {}, why),
      h('p', { class: 'mx-ask-end' }, h('button', { class: 'btn', type: 'button', onclick: () => { box.close(); again(); } }, BOOT.retry), h('button', { class: 'linkbtn', type: 'button', onclick: () => box.close() }, T.cancel)));
    box.addEventListener('close', () => box.remove());
    document.body.append(box); box.showModal();
  }
  // asks again while the answer says "not now" (no connection, an update, a busy server); any real answer comes back at once
  const NOT_NOW = (r) => r.status === 0 || r.status >= 500 || (r.status === 429 && r.data?.error === 'rate_limited');
  async function sure(method, path, body) {
    const until = Date.now() + 120e3;
    for (let n = 0; ; n++) {
      const r = await api(method, path, body);
      if (!NOT_NOW(r) || Date.now() > until) return r;
      clearTimeout(bootTimer); bootSay(BOOT.again);
      await new Promise((ok) => setTimeout(ok, Math.min(8000, 700 * 2 ** n) * (0.8 + Math.random() * 0.4)));
    }
  }

  // A test nobody answered is removed by the server three minutes after the person left (owner, 25 Dec 2026). The page says
  // "left" when it closes and "still here" when it opens, comes back to the front and once a minute until the first answer.
  // If the test is gone after a long break, a new one opens by itself.
  let EMPTY = null;
  const nudge = (id, what) => { try { fetch(`${API}/attempts/${id}/${what}`, { method: 'POST', body: '{}', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' } }).catch(() => {}); } catch (e) { /* ignore */ } };
  const touched = () => { if (EMPTY) { clearInterval(EMPTY.timer); EMPTY = null; } };
  function watchEmpty(id, plan) {
    if (EMPTY && EMPTY.id === id) return;
    touched();
    const until = Date.now() + 30 * 60e3;
    EMPTY = { id, plan, timer: setInterval(() => { if (document.visibilityState === 'visible' && Date.now() < until) here(); }, 60e3) };
    here();
  }
  async function here() {
    const e = EMPTY; if (!e) return;
    const r = await apiTry('POST', `/attempts/${e.id}/stay`, {});
    if (r.status !== 404 || EMPTY !== e) return;
    // 404 is also what a Worker from before 25 Dec 2026 says to "stay" (after a rollback): only a test that is really gone restarts
    if ((await apiTry('GET', `/attempts/${e.id}`)).status !== 404 || EMPTY !== e) return;
    touched();
    location.hash = /^express10/.test(e.plan) ? '#start' : /^express-24/.test(e.plan) ? '#start-optimal' : '';
  }
  addEventListener('pagehide', () => { if (EMPTY) nudge(EMPTY.id, 'leave'); });
  addEventListener('pageshow', (e) => { if (e.persisted) here(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') here(); });

  // capacity plan 0.2: a start refused by the daily limit says so (instead of a silent return to the start page)
  const dailyLimit = (r) => {
    if (r.status !== 429 || r.data?.error !== 'daily_limit') return false;
    const rest = h('div', { class: 'mx-rest', role: 'status', tabindex: '-1' },
      h('p', {}, h('strong', {}, L === 'uk' ? 'Відпочиньте та приходьте завтра.' : 'Take a rest and come back tomorrow.'), ' ',
        L === 'uk' ? `Сьогодні ви вже почали ${r.data.limit} тести. Завершити їх можна коли завгодно.` : `You have already started ${r.data.limit} tests today. You can finish them whenever you like.`),
      h('p', {}, h('a', { class: 'btn ghost', href: location.pathname }, L === 'uk' ? 'До моїх тестів' : 'My tests')));
    show(rest);
    // the message sits under the format cards: bring it to the person
    setTimeout(() => { rest.scrollIntoView({ block: 'center' }); rest.focus({ preventScroll: true }); }, 50);
    return true;
  };
  // Unfinished first (owner, 23 Dec 2026): the open attempts stand above the list of tests, and a new start asks once more
  // whether to finish one of them. LIVE = the open attempts from the last /me (every view asks for it).
  let LIVE = [], PLANS = [];
  const modeOf = (a) => (PLANS.find((p) => p.version === a.plan) || {}).mode || (/^(standard|deep|custom|single|express10)/.exec(a.plan || '') || [])[1] || 'express';   // 'express': the 24/30-question rounds, now called Optimal
  const modeName = (a) => (modeOf(a) === 'single' ? SD.h : (T.modeNames || {})[modeOf(a)] || '');
  const attMeta = (a) => {
    const size = PLANS.find((p) => p.version === a.plan && !p.default);
    return `${new Date(a.created_at).toLocaleString(L === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}${a.shown ? ' · ' + fmt(T.shownN, { n: a.shown }) : ''}${size ? ' · ' + fmt(T.planTag || '{n}', { n: size.items }) : ''}`;
  };
  // resolves to an attempt id (continue it), 'new' or 'close'
  const askUnfinished = () => new Promise((done) => {
    let out = 'close';
    const end = (v) => { out = v; box.close(); };
    const box = h('dialog', { class: 'mx-ask', 'aria-labelledby': 'mx-ask-h' },
      h('h2', { id: 'mx-ask-h' }, LIVE.length > 1 ? T.openAskMany : T.openAsk), h('p', {}, T.openAskText),
      h('ul', {}, LIVE.slice(0, 3).map((a, i) => h('li', {}, h('p', {}, h('strong', {}, modeName(a)), h('span', { class: 'note' }, attMeta(a))),
        h('button', { class: i ? 'btn ghost' : 'btn', type: 'button', onclick: () => end(a.id) }, T.resume)))),
      h('p', { class: 'mx-ask-end' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => end('new') }, T.openAskNew),
        h('button', { class: 'linkbtn', type: 'button', onclick: () => end('close') }, T.cancel)));
    box.addEventListener('close', () => { box.remove(); done(out); });
    document.body.append(box); box.showModal();
  });
  // every new test starts here. status 'held': nothing was started (`go` = the person continues an open one), or the start
  // failed and the person has been told. One press = one start_key, so asking again never makes a second test.
  async function newAttempt(body, again) {
    const mode = body.plan || 'express-24-v2';
    if (LIVE.length) {
      bootHide();
      const c = await askUnfinished(), go = c !== 'new' && c !== 'close';
      try { window.__send && window.__send('challenge_unfinished', { e: `${go ? 'continue a=' + c : c} open=${LIVE.length}` }); } catch (e) { /* tracking only */ }
      if (go) location.hash = '#a=' + c;
      if (c !== 'new') { startOff(); return { status: 'held', go, data: {} }; }
    }
    startOn(mode);
    const full = { ...body, ...takeSrc(), start_key: key() };
    const r = await sure('POST', '/attempts', full);
    if (r.status === 200) return r;             // the screen stays until the first question is drawn (route)
    startOff();
    if ((r.status === 429 && r.data?.error === 'daily_limit') || r.data?.error === 'no_supply') return r;   // the caller explains these
    startFail(r, again || (() => { location.hash = /^express10/.test(mode) ? '#start' : /^express-/.test(mode) ? '#start-optimal' : ''; }));
    return { status: 'held', go: false, told: true, data: {} };
  }
  // the source tags of the first new attempt in this tab (then cleared)
  const takeSrc = () => {
    const o = {};
    if (SRC) o.src = SRC;
    if (UTM) o.utm_source = UTM;
    if (/[?&]icebreaker=1\b/.test(location.search)) o.icebreaker = 'on';   // preview check link only (the Worker ignores it in production)
    SRC = UTM = null;
    try { sessionStorage.removeItem('mx-src'); sessionStorage.removeItem('mx-utm'); } catch (e) { /* empty */ }
    return o;
  };

  // ---------------------------------------------------------------- timing events (estimates; the server stamps time)
  let cur = null;          // { attempt, display_id }
  let beat = null;
  function sendEvents(events) {
    if (!cur) return;
    api('POST', `/attempts/${cur.attempt}/events`, { events: events.map((e) => ({ idem_key: key(), ...e })) });
  }
  function startBeat() {
    stopBeat();
    beat = setInterval(() => { if (cur && document.visibilityState === 'visible') sendEvents([{ type: 'heartbeat', display_id: cur.display_id }]); }, 25000);   // capacity plan 0.6: was 15 s (the Worker counts up to 30 s after a beat)
  }
  function stopBeat() { if (beat) clearInterval(beat); beat = null; }
  document.addEventListener('visibilitychange', () => { if (cur) sendEvents([{ type: 'visibility', visible: document.visibilityState === 'visible' }]); });

  // language link: keep the attempt and tell the server about the switch
  const langLink = document.getElementById('mx-lang');
  if (langLink) langLink.addEventListener('click', async (ev) => {
    const m = location.hash.match(/^#([ar])=([0-9a-f]{32})$/);
    if (!m) { langLink.href = cfg.other; return; }
    ev.preventDefault();
    if (m[1] === 'a') await api('POST', `/attempts/${m[2]}/locale`, { locale: L === 'uk' ? 'en' : 'uk' });
    location.href = cfg.other + location.hash;
  });

  // ---------------------------------------------------------------- router
  let MODE = 'express';   // the mode of the report on screen (S1: Standard has the same report and card, no public page yet)
  let OPEN = false, IS_OWNER = false, AUTH = { google: false, telegram: false }, LINKED = [], FLASH = null, SAVED_NAME = '';   // from /me
  const readNameCookie = () => {
    const m = document.cookie.match(/(?:^|;\s*)mdna_name=([^;]+)/);
    try { return m ? decodeURIComponent(m[1]).trim() : ''; } catch (e) { return ''; }
  };
  const writeNameCookie = (name) => {
    const clean = String(name || '').trim().slice(0, 40);
    document.cookie = `mdna_name=${encodeURIComponent(clean)}; path=/; max-age=31536000; SameSite=Lax`;
    SAVED_NAME = clean;
  };
  const persistDisplayName = (name) => {
    const clean = String(name || '').trim().slice(0, 40);
    writeNameCookie(clean);
    api('POST', '/profile/name', { name: clean }).catch(() => null);
  };
  const privacyLink = () => (cfg.privacy ? h('p', { class: 'note' }, h('a', { href: cfg.privacy }, T.privacyLink)) : '');
  // #start-single-<DOMAIN>-<10|30|60> (owner, 25 Dec 2026): the button of a domain page opens question 1 of that domain at once
  const START_HASH = /^#(?:start(-optimal|-single-[A-Z]{2,3}-(?:10|30|60))?|go=(\w+))$/;
  async function route() {
    const m = location.hash.match(START_HASH), clean = () => history.replaceState(null, '', location.pathname + location.search);
    if (m && STARTING) return clean();   // a second press while the first one is on its way
    if (EMPTY && location.hash !== '#a=' + EMPTY.id) { nudge(EMPTY.id, 'leave'); touched(); }
    const opens = !!m && !/^(custom|single)$/.test(m[2] || '');
    if (opens) startOn(m[2] || (m[1] ? (m[1][1] === 's' ? 'single' : 'optimal') : 'express'));
    try { await view(opens); } finally { if (opens ? !/^#a=/.test(location.hash) : /^#a=/.test(location.hash)) startOff(); }
  }
  let backoff = 0;
  async function view(opens) {
    stopBeat(); cur = null;
    // M6.3: a private resume link (#resume=<code>) signs this browser into the attempt's account and opens the attempt;
    // the code stays in the hash (never sent to the server in a URL or a Referer) and is removed from the address bar
    // back from Google or Telegram: say how it went once, then continue as usual
    const si = location.hash.match(/^#signin=(ok|failed)$/);
    if (si) { FLASH = si[1] === 'ok' ? T.signedIn : T.signInFailed; history.replaceState(null, '', location.pathname + location.search); }
    const rs = location.hash.match(/^#resume=([0-9a-f]{32})$/i);
    if (rs) {
      history.replaceState(null, '', location.pathname + location.search);
      const r = await api('POST', '/recover', { secret: rs[1] });
      if (r.status === 200) { keepCode({ attempt_id: r.data.attempt_id, recovery_code: rs[1].toLowerCase() }); location.hash = '#a=' + r.data.attempt_id; return; }
      return access(r.status === 429 ? T.tooMany : T.resumeWrong);
    }
    const m = location.hash.match(/^#([ar])=([0-9a-f]{32})$/);
    // The intro (hero and the list of assessments) shows only on the start screen, not inside an attempt or a report.
    for (const el of document.querySelectorAll('.mx-intro')) el.hidden = !!m;
    root.closest('main')?.classList.toggle('mx-in', !!m);   // M5.7: compact header inside an attempt or a report
    moreBox()?.replaceChildren();
    title.textContent = m ? T.expressTitle : T.heroTitle;
    show(say(T.loading));
    // sign-in belongs to the whole site (/api/auth, owner 3 Dec 2026): which providers are on and which this person linked
    const [me, acc] = await Promise.all([opens ? sure('GET', '/me') : api('GET', '/me'), fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined }).then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
    if (me.status === 503 || me.status === 0 || me.status >= 500) {
      const hash = location.hash;
      formats(null); unavailable();
      if (opens) { history.replaceState(null, '', location.pathname + location.search); return startFail(me, () => { location.hash = hash; }); }
      // the page heals itself after an update: looked at again after 2, 3, 5 ... 10 s
      return void setTimeout(() => { if (location.hash === hash && !STARTING) route(); }, Math.min(10e3, 2000 * 1.6 ** backoff++));
    }
    backoff = 0;
    OPEN = !!me.data.open; IS_OWNER = !!me.data.owner;
    if (me.data.display_name) writeNameCookie(me.data.display_name);
    else SAVED_NAME = readNameCookie();
    AUTH = (acc && acc.available) || { google: false, telegram: false }; LINKED = acc && acc.signed_in ? (acc.linked.length ? acc.linked : ['test']) : [];   // signed in without a provider: a tester account
    PLANS = me.data.plans || []; LIVE = me.data.authenticated ? (me.data.attempts || []).filter((a) => a.status !== 'finished' && !a.empty) : [];   // a test without answers is not unfinished business
    if (!me.data.authenticated && OPEN && !m) quietCheck();
    if (m) OPEN_SETUP.clear();   // back from a session the setup cards are small again
    formats(me.data); openList(!m);
    // #go=<mode> (owner, 17 Dec 2026): back from Google after "Sign in and start" on a format card; Standard and Deep
    // open question 1 at once, Custom and Single domain open their settings
    if (location.hash === '#go=optimal') history.replaceState(null, '', location.pathname + location.search + '#start-optimal');
    const goM = location.hash.match(/^#go=(standard|deep|custom|single)$/);
    if (goM) {
      history.replaceState(null, '', location.pathname + location.search);
      if (LINKED.length) FLASH = T.signedIn;
      const gp = (me.data.plans || []).find((p) => p.mode === goM[1] && !p.sign_in);
      if (gp) {
        const s = await newAttempt({ locale: L, plan: gp.version });
        if (s.status === 'held') return s.go ? undefined : route();
        if (s.status === 200) { keepCode(s.data); location.hash = '#a=' + s.data.attempt_id; return; }
        if (dailyLimit(s)) return;
      }
      if (goM[1] === 'custom' || goM[1] === 'single') document.querySelector(`#mx-formats li[data-mode="${goM[1]}"] .mx-fmt-go button`)?.click();
    }
    const one = location.hash.match(/^#start-single-([A-Z]{2,3})-(\d+)$/);
    if (one) {
      const hash = location.hash, again = () => { location.hash = hash; }, here = location.pathname + location.search;
      history.replaceState(null, '', here);   // "Back" from Google shows the page and does not send the person there again
      const store = (v) => { try { return v === undefined ? +sessionStorage.getItem('mx-single-si') : sessionStorage.setItem('mx-single-si', v); } catch (e) { return 0; } };
      if (!acc) return access(), startFail({ status: 0 }, again);
      const prov = AUTH.google ? 'google' : AUTH.telegram ? 'telegram' : null;
      if (!acc.signed_in && !IS_OWNER && prov && Date.now() - store() > 120e3) {   // once: a cancelled sign-in lands on the page
        store(Date.now());
        location.href = `/api/auth/${prov}/start?return=${encodeURIComponent(here + hash)}`;
        return new Promise((ok) => setTimeout(ok, 15e3));   // the loading screen stays until the browser leaves
      }
      if (!acc.signed_in && !IS_OWNER) FLASH = T.signInFailed;
      store(0);
      const sd = me.data.single, plan = sd && sd.plans.find((p) => p.items === +one[2]);
      if (plan && sd.domains.some((d) => d.id === one[1])) {
        const s = await newAttempt({ locale: L, plan: plan.version, domains: [one[1]] }, again);
        if (s.status === 200) { keepCode(s.data); location.hash = '#a=' + s.data.attempt_id; return; }
        if (s.status === 'held') return s.go ? undefined : route();
        if (dailyLimit(s)) return;
      }
    }
    // #start (owner, 9 Dec 2026): opens question 1 of Express at once, from the card or from a link on another page;
    // #start-optimal (owner, 20 Dec 2026): the 24-question round, now called Optimal
    if (location.hash === '#start' || location.hash === '#start-optimal') {
      const hash = location.hash, again = () => { location.hash = hash; };
      history.replaceState(null, '', location.pathname + location.search);
      let now = me.data;
      if (!now.authenticated && OPEN) {
        const v = await newVisitor();
        if (v.status !== 200) { access(); return startFail(v, again); }
        if (!now.express10) now = (await sure('GET', '/me')).data;   // an older server: the plans come with the new account
      }
      if (now.authenticated || OPEN) {
        const plan = hash === '#start-optimal' ? 'express-24-v2' : now.express10 || (x10Plan(now) || {}).version;
        const s = await newAttempt({ locale: L, ...(plan ? { plan } : {}) }, again);
        if (s.status === 200) { keepCode(s.data); location.hash = '#a=' + s.data.attempt_id; return; }
        if (s.status === 'held') return s.go ? undefined : route();
        if (dailyLimit(s)) return;
      }
      return route();
    }
    if (!me.data.authenticated) return access();
    if (m && m[1] === 'a') return attempt(m[2]);
    if (m && m[1] === 'r') return report(m[2]);
    return dashboard(me.data);
  }
  window.addEventListener('hashchange', route);

  // Format cards (owner, 17 Dec 2026): each card says whether it starts now, needs sign-in or is not available, and holds
  // the one button that does it. Sign-in goes straight to Google (Telegram if Google is off) and comes back to start.
  // Single domain and Custom (owner, 24 Dec 2026): small cards; "Set up" opens the settings in the same place and "Collapse"
  // brings the card back with the choices kept. Links with #custom or ?domains= (the account page) open Custom at once.
  const OPEN_SETUP = new Set(location.hash === '#custom' || new URLSearchParams(location.search).get('domains') ? ['custom'] : []);
  function setupButton(li, mode, make) {
    let sec = null, card = null;
    const close = () => { OPEN_SETUP.delete(mode); li.classList.remove('is-box'); li.replaceChildren(...card); btn.focus({ preventScroll: true }); li.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    const open = (byHand) => {
      if (!sec) {
        sec = make();
        sec.prepend(h('button', { class: 'mx-fold', type: 'button', 'aria-expanded': 'true', onclick: close }, T.fmtCollapse));
        sec.querySelector('.mx-start').append(h('button', { class: 'btn ghost', type: 'button', onclick: close }, T.fmtCollapse));
      }
      OPEN_SETUP.add(mode); card = [...li.childNodes]; li.classList.add('is-box'); li.replaceChildren(sec);
      if (byHand) { sec.querySelector('.chip')?.focus({ preventScroll: true }); sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    };
    const btn = h('button', { class: 'btn ghost', type: 'button', 'aria-expanded': 'false', onclick: () => open(true) }, T.fmtCustomStart);
    return { btn, open };
  }
  function formats(me) {
    const box = document.getElementById('mx-formats');
    if (!box) return;
    const plans = (me && me.plans) || [];
    const signHref = (mode) => {
      const prov = AUTH.google ? 'google' : AUTH.telegram ? 'telegram' : null;
      return prov && !IS_OWNER ? `/api/auth/${prov}/start?return=${encodeURIComponent(location.pathname + location.search + '#go=' + mode)}` : null;
    };
    for (const li of box.querySelectorAll('li[data-mode]')) {
      if (!li.mxOrig) li.mxOrig = [...li.childNodes].map((n) => n.cloneNode(true));
      li.classList.remove('is-box');
      li.replaceChildren(...li.mxOrig.map((n) => n.cloneNode(true)));
      const mode = li.dataset.mode, tag = li.querySelector('.mx-fmt-tag'), go = li.querySelector('.mx-fmt-go');
      let state = 'off', btn = null, setup = null;
      if (mode === 'express') {   // stays there while the server does not answer: the start itself asks again
        if (!me || me.authenticated || me.open) { state = 'free'; btn = h('a', { class: 'btn', href: '#start' }, T.fmtStart); }
      } else if (me && mode === 'optimal') {
        // owner, 20 Dec 2026: only Express is open without an account; Optimal measures competencies, so it needs one
        if (LINKED.length && (me.authenticated || me.open)) { state = 'on'; btn = h('a', { class: 'btn', href: '#start-optimal' }, T.fmtStart); }
        else if (signHref(mode)) { state = 'signin'; btn = h('a', { class: 'btn', href: signHref(mode), 'data-si': 'express_card' }, T.fmtSignInStart); }
      } else if (me && (mode === 'standard' || mode === 'deep')) {
        const p = plans.find((x) => x.mode === mode);
        if (p && !p.sign_in && me.authenticated) {
          state = 'on';
          btn = h('button', { class: 'btn', type: 'button', onclick: async () => {
            btn.disabled = true;
            const r = await newAttempt({ locale: L, plan: p.version });
            if (r.status !== 200) { btn.disabled = false; return r.status === 'held' || dailyLimit(r); }
            keepCode(r.data); location.hash = '#a=' + r.data.attempt_id;
          } }, T.fmtStart);
        } else if (!LINKED.length && signHref(mode)) { state = 'signin'; btn = h('a', { class: 'btn', href: signHref(mode), 'data-si': 'express_card' }, T.fmtSignInStart); }
      } else if (me && (mode === 'single' || mode === 'custom')) {
        if (me[mode] && me.authenticated) { state = 'on'; setup = setupButton(li, mode, () => (mode === 'single' ? singleBox(me.single) : customBox(me.custom))); btn = setup.btn; }
        else if (!LINKED.length && signHref(mode)) { state = 'signin'; btn = h('a', { class: 'btn ghost', href: signHref(mode), 'data-si': 'express_card' }, T.fmtSignInStart); }
      }
      tag.className = 'mx-fmt-tag is-' + state;
      tag.textContent = { free: T.fmtFree, on: T.fmtOn, signin: T.fmtSignIn, off: T.fmtOff }[state];
      li.classList.toggle('is-off', state === 'off');
      go.replaceChildren(...(btn ? [btn] : []));
      if (setup && OPEN_SETUP.has(mode)) setup.open(false);
    }
  }

  // ---------------------------------------------------------------- Express 10 (Che PR #5, owner 20 Dec 2026)
  // Ten questions, one at a time: a tap answers and moves on; Back changes an earlier answer, Skip leaves one out. The
  // finish opens the text report (domains and archetypes with the person's own choices) and the Express card, which is
  // drawn here and differs from the cards of the other modes (same DNA seal and light/dark palettes).
  const X10 = { id: null, revision: 0, prog: null, cur: null };
  const isX10 = (plan) => /^express10/.test(plan || '');
  const x10Plan = (me) => ((me && me.plans) || []).find((p) => p.mode === 'express10') || null;
  async function x10Attempt(id, st) {
    X10.id = id; X10.revision = st.revision; X10.prog = st.progress; X10.cur = null; X10.hx = st.helix || null; X10.flash = null;
    // reopened to answer skipped questions: every question already has an answer or a skip
    X10.more = st.status === 'active' && st.progress.skipped > 0 && st.progress.states.every((x) => x === 'answered' || x === 'skipped');
    title.textContent = T.x10Title || T.expressTitle;
    if (st.status === 'finished') { location.hash = '#r=' + id; return; }
    return x10Next(st.current ? null : undefined, st.current);
  }
  async function x10Next(seq, given) {
    let cur = given;
    if (!cur) {
      const r = await apiTry('POST', `/attempts/${X10.id}/next`, Number.isInteger(seq) ? { seq } : X10.more ? { skipped: true, after: X10.cur ? X10.cur.seq : 0 } : {});
      if (r.status !== 200) return show(say(T.error, 'note mx-err'));
      X10.prog = r.data.progress || X10.prog; X10.hx = r.data.helix || X10.hx;
      if (r.data.done) return x10Finish();
      cur = r.data.current;
    }
    X10.cur = cur;
    return x10Question(cur);
  }
  // The progress helix (owner 20 Dec 2026): 18 rungs, a domain half on one strand and an archetype half on the other
  // (17 archetypes, so one half stays passive). No labels: only colour, aura and motion. A half lights up by the activation
  // level the server sends (0-5, how many of the person's choices so far point to it); the strongest pulse. The rungs
  // the progress has reached take the base amber and blue (level 0); the rest wait in grey.
  const HX_D = ['#e0a23a', '#f2b12c', '#f59e0b', '#f78b0b', '#fb6f12', '#ff4d1a'];
  const HX_A = ['#6f9fe6', '#5b9bf8', '#3b82f6', '#4f6af6', '#7c5cf6', '#a855f7'];
  const x10Rise = (a, b) => { const o = new Set(); if (!b) return o; for (const k of ['d', 'a']) b[k].forEach((v, i) => { if (v && v > ((a && a[k][i]) || 0)) o.add(k + i); }); return o; };
  function x10HelixG(defs, hx, o) {
    const { W, H, reached = 18, front = -1, flash = null, still = false, uid = 'hx', idle = 'rgba(148,163,184,.28)' } = o;
    const n = 18, pad = W * 0.03, step = (W - 2 * pad) / (n - 1), cy = H / 2, amp = H * 0.34;
    const ph = (x) => ((x - pad) / step + 0.5) * Math.PI / 3;
    const blur = s('filter', { id: uid + 'b', x: '-200%', y: '-200%', width: '500%', height: '500%' });
    blur.append(s('feGaussianBlur', { stdDeviation: String(Math.max(2, H * 0.045)) }));
    defs.append(blur);
    const g = s('g', { class: 'x10-hx' + (still ? '' : ' is-live') });
    for (const sign of [1, -1]) {
      let d = ''; for (let i = 0; i <= 120; i++) { const x = pad - step * 0.4 + (i / 120) * (W - 2 * pad + step * 0.8); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (cy + sign * amp * Math.sin(ph(x))).toFixed(1); }
      g.append(s('path', { d, class: 'x10-hx-strand', fill: 'none', stroke: sign > 0 ? HX_D[1] : HX_A[1], 'stroke-opacity': '.35', 'stroke-width': String(Math.max(1.5, H * 0.02)) }));
    }
    const top = (k) => { const m = Math.max(0, ...hx[k].filter((v) => v !== null)); return m; };
    const best = { d: top('d'), a: top('a') };
    const half = (k, i, x, y0, y1) => {
      const v = hx[k][i], pal = k === 'd' ? HX_D : HX_A, on = i < reached;
      const hg = s('g', { class: 'x10-hx-h', 'data-k': k + i });
      if (v === null) { hg.append(s('line', { x1: x, y1: y0, x2: x, y2: y1, stroke: idle, 'stroke-width': String(H * 0.03), 'stroke-dasharray': '2 4', 'stroke-linecap': 'round' })); return hg; }
      const c = v > 0 ? pal[v] : on ? pal[0] : idle;
      const w = H * (0.045 + 0.012 * v), r = H * (0.035 + 0.012 * v);
      const lvl = 'is-l' + v + (v > 0 && v === best[k] ? ' is-top' : '') + (flash && flash.has(k + i) ? ' is-new' : '');
      hg.setAttribute('class', 'x10-hx-h ' + lvl);
      if (v > 0) hg.append(s('circle', { class: 'x10-hx-aura', cx: x, cy: y0, r: String(r * (1.4 + 0.35 * v)), fill: c, opacity: String(0.2 + 0.1 * v), filter: `url(#${uid}b)` }));
      hg.append(s('line', { x1: x, y1: y0, x2: x, y2: y1, stroke: c, 'stroke-opacity': v > 0 ? '1' : on ? '.45' : '1', 'stroke-width': String(w), 'stroke-linecap': 'round' }));
      hg.append(s('circle', { class: 'x10-hx-node', cx: x, cy: y0, r: String(r), fill: c, 'fill-opacity': v > 0 || on ? '1' : '.6' }));
      if (v >= 4) hg.append(s('circle', { class: 'x10-hx-core', cx: x, cy: y0, r: String(r * 0.45), fill: '#fff', opacity: '.85' }));
      return hg;
    };
    for (let i = 0; i < n; i++) {
      const x = pad + i * step, sn = Math.sin(ph(x)), yd = cy + amp * sn, ya = cy - amp * sn;
      const back = s('g', { class: 'x10-hx-rung' + (i === front ? ' is-front' : '') });
      back.append(half('d', i, x, yd, cy), half('a', i, x, ya, cy));
      g.append(back);
    }
    return g;
  }
  // Sparks (owner, 20 Dec 2026). A new answer: they fly from the chosen answer to the genes it strengthens. A changed
  // answer: the sparks of the genes that lose support travel along their strand of the helix to the genes that gain it
  // (domain to domain, archetype to archetype); new genes with no partner get sparks from the answer, a gene with no
  // partner lets its sparks fade where it stands.
  async function x10Fly(from, back, up, down) {
    const hxEl = root.querySelector('.x10-helix');
    if (!hxEl || !from || (!up.size && !down.size) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const W = 720, H = 120, pad = W * 0.03, step = (W - 2 * pad) / 17, cy = H / 2, amp = H * 0.34;
    const R = hxEl.getBoundingClientRect(), sc = Math.min(R.width / W, R.height / H);
    const ox = R.left + (R.width - W * sc) / 2, oy = R.top + (R.height - H * sc) / 2;
    const scr = (x, y) => [ox + x * sc, oy + y * sc];
    const gx = (k) => pad + Number(k.slice(1)) * step;
    const strandY = (k, x) => cy + (k[0] === 'd' ? 1 : -1) * amp * Math.sin(((x - pad) / step + 0.5) * Math.PI / 3);
    const node = (k) => { const n = hxEl.querySelector(`[data-k="${k}"] .x10-hx-node`); if (!n) return null; const b = n.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
    const inside = (el) => { const b = el.getBoundingClientRect(); return [b.left + b.width * (0.15 + Math.random() * 0.7), b.top + b.height * (0.25 + Math.random() * 0.5)]; };
    const jobs = [];
    const spark = (k, frames, opts) => {
      const el = h('i', { class: 'x10-spark', style: `--c:${k[0] === 'd' ? HX_D[2] : HX_A[2]}` });
      document.body.append(el);
      const an = el.animate(frames, { fill: 'both', ...opts });
      jobs.push(an.finished.catch(() => {}).then(() => el.remove()));
    };
    const arc = (a, b, k, delay) => {
      const mx = (a[0] + b[0]) / 2 + (Math.random() - 0.5) * 120, my = Math.min(a[1], b[1]) - 30 - Math.random() * 70;
      spark(k, [{ transform: `translate(${a[0]}px,${a[1]}px) scale(.3)`, opacity: 0 },
        { transform: `translate(${mx}px,${my}px) scale(1.2)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${b[0]}px,${b[1]}px) scale(.5)`, opacity: 0.9 }],
      { duration: 600 + Math.random() * 180, delay, easing: 'cubic-bezier(.45,0,.25,1)' });
    };
    const along = (k0, k1, delay) => {   // follows the strand from one gene to another
      const x0 = gx(k0), x1 = gx(k1), n = 24, fr = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), x = x0 + (x1 - x0) * e;
        const [px, py] = scr(x, strandY(k0, x));
        fr.push({ transform: `translate(${px}px,${py}px) scale(${(0.7 + 0.5 * Math.sin(Math.PI * t)).toFixed(2)})`, opacity: i === 0 ? 0.4 : 1 });
      }
      spark(k0, fr, { duration: 550 + Math.abs(x1 - x0) * 1.1, delay, easing: 'linear' });
    };
    const fade = (p, k, delay) => spark(k, [{ transform: `translate(${p[0]}px,${p[1]}px) scale(1)`, opacity: 1 },
      { transform: `translate(${p[0]}px,${p[1] - 26}px) scale(.2)`, opacity: 0 }], { duration: 650, delay, easing: 'ease-out' });
    let d = 0;
    for (const L of ['d', 'a']) {
      const U = [...up].filter((k) => k[0] === L), D = [...down].filter((k) => k[0] === L);
      if (D.length && U.length) {
        // every losing gene sends its sparks to the nearest gaining one; every gaining one gets at least one stream
        const got = new Set();
        for (const k0 of D) {
          const k1 = U.reduce((m, k) => (Math.abs(gx(k) - gx(k0)) < Math.abs(gx(m) - gx(k0)) ? k : m), U[0]);
          got.add(k1); for (let j = 0; j < 3; j++) along(k0, k1, d++ * 60);
        }
        for (const k1 of U) if (!got.has(k1)) { const k0 = D[Math.floor(Math.random() * D.length)]; for (let j = 0; j < 3; j++) along(k0, k1, d++ * 60); }
      } else if (U.length) {
        for (const k of U) { const p = node(k); if (p) for (let j = 0; j < 3; j++) arc(inside(from), p, k, d++ * 45); }
      } else {
        for (const k of D) { const p = node(k); if (p) for (let j = 0; j < 2; j++) fade(p, k, d++ * 50); }
      }
    }
    await Promise.all(jobs);
  }
  function x10Helix(p, seq) {
    const hx = X10.hx || { d: Array(18).fill(0), a: Array(18).fill(0) };
    const done = (p.states || []).filter((x) => x === 'answered' || x === 'skipped').length;
    const W = 720, H = 120;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'x10-helix', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' });
    const defs = s('defs', {}); svg.append(defs);
    svg.append(x10HelixG(defs, hx, { W, H, reached: Math.round(done * 1.8), front: Math.min(17, Math.floor((seq - 1) * 1.8)), flash: X10.flash, uid: 'x10q' }));
    X10.flash = null;
    const hd = document.querySelector('header.site');
    const top = hd && getComputedStyle(hd).position === 'sticky' ? hd.offsetHeight : 0;
    return h('div', { class: 'x10-helix-wrap', style: `top:${top}px` }, svg);
  }
  function x10Question(q) {
    const p = X10.prog || { total: 10, states: [] }, n = q.seq;
    const note = h('textarea', { class: 'x10-note', maxlength: '2000', rows: '3', placeholder: T.x10NotePh }, q.note || '');
    const noteBox = h('details', { class: 'x10-note-box', ...(q.note ? { open: '' } : {}) }, h('summary', {}, T.x10NoteToggle), note);
    const send = async (choice, btn) => {
      for (const b of root.querySelectorAll('button')) b.disabled = true;
      const r = await apiTry('POST', `/attempts/${X10.id}/answer`, { seq: n, revision: X10.revision, choice, note: note.value });
      if (r.status === 409 && r.data && r.data.revision !== undefined) { X10.revision = r.data.revision; return send(choice, btn); }
      if (r.status !== 200) { for (const b of root.querySelectorAll('button')) b.disabled = false; return root.prepend(say(T.error, 'note mx-err')); }
      X10.revision = r.data.revision; X10.prog = r.data.progress;
      if (r.data.helix) {
        const up = x10Rise(X10.hx, r.data.helix), down = x10Rise(r.data.helix, X10.hx);
        // sparks fly from the chosen answer to the genes it strengthens; after a change, the old answer's sparks come back
        await x10Fly(btn, root.querySelector('.x10-opt.is-on') || btn, up, down);
        X10.flash = up; X10.hx = r.data.helix;
      }
      window.__send && window.__send(choice ? 'challenge_answer' : 'challenge_skip', { e: `a=${X10.id} n=${n}/10${note.value.trim() ? ' written' : ''}` });
      // after a change of an earlier answer, go on with the first open question; all ten done: finish
      if (r.data.done && !X10.more) return x10Finish();
      return x10Next();   // in "answer more", the next skipped one; none left: the server says done and the result is updated
    };
    const opts = h('div', { class: 'x10-opts', role: 'group', 'aria-label': q.prompt }, ...q.options.map((o) =>
      h('button', { type: 'button', class: 'x10-opt' + (q.choice === o.id ? ' is-on' : ''), 'aria-pressed': q.choice === o.id ? 'true' : 'false', onclick: (e) => send(o.id, e.currentTarget) }, o.label)));
    const prevSeq = (() => { for (let i = n - 1; i >= 1; i--) if (p.states[i - 1] && p.states[i - 1] !== 'new') return i; return null; })();
    const answered = p.answered || 0;
    window.__send && window.__send('challenge_question', { e: `a=${X10.id} n=${n - 1}/10 q=${n}` });
    show(
      x10Helix(p, n),
      h('div', { class: 'mx-hintrow' }, h('p', { class: 'x10-count' }, fmt(T.x10Q, { n, t: p.total || 10 })), feedbackBox(X10.id, { seq: n }, () => q.options)),
      h('h2', { class: 'x10-prompt' }, q.prompt),
      opts, noteBox,
      h('p', { class: 'x10-nav' },
        prevSeq ? h('button', { type: 'button', class: 'btn ghost', onclick: () => x10Next(prevSeq) }, '← ' + T.x10Back) : '',
        h('button', { type: 'button', class: 'btn ghost', onclick: (e) => send(null, e.currentTarget) }, T.x10Skip)),
      answered >= 1 ? h('p', { class: 'note' }, h('a', { href: '#', onclick: (e) => { e.preventDefault(); x10Finish(); } }, T.x10FinishNow)) : '',
      answered >= 3 ? saveBox('progress') : '');
  }
  async function x10Finish() {
    show(say(T.x10Finishing));
    const r = await apiTry('POST', `/attempts/${X10.id}/finish`, { revision: X10.revision });
    if (r.status !== 200 && !(r.status === 409 && r.data && r.data.error === 'stale')) return show(say(T.error, 'note mx-err'));
    if (r.status === 409) { const st = await api('GET', `/attempts/${X10.id}`); X10.revision = st.data.revision; return x10Finish(); }
    window.__send && window.__send('challenge_done', { e: `a=${X10.id} plan=express10` });
    CELEBRATE = X10.id;
    location.hash = '#r=' + X10.id;
  }

  function x10Layer(hd, list) {
    if (!list.length) return '';
    return h('section', { class: 'x10-layer' }, h('h3', {}, hd), ...list.map((x) => h('article', { class: 'x10-item' },
      h('h4', {}, x.name),   // owner, 20 Dec 2026: no level words, praise or nothing
      h('details', {}, h('summary', {}, T.x10Why), h('ul', { class: 'x10-ex' }, ...x.examples.map((e) => h('li', {}, h('span', { class: 'x10-exq' }, e.prompt), ' ', h('strong', {}, '→ ' + e.choice))))))));
  }
  async function x10Report(id, d) {
    title.textContent = `${T.x10Title || T.expressTitle}: ${T.x10ReportH[0].toLowerCase()}${T.x10ReportH.slice(1)}`;
    // the card follows the site theme (the one switch in the header); on screen it moves, the PNG is the still frame
    const cardBox = h('div', { class: 'x10-card' });
    const draw = () => { cardBox.replaceChildren(x10CardSvg(d, siteTheme(), true)); };
    draw(); onTheme(() => { if (cardBox.isConnected) draw(); });
    const share = x10Share(id, d);
    const partial = d.answered < 10;
    const again = h('button', { type: 'button', class: 'btn' + (partial ? ' ghost' : ''), onclick: () => { location.hash = '#start'; } }, T.x10Again);
    const more = partial ? h('button', { type: 'button', class: 'btn', onclick: async () => {
      const r = await api('POST', `/attempts/${id}/reopen`, {});
      if (r.status === 200) location.hash = '#a=' + id;   // hashchange opens the first skipped question
    } }, T.x10AnswerMore) : '';
    const celeb = CELEBRATE === id; CELEBRATE = null;
    show(
      say(T.x10ReportLead),
      partial ? h('p', { class: 'note x10-partial' }, fmt(T.x10Answered, { a: d.answered, t: d.total }), '. ', T.x10Partial) : '',
      h('section', { class: 'x10-card-wrap', 'aria-label': T.x10CardH }, cardBox, share),   // Anty entry 96: what the levels rest on
      x10Layer(d.archetypes.length > 1 ? T.x10ArchH : T.x10ArchH1, d.archetypes),
      x10Layer(d.domains.length > 1 ? T.x10DomH : T.x10DomH1, d.domains),
      d.choices && d.choices.length ? h('section', { class: 'x10-layer' }, h('h3', {}, T.x10NoPatternH), say(T.x10NoPattern),
        h('ul', { class: 'x10-ex' }, ...d.choices.map((e) => h('li', {}, h('span', { class: 'x10-exq' }, e.prompt), ' ', h('strong', {}, '→ ' + e.choice))))) : '',
      h('p', { class: 'mx-start' }, more, again),
      say(T.x10AgainNote),
      d.card && d.card.saveProgress ? saveBox('result') : '');
    if (celeb) celebrate(cardBox, 'express');
  }

  // The Express card: square, the DNA seal top right (same as every card), the leading archetype as the hero, up to
  // three closest domains as bars with their share of possible choices, and how many decisions it rests on.
  // Sharing one Express result (owner, 20 Dec 2026): as in the other modes, the public page of this one attempt only (opt-in,
  // name or initials, revocable), its link to copy or post, and the PNG to do anything with. The page's two card images
  // (wide for link previews, square) carry the name and the page's QR code.
  function x10Share(id, d) {
    const el = h('div', { class: 'mx-share x10-share' });
    let pub = null;
    const msg = h('p', { class: 'note', role: 'status' });
    const pageUrl = (src) => `${location.origin}${L === 'uk' ? '/uk' : ''}${pub.path}${src ? '?src=' + src : ''}`;
    const counted = (channel) => api('POST', `/attempts/${id}/share`, { channel }).catch(() => {});
    const top = (d.archetypes[0] || d.domains[0] || {}).name || '';
    const cardOpts = (src) => (pub ? { name: pub.snapshot.display_name, qr: pageUrl(src) } : {});
    const wait = (on) => { el.querySelectorAll('button, input').forEach((b) => { b.disabled = on; }); msg.textContent = on ? T.publicWorking : ''; };
    async function upload() {
      await loadQr();
      for (const [size, w, hh] of [['wide', 1200, 630], ['square', 1080, 1080]]) {
        const blob = await pngOf(x10CardSvg(d, 'dark', false, { layout: size, ...cardOpts('qr') }), w, hh, 'image/jpeg');
        await fetch(`${API}/attempts/${id}/image?size=${size}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: blob });
      }
    }
    async function publish(body) {
      wait(true);
      const r = await api('POST', `/attempts/${id}/public`, { locale: L, ...body });
      if (r.status === 200 && r.data.public) { pub = r.data.public; try { await upload(); } catch (e) { /* the page works without images */ } }
      wait(false);
      draw();
      if (r.status !== 200) msg.textContent = T.error;
    }
    const png = () => h('button', { type: 'button', class: pub ? 'btn' : 'btn ghost', onclick: async () => {
      const theme = siteTheme();
      if (pub) await loadQr().catch(() => null);
      saveBlob(await pngOf(x10CardSvg(d, theme, false, cardOpts('png')), 1080, 1080), `managerial-dna-express-${theme}.png`);
      counted('png_square');
      window.__send && window.__send('share_download_png', { e: `a=${id} express10 ${theme}` });
    } }, T.x10Png);
    function draw() {
      if (!pub) {
        const name = h('input', { type: 'text', id: 'x10-name', maxlength: '40', autocomplete: 'name', value: readNameCookie() || SAVED_NAME || '' });
        const full = h('input', { type: 'checkbox', id: 'x10-full', checked: true });
        const go = h('button', { type: 'button', class: 'btn', onclick: () => {
          const nm = name.value.trim();
          if (!nm) { msg.textContent = T.x10NameNeeded; name.focus(); return; }
          try { document.cookie = `mdna_name=${encodeURIComponent(nm)}; path=/; max-age=31536000; samesite=lax`; } catch (e) { /* ignore */ }
          publish({ name: nm, show_name: full.checked, searchable: false });
        } }, T.publicCreate);
        el.replaceChildren(h('h4', {}, T.shareH),
          h('p', {}, h('label', { for: 'x10-name' }, T.x10NameLabel), h('br'), name),
          h('p', {}, h('label', { for: 'x10-full' }, full, ' ', T.x10FullName)),
          h('p', { class: 'mx-share-row' }, go, png()), say(T.shareNote), msg);
        return;
      }
      const copy = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(fmt(T.x10ShareText, { title: top, url: pageUrl('link') })); copy.textContent = T.copied; } catch (e) { /* no clipboard */ }
        counted('copy');
      } }, T.copyLink);
      const liHref = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(pageUrl('li'));
      const fbHref = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(pageUrl('fb'));
      const tgHref = 'https://t.me/share/url?url=' + encodeURIComponent(pageUrl('tg')) + '&text=' + encodeURIComponent(fmt(T.x10ShareText, { title: top, url: '' }).trim());
      const net = (href, label, ch) => h('a', { class: 'btn ghost', href, target: '_blank', rel: 'noopener', onclick: () => {
        counted(ch);
        if (ch === 'fb') try { navigator.clipboard.writeText(fmt(T.x10ShareText, { title: top, url: pageUrl('fb') })); } catch (e) { /* ignore */ }
      } }, label);
      const off = h('button', { class: 'linkbtn', type: 'button', onclick: async () => {
        wait(true); const r = await api('DELETE', `/attempts/${id}/public`); wait(false);
        if (r.status === 200) { pub = null; draw(); } else msg.textContent = T.error;
      } }, T.publicOff);
      el.replaceChildren(h('h4', {}, T.shareH),
        h('p', { class: 'mx-line mx-share-url' }, T.publicOn, h('a', { href: pageUrl(), target: '_blank', rel: 'noopener', title: T.viewOnline, onclick: () => counted('open_page') }, pageUrl().replace(/^https?:\/\//, ''))),
        h('p', { class: 'mx-share-row' }, copy, net(liHref, T.liOpen, 'li_open'), net(fbHref, T.fbShare, 'fb'), net(tgHref, T.tgShare, 'tg')),
        h('p', { class: 'mx-share-row' }, png()), say(T.shareNote),
        h('p', {}, off), msg);
    }
    api('GET', `/attempts/${id}/public`).then((r) => { pub = r.status === 200 ? r.data.public : null; draw(); }).catch(() => {});
    draw();
    return el;
  }

  // o.layout: 'square' (1080, the saved PNG and the page) or 'wide' (1200x630, link previews); o.name: the name or initials
  // on a public card; o.qr: the public page's link as a QR code (both only on cards made for sharing)
  function x10CardSvg(d, theme, live, o = {}) {
    CK = theme === 'light' ? CARD_LIGHT : CARD_DARK;
    const wide = o.layout === 'wide';
    const G = wide
      ? { W: 1200, H: 630, pad: 56, brandY: 70, subY: 106, seal: { cx: 1200 - 104, cy: 92, r: 50, m: 22 }, rowY: 160, TH: 118, gapY: 40, fs: [30, 26, 22], lines: 2, word: 19, kick: 18, helixH: 84, helixY: 630 - 160, footY: 630 - 30, foot: 17, qr: 116 }
      : { W: 1080, H: 1080, pad: 72, brandY: 118, subY: 160, seal: { cx: 1080 - 150, cy: 150, r: 74, m: 34 }, rowY: 262, TH: 210, gapY: 70, fs: [40, 34, 30], lines: 3, word: 22, kick: 22, helixH: 120, helixY: 1080 - 252, footY: 1080 - 64, foot: 22, qr: 150 };
    const { W, H, pad } = G;
    const qrW = o.qr ? G.qr + 24 : 0;   // the QR tile sits bottom right; the helix and the footer keep clear of it
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: String(W), height: String(H), role: 'img', 'aria-label': T.x10CardLabel });
    const defs = s('defs', {});
    const g = s('linearGradient', { id: 'mxg', x1: '0', y1: '0', x2: '1', y2: '1' });
    g.append(s('stop', { offset: '0', 'stop-color': CK.bg0 }), s('stop', { offset: '1', 'stop-color': CK.bg1 }));
    defs.append(g); svg.append(defs);
    svg.append(s('rect', { width: W, height: H, fill: 'url(#mxg)' }));
    if (CK.topBar) svg.append(s('rect', { x: 0, y: 0, width: W, height: wide ? 8 : 10, fill: CK.topBar }));
    prestige(svg, defs, W, H, G.seal);
    // 20 Dec 2026 (owner): one reading order and few colours. White names, slate secondary text; blue means archetype,
    // amber means domain (the same two colours as the helix). Each result is a tile of the same size and type; the leading
    // one in a row is filled, the second only outlined. Two results sit side by side, one takes the full width.
    const light = theme === 'light';
    const ACC = { a: light ? '#2563EB' : '#5B9BF8', d: light ? '#D97706' : '#F59E0B' };
    const muted = CK.date;
    svg.append(s('text', { x: pad, y: G.brandY, fill: CK.title, 'font-family': FONT, 'font-size': wide ? 22 : 26, 'font-weight': '800', 'letter-spacing': '1.8' }, `${T.cardBrand || 'MANAGERIAL DNA'} · ${T.x10Edition || 'EXPRESS'}`));
    if (o.name) svg.append(s('text', { x: pad, y: G.subY + 4, fill: CK.title, 'font-family': FONT, 'font-size': wide ? 28 : 34, 'font-weight': '700' }, wrapPx(o.name, wide ? 28 : 34, 700, W - 2 * pad - 2 * G.seal.r - 60)[0]));
    else svg.append(s('text', { x: pad, y: G.subY, fill: muted, 'font-family': FONT, 'font-size': wide ? 18 : 22, 'font-weight': '600', 'letter-spacing': '1.4' }, T.x10CardLabel));
    const archs = d.archetypes.slice(0, 2), doms = d.domains.slice(0, 2);
    const gap = wide ? 20 : 24, TH = G.TH;
    let rowN = 0;
    const row = (y, list, k, head) => {
      const c = ACC[k];
      svg.append(s('rect', { x: pad, y: y - G.kick + 3, width: 6, height: G.kick, rx: 3, fill: c }));
      svg.append(s('text', { x: pad + 18, y, fill: muted, 'font-family': FONT, 'font-size': G.kick, 'font-weight': '700', 'letter-spacing': '1.6' }, head.toUpperCase()));
      const top = y + (wide ? 14 : 22), tw = list.length > 1 ? (W - 2 * pad - gap) / 2 : W - 2 * pad;
      const ip = wide ? 22 : 28;
      list.forEach((x, i) => {
        const tx = pad + i * (tw + gap);
        svg.append(s('rect', { x: tx, y: top, width: tw, height: TH, rx: wide ? 16 : 20, fill: c, 'fill-opacity': i === 0 ? (light ? '.10' : '.14') : '0', stroke: c, 'stroke-opacity': i === 0 ? '.9' : '.35', 'stroke-width': i === 0 ? '2' : '1.5', ...(live && i === 0 ? { class: 'x10-tile-lead' } : {}) }));
        // the largest size at which the whole name fits (two lines at the first size, then up to G.lines)
        let fs = G.fs[0], lines = wrapPx(x.name, fs, 800, tw - 2 * ip);
        for (const f of G.fs.slice(1)) { if (lines.length <= (fs === G.fs[0] ? 2 : G.lines)) break; fs = f; lines = wrapPx(x.name, fs, 800, tw - 2 * ip); }
        lines.slice(0, Math.max(2, G.lines)).forEach((ln, j) => svg.append(s('text', { x: tx + ip, y: top + (wide ? 14 : 22) + fs * 1.1 + j * fs * 1.18, fill: CK.title, 'font-family': FONT, 'font-size': fs, 'font-weight': '800' }, ln)));
        // owner, 20 Dec 2026: no level word under the name (praise or nothing); the lit dots stay
        // owner, 20 Dec 2026: only the lit dots, one per level, no empty places, so nothing hints at a maximum; on screen
        // they light up one after another
        const pr = wide ? 5 : 6, ps = wide ? 18 : 22;
        for (let p = 0; p < x.level; p++) svg.append(s('circle', { cx: tx + tw - ip - 8 - p * ps, cy: top + TH - (wide ? 24 : 38), r: pr, fill: c,
          ...(live ? { class: 'x10-pip', style: `animation-delay:${(0.5 + rowN * 0.5 + i * 0.25 + (x.level - 1 - p) * 0.15).toFixed(2)}s` } : {}) }));
      });
      rowN++;
      return top + TH;
    };
    let y = G.rowY;
    if (archs.length) y = row(y, archs, 'a', archs.length > 1 ? T.x10ArchH : T.x10ArchH1) + G.gapY;
    if (doms.length) y = row(y, doms, 'd', doms.length > 1 ? T.x10DomH : T.x10DomH1) + G.gapY;
    if (!archs.length && !doms.length) svg.append(s('text', { x: pad, y: G.rowY + 100, fill: CK.title, 'font-family': FONT, 'font-size': wide ? 40 : 52, 'font-weight': '800' }, T.x10NoPatternH));
    // the person's own helix along the bottom, the same one that grew during the test (no labels)
    if (d.helix) {
      const hg = x10HelixG(defs, d.helix, { W: W - 2 * pad + 40 - qrW, H: G.helixH, still: !live, uid: 'x10c' + (wide ? 'w' : ''), idle: light ? 'rgba(100,116,139,.3)' : 'rgba(148,163,184,.28)' });
      hg.setAttribute('transform', `translate(${pad - 20} ${G.helixY})`);
      svg.append(hg);
    }
    svg.append(s('text', { x: pad, y: G.footY, fill: muted, 'font-family': FONT, 'font-size': G.foot }, wide || !o.qr ? T.x10CardFoot : T.x10CardFoot.replace(/\s*·\s*mykola\.pp\.ua$/, '')));
    if (o.qr) svg.append(qrNode(o.qr, W - pad - G.qr, H - (wide ? 28 : 44) - G.qr, G.qr));
    if (live) {   // a slow light sweep across the card, on screen only
      const cp = s('clipPath', { id: 'x10clip' }); cp.append(s('rect', { width: W, height: H, rx: 0 })); defs.append(cp);
      const lg = s('linearGradient', { id: 'x10sh', x1: '0', y1: '0', x2: '1', y2: '0' });
      lg.append(s('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '0' }), s('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': light ? '.35' : '.07' }), s('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' }));
      defs.append(lg);
      const sg = s('g', { 'clip-path': 'url(#x10clip)' });
      const rg = s('g', { transform: 'rotate(18)' });
      rg.append(s('rect', { class: 'x10-sheen', x: -360, y: -300, width: 260, height: H + 600, fill: 'url(#x10sh)' }));
      sg.append(rg);
      svg.append(sg);
    }
    return svg;
  }

  function unavailable() {
    show(say(T.unavailable), h('p', {}, h('a', { href: cfg.hub }, T.toHub)));
  }

  // ---------------------------------------------------------------- access (open start, site sign-in) and recovery
  // errorFrom: 'recovery' reopens that folded form under the error message
  function access(errorMsg, errorFrom) {
    if (OPEN) return openAccess(errorMsg, errorFrom);
    closedAccess(errorMsg, errorFrom);
  }
  // Open mode: one button starts a private anonymous account; sign-in and recovery stay below.
  function openAccess(errorMsg, errorFrom) {
    const go = h('button', { class: 'btn', type: 'button', onclick: () => { location.hash = '#start'; } }, T.startOpen);
    // owner, 17 Dec 2026: the format cards above start everything; this area keeps errors, the privacy link and recovery
    show(errorMsg ? h('p', { class: 'mx-err', id: 'mx-err', role: 'alert' }, errorMsg) : '', errorMsg ? h('p', { class: 'mx-start' }, go) : '', privacyLink());
    // M5.7: the secondary links (sign-in, recovery, privacy) go below the benefit pills
    // M6.3: the old recovery form stays reachable at #recover; the owner signs in with Google like anyone (no code box)
    const showRec = location.hash === '#recover' || errorFrom === 'recovery';
    // owner, 17 Dec 2026: Standard, Deep and sign-in live on the format cards above; no separate boxes here
    more(showRec ? recoveryForm(errorFrom === 'recovery') : '');
    if (errorMsg) go.focus();   // no focus ring on a fresh page
  }
  // Closed mode (EXPRESS_OPEN off): only the owner's Google sign-in opens Express; recovery codes still work.
  function closedAccess(errorMsg, errorFrom) {
    show(h('h2', {}, T.accessTitle), say(T.accessText), errorMsg ? h('p', { class: 'mx-err', id: 'mx-err', role: 'alert' }, errorMsg) : '', saveBox('return'),
      recoveryForm(errorFrom === 'recovery'), privacyLink(), h('p', {}, h('a', { href: cfg.hub }, T.toHub)));
  }
  // Sign-in (owner, 3 Dec 2026; Anty's design): never before question 1; offered after 3 answers, on Pause and under the
  // final result, and on the start screen for a returning person on a new device. Google or Telegram, no passwords.
  const authOn = () => !IS_OWNER && (AUTH.google || AUTH.telegram);
  const authHref = (provider) => `/api/auth/${provider}/start?return=${encodeURIComponent(location.pathname + location.hash)}`;
  function saveBox(kind) {
    if (!authOn()) return '';
    // M6.6 (Anty entry 38): signed in, the sign-in box becomes one calm "saved" line (none on the start screen)
    if (LINKED.length) {
      if (kind === 'return') return '';
      if (kind === 'progress') return say(T.pausedSaved, 'note mx-saved');
      return h('p', { class: 'note mx-saved' }, T.reportSaved, ' ', h('a', { href: (L === 'uk' ? '/uk' : '') + '/account/' }, T.manageAccount));
    }
    const inLinkedIn = /LinkedInApp/i.test(navigator.userAgent);
    const si = kind === 'result' ? 'post_report' : kind === 'return' ? 'return' : 'in_test';   // sign-in source for the statistics (site.js)
    const btns = [AUTH.google ? h('a', { class: 'btn', href: authHref('google'), 'data-si': si }, T.withGoogle) : '', AUTH.telegram ? h('a', { class: 'btn ghost', href: authHref('telegram'), 'data-si': si }, T.withTelegram) : ''];
    return h('section', { class: 'mx-save' }, h('h4', {}, kind === 'result' ? T.saveResultH : kind === 'return' ? T.signInReturnH : T.saveProgressH), say(kind === 'return' ? T.signInReturnText : T.saveBenefit),
      h('p', { class: 'mx-start' }, ...btns.filter(Boolean)), inLinkedIn && AUTH.google ? say(T.linkedInHint, 'note') : '', say(T.signInPrivacy, 'note'));
  }
  const moreBox = () => document.getElementById('mx-more');
  function more(...nodes) { const m = moreBox(); if (m) m.replaceChildren(...nodes.filter((x) => x !== '')); else root.append(...nodes.filter((x) => x !== '')); }
  // The recovery code is issued once, when an attempt starts. It is kept in this browser (which already holds the account
  // cookie) and offered on Pause and in the report under "continue on another device".
  function keepCode(d) { try { localStorage.setItem('mx-rec-' + d.attempt_id, d.recovery_code); } catch (e) { /* storage off: not shown later */ } }
  function codeBox(id, finished) {   // finished: on a report the link opens the report (M6.5 wording)
    if (LINKED.length) return '';   // M6.6: the account already opens it on any device
    let code = null; try { code = localStorage.getItem('mx-rec-' + id); } catch (e) { /* storage off */ }
    if (!code) return '';
    // M6.3: a one-click private resume link instead of the raw code
    const link = `${location.origin}${location.pathname}#resume=${code}`;
    const field = h('input', { type: 'text', class: 'mx-resume', readonly: true, value: link, 'aria-label': T.resumeLinkLabel, onfocus: (e) => e.target.select() });
    const copy = h('button', { class: 'btn', type: 'button', onclick: async () => {
      try { await navigator.clipboard.writeText(link); copy.textContent = T.copied; } catch (e) { field.select(); }
    } }, T.copyResume);
    return h('details', { class: 'mx-rec' }, h('summary', {}, finished ? T.openReportElsewhere : T.saveCodeToggle), say(finished ? T.openReportText : T.resumeText), h('p', {}, field), h('p', {}, copy));
  }
  function recoveryForm(open) {
    const recInput = h('input', { type: 'text', id: 'mx-rec', name: 'recovery', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'none', inputmode: 'latin' });
    return h('details', { class: 'mx-rec', open: !!open }, h('summary', {}, T.recoveryToggle),
      h('form', { class: 'mx-form', onsubmit: async (ev) => {
        ev.preventDefault();
        const r = await api('POST', '/recover', { secret: recInput.value });
        if (r.status === 200) { location.hash = '#a=' + r.data.attempt_id; return; }
        access(r.status === 429 ? T.tooMany : T.recoveryWrong, 'recovery');
      } }, h('label', { for: 'mx-rec' }, T.recoveryLabel), recInput, h('button', { class: 'btn ghost', type: 'submit' }, T.recoverBtn)));
  }

  // ---------------------------------------------------------------- attempt list
  function attCard(a) {
    const live = a.status !== 'finished';
    const del = h('button', { class: 'linkbtn', type: 'button', onclick: () => confirmBox(row, T.confirmDelete, T.confirmYes, async () => { await api('DELETE', `/attempts/${a.id}`); route(); }) }, T.delete);
    const row = h('li', { class: live ? 'mx-att is-live' : 'mx-att' },
      h('p', { class: 'mx-att-head' }, h('strong', {}, modeName(a)), h('span', { class: 'mx-att-status' }, { active: T.statusActive, paused: T.statusPaused, finished: T.statusFinished }[a.status] || a.status)),
      h('p', { class: 'mx-att-meta' }, attMeta(a)),
      h('p', { class: 'mx-actions' }, live ? h('a', { class: 'btn', href: '#a=' + a.id }, T.resume) : h('a', { class: 'btn ghost', href: '#r=' + a.id }, T.viewReport), del));
    return row;
  }
  // the open attempts, above the format cards: the three latest, the rest behind one button
  function openList(on) {
    document.getElementById('mx-open')?.remove();
    const box = document.getElementById('mx-formats');
    if (!on || !box || !LIVE.length) return;
    const ul = h('ul', { class: 'mx-list mx-atts' }, LIVE.slice(0, 3).map(attCard)), rest = LIVE.slice(3);
    const all = rest.length ? h('p', {}, h('button', { class: 'btn ghost', type: 'button', onclick: () => { ul.append(...rest.map(attCard)); all.remove(); } }, fmt(T.openMore, { n: rest.length }))) : '';
    box.before(h('section', { class: 'mx-intro', id: 'mx-open', 'aria-labelledby': 'mx-open-h' }, h('h2', { id: 'mx-open-h' }, T.openH), ul, all));
  }
  function dashboard(me) {
    const done = me.attempts.filter((a) => a.status === 'finished');   // the open ones are above the format cards
    const list = done.length ? h('ul', { class: 'mx-list mx-atts' }, done.map(attCard)) : LIVE.length ? '' : say(T.noAttempts);
    // A visitor's account lives only in this browser's cookie, so signing out is confirmed first.
    // Signed in to the site account: sign out of it too (the attempts stay in the account). Anonymous: this browser forgets them.
    const signOut = async () => {
      if (LINKED.length) await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => null);
      await api('POST', '/logout'); route();
    };
    const out = h('button', { class: 'linkbtn', type: 'button', onclick: () => (me.owner || LINKED.length ? signOut() : confirmBox(outP, T.signOutVisitor, T.confirmSignOut, signOut)) }, T.signOut);
    const outP = h('p', { class: 'mx-out' }, out);
    show(privacyLink(), ...(list ? [h('h2', {}, T.attemptsH), list] : []), ...(me.owner ? [campaignLinks()] : []), ...(me.owner || LINKED.length || me.attempts.length ? [outP] : []));   // a visitor without attempts has nothing to sign out of
  }

  // Private Custom preview (Che's Custom handoff, Anty's brief, 5 Dec 2026): presets, a domain grid with plain-language names
  // and the length; the server returns the focus's independent scenarios as a count only. The preset groups are a proposal
  // for Anty's review (the brief names the presets, not their domains).
  const CU_PRESETS = { all: null, people: ['PTM', 'LI', 'STM', 'CN'], strategy: ['SM', 'FCM', 'PVM', 'IE'], delivery: ['PRM', 'EDM', 'POM', 'QM', 'RIM'] };
  function customBox(cu) {
    const all = cu.domains.map((d) => d.id);
    const qParams = new URLSearchParams(location.search);
    const qDoms = (qParams.get('domains') || '').split(',').map((s) => s.trim()).filter((id) => all.includes(id));
    const qDiff = qParams.get('difficulty');
    const sel = new Set(qDoms.length ? qDoms : all);
    let plan = 'custom-30-v1', difficulty = ['balanced', 'warmup', 'challenge'].includes(qDiff) ? qDiff : 'balanced', supplyN = null, matchN = null, ask = 0;
    const DIFFS = L === 'uk'
      ? [['balanced', 'Збалансовано (L1–L5)'], ['warmup', 'Розминка (L1–L2)'], ['challenge', 'Виклик (L4–L5)']]
      : [['balanced', 'Balanced (L1–L5)'], ['warmup', 'Warm-up (L1–L2)'], ['challenge', 'Challenge (L4–L5)']];
    const diffLabel = L === 'uk' ? 'Складність' : 'Difficulty';
    const chip = (label, on, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick }, label);
    const chips = h('div', { class: 'chips mx-cu-row', role: 'group', 'aria-label': T.cuH });
    const grid = h('div', { class: 'chips mx-cu-row', role: 'group', 'aria-labelledby': 'mx-cu-dl' });
    const lens = h('div', { class: 'chips mx-cu-row', role: 'group', 'aria-labelledby': 'mx-cu-ll' });
    const diffs = h('div', { class: 'chips mx-cu-row', role: 'group', 'aria-labelledby': 'mx-cu-diffl' });
    const info = h('p', { class: 'note', 'aria-live': 'polite' });
    const go = h('button', { class: 'btn', type: 'button' }, T.cuStart);
    const picked = () => all.filter((x) => sel.has(x));
    const budget = () => (cu.plans.find((p) => p.version === plan) || {}).items;
    const tell = () => {
      const extraDiff = difficulty !== 'balanced' && matchN !== null
        ? (L === 'uk' ? ` (${matchN} на цьому рівні)` : ` (${matchN} at this level)`)
        : '';
      info.textContent = !sel.size ? T.cuNone : supplyN === 0 ? T.cuNoSupply : supplyN === null ? '' : fmt(T.cuSupply, { f: supplyN }) + extraDiff + (budget() && supplyN < budget() ? ' ' + T.cuSupplyShort : '');
      go.disabled = !sel.size || supplyN === 0;
    };
    const count = async () => {
      const n = ++ask; supplyN = null; matchN = null; tell();
      if (!sel.size) return;
      const r = await api('GET', `/custom/supply?domains=${picked().join(',')}&locale=${L}&difficulty=${difficulty}`);
      if (n === ask) {
        supplyN = r.status === 200 ? r.data.families : null;
        matchN = r.status === 200 && r.data.matching_families !== undefined ? r.data.matching_families : null;
        tell();
      }
    };
    const set = (ids) => { sel.clear(); ids.forEach((x) => sel.add(x)); draw(); count(); };
    const draw = () => {
      const same = (ids) => ids.length === sel.size && ids.every((x) => sel.has(x));
      chips.replaceChildren(...Object.entries(CU_PRESETS).map(([k, ids]) => chip(T.cuPresets[k], same(ids || all), () => set(ids || all))),
        chip(T.cuPresets.manual, false, () => { set([]); grid.querySelector('button')?.focus(); }));
      grid.replaceChildren(...cu.domains.map((d) => chip(d.name[L] || d.name.en, sel.has(d.id), () => { if (sel.has(d.id)) sel.delete(d.id); else sel.add(d.id); draw(); count(); })));
      lens.replaceChildren(...cu.plans.map((p) => chip(T.cuLengths[p.version] || p.version, p.version === plan, () => { plan = p.version; draw(); tell(); })));
      diffs.replaceChildren(...DIFFS.map(([k, label]) => chip(label, difficulty === k, () => { difficulty = k; draw(); count(); })));
    };
    go.addEventListener('click', async () => {
      go.disabled = true;
      const r = await newAttempt({ locale: L, plan, domains: picked(), difficulty });
      if (r.status !== 200) { go.disabled = false; if (r.status === 'held' || dailyLimit(r)) return; info.textContent = r.data.error === 'no_supply' ? T.cuNoSupply : T.error; return; }
      keepCode(r.data); location.hash = '#a=' + r.data.attempt_id;
    });
    draw(); count();
    const sec = h('section', { class: 'mx-std mx-cu', id: 'custom', 'aria-labelledby': 'mx-cu-h' }, h('div', { class: 'mx-line' }, h('h2', { id: 'mx-cu-h' }, T.cuH), h('p', { class: 'mx-fmt-tag is-on' }, T.cuTag)), say(T.cuText),
      chips, h('p', { class: 'mx-cu-label', id: 'mx-cu-dl' }, T.cuDomainsLabel), grid, h('p', { class: 'mx-cu-label', id: 'mx-cu-ll' }, T.cuLengthLabel), lens, h('p', { class: 'mx-cu-label', id: 'mx-cu-diffl' }, diffLabel), diffs, info, h('p', { class: 'mx-start' }, go));
    if (location.hash === '#custom' || qDoms.length) setTimeout(() => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    return sec;
  }
  // Single domain (owner, 22 Dec 2026; open to signed-in people since 24 Dec 2026, Anty handoff 140). One domain and a length; questions in the interface language. The report names what the answers showed.
  const SD = L === 'uk'
    ? { h: 'Один домен', text: 'Оберіть домен і рівень перевірки: що більше запитань, то більше різних ситуацій. Результат бачите лише ви, до загального профілю він не входить.', dom: 'Домен', len: 'Рівень перевірки', start: 'Почати', levels: { 10: 'Швидкий · 10 запитань', 30: 'Середній · 30 запитань', 60: 'Глибокий · 60 запитань' }, shown: 'Навички, які ви показали', none: 'Дайте відповідь ще на кілька питань, і тут зʼявляться ваші спостереження.', grow: 'Показати зони для росту?', more: 'Відповісти на інші питання', toProfile: 'Перейти в мій профіль', finds: 'Знахідки', found: 'Нова знахідка: {s}.', foundMore: 'Знову показали: {s}.', foundMany: 'Нові знахідки: {s}.', q: 'Питання {n}', times: 'у {n} різних ситуаціях',
        did: ['Ви розібрали {n} робочу ситуацію', 'Ви розібрали {n} робочі ситуації', 'Ви розібрали {n} робочих ситуацій'], showed: [' і показали {n} навичку.', ' і показали {n} навички.', ' і показали {n} навичок.'],
        best: 'Найвиразніше: «{s}». Цю навичку ви показали {t}.', how: 'Під кожною навичкою написано, у якій ситуації ви її показали.', growLead: 'Ці навички теж були у ваших ситуаціях, і їх варто розвивати. Під кожною написано, де вона була потрібна.', ex: 'У цьому домені більше немає інших питань для цієї сесії.' }
    : { h: 'Single domain', text: 'Choose a domain and a level: more questions mean more different situations. Only you see the result, and it stays separate from your overall profile.', dom: 'Domain', len: 'Level', start: 'Start', levels: { 10: 'Quick · 10 questions', 30: 'Medium · 30 questions', 60: 'Deep · 60 questions' }, shown: 'Skills you showed', none: 'Answer a few more questions and your observations will appear here.', grow: 'Show areas to grow?', more: 'Answer more questions', toProfile: 'Go to my profile', finds: 'Finds', found: 'New find: {s}.', foundMore: 'Shown again: {s}.', foundMany: 'New finds: {s}.', q: 'Question {n}', times: 'in {n} different situations',
        did: ['You worked through {n} situation', 'You worked through {n} situations'], showed: [' and showed {n} skill.', ' and showed {n} skills.'],
        best: 'Clearest of all: “{s}”. You showed it {t}.', how: 'Under each skill is the situation where you showed it.', growLead: 'These skills were part of your situations too and are worth developing. Under each one is where it was needed.', ex: 'This domain has no other questions left for this session.' };
  const isSingle = (plan) => /^single-/.test(plan || '');
  function singleBox(sd) {
    const plans = sd.plans.filter((p) => SD.levels[p.items]).sort((a, b) => a.items - b.items);
    let dom = sd.domains[0].id, plan = (plans.find((p) => p.items === 30) || plans[0]).version;
    const chip = (label, on, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick }, label);
    const doms = h('div', { class: 'chips mx-cu-row', role: 'group', 'aria-label': SD.dom }), lens = h('div', { class: 'chips mx-cu-row', role: 'group', 'aria-label': SD.len });
    const draw = () => {
      doms.replaceChildren(...sd.domains.map((d) => chip(d.name[L] || d.name.en, d.id === dom, () => { dom = d.id; draw(); })));
      lens.replaceChildren(...plans.map((p) => chip(SD.levels[p.items], p.version === plan, () => { plan = p.version; draw(); })));
    };
    const note = h('p', { class: 'note', 'aria-live': 'polite' });
    const go = h('button', { class: 'btn', type: 'button', onclick: async () => {
      go.disabled = true;
      const r = await newAttempt({ locale: L, plan, domains: [dom] });
      if (r.status !== 200) { go.disabled = false; if (r.status !== 'held' && !dailyLimit(r)) note.textContent = T.error; return; }
      keepCode(r.data); location.hash = '#a=' + r.data.attempt_id;
    } }, SD.start);
    draw();
    return h('section', { class: 'mx-std mx-cu', id: 'single', 'aria-labelledby': 'mx-sd-h' }, h('div', { class: 'mx-line' }, h('h2', { id: 'mx-sd-h' }, SD.h), h('p', { class: 'mx-fmt-tag is-on' }, T.fmtOn)), say(SD.text),
      h('p', { class: 'mx-cu-label' }, SD.dom), doms, h('p', { class: 'mx-cu-label' }, SD.len), lens, note, h('p', { class: 'mx-start' }, go));
  }
  // a question text with paragraphs, a numbered list, a small table or one emphasised word
  function richStem(text) {
    const words = (t) => t.split(/\*\*(.+?)\*\*/).map((x, i) => (i % 2 ? h('strong', { class: 'mx-stem-em' }, x) : x));
    return String(text).split(/\n{2,}/).map((b) => {
      const lines = b.split('\n');
      if (lines.every((l) => /^\|.*\|$/.test(l)) && lines.length > 2) {
        const cells = (l) => l.slice(1, -1).split('|').map((c) => c.trim());
        const [head, , ...rows] = lines.map(cells);
        return h('span', { class: 'mx-stem-table' }, h('table', {}, h('thead', {}, h('tr', {}, head.map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', {}, rows.map((row) => h('tr', {}, row.map((c, i) => (i ? h('td', {}, c) : h('th', { scope: 'row' }, c))))))));
      }
      return h('span', { class: 'mx-stem-p' }, lines.flatMap((l, i) => [...(i ? [h('br')] : []), ...words(l)]));
    });
  }
  // the right word form for a number (1 навичка, 2 навички, 5 навичок)
  const countForm = (n, forms) => fmt(forms[L === 'uk' ? { one: 0, few: 1 }[new Intl.PluralRules('uk').select(n)] ?? 2 : n === 1 ? 0 : 1], { n });
  // The report of one domain (owner, 25 Dec 2026): a summary in words, then every shown skill with the situation behind it
  function singleReport(id, d) {
    title.textContent = `${SD.h}: ${d.scope.domains[0].name}`;
    const x = d.single, best = x.shown.find((s) => s.repeated);
    const times = (s) => fmt(SD.times, { n: (s.from || []).length });
    const list = (items, lit) => h('ul', { class: 'mx-sd-list' + (lit ? ' is-lit' : '') }, items.map((s) => h('li', {},
      h('p', { class: 'mx-sd-skill' }, h('strong', {}, s.statement), lit && s.repeated ? h('span', { class: 'mx-sd-times' }, times(s)) : ''),
      ...(s.from || []).map((f) => h('p', { class: 'mx-sd-from' }, h('span', { class: 'mx-sd-q' }, fmt(SD.q, { n: f.seq })), f.text)))));
    const more = d.continuable ? h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
      more.disabled = true;
      const r = await api('POST', `/attempts/${id}/reopen`, {});
      if (r.status !== 200) { more.replaceWith(say(SD.ex)); return; }
      location.hash = '#a=' + id;
    } }, SD.more) : '';
    show(x.shown.length ? h('p', { class: 'mx-sd-sum' }, countForm(x.answered, SD.did) + countForm(x.shown.length, SD.showed) + ' ' + (best ? fmt(SD.best, { s: best.statement, t: times(best) }) : SD.how)) : say(SD.none),
      ...(x.shown.length ? [h('h2', {}, SD.shown), list(x.shown, true)] : []),
      x.explore.length ? h('details', { class: 'mx-growth-drawer' }, h('summary', { class: 'btn ghost' }, SD.grow), h('div', { class: 'mx-growth-body' }, say(SD.growLead), list(x.explore))) : '',
      h('p', { class: 'mx-actions' }, h('a', { class: 'btn', href: L === 'uk' ? '/uk/account/' : '/account/' }, SD.toProfile), more));
  }
  // Finds during the test: one light per skill shown so far, the same skills as in the report. No total and nothing about
  // weaker answers. A new find is named once, on the question after it was scored (a written answer takes a few seconds).
  let lastFinds = null;
  function findsLine(p) {
    const now = p.finds || [], prev = lastFinds && lastFinds.id === A.id ? lastFinds.by : null;
    const by = new Map(now.map((f) => [f.statement, f.seq.length]));
    const fresh = prev ? now.filter((f) => !prev.has(f.statement)) : [], again = prev ? now.filter((f) => prev.has(f.statement) && f.seq.length > prev.get(f.statement)) : [];
    lastFinds = { id: A.id, by };
    if (!now.length) return '';
    const names = (items) => items.map((f) => f.statement).join('; ');
    const text = fresh.length ? fmt(fresh.length > 1 ? SD.foundMany : SD.found, { s: names(fresh) }) : again.length ? fmt(SD.foundMore, { s: names(again) }) : '';
    const hit = new Set([...fresh, ...again]);
    return h('div', { class: 'mx-finds' }, h('p', { class: 'mx-finds-row' }, h('span', { class: 'mx-finds-n' }, `${SD.finds}: ${now.length}`),
      h('span', { class: 'mx-finds-dots', 'aria-hidden': 'true' }, now.map((f) => h('i', { class: (f.repeated ? 'is-twice' : '') + (hit.has(f) ? ' is-new' : '') })))),
      text ? h('p', { class: 'mx-finds-new', role: 'status' }, text) : '');
  }
  // the selected scope in words (never framework ids): one domain by name, otherwise "k of 18 domains"
  const scopeLine = (sc) => (sc.k === 1 ? fmt(T.cuScopeOne, { d: sc.domains[0].name }) : fmt(T.cuScope, { k: sc.k, t: sc.total }));

  // M7.2: owner only. Ready campaign links to the start page, copied with one click (no hand-made UTMs). English: owner tool.
  function campaignLinks() {
    const base = `${location.origin}${location.pathname}`, S = T.shareLinks || { h: 'Share links (owner)', copy: 'Copy', copied: 'Copied', items: ['LinkedIn post', 'Telegram channel', 'Direct message'] };
    const links = [['linkedin', 'post'], ['telegram', 'channel'], ['peer_dm', 'dm']];
    const box = h('details', { class: 'mx-share' }, h('summary', {}, S.h));
    const rows = h('div', { class: 'mx-share-rows' });
    links.forEach(([source, medium], i) => {
      const url = `${base}?utm_source=${source}&utm_medium=${medium}&utm_campaign=m8_launch`;
      const b = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(url); b.textContent = S.copied; } catch (e) { field.select(); }
        setTimeout(() => { b.textContent = S.copy; }, 2000);
      } }, S.copy);
      const field = h('input', { type: 'text', readonly: true, value: url, 'aria-label': S.items[i], onfocus: (e) => e.target.select() });
      rows.append(h('div', { class: 'mx-share-row' }, h('span', { class: 'mx-share-label' }, S.items[i]), field, b));
    });
    box.append(rows);
    return box;
  }

  function confirmBox(anchor, text, yes, action) {
    const box = h('div', { class: 'mx-confirm', role: 'group' }, h('p', {}, text),
      h('button', { class: 'btn', type: 'button', onclick: action }, yes), ' ',
      h('button', { class: 'btn ghost', type: 'button', onclick: () => box.remove() }, T.cancel));
    anchor.after(box);
    box.querySelector('button').focus();
  }



  // ---------------------------------------------------------------- attempt: one question at a time
  let A = null;   // { id, revision, status }
  async function attempt(id) {
    const s = await api('GET', `/attempts/${id}`);
    if (s.status === 404) { location.hash = ''; return; }
    if (s.status !== 200) return show(say(T.error, 'note mx-err'));
    const pr = s.data.progress || {};
    if (s.data.status === 'active' && !pr.answered && !pr.skipped) watchEmpty(id, s.data.mode === 'express10' ? 'express10' : pr.plan_version || '');
    if (s.data.mode === 'express10') return x10Attempt(id, s.data);
    A = { id, revision: s.data.revision, status: s.data.status, scope: s.data.scope || null, single: isSingle(s.data.progress?.plan_version) };
    if (/^standard-/.test(s.data.progress?.plan_version || '')) title.textContent = T.standardTitle || T.expressTitle;   // S1
    if (/^deep-/.test(s.data.progress?.plan_version || '')) title.textContent = T.deepTitle || T.expressTitle;
    if (A.scope) title.textContent = A.single ? SD.h : T.cuTitle;   // Custom: the scope line stays above every question
    if (/^express-/.test(s.data.progress?.plan_version || '')) title.textContent = T.optimalTitle || T.expressTitle;   // the former Express (owner, 20 Dec 2026)
    if (s.data.status === 'finished') { location.hash = '#r=' + id; return; }
    let current = s.data.current;
    if (s.data.locale !== L) {   // the attempt was last used in the other language: follow this page
      const l = await api('POST', `/attempts/${id}/locale`, { locale: L });
      if (l.status === 200) { A.revision = l.data.revision; current = l.data.current; } else current = null;
      if (s.data.icebreaker && l.status === 200) s.data.icebreaker = (await api('GET', `/attempts/${id}`)).data?.icebreaker || null;   // its text in this language
    }
    if (s.data.status === 'paused') return pausedView(s.data.progress);
    if (current && s.data.locale === L) return question(current, s.data.progress);
    if (s.data.icebreaker && !current) return icebreaker(s.data.icebreaker, s.data.progress);
    return nextQuestion(s.data.progress);
  }

  // Icebreaker trial (owner, 11 Dec 2026): one light, optional question before the first real one, on every plan. Never
  // scored; one tap (or Skip) moves straight on, and the first question is issued only then, so its timing is untouched.
  function icebreaker(ib, prog) {
    const uk = L === 'uk';
    let busy = false;
    const go = async (payload) => {
      if (busy) return;
      busy = true;
      box.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      await api('POST', `/attempts/${A.id}/icebreaker`, payload);   // a failure only loses the trial answer: go on anyway
      nextQuestion(prog);
    };
    const box = h('div', { class: 'mx-q mx-ib' },
      h('p', { class: 'mx-ib-tag' }, uk ? 'Розминка · не впливає на результат' : 'Warm-up · does not affect your result'),
      h('h3', { id: 'mx-stem', tabindex: '-1' }, ib.stem),
      h('div', { class: 'mx-opts mx-ib-opts' }, ib.options.map((o) => h('button', { type: 'button', class: 'mx-opt mx-ib-opt', onclick: () => go({ option: o.id }) }, o.label))),
      h('p', { class: 'mx-ib-skip' }, h('button', { type: 'button', class: 'linkbtn', onclick: () => go({ skip: true }) }, uk ? 'Пропустити' : 'Skip')));
    show(A.scope ? say(scopeLine(A.scope), 'note mx-cu-scope') : '', box);
    box.querySelector('#mx-stem')?.focus({ preventScroll: true });
  }

  async function nextQuestion(prog) {
    const n = await api('POST', `/attempts/${A.id}/next`, { revision: A.revision });
    if (n.status === 409) { root.prepend(say(T.stale)); return attempt(A.id); }
    if (n.status !== 200) return show(say(T.error, 'note mx-err'));
    A.revision = n.data.revision;
    domainNow = n.data.domain_now ?? -1;   // M6.0b: the answer's progress was computed before this question existed
    if (n.data.done) { planReached(n.data.progress || prog, n.data.reason); return debugLoad(); }
    const p = n.data.progress || prog || (await api('GET', `/attempts/${A.id}`)).data.progress;   // progress comes with the question
    question(n.data.current, p);
  }

  // M6.0b (owner, 1 Dec 2026): a live DNA scan that rewards every answer. The 18 domain nodes sit in a per-attempt shuffled
  // order; each answer lights, strengthens or adds an aura to one or more nodes (a strong answer glows amber, a second
  // independent one turns the node into a gold star), and when nothing visibly changed the whole chain ripples. The
  // bar, the status pill and the praise line follow the evidence (dna_status from the Worker; no ids, keys or scores).
  // Detailed feedback on answers comes only after the finish, in the report.
  let lastDna = null, lastDnaAttempt = null, domainNow = -1, geneHit = null;
  function shuffled(n, id) {   // stable per attempt
    let x = parseInt(String(id || '0').slice(0, 8), 16) || 1; const order = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { x = (x * 1103515245 + 12345) >>> 0; const j = x % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    return order;
  }
  // M6.5b: a small DNA helix instead of the ★ / ✦ marks in the scan pill and the praise callout
  const HELIX = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 1.5c0 4.5 6 3.5 6 6.5s-6 2-6 6.5"/><path d="M11 1.5c0 4.5-6 3.5-6 6.5s6 2 6 6.5"/><path d="M6.2 4.2h3.6M6.2 11.8h3.6"/></svg>';
  const helix = () => { const e = document.createElement('span'); e.className = 'mx-hx'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = HELIX; return e; };
  const pillLabel = (text) => { const m = String(text).match(/^[✦★]\s*(.*)$/); return m ? [helix(), m[1]] : [text]; };
  // praise levels (owner, 25 Dec 2026): the Worker sends a level 0-9 from the share of strong answers; it never falls in a round
  const ladderOf = (d) => Math.max(0, Math.min(9, Number(d && d.ladder) || 0));
  const LADDER_STAGE = ['coral', 'teal', 'teal', 'amber', 'amber', 'green', 'gold', 'gold', 'cosmic', 'cosmic'];
  const stageOf = (d) => (d.tier === 'rare_zero' ? 'violet' : LADDER_STAGE[ladderOf(d)]);
  const isCalm = (p) => !!(p && p.dna && p.answered && p.dna.latest_strong === false);
  function progressBox(p, seq) {
    const n = seq || p.shown, of = Math.max(p.plan || 1, n), pc = Math.min(100, Math.round((n / of) * 100));
    const d = p.dna, sc = A && A.scope;
    // Custom: the strip and the count cover the selected domains only (a narrow focus never looks like an unfinished full scan)
    const ex = sc ? sc.domains.map((x) => (p.explored || [])[x.idx] || 0) : p.explored || [];
    const nowAt = sc ? sc.domains.findIndex((x) => x.idx === p.domain_now) : p.domain_now;
    // gold only right after a strong answer (owner, 25 Dec 2026); after any other answer the colours rest
    const calm = isCalm(p), stage = calm ? 'calm' : d ? stageOf(d) : pc >= 75 ? 'gold' : pc >= 50 ? 'green' : pc >= 25 ? 'amber' : 'coral';
    const pillText = !d ? fmt(T.scanPill, { x: ex.filter(Boolean).length, t: ex.length || 18 }) : d.tier === 'rare_zero' ? T.dnaRare : T.dnaLadder[ladderOf(d)];
    const stageCls = stage === 'cosmic' ? 'cosmic is-cosmic' : stage;
    const pill = A && A.id && n < of && !sc ? h('button', { class: 'mx-scan-pill ' + stageCls, type: 'button', 'aria-expanded': 'false', onclick: () => scanHint(pill, p) }, ...pillLabel(pillText))
      : h('span', { class: 'mx-scan-pill ' + stageCls }, ...pillLabel(pillText));
    const sprintPill = d && d.sprint
      ? h('span', { class: 'mx-sprint-pill' }, L === 'uk' ? `Спринт ${d.sprint.current}/${d.sprint.total}` : `Sprint ${d.sprint.current}/${d.sprint.total}`)
      : '';
    let strip = '';
    if (d && d.nodes) {
      const same = lastDnaAttempt === A.id && lastDna && lastDna.nodes.length === d.nodes.length ? lastDna : null;
      const order = d.nodes.length > 1 ? shuffled(d.nodes.length, A.id) : [0];
      const STRONG_ST = new Set(['strong', 'confirmed', 'mastered', 'apex']);
      const CALM_ST = new Set(['skipped', 'unsure', 'probed', 'partial', 'mixed']);
      const nodeAnim = (i) => {
        if (!same) return '';
        const prev = same.nodes[i], cur = d.nodes[i];
        if (!prev) return '';
        if (prev.state !== cur.state) {
          if (CALM_ST.has(prev.state) && STRONG_ST.has(cur.state)) return ' rebound';
          if (STRONG_ST.has(cur.state)) return ' pop';
          return ' calm-shift';
        }
        return prev.aura !== cur.aura ? ' pop' : '';
      };
      const changed = new Set(d.nodes.map((x, i) => (same && (same.nodes[i].state !== x.state || same.nodes[i].aura !== x.aura) ? i : -1)).filter((i) => i >= 0));
      // M6.5 #9: a node that just turned strong/confirmed/mastered/apex names its gene in the praise line under the bar
      const lit = same ? d.nodes.findIndex((x, i) => x.title && x.state !== same.nodes[i].state && STRONG_ST.has(x.state)) : -1;
      geneHit = lit >= 0 ? { title: d.nodes[lit].title, confirmed: d.nodes[lit].state === 'confirmed' || d.nodes[lit].state === 'mastered' || d.nodes[lit].state === 'apex' } : null;
      const now = sc && d.nodes.length === sc.domains.length ? nowAt : (p.domain_now >= 0 ? p.domain_now : domainNow);
      // nothing visibly changed after an answer (a follow-up, a skip), or now and then anyway: the whole chain ripples
      const ripple = same && (p.answered || 0) > (same.answered || 0) && (!changed.size || ((parseInt(String(A.id).slice(-4), 16) + (p.answered || 0)) % 4 === 0));
      const symOf = (st) => (st === 'apex' ? '✦' : st === 'mastered' ? '★★' : st === 'confirmed' ? '★' : st === 'mixed' ? '~' : st === 'unsure' ? '?' : st === 'skipped' ? '›' : '');
      const cells = order.map((i) => {
        const x = d.nodes[i];
        const cls = `mx-node ${x.state}${x.aura ? ' aura' + x.aura : ''}${x.hard ? ' has-hard' : ''}${x.written ? ' has-written' : ''}${calm && sc ? ' is-calm' : ''}${nodeAnim(i)}${i === now ? ' now' : ''}`;
        return h('span', { class: cls }, symOf(x.state));
      });
      strip = h('div', { class: 'mx-strip' + (ripple ? ' ripple' : ''), role: 'img', 'aria-label': pillText }, cells);
      lastDna = { nodes: d.nodes, answered: p.answered || 0 }; lastDnaAttempt = A.id;
    } else if (ex.length) {
      strip = h('div', { class: 'mx-strip' }, ex.map((v, i) => h('span', { class: 'mx-node' + (v ? ' scanned' : '') + (i === nowAt ? ' now' : '') })));
    }
    const barNotches = [];
    if (d && d.sprint && d.sprint.total > 1) {
      for (let s = 1; s < d.sprint.total; s++) {
        const leftPct = Math.min(98, Math.round(((s * d.sprint.size) / of) * 1000) / 10);
        barNotches.push(h('i', { class: 'mx-bar-notch', style: `left:${leftPct}%`, 'aria-hidden': 'true' }));
      }
    }
    const barCls = `mx-bar ${stage}${!calm && d && d.streak >= 3 ? ' is-streak' : ''}`;
    return h('div', { class: 'mx-progress' },
      h('p', { class: 'mx-qof' }, fmt(T.qOf, { n, p: p.plan }), ...(A && A.single ? [] : [' ', pill, ' ', sprintPill])),
      A && A.single ? '' : strip,
      h('div', { class: barCls, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(of), 'aria-valuenow': String(n), 'aria-label': fmt(T.qOf, { n, p: p.plan }) },
        h('span', { style: `width:${pc}%` }),
        ...barNotches),
      A && A.single ? findsLine(p) : '');
  }
  // the pill's choice: keep scanning first; "generate as is" is never the headline while no strong signal exists
  function scanHint(pill, p) {
    const next = pill.parentNode.nextElementSibling;
    if (next && next.classList.contains('mx-hint')) { next.remove(); pill.setAttribute('aria-expanded', 'false'); return; }
    const d = p.dna, close = () => { box.remove(); pill.setAttribute('aria-expanded', 'false'); };
    const has = d ? d.card_possible : p.scored >= Math.ceil((p.plan || 24) / 2);
    const text = d ? (d.strong_count ? fmt(T.dnaHintSome, { strong: d.strong_count }) : has ? T.scanHintSure : T.dnaHintNone) : T.scanHintEarly;
    const box = h('div', { class: 'mx-hint mx-confirm', role: 'group' }, say(fmt(text, { n: Math.ceil((p.plan || 24) / 2) })),
      // M6.2 (owner review): keep scanning is the only button; leaving is a quiet link
      h('p', { class: 'mx-start' },
        h('button', { class: 'btn', type: 'button', onclick: close }, T.keepScanning),
        has ? '' : h('button', { class: 'btn ghost', type: 'button', onclick: pause }, T.pauseLater)),
      h('p', {}, h('button', { class: 'linkbtn mx-quiet', type: 'button', onclick: finish }, has ? T.generateNow : T.finishAnyway)));
    pill.parentNode.after(box); pill.setAttribute('aria-expanded', 'true');
    box.querySelector('button').focus();
  }
  // praise after every answer: the ladder follows the evidence (Anty's M6.0 bank); with no strong signal yet it thanks
  // the effort; lines rotate per attempt so they do not repeat in a row
  function thanks(p) {
    const d = p && p.dna, a = (p && p.answered) || 0;
    const calm = isCalm(p), stage = calm ? 'calm' : d ? stageOf(d) : 'coral';
    // M6.4 + Event-driven praise: celebrate concrete wins (sprint checkpoints, Hard L4-L5 conquered, streaks, written bonus, gene confirmed)
    const callout = (text, extraCls = '') => h('div', { class: `mx-thanks ${stage}${extraCls ? ' ' + extraCls : ''}`, role: 'status' }, h('span', { class: 'mx-spark' }, helix()), h('span', {}, text));
    if (d && d.event) {
      const ev = d.event;
      if (ev.type === 'unsure_noted') {
        const msg = L === 'uk'
          ? `Позначено як «Не впевнений» — чесне калібрування робить вашу карту ДНК точнішою.`
          : `Marked as uncertain — honest calibration makes your Managerial DNA map more accurate.`;
        return callout(msg, 'is-event-calm');
      }
      if (ev.type === 'skipped_noted') {
        const msg = L === 'uk'
          ? `Сценарій пропущено — рухаємося далі до наступної сильної сторони.`
          : `Scenario skipped — moving forward to map your next strength.`;
        return callout(msg, 'is-event-calm');
      }
      if (ev.type === 'sprint_complete') {
        const msg = L === 'uk'
          ? `Спринт ${ev.n} завершено. Можете зробити паузу або перейти до наступного.`
          : `Sprint ${ev.n} complete. Take a pause or move on to the next one.`;
        return callout(msg, 'gene is-event-sprint');
      }
      if (ev.type === 'halfway') {
        const msg = L === 'uk'
          ? `Половину пройдено. Карта вашої ДНК стає точнішою.`
          : `You are halfway. Your Managerial DNA map is getting more precise.`;
        return callout(msg, 'gene is-event-sprint');
      }
      if (ev.type === 'final_sprint') {
        const msg = L === 'uk'
          ? `Фінішна пряма: залишилось питань: ${ev.left}.`
          : `Final stretch: ${ev.left} questions left.`;
        return callout(msg, 'gene is-event-cosmic');
      }
      if (ev.type === 'hard_conquered') {
        const msg = L === 'uk'
          ? `Сильне рішення у складному сценарії.`
          : `A strong decision in a hard scenario.`;
        return callout(msg, 'gene is-event-hard');
      }
      if (ev.type === 'streak_5') {
        const msg = L === 'uk'
          ? `${ev.n} сильних рішень поспіль. Гарна стабільність.`
          : `${ev.n} strong decisions in a row. Good consistency.`;
        return callout(msg, 'gene is-event-streak');
      }
      if (ev.type === 'streak_3') {
        const msg = L === 'uk'
          ? `3 сильні рішення поспіль. Так тримати.`
          : `3 strong decisions in a row. Keep it up.`;
        return callout(msg, 'gene is-event-streak');
      }
      if (ev.type === 'written_bonus') {
        const msg = L === 'uk'
          ? `Дякуємо за письмове пояснення: воно робить звіт точнішим.`
          : `Thank you for the written answer: it makes your report more precise.`;
        return callout(msg, 'gene is-event-hard');
      }
      if (ev.type === 'first_spark') {
        const msg = L === 'uk'
          ? `Перша сильна відповідь. Гарний початок.`
          : `Your first strong answer. A good start.`;
        return callout(msg, 'gene');
      }
    }
    if (geneHit) { const g = geneHit; geneHit = null; return callout(fmt(g.confirmed ? T.geneConfirmed : T.geneActivated, { gene: ukT(g.title.uk, g.title.en) }), 'gene'); }
    // praise only a strong answer (owner, 25 Dec 2026); before the first answer the start line, after it "good start", then thanks
    const P = T.dnaPraise, rare = d && d.tier === 'rare_zero';
    if (!rare && a === 0) return callout(P.start[0]);
    const strong = !!(d && d.latest_strong);
    if (!rare && !strong && a === 1) return callout(P.start[1]);
    const bank = rare ? P.rare : strong ? P.strong : P.mid;
    return callout(bank[(parseInt(String(A.id).slice(0, 6), 16) + a) % bank.length]);
  }

  // Feedback on the open question (owner, 22 Dec 2026): one quiet line beside the answer hint. ⚑ turns into "what" (question
  // or answer n), then into "why"; only the second tap sends. ✕ at any step sends nothing. It never touches the answer or score.
  // options(): the options in the order the person sees them now (a ranking can be reordered)
  function feedbackBox(attemptId, ref, options) {
    const F = T.fb;
    if (!F) return '';
    let busy = false;
    const box = h('div', { class: 'mx-fb' });
    const btn = (label, onclick, attrs = {}) => h('button', { type: 'button', class: 'mx-fb-b', onclick, ...attrs }, label);
    const x = () => btn('✕', () => idle(true), { class: 'mx-fb-b mx-fb-x', 'aria-label': F.close, title: F.close });
    const put = (step, focus, ...nodes) => { box.dataset.step = step; box.replaceChildren(...nodes); if (focus) box.querySelector('button')?.focus({ preventScroll: true }); };
    const group = (label, ...nodes) => h('div', { class: 'mx-fb-row', role: 'group', 'aria-label': label }, ...nodes);
    const idle = (focus) => {
      const tip = F.reward ? h('span', { class: 'mx-fb-tip', id: 'mx-fb-tip', role: 'note' }, '🎁 ' + F.reward) : '';
      const info = F.reward ? h('button', { type: 'button', class: 'mx-fb-i', 'aria-label': F.rewardLabel, 'aria-expanded': 'false', 'aria-controls': 'mx-fb-tip', onclick: () => {
        info.setAttribute('aria-expanded', String(tip.classList.toggle('is-on')));
      }, onblur: () => { tip.classList.remove('is-on'); info.setAttribute('aria-expanded', 'false'); }, onkeydown: (e) => { if (e.key === 'Escape') info.blur(); } }, 'i') : '';
      put('idle', focus, h('button', { type: 'button', class: 'mx-fb-open', 'aria-label': F.open, onclick: () => (options().length ? what() : why('stem')) },
        h('span', { 'aria-hidden': 'true' }, '⚑ '), h('span', { class: 'mx-fb-long' }, F.open), h('span', { class: 'mx-fb-short' }, F.openShort)), info, tip);
    };
    const what = () => put('what', true, group(F.open, btn(F.stem, () => why('stem')),
      ...options().map((o, i) => btn([h('span', { class: i ? 'mx-fb-w' : '' }, F.option + ' '), String(i + 1)], () => why(options()[i].id), { 'aria-label': `${F.option} ${i + 1}`, title: o.label })), x()));
    const why = (target) => put('why', true, group(F.open, ...Object.entries(F.reasons).map(([reason, label]) => btn(label, () => send(target, reason))), x()));
    const send = async (target, reason) => {
      if (busy) return;
      busy = true;
      const r = await api('POST', `/attempts/${attemptId}/feedback`, { ...ref, target, reason });
      busy = false;
      if (r.status !== 200) { box.querySelector('.mx-err')?.remove(); return box.append(h('span', { class: 'mx-err', role: 'alert' }, F.error)); }
      put('done', false, h('span', { class: 'mx-fb-done', role: 'status' }, F.thanks));
      setTimeout(() => { if (box.dataset.step === 'done') idle(false); }, 3000);
    };
    idle(false);
    return box;
  }

  function question(q, prog, dbg) {
    cur = { attempt: A.id, display_id: q.display_id };
    const sel = q.selection;
    const multi = q.format === 'multiple_choice';
    const rank = q.format === 'ranking';
    const openOnly = q.format === 'open_only';   // private Standard path: the text box is the answer
    let order = q.options.map((o) => o.id);
    const hint = openOnly ? T.writeOwn : rank ? fmt(T.rankHint, { n: sel.min }) : multi ? (sel.min === sel.max ? fmt(T.chooseN, { n: sel.min }) : fmt(T.chooseRange, { min: sel.min, max: sel.max })) : T.chooseOne;
    const legend = h('legend', { id: 'mx-stem', tabindex: '-1', lang: langOf(q.content_locale) }, A && A.single ? richStem(q.stem) : q.stem);
    let choices;
    if (rank) {
      const list = h('ol', { class: 'mx-rank', 'aria-describedby': 'mx-hint' });
      let draw = () => {
        list.replaceChildren(...order.map((id, i) => {
          const o = q.options.find((x) => x.id === id);
          const move = (d) => () => { const j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; draw(); list.querySelectorAll('li')[j].querySelector(d < 0 ? '.up' : '.down')?.focus(); };
          return h('li', { class: i < sel.min ? 'in' : 'out' }, h('span', { class: 'mx-rtext' }, o.label),
            h('span', { class: 'mx-rbtns' },
              h('button', { type: 'button', class: 'linkbtn up', 'aria-label': `${T.up}: ${o.label}`, disabled: i === 0, onclick: move(-1) }, '↑'),
              h('button', { type: 'button', class: 'linkbtn down', 'aria-label': `${T.down}: ${o.label}`, disabled: i === order.length - 1, onclick: move(1) }, '↓')));
        }));
      };
      draw();
      const drawn = draw;
      draw = () => { drawn(); debugSelect(order.slice(0, sel.min)); };   // owner debug panel
      choices = list;
    } else {
      choices = h('div', { class: 'mx-opts' }, q.options.map((o, i) => {
        const id = 'mx-o' + i;
        const input = h('input', { type: multi ? 'checkbox' : 'radio', name: 'opt', id, value: o.id });
        if (multi) input.addEventListener('change', () => {
          const on = [...choices.querySelectorAll('input:checked')];
          choices.querySelectorAll('input:not(:checked)').forEach((x) => { x.disabled = on.length >= sel.max; });
        });
        return h('label', { class: 'mx-opt', for: id }, input, h('span', {}, o.label));
      }));
    }
    if (!rank) choices.addEventListener('change', () => debugSelect([...choices.querySelectorAll('input:checked')].map((x) => x.value)));   // owner debug panel
    const unsure = h('input', { type: 'checkbox', id: 'mx-unsure', name: 'unsure' });
    const msg = h('p', { class: 'mx-err', role: 'alert', hidden: true });
    // optional written answer (releases that accept it; never on ranking): explain the choice or answer in your own words
    // written_locale (Worker): the language written answers are scored in; 'uk' only after Che's confirmed parity run
    const native = q.written_locale && q.written_locale !== 'en' && q.written_locale === L;
    const own = q.written ? h('textarea', { id: 'mx-own', name: 'own', rows: 3, maxlength: 2000, lang: native ? L : 'en', 'aria-describedby': 'mx-own-hint' }) : null;
    const wHint = native ? T.writtenHintNative : T.writtenHint, wOpen = native ? T.writtenLabelOpenNative : T.writtenLabelOpen;
    // M5.7: the optional text box is folded behind one line, so the question and Answer fit on the screen
    // M6.2: a visible one-line box that grows as the person types, where written answers are accepted in this language
    // (English for now: Ukrainian written scoring waits for Che's EN/UK parity check, so Ukrainian keeps the folded form)
    if (own && !openOnly && (L === 'en' || native)) {
      own.setAttribute('rows', '1'); own.setAttribute('placeholder', T.ownPlaceholder); own.setAttribute('aria-label', T.writtenLabel);
      own.addEventListener('input', () => { own.style.height = 'auto'; own.style.height = Math.min(own.scrollHeight, 240) + 'px'; });
    }
    const ownBox = !own ? '' : openOnly
      ? h('div', { class: 'mx-own' }, h('label', { for: 'mx-own' }, wOpen), own, h('p', { class: 'note', id: 'mx-own-hint' }, wHint))
      // the privacy note (sent to Gemini, no real names) appears as soon as the person starts on the box
      : L === 'en' || native ? (() => { const note = h('p', { class: 'note', id: 'mx-own-hint', hidden: '' }, wHint);
          own.addEventListener('focus', () => { note.hidden = false; }); return h('div', { class: 'mx-own mx-own-inline' }, own, note); })()
      : h('details', { class: 'mx-own' }, h('summary', {}, T.addOwn), h('label', { for: 'mx-own' }, T.writtenLabel), own, h('p', { class: 'note', id: 'mx-own-hint' }, T.writtenHint));
    const send = async (skip) => {
      let selected = [];
      const text = !skip && own ? own.value.trim() : '';
      if (!skip) {
        selected = rank ? order.slice(0, sel.min) : [...choices.querySelectorAll('input:checked')].map((x) => x.value);
        const ok = selected.length === 0 ? unsure.checked || !!text : selected.length >= sel.min && selected.length <= sel.max;
        if (!ok) { msg.textContent = T.needSelection; msg.hidden = false; return; }
        msg.hidden = true;
      }
      form.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      if (!skip) { const sb = form.querySelector('button[type=submit]'); sb.classList.add('busy'); sb.setAttribute('aria-busy', 'true'); }   // M6.5: at once
      if (text) { msg.textContent = T.writtenScoring; msg.hidden = false; }
      const body = { display_id: q.display_id, revision: A.revision, idem_key: key(), selected_ids: skip ? [] : selected, uncertain: !skip && unsure.checked, skip, ...(text ? { own_text: text } : {}) };
      let r = await api('POST', `/attempts/${A.id}/answer`, body);
      if (r.status === 0) r = await api('POST', `/attempts/${A.id}/answer`, body);   // one retry with the same key is a safe replay
      if (r.status === 409) { stopBeat(); return attempt(A.id); }
      if (r.status !== 200) { msg.textContent = r.data && r.data.detail === 'english_only' ? T.writtenEnglish : T.error; msg.hidden = false; form.querySelectorAll('button').forEach((b) => { b.disabled = false; b.classList.remove('busy'); b.removeAttribute('aria-busy'); }); return; }
      A.revision = r.data.revision;
      stopBeat(); cur = null;
      nextQuestion(r.data.progress);
    };
    // Compact spoiler-free in-quiz metadata strip (domain, difficulty level, competency groups — zero answer hints)
    const metaStrip = (() => {
      const m = q.meta;
      if (!m) return '';
      const diffLabels = L === 'uk'
        ? { 1: 'Базова складність', 2: 'Початкова складність', 3: 'Середня складність', 4: 'Підвищена складність', 5: 'Найвища складність' }
        : { 1: 'Introductory', 2: 'Foundational', 3: 'Core difficulty', 4: 'Advanced', 5: 'Highest difficulty' };
      const dimLabels = L === 'uk'
        ? { applied_skill: 'Практична навичка', knowledge: 'Знання', judgment: 'Управлінське судження', style: 'Стиль' }
        : { applied_skill: 'Applied skill', knowledge: 'Knowledge', judgment: 'Judgment', style: 'Style' };
      const dLvl = Math.max(1, Math.min(5, Number(m.difficulty) || 3));
      const pills = [];
      if (m.domain) pills.push(h('span', { class: 'mx-qmeta-pill is-dom' }, tx(m.domain)));
      pills.push(h('span', { class: `mx-qmeta-pill is-d${dLvl}` }, diffLabels[dLvl] || ''));
      if (m.dimension && dimLabels[m.dimension]) pills.push(h('span', { class: 'mx-qmeta-pill is-dim' }, dimLabels[m.dimension]));
      const groups = Array.isArray(m.aspect_groups) ? m.aspect_groups.map((g) => tx(g)).filter(Boolean) : [];
      const grpLabel = groups.length > 1
        ? (L === 'uk' ? 'Групи компетенцій: ' : 'Competency groups: ')
        : (L === 'uk' ? 'Група компетенцій: ' : 'Competency group: ');
      return h('div', { class: 'mx-qmeta' },
        h('div', { class: 'mx-qmeta-pills' }, ...pills),
        groups.length ? h('p', { class: 'mx-qmeta-comp' },
          h('strong', {}, grpLabel),
          groups.join(' · ')) : '');
    })();
    const form = h('form', { class: 'mx-q', onsubmit: (ev) => { ev.preventDefault(); send(false); } },
      enNote(q.content_locale),
      metaStrip,
      h('fieldset', {}, legend, h('div', { class: 'mx-hintrow' }, h('p', { class: 'note', id: 'mx-hint' }, hint),
        feedbackBox(A.id, { display_id: q.display_id }, () => (openOnly ? [] : order.map((id) => q.options.find((o) => o.id === id))))), h('div', { lang: langOf(q.content_locale) }, choices)),
      ownBox,
      msg,
      // M5.7: Answer right under the options; "not sure", Pause and Finish in one compact row
      h('p', { class: 'mx-buttons mx-act' },
        h('button', { class: 'btn', type: 'submit' }, T.submit), ' ',
        h('button', { class: 'btn ghost', type: 'button', onclick: () => send(true) }, T.skip)),
      h('p', { class: 'mx-side' },
        h('label', { for: 'mx-unsure', class: 'mx-unsure', title: T.notSureHint }, unsure, ' ', T.notSure),
        h('span', { class: 'mx-side-right' },
          authOn() && !LINKED.length && (prog.answered || 0) >= 3 ? h('button', { class: 'linkbtn', type: 'button', onclick: (ev) => {
            const side = ev.target.closest('.mx-side'), open = side.nextElementSibling?.classList.contains('mx-save');
            if (open) side.nextElementSibling.remove(); else side.after(saveBox('progress'));
          } }, T.saveProgress) : authOn() && LINKED.length && (prog.answered || 0) >= 3 ? h('span', { class: 'mx-saved-mini' }, T.savedMini) : '',
          h('button', { class: 'linkbtn', type: 'button', onclick: pause }, T.pause),
          h('button', { class: 'linkbtn mx-quiet', type: 'button', onclick: (ev) => finishBox(ev.target.closest('.mx-side'), prog) }, T.finishEarly))));
    show(A.scope ? say(scopeLine(A.scope), 'note mx-cu-scope') : '', progressBox(prog, q.seq), A.single ? '' : halfway(prog) || thanks(prog), form);
    debugLoad();
    if (rank) debugSelect(order.slice(0, sel.min));
    // M6.5b: every new question starts at the scan block (counter, DNA strip, praise), just under the sticky header,
    // not at the page top (the site header would need scrolling past on a phone)
    const hdr = document.querySelector('header.site'), top = root.getBoundingClientRect().top + window.scrollY - (hdr ? hdr.offsetHeight : 0) - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    legend.focus({ preventScroll: true });
    sendEvents([{ type: 'display', display_id: q.display_id }].concat(document.visibilityState === 'visible' ? [{ type: 'visibility', visible: true }] : []));
    startBeat();
  }

  // M5.8: one note when the scored answers reach what a final result needs (half the plan), once per attempt
  function halfway(p) {
    const needed = Math.ceil((p && p.plan ? p.plan : 24) / 2), key = 'mx-half-' + A.id;
    if (A.scope || !p || p.scored === undefined || p.scored < needed) return '';
    try { if (sessionStorage.getItem(key)) return ''; sessionStorage.setItem(key, '1'); } catch (e) { return ''; }
    return h('p', { class: 'mx-half', role: 'status' }, T.halfway);
  }
  // M6.2 (owner review): the early-finish choice leads with keep scanning, then pause (the recovery code opens on the pause
  // screen), and finishing is a quiet link; the text says what finishing now means for the card
  function finishBox(anchor, p) {
    anchor.parentNode.querySelector('.mx-finish')?.remove();
    const box = h('div', { class: 'mx-confirm mx-finish', role: 'group' }, say(T.finishInvite), say(finishText(p), 'note'),
      h('p', { class: 'mx-start' },
        h('button', { class: 'btn', type: 'button', onclick: () => box.remove() }, T.keepScanning),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => pause(true) }, T.pauseResume)),
      h('p', {}, h('button', { class: 'linkbtn mx-quiet', type: 'button', onclick: finish }, T.finishAnywayNow)));
    anchor.after(box);
    box.querySelector('button').focus();
  }
  // M5.7: finishing early with fewer answers than a final result needs (half the plan) says so before finishing
  function finishText(p) {
    if (A.scope) return T.finishConfirm;   // Custom has no card threshold: the report shows what the answers support
    const needed = Math.ceil((p && p.plan ? p.plan : 24) / 2), got = p && p.scored !== undefined ? p.scored : p && p.answered !== undefined ? p.answered : needed;
    return got < needed ? fmt(T.finishFewConfirm, { q: got, n: needed }) : T.finishConfirm;
  }
  async function pause(openCode) {
    const r = await api('POST', `/attempts/${A.id}/pause`, {});
    if (r.status !== 200) return attempt(A.id);
    A.revision = r.data.revision; stopBeat(); cur = null;
    pausedView(undefined, openCode === true);
  }
  function pausedView(prog, openCode) {
    const btn = h('button', { class: 'btn', type: 'button', onclick: async () => {
      const r = await api('POST', `/attempts/${A.id}/resume`, { visible: document.visibilityState === 'visible' });
      if (r.status === 200) A.revision = r.data.revision;
      attempt(A.id);
    } }, T.resumeBtn);
    const code = codeBox(A.id); if (openCode && code) code.open = true;
    show(prog ? progressBox(prog) : '', say(T.pausedText), h('p', {}, btn), saveBox('progress'), code, h('p', {}, h('a', { href: location.pathname }, T.backToList)));
    btn.focus();
  }
  // M6.8: at the end of a planned run (budget reached or the eligible questions ran out) the report opens at once, with
  // the celebration; only open-ended Custom keeps the Finish button here. If the automatic finish fails, the button shows.
  function planReached(prog, reason) {
    const manual = () => {
      const btn = h('button', { class: 'btn', type: 'button', onclick: finish }, T.finishBtn);
      show(A.scope ? say(scopeLine(A.scope), 'note mx-cu-scope') : '', progressBox(prog), say(A.single && reason === 'inventory_exhausted' ? SD.ex : A.scope && reason === 'inventory_exhausted' ? T.cuExhausted : T.planReached), h('p', {}, btn));
      btn.focus();
    };
    if ((prog && prog.plan_version) === 'custom-open-v1') return manual();
    show(progressBox(prog), say((T.vis && T.vis.finishing) || T.loading, 'note mx-finishing'));
    finish({ celebrate: true, fallback: manual });
  }
  async function finish(opts) {
    const o = opts && !(opts instanceof Event) ? opts : {};
    stopBeat(); cur = null;
    const s = await api('GET', `/attempts/${A.id}`);
    const r = s.status === 200 ? await api('POST', `/attempts/${A.id}/finish`, { revision: s.data.revision }) : s;
    if (r.status !== 200) return o.fallback ? o.fallback() : show(say(T.error, 'note mx-err'));
    if (o.celebrate) CELEBRATE = A.id;
    location.hash = '#r=' + A.id;
  }

  // ---------------------------------------------------------------- report
  const domainName = (d) => (L === 'uk' && cfg.domainsUk[d.id]) || d.name;
  // numbers in the page language (uk: 45,3 %)
  const pct = (v) => (v === null || v === undefined ? '–' : new Intl.NumberFormat(L === 'uk' ? 'uk-UA' : 'en-GB', { style: 'percent', maximumFractionDigits: 1 }).format(v / 100));
  const dur = (ms) => { if (ms === null || ms === undefined) return '–'; const s = Math.round(ms / 1000); const [sec, min] = L === 'uk' ? ['с', 'хв'] : ['s', 'min']; return s < 60 ? `${s} ${sec}` : `${Math.floor(s / 60)} ${min} ${s % 60} ${sec}`; };

  async function report(id) {
    const r = await api('GET', `/attempts/${id}/report?locale=${L}`);
    if (r.status === 404) { location.hash = '#a=' + id; return; }
    if (r.status !== 200) return show(say(T.error, 'note mx-err'));
    const d = r.data;
    if (d.status !== 'ready') return show(say(T.partialNote));
    if (d.mode === 'express10') return x10Report(id, d);
    MODE = d.mode || 'express';
    if (MODE === 'single') { CELEBRATE = null; return singleReport(id, d); }
    if (MODE === 'custom') { const celeb = CELEBRATE === id; CELEBRATE = null; customReport(id, d); if (celeb) celebrate(root.querySelector('.mx-cu-card') || root, 'custom'); return; }
    if (MODE === 'standard') title.textContent = T.standardTitle || T.expressTitle;
    if (MODE === 'express') title.textContent = T.optimalTitle || T.expressTitle;
    CELEB_NOW = CELEBRATE === id ? id : null; CELEBRATE = null;   // M6.8: only the report that the automatic finish opened
    if (d.v2 && !d.v2.preview) {
      show(...renderV2(id, d), h('p', {}, h('a', { href: location.pathname }, T.backToList)));
      if (d.v2.copy && d.v2.copy.pending) awaitCopy(id, root);
      return;
    }
    const byId = Object.fromEntries(d.domains.map((x) => [x.id, x]));
    const findList = (items) => items.length ? h('ul', { class: 'mx-find' }, items.map((f) =>
      h('li', {}, h('span', { lang: 'en' }, f.statement), h('span', { class: 'note' }, ` · ${domainName(byId[f.domain])} · ${f.observed}% · ${f.support === 'corroborated' ? T.corroborated : T.single}`)))) : say(T.none);
    const table = h('div', { class: 'mx-table' }, h('table', {},
      h('caption', {}, T.domainsH),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, T.domainCol), h('th', { scope: 'col' }, T.observedCol), h('th', { scope: 'col' }, T.coverageCol), h('th', { scope: 'col' }, T.confidenceCol))),
      h('tbody', {}, d.domains.map((x) => h('tr', { class: x.measured ? '' : 'off' }, h('th', { scope: 'row' }, domainName(x)),
        x.measured ? [h('td', {}, pct(x.observed)), h('td', {}, pct(x.coverage)), h('td', {}, pct(x.confidence))] : h('td', { colspan: '3' }, T.notMeasured))))));
    const tm = d.timing || {};
    const standard = d.mode === 'standard';   // private Standard path: no card, no V2 view; the difficulty per domain instead
    // M6.3 (owner: an old report could not make a card): older Express plans get today's final-result card as a preview
    // (the legacy V1 certificate rules found no claim for a strong 45-question run); no public link for old plans
    const cert = standard ? difficultyBlock(d) : certV2Block(id, true, null);
    show(
      h('h2', { id: 'mx-rep', tabindex: '-1' }, T.reportTitle),
      standard ? say(T.standardNote) : '',
      enNote(d.content_locale),
      d.partial ? say(T.partialNote) : '',
      h('dl', { class: 'mx-head' },
        h('div', {}, h('dt', {}, T.observed), h('dd', {}, pct(d.headline.observed))),
        h('div', {}, h('dt', {}, T.coverageM), h('dd', {}, pct(d.headline.coverage))),
        h('div', {}, h('dt', {}, T.confidenceM), h('dd', {}, pct(d.headline.confidence)))),
      say(T.measuresExplain),
      say(fmt(T.questionsSummary, { shown: d.questions.shown, answered: d.questions.answered, skipped: d.questions.skipped, u: d.questions.uncertainty_only })
        + (d.uncertainty_rate !== null ? ' ' + fmt(T.uncertaintyRate, { r: d.uncertainty_rate }) : '')),
      h('h3', {}, T.strengthsH), findList(d.strengths),
      d.improve.length ? h('details', { class: 'mx-growth-drawer' }, h('summary', { class: 'btn ghost' }, L === 'uk' ? 'Показати зони для росту?' : 'Want to see areas to grow?'),
        h('div', { class: 'mx-growth-body' }, h('h4', {}, T.improveH), findList(d.improve))) : '',
      consultBlock(id, d, d.improve[0] ? domainName(byId[d.improve[0].domain]) : null),
      d.conflicts.length ? [h('h3', {}, T.conflictsH), findList(d.conflicts)] : '',
      L === 'uk' ? say(T.statementsEn) : '',
      table,
      h('h3', {}, T.notMeasuredH), say(T.notMeasuredText),
      h('h3', {}, T.timingH),
      h('ul', { class: 'mx-find' },
        h('li', {}, `${T.activeTime}: ${dur(tm.question_active_ms)}`),
        h('li', {}, `${T.elapsedTime}: ${dur(tm.elapsed_ms)}`),
        h('li', {}, `${T.pausedTime}: ${dur(tm.paused_ms)}`),
        tm.answered_active && tm.answered_active.median !== undefined ? h('li', {}, `${T.medianTime}: ${dur(tm.answered_active.median)}`) : ''),
      h('h3', {}, T.nextStepH), say(T.nextStepText),
      cert,
      say(fmt(T.versions, { p: d.versions.policy, f: d.versions.framework, r: d.versions.registry })),
      standard ? '' : v2Slot(id),
      h('p', {}, h('a', { href: location.pathname }, T.backToList)));
    document.getElementById('mx-rep').focus();
  }

  // Praise-first Custom report (round-relative 0-4 metrics, visual DNA card + PNG download, top 3-4 strengths,
  // observed competencies list, and opt-in "Want to see areas to grow?" drawer). Fully localized in current UI language L.
  function renderCustomCardCanvas(sc, displayName, theme = 'dark') {
    // 10 Dec 2026 (owner): a light format for people who use the light theme; same layout, own palette
    const P = theme === 'light' ? {
      // 16 Dec 2026 (owner): the same light palette as the award card (site light design: slate, cobalt, deep gold)
      bg0: '#F8FAFC', bg1: '#EDF2F7', grid: 'rgba(148, 163, 184, 0.22)', frame: '#CBD5E1', eyebrow: '#0284C7',
      text: '#090D16', muted: '#334155', foot: '#52637A', panel: '#FFFFFF', fade: 0.12,
      strand: 'rgba(82, 99, 122, 0.5)', logo0: 'rgba(2, 132, 199, 0.16)', logo1: 'rgba(255, 255, 255, 1)', glow: 4,
      acc: ['#0284C7', '#A16207', '#6D28D9', '#059669'],
    } : {
      bg0: '#05080F', bg1: '#0C1628', grid: 'rgba(0, 229, 255, 0.06)', frame: 'rgba(0, 229, 255, 0.4)', eyebrow: '#00E5FF',
      text: '#F2F6FC', muted: '#9BB0CC', foot: '#6B82A1', panel: 'rgba(16, 28, 48, 0.92)', fade: 0.20,
      strand: 'rgba(155, 176, 204, 0.55)', logo0: 'rgba(0, 229, 255, 0.22)', logo1: 'rgba(16, 28, 48, 0.95)', glow: 10,
      acc: ['#00E5FF', '#F5B700', '#C084FC', '#34D399'],
    };
    const W = 1200, H = 630;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    if (!g) return null;
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, P.bg0); bg.addColorStop(1, P.bg1);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = P.grid; g.lineWidth = 1;
    for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = P.frame; g.lineWidth = 2; g.strokeRect(24, 24, W - 48, H - 48);

    // 10 Dec 2026 (owner): a DNA logo and bright colour blocks that show the strengths. One accent per strength card;
    // the same four colours run through the DNA strand in the footer.
    const ACC = P.acc;
    const hex2rgba = (hx, a) => `rgba(${parseInt(hx.slice(1, 3), 16)}, ${parseInt(hx.slice(3, 5), 16)}, ${parseInt(hx.slice(5, 7), 16)}, ${a})`;
    // a double helix between y0 and y1 around x = cx (vertical) or between x0 and x1 around y = cy (horizontal)
    const helixV = (cx, y0, y1, amp, turns, lw, colors) => {
      const N = 60, at = (t, ph) => cx + amp * Math.sin(t * 2 * Math.PI * turns + ph);
      for (let k = 1; k < 10; k++) { const t = k / 10; if (Math.abs(Math.sin(t * 2 * Math.PI * turns)) < 0.3) continue;
        g.strokeStyle = colors[k % colors.length]; g.lineWidth = lw * 0.7; g.lineCap = 'round';
        g.beginPath(); g.moveTo(at(t, 0), y0 + t * (y1 - y0)); g.lineTo(at(t, Math.PI), y0 + t * (y1 - y0)); g.stroke(); }
      [0, Math.PI].forEach((ph, j) => { g.strokeStyle = j ? ACC[1] : ACC[0]; g.lineWidth = lw; g.beginPath();
        for (let i = 0; i <= N; i++) { const t = i / N; const x = at(t, ph), y = y0 + t * (y1 - y0); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
    };
    // logo: a round badge with the helix, left of the title block
    const lx = 88, ly = 106, lr = 40;
    const lg = g.createRadialGradient(lx, ly - 10, 4, lx, ly, lr);
    lg.addColorStop(0, P.logo0); lg.addColorStop(1, P.logo1);
    g.fillStyle = lg; g.beginPath(); g.arc(lx, ly, lr, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = ACC[0]; g.lineWidth = 2; g.stroke();
    g.strokeStyle = hex2rgba(ACC[1], 0.55); g.lineWidth = 1; g.beginPath(); g.arc(lx, ly, lr - 6, 0, 2 * Math.PI); g.stroke();
    helixV(lx, ly - 24, ly + 24, 10, 1.25, 3.2, ACC);
    const TX = 148;   // the title block starts right of the logo

    const singleDom = sc.scope_k === 1 && sc.domains && sc.domains[0];
    const eyebrow = singleDom
      ? (L === 'uk'
          ? `МЕНЕДЖЕРСЬКА ДНК · СПЕЦІАЛІСТ ДОМЕНУ · ${String(sc.domains[0]).toUpperCase()}`
          : `MANAGERIAL DNA · DOMAIN SPECIALIST · ${String(sc.domains[0]).toUpperCase()}`)
      : (L === 'uk'
          ? `МЕНЕДЖЕРСЬКА ДНК · ФОКУСОВАНИЙ ПРОФІЛЬ (${sc.scope_k} ДОМЕНІВ)`
          : `MANAGERIAL DNA · FOCUSED PROFILE (${sc.scope_k} DOMAINS)`);
    g.fillStyle = P.eyebrow; g.font = '600 15px "JetBrains Mono", monospace';
    g.fillText(eyebrow.slice(0, 66), TX, 78);

    g.fillStyle = P.text; g.font = '700 40px "Exo 2", sans-serif';
    const heading = (displayName || '').trim() || sc.bold_title || (sc.domains && sc.domains[0]) || 'Managerial DNA';
    g.fillText(heading.slice(0, 36), TX, 128);

    g.fillStyle = P.muted; g.font = '500 18px Inter, sans-serif';
    // never the number of questions next to the strong answers: it reads as "4 of 9" (owner, 21 and 25 Dec 2026)
    const strN = sc.strong_count || 0;
    const cmpN = sc.competencies_explored || 0;
    const diffIntroUk = { challenge: 'Челендж найвищої складності', warmup: 'Розминка', retry: 'Повторення' }[sc.difficulty];
    const diffIntroEn = { challenge: 'Highest-difficulty challenge', warmup: 'Warm-up session', retry: 'Review' }[sc.difficulty];
    // the heading above already names the focus: no second "focused" here (owner, 25 Dec 2026)
    const statTxt = [L === 'uk' ? diffIntroUk : diffIntroEn, ...(L === 'uk' ? [`сильних відповідей: ${strN}`, `компетенцій: ${cmpN}`] : [`strong answers: ${strN}`, `competencies: ${cmpN}`])]
      .filter(Boolean).join(' · ').replace(/^./, (x) => x.toUpperCase());
    let st = statTxt; while (st.length > 20 && g.measureText(st).width > W - 56 - TX) st = st.slice(0, -2).trimEnd() + '…';
    g.fillText(st, TX, 164);

    // Top 3-4 highlighted strengths (strengths only, never weaknesses)
    const items = (sc.highlights || []).slice(0, 4);
    const lvl = (it) => (Number.isFinite(Number(it.best)) ? Number(it.best) : it.tier === 'confirmed' || it.tier === 'strong' ? 3 : it.tier === 'solid' ? 2 : 1);
    items.forEach((it, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const x = 56 + col * 552, y = 206 + row * 160, cw = idx === items.length - 1 && col === 0 ? 1084 : 532, ch = 142, c = ACC[idx % ACC.length];
      const fill = g.createLinearGradient(x, y, x + cw, y);
      fill.addColorStop(0, hex2rgba(c, P.fade)); fill.addColorStop(0.55, P.panel);
      g.fillStyle = fill; g.fillRect(x, y, cw, ch);
      g.strokeStyle = hex2rgba(c, 0.7); g.lineWidth = 1.5; g.strokeRect(x, y, cw, ch);
      g.fillStyle = c; g.fillRect(x, y, 6, ch);   // colour bar
      const badge = it.tier === 'confirmed' ? (L === 'uk' ? 'ПІДТВЕРДЖЕНА СИЛА' : 'CONFIRMED STRENGTH')
        : it.tier === 'strong' ? (L === 'uk' ? 'СИЛЬНИЙ СИГНАЛ' : 'STRONG SIGNAL')
        : (L === 'uk' ? 'ПЕРСПЕКТИВНА СИЛА' : 'PROMISING STRENGTH');
      g.fillStyle = c; g.font = '700 12px "JetBrains Mono", monospace';
      g.fillText((it.tier === 'confirmed' ? '★ ' : '') + badge, x + 24, y + 30);
      // strength marks: only the lit ones, never an empty place next to them (owner, 21 and 25 Dec 2026)
      const lit = Math.max(1, Math.min(4, Math.round(lvl(it)))), sw = 22, sh = 10, sx = x + cw - 24 - lit * sw - (lit - 1) * 5;
      g.save(); g.shadowColor = c; g.shadowBlur = P.glow; g.fillStyle = c;
      for (let k = 0; k < lit; k++) g.fillRect(sx + k * (sw + 5), y + 21, sw, sh);
      g.restore();
      g.fillStyle = P.text; g.font = '600 19px Inter, sans-serif';
      const words = String(it.statement || '').trim().split(' ');
      let line = '', ly = y + 66;
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (g.measureText(test).width > cw - 46 && line) { g.fillText(line, x + 24, ly); line = w; ly += 27; if (ly > y + 120) break; }
        else line = test;
      }
      if (line && ly <= y + 122) g.fillText(line, x + 24, ly);
    });

    // footer: a long DNA strand whose base pairs carry the four strength colours
    { const x0 = 420, x1 = W - 56, cy = H - 52, amp = 13, turns = 6, N = 240, at = (t, ph) => cy + amp * Math.sin(t * 2 * Math.PI * turns + ph);
      for (let k = 1; k < 48; k++) { const t = k / 48; if (Math.abs(Math.sin(t * 2 * Math.PI * turns)) < 0.35) continue;
        g.strokeStyle = ACC[k % ACC.length]; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0 + t * (x1 - x0), at(t, 0)); g.lineTo(x0 + t * (x1 - x0), at(t, Math.PI)); g.stroke(); }
      [0, Math.PI].forEach((ph) => { g.strokeStyle = P.strand; g.lineWidth = 2; g.beginPath();
        for (let i = 0; i <= N; i++) { const t = i / N, px = x0 + t * (x1 - x0), py = at(t, ph); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }); }

    g.fillStyle = P.foot; g.font = '500 14px "JetBrains Mono", monospace';
    g.fillText('mykola.pp.ua/challenge/express/', 56, H - 46);
    return cv;
  }

  function downloadCustomCardPng(sc, displayName, theme = 'dark') {
    try { window.__send && window.__send('share_download_png', { e: `custom ${theme}` }); } catch (e) { /* tracking only */ }
    const cv = renderCustomCardCanvas(sc, displayName, theme);
    if (!cv) return;
    const a = document.createElement('a');
    a.download = `managerial-dna-${sc.scope_k === 1 ? 'specialist' : 'focused'}${theme === 'light' ? '-light' : ''}.png`;
    a.href = cv.toDataURL('image/png');
    a.click();
  }

  async function uploadCustomCardJpeg(id, sc, displayName) {
    const cv = renderCustomCardCanvas(sc, displayName);
    if (!cv) return;
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.9));
    if (!blob) return;
    await fetch(`${API}/attempts/${id}/image?size=wide`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'image/jpeg' }, body: blob }).catch(() => {});
  }

  function customReport(id, d) {
    title.textContent = L === 'uk' ? 'Результат раунду' : 'Session results';
    const c = d.custom;
    if (!c) return show(say(T.partialNote), h('p', {}, h('a', { href: location.pathname }, T.backToList)));

    const rs = c.round_summary || {};
    const diffNames = L === 'uk'
      ? { challenge: 'Найвища складність', warmup: 'Розминка', retry: 'Повторення', balanced: 'Збалансовано' }
      : { challenge: 'Highest difficulty', warmup: 'Warm-up', retry: 'Review', balanced: 'Balanced' };
    const tierNames = L === 'uk'
      ? { confirmed: 'Підтверджено', strong: 'Сильний', solid: 'Впевнений', revisit: 'Перспективний' }
      : { confirmed: 'Confirmed', strong: 'Strong', solid: 'Solid', revisit: 'Emerging' };
    const diffTag = rs.difficulty && diffNames[rs.difficulty] ? ` · ${diffNames[rs.difficulty]}` : '';
    const pill = h('p', { class: 'mx-cu-pill' }, `${T.cuTitle} · ${c.scope.k === 1 ? c.scope.domains[0].name : fmt(L === 'uk' ? 'доменів: {k}' : 'domains: {k}', { k: c.scope.k })} · ${fmt(T.cuAnswersN, { n: rs.answered ?? c.answers.evaluated })}${diffTag}`);

    // Two plain counts. The round level (0-4) is not shown: without its scale it read as a low mark (owner, 25 Dec 2026)
    const kpis = h('dl', { class: 'mx-head' },
      h('div', {}, h('dt', {}, L === 'uk' ? 'Сильних відповідей' : 'Strong answers'), h('dd', {}, String(rs.strong_count ?? 0))),
      h('div', {}, h('dt', {}, L === 'uk' ? 'Перевірено компетенцій' : 'Competencies explored'), h('dd', {}, String(rs.competencies_explored ?? (c.competencies || []).length))));

    // Visual Praise-First Shareable Card + PNG download + Public /r/<code> certificate link
    let shareBox = '';
    const sc = c.share_card;
    if (sc && (sc.highlights?.length || sc.answered > 0)) {
      const initialName = SAVED_NAME || readNameCookie();
      const nameIn = h('input', { type: 'text', class: 'acc-cert-input', maxlength: '40', value: initialName, 'aria-label': L === 'uk' ? 'Імʼя на картці' : 'Name on the card', placeholder: L === 'uk' ? 'Ваше імʼя на картці (зберігається)' : 'Your name on the card (saved)' });
      nameIn.value = initialName;
      nameIn.addEventListener('change', () => persistDisplayName(nameIn.value));
      // the button gives the card in the page's theme, the link next to it the other one (10 Dec 2026)
      const pageTheme = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
      const getCard = (theme) => { if (nameIn.value.trim() !== initialName) persistDisplayName(nameIn.value); downloadCustomCardPng(sc, nameIn.value, theme); };
      const otherLbl = () => (pageTheme() === 'light' ? (L === 'uk' ? 'Темна версія' : 'Dark version') : (L === 'uk' ? 'Світла версія' : 'Light version'));
      const otherBtn = h('button', { type: 'button', class: 'btn ghost', onclick: () => getCard(pageTheme() === 'light' ? 'dark' : 'light') }, otherLbl());
      new MutationObserver(() => { otherBtn.textContent = otherLbl(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      const dlBtn = h('button', { type: 'button', class: 'btn', onclick: () => getCard(pageTheme()) }, L === 'uk' ? 'Завантажити картку' : 'Download card');

      const pubSlot = h('div', { class: 'mx-pub-link', hidden: true });
      const pubMsg = h('p', { class: 'note mx-pub-msg', role: 'status' });
      let pubState = null;
      const say2 = (uk, en) => { pubMsg.textContent = L === 'uk' ? uk : en; };
      const publish = async (nm) => {
        const r = await api('POST', `/attempts/${id}/public`, { name: nm, show_name: true, searchable: false, locale: L });
        if (r.status !== 200 || !r.data.public) return false;
        pubState = r.data.public;
        await uploadCustomCardJpeg(id, sc, nm);
        return true;
      };
      const pubBtn = h('button', { type: 'button', class: 'btn ghost mx-wide', onclick: async () => {
        const nm = nameIn.value.trim();
        if (!nm) { say2('Спочатку введіть імʼя для картки.', 'Enter your name first.'); nameIn.focus(); return; }
        pubBtn.disabled = true;
        say2('Створюємо посилання...', 'Creating the link...');
        persistDisplayName(nm);
        const ok = await publish(nm);
        pubBtn.disabled = false;
        if (ok) say2('Посилання створено. Сторінку відкриє кожен, хто його має; у пошуку її немає.', 'Link created. Anyone who has it can open the page; search engines do not list it.');
        else say2('Не вдалося створити посилання.', 'Could not create the link.');
        drawPub();
      } }, L === 'uk' ? 'Створити посилання' : 'Create link');
      const drawPub = () => {
        pubBtn.hidden = !!pubState; pubSlot.hidden = !pubState;
        if (!pubState) return pubSlot.replaceChildren();
        const fullUrl = `${location.origin}${L === 'uk' ? '/uk' : ''}${pubState.path}`;
        pubSlot.replaceChildren(
          h('a', { href: fullUrl, target: '_blank', rel: 'noopener', class: 'mx-pub-url' }, fullUrl.replace(/^https?:\/\//, '')),
          h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
            try { await navigator.clipboard.writeText(fullUrl + '?src=link'); say2('Посилання скопійовано.', 'Link copied.'); } catch (_) { pubMsg.textContent = fullUrl; }
          } }, L === 'uk' ? 'Копіювати посилання' : 'Copy link'),
          h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
            const r = await api('DELETE', `/attempts/${id}/public`);
            if (r.status === 200) { pubState = null; say2('Посилання вимкнено.', 'Link turned off.'); drawPub(); }
          } }, L === 'uk' ? 'Вимкнути посилання' : 'Turn off link'));
      };
      drawPub();
      api('GET', `/attempts/${id}/public`).then(async (r) => {
        if (r.status !== 200 || !r.data || !r.data.public) return;
        pubState = r.data.public; drawPub();
        // a page shared before 25 Dec 2026 still holds the old card with the round level: its owner's next visit replaces it
        const old = pubState.snapshot;
        if (old && old.version === 'public-v5' && old.display_name) { try { await publish(old.display_name); drawPub(); } catch (e) { /* the page itself hides the old image */ } }
      });

      const cardEyebrow = sc.scope_k === 1
        ? (L === 'uk' ? 'КАРТКА СПЕЦІАЛІСТА ДОМЕНУ' : 'DOMAIN SPECIALIST CARD')
        : (L === 'uk' ? `ФОКУСОВАНА ДНК · ДОМЕНІВ: ${sc.scope_k}` : `FOCUSED DNA · ${sc.scope_k} DOMAINS`);
      shareBox = h('section', { class: 'mx-std mx-cu-card', 'aria-labelledby': 'mx-cu-card-h' },
        h('div', { class: 'mx-line' }, h('h3', { id: 'mx-cu-card-h' }, sc.bold_title || sc.domains[0]), h('p', { class: 'mx-std-tag' }, cardEyebrow)),
        nameIn,
        h('div', { class: 'mx-act' }, dlBtn, otherBtn, pubBtn),
        pubSlot,
        pubMsg);
    }

    // Flexible Top 3-4 Highlighted Strengths (clean, no repetitive domain name on 1-domain runs)
    const multiDom = c.scope.k > 1;
    const hlList = c.highlights || [];
    const hlSection = h('section', { class: 'mx-cu-block' },
      h('h3', {}, L === 'uk' ? 'Найсильніші сторони цього раунду' : 'Top strengths in this session'),
      hlList.length
        ? h('ul', { class: 'mx-find' }, hlList.map((x) => {
            const metaParts = [];
            if (multiDom) metaParts.push(x.domain);
            if (x.tier === 'confirmed') metaParts.push(tierNames.confirmed);
            return h('li', {},
              h('strong', {}, x.statement),
              metaParts.length ? h('span', { class: 'note' }, ` · ${metaParts.join(' · ')}`) : '');   // no question quotes (owner, 25 Dec 2026)
          }))
        : say(L === 'uk'
            ? 'Ви завершили раунд і зібрали перші дані для карти. Продовжте практику, щоб закріпити сильні сторони.'
            : 'You completed this session and mapped initial signals. Continue practicing to confirm your strengths.'));

    // Opt-in constructive Growth Opportunities drawer (hidden by default; zero repetitive labels)
    const growthList = c.growth_areas || [];
    const growthDrawer = growthList.length
      ? h('details', { class: 'mx-growth-drawer' },
          h('summary', { class: 'btn ghost' }, L === 'uk' ? `Показати зони для росту? (${growthList.length})` : `Want to see areas to grow? (${growthList.length})`),
          h('div', { class: 'mx-growth-body' },
            say(L === 'uk'
              ? 'Компетенції, у яких можна посилити точність рішень.'
              : 'Competencies where sharper judgment can take you further.', 'note'),
            h('ul', { class: 'mx-find' }, growthList.map((g) => {
              const gMeta = [];
              if (multiDom) gMeta.push(g.domain);
              if (g.kind === 'partial') gMeta.push(L === 'uk' ? 'Частково точно' : 'Partially aligned');
              return h('li', {},
                h('strong', {}, g.statement),
                gMeta.length ? h('span', { class: 'note' }, ` · ${gMeta.join(' · ')}`) : '');
            }))))
      : '';

    const contBtn = h('button', { class: 'btn', type: 'button', onclick: async () => {
      contBtn.disabled = true;
      const r = await api('POST', `/attempts/${id}/reopen`, {});
      if (r.status === 200) { location.hash = '#a=' + id; return; }
      contBtn.disabled = false; contBtn.after(say(T.error, 'note mx-err'));
    } }, T.cuContinue);

    const accHref = L === 'uk' ? '/uk/account/' : '/account/';
    show(
      pill,
      c.exhausted ? say(T.cuExhausted, 'mx-half') : '',
      kpis,
      shareBox,
      hlSection,
      growthDrawer,
      consultBlock(id, d, null),
      d.continuable ? h('section', { class: 'mx-cert-block mx-line mx-side-act' }, say(T.cuContinueText), h('p', {}, contBtn)) : '',
      h('p', { class: 'acc-insp-foot mx-share-row' },
        h('a', { class: 'btn ghost', href: accHref }, L === 'uk' ? '← Повернутись до профілю' : '← Back to Account'),
        h('a', { class: 'btn ghost', href: location.pathname }, T.backToList)));
    title.focus({ preventScroll: true });
  }

  // Private Standard path: the difficulty level each domain reached (every domain starts at level 3).
  function difficultyBlock(d) {
    const r = d.difficulty || { levels: {}, changes: [] };
    const moved = d.domains.filter((x) => r.levels[x.id] !== undefined);
    return h('section', { class: 'mx-cert-block', 'aria-labelledby': 'mx-diff-h' }, h('h3', { id: 'mx-diff-h' }, T.difficultyH),
      moved.length ? h('ul', { class: 'mx-find' }, moved.map((x) => h('li', {}, `${domainName(x)}: 3 → ${r.levels[x.id]}`))) : say(T.difficultyNone),
      say(fmt(T.difficultyChanges, { n: r.changes.length })));
  }

  // ---------------------------------------------------------------- M6.8 visual-first report and finish celebration
  // (Anty's brief BRIEF_M6_8_AUTO_FINISH_CELEBRATION_AND_VISUAL_REPORT.md, owner-approved 6 Dec 2026). Drawn from the report
  // response only (the Worker's `visual` block, v2.technical, timing and difficulty): no extra request, no ids on screen.
  const V = T.vis || {};
  const SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, ...kids) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false && c !== '') e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return e;
  }
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tone = (o) => (o === null || o === undefined ? 'none' : o >= 75 ? 'gold' : o >= 50 ? 'emerald' : 'slate');
  let CELEB_NOW = null;   // set while that report is drawn (the card celebrates once it is ready)
  let CELEBRATE = null;   // the attempt id whose report opens right after an automatic finish at the end of the plan

  // frac: 0-1 draws a ring; 'clock' or 'cards' draws an icon, for values that are not a share of anything
  const RING_ICONS = { dna: ['M20 8c0 16 24 16 24 32s-24 0-24 16', 'M44 8c0 16-24 16-24 32s24 0 24 16', 'M23 14h18M23 50h18M27 32h10'], clock: ['M32 10a22 22 0 1 0 0 44a22 22 0 1 0 0-44', 'M32 19v13l9 6'], cards: ['M14 22h28v30H14z', 'M22 22v-8h28v30h-8', 'M21 37l5 5 9-10'] };
  function ring(label, value, frac, sub, cls) {
    if (RING_ICONS[frac]) return h('div', { class: 'mx-ring ' + cls }, sv('svg', { viewBox: '0 0 64 64', width: '64', height: '64', 'aria-hidden': 'true', class: 'mx-ring-svg mx-ring-icon' },
      RING_ICONS[frac].map((d) => sv('path', { d }))), h('div', {}, h('p', { class: 'mx-ring-l' }, label), h('p', { class: 'mx-ring-v' }, value), sub ? h('p', { class: 'mx-ring-s' }, sub) : ''));
    const r = 26, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
    const g = sv('svg', { viewBox: '0 0 64 64', width: '64', height: '64', 'aria-hidden': 'true', class: 'mx-ring-svg' },
      sv('circle', { cx: 32, cy: 32, r, class: 'mx-ring-fg', 'stroke-dasharray': `${(f * c).toFixed(2)} ${c.toFixed(2)}`, transform: 'rotate(-90 32 32)' }));
    return h('div', { class: 'mx-ring ' + cls }, g, h('div', {}, h('p', { class: 'mx-ring-l' }, label), h('p', { class: 'mx-ring-v' }, value), sub ? h('p', { class: 'mx-ring-s' }, sub) : ''));
  }
  function minutes(ms) { if (ms === null || ms === undefined) return '–'; const m = Math.round(ms / 60000); return m >= 1 ? `${m} ${L === 'uk' ? 'хв' : 'min'}` : dur(ms); }

  const ccRow = (c) => h('li', {},
    h('span', { class: 'mx-bar-name', lang: c.name[L] ? null : 'en' }, c.name[L] || c.name.en),
    h('span', { class: 'mx-bar-track' }, h('span', { class: 'mx-bar-fill ' + tone(c.observed), style: `width:${Math.max(2, Math.min(100, c.observed || 0))}%` })),
    h('span', { class: 'mx-cc-meta' }, h('span', { class: 'note' }, fmt(V.ccCount, { n: c.scenarios }))));
  // one row of the domain list, with its own drawer: used by the ranked list and, for the lower domains, by the growth block
  function domainRow(d) {
    const tech = Object.fromEntries(d.v2.technical.domains.map((x) => [x.id, x]));
    const name = (id) => domainName(tech[id] || { id, name: id });
    // difficulty pill per domain (Standard and Deep): the level the domain ended on, with the direction of the last move
    const diff = d.difficulty && (d.mode === 'standard' || d.mode === 'deep') ? d.difficulty : null;
    const level = (id) => {
      if (!diff) return null;
      const ch = (diff.changes || []).filter((c) => c.domain === id).pop();
      const l = diff.levels && diff.levels[id] !== undefined ? diff.levels[id] : 3;
      return { l, dir: ch ? (ch.to > ch.from ? '↑' : '↓') : '' };
    };
    const dots = (n) => h('span', { class: 'mx-dots', 'aria-hidden': 'true' }, '●'.repeat(Math.min(5, n)));   // lit only (owner, 21 Dec 2026: no empty places)
    const drawer = (x) => {
      const ev = x.evidence;
      const asp = x.aspects.length ? h('ul', { class: 'mx-asp' }, x.aspects.map((a) => h('li', {},
        a.outcome === 'strong' ? h('span', { class: 'mx-badge strong' }, V.outcome.strong) : '',   // praise or nothing
        h('span', { lang: a.label[L] ? null : 'en' }, a.label[L] || a.label.en), a.core ? h('span', { class: 'note' }, ' · ' + V.core) : ''))) : '';
      return h('div', { class: 'mx-drawer', hidden: '' },
        h('p', { class: 'mx-drawer-h' }, V.drawerH),
        say(fmt(x.scenarios === 1 ? V.evPrimary1 : V.evPrimary, { p: ev.primary, s: x.scenarios }) + (ev.secondary ? ' ' + fmt(V.evSecondary, { n: ev.secondary }) : '')),
        say(fmt(V.evSource, { c: ev.closed, w: ev.written })),
        say(fmt(V.weightsLine, { a: x.core.observed, b: x.core.total, w: x.core.weight, c: x.supporting.observed, d: x.supporting.total })),
        say(fmt(V.metricsLine, { o: pct(x.observed), c: pct(x.coverage), e: pct(x.confidence) })),
        asp ? [h('p', { class: 'mx-drawer-h' }, V.aspectsH), asp] : '');
    };
    const row = (x) => {
      const lv = level(x.id), dr = drawer(x);
      const btn = h('button', { class: 'mx-bar-row', type: 'button', 'aria-expanded': 'false', onclick: () => {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open)); dr.hidden = !open;
      } },
        h('span', { class: 'mx-bar-name' }, name(x.id)),
        h('span', { class: 'mx-bar-track' }, h('span', { class: 'mx-bar-fill ' + tone(x.observed), style: `width:${Math.max(2, Math.min(100, x.observed || 0))}%` })),
        h('span', { class: 'mx-bar-meta' }, dots(x.scenarios), h('span', { class: 'mx-bar-n', title: x.scenarios === 1 ? T.oneScenario : fmt(T.manyScenarios, { n: x.scenarios }) }, String(x.scenarios)),
          lv ? h('span', { class: 'mx-pill-l', title: fmt(V.levelTitle, { l: lv.l }) }, `L${lv.l}${lv.dir ? ' ' + lv.dir : ''}`) : ''));
      return h('li', {}, btn, dr);
    };
    return row;
  }
  const isLow = (x) => (x.observed ?? 0) <= 50;   // the same line as for the capabilities
  // The report's one growth block (owner, 22 Dec 2026): everything to grow in, only behind the person's own click. dev = the
  // development item; the domains (owner, 23 Dec 2026) and capabilities at 50% or lower follow it.
  function growthBlock(d, dev) {
    const low = d.v2.preview || !d.visual ? [] : d.visual.capabilities.filter((c) => c.scenarios >= 2 && c.observed <= 50);
    const avg = d.v2.preview || !d.visual ? null : d.visual.headline.observed;
    const lowDoms = d.v2.preview || !d.visual ? [] : d.visual.domains.filter((x) => x.sampled && isLow(x)).sort((a, b) => (b.observed ?? -1) - (a.observed ?? -1));
    if (!dev && !low.length && !lowDoms.length && avg == null) return '';
    return h('details', { class: 'mx-growth-drawer' }, h('summary', { class: 'btn ghost' }, V.growMore),
      h('div', { class: 'mx-growth-body' }, avg == null ? '' : h('p', {}, fmt(V.growAverage, { p: pct(avg) })), ...(dev ? [h('h4', {}, T.devH), dev] : []),
        ...(lowDoms.length ? [h('h4', {}, V.growDomainsH), h('ol', { class: 'mx-bars' }, lowDoms.map(domainRow(d))), say(V.drawerHint)] : []), ...(low.length ? [h('h4', {}, V.ccH), h('ul', { class: 'mx-cc' }, low.map(ccRow))] : [])));
  }
  function visualBlock(d) {
    const v = d.visual;
    if (!v || !d.v2) return '';
    const tech = Object.fromEntries(d.v2.technical.domains.map((x) => [x.id, x]));
    const name = (id) => domainName(tech[id] || { id, name: id });
    const hd = v.headline, tm = d.v2.time || {}, med = d.timing && d.timing.answered_active ? d.timing.answered_active.median : undefined;
    const br = d.v2.breadth || {}, st = hd.strong;
    // owner, 22 Dec 2026 (Anty handoffs 130-132): what this session measured, in counts. The share of the whole framework and
    // the evidence percentage read as if a complete test were 2% done or unreliable.
    const planned = Math.max(hd.planned || 0, br.questions_shown || 0), done = (br.answered || 0) + (br.uncertainty_only || 0);
    const rings = h('div', { class: 'mx-rings' },
      // owner, 22 Dec 2026: strong answers and confirmations first; the average moved to the growth block
      st && st.answers ? ring(V.ringStrong, String(st.answers), 'dna', fmt(V.ringStrongSub, { d: st.domains }) + (st.confirmed ? fmt(V.ringStrongConfirmed, { c: st.confirmed }) : ''), 'gold') : '',
      ring(V.ringSession, planned ? Math.round((done / planned) * 100) + '%' : '–', planned ? done / planned : 0, fmt(V.ringSessionSub, { k: hd.domains_sampled, u: hd.units_observed }), 'emerald'),
      ring(V.ringEvidence, String(hd.scenarios), 'cards', hd.primary === undefined ? '' : fmt(V.ringEvidenceSub, { p: hd.primary, s: hd.secondary }), 'teal'),
      ring(V.ringEffort, minutes(tm.active_ms), 'clock', med >= 1000 ? fmt(V.ringEffortSub, { m: dur(med) }) : V.ringEffortNoMedian, 'slate'));

    const row = domainRow(d);
    const sampled = v.domains.filter((x) => x.sampled), top = sampled.filter((x) => !isLow(x));
    const SORTS = { strong: (a, b) => (b.observed ?? -1) - (a.observed ?? -1) || b.scenarios - a.scenarios,
      evidence: (a, b) => b.scenarios - a.scenarios || (b.observed ?? -1) - (a.observed ?? -1), framework: () => 0 };
    const list = h('ol', { class: 'mx-bars' });
    const sortPills = h('div', { class: 'mx-seg', role: 'group', 'aria-label': V.sortLabel });
    const sortBy = (k) => {
      list.replaceChildren(...[...top].sort(SORTS[k]).map(row));
      for (const b of sortPills.children) b.setAttribute('aria-pressed', String(b.dataset.k === k));
    };
    for (const [k, label] of [['strong', V.sortStrong], ['evidence', V.sortEvidence], ['framework', V.sortFramework]])
      sortPills.append(h('button', { type: 'button', class: 'mx-seg-b', 'data-k': k, 'aria-pressed': 'false', onclick: () => sortBy(k) }, label));
    sortBy('strong');
    const unmeasured = v.domains.filter((x) => !x.sampled);
    const barsView = h('div', { class: 'mx-view' }, sortPills, list, top.length < sampled.length ? say(V.restInGrowth) : '',
      unmeasured.length ? say(fmt(V.notSampledLine, { d: unmeasured.map((x) => name(x.id)).join(', ') })) : '');

    // radar: 18 spokes in framework order; the outer shape is the observed score, the inner dashed one the coverage
    const N = v.domains.length, R = 120, C = 150;
    const pt = (i, f) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / N; return [C + R * f * Math.cos(a), C + R * f * Math.sin(a)]; };
    const poly = (fn) => v.domains.map((x, i) => pt(i, fn(x)).map((n) => n.toFixed(1)).join(',')).join(' ');
    const pick = h('p', { class: 'mx-radar-pick', 'aria-live': 'polite' }, V.radarHint);
    const svg = sv('svg', { viewBox: '0 0 300 300', class: 'mx-radar-svg', role: 'img', 'aria-label': V.radarLabel },
      [0.25, 0.5, 0.75, 1].map((f) => sv('polygon', { class: 'mx-radar-grid', points: v.domains.map((x, i) => pt(i, f).join(',')).join(' ') })),
      v.domains.map((x, i) => { const [x2, y2] = pt(i, 1); return sv('line', { class: 'mx-radar-spoke', x1: C, y1: C, x2, y2 }); }),
      sv('polygon', { class: 'mx-radar-cov', points: poly((x) => (x.coverage || 0) / 100) }),
      sv('polygon', { class: 'mx-radar-obs', points: poly((x) => (x.sampled ? (x.observed || 0) / 100 : 0)) }),
      v.domains.map((x, i) => {
        const [cx, cy] = pt(i, x.sampled ? Math.max(0.04, (x.observed || 0) / 100) : 0.04);
        const say1 = x.sampled ? fmt(V.radarPick, { d: name(x.id), o: pct(x.observed), c: pct(x.coverage) }) : `${name(x.id)}: ${V.notSampled}`;
        const dot = sv('circle', { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 7, class: 'mx-radar-pt ' + (x.sampled ? tone(x.observed) : 'none'), tabindex: '0', role: 'button', 'aria-label': say1 }, sv('title', {}, say1));
        const sel = () => { pick.textContent = say1; for (const o of svg.querySelectorAll('.mx-radar-pt.on')) o.classList.remove('on'); dot.classList.add('on'); };
        dot.addEventListener('click', sel); dot.addEventListener('focus', sel);
        return dot;
      }));
    const radarView = h('div', { class: 'mx-view', hidden: '' }, h('div', { class: 'mx-radar' }, svg), pick);
    const tabs = h('div', { class: 'mx-seg mx-tabs', role: 'group', 'aria-label': V.viewLabel });
    const setView = (k) => { barsView.hidden = k !== 'bars'; radarView.hidden = k !== 'radar'; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.k === k)); };
    for (const [k, label] of [['bars', V.viewBars], ['radar', V.viewRadar]]) tabs.append(h('button', { type: 'button', class: 'mx-seg-b', 'data-k': k, 'aria-pressed': 'false', onclick: () => setView(k) }, label));
    setView(top.length ? 'bars' : 'radar');

    // capabilities seen in two or more scenarios; the lower ones are in the report's one growth block (growthBlock)
    const ccTop = v.capabilities.filter((c) => c.scenarios >= 2 && c.observed > 50);
    const cc = ccTop.length ? [h('h4', {}, V.ccH), h('ul', { class: 'mx-cc' }, ccTop.map(ccRow))] : '';
    const ms = v.style.length ? [h('h4', {}, V.msH), say(V.msNote), h('ul', { class: 'mx-ms' }, v.style.map((a) => h('li', {},
      h('span', { class: 'mx-ms-l', lang: a.left[L] ? null : 'en' }, a.left[L] || a.left.en),
      h('span', { class: 'mx-ms-track', role: 'img', 'aria-label': `${a.left[L] || a.left.en} ↔ ${a.right[L] || a.right.en}: ${Math.round(a.position)} / 100` },
        h('span', { class: 'mx-ms-dot', style: `left:${Math.max(0, Math.min(100, a.position))}%` })),
      h('span', { class: 'mx-ms-r', lang: a.right[L] ? null : 'en' }, a.right[L] || a.right.en))))] : '';

    const table = h('details', { class: 'mx-tech' }, h('summary', {}, V.tableH),
      h('div', { class: 'mx-table' }, h('table', {}, h('caption', {}, T.domainsH),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, T.domainCol), h('th', { scope: 'col' }, T.observedCol), h('th', { scope: 'col' }, T.coverageCol), h('th', { scope: 'col' }, T.confidenceCol))),
        h('tbody', {}, v.domains.map((x) => h('tr', { class: x.sampled ? '' : 'off' }, h('th', { scope: 'row' }, name(x.id)),
          x.sampled ? [h('td', {}, pct(x.observed)), h('td', {}, pct(x.coverage)), h('td', {}, pct(x.confidence))] : h('td', { colspan: '3' }, T.notMeasured)))))),
      say(T.measuresExplain));
    const fallback = L === 'uk' && v.domains.some((x) => x.aspects.some((a) => !a.label.uk));
    return h('section', { class: 'mx-visual', 'aria-labelledby': 'mx-vis-h' },
      h('h3', { id: 'mx-vis-h' }, V.ringsH), rings,
      h('h3', {}, V.domainsH), top.length ? tabs : '', barsView, radarView, top.length ? say(V.drawerHint) : '',
      cc, ms, fallback ? say(T.statementsEn) : '', table);
  }

  // the celebration: a one-line banner above the card, a gold and emerald burst (canvas, never blocks a click, gone after
  // about 2.8 s) and a pulse around the card; with reduced motion, a still gold border instead of any movement
  function celebrate(box, mode) {
    const line = mode === 'deep' ? V.celebrateDeep : mode === 'standard' ? V.celebrateStandard : mode === 'custom' ? '' : V.celebrateExpress;   // Custom: the burst only (owner, 25 Dec 2026)
    if (!box) return;
    if (line) box.prepend(h('p', { class: 'mx-celebrate-line', role: 'status' }, line));
    box.classList.add('mx-celebrate');
    if (reducedMotion()) { box.classList.add('mx-still'); return; }
    const cv = h('canvas', { class: 'mx-burst', 'aria-hidden': 'true' });
    document.body.append(cv);
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const COLORS = ['#EAB308', '#FACC15', '#F59E0B', '#10B981', '#34D399'];
    const ox = W / 2, oy = Math.min(H * 0.38, 320);
    const parts = Array.from({ length: W < 500 ? 90 : 150 }, (_, i) => {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 7;
      return { x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, c: COLORS[i % COLORS.length], r: 2 + Math.random() * 3, helix: i % 6 === 0, ph: Math.random() * 6 };
    });
    const t0 = performance.now(), LIFE = 2800;
    const frame = (t) => {
      const k = (t - t0) / LIFE;
      if (k >= 1) { cv.remove(); box.classList.remove('mx-celebrate'); return; }
      g.clearRect(0, 0, W, H); g.globalAlpha = Math.max(0, 1 - k * k);
      for (const p of parts) {
        p.vy += 0.16; p.vx *= 0.985; p.x += p.vx; p.y += p.vy;
        g.fillStyle = p.c;
        if (p.helix) {   // a small turning base pair: two dots on a rung
          const w = 7 * Math.cos(p.ph + k * 14);
          g.strokeStyle = p.c; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p.x - w, p.y - 4); g.lineTo(p.x + w, p.y + 4); g.stroke();
          g.beginPath(); g.arc(p.x - w, p.y - 4, 2.2, 0, 7); g.arc(p.x + w, p.y + 4, 2.2, 0, 7); g.fill();
        } else { g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // M6: the consultation button in the private report (all modes), right after what to improve. The variant is fixed per
  // attempt by the server: 'a' opens the consultation section of the home page, 'b' the page for assessment finishers.
  // Both offer the free intro call. The click is counted (anonymous, with the variant) before the new tab opens.
  function consultBlock(id, d, domain) {
    if (!d.consult) return '';
    const basis = d.v2 && d.v2.consult ? d.v2.consult.basis : null;   // RCA H5: 'finding' (corroborated) or 'topic' (the person's own)
    const v = d.consult.variant === 'b' ? 'b' : 'a';
    const href = v === 'b' ? `${cfg.consultPage}?src=mdna_report&v=b` : `${cfg.home}?src=mdna_report&v=a#consult`;
    const go = h('a', { class: 'btn', href, target: '_blank', rel: 'noopener', 'data-variant': v, onclick: () => {
      try { fetch(`${API}/attempts/${id}/consult`, { method: 'POST', credentials: 'same-origin', keepalive: true }); } catch (e) { /* the link still opens */ }
      try { window.__send && window.__send('consult_click', { e: `a=${id} mode=${MODE} v=${v} basis=${basis || ''}` }); } catch (e) { /* tracking only */ }
    } }, T.consultBtn);
    return h('section', { class: 'mx-consult', 'aria-labelledby': 'mx-consult-h' },
      h('h3', { id: 'mx-consult-h' }, basis === 'finding' ? T.consultFindingH : basis === 'topic' ? T.consultTopicH : domain ? fmt(T.consultH, { domain }) : T.consultHNone),
      say(basis === 'finding' ? T.consultFindingText : basis === 'topic' ? T.consultTopicText : T.consultText, 'mx-consult-text'), h('p', {}, go));
  }

  // A visitor types the name to show on a certificate (the owner's comes from the server); sent with the consent.
  function nameField(id) {
    if (IS_OWNER) return { node: '', value: () => undefined };
    const input = h('input', { type: 'text', id, name: 'name', autocomplete: 'name', maxlength: '80', required: true });
    return { node: h('p', {}, h('label', { for: id }, T.certName), ' ', input), value: () => input.value, input };
  }
  const certError = (box, r) => box.append(say(r.status === 400 && r.data.error === 'name_required' ? T.certNameNeeded : T.error, 'note mx-err'));

  function certBlock(id) {
    const box = h('section', { class: 'mx-cert-block', 'aria-labelledby': 'mx-cert-h' });
    const consent = h('input', { type: 'checkbox', id: 'mx-consent' });
    const name = nameField('mx-cert-name');
    const btn = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
      if (name.input && !name.value().trim()) { name.input.focus(); return; }
      if (!consent.checked) { consent.focus(); return; }
      btn.disabled = true;
      const r = await api('POST', `/attempts/${id}/certificate`, { consent: true, name: name.value() });
      if (r.status !== 200) { btn.disabled = false; return certError(box, r); }
      if (r.data.status !== 'ready') return box.replaceChildren(h('h3', { id: 'mx-cert-h' }, T.certH), say(T.certNone));
      try { window.__send && window.__send('share_certificate', { e: `a=${id}` }); } catch (e) { /* tracking only */ }   // the certificate form itself, not the card data the report loads
      const c = r.data;
      const date = new Date(c.date).toLocaleDateString(L === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'long' });
      box.replaceChildren(h('h3', { id: 'mx-cert-h' }, T.certH), h('article', { class: 'mx-cert' },
        h('p', { class: 'mx-cert-t' }, T.certTitle), h('p', { class: 'mx-cert-n' }, tx(c.name)), h('p', { class: 'note' }, `${T.dateLabel}: ${date}`),
        h('ul', {}, c.claims.map((x) => h('li', {}, tx(x)))),
        h('p', { class: 'note' }, T.certNotice), h('p', { class: 'note' }, h('a', { href: (c.entry && c.entry[L]) || location.pathname }, T.certEntry))));
    } }, T.certBtn);
    box.append(h('h3', { id: 'mx-cert-h' }, T.certH), name.node, h('p', {}, h('label', { for: 'mx-consent' }, consent, ' ', T.certConsent)), h('p', {}, btn));
    return box;
  }

  // ---------------------------------------------------------------- report V2 (plan express-24-v2, or a preview for V1 attempts)
  function v2Slot(id) {
    const slot = h('section', { class: 'mx-v2-slot' });
    const btn = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
      btn.disabled = true;
      const r = await api('GET', `/attempts/${id}/report?locale=${L}&v=2`);
      if (r.status !== 200 || !r.data.v2) { btn.disabled = false; return slot.append(say(T.error, 'note mx-err')); }
      slot.replaceChildren(...renderV2(id, r.data));
      if (r.data.v2.copy && r.data.v2.copy.pending) awaitCopy(id, slot);
      slot.querySelector('h2')?.focus();
    } }, T.showV2);
    slot.append(h('p', {}, btn));
    return slot;
  }

  // Where the evidence came from: main answers vs reviewed supporting/weakening signals in the same answers, the
  // capability layer those signals measure, and criteria seen only as a signal (they need a follow-up question).
  function evidenceSources(t) {
    if (!t.evidence) return '';
    const only = t.secondary_only || [];
    return h('div', { class: 'mx-src' },
      say(fmt(T.evidenceSources, { p: t.evidence.primary, s: t.evidence.secondary, w: t.evidence.secondary_weakening })),
      t.capability && t.capability.coverage ? say(fmt(T.capabilityLine, { c: pct(t.capability.coverage), f: pct(t.capability.confidence) })) : '',
      only.length ? [h('h4', {}, T.secondaryOnlyH), say(T.secondaryOnlyNote),
        h('ul', { class: 'mx-find' }, only.map((f) => h('li', {}, h('span', { lang: 'en' }, f.statement), h('span', { class: 'note' }, ` · ${f.observed}%`))))] : '');
  }

  // M6.2 (owner review): report cards stay clean for everyone; raw evidence ids are listed only in the owner's audit drawer
  const audit = () => '';
  // the owner's audit drawer: every raw evidence id and the themes that did not qualify (English: an owner tool)
  function ownerAudit(v) {
    const row = (label, ids) => (ids && ids.length ? h('li', { class: 'note' }, `${label}: ${ids.join(', ')}`) : '');
    return h('details', { class: 'mx-tech' }, h('summary', {}, 'Owner audit IDs'), h('ul', { class: 'mx-find' },
      v.strengths.map((x, i) => row('S' + (i + 1) + ' ' + x.unit, x.evidence_ids)),
      v.development ? row('D1 ' + v.development.unit, v.development.evidence_ids) : '',
      v.themes.map((t) => row(`Theme ${t.id}${t.eligible ? '' : ' (not qualified)'}`, t.evidence_ids.length ? t.evidence_ids : ['-']))));
  }
  function renderV2(id, d) { return renderV2Parts(id, d).flat(2).filter((x) => x !== ''); }
  function renderV2Parts(id, d) {
    const v = d.v2, c = v.copy || {};
    const scen = (n) => (n > 1 ? fmt(T.manyScenarios, { n }) : T.oneScenario);
    const byId = Object.fromEntries(v.technical.domains.map((x) => [x.id, x]));
    // "Question 5, 24": the questions in the order the person saw them (internal ids are for the owner's audit view only)
    const qref = (f) => (f.questions && f.questions.length ? ' · ' + fmt(f.questions.length > 1 ? T.questionRefN : T.questionRef1, { n: f.questions.join(', ') }) : '');
    const plain = (f) => (f.label && f.label[L]) || (L === 'en' ? f.statement : '');
    const strengths = v.strengths.length ? h('ol', { class: 'mx-strengths' }, v.strengths.map((s, i) => {
      const txt = (c.strengths || [])[i];
      return h('li', {}, h('p', { 'data-copy': 'S' + (i + 1) }, txt ? tx(txt) : plain(s)), h('p', { class: 'note' }, `${domainName(byId[s.domain])} · ${scen(s.scenarios)}${qref(s)}${audit(s.evidence_ids)}`));
    })) : say(T.noStrengths);
    const dev = v.development ? h('div', { class: 'mx-dev' }, h('p', { 'data-copy': 'D1' }, c.development ? tx(c.development) : plain(v.development)),
      v.development.recheck ? h('p', { class: 'note' }, T.recheckNote) : '', h('p', { class: 'note' }, `${domainName(byId[v.development.domain])}${qref(v.development)}${audit(v.development.evidence_ids)}`)) : '';
    const summary = h('p', { class: 'mx-summary', 'data-copy': 'summary', hidden: c.summary && tx(c.summary) ? null : '' }, c.summary ? tx(c.summary) : '');
    const tm = v.time || {};
    // users see the themes they reached, named in the page language; the owner also sees the rest and the ids
    const themeName = (t) => (t.name && t.name[L]) || (T.themeNames && T.themeNames[t.id]) || tx(t);
    const shownThemes = v.themes.filter((t) => t.eligible);   // M6.2: qualified themes only, for everyone
    const themes = shownThemes.length ? h('ul', { class: 'mx-find' }, shownThemes.map((t) => h('li', {}, themeName(t),
      t.eligible ? h('span', { class: 'note' }, ` · ${scen(t.scenarios)}${audit(t.evidence_ids)}`) : ''))) : '';
    const tech = h('details', { class: 'mx-tech' }, h('summary', {}, T.techH),
      h('dl', { class: 'mx-head' },
        h('div', {}, h('dt', {}, T.observed), h('dd', {}, pct(v.technical.headline.observed))),
        h('div', {}, h('dt', {}, T.coverageM), h('dd', {}, pct(v.technical.headline.coverage))),
        h('div', {}, h('dt', {}, T.confidenceM), h('dd', {}, pct(v.technical.headline.confidence)))),
      say(T.measuresExplain),
      evidenceSources(v.technical),
      h('div', { class: 'mx-table' }, h('table', {}, h('caption', {}, T.domainsH),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, T.domainCol), h('th', { scope: 'col' }, T.observedCol), h('th', { scope: 'col' }, T.coverageCol), h('th', { scope: 'col' }, T.confidenceCol))),
        h('tbody', {}, v.technical.domains.map((x) => h('tr', { class: x.sampled ? '' : 'off' }, h('th', { scope: 'row' }, domainName(x)),
          x.sampled ? [h('td', {}, pct(x.observed)), h('td', {}, pct(x.coverage)), h('td', {}, pct(x.confidence))] : h('td', { colspan: '3' }, T.notMeasured)))))),
      IS_OWNER && v.technical.lows.length ? [h('h4', {}, T.improveH), h('ul', { class: 'mx-find' }, v.technical.lows.map((f) => h('li', {}, h('span', { lang: 'en' }, f.statement),
        h('span', { class: 'note' }, ` · ${domainName(byId[f.domain])} · ${f.observed}% · ${scen(f.scenarios)}${f.recheck ? ' · ' + T.recheckNote : ''}`))))] : '');
    // M5.4 (owner, 30 Nov 2026): the final result and its share tools first, then the private report, then the details
    return [
      h('div', { class: 'mx-line' }, h('h2', { tabindex: '-1' }, v.preview ? T.showV2.replace(/^Show |^Показати /, '') : T.reportTitle),
        h('p', { class: 'mx-breadth' }, fmt(T.breadth, { n: v.breadth.domains_sampled, t: v.breadth.domains_total, q: v.breadth.answered }))),
      v.preview ? '' : enNote(d.content_locale),
      v.preview ? say(T.previewNote) : '',
      d.mode === 'standard' ? say(T.standardV2Note) : '',
      certV2Block(id, v.preview, d.card),
      h('h3', {}, T.strengthsV2H), summary, strengths,
      growthBlock(d, dev),
      v.preview ? '' : consultBlock(id, d, v.development ? domainName(byId[v.development.domain]) : null),
      themes ? [h('h3', {}, IS_OWNER ? T.themesH : (T.themesUserH || T.themesH)), themes] : '',
      // M6.8: the visual-first section (rings, domain bars and radar, capabilities, style, the numeric table on click)
      !v.preview && d.visual ? visualBlock(d) : d.mode === 'standard' ? difficultyBlock(d) : '',
      h('h3', {}, T.timingH),
      h('ul', { class: 'mx-find' },
        h('li', {}, `${T.activeTime}: ${dur(tm.active_ms)}`), IS_OWNER ? h('li', {}, `${T.pausedTime}: ${dur(tm.paused_ms)}`) : '',
        h('li', {}, `${T.elapsedTime}: ${dur(tm.elapsed_ms)}`), IS_OWNER ? h('li', {}, `${T.unclassified}: ${dur(tm.unclassified_ms)}`) : ''),
      // the technical view (framework percentages, criteria, ids) is the owner's audit view; visitors get the method in brief
      IS_OWNER ? [tech, ownerAudit(v)] : h('details', { class: 'mx-tech' }, h('summary', {}, T.howH), say(T.howText)),
      // M6.5: nothing is shown while the AI text is being prepared (the line appears when it is ready)
      h('p', { class: 'note', 'data-copy': 'wording', hidden: c.pending ? '' : null }, c.pending ? '' : c.source === 'gemini' ? T.wordingAi : T.wordingTpl),
      v.preview ? '' : codeBox(id, true),
    ];
  }

  // The AI text is drafted in the background (RCA H4): the report first shows the reviewed wording, then asks again a few
  // times and swaps the AI text into the same places when it is ready. Nothing else on the page moves or re-renders.
  function awaitCopy(id, root, tries = 0) {
    if (tries >= 8) { const w = root.querySelector('[data-copy="wording"]'); if (w) { w.textContent = T.wordingTpl; w.hidden = false; } return; }
    setTimeout(async () => {
      try {
        const r = await api('GET', `/attempts/${id}/report?locale=${L}`);
        const c = r.status === 200 ? (r.data.v2 || {}).copy : null;
        if (!c || c.pending) return awaitCopy(id, root, tries + 1);
        if (c.source === 'gemini') {
          const put = (k, o) => { const n = root.querySelector(`[data-copy="${k}"]`); if (n && o && tx(o)) { n.textContent = tx(o); n.hidden = false; } };
          put('summary', c.summary);
          (c.strengths || []).forEach((o) => put(o.id, o));
          put('D1', c.development);
        }
        const w = root.querySelector('[data-copy="wording"]'); if (w) { w.textContent = c.source === 'gemini' ? T.wordingAi : T.wordingTpl; w.hidden = false; }
      } catch (e) { awaitCopy(id, root, tries + 1); }
    }, [4000, 6000, 8000, 10000, 15000, 20000, 25000, 30000][tries]);   // about 2 minutes: a slow draft is retried on the server
  }

  // Final result card (M2): the Worker decides the card type (strong, peak or zero) and sends titles in every tone;
  // the person picks a tone here and the choice is saved (POST /tone). The card is not called a certificate.
  // given: { consented, name } from the report - after the first consent the card opens again without the form (M5.4)
  function certV2Block(id, preview, given) {
    const box = h('section', { class: 'mx-cert-block mx-cert-top' });
    // M5.7: too few answers for a final result: say so at once
    if (given && given.possible === false) {
      // M6.0b: no dead end; the attempt can be reopened and continued where it stopped (the server allows it only while no
      // card exists and questions are left)
      const cont = h('button', { class: 'btn', type: 'button', onclick: async () => {
        cont.disabled = true;
        const r = await api('POST', `/attempts/${id}/reopen`, {});
        if (r.status === 200) { location.hash = '#a=' + id; return; }
        cont.remove();
      } }, T.continueScan);
      const canGo = !preview && given.continuable !== false;   // Che: no Continue once every question is closed
      box.append(h('h3', {}, T.certV2H), say(fmt(T.notEnough, { n: given.needed, q: given.answered ?? '' })), canGo ? say(T.continueScanText) : say(T.planClosed, 'note'), canGo ? h('p', {}, cont) : '');
      return box;
    }
    // M6.4 (owner, 3 Dec 2026): the card shows at once, with no button and no consent wall. The name is typed under the
    // card (the card follows as the person types) and stored only then; publishing stays a separate click on Share.
    const open = async () => {
      const r = await api('POST', `/attempts/${id}/certificate${preview ? '?v=2' : ''}`, { consent: true });
      if (r.status !== 200) return box.replaceChildren(h('h3', {}, T.certV2H), say(T.error, 'note mx-err'));
      const c = r.data;
      if (c.status !== 'ready') return box.replaceChildren(h('h3', {}, T.certV2H),
        say(c.status === 'not_enough_answers' ? fmt(T.notEnough, { n: c.needed, q: c.context.questions }) : T.error));
      // M6.3: the on-page preview is the square award (what most people share), with a Square | Wide toggle
      let layout = 'square';
      const named = () => IS_OWNER || !!tx(c.name).trim();
      let pubQr = null;   // M6.6: the preview shows the same QR code as the exports (start page, or the public page)
      const draw = () => cardSvg(c, c.tone, { layout, theme: siteTheme(), ...(pubQr ? { qr: pubQr } : {}), ...(named() ? {} : { name: T.cardNamePh, placeholder: true }) });
      let svg = draw();
      const card = h('div', { class: 'mx-card' + (layout === 'square' ? ' sq' : '') }, svg);
      const redraw = () => { svg = draw(); card.replaceChildren(svg); };
      onTheme(() => { if (card.isConnected) redraw(); });
      const lay = h('div', { class: 'mx-lay', role: 'group', 'aria-label': T.layoutLabel }, ['square', 'wide'].map((l) => h('button', { type: 'button', class: 'mx-lay-b' + (l === layout ? ' on' : ''), 'aria-pressed': String(l === layout), onclick: (e) => {
        layout = l; redraw(); card.classList.toggle('sq', l === 'square');
        lay.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === e.target); b.setAttribute('aria-pressed', String(b === e.target)); });
      } }, l === 'square' ? T.layoutSquare : T.layoutWide)));
      let share = null;
      const nameBox = nameEditor(id, c, preview, redraw, () => share && share.refresh());
      share = preview || MODE === 'standard' ? null : shareBlock(id, c, () => layout, nameBox, (url) => { if (url !== pubQr) { pubQr = url; redraw(); } });
      if (!window.qrcode) loadQr().then(redraw).catch(() => null);   // public link and share tools: plan V2 attempts only
      const tones = c.kind === 'speedrun' ? '' : h('fieldset', { class: 'mx-tones' }, h('legend', {}, T.toneLegend), h('div', { class: 'mx-tone-pills' }, c.tones.map((t) => h('label', {},
        h('input', { type: 'radio', name: 'mx-tone', value: t.id, checked: t.id === c.tone, onchange: async () => {
          c.tone = t.id; redraw();
          await api('POST', `/attempts/${id}/tone`, { tone: t.id });
          if (share) share.refresh();
        } }), ' ', T['tone_' + t.id] || t.label))));
      const save = async (theme) => {
        if (!(await nameBox.ensure())) return;
        await loadQr().catch(() => null);
        try { window.__send && window.__send('share_download_png', { e: `a=${id} ${layout}` }); } catch (e) { /* tracking only */ }
        pngOf(cardSvg(c, c.tone, { layout, theme }), layout === 'square' ? 1080 : 1200, layout === 'square' ? 1080 : 630).then((b) => saveBlob(b, `managerial-dna-${c.date.slice(0, 10)}-${layout}${fileTheme(theme)}.png`));
      };
      const otherDl = h('button', { class: 'btn ghost', type: 'button', onclick: () => save(otherTheme()) }, otherThemeLabel());
      onTheme(() => { otherDl.textContent = otherThemeLabel(); });
      const dl = share ? share.el : h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => save(siteTheme()) }, T.downloadPng || T.download), ' ', otherDl);
      // M6.5 #10: the Speedrunner card says why and offers a real round
      const again = c.kind === 'speedrun' ? h('div', { class: 'mx-speed' }, say(T.speedrunText), h('p', {}, h('button', { class: 'btn', type: 'button', onclick: async (ev) => {
        ev.target.disabled = true;
        const r2 = await newAttempt(MODE === 'standard' ? { locale: L, plan: 'standard-90-v1' } : { locale: L });
        if (r2.status === 200) { keepCode(r2.data); location.hash = '#a=' + r2.data.attempt_id; } else ev.target.disabled = false;
      } }, T.speedrunAgain))) : '';
      const ev = (c.domains || []).filter((d) => d.evidence_ids.length);
      box.replaceChildren(h('div', { class: 'mx-line' }, h('h3', {}, T.certV2H), lay), card, again, nameBox.el, tones, dl, saveBox('result'),
        IS_OWNER && ev.length ? h('details', { class: 'mx-tech' }, h('summary', {}, 'Owner audit IDs (card)'), h('ul', { class: 'mx-find' }, ev.map((d) => h('li', { class: 'note' }, `${domainName(d)} · ${T.evidence}: ${d.evidence_ids.join(', ')}`)))) : '');
      if (CELEB_NOW === id && c.kind !== 'speedrun') { CELEB_NOW = null; celebrate(box, MODE); }   // M6.8
    };
    box.append(h('h3', {}, T.certV2H), say(T.loading));
    open();
    return box;
  }

  // M6.4: the name under the card. Typing redraws the card at once; the name is saved after a short pause or when the field
  // is left (2-80 letters, the server's rule). ensure() is called before a download or a public link: it asks for the name
  // when there is none and waits for a save in progress.
  const NAME_OK = /^[\p{L}\p{M}][\p{L}\p{M} .'\u2019-]{1,79}$/u;
  function nameEditor(id, c, preview, redraw, saved) {
    if (IS_OWNER) return { el: '', ensure: async () => true, input: null };
    let last = tx(c.name) || '', timer = null, saving = null;
    const input = h('input', { type: 'text', id: 'mx-cert-name2', name: 'name', autocomplete: 'name', maxlength: '80', placeholder: T.cardNamePh, value: last });
    const note = h('p', { class: 'note mx-name-status', role: 'status' });
    const clean = () => input.value.trim().replace(/\s+/g, ' ');
    const save = () => {
      clearTimeout(timer);
      const v = clean();
      if (!v || v === last) return saving || Promise.resolve(!!last);
      if (!NAME_OK.test(v)) { note.textContent = T.certNameNeeded; return Promise.resolve(false); }
      saving = api('POST', `/attempts/${id}/certificate${preview ? '?v=2' : ''}`, { consent: true, name: v }).then((r) => {
        saving = null;
        if (r.status !== 200) { note.textContent = T.certNameNeeded; return false; }
        last = v; note.textContent = T.nameSaved; saved();
        return true;
      });
      return saving;
    };
    input.addEventListener('input', () => { c.name = { en: input.value.trim() }; note.textContent = ''; redraw(); clearTimeout(timer); timer = setTimeout(save, 1200); });
    input.addEventListener('change', save);
    const ensure = async () => {
      if (!clean()) { note.textContent = T.nameNeeded; input.focus(); return false; }
      return save();
    };
    const el = h('div', { class: 'mx-name' }, h('label', { for: 'mx-cert-name2' }, T.certName), input, note, say(T.nameNote, 'note'));
    return { el, ensure, input };
  }

  // Final result card, drawn as SVG (shown inline) and exported to PNG through a canvas. Layouts: 'wide' 1200x630
  // (LinkedIn, X, Slack, link previews) and 'square' 1080x1080 (Telegram, mobile). With a public link the card also
  // carries a QR code of that link and the short address; opts.name replaces the name (initials on a public card).
  const NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, text) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; }
  function wrap(text, max) { const out = []; let cur = ''; for (const w of String(text).split(/\s+/)) { if ((cur + ' ' + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out; }
  // M5.2: card text is wrapped by its measured width (not by characters: Ukrainian and bold text are wider), with a 4%
  // margin for the font the image is finally drawn with, and every box is clipped, so no text can reach the next box.
  let mctx = null;
  const textW = (t, size, weight) => { mctx ||= document.createElement('canvas').getContext('2d'); mctx.font = `${weight} ${size}px ${FONT}`; return mctx.measureText(t).width * 1.04; };
  function wrapPx(text, size, weight, maxW) {
    const out = []; let cur = '';
    for (const w of String(text).split(/\s+/).filter(Boolean)) { const next = cur ? cur + ' ' + w : w; if (cur && textW(next, size, weight) > maxW) { out.push(cur); cur = w; } else cur = next; }
    if (cur) out.push(cur);
    return out;
  }
  function balancedPx(text, size, weight, maxW) {   // as few lines as wrapPx, with even lengths (no orphan word)
    const n = wrapPx(text, size, weight, maxW).length; if (n < 2) return wrapPx(text, size, weight, maxW);
    let lo = maxW / (n + 1), hi = maxW;
    while (hi - lo > 2) { const mid = (lo + hi) / 2; if (wrapPx(text, size, weight, mid).length <= n) hi = mid; else lo = mid; }
    return wrapPx(text, size, weight, hi);
  }
  let clipSeq = 0;
  const LEVEL = { confirmed: 'levelConfirmed', observed: 'levelObserved', supporting: 'levelSupporting', peak: 'levelPeak' };
  const FONT = 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const SHORT_URL = L === 'uk' ? 'mykola.pp.ua/uk/challenge/express' : 'mykola.pp.ua/challenge/express';
  const START_QR = 'https://' + SHORT_URL + '/?src=qr';   // M6.6: the production start page, also on previews and local PNGs   // M6.5: the card's own language
  // card labels: the short card form (cardLevel*, Anty M5.2) or the report label without '· Express' (the header says Express)
  const short = (key) => T['card' + key[0].toUpperCase() + key.slice(1)] || String(T[key]).replace(/\s*·\s*(Express|Експрес)$/, '');
  // M5.3: on the Ukrainian page the card is Ukrainian (titles_uk from the Worker; English when a title is missing)
  const ukT = (uk, en) => (L === 'uk' && uk) || en;
  const cardItems = (c, tone) => (c.kind === 'zero' || c.kind === 'speedrun'   // M6.5: the Speedrunner card has the zero card's shape
    ? [{ title: ukT(c.titles_uk?.[tone]?.title, c.titles[tone].title), level: short(c.kind === 'speedrun' ? 'levelSpeedrun' : 'levelZero'), sub: ukT(c.titles_uk?.[tone]?.note, c.titles[tone].note) }]
    // M5.5: the praise line under the title (the title already names the domain); older cards without it show the domain
    : c.domains.map((d) => ({ title: ukT(d.titles_uk?.[tone], d.titles[tone]), level: short(LEVEL[d.level]), sub: (d.praise && ukT(d.praise.uk, d.praise.en)) || domainName(d), domain: domainName(d) })));
  function qrNode(text, x, y, size) {   // white tile with the QR code (quiet zone of 4 modules)
    const g = s('g', {});
    g.append(s('rect', { x, y, width: size, height: size, rx: 8, fill: '#ffffff', stroke: CK.qrEdge }));
    if (!window.qrcode) return g;   // M6.6: the library is still loading: the tile keeps its place, the code follows on redraw
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), cell = size / (n + 8);
    for (let r = 0; r < n; r++) for (let c0 = 0; c0 < n; c0++) {
      if (!q.isDark(r, c0)) continue;
      let c1 = c0; while (c1 + 1 < n && q.isDark(r, c1 + 1)) c1++;
      g.append(s('rect', { x: x + (c0 + 4) * cell, y: y + (r + 4) * cell, width: (c1 - c0 + 1) * cell + 0.3, height: cell + 0.3, fill: '#0b1020' }));
      c0 = c1;
    }
    return g;
  }
  // M5.8 (Anty, owner's LinkedIn mobile check): a shared card is mostly seen on a phone, about a third of its size.
  // Square (1080): strengths stacked as full-width rows, title 40, badge 24, praise 28. Wide (1200x630, link previews):
  // tight margins, three columns, title 30, badge 22, praise 22. High-contrast text; every box is clipped (M5.2).
  // M6.2 (owner review): the square card reads as a collectible award: slate frame + gold hairline with corner brackets,
  // a soft spotlight behind the header and a vector gold seal (brand ring, 18 dots, star). Pure SVG, no assets.
  // 11 Dec 2026 (owner): a light format of the award for people who use the light theme. cardSvg picks the palette
  // (opts.theme); prestige and scopeStrip read it. The stored link-preview images stay dark.
  // 16 Dec 2026 (owner): the light palette redrawn in the site's light design; the dark one is unchanged.
  const CARD_DARK = { bg0: '#05080F', bg1: '#0B111E', grid: '#1E293B', gridOp: '.55', frame: '#1E293B', bracket: '#00E5FF', brand: '#00E5FF',
    name: '#ffffff', ph: '#64748b', box: '#0B111E', boxStroke: '#1E293B', bar: '#F59E0B', title: '#ffffff', gold: '#fbbf24', goldSoft: '#fde68a',
    sub: '#e6edf3', ctx: '#cbd5e1', date: '#94a3b8', seal: '#0b1020', spot: '.16', spotColor: '#60a5fa', band: '#ffffff', bandOp: '.03', bandStroke: null,
    num: null, strand: '#64748b', rung: '#334155', strong: '#10b981', confirmed: null, frameGoldOp: '.45', qrEdge: 'none' };
  // 16 Dec 2026 (owner): the light award redrawn in the site's light design (white paper, slate hairlines, the cobalt
  // accent of the site, a deeper gold that reads on white). Cobalt carries the structure, gold only the award marks.
  const CARD_LIGHT = { bg0: '#F8FAFC', bg1: '#EDF2F7', grid: '#DCE5EE', gridOp: '.8', frame: '#CBD5E1', bracket: null, topBar: '#0284C7', shadow: true, brand: '#0284C7',
    name: '#090D16', ph: '#94A3B8', box: '#FFFFFF', boxStroke: '#CBD5E1', bar: '#0284C7', title: '#090D16', gold: '#A16207', goldSoft: '#CA8A04',
    sub: '#334155', ctx: '#334155', date: '#52637A', seal: '#FFFBEB', spot: '.08', spotColor: '#0284C7', band: '#0284C7', bandOp: '.05', bandStroke: '#CBD5E1',
    num: '#0284C7', strand: '#94A3B8', rung: '#CBD5E1', strong: '#059669', confirmed: '#CA8A04', frameGoldOp: '.35', qrEdge: '#CBD5E1' };
  let CK = CARD_DARK;
  const siteTheme = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  const otherTheme = () => (siteTheme() === 'light' ? 'dark' : 'light');
  const otherThemeLabel = () => (siteTheme() === 'light' ? (L === 'uk' ? 'Темна версія' : 'Dark version') : (L === 'uk' ? 'Світла версія' : 'Light version'));
  // run cb whenever the theme switch changes the page (cards on the page are redrawn in the new palette)
  const onTheme = (cb) => new MutationObserver(cb).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const fileTheme = (theme) => (theme === 'light' ? '-light' : '');
  function prestige(svg, defs, W, H, o = {}) {
    const rg = s('radialGradient', { id: 'mxspot', cx: '0.35', cy: '0', r: '0.75' });
    rg.append(s('stop', { offset: '0', 'stop-color': CK.spotColor, 'stop-opacity': CK.spot }), s('stop', { offset: '1', 'stop-color': CK.spotColor, 'stop-opacity': '0' }));
    defs.append(rg);
    svg.append(s('rect', { width: W, height: H, fill: 'url(#mxspot)' }));
    const m = o.m || 34, arm = o.arm || 46, gold = CK.gold;
    svg.append(s('rect', { x: m, y: m, width: W - 2 * m, height: H - 2 * m, rx: '14', fill: 'none', stroke: gold, 'stroke-opacity': CK.frameGoldOp, 'stroke-width': '1' }));
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]])
      svg.append(s('path', { d: `M${x + dx * arm} ${y} H${x} V${y + dy * arm}`, fill: 'none', stroke: gold, 'stroke-width': '3', 'stroke-linecap': 'round' }));
    const cx = o.cx || W - 150, cy = o.cy || 150, r = o.r || 74;
    svg.append(s('circle', { cx, cy, r, fill: CK.seal, 'fill-opacity': '.6', stroke: gold, 'stroke-width': '2.5' }), s('circle', { cx, cy, r: r - 17, fill: 'none', stroke: gold, 'stroke-opacity': '.6', 'stroke-width': '1' }));
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * Math.PI - Math.PI / 2; svg.append(s('circle', { cx: cx + Math.cos(a) * (r - 27), cy: cy + Math.sin(a) * (r - 27), r: '2.4', fill: gold })); }
    // M6.5 (owner): a gold DNA double helix in the seal (vector, no font glyph): two strands and the base pairs between them
    const hh = r * 0.62, hw = r * 0.2, turns = 1.25, N = 28, xAt = (t, ph) => cx + hw * Math.sin(t * 2 * Math.PI * turns + ph), yAt = (t) => cy - hh / 2 + t * hh;
    for (let k = 1; k < 9; k++) { const t = k / 9, a = Math.sin(t * 2 * Math.PI * turns); if (Math.abs(a) < 0.3) continue;
      svg.append(s('line', { x1: xAt(t, 0), y1: yAt(t), x2: xAt(t, Math.PI), y2: yAt(t), stroke: CK.goldSoft, 'stroke-opacity': '.8', 'stroke-width': (r * 0.022).toFixed(1), 'stroke-linecap': 'round' })); }
    for (const ph of [0, Math.PI]) {
      let d = ''; for (let i = 0; i <= N; i++) { const t = i / N; d += (i ? 'L' : 'M') + xAt(t, ph).toFixed(1) + ' ' + yAt(t).toFixed(1); }
      svg.append(s('path', { d, fill: 'none', stroke: gold, 'stroke-width': (r * 0.045).toFixed(1), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    }
    const ar = r - 14, q = Math.SQRT1_2 * ar, arc = s('path', { id: 'mxseal', d: `M ${cx - q} ${cy + q} A ${ar} ${ar} 0 1 1 ${cx + q} ${cy + q}`, fill: 'none' }); defs.append(arc);   // text on 270 degrees over the top
    const k = Math.min(1, r / 74);   // a smaller seal (the wide Express card) keeps the whole ring text
    const t = s('text', { fill: gold, 'font-family': FONT, 'font-size': (11 * k).toFixed(1), 'font-weight': '700', 'letter-spacing': (1.5 * k).toFixed(2) });
    const tp = s('textPath', { href: '#mxseal', startOffset: '50%', 'text-anchor': 'middle' }, T.cardSeal || 'MANAGERIAL DNA · 2026'); t.append(tp); svg.append(t);
  }
  // M6.3 (owner): the gold award design on both formats, and 1-4 traits. Square: 1-3 stacked rows, 4 in a 2x2 grid.
  // Wide (link previews): 1 centred hero box, 2-3 columns, 4 in a 2x2 grid. Boxes are as tall as their content; type
  // grows when there are fewer traits. Every box is clipped (M5.2), so nothing can reach the next one.
  const CARD_TYPE = {   // [title, badge, praise, praise line height, title rows, praise rows]
    square: { 1: [52, 28, 34, 44, 2, 3], 2: [46, 26, 30, 40, 2, 2], 3: [36, 22, 24, 30, 2, 2], 4: [34, 22, 24, 30, 2, 3] },   // 3: smaller since the M6.5 framework strip
    wide: { 1: [46, 26, 30, 38, 2, 3], 2: [36, 24, 26, 34, 2, 3], 3: [30, 22, 22, 28, 3, 4], 4: [28, 20, 20, 26, 1, 2] },
  };
  // M6.5 (owner, with the correction of 3 Dec 2026): the framework behind the result, not a claim that 24 questions
  // tested it all: "Measured against a framework of 18 domains | 36 capabilities | 900 competencies".
  function scopeStrip(svg, x, y, w, wide) {
    const sc = T.scope || [], gold = CK.gold;
    if (!sc.length) return;
    if (!wide) {   // square: a dark-glass band with the lead on the left and three columns
      const hgt = 70, lead = 220, col = (w - lead) / sc.length;
      svg.append(s('rect', { x, y, width: w, height: hgt, rx: '12', fill: CK.band, 'fill-opacity': CK.bandOp, stroke: CK.bandStroke || gold, 'stroke-opacity': CK.bandStroke ? '1' : '.22' }));
      wrapPx(T.scopeLead || '', 17, 400, lead - 28).slice(0, 2).forEach((line, j, all) => svg.append(s('text', { x: x + 20, y: y + hgt / 2 + 6 + (j - (all.length - 1) / 2) * 22, fill: CK.date, 'font-family': FONT, 'font-size': '17' }, line)));
      sc.forEach(([n, label], i) => {
        const x0 = x + lead + i * col, mid = x0 + col / 2;
        svg.append(s('rect', { x: x0, y: y + 14, width: 1, height: hgt - 28, fill: gold, 'fill-opacity': '.3' }));
        svg.append(s('text', { x: mid, y: y + 32, 'text-anchor': 'middle', fill: CK.num || gold, 'font-family': FONT, 'font-size': '27', 'font-weight': '800' }, n));
        svg.append(s('text', { x: mid, y: y + 56, 'text-anchor': 'middle', fill: CK.ctx, 'font-family': FONT, 'font-size': '16' }, label));
      });
      return;
    }
    // wide: a compact block in the footer, right of the DNA bar (left of the QR code when there is one)
    svg.append(s('text', { x, y, fill: CK.date, 'font-family': FONT, 'font-size': '13' }, T.scopeLead || ''));
    const col = w / sc.length;
    sc.forEach(([n, , short], i) => {
      const x0 = x + i * col;
      if (i) svg.append(s('rect', { x: x0 - 6, y: y + 14, width: 1, height: 40, fill: gold, 'fill-opacity': '.3' }));
      svg.append(s('text', { x: x0, y: y + 38, fill: CK.num || gold, 'font-family': FONT, 'font-size': '24', 'font-weight': '800' }, n));
      svg.append(s('text', { x: x0, y: y + 56, fill: CK.ctx, 'font-family': FONT, 'font-size': '12' }, short));
    });
  }
  // The card's DNA (owner, 22 Dec 2026): a double helix with one base pair per domain, drawn in full and quiet; the person's
  // strong answers light it up. One strong scenario lights half of the pair (green), two or more the whole pair (gold),
  // three or more with a brighter glow. lit: strong scenarios per domain, in framework order.
  function dnaStrand(defs, lit, W, H) {
    const g = s('g', { class: 'mx-dna-strand' }), n = lit.length, step = W / n, cy = H / 2, amp = H * 0.4, k = H / 50, id = 'mxdna' + (++clipSeq);
    const wave = (x) => Math.sin((x / step) * Math.PI / 3);        // a full turn every six pairs; pairs sit between the crossings
    const f = s('filter', { id, x: '-200%', y: '-200%', width: '500%', height: '500%' }); f.append(s('feGaussianBlur', { stdDeviation: '4' })); defs.append(f);
    const strand = (sign) => { let d = ''; for (let i = 0; i <= 180; i++) { const x = (i / 180) * W; d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (cy + sign * amp * wave(x)).toFixed(1); }
      return s('path', { d, fill: 'none', stroke: CK.strand, 'stroke-width': (2.2 * k).toFixed(1), 'stroke-linecap': 'round' }); };
    g.append(strand(1), strand(-1));
    lit.forEach((v, i) => {
      const x = (i + 0.5) * step, y = amp * wave(x), c = v >= 2 ? CK.confirmed || CK.gold : CK.strong;
      for (const [sign, on] of [[-1, v >= 1], [1, v >= 2]]) {
        const y1 = cy + sign * y;
        if (on) g.append(s('circle', { cx: x, cy: y1, r: ((v >= 3 ? 9 : 7) * k).toFixed(1), fill: c, opacity: v >= 3 ? '.75' : '.45', filter: `url(#${id})` }));
        g.append(s('line', { x1: x, y1: cy, x2: x, y2: y1, stroke: on ? c : CK.rung, 'stroke-width': ((on ? 5 : 2.6) * k).toFixed(1), 'stroke-linecap': 'round' }));
        g.append(s('circle', { cx: x, cy: y1, r: ((on ? (v >= 3 ? 5.8 : 5) : 2.8) * k).toFixed(1), fill: on ? c : CK.strand }));
      }
    });
    return g;
  }
  function cardSvg(c, tone, opts = {}) {
    CK = opts.theme === 'light' ? CARD_LIGHT : CARD_DARK;
    const square = opts.layout === 'square', W = square ? 1080 : 1200, H = square ? 1080 : 630, name = opts.name || tx(c.name);
    const F = square
      ? { pad: 60, brandY: 96, brand: 26, nameY: 172, name: 58, nameMin: 40, seal: { cx: W - 150, cy: 150, r: 74, m: 34 }, scopeY: 238, top: 322, bottom: 846,
          dna: [850, 76], barW: 826, ctxY: 948, ctx: 24, dateY: 980, date: 22, signY: 1012, sign: 20, qr: [906, 902, 124] }
      : { pad: 44, brandY: 70, brand: 20, nameY: 122, name: 46, nameMin: 30, seal: { cx: W - 104, cy: 84, r: 51, m: 24, arm: 26 }, top: 142, bottom: 464,
          dna: [468, 66], barW: 664, ctxY: 552, ctx: 20, dateY: 575, date: 17, signY: 597, sign: 16, qr: [1066, 490, 94] };
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: String(W), height: String(H), role: 'img', 'aria-label': `${T.certTitle}: ${name}` });
    const g = s('linearGradient', { id: 'mxg', x1: '0', y1: '0', x2: '1', y2: '1' });
    g.append(s('stop', { offset: '0', 'stop-color': CK.bg0 }), s('stop', { offset: '1', 'stop-color': CK.bg1 }));
    const grid = s('pattern', { id: 'mxgrid', width: '64', height: '64', patternUnits: 'userSpaceOnUse' });
    grid.append(s('path', { d: 'M 64 0 L 0 0 0 64', fill: 'none', stroke: CK.grid, 'stroke-width': '1', 'stroke-opacity': CK.gridOp }));
    const defs = s('defs', {}); defs.append(g, grid); svg.append(defs);
    const ins = square ? 20 : 12, fw = W - 2 * ins, fh = H - 2 * ins, bk = 18;
    svg.append(
      s('rect', { width: W, height: H, fill: 'url(#mxg)' }),
      s('rect', { width: W, height: H, fill: 'url(#mxgrid)' }),
      s('rect', { x: ins, y: ins, width: fw, height: fh, fill: 'none', stroke: CK.frame, 'stroke-width': '2' }),
    );
    if (CK.bracket) svg.append(s('path', { d: `M${ins} ${ins + bk} V${ins} H${ins + bk} M${ins + fw - bk} ${ins} H${ins + fw} V${ins + bk} M${ins} ${ins + fh - bk} V${ins + fh} H${ins + bk} M${ins + fw - bk} ${ins + fh} H${ins + fw} V${ins + fh - bk}`, fill: 'none', stroke: CK.bracket, 'stroke-width': '3' }));
    if (CK.topBar) svg.append(s('rect', { x: 0, y: 0, width: W, height: square ? 10 : 8, fill: CK.topBar }));   // the site's accent strip
    if (CK.shadow) { const f = s('filter', { id: 'mxsh', x: '-5%', y: '-10%', width: '110%', height: '130%' }); f.append(s('feDropShadow', { dx: '0', dy: '4', stdDeviation: '8', 'flood-color': '#0F172A', 'flood-opacity': '.08' })); defs.append(f); }
    prestige(svg, defs, W, H, F.seal);   // M6.2/M6.3: certificate-like frame, spotlight and gold seal on both formats
    svg.append(s('text', { x: F.pad, y: F.brandY, fill: CK.brand, 'font-family': FONT, 'font-size': F.brand, 'font-weight': '800', 'letter-spacing': '1.8' }, `${T.cardBrand || 'MANAGERIAL DNA'} · ${(c.mode === 'standard' ? T.cardEditionStd : c.mode === 'deep' ? T.cardEditionDeep : T.cardEdition) || 'EXPRESS'}`));
    let nameSize = F.name;   // a long name gets smaller, never cut off (M5.2); the seal sits at the top right
    const nameRoom = W - 2 * F.pad - (W - F.seal.cx + F.seal.r + 10) + F.pad;
    while (nameSize > F.nameMin && textW(name, nameSize, 800) > nameRoom) nameSize -= 2;
    // M6.4: before the person types a name the card shows a quiet placeholder ("Your name"), never in an export
    svg.append(s('text', { x: F.pad, y: F.nameY, fill: opts.placeholder ? CK.ph : CK.name, 'font-family': FONT, 'font-size': String(nameSize), 'font-weight': '800' }, name));
    if (square) scopeStrip(svg, F.pad, F.scopeY, W - 2 * F.pad, false); else scopeStrip(svg, 736, 512, 306, true);
    const items = cardItems(c, tone), n = Math.max(1, Math.min(4, items.length));
    const [ts, ls, ss, sl, tr, sr] = CARD_TYPE[square ? 'square' : 'wide'][n];
    const padX = square ? 28 : 22, tl = ts + 6;
    const hOf = (it, w) => { const t = Math.min(tr, balancedPx(it.title, ts, 800, w - 2 * padX).length), u = Math.min(sr, wrapPx(it.sub, ss, 400, w - 2 * padX).length);
      return 20 + ts + (t - 1) * tl + ls + 12 + 10 + u * sl + 20; };
    const box = (x, y, w, hgt, it, rows) => {
      const id = 'mxc' + (++clipSeq), inner = w - 2 * padX;
      const clip = s('clipPath', { id }); clip.append(s('rect', { x, y, width: w, height: hgt })); defs.append(clip);
      svg.append(s('rect', { x, y, width: w, height: hgt, fill: CK.box, 'fill-opacity': CK.shadow ? '1' : '.92', stroke: CK.boxStroke, 'stroke-width': '1.5', ...(CK.shadow ? { filter: 'url(#mxsh)' } : {}) }));
      svg.append(s('rect', { x: x, y: y, width: 4, height: hgt, fill: CK.bar }));   // crisp 0px gold accent bar
      const gr = s('g', { 'clip-path': `url(#${id})` }); svg.append(gr);
      const lines = balancedPx(it.title, ts, 800, inner).slice(0, tr);
      lines.forEach((line, j) => gr.append(s('text', { x: x + padX, y: y + 20 + ts + j * tl, fill: CK.title, 'font-family': FONT, 'font-size': ts, 'font-weight': '800' }, line)));
      const top = y + 20 + ts + (Math.max(lines.length, rows || 1) - 1) * tl + ls + 12;
      gr.append(s('text', { x: x + padX, y: top, fill: CK.gold, 'font-family': FONT, 'font-size': ls, 'font-weight': '700' }, wrapPx(it.level, ls, 700, inner)[0] || ''));
      const room = Math.max(1, Math.min(sr, Math.floor((y + hgt - 14 - top) / sl)));
      const subAll = wrapPx(it.sub, ss, 400, inner), sub = subAll.slice(0, room);
      if (subAll.length > room) { let last = sub[room - 1] + '…'; while (last.length > 2 && textW(last, ss, 400) > inner) last = last.slice(0, -2).trimEnd() + '…'; sub[room - 1] = last; }
      sub.forEach((line, j) => gr.append(s('text', { x: x + padX, y: top + 10 + sl * (j + 1) - (sl - ss), fill: CK.sub, 'font-family': FONT, 'font-size': ss }, line)));
    };
    // cells: rows of boxes; each row as tall as its tallest box; the block is centred in the body
    const full = W - 2 * F.pad, gap = square && n === 3 ? 14 : 20, area = F.bottom - F.top;
    const rowsOf = square ? (n === 4 ? [[0, 1], [2, 3]] : items.slice(0, n).map((_, i) => [i])) : (n === 4 ? [[0, 1], [2, 3]] : [items.slice(0, n).map((_, i) => i)]);
    const plan = rowsOf.map((r) => { const w = r.length === 1 && !square && n === 1 ? Math.min(full, 860) : (full - (r.length - 1) * gap) / r.length;
      const titleRows = Math.max(...r.map((i) => balancedPx(items[i].title, ts, 800, w - 2 * padX).slice(0, tr).length));
      return { r, w, titleRows, h: Math.max(...r.map((i) => hOf(items[i], w))) }; });
    let total = plan.reduce((a, p) => a + p.h, 0) + (plan.length - 1) * gap;
    // M6.5b: the Speedrunner card gets a gold lightning bolt above its box, so the body is balanced, not half empty
    const bolt = c.kind === 'speedrun' ? (square ? 190 : 104) : 0, boltGap = bolt ? (square ? 28 : 14) : 0;
    const k = total + bolt + boltGap > area ? (area - bolt - boltGap) / total : 1; total *= k;
    let y = F.top + (area - total - bolt - boltGap) / 2;
    if (bolt) {
      const bw = bolt * 0.6, bx = W / 2 - bw / 2, P = (px, py) => `${(bx + px * bw).toFixed(1)} ${(y + py * bolt).toFixed(1)}`;
      svg.append(s('path', { d: `M${P(0.62, 0)} L${P(0.05, 0.58)} L${P(0.45, 0.58)} L${P(0.3, 1)} L${P(0.95, 0.38)} L${P(0.55, 0.38)} Z`, fill: CK.gold, stroke: CK.goldSoft, 'stroke-width': '2', 'stroke-linejoin': 'round' }));
      y += bolt + boltGap;
    }
    for (const p of plan) {
      const rowW = p.r.length * p.w + (p.r.length - 1) * gap, x0 = F.pad + (full - rowW) / 2;
      p.r.forEach((i, j) => box(x0 + j * (p.w + gap), y, p.w, p.h * k, items[i], p.r.length > 1 ? p.titleRows : 1));
      y += p.h * k + gap;
    }
    // footer: the person's DNA, what the result rests on (answers: owner guardrail), date and address, signature
    const lit = c.dna_strong || (c.dna || []).map((x) => ({ strong: 1, confirmed: 2, mastered: 3, apex: 3 })[x] || 0);
    if (lit.length) { const dg = dnaStrand(defs, lit, F.barW, F.dna[1]); dg.setAttribute('transform', `translate(${F.pad} ${F.dna[0]})`); svg.append(dg); }
    const date = new Date(c.date).toLocaleDateString(L === 'uk' ? 'uk-UA' : 'en-GB', { dateStyle: 'long' });
    svg.append(s('text', { x: F.pad, y: F.ctxY, fill: CK.ctx, 'font-family': FONT, 'font-size': F.ctx }, fmt((c.mode === 'standard' && T.certContextStd) || (c.mode === 'deep' && T.certContextDeep) || T.certContext, { q: c.context.questions, d: c.context.domains_sampled, t: c.context.domains_total })));
    svg.append(s('text', { x: F.pad, y: F.dateY, fill: CK.date, 'font-family': FONT, 'font-size': F.date }, `${date} · ${SHORT_URL}`));
    svg.append(s('text', { x: F.pad, y: F.signY, fill: CK.gold, 'fill-opacity': '.85', 'font-family': FONT, 'font-size': F.sign, 'font-style': 'italic' }, T.cardSignature || ''));
    // M6.6 (owner review, Anty entry 38): every card carries a QR code in the same place (no layout jump): the Express
    // start page until the person creates a public link, then their public page
    if (opts.qr !== false) svg.append(qrNode(opts.qr || START_QR, F.qr[0], F.qr[1], F.qr[2]));
    return svg;
  }
  // M6.3: a sample award on the start screen, so visitors see what they are playing for (example data, page language)
  function sampleCard() {
    const el = document.getElementById('mx-sample'), sc = T.sampleCard;
    if (!el || !sc || el.childElementCount) return;
    const c = { kind: 'strong', date: new Date().toISOString(), name: { en: sc.name }, context: { questions: 24, domains_sampled: 18, domains_total: 18 },
      dna: ['confirmed', 'scanned', 'idle', 'strong', 'scanned', 'scanned', 'idle', 'strong', 'scanned', 'scanned', 'strong', 'idle', 'scanned', 'scanned', 'idle', 'scanned', 'strong', 'scanned'],
      domains: sc.items.map(([id, level, title, praise]) => ({ id, name: id, level, titles: { bold: title }, titles_uk: { bold: title }, praise: { en: praise, uk: praise } })) };
    // Anty entry 33 (owner): a Square | Wide toggle on the sample too, square first
    const holder = h('div', {}), draw = (layout) => { const svg = cardSvg(c, 'bold', { layout, name: sc.name, theme: siteTheme() }); svg.setAttribute('aria-label', T.sampleCaption); holder.replaceChildren(svg); };
    const lay = h('div', { class: 'mx-lay', role: 'group', 'aria-label': T.layoutLabel }, ['square', 'wide'].map((l) => h('button', { type: 'button', class: 'mx-lay-b' + (l === 'square' ? ' on' : ''), 'aria-pressed': String(l === 'square'), onclick: (e) => {
      draw(l); el.classList.toggle('wide', l === 'wide');
      lay.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === e.target); b.setAttribute('aria-pressed', String(b === e.target)); });
    } }, l === 'square' ? T.layoutSquare : T.layoutWide)));
    draw('square');
    onTheme(() => { if (holder.isConnected) draw(el.classList.contains('wide') ? 'wide' : 'square'); });
    el.replaceChildren(lay, holder, h('figcaption', { class: 'note' }, T.sampleCaption)); el.hidden = false;
    if (!window.qrcode) loadQr().then(() => draw(el.classList.contains('wide') ? 'wide' : 'square')).catch(() => null);
  }
  if (location.hostname === 'localhost') window.__mxCard = { cardSvg, cardItems };   // local tests only
  // type: 'image/png' (downloads) or 'image/jpeg' (the stored images of a public page: about a tenth of the size)
  function pngOf(svg, w, hgt, type = 'image/png') {
    return new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt; cv.getContext('2d').drawImage(img, 0, 0, w, hgt); cv.toBlob((b) => (b ? ok(b) : fail(new Error('image'))), type, 0.9); };
      img.onerror = fail;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    });
  }
  function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  let qrLoading = null;   // the QR library loads when a card is shown (M6.6: every card has a QR code)
  const loadQr = () => (window.qrcode ? Promise.resolve() : (qrLoading ||= new Promise((ok, fail) => {
    const el = document.createElement('script'); el.src = '/assets/vendor/qrcode-1.4.4.js'; el.onload = ok; el.onerror = () => { qrLoading = null; fail(new Error('qr')); }; document.head.append(el);
  })));
  const initialsOf = (name) => String(name || '').trim().split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + '.').join(' ');

  // ---------------------------------------------------------------- share tools and the public link (M3, M4)
  // Off by default. The person turns the public page on (initials unless they choose the full name), can change the name
  // style or the title style (the page and its images follow), and can turn it off (the server deletes it).
  // getLayout: the layout the toggle above the card shows (one Download button follows it, M6.5); nameBox: the name field
  function shareBlock(id, c, getLayout = () => 'square', nameBox = { ensure: async () => true }, onPublic = () => {}) {
    const el = h('section', { class: 'mx-share', 'aria-labelledby': 'mx-share-h' });
    let pub = null, busy = false, pending = Promise.resolve();
    const pageUrl = (src) => `${location.origin}${L === 'uk' ? '/uk' : ''}${pub.path}${src ? '?src=' + src : ''}`;   // M5.3: /uk/r/ on the Ukrainian page
    const counted = (channel) => api('POST', `/attempts/${id}/share`, { channel });
    const first = () => cardItems(c, c.tone)[0];
    // one tag per network (fb, tg, li) so the page knows where a visit came from (older links keep ?src=social)
    const fill = (text, src = 'social') => fmt(text, { title: first().title, domain: first().domain || first().sub, q: c.context.questions, url: pageUrl(src) });
    // M6.5 (P0): a share or copy waits for the card images of the public page (link previews read them once and cache them)
    const whenReady = async () => { if (busy) { msg.textContent = T.preparingCard; await pending; msg.textContent = ''; } };
    const openShare = (ev, href) => {
      if (!busy) return;   // the link opens as usual
      ev.preventDefault();
      const w = window.open('', '_blank');
      msg.textContent = T.preparingCard;
      pending.then(() => { msg.textContent = ''; if (w) { w.opener = null; w.location.href = href; } else window.open(href, '_blank', 'noopener'); });
    };
    const msg = h('p', { class: 'note', role: 'status' });
    const wait = (on) => { busy = on; el.querySelectorAll('button, input').forEach((b) => { b.disabled = on; }); msg.textContent = on ? T.publicWorking : ''; };
    async function upload() {   // both cards with the QR code, for the page and the link previews
      await loadQr();
      const opts = { name: pub.snapshot.display_name, qr: pageUrl('qr') };
      for (const [size, w, hgt, layout] of [['wide', 1200, 630, 'wide'], ['square', 1080, 1080, 'square']]) {
        const blob = await pngOf(cardSvg(c, c.tone, { ...opts, layout }), w, hgt, 'image/jpeg');
        await fetch(`${API}/attempts/${id}/image?size=${size}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: blob });
      }
    }
    function publish(showName) {
      pending = (async () => {
        wait(true);
        const r = await api('POST', `/attempts/${id}/public`, { show_name: showName, searchable: false, locale: L });
        if (r.status === 200 && r.data.public) { pub = r.data.public; try { await upload(); } catch (e) { /* the page still works without images */ } }
        wait(false);
        if (r.status !== 200) msg.textContent = T.error;
        draw();
      })();
      return pending;
    }
    const download = async (layout, theme = siteTheme()) => {
      if (!(await nameBox.ensure())) return;
      await loadQr().catch(() => null);
      const opts = pub ? { name: pub.snapshot.display_name, qr: pageUrl('png') } : {};
      const [w, hgt] = layout === 'square' ? [1080, 1080] : [1200, 630];
      saveBlob(await pngOf(cardSvg(c, c.tone, { ...opts, layout, theme }), w, hgt), `managerial-dna-${c.date.slice(0, 10)}-${layout}${fileTheme(theme)}.png`);
      counted(layout === 'square' ? 'png_square' : 'png_wide');
    };
    // M5.8: the square card first (most of the feed space on a phone), the wide one second
    // M6.3: copy the square image straight into a post (only where the browser can put images on the clipboard)
    const canCopyImg = typeof window.ClipboardItem === 'function' && navigator.clipboard && navigator.clipboard.write;
    // M6.5: one Download button for the layout shown above the card, and Copy image (same layout)
    const copyImg = canCopyImg ? h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
      if (!(await nameBox.ensure())) return;
      try {
        const layout = getLayout(), sq = layout === 'square';
        const opts = pub ? { name: pub.snapshot.display_name, qr: pageUrl('png') } : {};
        // the image promise is handed to the clipboard at once (Safari needs that inside the click)
        await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pngOf(cardSvg(c, c.tone, { ...opts, layout, theme: siteTheme() }), sq ? 1080 : 1200, sq ? 1080 : 630) })]);
        copyImg.textContent = T.imageCopied; counted(sq ? 'png_square' : 'png_wide');
      } catch (e) { copyImg.textContent = T.error; }
    } }, T.copyImage) : '';
    const otherDl = h('button', { class: 'btn ghost', type: 'button', onclick: () => download(getLayout(), otherTheme()) }, otherThemeLabel());
    onTheme(() => { otherDl.textContent = otherThemeLabel(); });
    const downloads = h('p', { class: 'mx-share-row' }, h('button', { class: 'btn', type: 'button', onclick: () => download(getLayout()) }, T.downloadPng), copyImg, otherDl);
    function linkedIn() {
      const panel = h('div', { class: 'mx-li' }, say(T.liTip));
      for (const [label, text] of T.liTemplates) {
        const area = h('textarea', { rows: 4, 'aria-label': label });
        area.value = fill(text, 'li');
        const copy = h('button', { class: 'btn ghost', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(area.value); copy.textContent = T.copied; } catch (e) { area.select(); } counted('li_post'); } }, T.liCopy);
        panel.append(h('h5', {}, label), area, h('p', {}, copy));
      }
      const liHref = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(pageUrl('li'));
      panel.append(h('p', {}, h('a', { class: 'btn', href: liHref, target: '_blank', rel: 'noopener', onclick: (ev) => { counted('li_open'); openShare(ev, liHref); } }, T.liOpen)));
      return panel;
    }
    function draw() {
      onPublic(pub ? pageUrl('qr') : null);
      const name = tx(c.name);
      // M5.7 (owner, 30 Nov 2026): full name by default; while it is shown, search starts unticked (the person can tick it)
      const full = h('input', { type: 'checkbox', id: 'mx-fullname', checked: pub ? !!pub.show_name : true });
      const fullLabel = h('p', {}, h('label', { for: 'mx-fullname' }, full, ' ', fmt(T.showFullName, { i: initialsOf(name) })));
      // result pages are never indexed (owner, 25 Dec 2026): anyone with the link can open them, search engines do not list them
      // M5.2: without a public link, creating it is the main action (its card images carry the QR code); the downloads
      // come second. With a link, the downloads are primary again (they then carry the QR code too).
      downloads.querySelector('button').className = pub ? 'btn' : 'btn ghost';
      if (!pub) {
        el.replaceChildren(h('h4', { id: 'mx-share-h' }, T.shareH), fullLabel,
          h('p', {}, h('button', { class: 'btn', type: 'button', onclick: async () => { if (await nameBox.ensure()) publish(full.checked); } }, T.publicCreate)),
          say(T.shareNote), downloads, msg);
        return;
      }
      full.addEventListener('change', () => publish(full.checked));
      const copy = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        await whenReady();
        try { await navigator.clipboard.writeText(fmt(T.copyBlurb, { title: first().title, url: pageUrl('link') })); copy.textContent = T.copied; } catch (e) { /* no clipboard */ }
        counted('copy');
      } }, T.copyLink);
      const liSlot = h('div', {});
      const li = h('button', { class: 'btn ghost', type: 'button', 'aria-expanded': 'false', onclick: () => {
        const open = li.getAttribute('aria-expanded') === 'true';
        li.setAttribute('aria-expanded', String(!open)); liSlot.replaceChildren(open ? '' : linkedIn());
      } }, T.liPost);
      const off = h('button', { class: 'linkbtn', type: 'button', onclick: async () => {
        wait(true); const r = await api('DELETE', `/attempts/${id}/public`); wait(false);
        if (r.status === 200) { pub = null; draw(); } else msg.textContent = T.error;
      } }, T.publicOff);
      // H3 (Anty, 1 Dec 2026): participants share on Facebook on their own; Facebook's sharer takes only the link, so the
      // post text is copied first. Telegram takes the text with the link.
      const fbNote = h('span', { class: 'note', role: 'status' });
      const fbHref = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(pageUrl('fb'));
      const fb = h('a', { class: 'btn ghost', href: fbHref, target: '_blank', rel: 'noopener', onclick: (ev) => {
        counted('fb');
        try { navigator.clipboard.writeText(fill(T.fbText, 'fb')).then(() => { fbNote.textContent = ' ' + T.fbCopied; }, () => {}); } catch (e) { /* no clipboard */ }
        openShare(ev, fbHref);
      } }, T.fbShare);
      const tgHref = 'https://t.me/share/url?url=' + encodeURIComponent(pageUrl('tg')) + '&text=' + encodeURIComponent(fill(T.fbText, 'tg').replace(/\s*\S*$/, ''));
      const tg = h('a', { class: 'btn ghost', href: tgHref, target: '_blank', rel: 'noopener', onclick: (ev) => { counted('tg'); openShare(ev, tgHref); } }, T.tgShare);
      el.replaceChildren(h('h4', { id: 'mx-share-h' }, T.shareH),
        h('p', { class: 'mx-line mx-share-url' }, T.publicOn, h('a', { href: pageUrl(), target: '_blank', rel: 'noopener', title: T.viewOnline, onclick: () => counted('open_page') }, pageUrl().replace(/^https?:\/\//, ''))),
        h('p', { class: 'mx-share-row' }, copy, li, fb, tg, fbNote), liSlot, downloads, say(T.shareNote), fullLabel, h('p', {}, off), msg);
    }
    api('GET', `/attempts/${id}/public`).then((r) => { pub = r.status === 200 ? r.data.public : null; draw(); });
    draw();
    // after a title style change: the public page and its images follow
    // after a title style or name change: the public page and its images follow (the name box label too)
    return { el, refresh: () => (pub ? pending.then(() => publish(pub.show_name)) : draw()) };
  }

  // ---------------------------------------------------------------- owner debug panel (testing aid)
  // Loaded through GET /attempts/{id}/debug (owner session only); the Worker flag EXPRESS_DEBUG switches it, and with the
  // flag off that request answers 404 and no panel appears. Wide desktop screens only (CSS .mx-dbg hides it below 1280px). Left of the question: what the selected answer would change (live)
  // and the impact of the last answer; right: the next question and the one after it.
  // To remove: delete this block, the `debugPanel(...)` / `debugSelect(...)` calls and the `.mx-dbg` CSS block.
  let dbgWhatIf = null, dbgNowBox = null, dbgToken = 0, dbgCache = {}, dbgSelected = null;
  const dbgSign = (v) => (v === null || v === undefined ? '–' : (v > 0 ? '+' : '') + v);
  const dbgBA = (x, unit = '%') => `${x.before ?? '–'} → ${x.after ?? '–'}${unit} (${dbgSign(x.delta)})`;
  const dbgRow = (k, v, cls) => h('div', { class: cls || null }, h('dt', {}, k), h('dd', {}, v));
  function dbgEffect(x) {      // targets, domains and overall of one (real or hypothetical) answer
    const out = [];
    for (const t of x.targets) out.push(h('div', { class: 'mx-dbg-t' },
      h('p', {}, h('b', {}, t.unit), ` · ${t.domain}${t.core ? ' · core' : ''}${t.dimension ? ' · ' + t.dimension : ''}`),
      t.statement ? h('p', { class: 'note', lang: 'en' }, t.statement) : '',
      h('dl', {}, dbgRow('Score', `${t.score}/${t.max} (${t.pct}%) · best ${t.best}/${t.max}`, t.score < t.best ? 'mx-dbg-lo' : 'mx-dbg-hi'),
        dbgRow('Weight', String(t.strength)), dbgRow('Unit observed', dbgBA(t.unit_score)), dbgRow('Unit confidence', dbgBA(t.unit_confidence)),
        dbgRow('Families', String(t.families) + (t.conflict ? ' · conflict' : '')))));
    for (const d of x.domains) out.push(h('div', { class: 'mx-dbg-t' }, h('p', {}, h('b', {}, `${d.id} · ${domainName(d)}`)),
      h('dl', {}, dbgRow('Observed', dbgBA(d.observed)), dbgRow('Coverage', dbgBA(d.coverage)), dbgRow('Confidence', dbgBA(d.confidence)))));
    out.push(h('div', { class: 'mx-dbg-t' }, h('p', {}, h('b', {}, 'Overall')),
      h('dl', {}, dbgRow('Observed', dbgBA(x.headline.observed)), dbgRow('Coverage', dbgBA(x.headline.coverage)), dbgRow('Confidence', dbgBA(x.headline.confidence)),
        dbgRow('Domains', dbgBA(x.headline.domains, '')))));
    if (x.secondary) out.push(dbgSecondary(x.secondary));
    return out;
  }
  // Secondary mappings. Today: not counted (policy use_secondary_mappings = false) and all provisional drafts, shown as a
  // shadow "as if counted". Once reviewed mappings are counted by the engine, the same section shows them as counted.
  function dbgSecondary(sx) {
    const why = { no_closed_rule: 'no closed rule (written only)', no_score_for_choice: 'no score for this choice', no_effective_answer: 'no effective answer' };
    const title = { counted: 'Secondary · counted', mixed: 'Secondary · partly counted', not_counted: 'Secondary · not counted' }[sx.mode] || 'Secondary';
    const note = sx.mode === 'counted' ? 'Included in the real scores above.'
      : sx.mode === 'mixed' ? 'Counted targets are in the real scores; the others are shown as if counted.'
      : 'Shown as if secondary evidence counted. Real scores ignore it.';
    const tag = (t) => `${t.counted ? 'counted' : 'not counted'} · ${t.draft ? 'draft (' + t.review + ')' : t.review}`;
    const box = h('div', { class: 'mx-dbg-t mx-dbg-sec' + (sx.mode === 'not_counted' ? ' off' : '') }, h('p', {}, h('b', {}, title)),
      h('p', { class: 'note' }, note + (sx.drafts ? ` ${sx.drafts} of ${sx.targets.length} mapping(s) still draft.` : '')));
    for (const t of sx.targets) box.append(h('div', { class: 'mx-dbg-t' + (t.counted ? '' : ' off') },
      h('p', {}, h('b', {}, t.unit), ` · ${t.layer}${t.domain ? ' · ' + t.domain : ''}`),
      h('p', { class: 'note' }, tag(t)),
      t.statement ? h('p', { class: 'note', lang: 'en' }, t.statement) : '',
      t.status === 'scored'
        ? h('dl', {}, dbgRow('Score', `${t.score}/${t.max} (${t.pct}%) · best ${t.best}/${t.max}`, t.score < t.best ? 'mx-dbg-lo' : 'mx-dbg-hi'),
          dbgRow('Weight', String(t.strength)), dbgRow('Unit observed', dbgBA(t.unit_score)), dbgRow('Unit confidence', dbgBA(t.unit_confidence)))
        : h('p', { class: 'note' }, why[t.status] || t.status)));
    box.append(h('dl', {}, dbgRow('Competency coverage', dbgBA(sx.layers.competency_coverage)),
      dbgRow('Capability coverage', dbgBA(sx.layers.capability_coverage)), dbgRow('Style coverage', dbgBA(sx.layers.style_coverage))));
    return box;
  }
  // Called by question() whenever the selection changes: ids in answer order (ranking) or as checked.
  function debugSelect(ids) {
    if (!dbgNowBox) return;
    const head = h('p', { class: 'mx-dbg-h' }, 'DEBUG · if you answer now');
    if (!dbgWhatIf) return dbgNowBox.replaceChildren(head, h('p', {}, 'No preview for this question.'));
    if (!ids.length) return dbgNowBox.replaceChildren(head, h('p', {}, 'Pick an answer to see what it changes. Skip or “Not sure” alone change no score.'));
    const key = dbgWhatIf.format === 'multiple_choice' ? [...ids].sort().join('+') : ids.join(dbgWhatIf.sep);
    if (!dbgWhatIf.keys.includes(key)) return dbgNowBox.replaceChildren(head, h('p', {}, `Selection: ${key}`), h('p', {}, 'Not a complete answer yet.'));
    const draw = (x) => dbgNowBox && dbgNowBox.replaceChildren(head, h('p', {}, `Selection: ${key}`), ...(x ? dbgEffect(x) : [h('p', {}, 'Debug data for this answer is unavailable.')]));
    // the impact of one answer is its own small request (cached per question), so heavy questions never block the quiz
    if (Object.hasOwn(dbgCache, key)) return draw(dbgCache[key]);
    dbgNowBox.replaceChildren(head, h('p', {}, `Selection: ${key}`), h('p', {}, 'Calculating…'));
    const tok = dbgToken, box = dbgNowBox;
    api('GET', `/attempts/${A.id}/debug?key=${encodeURIComponent(key)}`).then((r) => {
      const x = r.status === 200 && !r.data.error ? r.data.what_if : null;
      if (r.status === 200 && !r.data.error) dbgCache[key] = x;
      if (tok === dbgToken && box === dbgNowBox && dbgSelected === key) draw(x);
    });
    dbgSelected = key;
  }
  // Loads the panel through its own owner-only requests (Worker: GET /attempts/{id}/debug) after the question is shown.
  // A part that fails (for example the Worker CPU budget) only leaves its box empty; the quiz is never affected.
  async function debugLoad() {
    const tok = ++dbgToken, id = A && A.id;
    dbgCache = {}; dbgSelected = null;
    if (!id || !IS_OWNER) return;   // owner session only (the Worker refuses anyone else)
    const [nx, ls] = await Promise.all([api('GET', `/attempts/${id}/debug?part=next`), api('GET', `/attempts/${id}/debug?part=last`)]);
    if (tok !== dbgToken || (nx.status === 404 && ls.status === 404)) return;   // a newer view, or the debug flag is off
    const ok = (r) => r.status === 200 && !r.data.error;
    debugPanel({ last: ok(ls) ? ls.data.last : undefined, current: ok(nx) ? nx.data.current : null, what_if: ok(nx) ? nx.data.what_if_keys : null,
      next: ok(nx) ? nx.data.next : undefined, after_next: ok(nx) ? nx.data.after_next : null, failed: !ok(nx) || !ok(ls) });
  }
  function debugPanel(d) {
    document.querySelectorAll('.mx-dbg').forEach((x) => x.remove());
    dbgWhatIf = null; dbgNowBox = null;
    if (!d) return;
    const last = h('section', { class: 'mx-dbg-box', 'aria-label': 'Debug: last answer impact' }, h('p', { class: 'mx-dbg-h' }, 'DEBUG · last answer impact'));
    const l = d.last;
    if (l === undefined) last.append(h('p', {}, 'Debug data unavailable for this step.'));
    else if (!l) last.append(h('p', {}, 'No answer yet.'));
    else {
      last.append(h('p', {}, `Q${l.seq} · ${l.item_id} · ${l.format}`),
        h('dl', {}, dbgRow('Outcome', l.outcome + (l.uncertain ? ' (not sure)' : '')), l.choice ? dbgRow('Choice', l.choice) : ''), ...dbgEffect(l));
      if (l.note) last.append(h('p', { class: 'note' }, 'No effective evidence: scores unchanged.'));
    }
    const left = h('aside', { class: 'mx-dbg mx-dbg-l', 'aria-label': 'Debug: scoring' });
    if (d.current) {
      dbgWhatIf = d.what_if || null;
      dbgNowBox = h('section', { class: 'mx-dbg-box mx-dbg-now', 'aria-live': 'polite', 'aria-label': 'Debug: what this answer would change' });
      left.append(dbgNowBox);
      debugSelect([]);
    }
    left.append(last);
    const right = h('aside', { class: 'mx-dbg mx-dbg-r', 'aria-label': 'Debug: next questions' }, h('p', { class: 'mx-dbg-h' }, 'DEBUG · next questions'));
    const c = d.current;
    if (c) right.append(h('p', { class: 'note' }, `Now: ${c.item_id} · ${c.domain} · ${c.purpose || 'v1'} · ${c.target_unit}${c.match !== null ? ' · match ' + c.match : ''}`));
    const preview = (label, n) => {
      const box = h('div', { class: 'mx-dbg-t' }, h('p', {}, h('b', {}, label)));
      if (n === undefined) box.append(h('p', {}, 'Debug data unavailable for this step.'));
      else if (!n) box.append(h('p', {}, 'No open question.'));
      else if (n.status !== 'selected') box.append(h('p', {}, `None: ${n.status}`));
      else box.append(
        h('p', {}, `${n.item_id} · ${n.format} · L${n.difficulty}`),
        h('p', { class: 'note' }, `${n.domain} · ${n.purpose || 'v1'} · ${n.target_unit}${n.match !== null ? ' · match ' + n.match : ''}${n.fallback ? ' · fallback' : ''}`),
        h('p', { class: n.stable ? 'mx-dbg-hi' : 'mx-dbg-lo' }, n.stable ? 'Fixed: does not depend on your answers.' : 'May change with your answers.'),
        h('p', { class: 'mx-dbg-stem' }, n.stem), h('ol', {}, n.options.map((o) => h('li', {}, o))));
      return box;
    };
    right.append(preview('Next question', d.next));
    if (d.next && d.next.status === 'selected') right.append(preview('Question after next', d.after_next));
    document.body.append(left, right);
  }

  route();
})();
