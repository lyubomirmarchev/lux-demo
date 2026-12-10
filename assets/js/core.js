/* Lux 360 — кликаем прототип. Ядро: помощни функции, състояние, маршрути, общи UI елементи.
   Всички данни в прототипа са синтетични (измислени). */
(function () {
  'use strict';
  const V = (window.V = window.V || {});

  V.CONFIG = {
    today: '2026-12-03', // демо дата (четвъртък)
    // Фирмата-изпълнител (наемателят на системата). Името е както е на luxct.com; правната форма и ЕИК там не са публикувани.
    // brand + platform = версията на продукта за клиента („Lux 360“)
    tenant: { name: 'Лукс Клининг Тийм', short: 'LUX Cleaning Team', brand: 'Lux', color: '#2a8bb5', sms: 'LUXCT', web: 'luxct.com', logo: true },
    platform: '360', // име на SaaS платформата; всеки клиент получава „<марка> 360“
    storageKey: 'lux360-prototype-v1',
    stateVersion: 6,
  };
  V.CONFIG.product = `${V.CONFIG.tenant.brand} ${V.CONFIG.platform}`; // „Lux 360“
  V.CONFIG.productSlug = (V.CONFIG.tenant.brand + V.CONFIG.platform).toLowerCase().replace(/[^a-z0-9]/g, ''); // „lux360“ (имейли, файлове)

  // ---------------------------------------------------------------- HTML (с автоматично екраниране)
  class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  V.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  V.raw = (s) => new Raw(String(s));
  V.toHtml = (v) => {
    if (v == null || v === false || v === true) return '';
    if (v instanceof Raw) return v.s;
    if (Array.isArray(v)) return v.map(V.toHtml).join('');
    return V.esc(v);
  };
  V.html = (strings, ...vals) => {
    let out = strings[0];
    for (let i = 0; i < vals.length; i++) out += V.toHtml(vals[i]) + strings[i + 1];
    return new Raw(out);
  };
  V.cx = (...a) => a.filter(Boolean).join(' ');
  const html = V.html;

  // ---------------------------------------------------------------- Дати и часове
  const D = (V.D = {});
  D.MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
  D.MONTHS_SHORT = ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'];
  D.DOW = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
  D.DOW_SHORT = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  D.DOW_PL = ['недели', 'понеделници', 'вторници', 'среди', 'четвъртъци', 'петъци', 'съботи'];
  D.DOW_FEM = [true, false, false, true, false, false, true];
  D.parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  D.iso = (dt) => dt.toISOString().slice(0, 10);
  D.add = (s, n) => { const dt = D.parse(s); dt.setUTCDate(dt.getUTCDate() + n); return D.iso(dt); };
  D.addMonths = (s, n) => { const dt = D.parse(s); dt.setUTCMonth(dt.getUTCMonth() + n); return D.iso(dt); };
  D.dow = (s) => D.parse(s).getUTCDay();
  D.diff = (a, b) => Math.round((D.parse(b) - D.parse(a)) / 864e5); // b − a в дни
  D.y = (s) => +s.slice(0, 4);
  D.m = (s) => +s.slice(5, 7);
  D.d = (s) => +s.slice(8, 10);
  D.fmt = (s) => (s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '—');
  D.fmtShort = (s) => s.slice(8, 10) + '.' + s.slice(5, 7);
  D.long = (s) => `${D.DOW[D.dow(s)]}, ${D.d(s)} ${D.MONTHS[D.m(s) - 1]} ${D.y(s)}`;
  D.dayMonth = (s) => `${D.d(s)} ${D.MONTHS[D.m(s) - 1]}`;
  D.monthTitle = (y, m) => `${D.MONTHS[m - 1]} ${y}`;
  D.daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  D.nth = (s) => Math.ceil(D.d(s) / 7);
  D.isLastInMonth = (s) => D.d(s) + 7 > D.daysInMonth(D.y(s), D.m(s));
  D.today = () => V.CONFIG.today;
  D.tomorrow = () => D.add(V.CONFIG.today, 1);
  D.isWeekend = (s) => { const w = D.dow(s); return w === 0 || w === 6; };
  D.weekIndex = (s) => Math.floor((D.parse(s) - D.parse('2024-01-01')) / (7 * 864e5)); // 01.01.2024 е понеделник
  D.ordinal = (n, fem) => {
    const t = { 1: ['1-ви', '1-ва'], 2: ['2-ри', '2-ра'], 3: ['3-ти', '3-та'], 4: ['4-ти', '4-та'], 5: ['5-и', '5-а'], last: ['последен', 'последна'] };
    return (t[n] || [n + '.', n + '.'])[fem ? 1 : 0];
  };

  const T = (V.T = {});
  T.p = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  T.f = (min) => { min = Math.floor(min + 1e-6); const h = Math.floor(min / 60), m = ((min % 60) + 60) % 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
  T.opts = (from, to, step) => { const out = []; for (let m = T.p(from); m <= T.p(to); m += step) out.push(T.f(m)); return out; };
  T.fs = (sec) => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return [h, m, s].map((x) => String(x).padStart(2, '0')).join(':'); };
  T.dur = (min) => { min = Math.round(min); if (min < 60) return `${min} мин`; const h = Math.floor(min / 60), m = min % 60; return m ? `${h} ч ${m} мин` : `${h} ч`; };

  // ---------------------------------------------------------------- Числа и пари (български формат)
  V.num = (n, dec = 0) => {
    const neg = n < 0;
    const s = Math.abs(n).toFixed(dec);
    let [i, f] = s.split('.');
    if (i.length > 3) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + i + (f ? ',' + f : '');
  };
  V.money = (n, dec = 2) => V.num(n, dec) + ' €';
  V.pct = (x, dec = 0) => V.num(x * 100, dec) + ' %';
  V.round2 = (x) => Math.round(x * 100 + Number.EPSILON * 100) / 100;
  V.pl = (n, one, many) => `${n} ${n === 1 ? one : many}`; // „1 посещение“ / „3 посещения“

  // ---------------------------------------------------------------- Детерминистичен генератор и „отпечатък“
  V.rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Само за визуализация в прототипа (не е криптографски хеш).
  V.fakeHash = (str) => {
    let out = '';
    for (let k = 0; k < 8; k++) {
      let h = (0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      out += h.toString(16).padStart(8, '0');
    }
    return out;
  };

  // ---------------------------------------------------------------- Икони (линейни, 24×24)
  const ICONS = {
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    board: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
    invoice: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="13" y2="16"/>',
    truck: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="1"/><line x1="9" y1="22" x2="9" y2="18"/><line x1="15" y1="22" x2="15" y2="18"/><line x1="8" y1="6" x2="8.01" y2="6"/><line x1="12" y1="6" x2="12.01" y2="6"/><line x1="16" y1="6" x2="16.01" y2="6"/><line x1="8" y1="10" x2="8.01" y2="10"/><line x1="12" y1="10" x2="12.01" y2="10"/><line x1="16" y1="10" x2="16.01" y2="10"/><line x1="8" y1="14" x2="8.01" y2="14"/><line x1="12" y1="14" x2="12.01" y2="14"/><line x1="16" y1="14" x2="16.01" y2="14"/>',
    repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M21 14v.01"/><path d="M14 21h.01"/><path d="M17 21h4v-4"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    nav: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    chevR: '<polyline points="9 18 15 12 9 6"/>',
    chevL: '<polyline points="15 18 9 12 15 6"/>',
    chevD: '<polyline points="6 9 12 15 18 9"/>',
    chevU: '<polyline points="18 15 12 9 6 15"/>',
    arrowR: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    arrowL: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
    edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
    refresh: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    stop: '<polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M9 21l2.5-7.5"/><path d="M15 21l-2-5-2.5-2.5 1.5-5"/><path d="M7 12l2-4 4-0.5 3 3.5"/>',
    menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
    pen: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/>',
    hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    xCircle: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    play: '<polygon points="6 4 19 12 6 20 6 4"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    undo: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    medical: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>',
    swap: '<polyline points="16 3 21 8 16 13"/><line x1="21" y1="8" x2="9" y2="8"/><polyline points="8 21 3 16 8 11"/><line x1="3" y1="16" x2="15" y2="16"/>',
    reassign: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
    sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  };
  V.ic = (name, cls) => V.raw(`<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);
  const ic = V.ic;

  // ---------------------------------------------------------------- Състояние (само действията на потребителя; базовите данни се генерират детерминистично)
  /** Начални (сценарийни) оспорвания: записани от офиса по обаждане на клиента. Присъстват и в чисто състояние.
      Клиентските оспорвания през портала (source: 'portal') са етап 2 и се създават само от действие в портала. */
  V.seedDisputes = () => ({
    'S-001233_2026-11-27': {
      no: 'ОСП-0041', source: 'office', seed: true, status: 'open',
      reason: 'Некачествено изпълнение',
      comment: 'Управителката на магазина се обади: витрината е останала с петна, а екипът е бил на обекта около 10 минути.',
      caller: 'Христина Велева (управител на магазина)',
      by: 'Диспечер', note: 'Записано от офиса по обаждане на клиента',
      at: '01.12.2026 10:40', due: '04.12.2026', dueIso: '2026-12-04', photo: false,
      log: [{ at: '01.12.2026 10:40', who: 'Диспечер', type: 'dispute', what: 'Оплакване ОСП-0041 е записано от офиса по обаждане на клиента: некачествено изпълнение' }],
    },
  });
  V.defaultState = () => ({
    v: V.CONFIG.stateVersion,
    contracts: {}, // id → { decision, newEnd, stopFrom, reason, comment, at }
    plans: {}, // код на обект → записан план (+ effectiveFrom: от коя дата важи; не действа със задна дата)
    policy: { client: {}, cluster: {}, site: {}, tenant: {} },
    absences: [], // { id, emp, type, from, to, note, at }
    assign: {}, // id на посещение → { to:[], from:[], at }
    cancelled: {}, // id на посещение → { reason, note, at, who } (отказано с причина; остава в историята)
    moved: {}, // id на посещение → { date, from, at, who, reason } (преместено на друга дата от офиса)
    field: { ack: false, user: 'martin', clock: 7 * 3600 + 58 * 60 + 30, visits: {} },
    // id на посещение → { no, source: 'office'|'portal', status: 'open'|'rejected'|'partial'|'accepted', reason, comment, at, by, due, dueIso,
    //   decision: { kind, reason, percent, at, who }, needInfo: { note, at, who, dueIso }, resolution, resolvedAt, log: [] }
    disputes: V.seedDisputes(),
    // approvedReview: id → { at, who, reason }; decisions: id → 'include' | 'exclude'; decisionMeta: id → { at, who, reason }
    // approved / exported: id на фирма → снимка { at, by, net, ids: [id на посещение], fmt }
    billing: { approvedReview: {}, decisions: {}, decisionMeta: {}, approved: {}, exported: {}, eikFixed: {} },
    visitLog: {}, // id на посещение → [{ at, who, type, what }] (решения при преглед и др.)
    audit: [], // { at, who, what, ref }
    notifRead: {},
    notifExtra: [],
    role: 'manager',
    landing: null, // „Начален екран“: null (по подразбиране за ролята) | 'plan' | 'today'
    dept: 'win', // отдел в офиса: win | deep | daily | all (в първата версия е само „Витрини“)
    guide: { scen: null, step: 0, open: false },
    seq: { protocol: 0, dispute: 0 },
  });
  V.load = () => {
    try {
      const raw = localStorage.getItem(V.CONFIG.storageKey);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.v === V.CONFIG.stateVersion) return Object.assign(V.defaultState(), s);
      }
    } catch (e) { /* няма достъп до localStorage — работим само в паметта */ }
    return V.defaultState();
  };
  V.save = () => { try { localStorage.setItem(V.CONFIG.storageKey, JSON.stringify(V.S)); } catch (e) { /* игнорираме */ } };
  V.freshU = () => ({ modal: null, sideOpen: false });
  V.S = V.load();
  V.U = V.freshU(); // временно състояние на интерфейса (не се пази)
  V.commit = (fn, opts = {}) => { fn(V.S); V.save(); if (!opts.silent) V.render(); };
  V.resetDemo = (to) => {
    try { localStorage.removeItem(V.CONFIG.storageKey); } catch (e) { /* */ }
    V.S = V.defaultState();
    V.U = V.freshU();
    if (V.onReset) V.onReset();
    V.go(to || '/');
  };
  V.nowStamp = () => {
    const sec = V.S.field && V.S.field.clock ? V.S.field.clock : 9 * 3600;
    return `${D.fmt(D.today())} ${T.f(Math.max(sec / 60, 7 * 60 + 20))}`;
  };
  V.audit = (what, ref, who) => {
    V.S.audit.unshift({ at: V.nowStamp(), who: who || V.roleLabel(), what, ref: ref || '' });
  };

  // ---------------------------------------------------------------- Маршрутизиране
  const routes = [];
  V.route = (pattern, view) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/\/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
    routes.push({ re, keys, view });
  };
  // Онлайн версията (публикувана като Artifact) задава window.V_HOSTED: хостът не пренася адреси „#/път“,
  // затова там маршрутът се пази в паметта, а връзките „#/…“ се прихващат.
  V.HOSTED = !!window.V_HOSTED;
  // Пълният адрес е „път?параметри“. Филтрите, избраният ред и табът са в параметрите, за да ги връщат „Назад“ и презареждането.
  let memFull = '/';
  let navStack = []; // посетените адреси по ред (и локално, и онлайн) — за „← Назад към …“ и за връщане на позицията на страницата
  const NAV_KEY = V.CONFIG.storageKey + '-nav';
  const SCROLL_KEY = V.CONFIG.storageKey + '-scroll';
  /** Запомня мястото на текущия екран (страница и вътрешни области за скрол), за да се върне след презареждане. */
  const rememberScroll = () => {
    try {
      const keep = {};
      document.querySelectorAll('[data-keep-scroll]').forEach((el) => (keep[el.dataset.keepScroll] = [el.scrollLeft, el.scrollTop]));
      sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ full: V.full(), y: window.scrollY, keep }));
    } catch (e) { /* само в паметта */ }
  };
  window.addEventListener('pagehide', rememberScroll);
  window.addEventListener('beforeunload', rememberScroll);
  try { navStack = JSON.parse(sessionStorage.getItem(NAV_KEY)) || []; } catch (e) { navStack = []; }
  const saveStack = () => { try { sessionStorage.setItem(NAV_KEY, JSON.stringify(navStack.slice(-30))); } catch (e) { /* само в паметта */ } };
  const scrollPos = {}; // пълен адрес → { y, keep }
  let pendingReplace = false;
  const splitFull = (full) => { const i = full.indexOf('?'); return i < 0 ? [full, ''] : [full.slice(0, i), full.slice(i + 1)]; };
  const dec = (x) => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch (e) { return x; } };
  V.full = () => (V.HOSTED ? memFull : location.hash.replace(/^#/, '') || '/');
  V.path = () => splitFull(V.full())[0];
  V.parseQuery = (qs) => { const o = {}; String(qs || '').split('&').forEach((p) => { if (!p) return; const i = p.indexOf('='); o[dec(i < 0 ? p : p.slice(0, i))] = i < 0 ? '' : dec(p.slice(i + 1)); }); return o; };
  V.query = () => V.parseQuery(splitFull(V.full())[1]);
  V.url = (path, query) => {
    const q = query || {};
    const qs = Object.keys(q).filter((k) => q[k] != null && q[k] !== '' && q[k] !== false).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(q[k])).join('&');
    return path + (qs ? '?' + qs : '');
  };
  V.href = (path, query) => '#' + V.url(path, query);
  V.go = (p, opts = {}) => {
    p = String(p).replace(/^#/, '');
    if (V.full() === p) { V.render(); return; }
    V.U.modal = null; V.U.sideOpen = false;
    if (opts.replace) pendingReplace = true;
    if (V.HOSTED) { memFull = p; V.render(); return; }
    if (opts.replace) { history.replaceState(null, '', '#' + p); V.render(); } else location.hash = '#' + p;
  };
  /** Променя параметрите на текущия адрес (филтър, таб, избран ред). По подразбиране замества записа в историята, за да не се трупат стъпки за „Назад“. */
  V.setQuery = (patch, opts = {}) => {
    const full = V.url(V.path(), Object.assign(V.query(), patch));
    if (full === V.full()) { V.render(); return; }
    const replace = opts.replace !== false;
    if (opts.top) V.U.scrollTop = true;
    if (replace) pendingReplace = true;
    if (V.HOSTED) { memFull = full; V.render(); return; }
    if (replace) { history.replaceState(null, '', '#' + full); V.render(); } else location.hash = '#' + full;
  };
  V.back = () => {
    if (V.HOSTED) { if (navStack.length > 1) { navStack.pop(); memFull = navStack[navStack.length - 1]; V.U.modal = null; V.render(); } else V.go('/'); return; }
    if (history.length > 1 && navStack.length > 1) history.back(); else V.go('/');
  };
  /** Предишните адреси (от най-скорошния назад), без текущия — за връзката „← Назад към …“. */
  V.navHistory = () => navStack.slice(0, -1).reverse();
  if (V.HOSTED) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#/"]');
      if (!a || a.hasAttribute('data-act')) return;
      e.preventDefault();
      V.go(a.getAttribute('href').slice(1));
    }, true);
  } else { try { history.scrollRestoration = 'manual'; } catch (e) { /* */ } }
  const redirects = [];
  /** Пренасочване: fn(params, query) връща новия пълен адрес (или null). Адресът се замества, без нова стъпка в историята. */
  V.redirect = (pattern, fn) => {
    const keys = [];
    redirects.push({ re: new RegExp('^' + pattern.replace(/\/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$'), keys, fn });
  };
  const applyRedirects = () => {
    for (let n = 0; n < 4; n++) {
      const path = V.path();
      let to = null;
      for (const r of redirects) { const m = path.match(r.re); if (m) { const params = {}; r.keys.forEach((k, i) => (params[k] = dec(m[i + 1]))); to = r.fn(params, V.query()); if (to) break; } }
      if (!to || to === V.full()) return;
      if (V.HOSTED) memFull = to; else history.replaceState(null, '', '#' + to);
    }
  };
  // Проследява адреса: връщане към вече посетен адрес скъсява списъка (и връща позицията), нов адрес се добавя.
  const track = (full) => {
    let restore = false;
    if (pendingReplace && navStack.length) navStack[navStack.length - 1] = full;
    else {
      let idx = -1;
      for (let i = navStack.length - 1; i >= Math.max(0, navStack.length - 15); i--) if (navStack[i] === full) { idx = i; break; }
      if (idx >= 0) { navStack.length = idx + 1; restore = true; } else navStack.push(full);
    }
    pendingReplace = false;
    saveStack();
    return restore;
  };
  V.views = V.views || {};
  let afterHooks = [];
  V.after = (fn) => afterHooks.push(fn);
  let lastPath = null, lastFull = null;

  V.render = () => {
    applyRedirects();
    const full = V.full();
    const path = V.path();
    let match = null;
    for (const r of routes) {
      const m = path.match(r.re);
      if (m) { const params = {}; r.keys.forEach((k, i) => (params[k] = dec(m[i + 1]))); match = { r, params }; break; }
    }
    const root = document.getElementById('app');
    const same = lastPath === path;
    const keep = {};
    document.querySelectorAll('[data-keep-scroll]').forEach((el) => (keep[el.dataset.keepScroll] = [el.scrollLeft, el.scrollTop]));
    const y = window.scrollY;
    let restore = null;
    if (lastFull == null) { // първо рисуване след зареждане: същият адрес като преди презареждането → същото място
      try { const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY)); if (saved && saved.full === full) restore = saved; } catch (e) { /* няма запазена позиция */ }
    }
    if (full !== lastFull) {
      if (lastFull != null) scrollPos[lastFull] = { y, keep };
      if (track(full)) restore = scrollPos[full] || restore;
    }
    afterHooks = [];
    let out;
    try { out = match ? match.r.view(match.params) : V.views.notFound(); } catch (err) { console.error(err); out = V.views.error ? V.views.error(err) : String(err); }
    let modal = '';
    try { modal = V.renderModal(); } catch (err) { console.error(err); }
    root.innerHTML = V.toHtml(out) + V.toHtml(modal) + V.toHtml(V.renderGuide ? V.renderGuide() : '');
    const put = (k, yy) => {
      document.querySelectorAll('[data-keep-scroll]').forEach((el) => { const v = k[el.dataset.keepScroll]; if (v) { el.scrollLeft = v[0]; el.scrollTop = v[1]; } });
      window.scrollTo(0, yy);
    };
    if (V.U.scrollTop) { V.U.scrollTop = false; put(keep, 0); }
    else if (restore) put(restore.keep, restore.y);
    else if (same) put(keep, y);
    else window.scrollTo(0, 0);
    lastPath = path;
    lastFull = full;
    document.body.dataset.app = path.split('/')[1] || 'home';
    afterHooks.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    if (V.onRendered) V.onRendered(path);
  };

  // ---------------------------------------------------------------- Събития (делегиране)
  V.actions = {};
  V.inputs = {};
  V.changes = {};
  V.act = (name, fn) => { V.actions[name] = fn; };
  V.onInput = (name, fn) => { V.inputs[name] = fn; };
  V.onChange = (name, fn) => { V.changes[name] = fn; };
  document.addEventListener('click', (e) => {
    if (e.target.classList && e.target.classList.contains('modal-back')) { V.closeModal(); return; }
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
    const fn = V.actions[t.dataset.act];
    if (!fn) { console.warn('Липсва действие:', t.dataset.act); return; }
    e.preventDefault();
    fn(t.dataset, t, e);
  });
  document.addEventListener('input', (e) => { const t = e.target.closest('[data-input]'); if (t && V.inputs[t.dataset.input]) V.inputs[t.dataset.input](t, e); });
  document.addEventListener('change', (e) => { const t = e.target.closest('[data-change]'); if (t && V.changes[t.dataset.change]) V.changes[t.dataset.change](t, e); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && V.U.modal) { V.closeModal(); return; }
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (['g', 'G', 'г', 'Г'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && V.toggleGuide) V.toggleGuide();
  });
  window.addEventListener('hashchange', () => { V.U.modal = null; V.U.sideOpen = false; V.render(); });
  window.addEventListener('storage', (e) => { if (e.key === V.CONFIG.storageKey) { V.S = V.load(); V.render(); } });

  // ---------------------------------------------------------------- Модални прозорци
  V.modals = {};
  V.openModal = (type, props = {}) => { V.U.modal = { type, props }; V.render(); };
  V.closeModal = () => { if (!V.U.modal) return; V.U.modal = null; V.render(); };
  V.renderModal = () => {
    const m = V.U.modal;
    if (!m || !V.modals[m.type]) return '';
    const spec = V.modals[m.type](m.props || {});
    return html`<div class="modal-back">
      <div class="modal ${spec.size || ''} ${spec.kind || ''}" role="dialog" aria-modal="true" aria-label="${spec.title}">
        <div class="modal-h">${spec.icon ? html`<span class="modal-ic">${ic(spec.icon)}</span>` : ''}<h3>${spec.title}</h3>
          <button class="icon-btn" data-act="modal-close" aria-label="Затвори">${ic('x')}</button></div>
        <div class="modal-b">${spec.body}</div>
        ${spec.footer ? html`<div class="modal-f">${spec.footer}</div>` : ''}
      </div></div>`;
  };
  V.act('modal-close', () => V.closeModal());

  // ---------------------------------------------------------------- Известия (toast)
  V.toast = (msg, opts = {}) => {
    const wrap = document.getElementById('toasts');
    if (!wrap) return;
    const el = document.createElement('div');
    const kind = opts.kind || 'ok';
    el.className = 'toast ' + kind;
    const icon = kind === 'warn' ? 'alert' : kind === 'info' ? 'info' : kind === 'time' ? 'clock' : 'check';
    el.innerHTML = V.toHtml(html`<div class="toast-ic">${ic(icon)}</div><div><div class="toast-t">${msg}</div>${opts.sub ? html`<div class="toast-s">${opts.sub}</div>` : ''}</div>`);
    wrap.appendChild(el);
    const ms = opts.ms || 5200;
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => el.remove(), ms + 450);
  };

  // ---------------------------------------------------------------- Малки UI елементи
  V.chip = (text, kind, icon) => html`<span class="chip ${kind ? 'chip-' + kind : ''}">${icon ? ic(icon) : ''}${text}</span>`;
  V.PHASES = {
    '1Б': 'Етап 1Б — отдел „Витрини“ в новата система (ориентировъчно месец 8–11)',
    '2': 'Етап 2 — разширение: клиентски портал, оспорвания, индексации (ориентировъчно месец 11–14)',
  };
  V.phase = (p) => html`<span class="chip chip-phase" title="${V.PHASES[p] || ''}">Етап ${p}</span>`;
  const AV_COLORS = ['#0b6e8a', '#6d28d9', '#b45309', '#15803d', '#be185d', '#1d5fbf', '#0f766e', '#7c2d12'];
  V.initials = (name) => name.replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  V.avatar = (name, cls) => {
    let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return html`<span class="avatar ${cls || ''}" style="background:${AV_COLORS[h % AV_COLORS.length]}">${V.initials(name)}</span>`;
  };
  V.kv = (pairs) => html`<dl class="kv">${pairs.filter(Boolean).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
  V.empty = (msg, icon) => html`<div class="empty">${ic(icon || 'info')}<div>${msg}</div></div>`;
  V.bar = (ratio, opts = {}) => {
    const p = Math.max(0, Math.min(ratio, 1.3));
    const kind = ratio > 1 ? 'danger' : ratio > 0.88 ? 'warn' : 'ok';
    return html`<span class="bar ${opts.cls || ''}" title="${opts.title || ''}"><span class="bar-fill ${kind}" style="width:${Math.min(p, 1) * 100}%"></span>${ratio > 1 ? html`<span class="bar-over" style="width:${Math.min((p - 1) * 100, 30)}%"></span>` : ''}</span>`;
  };
  // Знак на платформата: „36“ + нула-орбита (шрифт Outfit). Версията за клиента е „<марка> 36◯“, напр. „Lux 360“.
  const RING = '<svg class="bm-ring" viewBox="0 0 40 40" aria-hidden="true"><path d="M35.51 14.36A16.5 16.5 0 1 1 20 3.5" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="29.46" cy="6.48" r="2.2" fill="currentColor"/></svg>';
  V.platformMark = (cls) => V.raw(`<span class="bm${cls ? ' ' + cls : ''}" role="img" aria-label="${V.esc(V.CONFIG.platform)}"><span class="bm-num">${V.esc(V.CONFIG.platform.replace(/0$/, ''))}${RING}</span></span>`);
  V.brandMark = (cls) => V.raw(`<span class="bm${cls ? ' ' + cls : ''}" role="img" aria-label="${V.esc(V.CONFIG.product)}" style="--bm-client:${V.esc(V.CONFIG.tenant.color)}"><span class="bm-client">${V.esc(V.CONFIG.tenant.brand)}</span><span class="bm-num">${V.esc(V.CONFIG.platform.replace(/0$/, ''))}${RING}</span></span>`);
  // Пълното лого на клиента (от luxct.com) — в заглавките и в документите, които той издава
  V.brandLogo = (cls) => V.raw(`<img class="brand-logo${cls ? ' ' + cls : ''}" src="assets/brand/lux-logo.png" alt="LUX Cleaning Team">`);
  // Заглавка: логото на клиента | 36◯. Ако клиентът няма лого — „<марка> 36◯“.
  V.brandLockup = (cls) => V.raw(`<span class="lockup${cls ? ' ' + cls : ''}">${V.CONFIG.tenant.logo ? `${V.brandLogo()}<span class="lockup-sep" aria-hidden="true"></span>${V.platformMark()}` : V.brandMark()}</span>`);
  // В документите стои знакът на фирмата-изпълнител (в реалната система — нейното лого)
  V.tenantMark = () => V.html`<span class="tenant-mark" aria-hidden="true">${V.initials(V.CONFIG.tenant.short)}</span>`;

  // Сваляне на файл, генериран в браузъра (CSV/XML за експорт към счетоводството).
  // В онлайн версията хостът блокира свалянето, затова показваме началото на файла.
  V.download = (filename, text, mime) => {
    if (V.HOSTED) { V.U.lastFile = text.replace(/^﻿/, ''); V.openModal('file-preview', { filename }); return; }
    try {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { V.toast('Браузърът не позволи свалянето на файла', { kind: 'warn' }); }
  };

  V.modals['file-preview'] = ({ filename }) => ({
    title: filename, icon: 'file', size: 'modal-lg',
    body: html`<p class="muted small">В онлайн версията браузърът не позволява сваляне на файлове. Това е началото на файла, който локалната версия сваля:</p><pre class="file-pre">${(V.U.lastFile || '').split(/\r?\n/).slice(0, 25).join('\n')}</pre>`,
    footer: html`<button class="btn" data-act="modal-close">Затвори</button><button class="btn btn-primary" data-act="copy-file">${ic('file')} Копирай целия файл</button>`,
  });
  V.act('copy-file', () => {
    const t = V.U.lastFile || '';
    try {
      navigator.clipboard.writeText(t).then(() => V.toast('Файлът е копиран'), () => V.toast('Копирането не е разрешено. Маркирайте текста ръчно.', { kind: 'warn' }));
    } catch (e) { V.toast('Копирането не е разрешено. Маркирайте текста ръчно.', { kind: 'warn' }); }
  });

  V.isNarrow = () => window.matchMedia('(max-width: 560px)').matches;
})();
