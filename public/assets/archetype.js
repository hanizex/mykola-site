// Widgets on the Managerial DNA archetype pages (scripts/build-archetypes.mjs). External file, so the CSP needs no change.
// Without JavaScript every panel and every answer stays visible; this script turns them into a switch and a quiz.
// Events go through site.js (window.__send): archetype_toggle, archetype_dilemma, share_copy_link, share_social.
(function () {
  'use strict';
  var send = function (n, e) { try { if (window.__send) window.__send(n, { e: e }); } catch (x) { /* stats never break the page */ } };

  // Normal mode <-> pressure mode
  document.querySelectorAll('[data-at-modes]').forEach(function (box) {
    var sw = box.querySelector('.at-switch'), btns = box.querySelectorAll('[data-at-mode-btn]'), panels = box.querySelectorAll('[data-at-mode]');
    var slug = (document.querySelector('[data-at-dilemma]') || {}).dataset ? document.querySelector('[data-at-dilemma]').dataset.slug : '';
    var show = function (m, user) {
      btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.atModeBtn === m)); });
      panels.forEach(function (p) { p.hidden = p.dataset.atMode !== m; });
      if (user) send('archetype_toggle', slug + ' ' + m);
    };
    sw.hidden = false; box.classList.add('at-js');
    btns.forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.atModeBtn, true); }); });
    show('normal', false);
  });

  // One-question dilemma
  document.querySelectorAll('[data-at-dilemma]').forEach(function (box) {
    var slug = box.dataset.slug, opts = box.querySelectorAll('[data-at-opt]'), share = box.querySelector('.at-share');
    var mine = box.querySelector('[data-at-mine]'), copyBtn = box.querySelector('[data-at-copy]'), nativeBtn = box.querySelector('[data-at-native]');
    var choice = '';
    box.classList.add('at-js');
    opts.forEach(function (o) { o.querySelector('[data-at-why]').hidden = true; });
    var link = function (ch) {
      var u = new URL(location.pathname, location.origin);
      u.searchParams.set('utm_source', 'share'); u.searchParams.set('utm_medium', 'archetype_dilemma'); u.searchParams.set('utm_campaign', slug); u.searchParams.set('utm_content', ch);
      return u.toString();
    };
    var text = function () { return box.dataset.lText.replace('{o}', choice); };
    opts.forEach(function (o) {
      var b = o.querySelector('.at-opt-b');
      b.addEventListener('click', function () {
        var first = !choice;
        choice = o.dataset.atOpt;
        opts.forEach(function (x) {
          var sel = x === o;
          x.classList.toggle('at-sel', sel);
          x.querySelector('.at-opt-b').setAttribute('aria-expanded', 'true');
          x.querySelector('[data-at-why]').hidden = false;
        });
        box.classList.add('at-done');
        mine.textContent = choice;
        share.hidden = false;
        send('archetype_dilemma', slug + ' ' + choice + (first ? '' : ' changed'));
      });
    });
    copyBtn.addEventListener('click', function () {
      var t = text() + ' ' + link(choice), done = function () {
        copyBtn.textContent = box.dataset.lCopied;
        setTimeout(function () { copyBtn.textContent = box.dataset.lCopy; }, 1800);
      };
      // Fallback for browsers that refuse the Clipboard API: a hidden textarea and the old copy command.
      var legacy = function () {
        try {
          var ta = document.createElement('textarea');
          ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          var ok = document.execCommand('copy'); document.body.removeChild(ta);
          if (ok) done();
        } catch (x) { /* nothing more to try */ }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, legacy);
      else legacy();
      send('share_copy_link', 'archetype ' + slug + ' ' + choice);
    });
    if (navigator.share) {
      nativeBtn.hidden = false;
      nativeBtn.addEventListener('click', function () {
        navigator.share({ title: document.title, text: text(), url: link(choice) }).then(function () { send('share_social', 'archetype ' + slug + ' ' + choice); }, function () { /* closed */ });
      });
    }
  });
})();
