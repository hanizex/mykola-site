/* Blog (owner, 26 Dec 2026): covers that fly apart in groups and come back, view and comment counters, search and topics,
   comments of signed-in people. Everything is an addition: without this script the blog reads as before. */
(() => {
  'use strict';
  const uk = document.documentElement.lang === 'uk';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const track = (name, e) => { try { window.__send(name, { e }); } catch (x) { /* statistics only */ } };

  // --- covers ---------------------------------------------------------------------------------------------------------
  // The picture is an <img>; at the first hover the same file (already in the browser cache) replaces it as inline SVG, so
  // its groups (.cg) can move. Every run ends exactly where it began: the last frame is "no transform".
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const SPAN = 1600, rnd = (a, b) => a + Math.random() * (b - a), sign = () => (Math.random() < 0.5 ? -1 : 1);
  const inline = new WeakMap();
  async function toSvg(box) {
    const img = $('img', box);
    if (!img) return $('svg.cov', box);
    const text = await (await fetch(img.currentSrc || img.src)).text();
    const svg = document.importNode(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, true);
    if (svg.nodeName !== 'svg' || !$('.cg', svg)) return null;
    svg.classList.add('cov');
    if (img.alt) svg.setAttribute('aria-label', img.alt); else { svg.removeAttribute('role'); svg.setAttribute('aria-hidden', 'true'); }
    img.replaceWith(svg);
    return svg;
  }
  async function play(box) {
    if (still.matches || box.dataset.fly) return;
    box.dataset.fly = '1';
    try {
      if (!inline.has(box)) inline.set(box, toSvg(box));
      const svg = await inline.get(box);
      if (svg) {
        await Promise.all($$('.cg', svg).map((g, i) => {
          const m = g.classList.contains('cm'), far = m ? 24 : 170;   // the drawing in the middle is scaled 3.2 times
          const hop = (k) => `translate(${rnd(0.45, 1) * sign() * far * k}px, ${rnd(0.35, 0.8) * sign() * far * k}px) rotate(${rnd(18, 75) * sign() * k}deg) scale(${rnd(0.72, 1.28)})`;
          return g.animate([
            { transform: 'none', easing: 'cubic-bezier(.2,.8,.3,1)' },
            { transform: hop(1), offset: 0.34, easing: 'ease-in-out' },
            { transform: hop(0.7), offset: 0.62, easing: 'cubic-bezier(.34,1.3,.5,1)' },
            { transform: 'none' },
          ], { duration: SPAN - 200, delay: i * 30 }).finished;
        }));
      }
    } catch (e) { inline.delete(box); /* the picture simply stays */ }
    delete box.dataset.fly;
  }
  $$('.pcard').forEach((c) => {
    c.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') play(c); });
    c.addEventListener('focus', () => { if (c.matches(':focus-visible')) play(c); });
  });
  $$('figure.cover').forEach((c) => { c.addEventListener('pointerenter', () => play(c)); c.addEventListener('click', () => play(c)); });

  // --- counters -------------------------------------------------------------------------------------------------------
  const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const TALK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4Z"/></svg>';
  const nf = new Intl.NumberFormat(uk ? 'uk-UA' : 'en-GB');
  const plural = (n, one, few, many) => { const r = new Intl.PluralRules(uk ? 'uk' : 'en').select(n); return r === 'one' ? one : r === 'few' ? few : many; };
  const views = (n) => `${nf.format(n)} ${uk ? plural(n, 'перегляд', 'перегляди', 'переглядів') : plural(n, 'view', 'views', 'views')}`;
  const talks = (n) => `${nf.format(n)} ${uk ? plural(n, 'коментар', 'коментарі', 'коментарів') : plural(n, 'comment', 'comments', 'comments')}`;
  const chip = (icon, n, label) => { const s = el('span', { className: 'pst', title: label }); s.innerHTML = icon; s.append(el('span', { ariaHidden: 'true', textContent: nf.format(n) }), el('span', { className: 'vh', textContent: label })); return s; };
  let stats = null;
  function paintStats() {
    if (!stats) return;
    for (const box of $$('[data-k][data-p]')) {
      const out = $('.pstat', box); if (!out) continue;
      const v = box.dataset.p.split(' ').reduce((n, p) => n + (stats.v[p] || 0), 0), c = stats.c[box.dataset.k] || 0;
      out.replaceChildren(...(v ? [chip(EYE, v, views(v))] : []));
      if (c) { const s = chip(TALK, c, talks(c)); out.append(box.matches('a') ? s : el('a', { href: '#comments' }, s)); }
    }
  }
  if ($('.pstat')) fetch('/api/blog/stats').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.v && d.c) { stats = d; paintStats(); } }).catch(() => {});

  // --- search and topics (blog index) -----------------------------------------------------------------------------------
  const find = $('.bfind');
  if (find) {
    const grid = $('.pgrid'), cards = $$('.pcard', grid), input = $('#bq'), none = $('.bnone'), chips = $$('.btags button', find);
    find.hidden = false;
    // The same letter in both alphabets counts as one (IT and ІТ), "AI" and "ШІ" are one word, apostrophes do not matter.
    const LAT = 'aceiopxykmtbh', CYR = 'асеіорхукмтвн';
    const norm = (s) => s.toLowerCase().normalize('NFC').replace(/['’ʼ`]/g, '').replace(/[асеіорхукмтвн]/g, (c) => LAT[CYR.indexOf(c)]).replace(/(^|[^\p{L}])ai(?=$|[^\p{L}])/gu, '$1шi');
    const split = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    // Endings change in Ukrainian (команда, команди, командою): words are compared without the ending.
    const ENDS = new RegExp('(?:' + ['ами', 'ями', 'ого', 'ому', 'ах', 'ях', 'ам', 'ям', 'ів', 'ом', 'ем', 'их', 'им'].map(norm).join('|') + '|ing|ed|s|[' + norm('аеиіоуяюєїьй') + ']+)$', 'u');
    const stem = (w) => { const s = w.replace(ENDS, ''); return s.length > 3 ? s : w; };
    const has = (words, w) => { const s = stem(w); return words.some((x) => (w.length < 4 ? x === w : x.startsWith(s))); };
    let index = null, loading = null, tag = '';
    const load = () => (loading ||= fetch(find.dataset.src).then((r) => { if (!r.ok) throw new Error('index'); return r.text(); }).then((t) => {
      index = new Map(t.split('\n').filter((x) => x.startsWith('{')).map((x) => { const d = JSON.parse(x); return [d.p, { d, t: split(d.t), m: split(d.m), b: split(d.b) }]; }));
    }).catch(() => { loading = null; }));
    // The place in the text where the word was found, when the card itself does not show it.
    const snippet = (text, qs) => {
      for (const m of text.matchAll(/[\p{L}\p{N}'’ʼ]+/gu)) if (qs.some((q) => has(split(m[0]), q))) {
        const a = Math.max(0, m.index - 60), from = a ? text.indexOf(' ', a) + 1 : 0, end = text.indexOf(' ', m.index + m[0].length + 70);
        return [from ? '… ' + text.slice(from, m.index) : text.slice(0, m.index), m[0], text.slice(m.index + m[0].length, end < 0 ? undefined : end) + (end < 0 ? '' : ' …')];
      }
      return null;
    };
    async function apply() {
      const raw = input.value.trim(), qs = split(raw);
      if (qs.length && !index) { await load(); if (raw !== input.value.trim()) return; }
      let shown = 0;
      const scored = cards.map((c, i) => {
        const x = index && index.get(c.getAttribute('href'));
        let score = 1, snip = null;
        if (qs.length) {
          const own = x || { t: split($('strong', c).textContent), m: split(c.textContent), b: [] };   // no index (offline): the cards themselves
          score = 0;
          const all = qs.every((q) => { const s = has(own.t, q) ? 9 : has(own.m, q) ? 3 : has(own.b, q) ? 1 : 0; score += s; return s; });
          if (!all) score = 0;
          else if (x) { const seen = split(c.textContent), miss = qs.filter((q) => !has(seen, q)); if (miss.length) snip = snippet(x.d.b, miss); }
        }
        const on = score > 0 && (!tag || c.dataset.t.split(' ').includes(tag));
        c.hidden = !on; if (on) shown++;
        $('.psn', c)?.remove();
        if (on && snip) $('.pc-b', c).append(el('span', { className: 'note psn' }, snip[0], el('mark', { textContent: snip[1] }), snip[2]));
        return { c, i, s: qs.length ? score : 0 };
      });
      scored.sort((a, b) => b.s - a.s || a.i - b.i).forEach((x) => grid.append(x.c));   // best match first; no search: the usual order
      none.hidden = shown > 0;
      chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === tag)));
      const p = new URLSearchParams(location.search);
      if (raw) p.set('q', raw); else p.delete('q');
      if (tag) p.set('tag', tag); else p.delete('tag');
      history.replaceState(history.state, '', location.pathname + (p.size ? '?' + p : '') + location.hash);
      return shown;
    }
    let timer = 0, note = 0, last = '';
    input.addEventListener('focus', load, { once: true });
    input.addEventListener('input', () => {
      clearTimeout(timer); clearTimeout(note);
      timer = setTimeout(apply, 120);
      note = setTimeout(() => { const v = input.value.trim(); if (v.length > 1 && v !== last) { last = v; track('blog_search', `q=${v.slice(0, 60)} n=${cards.filter((c) => !c.hidden).length}`); } }, 2000);
    });
    find.addEventListener('click', (e) => { const b = e.target.closest('.btags button'); if (!b) return; tag = b.dataset.t === tag ? '' : b.dataset.t; apply(); if (tag) track('blog_tag', `t=${tag}`); });
    $('button', none).addEventListener('click', () => { input.value = ''; tag = ''; apply(); input.focus(); });
    const p = new URLSearchParams(location.search), t0 = p.get('tag') || '';
    input.value = (p.get('q') || '').slice(0, 80);
    if (chips.some((b) => b.dataset.t === t0)) tag = t0;
    if (input.value || tag) apply();
  }

  // --- comments ----------------------------------------------------------------------------------------------------------
  const sec = $('#comments');
  if (sec) {
    const L = uk ? {
      none: 'Поки що без коментарів. Напишіть перший.', signin: 'Увійти, щоб коментувати', name: 'Підпис', body: 'Ваш коментар', send: 'Надіслати', sending: 'Надсилаю…', pub: 'Підпис і текст побачать усі.',
      author: 'автор', del: 'Видалити', sure: 'Точно видалити?', bad: 'Напишіть підпис і текст, щонайменше по 2 символи.', many: 'Забагато коментарів за короткий час. Спробуйте за 10 хвилин.', fail: 'Не вдалося надіслати. Текст на місці, спробуйте ще раз.', out: 'Вхід завершився. Увійдіть знову, текст збережеться.', dfail: 'Не вдалося видалити. Спробуйте ще раз.',
    } : {
      none: 'No comments yet. Write the first one.', signin: 'Sign in to comment', name: 'Name to show', body: 'Your comment', send: 'Send', sending: 'Sending…', pub: 'Everyone will see the name and the text.',
      author: 'author', del: 'Delete', sure: 'Delete for good?', bad: 'Please write a name and a text, at least 2 characters each.', many: 'Too many comments in a short time. Please try again in 10 minutes.', fail: 'Could not send. Your text is still here, please try again.', out: 'You are signed out. Sign in again, your text will be kept.', dfail: 'Could not delete. Please try again.',
    };
    const key = sec.dataset.k, page = sec.dataset.path, KEEP = 'cm:' + key;
    const keep = { get: () => { try { return sessionStorage.getItem(KEEP) || ''; } catch (e) { return ''; } }, set: (v) => { try { if (v) sessionStorage.setItem(KEEP, v); else sessionStorage.removeItem(KEEP); } catch (e) { /* no storage */ } } };
    const when = new Intl.DateTimeFormat(uk ? 'uk-UA' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const post = (path, body) => fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const list = el('div', { className: 'cm-list' }), foot = el('div', { className: 'cm-foot' });
    sec.append(list, foot);
    const signLink = () => {
      const inApp = /LinkedInApp/i.test(navigator.userAgent), to = page + '#comments';   // Google refuses LinkedIn's web view (see site.js)
      const a = el('a', { className: 'btn', textContent: L.signin, rel: 'nofollow', href: inApp ? (uk ? '/uk' : '') + '/account/?return=' + encodeURIComponent(to) : '/api/auth/google/start?return=' + encodeURIComponent(to) });
      a.dataset.si = 'comments';
      return a;
    };
    function row(c, me) {
      const n = el('article', { className: 'cm', id: 'c' + c.id }), head = el('p', { className: 'cm-h' }, el('strong', { textContent: c.name }));
      if (c.owner) head.append(el('span', { className: 'cm-a', textContent: L.author }));
      head.append(el('time', { className: 'note', dateTime: new Date(c.ts).toISOString(), textContent: when.format(c.ts) }));
      if (c.mine || (me && me.owner)) {
        const b = el('button', { type: 'button', className: 'linkish', textContent: L.del });
        b.addEventListener('click', async () => {
          if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = L.sure; setTimeout(() => { b.dataset.sure = ''; b.textContent = L.del; }, 4000); return; }
          b.disabled = true;
          const r = await post('/api/blog/comments/delete', { id: c.id }).catch(() => null);
          if (r && (r.ok || r.status === 404)) draw(); else { b.disabled = false; b.textContent = L.dfail; }
        });
        head.append(b);
      }
      n.append(head, el('p', { className: 'cm-b', textContent: c.body }));
      return n;
    }
    function form(me) {
      const name = el('input', { type: 'text', maxLength: 40, value: me.name || '', autocomplete: 'nickname', id: 'cm-n' });
      const body = el('textarea', { maxLength: 2000, rows: 4, id: 'cm-t', value: keep.get() });
      const err = el('p', { className: 'note cm-e' }), btn = el('button', { type: 'submit', className: 'btn', textContent: L.send });
      err.setAttribute('role', 'alert');
      const f = el('form', { className: 'cm-f', noValidate: true }, el('label', { htmlFor: 'cm-t', textContent: L.body }), body, el('label', { htmlFor: 'cm-n', textContent: L.name }), name, el('div', { className: 'cm-s' }, btn, el('span', { className: 'note', textContent: L.pub })), err);
      body.addEventListener('input', () => keep.set(body.value));
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (btn.disabled) return;
        if (name.value.trim().length < 2 || body.value.trim().length < 2) { err.textContent = L.bad; (body.value.trim().length < 2 ? body : name).focus(); return; }
        btn.disabled = true; btn.textContent = L.sending; err.textContent = '';
        const r = await post('/api/blog/comments', { path: page, name: name.value, body: body.value }).catch(() => null);
        if (r && r.ok) { const d = await r.json().catch(() => ({})); keep.set(''); track('blog_comment', `id=${d.id || ''}`); await draw(); document.getElementById('c' + d.id)?.scrollIntoView({ block: 'center' }); return; }
        btn.disabled = false; btn.textContent = L.send;
        err.textContent = !r ? L.fail : r.status === 401 ? L.out : r.status === 429 ? L.many : r.status === 400 ? L.bad : L.fail;
        if (r && r.status === 401) err.append(' ', signLink());
      });
      return f;
    }
    async function draw() {
      let d = null;
      try { const r = await fetch('/api/blog/comments?post=' + key, { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) d = await r.json(); } catch (e) { /* no comments block */ }
      if (!d || !Array.isArray(d.list)) return;
      list.replaceChildren(...d.list.map((c) => row(c, d.me)));
      foot.replaceChildren(...(d.list.length ? [] : [el('p', { className: 'note', textContent: L.none })]), d.me ? form(d.me) : signLink());
      if (stats) { stats.c[key] = d.list.length; paintStats(); }
      sec.hidden = false;
    }
    // Asked for shortly before the reader gets there; at once when the address points to the comments.
    let asked = false;
    const go = async () => { if (asked) return; asked = true; await draw(); const h = location.hash; if (/^#(comments|c\d+)$/.test(h)) document.getElementById(h.slice(1))?.scrollIntoView({ block: 'start' }); };
    const mark = $('.author-box') || sec.previousElementSibling;
    if (/^#(comments|c\d+|signin=\w+)/.test(location.hash) || !('IntersectionObserver' in window) || !mark) go();
    else new IntersectionObserver((es, io) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '900px 0px' }).observe(mark);
    addEventListener('hashchange', () => { if (location.hash === '#comments') go(); });
  }
})();
