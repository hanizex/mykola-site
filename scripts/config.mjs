// Shared constants for the page generators.
export const INTRO = 'https://calendly.com/hanizex/free-intro';
// Calendly keeps utm_* values with each booking, so the booking shows where the visitor came from.
export const introLink = (where) => `${INTRO}?utm_source=mykola.pp.ua&utm_medium=site&utm_campaign=free-intro&utm_content=${encodeURIComponent(where)}`;

// Social preview card path for a page path ("/", "/uk/cv/", "/blog/some-post/"): one PNG per page, made by scripts/make-og.mjs.
export const ogPath = (p) => `/assets/og/${(p.replace(/^\/|\/$/g, '').replace(/\//g, '-')) || 'home'}.png`;

// Telegram channel and the Lane A page (mock interview + CV/story review).
export const CHANNEL = 'https://t.me/outstanding_pm';
export const PREP = { en: '/pm-interview-prep/', uk: '/uk/pm-interview-prep/' };

// Header menu link to the Tools section. Pass any path of the page language (anything under /uk is Ukrainian).
export const toolsLink = (anyPath) => (String(anyPath).startsWith('/uk') ? '<a href="/uk/tools/">Інструменти</a>' : '<a href="/tools/">Tools</a>');

// Single consistent top navigation bar shared across every page on the site.
const NAV_COPY = {
  en: {
    name: 'Mykola Kalakutskyi',
    home: '/',
    pre: '',
    otherHl: 'uk',
    otherLabel: 'UA',
    otherTitle: 'Читати українською',
    items: [
      { key: 'cv', label: 'CV', href: '/cv/' },
      { key: 'projects', label: 'Projects', href: '/#projects', homeHref: '#projects' },
      { key: 'blog', label: 'Blog', href: '/blog/' },
      { key: 'challenge', label: 'Managerial DNA', href: '/challenge/' },
      { key: 'tools', label: 'Tools', href: '/tools/' },
      { key: 'consult', label: 'Consultation', href: '/#consult', homeHref: '#consult' },
    ],
  },
  uk: {
    name: 'Микола Калакуцький',
    home: '/uk/',
    pre: '/uk',
    otherHl: 'en',
    otherLabel: 'EN',
    otherTitle: 'Read in English',
    items: [
      { key: 'cv', label: 'Резюме', href: '/uk/cv/' },
      { key: 'projects', label: 'Проєкти', href: '/uk/#projects', homeHref: '#projects' },
      { key: 'blog', label: 'Блог', href: '/uk/blog/' },
      { key: 'challenge', label: 'Менеджерська ДНК', href: '/uk/challenge/' },
      { key: 'tools', label: 'Інструменти', href: '/uk/tools/' },
      { key: 'consult', label: 'Консультація', href: '/uk/#consult', homeHref: '#consult' },
    ],
  },
};

export function siteHeader(lang, { current = null, otherPath = '', otherId = '', otherHtml = '' } = {}) {
  const n = NAV_COPY[lang === 'uk' ? 'uk' : 'en'];
  const isHome = current === 'home';
  const links = n.items.map((item) => {
    const href = isHome && item.homeHref ? item.homeHref : item.href;
    const cur = current === item.key ? ' aria-current="page"' : '';
    return `<a href="${href}"${cur}>${item.label}</a>`;
  }).join('');
  const langLink = otherHtml
    || (otherPath
      ? `<a href="${otherPath}" hreflang="${n.otherHl}" lang="${n.otherHl}" title="${n.otherTitle}"${otherId ? ` id="${otherId}"` : ''}>${n.otherLabel}</a>`
      : '');
  return `<header class="site"><div class="wrap"><a class="brand" href="${n.home}">${n.name}</a><nav>${links}${langLink}</nav></div></header>`;
}
