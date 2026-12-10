/* Lux 360 — прототип. Офис: екрани на етапите — Планиране (табло със страничен панел, седмица, отсъствия),
   Проверка (за преглед, оспорени, протоколи) и Фактуриране (месечно приключване, справка, експорт).
   Решенията минават през диалог с преглед на ефекта; правилата са в domain.js. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic;
  const DATA = () => V.DATA;
  const q = () => V.query();
  const pctOf = (r) => Math.round(r * 100) + ' %';
  const dayName = (d) => (d === D.today() ? 'Днес' : d === D.tomorrow() ? 'Утре' : D.DOW[D.dow(d)]);

  // ================================================================ График (дневен със страничен панел, седмичен, отсъствия)
  const planTabs = (cur) => { const imp = V.impacted().length + V.unassigned().length; return V.linkTabs([[V.href('/office/plan/board'), 'Дневен', cur === 'board', imp], [V.href('/office/plan/week'), 'Седмичен', cur === 'week'], [V.href('/office/plan/absences'), 'Отсъствия', cur === 'absences', V.S.absences.length]]); };
  V.BOARD_START = 7 * 60;
  V.BOARD_END = 17 * 60;
  const BOARD_KEY = V.CONFIG.storageKey + '-board';
  const boardSaved = (() => { try { return JSON.parse(sessionStorage.getItem(BOARD_KEY)) || {}; } catch (e) { return {}; } })();
  const boardRemember = () => { try { sessionStorage.setItem(BOARD_KEY, JSON.stringify({ zoom: V.U.boardZoom, sel: V.U.boardSel })); } catch (e) { /* само в паметта */ } };
  V.U.boardZoom = boardSaved.zoom >= 0.9 && boardSaved.zoom <= 2.2 ? boardSaved.zoom : 1.35;
  V.U.boardSel = boardSaved.sel && typeof boardSaved.sel === 'object' ? boardSaved.sel : {};
  V.act('board-zoom', (d) => { V.U.boardZoom = Math.max(0.9, Math.min(2.2, V.U.boardZoom + +d.d)); boardRemember(); V.render(); });
  const PANELS = ['unassigned', 'impacted', 'visit'];
  V.U.movePick = {};
  V.act('move-toggle', () => { const on = q().move === '1'; V.U.movePick = {}; V.setQuery({ move: on ? '' : '1' }); });
  V.act('move-pick', (d) => { V.U.movePick[d.id] = !V.U.movePick[d.id]; V.render(); });

  V.views.board = () => V.officeShell('plan', () => {
    const Q = q();
    const days = [D.today(), D.tomorrow()];
    const date = days.includes(Q.date) ? Q.date : D.today();
    const region = ['sof-e', 'sof-w'].includes(Q.region) ? Q.region : '';
    const empF = DATA().boardLanes.includes(Q.emp) ? Q.emp : '';
    const lanes = DATA().boardLanes.map((id) => V.emp(id)).filter((e) => (!region || e.region === region) && (!empF || e.id === empF));
    const focusSite = Q.site && V.site(Q.site) ? Q.site : '';
    const focusClient = !focusSite && Q.client && V.client(Q.client) ? Q.client : '';
    const inFocus = (v) => (focusSite ? v.code === focusSite : focusClient ? V.site(v.code).clientId === focusClient : true);
    const focusLabel = focusSite ? `обект ${focusSite} · ${V.siteName(V.site(focusSite))}` : focusClient ? `клиент ${V.client(focusClient).short}` : '';
    const focusN = focusLabel ? V.dayVisits(date).filter((v) => !V.cancelOf(v) && inFocus(v)).length : 0;
    const ppm = V.U.boardZoom;
    const width = (V.BOARD_END - V.BOARD_START) * ppm;
    const hours = [];
    for (let h = V.BOARD_START / 60; h <= V.BOARD_END / 60; h++) hours.push(h);
    const imp = V.impacted();
    const un = V.unassigned();
    const vsel = Q.visit ? V.visit(Q.visit) : null;
    const panel = PANELS.includes(Q.panel) ? Q.panel : imp.length ? 'impacted' : vsel ? 'visit' : 'unassigned';
    const can = V.canEdit('plan');
    const moving = can && Q.move === '1'; // режим „Местене на посещения“: блоковете се избират, вместо да отварят панела
    const picked = V.U.movePick;
    const pickedIds = Object.keys(picked).filter((id) => picked[id]);
    const block = (v, laneEmp) => {
      const site = V.site(v.code);
      const st = V.schedStatus(v);
      const team = V.assigneesOf(v);
      const joint = team.length > 1;
      const orphan = !team.length || team.some((a) => V.absenceOf(a, date));
      const others = team.filter((a) => a !== laneEmp).map((a) => V.emp(a).short);
      const flag = V.contractFlagOn(site, v.date);
      return html`<button class="blk st-${st} ${joint ? 'joint' : ''} ${orphan ? 'orphan' : ''} ${vsel && vsel.id === v.id ? 'sel' : ''} ${moving && picked[v.id] ? 'picked' : ''} ${inFocus(v) ? '' : 'dim'}" style="left:${(v.start - V.BOARD_START) * ppm}px;width:${Math.max(v.dur * ppm - 3, 16)}px;--w:${Math.max(v.dur * ppm - 3, 16)}px" data-act="${moving ? 'move-pick' : 'q'}" data-id="${v.id}" data-q="${V.qbtn({ panel: 'visit', visit: v.id })}" ${moving ? V.raw('aria-pressed="' + (picked[v.id] ? 'true' : 'false') + '"') : ''} title="${moving ? 'Избери за местене' : 'Преглед'}" aria-label="${moving ? 'Избери за местене' : 'Преглед'}: ${T.f(v.start)}–${T.f(v.start + v.dur)} ${V.siteName(site)}${joint ? ', съвместно с ' + others.join(', ') : ''}${orphan ? ', без изпълнител' : ''}">
        <span class="blk-t">${st !== 'planned' ? html`${ic(V.statusIcon(st), 'blk-st')} ` : ''}${T.f(v.start)}<span class="blk-x">–${T.f(v.start + v.dur)} · ${(V.STATUS[st] || [st])[0]}</span>${joint ? html` ${ic('users')}` : ''}${V.S.assign[v.id] ? html` ${ic('swap')}` : ''}${orphan ? html` ${ic('alert')}` : ''}${flag ? html` ${ic('clock')}` : ''}</span>
        <span class="blk-n">${V.client(site.clientId).short}</span><span class="blk-c">${site.code}<span class="blk-x"> · ${site.address}</span></span></button>`;
    };
    const lane = (e) => {
      const abs = V.absenceOf(e.id, date);
      const list = V.empDay(e.id, date);
      const load = V.loadOf(e.id, date);
      return html`<div class="lane ${abs ? 'absent' : ''}">
        <div class="lane-head">
          ${V.avatar(e.name)}<div class="lane-who"><b>${V.lk.person(e.id)}</b><span>${e.mode === 'van' ? html`${ic('truck')} ${e.vehicle}` : html`${ic('walk')} пешеходец`} · ${V.region(e.region).name.replace('София – ', '')}</span>
          ${abs ? V.chip(`${abs.type} ${D.fmtShort(abs.from)}–${D.fmtShort(abs.to)}`, 'danger', 'medical') : html`<span class="lane-load">${V.bar(load.ratio)}<em>${pctOf(load.ratio)}</em></span>`}
          <span class="lane-acts">${!abs && can ? html`<button class="lane-abs" data-act="absence-new" data-emp="${e.id}">Отсъства</button>` : ''}${V.canView('people') ? html`<a class="lane-abs lane-list" href="${V.href('/office/people/' + e.id)}" aria-label="Списък на посещенията на ${e.name}">Списък</a>` : ''}</span></div>
        </div>
        <div class="lane-track" style="width:${width}px">${list.map((v) => block(v, e.id))}</div></div>`;
    };
    const unToday = un.filter((v) => v.date === date);
    const tab = (k, label, n) => html`<button class="panel-tab ${panel === k ? 'on' : ''}" role="tab" aria-selected="${panel === k ? 'true' : 'false'}" data-act="q" data-q="${V.qbtn({ panel: k })}">${label}${n != null ? html` <span class="${n ? 'badge-in' : 'count'}">${n}</span>` : ''}</button>`;
    return html`${V.pageHead('График', { area: 'plan', sub: 'Кой къде е днес и утре · отсъствия и преразпределяне', actions: can ? html`<button class="btn" data-act="absence-new">${ic('medical')} Ново отсъствие</button>` : '' })}
      ${planTabs('board')}
      <div class="board-bar">
        <div class="seg">${days.map((d) => html`<button class="seg-i ${date === d ? 'on' : ''}" data-act="q" data-q="${V.qbtn({ date: d === D.today() ? '' : d })}">${dayName(d)} · ${D.DOW_SHORT[D.dow(d)]} ${D.fmtShort(d)}</button>`)}</div>
        <div class="seg">${[['', 'София — всички'], ['sof-e', 'Изток'], ['sof-w', 'Запад']].map(([k, l]) => html`<button class="seg-i ${region === k ? 'on' : ''}" data-act="q" data-q="${V.qbtn({ region: k })}">${l}</button>`)}</div>
        <select name="emp" data-change="q" aria-label="Екип">${[['', 'Екип: всички']].concat(DATA().boardLanes.map((id) => [id, V.emp(id).name])).map(([k, l]) => html`<option value="${k}" ${empF === k ? 'selected' : ''}>${l}</option>`)}</select>
        ${focusLabel ? html`<span class="focus-chip">${ic('eye')} Само ${focusLabel} · ${V.pl(focusN, 'посещение', 'посещения')} за деня <button class="link-btn" data-act="q" data-q="${V.qbtn({ site: '', client: '' })}" aria-label="Махни филтъра">${ic('x')} махни</button></span>` : ''}
        <span class="muted small">${V.dayVisits(date).filter((v) => !V.cancelOf(v)).length} посещения · в прототипа графикът е попълнен за ${D.fmtShort(days[0])} и ${D.fmtShort(days[1])}</span>
        <span class="top-spacer"></span>
        ${can ? html`<button class="btn btn-sm ${moving ? 'btn-primary' : ''}" data-act="move-toggle" aria-pressed="${moving ? 'true' : 'false'}">${ic('swap')} Местене на посещения</button>` : ''}
        <div class="seg seg-sm"><button class="seg-i" data-act="board-zoom" data-d="-0.25" aria-label="Намали мащаба">${ic('minus')} Мащаб</button><button class="seg-i" data-act="board-zoom" data-d="0.25" aria-label="Увеличи мащаба">${ic('plus')}</button></div>
      </div>
      ${moving ? html`<div class="move-bar" role="status">${ic('swap')}<b>Местене на посещения</b><span>Докоснете посещенията, които да се преместят. Избрани: <b>${pickedIds.length}</b></span><span class="top-spacer"></span><button class="btn btn-sm btn-primary" data-act="reassign-open" data-ids="${pickedIds.join(',')}" ${pickedIds.length ? '' : 'disabled'}>Премести към</button><button class="btn btn-sm" data-act="move-toggle">Отказ</button></div>` : ''}
      <div class="board-wrap with-panel ${panel === 'visit' && vsel ? 'visit-sheet' : ''}">
        <div class="board" data-keep-scroll="board">
          <div class="board-inner" style="--ppm:${ppm}">
            <div class="lane lane-axis"><div class="lane-head"></div><div class="lane-track axis" style="width:${width}px">${hours.map((h) => html`<span class="hr" style="left:${(h * 60 - V.BOARD_START) * ppm}px">${String(h).padStart(2, '0')}:00</span>`)}</div></div>
            ${unToday.length ? html`<div class="lane lane-un"><div class="lane-head"><span class="avatar" style="background:var(--danger)">!</span><div class="lane-who"><b>Без изпълнител</b><span>${V.pl(unToday.length, 'посещение', 'посещения')}</span></div></div><div class="lane-track" style="width:${width}px">${unToday.map((v) => block(v, null))}</div></div>` : ''}
            ${lanes.map(lane)}
          </div>
        </div>
        <aside class="board-panel" aria-label="Страничен панел">
          ${panel === 'visit' && vsel ? html`<button class="icon-btn panel-close" data-act="q" data-q="${V.qbtn({ visit: '', panel: 'unassigned' })}" aria-label="Затвори информацията за посещението">${ic('x')}</button>` : ''}
          <div class="panel-tabs" role="tablist">${tab('unassigned', 'Неразпределени', un.length)}${tab('impacted', 'Засегнати', imp.length)}${tab('visit', 'Информация за посещение')}</div>
          ${panel === 'impacted' ? impactedPanel(imp) : panel === 'visit' ? visitPanel(vsel) : unassignedPanel(un)}
        </aside>
      </div>
      <div class="legend board-legend"><span><i class="lg st-planned"></i>предстои</span><span><i class="lg st-in_progress"></i>${ic(V.statusIcon('in_progress'))} в процес</span><span><i class="lg st-verified"></i>${ic(V.statusIcon('verified'))} потвърдено</span><span><i class="lg joint"></i>${ic('users')} съвместно (двама)</span><span>${ic('swap')} сменен изпълнител</span><span>${ic('alert')} без изпълнител</span><span>${ic('clock')} договорът е изтекъл или изтича</span><span class="legend-note">${ic('list')} Малък блок? „Списък“ в реда на служителя показва същите посещения като редове.</span></div>`;
  });

  function unassignedPanel(un) {
    const can = V.canEdit('plan');
    return html`<div class="panel-b">${un.length ? html`<p class="small">Посещения без назначен служител. Не изчезват, докато не бъдат назначени.</p>${un.map((v) => { const site = V.site(v.code); return html`<div class="un-item">
        <div><b>${dayName(v.date)}, ${D.fmtShort(v.date)} · ${T.f(v.start)}–${T.f(v.start + v.dur)}</b><span>${V.lk.siteName(site)}</span>${v.request ? html`<span class="muted">${v.request}</span>` : ''}</div>
        <div class="un-a">${can ? html`<button class="btn btn-sm btn-primary" data-act="reassign-open" data-ids="${v.id}">Назначи</button>` : ''}<button class="btn btn-sm" data-act="q" data-q="${V.qbtn({ panel: 'visit', visit: v.id, date: v.date === D.today() ? '' : v.date })}">Преглед</button></div></div>`; })}` : V.empty('Няма неразпределени посещения.', 'checkCircle')}
      ${can ? '' : V.roNote('Назначаването е само за преглед')}</div>`;
  }

  function visitPanel(v) {
    if (!v) return html`<div class="panel-b">${V.empty('Изберете посещение от графика („Преглед“), за да видите подробности тук. Списъците „Неразпределени“ и „Засегнати“ остават в съседните табове.')}</div>`;
    const site = V.site(v.code);
    const st = v.kind === 'sched' ? V.schedStatus(v) : V.effStatus(v);
    const team = V.assigneesOf(v);
    const moved = V.S.assign[v.id];
    const pol = V.policyFor(site).eff;
    const flag = V.contractFlagOn(site, v.date);
    return html`<div class="panel-b">
        <h3 class="panel-title">${T.f(v.start)}–${T.f(v.start + v.dur)} · ${V.client(site.clientId).short}</h3>
        <div class="muted">${V.lk.site(site.code, html`<span class="mono">${site.code}</span> · ${site.address}`)} · ${D.fmt(v.date)}</div>
        <div class="row-chips">${V.statusChip(st)} ${team.length > 1 ? V.chip('Съвместно · двама', 'violet', 'users') : ''} ${flag ? V.chip(V.CONTRACT_FLAG[flag], 'warn', 'clock') : ''}</div>
        ${V.kv([
          ['Изпълнител', html`${team.length ? team.map((e) => html`<div>${V.lk.person(e)}${V.absenceOf(e, v.date) ? html` ${V.chip('отсъства', 'danger')}` : ''}</div>`) : html`<span class="danger-text">няма назначен</span>`}`],
          ['Вариант', V.variantName(v.variant)],
          ['Доказване', `${V.POLICY_LABELS.presence[pol.presence]} · ${V.POLICY_LABELS.confirm[pol.confirm]}`],
          v.request ? ['Заявка', v.request] : null,
        ])}
        ${team.length > 1 ? html`<div class="callout violet small">${ic('users')}<div>Съвместно посещение: и двамата го виждат в „График“ на телефона си и всеки отчита пристигането си сам.</div></div>` : ''}
        ${moved ? html`<div class="callout small">${ic('swap')}<div>Сменен изпълнител на ${moved.at}: ${moved.from.length ? moved.from.map((e) => V.emp(e).short).join(', ') : 'без изпълнител'} → ${(moved.to.length ? moved.to.map((e) => V.emp(e).short).join(', ') : 'без изпълнител')}${moved.reason ? ` (${moved.reason})` : ''}.</div></div>` : ''}
        <div class="stack-sm"><a class="btn btn-primary btn-block" href="${V.href('/office/visits/' + v.id)}">${ic('external')} Отвори цялата страница</a>
          ${V.canChangeVisit(v) && V.canEdit('plan') ? html`<button class="btn btn-block" data-act="move-open" data-id="${v.id}">${ic('swap')} Премести</button>${team.length ? html`<button class="btn btn-block" data-act="unassign" data-id="${v.id}">${ic('undo')} Върни в неразпределени</button>` : ''}` : ''}</div>
        ${V.cancelOf(v) ? html`<div class="callout small">${ic('stop')}<div>Отменено на ${V.cancelOf(v).at}: ${V.cancelOf(v).reason}. Посещението остава в историята на обекта.</div></div>` : ''}
      </div>`;
  }

  // „Премести…“: ден и служител в един диалог, с преглед на застъпванията (D-20)
  V.act('move-open', (d) => {
    if (V.denied('plan')) return;
    const v = V.visit(d.id);
    V.U.form = { id: v.id, date: v.date, to: V.assigneesOf(v)[0] || '', reason: '' };
    V.openModal('move', { id: v.id });
  });
  V.formRules.move = (f) => { const v = V.visit(f.id); return !!v && (f.date !== v.date || (f.to || '') !== (V.assigneesOf(v)[0] || '')); };
  V.modals['move'] = ({ id }) => {
    const v = V.visit(id), site = V.site(v.code), f = V.U.form;
    const conflicts = V.moveConflicts(v, f.date, f.to);
    const team = V.assigneesOf(v);
    return {
      title: `Премести посещение · ${site.code}`, icon: 'swap',
      body: html`<p class="muted">${V.siteName(site)} · ${T.f(v.start)}–${T.f(v.start + v.dur)} · сега: ${dayName(v.date).toLowerCase()}, ${D.fmt(v.date)} · ${team.length ? team.map((e) => V.emp(e).short).join(', ') : 'без изпълнител'}</p>
        <div class="lbl">Ден</div>
        <div class="seg" role="radiogroup" aria-label="Ден">${V.BOARD_DATES().map((d) => html`<label class="seg-i ${f.date === d ? 'on' : ''}"><input type="radio" name="date" value="${d}" data-change="form" data-rerender ${f.date === d ? 'checked' : ''}>${dayName(d)} · ${D.DOW_SHORT[D.dow(d)]} ${D.fmtShort(d)}</label>`)}</div>
        <label class="field"><span class="lbl">Служител</span><select name="to" data-change="form" data-rerender><option value="" ${f.to ? '' : 'selected'}>Без изпълнител (в „Неразпределени“)</option>${DATA().boardLanes.map((e) => html`<option value="${e}" ${f.to === e ? 'selected' : ''}>${V.emp(e).name} · ${pctOf(V.loadOf(e, f.date).ratio)} за деня</option>`)}</select></label>
        ${f.to ? (conflicts.length ? html`<div class="callout warn small">${ic('alert')}<div><b>Застъпване при ${V.emp(f.to).short}:</b> ${conflicts.join(' · ')}. Можете да потвърдите въпреки това.</div></div>` : html`<div class="callout ok small">${ic('check')}<div>Без застъпвания при ${V.emp(f.to).short} за този ден.</div></div>`) : html`<div class="callout small">${ic('info')}<div>Посещението ще чака в „Неразпределени“, докато не бъде назначено.</div></div>`}
        <label class="field"><span class="lbl">Причина (по желание)</span><input name="reason" value="${f.reason}" data-input="form" placeholder="напр. по молба на клиента"></label>
        <div class="callout info small">${ic('info')}<div>Променя се само това посещение. Планът на обекта не се променя. В прототипа графикът е попълнен за днес и утре.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="move-do" data-enable-if="move" disabled>${ic('check')} Премести</button>`,
    };
  };
  V.act('move-do', () => {
    if (V.denied('plan')) return;
    const f = V.U.form;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.moveVisit(f.id, { date: f.date, to: f.to || '', reason: f.reason }); }, { silent: true });
    if (!res.ok) { V.render(); V.toast('Не е преместено', { kind: 'warn', sub: res.reasons.join(' · ') }); return; }
    V.toast('Посещението е преместено', { kind: 'ok', sub: `${dayName(res.date)}, ${D.fmt(res.date)} · ${res.to.length ? V.emp(res.to[0]).short : 'в „Неразпределени“'}` });
    if (V.path() === '/office/plan/board') V.setQuery({ date: res.date === D.today() ? '' : res.date, panel: res.to.length ? 'visit' : 'unassigned', visit: f.id, emp: q().emp && res.to.length && q().emp !== res.to[0] ? res.to[0] : q().emp || '' }); // филтърът по служител следва посещението, за да се вижда къде е отишло
    else V.render();
  });
  V.act('unassign', (d) => {
    if (V.denied('plan')) return;
    let res;
    V.commit(() => { res = V.unassignVisit(d.id); }, { silent: true });
    if (!res.ok) { V.render(); V.toast('Не е върнато', { kind: 'warn', sub: res.reasons.join(' · ') }); return; }
    V.toast('Върнато в „Неразпределени“', { kind: 'info', sub: 'Посещението не е изтрито и чака да бъде назначено.' });
    if (V.path() === '/office/plan/board') V.setQuery({ panel: 'unassigned' }); else V.render();
  });

  function impactedPanel(imp) {
    const sel = V.U.boardSel;
    const absences = V.S.absences;
    const can = V.canEdit('plan');
    if (!absences.length) return html`<div class="panel-b">${V.empty('Няма записани отсъствия. Когато служител отсъства, тук се събират посещенията му, за да бъдат преразпределени.')}${can ? html`<button class="btn btn-block" data-act="absence-new">${ic('medical')} Ново отсъствие</button>` : ''}</div>`;
    const byDate = {};
    imp.forEach((x) => (byDate[x.v.date] = byDate[x.v.date] || []).push(x));
    const nSel = imp.filter((x) => sel[x.v.id]).length;
    const done = V.S.audit.filter((x) => x.kind === 'reassign').slice(0, 3);
    return html`<div class="panel-b">
        ${absences.map((a) => html`<div class="abs-card">${ic('medical')}<div><b>${V.lk.person(a.emp)}</b><span>${a.type} ${D.fmt(a.from)} – ${D.fmt(a.to)}${a.note ? ' · ' + a.note : ''}</span></div></div>`)}
        ${!imp.length ? html`<div class="callout ok small">${ic('checkCircle')}<div><b>0 засегнати остават.</b> Всички посещения имат изпълнител. Първоначалният изпълнител е записан в историята на всяко посещение.</div></div>` : html`
        <p class="small"><b>${V.pl(imp.length, 'посещение остава', 'посещения остават')} без изпълнител.</b> Изберете кои да преразпределите — наведнъж или на части.</p>
        ${Object.entries(byDate).map(([date, list]) => html`<div class="imp-group">
          <label class="imp-gh"><input type="checkbox" data-change="imp-sel-group" data-date="${date}" ${list.every((x) => sel[x.v.id]) ? 'checked' : ''} ${can ? '' : 'disabled'}> <b>${dayName(date)}, ${D.fmt(date)}</b> <span class="muted">(${list.length})</span></label>
          ${list.map((x) => { const v = x.v; const site = V.site(v.code); const team = V.assigneesOf(v); const joint = team.length > 1; return html`<div class="imp-row ${sel[v.id] ? 'on' : ''}">
            <input type="checkbox" id="imp-${v.id}" data-change="imp-sel" data-id="${v.id}" ${sel[v.id] ? 'checked' : ''} ${can ? '' : 'disabled'} aria-label="Избери посещението в ${T.f(v.start)}">
            <label class="imp-t" for="imp-${v.id}">${T.f(v.start)}</label>
            <span class="imp-b"><label for="imp-${v.id}"><b>${V.client(site.clientId).short}</b> · ${site.address}</label>${joint ? html`<em class="violet-text">${ic('users')} съвместно с ${team.filter((e) => e !== x.absence.emp).map((e) => V.emp(e).short).join(', ')} — заменя се само ${V.emp(x.absence.emp).short}</em>` : ''}
              <button class="link-btn" data-act="q" data-q="${V.qbtn({ panel: 'visit', visit: v.id, date: v.date === D.today() ? '' : v.date })}">Преглед</button></span>
            <span class="imp-d">${v.dur} мин</span></div>`; })}
        </div>`)}`}
        ${done.map((x) => html`<p class="muted small">${x.at}: ${x.what}</p>`)}
      </div>
      ${imp.length ? html`<div class="panel-f">${can ? html`<button class="btn btn-primary btn-block" data-act="reassign-open" ${nSel ? '' : 'disabled'}>${ic('reassign')} Преразпредели избраните (${nSel})</button>
        <button class="btn btn-sm btn-ghost" data-act="imp-all">${nSel === imp.length ? 'Изчисти избора' : `Избери всички (${imp.length})`}</button>` : V.roNote('Преразпределянето е само за преглед')}</div>` : ''}`;
  }
  V.onChange('imp-sel', (el) => { V.U.boardSel[el.dataset.id] = el.checked; boardRemember(); V.render(); });
  V.onChange('imp-sel-group', (el) => { V.impacted().filter((x) => x.v.date === el.dataset.date).forEach((x) => (V.U.boardSel[x.v.id] = el.checked)); boardRemember(); V.render(); });
  V.act('imp-all', () => { const imp = V.impacted(); const all = imp.every((x) => V.U.boardSel[x.v.id]); V.U.boardSel = {}; if (!all) imp.forEach((x) => (V.U.boardSel[x.v.id] = true)); boardRemember(); V.render(); });

  // ---------------------------------------------------------------- Смяна на изпълнител: един диалог с натовареност и застъпвания преди потвърждение
  const absentIn = (v) => V.assigneesOf(v).filter((e) => V.absenceOf(e, v.date));
  /** Кого заменяме в посещението: отсъстващия; иначе избрания във формата; иначе единствения изпълнител. */
  const replacedIn = (v, form) => { const team = V.assigneesOf(v); const abs = absentIn(v); if (abs.length) return abs; if (!team.length) return []; return [team.includes(form.replace) ? form.replace : team[0]]; };
  function reassignPlan(ids, form) {
    const visits = ids.map((id) => V.visit(id)).filter(Boolean).sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1));
    const dates = Array.from(new Set(visits.map((v) => v.date)));
    const out = new Set();
    visits.forEach((v) => replacedIn(v, form).forEach((e) => out.add(e)));
    const regions = {};
    visits.forEach((v) => { const r = V.site(v.code).regionId; regions[r] = (regions[r] || 0) + 1; });
    const cands = DATA().boardLanes.filter((id) => !out.has(id) && !dates.some((d) => V.absenceOf(id, d))).map((id) => {
      const rows = dates.map((date) => {
        const before = V.empDay(id, date);
        const mine = visits.filter((v) => v.date === date);
        const already = mine.filter((v) => V.assigneesOf(v).includes(id));
        const added = mine.filter((v) => !already.includes(v));
        const after = before.concat(added);
        const l0 = V.loadOf(id, date, before), l1 = V.loadOf(id, date, after);
        const conflicts = already.map((v) => `вече е в екипа на посещението в ${T.f(v.start)}`);
        V.overlaps(after).filter(([x, y]) => added.includes(x) || added.includes(y)).forEach(([x, y]) => conflicts.push(`застъпване: ${T.f(x.start)} ${V.client(V.site(x.code).clientId).short} и ${T.f(y.start)} ${V.client(V.site(y.code).clientId).short}`));
        if (l1.ratio > 1) conflicts.push(`над дневния капацитет (${pctOf(l1.ratio)})`);
        return { date, l0, l1, conflicts, added: added.length };
      });
      const e = V.emp(id);
      return { id, e, rows, conflicts: rows.reduce((s, r) => s + r.conflicts.length, 0), sameRegion: regions[e.region] || 0, max: Math.max(...rows.map((r) => r.l1.ratio)) };
    }).sort((a, b) => (a.conflicts ? 1 : 0) - (b.conflicts ? 1 : 0) || b.sameRegion - a.sameRegion || a.max - b.max);
    return { visits, dates, cands, out: Array.from(out) };
  }
  V.act('reassign-open', (d) => {
    if (V.denied('plan')) return;
    const ids = d.ids ? d.ids.split(',') : V.impacted().filter((x) => V.U.boardSel[x.v.id]).map((x) => x.v.id);
    if (!ids.length) { V.toast('Изберете поне едно посещение', { kind: 'warn' }); return; }
    V.U.form = { target: '', replace: '' };
    V.openModal('reassign', { ids });
  });
  V.formRules.reassign = (f) => !!f.target;
  V.modals['reassign'] = ({ ids }) => {
    const f = V.U.form;
    const P = reassignPlan(ids, f);
    const single = P.visits.length === 1 ? P.visits[0] : null;
    const chooseWho = single && !absentIn(single).length && V.assigneesOf(single).length > 1;
    const cur = P.cands.find((c) => c.id === f.target);
    const byDate = {};
    P.visits.forEach((v) => (byDate[v.date] = byDate[v.date] || []).push(v));
    return {
      title: P.out.length ? `Смяна на изпълнител · ${V.pl(P.visits.length, 'посещение', 'посещения')}` : `Назначаване · ${V.pl(P.visits.length, 'посещение', 'посещения')}`, icon: 'reassign', size: 'modal-lg',
      body: html`${Object.entries(byDate).map(([date, list]) => html`<div class="lbl">${dayName(date)}, ${D.fmt(date)} · ${list.length}</div><ul class="plain re-list">${list.map((v) => { const site = V.site(v.code); const team = V.assigneesOf(v); const rep = replacedIn(v, f); const stay = team.filter((e) => !rep.includes(e)); return html`<li><b>${T.f(v.start)}–${T.f(v.start + v.dur)}</b> ${V.siteName(site)}${stay.length ? html` <span class="violet-text">${ic('users')} съвместно с ${stay.map((e) => V.emp(e).short).join(', ')} — заменя се само ${rep.map((e) => V.emp(e).short).join(', ')}</span>` : ''}</li>`; })}</ul>`)}
        <div class="callout info small">${ic('info')}<div><b>Променя се само изпълнителят за тези дати. Планът на обекта не се променя.</b><br><span class="small">Първоначалният изпълнител остава в историята на всяко посещение. Новият изпълнител вижда посещенията в „График“ на телефона си.</span></div></div>
        ${chooseWho ? html`<label class="field"><span class="lbl">Кого заменяте</span><select name="replace" data-change="form" data-rerender>${V.assigneesOf(single).map((e) => html`<option value="${e}" ${replacedIn(single, f)[0] === e ? 'selected' : ''}>${V.emp(e).name}</option>`)}</select></label>` : ''}
        <div class="lbl">Кой поема · натовареност преди → след и застъпвания</div>
        <div class="cand-list" role="radiogroup" aria-label="Кой поема">${P.cands.map((c) => html`<label class="cand ${f.target === c.id ? 'on' : ''} ${c.conflicts ? 'bad' : ''}">
          <input type="radio" name="target" value="${c.id}" data-change="form" data-rerender ${f.target === c.id ? 'checked' : ''}>
          <span class="cand-who"><b>${c.e.name}</b><span>${V.region(c.e.region).name.replace('София – ', '')} · ${c.e.mode === 'van' ? c.e.vehicle : 'пешеходец'}</span></span>
          <span class="cand-load">${c.rows.map((r) => html`<span class="cand-day"><em>${dayName(r.date).toLowerCase()}</em>${V.bar(r.l1.ratio)}<span class="nowrap">${pctOf(r.l0.ratio)} → <b>${pctOf(r.l1.ratio)}</b></span></span>`)}</span>
          <span class="cand-c">${c.conflicts ? c.rows.flatMap((r) => r.conflicts.map((t) => html`<span class="danger-text">${ic('alert')} ${P.dates.length > 1 ? dayName(r.date).toLowerCase() + ': ' : ''}${t}</span>`)) : html`<span class="ok-text">${ic('check')} без застъпвания</span>`}</span>
        </label>`)}</div>
        ${P.cands.length ? '' : html`<p class="danger-text">Няма свободен служител за тези дати.</p>`}
        ${cur && cur.conflicts ? html`<div class="callout warn small">${ic('alert')}<div>При ${cur.e.name} има ${V.pl(cur.conflicts, 'конфликт', 'конфликта')}. Можете да потвърдите въпреки това или да разделите посещенията между двама души (изберете по-малко посещения наведнъж).</div></div>` : ''}`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="reassign-do" data-ids="${ids.join(',')}" data-enable-if="reassign" disabled>${ic('check')} ${cur ? (cur.conflicts ? `Потвърди въпреки конфликтите → ${cur.e.short}` : `Потвърди → ${cur.e.short}`) : 'Изберете кой поема'}</button>`,
    };
  };
  V.act('reassign-do', (d) => {
    V.U.movePick = {};
    if (V.denied('plan')) return;
    const f = V.U.form;
    const ids = d.ids.split(',');
    const target = f.target;
    if (!target) return;
    const visits = ids.map((id) => V.visit(id)).filter(Boolean);
    const who = new Set([target]);
    let absId = 'manual';
    V.U.modal = null;
    V.commit((S) => {
      visits.forEach((v) => {
        const from = V.assigneesOf(v).slice();
        const rep = replacedIn(v, f);
        const abs = rep.map((e) => V.absenceOf(e, v.date)).filter(Boolean)[0];
        if (abs) absId = abs.id;
        const to = from.length ? Array.from(new Set(from.map((x) => (rep.includes(x) ? target : x)))) : [target];
        const reason = abs ? `преразпределено поради отсъствие: ${abs.type.toLowerCase()} — ${V.emp(abs.emp).short}` : from.length ? 'ръчна смяна от офиса' : 'назначено посещение без изпълнител';
        S.assign[v.id] = { to, from, at: V.nowStamp(), reason, by: V.roleLabel() };
        rep.forEach((x) => who.add(x));
      });
      S.audit.unshift({ at: V.nowStamp(), who: V.roleLabel(), what: `${V.pl(visits.length, 'посещение е преназначено', 'посещения са преназначени')} на ${V.emp(target).name}`, ref: 'absence:' + absId, kind: 'reassign' });
    });
    V.U.boardSel = {};
    const left = V.impacted().length;
    V.toast(`${V.pl(visits.length, 'посещение е преназначено', 'посещения са преназначени')} на ${V.emp(target).short}`, { sub: `Променен е само изпълнителят; планът на обекта не е пипан.${V.S.absences.length ? ` Остават ${left} засегнати.` : ''}` });
  });

  // ---------------------------------------------------------------- Отсъствия
  V.act('absence-new', (d) => { if (V.denied('plan')) return; V.U.form = { emp: d.emp || '', type: 'Болничен', from: D.today(), to: D.today(), note: '' }; V.openModal('absence'); });
  V.formRules.absence = (f) => !!f.emp && f.to >= f.from;
  V.modals['absence'] = () => {
    const f = V.U.form;
    const days = [D.today(), D.tomorrow()];
    const n = f.emp ? DATA().sched.filter((v) => v.date >= f.from && v.date <= f.to && V.assigneesOf(v).includes(f.emp)).length : null;
    return {
      title: 'Ново отсъствие', icon: 'medical',
      body: html`<div class="grid two tight">
        <label class="field"><span class="lbl">Служител *</span><select name="emp" data-change="form" data-rerender><option value="">— изберете —</option>${DATA().boardLanes.map((id) => html`<option value="${id}" ${f.emp === id ? 'selected' : ''}>${V.emp(id).name}</option>`)}</select></label>
        <label class="field"><span class="lbl">Вид</span><select name="type" data-change="form">${['Болничен', 'Платен отпуск', 'Неплатен отпуск', 'Друго'].map((t) => html`<option ${f.type === t ? 'selected' : ''}>${t}</option>`)}</select></label>
        <label class="field"><span class="lbl">От</span><select name="from" data-change="form" data-rerender>${days.map((x) => html`<option value="${x}" ${f.from === x ? 'selected' : ''}>${D.fmt(x)} (${dayName(x).toLowerCase()})</option>`)}</select></label>
        <label class="field"><span class="lbl">До</span><select name="to" data-change="form" data-rerender>${days.map((x) => html`<option value="${x}" ${f.to === x ? 'selected' : ''}>${D.fmt(x)} (${dayName(x).toLowerCase()})</option>`)}</select></label></div>
        <label class="field"><span class="lbl">Бележка</span><input name="note" value="${f.note}" data-input="form" placeholder="по желание"></label>
        ${f.to < f.from ? html`<p class="danger-text small">Крайната дата е преди началната.</p>` : ''}
        <div class="callout info small">${ic('info')}<div>${n == null ? 'След запис ще видите посещенията на служителя за периода, групирани по дни, за да ги преразпределите.' : html`<b>${V.pl(n, 'посещение', 'посещения')}</b> на ${V.emp(f.emp).short} за периода ще останат без изпълнител и ще се покажат в „Планиране › Засегнати“. Нищо не се преназначава автоматично.`} В прототипа графикът е попълнен за днес и утре.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="absence-save" data-enable-if="absence" disabled>${ic('check')} Запиши и покажи засегнатите</button>`,
    };
  };
  V.act('absence-save', () => {
    if (V.denied('plan')) return;
    const f = Object.assign({}, V.U.form);
    if (!f.emp || f.to < f.from) return;
    V.U.modal = null;
    V.U.form = {};
    V.U.boardSel = {};
    V.commit((S) => {
      S.absences.push({ id: 'a' + (S.absences.length + 1), emp: f.emp, type: f.type, from: f.from, to: f.to, note: f.note, at: V.nowStamp() });
      V.audit(`Отсъствие: ${V.emp(f.emp).name}, ${f.type.toLowerCase()} ${D.fmt(f.from)}–${D.fmt(f.to)}`, 'absence');
    }, { silent: true });
    const n = V.impacted().filter((x) => x.absence.emp === f.emp).length;
    V.toast(`Отсъствието е записано · ${V.pl(n, 'засегнато посещение', 'засегнати посещения')}`, { kind: 'warn', sub: n ? 'Изберете ги в панела „Засегнати“ и ги преразпределете.' : 'Няма посещения за преразпределяне.' });
    V.go(V.url('/office/plan/board', { date: f.from === D.today() ? '' : f.from, panel: 'impacted' }));
  });
  V.act('absence-del', (d) => {
    if (V.denied('plan')) return;
    V.commit((S) => { S.absences = S.absences.filter((a) => a.id !== d.id); V.audit('Отсъствието е отменено', 'absence'); });
    V.toast('Отсъствието е отменено', { kind: 'info', sub: 'Вече направените смени на изпълнител остават.' });
  });
  V.views.absences = () => V.officeShell('plan', () => {
    const imp = V.impacted();
    const can = V.canEdit('plan');
    return html`${V.pageHead('График', { area: 'plan', sub: 'Отсъствия, въведени от офиса', actions: can ? html`<button class="btn btn-primary" data-act="absence-new">${ic('plus')} Ново отсъствие</button>` : '' })}
      ${planTabs('absences')}
      ${V.S.absences.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Служител</th><th>Вид</th><th>Период</th><th>Бележка</th><th>Засегнати посещения</th><th></th></tr></thead><tbody>
        ${V.S.absences.map((a) => { const left = imp.filter((x) => x.absence.id === a.id); return html`<tr><td>${V.lk.person(a.emp)}</td><td>${a.type}</td><td class="nowrap">${D.fmt(a.from)} – ${D.fmt(a.to)}</td><td class="small">${a.note || '—'}<div class="muted">записано на ${a.at}</div></td>
          <td>${left.length ? html`${V.chip(`${left.length} без изпълнител`, 'danger')} <a href="${V.href('/office/plan/board', { date: left[0].v.date === D.today() ? '' : left[0].v.date, panel: 'impacted' })}">Преразпредели ${ic('chevR')}</a>` : V.chip('всички са покрити', 'ok', 'check')}</td>
          <td>${can ? html`<button class="btn btn-sm btn-ghost" data-act="absence-del" data-id="${a.id}">Отмени отсъствието</button>` : ''}</td></tr>`; })}</tbody></table></div>` : html`<section class="card"><div class="card-b">${V.empty('Няма записани отсъствия.')}</div></section>`}
      <p class="muted small">В първата версия отсъствията се въвеждат от офиса. Заявяване от самия служител е предвидено за по-късен етап.</p>`;
  });

  // ---------------------------------------------------------------- Седмица: обобщена натовареност по служител и ден
  V.views.week = () => V.officeShell('plan', () => {
    const today = D.today();
    const mon = D.add(today, -((D.dow(today) + 6) % 7));
    const days = [0, 1, 2, 3, 4].map((i) => D.add(mon, i));
    const lanes = DATA().boardLanes.map((id) => V.emp(id));
    return html`${V.pageHead('График', { area: 'plan', sub: `Седмица ${D.fmtShort(days[0])} – ${D.fmt(days[4])} · обобщена натовареност` })}
      ${planTabs('week')}
      <div class="table-wrap"><table class="table week-table"><thead><tr><th>Служител</th>${days.map((d) => html`<th class="c ${d === today ? 'is-today' : ''}">${D.DOW_SHORT[D.dow(d)]} ${D.fmtShort(d)}${d === today ? ' · днес' : ''}</th>`)}</tr></thead><tbody>
        ${lanes.map((e) => html`<tr><td>${V.lk.person(e.id)}<div class="muted small">${V.region(e.region).name.replace('София – ', '')} · ${e.mode === 'van' ? e.vehicle : 'пешеходец'}</div></td>
          ${days.map((d) => { const list = V.dayOf(e.id, d); const load = V.loadOf(e.id, d, list); const abs = V.absenceOf(e.id, d); const inner = abs ? html`${V.chip(abs.type, 'danger', 'medical')}<span class="small danger-text">${list.length} без изпълнител</span>` : html`<b>${pctOf(load.ratio)}</b>${V.bar(load.ratio)}<span class="small muted">${V.pl(list.length, 'посещение', 'посещения')}</span>`; return html`<td class="c wk ${d === today ? 'is-today' : ''}">${d >= today ? html`<a class="wk-cell" href="${V.href('/office/plan/board', { date: d === today ? '' : d, region: e.region })}">${inner}</a>` : html`<span class="wk-cell">${inner}</span>`}</td>`; })}</tr>`)}
      </tbody></table></div>
      <p class="muted small">Натовареност = време на обект + придвижване спрямо 8-часов ден. Клетките за днес и утре водят към таблото за деня. Екип София; в прототипа другите региони нямат дневен график.</p>`;
  });

  // ================================================================ Проверка
  const EV_STATE = { present: ['налично', 'ok'], missing: ['липсва', 'danger'], not_required: ['не се изисква', 'muted'] };
  const evList = (v) => { const ev = V.evidenceOf(v); return ev ? html`<div class="ev-list">${ev.map((x) => html`<div class="ev ev-${x.state} ${x.ok ? '' : 'ev-bad'}"><span class="ev-l">${x.label}</span>${V.chip(EV_STATE[x.state][0], EV_STATE[x.state][1])}${x.state === 'present' && !x.ok ? V.chip('не отговаря на правилата', 'warn', 'alert') : ''}<span class="ev-d">${x.detail}</span></div>`)}</div>` : ''; };
  V.reviewButtons = (id) => html`<button class="btn btn-primary" data-act="review-open" data-id="${id}" data-kind="approve">${ic('check')} Одобри — фактурира се</button><button class="btn btn-danger-ghost" data-act="review-open" data-id="${id}" data-kind="reject">${ic('x')} Отхвърли — не се фактурира</button>`;
  // Проблем, съобщен от приложението на служителя („Проблем на обекта“): офисът само го отбелязва като видян
  V.problemButtons = (id) => html`<button class="btn btn-primary" data-act="problem-ack" data-id="${id}">${ic('check')} Видяно — остава неизпълнено</button>`;
  V.problemNote = (v) => { const f = V.fieldProblem(v); if (!f) return ''; return html`<div class="callout warn small">${ic('alert')}<div><b>Съобщено от приложението на служителя: ${f.problem}</b>${f.by && V.emp(f.by) ? html` · ${V.emp(f.by).short}` : ''} · ${T.fs(f.at)} · със снимка (симулирана)<br>Посещението не е извършено и не се фактурира. Пренасрочването не е част от прототипа.${f.handled ? html`<br>Видяно от ${f.handled.who} на ${f.handled.at}.` : ''}</div></div>`; };
  V.act('problem-ack', (d) => {
    if (V.denied('review')) return;
    let res;
    V.commit(() => { res = V.ackProblem(d.id); });
    if (res.ok) V.toast('Отбелязано като видяно — посещението остава неизпълнено', { kind: 'info', sub: 'Записано е в историята на посещението.' });
    else V.toast('Не е записано', { kind: 'warn', sub: res.reasons.join(' · ') });
  });
  // Количества, коригирани от служителя: офисът ги вижда като „по план → извършено“ и отбелязва, че ги е видял
  V.qtyNote = (v) => { const ch = V.qtyChanges(v); if (!ch.length) return ''; return html`<div class="callout warn small">${ic('edit')}<div><b>Коригирани количества от служителя</b><ul class="plain">${ch.map((l) => html`<li>${l.name}: по план ${V.num(l.planned, l.unit === 'бр.' ? 0 : 1)} ${l.unit} → извършено <b>${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</b></li>`)}</ul>В прототипа корекцията не променя суми: декември още не се фактурира.</div></div>`; };
  V.qtyButtons = (id) => html`<button class="btn btn-primary" data-act="qty-ack" data-id="${id}">${ic('check')} Видяно</button>`;
  V.act('qty-ack', (d) => {
    if (V.denied('review')) return;
    let res;
    V.commit(() => { res = V.ackQty(d.id); });
    if (res.ok) V.toast('Корекцията е отбелязана като видяна', { kind: 'info', sub: 'Записано е в историята на посещението.' });
    else V.toast('Не е записано', { kind: 'warn', sub: res.reasons.join(' · ') });
  });
  V.disputeButtons = (id) => html`${Object.entries(V.DISPUTE_DECISIONS).map(([k, l]) => html`<button class="btn" data-act="dispute-decide-open" data-id="${id}" data-kind="${k}">${l}</button>`)}`;
  const relLinks = (v) => { const site = V.site(v.code); const bill = V.billingOfVisit(v.id); return html`<div class="rel-links"><span class="muted small">Свързани:</span>${V.lk.visit(v.id, 'Страница на посещението')}${V.lk.site(site.code, 'Обект ' + site.code)}${V.lk.contract(site.contractId)}${V.lk.client(site.clientId, V.client(site.clientId).short)}${bill && bill.statementStatus ? V.lk.statement(bill.entityId, 'Справка за ноември') : ''}</div>`; };
  const billEffect = (id) => { const b = V.billingOfVisit(id); if (!b) return ''; const L = { line: 'Ред в справката', exception: 'Изключение в справката — чака решение', excluded: 'Не се фактурира', not_billed_yet: 'Още не е фактурирано' }; return html`<div class="callout small">${ic('invoice')}<div><b>Фактуриране: ${L[b.state]}</b>${b.state === 'line' || b.state === 'exception' ? html` · ${V.price(b.amount)} без ДДС` : ''}<br>${b.why}${b.statementStatus ? html` · ${V.lk.statement(b.entityId, 'справка на ' + V.entity(b.entityId).name)}` : ''}</div></div>`; };

  function reviewDetail(x) {
    const v = x.v, site = V.site(v.code);
    const p = V.protocolOf(v);
    const prob = V.fieldProblem(v);
    const qtyOnly = !prob && !V.needsReview(v) && V.qtyOpen(v);
    const open = V.needsReview(v) || V.problemOpen(v) || qtyOnly;
    return html`<div class="detail-h"><div class="row-chips">${V.statusChip(V.effStatus(v))}<span class="muted small">${D.long(v.date)}</span></div><h2>${V.siteName(site)}</h2><p class="muted"><span class="mono">${site.code}</span> · ${V.lk.team(V.assigneesOf(v))}${p ? html` · протокол ${p.no}` : ''}</p></div>
      ${p && p.reasons.filter((r) => !r.ok).length ? html`<ul class="plain">${p.reasons.filter((r) => !r.ok).map((r) => html`<li>${ic('alert', 'warn-text')} ${r.t}</li>`)}</ul>` : ''}
      <div class="lbl">Доказателства</div>${evList(v)}
      ${billEffect(v.id)}
      ${prob ? V.problemNote(v) : ''}${V.qtyNote(v)}
      ${open ? (V.canEdit('review') ? html`<div class="decide-row">${prob ? V.problemButtons(v.id) : qtyOnly ? V.qtyButtons(v.id) : V.reviewButtons(v.id)}</div>` : V.roNote('Решението е само за преглед')) : html`<div class="callout ok small">${ic('checkCircle')}<div>${prob ? 'Видяно от офиса. Записът е в историята на посещението.' : 'Решено. Решението е в историята на посещението.'}</div></div>`}
      <div class="detail-a"><a class="btn" href="${V.href('/office/visits/' + v.id)}">${ic('external')} Отвори цялата страница</a>${p ? html`<button class="btn" data-act="open-protocol" data-id="${v.id}">${ic('file')} Протокол</button>` : ''}</div>
      ${relLinks(v)}`;
  }
  function disputeDetail(x) {
    const v = x.v, d = x.d, site = V.site(v.code);
    const open = d.status === 'open';
    const stt = V.DISPUTE_STATUS[d.status];
    const p = V.protocolOf(v);
    return html`<div class="detail-h"><div class="row-chips">${V.chip(stt[0], stt[1])}<span class="muted small">записано на ${d.at}</span></div><h2>Оплакване ${d.no} · ${V.siteName(site)}</h2><p class="muted">Посещение от ${D.long(v.date)} · ${V.lk.team(V.assigneesOf(v))}</p></div>
      ${V.kv([['Причина', d.reason], d.comment ? ['Описание', d.comment] : null, ['Източник', d.source === 'office' ? V.DISPUTE_SOURCE.office : V.DISPUTE_SOURCE.portal], d.caller ? ['Обадил се', d.caller] : null, open ? ['Срок за отговор', d.due] : null, d.needInfo ? ['Чака се информация', `${d.needInfo.note} (до ${D.fmt(d.needInfo.dueIso)})`] : null, d.resolution ? ['Решение', d.resolution] : null])}
      <div class="lbl">Доказателства от посещението</div>${evList(v)}
      ${p ? html`<p class="small muted">Планирано ${T.f(v.start)}–${T.f(v.start + v.dur)} (${v.dur} мин) · реално ${T.f(p.start / 60)}–${T.f(p.end / 60)} · престой ${p.dwell} мин</p>` : ''}
      ${billEffect(v.id)}
      ${open ? (V.canEdit('review') ? html`<div class="lbl">Решение</div><div class="decide-row">${V.disputeButtons(v.id)}</div>` : V.roNote('Решението е само за преглед')) : ''}
      <div class="detail-a"><a class="btn" href="${V.href('/office/visits/' + v.id)}">${ic('external')} Отвори цялата страница</a>${p ? html`<button class="btn" data-act="open-protocol" data-id="${v.id}">${ic('file')} Протокол</button>` : ''}</div>
      ${relLinks(v)}`;
  }
  V.views.review = () => V.officeShell('review', () => {
    const Q = q();
    const tab = ['queue', 'disputed', 'protocols'].includes(Q.tab) ? Q.tab : 'queue';
    const queue = V.reviewQueue().filter((v) => !(V.S.disputes[v.id] && V.S.disputes[v.id].status === 'open')).map((v) => ({ id: v.id, v }));
    const disp = Object.keys(V.S.disputes).map((id) => ({ id, d: V.S.disputes[id], v: V.visit(id) })).filter((x) => x.v).sort((a, b) => (a.d.status === 'open' ? 0 : 1) - (b.d.status === 'open' ? 0 : 1) || (a.d.no < b.d.no ? 1 : -1));
    const openN = disp.filter((x) => x.d.status === 'open').length;
    let body;
    if (tab === 'queue') {
      // Показваме и току-що решеното посещение, ако е избрано, за да се види резултатът
      const selV = Q.sel && !queue.some((x) => x.id === Q.sel) ? V.visit(Q.sel) : null;
      const items = selV && selV.kind !== 'plan' ? queue.concat([{ id: selV.id, v: selV, done: true }]) : queue;
      body = html`<section class="card queue-card">${V.splitView({ items, sel: Q.sel, listLabel: 'За преглед', empty: V.empty('Няма посещения за преглед.', 'checkCircle'),
        row: (x) => { const p = V.protocolOf(x.v); const why = p && p.reasons.filter((r) => !r.ok)[0]; return html`<span class="attn k-${x.done ? 'ok' : V.fieldProblem(x.v) ? 'danger' : 'review'}"><span class="attn-ic">${ic(x.done ? 'check' : V.fieldProblem(x.v) ? 'alert' : 'eye')}</span><span class="attn-b"><b>${D.fmt(x.v.date)} · ${V.siteName(V.site(x.v.code))}</b><span>${x.done ? (V.fieldProblem(x.v) ? 'Видяно: ' : 'Решено: ') + V.STATUS[V.effStatus(x.v)][0].toLowerCase() : why ? why.t : 'Изисква проверка'}</span></span></span>`; },
        detail: reviewDetail })}</section>`;
    } else if (tab === 'disputed') {
      body = html`<div class="callout small">${ic('info')}<div>В първата версия оплакванията се записват от офиса по обаждане или имейл на клиента — от страницата на посещението или от таб „Протоколи“. Подаване от клиента през портала е <b>Етап 2</b>.</div></div>
        <section class="card queue-card">${V.splitView({ items: disp, sel: Q.sel, listLabel: 'Оспорени', empty: V.empty('Няма оплаквания.', 'checkCircle'),
          row: (x) => html`<span class="attn k-${x.d.status === 'open' ? 'violet' : 'ok'}"><span class="attn-ic">${ic(x.d.status === 'open' ? 'flag' : 'check')}</span><span class="attn-b"><b>${x.d.no} · ${V.siteName(V.site(x.v.code))}</b><span>${D.fmt(x.v.date)} · ${x.d.reason} · ${x.d.status === 'open' ? (x.d.needInfo ? 'чака информация до ' : 'отговор до ') + x.d.due : V.DISPUTE_STATUS[x.d.status][0].toLowerCase()}</span></span></span>`,
          detail: disputeDetail })}</section>`;
    } else {
      const st = Q.st || '';
      const from = D.add(D.today(), -14);
      const all = DATA().visits.filter((v) => v.date >= from).concat(DATA().sched.filter((v) => V.protocolOf(v))).sort((a, b) => (a.date === b.date ? b.start - a.start : a.date < b.date ? 1 : -1));
      const needle = (Q.pq || '').trim().toLowerCase();
      const list = all.filter((v) => (!st || V.effStatus(v) === st) && (!needle || (v.code + ' ' + V.siteName(V.site(v.code)) + ' ' + (v.protocol || '')).toLowerCase().includes(needle)));
      const shown = list.slice(0, 60);
      body = html`<div class="filters">
          <label class="search">${ic('search')}<input data-input="proto-q" value="${Q.pq || ''}" placeholder="Код на обект, клиент, номер на протокол" aria-label="Търсене в протоколите"></label>
          <select name="st" data-change="q" aria-label="Статус"><option value="">Всички статуси</option>${['verified', 'verified_exc', 'review', 'disputed', 'rejected', 'not_done'].map((k) => html`<option value="${k}" ${st === k ? 'selected' : ''}>${V.STATUS[k][0]}</option>`)}</select>
          <span class="muted small">${V.num(list.length)} протокола от последните 14 дни</span></div>
        <div class="table-wrap"><table class="table compact"><thead><tr><th>Дата</th><th>Обект</th><th>Протокол</th><th>Статус</th><th>Изпълнител</th><th></th></tr></thead><tbody>
          ${shown.map((v) => { const p = V.protocolOf(v); return html`<tr><td class="nowrap">${V.lk.visit(v.id, D.fmt(v.date))}</td><td>${V.lk.siteName(V.site(v.code))}</td><td class="nowrap">${p ? html`<a href="#" data-act="open-protocol" data-id="${v.id}">${p.no}</a>` : '—'}</td><td>${V.statusChip(V.effStatus(v))}</td><td class="small">${V.lk.team(V.assigneesOf(v))}</td>
            <td class="nowrap">${V.canEdit('review') && V.canRecordComplaint(v).ok ? html`<button class="btn btn-sm btn-ghost" data-act="complaint-open" data-id="${v.id}">${ic('flag')} Запиши оплакване</button>` : ''}</td></tr>`; })}</tbody></table></div>
        ${list.length > shown.length ? html`<p class="muted small">Показани са първите ${shown.length} от ${V.num(list.length)}. Стеснете с търсене или статус; по-стари посещения се намират от страницата на обекта.</p>` : ''}`;
    }
    return html`${V.pageHead('Проверка', { area: 'review', sub: 'Преглеждат се само изключенията — всичко останало се потвърждава автоматично' })}
      ${V.qtabs('tab', tab, [['queue', 'За преглед', queue.length], ['disputed', 'Оспорени', openN], ['protocols', 'Протоколи']], { sel: '', st: '', pq: '' })}
      ${body}`;
  });
  V.onInput('proto-q', (el) => { clearTimeout(V.U.protoT); const val = el.value; V.U.protoT = setTimeout(() => { V.setQuery({ pq: val }); const i = document.querySelector('[data-input="proto-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); });

  // Решение при преглед
  V.act('review-open', (d) => { if (V.denied('review')) return; V.U.form = { kind: d.kind || 'approve', reason: '' }; V.openModal('review-decide', { id: d.id }); });
  V.formRules.reviewDecide = (f) => f.kind === 'approve' || String(f.reason || '').trim().length >= 3;
  V.modals['review-decide'] = ({ id }) => {
    const v = V.visit(id), site = V.site(v.code), f = V.U.form;
    const amt = V.visitLines(v);
    const ent = V.entity(site.entityId);
    return {
      title: `Решение при преглед · ${site.code} · ${D.fmt(v.date)}`, icon: 'eye',
      body: html`<div class="field"><span class="lbl">Решение</span><div class="seg">${[['approve', 'Одобри — фактурира се'], ['reject', 'Отхвърли — не се фактурира']].map(([k, l]) => html`<label class="seg-i ${f.kind === k ? 'on' : ''}"><input type="radio" name="kind" value="${k}" data-change="form" data-rerender ${f.kind === k ? 'checked' : ''}>${l}</label>`)}</div></div>
        <label class="field"><span class="lbl">Причина ${f.kind === 'reject' ? '*' : '(по желание)'}</span><textarea name="reason" rows="3" data-input="form" placeholder="${f.kind === 'approve' ? 'напр. клиентът потвърди по телефона' : 'защо посещението не се признава'}">${f.reason}</textarea></label>
        <div class="callout info small">${ic('invoice')}<div><b>Ефект:</b> ${f.kind === 'approve' ? html`посещението става „Потвърдено с изключения“ и влиза в справката на ${ent.name} за ноември (${V.price(amt.net)} без ДДС).` : html`посещението става „Отхвърлено“ и <b>не се фактурира</b> (−${V.price(amt.net)}).`} Решението се записва в историята на посещението.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="review-do" data-id="${id}" data-enable-if="reviewDecide">${ic('check')} Потвърди решението</button>`,
    };
  };
  V.act('review-do', (d) => {
    if (V.denied('review')) return;
    const f = V.U.form;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.reviewDecide(d.id, { kind: f.kind, reason: f.reason }); });
    if (res.ok) V.toast(f.kind === 'approve' ? 'Одобрено — посещението влиза в справката' : 'Отхвърлено — посещението няма да се фактурира', { kind: 'info' });
    else V.toast('Решението не е записано', { kind: 'warn', sub: res.reasons.join(' · ') });
  });

  // Оплакване, записано от офиса
  V.act('complaint-open', (d) => { if (V.denied('review')) return; V.U.form = { reason: '', caller: '', comment: '' }; V.openModal('complaint', { id: d.id }); });
  V.formRules.complaint = (f) => !!f.reason;
  V.modals['complaint'] = ({ id }) => {
    const v = V.visit(id), site = V.site(v.code), f = V.U.form;
    const can = V.canRecordComplaint(v);
    return {
      title: `Запиши оплакване · ${site.code} · ${D.fmt(v.date)}`, icon: 'flag',
      body: html`<p class="muted">${V.siteName(site)}</p>
        <label class="field"><span class="lbl">Причина *</span><select name="reason" data-change="form"><option value="">— изберете —</option>${V.DISPUTE_REASONS.map((r) => html`<option ${f.reason === r ? 'selected' : ''}>${r}</option>`)}</select></label>
        <label class="field"><span class="lbl">Кой се обади</span><input name="caller" value="${f.caller}" data-input="form" placeholder="име и длъжност"></label>
        <label class="field"><span class="lbl">Какво каза клиентът</span><textarea name="comment" rows="3" data-input="form">${f.comment}</textarea></label>
        ${can.late ? html`<div class="callout warn small">${ic('clock')}<div>Срокът от ${V.DISPUTE_DAYS} дни за оспорване е изтекъл. Оплакването може да се запише, но ще бъде отбелязано като закъсняло.</div></div>` : ''}
        <div class="callout info small">${ic('info')}<div><b>Ефект:</b> посещението става „Оспорено“ и излиза от сумата на справката като изключение, докато не вземете решение в „Проверка › Оспорени“. Записва се като „${V.DISPUTE_SOURCE.office.toLowerCase()}“.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="complaint-do" data-id="${id}" data-enable-if="complaint" disabled>${ic('check')} Запиши оплакването</button>`,
    };
  };
  V.act('complaint-do', (d) => {
    if (V.denied('review')) return;
    const f = V.U.form;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.recordComplaint(d.id, f); }, { silent: true });
    if (!res.ok) { V.toast('Оплакването не е записано', { kind: 'warn', sub: res.reasons.join(' · ') }); V.render(); return; }
    V.toast(`Оплакване ${res.no} е записано`, { sub: 'Чака решение в „Проверка › Оспорени“.' });
    if (V.path() === '/office/review') V.setQuery({ tab: 'disputed', sel: d.id, st: '', pq: '' }, { top: true }); else V.render();
  });

  // Решение по оплакване
  const dueOptions = () => { const a = V.workday(D.today(), 1), b = V.workday(a, 1), c = V.workday(D.add(D.today(), 6), 1); return [a, b, c]; };
  V.act('dispute-decide-open', (d) => { if (V.denied('review')) return; V.U.form = { kind: d.kind || 'rejected', reason: '', percent: '50', due: dueOptions()[1] }; V.openModal('dispute-decide', { id: d.id }); });
  V.formRules.disputeDecide = (f) => String(f.reason || '').trim().length >= 3;
  V.modals['dispute-decide'] = ({ id }) => {
    const v = V.visit(id), site = V.site(v.code), f = V.U.form, d = V.S.disputes[id];
    const full = V.visitLines(v).net;
    const part = V.scaleLines(V.visitLines(v), +f.percent).net;
    const ent = V.entity(site.entityId);
    const b = V.billingFor(ent.id);
    const effect = f.kind === 'rejected' ? html`оплакването се затваря; посещението <b>се фактурира изцяло</b> (${V.price(full)} без ДДС).`
      : f.kind === 'partial' ? html`фактурират се <b>${f.percent} %</b> от количествата: ${V.price(part)} вместо ${V.price(full)}.`
      : f.kind === 'accepted' ? html`посещението <b>не се фактурира</b> (−${V.price(full)}).`
      : html`оплакването <b>остава отворено</b> до ${D.fmt(f.due)}; справката остава с нерешено изключение.`;
    return {
      title: `Решение по ${d ? d.no : 'оплакване'} · ${site.code} · ${D.fmt(v.date)}`, icon: 'flag', size: 'modal-lg',
      body: html`<div class="field"><span class="lbl">Решение</span><div class="seg seg-wrap">${Object.entries(V.DISPUTE_DECISIONS).map(([k, l]) => html`<label class="seg-i ${f.kind === k ? 'on' : ''}"><input type="radio" name="kind" value="${k}" data-change="form" data-rerender ${f.kind === k ? 'checked' : ''}>${l}</label>`)}</div></div>
        ${f.kind === 'partial' ? html`<label class="field"><span class="lbl">Каква част се фактурира</span><select name="percent" data-change="form" data-rerender>${['25', '50', '75'].map((p) => html`<option value="${p}" ${f.percent === p ? 'selected' : ''}>${p} % от количествата</option>`)}</select></label>` : ''}
        ${f.kind === 'need_info' ? html`<label class="field"><span class="lbl">Нов срок</span><select name="due" data-change="form" data-rerender>${dueOptions().map((x) => html`<option value="${x}" ${f.due === x ? 'selected' : ''}>${D.fmt(x)} (${D.DOW[D.dow(x)]})</option>`)}</select></label>` : ''}
        <label class="field"><span class="lbl">${f.kind === 'need_info' ? 'Каква информация е нужна и от кого *' : 'Причина за решението *'}</span><textarea name="reason" rows="3" data-input="form">${f.reason}</textarea></label>
        <div class="callout info small">${ic('invoice')}<div><b>Ефект:</b> ${effect}<br>Справка: ${ent.name} · сега „${V.billStatus(b)[0]}“.${b.snapshot ? ' Ако съдържанието ѝ се промени, справката ще изисква ново одобрение.' : ''} Решението и причината се записват в историята на посещението.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="dispute-do" data-id="${id}" data-enable-if="disputeDecide" disabled>${ic('check')} Потвърди: ${V.DISPUTE_DECISIONS[f.kind].toLowerCase()}</button>`,
    };
  };
  V.act('dispute-do', (d) => {
    if (V.denied('review')) return;
    const f = V.U.form;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.decideDispute(d.id, { kind: f.kind, reason: f.reason, percent: +f.percent, dueIso: f.due }); });
    if (res.ok) V.toast(f.kind === 'need_info' ? `Оплакването остава отворено до ${res.dispute.due}` : `Решение по ${res.dispute.no}: ${V.DISPUTE_DECISIONS[f.kind].toLowerCase()}`, { sub: f.kind === 'need_info' ? '' : 'Ефектът се вижда в раздел „Фактуриране“ на посещението и в справката.' });
    else V.toast('Решението не е записано', { kind: 'warn', sub: res.reasons.join(' · ') });
  });

  // ================================================================ Фактуриране
  const BILL_FILTERS = ['ready', 'exceptions', 'blocked', 'approved', 'exported', 'changed'];
  V.views.billing = () => V.officeShell('billing', () => {
    const Q = q();
    const group = V.client(Q.group) ? Q.group : '';
    const status = BILL_FILTERS.includes(Q.status) ? Q.status : '';
    const inGroup = DATA().entities.filter((e) => !group || e.clientId === group).map((e) => V.billingFor(e.id));
    const list = inGroup.filter((b) => !status || b.status === status);
    const tot = list.reduce((s, b) => ({ net: s.net + b.net, vat: s.vat + b.vat, total: s.total + b.total, exc: s.exc + b.exceptions.length, lines: s.lines + b.lines.length }), { net: 0, vat: 0, total: 0, exc: 0, lines: 0 });
    const ready = inGroup.filter((b) => V.canApprove(b.ent.id).ok);
    const exportable = V.exportable(group || undefined);
    const waiting = inGroup.filter((b) => !['approved', 'exported'].includes(b.status)).length;
    const can = V.canEdit('billing');
    const gname = group ? V.client(group).name : '';
    const why = (b) => (b.status === 'changed' ? b.changedWhy.join(' · ') : !b.eikOk ? 'невалиден ЕИК — коригирайте данните на фирмата' : b.exceptions.length ? b.exceptions.map((x) => ({ dispute: 'оплакване', review: 'за преглед', price: 'липсва цена' }[x.type])).join(', ') : '');
    return html`${V.pageHead('Фактуриране', { area: 'billing', sub: 'Месечно приключване · ноември 2026 · справка за всяка фирма-получател', actions: can ? html`
        <button class="btn" data-act="approve-ready-open" data-group="${group}" ${ready.length ? '' : 'disabled'}>${ic('check')} Одобри готовите (${ready.length})</button>
        <button class="btn btn-primary" data-act="bill-export" data-scope="group" data-group="${group}" ${exportable.length ? '' : 'disabled'}>${ic('download')} Експорт за счетоводството (${exportable.length})</button>` : V.roNote('Одобрението и експортът са само за преглед') })}
      <div class="filters">
        <select name="group" data-change="q" aria-label="Група или клиент"><option value="">Всички клиенти</option>${DATA().clients.map((c) => html`<option value="${c.id}" ${group === c.id ? 'selected' : ''}>${c.name}${V.clientEntities(c.id).length > 1 ? ` (${V.clientEntities(c.id).length} фирми)` : ''}</option>`)}</select>
        <select name="status" data-change="q" aria-label="Статус"><option value="">Всички статуси</option>${BILL_FILTERS.map((k) => html`<option value="${k}" ${status === k ? 'selected' : ''}>${V.BILL_STATUS[k][0]} (${inGroup.filter((b) => b.status === k).length})</option>`)}</select>
        ${group || status ? html`<button class="btn btn-sm btn-ghost" data-act="q" data-q="${V.qbtn({ group: '', status: '' })}">${ic('x')} Изчисти филтрите</button>` : ''}
        <span class="muted small">${group ? html`${V.lk.client(group, gname)}: ` : ''}${waiting} от ${inGroup.length} справки чакат одобрение</span>
      </div>
      <div class="grid kpis">
        <div class="kpi"><div class="kpi-l">Справки${group ? ' в групата' : ''}</div><div class="kpi-v">${inGroup.length}</div><div class="kpi-s">${inGroup.filter((b) => b.status === 'approved').length} одобрени · ${inGroup.filter((b) => b.status === 'exported').length} експортирани</div></div>
        <div class="kpi"><div class="kpi-l">Сума без ДДС${status ? ' (филтър)' : ''}</div><div class="kpi-v">${V.price(tot.net, 0)}</div><div class="kpi-s">${V.num(tot.lines)} посещения</div></div>
        <div class="kpi"><div class="kpi-l">С ДДС 20 %</div><div class="kpi-v">${V.price(tot.total, 0)}</div><div class="kpi-s">ДДС: ${V.price(tot.vat, 0)}</div></div>
        <div class="kpi ${tot.exc ? 'kpi-warn' : ''}"><div class="kpi-l">Изключения</div><div class="kpi-v">${tot.exc}</div><div class="kpi-s">спират одобрението, докато не се решат</div></div>
      </div>
      ${list.length ? html`<div class="table-wrap"><table class="table">
        <thead><tr><th>Фирма-получател</th><th>ЕИК</th><th class="num">Обекти</th><th class="num">Посещения</th><th class="num">Без ДДС</th><th class="num">Общо с ДДС</th><th class="num">Изкл.</th><th>Статус</th></tr></thead>
        <tbody>${list.map((b) => html`<tr class="row-link" data-href="${V.href('/office/billing/' + b.ent.id)}">
          <td><a href="${V.href('/office/billing/' + b.ent.id)}"><b>${b.ent.name}</b></a>${!group && V.clientEntities(b.ent.clientId).length > 1 ? html`<div class="muted small">${V.client(b.ent.clientId).name}</div>` : ''}</td>
          <td class="mono small">${V.entityEik(b.ent)}${b.eikOk ? '' : html` ${V.chip('невалиден', 'danger')}`}</td>
          <td class="num">${b.sites}</td><td class="num">${b.lines.length}</td><td class="num">${V.price(b.net)}</td><td class="num">${V.price(b.total)}</td>
          <td class="num">${b.exceptions.length ? html`<b class="warn-text">${b.exceptions.length}</b>` : '—'}</td>
          <td>${V.billChip(b)}${why(b) ? html`<div class="small muted">${why(b)}</div>` : ''}</td></tr>`)}</tbody>
        <tfoot><tr><td colspan="3"><b>${group ? `Общо за ${gname}` : 'Общо'} (${list.length})</b></td><td class="num"><b>${V.num(tot.lines)}</b></td><td class="num"><b>${V.price(tot.net)}</b></td><td class="num"><b>${V.price(tot.total)}</b></td><td class="num">${tot.exc}</td><td></td></tr></tfoot>
      </table></div>` : html`<section class="card"><div class="card-b">${V.empty('Няма справки с тези филтри.')}</div></section>`}
      <p class="muted small">В справката влизат само потвърдени посещения. Посещенията за преглед, с оплакване или без цена са изключения и спират одобрението. Одобрението пази снимка на съдържанието — ако то се промени по-късно, справката иска ново одобрение.</p>`;
  });
  V.act('approve-ready-open', (d) => { if (V.denied('billing')) return; V.openModal('approve-ready', { group: d.group || '' }); });
  V.modals['approve-ready'] = ({ group }) => {
    const ents = DATA().entities.filter((e) => !group || e.clientId === group);
    const rows = ents.map((e) => ({ e, b: V.billingFor(e.id), can: V.canApprove(e.id) })).filter((r) => !['approved', 'exported'].includes(r.b.status));
    const ok = rows.filter((r) => r.can.ok), skip = rows.filter((r) => !r.can.ok);
    return {
      title: `Одобряване на готовите справки${group ? ' · ' + V.client(group).name : ''}`, icon: 'check', size: 'modal-lg',
      body: html`<div class="lbl">Ще бъдат одобрени (${ok.length})</div>
        ${ok.length ? html`<table class="table compact"><tbody>${ok.map((r) => html`<tr><td>${r.e.name}</td><td class="num">${r.b.lines.length} посещения</td><td class="num">${V.price(r.b.net)}</td></tr>`)}<tr class="sub"><td>Общо без ДДС</td><td></td><td class="num">${V.price(ok.reduce((s, r) => s + r.b.net, 0))}</td></tr></tbody></table>` : html`<p class="muted">Няма справки, готови за одобрение.</p>`}
        ${skip.length ? html`<div class="lbl" style="margin-top:12px">Няма да бъдат одобрени (${skip.length})</div><ul class="plain">${skip.map((r) => html`<li>${ic('alert', 'warn-text')} <b>${r.e.name}</b> — ${r.can.reasons.join('; ')}</li>`)}</ul>` : ''}
        <div class="callout info small">${ic('info')}<div>Одобрението записва снимка на съдържанието (посещения и сума). Ако справката се промени след това, статусът става „Променена след одобрение“ и тя иска ново одобрение.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="approve-ready-do" data-group="${group}" ${ok.length ? '' : 'disabled'}>${ic('check')} Одобри ${V.pl(ok.length, 'справка', 'справки')}</button>`,
    };
  };
  V.act('approve-ready-do', (d) => {
    if (V.denied('billing')) return;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.approveReady(d.group || undefined); });
    V.toast(`Одобрени: ${V.pl(res.approved.length, 'справка', 'справки')}`, { sub: res.skipped.length ? `${V.pl(res.skipped.length, 'справка остава', 'справки остават')} за решаване: изключения или невалиден ЕИК.` : 'Всички справки в списъка са одобрени.' });
  });

  V.views.statement = ({ id }) => V.officeShell('billing', () => {
    const ent = V.entity(id);
    if (!ent) return V.missing('Няма такава фирма.');
    const b = V.billingFor(id);
    const client = V.client(ent.clientId);
    const contract = V.clientContract(client.id);
    const groups = V.groupBySite(b.lines);
    const showAll = q().all === '1';
    const shown = showAll ? groups : groups.slice(0, 8);
    const siblings = V.clientEntities(ent.clientId);
    const can = V.canEdit('billing');
    const ca = V.canApprove(id);
    const stChip = V.billChip(b);
    const exc = (x) => {
      const where = x.type === 'price' ? null : x.type === 'dispute' ? V.href('/office/review', { tab: 'disputed', sel: x.v.id }) : V.href('/office/review', { tab: 'queue', sel: x.v.id });
      return html`<div class="exc ${x.type}"><div class="exc-t"><b>${V.lk.visit(x.v.id, `${D.fmtShort(x.v.date)} · ${x.v.code}`)}</b> ${x.type === 'dispute' ? V.chip('оплакване', 'violet') : x.type === 'review' ? V.chip('за преглед', 'review') : V.chip('липсва цена', 'warn')}</div>
        <div class="small">${x.why}</div><div class="small muted">${V.siteName(V.site(x.v.code))} · ${V.price(x.amt.net)}${x.amt.missing ? ' + услуга без цена' : ''}</div>
        <div class="exc-a">${x.type === 'price' ? (can ? html`<button class="btn btn-sm" data-act="bill-decide" data-id="${x.v.id}" data-d="include">Задай цена 12,00 € и включи</button><button class="btn btn-sm" data-act="bill-decide" data-id="${x.v.id}" data-d="exclude">Не фактурирай услугата</button>` : V.roNote('Решението е само за преглед'))
          : V.canView('review') ? html`<a class="btn btn-sm" href="${where}">Реши в „Проверка“ ${ic('arrowR')}</a>` : html`<span class="small muted">${ic('clock')} Чака решение в „Проверка“ (ръководител или диспечер). Дотогава справката не може да бъде одобрена.</span>`}
          <a class="btn btn-sm btn-ghost" href="${V.href('/office/visits/' + x.v.id)}">Посещението</a></div></div>`;
    };
    return html`${V.pageHead(ent.name, { back: true, area: 'billing', crumbs: [['Фактуриране', V.href('/office/billing', { group: siblings.length > 1 ? client.id : '' })], ['Ноември 2026'], [ent.name]], chips: stChip, sub: html`Справка за ноември 2026 · ${V.lk.client(client.id)} · ${V.lk.entity(ent.id, 'данни на фирмата')}`, actions: html`
        <a class="btn" href="${V.href('/doc/statement/' + id)}">${ic('file')} Като документ</a>
        ${!can ? '' : b.status === 'exported' ? '' : b.status === 'approved' ? html`<button class="btn btn-primary" data-act="bill-export" data-scope="${id}">${ic('download')} Експорт</button>` : html`<button class="btn btn-primary" data-act="approve-open" data-id="${id}" ${ca.ok ? '' : 'disabled'}>${ic('check')} ${b.status === 'changed' ? 'Одобри отново' : 'Одобри'}</button>`}` })}
      ${siblings.length > 1 ? html`<div class="sibs"><span class="muted small">${client.name}: ${siblings.length} фирми = ${siblings.length} отделни справки</span>${siblings.map((e) => { const sb = V.billingFor(e.id); return html`<a class="sib ${e.id === id ? 'on' : ''} ${sb.blocking ? 'sib-warn' : ''}" href="${V.href('/office/billing/' + e.id)}">${e.name.replace('Аптека Лавандула ', '').replace(' ЕООД', '')}${sb.blocking ? ' !' : ['approved', 'exported'].includes(sb.status) ? ' ✓' : ''}</a>`; })}</div>` : ''}
      ${b.status === 'changed' ? html`<div class="decision k-danger"><div class="decision-t">${ic('refresh')}<div><b>${V.billStatus(b)[0]}.</b><span>Съдържанието вече не съвпада с ${b.changedFrom === 'exported' ? 'експортираното' : 'одобреното'} на ${b.snapshot.at}: ${b.changedWhy.join('; ')}. Нужно е ново одобрение${b.changedFrom === 'exported' ? ' и нов експорт' : ''}.</span></div></div></div>` : ''}
      ${!ca.ok && !['approved', 'exported'].includes(b.status) ? html`<div class="callout warn">${ic('lock')}<div><b>Справката още не може да бъде одобрена:</b> ${ca.reasons.join('; ')}.</div></div>` : ''}
      ${!b.eikOk ? html`<div class="decision k-danger"><div class="decision-t">${ic('alert')}<div><b>Невалиден ЕИК (${V.entityEik(ent)}): контролната цифра не съвпада.</b><span>Справката не може да бъде одобрена и експортирана, докато данните не бъдат коригирани.</span></div></div>${can ? html`<div class="decision-a"><button class="btn btn-primary" data-act="eik-fix" data-id="${id}">${ic('edit')} Коригирай ЕИК</button></div>` : ''}</div>` : ''}
      <div class="grid kpis">
        <div class="kpi"><div class="kpi-l">Обекти</div><div class="kpi-v">${b.sites}</div></div>
        <div class="kpi"><div class="kpi-l">Посещения</div><div class="kpi-v">${b.lines.length}</div></div>
        <div class="kpi"><div class="kpi-l">Без ДДС</div><div class="kpi-v">${V.price(b.net)}</div></div>
        <div class="kpi"><div class="kpi-l">Общо с ДДС 20 %</div><div class="kpi-v">${V.price(b.total)}</div></div>
      </div>
      <div class="grid two-one">
        <section class="card"><div class="card-h"><h2>${ic('list')} Редове по обекти</h2><span class="muted small">всеки ред води до посещението и протокола</span></div>
          <div class="table-wrap"><table class="table compact stmt-table"><thead><tr><th>Дата</th><th>Услуги</th><th class="num">Сума</th><th>Протокол</th></tr></thead>
            ${shown.map((g) => html`<tbody><tr class="grp"><td colspan="4">${V.lk.site(g.code, html`<b class="mono">${g.code}</b> · ${g.site.address}, ${g.site.city}`)} <span class="muted small">· ${g.lines.length} посещ. · ${V.price(g.net)}</span></td></tr>
              ${g.lines.map((l) => html`<tr><td class="nowrap">${V.lk.visit(l.v.id, D.fmtShort(l.v.date))}</td><td class="small">${V.lineDesc(l.amt)}${l.note ? html`<div class="warn-text">${l.note}</div>` : ''}</td><td class="num">${V.price(l.amt.net)}</td><td class="nowrap"><a href="#" data-act="open-protocol" data-id="${l.v.id}">${l.v.protocol}</a>${V.effStatus(l.v) === 'verified_exc' ? html` ${V.chip('с изключения', 'okwarn')}` : ''}</td></tr>`)}</tbody>`)}
          </table></div>
          ${groups.length > 8 ? html`<div class="card-b"><button class="btn btn-sm" data-act="q" data-q="${V.qbtn({ all: showAll ? '' : '1' })}">${showAll ? 'Покажи по-малко' : `Покажи всички ${groups.length} обекта`}</button></div>` : ''}
        </section>
        <div class="stack">
          <section class="card" id="exceptions"><div class="card-h"><h2>${ic('alert')} Изключения (${b.exceptions.length})</h2></div><div class="card-b">
            ${b.exceptions.length ? b.exceptions.map(exc) : V.empty('Няма изключения.', 'checkCircle')}
            ${b.excluded.length ? html`<details class="details"><summary>Не се фактурират (${b.excluded.length})</summary>${b.excluded.map((x) => html`<div class="small">${V.lk.visit(x.v.id, `${D.fmtShort(x.v.date)} · ${x.v.code}`)} · ${x.why}</div>`)}</details>` : ''}
          </div></section>
          ${b.lines.some((l) => l.note) || b.excluded.some((x) => x.type === 'dispute') ? html`<section class="card" id="adjusted"><div class="card-h"><h2>${ic('flag')} Решени оплаквания</h2></div><div class="card-b"><ul class="plain">
            ${b.lines.filter((l) => l.note).map((l) => html`<li>${V.lk.visit(l.v.id, `${D.fmtShort(l.v.date)} · ${l.v.code}`)} — ${l.note} · <b>${V.price(l.amt.net)}</b></li>`)}
            ${b.excluded.filter((x) => x.type === 'dispute').map((x) => html`<li>${V.lk.visit(x.v.id, `${D.fmtShort(x.v.date)} · ${x.v.code}`)} — ${x.why}</li>`)}</ul></div></section>` : ''}
          <section class="card"><div class="card-h"><h2>Фирма-получател</h2></div><div class="card-b">${V.kv([
            ['ЕИК', html`<span class="mono">${V.entityEik(ent)}</span> ${b.eikOk ? V.chip('валиден', 'ok') : V.chip('невалиден', 'danger')}`],
            ['ДДС №', `BG${V.entityEik(ent)}`], ['Адрес', ent.address], ['Фактури на', ent.email],
            contract ? ['Договор', html`${V.lk.contract(contract.id)} · ${DATA().priceLists[contract.priceList].name}`] : null,
            b.snapshot ? [b.changedFrom === 'exported' || b.status === 'exported' ? 'Експортирана' : 'Одобрена', `${b.snapshot.at} · ${b.snapshot.by}`] : null,
          ])}</div></section>
        </div>
      </div>
      <details class="details"><summary>Сравнение с днешната справка „По клиент“ (илюстрация със синтетични данни)</summary>${V.docs.legacyReport(ent.clientId)}<p class="muted small">Днес справката е една за целия клиент и се разделя по фирми на ръка; тук има отделна справка за всяка фирма-получател.</p></details>`;
  });
  V.act('approve-open', (d) => { if (V.denied('billing')) return; V.openModal('approve-one', { id: d.id }); });
  V.modals['approve-one'] = ({ id }) => {
    const b = V.billingFor(id);
    return {
      title: `Одобряване · ${b.ent.name}`, icon: 'check',
      body: html`${V.kv([['Период', 'ноември 2026'], ['Посещения', b.lines.length], ['Без ДДС', V.price(b.net)], ['Общо с ДДС', V.price(b.total)], b.excluded.length ? ['Не се фактурират', V.pl(b.excluded.length, 'посещение', 'посещения')] : null])}
        <div class="callout info small">${ic('info')}<div>Одобрението записва снимка на съдържанието. След него справката може да се експортира за счетоводството. При по-късна промяна статусът става „Променена след одобрение“.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="bill-approve" data-id="${id}">${ic('check')} Одобри справката</button>`,
    };
  };
  V.act('bill-approve', (d) => {
    if (V.denied('billing')) return;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.approveStatement(d.id); });
    if (res.ok) V.toast('Справката е одобрена', { sub: 'Може да се експортира за счетоводството.' });
    else V.toast('Справката не може да бъде одобрена', { kind: 'warn', sub: res.reasons.join(' · ') });
  });
  V.act('bill-decide', (d) => {
    if (V.denied('billing')) return;
    let res;
    V.commit(() => { res = V.billDecide(d.id, d.d); });
    if (res.ok) V.toast(d.d === 'exclude' ? 'Допълнителната услуга няма да се фактурира' : 'Цената е зададена — посещението е включено в справката', { kind: 'info' });
  });
  V.act('eik-fix', (d) => { if (V.denied('billing')) return; V.U.form = { eik: V.entity(d.id).validEik || '' }; V.openModal('eik', { id: d.id }); });
  V.modals['eik'] = ({ id }) => {
    const ent = V.entity(id);
    V.formRules.eik = (f) => V.eikValid(String(f.eik || '').trim());
    return {
      title: `ЕИК на ${ent.name}`, icon: 'edit',
      body: html`<p>Въведен: <span class="mono danger-text">${ent.eik}</span> — контролната цифра не съвпада.</p>
        <label class="field"><span class="lbl">Коригиран ЕИК (9 цифри)</span><input name="eik" class="mono" value="${V.U.form.eik}" data-input="form" maxlength="13"></label>
        <p class="muted small">Проверява се само контролната цифра (в прототипа няма връзка с регистър). Корекцията се записва в историята.</p>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="eik-save" data-id="${id}" data-enable-if="eik">${ic('check')} Запази</button>`,
    };
  };
  V.act('eik-save', (d) => {
    if (V.denied('billing')) return;
    const e = String(V.U.form.eik).trim();
    V.U.modal = null;
    V.commit((S) => { S.billing.eikFixed[d.id] = e; V.audit(`ЕИК на ${V.entity(d.id).name} е коригиран на ${e}`, 'billing:' + d.id); });
    V.toast('ЕИК е коригиран', { sub: 'Справката вече може да бъде одобрена.' });
  });

  // Експорт: преглед на файла преди изтегляне
  const csvEsc = (s) => { s = String(s); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const exportList = (scope, group) => (scope === 'group' ? V.exportable(group || undefined).map((id) => V.entity(id)) : V.canExport(scope).ok ? [V.entity(scope)] : []);
  const exportText = (list, fmt) => {
    if (fmt === 'csv') {
      const rows = [['Фирма-получател', 'ЕИК', 'ДДС №', 'Период', 'Обект', 'Дата', 'Услуга', 'Количество', 'Мярка', 'Ед. цена', 'Сума без ДДС', 'ДДС', 'Протокол']];
      list.forEach((e) => { const b = V.billingFor(e.id); b.lines.forEach((l) => l.amt.lines.forEach((s) => rows.push([e.name, V.entityEik(e), 'BG' + V.entityEik(e), '2026-11', l.v.code, D.fmt(l.v.date), s.name, V.num(s.qty, s.unit === 'бр.' ? 0 : 1).replace(/ /g, ''), s.unit, V.num(s.unitPrice, 2), V.num(s.amount, 2).replace(/ /g, ''), V.num(s.amount * 0.2, 2).replace(/ /g, ''), l.v.protocol]))); });
      return '﻿' + rows.map((r) => r.map(csvEsc).join(';')).join('\r\n');
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Прототип: примерна структура; реалният профил зависи от счетоводния софтуер. Данните са синтетични. -->\n<InvoiceData period="2026-11" currency="EUR">\n' + list.map((e) => { const b = V.billingFor(e.id); return `  <Customer name="${xmlEsc(e.name)}" eik="${V.entityEik(e)}" vat="BG${V.entityEik(e)}">\n` + b.lines.map((l) => l.amt.lines.map((s) => `    <Line site="${l.v.code}" date="${l.v.date}" service="${xmlEsc(s.name)}" qty="${s.qty}" unit="${xmlEsc(s.unit)}" price="${s.unitPrice.toFixed(2)}" amount="${s.amount.toFixed(2)}" protocol="${l.v.protocol}"/>`).join('\n')).join('\n') + `\n    <Totals net="${b.net.toFixed(2)}" vat="${b.vat.toFixed(2)}" total="${b.total.toFixed(2)}"/>\n  </Customer>`; }).join('\n') + '\n</InvoiceData>\n';
  };
  V.act('bill-export', (d) => { if (V.denied('billing')) return; V.U.form = { fmt: 'csv' }; V.openModal('export', { scope: d.scope, group: d.group || '' }); });
  V.modals['export'] = ({ scope, group }) => {
    const list = exportList(scope, group);
    const f = V.U.form;
    const text = exportText(list, f.fmt).replace(/^﻿/, '');
    const net = list.reduce((s, e) => s + V.billingFor(e.id).net, 0);
    return {
      title: 'Експорт за счетоводството', icon: 'download', size: 'modal-lg',
      body: html`<p><b>${V.pl(list.length, 'одобрена справка', 'одобрени справки')}</b> · ${V.price(net)} без ДДС: ${list.map((e) => e.name).join(', ')}</p>
        <div class="field"><span class="lbl">Формат</span><div class="seg">${[['csv', 'CSV (отваря се с Excel)'], ['xml', 'XML (примерна структура)']].map(([k, l]) => html`<label class="seg-i ${f.fmt === k ? 'on' : ''}"><input type="radio" name="fmt" value="${k}" data-change="form" data-rerender ${f.fmt === k ? 'checked' : ''}>${l}</label>`)}</div></div>
        <div class="lbl">Преглед на файла (първите редове)</div><pre class="file-pre">${text.split(/\r?\n/).slice(0, 9).join('\n')}</pre>
        <div class="callout small">${ic('info')}<div>След експорта справките стават „Експортирано“. Справки с изключения или променени след одобрение не влизат във файла. Точният формат зависи от счетоводния софтуер; в прототипа файлът се създава в браузъра със синтетични данни.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="bill-export-do" data-scope="${scope}" data-group="${group}" ${list.length ? '' : 'disabled'}>${ic('download')} Експортирай ${V.pl(list.length, 'справка', 'справки')}</button>`,
    };
  };
  V.act('bill-export-do', (d) => {
    if (V.denied('billing')) return;
    const list = exportList(d.scope, d.group);
    const fmt = V.U.form.fmt;
    const text = exportText(list, fmt);
    const fileName = `${V.CONFIG.productSlug}-noemvri-2026.${fmt}`;
    V.U.modal = null;
    V.commit(() => { V.exportStatements(list.map((e) => e.id), fmt); });
    V.download(fileName, text, fmt === 'csv' ? 'text/csv;charset=utf-8' : 'application/xml;charset=utf-8'); // онлайн: показва началото на файла
    V.toast(`Файлът ${fileName} е създаден`, { sub: `${V.pl(list.length, 'справка е маркирана', 'справки са маркирани')} като експортирани.` });
  });
})();
