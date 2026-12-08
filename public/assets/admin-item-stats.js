(() => {
  const root = document.getElementById('admin-item-stats');
  if (!root) return;

  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, String(v));
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return el;
  };

  let data = null;
  let includeSyn = false;
  const state = { bank: 'all', domain: 'all', diff: 'all', exposure: 'all', search: '', sortBy: 'shown', sortDir: -1 };

  const fmtPct = (v) => (v === null || v === undefined ? '—' : `${Number(v).toFixed(1)}%`);

  async function load() {
    root.textContent = 'Loading live stats from D1…';
    try {
      const r = await fetch(`/api/challenge/express/admin/item-stats${includeSyn ? '?include_synthetic=1' : ''}`, { credentials: 'include' });
      if (r.status === 401 || r.status === 403 || r.status === 404) {
        root.textContent = '';
        root.append(
          h('div', { class: 'tool-card' },
            h('h2', {}, 'Owner access required'),
            h('p', {}, 'Sign in with the owner account to view live D1 item statistics.'),
            h('p', {}, h('a', { class: 'btn', href: '/account/' }, 'Go to Account'))));
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      data = await r.json();
      render();
    } catch (e) {
      root.textContent = `Could not load item stats: ${e.message}`;
    }
  }

  function filteredItems() {
    if (!data) return [];
    const q = state.search.trim().toLowerCase();
    return data.items
      .filter((it) => {
        if (state.bank !== 'all' && it.bank !== state.bank) return false;
        if (state.domain !== 'all' && it.domain !== state.domain) return false;
        if (state.diff !== 'all' && String(it.difficulty) !== state.diff) return false;
        if (state.exposure === 'shown' && it.shown === 0) return false;
        if (state.exposure === 'unshown' && it.shown > 0) return false;
        if (q && !it.id.toLowerCase().includes(q) && !it.domain.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const k = state.sortBy;
        const va = a[k] ?? -1, vb = b[k] ?? -1;
        if (typeof va === 'string') return va.localeCompare(String(vb)) * state.sortDir;
        return (Number(va) - Number(vb)) * state.sortDir;
      });
  }

  function exportCsv(rows) {
    const cols = ['id', 'bank', 'domain', 'difficulty', 'format', 'layer', 'shown', 'answered', 'skipped', 'not_sure', 'evaluated', 'best', 'strong', 'best_rate', 'strong_rate', 'avg_pct'];
    const lines = [cols.join(','), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mdna-item-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  function render() {
    root.textContent = '';
    const s = data.summary;
    const shownPct = s.total_items ? Math.round((s.shown_items / s.total_items) * 1000) / 10 : 0;

    // 1. Top KPI strip
    const kpis = h('dl', { class: 'mx-head', style: 'margin-bottom:20px;' },
      h('div', {}, h('dt', {}, 'Total catalog items'), h('dd', {}, String(s.total_items))),
      h('div', {}, h('dt', {}, 'Shown / Unshown'), h('dd', {}, `${s.shown_items} / ${s.unshown_items}`, h('span', { class: 'mx-kpi-sub' }, ` (${shownPct}%)`))),
      h('div', {}, h('dt', {}, 'Total displays'), h('dd', {}, String(s.total_displays))),
      h('div', {}, h('dt', {}, 'Overall best-answer rate'), h('dd', {}, fmtPct(s.overall_best_rate), h('span', { class: 'mx-kpi-sub' }, ` · Strong ${fmtPct(s.overall_strong_rate)}`)))
    );

    // 2. Bank + Difficulty summary tables
    const bankRows = ['express', 'standard', 'deep'].filter((k) => data.by_bank[k]).map((k) => {
      const b = data.by_bank[k];
      return h('tr', {},
        h('td', {}, h('strong', {}, k.toUpperCase())),
        h('td', { class: 'mono-num' }, String(b.total)),
        h('td', { class: 'mono-num' }, String(b.shown)),
        h('td', { class: 'mono-num' }, String(b.unshown)),
        h('td', { class: 'mono-num' }, String(b.displays)),
        h('td', { class: 'mono-num' }, fmtPct(b.best_rate)),
        h('td', { class: 'mono-num' }, fmtPct(b.strong_rate)));
    });
    const diffRows = (data.by_difficulty || []).map((d) => h('tr', {},
      h('td', {}, h('strong', {}, `L${d.level}`)),
      h('td', { class: 'mono-num' }, String(d.total)),
      h('td', { class: 'mono-num' }, String(d.shown)),
      h('td', { class: 'mono-num' }, String(d.unshown)),
      h('td', { class: 'mono-num' }, String(d.displays)),
      h('td', { class: 'mono-num' }, fmtPct(d.best_rate)),
      h('td', { class: 'mono-num' }, fmtPct(d.strong_rate))));

    const domRows = (data.by_domain || []).map((d) => h('tr', {},
      h('td', {}, h('strong', {}, d.id), ' ', h('span', { class: 'note' }, d.name !== d.id ? d.name : '')),
      h('td', { class: 'mono-num' }, String(d.total)),
      h('td', { class: 'mono-num' }, String(d.shown)),
      h('td', { class: 'mono-num' }, String(d.unshown)),
      h('td', { class: 'mono-num' }, String(d.displays)),
      h('td', { class: 'mono-num' }, fmtPct(d.best_rate)),
      h('td', { class: 'mono-num' }, fmtPct(d.strong_rate))));

    const makeTable = (headers, rows) => h('div', { style: 'overflow-x:auto;margin-bottom:18px;' },
      h('table', { style: 'width:100%;border-collapse:collapse;font-size:.9rem;' },
        h('thead', {}, h('tr', { style: 'border-bottom:1px solid var(--line);text-align:left;' }, headers.map((hd) => h('th', { style: 'padding:6px 8px;' }, hd)))),
        h('tbody', {}, rows.map((tr) => { tr.querySelectorAll('td').forEach((td) => { td.style.padding = '5px 8px'; td.style.borderBottom = '1px solid rgba(148,163,184,.14)'; }); return tr; }))));

    // 3. Controls & Filters
    const synChk = h('input', { type: 'checkbox' });
    synChk.checked = includeSyn;
    synChk.onchange = () => { includeSyn = synChk.checked; load(); };

    const sel = (opts, cur, onChange) => {
      const sEl = h('select', { class: 'acc-cert-input', style: 'width:auto;min-width:110px;' },
        opts.map(([v, lbl]) => { const o = h('option', { value: v }, lbl); if (v === cur) o.selected = true; return o; }));
      sEl.onchange = () => { onChange(sEl.value); render(); };
      return sEl;
    };
    const searchIn = h('input', { type: 'search', class: 'acc-cert-input', style: 'max-width:200px;', placeholder: 'Search item ID…', value: state.search });
    searchIn.oninput = () => { state.search = searchIn.value; renderTableOnly(); };

    const rows = filteredItems();
    const csvBtn = h('button', { type: 'button', class: 'btn ghost', onclick: () => exportCsv(filteredItems()) }, `Export CSV (${rows.length})`);

    const filterBar = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0;' },
      sel([['all', 'All banks'], ['express', 'Express'], ['standard', 'Standard'], ['deep', 'Deep']], state.bank, (v) => { state.bank = v; }),
      sel([['all', 'All domains'], ...(data.by_domain || []).map((d) => [d.id, `${d.id}`])], state.domain, (v) => { state.domain = v; }),
      sel([['all', 'All L1–L5'], ['1', 'L1'], ['2', 'L2'], ['3', 'L3'], ['4', 'L4'], ['5', 'L5']], state.diff, (v) => { state.diff = v; }),
      sel([['all', 'Shown + Unshown'], ['shown', 'Shown only'], ['unshown', 'Unshown only']], state.exposure, (v) => { state.exposure = v; }),
      searchIn,
      csvBtn,
      h('label', { class: 'note', style: 'display:inline-flex;gap:6px;align-items:center;' }, synChk, 'Include synthetic'));

    const tableWrap = h('div', { id: 'admin-item-table' });
    const renderTableOnly = () => {
      tableWrap.textContent = '';
      const list = filteredItems();
      const sortBtn = (col, label) => h('button', {
        type: 'button',
        class: 'linkbtn',
        style: 'font-weight:700;padding:0;',
        onclick: () => {
          if (state.sortBy === col) state.sortDir *= -1;
          else { state.sortBy = col; state.sortDir = col === 'id' || col === 'domain' ? 1 : -1; }
          renderTableOnly();
        },
      }, label + (state.sortBy === col ? (state.sortDir > 0 ? ' ↑' : ' ↓') : ''));

      const trs = list.map((it) => h('tr', {},
        h('td', { class: 'mono-num' }, it.id),
        h('td', {}, it.bank),
        h('td', {}, it.domain),
        h('td', { class: 'mono-num' }, `L${it.difficulty}`),
        h('td', { class: 'note' }, it.format),
        h('td', { class: 'mono-num' }, String(it.shown)),
        h('td', { class: 'mono-num' }, String(it.answered)),
        h('td', { class: 'mono-num' }, String(it.skipped)),
        h('td', { class: 'mono-num' }, String(it.not_sure)),
        h('td', { class: 'mono-num' }, fmtPct(it.best_rate)),
        h('td', { class: 'mono-num' }, fmtPct(it.strong_rate)),
        h('td', { class: 'mono-num' }, fmtPct(it.avg_pct))));

      tableWrap.append(
        h('p', { class: 'note', style: 'margin:0 0 6px;' }, `Showing ${list.length} of ${data.items.length} items · Updated ${data.generated_at.slice(0, 19).replace('T', ' ')} UTC`),
        makeTable([
          sortBtn('id', 'Item ID'), sortBtn('bank', 'Bank'), sortBtn('domain', 'Domain'), sortBtn('difficulty', 'Diff'),
          'Format', sortBtn('shown', 'Shown'), sortBtn('answered', 'Ans'), sortBtn('skipped', 'Skip'),
          sortBtn('not_sure', 'Unsure'), sortBtn('best_rate', 'Best %'), sortBtn('strong_rate', 'Strong %'), sortBtn('avg_pct', 'Avg %'),
        ], trs));
    };
    renderTableOnly();

    root.append(
      kpis,
      h('details', { open: 'open', style: 'margin-bottom:16px;' },
        h('summary', { style: 'cursor:pointer;font-weight:700;margin-bottom:8px;' }, 'Summary by Bank & Difficulty'),
        makeTable(['Bank', 'Total', 'Shown', 'Unshown', 'Displays', 'Best %', 'Strong %'], bankRows),
        makeTable(['Difficulty', 'Total', 'Shown', 'Unshown', 'Displays', 'Best %', 'Strong %'], diffRows)),
      h('details', { style: 'margin-bottom:16px;' },
        h('summary', { style: 'cursor:pointer;font-weight:700;margin-bottom:8px;' }, 'Summary by Domain (18 Domains + Style)'),
        makeTable(['Domain', 'Total', 'Shown', 'Unshown', 'Displays', 'Best %', 'Strong %'], domRows)),
      h('h2', { style: 'font-size:1.25rem;margin-top:20px;' }, 'All Items'),
      filterBar,
      tableWrap);
  }

  load();
})();
