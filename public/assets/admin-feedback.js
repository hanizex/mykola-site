// Owner's review of reported questions (22 Dec 2026): what is wrong, who reported it, and one decision for all reports of the same mistake.
(() => {
  const root = document.getElementById('admin-feedback');
  if (!root) return;
  const API = '/api/challenge/express/admin/feedback';
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, String(v));
    }
    el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
    return el;
  };
  const REASON = { unclear: 'Незрозумілий текст', irrelevant: 'Недоречний варіант', translation: 'Помилка перекладу', other: 'Інше' };
  const STATUS = { new: 'Нове', confirmed: 'Підтверджено', fixed: 'Виправлено', declined: 'Відхилено' };
  let tests = false, filter = 'open', data = null;

  async function load() {
    try {
      const r = await fetch(API + (tests ? '?include_synthetic=1' : ''), { credentials: 'same-origin', cache: 'no-store' });
      data = r.ok ? await r.json() : null;
      if (data && data.reports) return render();
      root.replaceChildren(h('div', { class: 'tool-card' }, h('h2', {}, 'Доступ лише для власника'), h('p', {}, h('a', { class: 'btn', href: '/uk/account/' }, 'Увійти'))));
    } catch (e) { root.textContent = 'Не вдалося завантажити. Оновіть сторінку.'; }
  }
  async function decide(ids, status, btn) {
    btn.disabled = true;
    try {
      for (let i = 0; i < ids.length; i += 50) {
        const r = await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: ids.slice(i, i + 50), status }) });
        if (!r.ok) throw new Error(r.status);
      }
      await load();
    } catch (e) { btn.disabled = false; btn.textContent = 'Не збережено, ще раз'; }
  }
  const buttons = (ids, current) => h('p', { class: 'cta-row' }, Object.entries(STATUS).filter(([k]) => k !== current && k !== 'new')
    .map(([k, label]) => h('button', { type: 'button', class: k === 'fixed' ? 'btn' : 'btn ghost', onclick: (e) => decide(ids, k, e.currentTarget) }, label)));

  function render() {
    const groups = new Map();
    for (const r of data.reports) {
      const k = `${r.item_id}|${r.target}|${r.status}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const open = (s) => s === 'new' || s === 'confirmed';
    const list = [...groups.values()].filter((g) => filter === 'all' || open(g[0].status));
    const people = data.people || [];
    root.replaceChildren(
      h('section', { class: 'tool-card' }, h('h2', {}, 'Хто допоміг найбільше'),
        people.length ? h('ul', {}, people.map((p) => h('li', {}, h('strong', {}, p.name || `Без імені (${p.reporter.slice(-6)})`), `: виправлено ${p.fixed}, надіслано ${p.reported}`, p.months ? `, подаровано місяців: ${p.months}` : '')))
          : h('p', {}, 'Поки немає відгуків від людей з акаунтом.')),
      h('p', { class: 'cta-row' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { filter = filter === 'all' ? 'open' : 'all'; render(); } }, filter === 'all' ? 'Лише невирішені' : 'Показати всі'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { tests = !tests; load(); } }, tests ? 'Сховати тестові' : 'Показати тестові')),
      list.length ? '' : h('p', {}, 'Немає відгуків, які чекають на рішення.'),
      ...list.map((g) => {
        const r = g[0];
        return h('article', { class: 'tool-card' },
          h('p', { class: 'eyebrow' }, `${STATUS[r.status]} · ${r.item_id} · ${r.mode} · ${r.locale}`),
          h('h3', {}, r.text ? r.text.stem : 'Цього питання вже немає в поточній версії'),
          r.target === 'stem' ? '' : h('p', {}, h('strong', {}, `Варіант ${r.target}: `), (r.text && r.text.option) || ''),
          h('ul', {}, g.map((x) => h('li', {}, `${REASON[x.reason] || x.reason}${x.note ? `: ${x.note}` : ''} · ${x.reporter ? x.reporter_name || `без імені (${x.reporter.slice(-6)})` : 'без акаунта'} · ${x.created_at.slice(0, 10)} `,
            g.length > 1 && x.status !== 'declined' ? h('button', { type: 'button', class: 'linkbtn', onclick: (e) => decide([x.id], 'declined', e.currentTarget) }, 'відхилити лише цей') : ''))),
          buttons(g.map((x) => x.id), r.status));
      }));
  }
  load();
})();
