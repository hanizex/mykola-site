// Role pages (/roles/<slug>/): the three levels become tabs. Without JavaScript all three are simply shown.
(() => {
  const root = document.querySelector('[data-rl-tabs]');
  if (!root) return;
  const tabs = [...root.querySelectorAll('[role="tab"]')], panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
  const pick = (n, focus) => tabs.forEach((t, i) => {
    t.setAttribute('aria-selected', String(i === n)); t.tabIndex = i === n ? 0 : -1; panels[i].hidden = i !== n;
    if (i === n && focus) t.focus();
  });
  panels.forEach((p, i) => { p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', tabs[i].id); });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(i));
    t.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); pick((to + tabs.length) % tabs.length, true);
    });
  });
  root.classList.add('is-js'); pick(0);
})();
