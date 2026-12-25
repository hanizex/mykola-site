/* Account & Cumulative Managerial DNA Dashboard (Phase 1, 7 Dec 2026) */
(() => {
  const cfgEl = document.getElementById('acc-cfg');
  const box = document.getElementById('acc');
  if (!cfgEl || !box) return;
  const CFG = JSON.parse(cfgEl.textContent);
  // Public mode (owner, 9 Dec 2026): /r/<code> of a cumulative profile shows this same view read-only, from the profile
  // data the owner shared (no attempt ids, growth zones, reports or email), with three calls to action between the blocks
  let PUB = null;
  try { const pe = document.getElementById('acc-public'); if (pe) PUB = JSON.parse(pe.textContent); } catch (e) { PUB = null; }
  const T = CFG.t;
  const L = CFG.lang === 'uk' ? 'uk' : 'en';
  const PRE = CFG.pre || '';
  const q = new URLSearchParams(location.search);
  const ret = q.get('return') && /^\/(?!\/)/.test(q.get('return')) && !/^\/(uk\/)?account\//.test(q.get('return')) ? q.get('return') : '';
  const flash = (location.hash.match(/^#signin=(ok|failed)$/) || [])[1];
  if (flash) history.replaceState(null, '', location.pathname + location.search);

  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat()) {
      if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
    }
    return e;
  };

  const svgEl = (tag, attrs, ...kids) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v !== null && v !== undefined) e.setAttribute(k, String(v));
    }
    for (const kid of kids.flat()) {
      if (kid !== null && kid !== undefined) e.append(kid);
    }
    return e;
  };

  const NAME = { google: 'Google', telegram: 'Telegram' };
  const startAuth = (p, cls) => el('a', { class: cls, href: `/api/auth/${p}/start?return=${encodeURIComponent(ret || location.pathname)}` }, T[p]);
  const postAuth = (path) => fetch('/api/auth/' + path, { method: 'POST', credentials: 'same-origin' }).then((r) => r.ok);
  const readNameCookie = () => {
    const m = document.cookie.match(/(?:^|;\s*)mdna_name=([^;]+)/);
    try { return m ? decodeURIComponent(m[1]).trim() : ''; } catch (e) { return ''; }
  };
  const persistDisplayName = async (name) => {
    const clean = String(name || '').trim().slice(0, 40);
    document.cookie = `mdna_name=${encodeURIComponent(clean)}; path=/; max-age=31536000; SameSite=Lax`;
    try {
      await fetch('/api/challenge/express/profile/name', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      });
    } catch (e) { /* cookie still saved */ }
    return clean;
  };
  // The person's name (owner, 9 Dec 2026): edited in the page header, used on the DNA card and the private link
  let currentName = '';
  const nameListeners = new Set();
  const setName = (v) => { currentName = String(v || '').trim().slice(0, 40); nameListeners.forEach((f) => f(currentName)); };
  let openNameEditor = () => {};
  // a pencil icon (owner, 9 Dec 2026: no "Edit" text)
  const pencil = () => svgEl('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true', focusable: 'false' },
    svgEl('path', { d: 'M4 20h4L19 9l-4-4L4 16v4z M13.5 6.5l4 4', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  function mountNameRow() {
    const h1 = document.querySelector('main h1');
    if (!h1 || document.querySelector('.acc-name-row')) return;
    // the name sits to the right of the page title when the width allows, below it otherwise
    let head = h1.closest('.acc-title-row');
    if (!head) { head = el('div', { class: 'acc-title-row' }); h1.before(head); head.append(h1); }
    const row = el('div', { class: 'acc-name-row' });
    const show = () => {
      row.replaceChildren(
        el('span', { class: `acc-name${currentName ? '' : ' is-empty'}` }, currentName || (L === 'uk' ? 'Додайте імʼя та прізвище' : 'Add your first and last name')),
        el('button', { type: 'button', class: 'acc-name-edit', onclick: edit, 'aria-label': L === 'uk' ? 'Змінити імʼя та прізвище' : 'Edit your name' }, pencil()));
    };
    const edit = () => {
      const input = el('input', { type: 'text', class: 'acc-cert-input acc-name-input', maxlength: '40', autocomplete: 'name',
        placeholder: L === 'uk' ? 'Імʼя та прізвище' : 'First and last name', 'aria-label': L === 'uk' ? 'Імʼя та прізвище' : 'First and last name' });
      input.value = currentName;
      const save = async () => {
        saveBtn.disabled = true;
        setName(await persistDisplayName(input.value));
        show();
      };
      const saveBtn = el('button', { type: 'button', class: 'btn', onclick: save }, L === 'uk' ? 'Зберегти' : 'Save');
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') save(); if (ev.key === 'Escape') show(); });
      row.replaceChildren(input, saveBtn, el('button', { type: 'button', class: 'linkbtn', onclick: show }, L === 'uk' ? 'Скасувати' : 'Cancel'));
      input.focus();
    };
    openNameEditor = () => { edit(); row.scrollIntoView({ block: 'center' }); };
    nameListeners.add(() => { if (!row.querySelector('input')) show(); });
    show();
    head.append(row);
  }

  const startQuickSession = async (btn, { domainId, domainIds, difficulty }) => {
    const ids = domainIds && domainIds.length ? domainIds : [domainId];
    if (!btn || btn.disabled) return;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = L === 'uk' ? 'Запуск…' : 'Starting…';
    try {
      const r = await fetch('/api/challenge/express/attempts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locale: L, plan: 'custom-10-v1', domains: ids, difficulty }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.attempt_id) {
        location.href = `${PRE}/challenge/express/#a=${data.attempt_id}`;
        return;
      }
    } catch (e) { /* fallback below */ }
    btn.disabled = false;
    btn.textContent = orig;
    const fallbackDiff = difficulty === 'retry' ? 'balanced' : difficulty;
    location.href = `${PRE}/challenge/express/?domains=${encodeURIComponent(ids.join(','))}&difficulty=${encodeURIComponent(fallbackDiff)}#custom`;
  };
  const fmt = (s, map) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (map[k] ?? ''));
  const plural = (n, one, few, many) => {
    const a = Math.abs(n) % 100, b = a % 10;
    return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
  };
  // "10 питань · 1 домен" in full words (owner, 9 Dec 2026)
  const histStats = (q, d) => (L === 'uk'
    ? `${q} ${plural(q, 'питання', 'питання', 'питань')}${d ? ` · ${d} ${plural(d, 'домен', 'домени', 'доменів')}` : ''}`
    : `${q} question${q === 1 ? '' : 's'}${d ? ` · ${d} domain${d === 1 ? '' : 's'}` : ''}`);
  // a call to action between the blocks of a shared profile
  const pubCta = (text, label, href) => el('section', { class: 'acc-pub-cta' },
    el('p', { class: 'acc-pub-cta-text' }, text),
    el('a', { class: 'btn', href }, label));
  const fmtDate = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString(L === 'uk' ? 'uk-UA' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return String(iso).slice(0, 10);
    }
  };
  const modeLabel = (m) => T.modes[m] || m;
  const confLabel = (c) => T.conf[c] || c;
  const stateLabel = (s) => T.states[s] || s;
  const bandLabel = (b) => (T.bands && b in T.bands ? T.bands[b] : stateLabel(b));   // '' for the non-praise bands
  const levelLabel = (lvl, idx = 0) => {
    const list = T.geneSynonyms && T.geneSynonyms[lvl];
    if (Array.isArray(list) && list.length) return list[idx % list.length];
    return T.geneLevels[lvl] || lvl;
  };
  const unitLevelWord = (score) => {
    const s = Number(score);
    const u = T.unitLevels || {};
    if (s >= 3.8) return { text: u.flawless || 'Flawless', cls: 'is-extraordinary' };
    if (s >= 3.4) return { text: u.brilliant || 'Brilliant', cls: 'is-extraordinary' };
    if (s >= 2.9) return { text: u.high || 'High', cls: 'is-confirmed' };
    if (s >= 2.4) return { text: u.strong || 'Strong', cls: 'is-strong' };
    if (s >= 1.9) return { text: u.solid || 'Solid', cls: 'is-developing' };
    return null;   // praise or nothing (owner, 21 Dec 2026)
  };
  const fmtScore = (v) => (v === null || v === undefined ? 'N/A' : Number(v).toFixed(1));
  const scoreRatio = (v) => (v === null || v === undefined ? 0 : Math.max(0, Math.min(1, Number(v) / 4)));

  const SEAL_LABELS = L === 'uk'
    ? { complete: '👑 Повна ДНК', deep: 'Глибока перевірка', mapped: 'Картовано', sampled: 'Перші сигнали' }
    : { complete: '👑 Complete DNA', deep: 'Deeply Verified', mapped: 'Mapped', sampled: 'Sampled' };

  const MILESTONE_META = L === 'uk'
    ? {
        all_18: ['🧭 Усі 18 доменів', 'Досліджено всі 18 управлінських доменів'],
        decisions_50: ['⚡ 50+ рішень', 'Прийнято щонайменше 50 унікальних рішень'],
        decisions_100: ['⚡ 100+ рішень', 'Прийнято щонайменше 100 унікальних рішень'],
        decisions_250: ['⚡ 250+ рішень', 'Прийнято щонайменше 250 унікальних рішень'],
        decisions_500: ['⚡ 500+ рішень', 'Прийнято щонайменше 500 унікальних рішень'],
        hard_master: ['🔥 Складні L4–L5', 'Підтверджено 3+ сильних складних сценарії (L4–L5)'],
        written_proof: ['✍️ Письмовий доказ', 'Отримано максимальний 4/4 письмовий бал'],
        complete_domain: ['👑 Повний домен', '100% компетенцій + письмовий доказ 4/4 у домені'],
      }
    : {
        all_18: ['🧭 All 18 Domains', 'Explored all 18 managerial domains'],
        decisions_50: ['⚡ 50+ Decisions', 'Completed at least 50 unique scenarios'],
        decisions_100: ['⚡ 100+ Decisions', 'Completed at least 100 unique scenarios'],
        decisions_250: ['⚡ 250+ Decisions', 'Completed at least 250 unique scenarios'],
        decisions_500: ['⚡ 500+ Decisions', 'Completed at least 500 unique scenarios'],
        hard_master: ['🔥 Hard L4–L5 Proof', 'Passed 3+ strong Hard (L4–L5) scenarios'],
        written_proof: ['✍️ Written Proof', 'Earned a 4/4 written evaluation'],
        complete_domain: ['👑 Complete Domain', '100% competencies + 4/4 written proof in a domain'],
      };

  // Compact space-saving hint icon (hover, focus, or tap on mobile)
  document.addEventListener('click', (ev) => {
    if (!ev.target.closest('.acc-hint-wrap')) {
      document.querySelectorAll('.acc-hint-wrap.is-open').forEach((n) => n.classList.remove('is-open'));
    }
  });
  const hintIcon = (text) => {
    if (!text) return '';
    const wrap = el('span', { class: 'acc-hint-wrap' });
    const btn = el('button', {
      type: 'button',
      class: 'acc-hint-btn',
      'aria-label': text,
      title: text,
      onclick: (ev) => {
        ev.stopPropagation();
        const was = wrap.classList.contains('is-open');
        document.querySelectorAll('.acc-hint-wrap.is-open').forEach((n) => n.classList.remove('is-open'));
        if (!was) wrap.classList.add('is-open');
      },
    }, 'i');
    const pop = el('span', { class: 'acc-hint-pop', role: 'tooltip' }, text);
    wrap.append(btn, pop);
    return wrap;
  };

  // Title style (owner via Anty entry 53, 9 Dec 2026): Direct by default, Executive and Bold on request; remembered here
  const TONES = ['direct', 'executive', 'bold'];
  const TONE_LABEL = L === 'uk' ? { direct: 'Прямий', executive: 'Діловий', bold: 'Сміливий' } : { direct: 'Direct', executive: 'Executive', bold: 'Bold' };
  let tone = 'direct';
  if (PUB && TONES.includes(PUB.tone)) tone = PUB.tone;
  else try { const t = localStorage.getItem('mk-dna-tone'); if (TONES.includes(t)) tone = t; } catch (e) { /* default */ }
  const toneTitle = (x) => x?.titles?.[tone]?.[L] || x?.titles?.bold?.[L] || '';
  const titleOf = (x) => toneTitle(x) || x?.name?.[L] || x?.id || '';
  let keepDomain = null;   // the open domain survives a title-style switch

  // Competencies observed in a domain, 0..1 (the depth cue on the strip, the radar and the card)
  const covRatio = (d) => (d.units_total ? Math.max(0, Math.min(1, d.units_observed / d.units_total)) : 0);
  const compText = (d) => fmt(L === 'uk' ? 'компетенцій: {o}' : 'competencies: {o}', { o: d.units_observed });

  // 18-segment DNA strip, the same visual language as the Express scan: level colour, stars, aura, hard and written
  // marks; plus a thin bar under each segment for how many competencies of the domain are observed
  const STRIP_STATE = { extraordinary: 'mastered', confirmed: 'confirmed', strong: 'strong', developing: 'scanned', weak: 'probed', idle: '' };
  const stripState = (d) => (d.depth_seal === 'complete' && d.state === 'extraordinary' ? 'apex' : STRIP_STATE[d.state] || '');
  const stripAura = (d) => { const h = d.secondary_hits || 0; return h >= 6 ? 3 : h >= 3 ? 2 : h >= 1 ? 1 : 0; };
  const stripSym = (st) => (st === 'apex' ? '✦' : st === 'mastered' ? '★★' : st === 'confirmed' ? '★' : '');
  function buildStrip(domains, onSelect, selectedId) {
    return el('div', { class: 'acc-strip', role: 'group', 'aria-label': T.stripAria || (L === 'uk' ? 'Смуга ДНК: 18 доменів' : 'DNA strip: 18 domains') },
      ...domains.map((d) => {
        const st = stripState(d), aura = stripAura(d);
        const label = `${d.id} · ${d.name?.[L] || d.id} · ${d.score !== null ? stateLabel(d.state) : T.unexplored} · ${compText(d)}`;
        const fill = el('i', {});
        fill.style.width = `${Math.round(covRatio(d) * 100)}%`;
        const cell = el('span', {
          class: `acc-strip-cell${d.id === selectedId ? ' is-selected' : ''}`,
          role: 'button', tabindex: '0', title: label, 'aria-label': label, 'aria-pressed': d.id === selectedId ? 'true' : 'false',
          onclick: () => onSelect(d.id),
          onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(d.id); } },
        },
          el('span', { class: `mx-node ${st}${aura ? ' aura' + aura : ''}${d.hard_strong_families > 0 ? ' has-hard' : ''}${d.has_written4 ? ' has-written' : ''}` }, stripSym(st)),
          el('span', { class: 'acc-strip-depth' }, fill),
          el('span', { class: 'acc-strip-code' }, d.id));
        return cell;
      }));
  }

  // Build interactive 18-domain polar/spider-web SVG chart
  function buildRadar(domains, onSelect, selectedId) {
    const size = 540;
    const cx = size / 2;
    const cy = size / 2;
    const maxR = 178;
    const labelR = 212;
    const n = domains.length || 18;
    const angleFor = (i) => (-Math.PI / 2) + (i * 2 * Math.PI) / n;
    const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

    const svg = svgEl('svg', {
      viewBox: `0 0 ${size} ${size}`,
      class: 'dna-radar-svg',
      role: 'img',
      'aria-label': T.radarAria,
    });

    // Concentric guide rings (1, 2, 3, 4 on Mastery Scale — no "100%" label)
    [0.25, 0.5, 0.75, 1].forEach((f, idx) => {
      svg.append(svgEl('circle', {
        cx, cy, r: (maxR * f).toFixed(1),
        class: idx === 2 ? 'dna-ring dna-ring-strong' : 'dna-ring',
      }));
      svg.append(svgEl('text', {
        x: cx + 4,
        y: (cy - maxR * f + 11).toFixed(1),
        class: 'dna-ring-label',
      }, `${idx + 1}`));
    });

    // Radial spokes; competency coverage is an arc on the outer track (Anty entry 53, 2.3)
    const scorePoints = [];
    const covR = maxR + 13;
    const half = (Math.PI / n) * 0.78;
    const arcPath = (a0, a1) => {
      const [x0, y0] = pt(covR, a0), [x1, y1] = pt(covR, a1);
      return `M${x0.toFixed(1)},${y0.toFixed(1)} A${covR},${covR} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
    };

    domains.forEach((d, i) => {
      const a = angleFor(i);
      const [x2, y2] = pt(maxR, a);
      svg.append(svgEl('line', {
        x1: cx, y1: cy, x2: x2.toFixed(1), y2: y2.toFixed(1),
        class: d.id === selectedId ? 'dna-spoke is-active' : 'dna-spoke',
      }));

      const scoreR = d.score !== null ? Math.max(14, scoreRatio(d.score) * maxR) : 8;
      scorePoints.push(pt(scoreR, a));
    });

    // Score polygon (main Managerial DNA web)
    svg.append(svgEl('polygon', {
      points: scorePoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
      class: 'dna-poly-score',
    }));

    // Interactive nodes & labels
    domains.forEach((d, i) => {
      const a = angleFor(i);
      const scoreR = d.score !== null ? Math.max(14, scoreRatio(d.score) * maxR) : 8;
      const [nx, ny] = pt(scoreR, a);
      const [lx, ly] = pt(labelR, a);

      const g = svgEl('g', {
        class: `dna-node-group is-${d.state}${d.id === selectedId ? ' is-selected' : ''}`,
        tabindex: '0',
        role: 'button',
        'aria-label': `${d.name[L] || d.name.en}: ${d.score !== null ? `${fmtScore(d.score)}${bandLabel(d.band) ? ` (${bandLabel(d.band)})` : ''}` : T.unexplored}; ${compText(d)}`,
      });
      g.append(svgEl('title', {}, `${d.id} · ${d.name?.[L] || d.id} · ${compText(d)}`));
      // the observed competencies as an arc, with no empty track behind it (owner, 25 Dec 2026)
      const r = covRatio(d);
      if (r > 0) g.append(svgEl('path', { d: arcPath(a - half, a - half + 2 * half * Math.max(r, 0.04)), class: `dna-cov-arc is-${d.state}` }));
      g.addEventListener('click', () => onSelect(d.id));
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onSelect(d.id);
        }
      });

      // Larger invisible hit target
      g.append(svgEl('circle', { cx: nx.toFixed(1), cy: ny.toFixed(1), r: 14, class: 'dna-hit' }));
      g.append(svgEl('circle', {
        cx: nx.toFixed(1),
        cy: ny.toFixed(1),
        r: d.id === selectedId ? 8 : d.state === 'extraordinary' ? 7 : d.state === 'confirmed' ? 6.5 : d.state === 'strong' ? 5.5 : 4.5,
        class: `dna-dot is-${d.state}`,
      }));

      // Short code label around perimeter
      const cos = Math.cos(a);
      const anchor = Math.abs(cos) < 0.18 ? 'middle' : cos > 0 ? 'start' : 'end';
      const txt = svgEl('text', {
        x: lx.toFixed(1),
        y: (ly + 4).toFixed(1),
        'text-anchor': anchor,
        class: `dna-axis-label${d.id === selectedId ? ' is-selected' : ''}`,
      }, d.id);
      g.append(txt);
      svg.append(g);
    });

    return svg;
  }

  // Render cumulative DNA card canvas (1200x630, praise-first: strengths only, never weaknesses, no avatars)
  // DNA double helix (two strands and base pairs), the same mark as the Express seal, drawn on a canvas
  function drawHelix(ctx, cx, cy, h, w, color, rung = '#fde68a') {
    const turns = 1.25, N = 28;
    const xAt = (t, ph) => cx + w * Math.sin(t * 2 * Math.PI * turns + ph);
    const yAt = (t) => cy - h / 2 + t * h;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rung;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = Math.max(1, h * 0.035);
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      if (Math.abs(Math.sin(t * 2 * Math.PI * turns)) < 0.3) continue;
      ctx.beginPath(); ctx.moveTo(xAt(t, 0), yAt(t)); ctx.lineTo(xAt(t, Math.PI), yAt(t)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, h * 0.07);
    for (const ph of [0, Math.PI]) {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) { const t = i / N; if (i) ctx.lineTo(xAt(t, ph), yAt(t)); else ctx.moveTo(xAt(t, ph), yAt(t)); }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Strip segment colours on the card (the canvas twin of the .mx-node states)
  const CARD_NODE = {
    apex: ['#f59e0b', '#ec4899', '#8b5cf6', '#38bdf8'],
    mastered: ['#f59e0b', '#fde047', '#f59e0b'],
    confirmed: ['#fbbf24', '#fef08a'],
    strong: ['#10b981', '#f59e0b'],
    scanned: ['rgba(59, 130, 246, 0.62)'],
    probed: ['rgba(100, 116, 139, 0.34)'],
    '': ['rgba(148, 163, 184, 0.16)'],
  };
  const CARD_AURA = { 1: 'rgba(56, 189, 248, 0.85)', 2: 'rgba(167, 139, 250, 0.9)', 3: 'rgba(236, 72, 153, 0.9)' };

  // Cumulative DNA card canvas (1200x630). Praise-first: strengths only, never weaknesses; no avatars.
  // 9 Dec 2026 (owner via Anty entry 53, 2.5): helix logo, "ЗАГАЛЬНИЙ ПРОФІЛЬ" wording, domain codes around the radar,
  // the 18-segment DNA strip with competency depth, competencies observed, titles in the chosen style.
  // 16 Dec 2026 (owner): a light format for the light theme, in the site's light design (as the result card): slate paper,
  // cobalt accent, deep gold for confirmed strengths. The stored public image stays dark (theme omitted).
  const PCARD = {
    dark: { bg0: '#05080F', bg1: '#0C1628', grid: 'rgba(0, 229, 255, 0.06)', frame: 'rgba(0, 229, 255, 0.35)', top: null, logoFill: 'rgba(11, 16, 32, 0.8)', gold: '#fbbf24', rung: '#fde68a',
      eyebrow: '#00E5FF', name: '#F2F6FC', meta: '#9BB0CC', ring: 'rgba(155, 176, 204, 0.2)', spoke: 'rgba(155, 176, 204, 0.14)', radarFill: 'rgba(0, 229, 255, 0.22)', radar: '#00E5FF',
      code: '#B7C8E0', codeOff: '#5B6F8C', panel: 'rgba(16, 28, 48, 0.9)', panelLine: 'rgba(0, 229, 255, 0.45)', confirmed: '#F5B700', accent: '#00E5FF', text: '#B7C8E0', label: '#6D85A8',
      node: {}, shadow: null },
    light: { bg0: '#F8FAFC', bg1: '#EDF2F7', grid: 'rgba(148, 163, 184, 0.22)', frame: '#CBD5E1', top: '#0284C7', logoFill: '#FFFBEB', gold: '#A16207', rung: '#CA8A04',
      eyebrow: '#0284C7', name: '#090D16', meta: '#334155', ring: 'rgba(82, 99, 122, 0.22)', spoke: 'rgba(82, 99, 122, 0.16)', radarFill: 'rgba(2, 132, 199, 0.16)', radar: '#0284C7',
      code: '#334155', codeOff: '#94A3B8', panel: '#FFFFFF', panelLine: '#CBD5E1', confirmed: '#A16207', accent: '#0284C7', text: '#334155', label: '#52637A',
      node: { scanned: ['rgba(2, 132, 199, 0.6)'], probed: ['rgba(100, 116, 139, 0.3)'], '': ['#E2E8F0'] }, shadow: 'rgba(15, 23, 42, 0.08)' },
  };
  const pageTheme = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  function renderCumulativeCardCanvas(profile, displayName, theme = 'dark') {
    const P = PCARD[theme] || PCARD.dark;
    const W = 1200;
    const H = 630;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, P.bg0);
    bg.addColorStop(1, P.bg1);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = P.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    ctx.strokeStyle = P.frame;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    if (P.top) { ctx.fillStyle = P.top; ctx.fillRect(0, 0, W, 8); }   // the site's accent strip

    // Header: helix mark + eyebrow, name, summary
    ctx.beginPath();
    ctx.arc(80, 86, 30, 0, Math.PI * 2);
    ctx.fillStyle = P.logoFill;
    ctx.fill();
    ctx.strokeStyle = P.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawHelix(ctx, 80, 86, 36, 8, P.gold, P.rung);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = P.eyebrow;
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText(L === 'uk' ? 'ЗАГАЛЬНИЙ ПРОФІЛЬ МЕНЕДЖЕРСЬКОЇ ДНК' : 'MANAGERIAL DNA · OVERALL PROFILE', 126, 72);

    ctx.fillStyle = P.name;
    ctx.font = '700 36px "Exo 2", sans-serif';
    const titleName = (displayName || '').trim() || (L === 'uk' ? 'Мій профіль управлінця' : 'My Managerial Profile');
    ctx.fillText(titleName.slice(0, 40), 126, 112);

    const s = profile.summary;
    const unitsObserved = profile.domains.reduce((n, d) => n + (d.units_observed || 0), 0);
    ctx.fillStyle = P.meta;
    ctx.font = '500 17px Inter, sans-serif';
    // only what is there: no zeros on the card (owner, 25 Dec 2026)
    const x10n = profile.express10?.attempts || 0;
    const metaLine = (L === 'uk'
      ? [[s.domains_explored, `${s.domains_explored} ${plural(s.domains_explored, 'домен досліджено', 'домени досліджено', 'доменів досліджено')}`], [unitsObserved, `${unitsObserved} ${plural(unitsObserved, 'компетенція', 'компетенції', 'компетенцій')}`],
        [s.unique_items_answered, `${s.unique_items_answered} ${plural(s.unique_items_answered, 'рішення', 'рішення', 'рішень')}`], [testsN(s), `${testsN(s)} ${plural(testsN(s), 'тест', 'тести', 'тестів')}`],
        [!s.domains_explored && x10n, 'Архетипи й сфери управління за вашими рішеннями в Експресі']]
      : [[s.domains_explored, `${s.domains_explored} ${s.domains_explored === 1 ? 'domain' : 'domains'} explored`], [unitsObserved, `${unitsObserved} ${unitsObserved === 1 ? 'competency' : 'competencies'}`],
        [s.unique_items_answered, `${s.unique_items_answered} ${s.unique_items_answered === 1 ? 'decision' : 'decisions'}`], [testsN(s), `${testsN(s)} ${testsN(s) === 1 ? 'assessment' : 'assessments'}`],
        [!s.domains_explored && x10n, 'Archetypes and domains your Express decisions favour']]).filter(([n]) => n).map(([, t]) => t).join('  ·  ');
    ctx.fillText(metaLine, 56, 158);

    // Express only (owner, 25 Dec 2026): nothing is measured yet, so no empty radar and strip; the four blocks take the card
    const bare = !s.domains_explored, bw = bare ? 534 : 320, bh = bare ? 160 : 124;
    // Radar on the right, with the 18 domain codes around it
    const rx = 965;
    const ry = 312;
    const rMax = 128;
    const n = profile.domains.length || 18;
    if (!bare) {
    const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    [0.25, 0.5, 0.75, 1].forEach((f) => {
      ctx.beginPath();
      ctx.arc(rx, ry, rMax * f, 0, Math.PI * 2);
      ctx.strokeStyle = P.ring;
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    profile.domains.forEach((d, i) => {
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + rMax * Math.cos(ang(i)), ry + rMax * Math.sin(ang(i)));
      ctx.strokeStyle = P.spoke;
      ctx.stroke();
    });
    ctx.beginPath();
    profile.domains.forEach((d, i) => {
      const r = d.score !== null ? Math.max(10, scoreRatio(d.score) * rMax) : 8;
      const x = rx + r * Math.cos(ang(i));
      const y = ry + r * Math.sin(ang(i));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = P.radarFill;
    ctx.fill();
    ctx.strokeStyle = P.radar;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    profile.domains.forEach((d, i) => {
      const a = ang(i), c = Math.cos(a);
      ctx.textAlign = Math.abs(c) < 0.18 ? 'center' : c > 0 ? 'left' : 'right';
      ctx.fillStyle = d.score !== null ? P.code : P.codeOff;
      ctx.fillText(d.id, rx + (rMax + 14) * c, ry + (rMax + 14) * Math.sin(a));
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    }

    // Top 4 genes on the left (strengths only), titles in the chosen style
    const genes = (profile.genes || []).slice(0, 4);
    genes.forEach((g, idx) => {
      const gx = 56 + (idx % 2) * (bw + 20);
      const gy = 188 + Math.floor(idx / 2) * (bh + (bare ? 20 : 14));
      const top = g.level === 'confirmed' || g.level === 'extraordinary';
      ctx.save();
      if (P.shadow) { ctx.shadowColor = P.shadow; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; }
      ctx.fillStyle = P.panel;
      ctx.fillRect(gx, gy, bw, bh);
      ctx.restore();
      ctx.strokeStyle = top ? P.confirmed : P.panelLine;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gx, gy, bw, bh);

      ctx.fillStyle = top ? P.confirmed : P.accent;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(levelLabel(g.level, idx).toUpperCase(), gx + 16, gy + 26);

      ctx.fillStyle = P.name;
      ctx.font = `700 ${bare ? 27 : 21}px "Exo 2", sans-serif`;
      // names of skills are longer than titles of domains: up to two lines
      const words = titleOf(g).split(' '), tl = [''], long = ctx.measureText(titleOf(g)).width > bw - 30;
      if (long) ctx.font = '700 18px "Exo 2", sans-serif';
      for (const w of words) {
        const test = tl[tl.length - 1] ? `${tl[tl.length - 1]} ${w}` : w;
        if (long && tl.length < 2 && tl[0] && ctx.measureText(test).width > 290) tl.push(w); else tl[tl.length - 1] = test;
      }
      tl.forEach((x, j) => {
        let gTitle = x;
        while (gTitle.length > 4 && ctx.measureText(gTitle).width > bw - 30) gTitle = gTitle.slice(0, -2).trimEnd() + '…';
        ctx.fillText(gTitle, gx + 16, gy + (bare ? 70 : tl.length > 1 ? 50 : 54) + j * 21);
      });
      const down = tl.length > 1 ? 16 : 0;

      ctx.fillStyle = P.text;
      ctx.font = `400 ${bare ? 18 : 14}px Inter, sans-serif`;
      const lines = [];
      let line = '';
      for (const w of String(g.praise?.[L] || '').split(' ')) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > bw - 32 && line) { lines.push(line); line = w; } else line = test;
      }
      if (line) lines.push(line);
      const fit = down ? 2 : 3;
      if (lines.length > fit) { lines.length = fit; lines[fit - 1] = lines[fit - 1].replace(/\s*\S*$/, '') + '…'; }
      lines.forEach((ln, j) => ctx.fillText(ln, gx + 16, gy + (bare ? 108 : 80) + down + j * 18));
    });

    // 18-segment DNA strip: level colour, stars, aura, competency depth bar, code under each segment
    if (!bare) {
    const sx = 56, sw = W - 112, gap = 6, sy = 494, sh = 26;
    const cw = (sw - gap * (n - 1)) / n;
    ctx.fillStyle = P.label;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(L === 'uk' ? 'СМУГА ДНК · 18 ДОМЕНІВ' : 'DNA STRIP · 18 DOMAINS', sx, sy - 12);
    profile.domains.forEach((d, i) => {
      const x = sx + i * (cw + gap);
      const st = stripState(d), aura = stripAura(d), cols = P.node[st] || CARD_NODE[st] || P.node[''] || CARD_NODE[''];
      let fill = cols[0];
      if (cols.length > 1) {
        const gr = ctx.createLinearGradient(x, sy, x + cw, sy + sh);
        cols.forEach((c, k) => gr.addColorStop(k / (cols.length - 1), c));
        fill = gr;
      }
      ctx.save();
      if (aura) { ctx.shadowColor = CARD_AURA[aura]; ctx.shadowBlur = 4 + aura * 4; }
      ctx.fillStyle = fill;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, sy, cw, sh, 5); else ctx.rect(x, sy, cw, sh);
      ctx.fill();
      ctx.restore();
      if (aura) {
        ctx.strokeStyle = CARD_AURA[aura];
        ctx.lineWidth = aura === 3 ? 2 : 1.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - 1, sy - 1, cw + 2, sh + 2, 6); else ctx.rect(x - 1, sy - 1, cw + 2, sh + 2);
        ctx.stroke();
      }
      const sym = stripSym(st);
      if (sym) {
        ctx.fillStyle = st === 'apex' ? '#ffffff' : '#78350f';
        ctx.font = '700 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sym, x + cw / 2, sy + sh / 2 + 1);
      }
      if (d.hard_strong_families > 0) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + cw - 5, sy + 5, 2.2, 0, Math.PI * 2); ctx.fill(); }
      if (d.has_written4) { ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x + 3, sy + sh - 7, 4, 4); }
      ctx.fillStyle = P.accent;   // only the filled part, never the empty rest (owner, 25 Dec 2026)
      ctx.fillRect(x, sy + sh + 5, cw * covRatio(d), 3);
      ctx.fillStyle = d.score !== null ? P.code : P.codeOff;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(d.id, x + cw / 2, sy + sh + 24);
      ctx.textAlign = 'left';
    });
    }

    // Footer
    ctx.fillStyle = P.label;
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillText(`mykola.pp.ua/challenge/express/  ·  ${fmtDate(new Date().toISOString())}`, 56, H - 42);
    return canvas;
  }

  if (location.hostname === 'localhost') window.__accCard = renderCumulativeCardCanvas;   // local visual checks only

  function downloadCumulativeCard(profile, displayName) {
    try { window.__send && window.__send('share_download_png', { e: 'profile' }); } catch (e) { /* tracking only */ }
    const theme = pageTheme();
    const canvas = renderCumulativeCardCanvas(profile, displayName, theme);
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `managerial-dna-profile${theme === 'light' ? '-light' : ''}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  }

  async function uploadCumulativeCardJpeg(profile, displayName) {
    const canvas = renderCumulativeCardCanvas(profile, displayName);
    if (!canvas) return;
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
    if (!blob) return;
    await fetch('/api/challenge/express/profile/image?size=wide', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'image/jpeg' },
      body: blob,
    }).catch(() => {});
  }

  function renderTimelineChart(timeline) {
    const pts = (timeline || []).filter((p) => p && Number.isFinite(Number(p.score)));
    if (pts.length < 2) return null;
    const W = 320, H = 96, padL = 24, padR = 12, padT = 12, padB = 22;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const xAt = (i) => padL + (pts.length === 1 ? plotW / 2 : (i / (pts.length - 1)) * plotW);
    const yAt = (v) => padT + plotH - (Math.max(0, Math.min(4, Number(v))) / 4) * plotH;

    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      style: 'width:100%;height:auto;display:block;overflow:visible;',
      role: 'img',
      'aria-label': L === 'uk' ? 'Динаміка зростання рівня домену' : 'Domain growth timeline chart',
    });

    // Quiet guides without numbers: the line compares the person with their own past, not with a maximum
    [1, 2, 3, 4].forEach((lv) => {
      const y = yAt(lv).toFixed(1);
      svg.append(svgEl('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: 'rgba(148,163,184,0.22)', 'stroke-width': '1', 'stroke-dasharray': lv === 3 ? '3 2' : null }));
    });

    const coords = pts.map((p, i) => [xAt(i), yAt(p.score)]);
    const linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    svg.append(svgEl('path', { d: areaPath, fill: 'rgba(56,189,248,0.14)' }));
    svg.append(svgEl('path', { d: linePath, fill: 'none', stroke: '#38bdf8', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

    pts.forEach((p, i) => {
      const [x, y] = coords[i];
      const isLast = i === pts.length - 1;
      const dot = svgEl('circle', {
        cx: x.toFixed(1), cy: y.toFixed(1), r: isLast ? '4' : '3',
        fill: isLast ? '#f59e0b' : '#38bdf8', stroke: '#0f172a', 'stroke-width': '1',
      });
      dot.append(svgEl('title', {}, `${p.date || ''} · ${T.modes?.[p.mode] || p.mode} · ${Number(p.score).toFixed(1)}`));
      svg.append(dot);
    });

    // First & last date labels
    const firstDate = pts[0].date ? pts[0].date.slice(5) : '';
    const lastDate = pts[pts.length - 1].date ? pts[pts.length - 1].date.slice(5) : '';
    svg.append(svgEl('text', { x: padL, y: H - 4, fill: 'var(--muted, #94a3b8)', 'font-size': '9', 'font-family': 'var(--mono, monospace)' }, firstDate));
    svg.append(svgEl('text', { x: W - padR, y: H - 4, 'text-anchor': 'end', fill: 'var(--muted, #94a3b8)', 'font-size': '9', 'font-family': 'var(--mono, monospace)' }, lastDate));

    const firstVal = Number(pts[0].score);
    const lastVal = Number(pts[pts.length - 1].score);
    const diff = Math.round((lastVal - firstVal) * 10) / 10;
    const summaryTxt = L === 'uk'
      ? `Динаміка (${pts.length} тестів): ${firstVal.toFixed(1)} → ${lastVal.toFixed(1)}${diff > 0 ? ` (+${diff.toFixed(1)})` : ''}`
      : `Growth timeline (${pts.length} tests): ${firstVal.toFixed(1)} → ${lastVal.toFixed(1)}${diff > 0 ? ` (+${diff.toFixed(1)})` : ''}`;

    return el('div', { class: 'acc-timeline', style: 'margin:12px 0 10px;padding:10px 12px;border:1px solid var(--line, rgba(148,163,184,.25));background:rgba(15,23,42,.04);' },
      el('p', { class: 'note', style: 'margin:0 0 6px;font-size:.82rem;font-weight:600;' }, summaryTxt),
      svg);
  }

  // Express 10 in the profile (owner, 20 Dec 2026): the archetypes and domains with the most decisions in their favour
  // across the person's Express attempts, and what is new or stronger since the attempt before. Only counts of supporting
  // decisions, never a share of a maximum. With no competency assessment yet, it invites to one that confirms them.
  // every finished test, Express included; older shared snapshots have only attempts_count
  function testsN(s) { return s.tests_count ?? s.attempts_count; }
  // Cross-cutting skills shown by answers in different situations (owner, 25 Dec 2026): every answer reaches the profile
  function crossSection(list) {
    if (!list || !list.length) return '';
    const uk = L === 'uk';
    return el('section', { class: 'panel acc-x10 acc-cross' },
      el('h2', { class: 'acc-h2' }, uk ? 'Наскрізні вміння' : 'Cross-cutting skills'),
      PUB ? '' : el('p', { class: 'note' }, uk ? 'Їх видно у ваших відповідях незалежно від домену.' : 'Your answers show them whatever the domain.'),
      el('div', { class: 'acc-x10-row' }, ...list.map((x) => el('article', { class: 'acc-x10-tile mx-line is-a' },
        el('h4', {}, x.name?.[L] || x.name?.en || x.id),
        el('p', { class: 'note' }, uk ? `${x.situations} ${plural(x.situations, 'ситуація', 'ситуації', 'ситуацій')}` : `${x.situations} situations`)))));
  }
  function express10Section(e, onlyExpress) {
    if (!e || (!e.archetypes.length && !e.domains.length)) return '';
    const uk = L === 'uk';
    const badge = (x) => (x.new ? el('span', { class: 'acc-x10-new' }, uk ? 'нове' : 'new')
      : x.proof ? el('span', { class: 'acc-x10-new is-more' }, uk ? 'підтверджено відповідями' : 'confirmed by answers')
      : x.more > 0 ? el('span', { class: 'acc-x10-new is-more' }, uk ? 'більше підтверджень' : 'more support') : '');
    const tile = (x, k, i) => el('article', { class: `acc-x10-tile mx-line is-${k}${i === 0 ? ' is-lead' : ''}` },
      el('h4', {}, x.name?.[L] || x.name?.en || x.id, ' ', badge(x)),
      el('p', { class: 'note' }, fmt(uk ? ((x.decisions % 10 >= 1 && x.decisions % 10 <= 4 && (x.decisions % 100 < 11 || x.decisions % 100 > 14)) ? '{n} рішення' : '{n} рішень') : (x.decisions === 1 ? '{n} decision' : '{n} decisions'), { n: x.decisions })));
    const block = (head, list, k) => (list.length ? el('div', { class: 'acc-x10-block' }, el('h3', {}, head), el('div', { class: 'acc-x10-row' }, ...list.map((x, i) => tile(x, k, i)))) : '');
    return el('section', { class: 'panel acc-x10' },
      el('div', { class: 'mx-line' }, el('h2', { class: 'acc-h2' }, PUB ? (uk ? 'Управлінський стиль' : 'Management style') : uk ? 'Ваш управлінський стиль' : 'Your management style'),
        el('p', { class: 'eyebrow' }, uk ? 'ЕКСПРЕС · УПРАВЛІНСЬКІ СХИЛЬНОСТІ' : 'EXPRESS · MANAGEMENT PREFERENCES')),
      PUB ? '' : el('p', { class: 'note' }, uk ? 'За всіма вашими спробами Експрес: архетипи й сфери, на користь яких ви найчастіше ухвалювали рішення.' : 'Across all your Express attempts: the archetypes and domains your decisions favour most often.'),
      block(uk ? 'Архетипи' : 'Archetypes', e.archetypes, 'a'),
      block(uk ? 'Сфери управління' : 'Management domains', e.domains, 'd'),
      !PUB && onlyExpress ? el('p', { class: 'note acc-x10-next' }, uk ? 'Щоб підтвердити конкретні компетенції й управлінські стилі, пройдіть Оптимальний, Стандарт або Глибокий аналіз.' : 'To confirm specific competencies and management styles, take Optimal, Standard or Deep.') : '',
      PUB ? '' : el('p', { class: 'cta-row' },
        el('a', { class: onlyExpress ? 'btn' : 'btn ghost', href: `${PRE}/challenge/express/` }, onlyExpress ? (uk ? 'Обрати наступне оцінювання' : 'Choose the next assessment') : (uk ? 'Пройти Експрес ще раз' : 'Take Express again'))));
  }

  function renderProfile(profile) {
    const wrap = el('div', { class: 'acc-dna' });
    const s = profile.summary;

    // Only Express 10 so far: what it shows, and the way to confirm competencies
    // plus the card with archetypes and domains (owner, 25 Dec 2026)
    // answers of an unfinished test are measured too, so the profile opens with them
    const measured = s.attempts_count > 0 || s.domains_explored > 0, onlyX = !measured && !!profile.express10;
    if (onlyX && !profile.genes?.length) {
      wrap.append(express10Section(profile.express10, true));
      return wrap;
    }
    // Empty state: signed in, 0 finished tests yet
    if (!measured && !onlyX) {
      // an empty account shows one button (owner, 9 Dec 2026)
      wrap.append(
        el('section', { class: 'panel acc-empty' },
          el('p', { class: 'cta-row' },
            el('a', { class: 'btn', href: `${PRE}/challenge/express/` }, L === 'uk' ? 'Відкрийте свою Менеджерську ДНК' : 'Discover your Managerial DNA')
          )
        )
      );
      return wrap;
    }

    // 1. Praise-first Top Hero + KPI strip + Cumulative Certificate Card download
    const unitsObserved = profile.domains.reduce((n, d) => n + (d.units_observed || 0), 0);
    const unitsTotal = profile.domains.reduce((n, d) => n + (d.units_total || 0), 0);
    const kpis = el('div', { class: testsN(s) ? 'acc-kpis' : 'acc-kpis is-four' },
      el('div', { class: 'acc-kpi is-comp' },
        el('strong', {}, String(unitsObserved)),
        el('span', {}, L === 'uk' ? 'компетенцій спостережено' : 'competencies observed')),
      el('div', { class: 'acc-kpi' }, el('strong', {}, String(s.domains_explored)), el('span', {}, L === 'uk' ? plural(s.domains_explored, 'домен досліджено', 'домени досліджено', 'доменів досліджено') : s.domains_explored === 1 ? 'Domain explored' : T.kpiDomains)),
      !testsN(s) ? '' : el('div', { class: 'acc-kpi' }, el('strong', {}, String(testsN(s))), el('span', {}, L === 'uk' ? plural(testsN(s), 'тест пройдено', 'тести пройдено', 'тестів пройдено') : testsN(s) === 1 ? 'Test completed' : T.kpiTests)),
      el('div', { class: 'acc-kpi' }, el('strong', {}, String(s.unique_items_answered)), el('span', {}, T.kpiQuestions)),
      el('div', { class: 'acc-kpi' }, el('strong', {}, String(s.strong_domains_count)), el('span', {}, L === 'uk' ? plural(s.strong_domains_count, 'сильний домен', 'сильні домени', 'сильних доменів') : s.strong_domains_count === 1 ? 'Strong domain' : T.kpiStrong))
    );

    const seenPerLevel = {};
    const genesGrid = el('div', { class: 'acc-genes' },
      ...(profile.genes || []).map((g) => {
        const idx = seenPerLevel[g.level] || 0;
        seenPerLevel[g.level] = idx + 1;
        return el('article', { class: `acc-gene is-${g.level}` },
          el('div', { class: 'mx-line' }, el('h3', {}, titleOf(g)), el('p', { class: 'acc-gene-lvl' }, levelLabel(g.level, idx))),
          (g.name?.[L] || g.id) === titleOf(g) ? '' : el('p', { class: 'acc-gene-dom' }, g.name?.[L] || g.id),
          el('p', { class: 'note' }, g.praise?.[L] || '')
        );
      })
    );

    const weakIds = profile.growth?.recommended_focus || [];
    const strengthenUrl = weakIds.length
      ? `${PRE}/challenge/express/?domains=${encodeURIComponent(weakIds.join(','))}#custom`
      : `${PRE}/challenge/express/`;

    // Next domains to grow (Anty entry 53, 2.2): constructive, only when some of the 18 are not strong yet
    let recoStrip = '';
    const strongN = s.strong_domains_count || 0;
    const toGrow = (s.domains_total || profile.domains.length) - strongN;
    const focus = weakIds.map((id) => profile.domains.find((d) => d.id === id)).filter(Boolean);
    if (!PUB && toGrow > 0 && focus.length) {
      const goBtn = el('button', {
        type: 'button',
        class: 'btn acc-inline-btn',
        onclick: () => startQuickSession(goBtn, { domainIds: focus.map((d) => d.id), difficulty: 'balanced' }),
      }, L === 'uk' ? 'Практика за цими доменами (до 10)' : 'Practise these domains (up to 10)');
      const lead = strongN
        ? fmt(L === 'uk' ? 'Сильних доменів уже {s}. Що розвивати далі:' : '{s} domains are already strong. What to grow next:', { s: strongN, g: toGrow })
        : (L === 'uk' ? 'Ваші наступні домени для розвитку:' : 'Your next domains to grow:');
      recoStrip = el('div', { class: 'acc-reco' },
        el('p', { class: 'acc-reco-lead' }, lead),
        el('div', { class: 'acc-reco-row' },
          ...focus.map((d) => el('button', { type: 'button', class: 'acc-chip acc-reco-chip', onclick: () => goDomain(d.id) },
            el('b', {}, d.id), ` ${d.name?.[L] || d.id}`)),
          goBtn));
    }

    // 18-segment DNA strip; a click opens the domain in the inspector below (Anty entry 53, 2.4)
    const stripSlot = el('div', { class: 'acc-strip-slot' });
    const goDomain = (id) => {
      selectDomain(id);
      const target = window.matchMedia('(max-width: 860px)').matches ? inspector : radarSection;
      target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    };

    // Title style switcher (Anty entry 53, 2.1): gene cards, inspector subtitle and the profile card follow it
    const toneSwitch = el('div', { class: 'acc-tone', role: 'group', 'aria-label': L === 'uk' ? 'Стиль назв' : 'Title style' },
      el('span', { class: 'acc-tone-lead' }, L === 'uk' ? 'Стиль назв' : 'Title style'),
      ...TONES.map((t) => el('button', {
        type: 'button',
        class: 'acc-tone-btn',
        'aria-pressed': t === tone ? 'true' : 'false',
        onclick: () => {
          if (t === tone) return;
          tone = t;
          if (!PUB) try { localStorage.setItem('mk-dna-tone', t); } catch (e) { /* this visit only */ }
          keepDomain = activeId;
          nameListeners.delete(onName);
          wrap.replaceWith(renderProfile(profile));
        },
      }, TONE_LABEL[t])));

    // Compact "Latest Run" progress strip (rewards new competencies & Hard proofs even when score holds steady)
    let highlightsBar = '';
    const hl = profile.latest_highlights;
    if (hl) {
      const parts = [];
      if (hl.new_competencies > 0) parts.push(L === 'uk' ? `+${hl.new_competencies} ${plural(hl.new_competencies, 'нова компетенція', 'нові компетенції', 'нових компетенцій')}` : `+${hl.new_competencies} competencies confirmed`);
      if (hl.new_hard_strong > 0) parts.push(L === 'uk' ? `+${hl.new_hard_strong} ${plural(hl.new_hard_strong, 'складне', 'складні', 'складних')} L4–L5` : `+${hl.new_hard_strong} Hard (L4–L5) passed`);
      if (hl.new_written4 > 0) parts.push(L === 'uk' ? `+${hl.new_written4} ${plural(hl.new_written4, 'письмова', 'письмові', 'письмових')} 4/4` : `+${hl.new_written4} written 4/4`);
      if (hl.new_domains > 0) parts.push(L === 'uk' ? `+${hl.new_domains} ${plural(hl.new_domains, 'новий домен', 'нові домени', 'нових доменів')}` : `+${hl.new_domains} new ${hl.new_domains === 1 ? 'domain' : 'domains'}`);
      if (hl.domains_leveled_up > 0) parts.push(L === 'uk' ? `${hl.domains_leveled_up} ${plural(hl.domains_leveled_up, 'домен зріс', 'домени зросли', 'доменів зросли')}` : `${hl.domains_leveled_up} ${hl.domains_leveled_up === 1 ? 'domain' : 'domains'} leveled up`);
      if (parts.length) {
        const prefix = hl.mode === 'single' ? (L === 'uk' ? `Останній тест «${modeLabel(hl.mode)}»:` : `Latest ${modeLabel(hl.mode)} test:`) : L === 'uk' ? `Останній ${modeLabel(hl.mode)}:` : `Latest ${modeLabel(hl.mode)}:`;
        highlightsBar = el('p', { class: 'acc-highlights' },
          el('strong', {}, prefix),
          ' ',
          parts.join(' · ')
        );
      }
    }

    // Compact micro-milestones pill row
    const msList = (profile.milestones || []).filter((k) => MILESTONE_META[k]);
    const milestonesRow = msList.length
      ? el('div', { class: 'acc-milestones' },
          ...msList.map((k) => el('span', { class: `acc-ms-pill is-${k}`, title: MILESTONE_META[k][1] }, MILESTONE_META[k][0]))
        )
      : '';

    // DNA card block (owner, 9 Dec 2026): a live preview of the profile card, with download, private access and
    // "strengthen profile" beside it. The card shows the name from the page header and the chosen title style.
    const cardBox = el('div', { class: 'acc-card-preview' });
    let cardSection = '';
    let onName = () => {};
    if (!PUB) {
    const drawCard = () => {
      const c = renderCumulativeCardCanvas(profile, currentName, pageTheme());
      if (!c) return;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', L === 'uk' ? 'Попередній перегляд карти профілю' : 'Profile map preview');
      cardBox.replaceChildren(c);
    };
    drawCard();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawCard).catch(() => {});
    new MutationObserver(() => { if (cardBox.isConnected) drawCard(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });   // the theme switch redraws the card
    onName = () => drawCard();
    nameListeners.add(onName);

    const pubBar = el('div', { class: 'acc-pub-bar' });
    const pubMsg = el('p', { class: 'note acc-pub-msg', 'aria-live': 'polite' });
    let pubState = null;
    const needName = () => {
      pubMsg.textContent = L === 'uk' ? 'Спершу додайте імʼя та прізвище вгорі сторінки.' : 'Add your name at the top of the page first.';
      openNameEditor();
    };
    const drawPub = () => {
      pubBar.replaceChildren();
      if (!pubState) {
        const pubBtn = el('button', {
          type: 'button',
          class: 'btn ghost',
          onclick: async () => {
            const nm = currentName;
            if (!nm) return needName();
            pubBtn.disabled = true;
            pubMsg.textContent = L === 'uk' ? 'Створюю посилання...' : 'Creating the link...';
            const r = await fetch('/api/challenge/express/profile/public', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ name: nm, show_name: true, searchable: false, locale: L, tone }),
            });
            const d = r.ok ? await r.json() : null;
            if (d?.public) {
              pubState = d.public;
              try { window.__send && window.__send('share_publish', { e: 'profile on' }); } catch (e) { /* tracking only */ }
              await uploadCumulativeCardJpeg(profile, nm);
              pubMsg.textContent = L === 'uk' ? 'Приватне посилання створено. За ним видно ваш профіль Менеджерської ДНК та імʼя, без пошти, звітів і зон розвитку.' : 'Private link created. It shows your Managerial DNA profile and name, without your email, reports or growth zones.';
              drawPub();
            } else {
              pubBtn.disabled = false;
              pubMsg.textContent = L === 'uk' ? 'Не вдалося створити посилання.' : 'Could not create the link.';
            }
          },
        }, L === 'uk' ? 'Створити приватний доступ' : 'Create private access');
        pubBar.append(pubBtn);
        return;
      }
      const fullUrl = `${location.origin}${L === 'uk' ? '/uk' : ''}${pubState.path}`;
      const copyBtn = el('button', {
        type: 'button',
        class: 'btn ghost',
        onclick: async () => {
          try { window.__send && window.__send('share_copy_link', { e: 'profile' }); } catch (e) { /* tracking only */ }
          try { await navigator.clipboard.writeText(fullUrl + '?src=link'); pubMsg.textContent = L === 'uk' ? 'Посилання скопійовано.' : 'Link copied.'; }
          catch (_) { pubMsg.textContent = fullUrl; }
        },
      }, L === 'uk' ? 'Копіювати посилання' : 'Copy link');
      const syncBtn = el('button', {
        type: 'button',
        class: 'btn ghost',
        onclick: async () => {
          if (!currentName) return needName();
          syncBtn.disabled = true;
          const r = await fetch('/api/challenge/express/profile/public', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: currentName, show_name: true, searchable: false, locale: L, tone }),
          });
          const d = r.ok ? await r.json() : null;
          if (d?.public) {
            pubState = d.public;
            await uploadCumulativeCardJpeg(profile, currentName);
            pubMsg.textContent = L === 'uk' ? 'Посилання оновлено.' : 'Link updated.';
          }
          syncBtn.disabled = false;
        },
      }, L === 'uk' ? 'Оновити за посиланням' : 'Update shared card');
      const offBtn = el('button', {
        type: 'button',
        class: 'linkbtn',
        onclick: async () => {
          const r = await fetch('/api/challenge/express/profile/public', { method: 'DELETE', credentials: 'same-origin' });
          if (r.ok) {
            pubState = null;
            pubMsg.textContent = L === 'uk' ? 'Доступ за посиланням вимкнено.' : 'Link access turned off.';
            drawPub();
          }
        },
      }, L === 'uk' ? 'Вимкнути доступ' : 'Turn off access');
      pubBar.append(
        el('a', { href: fullUrl, target: '_blank', rel: 'noopener', class: 'mono-num acc-pub-link' }, fullUrl.replace(/^https?:\/\//, '')),
        el('div', { class: 'acc-pub-actions' }, copyBtn, syncBtn, offBtn)
      );
    };
    drawPub();
    fetch('/api/challenge/express/profile/public', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.public) { pubState = d.public; drawPub(); } })
      .catch(() => {});

    cardSection = el('section', { class: 'panel acc-card-section' },
      el('h2', { class: 'acc-h2' }, L === 'uk' ? 'Карта ДНК' : 'DNA map'),
      el('div', { class: 'acc-card-layout' },
        cardBox,
        el('div', { class: 'acc-card-actions' },
          el('button', { type: 'button', class: 'btn', onclick: () => downloadCumulativeCard(profile, currentName) }, T.certDownload),
          pubBar,
          onlyX ? '' : el('a', { class: 'btn ghost', href: strengthenUrl }, T.strengthenCta),
          pubMsg,
          el('p', { class: 'note acc-card-note' }, L === 'uk'
            ? 'Карта показує імʼя, сильні сторони й прогрес. За посиланням видно цей профіль: імʼя, гени, управлінський стиль, наскрізні вміння, радіальну карту й перелік атестацій (деталі лише тих, які ви опублікували). Зони розвитку, звіти й пошта залишаються приватними.'
            : 'The map shows your name, strengths and progress. The link shows this profile: name, genes, management style, cross-cutting skills, the radial map and the list of assessments (details only for those you published). Growth zones, reports and your email stay private.'))));
    }

    if (onlyX) {
      if (PUB) wrap.append(el('section', { class: 'panel acc-hero' },
        el('p', { class: 'eyebrow' }, L === 'uk' ? 'ПУБЛІЧНИЙ ПРОФІЛЬ МЕНЕДЖЕРСЬКОЇ ДНК' : 'PUBLIC MANAGERIAL DNA PROFILE'),
        el('h1', { class: 'acc-h2 acc-pub-name' }, PUB.name || '')));
      wrap.append(express10Section(profile.express10, true), cardSection);
      if (profile.history?.length) addHistory();
      if (PUB) wrap.append(pubCta(L === 'uk' ? '10 питань, близько 10 хвилин' : '10 questions, about 10 minutes', L === 'uk' ? 'Дізнайся свою Менеджерську ДНК' : 'Discover your Managerial DNA', `${PRE}/challenge/express/?src=${PUB.src}`));
      return wrap;
    }
    wrap.append(
      el('section', { class: 'panel acc-hero' },
        el('div', { class: 'acc-head-row' },
          PUB
            ? el('div', {},
                el('p', { class: 'eyebrow' }, L === 'uk' ? 'ПУБЛІЧНИЙ ПРОФІЛЬ МЕНЕДЖЕРСЬКОЇ ДНК' : 'PUBLIC MANAGERIAL DNA PROFILE'),
                el('h1', { class: 'acc-h2 acc-pub-name' }, PUB.name || ''))
            : el('div', {},
                el('p', { class: 'eyebrow' }, T.dnaEyebrow),
                el('h2', { class: 'acc-h2' }, T.genesH, ' ', hintIcon(T.genesLead))),
          toneSwitch
        ),
        kpis,
        stripSlot,
        recoStrip,
        highlightsBar || milestonesRow ? el('div', { class: 'acc-hl-row' }, highlightsBar, milestonesRow) : '',
        profile.genes?.length ? genesGrid : ''
      ),
      express10Section(profile.express10, false),
      crossSection(profile.cross_skills),
      cardSection,
      PUB ? pubCta(fmt(L === 'uk' ? 'Перевіряються {u} компетенцій в {d} управлінських доменах' : '{u} competencies across {d} managerial domains are assessed', { u: unitsTotal, d: s.domains_total || 18 }),
        L === 'uk' ? 'Дізнайся свою Менеджерську ДНК' : 'Discover your Managerial DNA', `${PRE}/challenge/express/?src=${PUB.src}`) : ''
    );

    // 2. Interactive 18-Domain Radial DNA Map + Domain Inspector
    let activeId = (keepDomain && profile.domains.some((d) => d.id === keepDomain) && keepDomain) || (profile.genes || []).map((g) => g.domain_id || g.id).find((id) => profile.domains.some((d) => d.id === id && d.score !== null)) || (profile.domains.find((d) => d.score !== null)?.id) || profile.domains[0]?.id;
    const radarSlot = el('div', { class: 'dna-radar-slot' });
    const inspector = el('div', { class: 'dna-inspector', 'aria-live': 'polite' });
    const radarSection = el('section', { class: 'panel acc-radar-section' });

    const drawInspector = (domId) => {
      const d = profile.domains.find((x) => x.id === domId);
      if (!d) return;
      inspector.replaceChildren();
      const deltaTitle = !PUB && d.delta !== null && d.delta < 0
        ? (L === 'uk'
            ? 'Уточнено після складніших сценаріїв — повторіть помилки, щоб повернути зростання.'
            : 'Calibrated after harder scenarios — retry missed scenarios to raise your level.')
        : null;
      const deltaBadge = d.delta !== null && d.delta !== 0
        ? el('span', { class: `acc-delta ${d.delta > 0 ? 'is-up' : 'is-down'}`, title: deltaTitle }, `${d.delta > 0 ? '+' : ''}${Number(d.delta).toFixed(1)}`)
        : '';

      const sealTag = d.depth_seal && SEAL_LABELS[d.depth_seal]
        ? el('span', { class: `acc-seal is-${d.depth_seal}` }, SEAL_LABELS[d.depth_seal])
        : '';

      inspector.append(
        el('p', { class: 'acc-gene-lvl acc-insp-top' },
          el('span', {}, `${d.id}${bandLabel(d.band) ? ' · ' + bandLabel(d.band) : ''}${d.confirmed && d.band === 'high' ? ' · ' + T.confirmedTag : ''}`),
          sealTag
        ),
        el('div', { class: 'mx-line' }, el('h3', {}, d.name?.[L] || d.id), toneTitle(d) === (d.name?.[L] || d.id) ? '' : el('p', { class: 'acc-insp-title' }, toneTitle(d))),
        el('div', { class: 'acc-insp-metrics' },
          el('div', {}, el('span', {}, T.mScore), el('strong', {}, fmtScore(d.score), ' ', deltaBadge)),
          el('div', {}, el('span', {}, T.mConf), el('strong', {}, confLabel(d.confidence))),
          el('div', {}, el('span', {}, T.mCov), el('strong', {}, String(d.units_observed)))
        )
      );

      const chart = renderTimelineChart(d.timeline);
      if (chart) inspector.append(chart);

      if (!PUB && (d.ceiling_reason === 'easy_only' || d.ceiling_reason === 'needs_hard')) {
        const isWarmup = d.ceiling_reason === 'easy_only';
        const need = Math.max(1, 2 - (d.hard_strong_families || 0));
        const msg = isWarmup
          ? (L === 'uk'
              ? 'Ви пройшли розминку. Складніші сценарії точніше покажуть ваш рівень.'
              : 'You have done the warm-up. Harder scenarios will show your level more precisely.')
          : (L === 'uk'
              ? `Пройдіть ще ${need} складних (L4–L5) або 1 письмовий сценарій, щоб підсилити цей домен.`
              : `Pass ${need} more Hard (L4–L5) or 1 written scenario to strengthen this domain.`);
        const chBtn = el('button', {
          type: 'button',
          class: 'btn acc-inline-btn',
          onclick: () => startQuickSession(chBtn, { domainId: d.id, difficulty: 'challenge' }),
        }, L === 'uk' ? 'Швидкий виклик L4–L5 (до 10)' : 'Try quick challenge L4–L5');
        inspector.append(
          el('div', { class: `acc-unlock-hint ${isWarmup ? 'is-warmup' : 'is-hard'}` },
            el('span', {}, msg),
            chBtn
          )
        );
      }

      if (!PUB && d.delta !== null && d.delta < 0) {
        const calibMsg = L === 'uk'
          ? `Уточнено на ${Number(d.delta).toFixed(1)} після складніших сценаріїв — точніші дані зміцнюють карту.`
          : `Calibrated by ${Number(d.delta).toFixed(1)} after harder scenarios — sharper data strengthens your map.`;
        const retryBtn = el('button', {
          type: 'button',
          class: 'btn ghost acc-inline-btn',
          onclick: () => startQuickSession(retryBtn, { domainId: d.id, difficulty: 'retry' }),
        }, L === 'uk' ? 'Повторити помилки (до 10)' : 'Retry missed scenarios');
        inspector.append(
          el('div', { class: 'acc-calib-hint' },
            el('span', {}, calibMsg),
            retryBtn
          )
        );
      }

      if (d.top_units?.length) {
        inspector.append(
          el('h4', { class: 'acc-sub-h' }, T.inspUnits),
          el('ul', { class: 'acc-unit-list' },
            ...d.top_units.map((u) => {
              const lv = unitLevelWord(u.score);
              return el('li', {},
                el('span', {}, u.label?.[L] || u.label?.en || u.id),
                lv ? el('span', { class: `acc-unit-badge ${lv.cls}` }, lv.text) : ''
              );
            })
          )
        );
      } else {
        inspector.append(el('p', { class: 'note' }, T.inspEmpty));
      }

      if (PUB) return;   // shared view: no source tests and no training button
      if (d.contributing_attempts?.length) {
        const mkRow = (a) => el('li', {},
          el('a', { href: `${PRE}/challenge/express/#r=${a.id}` },
            `${modeLabel(a.mode)} · ${fmtDate(a.finished_at)} →`
          )
        );
        const firstTwo = d.contributing_attempts.slice(0, 2);
        const rest = d.contributing_attempts.slice(2);
        inspector.append(
          el('h4', { class: 'acc-sub-h' }, T.inspTests),
          el('ul', { class: 'acc-mini-hist' }, ...firstTwo.map(mkRow)),
          rest.length
            ? el('details', { class: 'acc-more-tests' },
                el('summary', {}, fmt(T.moreTests, { n: rest.length })),
                el('ul', { class: 'acc-mini-hist' }, ...rest.map(mkRow))
              )
            : ''
        );
      }

      inspector.append(
        el('div', { class: 'acc-insp-foot' },
          el('a', { class: 'btn ghost', href: `${PRE}/challenge/express/?domains=${encodeURIComponent(d.id)}#custom` }, fmt(T.trainDomain, { d: d.name?.[L] || d.id }))
        )
      );
    };

    const selectDomain = (id) => {
      activeId = id;
      radarSlot.replaceChildren(buildRadar(profile.domains, selectDomain, activeId));
      stripSlot.replaceChildren(buildStrip(profile.domains, goDomain, activeId));
      drawInspector(activeId);
    };
    selectDomain(activeId);

    const legend = el('div', { class: 'dna-legend' },
      el('span', {}, el('i', { class: 'dna-swatch is-extraordinary' }), T.states.extraordinary),
      el('span', {}, el('i', { class: 'dna-swatch is-confirmed' }), T.states.confirmed),
      el('span', {}, el('i', { class: 'dna-swatch is-strong' }), T.states.strong),
      el('span', {}, el('i', { class: 'dna-swatch is-developing' }), T.states.developing),
      el('span', {}, el('i', { class: 'dna-swatch is-weak' }), T.states.weak),
      el('span', {}, el('i', { class: 'dna-swatch is-idle' }), T.states.idle)
    );

    radarSection.append(
      el('h2', { class: 'acc-h2' }, T.radarH, ' ', hintIcon(PUB
        ? (L === 'uk' ? 'Зовнішні дуги показують, скільки компетенцій кожного домену вже спостережено. Натисніть на код домену, щоб переглянути компетенції.' : 'The outer arcs show how many competencies of each domain have been observed. Click a domain code to see its competencies.')
        : T.radarLead)),
      el('div', { class: 'dna-radar-layout' },
        el('div', { class: 'dna-radar-col' }, radarSlot, legend),
        inspector
      )
    );
    wrap.append(radarSection);
    if (PUB) wrap.append(pubCta(L === 'uk' ? 'Можна проходити атестації в своєму темпі, ставити на паузу та повертатися коли зручно' : 'Take assessments at your own pace: pause and come back whenever it suits you',
      L === 'uk' ? 'Почати з Експрес-атестації' : 'Start with the Express assessment', `${PRE}/challenge/express/?src=${PUB.src}#start`));

    // 3. Private Growth / Weak Zones (Collapsible — visible only to user, never in certificates)
    const weakList = profile.growth?.weak_domains || [];
    const unexpList = profile.growth?.unexplored_domains || [];
    if (!PUB && (weakList.length || unexpList.length)) {
      const growthBody = el('div', { class: 'acc-growth-body' },
        el('p', { class: 'note' }, T.growthNote)
      );
      if (weakList.length) {
        growthBody.append(
          el('h3', { class: 'acc-sub-h' }, T.weakH),
          el('div', { class: 'acc-chips' },
            ...weakList.map((w) =>
              el('a', { class: 'acc-chip is-weak', href: `${PRE}/challenge/express/?domains=${encodeURIComponent(w.id)}#custom` },
                `${w.name?.[L] || w.id} · ${fmtScore(w.score)}${bandLabel(w.band) ? ` (${bandLabel(w.band)})` : ''}`
              )
            )
          )
        );
      }
      if (unexpList.length) {
        growthBody.append(
          el('h3', { class: 'acc-sub-h' }, T.unexpH),
          el('div', { class: 'acc-chips' },
            ...unexpList.map((u) =>
              el('a', { class: 'acc-chip', href: `${PRE}/challenge/express/?domains=${encodeURIComponent(u.id)}#custom` },
                u.name?.[L] || u.id
              )
            )
          )
        );
      }
      growthBody.append(
        el('p', { class: 'cta-row', style: 'margin-top:16px' },
          el('a', { class: 'btn', href: strengthenUrl }, T.strengthenCta)
        )
      );

      wrap.append(
        el('details', { class: 'panel acc-growth' },
          el('summary', {}, T.growthSummary),
          growthBody
        )
      );
    }

    // 4. Completed Assessments History (Compact rows with certificate/publish/share icon badges + hints)
    if (profile.history?.length) addHistory();
    function addHistory() {   // hoisted: a profile with only Express lists its tests too
    const certBadge = (icon, hint, href) => {
      const attrs = { class: 'acc-cert-pill', title: hint, 'aria-label': hint };
      if (href) {
        return el('a', { ...attrs, href, target: '_blank', rel: 'noopener' }, icon);
      }
      return el('span', { ...attrs, tabindex: '0', role: 'img' }, icon);
    };
    const ch = T.certHints || {};
    // compact history (owner, 9 Dec 2026): two columns on wide screens, the latest 8 first, the rest on request
    const HIST_FIRST = 8;
    // shared view: every assessment is listed; only those with their own public page open (owner, 9 Dec 2026)
    const pubItem = (h) => {
      const inner = [el('span', { class: `acc-mode is-${h.mode}` }, modeLabel(h.mode)), el('strong', {}, fmtDate(h.finished_at)),
        el('span', { class: 'acc-hist-sub' }, histStats(h.questions_answered, h.domains_sampled))];
      if (!h.public_code) return el('li', { class: 'acc-hist-item is-static' }, el('div', { class: 'acc-hist-main' }, ...inner));
      const href = `${PRE}/r/${h.public_code}`;
      return el('li', { class: 'acc-hist-item' },
        el('a', { class: 'acc-hist-main', href }, ...inner),
        el('span', { class: 'acc-cert-icons' }, certBadge('🌐', L === 'uk' ? 'Опублікований результат' : 'Published result', href)),
        el('a', { class: 'acc-open-link', href, 'aria-label': `${L === 'uk' ? 'Відкрити результат' : 'Open the result'} ${fmtDate(h.finished_at)}` }, '→'));
    };
    const histItem = (h) => {
      if (PUB) return pubItem(h);
      const c = h.cert || {};
      const icons = [];
      if (c.issued) icons.push(certBadge('🏅', ch.issued || 'Result card generated'));
      if (c.public_code) icons.push(certBadge('🌐', fmt(ch.published || 'Published public page (/r/{code})', { code: c.public_code }), `${PRE}/r/${c.public_code}`));
      if (c.has_image) icons.push(certBadge('🖼️', ch.image || 'Shareable image saved'));
      if (!icons.length) icons.push(certBadge('🔒', ch.private || 'Private report only'));
      return el('li', { class: 'acc-hist-item' },
        el('a', { class: 'acc-hist-main', href: `${PRE}/challenge/express/#r=${h.id}` },
          el('span', { class: `acc-mode is-${h.mode}` }, modeLabel(h.mode)),
          el('strong', {}, fmtDate(h.finished_at)),
          el('span', { class: 'acc-hist-sub' }, histStats(h.questions_answered, h.domains_sampled))),
        el('span', { class: 'acc-cert-icons' }, ...icons),
        el('a', { class: 'acc-open-link', href: `${PRE}/challenge/express/#r=${h.id}`, 'aria-label': `${T.openReport} ${fmtDate(h.finished_at)}` }, '→'));
    };
    const histList = (items) => el('ul', { class: 'acc-hist-list' }, ...items.map(histItem));
    wrap.append(
      el('section', { class: 'panel acc-history' },
        el('h2', { class: 'acc-h2' }, fmt(T.histH, { n: profile.history.length }), ' ', hintIcon(PUB
          ? (L === 'uk' ? 'Деталі відкриваються лише для атестацій, які власник профілю опублікував.' : 'Details open only for the assessments the profile owner has published.')
          : T.histLead)),
        histList(profile.history.slice(0, HIST_FIRST)),
        profile.history.length > HIST_FIRST
          ? el('details', { class: 'acc-more-tests acc-hist-more' },
              el('summary', {}, fmt(T.moreTests, { n: profile.history.length - HIST_FIRST })),
              histList(profile.history.slice(HIST_FIRST)))
          : ''
      )
    );
    }
    if (PUB) wrap.append(pubCta(L === 'uk' ? 'Без СМС та реєстрації. Але з профілем буде зручніше' : 'No SMS, no sign-up needed. A profile just makes it handier',
      L === 'uk' ? 'Створити свій акаунт (безкоштовно)' : 'Create your account (free)', `${PRE}/account/`));

    return wrap;
  }

  async function draw(note) {
    let me = null;
    try {
      me = await (await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })).json();
    } catch (e) { /* offline */ }
    box.replaceChildren();
    document.querySelector('.acc-name-row')?.remove();
    if (note) box.append(el('p', { class: 'note' }, note));
    if (!me) return box.append(el('p', {}, T.err));
    const av = Object.keys(me.available || {}).filter((p) => me.available[p]);
    if (!me.signed_in) {
      if (!av.length) return box.append(el('p', {}, T.off));
      box.append(el('div', { class: 'panel' },
        el('p', { class: 'cta-row' }, ...av.map((p, i) => startAuth(p, i ? 'btn ghost' : 'btn'))),
        /LinkedInApp/i.test(navigator.userAgent) && me.available.google ? el('p', { class: 'note' }, T.linkedIn) : '',
        el('p', { class: 'note', html: T.privacy })
      ));
      return;
    }

    // Signed in: immediately load and render cumulative Managerial DNA dashboard
    const dnaSlot = el('div', { class: 'acc-dna-slot' }, el('p', { class: 'note panel' }, T.loadingProfile));
    // premium gift (owner, 16 Dec 2026): at the very top while the grant is active, with the owner's greeting (e.g. a prize);
    // ends_at is exclusive, so the last day shown is the day before it in Kyiv
    if (me.premium_until) {
      const last = new Date(new Date(me.premium_until).getTime() - 1).toLocaleDateString(L === 'uk' ? 'uk-UA' : 'en-GB', { timeZone: 'Europe/Kyiv', day: 'numeric', month: 'long', year: 'numeric' });
      const g = me.premium_greeting && (me.premium_greeting[L] || me.premium_greeting.uk || me.premium_greeting.en);
      box.prepend(el('section', { class: 'panel acc-gift' },
        el('p', { class: 'acc-gift-tag' }, L === 'uk' ? '🎁 Подарунок · Преміум' : '🎁 Gift · Premium'),
        g ? el('h2', {}, g) : '',
        el('p', {}, L === 'uk' ? `Безлімітний доступ до всіх форматів Менеджерської ДНК до ${last} включно.` : `Unlimited access to every Managerial DNA format until ${last} inclusive.`)));
    }
    box.append(dnaSlot);
    // thanks for found mistakes (owner, 22 Dec 2026): what the person helped to fix, and the month they earned; no target or count left
    fetch('/api/challenge/express/feedback/mine', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((f) => {
      if (!f || !f.fixed || !dnaSlot.isConnected) return;
      const uk = L === 'uk', until = f.premium_until && new Date(f.premium_until).toLocaleDateString(uk ? 'uk-UA' : 'en-GB', { timeZone: 'Europe/Kyiv', day: 'numeric', month: 'long', year: 'numeric' });
      dnaSlot.before(el('section', { class: 'panel acc-gift' },
        el('p', { class: 'acc-gift-tag' }, uk ? (until ? '🎁 Подяка · Преміум' : '💛 Подяка') : (until ? '🎁 Thank you · Premium' : '💛 Thank you')),
        el('h2', {}, uk ? 'Дякуємо, що робите тест кращим!' : 'Thank you for making the test better!'),
        el('p', {}, uk ? `Помилок виправлено завдяки вам: ${f.fixed}.` : `Mistakes fixed thanks to you: ${f.fixed}.`),
        until ? el('p', {}, uk ? `До ${until} у вас безлімітний доступ до всіх форматів Менеджерської ДНК.` : `Until ${until} you have unlimited access to every Managerial DNA format.`) : ''));
    }).catch(() => { /* offline: the page works without it */ });

    // Account settings block below dashboard
    const settings = el('section', { class: 'panel acc-settings' });
    const statusRow = el('p', { class: 'acc-status', style: 'display:flex;align-items:center;gap:10px;' });
    if (me.avatar_url) {
      statusRow.append(el('img', {
        src: me.avatar_url,
        alt: '',
        width: '36',
        height: '36',
        referrerpolicy: 'no-referrer',
        style: 'width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid var(--line);flex-shrink:0;',
      }));
    }
    statusRow.append(el('span', {}, T.signedWith.replace('{p}', me.linked.map((p) => NAME[p] || p).join(' + ') || (L === 'uk' ? 'тестовий акаунт' : 'a test account'))));
    const who = el('div', { class: 'mx-line is-start' }, statusRow);
    settings.append(who);
    // which Google account this is (owner, 9 Dec 2026): the email is shown only here, to the signed-in person
    const gmail = me.emails && me.emails.google;
    if (gmail) who.append(el('p', { class: 'acc-email' }, el('span', {}, L === 'uk' ? 'Пошта Google:' : 'Google email:'), ' ', el('strong', {}, gmail)));
    else if (me.linked.includes('google')) who.append(el('p', { class: 'note acc-email' }, L === 'uk' ? 'Пошта Google зʼявиться тут після наступного входу через Google.' : 'Your Google email will appear here after your next Google sign-in.'));
    if (note && note !== T.ok) settings.prepend(el('p', { class: 'note' }, note));
    const more = av.filter((p) => !me.linked.includes(p));
    if (more.length) {
      settings.append(el('p', { class: 'cta-row' }, ...more.map((p) => {
        const a = startAuth(p, 'btn ghost');
        a.textContent = T.link.replace('{p}', () => NAME[p]);
        return a;
      })));
    }
    // no "back" buttons (owner, 9 Dec 2026): the menu and the logo are always at hand
    if (me.owner) settings.append(el('p', { class: 'cta-row' }, el('a', { class: 'btn ghost', href: '/admin/people/' }, 'Відвідувачі (Admin)'), ' ', el('a', { class: 'btn ghost', href: '/admin/item-stats/' }, 'Item Stats (Admin)'), ' ', el('a', { class: 'btn ghost', href: '/admin/feedback/' }, 'Відгуки (Admin)'), ' ', el('a', { class: 'btn ghost', href: '/admin/mimeon/' }, 'Mimeon (Admin)')));
    const ask = el('p', { class: 'note', hidden: '' });
    // owner, 17 Dec 2026: after signing out the person lands on the Express start page
    const out = (path) => async () => { const ok = await postAuth(path); if (ok) { location.href = `${PRE}/challenge/express/`; return; } draw(T.err); };
    settings.append(
      el('div', { class: 'acc-actions' },
        el('button', { class: 'linkbtn', type: 'button', onclick: out('logout') }, T.out),
        el('button', { class: 'linkbtn', type: 'button', onclick: out('logout-all') }, T.outAll),
        el('button', { class: 'linkbtn acc-del', type: 'button', onclick: () => { ask.hidden = false; } }, T.del)
      ),
      ask,
      el('p', { class: 'note', html: T.privacy })
    );
    ask.append(
      T.delAsk, ' ',
      el('button', { class: 'btn ghost', type: 'button', onclick: out('delete') }, T.delYes), ' ',
      el('button', { class: 'linkbtn', type: 'button', onclick: () => { ask.hidden = true; } }, T.cancel)
    );
    box.append(settings);

    // Fetch cumulative profile
    try {
      const res = await fetch('/api/challenge/express/profile', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const savedName = data?.display_name || me.display_name || readNameCookie();
        if (savedName) {
          document.cookie = `mdna_name=${encodeURIComponent(savedName)}; path=/; max-age=31536000; SameSite=Lax`;
        }
        setName(savedName);
        mountNameRow();
        if (data?.profile) {
          dnaSlot.replaceChildren(renderProfile(data.profile));
          return;
        }
      }
      dnaSlot.replaceChildren(el('p', { class: 'note panel' }, T.profileErr));
    } catch (e) {
      dnaSlot.replaceChildren(el('p', { class: 'note panel' }, T.profileErr));
    }
  }

  if (PUB && PUB.profile) box.replaceChildren(renderProfile(PUB.profile));
  else draw(flash === 'ok' ? T.ok : flash === 'failed' ? T.failed : null);
})();
