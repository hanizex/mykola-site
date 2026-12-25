// Strings of the public final result page (/r/<code> and /uk/r/<code>, marketing M3-M5.3) and the Ukrainian domain
// names (also used by scripts/build-challenge.mjs for the Express page). No em dashes; no minute promises.
// one name per domain everywhere (owner, 25 Dec 2026); the Worker has the same list in mdna-app worker/src/domain-names.mjs
export const DOMAINS_UK = {
  SM: 'Стратегічне управління', FCM: 'Фінанси й комерція', PVM: 'Продукт і цінність', PRM: 'Планування й ресурси',
  EDM: 'Виконання й поставка', POM: 'Процеси й операції', QM: 'Управління якістю', RIM: 'Управління ризиками й проблемами',
  PTM: 'Управління людьми й командами', LI: 'Лідерство й вплив', STM: 'Робота із зацікавленими сторонами', CN: 'Комунікація й переговори',
  GEC: 'Керівні практики, етика й дотримання вимог', CTM: 'Управління змінами й трансформацією', MEL: 'Вимірювання, оцінювання й навчання', TM: 'Управління технологіями',
  AIM: 'Управління ШІ й автоматизацією', IE: 'Інновації та експерименти' };

export const LEVELS = {
  // M5.5 (owner, 30 Nov 2026): generous public labels; the private report keeps its evidence labels
  // M6.5 (owner): no '· Express' on the badges (the page is the Express result anyway); speedrun: the Speedrunner card
  en: { confirmed: 'Superpower', observed: 'Standout Edge', supporting: 'Supporting Talent', peak: 'Signature Talent', skill: 'Shown skill', explored: 'In focus', archetype: 'Archetype', sphere: 'Management domain', zero: 'Rare result', speedrun: 'Easter egg' },
  uk: { confirmed: 'Суперсила', observed: 'Яскрава грань', supporting: 'Сильна грань', peak: 'Головний козир', skill: 'Показана навичка', explored: 'У фокусі', archetype: 'Архетип', sphere: 'Сфера управління', zero: 'Рідкісний результат', speedrun: 'Пасхалка' },
};

// Ukrainian cannot put a name into "compare with <name>" without declining it, so the Ukrainian heading has no name.
export const PAGE = {
  en: {
    heading: (n) => `${n}'s Managerial DNA`,
    cta: (n) => `How does yours compare to ${n}'s?`,
    ctaGeneric: 'Check your own Managerial DNA',
    bullets: ['Real decision scenarios across 18 management domains', 'Express takes 10 questions, pause any time', 'No account needed for Express'],
    button: 'Discover my DNA',
    explore: 'Explore Express, Optimal, Standard and the 18 domain checks',
    foot: 'Scenario-based self-assessment shared by the participant.',
    desc: 'Which title would you get: Grand Strategist, Crisis Tamer, or AI Vanguard? Real-life decision dilemmas, free.',   // M6.4 hook, variant 1 (Anty)
    alt: (n, s, c) => `Managerial DNA final result of ${n}: ${s}. ${c}.`,
    context: (q, d, t, date) => `${q} answered questions across ${d} management domains, ${date}`,
    customHeading: (n, k, dom) => (k === 1 ? `${n} · Domain Specialist: ${dom}` : `${n} · Focused Managerial DNA`),
    customContext: (strong, comp, date) => `Strong answers: ${strong} · competencies: ${comp} · ${date}`,
    cumHeading: (n) => `${n} · Cumulative Managerial DNA`,
    x10Context: (date) => `Express assessment of management archetype and style, ${date}`,
    cumContext: (tests, q, strong, date) => `Combined across ${tests} assessments · ${q} unique decisions · ${strong} strong domains · ${date}`,
    goneTitle: 'Result not available | Managerial DNA', goneDesc: 'This final result is not public, or its owner turned the link off.',
    goneH: 'This result is not available', goneLead: 'It is not public, or its owner turned the link off.',
    switchLabel: 'UA', dateLocale: 'en-GB', brand: 'Managerial DNA', hub: 'Managerial DNA',
  },
  uk: {
    heading: (n) => `Менеджерська ДНК: ${n}`,
    cta: () => 'А яка Менеджерська ДНК у вас? Порівняйте свій результат',
    ctaGeneric: 'Перевірте свою Менеджерську ДНК',
    bullets: ['Реальні управлінські сценарії у 18 доменах', 'Експрес: 10 запитань, можна ставити на паузу будь-коли', 'Без акаунту для Експресу'],
    button: 'Дізнатися свою ДНК',
    explore: 'Експрес, Оптимальний, Стандарт і 18 перевірок за доменами',
    foot: 'Сценарна самооцінка, якою поділився учасник.',
    desc: 'А який титул випаде вам: «Гранд-стратег», «Приборкувач криз» чи «ШІ-авангард»? Реальні життєві дилеми, безкоштовно.',   // M6.4 hook, variant 1 (Anty)
    alt: (n, s, c) => `Фінальний результат Менеджерської ДНК: ${n}: ${s}. ${c}.`,
    context: (q, d, t, date) => `На основі ${q} відповідей, доменів менеджменту: ${d}, ${date}`,
    customHeading: (n, k, dom) => (k === 1 ? `${n} · Спеціаліст домену: ${dom}` : `${n} · Фокусована Менеджерська ДНК`),
    customContext: (strong, comp, date) => `Сильних відповідей: ${strong} · компетенцій: ${comp} · ${date}`,
    cumHeading: (n) => `Сукупна Менеджерська ДНК: ${n}`,
    x10Context: (date) => `Експрес-оцінка управлінського архетипу та стилю менеджменту, ${date}`,
    cumContext: (tests, q, strong, date) => `Обʼєднано за ${tests} тестами · ${q} унікальних рішень · ${strong} сильних доменів · ${date}`,
    goneTitle: 'Результат недоступний | Менеджерська ДНК', goneDesc: 'Цей фінальний результат не публічний, або власник вимкнув посилання.',
    goneH: 'Цей результат недоступний', goneLead: 'Він не публічний, або власник вимкнув посилання.',
    switchLabel: 'EN', dateLocale: 'uk-UA', brand: 'Менеджерська ДНК', hub: 'Менеджерська ДНК',
  },
};
