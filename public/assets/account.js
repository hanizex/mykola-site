/* Account & Cumulative Managerial DNA Dashboard (Phase 1, 7 Dec 2026) */
(() => {
  const cfgEl = document.getElementById('acc-cfg');
  const box = document.getElementById('acc');
  if (!cfgEl || !box) return;
  const CFG = JSON.parse(cfgEl.textContent);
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
  const startQuickSession = async (btn, { domainId, difficulty }) => {
    if (!btn || btn.disabled) return;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = L === 'uk' ? 'Запуск…' : 'Starting…';
    try {
      const r = await fetch('/api/challenge/express/attempts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locale: L, plan: 'custom-10-v1', domains: [domainId], difficulty }),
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
    location.href = `${PRE}/challenge/express/?domains=${encodeURIComponent(domainId)}&difficulty=${encodeURIComponent(fallbackDiff)}#custom`;
  };
  const fmt = (s, map) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (map[k] ?? ''));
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
  const bandLabel = (b) => (T.bands && T.bands[b]) || stateLabel(b);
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
    if (s >= 1.4) return { text: u.growing || 'Growing', cls: 'is-developing' };
    if (s >= 0.9) return { text: u.starter || 'Starter', cls: 'is-weak' };
    if (s >= 0.4) return { text: u.early || 'Early', cls: 'is-weak' };
    return { text: u.unproven || 'Unproven', cls: 'is-idle' };
  };
  const fmtScore = (v) => (v === null || v === undefined ? 'N/A' : `${Number(v).toFixed(1)} / 4`);
  const scoreRatio = (v) => (v === null || v === undefined ? 0 : Math.max(0, Math.min(1, Number(v) / 4)));

  const SEAL_LABELS = L === 'uk'
    ? { complete: '👑 Повна ДНК', deep: 'Глибока перевірка', mapped: 'Картовано', sampled: 'Перші сигнали' }
    : { complete: '👑 Complete DNA', deep: 'Deeply Verified', mapped: 'Mapped', sampled: 'Sampled' };

  const MILESTONE_META = L === 'uk'
    ? {
        all_18: ['🧭 18/18 доменів', 'Досліджено всі 18 управлінських доменів'],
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

    // Radial spokes + coverage wedges
    const scorePoints = [];
    const covPoints = [];

    domains.forEach((d, i) => {
      const a = angleFor(i);
      const [x2, y2] = pt(maxR, a);
      svg.append(svgEl('line', {
        x1: cx, y1: cy, x2: x2.toFixed(1), y2: y2.toFixed(1),
        class: d.id === selectedId ? 'dna-spoke is-active' : 'dna-spoke',
      }));

      const scoreR = d.score !== null ? Math.max(14, scoreRatio(d.score) * maxR) : 8;
      const covR = d.coverage > 0 ? Math.max(18, (Math.min(100, d.coverage * 2.5) / 100) * maxR) : 8;
      scorePoints.push(pt(scoreR, a));
      covPoints.push(pt(covR, a));
    });

    // Coverage polygon (subtle outer aura)
    svg.append(svgEl('polygon', {
      points: covPoints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
      class: 'dna-poly-cov',
    }));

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
        'aria-label': `${d.name[L] || d.name.en}: ${d.score !== null ? `${fmtScore(d.score)} (${bandLabel(d.band)})` : T.unexplored}`,
      });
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
  function renderCumulativeCardCanvas(profile, displayName) {
    const W = 1200;
    const H = 630;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background gradient (Oblivion HUD dark theme)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#05080F');
    bg.addColorStop(1, '#0C1628');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle HUD grid
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Frame border
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Header
    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(L === 'uk' ? 'МЕНЕДЖЕРСЬКА ДНК · КУМУЛЯТИВНИЙ ПРОФІЛЬ' : 'MANAGERIAL DNA · CUMULATIVE PROFILE', 56, 74);

    ctx.fillStyle = '#F2F6FC';
    ctx.font = '700 40px "Exo 2", sans-serif';
    const titleName = (displayName || '').trim() || (L === 'uk' ? 'Мій профіль управлінця' : 'My Managerial Profile');
    ctx.fillText(titleName.slice(0, 40), 56, 126);

    // Summary counters
    const s = profile.summary;
    ctx.fillStyle = '#9BB0CC';
    ctx.font = '500 18px Inter, sans-serif';
    const metaLine = L === 'uk'
      ? `${s.domains_explored}/${s.domains_total} доменів досліджено  ·  ${s.attempts_count} тестів  ·  ${s.unique_items_answered} унікальних рішень`
      : `${s.domains_explored}/${s.domains_total} domains explored  ·  ${s.attempts_count} assessments  ·  ${s.unique_items_answered} unique decisions`;
    ctx.fillText(metaLine, 56, 162);

    // Mini radar on the right
    const rx = 955;
    const ry = 315;
    const rMax = 155;
    const n = profile.domains.length || 18;
    [0.33, 0.66, 1].forEach((f) => {
      ctx.beginPath();
      ctx.arc(rx, ry, rMax * f, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(155, 176, 204, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    ctx.beginPath();
    profile.domains.forEach((d, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const r = d.score !== null ? Math.max(12, scoreRatio(d.score) * rMax) : 10;
      const x = rx + r * Math.cos(a);
      const y = ry + r * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 229, 255, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Top 4 Genes on the left (Strengths ONLY — never weaknesses)
    const genes = (profile.genes || []).slice(0, 4);
    genes.forEach((g, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const gx = 56 + col * 340;
      const gy = 205 + row * 155;
      ctx.fillStyle = 'rgba(16, 28, 48, 0.9)';
      ctx.fillRect(gx, gy, 320, 134);
      ctx.strokeStyle = g.level === 'confirmed' ? '#F5B700' : 'rgba(0, 229, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gx, gy, 320, 134);

      ctx.fillStyle = g.level === 'confirmed' ? '#F5B700' : '#00E5FF';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(levelLabel(g.level, idx).toUpperCase(), gx + 16, gy + 28);

      ctx.fillStyle = '#F2F6FC';
      ctx.font = '700 22px "Exo 2", sans-serif';
      const gTitle = g.titles?.bold?.[L] || g.name?.[L] || g.id;
      ctx.fillText(gTitle.slice(0, 26), gx + 16, gy + 58);

      ctx.fillStyle = '#B7C8E0';
      ctx.font = '400 14px Inter, sans-serif';
      const praise = g.praise?.[L] || '';
      const words = praise.split(' ');
      let line = '';
      let ly = gy + 86;
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > 286 && line) {
          ctx.fillText(line, gx + 16, ly);
          line = w;
          ly += 20;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, gx + 16, ly);
    });

    // Footer
    ctx.fillStyle = '#6D85A8';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText(`mykola.pp.ua/challenge/express/  ·  ${fmtDate(new Date().toISOString())}`, 56, H - 48);
    return canvas;
  }

  function downloadCumulativeCard(profile, displayName) {
    const canvas = renderCumulativeCardCanvas(profile, displayName);
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = 'managerial-dna-profile.png';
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

    // Horizontal scale guides (1, 2, 3, 4)
    [1, 2, 3, 4].forEach((lv) => {
      const y = yAt(lv).toFixed(1);
      svg.append(svgEl('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: 'rgba(148,163,184,0.22)', 'stroke-width': '1', 'stroke-dasharray': lv === 3 ? '3 2' : null }));
      svg.append(svgEl('text', { x: padL - 6, y: (Number(y) + 3).toFixed(1), 'text-anchor': 'end', fill: 'var(--muted, #94a3b8)', 'font-size': '9', 'font-family': 'var(--mono, monospace)' }, String(lv)));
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

    return el('div', { class: 'acc-timeline', style: 'margin:12px 0 10px;padding:10px 12px;border:1px solid var(--line, rgba(148,163,184,.25));border-radius:10px;background:rgba(15,23,42,.04);' },
      el('p', { class: 'note', style: 'margin:0 0 6px;font-size:.82rem;font-weight:600;' }, summaryTxt),
      svg);
  }

  function renderProfile(profile, savedName = '') {
    const wrap = el('div', { class: 'acc-dna' });
    const s = profile.summary;

    // Empty state: signed in, 0 finished tests yet
    if (!s.attempts_count) {
      wrap.append(
        el('section', { class: 'panel acc-empty' },
          el('p', { class: 'eyebrow' }, T.dnaEyebrow),
          el('h2', {}, T.emptyH),
          el('p', { class: 'note' }, T.emptyText),
          el('p', { class: 'cta-row' },
            el('a', { class: 'btn', href: `${PRE}/challenge/express/` }, T.startFirst)
          )
        )
      );
      return wrap;
    }

    // 1. Praise-first Top Hero + KPI strip + Cumulative Certificate Card download
    const kpis = el('div', { class: 'acc-kpis' },
      el('div', { class: 'acc-kpi' }, el('strong', {}, `${s.domains_explored}/${s.domains_total}`), el('span', {}, T.kpiDomains)),
      el('div', { class: 'acc-kpi' }, el('strong', {}, String(s.attempts_count)), el('span', {}, T.kpiTests)),
      el('div', { class: 'acc-kpi' }, el('strong', {}, String(s.unique_items_answered)), el('span', {}, T.kpiQuestions)),
      el('div', { class: 'acc-kpi' }, el('strong', {}, String(s.strong_domains_count)), el('span', {}, T.kpiStrong))
    );

    const seenPerLevel = {};
    const genesGrid = el('div', { class: 'acc-genes' },
      ...(profile.genes || []).map((g) => {
        const idx = seenPerLevel[g.level] || 0;
        seenPerLevel[g.level] = idx + 1;
        return el('article', { class: `acc-gene is-${g.level}` },
          el('p', { class: 'acc-gene-lvl' }, levelLabel(g.level, idx)),
          el('h3', {}, g.titles?.bold?.[L] || g.name?.[L] || g.id),
          el('p', { class: 'acc-gene-dom' }, g.name?.[L] || g.id),
          el('p', { class: 'note' }, g.praise?.[L] || '')
        );
      })
    );

    const initialName = savedName || readNameCookie();
    const nameInput = el('input', {
      type: 'text',
      class: 'acc-cert-input',
      maxlength: '40',
      value: initialName,
      placeholder: T.certNamePh,
      'aria-label': T.certNamePh,
    });
    nameInput.value = initialName;
    nameInput.addEventListener('change', () => persistDisplayName(nameInput.value));
    const certBtn = el('button', {
      type: 'button',
      class: 'btn',
      onclick: () => {
        if (nameInput.value.trim() !== initialName) persistDisplayName(nameInput.value);
        downloadCumulativeCard(profile, nameInput.value);
      },
    }, T.certDownload);

    const weakIds = profile.growth?.recommended_focus || [];
    const strengthenUrl = weakIds.length
      ? `${PRE}/challenge/express/?domains=${encodeURIComponent(weakIds.join(','))}#custom`
      : `${PRE}/challenge/express/`;

    // Compact "Latest Run" progress strip (rewards new competencies & Hard proofs even when score holds steady)
    let highlightsBar = '';
    const hl = profile.latest_highlights;
    if (hl) {
      const parts = [];
      if (hl.new_competencies > 0) parts.push(L === 'uk' ? `+${hl.new_competencies} нових компетенцій` : `+${hl.new_competencies} competencies confirmed`);
      if (hl.new_hard_strong > 0) parts.push(L === 'uk' ? `+${hl.new_hard_strong} складних L4–L5` : `+${hl.new_hard_strong} Hard (L4–L5) passed`);
      if (hl.new_written4 > 0) parts.push(L === 'uk' ? `+${hl.new_written4} письмових 4/4` : `+${hl.new_written4} written 4/4`);
      if (hl.new_domains > 0) parts.push(L === 'uk' ? `+${hl.new_domains} нових доменів` : `+${hl.new_domains} new domains`);
      if (hl.domains_leveled_up > 0) parts.push(L === 'uk' ? `${hl.domains_leveled_up} доменів зросли` : `${hl.domains_leveled_up} domains leveled up`);
      if (parts.length) {
        const prefix = L === 'uk' ? `Останній ${modeLabel(hl.mode)}:` : `Latest ${modeLabel(hl.mode)}:`;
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

    // Shareable public cumulative /account/ DNA URL controls
    const pubBar = el('div', { class: 'acc-pub-bar', style: 'margin-top:10px;' });
    const pubMsg = el('p', { class: 'note', style: 'margin:6px 0 0;' });
    let pubState = null;
    const drawPub = () => {
      pubBar.replaceChildren();
      if (!pubState) {
        const pubBtn = el('button', {
          type: 'button',
          class: 'btn ghost',
          onclick: async () => {
            const nm = nameInput.value.trim();
            if (!nm) {
              pubMsg.textContent = L === 'uk' ? 'Спочатку введіть імʼя для публічного профілю.' : 'Enter your name first to publish your public DNA link.';
              nameInput.focus();
              return;
            }
            pubBtn.disabled = true;
            pubMsg.textContent = L === 'uk' ? 'Публікуємо посилання...' : 'Publishing public DNA link...';
            persistDisplayName(nm);
            const r = await fetch('/api/challenge/express/profile/public', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ name: nm, show_name: true, searchable: true, locale: L }),
            });
            const d = r.ok ? await r.json() : null;
            if (d?.public) {
              pubState = d.public;
              await uploadCumulativeCardJpeg(profile, nm);
              pubMsg.textContent = L === 'uk' ? 'Публічний профіль ДНК активовано.' : 'Public Managerial DNA link is live.';
              drawPub();
            } else {
              pubBtn.disabled = false;
              pubMsg.textContent = L === 'uk' ? 'Не вдалося опублікувати посилання.' : 'Could not publish public link.';
            }
          },
        }, L === 'uk' ? 'Опублікувати публічний профіль ДНК' : 'Publish public DNA profile');
        pubBar.append(pubBtn);
        return;
      }
      const fullUrl = `${location.origin}${L === 'uk' ? '/uk' : ''}${pubState.path}`;
      const linkEl = el('a', { href: fullUrl, target: '_blank', rel: 'noopener', class: 'mono-num' }, fullUrl);
      const copyBtn = el('button', {
        type: 'button',
        class: 'btn ghost',
        onclick: async () => {
          try { await navigator.clipboard.writeText(fullUrl + '?src=link'); } catch (_) {}
          pubMsg.textContent = L === 'uk' ? 'Посилання скопійовано.' : 'Link copied.';
        },
      }, L === 'uk' ? 'Копіювати посилання' : 'Copy link');
      const syncBtn = el('button', {
        type: 'button',
        class: 'btn ghost',
        onclick: async () => {
          syncBtn.disabled = true;
          const nm = nameInput.value.trim() || savedName;
          const r = await fetch('/api/challenge/express/profile/public', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: nm, show_name: true, searchable: !!pubState.searchable, locale: L }),
          });
          const d = r.ok ? await r.json() : null;
          if (d?.public) {
            pubState = d.public;
            await uploadCumulativeCardJpeg(profile, nm);
            pubMsg.textContent = L === 'uk' ? 'Публічну картку оновлено.' : 'Public DNA card refreshed.';
          }
          syncBtn.disabled = false;
        },
      }, L === 'uk' ? 'Оновити картку' : 'Refresh card');
      const searchChk = el('input', { type: 'checkbox' });
      searchChk.checked = !!pubState.searchable;
      searchChk.onchange = async () => {
        const r = await fetch('/api/challenge/express/profile/public', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ searchable: searchChk.checked }),
        });
        const d = r.ok ? await r.json() : null;
        if (d?.public) pubState = d.public;
      };
      const offBtn = el('button', {
        type: 'button',
        class: 'linkbtn',
        onclick: async () => {
          const r = await fetch('/api/challenge/express/profile/public', { method: 'DELETE', credentials: 'same-origin' });
          if (r.ok) {
            pubState = null;
            pubMsg.textContent = L === 'uk' ? 'Публічне посилання вимкнено.' : 'Public link turned off.';
            drawPub();
          }
        },
      }, L === 'uk' ? 'Вимкнути' : 'Turn off');
      pubBar.append(
        el('div', { class: 'cta-row', style: 'align-items:center;gap:10px;margin:0;' }, linkEl, copyBtn, syncBtn, offBtn),
        el('label', { class: 'note', style: 'display:inline-flex;gap:6px;align-items:center;margin-top:6px;' },
          searchChk, L === 'uk' ? 'Дозволити пошуковим системам індексувати цю сторінку' : 'Allow search engines to index this page')
      );
    };
    drawPub();
    fetch('/api/challenge/express/profile/public', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.public) { pubState = d.public; drawPub(); } })
      .catch(() => {});

    wrap.append(
      el('section', { class: 'panel acc-hero' },
        el('div', { class: 'acc-head-row' },
          el('div', {},
            el('p', { class: 'eyebrow' }, T.dnaEyebrow),
            el('h2', { class: 'acc-h2' }, T.genesH, ' ', hintIcon(T.genesLead))
          )
        ),
        kpis,
        highlightsBar,
        milestonesRow,
        profile.genes?.length ? genesGrid : '',
        el('div', { class: 'acc-cert-bar' },
          nameInput,
          certBtn,
          el('a', { class: 'btn ghost', href: strengthenUrl }, T.strengthenCta),
          hintIcon(T.certPrivacy)
        ),
        pubBar,
        pubMsg
      )
    );

    // 2. Interactive 18-Domain Radial DNA Map + Domain Inspector
    let activeId = (profile.genes?.[0]?.id) || (profile.domains.find((d) => d.score !== null)?.id) || profile.domains[0]?.id;
    const radarSlot = el('div', { class: 'dna-radar-slot' });
    const inspector = el('div', { class: 'dna-inspector', 'aria-live': 'polite' });

    const drawInspector = (domId) => {
      const d = profile.domains.find((x) => x.id === domId);
      if (!d) return;
      inspector.replaceChildren();
      const deltaTitle = d.delta !== null && d.delta < 0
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
          el('span', {}, `${d.id} · ${bandLabel(d.band)}${d.confirmed && d.band === 'high' ? ' · ' + T.confirmedTag : ''}`),
          sealTag
        ),
        el('h3', {}, d.name?.[L] || d.id),
        el('p', { class: 'acc-insp-title' }, d.titles?.bold?.[L] || ''),
        el('div', { class: 'acc-insp-metrics' },
          el('div', {}, el('span', {}, T.mScore), el('strong', {}, fmtScore(d.score), ' ', deltaBadge)),
          el('div', {}, el('span', {}, T.mConf), el('strong', {}, confLabel(d.confidence))),
          el('div', {}, el('span', {}, T.mCov), el('strong', {}, `${d.units_observed}/${d.units_total}`))
        )
      );

      const chart = renderTimelineChart(d.timeline);
      if (chart) inspector.append(chart);

      if (d.ceiling_reason === 'easy_only' || d.ceiling_reason === 'needs_hard') {
        const isWarmup = d.ceiling_reason === 'easy_only';
        const need = Math.max(1, 2 - (d.hard_strong_families || 0));
        const msg = isWarmup
          ? (L === 'uk'
              ? 'Розминка (L1–L2) підіймає рівень до Середнього (2.4). Пройдіть складніші сценарії, щоб відкрити Високий (2.5+).'
              : 'Warm-up (L1–L2) builds up to Mid (2.4). Answer harder scenarios to unlock High (2.5+).')
          : (L === 'uk'
              ? `Пройдіть ще ${need} складних (L4–L5) або 1 письмовий сценарій, щоб відкрити Екстраординарний рівень (3.5–4.0).`
              : `Pass ${need} more Hard (L4–L5) or 1 written scenario to unlock Extraordinary (3.5–4.0).`);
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

      if (d.delta !== null && d.delta < 0) {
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
                el('span', { class: `acc-unit-badge ${lv.cls}` }, lv.text)
              );
            })
          )
        );
      } else {
        inspector.append(el('p', { class: 'note' }, T.inspEmpty));
      }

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

    wrap.append(
      el('section', { class: 'panel acc-radar-section' },
        el('h2', { class: 'acc-h2' }, T.radarH, ' ', hintIcon(T.radarLead)),
        el('div', { class: 'dna-radar-layout' },
          el('div', { class: 'dna-radar-col' }, radarSlot, legend),
          inspector
        )
      )
    );

    // 3. Private Growth / Weak Zones (Collapsible — visible only to user, never in certificates)
    const weakList = profile.growth?.weak_domains || [];
    const unexpList = profile.growth?.unexplored_domains || [];
    if (weakList.length || unexpList.length) {
      const growthBody = el('div', { class: 'acc-growth-body' },
        el('p', { class: 'note' }, T.growthNote)
      );
      if (weakList.length) {
        growthBody.append(
          el('h3', { class: 'acc-sub-h' }, T.weakH),
          el('div', { class: 'acc-chips' },
            ...weakList.map((w) =>
              el('a', { class: 'acc-chip is-weak', href: `${PRE}/challenge/express/?domains=${encodeURIComponent(w.id)}#custom` },
                `${w.name?.[L] || w.id} · ${fmtScore(w.score)} (${bandLabel(w.band)})`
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
    const certBadge = (icon, hint, href) => {
      const attrs = { class: 'acc-cert-pill', title: hint, 'aria-label': hint };
      if (href) {
        return el('a', { ...attrs, href, target: '_blank', rel: 'noopener' }, icon);
      }
      return el('span', { ...attrs, tabindex: '0', role: 'img' }, icon);
    };
    const ch = T.certHints || {};
    wrap.append(
      el('section', { class: 'panel acc-history' },
        el('h2', { class: 'acc-h2' }, fmt(T.histH, { n: profile.history.length }), ' ', hintIcon(T.histLead)),
        el('ul', { class: 'acc-hist-list' },
          ...profile.history.map((h) => {
            const c = h.cert || {};
            const icons = [];
            if (c.issued) icons.push(certBadge('🏅', ch.issued || 'Result card generated'));
            if (c.public_code) icons.push(certBadge('🌐', fmt(ch.published || 'Published public page (/r/{code})', { code: c.public_code }), `${PRE}/r/${c.public_code}`));
            if (c.has_image) icons.push(certBadge('🖼️', ch.image || 'Shareable image saved'));
            if (c.searchable) icons.push(certBadge('🔍', ch.searchable || 'Indexed by search engines'));
            if (!icons.length) icons.push(certBadge('🔒', ch.private || 'Private report only'));
            return el('li', { class: 'acc-hist-item' },
              el('div', { class: 'acc-hist-meta' },
                el('span', { class: `acc-mode is-${h.mode}` }, modeLabel(h.mode)),
                el('strong', {}, fmtDate(h.finished_at)),
                el('span', { class: 'acc-hist-sub' }, fmt(T.histStats, { q: h.questions_answered, d: h.domains_sampled })),
                el('span', { class: 'acc-cert-icons' }, ...icons)
              ),
              el('a', { class: 'acc-open-link', href: `${PRE}/challenge/express/#r=${h.id}` }, T.openReport)
            );
          })
        )
      )
    );

    return wrap;
  }

  async function draw(note) {
    let me = null;
    try {
      me = await (await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })).json();
    } catch (e) { /* offline */ }
    box.replaceChildren();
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
    box.append(dnaSlot);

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
    statusRow.append(el('span', {}, T.signedWith.replace('{p}', me.linked.map((p) => NAME[p] || p).join(' + '))));
    settings.append(statusRow);
    if (note && note !== T.ok) settings.prepend(el('p', { class: 'note' }, note));
    const more = av.filter((p) => !me.linked.includes(p));
    if (more.length) {
      settings.append(el('p', { class: 'cta-row' }, ...more.map((p) => {
        const a = startAuth(p, 'btn ghost');
        a.textContent = T.link.replace('{p}', () => NAME[p]);
        return a;
      })));
    }
    settings.append(el('p', { class: 'cta-row' },
      el('a', { class: 'btn', href: ret || `${PRE}/challenge/express/` }, ret ? T.back : T.toExpress),
      el('a', { class: 'btn ghost', href: `${PRE}/` }, T.toSite),
      me.owner ? el('a', { class: 'btn ghost', href: '/admin/item-stats/' }, 'Item Stats (Admin)') : null
    ));
    const ask = el('p', { class: 'note', hidden: '' });
    const out = (path) => async () => { const ok = await postAuth(path); draw(ok ? T.done : T.err); };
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
        // Add compact saved Display Name editor to Account Settings
        const setNameIn = el('input', {
          type: 'text',
          class: 'acc-cert-input',
          maxlength: '40',
          value: savedName,
          placeholder: L === 'uk' ? 'Ваше імʼя на картках і сертифікатах' : 'Your display name for cards',
          'aria-label': L === 'uk' ? 'Ваше імʼя на картках' : 'Your display name for cards',
        });
        setNameIn.value = savedName;
        const saveMsg = el('span', { class: 'note' });
        const saveNameBtn = el('button', {
          type: 'button',
          class: 'btn ghost',
          onclick: async () => {
            saveNameBtn.disabled = true;
            const saved = await persistDisplayName(setNameIn.value);
            const heroIn = dnaSlot.querySelector('.acc-cert-input');
            if (heroIn) heroIn.value = saved;
            saveNameBtn.disabled = false;
            saveMsg.textContent = L === 'uk' ? 'Збережено' : 'Saved';
            setTimeout(() => { saveMsg.textContent = ''; }, 2000);
          },
        }, L === 'uk' ? 'Зберегти імʼя' : 'Save name');
        settings.prepend(el('div', { class: 'acc-cert-bar', style: 'margin-bottom:12px' }, setNameIn, saveNameBtn, saveMsg));

        if (data?.profile) {
          dnaSlot.replaceChildren(renderProfile(data.profile, savedName));
          return;
        }
      }
      dnaSlot.replaceChildren(el('p', { class: 'note panel' }, T.profileErr));
    } catch (e) {
      dnaSlot.replaceChildren(el('p', { class: 'note panel' }, T.profileErr));
    }
  }

  draw(flash === 'ok' ? T.ok : flash === 'failed' ? T.failed : null);
})();
