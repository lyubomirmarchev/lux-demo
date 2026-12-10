/* Lux 360 — design direction switcher. Loaded only by design.html.
   ?theme=a|b|c|d|current picks a direction (otherwise the last choice in this browser);
   ?shot=1 hides the switcher and the prototype labels, for slide screenshots. */
(function () {
  'use strict';
  var KEY = 'lux360-design-theme';
  var THEMES = [
    ['', 'Преди'],
    ['a', 'A · Инструмент'],
    ['b', 'B · Близък'],
    ['c', 'C · Контраст'],
    ['d', 'D · Тих лукс']
  ];
  var root = document.documentElement;
  var qs = new URLSearchParams(location.search);
  var bar = null;

  function known(t) { return THEMES.some(function (x) { return x[0] === t; }); }

  function initial() {
    var q = qs.get('theme');
    if (q === 'current') return '';
    if (q !== null && known(q)) return q;
    try { var s = localStorage.getItem(KEY); if (s !== null && known(s)) return s; } catch (e) { /* storage unavailable */ }
    return 'a';
  }

  function apply(t, remember) {
    if (t) root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
    if (remember) { try { localStorage.setItem(KEY, t); } catch (e) { /* storage unavailable */ } }
    if (bar) {
      Array.prototype.forEach.call(bar.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-id') === t));
      });
    }
  }

  function build() {
    bar = document.createElement('div');
    bar.className = 'ds-switch';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Дизайн вариант');
    var label = document.createElement('span');
    label.textContent = 'Дизайн';
    bar.appendChild(label);
    THEMES.forEach(function (x) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = x[1];
      b.setAttribute('data-theme-id', x[0]);
      b.addEventListener('click', function () { apply(x[0], true); });
      bar.appendChild(b);
    });
    document.body.appendChild(bar);
    apply(root.getAttribute('data-theme') || '', false);
  }

  if (qs.get('shot') === '1') root.classList.add('ds-shot');
  apply(initial(), false);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
