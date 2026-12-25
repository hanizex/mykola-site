// Domain map (/domains/<slug>/): search, Core / Specialist filter, expand all, and anchors that open their aspect.
(() => {
  const root = document.querySelector('[data-dm-map]');
  if (!root) return;
  const q = root.querySelector('[data-dm-q]'), shown = root.querySelector('[data-dm-shown]'), empty = root.querySelector('[data-dm-empty]'), all = root.querySelector('[data-dm-all]');
  const filters = [...root.querySelectorAll('[data-dm-f]')], norm = (s) => s.toLowerCase().replace(/[’ʼ`]/g, "'").trim();
  const aspects = [...root.querySelectorAll('details')].map((el) => ({ el, open: el.open, name: norm(el.querySelector('.dm-asp-n').textContent), items: [...el.querySelectorAll('li')].map((li) => ({ li, kind: li.dataset.k, text: norm(li.id + ' ' + li.querySelector('.dm-n').textContent) })) }));
  let kind = 'all', searching = false;
  root.classList.add('is-js');
  const label = () => { const vis = aspects.filter((a) => !a.el.hidden); all.textContent = vis.length && vis.every((a) => a.el.open) ? all.dataset.col : all.dataset.exp; };
  function draw() {
    const words = norm(q.value).split(/\s+/).filter(Boolean), now = words.length > 0;
    if (now && !searching) aspects.forEach((a) => { a.open = a.el.open; });   // remembered, and put back when the search is cleared
    let n = 0;
    for (const a of aspects) {
      let k = 0;
      for (const c of a.items) { const ok = (kind === 'all' || c.kind === kind) && words.every((w) => c.text.includes(w) || a.name.includes(w)); c.li.hidden = !ok; if (ok) k++; }
      a.el.hidden = !k; n += k;
      if (now) a.el.open = !!k; else if (searching) a.el.open = a.open;
    }
    searching = now; shown.textContent = n; empty.hidden = n > 0; label();
  }
  q.addEventListener('input', draw);
  filters.forEach((b) => b.addEventListener('click', () => { kind = b.dataset.dmF; filters.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
  all.addEventListener('click', () => { const open = all.textContent !== all.dataset.col; aspects.forEach((a) => { if (!a.el.hidden) a.el.open = open; }); label(); });
  root.addEventListener('toggle', label, true);
  function anchor() {
    const el = /^#[A-Z]+\.\d/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if (!el || !root.contains(el)) return;
    if (el.hidden || el.closest('details').hidden) { q.value = ''; kind = 'all'; filters.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.dmF === 'all'))); draw(); }
    el.closest('details').open = true; el.scrollIntoView({ block: 'center' });
  }
  addEventListener('hashchange', anchor); anchor(); label();
})();
