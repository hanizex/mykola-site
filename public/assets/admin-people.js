// /admin/people/ (owner, 25 Dec 2026): what visitors do, in plain words. Numbers: GET /api/admin/people, owner only.
(() => {
  const root = document.getElementById('admin-people');
  if (!root) return;
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, String(v));
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  };
  // 1 людина, 2 людини, 5 людей
  const pl = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
  const ppl = (n) => `${n} ${pl(n, 'людина', 'людини', 'людей')}`;
  const pct = (a, b) => (b ? `${Math.round((a * 100) / b)}%` : '–');
  const fmt = (opts) => new Intl.DateTimeFormat('uk-UA', opts);
  const dayFmt = fmt({ timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }), timeFmt = fmt({ timeZone: 'Europe/Kyiv', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const day = (iso) => dayFmt.format(new Date(iso + 'T00:00:00Z'));
  const country = (() => { try { const n = new Intl.DisplayNames(['uk'], { type: 'region' }); return (c) => (/^[A-Z]{2}$/.test(c) ? n.of(c) : 'країна невідома'); } catch (e) { return (c) => c; } })();

  const MODE = { express: 'Експрес', optimal: 'Оптимальний', standard: 'Стандарт', deep: 'Глибокий', custom: 'Змішаний', single: 'Один домен', other: 'Інший' };
  const SOURCE = { direct: 'Напряму або невідомо', linkedin: 'LinkedIn', telegram: 'Telegram', facebook: 'Facebook', search: 'Пошук', ai: 'ШІ-чати', result_cta: 'Кнопка на чужому результаті', qr: 'QR-код', share_copy: 'Скопійоване посилання', community: 'Сторінки спільнот', domain_page: 'Сторінка домену' };
  const PAGE = { '/': 'Головна', '/challenge/express/': 'Сторінка тесту', '/challenge/': 'Про Менеджерську ДНК', '/r/': 'Чужі результати', '/cv/': 'Резюме', '/tools/': 'Інструменти', '/tools/job-search-engine/': 'Пошук роботи', '/tools/job-search-engine/hosted/': 'Пошук роботи онлайн', '/blog/': 'Блог', '/archetypes/': 'Архетипи', '/account/': 'Акаунт', '/examples/': 'Приклади звітів', '/demo/': 'Закрите демо', '/privacy/': 'Приватність', '/community/product-people/': 'Спільнота Product People', '/community/wow-pm/': 'Спільнота WoW PM', '/asta-samurai/': 'Asta Samurai' };
  const STEP = { opened: 'Відкрили сторінку тесту', pressed: 'Натиснули «Розпочати»', started: 'Тест відкрився', answered: 'Відповіли на перше питання', done: 'Завершили', report: 'Відкрили звіт' };
  const LOST = { pressed: 'не натиснули', started: 'не дочекалися', answered: 'не відповіли', done: 'не дійшли до кінця', report: 'не відкрили' };
  const WHY = { test_page: 'Відкрили сторінку тесту', own_result: 'Переглянули свій результат або продовжили тест', new_test: 'Почали новий тест', done: 'Завершили тест', blog: 'Читали блог', other: 'Дивилися інші сторінки' };
  const DEVICE = { mobile: 'телефон', desktop: 'комп’ютер', tablet: 'планшет' };
  const mode = (m) => MODE[m] || m, source = (s) => SOURCE[s] || s, page = (p) => PAGE[p] || p;
  const modes = (o) => Object.entries(o).map(([k, n]) => `${mode(k)} ${n}`).join(', ');
  const stepText = (s) => ({ page: () => page(s.v), press: () => 'натиснули «Розпочати»', start: () => `почали «${mode(s.v)}»`, answers: () => `${s.v} ${pl(s.v, 'відповідь', 'відповіді', 'відповідей')}`, done: () => `завершили «${mode(s.v)}»`, report: () => 'відкрили звіт', resume: () => 'продовжили тест', share: () => 'завантажили або поширили картку', signin: () => 'увійшли в акаунт', consult: () => 'натиснули консультацію', cv: () => 'взяли контакт або резюме', error: () => 'побачили помилку' }[s.k] || (() => s.k))();

  const n1 = (x) => fmtNum.format(x), fmtNum = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 });
  const time = (m) => (m === null ? '–' : m < 90 ? `${n1(m)} хв` : m < 2880 ? `${n1(m / 60)} год` : `${n1(m / 1440)} дн.`);

  const state = { days: 7, device: '' };
  try { const q = new URLSearchParams(location.search); if (['1', '7', '14', '30'].includes(q.get('days'))) state.days = Number(q.get('days')); } catch (e) { /* default */ }
  let asked = 0;

  const table = (heads, rows) => h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, heads.map((t, i) => h('th', { scope: 'col', class: i ? 'num' : null }, t)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h('td', { class: i ? 'num' : null }, c)))))));
  const section = (title, sub, ...kids) => h('section', {}, h('h2', {}, title), sub ? h('p', { class: 'sub' }, sub) : null, ...kids);
  const seg = (label, opts, cur, set) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => { set(v); load(); } }, t)));

  function dayBox(title, d) {
    return h('div', { class: 'box' }, h('h3', {}, `${title}, ${day(d.day)}`), h('div', { class: 'big' }, ppl(d.people)),
      h('p', {}, `${d.fresh} ${pl(d.fresh, 'нова', 'нові', 'нових')}, ${d.back} ${pl(d.back, 'повернулася', 'повернулися', 'повернулися')}`),
      h('p', {}, `Почато тестів: ${d.started}`, d.started ? h('span', { class: 'muted' }, ` (${modes(d.started_by)})`) : null),
      h('p', {}, `Завершено: ${d.done}`, d.done ? h('span', { class: 'muted' }, ` (${modes(d.done_by)})`) : null));
  }

  function funnel(d) {
    const top = d.funnel[0].people; let worst = 0, most = 0;
    d.funnel.forEach((s, i) => { if (i) { const l = d.funnel[i - 1].people - s.people; if (l > most) { most = l; worst = i; } } });
    return h('ol', { class: 'way' }, d.funnel.map((s, i) => {
      const lost = i ? d.funnel[i - 1].people - s.people : 0;
      return h('li', {}, h('span', {}, STEP[s.step]),
        h('span', { class: 'track', 'aria-hidden': 'true' }, h('span', { class: 'fill' + (i && i === worst ? ' worst' : ''), style: `width:${top ? (s.people * 100) / top : 0}%` })),
        h('span', { class: 'num' }, h('strong', {}, s.people), i && lost ? h('span', { class: 'muted' }, ` · ${lost} ${LOST[s.step]}`) : null));
    }));
  }

  function stops(t) {
    if (!t.stops.length) return h('p', { class: 'muted' }, 'Покинутих тестів немає.');
    return h('p', {}, t.stops.map((s, i) => [i ? ', ' : '', s.q ? `питання ${s.q}` : 'до першого питання', ': ', h('strong', {}, s.n)]).flat());
  }

  function render(d) {
    const e = d.extra, r = d.returns, reached = d.funnel.at(-1).people;
    root.replaceChildren(
      h('div', { class: 'bar-row' },
        seg('Період', [[1, 'Сьогодні'], [7, '7 днів'], [14, '14 днів'], [30, '30 днів']], state.days, (v) => { state.days = v; }),
        seg('Пристрій', [['', 'Усі'], ['mobile', 'Телефони'], ['desktop', 'Комп’ютери']], state.device, (v) => { state.device = v; })),
      h('div', { class: 'two' }, dayBox('Сьогодні', d.today), dayBox('Учора', d.yesterday)),

      section('Де люди зупиняються', `${ppl(d.total.people)} за період: ${d.total.fresh} нових, ${d.total.back} повернулися. Найбільша втрата виділена жовтим.${d.cut ? ' Повні дані є лише з 14 грудня 2026, тому період коротший.' : ''}`,
        funnel(d),
        h('p', { class: 'sub' }, `Після звіту (${ppl(reached)}): зберегли або поширили картку ${e.card}, мають акаунт ${e.account}, натиснули консультацію ${e.consult}.`)),

      section('По днях', 'Люди та тести за кожен день.', table(['День', 'Людей', 'Нових', 'Повернулися', 'Почато', 'Завершено'], d.list.map((x) => [day(x.day), x.people, x.fresh, x.back, x.started, x.done]))),

      section('Які тести проходять', 'Рахуються тести, початі за період. Час: типовий (медіана), разом із паузами.',
        d.tests.length ? table(['Тест', 'Почато', 'Людей', 'Завершено', 'Ще йде', 'Покинуто', 'Час'], d.tests.map((t) => [mode(t.mode), t.started, t.people, `${t.done} (${pct(t.done, t.started)})`, t.going, t.stopped, time(t.minutes)])) : h('p', {}, 'Тестів за цей період немає.'),
        d.tests.map((t) => h('div', { class: 'box', style: 'margin-top:14px' }, h('h3', {}, `${mode(t.mode)}: де покинули`), stops(t),
          t.pace.length ? h('p', { class: 'muted' }, 'Найдовше думають: ', [...t.pace].sort((a, b) => b.sec - a.sec).slice(0, 3).map((q) => `питання ${q.q} (${q.sec} с)`).join(', '), '.') : null))),

      section('Чи повертаються', 'Люди, які прийшли знову в інший день. За весь час від 13 грудня 2026, усі пристрої.',
        table(['Перший день', 'Наступного дня', 'За 7 днів', 'За 30 днів'], [['Завершили тест', r.finished], ['Не завершили', r.others]].map(([t, c]) => [t, ...c.map((x) => (x.people ? `${x.back} із ${x.people} (${pct(x.back, x.people)})` : 'ще рано'))])),
        h('h3', { style: 'margin:20px 0 6px;font-size:1rem' }, `Що робили, коли повернулися (${ppl(r.people)} за період)`),
        r.people ? table(['Дія', 'Людей'], Object.entries(r.why).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k, n]) => [WHY[k], n])) : h('p', {}, 'Ніхто не повертався.')),

      section('Звідки приходять', 'Перше джерело людини за період.',
        table(['Джерело', 'Людей', 'Відкрили тест', 'Почали', 'Завершили'], d.sources.map((s) => [source(s.source), s.people, s.opened, s.started, s.done]))),

      section('Які сторінки дивляться', 'Українська й англійська версії разом. «Пішли звідси»: остання сторінка візиту.',
        table(['Сторінка', 'Людей', 'Догорнули до половини', 'Пішли звідси'], d.pages.map((p) => [page(p.page), p.people, `${p.half} (${pct(p.half, p.people)})`, p.left]))),

      section('Останні візити крок за кроком', 'До 40 останніх візитів за період, найновіші зверху.',
        h('ul', { class: 'feed' }, d.feed.map((v) => h('li', {},
          h('span', { class: 'muted' }, timeFmt.format(new Date(v.ts * 1000)), h('br'), `${DEVICE[v.device] || 'пристрій невідомий'}, ${country(v.cc)}`),
          h('span', {}, h('span', { class: 'muted' }, `${v.nth > 1 ? `${v.nth}-й день на сайті` : 'уперше'}, ${source(v.source)}${v.minutes ? `, ${v.minutes} хв` : ''}`), h('br'), v.steps.map(stepText).join(' → '), v.more ? ` → ще ${v.more}` : ''))))),

      section('Як це рахується', null, h('dl', { class: 'words' },
        h('dt', {}, 'Людина'), h('dd', {}, 'Акаунт або браузер. Без згоди на cookie кожен новий візит виглядає як нова людина.', ` За період таких ${d.total.unknown}.`),
        h('dt', {}, 'Покинуто'), h('dd', {}, 'Тест не завершено, і понад годину немає жодної дії.'),
        h('dt', {}, 'Не враховано'), h('dd', {}, `За період: ${d.excluded.bots} разових відкриттів із дата-центрів (боти, перевірки швидкості), ${d.excluded.near} відвідувачів без акаунту з твоєї мережі або мережі агентів.`),
        h('dt', {}, 'Дні'), h('dd', {}, 'За київським часом.'))),
      h('p', { class: 'sub', style: 'margin-top:24px' }, `Оновлено ${timeFmt.format(new Date(d.generated_at))}. `, h('a', { href: '/admin/item-stats/' }, 'Статистика окремих питань')),
    );
  }

  async function load() {
    const mine = ++asked;
    root.setAttribute('aria-busy', 'true');
    try {
      const r = await fetch(`/api/admin/people?days=${state.days}${state.device ? `&device=${state.device}` : ''}`, { credentials: 'same-origin' });
      if (mine !== asked) return;
      if (r.status === 403) return root.replaceChildren(h('div', { class: 'box' }, h('h3', {}, 'Сторінка лише для власника'), h('p', {}, 'Увійди в акаунт власника, щоб побачити статистику.'), h('p', {}, h('a', { class: 'btn', href: '/uk/account/' }, 'До акаунту'))));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json(); if (mine === asked) render(d);
    } catch (e) {
      if (mine === asked) root.replaceChildren(h('p', {}, `Не вдалося завантажити статистику (${e.message}). `, h('button', { type: 'button', class: 'btn ghost', onclick: load }, 'Спробувати ще раз')));
    } finally { if (mine === asked) root.removeAttribute('aria-busy'); }
  }
  load();
})();
