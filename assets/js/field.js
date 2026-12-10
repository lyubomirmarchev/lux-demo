/* Lux 360 — прототип. Мобилно приложение на служителя (PWA за нискобюджетен Android, 360×740):
   „График“ (денят на служителя, ден назад / напред, календар), QR / геозона, чек-лист, потвърждение от клиента (еднократен код / подпис / линк), защита по дата,
   съвместни посещения (всеки от екипа отчита пристигането си) и „Проблем на обекта“.
   Местоположението, QR кодът, кодът по SMS, подписът и часовете са симулирани — нищо от тях не е реална проверка. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic;
  const DATA = () => V.DATA;

  V.U.fieldTab = 'today';
  V.U.fsheet = null; // долен панел в телефона
  V.U.qr = {};
  V.U.geo = {};
  V.U.sms = null; // { code, at, visitId }
  V.U.otp = '';
  V.U.otpErr = '';
  V.U.sigDrawn = false;
  V.U.headsUp = false;
  V.U.fieldDay = null; // избраният ден в „График“ (null = днес)
  V.U.sigName = ''; V.U.sigNote = '';
  V.U.qtyDraft = {};
  const OTP_CODES = ['482913', '730514', '916027', '205748'];

  const user = () => V.emp(V.S.field.user) || V.emp('martin');
  const clockMin = () => V.S.field.clock / 60;
  const tick = (sec) => { V.S.field.clock = Math.max(V.S.field.clock, Math.round(sec)); };
  const fstate = (id) => (V.S.field.visits[id] = V.S.field.visits[id] || {});
  const siteOf = (v) => V.site(v.code);
  const polOf = (v) => V.policyFor(siteOf(v)).eff;
  const presenceMode = (v) => { const p = polOf(v).presence; return p === 'qr' ? 'qr' : p === 'none' ? 'none' : p === 'geofence_or_qr' ? 'geo_or_qr' : 'geo'; };

  // ---------------------------------------------------------------- Изглед „QR стикер“ (визуално, не е истински QR)
  V.fakeQR = (text) => {
    const n = 25;
    let seed = 0; for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
    const r = V.rng(seed);
    const inFinder = (x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
    let rects = '';
    const finder = (ox, oy) => `<rect x="${ox}" y="${oy}" width="7" height="7" fill="#111"/><rect x="${ox + 1}" y="${oy + 1}" width="5" height="5" fill="#fff"/><rect x="${ox + 2}" y="${oy + 2}" width="3" height="3" fill="#111"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && r() < 0.47) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="#111"/>`;
    return V.raw(`<svg viewBox="-2 -2 29 29" class="fqr" aria-hidden="true"><rect x="-2" y="-2" width="29" height="29" fill="#fff"/>${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}${rects}</svg>`);
  };

  // ---------------------------------------------------------------- Сцена: телефон(и) на екрана на лаптопа; на телефон — цял екран
  const SIGNAL = V.raw('<svg viewBox="0 0 18 12" class="sb-ic"><rect x="0" y="8" width="3" height="4"/><rect x="5" y="5" width="3" height="7"/><rect x="10" y="2.5" width="3" height="9.5"/><rect x="15" y="0" width="3" height="12" opacity=".35"/></svg>');
  const BATT = V.raw('<svg viewBox="0 0 26 12" class="sb-ic batt"><rect x="0.5" y="0.5" width="22" height="11" rx="2.5" fill="none" stroke="currentColor"/><rect x="2" y="2" width="7.5" height="8" rx="1"/><rect x="23.5" y="4" width="2" height="4" rx="1"/></svg>');

  V.fieldStage = (app) => {
    const u = user();
    const sms = V.U.sms;
    const sofia = DATA().boardLanes.map((id) => V.emp(id));
    return html`<div class="stage">
      <div class="stage-bar">
        <a class="btn btn-sm" href="#/office">${ic('arrowL')} Офис</a>
        <span class="stage-title">${ic('phone')} Мобилно приложение на служителя <span class="muted">· нискобюджетен Android, 360×740</span></span>
        <span class="top-spacer"></span>
        <label class="stage-user">Служител: <select data-change="field-user">${sofia.map((e) => html`<option value="${e.id}" ${u.id === e.id ? 'selected' : ''}>${e.name}</option>`)}</select></label>
        <button class="btn btn-sm" data-act="field-reset" title="Връща деня на служителя в начално състояние">${ic('refresh')} Нулирай деня</button>
        <a class="btn btn-sm btn-ghost" href="#/">${ic('home')} Начало</a>
      </div>
      <div class="stage-row" data-phones>
        <div class="phone-wrap">
          <div class="phone">
            <div class="phone-screen">
              <div class="sb"><span>${T.f(clockMin())}</span><span class="sb-r">${SIGNAL}<b>4G</b>${BATT}<b>37%</b></span></div>
              <div class="proto-chip">ПРОТОТИП</div>
              <div class="app-area">${app}</div>
              ${V.U.fsheet ? sheet() : ''}
              ${sms && V.U.headsUp ? html`<button class="headsup" data-act="f-fill-otp">${ic('msg')}<span><b>${V.CONFIG.tenant.sms} · SMS</b>Код ${sms.code} за потвърждение на почистване — валиден 15 мин. Докоснете, за да попълните (демо).</span></button>` : ''}
              <div class="navbar"><span>◁</span><span>○</span><span>□</span></div>
            </div>
          </div>
          <div class="phone-cap">Телефон на служителя · ${u.name}</div>
        </div>
        ${sms ? html`<div class="phone-wrap second">
          <div class="phone phone-2"><div class="phone-screen lock">
            <div class="lock-time">${T.f(sms.at / 60)}</div><div class="lock-date">${D.long(D.today()).replace(' 2026', '')}</div>
            <button class="lock-notif" data-act="f-fill-otp">
              <span class="ln-h">${ic('msg')} Съобщения · сега</span>
              <b>${V.CONFIG.tenant.sms}</b>
              <span>Код <b>${sms.code}</b> за потвърждение на почистване на витрини — ${V.siteName(siteOf(V.visit(sms.visitId)))}, ${D.fmtShort(D.today())} в ${T.f(sms.at / 60)}. Валиден 15 мин. Не го съобщавайте, ако услугата не е извършена.</span>
            </button>
            <div class="lock-hint">Докоснете известието, за да попълните кода в телефона на служителя (демо)</div>
          </div></div>
          <div class="phone-cap">Телефон на клиента (симулация — в прототипа не се изпраща SMS)</div>
        </div>` : html`<aside class="stage-notes">
          <h3>${ic('info')} Какво показваме</h3>
          <ul>
            <li><b>Без инсталиране</b> — отваря се от линк. Работата без интернет е изискване за реалното приложение; в прототипа я няма.</li>
            <li><b>Големи бутони</b>, 5–6 докосвания на посещение.</li>
            <li><b>Местоположение само при „Пристигнах“, „Приключи“ и снимка</b> — няма постоянно следене.</li>
            <li><b>Цени не се показват</b> на служителите.</li>
            <li>Проверката се прави на сървъра по <b>сървърно време</b>.</li>
          </ul>
          <p class="small"><b>Симулирано в прототипа:</b> местоположението, QR кодът, кодът по SMS, подписът и часовете. Нищо от тях не е реална проверка.</p>
          <p class="muted small">Демо: часовникът на телефона се превърта напред, за да не чакаме реалното време за работа.</p>
        </aside>`}
      </div>
      <button class="stage-fab" data-act="stage-menu" aria-label="Демо меню">${ic('menu')} Демо</button>
    </div>`;
  };
  V.act('stage-menu', () => { document.querySelector('.stage').classList.toggle('menu-open'); });
  V.onChange('field-user', (el) => {
    V.U.fieldTab = 'today'; V.U.fieldDay = null; V.U.fsheet = null; V.U.sms = null;
    V.commit((S) => { S.field.user = el.value; }, { silent: true });
    V.go('/field');
  });
  V.act('field-reset', () => {
    V.U.fsheet = null; V.U.sms = null; V.U.otp = ''; V.U.qr = {}; V.U.geo = {}; V.U.fieldTab = 'today'; V.U.fieldDay = null;
    V.commit((S) => { const u = S.field.user; S.field = V.defaultState().field; S.field.user = u; }, { silent: true });
    V.toast('Денят на служителя е върнат в начално състояние', { kind: 'info' });
    V.go('/field');
  });
  // мащабиране на телефона спрямо височината на прозореца (запазва истинските 360×740 px)
  function fitPhones() {
    const row = document.querySelector('[data-phones]');
    if (!row) return;
    if (V.isNarrow()) { row.style.removeProperty('--ps'); return; }
    const avail = window.innerHeight - 96;
    const s = Math.max(0.55, Math.min(1, avail / 800));
    row.style.setProperty('--ps', s.toFixed(3));
  }
  window.addEventListener('resize', fitPhones);

  // ---------------------------------------------------------------- Долни панели (sheet)
  V.act('f-sheet-close', () => { V.U.fsheet = null; V.render(); });
  const openSheet = (type, props) => { V.U.fsheet = { type, props: props || {} }; V.render(); };
  function sheet() {
    const s = V.U.fsheet;
    const v = s.props.id ? V.visit(s.props.id) : null;
    let body = '';
    if (s.type === 'guard') {
      body = html`<div class="sheet-ic lock">${ic('lock')}</div>
        <h3>Посещението е за ${D.DOW[D.dow(v.date)]}, ${D.fmt(v.date)}</h3>
        <p>Не може да бъде започнато или отчетено преди планираната дата. Проверката се прави <b>на сървъра, по сървърно време</b> — смяната на часа или датата на телефона не помага.</p>
        <div class="guard-box"><div><span>Днес (сървър)</span><b>${D.fmt(D.today())} ${T.f(clockMin())}</b></div><div><span>Планирано</span><b>${D.fmt(v.date)}</b></div><div class="deny">${ic('xCircle')} Отказано</div></div>
        <p class="small muted">Дори без интернет: при синхронизация сървърът отхвърля такова отчитане и уведомява диспечера. Ако клиентът иска посещението днес, диспечерът първо го пренасрочва.</p>
        <button class="f-btn" data-act="f-ask-resched" data-id="${v.id}">${ic('msg')} Поискай пренасрочване от диспечера</button>
        <button class="f-btn primary" data-act="f-sheet-close">Разбрах</button>`;
    } else if (s.type === 'nav') {
      body = html`<h3>${ic('nav')} Навигация до обекта</h3><p>${V.siteName(siteOf(v))}, ${siteOf(v).city}</p>
        <button class="f-btn" data-act="f-nav-open" data-app="Google Maps">Google Maps</button><button class="f-btn" data-act="f-nav-open" data-app="Waze">Waze</button>
        <p class="small muted">В реалното приложение се отваря избраната навигация с координатите на обекта.</p>
        <button class="f-btn ghost" data-act="f-sheet-close">Затвори</button>`;
    } else if (s.type === 'qrskip') {
      body = html`<h3>Защо не можете да сканирате?</h3>
        ${['QR стикерът липсва', 'Стикерът е повреден', 'Камерата не работи', 'Друго'].map((r) => html`<button class="f-btn" data-act="f-qr-skip" data-id="${v.id}" data-r="${r}">${r}</button>`)}
        <p class="small muted">Посещението ще продължи, но ще получи статус „За преглед“ — супервайзорът ще го провери.</p>
        <button class="f-btn ghost" data-act="f-sheet-close">Назад</button>`;
    } else if (s.type === 'problem') {
      const f = fstate(v.id);
      body = html`<h3>${ic('alert')} Проблем на обекта</h3>
        <div class="f-radios">${['Обектът е затворен', 'Няма достъп', 'Клиентът отказа услугата', 'Опасно за работа', 'Друго'].map((r) => html`<button class="f-opt ${f.problem === r ? 'on' : ''}" data-act="f-problem-pick" data-id="${v.id}" data-r="${r}">${r}</button>`)}</div>
        <button class="f-btn" data-act="f-photo" data-id="${v.id}">${ic('camera')} Снимка (задължителна) ${f.problemPhoto ? '✓' : ''}</button>
        <button class="f-btn danger" data-act="f-problem-send" data-id="${v.id}" ${f.problem && f.problemPhoto ? '' : 'disabled'}>Изпрати на диспечера</button>
        <button class="f-btn ghost" data-act="f-sheet-close">Отказ</button>`;
    } else if (s.type === 'qty') {
      const lines = V.visitQty(v);
      body = html`<h3>${ic('edit')} Коригирай количествата</h3>
        <p class="small">Въведете колко е извършено. 0 означава, че услугата не е направена. Офисът вижда разликата спрямо плана.</p>
        ${lines.map((l) => html`<label class="f-field"><span>${l.name} · по план ${V.num(l.planned, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</span><input inputmode="decimal" data-input="f-qty" data-line="${l.id}" value="${V.U.qtyDraft[l.id] != null ? V.U.qtyDraft[l.id] : l.qty}" aria-label="${l.name}, извършено количество"></label>`)}
        <button class="f-btn primary" data-act="f-qty-save" data-id="${v.id}">${ic('check')} Запиши</button>
        <button class="f-btn ghost" data-act="f-sheet-close">Отказ</button>`;
    } else if (s.type === 'calendar') {
      const cur = fieldDay();
      body = html`<h3>${ic('calendar')} Календар</h3>
        ${fieldDays().slice().reverse().map((d) => html`<button class="f-btn ${d === cur ? 'primary' : ''}" data-act="f-day" data-date="${d}">${d === D.today() ? 'Днес · ' : d === D.tomorrow() ? 'Утре · ' : ''}${D.DOW[D.dow(d)]}, ${D.fmt(d)} <b>(${dayCount(d)})</b></button>`)}
        <p class="small muted">В прототипа има данни за последните 7 дни, днес и утре.</p>
        <button class="f-btn ghost" data-act="f-sheet-close">Затвори</button>`;
    } else if (s.type === 'history') {
      const site = siteOf(v);
      const past = DATA().visits.filter((x) => x.code === v.code && x.date < D.today()).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6);
      body = html`<h3>${ic('list')} История на посещенията</h3><p>${V.client(site.clientId).short} · ${site.address}</p>
        <div class="f-hist">${past.length ? past.map((x) => html`<div><b>${D.DOW_SHORT[D.dow(x.date)]} ${D.fmt(x.date)}</b> · ${V.variantName(x.variant)}<br>${V.statusChip(x.status)} ${x.assignees.map((e) => V.emp(e).short).join(', ')}</div>`) : V.empty('Няма предишни посещения на този обект.')}</div>
        <button class="f-btn ghost" data-act="f-sheet-close">Затвори</button>`;
    } else if (s.type === 'deviation') {
      body = html`<h3>Отклонение</h3>
        ${['Частично изпълнено — няма достъп до горната част', 'Допълнителна работа по молба на клиента', 'Повреда на витрината (снимка)', 'Друго'].map((r) => html`<button class="f-btn" data-act="f-dev" data-id="${v.id}" data-r="${r}">${r}</button>`)}
        <button class="f-btn ghost" data-act="f-sheet-close">Отказ</button>`;
    }
    return html`<div class="sheet-back" data-act="f-sheet-close"></div><div class="sheet">${body}</div>`;
  }
  V.act('f-nav', (d) => openSheet('nav', { id: d.id }));
  V.act('f-history', (d) => openSheet('history', { id: d.id }));
  V.act('f-qty', (d) => { V.U.qtyDraft = {}; openSheet('qty', { id: d.id }); });
  V.onInput('f-qty', (el) => { V.U.qtyDraft[el.dataset.line] = el.value; });
  V.act('f-qty-save', (d) => {
    const v = V.visit(d.id);
    const errs = [];
    V.commit(() => {
      Object.keys(V.U.qtyDraft).forEach((line) => { const r = V.setVisitQty(v.id, line, String(V.U.qtyDraft[line]).replace(',', '.')); if (!r.ok) errs.push(r.reasons[0]); });
    }, { silent: true });
    if (errs.length) { V.render(); V.toast('Не е записано', { kind: 'warn', sub: errs[0] }); return; }
    V.U.qtyDraft = {}; V.U.fsheet = null; V.render();
    const n = V.qtyChanges(v).length;
    V.toast(n ? 'Количествата са коригирани' : 'Количествата са както по план', { kind: 'info', sub: n ? 'Офисът ще види разликата след приключването.' : '' });
  });
  V.act('f-calendar', () => openSheet('calendar'));
  V.act('f-nav-open', (d) => { V.U.fsheet = null; V.render(); V.toast(`Отваря се ${d.app} (в реалното приложение)`, { kind: 'info' }); });
  V.act('f-guard', (d) => openSheet('guard', { id: d.id }));
  V.act('f-ask-resched', (d) => {
    const v = V.visit(d.id);
    V.U.fsheet = null;
    V.commit(() => V.logVisit(v.id, 'plan', `${user().short} поиска пренасрочване от диспечера (посещението е планирано за ${D.fmt(v.date)})`, user().short));
    V.toast('Молбата е записана към посещението', { kind: 'info', sub: 'Диспечерът я вижда в историята на посещението и решава дали да пренасрочи.' });
  });
  V.act('f-problem', (d) => openSheet('problem', { id: d.id }));
  V.act('f-problem-pick', (d) => { fstate(d.id).problem = d.r; V.save(); V.render(); });
  V.act('f-problem-send', (d) => {
    const v = V.visit(d.id);
    V.U.fsheet = null;
    V.commit((S) => {
      const f = fstate(d.id);
      tick(Math.max(S.field.clock + 60, v.start * 60 + 120));
      f.notDone = true; f.at = S.field.clock; f.by = user().id;
      f.protocolNo = 'П-2026-' + (DATA().protoNext + S.seq.protocol);
      S.seq.protocol++;
    }, { silent: true });
    V.toast('Проблемът е изпратен на диспечера', { kind: 'warn', sub: 'Посещението остава видимо като неизпълнено, с причината.' });
    V.go('/field');
  });
  V.act('f-dev', (d) => { const f = fstate(d.id); f.deviations = (f.deviations || []).concat(d.r); V.U.fsheet = null; V.save(); V.render(); });
  V.act('f-photo', (d) => { const f = fstate(d.id); if (V.U.fsheet && V.U.fsheet.type === 'problem') f.problemPhoto = true; else f.photos = (f.photos || 0) + 1; V.save(); V.render(); V.toast('Снимката е добавена с час и местоположение', { kind: 'info' }); });

  // ---------------------------------------------------------------- Първо отваряне: прозрачност към служителя
  function notice() {
    return html`<div class="f-notice">
      <div class="f-notice-brand">${V.brandLockup('lockup-md')}</div>
      <div class="f-notice-ic">${ic('shield')}</div>
      <h2>Какво записва приложението</h2>
      <ul>
        <li>${ic('pin')}<span><b>Местоположение — само в три момента:</b> при „Пристигнах“, при „Приключи“ и когато правите снимка. Приложението не следи къде сте през деня.</span></li>
        <li>${ic('qr')}<span><b>QR кода на обекта и потвърждението от клиента</b> — като доказателство за свършената работа.</span></li>
        <li>${ic('clock')}<span><b>Часът е по сървъра</b>, не по телефона.</span></li>
        <li>${ic('lock')}<span><b>Доказателствата се пазят 12 месеца.</b> Можете да видите своите записи по всяко време.</span></li>
      </ul>
      <p class="small muted">Текстът се задава от фирмата. Потвърждението Ви се записва с дата и час.</p>
      <p class="small muted"><b>Прототип:</b> местоположението, QR кодът, кодът по SMS и подписът тук са симулирани.</p>
      <button class="f-btn primary" data-act="f-ack">Разбрах</button>
    </div>`;
  }
  V.act('f-ack', () => V.commit((S) => { S.field.ack = true; S.field.ackAt = V.nowStamp(); }));

  // ---------------------------------------------------------------- „График“: денят на служителя, ден назад / напред, календар
  /** Дните, за които прототипът има данни: последните 7 дни, днес и утре. */
  const fieldDays = () => { const out = []; for (let i = -7; i <= 1; i++) out.push(D.add(D.today(), i)); return out; };
  const fieldDay = () => (fieldDays().includes(V.U.fieldDay) ? V.U.fieldDay : D.today());
  const pastDay = (emp, d) => DATA().visits.filter((v) => v.date === d && v.assignees.includes(emp)).sort((a, b) => a.start - b.start);
  const dayCount = (d) => (d < D.today() ? pastDay(user().id, d).length : V.empDay(user().id, d).length);
  V.act('f-day', (d) => { V.U.fieldDay = d.date; V.U.fsheet = null; V.render(); });
  V.act('f-day-step', (d) => { const days = fieldDays(); const n = days.indexOf(fieldDay()) + +d.d; if (days[n]) { V.U.fieldDay = days[n]; V.render(); } });
  V.act('f-open', (d) => V.go('/field/visit/' + d.id));
  const statusOf = (v) => V.schedStatus(v);
  function visitCard(v, i, list, readOnly) {
    const site = siteOf(v);
    const st = statusOf(v);
    const team = V.assigneesOf(v).filter((e) => e !== user().id);
    const mode = presenceMode(v);
    const isNext = !readOnly && st === 'planned' && list.findIndex((x) => statusOf(x) === 'planned' || statusOf(x) === 'in_progress') === i;
    return html`<div class="f-card st-${st} ${isNext ? 'next' : ''}" data-act="f-open" data-id="${v.id}" role="button" tabindex="0">
      <div class="f-card-top"><span class="f-num">${i + 1}</span><span class="f-time">${T.f(v.start)}–${T.f(v.start + v.dur)}</span><span class="f-dur">~${v.dur} мин</span>
        ${readOnly ? html`<span class="f-lock">${ic('lock')} ${D.fmtShort(v.date)}</span>` : st !== 'planned' ? V.statusChip(st) : isNext ? html`<span class="chip chip-info">${ic('arrowR')}Следващо</span>` : V.statusChip(st)}</div>
      <div class="f-client">${V.client(site.clientId).short}</div>
      <div class="f-addr">${site.address}</div>
      <div class="f-tags">
        <span class="tag">${ic(mode === 'qr' ? 'qr' : mode === 'none' ? 'check' : 'pin')} ${mode === 'qr' ? 'QR' : mode === 'none' ? 'без проверка' : 'геозона'}</span>
        <span class="tag v-${v.variant}">${V.variantName(v.variant)}</span>
        ${team.length ? html`<span class="tag violet">${ic('users')} с ${team.map((e) => V.emp(e).short).join(', ')}</span>` : ''}
      </div>
      ${readOnly || st !== 'planned' ? '' : html`<div class="f-card-a"><button class="f-mini" data-act="f-nav" data-id="${v.id}">${ic('nav')} Навигация</button></div>`}
    </div>`;
  }
  function myDay() {
    const u = user();
    const day = fieldDay();
    const days = fieldDays();
    const isToday = day === D.today();
    const abs = V.absenceOf(u.id, day);
    const sched = day >= D.today() ? V.empDay(u.id, day) : [];
    const past = day < D.today() ? pastDay(u.id, day) : [];
    const doneN = sched.filter((v) => !['planned', 'in_progress'].includes(statusOf(v))).length;
    const work = sched.reduce((s, v) => s + v.dur, 0);
    let list;
    if (day < D.today()) list = past.length ? past.map((v) => html`<div class="f-card st-${v.status} past" data-act="open-protocol" data-id="${v.id}" role="button"><div class="f-card-top"><span class="f-time">${T.f(v.start)}</span>${V.statusChip(v.status)}</div><div class="f-client">${V.client(siteOf(v).clientId).short}</div><div class="f-addr">${siteOf(v).address}</div></div>`) : V.empty('Няма посещения за този ден.');
    else if (isToday && abs) list = html`<div class="f-info warn">${ic('medical')} Днес сте в ${abs.type.toLowerCase()} (${D.fmt(abs.from)}–${D.fmt(abs.to)}). ${sched.length ? `Диспечерът преразпределя посещенията Ви (остават ${sched.length}).` : 'Посещенията Ви са преразпределени от диспечера.'} Оздравявайте!</div>`;
    else if (!isToday) list = html`<div class="f-info">${ic('lock')} Посещенията за ${D.fmt(day)} се виждат, но не могат да бъдат започнати преди тази дата.</div>${sched.length ? sched.map((v, i) => visitCard(v, i, sched, true)) : V.empty('Няма посещения за този ден.')}`;
    else list = sched.length ? sched.map((v, i) => visitCard(v, i, sched, false)) : V.empty('Няма посещения днес.');
    const n = days.indexOf(day);
    return html`<div class="f-top big">
        <div><div class="f-hello">График</div><div class="f-date">${u.name}</div></div>
        <span class="f-sync" title="Синхронизирано">${ic('check')} онлайн</span>
      </div>
      <div class="f-daybar">
        <button data-act="f-day-step" data-d="-1" ${n > 0 ? '' : 'disabled'} aria-label="Един ден назад" title="Един ден назад">${ic('chevL')}</button>
        <div class="f-day">${isToday ? 'Днес · ' : day === D.tomorrow() ? 'Утре · ' : ''}${D.long(day).replace(' 2026', '')}</div>
        <button data-act="f-day-step" data-d="1" ${n < days.length - 1 ? '' : 'disabled'} aria-label="Един ден напред" title="Един ден напред">${ic('chevR')}</button>
        <button data-act="f-calendar" aria-label="Календар">${ic('calendar')} Календар</button>
      </div>
      ${isToday && !abs && sched.length ? html`<div class="f-progress"><div class="f-pbar"><span style="width:${(doneN / sched.length) * 100}%"></span></div><span>${doneN} от ${sched.length} · ~${T.dur(work)} работа</span></div>` : ''}
      <div class="f-scroll" data-keep-scroll="field-list">${list}</div>`;
  }

  // ---------------------------------------------------------------- Карта на клъстер (мол): защо GPS не стига
  function mallMap(site) {
    const cl = DATA().clusters[site.cluster];
    const members = DATA().sites.filter((s) => s.cluster === site.cluster && s.mallPos);
    const sx = (x) => 14 + x * 6.4, sy = (y) => 12 + y * 3.6;
    const me = site.mallPos;
    return html`<section class="f-sec"><h4>${ic('layers')} ${cl.name}: ${members.length} обекта в радиус ${cl.radius} м</h4>
      <svg viewBox="0 0 260 120" class="mallmap" role="img" aria-label="Схема на мола">
        <rect x="4" y="4" width="252" height="112" rx="8" class="mm-bg"/>
        <rect x="10" y="52" width="240" height="14" rx="3" class="mm-corr"/><text x="130" y="62" class="mm-t c">коридор</text>
        <circle cx="${sx(me[0])}" cy="${sy(me[1])}" r="44" class="mm-acc"/>
        ${members.map((s) => html`<g class="${s.code === site.code ? 'mm-me' : 'mm-o'}"><rect x="${sx(s.mallPos[0]) - 15}" y="${sy(s.mallPos[1]) - 10}" width="30" height="20" rx="3"/><text x="${sx(s.mallPos[0])}" y="${sy(s.mallPos[1]) + 3.5}" class="mm-t c">${s.address.match(/маг\. (\d+)/) ? s.address.match(/маг\. (\d+)/)[1] : 'банка'}</text></g>`)}
        <text x="${sx(me[0])}" y="${sy(me[1]) - 30}" class="mm-t c acc">GPS ±25 м</text>
      </svg>
      <p class="small">Точността на GPS (±25 м) покрива няколко съседни магазина. Затова тук присъствието се доказва със <b>сканиране на QR стикера</b> на витрината.</p></section>`;
  }

  // ---------------------------------------------------------------- Посещение: детайли
  const isTomorrow = (v) => v.date > D.today();
  function visitDetail(v) {
    const site = siteOf(v);
    const u = user();
    const list = V.empDay(u.id, v.date);
    const idx = list.findIndex((x) => x.id === v.id);
    const st = statusOf(v);
    const pol = polOf(v);
    const mode = presenceMode(v);
    const lines = V.visitQty(v);
    const team = V.assigneesOf(v).filter((e) => e !== u.id);
    const reason = V.variantReason(site, v.variant, v.date);
    const back = V.fv(v.id) && V.fv(v.id).returned;
    const fst = V.fv(v.id);
    const mine = V.arrivalOf(fst, u.id);
    const coLine = (e) => { const a = V.arrivalOf(fst, e); return `${V.emp(e).short}: ${a ? 'пристигане ' + T.fs(a.at) : 'още няма отчетено пристигане'}`; };
    const basic = V.isBasicProof(pol);
    let cta;
    if (isTomorrow(v)) cta = html`<button class="f-btn locked" data-act="f-guard" data-id="${v.id}">${ic('lock')} Може да започне на ${D.fmt(v.date)}</button>`;
    else if (st === 'planned' && basic) cta = html`<button class="f-btn" data-act="f-nav" data-id="${v.id}" aria-label="Навигация">${ic('nav')}</button><button class="f-btn primary grow" data-act="f-complete" data-id="${v.id}">${ic('check')} Приключи</button>`;
    else if (st === 'planned') cta = html`<button class="f-btn" data-act="f-nav" data-id="${v.id}">${ic('nav')}</button><button class="f-btn primary grow" data-act="f-start" data-id="${v.id}">${ic(mode === 'qr' ? 'qr' : 'pin')} Пристигнах${mode === 'qr' ? ' — сканирай QR' : ''}</button>`;
    else if (st === 'in_progress' && !mine) cta = html`<button class="f-btn primary grow" data-act="f-start" data-id="${v.id}">${ic(mode === 'qr' ? 'qr' : 'pin')} Пристигнах и аз${mode === 'qr' ? ' — сканирай QR' : ''}</button>`;
    else if (st === 'in_progress') cta = html`<button class="f-btn primary grow" data-act="f-resume" data-id="${v.id}">Продължи посещението</button>`;
    else if (st === 'not_done') cta = html`<div class="f-info warn">${ic('alert')} Отчетено като неизпълнено: ${fstate(v.id).problem}</div>`;
    else cta = html`<button class="f-btn grow" data-act="open-protocol" data-id="${v.id}">${ic('file')} Протокол</button>`;
    return html`<div class="f-top"><button class="f-back" data-act="f-back" aria-label="Назад">${ic('arrowL')}</button><div class="f-title">Информация за посещение<span class="f-title-sub"> · ${idx + 1} от ${list.length}</span></div></div>
      <div class="f-scroll">
        <div class="f-hero">
          <div class="f-client">${V.client(site.clientId).short}</div>
          <div class="f-addr">${site.address}, ${site.city}</div>
          <div class="f-meta">${ic('clock')} ${T.f(v.start)}–${T.f(v.start + v.dur)} · ~${v.dur} мин · <span class="mono">${site.code}</span></div>
          <div class="f-variant v-${v.variant}">${D.fmt(v.date) === D.fmt(D.today()) ? 'Днес' : D.fmt(v.date)}: <b>${V.variantName(v.variant)}</b>${reason ? html`<span>${reason}</span>` : ''}</div>
          ${st !== 'planned' ? html`<div class="f-st">${V.statusChip(st)}</div>` : ''}
        </div>
        ${team.length ? html`<div class="f-info violet">${ic('users')}<div>Съвместно посещение с <b>${team.map((e) => V.emp(e).name).join(', ')}</b>. Всеки отчита пристигането си сам; чек-листът и потвърждението от клиента са общи. После продължавате по своите маршрути.${fst && fst.startedAt ? html`<br>${team.map(coLine).join(' · ')}${mine ? '' : html`<br><b>Вашето пристигане ${fst.finishedAt ? 'не беше отчетено' : 'още не е отчетено'}.</b>`}` : ''}</div></div>` : ''}
        ${back ? html`<div class="f-info warn">${ic('undo')}<div><b>Върнато за корекция от офиса:</b> ${back.reason}</div></div>` : ''}
        <section class="f-sec"><h4>Какво да се направи</h4>${lines.map((l) => html`<div class="f-line ${l.changed ? 'changed' : ''}"><span>${l.name}${l.changed ? html`<em>по план ${V.num(l.planned, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</em>` : ''}</span><b>${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</b></div>`)}
          ${!isTomorrow(v) && st === 'planned' ? html`<button class="f-btn" data-act="f-qty" data-id="${v.id}">${ic('edit')} Коригирай количествата</button>` : ''}
          <button class="f-btn" data-act="f-history" data-id="${v.id}">${ic('list')} История на посещенията</button></section>
        <section class="f-sec"><h4>Как се доказва посещението</h4>
          ${basic ? html`<p class="small">За този обект: само име на представителя на клиента и подпис при приключване.</p>` : ''}<div class="f-pol">${ic(mode === 'qr' ? 'qr' : mode === 'none' ? 'check' : 'pin')}<span>${mode === 'qr' ? html`<b>QR код на витрината</b> (обектът е в мол)` : mode === 'none' ? 'Без проверка на присъствието' : html`<b>Геозона ${pol.radius} м</b>${mode === 'geo_or_qr' ? ' или QR код' : ''}`}</span></div>
          <div class="f-pol">${ic(pol.confirm === 'otp' ? 'msg' : pol.confirm === 'link' ? 'link' : 'pen')}<span>${pol.confirm === 'otp' ? html`<b>Код по SMS</b> до ${site.contact.role.toLowerCase()}` : pol.confirm === 'link' ? html`<b>Линк за потвърждение</b> до отговорника` : pol.confirm === 'none' ? 'Без потвърждение от клиента' : html`<b>Подпис на екрана</b> + име и длъжност${pol.confirm === 'signature_or_link' ? ' (или линк, ако няма персонал)' : ''}`}</span></div>
          <div class="f-pol">${ic('camera')}<span>Снимки: ${V.POLICY_LABELS.photos[pol.photos].toLowerCase()}</span></div></section>
        ${site.cluster ? mallMap(site) : ''}
        <section class="f-sec"><h4>Достъп и контакт</h4><p class="small">${site.access}</p><p class="small muted">Работно време: ${site.hours}</p>
          <div class="f-contact">${V.avatar(site.contact.name)}<div><b>${site.contact.name}</b><span>${site.contact.role} · ${site.contact.phone}</span></div><button class="f-mini" data-act="toast" data-msg="Обаждане (в реалното приложение)">${ic('call')}</button></div></section>
        ${!isTomorrow(v) && st === 'planned' ? html`<button class="f-link danger" data-act="f-problem" data-id="${v.id}">${ic('alert')} Проблем на обекта (затворено, няма достъп…)</button>` : ''}
      </div>
      <div class="f-cta">${cta}</div>`;
  }
  V.act('f-back', () => { const p = V.path(); const m = p.match(/^\/field\/visit\/([^/]+)(\/.*)?$/); if (m && m[2]) V.go('/field/visit/' + m[1]); else V.go('/field'); });

  // ---------------------------------------------------------------- Пристигане: QR или геозона
  V.act('f-start', (d) => {
    const v = V.visit(d.id);
    if (isTomorrow(v)) { openSheet('guard', { id: v.id }); return; }
    V.U.qr = { id: v.id, state: 'scanning' };
    V.U.geo = { id: v.id, state: 'locating' };
    V.go('/field/visit/' + v.id + '/presence');
  });
  V.act('f-complete', (d) => {
    const v = V.visit(d.id);
    if (isTomorrow(v)) { openSheet('guard', { id: v.id }); return; }
    recordStart(v, { method: 'none', ok: true });
    V.commit(() => { const f = fstate(v.id); if (!f.workDone) f.workDone = f.startedAt; }, { silent: true });
    V.U.sigDrawn = false; V.U.sigName = ''; V.U.sigNote = '';
    V.go('/field/visit/' + v.id + '/confirm');
  });
  V.act('f-resume', (d) => { const f = V.fv(d.id); V.go('/field/visit/' + d.id + (f && f.workDone ? '/confirm' : '/work')); });
  const startAt = (v) => Math.max(V.S.field.clock + 40, v.start * 60 + 252);
  function recordStart(v, presence) {
    V.commit((S) => {
      const f = fstate(v.id);
      const me = user().id;
      f.arrivals = f.arrivals || {};
      if (f.arrivals[me] || f.finishedAt || f.notDone) return;
      // първият от екипа започва посещението; всеки следващ добавя само своето пристигане
      const t = f.startedAt ? Math.max(S.field.clock + 40, f.startedAt + 95) : startAt(v);
      tick(t);
      f.arrivals[me] = Object.assign({ at: t }, presence);
      if (!f.startedAt) { f.startedAt = t; f.presence = f.arrivals[me]; f.chk = {}; }
    }, { silent: true });
  }
  function presenceScreen(v) {
    const site = siteOf(v);
    const mode = presenceMode(v);
    const mineA = V.arrivalOf(V.fv(v.id), user().id);
    const SIM = html`<p class="sim-note">Симулация в прототипа — не е реална проверка.</p>`;
    if (mode === 'none') { recordStart(v, { method: 'none', ok: true }); V.after(() => V.go('/field/visit/' + v.id + '/work')); return html``; }
    const useQr = mode === 'qr' || (mode === 'geo_or_qr' && V.U.geo.useQr);
    if (useQr) {
      const st = mineA && mineA.method === 'qr' ? 'ok' : V.U.qr.id === v.id ? V.U.qr.state : 'scanning';
      if (st === 'scanning') V.after(() => { clearTimeout(V.U.qrT); V.U.qrT = setTimeout(() => { if (V.path() === '/field/visit/' + v.id + '/presence' && V.U.qr.state === 'scanning') { V.U.qr = { id: v.id, state: 'ok' }; recordStart(v, { method: 'qr', ok: true, acc: 18, dist: 9 }); V.render(); } }, 1800); });
      const wrong = DATA().sites.find((s) => s.cluster && s.cluster === site.cluster && s.code !== site.code) || V.site('S-002031');
      return html`<div class="qr-cam">
        <div class="f-top dark"><button class="f-back" data-act="f-back" aria-label="Назад">${ic('arrowL')}</button><div class="f-title">Сканирайте QR кода на обекта</div></div>
        <div class="qr-view">
          <div class="qr-sticker ${st}">${V.fakeQR(st === 'wrong' ? wrong.code : site.code)}<div class="qr-cap"><b>${st === 'wrong' ? wrong.code : site.code}</b><span>${V.CONFIG.product} · сканирайте при пристигане</span></div></div>
          <div class="qr-frame"><i></i><i></i><i></i><i></i></div>
          ${st === 'scanning' ? html`<div class="qr-line"></div>` : ''}
        </div>
        ${st === 'scanning' ? html`<div class="qr-msg">Насочете камерата към стикера на витрината…</div>
          <div class="qr-actions"><button class="f-btn ghost light" data-act="f-qr-cant" data-id="${v.id}">Не мога да сканирам</button><button class="f-link light" data-act="f-qr-wrong" data-id="${v.id}">(демо) сканирай стикера на съседния магазин</button><span class="sim-note light">Симулация: камерата не се използва, кодът се „сканира“ сам.</span></div>` : ''}
        ${st === 'wrong' ? html`<div class="qr-result bad">${ic('xCircle')}<div><b>Този QR код е на друг обект</b><span>${wrong.code} · ${V.siteName(wrong)}. Посещението не е започнато.</span></div></div>
          <div class="qr-actions"><button class="f-btn primary" data-act="f-qr-retry" data-id="${v.id}">Сканирай отново</button></div>` : ''}
        ${st === 'ok' ? html`<div class="qr-result ok">${ic('checkCircle')}<div><b>QR кодът съвпада с обекта</b><span>${site.code} · ${V.siteName(site)}</span><span>Сървърно време ${T.fs(mineA ? mineA.at : startAt(v))} · местоположение ±18 м</span><span>Симулация в прототипа — не е реална проверка.</span></div></div>
          <div class="qr-actions"><button class="f-btn primary" data-act="f-go" data-to="/field/visit/${v.id}/work">Продължи към чек-листа ${ic('arrowR')}</button></div>` : ''}
      </div>`;
    }
    // геозона
    const st = mineA ? 'ok' : V.U.geo.id === v.id ? V.U.geo.state : 'locating';
    const dist = 42;
    if (st === 'locating') V.after(() => { clearTimeout(V.U.geoT); V.U.geoT = setTimeout(() => { if (V.path() === '/field/visit/' + v.id + '/presence' && V.U.geo.state === 'locating') { V.U.geo = { id: v.id, state: 'ok' }; recordStart(v, { method: 'geofence', ok: true, dist, acc: 12 }); V.render(); } }, 1300); });
    return html`<div class="f-top"><button class="f-back" data-act="f-back" aria-label="Назад">${ic('arrowL')}</button><div class="f-title">Пристигане</div></div>
      <div class="f-scroll center">
        ${st === 'locating' ? html`<div class="geo-anim"><span></span><span></span>${ic('pin')}</div><h3>Определяне на местоположението…</h3><p class="muted small">Записва се само сега — в момента на пристигане.</p>`
        : html`<div class="geo-ok">${ic('checkCircle')}</div><h3>Вие сте на обекта</h3>
          <div class="f-facts"><div><span>Разстояние</span><b>${dist} м</b></div><div><span>Геозона</span><b>${polOf(v).radius} м</b></div><div><span>Точност</span><b>±12 м</b></div><div><span>Сървърно време</span><b>${T.fs(mineA ? mineA.at : startAt(v))}</b></div></div>${SIM}`}
        ${mode === 'geo_or_qr' && st === 'locating' ? html`<button class="f-link" data-act="f-use-qr" data-id="${v.id}">${ic('qr')} Сканирай QR вместо това</button>` : ''}
      </div>
      ${st === 'ok' ? html`<div class="f-cta"><button class="f-btn primary grow" data-act="f-go" data-to="/field/visit/${v.id}/work">Продължи към чек-листа ${ic('arrowR')}</button></div>` : ''}`;
  }
  V.act('f-go', (d) => V.go(d.to));
  V.act('f-use-qr', (d) => { V.U.geo = { id: d.id, state: 'locating', useQr: true }; V.U.qr = { id: d.id, state: 'scanning' }; V.render(); });
  V.act('f-qr-wrong', (d) => { V.U.qr = { id: d.id, state: 'wrong' }; V.render(); });
  V.act('f-qr-retry', (d) => { V.U.qr = { id: d.id, state: 'scanning' }; V.render(); });
  V.act('f-qr-cant', (d) => openSheet('qrskip', { id: d.id }));
  V.act('f-qr-skip', (d) => {
    const v = V.visit(d.id);
    V.U.fsheet = null;
    V.U.qr = { id: v.id, state: 'skipped' };
    recordStart(v, { method: 'skipped', ok: false, reason: d.r });
    V.toast('Посещението продължава със статус „За преглед“', { kind: 'warn', sub: `Причина: ${d.r}` });
    V.go('/field/visit/' + v.id + '/work');
  });

  // ---------------------------------------------------------------- Работа: чек-лист
  function workScreen(v) {
    const site = siteOf(v);
    const f = V.fv(v.id);
    const u = user();
    if (!f || !f.startedAt || !V.arrivalOf(f, u.id)) { V.after(() => V.go('/field/visit/' + v.id)); return html``; }
    const lines = V.visitQty(v);
    const all = lines.every((l) => f.chk && f.chk[l.id]);
    const pol = polOf(v);
    const pr = V.arrivalOf(f, u.id);
    const team = V.assigneesOf(v).filter((e) => e !== u.id);
    return html`<div class="f-top"><button class="f-back" data-act="f-back" aria-label="Назад">${ic('arrowL')}</button><div class="f-title">В процес · ${V.client(site.clientId).short}</div></div>
      <div class="f-scroll">
        <div class="f-info ${pr.method === 'skipped' ? 'warn' : 'ok'}">${ic(pr.method === 'skipped' ? 'alert' : 'checkCircle')} Пристигане ${T.fs(pr.at)} (сървърно време) · ${pr.method === 'qr' ? 'QR ✓' : pr.method === 'geofence' ? `геозона ✓ ${pr.dist} м` : pr.method === 'none' ? 'без проверка' : `без QR: ${pr.reason}`}</div>
        ${team.length ? html`<div class="f-info violet">${ic('users')} Съвместно посещение · ${team.map((e) => { const a = V.arrivalOf(f, e); return `${V.emp(e).short}: ${a ? 'пристигане ' + T.fs(a.at) : 'още няма отчетено пристигане'}`; }).join(' · ')}. Чек-листът е общ.</div>` : ''}
        <section class="f-sec"><h4>Чек-лист · ${V.variantName(v.variant)}</h4>
          ${lines.map((l) => html`<button class="chk ${f.chk && f.chk[l.id] ? 'on' : ''}" data-act="f-chk" data-id="${v.id}" data-k="${l.id}"><span class="chk-box">${f.chk && f.chk[l.id] ? ic('check') : ''}</span><span class="chk-t">${l.name}</span><b>${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</b></button>`)}
          ${all ? '' : html`<button class="f-link" data-act="f-chk-all" data-id="${v.id}">Отбележи всички</button>`}
          <button class="f-link" data-act="f-deviation" data-id="${v.id}">${ic('alert')} Отклонение (частично, допълнителна работа, повреда)</button>
          ${(f.deviations || []).map((x) => html`<div class="f-info warn small">${ic('alert')} ${x}</div>`)}</section>
        <section class="f-sec"><h4>Снимки</h4><div class="photos">${Array.from({ length: f.photos || 0 }).map((_, i) => html`<span class="ph">${ic('image')}<em>${T.f(clockMin() - 3 + i)}</em></span>`)}<button class="ph add" data-act="f-photo" data-id="${v.id}">${ic('camera')}<em>Снимай</em></button></div>
          <p class="small muted">По политиката: ${V.POLICY_LABELS.photos[pol.photos].toLowerCase()}.</p></section>
      </div>
      <div class="f-cta"><button class="f-btn primary grow" data-act="f-work-done" data-id="${v.id}" ${all ? '' : 'disabled'}>Готово ${ic('arrowR')} ${pol.confirm === 'none' ? 'приключи' : 'потвърждение от клиента'}</button></div>`;
  }
  V.act('f-chk', (d) => { const f = fstate(d.id); f.chk = f.chk || {}; f.chk[d.k] = !f.chk[d.k]; V.save(); V.render(); });
  V.act('f-chk-all', (d) => { const v = V.visit(d.id); const f = fstate(d.id); f.chk = {}; V.svcLines(siteOf(v), v.variant).forEach((l) => (f.chk[l.id] = true)); V.save(); V.render(); });
  V.act('f-deviation', (d) => openSheet('deviation', { id: d.id }));
  V.act('f-work-done', (d) => {
    const v = V.visit(d.id);
    const f = fstate(d.id);
    if (!f.workDone) {
      const mins = Math.max(5, Math.round(v.dur * 0.94));
      const end = f.startedAt + mins * 60;
      V.commit((S) => { tick(end); f.workDone = end; }, { silent: true });
      V.toast(`Демо: часовникът е превъртян с ${mins} мин`, { kind: 'time', sub: 'Времето за самата работа — за да не чакаме.' });
    }
    if (polOf(v).confirm === 'none') { finishVisit(v); return; }
    V.U.otp = ''; V.U.otpErr = ''; V.U.sigDrawn = false;
    V.go('/field/visit/' + v.id + '/confirm');
  });

  // ---------------------------------------------------------------- Потвърждение от клиента
  function confirmScreen(v) {
    const site = siteOf(v);
    const f = V.fv(v.id);
    if (!f || !f.workDone) { V.after(() => V.go('/field/visit/' + v.id)); return html``; }
    const pol = polOf(v);
    const c = site.contact;
    let method = f.confirmMethod || (pol.confirm === 'signature_or_link' ? 'signature' : pol.confirm);
    let body;
    if (V.isBasicProof(pol) && !f.confirm) {
      V.after(initSignature);
      return html`<div class="f-top"><button class="f-back" data-act="f-back" aria-label="Назад">${ic('arrowL')}</button><div class="f-title">Приключване на посещение</div></div>
        <div class="f-scroll">
          <div class="f-err" id="sig-err" role="alert" hidden></div>
          <label class="f-field"><span>Представител на клиента – име</span><input id="sig-name" data-input="sig-name" value="${V.U.sigName}" autocomplete="off"></label>
          <label class="f-field"><span>Забележка <em class="muted">относно изпълнението на дейностите</em></span><textarea id="sig-note" data-input="sig-note">${V.U.sigNote}</textarea></label>
          <div class="f-field"><span>Подпис <em class="muted">поставете подписа в полето по-долу</em></span></div>
          <div class="sig-wrap"><canvas id="sig-pad" width="640" height="300" aria-label="Поле за подпис"></canvas><span class="sig-hint">Подпишете се тук</span><button class="f-mini sig-clear" data-act="f-sig-clear">Изчисти</button></div>
          <p class="sim-note">Симулация в прототипа: подписът не се проверява и не се изпраща никъде.</p>
        </div>
        <div class="f-cta"><button class="f-btn primary grow" data-act="f-complete-ok" data-id="${v.id}">${ic('check')} Потвърждавам изпълнението</button></div>`;
    }
    if (f.confirm) {
      body = html`<div class="f-done-mini">${ic('checkCircle')}<div><b>${f.confirm.method === 'link' ? 'Линкът е изпратен' : 'Потвърдено'}</b><span>${f.confirm.method === 'otp' ? `${c.name} (${c.role.toLowerCase()}) · еднократен код · ${T.fs(f.confirm.at)}` : f.confirm.method === 'signature' ? `${f.confirm.name} (${f.confirm.role.toLowerCase()}) · подпис · ${T.fs(f.confirm.at)}` : `до ${c.name} · автоматично напомняне след 24 ч`}</span></div></div>`;
    } else if (method === 'otp') {
      const sent = f.otp;
      body = html`<div class="f-contact big">${V.avatar(c.name)}<div><b>${c.name}</b><span>${c.role}</span><span class="mono">${c.phone} · регистриран номер</span></div></div>
        ${!sent ? html`<p class="small">Управителят получава 6-цифрен код по SMS и Ви го казва. Така потвърждава, че работата е свършена — без подпис върху мръсен екран.</p>
          <button class="f-btn primary" data-act="f-otp-send" data-id="${v.id}">${ic('send')} Изпрати код по SMS</button>`
        : html`<p class="small">Кодът е изпратен в ${T.fs(sent.at)} · валиден 15 мин · опит ${sent.attempts + 1} от 5</p>
          <p class="sim-note">Симулация в прототипа: SMS не се изпраща. Кодът се вижда в известието на „телефона на клиента“.</p>
          <div class="otp-boxes ${V.U.otpErr ? 'err' : ''}">${Array.from({ length: 6 }).map((_, i) => html`<span class="${i === V.U.otp.length ? 'cur' : ''}">${V.U.otp[i] || ''}</span>`)}</div>
          ${V.U.otpErr ? html`<div class="otp-err">${V.U.otpErr}</div>` : ''}
          <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((k) => k === 'del' ? html`<button data-act="f-key" data-k="del" aria-label="Изтрий">⌫</button>` : k === 'ok' ? html`<button data-act="f-key" data-k="ok" class="ok" ${V.U.otp.length === 6 ? '' : 'disabled'}>OK</button>` : html`<button data-act="f-key" data-k="${k}">${k}</button>`)}</div>
          <button class="f-link" data-act="f-otp-send" data-id="${v.id}">Изпрати нов код</button>`}
        <div class="f-alt"><span class="muted small">Друг начин:</span><button class="f-mini" data-act="f-confirm-method" data-id="${v.id}" data-m="signature">${ic('pen')} Подпис</button><button class="f-mini" data-act="f-confirm-method" data-id="${v.id}" data-m="link">${ic('link')} Линк по-късно</button></div>`;
    } else if (method === 'signature') {
      body = html`<label class="f-field"><span>Име</span><input id="sig-name" value="${c.name}"></label>
        <label class="f-field"><span>Длъжност</span><select id="sig-role">${[c.role, 'Служител', 'Охрана', 'Друго'].map((r) => html`<option>${r}</option>`)}</select></label>
        <div class="sig-wrap"><canvas id="sig-pad" width="640" height="300" aria-label="Поле за подпис"></canvas><span class="sig-hint">Подпишете се тук</span><button class="f-mini sig-clear" data-act="f-sig-clear">Изчисти</button></div>
        <button class="f-btn primary" data-act="f-sig-ok" data-id="${v.id}" id="sig-ok" ${V.U.sigDrawn ? '' : 'disabled'}>${ic('check')} Потвърди</button>
        <p class="sim-note">Симулация в прототипа: подписът не се проверява и не се изпраща никъде.</p>
        <div class="f-alt"><span class="muted small">Няма кой да подпише?</span><button class="f-mini" data-act="f-confirm-method" data-id="${v.id}" data-m="link">${ic('link')} Изпрати линк</button>${pol.confirm === 'otp' ? html`<button class="f-mini" data-act="f-confirm-method" data-id="${v.id}" data-m="otp">${ic('msg')} Код по SMS</button>` : ''}</div>`;
      V.after(initSignature);
    } else if (method === 'link') {
      body = html`<p>Ще изпратим линк за потвърждение на <b>${c.name}</b> (${c.role.toLowerCase()}) по имейл и SMS. Ако не потвърди до 24 ч, системата напомня автоматично.</p>
        <button class="f-btn primary" data-act="f-link-send" data-id="${v.id}">${ic('send')} Изпрати линк</button>
        ${pol.confirm !== 'link' ? html`<button class="f-link" data-act="f-confirm-method" data-id="${v.id}" data-m="${pol.confirm === 'otp' ? 'otp' : 'signature'}">Назад към ${pol.confirm === 'otp' ? 'кода' : 'подписа'}</button>` : ''}`;
    }
    return html`<div class="f-top"><button class="f-back" data-act="f-back" aria-label="Назад">${ic('arrowL')}</button><div class="f-title">Потвърждение от клиента</div></div>
      <div class="f-scroll">${body}</div>
      ${f.confirm ? html`<div class="f-cta"><button class="f-btn primary grow" data-act="f-finish" data-id="${v.id}">${ic('check')} Приключи посещението</button></div>` : ''}`;
  }
  V.act('f-confirm-method', (d) => { fstate(d.id).confirmMethod = d.m; V.U.sigDrawn = false; V.save(); V.render(); });
  V.act('f-otp-send', (d) => {
    const v = V.visit(d.id);
    const f = fstate(d.id);
    const n = f.otp ? f.otp.n + 1 : 0;
    const at = Math.max(V.S.field.clock + 19, f.workDone + 19);
    tick(at);
    f.otp = { code: OTP_CODES[n % OTP_CODES.length], at, n, attempts: 0 };
    V.U.sms = { code: f.otp.code, at, visitId: v.id };
    V.U.headsUp = V.isNarrow();
    V.U.otp = ''; V.U.otpErr = '';
    V.save();
    V.render();
    if (V.U.headsUp) setTimeout(() => { V.U.headsUp = false; if (V.path().endsWith('/confirm')) V.render(); }, 12000);
    if (!V.isNarrow()) V.toast('SMS с код е изпратен до управителя на магазина', { kind: 'info', sub: 'Вижте втория телефон вдясно.' });
  });
  V.act('f-fill-otp', () => { if (!V.U.sms) return; V.U.otp = V.U.sms.code; V.U.otpErr = ''; V.U.headsUp = false; V.render(); setTimeout(checkOtp, 450); });
  V.act('f-key', (d) => {
    if (d.k === 'del') V.U.otp = V.U.otp.slice(0, -1);
    else if (d.k === 'ok') return checkOtp();
    else if (V.U.otp.length < 6) V.U.otp += d.k;
    V.U.otpErr = '';
    V.render();
    if (V.U.otp.length === 6) setTimeout(checkOtp, 250);
  });
  document.addEventListener('keydown', (e) => {
    if (!/\/field\/visit\/[^/]+\/confirm$/.test(V.path()) || V.U.modal) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (/^\d$/.test(e.key) && V.U.otp.length < 6 && document.querySelector('.keypad')) { V.U.otp += e.key; V.U.otpErr = ''; V.render(); if (V.U.otp.length === 6) setTimeout(checkOtp, 250); }
    else if (e.key === 'Backspace' && document.querySelector('.keypad')) { V.U.otp = V.U.otp.slice(0, -1); V.render(); }
  });
  function checkOtp() {
    const id = (V.path().match(/visit\/([^/]+)\/confirm/) || [])[1];
    if (!id) return;
    const f = fstate(id);
    if (!f.otp || V.U.otp.length !== 6 || f.confirm) return;
    if (V.U.otp === f.otp.code) {
      const site = siteOf(V.visit(id));
      const at = Math.max(V.S.field.clock + 27, f.otp.at + 27);
      tick(at);
      f.confirm = { method: 'otp', name: site.contact.name, role: site.contact.role, at };
      V.U.sms = null;
      V.save();
      V.render();
    } else {
      f.otp.attempts++;
      V.U.otpErr = `Грешен код. Остават ${5 - f.otp.attempts} опита.`;
      V.U.otp = '';
      V.save();
      V.render();
    }
  }
  function initSignature() {
    const cv = document.getElementById('sig-pad');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#13233a';
    let drawing = false, last = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height]; };
    cv.addEventListener('pointerdown', (e) => { drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
    cv.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p; if (!V.U.sigDrawn) { V.U.sigDrawn = true; const b = document.getElementById('sig-ok'); if (b) b.disabled = false; const h = document.querySelector('.sig-hint'); if (h) h.style.display = 'none'; } });
    const up = () => { drawing = false; };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  }
  V.act('f-sig-clear', () => { V.U.sigDrawn = false; V.render(); });
  V.onInput('sig-name', (el) => { V.U.sigName = el.value; });
  V.onInput('sig-note', (el) => { V.U.sigNote = el.value; });
  V.act('f-complete-ok', (d) => {
    const v = V.visit(d.id);
    const cv = document.getElementById('sig-pad');
    const name = (document.getElementById('sig-name') || {}).value || '';
    const note = (document.getElementById('sig-note') || {}).value || '';
    const missing = V.completionMissing(name, V.U.sigDrawn);
    if (missing) { // без прерисуване, за да не се изгуби вече поставеният подпис
      const box = document.getElementById('sig-err');
      if (box) { box.textContent = V.COMPLETION_ERR[missing]; box.hidden = false; box.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    const f = fstate(d.id);
    const at = Math.max(V.S.field.clock + 50, f.workDone + 50);
    tick(at);
    f.confirm = { method: 'signature', name: name.trim(), role: 'Представител на клиента', at, sig: cv ? cv.toDataURL('image/png') : null };
    if (note.trim()) f.note = note.trim();
    V.U.sigName = ''; V.U.sigNote = ''; V.U.sigDrawn = false;
    V.save();
    finishVisit(v);
    V.toast('Посещението е приключено', { kind: 'ok', sub: `Потвърдено от ${name.trim()} с подпис.` });
  });
  V.act('f-sig-ok', (d) => {
    const cv = document.getElementById('sig-pad');
    const name = (document.getElementById('sig-name') || {}).value || '';
    const role = (document.getElementById('sig-role') || {}).value || '';
    const f = fstate(d.id);
    const at = Math.max(V.S.field.clock + 50, f.workDone + 50);
    tick(at);
    f.confirm = { method: 'signature', name: name.trim() || 'Без име', role, at, sig: cv ? cv.toDataURL('image/png') : null };
    V.save();
    V.render();
  });
  V.act('f-link-send', (d) => {
    const v = V.visit(d.id);
    const site = siteOf(v);
    const f = fstate(d.id);
    const at = Math.max(V.S.field.clock + 30, f.workDone + 30);
    tick(at);
    f.confirm = { method: 'link', name: site.contact.name, role: site.contact.role, at, pending: true };
    V.save();
    V.render();
  });

  // ---------------------------------------------------------------- Приключване и проверка
  function finishVisit(v) {
    const site = siteOf(v);
    const pol = polOf(v);
    V.commit((S) => {
      const f = fstate(v.id);
      const end = Math.max(S.field.clock + 32, (f.confirm ? f.confirm.at : f.workDone) + 32);
      tick(end);
      f.finishedAt = end;
      // датата на записа е денят, в който служителят реално отчита работата (в прототипа: демо датата), а не планираната дата
      const team = V.assigneesOf(v);
      const qtyDev = V.qtyChanges(v).map((l) => `Коригирано количество — ${V.qtyText(l)}`);
      const ev = { plannedDate: v.date, recordedDate: D.today(), presence: f.presence, startedAt: f.startedAt, finishedAt: end, confirm: f.confirm, photos: f.photos || 0, deviations: (f.deviations || []).concat(qtyDev), crew: { required: team.length, arrived: team.filter((e) => V.arrivalOf(f, e)).length } };
      f.verification = V.verify(site, v.dur, ev, pol);
      f.protocolNo = 'П-2026-' + (DATA().protoNext + S.seq.protocol);
      S.seq.protocol++;
      f.finishedBy = user().id;
      // посещение със статус „За преглед“ влиза само в „Проверка › За преглед“ и в „Днес“ (V.reviewQueue)
    }, { silent: true });
    V.U.sms = null;
    V.go('/field/visit/' + v.id + '/done');
  }
  V.act('f-finish', (d) => finishVisit(V.visit(d.id)));

  function doneScreen(v) {
    const f = V.fv(v.id);
    if (!f || !f.finishedAt) { V.after(() => V.go('/field/visit/' + v.id)); return html``; }
    const site = siteOf(v);
    const ver = f.verification;
    const u = user();
    const next = V.empDay(u.id, v.date).find((x) => V.schedStatus(x) === 'planned');
    const client = V.client(site.clientId);
    return html`<div class="f-top"><button class="f-back" data-act="f-go" data-to="/field" aria-label="Към „График“">${ic('arrowL')}</button><div class="f-title">Посещението е приключено</div></div>
      <div class="f-scroll">
        <div class="f-result k-${V.STATUS[ver.status][1]}">${ic(ver.status === 'verified' ? 'checkCircle' : 'alert')}<b>${V.STATUS[ver.status][0]}</b><span>Приключено в ${T.fs(f.finishedAt)} (сървърно време)</span></div>
        <section class="f-sec"><h4>Как беше проверено</h4><ul class="reasons">${ver.reasons.map((r) => html`<li class="${r.ok ? (r.warn ? 'warn' : 'ok') : 'bad'}">${ic(r.ok ? (r.warn ? 'clock' : 'check') : 'alert')}<span>${r.t}</span></li>`)}</ul></section>
        <section class="f-sec"><h4>${ic('file')} Протокол ${f.protocolNo}</h4>
          <p class="small">Генериран автоматично и изпратен по имейл на ${site.contact.role.toLowerCase()} и на facility@${client.domain} (правило на клиента: имейл при всяко посещение).</p>
          <div class="f-row"><button class="f-btn" data-act="open-protocol" data-id="${v.id}">${ic('file')} Протокол</button><button class="f-btn" data-act="f-email" data-id="${v.id}">${ic('mail')} Имейлът</button></div></section>
      </div>
      <div class="f-cta">${next ? html`<button class="f-btn primary grow" data-act="f-go" data-to="/field/visit/${next.id}">Следващо: ${V.client(V.site(next.code).clientId).short} ${T.f(next.start)} ${ic('arrowR')}</button>` : html`<button class="f-btn primary grow" data-act="f-go" data-to="/field">Към „График“</button>`}</div>`;
  }
  V.act('f-email', (d) => V.openModal('email-protocol', { id: d.id }));

  // ---------------------------------------------------------------- Изгледи
  V.views.field = () => {
    const app = V.S.field.ack ? myDay() : notice();
    V.after(fitPhones);
    return V.fieldStage(app);
  };
  V.views.fieldVisit = ({ id, step }) => {
    const v = V.visit(id);
    if (!v || v.kind !== 'sched') return V.fieldStage(V.empty('Посещението не е намерено.'));
    if (!V.S.field.ack) return V.fieldStage(notice());
    if (V.U.fsheet && V.U.fsheet.type === 'calendar') V.U.fsheet = null; // календарът е част от „График“, не от екрана на посещението
    // служителят вижда само посещенията, в които участва (след преразпределяне посещението изчезва от стария изпълнител)
    if (!V.assigneesOf(v).includes(user().id)) return V.fieldStage(html`<div class="f-top"><button class="f-back" data-act="f-go" data-to="/field" aria-label="Към „График“">${ic('arrowL')}</button><div class="f-title">Посещение</div></div><div class="f-scroll"><div class="f-info warn">${ic('info')}<div>Това посещение не е във Вашия ден. Възложено е на ${V.assigneesOf(v).length ? V.assigneesOf(v).map((e) => V.emp(e).name).join(', ') : 'друг служител'}.</div></div></div><div class="f-cta"><button class="f-btn primary grow" data-act="f-go" data-to="/field">Към „График“</button></div>`);
    let app;
    if (step && isTomorrow(v)) { app = visitDetail(v); V.U.fsheet = { type: 'guard', props: { id } }; }
    else if (step === 'presence') app = presenceScreen(v);
    else if (step === 'work') app = workScreen(v);
    else if (step === 'confirm') app = confirmScreen(v);
    else if (step === 'done') app = doneScreen(v);
    else app = visitDetail(v);
    V.after(fitPhones);
    return V.fieldStage(app);
  };
})();
