/* Lux 360 — прототип. Офис: страници на записите — договори, „Картотека“ (клиенти, фирми, обекти, екип, каталог),
   страница на посещение и „Настройки › Правила за доказване“. Правилата са в domain.js; тук е само показването. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic;
  const DATA = () => V.DATA;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const q = () => V.query();
  const attnFor = (test) => V.attentionItems({ role: V.S.role }).filter((x) => x.refs && test(x.refs));
  const openItems = (items, emptyText) => (items.length ? html`<div class="attn-list">${items.map((it) => html`<a class="attn k-${it.kind}" href="${it.href}"><span class="attn-ic">${ic(it.icon)}</span><span class="attn-b"><b>${it.title}</b><span>${it.sub}</span></span><span class="attn-cta">${it.cta} ${ic('chevR')}</span></a>`)}</div>` : html`<div class="card-b">${V.empty(emptyText || 'Няма отворени въпроси.', 'checkCircle')}</div>`);
  const FLAG_KIND = { after_end: 'warn', grace: 'warn', grace_expired: 'danger', stopped: 'dark' };
  const visitMarks = (it) => html`${it.assignees.length > 1 ? V.chip('съвместно', 'violet', 'users') : ''} ${it.pinned ? V.chip('преместено ръчно', 'violet', 'pin') : ''} ${it.reassigned ? V.chip('сменен изпълнител', 'info', 'swap') : ''} ${it.holiday ? V.chip('преместено заради празник', 'muted') : ''} ${it.contractFlag ? V.chip(V.CONTRACT_FLAG[it.contractFlag], FLAG_KIND[it.contractFlag]) : ''}`;

  /** Планът на обекта с думи, като връзка към таба „План на посещенията“ на обекта; обект без правила е отбелязан „Без план“. */
  const planCell = (s) => { const words = V.hasPlan(s) ? V.planWords(s) : V.chip('Без план', 'warn', 'alert'); return V.canView('sites') ? html`<a href="${V.href('/office/sites/' + s.code, { tab: 'plan' })}" title="Отвори плана на посещенията">${words}</a>` : words; };

  // ================================================================ Договори
  V.views.contracts = () => V.officeShell('contracts', () => {
    const rows = DATA().contracts.map((c) => ({ c, st: V.contractStatus(c), client: V.client(c.clientId), n: V.contractSites(c).length }));
    const cur = V.contractTab(q().tab);
    const inTab = (t) => (r) => t[2](r.st);
    const rank = { grace_expired: 0, expiring: 1, grace: 2 };
    const list = rows.filter(inTab(cur)).sort((a, b) => (rank[a.st.code] ?? 5) - (rank[b.st.code] ?? 5));
    return html`${V.pageHead('Договори', { area: 'contracts', sub: 'Сигнали 60, 30 и 7 дни преди края · гратисен период · обектите не спират сами' })}
      ${V.qtabs('tab', cur[0], V.CONTRACT_TABS.map((t) => [t[0], t[1], rows.filter(inTab(t)).length]))}
      ${list.length ? html`<div class="table-wrap"><table class="table">
        <thead><tr><th>Договор</th><th>Клиент</th><th>Вид</th><th>Срок</th><th class="num">Обекти</th><th class="num">≈ на месец</th><th>Статус</th></tr></thead>
        <tbody>${list.map((r) => html`<tr class="row-link" data-href="${V.href('/office/contracts/' + r.c.id)}">
          <td><a href="${V.href('/office/contracts/' + r.c.id)}"><b>${r.c.no}</b></a></td>
          <td>${V.lk.client(r.client.id)}<div class="muted small">${r.client.segment}</div></td>
          <td class="small">${DATA().TERM_LABEL[r.c.term]}</td>
          <td class="nowrap small">${D.fmt(r.c.start)} – ${r.c.end ? D.fmt(V.contractEnd(r.c)) : 'безсрочен'}</td>
          <td class="num">${r.n}</td><td class="num">${V.price(V.contractMonthly(r.c), 0)}</td>
          <td>${V.chip(r.st.label, r.st.kind)}</td></tr>`)}</tbody></table></div>` : html`<section class="card"><div class="card-b">${V.empty('Няма договори в този списък.', 'checkCircle')}</div></section>`}
      <p class="muted small">В прототипа има ${DATA().contracts.length} договора с измислени данни.</p>`;
  });

  const CONTRACT_PAGE_TABS = [['overview', 'Преглед'], ['sites', 'Обекти'], ['visits', 'Посещения'], ['history', 'История']];
  V.views.contract = ({ id }) => V.officeShell('contracts', () => {
    const c = V.contract(id);
    if (!c) return V.missing('Няма такъв договор.');
    const client = V.client(c.clientId);
    const st = V.contractStatus(c);
    const dec = V.S.contracts[c.id] || {};
    const sites = V.contractSites(c);
    const tab = CONTRACT_PAGE_TABS.some((t) => t[0] === q().tab) ? q().tab : 'overview';
    const can = V.canEdit('contracts');
    const today = D.today();
    const acts = (list) => (can ? html`<div class="decision-a">${list}</div>` : html`<div class="decision-a">${V.roNote('Решенията по договора са само за преглед')}</div>`);
    const bRenew = html`<button class="btn btn-primary" data-act="contract-renew" data-id="${c.id}">${ic('refresh')} Поднови</button>`;
    const bStop = html`<button class="btn btn-danger-ghost" data-act="contract-stop" data-id="${c.id}">${ic('stop')} Спри услугата</button>`;
    let banner = '';
    if (st.code === 'expiring') banner = html`<div class="decision k-${st.kind}"><div class="decision-t">${ic('alert')}<div><b>Договорът изтича след ${st.days} дни (${D.fmt(c.end)}). Нужно е решение.</b><span>${st.amend ? 'Има анекс в подготовка. Сигналите продължават, докато анексът не бъде подписан.' : 'Сигнал е изпратен до ръководителя на отдела и до управителя.'} <a href="#" data-act="email-contract" data-id="${c.id}">Виж имейла</a></span></div></div>${acts(html`${bRenew}<button class="btn" data-act="contract-amend" data-id="${c.id}">${ic('edit')} Измени (анекс)</button>${bStop}`)}</div>`;
    else if (st.code === 'grace') banner = html`<div class="decision k-warn"><div class="decision-t">${ic('clock')}<div><b>Договорът изтече на ${D.fmt(c.end)} — гратисен период до ${D.fmt(st.graceEnd)} (ден ${st.day}).</b><span>Посещенията продължават и са маркирани „договорът е изтекъл“. Нищо не спира само.</span></div></div>${acts(html`${bRenew}${bStop}`)}</div>`;
    else if (st.code === 'grace_expired') banner = html`<div class="decision k-danger"><div class="decision-t">${ic('alert')}<div><b>Договорът изтече на ${D.fmt(c.end)}, а гратисният период — на ${D.fmt(st.graceEnd)} (преди ${V.pl(st.daysOver, 'ден', 'дни')}).</b><span>Въпросът е ескалиран до управителя с ежедневно напомняне. Посещенията не спират сами, но са маркирани „без действащ договор“.</span></div></div>${acts(html`${bRenew}${bStop}`)}</div>`;
    else if (st.code === 'renewed') banner = html`<div class="decision k-ok"><div class="decision-t">${ic('checkCircle')}<div><b>Подновен до ${D.fmt(dec.newEnd)}.</b><span>Решение от ${dec.at}. Сигналите са преизчислени спрямо новата крайна дата.${dec.indexation ? ' Предвидена е индексация (по-късен етап).' : ''}</span></div></div>${can ? html`<div class="decision-a"><button class="btn btn-ghost" data-act="contract-undo" data-id="${c.id}">${ic('undo')} Отмени решението</button></div>` : ''}</div>`;
    else if (st.code === 'stop') banner = html`<div class="decision k-dark"><div class="decision-t">${ic('stop')}<div><b>${st.label}.</b><span>Решение от ${dec.at} · причина: ${dec.reason}. Засегнати: ${dec.impact.sites} обекта, ${dec.impact.visits} посещения. Обектите остават в системата с постоянните си кодове; историята се пази.</span></div></div>${can ? html`<div class="decision-a"><button class="btn" data-act="contract-undo" data-id="${c.id}">${ic('undo')} Отмени спирането</button></div>` : ''}</div>`;

    let body;
    if (tab === 'sites') {
      const regions = {};
      sites.forEach((s) => (regions[s.regionId] = (regions[s.regionId] || 0) + 1));
      const reg = regions[q().region] ? q().region : '';
      const list = sites.filter((s) => !reg || s.regionId === reg);
      const shown = list.slice(0, 80);
      body = html`<p class="muted">Тези обекти се обслужват по договора. ${st.needsDecision ? 'Ако договорът не бъде подновен, посещенията им след края му са условни.' : ''}</p>
        <div class="filters"><select name="region" data-change="q" aria-label="Регион"><option value="">Всички региони (${sites.length})</option>${Object.entries(regions).map(([r, n]) => html`<option value="${r}" ${reg === r ? 'selected' : ''}>${V.region(r).name} (${n})</option>`)}</select><span class="muted small">${V.pl(list.length, 'обект', 'обекта')}</span></div>
        <div class="table-wrap"><table class="table compact"><thead><tr><th>Код</th><th>Обект</th><th>Регион</th><th>Фирма-получател</th><th>План на посещенията</th></tr></thead><tbody>
          ${shown.map((s) => html`<tr><td class="mono nowrap">${V.lk.site(s.code)}</td><td>${V.lk.site(s.code, s.address)}</td><td class="small">${V.region(s.regionId).name}</td><td class="small">${V.lk.entity(s.entityId)}</td><td class="small">${planCell(s)}</td></tr>`)}</tbody></table></div>
        ${list.length > shown.length ? html`<p class="muted small">Показани са първите ${shown.length} от ${list.length}. Изберете регион.</p>` : ''}`;
    } else if (tab === 'visits') {
      const up = V.contractVisits(c.id, { days: 60, limit: 80 });
      const all = V.contractVisits(c.id, { days: 60 }).items;
      const cond = all.filter((x) => x.contractFlag).length;
      body = html`<div class="mini-tiles"><div><b>${V.num(up.total)}</b><span>предстоящи посещения до ${D.fmt(up.to)}</span></div><div><b>${up.sites}</b><span>обекта с посещения</span></div><div><b>${V.num(cond)}</b><span>${st.code === 'stop' ? 'анулирани (договорът е спрян)' : 'условни или маркирани заради договора'}</span></div></div>
        <div class="table-wrap"><table class="table compact"><thead><tr><th>Дата</th><th>Обект</th><th>Вариант</th><th>Изпълнител</th><th>Бележка</th></tr></thead><tbody>
          ${up.items.map((x) => html`<tr><td class="nowrap">${V.lk.visit(x.id, `${D.DOW_SHORT[D.dow(x.date)]} ${D.fmt(x.date)}`)}</td><td>${V.lk.site(x.code, html`<span class="mono">${x.code}</span> · ${V.site(x.code).address}`)}</td><td class="small">${V.variantName(x.variant)}</td><td class="small">${V.lk.team(x.assignees)}</td><td>${visitMarks(x)}</td></tr>`)}</tbody></table></div>
        ${up.total > up.items.length ? html`<p class="muted small">Показани са първите ${up.items.length} от ${V.num(up.total)} посещения. Посещенията на отделен обект са в страницата на обекта.</p>` : ''}`;
    } else if (tab === 'history') {
      const audit = V.S.audit.filter((a) => a.ref === c.id);
      const base = [
        [D.fmt(c.start), 'Системата', 'Договорът е въведен (пренесен от сегашната система)'],
        c.id === 'c-zenit' ? ['01.03.2026', 'Ръководител „Витрини“', 'Анекс № 2: индексация на цените с 3,1 % от 01.03.2026'] : null,
        c.term === 'fixed' && c.end && D.add(c.end, -60) <= today ? [D.fmt(D.add(c.end, -60)) + ' 07:00', 'Системата', 'Сигнал Т-60 изпратен'] : null,
        c.term === 'fixed' && c.end && D.add(c.end, -30) <= today ? [D.fmt(D.add(c.end, -30)) + ' 07:00', 'Системата', 'Сигнал Т-30 изпратен до ръководителя на отдела и управителя'] : null,
        c.lastRenewal ? [D.fmt(c.lastRenewal) + ' 00:05', 'Системата', `Автоматично подновяване с ${c.renewal} месеца (няма получено предизвестие)`] : null,
      ].filter(Boolean);
      body = html`<section class="card"><div class="card-h"><h2>${ic('list')} История на промените</h2><span class="muted small">кой, кога, какво</span></div>
        <div class="table-wrap"><table class="table compact"><thead><tr><th>Кога</th><th>Кой</th><th>Какво</th></tr></thead><tbody>
          ${audit.map((a) => html`<tr class="hl"><td class="nowrap small">${a.at}</td><td class="small">${a.who}</td><td>${a.what}</td></tr>`)}
          ${base.slice().reverse().map((a) => html`<tr><td class="nowrap small">${a[0]}</td><td class="small">${a[1]}</td><td>${a[2]}</td></tr>`)}
        </tbody></table></div></section>`;
    } else {
      const regions = {};
      sites.forEach((s) => (regions[s.regionId] = (regions[s.regionId] || 0) + 1));
      const up = V.contractVisits(c.id, { days: 60 });
      const timeline = c.end && c.term === 'fixed' ? [
        [D.add(c.end, -60), 'Сигнал Т-60 до ръководителя на отдела'],
        [D.add(c.end, -30), 'Сигнал Т-30 до ръководителя на отдела и управителя'],
        [D.add(c.end, -7), 'Сигнал Т-7 и ежедневно напомняне до решение'],
        [c.end, 'Край на договора. Без решение → гратисен период: посещенията продължават, маркирани'],
        [D.add(c.end, c.grace || 30), 'Край на гратисния период → ескалация до управителя. Спирането пак изисква изрично действие'],
      ] : [];
      body = html`<div class="grid two">
        <section class="card"><div class="card-h"><h2>Условия</h2></div><div class="card-b">${V.kv([
          ['Клиент', html`${V.lk.client(client.id)}<div class="muted small">${client.segment}</div>`],
          ['Вид', DATA().TERM_LABEL[c.term]],
          ['Срок', c.end ? `${D.fmt(c.start)} – ${D.fmt(V.contractEnd(c))}` : `от ${D.fmt(c.start)}, безсрочен`],
          c.term === 'evergreen' ? ['Подновяване', `автоматично с ${c.renewal} месеца, ако няма предизвестие`] : null,
          ['Предизвестие', `${c.notice} дни`],
          ['Ценова листа', V.canView('catalog') ? html`<a href="${V.href('/office/catalog', { tab: 'prices' })}">${DATA().priceLists[c.priceList].name}</a>` : DATA().priceLists[c.priceList].name],
          ['Индексация', c.indexation], ['Плащане', c.payment], ['Фактуриране', c.billing],
          c.ack ? ['Ел. потвърждение', c.ack] : null,
          ['Документи', html`${c.docs.map((d) => html`<div>${ic('file')} ${d}</div>`)}`],
        ])}</div></section>
        <section class="card"><div class="card-h"><h2>Обхват</h2></div><div class="card-b">
          <div class="mini-tiles"><div><b>${sites.length}</b><span>обекта</span></div><div><b>${V.num(up.total)}</b><span>посещения в следващите 60 дни</span></div><div><b>${V.price(V.contractMonthly(c), 0)}</b><span>на месец без ДДС</span></div></div>
          <table class="table compact"><thead><tr><th>Регион</th><th class="num">Обекти</th></tr></thead><tbody>
            ${Object.entries(regions).map(([r, n]) => html`<tr><td><a href="${V.href('/office/contracts/' + c.id, { tab: 'sites', region: r })}">${V.region(r).name}</a></td><td class="num">${n}</td></tr>`)}</tbody></table>
          <div class="detail-a"><button class="btn btn-sm" data-act="q" data-top data-q="${V.qbtn({ tab: 'sites' })}">${ic('building')} Засегнати обекти (${sites.length})</button><button class="btn btn-sm" data-act="q" data-top data-q="${V.qbtn({ tab: 'visits' })}">${ic('calendar')} Предстоящи посещения (${V.num(up.total)})</button></div>
        </div></section>
      </div>
      ${timeline.length ? html`<section class="card"><div class="card-h"><h2>${ic('bell')} Сигнали и какво става, ако няма решение</h2></div><div class="card-b"><ol class="timeline">
        ${timeline.map(([d, t]) => { const k = st.code === 'renewed' || st.code === 'stop' ? (d < today ? 'done' : 'off') : d < today ? 'done' : d === today ? 'now' : 'next'; return html`<li class="tl-${k}"><span class="tl-d">${D.fmt(d)}</span><span class="tl-t">${t}${k === 'now' ? html` ${V.chip('днес', 'danger')}` : k === 'done' ? html` ${V.chip('минало', 'muted')}` : k === 'off' ? html` ${V.chip('отпада след решението', 'muted')}` : ''}</span></li>`; })}
      </ol></div></section>` : ''}`;
    }
    return html`${V.pageHead(html`Договор ${c.no}`, { back: true, crumbs: [['Договори', V.href('/office/contracts')], [c.no]], chips: V.chip(st.label, st.kind), sub: client.name })}
      ${banner}
      ${V.qtabs('tab', tab, CONTRACT_PAGE_TABS.map(([k, l]) => [k, k === 'sites' ? `${l} (${sites.length})` : l]), { region: '' })}
      ${body}`;
  });
  V.missing = (msg) => html`<section class="card state-card"><div class="card-b"><h1>${ic('info')} ${msg}</h1><p><a class="btn" href="#/office">Към началния екран</a></p></div></section>`;
  V.act('email-contract', (d) => V.openModal('email-contract', { id: d.id }));

  // Поднови — един диалог с преглед на ефекта
  V.act('contract-renew', (d) => { if (V.denied('contracts')) return; V.U.form = { months: '12', prices: 'keep' }; V.openModal('renew', { id: d.id }); });
  const renewEnd = (c, months) => D.addMonths(V.contractEnd(c) < D.today() ? D.today() : V.contractEnd(c), +months);
  V.modals['renew'] = ({ id }) => {
    const c = V.contract(id);
    const f = V.U.form;
    const newEnd = renewEnd(c, f.months);
    const sites = V.contractSites(c).length;
    const up = V.contractVisits(c.id, { days: 60 });
    const cond = up.items.filter((x) => x.contractFlag).length;
    return {
      title: `Подновяване на ${c.no}`, icon: 'refresh',
      body: html`<div class="field"><span class="lbl">Удължаване с</span><div class="seg">${['12', '24', '36'].map((m) => html`<label class="seg-i ${f.months === m ? 'on' : ''}"><input type="radio" name="months" value="${m}" data-change="form" data-rerender ${f.months === m ? 'checked' : ''}>${m} месеца</label>`)}</div></div>
        <div class="field"><span class="lbl">Цени</span>
          <label class="radio"><input type="radio" name="prices" value="keep" data-change="form" ${f.prices === 'keep' ? 'checked' : ''}> Запази текущите цени</label>
          <label class="radio"><input type="radio" name="prices" value="index" data-change="form" ${f.prices === 'index' ? 'checked' : ''}> Подготви индексация (по-късен етап)</label></div>
        <div class="callout info"><div><b>Какво ще се промени</b>
          <ul><li>Нова крайна дата: <b>${D.fmt(newEnd)}</b>; следващ сигнал Т-60 на ${D.fmt(D.add(newEnd, -60))}.</li>
          <li><b>${V.pl(sites, 'обект продължава', 'обекта продължават')}</b> да се обслужват без прекъсване; плановете не се променят.</li>
          <li>${cond ? html`<b>${V.num(cond)}</b> от предстоящите ${V.num(up.total)} посещения (до ${D.fmt(up.to)}) вече няма да са условни или маркирани.` : html`Предстоящите ${V.num(up.total)} посещения остават без промяна.`}</li>
          <li>Въпросът излиза от „Нужно е внимание“; решението се записва в историята на договора.</li></ul></div></div>
        <div class="field"><span class="lbl">Документ</span><div class="file-drop">${ic('file')} Анекс за удължаване (PDF) — <span class="muted">в прототипа не се прикачва файл</span></div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="contract-renew-do" data-id="${id}">${ic('check')} Поднови до ${D.fmt(newEnd)}</button>`,
    };
  };
  V.act('contract-renew-do', (d) => {
    if (V.denied('contracts')) return;
    const c = V.contract(d.id);
    const newEnd = renewEnd(c, V.U.form.months);
    V.U.modal = null;
    V.commit((S) => {
      S.contracts[c.id] = { decision: 'renewed', newEnd, at: V.nowStamp(), indexation: V.U.form.prices === 'index' };
      V.audit(`Подновяване до ${D.fmt(newEnd)} (${V.U.form.months} месеца)${V.U.form.prices === 'index' ? '; предстои индексация' : ''}`, c.id);
    });
    V.toast(`Договор ${c.no} е подновен до ${D.fmt(newEnd)}`, { sub: 'Въпросът е затворен в „Нужно е внимание“. Решението е в историята на договора.' });
  });
  // Измени (анекс)
  V.act('contract-amend', (d) => { if (V.denied('contracts')) return; V.U.form = { type: 'sites', eff: D.add(D.today(), 7) }; V.openModal('amend', { id: d.id }); });
  V.modals['amend'] = ({ id }) => {
    const c = V.contract(id);
    const f = V.U.form;
    return {
      title: `Анекс към ${c.no}`, icon: 'edit',
      body: html`<div class="field"><span class="lbl">Какво се променя</span>
        ${[['extend', 'Удължаване на срока с анекс'], ['sites', 'Добавяне или премахване на обекти'], ['prices', 'Промяна на цени']].map(([k, l]) => html`<label class="radio"><input type="radio" name="type" value="${k}" data-change="form" ${f.type === k ? 'checked' : ''}> ${l}</label>`)}</div>
        <label class="field"><span class="lbl">В сила от</span><select name="eff" data-change="form">${[D.add(D.today(), 7), '2027-01-01', D.add(c.end, 1)].map((x) => html`<option value="${x}" ${f.eff === x ? 'selected' : ''}>${D.fmt(x)}</option>`)}</select></label>
        <div class="callout warn small">${ic('info')}<div>Докато анексът е в подготовка, сигналите за изтичане продължават и въпросът остава в „Нужно е внимание“.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="contract-amend-do" data-id="${id}">Създай чернова на анекс</button>`,
    };
  };
  V.act('contract-amend-do', (d) => {
    if (V.denied('contracts')) return;
    const c = V.contract(d.id);
    V.U.modal = null;
    V.commit((S) => { S.contracts[c.id] = { decision: 'amend', at: V.nowStamp() }; V.audit('Създадена чернова на анекс (сигналите остават активни до подписване)', c.id); });
    V.toast('Черновата на анекса е създадена', { kind: 'info', sub: 'Сигналите за изтичане остават активни до подписването.' });
  });
  // Спри услугата — преглед на ефекта и изрично потвърждение
  const normNo = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, '').replace(/^D/, 'Д');
  V.act('contract-stop', (d) => { if (V.denied('contracts')) return; V.U.form = { from: 'end', reason: '', comment: '', typed: '' }; V.openModal('stop', { id: d.id }); });
  V.modals['stop'] = ({ id }) => {
    const c = V.contract(id);
    const f = V.U.form;
    const st = V.contractStatus(c);
    const endFrom = st.expired ? D.add(D.today(), 1) : D.add(c.end, 1);
    const from = f.from === 'now' ? D.add(D.today(), 1) : endFrom;
    const imp = V.contractImpact(c, from);
    V.formRules.stop = (F) => !!F.reason && normNo(F.typed) === normNo(c.no);
    return {
      title: `Спиране на услугата · ${c.no}`, icon: 'stop', kind: 'modal-danger', size: 'modal-lg',
      body: html`<p>Преди да спрете, вижте какво ще бъде засегнато. <b>Без потвърждение нищо не се променя.</b></p>
        <div class="field"><span class="lbl">От коя дата?</span><div class="seg">
          <label class="seg-i ${f.from === 'end' ? 'on' : ''}"><input type="radio" name="from" value="end" data-change="form" data-rerender ${f.from === 'end' ? 'checked' : ''}>${st.expired ? 'От утре (договорът вече е изтекъл)' : `От края на договора (${D.fmt(endFrom)})`}</label>
          ${st.expired ? '' : html`<label class="seg-i ${f.from === 'now' ? 'on' : ''}"><input type="radio" name="from" value="now" data-change="form" data-rerender ${f.from === 'now' ? 'checked' : ''}>Веднага (от ${D.fmt(D.add(D.today(), 1))})</label>`}</div></div>
        <div class="impact">
          <div class="impact-i"><b>${imp.sites}</b><span>обекта спират</span></div>
          <div class="impact-i"><b>${V.num(imp.visits)}</b><span>бъдещи посещения се анулират<br><em>до ${D.fmt(imp.horizonEnd)} (60 дни напред)</em></span></div>
          <div class="impact-i"><b>${V.price(imp.monthly, 0)}</b><span>месечен приход без ДДС</span></div>
          <div class="impact-i"><b>${imp.emps}</b><span>служители с променени графици</span></div>
        </div>
        <details class="details"><summary>Разбивка по региони (${Object.keys(imp.regions).length})</summary><table class="table compact"><thead><tr><th>Регион</th><th class="num">Обекти</th><th class="num">Посещения до ${D.fmtShort(imp.horizonEnd)}</th></tr></thead><tbody>
          ${Object.entries(imp.regions).map(([r, x]) => html`<tr><td>${V.region(r).name}</td><td class="num">${x.sites}</td><td class="num">${x.visits}</td></tr>`)}</tbody></table></details>
        <ul class="checks small"><li>Плановете на обектите спират от ${D.fmt(from)}; посещенията след тази дата се анулират с причина „договорът е спрян“.</li><li>Обектите остават в системата със статус „спрян“ и постоянните си кодове. Историята и протоколите се пазят.</li><li>До ${D.fmt(from)} решението може да бъде отменено.</li></ul>
        <div class="grid two tight">
          <label class="field"><span class="lbl">Причина *</span><select name="reason" data-change="form"><option value="">— изберете —</option>${['Клиентът прекратява договора', 'Неплащане', 'Изтичане без подновяване', 'Друго'].map((r) => html`<option ${f.reason === r ? 'selected' : ''}>${r}</option>`)}</select></label>
          <label class="field"><span class="lbl">Коментар</span><input name="comment" value="${f.comment}" data-input="form" placeholder="по желание"></label>
        </div>
        <label class="field"><span class="lbl">За да потвърдите, въведете номера на договора: <b>${c.no}</b></span><input name="typed" value="${f.typed}" data-input="form" autocomplete="off" placeholder="${c.no}" class="mono"></label>`,
      footer: html`<button class="btn btn-primary" data-act="modal-close">Отказ — не спирай</button><button class="btn btn-danger" data-act="contract-stop-do" data-id="${id}" data-enable-if="stop" disabled>${ic('stop')} Спри услугата от ${D.fmt(from)}</button>`,
    };
  };
  V.act('contract-stop-do', (d) => {
    if (V.denied('contracts')) return;
    const c = V.contract(d.id);
    const st = V.contractStatus(c);
    const from = V.U.form.from === 'now' || st.expired ? D.add(D.today(), 1) : D.add(c.end, 1);
    const imp = V.contractImpact(c, from);
    const reason = V.U.form.reason;
    V.U.modal = null;
    V.commit((S) => {
      S.contracts[c.id] = { decision: 'stop', stopFrom: from, reason, comment: V.U.form.comment, at: V.nowStamp(), impact: { sites: imp.sites, visits: imp.visits } };
      V.audit(`Спиране на услугата от ${D.fmt(from)} · причина: ${reason} · засегнати ${imp.sites} обекта и ${imp.visits} посещения`, c.id);
    });
    V.toast(`Спирането е насрочено от ${D.fmt(from)}`, { kind: 'warn', sub: 'Решението може да бъде отменено до тази дата.' });
  });
  V.act('contract-undo', (d) => {
    if (V.denied('contracts')) return;
    V.commit((S) => { delete S.contracts[d.id]; V.audit('Решението е отменено', d.id); });
    V.toast('Решението е отменено', { kind: 'info' });
  });

  // ================================================================ Картотека: клиенти и фирми
  V.onInput('clients-q', (el) => { clearTimeout(V.U.clientsT); const val = el.value; V.U.clientsT = setTimeout(() => { V.setQuery({ q: val }); const i = document.querySelector('[data-input="clients-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); });
  V.views.clients = () => V.officeShell('clients', () => {
    const items = V.attentionItems({ role: V.S.role });
    const f = { status: V.CLIENT_TABS.some((t) => t[0] === q().st) ? q().st : 'all', letter: q().l || '', q: q().q || '' };
    const list = V.clientList(f);
    const letters = V.clientLetters();
    return html`${V.pageHead('Клиенти', { sub: 'Клиент или група › фирми-получатели на фактури › обекти' })}
      ${V.qtabs('st', f.status, V.CLIENT_TABS.map((t) => [t[0], t[1], V.clientList({ status: t[0] }).length]))}
      <div class="filters">
        <label class="search">${ic('search')}<input data-input="clients-q" value="${f.q}" placeholder="Търси по име или ЕИК" aria-label="Търсене в клиентите"></label>
        <span class="muted small">${V.pl(list.length, 'клиент', 'клиента')}</span>
        ${f.letter || f.q ? html`<button class="btn btn-sm btn-ghost" data-act="q" data-q="${V.qbtn({ l: '', q: '' })}">${ic('x')} Изчисти</button>` : ''}
      </div>
      <div class="az" role="group" aria-label="Първа буква">${letters.map((L) => html`<button class="${f.letter === L ? 'on' : ''}" data-act="q" data-q="${V.qbtn({ l: f.letter === L ? '' : L })}" aria-pressed="${f.letter === L ? 'true' : 'false'}">${L}</button>`)}</div>
      ${list.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Клиент / група</th><th class="num">Фирми</th><th class="num">Обекти</th><th>Договор</th><th class="num">Отворени въпроси</th></tr></thead><tbody>
        ${list.map((c) => { const con = V.clientContract(c.id); const st = con ? V.contractStatus(con) : null; const n = items.filter((x) => x.refs && x.refs.clientId === c.id).length; return html`<tr class="row-link" data-href="${V.href('/office/clients/' + c.id)}">
          <td><a href="${V.href('/office/clients/' + c.id)}"><b>${c.name}</b></a> ${c.group ? V.chip('група', 'violet', 'layers') : ''}<div class="muted small">${c.segment}</div></td>
          <td class="num">${V.clientEntities(c.id).length}</td><td class="num">${V.clientSites(c.id).length}</td>
          <td>${con ? html`${V.lk.contract(con.id, con.no)} ${V.chip(st.label, st.kind)}` : '—'}</td>
          <td class="num">${n ? html`<b class="warn-text">${n}</b>` : '—'}</td></tr>`; })}</tbody></table></div>` : html`<section class="card"><div class="card-b">${V.empty(f.status === 'casual' ? 'В прототипа няма клиенти без договор.' : f.status === 'inactive' ? 'Няма деактивирани клиенти.' : 'Няма клиенти с тези филтри.')}</div></section>`}`;
  });
  const CLIENT_PAGE_TABS = [['profile', 'Профил'], ['sites', 'Обекти'], ['contracts', 'Договори'], ['visits', 'Посещения'], ['reports', 'Справки']];
  V.views.client = ({ clientId }) => V.officeShell('clients', () => {
    const c = V.client(clientId);
    if (!c) return V.missing('Няма такъв клиент.');
    const ents = V.clientEntities(c.id);
    const con = V.clientContract(c.id);
    const st = con ? V.contractStatus(con) : null;
    const bills = ents.map((e) => V.billingFor(e.id));
    const net = bills.reduce((s, b) => s + b.net, 0), lines = bills.reduce((s, b) => s + b.lines.length, 0), exc = bills.reduce((s, b) => s + b.exceptions.length, 0);
    const byRegion = V.clientSitesByRegion(c.id);
    const items = attnFor((r) => r.clientId === c.id);
    const tab = CLIENT_PAGE_TABS.some((t) => t[0] === q().tab) ? q().tab : 'profile';
    const conCard = html`<section class="card"><div class="card-h"><h2>${ic('file')} Договор</h2></div><div class="card-b">${con ? V.kv([
          ['Договор', html`${V.lk.contract(con.id)} ${V.chip(st.label, st.kind)}`],
          ['Срок', con.end ? `${D.fmt(con.start)} – ${D.fmt(V.contractEnd(con))}` : `от ${D.fmt(con.start)}, безсрочен`],
          ['Ценова листа', DATA().priceLists[con.priceList].name], ['Фактуриране', con.billing],
        ]) : V.empty('Няма договор.')}</div></section>`;
    const entTable = html`<section class="card"><div class="card-h"><h2>${ic('building')} Фирми-получатели</h2><span class="muted small">${ents.length}</span></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Фирма</th><th>ЕИК</th><th class="num">Обекти</th><th>Справка за ноември</th></tr></thead><tbody>
        ${ents.map((e, i) => { const b = bills[i]; return html`<tr><td>${V.lk.entity(e.id)}</td><td class="mono small">${V.entityEik(e)} ${b.eikOk ? '' : V.chip('невалиден', 'danger')}</td><td class="num">${V.entitySites(e.id).length}</td><td>${V.lk.statement(e.id, V.billChip(b))}</td></tr>`; })}</tbody></table></div></section>`;
    let body;
    if (tab === 'sites') {
      const all = V.clientSites(c.id);
      const reg = byRegion.some((g) => g.region.id === q().region) ? q().region : '';
      const list = all.filter((s) => !reg || s.regionId === reg);
      const shown = list.slice(0, 80);
      body = html`<div class="filters"><select name="region" data-change="q" aria-label="Регион"><option value="">Всички региони (${all.length})</option>${byRegion.map((g) => html`<option value="${g.region.id}" ${reg === g.region.id ? 'selected' : ''}>${g.region.name} (${g.sites.length})</option>`)}</select><span class="muted small">${V.pl(list.length, 'обект', 'обекта')}</span>${V.canView('sites') ? html`<a class="btn btn-sm btn-ghost" href="${V.href('/office/sites', { client: c.id, region: reg })}">Отвори в списъка „Обекти“</a>` : ''}</div>
        <div class="table-wrap"><table class="table compact"><thead><tr><th>Код</th><th>Обект</th><th>Регион</th><th>Фирма-получател</th><th>План на посещенията</th></tr></thead><tbody>
          ${shown.map((s) => html`<tr><td class="mono nowrap">${V.lk.site(s.code)}</td><td>${V.lk.site(s.code, `${s.address}, ${s.city}`)}</td><td class="small">${V.region(s.regionId).name}</td><td class="small">${V.lk.entity(s.entityId)}</td><td class="small">${planCell(s)}</td></tr>`)}</tbody></table></div>
        ${list.length > shown.length ? html`<p class="muted small">Показани са първите ${shown.length} от ${list.length}. Изберете регион.</p>` : ''}`;
    } else if (tab === 'contracts') {
      body = html`${conCard}${con ? html`<p><a class="btn" href="${V.href('/office/contracts/' + con.id, { tab: 'sites' })}">${ic('building')} Обектите по договора и планът на посещенията им</a></p>` : ''}`;
    } else if (tab === 'visits') {
      const up = con ? V.contractVisits(con.id, { days: 14, limit: 60 }) : null;
      body = up && up.items.length ? html`<p class="muted">Предстоящи посещения на обектите на клиента до ${D.fmt(up.to)}. Посещенията на отделен обект са в страницата му.</p>
        <div class="table-wrap"><table class="table compact"><thead><tr><th>Дата</th><th>Обект</th><th>Вариант</th><th>Изпълнител</th><th>Бележка</th></tr></thead><tbody>
          ${up.items.map((x) => html`<tr><td class="nowrap">${V.lk.visit(x.id, `${D.DOW_SHORT[D.dow(x.date)]} ${D.fmt(x.date)}`)}</td><td>${V.lk.site(x.code, html`<span class="mono">${x.code}</span> · ${V.site(x.code).address}`)}</td><td class="small">${V.variantName(x.variant)}</td><td class="small">${V.lk.team(x.assignees)}</td><td>${visitMarks(x)}</td></tr>`)}</tbody></table></div>
        ${up.total > up.items.length ? html`<p class="muted small">Показани са първите ${up.items.length} от ${V.num(up.total)} посещения.</p>` : ''}` : html`<section class="card"><div class="card-b">${V.empty('Няма предстоящи посещения.')}</div></section>`;
    } else if (tab === 'reports') {
      body = html`<section class="card"><div class="card-h"><h2>${ic('invoice')} Ноември 2026</h2></div><div class="card-b">
          <div class="mini-tiles"><div><b>${V.num(lines)}</b><span>посещения в справките</span></div><div><b>${V.price(net, 0)}</b><span>без ДДС</span></div><div><b>${exc}</b><span>изключения за решаване</span></div></div>
          <div class="report-actions">${V.canView('reports') ? html`<a class="btn btn-primary" href="${V.href('/office/reports', { tab: 'clients', client: c.id })}">${ic('chart')} Справки по клиенти</a>` : ''}${V.canView('billing') ? html`<a class="btn" href="${V.href('/office/billing', { group: c.id })}">${ic('invoice')} Към месечното приключване</a>` : ''}</div></div></section>
        ${entTable}`;
    } else {
      body = html`<div class="grid two">
        ${conCard}
        <section class="card"><div class="card-h"><h2>${ic('invoice')} Ноември 2026</h2>${V.canView('billing') ? html`<a class="btn btn-sm" href="${V.href('/office/billing', { group: c.id })}">Виж във Фактуриране</a>` : ''}</div><div class="card-b">
          <div class="mini-tiles"><div><b>${V.num(lines)}</b><span>посещения в справките</span></div><div><b>${V.price(net, 0)}</b><span>без ДДС</span></div><div><b>${exc}</b><span>изключения за решаване</span></div></div>
          <p class="muted small">${V.pl(ents.length, 'справка', 'справки')}: ${bills.filter((b) => ['approved', 'exported'].includes(b.status)).length} одобрени или експортирани.</p></div></section>
      </div>
      <section class="card"><div class="card-h"><h2>${ic('alert')} Отворени въпроси</h2><span class="muted small">${items.length}</span></div>${openItems(items, 'Няма отворени въпроси за този клиент.')}</section>
      ${entTable}
      <section class="card"><div class="card-h"><h2>${ic('pin')} Обекти по региони</h2><button class="btn btn-sm" data-act="q" data-top data-q="${V.qbtn({ tab: 'sites', region: '' })}">Всички обекти</button></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Регион</th><th class="num">Обекти</th><th></th></tr></thead><tbody>
        ${byRegion.map((g) => html`<tr><td>${g.region.name}</td><td class="num">${g.sites.length}</td><td><button class="link-btn" data-act="q" data-top data-q="${V.qbtn({ tab: 'sites', region: g.region.id })}">Виж обектите</button></td></tr>`)}</tbody></table></div></section>`;
    }
    return html`${V.pageHead(c.name, { back: true, crumbs: [['Клиенти', V.href('/office/clients')], [c.name]], chips: c.group ? V.chip('група', 'violet', 'layers') : '', actions: V.canView('plan') ? html`<a class="btn" href="${V.href('/office/plan/board', { client: c.id })}">${ic('board')} Виж в График</a>` : '', sub: `${c.segment} · ${V.pl(ents.length, 'фирма', 'фирми')} · ${V.pl(V.clientSites(c.id).length, 'обект', 'обекта')}` })}
      ${V.qtabs('tab', tab, CLIENT_PAGE_TABS, { region: '' })}
      ${body}`;
  });
  V.views.entity = ({ entityId }) => V.officeShell('clients', () => {
    const e = V.entity(entityId);
    if (!e) return V.missing('Няма такава фирма.');
    const c = V.client(e.clientId);
    const con = V.clientContract(c.id);
    const b = V.billingFor(e.id);
    const sites = V.entitySites(e.id);
    return html`${V.pageHead(e.name, { back: true, crumbs: [['Клиенти', V.href('/office/clients')], [c.name, V.href('/office/clients/' + c.id)], [e.name]], sub: `Фирма-получател на фактури · ${c.name}` })}
      <div class="grid two">
        <section class="card"><div class="card-h"><h2>Данни за фактуриране</h2></div><div class="card-b">${V.kv([
          ['ЕИК', html`<span class="mono">${V.entityEik(e)}</span> ${b.eikOk ? V.chip('валиден', 'ok') : V.chip('невалиден — контролната цифра не съвпада', 'danger')}`],
          ['ДДС №', `BG${V.entityEik(e)}`], ['Адрес', e.address], ['Фактури на', e.email],
          ['Група / клиент', V.lk.client(c.id)], con ? ['Договор', V.lk.contract(con.id)] : null,
        ])}</div></section>
        <section class="card"><div class="card-h"><h2>${ic('invoice')} Справка за ноември 2026</h2></div><div class="card-b">
          ${V.kv([['Статус', V.billChip(b)], ['Посещения', b.lines.length], ['Без ДДС', V.price(b.net)], ['Изключения', b.exceptions.length || 'няма']])}
          ${V.canView('billing') ? html`<a class="btn" href="${V.href('/office/billing/' + e.id)}">${ic('invoice')} Отвори справката</a>` : html`<span class="muted small">Справката се вижда от ръководителя и счетоводителя.</span>`}</div></section>
      </div>
      <section class="card"><div class="card-h"><h2>${ic('building')} Обекти на фирмата</h2><span class="muted small">${sites.length}</span></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Код</th><th>Адрес</th><th>Регион</th><th>План на посещенията</th></tr></thead><tbody>
        ${sites.slice(0, 60).map((s) => html`<tr><td class="mono nowrap">${V.lk.site(s.code)}</td><td>${V.lk.site(s.code, `${s.address}, ${s.city}`)}</td><td class="small">${V.region(s.regionId).name}</td><td class="small">${planCell(s)}</td></tr>`)}</tbody></table></div>
        ${sites.length > 60 ? html`<div class="card-b"><a href="${V.href('/office/sites', { client: c.id })}">Всички ${sites.length} обекта ${ic('chevR')}</a></div>` : ''}</section>`;
  });


  // ================================================================ Справки: по клиенти (същите стъпки като в сегашната система) и по региони
  const REPORT_TABS = [['clients', 'Справки по клиенти'], ['regions', 'Справки по региони']];
  V.onChange('report-q', (el) => { const p = { [el.name]: el.value, show: '' }; if (el.name === 'client') { p.entity = ''; p.site = ''; } if (el.name === 'entity') p.site = ''; V.setQuery(p); });
  V.views.reports = () => V.officeShell('reports', () => {
    const Q = q();
    const tab = Q.tab === 'regions' ? 'regions' : 'clients';
    let body;
    if (tab === 'regions') {
      const r = V.regionReport();
      body = html`<p class="muted">Посещенията, включени в справките за ноември 2026, по региони. Сборът е същият като във „Фактуриране“.</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Регион</th><th class="num">Обекти</th><th class="num">Посещения</th><th class="num">Сума без ДДС</th></tr></thead><tbody>
          ${r.rows.map((x) => html`<tr><td>${x.region.name}</td><td class="num">${x.sites}</td><td class="num">${V.num(x.visits)}</td><td class="num">${V.price(x.net)}</td></tr>`)}
          <tr class="hl"><td><b>Общо</b></td><td class="num"></td><td class="num"><b>${V.num(r.visits)}</b></td><td class="num"><b>${V.price(r.net)}</b></td></tr></tbody></table></div>
        ${V.canView('billing') ? html`<p><a class="btn" href="${V.href('/office/billing')}">${ic('invoice')} Към месечното приключване</a></p>` : ''}`;
    } else {
      const client = V.client(Q.client) || null;
      const ents = client ? V.clientEntities(client.id) : [];
      const ent = ents.find((e) => e.id === Q.entity) || (ents.length === 1 ? ents[0] : null);
      const sites = ent ? V.entitySites(ent.id) : [];
      const site = sites.find((x) => x.code === Q.site) || null;
      const show = Q.show === '1' && !!ent;
      const b = ent ? V.billingFor(ent.id) : null;
      const clients = DATA().clients.slice().sort((a, c2) => a.name.localeCompare(c2.name, 'bg'));
      body = html`<section class="card"><div class="card-b">
          <div class="report-form">
            <label>Клиент<select name="client" data-change="report-q" aria-label="Клиент"><option value="">Изберете клиент…</option>${clients.map((c) => html`<option value="${c.id}" ${client && client.id === c.id ? 'selected' : ''}>${c.name}</option>`)}</select></label>
            ${ents.length > 1 ? html`<label>Фирма-получател<select name="entity" data-change="report-q" aria-label="Фирма-получател"><option value="">Изберете фирма…</option>${ents.map((e) => html`<option value="${e.id}" ${ent && ent.id === e.id ? 'selected' : ''}>${e.name}</option>`)}</select></label>` : ''}
            <label>Период (начална – крайна дата)<select name="period" data-change="report-q" aria-label="Период"><option value="2026-11">01.11.2026 – 30.11.2026</option></select></label>
            <label>Обект<select name="site" data-change="report-q" aria-label="Обект" ${ent ? '' : 'disabled'}><option value="">Всички обекти</option>${sites.slice(0, 250).map((x) => html`<option value="${x.code}" ${site && site.code === x.code ? 'selected' : ''}>${x.code} · ${x.address}</option>`)}</select></label>
          </div>
          <div class="report-actions">
            <button class="btn btn-primary" data-act="q" data-q="${V.qbtn({ show: '1' })}" ${ent ? '' : 'disabled'}>${ic('eye')} Покажи</button>
            <button class="btn" data-act="toast" data-msg="В прототипа не се създава Excel файл. В „Фактуриране“ има примерен експорт за счетоводството." ${ent ? '' : 'disabled'}>Excel</button>
            ${ent ? html`<a class="btn" href="#/doc/statement/${ent.id}">PDF</a>` : html`<button class="btn" disabled>PDF</button>`}
          </div>
          <p class="muted small">В прототипа има данни само за ноември 2026. ${client && ents.length > 1 && !ent ? 'Клиентът е група: справката е по фирма-получател, както се издават фактурите.' : ''}</p>
        </div></section>
        ${show ? html`<section class="card"><div class="card-h"><h2>${ic('invoice')} Справка към фактура · ${ent.name}</h2>${V.billChip(b)}</div><div class="card-b">
            <p>${b.exceptions.length ? html`<b class="warn-text">${V.pl(b.exceptions.length, 'изключение', 'изключения')} за решаване</b> — посещенията, които не са включени в сумата, са изброени в края на справката. ` : 'Няма изключения. '}Това е същият документ, който се одобрява и експортира във „Фактуриране“.</p>
            <div class="report-actions">${V.canView('billing') ? html`<a class="btn btn-primary" href="${V.href('/office/billing', { group: client.id })}">${ic('invoice')} Към месечното приключване</a><a class="btn" href="${V.href('/office/billing/' + ent.id)}">Отвори справката във „Фактуриране“</a>` : V.roNote('Одобряването е във „Фактуриране“')}</div>
            <div class="report-doc">${V.canSeePrices() ? V.docs.statement(ent.id, { links: true, site: site ? site.code : '' }) : V.empty('Сумите са скрити за тази роля.', 'lock')}</div></div></section>` : ''}`;
    }
    return html`${V.pageHead('Справки', { sub: 'Справки по клиенти и по региони · период ноември 2026' })}
      ${V.qtabs('tab', tab, REPORT_TABS, { show: '' })}
      ${body}`;
  });

  // ================================================================ Картотека: обекти
  V.onInput('sites-q', (el) => { clearTimeout(V.U.sitesT); const val = el.value; V.U.sitesT = setTimeout(() => { V.setQuery({ q: val }); const i = document.querySelector('[data-input="sites-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); });
  V.views.sites = () => V.officeShell('sites', () => {
    const f = { client: q().client || '', region: q().region || '', q: q().q || '' };
    const needle = f.q.trim().toLowerCase();
    const list = DATA().sites.filter((s) => (!f.client || s.clientId === f.client) && (!f.region || s.regionId === f.region) && (!needle || (s.code + ' ' + s.address + ' ' + s.city + ' ' + V.client(s.clientId).short + ' ' + V.entity(s.entityId).name).toLowerCase().includes(needle)));
    const shown = list.slice(0, 60);
    return html`${V.pageHead('Обекти', { sub: 'Всеки обект има постоянен код, който не се преизползва. Планът на посещенията е в страницата на обекта.' })}
      <div class="filters">
        <label class="search">${ic('search')}<input data-input="sites-q" value="${f.q}" placeholder="Код, адрес, клиент" aria-label="Търсене в обектите"></label>
        <select name="client" data-change="q" aria-label="Клиент"><option value="">Всички клиенти</option>${DATA().clients.map((c) => html`<option value="${c.id}" ${f.client === c.id ? 'selected' : ''}>${c.short}</option>`)}</select>
        <select name="region" data-change="q" aria-label="Регион"><option value="">Всички региони</option>${DATA().regions.map((r) => html`<option value="${r.id}" ${f.region === r.id ? 'selected' : ''}>${r.name}</option>`)}</select>
        <span class="muted small">${V.pl(list.length, 'обект', 'обекта')}</span>
        ${f.client || f.region || f.q ? html`<button class="btn btn-sm btn-ghost" data-act="q" data-q="${V.qbtn({ client: '', region: '', q: '' })}">${ic('x')} Изчисти филтрите</button>` : ''}
      </div>
      ${shown.length ? html`<div class="table-wrap"><table class="table">
        <thead><tr><th>Код</th><th>Обект</th><th>Регион</th><th>План на посещенията</th><th></th></tr></thead>
        <tbody>${shown.map((s) => html`<tr class="row-link" data-href="${V.href('/office/sites/' + s.code)}">
          <td class="mono nowrap"><a href="${V.href('/office/sites/' + s.code)}">${s.code}</a></td>
          <td>${V.client(s.clientId).short} – ${s.address}${s.cluster ? html` ${V.chip(DATA().clusters[s.cluster].name, 'violet', 'layers')}` : ''}<div class="muted small">${V.entity(s.entityId).name}</div></td>
          <td class="small">${V.region(s.regionId).name}</td>
          <td class="small">${V.planWords(s)}</td><td>${ic('chevR')}</td></tr>`)}</tbody></table></div>` : html`<section class="card"><div class="card-b">${V.empty('Няма обекти с тези филтри.')}</div></section>`}
      ${list.length > shown.length ? html`<p class="muted small">Показани са първите ${shown.length} от ${list.length}. Стеснете с търсене или филтър.</p>` : ''}`;
  });

  // ---------------------------------------------------------------- Страница на обект
  const SITE_TABS = [['overview', 'Преглед'], ['plan', 'План на посещенията'], ['visits', 'Посещения'], ['contract', 'Договор и цени'], ['contacts', 'Контакти'], ['history', 'История']];
  const PREVIEW_FROM = '2026-12-01', PREVIEW_TO = '2027-11-30';
  V.U.planDraft = {};
  const draftOf = (site) => { if (!V.U.planDraft[site.code]) { const p = clone(V.planOf(site)); delete p.effectiveFrom; delete p.savedAt; V.U.planDraft[site.code] = p; } return V.U.planDraft[site.code]; };
  const stripMeta = (p) => { const x = clone(p); delete x.effectiveFrom; delete x.savedAt; return x; };
  const curCode = () => (V.path().match(/sites\/([^/]+)/) || [])[1];
  const visitRow = (it) => html`<tr><td class="nowrap">${V.lk.visit(it.id, `${D.DOW_SHORT[D.dow(it.date)]} ${D.fmt(it.date)}`)}</td><td class="small">${V.variantName(it.variant)}</td><td class="small">${V.lk.team(it.assignees)}</td><td>${V.statusChip(it.status)} ${visitMarks(it)}</td><td>${it.protocol ? html`<a href="#" data-act="open-protocol" data-id="${it.id}">${it.protocol}</a>` : html`<span class="muted small">—</span>`}</td></tr>`;

  V.views.site = ({ code }) => V.officeShell('sites', () => {
    const site = V.site(code);
    if (!site) return V.missing('Няма обект с такъв код.');
    const client = V.client(site.clientId);
    const ent = V.entity(site.entityId);
    const tab = SITE_TABS.some((t) => t[0] === q().tab) ? q().tab : 'overview';
    const editing = tab === 'plan' && q().edit === '1' && V.canEdit('sites');
    const crumbs = (client.group ? [[client.name, V.href('/office/clients/' + client.id)]] : []).concat([[ent.name, V.href('/office/entities/' + ent.id)], [site.code]]);
    const body = tab === 'plan' ? (editing ? planEditor(site) : planRead(site)) : tab === 'visits' ? siteVisitsTab(site) : tab === 'contract' ? siteContract(site) : tab === 'contacts' ? siteContacts(site) : tab === 'history' ? siteHistory(site) : siteOverview(site);
    const onBoard = DATA().sched.find((x) => x.code === site.code && V.BOARD_DATES().includes(x.date) && !V.cancelOf(x));
    return html`${V.pageHead(html`<span class="mono">${site.code}</span> · ${client.short} – ${site.address}`, { back: true, crumbs, actions: V.canView('plan') && !editing ? html`<a class="btn" href="${V.href('/office/plan/board', { site: site.code, date: onBoard && onBoard.date !== D.today() ? onBoard.date : '' })}">${ic('board')} Виж в График</a>` : '', chips: site.cluster ? V.chip(`Клъстер: ${DATA().clusters[site.cluster].name}`, 'violet', 'layers') : '', sub: `${site.city} · ${V.region(site.regionId).name}` })}
      ${editing ? html`<div class="edit-bar">${ic('edit')} <b>Промяна на плана на посещенията на обект ${site.code}</b><span class="muted">— нищо не се записва, докато не прегледате и потвърдите промените.</span></div>` : V.qtabs('tab', tab, SITE_TABS, { edit: '', pv: '' })}
      ${body}`;
  });

  function siteOverview(site) {
    const sv = V.siteVisits(site.code, { days: 60 });
    const last = sv.past.find((x) => ['verified', 'verified_exc', 'review', 'disputed'].includes(x.status));
    const plan = V.planOf(site);
    const con = V.contract(site.contractId);
    const cst = V.contractStatus(con);
    const items = attnFor((r) => r.code === site.code || (r.contractId === con.id));
    const pol = V.policyFor(site).eff;
    return html`<div class="grid two">
      <section class="card"><div class="card-h"><h2>${ic('checkCircle')} Последно и следващи посещения</h2><button class="btn btn-sm" data-act="q" data-top data-q="${V.qbtn({ tab: 'visits' })}">Всички посещения</button></div><div class="card-b">
        ${V.kv([
          ['Последно почистване', last ? html`${V.lk.visit(last.id, D.long(last.date))} ${V.statusChip(last.status)}<div class="small">от ${V.lk.team(last.assignees)} · ${V.variantName(last.variant).toLowerCase()}${last.protocol ? html` · <a href="#" data-act="open-protocol" data-id="${last.id}">протокол ${last.protocol}</a>` : ''}</div>` : 'няма запис'],
          ['Следващи', sv.upcoming.length ? html`${sv.upcoming.slice(0, 3).map((x) => html`<div>${V.lk.visit(x.id, `${D.DOW_SHORT[D.dow(x.date)]} ${D.fmt(x.date)}`)} · ${V.variantName(x.variant).toLowerCase()} · ${V.lk.team(x.assignees)} ${visitMarks(x)}</div>`)}` : 'няма предстоящи'],
          ['Обикновено обслужва', html`${V.lk.person(plan.assignee)}${plan.second ? html` и ${V.lk.person(plan.second)} (екип от двама)` : ''}`],
          ['План', html`${V.planSummary(plan)} <button class="btn btn-sm btn-ghost" data-act="q" data-top data-q="${V.qbtn({ tab: 'plan' })}">Виж плана</button>`],
        ])}</div></section>
      <section class="card"><div class="card-h"><h2>${ic('building')} Обект</h2></div><div class="card-b">${V.kv([
        ['Постоянен код', html`<b class="mono">${site.code}</b>`],
        ['Адрес', `${site.address}, ${site.city}`], ['Работно време', site.hours], ['Достъп', site.access],
        ['Клиент', V.lk.client(site.clientId)], ['Фирма-получател', V.lk.entity(site.entityId)],
        ['Договор', html`${V.lk.contract(con.id)} ${V.chip(cst.label, cst.kind)}`],
        ['Доказване', html`${V.POLICY_LABELS.presence[pol.presence]} · ${V.POLICY_LABELS.confirm[pol.confirm]}${V.canView('settings') ? html` · <a href="${V.href('/office/settings/proof', { site: site.code })}">правила</a>` : ''}`],
      ])}</div></section>
    </div>
    <section class="card"><div class="card-h"><h2>${ic('alert')} Отворени въпроси</h2><span class="muted small">${items.length}</span></div>${openItems(items, 'Няма отворени въпроси за този обект.')}</section>`;
  }
  function siteVisitsTab(site) {
    const sv = V.siteVisits(site.code, { days: 60 });
    const head = html`<thead><tr><th>Дата</th><th>Вариант</th><th>Изпълнител</th><th>Статус</th><th>Протокол</th></tr></thead>`;
    return html`<section class="card"><div class="card-h"><h2>${ic('calendar')} Предстоящи (60 дни)</h2><span class="muted small">${sv.upcoming.length} · по записания план</span></div>
        ${sv.upcoming.length ? html`<div class="table-wrap"><table class="table compact">${head}<tbody>${sv.upcoming.map(visitRow)}</tbody></table></div>` : html`<div class="card-b">${V.empty('Няма предстоящи посещения.')}</div>`}</section>
      <section class="card"><div class="card-h"><h2>${ic('list')} Минали</h2><span class="muted small">${sv.past.length} · от 01.11.2026</span></div>
        ${sv.past.length ? html`<div class="table-wrap"><table class="table compact">${head}<tbody>${sv.past.map(visitRow)}</tbody></table></div>` : html`<div class="card-b">${V.empty('Няма минали посещения в прототипа.')}</div>`}</section>`;
  }
  function siteContract(site) {
    const con = V.contract(site.contractId);
    const cst = V.contractStatus(con);
    const plId = V.priceListOf(site);
    const variants = Array.from(new Set(V.planOf(site).rules.map((r) => r.variant)));
    return html`<div class="grid two">
      <section class="card"><div class="card-h"><h2>${ic('file')} Договор</h2></div><div class="card-b">${V.kv([
        ['Договор', html`${V.lk.contract(con.id)} ${V.chip(cst.label, cst.kind)}`], ['Клиент', V.lk.client(site.clientId)],
        ['Срок', con.end ? `${D.fmt(con.start)} – ${D.fmt(V.contractEnd(con))}` : `от ${D.fmt(con.start)}, безсрочен`],
        ['Ценова листа', DATA().priceLists[plId].name], ['Фактурира се на', V.lk.entity(site.entityId)],
      ])}</div></section>
      <section class="card"><div class="card-h"><h2>Услуги и цени за този обект</h2></div><div class="card-b">
        ${variants.map((k) => { const lines = V.svcLines(site, k, plId); const net = lines.reduce((s, l) => s + (l.amount || 0), 0); return html`<div class="lbl">${V.variantName(k)} · ${V.wallMinutes(site, k)} мин · ${V.price(net)} на посещение</div>
          <table class="table compact"><thead><tr><th>Услуга</th><th class="num">Количество</th><th class="num">Ед. цена</th><th class="num">Сума</th></tr></thead><tbody>${lines.map((l) => html`<tr><td>${l.name}</td><td class="num">${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</td><td class="num">${V.price(l.unitPrice)}</td><td class="num">${V.price(l.amount)}</td></tr>`)}</tbody></table>`; })}
        <p class="muted small">Количествата идват от мерките на обекта. Цените са без ДДС.</p></div></section></div>`;
  }
  function siteContacts(site) {
    const ent = V.entity(site.entityId);
    return html`<div class="grid two">
      <section class="card"><div class="card-h"><h2>${ic('user')} Контакт на клиента на обекта</h2></div><div class="card-b">${V.kv([['Име', site.contact.name], ['Длъжност', site.contact.role], ['Телефон', html`${site.contact.phone} <span class="muted small">· регистриран за потвърждения</span>`], ['Имейл', site.contact.email]])}</div></section>
      <section class="card"><div class="card-h"><h2>${ic('mail')} Фактури и справки</h2></div><div class="card-b">${V.kv([['Фирма-получател', V.lk.entity(ent.id)], ['Имейл за фактури', ent.email], ['Адрес', ent.address]])}</div></section></div>`;
  }
  function siteHistory(site) {
    const audit = V.S.audit.filter((a) => a.ref === site.code);
    const pins = Object.entries(V.pinnedOf(site));
    return html`<section class="card"><div class="card-h"><h2>${ic('list')} История на обекта</h2><span class="muted small">кой, кога, какво</span></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Кога</th><th>Кой</th><th>Какво</th></tr></thead><tbody>
      ${audit.map((a) => html`<tr class="hl"><td class="nowrap small">${a.at}</td><td class="small">${a.who}</td><td>${a.what}</td></tr>`)}
      ${pins.map(([nominal, p]) => html`<tr><td class="nowrap small">${p.at || ''}</td><td class="small">${p.by || 'Диспечер'}</td><td>Посещението от ${D.fmt(nominal)} е преместено на ${D.fmt(p.date)}: ${p.note}</td></tr>`)}
      <tr><td class="nowrap small">${D.fmt(site.since)}</td><td class="small">Системата</td><td>Обектът е въведен с план: ${V.planSummary(site.plan)}</td></tr>
    </tbody></table></div></section>
    <p class="muted small">Промените по отделни посещения (смяна на изпълнител, решения при преглед) са в историята на самото посещение.</p>`;
  }

  // ---------------------------------------------------------------- План на обекта: преглед (само четене) → „Промени плана“ → „Прегледай промените“
  const LETTERS = 'АБВГД';
  function ruleWords(plan) {
    const nthDows = new Set();
    return plan.rules.map((r, i) => {
      const fem = D.DOW_FEM[r.dow];
      let when;
      if (r.kind === 'nth') { when = `${r.nth.map((n) => D.ordinal(n, fem)).join(' и ')} ${D.DOW[r.dow]} от месеца`; nthDows.add(r.dow); }
      else if (nthDows.has(r.dow)) when = `останалите ${D.DOW_PL[r.dow]}`;
      else if ((r.every || 1) === 2) when = `през седмица, ${D.DOW[r.dow]}`;
      else when = `${fem ? 'всяка' : 'всеки'} ${D.DOW[r.dow]}`;
      return { letter: LETTERS[i] || String(i + 1), when: when.charAt(0).toUpperCase() + when.slice(1), variant: r.variant };
    });
  }
  const HOLIDAY_WORDS = { prev: 'посещението се мести на предходния работен ден', next: 'посещението се мести на следващия работен ден', keep: 'посещението се изпълнява (обектът работи)', skip: 'посещението се пропуска' };
  function previewCard(site, plan, occ, title) {
    const contract = V.contract(site.contractId);
    const cst = V.contractStatus(contract);
    const condFrom = cst.code === 'stop' ? cst.stopFrom : cst.code === 'renewed' || !contract.end ? null : D.add(contract.end, 1);
    const live = occ.filter((o) => !o.skipped);
    const used = Array.from(new Set(live.map((o) => o.variant)));
    const view = q().pv === 'list' ? 'list' : 'cal';
    const total = live.reduce((s, o) => s + V.wallMinutes(site, o.variant, plan), 0);
    return html`<section class="card"><div class="card-h"><h2>${ic('calendar')} ${title}</h2>
        <div class="seg seg-sm"><button class="seg-i ${view === 'cal' ? 'on' : ''}" data-act="q" data-q="${V.qbtn({ pv: '' })}">${ic('grid')} Календар</button><button class="seg-i ${view === 'list' ? 'on' : ''}" data-act="q" data-q="${V.qbtn({ pv: 'list' })}">${ic('list')} Списък</button></div></div>
      <div class="card-b">
        <div class="plan-sum">
          <div><b>${live.length}</b><span>посещения за 12 месеца</span></div>
          ${used.map((k) => html`<div><b>${live.filter((o) => o.variant === k).length}</b><span><i class="vdot v-${k}"></i>${V.variantName(k)}</span></div>`)}
          <div><b>${occ.filter((o) => o.flags.includes('holiday')).length}</b><span>на празник</span></div>
          <div><b>${live.filter((o) => o.pinned).length}</b><span>преместени ръчно</span></div>
          <div><b>${T.dur(total)}</b><span>работа за година</span></div>
        </div>
        ${condFrom ? html`<div class="callout ${cst.code === 'stop' ? 'dark' : 'warn'} small">${ic('info')}<div>${cst.code === 'stop' ? html`${V.lk.contract(contract.id)} е спрян от ${D.fmt(condFrom)} — посещенията след тази дата са анулирани.` : html`${V.lk.contract(contract.id)} изтича на ${D.fmt(contract.end)}. Посещенията след тази дата са <b>условни</b>, докато договорът не бъде подновен.`}</div></div>` : ''}
        ${view === 'list' ? planList(site, plan, occ, condFrom, cst) : planCalendar(occ, condFrom, cst)}
        <div class="legend">${used.map((k) => html`<span><i class="vdot v-${k}"></i>${V.variantName(k)}</span>`)}<span><i class="lg lg-fifth"></i>5-и в месеца</span><span><i class="lg lg-hol"></i>преместено заради празник</span><span><i class="lg lg-pin"></i>преместено ръчно (закрепено)</span><span><i class="lg lg-today"></i>днес</span>${condFrom ? html`<span><i class="lg lg-cond"></i>${cst.code === 'stop' ? 'анулирано' : 'условно'}</span>` : ''}<span class="muted">Подробностите за всяка дата са в изглед „Списък“.</span></div>
      </div></section>`;
  }
  function planRead(site) {
    const plan = V.planOf(site);
    const occ = V.siteOccurrences(site, PREVIEW_FROM, PREVIEW_TO, { includeSkipped: true });
    const words = ruleWords(plan);
    const pins = occ.filter((o) => o.pinned);
    const weekly = plan.rules.find((r) => r.kind === 'weekly' && (r.every || 1) === 1);
    return html`<div class="plan-layout">
      <div class="plan-edit">
        <section class="card"><div class="card-h"><h2>${ic('repeat')} План на посещенията</h2>${V.canEdit('sites') ? html`<button class="btn btn-primary" data-act="plan-edit" data-code="${site.code}">${ic('edit')} Промени плана</button>` : V.roNote('Планът е само за преглед')}</div><div class="card-b">
          <ol class="rule-words">${words.map((w) => html`<li><span class="rule-n">${w.letter}</span><span><b>${w.when}</b> ${ic('arrowR')} ${V.variantName(w.variant)} <span class="muted small">(${V.wallMinutes(site, w.variant, plan)} мин)</span></span></li>`)}</ol>
          ${words.length > 1 ? html`<p class="muted small">Правилата се проверяват по ред: за всяка дата важи първото, което съвпада.</p>` : ''}
          ${V.kv([
            weekly ? ['5-и ' + D.DOW[weekly.dow] + ' в месеца', plan.fifth === 'skip' ? 'пропуска се' : plan.fifth && plan.fifth !== 'asRule' ? V.variantName(plan.fifth) : 'както правилото'] : null,
            ['Официални празници', HOLIDAY_WORDS[plan.holiday]],
            ['Часови прозорец', `${plan.window[0]} – ${plan.window[1]}`],
            ['Изпълнител по подразбиране', html`${V.lk.person(plan.assignee)}${plan.second ? html` и ${V.lk.person(plan.second)}` : ''}`],
            plan.effectiveFrom ? ['В сила от', html`${D.fmt(plan.effectiveFrom)} <span class="muted small">· променен на ${plan.savedAt}; до тази дата важи предишният план</span>`] : null,
          ])}
          <div class="callout small">${ic('info')}<div>Планът определя кога се генерират посещенията. Кой изпълнява конкретен ден се сменя в „График“ — това не променя плана.</div></div>
        </div></section>
        ${pins.length ? html`<section class="card"><div class="card-h"><h2>${ic('pin')} Ръчно преместени посещения</h2></div><div class="card-b"><ul class="plain">${pins.map((o) => html`<li>${V.lk.visit(site.code + '_' + o.date, D.fmt(o.date))} <span class="muted">(по план ${D.fmt(o.nominal)})</span> — ${o.pinned.note}</li>`)}</ul><p class="muted small">Тези посещения са закрепени: промяна на плана не ги мести.</p></div></section>` : ''}
      </div>
      <div class="plan-preview">${previewCard(site, plan, occ, 'Преглед: 12 месеца')}</div>
    </div>`;
  }
  V.act('plan-edit', (d) => { if (V.denied('sites')) return; delete V.U.planDraft[d.code]; V.setQuery({ tab: 'plan', edit: '1' }, { replace: false, top: true }); });
  V.act('plan-cancel', (d) => { delete V.U.planDraft[d.code]; V.setQuery({ edit: '' }, { top: true }); });

  function planEditor(site) {
    const plan = draftOf(site);
    const dirty = JSON.stringify(plan) !== JSON.stringify(stripMeta(V.planOf(site)));
    const MEASURE = { win_out: 'out', win_in: 'in', signs: 'signs', facade: 'facade', glass_in: 'glass', atm: 'atm' };
    const variants = Object.keys(DATA().variants).filter((k) => DATA().variants[k].services.every((s) => site.m[MEASURE[s]] != null));
    const plId = V.priceListOf(site);
    const usedVariants = Array.from(new Set(plan.rules.map((r) => r.variant).concat(plan.fifth && plan.fifth !== 'asRule' && plan.fifth !== 'skip' ? [plan.fifth] : [])));
    const svcIds = Array.from(new Set(usedVariants.flatMap((v) => DATA().variants[v].services)));
    const weeklyRule = plan.rules.find((r) => r.kind === 'weekly' && (r.every || 1) === 1);
    const fifthDow = weeklyRule ? weeklyRule.dow : null;
    const occ = V.expandPlan(plan, PREVIEW_FROM, PREVIEW_TO, { pinned: V.pinnedOf(site), includeSkipped: true });
    return html`<div class="plan-layout">
      <div class="plan-edit">
        <section class="card"><div class="card-h"><h2>${ic('repeat')} Правила</h2><span class="muted small">проверяват се по ред; важи първото, което съвпада</span></div><div class="card-b">
          ${plan.rules.map((r, i) => html`<div class="rule">
            <span class="rule-n">${LETTERS[i] || i + 1}</span>
            <div class="rule-f">
              <select data-change="rule" data-i="${i}" name="when" aria-label="Кога">${whenOpts(D.DOW_FEM[r.dow]).map(([k, l]) => html`<option value="${k}" ${whenVal(r) === k ? 'selected' : ''}>${l}</option>`)}</select>
              <select data-change="rule" data-i="${i}" name="dow" aria-label="Ден">${[1, 2, 3, 4, 5, 6, 0].map((w) => html`<option value="${w}" ${r.dow === w ? 'selected' : ''}>${D.DOW[w]}</option>`)}</select>
              ${r.kind === 'nth' ? html`<span class="rule-txt">от месеца</span>` : ''}
              <span class="rule-arrow">${ic('arrowR')}</span>
              <select data-change="rule" data-i="${i}" name="variant" aria-label="Вариант" class="rule-var v-${r.variant}">${variants.map((k) => html`<option value="${k}" ${r.variant === k ? 'selected' : ''}>${DATA().variants[k].name}</option>`)}</select>
            </div>
            <div class="rule-a"><button class="icon-btn" data-act="rule-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Премести правилото нагоре" title="Нагоре">${ic('chevU')}</button><button class="icon-btn" data-act="rule-del" data-i="${i}" ${plan.rules.length < 2 ? 'disabled' : ''} aria-label="Изтрий правилото" title="Изтрий правилото">${ic('x')}</button></div>
            ${r.kind === 'weekly' && plan.rules.slice(0, i).some((x) => x.dow === r.dow) ? html`<div class="rule-note">Важи за дните, които не са покрити от правилата преди него.</div>` : ''}
          </div>`)}
          <button class="btn btn-sm btn-ghost" data-act="rule-add">${ic('plus')} Добави правило</button>
          <div class="plan-opts">
            <div class="field"><span class="lbl">5-и ${fifthDow != null ? D.DOW[fifthDow] : 'ден'} в месеца</span><div class="seg">
              ${[['asRule', 'Както правилото'], ['skip', 'Пропусни'], ...variants.map((k) => [k, DATA().variants[k].name])].map(([k, l]) => html`<button class="seg-i ${plan.fifth === k ? 'on' : ''}" data-act="plan-set" data-k="fifth" data-v="${k}">${l}</button>`)}</div></div>
            <label class="field"><span class="lbl">Официални празници</span><select data-change="plan-set" name="holiday">${[['prev', 'Премести на предходния работен ден'], ['next', 'Премести на следващия работен ден'], ['keep', 'Изпълни (обектът работи)'], ['skip', 'Пропусни']].map(([k, l]) => html`<option value="${k}" ${plan.holiday === k ? 'selected' : ''}>${l}</option>`)}</select></label>
            <div class="grid two tight">
              <label class="field"><span class="lbl">Часови прозорец</span><span class="inline"><select data-change="plan-win" data-i="0" aria-label="От">${T.opts('06:00', '20:00', 30).map((t) => html`<option ${plan.window[0] === t ? 'selected' : ''}>${t}</option>`)}</select> – <select data-change="plan-win" data-i="1" aria-label="До">${T.opts('06:30', '21:00', 30).map((t) => html`<option ${plan.window[1] === t ? 'selected' : ''}>${t}</option>`)}</select></span></label>
              <label class="field"><span class="lbl">Изпълнител по подразбиране</span><select data-change="plan-set" name="assignee">${DATA().employees.filter((e) => e.region === site.regionId || e.id === plan.assignee || (site.regionId.startsWith('sof') && e.region.startsWith('sof'))).map((e) => html`<option value="${e.id}" ${plan.assignee === e.id ? 'selected' : ''}>${e.name}</option>`)}</select></label>
            </div>
          </div>
        </div></section>
        <section class="card"><div class="card-h"><h2>Съдържание на вариантите</h2><span class="muted small">количествата идват от мерките на обекта</span></div>
          <div class="table-wrap"><table class="table compact"><thead><tr><th>Услуга</th><th class="num">Кол.</th>${usedVariants.map((k) => html`<th class="c">${DATA().variants[k].name}</th>`)}</tr></thead><tbody>
            ${svcIds.map((s) => { const l = V.svcLines(site, usedVariants.find((v) => DATA().variants[v].services.includes(s)), plId).find((x) => x.id === s); return l ? html`<tr><td>${l.name}</td><td class="num nowrap">${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}</td>${usedVariants.map((k) => html`<td class="c">${DATA().variants[k].services.includes(s) ? html`${ic('check', 'ok-text')}<span class="sr">да</span>` : '—'}</td>`)}</tr>` : ''; })}
            <tr class="sub"><td>Очаквана продължителност</td><td></td>${usedVariants.map((k) => html`<td class="c"><b>${V.wallMinutes(site, k, plan)} мин</b></td>`)}</tr>
          </tbody></table></div></section>
        <div class="sticky-actions">
          ${dirty ? html`<span class="chip chip-warn">Има незаписани промени</span>` : html`<span class="muted small">Още няма промени</span>`}
          <span class="top-spacer"></span>
          <button class="btn" data-act="plan-cancel" data-code="${site.code}">Отказ</button>
          <button class="btn btn-primary" data-act="plan-review" data-code="${site.code}" ${dirty ? '' : 'disabled'}>${ic('eye')} Прегледай промените</button>
        </div>
      </div>
      <div class="plan-preview">${previewCard(site, plan, occ, 'Преглед на новия план: 12 месеца')}</div>
    </div>`;
  }
  function planCalendar(occ, condFrom, cst) {
    const byDate = {};
    occ.forEach((o) => { if (!o.skipped) byDate[o.date] = o; });
    const nominal = {};
    occ.forEach((o) => { if (o.date !== o.nominal || o.skipped) nominal[o.nominal] = o; });
    const months = [];
    for (let i = 0; i < 12; i++) { const s = D.addMonths(PREVIEW_FROM, i); months.push([D.y(s), D.m(s)]); }
    const today = D.today();
    return html`<div class="year-grid">${months.map(([y, m]) => {
      const first = `${y}-${String(m).padStart(2, '0')}-01`;
      const lead = (D.dow(first) + 6) % 7;
      const days = D.daysInMonth(y, m);
      const cells = [];
      for (let i = 0; i < lead; i++) cells.push(html`<span class="cd empty"></span>`);
      for (let d = 1; d <= days; d++) {
        const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const o = byDate[s];
        const n = nominal[s];
        const hol = V.holiday(s);
        const cls = ['cd'];
        let tip = `${D.fmt(s)} (${D.DOW[D.dow(s)]})`;
        if (hol) { cls.push('hol'); tip += ` · ${hol}`; }
        if (s === today) cls.push('today');
        if (s < today) cls.push('past');
        if (o) {
          cls.push('occ', 'v-' + o.variant);
          tip += ` · ${V.variantName(o.variant)}`;
          if (o.flags.includes('fifth')) { cls.push('fifth'); tip += ' · 5-и в месеца'; }
          if (o.flags.includes('holiday')) { cls.push('moved'); tip += ` · преместено от ${D.fmtShort(o.nominal)} (${o.holiday})`; }
          if (o.pinned) { cls.push('pin'); tip += ` · ${o.pinned.note}`; }
          if (condFrom && s >= condFrom) { cls.push('cond'); tip += cst.code === 'stop' ? ' · анулирано (договорът е спрян)' : ' · условно (след края на договора)'; }
        } else if (n) {
          cls.push('ghost');
          tip += n.skipped === 'fifth' ? ' · 5-и в месеца: пропуска се' : n.skipped === 'holiday' ? ' · празник: пропуска се' : n.pinned ? ` · преместено на ${D.fmtShort(n.date)} (ръчно)` : ` · преместено на ${D.fmtShort(n.date)}`;
          if (n.skipped) cls.push('skipped');
        }
        // детайлите се виждат и без посочване с мишка: докосването ги показва под календара
        cells.push(o || n || hol ? html`<button type="button" class="${cls.join(' ')}" title="${tip}" aria-label="${tip}" data-act="cal-tip" data-tip="${tip}">${d}</button>` : html`<span class="${cls.join(' ')}" title="${tip}">${d}</span>`);
      }
      return html`<div class="month"><div class="month-t">${D.MONTHS[m - 1]} <span>${y}</span></div><div class="month-g"><span class="dh">пн</span><span class="dh">вт</span><span class="dh">ср</span><span class="dh">чт</span><span class="dh">пт</span><span class="dh">сб</span><span class="dh">нд</span>${cells}</div></div>`;
    })}</div><p class="cal-tip muted small" aria-live="polite">Докоснете ден с посещение, за да видите подробности. Същото е и в изглед „Списък“.</p>`;
  }
  V.act('cal-tip', (d, el) => {
    const box = el.closest('.card, .plan-preview, .o-main') || document;
    const tip = box.querySelector('.cal-tip');
    box.querySelectorAll('.cd.picked').forEach((x) => x.classList.remove('picked'));
    el.classList.add('picked');
    if (tip) { tip.textContent = d.tip; tip.classList.add('on'); }
  });
  function planList(site, plan, occ, condFrom, cst) {
    return html`<div class="table-wrap list-scroll"><table class="table compact"><thead><tr><th>Дата</th><th>Ден</th><th>Правило</th><th>Вариант</th><th class="num">Мин.</th><th>Бележка</th></tr></thead><tbody>
      ${occ.map((o) => html`<tr class="${o.skipped ? 'muted-row' : ''} ${o.date === D.today() ? 'hl' : ''}"><td class="nowrap">${D.fmt(o.date)}</td><td>${D.DOW_SHORT[D.dow(o.date)]}</td><td>${LETTERS[o.ruleIdx]}</td><td>${o.skipped ? '—' : V.variantName(o.variant)}</td><td class="num">${o.skipped ? '' : V.wallMinutes(site, o.variant, plan)}</td>
        <td class="small">${[o.flags.includes('fifth') ? (o.skipped === 'fifth' ? '5-и в месеца: пропуска се' : '5-и в месеца') : '', o.holiday ? `${o.holiday}${o.date !== o.nominal ? ` → преместено от ${D.fmtShort(o.nominal)}` : ''}` : '', o.pinned ? `закрепено: ${o.pinned.note}` : '', condFrom && o.date >= condFrom ? (cst.code === 'stop' ? 'анулирано' : 'условно — след края на договора') : ''].filter(Boolean).join(' · ')}</td></tr>`)}
    </tbody></table></div>`;
  }
  const editDraft = (code, fn) => { const site = V.site(code); if (!site) return; fn(draftOf(site)); V.render(); };
  // „Кога“: всеки / през седмица / n-ти ден от месеца (с правилния род за сряда, събота и неделя)
  function whenVal(r) { return r.kind === 'weekly' ? ((r.every || 1) === 2 ? 'w2' : 'w1') : 'n' + r.nth.join(''); }
  function whenOpts(fem) { return [['w1', fem ? 'Всяка' : 'Всеки'], ['w2', 'През седмица'], ['n1', D.ordinal(1, fem)], ['n2', D.ordinal(2, fem)], ['n3', D.ordinal(3, fem)], ['n4', D.ordinal(4, fem)], ['nlast', D.ordinal('last', fem)], ['n13', `${D.ordinal(1, fem)} и ${D.ordinal(3, fem)}`]]; }
  V.onChange('rule', (el) => editDraft(curCode(), (p) => {
    const r = p.rules[+el.dataset.i];
    if (el.name === 'when') {
      const v = el.value;
      if (v === 'w1' || v === 'w2') { r.kind = 'weekly'; r.every = v === 'w2' ? 2 : 1; r.parity = 0; delete r.nth; }
      else { r.kind = 'nth'; r.nth = v === 'nlast' ? ['last'] : v === 'n13' ? [1, 3] : [+v.slice(1)]; delete r.every; delete r.parity; }
    }
    if (el.name === 'dow') r.dow = +el.value;
    if (el.name === 'variant') r.variant = el.value;
  }));
  V.act('rule-move', (d) => editDraft(curCode(), (p) => { const i = +d.i, j = i + +d.d; if (j < 0 || j >= p.rules.length) return; [p.rules[i], p.rules[j]] = [p.rules[j], p.rules[i]]; }));
  V.act('rule-del', (d) => editDraft(curCode(), (p) => { if (p.rules.length > 1) p.rules.splice(+d.i, 1); }));
  V.act('rule-add', () => editDraft(curCode(), (p) => { const base = p.rules[p.rules.length - 1]; p.rules.push({ kind: 'nth', nth: [3], dow: base ? base.dow : 4, variant: base ? base.variant : 'out' }); }));
  V.act('plan-set', (d) => editDraft(curCode(), (p) => { p[d.k] = d.v; }));
  V.onChange('plan-set', (el) => editDraft(curCode(), (p) => { p[el.name] = el.value; }));
  V.onChange('plan-win', (el) => editDraft(curCode(), (p) => { p.window[+el.dataset.i] = el.value; }));

  // „Прегледай промените“: дата на влизане в сила (не със задна дата), нови / променени / премахнати, закрепените се пазят
  const nextMonday = (from) => { let x = from; while (D.dow(x) !== 1) x = D.add(x, 1); return x; };
  const effOptions = () => { const min = V.planMinEffective(); const first = D.addMonths(D.today().slice(0, 8) + '01', 1); return Array.from(new Set([min, nextMonday(min), first])).sort(); };
  V.act('plan-review', (d) => { if (V.denied('sites')) return; V.U.form = { eff: V.planMinEffective() }; V.openModal('plan-diff', { code: d.code }); });
  V.modals['plan-diff'] = ({ code }) => {
    const site = V.site(code);
    const draft = draftOf(site);
    const min = V.planMinEffective();
    const eff = V.U.form.eff && V.U.form.eff >= min ? V.U.form.eff : min;
    const oldPlan = V.planOn(site, eff);
    const df = V.planDiff(site, oldPlan, draft, eff);
    const row = (o, kind) => html`<li class="diff-${kind}">${kind === 'created' ? html`<b>+</b> ${D.fmt(o.y.date)} · ${V.variantName(o.y.variant)}` : kind === 'removed' ? html`<b>−</b> ${D.fmt(o.x.date)} · ${V.variantName(o.x.variant)}` : kind === 'updated' ? html`<b>~</b> ${D.fmt(o.x.date)} ${V.variantName(o.x.variant)} ${ic('arrowR')} ${D.fmt(o.y.date)} ${V.variantName(o.y.variant)}` : html`${ic('pin')} ${o.x ? D.fmt(o.x.date) : D.fmt(o.k)} <span class="muted">(по план ${D.fmt(o.k)})</span> · ${o.note}`}</li>`;
    const changes = df.created.length + df.changed.length + df.removed.length;
    // Следващият пълен месец: брой посещения и стойност преди и след
    const m0 = D.addMonths(D.today().slice(0, 8) + '01', 1), m1 = D.add(D.addMonths(m0, 1), -1);
    const plId = V.priceListOf(site);
    const monthOf = (plan) => { const list = V.expandPlan(plan, m0, m1, { pinned: V.pinnedOf(site) }); return { n: list.length, net: V.round2(list.reduce((s, o) => s + V.svcLines(site, o.variant, plId).reduce((a, l) => a + (l.amount || 0), 0), 0)) }; };
    const before = monthOf(oldPlan), after = monthOf(draft);
    return {
      title: `Преглед на промените · ${code}`, icon: 'eye', size: 'modal-lg',
      body: html`<label class="field"><span class="lbl">В сила от</span><select name="eff" data-change="form" data-rerender>${effOptions().map((x) => html`<option value="${x}" ${eff === x ? 'selected' : ''}>${D.fmt(x)} (${D.DOW[D.dow(x)]})${x === min ? ' — най-ранната възможна дата' : ''}</option>`)}</select></label>
        <div class="callout info small">${ic('info')}<div><b>Промяната не действа със задна дата.</b> Посещенията до ${D.fmt(D.add(eff, -1))} остават по сегашния план (днешният и утрешният график вече са разпределени). Ето какво се променя от ${D.fmt(eff)} до ${D.fmt(df.to)} (60 дни напред):</div></div>
        <div class="diff-tiles"><div class="k-ok"><b>${df.created.length}</b><span>нови</span></div><div class="k-warn"><b>${df.changed.length}</b><span>променени</span></div><div class="k-danger"><b>${df.removed.length}</b><span>премахнати</span></div><div class="k-violet"><b>${df.pinned.length}</b><span>закрепени — без промяна</span></div><div><b>${df.same.length}</b><span>без промяна</span></div></div>
        ${changes ? html`<ul class="diff-list">${df.created.map((o) => row(o, 'created'))}${df.changed.map((o) => row(o, 'updated'))}${df.removed.map((o) => row(o, 'removed'))}</ul>` : html`<p class="muted">Няма промени в посещенията за този период.</p>`}
        ${df.pinned.length ? html`<div class="callout violet small">${ic('pin')}<div><b>Ръчно преместените посещения се пазят.</b><ul class="diff-list">${df.pinned.map((o) => row(o, 'pinned'))}</ul></div></div>` : ''}
        ${V.kv([[`Посещения през ${D.monthTitle(D.y(m0), D.m(m0))}`, html`${before.n} → <b>${after.n}</b>`], ['Стойност за месеца (без ДДС)', html`${V.price(before.net)} → <b>${V.price(after.net)}</b>`]])}
        <p class="muted small">Посещенията след ${D.fmt(df.to)} ще се генерират по новия план. Ако се променят количества или цени, може да е нужен анекс към ${V.contract(site.contractId).no}.</p>`,
      footer: html`<button class="btn" data-act="modal-close">Назад към редакцията</button><button class="btn btn-primary" data-act="plan-apply" data-code="${code}">${ic('check')} Запиши плана от ${D.fmt(eff)}</button>`,
    };
  };
  V.act('plan-apply', (d) => {
    if (V.denied('sites')) return;
    const site = V.site(d.code);
    const plan = clone(draftOf(site));
    const eff = V.U.form.eff;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.savePlan(d.code, plan, eff); }, { silent: true });
    if (!res.ok) { V.toast('Планът не е записан', { kind: 'warn', sub: res.reasons.join(' · ') }); V.render(); return; }
    delete V.U.planDraft[d.code];
    V.toast(`Планът е записан и важи от ${D.fmt(res.effectiveFrom)}`, { sub: `${res.diff.created.length} нови · ${res.diff.changed.length} променени · ${res.diff.removed.length} премахнати · закрепените не са пипани. Вижте таб „Посещения“.` });
    V.setQuery({ edit: '', tab: 'plan' }, { top: true });
  });

  // ================================================================ Картотека: екип
  const histDay = (emp, date) => DATA().visits.filter((v) => v.date === date && v.assignees.includes(emp));
  V.dayOf = (emp, date) => (date >= D.today() ? V.empDay(emp, date) : histDay(emp, date));
  V.views.people = () => V.officeShell('people', () => {
    const today = D.today();
    return html`${V.pageHead('Екип', { sub: 'Служители по региони · натовареност за днес' })}
      <div class="table-wrap"><table class="table"><thead><tr><th>Служител</th><th>Регион</th><th>Придвижване</th><th class="num">Посещения днес</th><th>Натовареност днес</th><th>Отсъствие</th></tr></thead><tbody>
        ${DATA().employees.map((e) => { const list = V.empDay(e.id, today); const load = V.loadOf(e.id, today, list); const abs = V.S.absences.filter((a) => a.emp === e.id && a.to >= today)[0]; const onBoard = DATA().boardLanes.includes(e.id); return html`<tr class="row-link" data-href="${V.href('/office/people/' + e.id)}">
          <td><a href="${V.href('/office/people/' + e.id)}"><b>${e.name}</b></a></td><td class="small">${V.region(e.region).name}</td><td class="small">${e.mode === 'van' ? e.vehicle : 'пешеходец'}</td>
          <td class="num">${onBoard ? list.length : '—'}</td><td>${onBoard ? html`${V.bar(load.ratio)} <span class="small">${Math.round(load.ratio * 100)} %</span>` : html`<span class="muted small">в прототипа няма дневен график за този регион</span>`}</td>
          <td>${abs ? V.chip(`${abs.type} ${D.fmtShort(abs.from)}–${D.fmtShort(abs.to)}`, 'danger', 'medical') : '—'}</td></tr>`; })}</tbody></table></div>`;
  });
  V.views.person = ({ id }) => V.officeShell('people', () => {
    const e = V.emp(id);
    if (!e) return V.missing('Няма такъв служител.');
    const onBoard = DATA().boardLanes.includes(e.id);
    const days = [D.today(), D.tomorrow()];
    const abs = V.S.absences.filter((a) => a.emp === e.id);
    const recent = DATA().visits.filter((v) => v.assignees.includes(e.id)).slice(-12).reverse();
    return html`${V.pageHead(e.name, { back: true, crumbs: [['Екип', V.href('/office/people')], [e.name]], sub: `${V.region(e.region).name} · ${e.mode === 'van' ? e.vehicle : 'пешеходец'}`, actions: html`${V.canEdit('plan') ? html`<button class="btn" data-act="absence-new" data-emp="${e.id}">${ic('medical')} Ново отсъствие</button>` : ''}${onBoard && V.canView('plan') ? html`<a class="btn" href="${V.href('/office/plan/board')}">${ic('board')} Виж в График</a>` : ''}` })}
      ${onBoard ? html`<div class="grid two">${days.map((d) => { const list = V.empDay(e.id, d); const load = V.loadOf(e.id, d, list); const a = V.absenceOf(e.id, d); return html`<section class="card"><div class="card-h"><h2>${d === D.today() ? 'Днес' : 'Утре'} · ${D.fmt(d)}</h2>${a ? V.chip(a.type, 'danger', 'medical') : html`<span class="small">${V.bar(load.ratio)} ${Math.round(load.ratio * 100)} % · ${V.pl(list.length, 'посещение', 'посещения')}</span>`}</div>
        ${list.length ? html`<div class="table-wrap"><table class="table compact"><tbody>${list.map((v) => html`<tr><td class="nowrap">${V.lk.visit(v.id, `${T.f(v.start)}–${T.f(v.start + v.dur)}`)}</td><td>${V.lk.siteName(V.site(v.code))}${V.assigneesOf(v).length > 1 ? html` ${V.chip('съвместно', 'violet', 'users')}` : ''}${a ? html` ${V.chip('без изпълнител', 'danger')}` : ''}</td><td>${V.statusChip(V.schedStatus(v))}</td></tr>`)}</tbody></table></div>` : html`<div class="card-b">${V.empty('Няма посещения.')}</div>`}</section>`; })}</div>` : html`<section class="card"><div class="card-b">${V.empty('В прототипа дневният график е попълнен само за екипа в София.')}</div></section>`}
      <section class="card"><div class="card-h"><h2>${ic('medical')} Отсъствия</h2></div>${abs.length ? html`<div class="table-wrap"><table class="table compact"><tbody>${abs.map((a) => html`<tr><td>${a.type}</td><td class="nowrap">${D.fmt(a.from)} – ${D.fmt(a.to)}</td><td class="small">${a.note || ''}</td><td class="small muted">записано на ${a.at}</td></tr>`)}</tbody></table></div>` : html`<div class="card-b">${V.empty('Няма записани отсъствия.')}</div>`}</section>
      <section class="card"><div class="card-h"><h2>${ic('list')} Последни посещения</h2></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Дата</th><th>Обект</th><th>Статус</th></tr></thead><tbody>${recent.map((v) => html`<tr><td class="nowrap">${V.lk.visit(v.id, D.fmt(v.date))}</td><td>${V.lk.siteName(V.site(v.code))}</td><td>${V.statusChip(V.effStatus(v))}</td></tr>`)}</tbody></table></div></section>
      ${onBoard ? html`<p class="muted small">За проверка на връзката с телефона: <a href="#" data-act="open-field-as" data-emp="${e.id}">отвори „График“ на ${e.short} в приложението на служителя</a>.</p>` : ''}`;
  });
  V.act('open-field-as', (d) => { V.commit((S) => { S.field.user = d.emp; }, { silent: true }); V.go('/field'); });

  // ================================================================ Картотека: каталог
  V.views.catalog = () => V.officeShell('catalog', () => {
    const tab = q().tab === 'prices' ? 'prices' : 'services';
    const svc = DATA().services;
    return html`${V.pageHead('Каталог', { sub: 'Услуги, варианти на посещение и ценови листи' })}
      ${V.qtabs('tab', tab, [['services', 'Услуги'], ['prices', 'Ценови листи']])}
      ${tab === 'services' ? html`<section class="card"><div class="card-h"><h2>Услуги</h2></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Услуга</th><th>Мярка</th><th class="num">Минути на единица</th><th class="num">Основна цена</th></tr></thead><tbody>
          ${Object.values(svc).map((s) => html`<tr><td>${s.name}</td><td>${s.unit}</td><td class="num">${V.num(s.min, 1)}</td><td class="num">${s.price == null ? html`<span class="muted">по договаряне</span>` : V.price(s.price)}</td></tr>`)}</tbody></table></div></section>
        <section class="card"><div class="card-h"><h2>Варианти на посещение</h2></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Вариант</th><th>Включени услуги</th></tr></thead><tbody>
          ${Object.values(DATA().variants).map((v) => html`<tr><td><b>${v.name}</b></td><td>${v.services.map((s) => svc[s].name).join(' · ')}</td></tr>`)}</tbody></table></div></section>`
        : html`<section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Ценова листа</th><th>Спрямо основната</th><th>Отделни цени</th><th>Договори</th></tr></thead><tbody>
          ${Object.entries(DATA().priceLists).map(([id, pl]) => html`<tr><td><b>${pl.name}</b></td><td>${pl.factor === 1 ? 'без отстъпка' : V.pct(pl.factor - 1, 0)}</td><td class="small">${pl.overrides ? Object.entries(pl.overrides).map(([s, p]) => html`<div>${svc[s].name}: ${V.price(p)}</div>`) : '—'}</td><td>${DATA().contracts.filter((c) => c.priceList === id).map((c) => html`<div>${V.lk.contract(c.id, c.no)} · ${V.client(c.clientId).short}</div>`)}</td></tr>`)}</tbody></table></div></section>`}`;
  });

  // ================================================================ Страница на посещение (единственото място с пълната картина за едно посещение)
  const EV_STATE = { present: ['налично', 'ok'], missing: ['липсва', 'danger'], not_required: ['не се изисква', 'muted'] };
  const HIST_ICON = { plan: 'repeat', reassign: 'swap', exec: 'check', dispute: 'flag', review: 'eye', billing: 'invoice' };
  V.views.visit = ({ id }) => V.officeShell('visits', () => {
    const v = V.visit(id);
    if (!v) return V.missing('Няма такова посещение.');
    const site = V.site(v.code);
    const client = V.client(site.clientId);
    const st = V.effStatus(v);
    const team = V.assigneesOf(v);
    const p = V.protocolOf(v);
    const ev = V.evidenceOf(v);
    const bill = V.billingOfVisit(id);
    const d = V.disputeOf(id);
    const hist = V.visitHistory(id);
    const lines = V.svcLines(site, v.variant);
    const flag = v.kind === 'hist' ? null : V.contractFlagOn(site, v.date);
    const moved = V.S.assign[v.id];
    const occ = v.kind === 'hist' ? null : V.siteOccurrences(site, v.date, v.date)[0];
    const pin = (occ && occ.pinned) || v.pinned;
    const canReview = V.canEdit('review');
    const complaint = V.canRecordComplaint(v);
    const future = v.kind !== 'hist' && ['planned', 'in_progress'].includes(V.baseStatus(v));
    const fst = v.kind === 'sched' ? V.fv(v.id) : null;
    const prob = V.fieldProblem(v);
    const cancel = v.kind === 'sched' ? V.cancelOf(v) : null;
    const canPlan = V.canEdit('plan');
    const qty = v.kind === 'sched' ? V.visitQty(v) : null;
    const returned = fst && !fst.finishedAt && fst.returned; // докато посещението чака служителя да го приключи отново
    const movedDate = v.kind === 'sched' ? V.S.moved[v.id] : null;
    const state = html`${cancel ? html`<div class="decision k-dark"><div class="decision-t">${ic('stop')}<div><b>Посещението е отменено: ${cancel.reason}.</b><span>${cancel.at} · ${cancel.who}${cancel.note ? ` · ${cancel.note}` : ''}. Остава в историята на обекта; не е в графика и не се вижда от служителя.</span></div></div>${canPlan ? html`<div class="decision-a"><button class="btn" data-act="visit-restore" data-id="${id}">${ic('undo')} Върни посещението</button></div>` : ''}</div>` : ''}
      ${returned ? html`<div class="decision k-warn"><div class="decision-t">${ic('undo')}<div><b>Върнато за корекция: ${returned.reason}.</b><span>${returned.at} · ${returned.who}. Посещението отново е планирано; служителят вижда причината в приложението. Предишното приключване е в историята.</span></div></div></div>` : ''}
      ${qty && qty.some((l) => l.changed) ? html`<section class="card" id="qty"><div class="card-h"><h2>${ic('edit')} Коригирани количества</h2>${V.qtyOpen(v) ? V.chip('чака преглед', 'warn') : fst && fst.qtyAck ? V.chip('видяно', 'ok') : V.chip('преди приключване', 'muted')}</div><div class="card-b">${V.qtyNote(v)}${V.qtyOpen(v) ? (canReview ? html`<div class="decide-row">${V.qtyButtons(id)}</div>` : V.roNote('Прегледът е само за четене')) : ''}</div></section>` : ''}`;
    // Изпълнение
    const exec = html`<section class="card" id="exec"><div class="card-h"><h2>${ic('user')} Изпълнение</h2>${future && v.kind === 'sched' && st === 'planned' && V.canView('plan') ? html`<a class="btn btn-sm" href="${V.href('/office/plan/board', { date: v.date, panel: 'visit', visit: v.id })}">${ic('board')} Виж в График</a>` : ''}${future && v.kind === 'sched' && st === 'planned' && V.canEdit('plan') ? html`<button class="btn btn-sm" data-act="move-open" data-id="${v.id}">${ic('swap')} Премести</button>` : ''}</div><div class="card-b">${V.kv([
      ['Изпълнител', html`${team.length ? team.map((e) => { const a = V.arrivalOf(fst, e); return html`<div>${V.lk.person(e)}${V.absenceOf(e, v.date) ? html` ${V.chip('отсъства', 'danger')}` : ''}${team.length > 1 && fst && fst.startedAt ? html` <span class="muted small">· ${a ? 'пристигане ' + T.fs(a.at) : 'няма отчетено пристигане'}</span>` : ''}</div>`; }) : html`<span class="danger-text">Няма назначен служител</span>`}${team.length > 1 ? html`<div class="muted small">Съвместно посещение: всеки отчита пристигането си сам в приложението.</div>` : ''}`],
      ['Планирано', html`${D.long(v.date)}, ${T.f(v.start)}–${T.f(v.start + v.dur)} (${v.dur} мин)${movedDate ? html` <span class="muted small">· преместено от ${D.fmt(movedDate.from)}${movedDate.reason ? ` (${movedDate.reason})` : ''}</span>` : ''}`],
      ['Реално', p ? (p.notDone ? `не е изпълнено${p.problem ? ' — ' + p.problem.toLowerCase() : ''}` : `${T.f(p.start / 60)}–${T.f(p.end / 60)} · престой ${p.dwell} мин`) : v.done ? `${T.f(v.done.start)}–${T.f(v.done.end)}` : fst && fst.startedAt ? 'започнато в ' + T.fs(fst.startedAt) + ' — в процес' : 'още не е започнало'],
      ['Вариант', `${V.variantName(v.variant)}${V.variantReason && V.variantReason(site, v.variant, v.date) ? ` (${V.variantReason(site, v.variant, v.date)})` : ''}`],
      ['Услуги', html`${(qty || lines).map((l) => html`<div>${l.name} · ${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}${l.changed ? html` <span class="warn-text small">(по план ${V.num(l.planned, l.unit === 'бр.' ? 0 : 1)} ${l.unit})</span>` : ''}</div>`)}${(v.extra || []).map((x) => html`<div>${DATA().services[x].name} · 1 бр. <span class="muted small">(допълнително)</span></div>`)}`],
      v.request ? ['Заявка', v.request] : null,
      pin ? ['Преместено ръчно', pin.note] : null,
      moved ? ['Смяна на изпълнител', `${moved.at}: ${moved.from.length ? moved.from.map((e) => V.emp(e).short).join(', ') : 'без изпълнител'} → ${(moved.to.length ? moved.to.map((e) => V.emp(e).short).join(', ') : 'без изпълнител')}${moved.reason ? ` (${moved.reason})` : ''}. Планът на обекта не е променен.`] : null,
      flag ? ['Договор', V.chip(V.CONTRACT_FLAG[flag], FLAG_KIND[flag])] : null,
    ])}</div></section>`;
    // Доказателства
    const evid = html`<section class="card" id="evidence"><div class="card-h"><h2>${ic('shield')} Доказателства</h2><span class="muted small">независими сигнали · всеки е налично, липсва или не се изисква</span></div>${ev ? html`<div class="ev-list">${ev.map((x) => html`<div class="ev ev-${x.state} ${x.ok ? '' : 'ev-bad'}"><span class="ev-l">${x.label}</span>${V.chip(EV_STATE[x.state][0], EV_STATE[x.state][1])}${x.state === 'present' && !x.ok ? V.chip('не отговаря на правилата', 'warn', 'alert') : ''}<span class="ev-d">${x.detail}</span></div>`)}</div>
        ${p && p.reasons.filter((r) => !r.ok).length ? html`<div class="card-b"><div class="lbl">Защо статусът е „${V.STATUS[V.baseStatus(v)][0]}“</div><ul class="plain">${p.reasons.filter((r) => !r.ok).map((r) => html`<li>${ic('alert', 'warn-text')} ${r.t}</li>`)}</ul></div>` : ''}
        <div class="card-b"><p class="muted small">В прототипа местоположението, QR кодът, кодът по SMS и часовете са симулирани — не са реална проверка.${V.canView('settings') ? html` Изискванията идват от <a href="${V.href('/office/settings/proof', { site: site.code })}">правилата за доказване</a> на обекта.` : ''}</p></div>` : html`<div class="card-b">${V.empty(future ? 'Посещението още не е изпълнено — няма доказателства.' : 'В прототипа няма подробен запис на доказателствата за това посещение.')}</div>`}</section>`;
    // Протокол
    const proto = html`<section class="card" id="protocol"><div class="card-h"><h2>${ic('file')} Протокол</h2></div><div class="card-b">${p ? html`<p><b>${p.no}</b> · ${V.statusChip(p.status)} <span class="muted small">— това получава клиентът</span></p><div class="detail-a"><button class="btn" data-act="open-protocol" data-id="${v.id}">${ic('file')} Отвори протокола</button><a class="btn btn-ghost" href="${V.href('/doc/protocol/' + v.id)}">${ic('print')} Като документ</a></div>` : V.empty(future ? 'Протоколът се създава при приключване на посещението.' : 'Няма протокол.')}</div></section>`;
    // Оплакване / преглед
    let decide = '';
    if (d) {
      const open = !d.past && d.status === 'open';
      const stt = V.DISPUTE_STATUS[d.status] || V.DISPUTE_STATUS.open;
      decide = html`<section class="card" id="complaint"><div class="card-h"><h2>${ic('flag')} Оплакване ${d.no}</h2>${V.chip(stt[0], stt[1])}</div><div class="card-b">
        ${V.kv([['Причина', d.reason], d.comment ? ['Описание', d.comment] : null, ['Източник', d.source === 'office' ? V.DISPUTE_SOURCE.office : V.DISPUTE_SOURCE.portal], d.caller ? ['Обадил се', d.caller] : null, ['Записано', `${d.at} · ${d.by}`], open ? ['Срок за отговор', d.due] : null, d.needInfo ? ['Чака се информация', `${d.needInfo.note} (до ${D.fmt(d.needInfo.dueIso)})`] : null, d.resolution ? ['Решение', d.resolution] : null])}
        ${open ? (canReview ? html`<div class="lbl">Решение</div><div class="decide-row">${V.disputeButtons(id)}</div>` : V.roNote('Решението е само за преглед')) : ''}</div></section>`;
    } else if (prob) {
      decide = html`<section class="card" id="problem"><div class="card-h"><h2>${ic('alert')} Проблем на обекта</h2>${V.statusChip('not_done')}</div><div class="card-b">${V.problemNote(v)}${prob.handled ? '' : canReview ? html`<div class="decide-row">${V.problemButtons(id)}</div>` : V.roNote('Решението е само за преглед')}</div></section>`;
    } else if (V.needsReview(v)) {
      decide = html`<section class="card" id="review"><div class="card-h"><h2>${ic('eye')} Чака преглед</h2>${V.statusChip('review')}</div><div class="card-b"><p>Доказателствата не са достатъчни за автоматично потвърждение. Решението определя дали посещението се фактурира.</p>${canReview ? html`<div class="decide-row">${V.reviewButtons(id)}</div>` : V.roNote('Решението е само за преглед')}</div></section>`;
    }
    // Фактуриране
    const BS = { line: ['Ред в справката', 'ok'], exception: ['Изключение — чака решение', 'warn'], excluded: ['Не се фактурира', 'muted'], not_billed_yet: ['Още не е фактурирано', 'info'] };
    const b = bill ? V.billingFor(bill.entityId) : null;
    const billing = html`<section class="card" id="billing"><div class="card-h"><h2>${ic('invoice')} Фактуриране</h2>${bill ? V.chip(BS[bill.state][0], BS[bill.state][1]) : ''}</div><div class="card-b">${bill ? html`${V.kv([
      ['Състояние', bill.why],
      bill.state === 'line' || bill.state === 'exception' ? ['Сума без ДДС', html`${V.price(bill.amount)}${bill.type === 'partial' ? html` <span class="muted small">(намалена след частично прието оплакване)</span>` : ''}`] : null,
      ['Фирма-получател', V.lk.entity(bill.entityId)],
      bill.statementStatus ? ['Справка за ноември 2026', html`${V.lk.statement(bill.entityId, 'Отвори справката')} ${V.billChip(b)}`] : null,
    ])}${bill.state === 'exception' ? html`<p class="muted small">Изключението спира одобрението на справката, докато не бъде решено${bill.type === 'price' ? ' във „Фактуриране“' : ' в „Проверка“'}.</p>` : ''}` : ''}</div></section>`;
    const history = html`<section class="card" id="history"><div class="card-h"><h2>${ic('list')} История</h2><span class="muted small">часовете са симулирани</span></div><ol class="hist">${hist.map((h) => html`<li><span class="hist-ic">${ic(HIST_ICON[h.type] || 'info')}</span><div><b>${h.what}</b><span>${[h.at, h.who].filter(Boolean).join(' · ')}</span></div></li>`)}</ol></section>`;
    return html`${V.pageHead(html`Посещение · ${D.fmt(v.date)}`, { back: true, crumbs: (client.group ? [[client.name, V.canView('clients') ? V.href('/office/clients/' + client.id) : null]] : []).concat([[V.entity(site.entityId).name, V.canView('clients') ? V.href('/office/entities/' + site.entityId) : null], [site.code, V.canView('sites') ? V.href('/office/sites/' + site.code) : null], [D.fmtShort(v.date)]]), chips: html`${V.statusChip(st)} ${team.length > 1 ? V.chip('съвместно', 'violet', 'users') : ''}`, sub: html`${V.lk.site(site.code, html`<span class="mono">${site.code}</span> · ${V.siteName(site)}`)} · ${site.city}`,
        actions: html`${V.canChangeVisit(v) && canPlan ? html`<button class="btn btn-danger-ghost" data-act="visit-cancel-open" data-id="${id}">${ic('stop')} Отмени посещението</button>` : ''}${fst && fst.finishedAt && canReview ? html`<button class="btn" data-act="visit-return-open" data-id="${id}">${ic('undo')} Върни за корекция</button>` : ''}${complaint.ok && canReview ? html`<button class="btn" data-act="complaint-open" data-id="${id}">${ic('flag')} Запиши оплакване</button>` : ''}` })}
      <div class="rel-links"><span class="muted small">Свързани:</span>${V.lk.site(site.code, 'Обект')}${V.canView('sites') ? html`<a href="${V.href('/office/sites/' + site.code, { tab: 'plan' })}">План на обекта</a>` : ''}${V.lk.contract(site.contractId, 'Договор ' + V.contract(site.contractId).no)}${V.lk.client(site.clientId, client.short)}${bill && bill.statementStatus ? V.lk.statement(bill.entityId, 'Справка за ноември') : ''}</div>
      <div class="grid two-one visit-grid"><div class="stack">${state}${decide}${exec}${evid}</div><div class="stack">${proto}${billing}${history}</div></div>`;
  });
  V.variantReason = V.variantReason || (() => '');

  // Отказ с причина и връщане за корекция (D-10, D-19): винаги от страницата на посещението, с причина, със запис в историята
  V.act('visit-cancel-open', (d) => { if (V.denied('plan')) return; V.U.form = { reason: '', note: '' }; V.openModal('visit-cancel', { id: d.id }); });
  V.formRules['visit-cancel'] = (f) => !!f.reason;
  V.modals['visit-cancel'] = ({ id }) => {
    const v = V.visit(id), site = V.site(v.code), f = V.U.form;
    return {
      title: `Отмени посещението · ${site.code} · ${D.fmt(v.date)}`, icon: 'stop',
      body: html`<p class="muted">${V.siteName(site)} · ${T.f(v.start)}–${T.f(v.start + v.dur)} · ${V.assigneesOf(v).length ? V.assigneesOf(v).map((e) => V.emp(e).short).join(', ') : 'без изпълнител'}</p>
        <label class="field"><span class="lbl">Причина *</span><select name="reason" data-change="form"><option value="">— изберете —</option>${V.CANCEL_REASONS.map((r) => html`<option ${f.reason === r ? 'selected' : ''}>${r}</option>`)}</select></label>
        <label class="field"><span class="lbl">Бележка</span><input name="note" value="${f.note}" data-input="form" placeholder="кой се обади, какво каза"></label>
        <div class="callout info small">${ic('info')}<div><b>Ефект:</b> посещението излиза от графика и от деня на служителя, но <b>не се изтрива</b>: остава на страницата на обекта и тук, със статус „Анулирано“ и причината. Може да бъде върнато.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Назад</button><button class="btn btn-danger" data-act="visit-cancel-do" data-id="${id}" data-enable-if="visit-cancel" disabled>${ic('stop')} Отмени посещението</button>`,
    };
  };
  V.act('visit-cancel-do', (d) => {
    if (V.denied('plan')) return;
    const f = V.U.form;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.cancelVisit(d.id, f.reason, f.note); });
    if (res.ok) V.toast('Посещението е отменено', { kind: 'info', sub: 'Остава в историята на обекта. Може да бъде върнато от тази страница.' });
    else V.toast('Не е отменено', { kind: 'warn', sub: res.reasons.join(' · ') });
  });
  V.act('visit-restore', (d) => {
    if (V.denied('plan')) return;
    let res;
    V.commit(() => { res = V.restoreVisit(d.id); });
    if (res.ok) V.toast('Посещението отново е планирано', { kind: 'info' });
    else V.toast('Не е върнато', { kind: 'warn', sub: res.reasons.join(' · ') });
  });
  V.act('visit-return-open', (d) => { if (V.denied('review')) return; V.U.form = { reason: '' }; V.openModal('visit-return', { id: d.id }); });
  V.formRules['visit-return'] = (f) => !!String(f.reason || '').trim();
  V.modals['visit-return'] = ({ id }) => {
    const v = V.visit(id), site = V.site(v.code), f = V.U.form;
    return {
      title: `Върни за корекция · ${site.code} · ${D.fmt(v.date)}`, icon: 'undo',
      body: html`<p class="muted">${V.siteName(site)}</p>
        <label class="field"><span class="lbl">Причина *</span><textarea name="reason" rows="3" data-input="form" placeholder="какво трябва да се поправи">${f.reason}</textarea></label>
        <div class="callout info small">${ic('info')}<div><b>Ефект:</b> посещението отново става „Предстои“ и служителят вижда причината в приложението. Приключването досега остава в историята; протоколът му вече не е действащ.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="visit-return-do" data-id="${id}" data-enable-if="visit-return" disabled>${ic('undo')} Върни за корекция</button>`,
    };
  };
  V.act('visit-return-do', (d) => {
    if (V.denied('review')) return;
    const f = V.U.form;
    let res;
    V.U.modal = null;
    V.commit(() => { res = V.returnVisit(d.id, f.reason); });
    if (res.ok) V.toast('Върнато за корекция', { kind: 'info', sub: 'Служителят вижда причината в приложението.' });
    else V.toast('Не е върнато', { kind: 'warn', sub: res.reasons.join(' · ') });
  });

  // ================================================================ Настройки › Правила за доказване
  function policyTable(pol) {
    const rows = [
      ['Присъствие', V.POLICY_LABELS.presence[pol.eff.presence], pol.src.presence],
      ['Радиус на геозоната', `${pol.eff.radius} м`, pol.src.radius],
      ['Потвърждение от клиента', V.POLICY_LABELS.confirm[pol.eff.confirm], pol.src.confirm],
      ['Снимки', V.POLICY_LABELS.photos[pol.eff.photos], pol.src.photos],
      ['Минимален престой', `${pol.eff.minDwell} % от планираното време`, pol.src.minDwell],
      ['Отчитане само в планирания ден', 'Винаги включено', 'Системата — не може да се изключи'],
    ];
    return html`<div class="table-wrap"><table class="table compact"><thead><tr><th>Правило</th><th>Стойност</th><th>Откъде идва</th></tr></thead><tbody>${rows.map((r) => html`<tr><td>${r[0]}</td><td><b>${r[1]}</b></td><td class="small muted">${r[2]}</td></tr>`)}</tbody></table></div>`;
  }
  const POLICY_EXAMPLES = ['S-001284', 'S-001291', 'S-000455', 'S-002057', 'S-003201'];
  V.views.policies = () => V.officeShell('settings', () => {
    const site = V.site(q().site) || V.site(POLICY_EXAMPLES[0]);
    const pol = V.policyFor(site);
    const layers = V.policyLayers(site);
    const can = V.canEdit('settings');
    const opts = POLICY_EXAMPLES.includes(site.code) ? POLICY_EXAMPLES : [site.code].concat(POLICY_EXAMPLES);
    const NAMES = { presence: 'Присъствие', confirm: 'Потвърждение', photos: 'Снимки', minDwell: 'Мин. престой', radius: 'Геозона' };
    return html`${V.pageHead('Правила за доказване', { area: 'settings', crumbs: [['Настройки'], ['Правила за доказване']], sub: 'Правилата се наследяват: фирма → отдел → клиент → клъстер → обект. Всяко ниво променя само това, което е различно.' })}
      <div class="grid two">
        <section class="card"><div class="card-h"><h2>${ic('layers')} Нива за обект</h2>
          <select name="site" data-change="q" aria-label="Обект">${opts.map((c) => html`<option value="${c}" ${site.code === c ? 'selected' : ''}>${c} · ${V.siteName(V.site(c))}</option>`)}</select></div>
          <div class="card-b"><ol class="layers">${layers.map((L) => {
            const merged = Object.assign({}, L.base || {}, L.over || {});
            const keys = Object.keys(merged).filter((k) => merged[k] !== 'inherit' && merged[k] != null);
            const editable = can && ['tenant', 'client', 'cluster', 'site'].includes(L.key);
            return html`<li class="layer"><div class="layer-h"><b>${L.label}</b>${editable ? html`<button class="btn btn-sm btn-ghost" data-act="policy-edit" data-key="${L.key}" data-id="${L.id || ''}">${ic('edit')} Промени</button>` : ''}</div>
              <div class="layer-v">${keys.length ? keys.map((k) => V.chip(`${NAMES[k]}: ${k === 'minDwell' ? merged[k] + ' %' : k === 'radius' ? merged[k] + ' м' : V.POLICY_LABELS[k][merged[k]]}`, L.over && L.over[k] != null ? 'warn' : 'muted')) : html`<span class="muted small">наследява всичко</span>`}</div></li>`;
          })}</ol></div></section>
        <section class="card"><div class="card-h"><h2>${ic('shield')} Какво важи за ${V.lk.site(site.code)}</h2></div><div class="card-b">${policyTable(pol)}
          <div class="callout small">${ic('info')}<div>В прототипа проверките са симулирани: местоположение, QR код, код по SMS и часове не идват от реално устройство или сървър.</div></div></div></section>
      </div>
      <section class="card"><div class="card-h"><h2>Как се определя статусът на посещението</h2></div><div class="card-b grid four">
        <div class="status-def">${V.statusChip('verified')}<p>Всички изисквани сигнали са налични. Никой не трябва да проверява.</p></div>
        <div class="status-def">${V.statusChip('verified_exc')}<p>Изпълнено, но с отклонение (напр. кратък престой). Влиза във фактурирането.</p></div>
        <div class="status-def">${V.statusChip('review')}<p>Липсва ключов сигнал или сигналите си противоречат. Решава се в „Проверка“.</p></div>
        <div class="status-def">${V.statusChip('rejected')}<p>Отхвърлено при преглед. Не се фактурира; историята се пази.</p></div>
      </div></section>`;
  });
  const policyBase = (key, id) => (key === 'tenant' ? V.POLICY_BASE.tenant : (V.POLICY_BASE[key] || {})[id] || {});
  const policyOver = (key, id) => (key === 'tenant' ? V.S.policy.tenant || {} : ((V.S.policy[key] || {})[id]) || {});
  V.act('policy-edit', (d) => {
    if (V.denied('settings')) return;
    const id = d.id || null;
    const merged = Object.assign({}, policyBase(d.key, id), policyOver(d.key, id));
    V.U.form = {};
    ['presence', 'confirm', 'photos', 'minDwell'].forEach((k) => { V.U.form[k] = merged[k] == null ? 'inherit' : String(merged[k]); });
    V.openModal('policy', { key: d.key, id });
  });
  V.modals['policy'] = ({ key, id }) => {
    const f = V.U.form;
    const label = key === 'tenant' ? 'Фирма (по подразбиране)' : key === 'client' ? `Клиент: ${V.client(id).short}` : key === 'cluster' ? `Клъстер: ${DATA().clusters[id].name}` : `Обект ${id}`;
    const affected = DATA().sites.filter((s) => key === 'tenant' || (key === 'client' && s.clientId === id) || (key === 'cluster' && s.cluster === id) || (key === 'site' && s.code === id));
    const monthly = DATA().visits.filter((v) => v.date.startsWith('2026-11') && affected.some((s) => s.code === v.code)).length;
    const sel = (name, opts) => html`<label class="field"><span class="lbl">${{ presence: 'Присъствие', confirm: 'Потвърждение от клиента', photos: 'Снимки', minDwell: 'Минимален престой' }[name]}</span><select name="${name}" data-change="form">${key !== 'tenant' ? html`<option value="inherit" ${f[name] === 'inherit' ? 'selected' : ''}>Наследи от горното ниво</option>` : ''}${opts.map(([k, l]) => html`<option value="${k}" ${String(f[name]) === String(k) ? 'selected' : ''}>${l}</option>`)}</select></label>`;
    return {
      title: `Правила · ${label}`, icon: 'shield',
      body: html`${sel('presence', Object.entries(V.POLICY_LABELS.presence))}${sel('confirm', Object.entries(V.POLICY_LABELS.confirm))}${sel('photos', Object.entries(V.POLICY_LABELS.photos))}${sel('minDwell', [['30', '30 %'], ['50', '50 %'], ['70', '70 %']])}
        <div class="callout warn small">${ic('info')}<div>Промяната засяга <b>${affected.length} ${affected.length === 1 ? 'обект' : 'обекта'}</b> (≈ ${monthly} посещения на месец) и важи за посещенията от днес нататък. Минали протоколи не се променят. Промяната се записва в историята.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="policy-save" data-key="${key}" data-id="${id || ''}">${ic('check')} Запази</button>`,
    };
  };
  V.act('policy-save', (d) => {
    if (V.denied('settings')) return;
    const f = V.U.form;
    const base = policyBase(d.key, d.id || null);
    const val = {};
    ['presence', 'confirm', 'photos', 'minDwell'].forEach((k) => {
      const x = f[k];
      if (x === 'inherit') { if (base[k] != null) val[k] = 'inherit'; } // „Наследи“ отменя стойност, зададена на това ниво
      else if (x != null) val[k] = k === 'minDwell' ? +x : x;
    });
    V.U.modal = null;
    V.commit((S) => {
      if (d.key === 'tenant') S.policy.tenant = val;
      else { S.policy[d.key] = S.policy[d.key] || {}; S.policy[d.key][d.id] = val; }
      V.audit(`Правила за доказване променени (${d.key === 'tenant' ? 'фирма' : d.id})`, 'policy');
    });
    V.toast('Правилата са записани', { sub: 'Важат за посещенията от днес нататък.' });
  });
})();
