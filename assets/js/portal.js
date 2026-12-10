/* Lux 360 — прототип. Клиентски портал на корпоративен клиент: обекти по региони, протоколи, оспорване, справки.
   Порталът е Етап 2 (не е част от първата версия) и тук е само предварителен изглед на структурата.
   Оспорване, подадено оттук, влиза в същата опашка като оплакванията, записани от офиса: „Проверка › Оспорени“. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic;
  const DATA = () => V.DATA;
  const CLIENT = 'zenit';

  V.U.portal = { role: 'admin', region: '', q: '', period: 'last30', status: '', page: 0, sitePage: 0 };
  const P = () => V.U.portal;
  const ROLES = {
    admin: { name: 'Теодора Маркова', label: 'Facility мениджър · всички обекти' },
    site: { name: 'Радина Андонова', label: 'Управител на маг. 112 · само своя обект' },
    finance: { name: 'Счетоводство', label: 'Финанси · само справки' },
  };
  const visibleSite = (s) => s.clientId === CLIENT && (P().role !== 'site' || s.code === 'S-001284');
  const allVisits = () => V.clientVisits(CLIENT).filter((v) => visibleSite(V.site(v.code)));

  V.portalShell = (active, body) => {
    const c = V.client(CLIENT);
    const r = ROLES[P().role];
    const tabs = P().role === 'finance' ? [['statements', '#/portal/statements', 'invoice', 'Справки']]
      : [['sites', '#/portal', 'building', 'Обекти'], ['protocols', '#/portal/protocols', 'file', 'Протоколи'], ['disputes', '#/portal/disputes', 'flag', 'Оспорвания'], ...(P().role === 'admin' ? [['statements', '#/portal/statements', 'invoice', 'Справки']] : [])];
    return html`<div class="p-shell" style="--client:${c.color}">
      <header class="p-top">
        <div class="p-brand"><span class="p-logo">ЗМ</span><div><b>${c.short}</b><span>Клиентски портал · почистване на витрини</span></div></div>
        <span class="top-spacer"></span>
        <label class="p-user" title="Влезли сте като (в прототипа можете да смените потребителя)">${V.avatar(r.name)}
          <select data-change="portal-role" aria-label="Потребител">${Object.entries(ROLES).map(([k, x]) => html`<option value="${k}" ${P().role === k ? 'selected' : ''}>${x.name} · ${x.label}</option>`)}</select></label>
        <a class="btn btn-sm btn-ghost hide-narrow" href="#/office">${ic('monitor')} Офис</a>
      </header>
      <nav class="p-nav">${tabs.map((t) => html`<a class="${active === t[0] ? 'on' : ''}" href="${t[1]}">${ic(t[2])} ${t[3]}</a>`)}</nav>
      <main class="p-main"><div class="callout small p-stage">${ic('info')}<div><b>Предварителен изглед · Етап 2.</b> Клиентският портал не е част от първата версия. Показан е, за да се види дали структурата е разбираема. В първата версия клиентът получава протокола по имейл, а оплакванията се записват от офиса.</div></div>${body}
        <footer class="p-foot">Портал, предоставен от ${V.CONFIG.tenant.name} чрез ${V.CONFIG.product} · ${V.phase('2')} · Прототип · клиентът, обектите и посещенията са измислени</footer></main>
    </div>`;
  };
  // при смяна на потребителя филтрите се изчистват: управителят на магазин няма поле за филтър и не бива да остава със скрит филтър
  V.onChange('portal-role', (el) => { P().role = el.value; P().page = 0; P().sitePage = 0; P().region = ''; P().q = ''; V.go(el.value === 'finance' ? '/portal/statements' : '/portal'); V.render(); });

  // ---------------------------------------------------------------- Обекти
  V.onChange('portal-f', (el) => { P()[el.name] = el.value; P().page = 0; P().sitePage = 0; V.render(); });
  V.onInput('portal-q', (el) => { P().q = el.value; P().page = 0; P().sitePage = 0; clearTimeout(V.U.pq); V.U.pq = setTimeout(() => { V.render(); const i = document.querySelector('[data-input="portal-q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); });
  V.act('portal-page', (d) => { P()[d.k] = Math.max(0, +d.p); V.render(); });
  const pager = (k, page, total, per) => {
    const pages = Math.ceil(total / per);
    if (pages <= 1) return '';
    return html`<div class="pager"><button class="btn btn-sm" data-act="portal-page" data-k="${k}" data-p="${page - 1}" ${page ? '' : 'disabled'}>${ic('chevL')}</button><span>${page * per + 1}–${Math.min(total, (page + 1) * per)} от ${total}</span><button class="btn btn-sm" data-act="portal-page" data-k="${k}" data-p="${page + 1}" ${page + 1 < pages ? '' : 'disabled'}>${ic('chevR')}</button></div>`;
  };
  const regionSelect = () => html`<select name="region" data-change="portal-f" aria-label="Регион"><option value="">Всички региони</option>${DATA().regions.map((r) => html`<option value="${r.id}" ${P().region === r.id ? 'selected' : ''}>${r.name}</option>`)}</select>`;

  V.views.portal = () => {
    if (P().role === 'finance') return V.views.portalStatements();
    const today = D.today();
    const q = P().q.trim().toLowerCase();
    const sites = DATA().sites.filter((s) => visibleSite(s) && (!P().region || s.regionId === P().region) && (!q || (s.code + ' ' + s.address + ' ' + s.city).toLowerCase().includes(q)));
    const visits = allVisits();
    const bySite = {};
    visits.forEach((v) => (bySite[v.code] = bySite[v.code] || []).push(v));
    const last30 = visits.filter((v) => v.date >= D.add(today, -30) && (!P().region || V.site(v.code).regionId === P().region));
    const done = last30.filter((v) => V.effStatus(v) !== 'not_done');
    const ok = done.filter((v) => ['verified', 'verified_exc'].includes(V.effStatus(v)));
    const disputed = Object.keys(V.S.disputes).filter((id) => visibleSite(V.site(V.visit(id).code))).length;
    const per = 20;
    const shown = sites.slice(P().sitePage * per, (P().sitePage + 1) * per);
    return V.portalShell('sites', html`
      <div class="p-head"><h1>Обекти</h1><span class="muted">${P().role === 'site' ? 'Виждате само своя обект.' : `${sites.length} обекта${P().region ? ' в ' + V.region(P().region).name : ' в 8 региона'}`}</span></div>
      <div class="grid kpis">
        <div class="kpi"><div class="kpi-l">Посещения · 30 дни</div><div class="kpi-v">${V.num(last30.length)}</div></div>
        <div class="kpi"><div class="kpi-l">Потвърдени с доказателства</div><div class="kpi-v">${done.length ? V.pct(ok.length / done.length, 1) : '—'}</div></div>
        <div class="kpi"><div class="kpi-l">Неизпълнени с причина</div><div class="kpi-v">${last30.length - done.length}</div></div>
        <div class="kpi"><div class="kpi-l">Ваши оспорвания</div><div class="kpi-v">${disputed}</div></div>
      </div>
      ${P().role === 'site' ? '' : html`<div class="filters"><label class="search">${ic('search')}<input data-input="portal-q" value="${P().q}" placeholder="Търси обект, адрес, град"></label>${regionSelect()}</div>`}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Обект</th><th>Регион</th><th>Последно посещение</th><th>Следващо</th><th class="num">Протоколи</th><th></th></tr></thead>
        <tbody>${shown.map((s) => {
          const list = bySite[s.code] || [];
          const last = list[0];
          const next = V.expandPlan(V.planOf(s), D.add(today, last && last.date === today ? 1 : 0), D.add(today, 40))[0];
          return html`<tr class="row-link" data-href="#/portal/site/${s.code}">
            <td><a href="#/portal/site/${s.code}"><b>${s.address}</b></a><div class="muted small mono">${s.code} · ${s.city}</div></td>
            <td class="small">${V.region(s.regionId).name}</td>
            <td>${last ? html`<span class="nowrap">${D.fmt(last.date)}</span> ${V.statusChip(V.effStatus(last))}` : '—'}</td>
            <td class="nowrap small">${next ? `${D.DOW_SHORT[D.dow(next.date)]} ${D.fmt(next.date)}` : '—'}</td>
            <td class="num">${list.length}</td><td>${ic('chevR')}</td></tr>`;
        })}</tbody></table></div>
      ${pager('sitePage', P().sitePage, sites.length, per)}`);
  };

  V.views.portalSite = ({ code }) => {
    const s = V.site(code);
    if (!s || !visibleSite(s)) return V.portalShell('sites', V.empty('Нямате достъп до този обект.', 'lock'));
    const list = allVisits().filter((v) => v.code === code);
    const next = V.expandPlan(V.planOf(s), D.add(D.today(), 1), D.add(D.today(), 60)).slice(0, 4);
    return V.portalShell('sites', html`
      <div class="crumbs"><a href="#/portal">Обекти</a><span class="sep">/</span><span>${s.code}</span></div>
      <div class="p-head"><h1>${s.address}, ${s.city}</h1><span class="muted mono">${s.code} · ${V.region(s.regionId).name}</span></div>
      <div class="grid two-one">
        <section class="card"><div class="card-h"><h2>${ic('file')} Протоколи (${list.length})</h2></div>${protocolTable(list, false)}</section>
        <div class="stack">
          <section class="card"><div class="card-h"><h2>${ic('calendar')} График</h2></div><div class="card-b"><div class="small">${V.planSummary(V.planOf(s))}</div><ul class="plain">${next.map((o) => html`<li>${D.DOW_SHORT[D.dow(o.date)]} ${D.fmt(o.date)} · ${V.variantName(o.variant)}</li>`)}</ul></div></section>
          <section class="card"><div class="card-h"><h2>${ic('shield')} Как се доказва</h2></div><div class="card-b small">${V.POLICY_LABELS.presence[V.policyFor(s).eff.presence]} · ${V.POLICY_LABELS.confirm[V.policyFor(s).eff.confirm]}<br><span class="muted">Контакт за потвърждения: ${s.contact.name}, ${s.contact.role.toLowerCase()}</span></div></section>
        </div>
      </div>`);
  };

  // ---------------------------------------------------------------- Протоколи
  function protocolTable(list, showSite) {
    if (!list.length) return html`<div class="card-b">${V.empty('Няма протоколи за избраните филтри.')}</div>`;
    return html`<div class="table-wrap"><table class="table">
      <thead><tr><th>Дата</th>${showSite ? html`<th>Обект</th>` : ''}<th>Услуги</th><th>Потвърждение</th><th>Статус</th><th></th></tr></thead>
      <tbody>${list.map((v) => {
        const p = V.protocolOf(v);
        const s = V.site(v.code);
        const st = V.effStatus(v);
        const c = p.confirm;
        return html`<tr class="row-link ${p.live ? 'hl' : ''}" data-href="#/portal/protocol/${v.id}">
          <td class="nowrap">${D.fmt(v.date)}${p.live ? html` ${V.chip('нов', 'info')}` : ''}<div class="muted small">${T.f(p.start / 60)}–${T.f(p.end / 60)}</div></td>
          ${showSite ? html`<td><b>${s.address}</b><div class="muted small">${s.city} · ${V.region(s.regionId).name}</div></td>` : ''}
          <td class="small">${V.variantName(v.variant)}</td>
          <td class="small">${p.notDone ? '—' : c ? html`${ic(c.method === 'otp' ? 'msg' : c.method === 'link' ? 'link' : 'pen')} ${c.name}<div class="muted">${{ otp: 'еднократен код', signature: 'подпис', link: c.pending ? 'линк — очаква' : 'линк' }[c.method]}</div>` : html`<span class="muted">няма</span>`}</td>
          <td>${V.statusChip(st)}</td>
          <td class="nowrap"><a class="btn btn-sm btn-ghost" href="#/portal/protocol/${v.id}">${ic('file')} ${p.no}</a></td></tr>`;
      })}</tbody></table></div>`;
  }
  const PERIODS = { last7: 'Последните 7 дни', last30: 'Последните 30 дни', nov: 'Ноември 2026', dec: 'Декември 2026', all: 'Целият период' };
  V.views.portalProtocols = () => {
    const today = D.today();
    const f = P();
    const q = f.q.trim().toLowerCase();
    const list = allVisits().filter((v) => {
      const s = V.site(v.code);
      if (f.region && s.regionId !== f.region) return false;
      if (f.period === 'last7' && v.date < D.add(today, -7)) return false;
      if (f.period === 'last30' && v.date < D.add(today, -30)) return false;
      if (f.period === 'nov' && !v.date.startsWith('2026-11')) return false;
      if (f.period === 'dec' && !v.date.startsWith('2026-12')) return false;
      if (f.status && V.effStatus(v) !== f.status) return false;
      if (q && !(s.code + ' ' + s.address + ' ' + s.city).toLowerCase().includes(q)) return false;
      return true;
    });
    const per = 20;
    const shown = list.slice(f.page * per, (f.page + 1) * per);
    return V.portalShell('protocols', html`
      <div class="p-head"><h1>Протоколи</h1><span class="muted">Всеки протокол съдържа доказателствата: QR или геозона, време на сървъра, престой и потвърждение.</span></div>
      <div class="filters">
        ${P().role === 'site' ? '' : html`<label class="search">${ic('search')}<input data-input="portal-q" value="${f.q}" placeholder="Търси обект, адрес, град"></label>${regionSelect()}`}
        <select name="period" data-change="portal-f" aria-label="Период">${Object.entries(PERIODS).map(([k, l]) => html`<option value="${k}" ${f.period === k ? 'selected' : ''}>${l}</option>`)}</select>
        <select name="status" data-change="portal-f" aria-label="Статус"><option value="">Всички статуси</option>${['verified', 'verified_exc', 'review', 'not_done', 'disputed'].map((k) => html`<option value="${k}" ${f.status === k ? 'selected' : ''}>${V.STATUS[k][0]}</option>`)}</select>
        <span class="muted small">${list.length} протокола</span>
      </div>
      <section class="card">${protocolTable(shown, true)}</section>
      ${pager('page', f.page, list.length, per)}`);
  };

  V.views.portalProtocol = ({ id }) => {
    const v = V.visit(id);
    if (!v || !visibleSite(V.site(v.code))) return V.portalShell('protocols', V.empty('Нямате достъп до този протокол.', 'lock'));
    const d = V.S.disputes[id];
    const past = DATA().pastDisputes.find((x) => x.visitId === id);
    const can = V.canDispute(v);
    const until = V.disputeUntil(v);
    return V.portalShell('protocols', html`
      <div class="crumbs"><a href="#/portal/protocols">Протоколи</a><span class="sep">/</span><a href="#/portal/site/${v.code}">${v.code}</a><span class="sep">/</span><span>${D.fmt(v.date)}</span></div>
      <div class="grid doc-side">
        <div>${V.docs.protocol(v)}</div>
        <aside class="stack">
          <section class="card"><div class="card-h"><h2>Действия</h2></div><div class="card-b stack-sm">
            <a class="btn btn-block" href="#/doc/protocol/${id}">${V.HOSTED ? html`${ic('file')} Отвори като документ` : html`${ic('download')} Изтегли PDF`}</a>
            ${d ? html`<div class="callout violet small">${ic('flag')}<div><b>Оспорено (${d.no})</b> на ${d.at}<br>${d.reason}${d.comment ? html`: „${d.comment}“` : ''}<br>${d.status === 'open' ? html`Очаквайте отговор до ${d.due}. Посещението не се фактурира, докато не бъде решено.` : html`<b>${V.DISPUTE_STATUS[d.status][0]}</b> · ${d.resolution}`}${d.source === 'office' ? html`<br><span class="muted">Записано от офиса по Ваше обаждане.</span>` : ''}</div></div>`
            : past ? html`<div class="callout small">${ic('flag')}<div><b>Оспорване ${past.no} (${past.at})</b><br>${past.reason} → <b>отхвърлено</b>. ${past.resolution}</div></div>`
            : can ? html`<button class="btn btn-danger-ghost btn-block" data-act="dispute-open" data-id="${id}">${ic('flag')} Оспори посещението</button><p class="muted small">Можете да оспорите до ${D.fmt(until)} (${V.DISPUTE_DAYS} дни след посещението).</p>`
            : html`<p class="muted small">${D.today() > until ? `Срокът за оспорване изтече на ${D.fmt(until)}.` : 'Посещението не може да бъде оспорено.'}</p>`}
          </div></section>
          <section class="card"><div class="card-h"><h2>${ic('info')} Какво виждате</h2></div><div class="card-b small">Протоколът се генерира автоматично при приключване и не може да бъде променян. Часовете са по сървъра на системата, не по телефона на служителя.</div></section>
        </aside>
      </div>`);
  };

  // ---------------------------------------------------------------- Оспорване
  V.act('dispute-open', (d) => { V.U.form = { reason: '', comment: '', photo: false }; V.openModal('dispute', { id: d.id }); });
  V.formRules.dispute = (f) => !!f.reason && String(f.comment || '').trim().length >= 10;
  V.modals['dispute'] = ({ id }) => {
    const v = V.visit(id);
    const s = V.site(v.code);
    const f = V.U.form;
    return {
      title: `Оспорване · ${s.address}, ${D.fmt(v.date)}`, icon: 'flag',
      body: html`<div class="field"><span class="lbl">Причина *</span>${['Работата не е извършена', 'Некачествено изпълнение', 'Извършено в друг ден или час', 'Друго'].map((r) => html`<label class="radio"><input type="radio" name="reason" value="${r}" data-change="form" ${f.reason === r ? 'checked' : ''}> ${r}</label>`)}</div>
        <label class="field"><span class="lbl">Описание * <em class="muted">(поне 10 знака)</em></span><textarea name="comment" rows="3" data-input="form" placeholder="Напр. витрината остана с петна откъм входа.">${f.comment}</textarea></label>
        <label class="check"><input type="checkbox" name="photo" data-change="form" ${f.photo ? 'checked' : ''}> Прикачи снимка (в прототипа не се качва файл)</label>
        <div class="callout small">${ic('info')}<div>Ще получите отговор до 2 работни дни. Докато оспорването не бъде решено, посещението <b>не се включва в месечната справка</b> за фактуриране.</div></div>`,
      footer: html`<button class="btn" data-act="modal-close">Отказ</button><button class="btn btn-primary" data-act="dispute-send" data-id="${id}" data-enable-if="dispute" disabled>${ic('send')} Изпрати оспорването</button>`,
    };
  };
  V.act('dispute-send', (d) => {
    const v = V.visit(d.id);
    const f = V.U.form;
    const due = V.workday(V.workday(D.today(), 1), 1);
    const r = ROLES[P().role];
    V.U.modal = null;
    let no;
    V.commit((S) => {
      no = V.nextDisputeNo();
      S.disputes[d.id] = { no, source: 'portal', reason: f.reason, comment: f.comment.trim(), photo: !!f.photo, at: V.nowStamp(), by: r.name, status: 'open', due: D.fmt(due), dueIso: due, log: [{ at: V.nowStamp(), who: `${r.name} (клиент)`, type: 'dispute', what: `Оспорване ${no} през портала: ${f.reason}` }] };
      // офисът го вижда в „Проверка › Оспорени“ и в „Днес“ (V.openDisputes → V.attentionItems)
      S.audit.unshift({ at: V.nowStamp(), who: `${r.name} (клиент)`, what: `Оспорване ${no}: ${f.reason}`, ref: 'dispute' });
    });
    V.toast(`Оспорването е регистрирано (${no})`, { sub: `Отговор до ${D.fmt(due)}. До решението посещението не се включва в месечната справка.` });
  });

  V.views.portalDisputes = () => {
    const mine = Object.entries(V.S.disputes).map(([id, d]) => ({ id, d, v: V.visit(id) })).filter((x) => visibleSite(V.site(x.v.code)));
    const past = DATA().pastDisputes.map((p) => ({ id: p.visitId, d: p, v: V.visit(p.visitId) })).filter((x) => x.v && visibleSite(V.site(x.v.code)));
    const rows = mine.concat(past);
    return V.portalShell('disputes', html`
      <div class="p-head"><h1>Оспорвания</h1><span class="muted">Всички оспорвания и отговорите по тях — без имейли и телефонни разговори.</span></div>
      <section class="card">${rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>№</th><th>Посещение</th><th>Причина</th><th>Статус</th><th>Отговор</th></tr></thead><tbody>
        ${rows.map((x) => html`<tr class="row-link" data-href="#/portal/protocol/${x.id}"><td class="mono">${x.d.no}</td><td>${D.fmt(x.v.date)} · <b>${V.site(x.v.code).address}</b><div class="muted small">${x.v.code}</div></td><td class="small">${x.d.reason}${x.d.comment ? html`<div class="muted">„${x.d.comment}“</div>` : ''}</td>
          <td>${V.chip(V.DISPUTE_STATUS[x.d.status][0], V.DISPUTE_STATUS[x.d.status][1])}</td>
          <td class="small">${x.d.status === 'open' ? `до ${x.d.due}` : x.d.resolution}</td></tr>`)}</tbody></table></div>` : html`<div class="card-b">${V.empty('Няма оспорвания.')}</div>`}</section>`);
  };

  // ---------------------------------------------------------------- Справки
  V.views.portalStatements = () => {
    const ent = DATA().entities.find((e) => e.clientId === CLIENT);
    const b = V.billingFor(ent.id);
    const dec = allVisits().filter((v) => v.date.startsWith('2026-12') && ['verified', 'verified_exc'].includes(V.effStatus(v)));
    return V.portalShell('statements', html`
      <div class="p-head"><h1>Месечни справки</h1><span class="muted">${ent.name} · ЕИК ${V.entityEik(ent)}</span></div>
      <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Период</th><th>Документ</th><th class="num">Посещения</th><th class="num">Общо с ДДС</th><th>Статус</th><th></th></tr></thead><tbody>
        <tr><td>Ноември 2026</td><td>Справка за извършени услуги (приложение към фактура)</td><td class="num">${b.lines.length}</td><td class="num">${V.money(b.total)}</td><td>${b.status === 'exported' ? V.chip('Издадена', 'ok') : V.chip('В подготовка', 'info')}</td><td><a class="btn btn-sm" href="#/doc/statement/${ent.id}">${ic('file')} Отвори</a></td></tr>
        <tr class="muted-row"><td>Декември 2026</td><td>Текущ период — предварително</td><td class="num">${dec.length}</td><td class="num">—</td><td>${V.chip('Текущ', 'muted')}</td><td></td></tr>
      </tbody></table></div></section>
      ${b.exceptions.length ? html`<div class="callout small">${ic('info')}<div>${b.exceptions.length} посещения от ноември не са включени в справката, докато не бъдат решени (оспорени или за преглед).</div></div>` : ''}`);
  };
})();
