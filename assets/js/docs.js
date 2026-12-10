/* Lux 360 — прототип. Документи: протокол за посещение, месечна справка (приложение към фактура),
   имейли и илюстрация на днешната справка. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic;
  const DATA = () => V.DATA;
  V.docs = {};

  V.docs.watermark = () => html`<div class="doc-wm" aria-hidden="true"><span>ПРОТОТИП · СИНТЕТИЧНИ ДАННИ</span></div>`;
  const qtyFmt = (l) => V.num(l.qty, l.unit === 'бр.' ? 0 : 1);
  V.confirmTime = (c, date) => `${c.day && c.day !== date ? D.fmt(c.day) + ', ' : ''}${T.fs(c.at)}`;

  V.variantReason = (site, variant, date) => {
    const plan = site.plan;
    const occ = V.occurrenceOn(plan, date);
    if (!occ) return '';
    const r = plan.rules[occ.ruleIdx];
    const fem = D.DOW_FEM[r.dow];
    if (r.kind === 'nth') return `${r.nth.map((n) => D.ordinal(n, fem)).join(' и ')} ${D.DOW[r.dow]} от месеца`;
    if (plan.rules.some((x) => x.kind === 'nth' && x.dow === r.dow)) return `${D.ordinal(D.nth(date), fem)} ${D.DOW[r.dow]} от месеца`;
    return `всеки ${D.DOW[r.dow]}`;
  };

  // ---------------------------------------------------------------- Протокол
  V.docs.protocol = (v) => {
    const p = V.protocolOf(v);
    if (!p) return V.empty('Протоколът ще бъде генериран, когато посещението приключи.');
    const site = p.site;
    const client = V.client(site.clientId);
    const entity = V.entity(site.entityId);
    const contract = V.contract(site.contractId);
    const pol = V.policyFor(site).eff;
    const lines = V.svcLines(site, p.variant);
    const hash = V.fakeHash(p.no + p.id + p.end);
    const pr = p.presence || {};
    let presence;
    if (pr.method === 'qr') presence = html`${ic('qr')} QR кодът на обекта ${site.code} е сканиран в ${T.fs(pr.at || p.start)}; местоположение ±${pr.acc || 18} м`;
    else if (pr.method === 'geofence') presence = pr.ok === false ? html`${ic('alert')} Пристигане извън геозоната: ${pr.dist} м от обекта (геозона ${pol.radius} м)` : html`${ic('pin')} Местоположение при пристигане: ${pr.dist} м от обекта (геозона ${pol.radius} м), точност ±${pr.acc || 12} м`;
    else if (pr.method === 'skipped') presence = html`${ic('alert')} Присъствието не е проверено: ${pr.reason}`;
    else presence = html`${ic('info')} Проверка на присъствието не се изисква`;
    const c = p.confirm;
    let confirm;
    if (p.notDone) confirm = html`<span class="muted">Няма — обектът беше затворен</span>`;
    else if (!c) confirm = html`<span class="muted">Липсва</span>`;
    else if (c.method === 'otp') confirm = html`<b>${c.name}</b>, ${c.role.toLowerCase()} — еднократен код по SMS до регистриран номер, ${V.confirmTime(c, p.date)}`;
    else if (c.method === 'signature') confirm = html`<b>${c.name}</b>, ${c.role.toLowerCase()} — подпис на екрана, ${V.confirmTime(c, p.date)}${c.sig ? html`<div class="doc-sig"><img src="${c.sig}" alt="Подпис"></div>` : ''}`;
    else if (c.method === 'link') confirm = c.pending ? html`Изпратен линк за потвърждение до <b>${c.name}</b> (${c.role.toLowerCase()}) — очаква отговор` : html`<b>${c.name}</b>, ${c.role.toLowerCase()} — потвърдено по линк, ${V.confirmTime(c, p.date)}`;
    const reason = V.variantReason(site, p.variant, p.date);
    return html`<article class="doc">
      ${V.docs.watermark()}
      <header class="doc-h">
        <div><div class="doc-brand">${V.CONFIG.tenant.logo ? V.brandLogo('in-doc') : V.tenantMark()}<b>${DATA().tenant.name}</b></div><div class="muted small">${DATA().tenant.web}</div></div>
        <div class="doc-no"><div class="doc-kind">Протокол за извършена услуга</div><div class="doc-num">№ ${p.no}</div><div class="muted small">${D.long(p.date)}</div></div>
      </header>
      <section class="doc-grid">
        <div><div class="doc-lbl">Възложител</div><div><b>${client.name}</b></div><div class="muted small">Фирма-получател: ${entity.name}, ЕИК ${V.entityEik(entity)}</div></div>
        <div><div class="doc-lbl">Обект</div><div><b>${site.code}</b> · ${site.address}, ${site.city}</div><div class="muted small">Договор ${contract.no}</div></div>
      </section>
      <div class="doc-lbl">Извършени услуги ${p.notDone ? '' : html`<span class="muted">· вариант „${V.variantName(p.variant)}“${reason ? ` (${reason})` : ''}</span>`}</div>
      ${p.notDone ? html`<p class="doc-warn">${ic('alert')} Услугата не е извършена: обектът беше затворен при пристигане. Снимка и местоположение са приложени.</p>` : html`<table class="doc-table"><thead><tr><th>Услуга</th><th class="num">Количество</th><th>Мярка</th></tr></thead><tbody>
        ${lines.map((l) => html`<tr><td>${l.name}</td><td class="num">${qtyFmt(l)}</td><td>${l.unit}</td></tr>`)}
      </tbody></table>`}
      <section class="doc-grid three">
        <div><div class="doc-lbl">Пристигане</div><div>${T.fs(p.start)}</div></div>
        <div><div class="doc-lbl">Приключване</div><div>${T.fs(p.end)}</div></div>
        <div><div class="doc-lbl">Престой</div><div>${p.dwell} мин <span class="muted">(план ${p.est} мин)</span></div></div>
      </section>
      <div class="muted small">Часовете са по сървърно време. Екип: ${p.team.map((e) => V.emp(e).short).join(', ')}.</div>
      <div class="doc-lbl">Доказателства</div>
      <ul class="doc-ev">
        <li>${presence}</li>
        <li>${ic('camera')} ${p.photos ? `${p.photos} ${p.photos === 1 ? 'снимка' : 'снимки'} с час и местоположение` : `Снимки: не се изискват (${V.POLICY_LABELS.photos[pol.photos].toLowerCase()})`}</li>
        ${(p.deviations || []).length ? html`<li>${ic('alert')} Отклонения: ${p.deviations.join('; ')}</li>` : ''}
      </ul>
      <div class="doc-lbl">Потвърждение от клиента</div>
      <div class="doc-confirm">${confirm}</div>
      <div class="doc-status"><span>Статус на проверката:</span> ${V.statusChip(V.effStatus(v))}
        ${p.reasons && p.reasons.filter((r) => !r.ok).length ? html`<span class="muted small">${p.reasons.filter((r) => !r.ok).map((r) => r.t).join('; ')}</span>` : ''}</div>
      <footer class="doc-f">
        <div>${ic('hash')} Електронен отпечатък (симулиран в прототипа): <span class="mono">${hash.slice(0, 20)}…${hash.slice(-10)}</span> · версия 1</div>
        <div>Генериран автоматично в ${V.CONFIG.product} на ${D.fmt(p.date)} в ${T.fs(p.end + 3)}. Документът не може да бъде променян; корекция се прави с нова версия и причина. Електронното потвърждение има сила между страните при договорена клауза в договора.</div>
      </footer>
    </article>`;
  };

  // ---------------------------------------------------------------- Месечна справка (приложение към фактура)
  V.groupBySite = (lines) => {
    const groups = [];
    const idx = {};
    lines.forEach((l) => {
      if (!idx[l.v.code]) { idx[l.v.code] = { code: l.v.code, site: V.site(l.v.code), lines: [], net: 0 }; groups.push(idx[l.v.code]); }
      idx[l.v.code].lines.push(l);
      idx[l.v.code].net = V.round2(idx[l.v.code].net + l.amt.net);
    });
    return groups;
  };
  V.lineDesc = (amt) => html`${amt.lines.map((l) => html`<div class="svc-line">${l.name} · ${qtyFmt(l)} ${l.unit} × ${l.unitPrice == null ? '—' : V.money(l.unitPrice)}</div>`)}`;

  V.docs.statement = (entityId, opts = {}) => {
    const b = V.billingFor(entityId);
    const ent = b.ent;
    const client = V.client(ent.clientId);
    const contract = DATA().contracts.find((c) => c.clientId === client.id);
    const groups = V.groupBySite(b.lines).filter((g) => !opts.site || g.code === opts.site);
    const maxGroups = opts.maxGroups || 99999;
    return html`<article class="doc doc-wide">
      ${V.docs.watermark()}
      <header class="doc-h">
        <div><div class="doc-brand">${V.CONFIG.tenant.logo ? V.brandLogo('in-doc') : V.tenantMark()}<b>${DATA().tenant.name}</b></div><div class="muted small">${DATA().tenant.web}</div></div>
        <div class="doc-no"><div class="doc-kind">Справка за извършени услуги</div><div class="doc-num">Приложение към фактура · ноември 2026</div><div class="muted small">Период 01.11.2026 – 30.11.2026</div></div>
      </header>
      <section class="doc-grid">
        <div><div class="doc-lbl">Фирма-получател</div><div><b>${ent.name}</b></div><div class="muted small">ЕИК ${V.entityEik(ent)} · ДДС № BG${V.entityEik(ent)}</div><div class="muted small">${ent.address}</div></div>
        <div><div class="doc-lbl">Договор</div><div>${contract.no} · ${client.name}</div><div class="muted small">Ценова листа: ${DATA().priceLists[contract.priceList].name}</div><div class="muted small">${b.sites} обекта · ${b.lines.length} посещения</div></div>
      </section>
      <table class="doc-table stmt"><thead><tr><th>Дата</th><th>Услуги (количество × единична цена)</th><th class="num">Сума без ДДС</th><th>Протокол</th></tr></thead>
        ${groups.slice(0, maxGroups).map((g) => html`<tbody>
          <tr class="grp"><td colspan="4"><b>${g.code}</b> · ${g.site.address}, ${g.site.city}</td></tr>
          ${g.lines.map((l) => html`<tr><td class="nowrap">${D.fmtShort(l.v.date)}</td><td>${V.lineDesc(l.amt)}</td><td class="num">${V.money(l.amt.net)}</td><td class="nowrap">${opts.links ? html`<a href="#" data-act="open-protocol" data-id="${l.v.id}">${l.v.protocol}</a>` : l.v.protocol}${V.effStatus(l.v) === 'verified_exc' ? html` <span class="dot-exc" title="Потвърдено с изключения"></span>` : ''}</td></tr>`)}
          <tr class="sub"><td colspan="2">Общо за обекта</td><td class="num">${V.money(g.net)}</td><td></td></tr>
        </tbody>`)}
      </table>
      ${groups.length > maxGroups ? html`<p class="muted small">… и още ${groups.length - maxGroups} обекта в пълната справка.</p>` : ''}
      ${opts.site ? html`<p class="muted small">Показан е само обект ${opts.site}. Сумите по-долу са за цялата фирма за периода.</p>` : ''}
      <table class="doc-totals"><tr><td>Сума без ДДС</td><td class="num">${V.money(b.net)}</td></tr><tr><td>ДДС 20 %</td><td class="num">${V.money(b.vat)}</td></tr><tr class="grand"><td>Общо за плащане</td><td class="num">${V.money(b.total)}</td></tr></table>
      ${b.exceptions.length || b.excluded.length ? html`<div class="doc-lbl">Посещения, които не са включени в сумата</div>
        <ul class="doc-ev small">${b.exceptions.concat(b.excluded).map((x) => html`<li>${D.fmtShort(x.v.date)} · ${x.v.code} · ${x.why}</li>`)}</ul>` : ''}
      <footer class="doc-f"><div>Генерирана автоматично в ${V.CONFIG.product} при месечното приключване на 01.12.2026 в 01:00. Всеки ред е свързан с протокол с доказателства. Суми в евро.</div></footer>
    </article>`;
  };

  // ---------------------------------------------------------------- Илюстрация на днешната справка „По клиент“
  V.docs.legacyReport = (clientId) => {
    const client = V.client(clientId);
    const visits = DATA().visits.filter((v) => v.date.startsWith('2026-11') && V.site(v.code).clientId === clientId).sort((a, b) => (a.date < b.date ? -1 : 1));
    const rows = visits.slice(0, 9);
    return html`<div class="legacy">
      <div class="legacy-title">Справки → По клиент · ${client.short.toUpperCase()} · 01.11.2026 – 30.11.2026</div>
      <div class="legacy-scroll"><table class="legacy-table"><thead><tr><th>Обект</th><th>Дата</th><th>План.</th><th>Изпълн.</th><th>Екип</th><th>Услуги</th><th>Сума</th><th>ДДС</th><th>Общо</th><th>Подпис</th><th>Длъжност</th></tr></thead><tbody>
        ${rows.map((v) => {
          const s = V.site(v.code);
          const net = V.visitLines(v).net;
          const st = v.status;
          return html`<tr><td>${s.address}</td><td>${D.fmt(v.date)}</td><td>${T.f(v.start)}</td><td>${st === 'not_done' ? '' : T.f(v.actual.end)}</td><td>Екип ${V.emp(v.assignees[0]).name.split(' ')[0]}</td><td>${V.svcLines(s, v.variant).length}</td><td>${V.num(net, 2)}</td><td>${V.num(net * 0.2, 2)}</td><td>${V.num(net * 1.2, 2)}</td><td><i>${st === 'not_done' ? '—' : '✍ изображение'}</i></td><td>Неизвестна</td></tr>`;
        })}
      </tbody></table></div>
      <div class="legacy-foot">… още ${Math.max(visits.length - rows.length, 0)} реда · всички дружества на клиента в един списък · Експорт: Excel / PDF</div>
    </div>`;
  };

  // ---------------------------------------------------------------- Имейли
  V.docs.email = ({ from, to, subject, body, at }) => html`<div class="email">
    <div class="email-h"><div class="email-subj">${subject}</div>
      <div class="email-meta"><span><b>От:</b> ${from}</span><span><b>До:</b> ${to}</span><span><b>Изпратен:</b> ${at}</span></div></div>
    <div class="email-b">${body}</div>
    <div class="email-foot">Пример за имейл в прототипа — не е изпращан реално.</div>
  </div>`;

  V.docs.emailContractAlert = (c) => {
    const client = V.client(c.clientId);
    const imp = V.contractImpact(c, D.add(D.today(), 1));
    const days = D.diff(D.today(), c.end);
    const regions = Object.keys(imp.regions).length;
    return V.docs.email({
      from: `${V.CONFIG.product} · ${V.CONFIG.tenant.short} <izvestia@${V.CONFIG.productSlug}.example>`,
      to: 'Ръководител отдел „Витрини“; Управител',
      at: '03.12.2026, 07:00',
      subject: `Договор ${c.no} (${client.name}) изтича след ${days} дни — нужно е решение`,
      body: html`<p>Договор <b>${c.no}</b> с <b>${client.name}</b> изтича на <b>${D.fmt(c.end)}</b> (след ${days} дни).</p>
        <ul><li>Обекти: <b>${imp.sites}</b> в ${regions} региона</li><li>Посещения: ~${V.contractMonthlyVisits(c)} на месец</li><li>Стойност: ≈ ${V.money(imp.monthly, 0)} на месец без ДДС</li><li>Вид: ${DATA().TERM_LABEL[c.term].toLowerCase()}</li></ul>
        <p>Ако до ${D.fmt(c.end)} няма решение, договорът преминава в статус „Изтекъл – гратисен период“ (30 дни): посещенията продължават, маркирани, а Вие получавате ежедневно напомняне. <b>Обектите няма да спрат без изрично потвърждение.</b></p>
        <div class="email-btns"><span class="btn btn-sm btn-primary">Поднови</span><span class="btn btn-sm">Измени</span><span class="btn btn-sm">Спри</span><span class="btn btn-sm btn-ghost">Отвори договора</span></div>
        <p class="muted small">Следващ сигнал: ${D.fmt(D.add(c.end, -7))} (7 дни преди края). Копие може да се получава и по WhatsApp, ако е включено.</p>`,
    });
  };

  V.docs.emailProtocol = (v) => {
    const p = V.protocolOf(v);
    const site = p.site;
    const client = V.client(site.clientId);
    return V.docs.email({
      from: `${V.CONFIG.tenant.short} (чрез ${V.CONFIG.product}) <protokoli@${V.CONFIG.productSlug}.example>`,
      to: `${site.contact.email}; facility@${client.domain}`,
      at: `${D.fmt(p.date)}, ${T.f(p.end / 60 + 1)}`,
      subject: `Протокол ${p.no} · ${client.short}, ${site.address} · ${D.fmt(p.date)}`,
      body: html`<p>Здравейте,</p><p>днес в ${T.f(p.end / 60)} приключи почистването на обект <b>${site.code}</b> (${site.address}). ${p.confirm && p.confirm.method === 'otp' ? html`Посещението е потвърдено от <b>${p.confirm.name}</b> с еднократен код.` : ''}</p>
        <div class="email-btns"><span class="btn btn-sm btn-primary" data-act="open-protocol" data-id="${v.id}">${ic('file')} Отвори протокола</span></div>
        <p class="muted small">Линкът е валиден 90 дни и дава достъп само до този протокол, без регистрация. Ако имате забележки, можете да оспорите посещението в рамките на ${V.DISPUTE_DAYS} дни.</p>`,
    });
  };

  // ---------------------------------------------------------------- Общи модални прозорци за документи
  V.modals['protocol'] = ({ id }) => {
    const v = V.visit(id);
    return {
      title: `Протокол ${V.protocolOf(v) ? V.protocolOf(v).no : ''}`, size: 'modal-doc', icon: 'file',
      body: V.docs.protocol(v),
      footer: html`<button class="btn" data-act="modal-close">Затвори</button><a class="btn btn-primary" href="#/doc/protocol/${id}">${V.HOSTED ? html`${ic('file')} Отвори като документ` : html`${ic('print')} Отвори за печат / PDF`}</a>`,
    };
  };
  V.act('open-protocol', (d) => V.openModal('protocol', { id: d.id }));
  V.modals['email-protocol'] = ({ id }) => ({ title: 'Имейл до клиента', size: 'modal-lg', icon: 'mail', body: V.docs.emailProtocol(V.visit(id)), footer: html`<button class="btn" data-act="modal-close">Затвори</button>` });
  V.modals['email-contract'] = ({ id }) => ({ title: 'Изпратен сигнал (имейл)', size: 'modal-lg', icon: 'mail', body: V.docs.emailContractAlert(V.contract(id)), footer: html`<button class="btn" data-act="modal-close">Затвори</button><a class="btn btn-primary" href="#/office/contracts/${id}">Отвори договора</a>` });

  // Самостоятелни страници за печат (в онлайн версията печатът не е достъпен)
  const docToolbar = () => html`<div class="doc-toolbar no-print"><button class="btn" data-act="history-back">${ic('arrowL')} Назад</button>${V.HOSTED ? html`<span class="muted small">В онлайн версията печат и PDF не са достъпни — използвайте локалната версия.</span>` : html`<button class="btn btn-primary" data-act="print">${ic('print')} Печат / Запази като PDF</button><span class="muted small">Прототип: PDF се създава от печата на браузъра.</span>`}</div>`;
  V.views.docProtocol = ({ id }) => html`<div class="doc-page">${docToolbar()}${V.docs.protocol(V.visit(id))}</div>`;
  V.views.docStatement = ({ id }) => html`<div class="doc-page">${docToolbar()}${V.docs.statement(id)}</div>`;
  V.act('print', () => window.print());
  V.act('history-back', () => V.back());
})();
