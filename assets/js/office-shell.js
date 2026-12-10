/* Lux 360 — прототип. Офис: обвивка (навигация по етапи на работата, „Картотека“, отдел, търсене, „Нужно е внимание“),
   роли (демо превключвател — не е реален контрол на достъпа), общи помощни елементи, екран „Днес“ и резултати от търсенето. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic;
  const DATA = () => V.DATA;

  // ---------------------------------------------------------------- Роли (демо превключвател) и цени
  V.ROLES = { manager: 'Ръководител „Витрини“', dispatcher: 'Диспечер', accountant: 'Счетоводител', owner: 'Управител' };
  V.roleLabel = () => V.ROLES[V.S.role] || V.ROLES.manager;
  V.canSeePrices = () => V.S.role !== 'dispatcher';
  V.price = (x, dec) => (V.canSeePrices() ? V.money(x, dec) : html`<span class="masked" title="Цените са скрити за ролята „Диспечер“">• • •</span>`);
  const ALL = ['manager', 'dispatcher', 'accountant', 'owner'];
  // Какво показва менюто за всяка роля: V.NAV и V.NAV_ROLE (domain.js)
  const NAV_ROLE = V.NAV_ROLE;
  // Страници извън менюто, които ролята може да отвори по връзка (опашката, страницата на посещение, търсенето)
  const EXTRA_VIEW = { today: ALL, visits: ALL, search: ALL };
  V.canView = (section) => (NAV_ROLE[V.S.role] || []).includes(section) || (EXTRA_VIEW[section] || []).includes(V.S.role);
  // Кой може да променя (решения, записи). Управителят само преглежда.
  const EDIT_ROLE = { contracts: ['manager'], plan: ['manager', 'dispatcher'], sites: ['manager', 'dispatcher'], review: ['manager', 'dispatcher'], billing: ['manager', 'accountant'], settings: ['manager'] };
  V.canEdit = (area) => (EDIT_ROLE[area] || []).includes(V.S.role);
  V.roNote = (what) => html`<span class="ro-note">${ic('lock')} ${what || 'Само преглед'} за ролята „${V.roleLabel()}“ (демо роля)</span>`;
  /** Проверка в действията: връща true и показва съобщение, ако ролята не може да променя. */
  V.denied = (area) => { if (V.canEdit(area)) return false; V.toast(`Ролята „${V.roleLabel()}“ само преглежда тук`, { kind: 'info', sub: 'Превключвателят на роли е демо — не е реален контрол на достъпа.' }); return true; };
  V.act('landing', (d) => {
    V.commit((S) => { S.landing = V.LANDINGS[d.v] ? d.v : null; });
    V.toast(`Начален екран: ${d.v === 'today' ? 'Днес' : 'График'}`, { kind: 'info', sub: 'Важи за този браузър при следващото отваряне на офиса.' });
  });
  V.onChange('role', (el) => {
    V.commit((S) => { S.role = el.value; S.dept = el.value === 'owner' ? 'all' : 'win'; }, { silent: true });
    V.toast(`Демо роля: ${V.roleLabel()}`, { kind: 'info', sub: el.value === 'dispatcher' ? 'Цените и сумите са скрити за тази роля.' : el.value === 'owner' ? 'Изглед „Всички отдели“ · само преглед.' : '' });
    V.go(V.landingFor(el.value));
  });

  // ---------------------------------------------------------------- Отдел
  V.DEPTS = { win: 'Витрини', deep: 'Основно почистване', daily: 'Ежедневно почистване', all: 'Всички отдели' };
  V.deptNow = () => (V.S.dept && V.DEPTS[V.S.dept] ? V.S.dept : 'win');
  V.onChange('dept', (el) => { V.commit((S) => { S.dept = el.value; }); });
  V.act('dept-win', () => V.commit((S) => { S.dept = S.role === 'owner' ? 'all' : 'win'; }));

  // ---------------------------------------------------------------- Форми (общо за диалозите)
  V.U.form = {};
  V.formRules = {};
  V.formSync = () => document.querySelectorAll('[data-enable-if]').forEach((b) => { const fn = V.formRules[b.dataset.enableIf]; b.disabled = !(fn && fn(V.U.form)); });
  V.onInput('form', (el) => { V.U.form[el.name] = el.type === 'checkbox' ? el.checked : el.value; V.formSync(); });
  V.onChange('form', (el) => { V.U.form[el.name] = el.type === 'checkbox' ? el.checked : el.value; if (el.dataset.rerender != null) V.render(); else V.formSync(); });
  const prevRendered = V.onRendered;
  V.onRendered = (p) => { V.formSync(); if (prevRendered) prevRendered(p); };
  V.act('toast', (d) => V.toast(d.msg, { kind: d.kind || 'info' }));

  // Параметри в адреса: бутон (data-q='{"tab":"x"}') и поле за избор (name = параметър)
  V.act('q', (d) => V.setQuery(JSON.parse(d.q), { top: d.top != null, replace: d.push == null }));
  V.onChange('q', (el) => V.setQuery({ [el.name]: el.value }));
  V.qbtn = (patch) => JSON.stringify(patch);
  /** Табове, чийто избор е в адреса. items: [[стойност, етикет, брой?]] */
  V.qtabs = (key, cur, items, extra) => html`<div class="tabs" role="tablist">${items.map(([k, l, n]) => html`<button class="tab ${cur === k ? 'active' : ''}" role="tab" aria-selected="${cur === k ? 'true' : 'false'}" data-act="q" data-q="${V.qbtn(Object.assign({ [key]: k }, extra || {}))}">${l}${n != null ? html` <span class="count">${n}</span>` : ''}</button>`)}</div>`;
  /** Табове-връзки (отделни страници в един етап). items: [[адрес, етикет, активен, брой?]] */
  V.linkTabs = (items) => html`<div class="tabs">${items.map(([href, l, on, n]) => html`<a class="tab ${on ? 'active' : ''}" href="${href}">${l}${n ? html` <span class="count">${n}</span>` : ''}</a>`)}</div>`;

  // Редове на таблица, които водят към страница
  document.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-href]');
    if (tr && !e.target.closest('a,button,input,select,label')) V.go(tr.dataset.href.replace(/^#/, ''));
  });

  // ---------------------------------------------------------------- Връзки към страниците на записите
  const lk = (section, path, label, query) => (V.canView(section) ? html`<a href="${V.href(path, query)}">${label}</a>` : html`<span>${label}</span>`);
  V.lk = {
    site: (code, label) => lk('sites', '/office/sites/' + code, label || code),
    siteName: (site) => lk('sites', '/office/sites/' + site.code, V.siteName(site)),
    client: (id, label) => lk('clients', '/office/clients/' + id, label || V.client(id).name),
    entity: (id, label) => lk('clients', '/office/entities/' + id, label || V.entity(id).name),
    contract: (id, label) => lk('contracts', '/office/contracts/' + id, label || 'Договор ' + V.contract(id).no),
    person: (id, label) => lk('people', '/office/people/' + id, label || V.emp(id).name),
    visit: (id, label) => lk('visits', '/office/visits/' + id, label || 'Посещение'),
    statement: (entityId, label) => lk('billing', '/office/billing/' + entityId, label || 'Справка за ноември 2026'),
    team: (ids) => (ids.length ? ids.map((e, i) => html`${i ? ', ' : ''}${V.lk.person(e, V.emp(e).short)}`) : html`<span class="danger-text">без изпълнител</span>`),
  };
  V.kindChip = (it) => V.chip(V.ATTENTION_TYPES[it.type] || it.type, it.kind === 'review' ? 'review' : it.kind);

  // ---------------------------------------------------------------- „← Назад към …“ (връща към опашката или списъка със същите филтри и избор)
  const REVIEW_TABS = { queue: 'За преглед', disputed: 'Оспорени', protocols: 'Протоколи' };
  const ORIGINS = [
    [/^\/office\/today$/, () => 'Днес'],
    [/^\/office\/contracts$/, () => 'Договори'],
    [/^\/office\/contracts\/([^/]+)$/, (m) => { const c = V.contract(m[1]); return c ? 'Договор ' + c.no : null; }],
    [/^\/office\/plan\/board$/, () => 'График › Дневен'],
    [/^\/office\/plan\/week$/, () => 'График › Седмичен'],
    [/^\/office\/plan\/absences$/, () => 'График › Отсъствия'],
    [/^\/office\/review$/, (m, q) => 'Проверка › ' + (REVIEW_TABS[q.tab] || REVIEW_TABS.queue)],
    [/^\/office\/billing$/, () => 'Фактуриране'],
    [/^\/office\/reports$/, () => 'Справки'],
    [/^\/office\/billing\/([^/]+)$/, (m) => { const e = V.entity(m[1]); return e ? 'Справка: ' + e.name : null; }],
    [/^\/office\/clients$/, () => 'Клиенти'],
    [/^\/office\/clients\/([^/]+)$/, (m) => { const c = V.client(m[1]); return c ? c.name : null; }],
    [/^\/office\/entities\/([^/]+)$/, (m) => { const e = V.entity(m[1]); return e ? e.name : null; }],
    [/^\/office\/sites$/, () => 'Обекти'],
    [/^\/office\/sites\/([^/]+)$/, (m) => (V.site(m[1]) ? 'Обект ' + m[1] : null)],
    [/^\/office\/people$/, () => 'Екип'],
    [/^\/office\/people\/([^/]+)$/, (m) => { const e = V.emp(m[1]); return e ? e.name : null; }],
    [/^\/office\/visits\/([^/]+)$/, (m) => { const v = V.visit(m[1]); return v ? `Посещение ${v.code} · ${D.fmtShort(v.date)}` : null; }],
    [/^\/office\/search$/, () => 'Търсене'],
    [/^\/office\/fleet$/, () => 'Автопарк › Карта'],
    [/^\/office\/fleet\/vehicles$/, () => 'Автопарк › Автомобили'],
    [/^\/office\/fleet\/vehicles\/([^/]+)$/, (m) => { const v = V.vehicle && V.vehicle(m[1]); return v ? v.name : null; }],
  ];
  const splitUrl = (full) => { const i = full.indexOf('?'); return i < 0 ? [full, {}] : [full.slice(0, i), V.parseQuery(full.slice(i + 1))]; };
  const routeKind = (path) => path.replace(/^(\/office\/(?:contracts|billing|clients|entities|sites|people|visits))\/.+$/, '$1/:id');
  V.backTarget = () => {
    const cur = routeKind(V.path());
    const hist = V.navHistory().slice(0, 8);
    for (const full of hist) {
      const [path, q] = splitUrl(full);
      if (path === V.path() || routeKind(path) === cur) continue; // същата страница или съседен запис от същия вид
      for (const [re, fn] of ORIGINS) { const m = path.match(re); if (m) { const label = fn(m, q); return label ? { href: '#' + full, label } : null; } }
      return null;
    }
    return null;
  };
  V.backLink = () => { const t = V.backTarget(); return t ? html`<a class="back-link" href="${t.href}">${ic('arrowL')} Назад към „${t.label}“</a>` : ''; };

  // ---------------------------------------------------------------- Обвивка на офиса
  const SECTION_LABEL = { fleet: 'Автопарк', today: 'Днес', contracts: 'Договори', plan: 'График', review: 'Проверка', billing: 'Фактуриране', reports: 'Справки', clients: 'Клиенти', sites: 'Обекти', people: 'Екип', catalog: 'Каталог', settings: 'Настройки', visits: 'Посещение', search: 'Търсене' };

  const notAvailable = (section) => html`<section class="card state-card"><div class="card-b">
      <h1>${ic('lock')} „${SECTION_LABEL[section] || 'Тази страница'}“ не е достъпна за ролята „${V.roleLabel()}“</h1>
      <p>В прототипа ролите се сменят от полето „Демо: роля“ горе вдясно. Това е демо превключвател, а не реален контрол на достъпа.</p>
      <p><a class="btn btn-primary" href="${V.href(V.landingFor(V.S.role))}">Към началния екран за тази роля</a></p></div></section>`;
  const deptUnavailable = () => html`<section class="card state-card"><div class="card-b">
      <h1>${ic('info')} Отдел „${V.DEPTS[V.deptNow()]}“ не е в първата версия</h1>
      <p>Първата версия обхваща отдел „Витрини“. Този отдел е предвиден за по-късен етап: тук няма данни и работни процеси. Менюто и екраните остават същите — сменя се само обхватът.</p>
      <p><button class="btn btn-primary" data-act="dept-win">Върни се към отдел „Витрини“</button></p></div></section>`;

  V.officeShell = (section, body) => {
    const role = V.S.role;
    const dept = V.deptNow();
    const counts = V.stageCounts(role);
    const nav = NAV_ROLE[role] || NAV_ROLE.manager;
    const roleOpts = Object.entries(V.ROLES).map(([k, l]) => html`<option value="${k}" ${role === k ? 'selected' : ''}>${l}</option>`);
    const deptKeys = role === 'owner' ? ['all', 'win', 'deep', 'daily'] : ['win', 'deep', 'daily'];
    const later = dept === 'deep' || dept === 'daily';
    let content;
    if (later) content = deptUnavailable();
    else if (!V.canView(section)) content = notAvailable(section);
    else content = typeof body === 'function' ? body() : body;
    const item = (n, withCount) => html`<a class="nav-item ${n[4] === 'sub' ? 'nav-sub' : ''} ${section === n[0] ? 'active' : ''}" href="${V.href(n[1])}" ${section === n[0] ? V.raw('aria-current="page"') : ''}>${ic(n[2])}<span>${n[3]}</span>${withCount && counts[n[0]] && !later ? html`<b class="nav-count" title="Отворени въпроси">${counts[n[0]]}</b>` : ''}</a>`;
    const mine = V.navFor(role);
    const stages = mine.filter((n) => n[4] === 'main' || n[4] === 'sub');
    const dir = mine.filter((n) => n[4] === 'dir');
    const landing = V.landingFor(role) === V.LANDINGS.today ? 'today' : 'plan';
    const q = V.path() === '/office/search' ? V.query().q || '' : V.U.gq || '';
    return html`<div class="o-shell ${V.U.sideOpen ? 'side-open' : ''}">
      <header class="o-top">
        <button class="icon-btn only-narrow" data-act="side-toggle" aria-label="Меню">${ic('menu')}</button>
        <a class="brand" href="#/office" title="${V.CONFIG.product}">${V.brandLockup('lockup-top')}</a>
        <label class="dept-select"><select data-change="dept" aria-label="Отдел">${deptKeys.map((k) => html`<option value="${k}" ${dept === k ? 'selected' : ''}>Отдел: ${V.DEPTS[k]}${k === 'deep' || k === 'daily' ? ' (по-късен етап)' : ''}</option>`)}</select></label>
        <div class="gsearch" role="search">
          <label class="search">${ic('search')}<input type="search" data-input="gsearch" data-gsearch value="${q}" placeholder="Търсене" aria-label="Търсене" autocomplete="off"></label>
          <div class="gsearch-dd" id="gsearch-dd" hidden></div>
        </div>
        <span class="top-spacer"></span>
        <a class="btn attn-btn ${section === 'today' ? 'on' : ''}" href="#/office/today">${ic('alert')}<span class="attn-btn-l">Нужно е внимание</span><span class="attn-btn-s" aria-hidden="true">Внимание</span>${!later ? html`<span class="${counts.today ? 'badge-in' : 'count'}">${counts.today}</span>` : ''}</a>
        <a class="top-link top-apps" href="#/field">${ic('phone')}<span>Приложение на служителя</span></a>
        <a class="top-link top-apps" href="#/portal">${ic('globe')}<span>Портал</span></a>
        <label class="role-select" title="Демо превключвател — не е реален контрол на достъпа"><span class="role-lbl">Демо: роля</span><select data-change="role" aria-label="Демо: роля">${roleOpts}</select></label>
      </header>
      <nav class="o-side" aria-label="Навигация">
        ${stages.map((n) => item(n, true))}
        ${dir.length ? html`<div class="nav-group">Картотека</div>${dir.map((n) => item(n, false))}` : ''}
        ${nav.includes('settings') ? html`<div class="nav-sep"></div>${item(['settings', '/office/settings/proof', 'settings', 'Настройки'], false)}` : ''}
        <div class="nav-foot">
          ${V.canChooseLanding(role) ? html`<div class="nav-landing" role="group" aria-label="Начален екран"><span class="role-lbl">Начален екран</span><div class="landing-seg">${[['plan', 'График'], ['today', 'Днес']].map(([k, l]) => html`<button class="${landing === k ? 'on' : ''}" data-act="landing" data-v="${k}" aria-pressed="${landing === k ? 'true' : 'false'}">${l}</button>`)}</div></div>` : ''}
          <label class="nav-role"><span class="role-lbl">Демо: роля</span><select data-change="role" aria-label="Демо: роля">${roleOpts}</select></label>
          <a class="nav-item nav-apps" href="#/field">${ic('phone')}<span>Приложение на служителя</span></a>
          <a class="nav-item nav-apps" href="#/portal">${ic('globe')}<span>Портал</span></a>
          <p class="nav-note">Менюто зависи от ролята. Ролите се сменят от „Демо: роля“ — това е демо превключвател, не реален контрол на достъпа.</p>
        </div>
      </nav>
      <div class="side-scrim" data-act="side-toggle"></div>
      <main class="o-main" data-section="${section}">${role === 'owner' && !later && V.canView(section) ? html`<div class="ro-bar">${ic('eye')} Управител · ${dept === 'all' ? 'изглед „Всички отдели“' : 'отдел „' + V.DEPTS[dept] + '“'} · само преглед, без промени (демо роля)</div>` : ''}${content}
        <footer class="o-foot">Прототип · клиентите, обектите, служителите и сумите са измислени · демо дата: ${D.long(D.today())}</footer>
      </main>
    </div>`;
  };
  V.act('side-toggle', () => { V.U.sideOpen = !V.U.sideOpen; V.render(); });
  /** Заглавие на страница. opts: crumbs, chips, sub, actions, back (показва „← Назад към …“), area (ако ролята не може да променя → „Само преглед“). */
  V.pageHead = (title, opts = {}) => html`<div class="page-h">
    <div class="page-h-main">${opts.back ? V.backLink() : ''}${opts.crumbs ? html`<div class="crumbs">${opts.crumbs.map((c, i) => html`${i ? html`<span class="sep">›</span>` : ''}${c[1] ? html`<a href="${c[1]}">${c[0]}</a>` : html`<span>${c[0]}</span>`}`)}</div>` : ''}
      <h1>${title} ${opts.chips || ''}${opts.area && !V.canEdit(opts.area) ? html` ${V.chip('Само преглед', 'muted', 'lock')}` : ''}</h1>${opts.sub ? html`<div class="page-sub">${opts.sub}</div>` : ''}</div>
    ${opts.actions ? html`<div class="page-actions">${opts.actions}</div>` : ''}
  </div>`;

  // ---------------------------------------------------------------- Общо търсене (поле в горната лента)
  const SEARCH_GROUPS = [['sites', 'Обекти', 'sites'], ['clients', 'Клиенти', 'clients'], ['entities', 'Клиенти · фирми', 'clients'], ['contracts', 'Договори', 'contracts'], ['people', 'Служители', 'people'], ['visits', 'Посещения', 'visits']];
  V.searchFor = (q, limit) => {
    const r = V.searchAll(q, { limit });
    return SEARCH_GROUPS.filter(([k, , sec]) => V.canView(sec) && r[k].length).map(([k, label]) => ({ key: k, label, items: r[k] }));
  };
  const renderDropdown = () => {
    const dd = document.getElementById('gsearch-dd');
    if (!dd) return;
    const q = (V.U.gq || '').trim();
    if (q.length < 2 || V.U.gqClosed) { dd.hidden = true; dd.innerHTML = ''; return; }
    const groups = V.searchFor(q, 3);
    dd.hidden = false;
    dd.innerHTML = V.toHtml(html`${groups.length ? groups.map((g) => html`<div class="gs-g">${g.label}</div>${g.items.map((x) => html`<a class="gs-i" href="${x.href}"><b>${x.label}</b><span>${x.sub}</span></a>`)}`) : html`<div class="gs-none">Няма резултати за „${q}“.</div>`}
      <a class="gs-all" href="${V.href('/office/search', { q })}">${ic('search')} Всички резултати за „${q}“ <span class="muted">(Enter)</span></a>`);
  };
  V.onInput('gsearch', (el) => { V.U.gq = el.value; V.U.gqClosed = false; renderDropdown(); });
  document.addEventListener('keydown', (e) => {
    if (!e.target || !e.target.matches || !e.target.matches('[data-gsearch]')) return;
    if (e.key === 'Enter') { const q = e.target.value.trim(); if (q.length >= 2) { V.U.gq = ''; V.go(V.url('/office/search', { q })); } }
    if (e.key === 'Escape') { V.U.gqClosed = true; renderDropdown(); }
  });
  document.addEventListener('focusin', (e) => { if (e.target && e.target.matches && e.target.matches('[data-gsearch]')) { V.U.gq = e.target.value; V.U.gqClosed = false; renderDropdown(); } });
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.gsearch')) { if (e.target.closest('a')) V.U.gq = ''; return; }
    if (!V.U.gqClosed) { V.U.gqClosed = true; renderDropdown(); }
  });

  V.views.search = () => V.officeShell('search', () => {
    const q = (V.query().q || '').trim();
    const groups = q.length >= 2 ? V.searchFor(q, 12) : [];
    const total = groups.reduce((s, g) => s + g.items.length, 0);
    return html`${V.pageHead('Търсене', { sub: q ? `Резултати за „${q}“ · ${total}` : 'Въведете поне два знака в полето „Търсене“ горе.' })}
      ${q.length >= 2 && !groups.length ? html`<section class="card"><div class="card-b">${V.empty(html`Няма резултати за „${q}“. Опитайте с код на обект, част от адрес, име на клиент или служител.`)}</div></section>` : ''}
      ${groups.map((g) => html`<section class="card"><div class="card-h"><h2>${g.label}</h2><span class="muted small">${g.items.length}${g.items.length === 12 ? '+' : ''}</span></div>
        <div class="res-list">${g.items.map((x) => html`<a class="res" href="${x.href}"><b>${x.label}</b><span>${x.sub}</span>${ic('chevR')}</a>`)}</div></section>`)}
      <p class="muted small">Търси се по код на обект, адрес, клиент или фирма, ЕИК, номер на договор, служител, номер на протокол или оплакване, както и по „обект + дата“ (напр. „S-001233 27.11“).</p>`;
  });

  // ---------------------------------------------------------------- Днес: общата опашка „Нужно е внимание“ (списък + детайл)
  const whyList = (v) => { const p = V.protocolOf(v); return p ? p.reasons.filter((r) => !r.ok).map((r) => r.t) : []; };
  function attnDetail(it) {
    const r = it.refs || {};
    const v = r.visitId ? V.visit(r.visitId) : null;
    const rows = [];
    if (r.contractId) rows.push(['Договор', V.lk.contract(r.contractId)]);
    if (r.clientId) rows.push(['Клиент', V.lk.client(r.clientId)]);
    if (r.entityId) rows.push(['Фирма', V.lk.entity(r.entityId)]);
    if (r.code) rows.push(['Обект', V.lk.site(r.code, html`<span class="mono">${r.code}</span> · ${V.siteName(V.site(r.code))}`)]);
    if (v) rows.push(['Посещение', V.lk.visit(v.id, `${D.fmt(v.date)} · ${T.f(v.start)} · ${V.variantName(v.variant)}`)]);
    if (r.empId) rows.push(['Служител', V.lk.person(r.empId)]);
    let extra = '';
    if (it.type === 'contract') {
      const c = V.contract(r.contractId);
      const st = V.contractStatus(c);
      const sites = V.contractSites(c);
      const regions = new Set(sites.map((s) => s.regionId)).size;
      const up = V.contractVisits(c.id, { days: 60 });
      rows.push(['Срок', c.end ? `${D.fmt(c.start)} – ${D.fmt(c.end)}` : 'безсрочен']);
      rows.push(['Обхват', html`${V.pl(sites.length, 'обект', 'обекта')} в ${V.pl(regions, 'регион', 'региона')} · ${V.num(up.total)} посещения в следващите 60 дни · ${V.price(V.contractMonthly(c), 0)} на месец`]);
      extra = html`<div class="callout ${st.code === 'grace_expired' ? 'warn' : 'info'} small">${ic('info')}<div><b>Ако няма решение:</b> ${st.code === 'expiring' ? `след ${D.fmt(c.end)} договорът минава в гратисен период от ${c.grace || 30} дни — посещенията продължават, маркирани. След него въпросът се ескалира до управителя.` : st.code === 'grace' ? `гратисният период свършва на ${D.fmt(st.graceEnd)}; после въпросът се ескалира до управителя.` : 'въпросът е ескалиран до управителя и се напомня всеки ден.'} Посещенията никога не спират сами.</div></div>`;
    } else if (it.type === 'absence') {
      const byDay = {};
      (r.visitIds || []).forEach((id) => { const x = V.visit(id); (byDay[x.date] = byDay[x.date] || []).push(x); });
      extra = html`<div class="mini-list">${Object.entries(byDay).map(([d, list]) => html`<div><b>${D.fmt(d)}</b> · ${V.pl(list.length, 'посещение', 'посещения')}${list.some((x) => x.assignees.length > 1) ? html` · ${V.chip('има съвместно', 'violet', 'users')}` : ''}</div>`)}</div>`;
    } else if (it.type === 'unassigned' && v) {
      rows.push(['Време', `${T.f(v.start)}–${T.f(v.start + v.dur)} (${v.dur} мин)`]);
    } else if (it.type === 'review' && v) {
      extra = html`<ul class="plain">${whyList(v).map((t) => html`<li>${ic('alert', 'warn-text')} ${t}</li>`)}</ul>`;
    } else if (it.type === 'dispute' && v) {
      const d = V.disputeOf(v.id);
      rows.push(['Оплакване', `${d.no} · ${d.reason}`]);
      rows.push(['Източник', d.source === 'office' ? V.DISPUTE_SOURCE.office : V.DISPUTE_SOURCE.portal]);
      if (d.caller) rows.push(['Обадил се', d.caller]);
      rows.push(['Срок за отговор', d.due]);
      if (d.comment) extra = html`<blockquote class="quote">${d.comment}</blockquote>`;
    }
    const mainHref = it.type === 'contract' || it.type === 'billing' ? it.recordHref : it.stageHref;
    const mainLabel = { contract: 'Отвори договора', absence: 'Преразпредели в График', unassigned: 'Назначи в График', review: 'Прегледай в Проверка', dispute: 'Реши в Проверка', billing: 'Отвори справката' }[it.type] || it.cta;
    return html`<div class="detail-h"><div class="row-chips">${V.kindChip(it)}${V.deptNow() === 'all' ? V.chip('Отдел „Витрини“', 'muted') : ''}<span class="muted small">от ${D.fmt(it.since)}</span></div><h2>${it.title}</h2><p class="muted">${it.sub}</p></div>
      ${V.kv(rows)}${extra}
      <div class="detail-a"><a class="btn btn-primary" href="${mainHref}">${mainLabel} ${ic('arrowR')}</a>${it.recordHref && it.recordHref !== mainHref ? html`<a class="btn" href="${it.recordHref}">${it.type === 'absence' ? 'Виж графика' : 'Отвори посещението'}</a>` : ''}</div>`;
  }
  /** Обща разделена опашка: списък вляво, детайл вдясно; на тесен екран — списък → страница с „Назад“ и „Следващ“. */
  V.splitView = ({ items, sel, row, detail, empty, listLabel }) => {
    const idx = items.findIndex((x) => x.id === sel);
    const cur = idx >= 0 ? items[idx] : items[0] || null;
    const ci = cur ? items.indexOf(cur) : -1;
    const step = (i) => (items[i] ? V.qbtn({ sel: items[i].id }) : '');
    return html`<div class="split ${idx >= 0 ? 'has-sel' : ''}">
      <div class="split-list" data-keep-scroll="split-list" aria-label="${listLabel || 'Списък'}">${items.length ? items.map((x) => html`<button class="split-row ${cur && x.id === cur.id ? 'on' : ''}" data-act="q" data-top data-q="${V.qbtn({ sel: x.id })}">${row(x)}</button>`) : html`<div class="card-b">${empty}</div>`}</div>
      <div class="split-detail">${cur ? html`<div class="split-nav"><button class="btn btn-sm" data-act="q" data-q="${V.qbtn({ sel: '' })}">${ic('arrowL')} Назад към списъка</button><span class="muted small">${ci + 1} от ${items.length}</span><span class="top-spacer"></span><button class="btn btn-sm" data-act="q" data-top data-q="${step(ci - 1)}" ${ci > 0 ? '' : 'disabled'}>${ic('chevL')} Предишен</button><button class="btn btn-sm" data-act="q" data-top data-q="${step(ci + 1)}" ${ci < items.length - 1 ? '' : 'disabled'}>Следващ ${ic('chevR')}</button></div>${detail(cur)}` : html`<div class="card-b">${empty}</div>`}</div>
    </div>`;
  };
  V.attnRow = (it) => html`<span class="attn k-${it.kind}"><span class="attn-ic">${ic(it.icon)}</span><span class="attn-b"><b>${it.title}</b><span>${it.sub}</span></span></span>`;

  V.views.today = () => V.officeShell('today', () => {
    const q = V.query();
    const role = V.S.role;
    const all = V.attentionItems({ role });
    const types = Object.keys(V.ATTENTION_TYPES).filter((t) => all.some((x) => x.type === t));
    const type = types.includes(q.type) ? q.type : '';
    const items = type ? all.filter((x) => x.type === type) : all;
    const today = D.today();
    const sched = V.dayVisits(today);
    let lead = '';
    if (role === 'owner') {
      const ents = DATA().entities.map((e) => V.billingFor(e.id));
      const net = ents.reduce((s, b) => s + b.net, 0);
      const cnt = (t) => all.filter((x) => x.type === t).length;
      const wait = ents.filter((b) => !['approved', 'exported'].includes(b.status)).length;
      lead = html`<div class="grid kpis">
          <div class="kpi ${cnt('contract') ? 'kpi-warn' : ''}"><div class="kpi-l">Договори, чакащи решение</div><div class="kpi-v">${cnt('contract')}</div><div class="kpi-s">изтичащи и в гратисен период</div></div>
          <div class="kpi ${cnt('absence') + cnt('unassigned') ? 'kpi-warn' : ''}"><div class="kpi-l">Непокрита работа</div><div class="kpi-v">${cnt('absence') + cnt('unassigned')}</div><div class="kpi-s">отсъствия и посещения без изпълнител</div></div>
          <div class="kpi ${cnt('dispute') + cnt('review') ? 'kpi-warn' : ''}"><div class="kpi-l">Оплаквания и прегледи</div><div class="kpi-v">${cnt('dispute') + cnt('review')}</div><div class="kpi-s">отворени в „Проверка“</div></div>
          <div class="kpi"><div class="kpi-l">Ноември 2026 · без ДДС</div><div class="kpi-v">${V.price(net, 0)}</div><div class="kpi-s">${wait} от ${ents.length} справки чакат одобрение</div></div>
        </div>
        <section class="card"><div class="card-h"><h2>${ic('layers')} По отдели</h2></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Отдел</th><th class="num">Отворени въпроси</th><th>Състояние</th></tr></thead><tbody>
          <tr><td><b>Витрини</b></td><td class="num">${all.length}</td><td>${all.filter((x) => x.kind === 'danger').length ? V.chip(`${all.filter((x) => x.kind === 'danger').length} спешни`, 'danger') : V.chip('без спешни', 'ok')}</td></tr>
          <tr class="muted-row"><td>Основно почистване</td><td class="num">—</td><td>по-късен етап</td></tr>
          <tr class="muted-row"><td>Ежедневно почистване</td><td class="num">—</td><td>по-късен етап</td></tr></tbody></table></div></section>`;
    } else if (role !== 'accountant') {
      const abs = V.S.absences.filter((a) => a.from <= today && today <= a.to);
      lead = html`<div class="today-strip"><span>${ic('calendar')} Днес в София: <b>${sched.length}</b> посещения</span><span>${ic('users')} съвместни: <b>${sched.filter((v) => v.assignees.length > 1).length}</b></span><span>${ic('medical')} отсъстват: <b>${abs.length ? abs.map((a) => V.emp(a.emp).short).join(', ') : 'няма'}</b></span><a href="#/office/plan/board">Към графика ${ic('chevR')}</a></div>`;
    }
    return html`${V.pageHead('Днес', { sub: `${D.long(today)} · ${role === 'owner' ? 'всички отдели' : 'отдел „Витрини“'}` })}
      ${lead}
      <section class="card queue-card"><div class="card-h"><h2>${ic('alert')} Нужно е внимание</h2><span class="muted small">${role === 'accountant' ? 'За тази роля: само въпросите по фактурирането' : 'Една обща опашка — същите въпроси се виждат и в съответния етап'}</span></div>
        <div class="queue-filter"><div class="seg">${[['', 'Всички', all.length]].concat(types.map((t) => [t, V.ATTENTION_TYPES[t], all.filter((x) => x.type === t).length])).map(([k, l, n]) => html`<button class="seg-i ${type === k ? 'on' : ''}" data-act="q" data-q="${V.qbtn({ type: k, sel: '' })}">${l} <span class="count">${n}</span></button>`)}</div></div>
        ${V.splitView({ items, sel: q.sel, row: V.attnRow, detail: attnDetail, listLabel: 'Нужно е внимание', empty: V.empty('Няма нищо, което да изисква внимание.', 'checkCircle') })}
      </section>`;
  });
})();
