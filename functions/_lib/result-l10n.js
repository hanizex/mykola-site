// Strings of the public final result page (/r/<code> and /uk/r/<code>, marketing M3-M5.3) and the Ukrainian domain
// names (also used by scripts/build-challenge.mjs for the Express page). No em dashes; no minute promises.
export const DOMAINS_UK = { SM: 'Стратегічний менеджмент', FCM: 'Фінансовий і комерційний менеджмент', PVM: 'Управління продуктом і цінністю', PRM: 'Планування й управління ресурсами',
  EDM: 'Управління виконанням і поставкою', POM: 'Управління процесами й операціями', QM: 'Управління якістю', RIM: 'Управління ризиками й проблемами', PTM: 'Управління людьми й командою',
  LI: 'Лідерство й вплив', STM: 'Управління стейкхолдерами', CN: 'Комунікація й переговори', GEC: 'Врядування, етика й комплаєнс', CTM: 'Управління змінами й трансформацією',
  MEL: 'Вимірювання, оцінювання й навчання', TM: 'Управління технологіями', AIM: 'Управління ШІ й автоматизацією', IE: 'Інновації й експерименти' };

export const LEVELS = {
  // M5.5 (owner, 30 Nov 2026): generous public labels; the private report keeps its evidence labels
  en: { confirmed: 'Superpower · Express', observed: 'Standout Edge · Express', supporting: 'Supporting Talent · Express', peak: 'Signature Talent · Express', zero: 'Rare result · Express' },
  uk: { confirmed: 'Суперсила · Експрес', observed: 'Яскрава грань · Експрес', supporting: 'Сильна грань · Експрес', peak: 'Головний козир · Експрес', zero: 'Рідкісний результат · Експрес' },
};

// Ukrainian cannot put a name into "compare with <name>" without declining it, so the Ukrainian heading has no name.
export const PAGE = {
  en: {
    heading: (n) => `${n}'s Managerial DNA`,
    cta: (n) => `How does yours compare to ${n}'s?`,
    ctaGeneric: 'Check your own Managerial DNA',
    bullets: ['Real decision scenarios across 18 management domains', 'Free, and you can pause at any time', 'No sign-up to start'],
    button: 'Check my Managerial DNA (free)',
    explore: 'Explore Express, Standard and the 18 domain checks',
    foot: 'Scenario-based self-assessment shared by the participant.',
    desc: 'A Managerial DNA (Express) final result. Check yours free: real decision scenarios, at your own pace.',
    alt: (n, s, c) => `Managerial DNA final result of ${n}: ${s}. ${c}.`,
    context: (q, d, t, date) => `${q} answered questions across ${d} of ${t} management domains, ${date}`,
    goneTitle: 'Result not available | Managerial DNA', goneDesc: 'This final result is not public, or its owner turned the link off.',
    goneH: 'This result is not available', goneLead: 'It is not public, or its owner turned the link off.',
    switchLabel: 'Українською', dateLocale: 'en-GB', brand: 'Managerial DNA', hub: 'Challenge AI',
  },
  uk: {
    heading: (n) => `Управлінська ДНК: ${n}`,
    cta: () => 'А яка Управлінська ДНК у вас? Порівняйте свій результат',
    ctaGeneric: 'Перевірте свою Управлінську ДНК',
    bullets: ['Реальні управлінські сценарії у 18 доменах', 'Безкоштовно, швидко, можна ставити на паузу будь-коли', 'Без реєстрації на старті'],
    button: 'Перевірити мою Управлінську ДНК (безкоштовно)',
    explore: 'Експрес, Стандарт і 18 перевірок за доменами',
    foot: 'Сценарна самооцінка, якою поділився учасник.',
    desc: 'Фінальний результат Управлінської ДНК (Експрес). Перевірте свій безкоштовно та у власному темпі.',
    alt: (n, s, c) => `Фінальний результат Управлінської ДНК: ${n}: ${s}. ${c}.`,
    context: (q, d, t, date) => `На основі ${q} відповідей у ${d} з ${t} доменів менеджменту, ${date}`,
    goneTitle: 'Результат недоступний | Управлінська ДНК', goneDesc: 'Цей фінальний результат не публічний, або власник вимкнув посилання.',
    goneH: 'Цей результат недоступний', goneLead: 'Він не публічний, або власник вимкнув посилання.',
    switchLabel: 'English', dateLocale: 'uk-UA', brand: 'Управлінська ДНК', hub: 'Виклик ШІ',
  },
};
