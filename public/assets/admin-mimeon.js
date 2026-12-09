// Mimeon bot dashboard (owner, 9 Dec 2026): read-only view of the bot's D1 through /api/mimeon/* (service binding to the
// bot Worker, which checks the site session). Everything people wrote is inserted as text, never as HTML.
(() => {
  const root = document.getElementById('mimeon-admin');
  if (!root) return;

  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, String(v));
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };
  const api = async (path) => {
    const r = await fetch('/api/mimeon' + path, { credentials: 'include', headers: { accept: 'application/json' } });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('forbidden'), { forbidden: true });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  };
  const fmt = (iso) => {
    if (!iso) return '—';
    try { return new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)); } catch (e) { return iso; }
  };
  const who = (r) => (r.username ? '@' + r.username : r.first_name || 'id ' + r.tg_id);
  const STATUS = { onboarding: 'реєстрація', active: 'активний', withdrawn: 'завершив участь', new: 'нове', in_progress: 'в роботі', closed: 'закрите',
    completed: 'завершена', answered: 'відповів', skipped: 'такого не було', open: 'відкритий', draft: 'чернетка', active_exp: 'активний' };
  const st = (s) => STATUS[s] || s || '—';
  const table = (headers, rows, onRow) => h('div', { class: 'mm-wrap' }, h('table', { class: 'mm-table' },
    h('thead', {}, h('tr', {}, headers.map((x) => h('th', {}, x)))),
    h('tbody', {}, rows.map((r) => {
      const tr = h('tr', { class: onRow ? 'click' : null, tabindex: onRow ? 0 : null }, r.cells.map((c) => (c instanceof Node ? h('td', {}, c) : h('td', { class: typeof c === 'number' ? 'num' : null }, c == null ? '—' : c))));
      if (onRow) { tr.addEventListener('click', () => onRow(r)); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') onRow(r); }); }
      return tr;
    }))));
  const stat = (label, value, warn) => h('div', { class: 'mm-stat' + (warn && value > 0 ? ' warn' : '') }, h('b', {}, value == null ? 0 : value), label);

  const state = { tab: 'overview', exp: null, exps: [], who: '' };
  const TABS = [['overview', 'Огляд'], ['participants', 'Учасники'], ['tickets', 'Звернення'], ['answers', 'Анкета'], ['incidents', 'Збої'], ['experiments', 'Експерименти']];
  const body = h('div');

  function shell() {
    root.textContent = '';
    const sel = h('select', { 'aria-label': 'Експеримент', onchange: (e) => { state.exp = e.target.value; show(state.tab); } },
      state.exps.map((e) => h('option', { value: e.code, selected: e.code === state.exp ? 'selected' : null }, e.title + ' (' + e.code + ')')));
    root.append(
      h('div', { class: 'mm-row' }, h('span', { class: 'mm-muted' }, 'Експеримент:'), sel,
        h('span', { class: 'mm-muted' }, 'Переглядає: ' + (state.who === 'owner' ? 'власник' : state.who) + (state.env === 'test' ? ' · ТЕСТОВИЙ БОТ' : ''))),
      h('div', { class: 'mm-tabs', role: 'tablist' }, TABS.map(([k, label]) =>
        h('button', { role: 'tab', 'aria-selected': k === state.tab ? 'true' : 'false', onclick: () => show(k) }, label))),
      body);
  }

  async function show(tab) {
    state.tab = tab;
    shell();
    body.textContent = 'Завантажую…';
    try {
      const fn = { overview, participants, tickets, answers, incidents, experiments }[tab];
      const out = await fn();
      body.textContent = '';
      body.append(out);
    } catch (e) {
      body.textContent = e.forbidden ? 'Немає доступу.' : 'Не вдалося завантажити: ' + e.message;
    }
  }

  async function overview() {
    const d = await api('/overview?exp=' + encodeURIComponent(state.exp || ''));
    const x = d.experiment, b = d.bot, t = b.tickets || {};
    const cronMin = b.last_cron_at ? Math.round((Date.now() - new Date(b.last_cron_at).getTime()) / 60000) : null;
    const out = h('div');
    out.append(h('h2', {}, 'Потребує уваги'), h('div', { class: 'mm-grid' },
      stat('критичні звернення відкриті', t.open_crit || 0, true),
      stat('звернення без відповіді понад 72 год', t.overdue || 0, true),
      stat('відкриті збої бота', b.incidents.length, true),
      x ? stat('застрягли в реєстрації понад добу', x.attention.stuck_onboarding, true) : null,
      x ? stat('запрошені в анкету, не почали', x.attention.invited_not_started) : null,
      x ? stat('анкета без руху понад 2 дні', x.attention.stalled_surveys) : null));
    if (x) {
      const segs = Array.from(new Set(x.funnel.flatMap((s) => Object.keys(s.by)))).sort();
      const first = (x.funnel[0] && x.funnel[0].total) || 0;
      out.append(h('h2', {}, 'Воронка: ' + x.title), table(
        ['Крок', 'Усього', '% від попереднього', '% від старту', ...segs.map((s) => (x.split_by || '') + ': ' + s), ''],
        x.funnel.map((s, i) => {
          const prev = i ? x.funnel[i - 1].total : null;
          const pct = (a, b2) => (b2 ? Math.round((a / b2) * 100) + '%' : '—');
          return { cells: [s.label, s.total, i ? pct(s.total, prev) : '—', pct(s.total, first), ...segs.map((g) => s.by[g] || 0),
            h('div', { class: 'mm-bar', style: 'width:' + (first ? Math.max(2, Math.round((s.total / first) * 120)) : 2) + 'px' })] };
        })));
      out.append(h('div', { class: 'mm-grid' },
        ...Object.entries(x.statuses).map(([k, n]) => stat('статус: ' + st(k), n)),
        stat('вимкнули нагадування', x.muted),
        ...Object.entries(x.channels).map(([k, n]) => stat('канал: ' + k, n))));
      if (x.questions.length) {
        out.append(h('h2', {}, 'Анкета'), h('p', { class: 'mm-muted' }, 'Завершені: ' + (x.surveys.completed || 0) + ', розпочаті: ' + (x.surveys.in_progress || 0)),
          table(['Питання', 'Відповіли', 'Такого не було'], x.questions.map((q) => ({ cells: ['Q' + q.q + '. ' + q.text, q.answered, q.skipped] }))));
      }
    }
    const ob = b.outbox || {};
    out.append(h('h2', {}, 'Робота бота'), h('div', { class: 'mm-grid' },
      stat('хв від останнього запуску таймера', cronMin == null ? '—' : cronMin, false),
      stat('учасників у боті (усього)', (b.participants || {}).n || 0),
      stat('заблокували бота', (b.participants || {}).blocked || 0),
      stat('відповіді в черзі', ob.queued || 0),
      stat('відповіді не доставлені', ob.failed || 0, true),
      stat('звернень усього', t.total || 0)));
    if (cronMin != null && cronMin > 15) out.append(h('p', { class: 'mm-muted' }, '⚠️ Таймер давно не запускався. На тестовому боті таймера немає, це нормально.'));
    return out;
  }

  async function participants(offset) {
    offset = offset || 0;
    const d = await api('/participants?exp=' + encodeURIComponent(state.exp || '') + '&offset=' + offset);
    const out = h('div');
    if (!d.rows.length) return h('p', {}, 'Учасників поки немає.');
    out.append(table(['Хто', 'Статус', 'Канал', 'Атрибути', 'Анкета', 'Звернень', 'Старт', 'Посилання', 'Остання активність'],
      d.rows.map((r) => ({ tg: r.tg_id, cells: [who(r) + (r.blocked_at ? ' 🚫' : '') + (Number(r.reminders) === 0 ? ' 🔕' : ''), st(r.status), r.channel,
        Object.entries(r.attrs || {}).map(([k, v]) => k + ': ' + v).join(', ') || '—', st(r.survey), r.tickets, fmt(r.started_at), fmt(r.activated_at), fmt(r.last_seen_at)] })),
      (r) => participant(r.tg)));
    if (d.more) out.append(h('button', { class: 'btn ghost', onclick: async () => { body.textContent = ''; body.append(await participants(offset + 50)); } }, 'Наступні 50'));
    return out;
  }

  async function participant(tg) {
    body.textContent = 'Завантажую…';
    const d = await api('/participant?tg=' + tg);
    const p = d.participant;
    const out = h('div', {}, h('button', { class: 'btn ghost', onclick: () => show('participants') }, '← Учасники'),
      h('h2', {}, who(p)), h('p', { class: 'mm-muted' }, 'tg_id ' + p.tg_id + ' · у боті з ' + fmt(p.created_at) + ' · остання активність ' + fmt(p.last_seen_at) + (p.blocked_at ? ' · заблокував бота ' + fmt(p.blocked_at) : '')));
    for (const e of d.enrollments) {
      out.append(h('h3', {}, 'Експеримент ' + e.experiment + ' · ' + st(e.status)),
        h('p', {}, 'Канал: ' + e.channel + '. Атрибути: ' + (Object.entries(e.attrs).map(([k, v]) => k + ' = ' + v).join(', ') || '—') +
          '. Прапорці: ' + (Object.entries(e.flags).map(([k, v]) => k + ' = ' + v).join(', ') || '—') + '. Нагадування: ' + (Number(e.reminders) ? 'увімкнені' : 'вимкнені') + '.'));
    }
    if (d.answers.length) out.append(h('h3', {}, 'Відповіді анкети'), table(['№', 'Питання', 'Відповідь', 'Час'], d.answers.map((a) => ({ cells: [a.q_no, a.question, a.status === 'skipped' ? '(такого не було)' : a.text, fmt(a.at)] }))));
    if (d.tickets.length) out.append(h('h3', {}, 'Звернення'), table(['#', 'Статус', 'Текст', 'Створено'], d.tickets.map((t) => ({ id: t.id, cells: [t.id + (t.critical ? ' 🚨' : ''), st(t.status), t.preview, fmt(t.created_at)] })), (r) => ticket(r.id, () => participant(tg))));
    out.append(h('h3', {}, 'Події'), table(['Час', 'Подія', 'Дані'], d.events.map((e) => ({ cells: [fmt(e.at), e.type, e.data ? JSON.stringify(e.data) : ''] }))));
    body.textContent = ''; body.append(out);
  }

  async function tickets(filter, offset) {
    filter = filter || 'open'; offset = offset || 0;
    const d = await api('/tickets?status=' + filter + '&offset=' + offset);
    const lim = (Number(d.first_response_hours) || 72) * 3600000;
    const out = h('div', {}, h('div', { class: 'mm-row' }, [['open', 'Відкриті'], ['critical', 'Критичні'], ['all', 'Усі']].map(([k, l]) =>
      h('button', { class: 'btn ghost', 'aria-pressed': k === filter ? 'true' : 'false', onclick: async () => { body.textContent = ''; body.append(await tickets(k)); } }, l))));
    if (!d.rows.length) { out.append(h('p', {}, 'Звернень немає.')); return out; }
    out.append(table(['#', 'Хто', 'Статус', 'Текст', 'Файлів', 'Створено', 'Перша відповідь', 'Прострочено'],
      d.rows.map((t) => ({ id: t.id, cells: [t.id + (t.critical ? ' 🚨' : ''), who(t), st(t.status), t.preview, t.files, fmt(t.created_at), fmt(t.first_reply_at),
        !t.first_reply_at && (t.status === 'new' || t.status === 'in_progress') && Date.now() - new Date(t.created_at).getTime() > lim ? 'так' : ''] })),
      (r) => ticket(r.id, () => show('tickets'))));
    if (d.more) out.append(h('button', { class: 'btn ghost', onclick: async () => { body.textContent = ''; body.append(await tickets(filter, offset + 50)); } }, 'Наступні 50'));
    out.append(h('p', { class: 'mm-muted' }, 'Відповідати учасникам: у Telegram, «Відповісти» на сповіщення бота (або /open).'));
    return out;
  }

  async function ticket(id, back) {
    body.textContent = 'Завантажую…';
    const d = await api('/ticket?id=' + id);
    const t = d.ticket;
    const out = h('div', {}, h('button', { class: 'btn ghost', onclick: back }, '← Назад'),
      h('h2', {}, 'Звернення #' + t.id + (t.critical ? ' 🚨 критичне' : '')),
      h('p', { class: 'mm-muted' }, who(t) + ' · ' + st(t.status) + ' · створено ' + fmt(t.created_at) + ' · перша відповідь ' + fmt(t.first_reply_at)));
    for (const m of d.messages) out.append(h('div', { class: 'mm-msg' + (m.direction === 'out' ? ' out' : '') }, h('div', { class: 'mm-muted' }, (m.direction === 'out' ? 'Команда · ' : 'Учасник · ') + fmt(m.created_at)), m.body || '(файл)'));
    if (d.files.length) {
      out.append(h('h3', {}, 'Файли'));
      for (const f of d.files) {
        const url = '/api/mimeon/file?id=' + f.id;
        const isImg = /^image\/(jpeg|png|webp|gif)$/.test(f.mime || '');
        out.append(h('div', { class: 'mm-msg' }, f.status !== 'stored' ? (f.kind + ': ' + (f.status === 'too_large' ? 'завеликий, не збережено' : 'не вдалося зберегти'))
          : isImg ? h('a', { href: url, target: '_blank', rel: 'noopener' }, h('img', { src: url, alt: f.file_name || 'скриншот', loading: 'lazy', style: 'max-width:100%;max-height:420px' }))
            : h('a', { href: url, target: '_blank', rel: 'noopener' }, (f.file_name || f.kind) + ' (' + Math.round((f.size || 0) / 1024) + ' КБ)')));
      }
    }
    body.textContent = ''; body.append(out);
  }

  async function answers() {
    const d = await api('/answers?exp=' + encodeURIComponent(state.exp || ''));
    if (!d.rows.length) return h('p', {}, 'Відповідей поки немає.');
    return table(['Хто', '№', 'Питання', 'Відповідь', 'Анкета', 'Час'], d.rows.map((a) => ({ tg: a.tg_id, cells: [who(a), a.q_no, a.question, a.status === 'skipped' ? '(такого не було)' : a.text, st(a.survey_status), fmt(a.at)] })), (r) => participant(r.tg));
  }

  async function incidents() {
    const d = await api('/incidents');
    if (!d.rows.length) return h('p', {}, 'Збоїв не було.');
    return h('div', {}, table(['#', 'Де', 'Опис', 'Разів', 'Перший', 'Останній', 'Статус'], d.rows.map((i) => ({ cells: [i.id, i.component + '/' + i.code, i.message, i.count, fmt(i.first_at), fmt(i.last_at), st(i.status)] }))),
      h('p', { class: 'mm-muted' }, 'Закрити збій: /resolve НОМЕР у Telegram.'));
  }

  async function experiments() {
    const out = h('div');
    for (const e of state.exps) {
      const entries = Object.entries(e.entries || {});
      out.append(h('div', { class: 'mm-msg' },
        h('h3', { style: 'margin-top:0' }, e.title + ' (' + e.code + ')' + (e.default ? ' · за замовчуванням' : '')),
        h('p', {}, 'Статус: ' + e.status + '. Учасників: ' + e.participants + '.'),
        h('p', {}, 'Посилання для входу: ' + (entries.length ? entries.map(([code, ch]) => 't.me/MimeonBot?start=' + code + ' → канал ' + ch).join('; ') : '—')),
        h('p', {}, 'Кроки реєстрації: ' + (e.onboarding.map((s) => s.key + (s.attr ? ' → ' + s.attr + ' (' + s.options.join(' / ') + ')' : '')).join(', ') || '—')),
        h('p', {}, 'Прапорці (feature flags): ' + (Object.keys(e.flags).length ? JSON.stringify(e.flags) : '—') + (e.flag_rules.length ? '; правила: ' + JSON.stringify(e.flag_rules) : '')),
        h('p', {}, 'Анкета: ' + (e.survey ? e.survey.key + ', питань ' + e.survey.questions : '—')),
        h('div', { class: 'mm-pre' }, 'Правила розсилки:\n' + (e.rules.map((r) => '• ' + r.id + ': через ' + r.days.join(', ') + ' дн. після ' + r.after.join(' / ') + (r.unless.length ? ', якщо не було ' + r.unless.join(', ') : '') + ' → текст ' + r.text).join('\n') || '—'))));
    }
    out.append(h('p', { class: 'mm-muted' }, 'Налаштування експериментів живуть у репозиторії (experiments/*.json); зміни робить Claude за твоїм описом.'));
    return out;
  }

  (async () => {
    try {
      const me = await api('/me');
      state.who = me.who; state.env = me.env;
      state.exps = (await api('/experiments')).experiments;
      const def = state.exps.find((e) => e.default) || state.exps[0];
      state.exp = def ? def.code : null;
      show('overview');
    } catch (e) {
      root.textContent = '';
      if (e.forbidden) root.append(h('div', { class: 'tool-card' }, h('h2', {}, 'Потрібен вхід власника'), h('p', {}, 'Увійди на сайті акаунтом власника, щоб бачити дані бота.'), h('p', {}, h('a', { class: 'btn', href: '/uk/account/' }, 'До акаунта'))));
      else root.textContent = 'Не вдалося завантажити: ' + e.message;
    }
  })();
})();
