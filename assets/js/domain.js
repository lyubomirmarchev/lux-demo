/* Lux 360 — прототип. Бизнес логика: повтарящи се планове, политики за доказване, проверка на посещения,
   ефект от спиране на договор, месечни справки. Функциите четат V.DATA при извикване (данните се зареждат след този файл). */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const DATA = () => V.DATA;

  // ---------------------------------------------------------------- Достъп до данни
  V.site = (code) => DATA().siteByCode[code];
  V.client = (id) => DATA().clientById[id];
  V.entity = (id) => DATA().entityById[id];
  V.contract = (id) => DATA().contractById[id];
  V.emp = (id) => DATA().empById[id];
  V.region = (id) => DATA().regionById[id];
  /** Посещение по id: история, дневен график или (ако няма запис) бъдещо посещение, генерирано от плана (kind: 'plan'). */
  V.visit = (id) => DATA().visitById[id] || DATA().schedById[id] || V.planVisit(id);
  V.siteName = (site) => `${V.client(site.clientId).short} – ${site.address}`;
  const who = () => (V.roleLabel ? V.roleLabel() : 'Офис');
  const stampTs = (s) => { const m = /^(\d\d)\.(\d\d)\.(\d{4})(?:\s+(\d\d:\d\d))?/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]} ${m[4] || '00:00'}` : ''; };
  const lowerLabel = (t) => String(t).toLowerCase().replace(/sms/g, 'SMS').replace(/qr/g, 'QR'); // етикет в средата на изречение
  const byDate = (a, b) => (a.date === b.date ? (a.start || 0) - (b.start || 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) : a.date < b.date ? -1 : 1);

  // ---------------------------------------------------------------- Празници и работни дни
  V.holiday = (d) => DATA().holidays[d] || null;
  V.workday = (d, dir) => { let x = D.add(d, dir); while (D.isWeekend(x) || V.holiday(x)) x = D.add(x, dir); return x; };

  // ---------------------------------------------------------------- Услуги, количества, продължителност, цени
  const MEASURE = { win_out: 'out', win_in: 'in', signs: 'signs', facade: 'facade', glass_in: 'glass', atm: 'atm' };
  V.unitPrice = (plId, svcId) => {
    const pl = DATA().priceLists[plId] || DATA().priceLists.base;
    if (pl.overrides && pl.overrides[svcId] != null) return pl.overrides[svcId];
    const base = DATA().services[svcId].price;
    if (base == null) return null;
    return V.round2(base * (pl.factor || 1));
  };
  V.svcLines = (site, variant, plId) => DATA().variants[variant].services
    .map((id) => {
      const s = DATA().services[id];
      const qty = site.m[MEASURE[id]] || 0;
      if (!qty) return null;
      const up = plId ? V.unitPrice(plId, id) : null;
      return { id, name: s.name, unit: s.unit, qty, min: s.min, unitPrice: up, amount: up == null ? null : V.round2(qty * up) };
    })
    .filter(Boolean);
  V.personMinutes = (site, variant) => DATA().SETUP_MIN + V.svcLines(site, variant).reduce((s, l) => s + l.qty * l.min, 0);
  V.round5 = (x) => Math.max(10, Math.round(x / 5) * 5);
  V.wallMinutes = (site, variant, plan) => {
    if (site.spec && site.spec.fixedDur) return site.spec.fixedDur;
    const crew = (plan || V.planOf(site)).crew || 1;
    return V.round5(V.personMinutes(site, variant) / crew);
  };
  V.priceListOf = (site) => V.contract(site.contractId).priceList;

  // ---------------------------------------------------------------- Повтарящи се планове
  V.planOf = (site) => (V.S.plans && V.S.plans[site.code]) || site.plan;
  V.pinnedOf = (site) => DATA().pinned[site.code] || {};

  /** Разгъва план в посещения за [from, to]. Правилата се проверяват по ред (първото съвпадение печели). */
  V.expandPlan = (plan, from, to, opts = {}) => {
    const out = [];
    const pinned = opts.pinned || {};
    // разширяваме прозореца с няколко дни, за да хванем преместени заради празник посещения
    const pad = 4;
    for (let d = D.add(from, -pad); d <= D.add(to, pad); d = D.add(d, 1)) {
      const w = D.dow(d);
      let occ = null;
      for (let i = 0; i < plan.rules.length; i++) {
        const r = plan.rules[i];
        if (w !== r.dow) continue;
        if (r.kind === 'nth') {
          const n = D.nth(d);
          if (!(r.nth.includes(n) || (r.nth.includes('last') && D.isLastInMonth(d)))) continue;
        }
        if (r.kind === 'weekly' && (r.every || 1) > 1) {
          const k = (((D.weekIndex(d) % r.every) + r.every) % r.every);
          if (k !== (r.parity || 0)) continue;
        }
        occ = { nominal: d, date: d, variant: r.variant, ruleIdx: i, flags: [] };
        break;
      }
      if (!occ) continue;
      if (D.nth(d) === 5 && plan.rules[occ.ruleIdx].kind === 'weekly' && (plan.rules[occ.ruleIdx].every || 1) === 1) {
        occ.flags.push('fifth');
        if (plan.fifth === 'skip') occ.skipped = 'fifth';
        else if (plan.fifth && plan.fifth !== 'asRule') occ.variant = plan.fifth;
      }
      const hol = V.holiday(d);
      if (hol && !occ.skipped) {
        occ.flags.push('holiday');
        occ.holiday = hol;
        if (plan.holiday === 'skip') occ.skipped = 'holiday';
        else if (plan.holiday === 'prev') occ.date = V.workday(d, -1);
        else if (plan.holiday === 'next') occ.date = V.workday(d, 1);
      }
      if (pinned[d]) { occ.pinned = pinned[d]; occ.date = pinned[d].date; occ.flags.push('pinned'); }
      if (occ.date < from || occ.date > to) continue;
      if (occ.skipped && !opts.includeSkipped) continue;
      out.push(occ);
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  };
  V.occurrenceOn = (plan, date) => V.expandPlan(plan, date, date)[0] || null;

  /** Най-ранната дата, от която може да важи промяна в план: дневният график за днес и утре вече е разпределен. */
  V.planMinEffective = () => D.add(D.today(), 2);
  /** Планът, който важи за дадена дата (записаният план не действа със задна дата). */
  V.planOn = (site, date) => {
    const saved = V.S.plans && V.S.plans[site.code];
    if (!saved) return site.plan;
    return !saved.effectiveFrom || date >= saved.effectiveFrom ? saved : site.plan;
  };
  /** Посещенията по план за [from, to]: до датата на влизане в сила — по стария план, след нея — по записания. Закрепените се пазят. */
  V.siteOccurrences = (site, from, to, opts = {}) => {
    const o = Object.assign({ pinned: V.pinnedOf(site) }, opts);
    const saved = V.S.plans && V.S.plans[site.code];
    const eff = saved && saved.effectiveFrom;
    if (!saved || !eff || eff <= from) return V.expandPlan(saved || site.plan, from, to, o);
    if (eff > to) return V.expandPlan(site.plan, from, to, o);
    const seen = {};
    return V.expandPlan(site.plan, from, D.add(eff, -1), o).concat(V.expandPlan(saved, eff, to, o))
      .filter((x) => (seen[x.nominal] ? false : (seen[x.nominal] = true)))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  };
  /** Разлика между два плана от датата на влизане в сила до края на 60-дневния хоризонт. Закрепените посещения не се пипат.
      Връща { from, to, created, changed, removed, pinned, same, out } (out.updated === changed — за съвместимост). */
  V.planDiff = (site, oldPlan, newPlan, effectiveFrom) => {
    const from = effectiveFrom || D.today(), to = D.add(D.today(), 60);
    const pinned = V.pinnedOf(site);
    const a = V.expandPlan(oldPlan, from, to, { pinned, includeSkipped: true });
    const b = V.expandPlan(newPlan, from, to, { pinned, includeSkipped: true });
    const keyA = {}, keyB = {};
    a.forEach((o) => (keyA[o.nominal] = o));
    b.forEach((o) => (keyB[o.nominal] = o));
    const keys = Array.from(new Set(Object.keys(keyA).concat(Object.keys(keyB)))).sort();
    const out = { created: [], updated: [], removed: [], pinned: [], same: [] };
    keys.forEach((k) => {
      const x = keyA[k], y = keyB[k];
      const xs = x && !x.skipped ? x : null, ys = y && !y.skipped ? y : null;
      if ((x && x.pinned) || (y && y.pinned)) { out.pinned.push({ k, x: xs, y: ys, note: (x || y).pinned.note }); return; }
      if (xs && !ys) out.removed.push({ k, x: xs });
      else if (!xs && ys) out.created.push({ k, y: ys });
      else if (xs && ys) { if (xs.date !== ys.date || xs.variant !== ys.variant) out.updated.push({ k, x: xs, y: ys }); else out.same.push(k); }
    });
    return { out, from, to, created: out.created, changed: out.updated, removed: out.removed, pinned: out.pinned, same: out.same };
  };
  /** Записва план от дадена дата (променя V.S; извиква се във V.commit). Връща { ok, reasons, effectiveFrom, diff }. */
  V.savePlan = (code, plan, effectiveFrom) => {
    const site = V.site(code);
    if (!site) return { ok: false, reasons: ['Няма такъв обект'] };
    const min = V.planMinEffective();
    const eff = !effectiveFrom || effectiveFrom < min ? min : effectiveFrom;
    const diff = V.planDiff(site, V.planOn(site, eff), plan, eff);
    const saved = JSON.parse(JSON.stringify(plan));
    saved.effectiveFrom = eff;
    saved.savedAt = V.nowStamp();
    V.S.plans[code] = saved;
    V.audit(`План за ${code} е променен от ${D.fmt(eff)}: ${V.planSummary(saved)} (${diff.created.length} нови, ${diff.changed.length} променени, ${diff.removed.length} премахнати, ${diff.pinned.length} закрепени без промяна)`, code, who());
    return { ok: true, reasons: [], effectiveFrom: eff, diff };
  };

  V.variantName = (v) => DATA().variants[v].name;
  V.planSummary = (plan) => {
    const parts = [];
    const nthDows = new Set();
    plan.rules.forEach((r) => {
      const fem = D.DOW_FEM[r.dow];
      const vn = V.variantName(r.variant).toLowerCase();
      if (r.kind === 'nth') {
        parts.push(`${r.nth.map((n) => D.ordinal(n, fem)).join(' и ')} ${D.DOW[r.dow]} от месеца: ${vn}`);
        nthDows.add(r.dow);
      } else {
        let base;
        if (nthDows.has(r.dow)) base = `останалите ${D.DOW_PL[r.dow]}`;
        else if ((r.every || 1) === 2) base = `през седмица, ${D.DOW[r.dow]}`;
        else base = `${fem ? 'всяка' : 'всеки'} ${D.DOW[r.dow]}`;
        parts.push(`${base}: ${vn}`);
      }
    });
    const s = parts.join('; ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  // ---------------------------------------------------------------- Политики за доказване (наследяване: фирма → отдел → клиент → клъстер → обект)
  V.POLICY_BASE = {
    tenant: { presence: 'geofence_or_qr', radius: 150, confirm: 'signature_or_link', photos: 'exception', minDwell: 50 },
    dept: {},
    client: { zenit: { confirm: 'otp' }, merida: { confirm: 'otp', presence: 'geofence' }, lav: { confirm: 'signature' }, horizont: { confirm: 'link', photos: 'always' } },
    cluster: { 'mall-iztok': { presence: 'qr' } },
    // Обект с правилото на сегашната система: без проверка на присъствието, име и подпис на екрана, без снимки и без минимален престой
    site: { 'S-002057': { presence: 'none', confirm: 'signature', photos: 'never', minDwell: 0 } },
  };
  V.POLICY_LABELS = {
    presence: { geofence: 'Геозона', qr: 'QR код на обекта', geofence_or_qr: 'Геозона или QR код', none: 'Без проверка' },
    confirm: { otp: 'Еднократен код (SMS) до регистриран контакт', signature: 'Подпис на екрана + име и длъжност', link: 'Линк за потвърждение (имейл/SMS)', signature_or_link: 'Подпис, а ако няма персонал — линк', none: 'Не се изисква' },
    photos: { never: 'Никога', exception: 'Само при проблем', always: 'При всяко посещение', random: 'Случайни 10 % от посещенията' },
  };
  V.policyLayers = (site, baseOnly) => {
    const st = baseOnly ? {} : (V.S.policy || {});
    const pick = (obj, key) => (obj && key ? obj[key] : null);
    const layers = [
      { key: 'tenant', id: null, label: 'Фирма (по подразбиране)', base: V.POLICY_BASE.tenant, over: st.tenant },
      { key: 'dept', id: null, label: 'Отдел „Витрини“', base: V.POLICY_BASE.dept, over: null },
      { key: 'client', id: site.clientId, label: `Клиент: ${V.client(site.clientId).short}`, base: pick(V.POLICY_BASE.client, site.clientId), over: pick(st.client, site.clientId) },
    ];
    if (site.cluster) layers.push({ key: 'cluster', id: site.cluster, label: `Клъстер: ${DATA().clusters[site.cluster].name}`, base: pick(V.POLICY_BASE.cluster, site.cluster), over: pick(st.cluster, site.cluster) });
    layers.push({ key: 'site', id: site.code, label: `Обект ${site.code}`, base: pick(V.POLICY_BASE.site, site.code), over: pick(st.site, site.code) });
    return layers;
  };
  V.policyFor = (site, baseOnly) => {
    const eff = {}, src = {};
    V.policyLayers(site, baseOnly).forEach((L) => {
      const merged = Object.assign({}, L.base || {}, L.over || {});
      Object.keys(merged).forEach((k) => {
        if (merged[k] === 'inherit' || merged[k] == null) return;
        eff[k] = merged[k];
        src[k] = L.label;
      });
    });
    return { eff, src };
  };

  // ---------------------------------------------------------------- Статуси на посещения
  V.STATUS = {
    planned: ['Предстои', 'info'],
    in_progress: ['В процес', 'warn'],
    verified: ['Потвърдено', 'ok'],
    verified_exc: ['Потвърдено с изключения', 'okwarn'],
    review: ['За преглед', 'review'],
    rejected: ['Отхвърлено', 'danger'],
    not_done: ['Неизпълнено', 'danger'],
    disputed: ['Оспорено', 'violet'],
    cancelled: ['Анулирано', 'muted'],
  };
  // A status is never shown by colour alone: every status has an icon, drawn on chips, schedule blocks and phone cards (ADR-006).
  V.STATUS_ICON = { planned: 'calendar', in_progress: 'play', verified: 'checkCircle', verified_exc: 'info', review: 'eye', rejected: 'xCircle', not_done: 'xCircle', disputed: 'flag', cancelled: 'stop' };
  V.statusIcon = (st) => V.STATUS_ICON[st] || 'help';
  V.statusChip = (st) => { const s = V.STATUS[st] || [st, 'muted']; return V.chip(s[0], s[1], V.statusIcon(st)); };

  /** Кои записани методи удовлетворяват изискването на политиката (null = не се изисква). */
  V.PRESENCE_OK = { qr: ['qr'], geofence: ['geofence', 'qr'], geofence_or_qr: ['geofence', 'qr'], none: null };
  V.CONFIRM_OK = { otp: ['otp'], signature: ['signature'], link: ['link'], signature_or_link: ['signature', 'link'], none: null };
  const PRESENCE_GOT = { qr: 'QR код', geofence: 'геозона', skipped: 'пропусната проверка', none: 'няма запис' };
  const CONFIRM_GOT = { otp: 'еднократен код (SMS)', signature: 'подпис на екрана', link: 'линк за потвърждение' };

  /** Детерминистична и обяснима проверка на посещение по политиката. Нищо не се приема за „минало“ без данни:
      ev = { plannedDate, recordedDate, presence: { method, ok, dist, at, reason }, startedAt, finishedAt, confirm, photos, deviations, crew: { required, arrived } }.
      Връща { status, level, reasons: [{ key, ok, warn, t }], checks: { date, presence, dwell, confirm, photos, crew? }, dwell }.
      Симулация в прототипа: датата, местоположението и кодовете не идват от реален сървър или устройство. */
  V.verify = (site, est, ev, pol) => {
    const reasons = [];
    const checks = {};
    let level = 0; // 0 потвърдено, 1 с изключения, 2 за преглед
    const add = (key, state, t, lvl) => {
      reasons.push({ key, ok: state !== 'fail', warn: state === 'warn', t });
      checks[key] = { state, required: state !== 'not_required' };
      if (lvl) level = Math.max(level, lvl);
    };

    // 1. Правило за планираната дата: работата се записва в деня на посещението
    const planned = ev.plannedDate || null, recorded = ev.recordedDate || null;
    if (!planned || !recorded) add('date', 'fail', 'Липсва дата на записа — не може да се сравни с планираната дата', 2);
    else if (planned === recorded) add('date', 'ok', `Записано на ${D.fmt(recorded)} — съвпада с планираната дата`);
    else add('date', 'fail', `Записано на ${D.fmt(recorded)}, а посещението е планирано за ${D.fmt(planned)}`, 2);

    // 2. Присъствие: методът, който политиката изисква
    const p = ev.presence || {};
    const needP = V.PRESENCE_OK[pol.presence] === undefined ? V.PRESENCE_OK.geofence_or_qr : V.PRESENCE_OK[pol.presence];
    const needPLabel = lowerLabel(V.POLICY_LABELS.presence[pol.presence] || V.POLICY_LABELS.presence.geofence_or_qr);
    if (needP === null) add('presence', 'not_required', 'Проверка на присъствието не се изисква по политиката');
    else if (p.method === 'skipped') add('presence', 'fail', `Присъствието не е проверено: ${p.reason || 'без причина'}`, 2);
    else if (!p.method || p.method === 'none') add('presence', 'fail', `Липсва запис за присъствие (политиката изисква: ${needPLabel})`, 2);
    else if (!needP.includes(p.method)) add('presence', 'fail', `Политиката изисква ${needPLabel}, а е записано само: ${PRESENCE_GOT[p.method] || p.method}`, 2);
    else if (p.method === 'qr') {
      if (p.ok) add('presence', 'ok', `QR кодът на обекта съвпада (${site.code})${p.at != null ? `, сканиран в ${T.fs(p.at)}` : ''}`);
      else add('presence', 'fail', 'Сканираният QR код не е на този обект', 2);
    } else if (p.ok !== false && p.dist != null && p.dist <= pol.radius) add('presence', 'ok', `Местоположение при пристигане: ${p.dist} м от обекта (геозона ${pol.radius} м)`);
    else add('presence', 'fail', p.dist != null ? `Пристигане извън геозоната: ${p.dist} м от обекта (геозона ${pol.radius} м)` : 'Местоположението при пристигане не е записано', 2);

    // 3. Престой
    const hasTimes = ev.startedAt != null && ev.finishedAt != null;
    const dwell = hasTimes ? Math.round((ev.finishedAt - ev.startedAt) / 60) : 0;
    const minDwell = Math.round((est * pol.minDwell) / 100);
    if (!hasTimes) add('dwell', 'fail', 'Липсва начало или край на работата', 2);
    else if (dwell >= minDwell) add('dwell', 'ok', `Престой ${dwell} мин (минимум ${minDwell} мин = ${pol.minDwell} % от планираните ${est} мин)`);
    else add('dwell', 'fail', `Кратък престой: ${dwell} от ${est} мин`, 1);

    // 4. Потвърждение от клиента: изисканият метод
    const c = ev.confirm;
    const needC = V.CONFIRM_OK[pol.confirm] === undefined ? V.CONFIRM_OK.signature_or_link : V.CONFIRM_OK[pol.confirm];
    const needCLabel = lowerLabel(V.POLICY_LABELS.confirm[pol.confirm] || V.POLICY_LABELS.confirm.signature_or_link);
    if (needC === null) add('confirm', 'not_required', 'Потвърждение от клиента не се изисква по политиката');
    else if (!c || !c.method) add('confirm', 'fail', `Липсва потвърждение от клиента (политиката изисква: ${needCLabel})`, 2);
    else if (!needC.includes(c.method)) add('confirm', 'fail', `Политиката изисква ${needCLabel}, а е получено: ${CONFIRM_GOT[c.method] || c.method}${c.name ? ` от ${c.name}` : ''}`, 1);
    else if (c.method === 'otp') add('confirm', 'ok', `Потвърдено от ${c.name} (${String(c.role || '').toLowerCase()}) с еднократен код по SMS в ${T.fs(c.at)}`);
    else if (c.method === 'signature') add('confirm', 'ok', `Подпис на екрана: ${c.name} (${String(c.role || '').toLowerCase()}) в ${T.fs(c.at)}`);
    else if (c.pending) add('confirm', 'warn', `Изпратен линк за потвърждение до ${c.name} — очаква отговор (автоматично напомняне след 24 ч)`);
    else add('confirm', 'ok', `Потвърдено по линк от ${c.name}`);

    // 5. Снимки
    const photos = ev.photos || 0;
    const problem = (ev.deviations && ev.deviations.length > 0) || p.method === 'skipped';
    if (pol.photos === 'always' && !photos) add('photos', 'fail', 'Липсва снимка (политиката изисква снимка при всяко посещение)', 1);
    else if (pol.photos === 'exception' && problem && !photos) add('photos', 'fail', 'Липсва снимка (политиката изисква снимка при проблем или отклонение)', 1);
    else if (photos) add('photos', 'ok', `Снимки: ${photos} (с час и местоположение)`);
    else checks.photos = { state: 'not_required', required: false };

    // 6. Съвместно посещение: всеки от екипа отчита пристигането си (ev.crew = { required, arrived })
    if (ev.crew && ev.crew.required > 1) {
      if (ev.crew.arrived >= ev.crew.required) add('crew', 'ok', `Пристигане е отчетено от всички ${ev.crew.required} служители`);
      else add('crew', 'fail', `Съвместно посещение: пристигане е отчетено от ${ev.crew.arrived} от ${ev.crew.required} служители`, 1);
    }

    if (ev.deviations && ev.deviations.length) { reasons.push({ key: 'deviations', ok: false, warn: false, t: `Отклонения: ${ev.deviations.join('; ')}` }); level = Math.max(level, 1); }
    return { status: level === 0 ? 'verified' : level === 1 ? 'verified_exc' : 'review', level, reasons, checks, dwell };
  };

  // ---------------------------------------------------------------- Дневен график, отсъствия, натовареност
  V.WORKDAY_MIN = 480;
  V.assigneesOf = (v) => (V.S.assign[v.id] ? V.S.assign[v.id].to : v.assignees);
  V.absenceOf = (emp, date) => V.S.absences.find((a) => a.emp === emp && a.from <= date && date <= a.to) || null;
  V.dayVisits = (date) => DATA().sched.filter((v) => v.date === date);
  V.cancelOf = (v) => (v && V.S.cancelled && V.S.cancelled[v.id]) || null;
  /** Денят на служителя: отказаните посещения не са в него (остават на страницата на обекта и на посещението). */
  V.empDay = (emp, date) => V.dayVisits(date).filter((v) => !V.cancelOf(v) && V.assigneesOf(v).includes(emp)).sort((a, b) => a.start - b.start);
  V.travelOf = (emp) => (V.emp(emp).mode === 'van' ? 20 : 12);
  V.loadOf = (emp, date, visits) => {
    const list = visits || V.empDay(emp, date);
    const onsite = list.reduce((s, v) => s + v.dur, 0);
    const travel = list.length * V.travelOf(emp);
    return { onsite, travel, ratio: (onsite + travel) / V.WORKDAY_MIN, count: list.length };
  };
  V.overlaps = (list) => {
    const out = [];
    const s = list.slice().sort((a, b) => a.start - b.start);
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      if (s[j].start < s[i].start + s[i].dur) out.push([s[i], s[j]]);
    }
    return out;
  };

  /** Посещения, засегнати от регистрирани отсъствия (и все още неразпределени). */
  V.impacted = () => {
    const out = [];
    V.S.absences.forEach((a) => {
      DATA().sched.forEach((v) => {
        if (v.date < a.from || v.date > a.to || V.cancelOf(v)) return;
        if (V.assigneesOf(v).includes(a.emp)) out.push({ v, absence: a });
      });
    });
    return out.sort((x, y) => (x.v.date === y.v.date ? x.v.start - y.v.start : x.v.date < y.v.date ? -1 : 1));
  };

  // ---------------------------------------------------------------- Изпълнение в мобилното приложение
  V.fv = (id) => V.S.field.visits[id] || null;
  /** Отчетеното пристигане на един служител за посещение (при съвместно посещение всеки отчита своето). f = V.fv(id). */
  V.arrivalOf = (f, emp) => (f && f.arrivals && f.arrivals[emp]) || null;
  /** Проблем, съобщен от приложението („Проблем на обекта“) за посещение от дневния график; null, ако няма. */
  V.fieldProblem = (v) => { const f = v && v.kind === 'sched' ? V.fv(v.id) : null; return f && f.notDone ? f : null; };
  /** Съобщеният проблем още чака офиса да го види (стои в „Проверка › За преглед“). */
  V.problemOpen = (v) => { const f = V.fieldProblem(v); return !!f && !f.handled; };
  V.schedStatus = (v) => {
    if (v.done) return v.done.status;
    if (V.cancelOf(v)) return 'cancelled';
    const f = V.fv(v.id);
    if (!f) return 'planned';
    if (f.notDone) return 'not_done';
    if (f.finishedAt) return f.verification.status;
    if (f.startedAt) return 'in_progress';
    return 'planned';
  };

  // ---------------------------------------------------------------- Договори
  V.contractStatus = (c) => {
    const st = V.S.contracts[c.id] || {};
    const today = D.today();
    if (st.decision === 'renewed') return { code: 'renewed', label: `Подновен до ${D.fmt(st.newEnd)}`, kind: 'ok', end: st.newEnd };
    if (st.decision === 'stop') {
      const past = st.stopFrom <= D.add(today, 1);
      return { code: 'stop', label: past ? `Спрян от ${D.fmt(st.stopFrom)}` : `Спиране от ${D.fmt(st.stopFrom)}`, kind: 'dark', stopFrom: st.stopFrom };
    }
    if (!c.end) return { code: 'active', label: 'Активен · безсрочен', kind: 'ok' };
    if (c.term === 'evergreen') {
      if (c.lastRenewal && D.diff(c.lastRenewal, today) <= 45) return { code: 'auto', label: `Подновен автоматично на ${D.fmt(c.lastRenewal)}`, kind: 'info' };
      return { code: 'active', label: 'Активен · автоматично подновяване', kind: 'ok' };
    }
    const days = D.diff(today, c.end);
    if (days < 0) {
      const day = -days;
      const total = c.grace || 30;
      const graceEnd = D.add(c.end, total);
      // След гратисния период: ескалация. Посещенията не спират сами, но са маркирани.
      if (day > total) return { code: 'grace_expired', label: `Гратисният период изтече на ${D.fmt(graceEnd)} (преди ${V.pl(day - total, 'ден', 'дни')})`, kind: 'danger', graceEnd, day, daysOver: day - total, expired: true, escalated: true, needsDecision: true };
      return { code: 'grace', label: `Изтекъл – гратисен период (ден ${day} от ${total})`, kind: 'warn', graceEnd, day, daysLeft: total - day, expired: true, escalated: false, needsDecision: true };
    }
    if (days <= 60) {
      const amend = st.decision === 'amend';
      return { code: 'expiring', label: amend ? `Изтича след ${days} дни · анекс в подготовка` : `Изтича след ${days} дни`, kind: days <= 30 ? 'danger' : 'warn', days, needsDecision: true, amend };
    }
    return { code: 'active', label: 'Активен', kind: 'ok' };
  };
  V.contractEnd = (c) => { const st = V.S.contracts[c.id] || {}; return st.decision === 'renewed' ? st.newEnd : c.end; };
  V.contractSites = (c) => DATA().sites.filter((s) => s.contractId === c.id);

  const monthlyCache = {};
  /** Месечна стойност по плановете (по данни за ноември 2026, без ДДС). */
  V.contractMonthly = (c) => {
    if (monthlyCache[c.id] != null) return monthlyCache[c.id];
    let sum = 0;
    DATA().visits.forEach((v) => { if (v.date.startsWith('2026-11') && V.site(v.code).contractId === c.id) sum += V.visitLines(v).net; });
    monthlyCache[c.id] = V.round2(sum);
    return monthlyCache[c.id];
  };
  V.contractMonthlyVisits = (c) => DATA().visits.filter((v) => v.date.startsWith('2026-11') && V.site(v.code).contractId === c.id).length;

  /** Ефект от спиране на договор от дадена дата (до края на 60-дневния хоризонт на генериране). */
  V.contractImpact = (c, stopFrom) => {
    const horizonEnd = D.add(D.today(), 60);
    const sites = V.contractSites(c);
    const regions = {};
    const emps = new Set();
    let visits = 0;
    sites.forEach((s) => {
      const occ = V.expandPlan(V.planOf(s), stopFrom, horizonEnd);
      visits += occ.length;
      if (occ.length) { emps.add(V.planOf(s).assignee); if (s.spec.second) emps.add(s.spec.second); }
      const r = (regions[s.regionId] = regions[s.regionId] || { sites: 0, visits: 0 });
      r.sites++; r.visits += occ.length;
    });
    return { sites: sites.length, visits, monthly: V.contractMonthly(c), emps: emps.size, regions, horizonEnd };
  };

  // ---------------------------------------------------------------- Суми по посещение
  V.visitLines = (v) => {
    const site = V.site(v.code);
    const plId = V.priceListOf(site);
    const lines = V.svcLines(site, v.variant, plId);
    (v.extra || []).forEach((id) => {
      const s = DATA().services[id];
      const manual = V.S.billing && V.S.billing.decisions[v.id] === 'include' ? 12 : null;
      lines.push({ id, name: s.name, unit: s.unit, qty: 1, unitPrice: manual, amount: manual });
    });
    const missing = lines.some((l) => l.unitPrice == null);
    const net = V.round2(lines.reduce((s, l) => s + (l.amount || 0), 0));
    return { lines, net, missing };
  };

  // ---------------------------------------------------------------- Протоколи (общ модел за офис, портал и документ)
  V.protocolOf = (v) => {
    if (!v || v.kind === 'plan') return null;
    const site = V.site(v.code);
    if (v.kind === 'sched') {
      const f = V.fv(v.id);
      const team = V.assigneesOf(v);
      if (f && f.notDone) return { id: v.id, no: f.protocolNo || '—', date: v.date, site, variant: v.variant, team, start: f.at, end: f.at + 300, est: v.dur, dwell: 0, presence: f.presence || { method: 'geofence', ok: true, dist: 35, at: f.at }, confirm: null, photos: 1, status: 'not_done', reasons: [{ ok: false, t: `Неизпълнено: ${f.problem}` }], notDone: true, live: true, problem: f.problem, reportedBy: f.by || null };
      if (!f || !f.finishedAt) return null;
      return {
        arrivals: team.map((e) => ({ emp: e, a: V.arrivalOf(f, e) })),
        id: v.id, no: f.protocolNo, date: v.date, site, variant: v.variant, team,
        start: f.startedAt, end: f.finishedAt, est: v.dur, dwell: f.verification.dwell,
        presence: f.presence, confirm: f.confirm, photos: f.photos || 0, status: f.verification.status,
        reasons: f.verification.reasons, live: true, deviations: f.deviations || [],
      };
    }
    if (v.status === 'not_done') return { id: v.id, no: v.protocol, date: v.date, site, variant: v.variant, team: v.assignees, start: v.actual.start * 60, end: v.actual.start * 60 + 300, est: v.dur, dwell: 0, presence: v.presence, confirm: null, photos: 1, status: 'not_done', reasons: v.reasons.map((t) => ({ ok: false, t })), notDone: true };
    return {
      id: v.id, no: v.protocol, date: v.date, site, variant: v.variant, team: v.assignees,
      start: v.actual.start * 60, end: v.actual.end * 60, est: v.dur, dwell: v.dwell,
      presence: v.presence, confirm: v.confirm, photos: v.photos || 0, status: v.status,
      reasons: v.reasons.length ? v.reasons.map((t) => ({ ok: false, t })) : [],
    };
  };
  /** Статус без оспорвания и решения (както е записан при изпълнението). */
  V.baseStatus = (v) => (v.kind === 'plan' ? v.status || 'planned' : v.kind === 'sched' ? V.schedStatus(v) : v.status);
  V.effStatus = (v) => {
    const d = V.S.disputes[v.id];
    if (d && d.status === 'open') return 'disputed';
    const st = V.baseStatus(v);
    if (st === 'review') {
      if (V.S.billing.approvedReview[v.id]) return 'verified_exc';
      if (V.S.billing.decisions[v.id] === 'exclude') return 'rejected';
    }
    return st;
  };

  /** Независимите сигнали за едно посещение (за страницата на посещението): всеки е „налично“, „липсва“ или „не се изисква“.
      Връща null, ако няма изпълнение. Елемент: { key, label, state: 'present'|'missing'|'not_required', ok, detail }. */
  V.evidenceOf = (v) => {
    const p = V.protocolOf(v);
    if (!p) return null;
    const pol = V.policyFor(p.site).eff;
    const out = [];
    const pr = p.presence || {};
    if (pol.presence === 'none') out.push({ key: 'presence', label: 'Присъствие', state: 'not_required', ok: true, detail: 'Не се изисква по политиката' });
    else if (!pr.method || pr.method === 'none' || pr.method === 'skipped') out.push({ key: 'presence', label: 'Присъствие', state: 'missing', ok: false, detail: pr.method === 'skipped' ? `Проверката е пропусната: ${pr.reason || 'без причина'}` : 'Няма запис за присъствие' });
    else if (p.live && p.notDone) out.push({ key: 'presence', label: 'Присъствие', state: 'present', ok: true, detail: `Местоположение при съобщаване на проблема: ${pr.dist != null ? pr.dist + ' м от обекта' : 'записано'}` }); // работата не е започвала — методът за пристигане не се изисква
    else {
      const allowed = (V.PRESENCE_OK[pol.presence] || V.PRESENCE_OK.geofence_or_qr).includes(pr.method);
      const inside = pr.method === 'qr' ? pr.ok !== false : pr.ok !== false && (pr.dist == null || pr.dist <= pol.radius);
      out.push({ key: 'presence', label: 'Присъствие', state: 'present', ok: allowed && inside, detail: (pr.method === 'qr' ? 'QR код на обекта' : `Геозона: ${pr.dist} м от обекта (допустимо до ${pol.radius} м)`) + (allowed ? '' : ` — политиката изисква ${lowerLabel(V.POLICY_LABELS.presence[pol.presence])}`) + (inside ? '' : ' — извън допустимото') });
    }
    const minDwell = Math.round((p.est * pol.minDwell) / 100);
    if (p.notDone) out.push({ key: 'dwell', label: 'Престой', state: 'missing', ok: false, detail: 'Посещението не е изпълнено' });
    else out.push({ key: 'dwell', label: 'Престой', state: 'present', ok: p.dwell >= minDwell, detail: `${p.dwell} мин от планираните ${p.est} мин (минимум ${minDwell} мин)` });
    const c = p.confirm;
    if (pol.confirm === 'none') out.push({ key: 'confirm', label: 'Потвърждение от клиента', state: 'not_required', ok: true, detail: 'Не се изисква по политиката' });
    else if (!c) out.push({ key: 'confirm', label: 'Потвърждение от клиента', state: 'missing', ok: false, detail: `Политиката изисква: ${lowerLabel(V.POLICY_LABELS.confirm[pol.confirm])}` });
    else {
      const allowed = (V.CONFIRM_OK[pol.confirm] || V.CONFIRM_OK.signature_or_link).includes(c.method);
      out.push({ key: 'confirm', label: 'Потвърждение от клиента', state: 'present', ok: allowed && !c.pending, detail: `${CONFIRM_GOT[c.method] || c.method} · ${c.name}${c.role ? ` (${String(c.role).toLowerCase()})` : ''}${c.pending ? ' — очаква отговор' : ''}${c.late ? ' — получено със закъснение' : ''}${allowed ? '' : ` — политиката изисква ${lowerLabel(V.POLICY_LABELS.confirm[pol.confirm])}`}` });
    }
    if (p.arrivals && p.arrivals.length > 1) {
      const got = p.arrivals.filter((x) => x.a).length;
      out.push({ key: 'crew', label: 'Пристигане на екипа', state: got ? 'present' : 'missing', ok: got === p.arrivals.length, detail: p.arrivals.map((x) => `${V.emp(x.emp).short}: ${x.a ? T.fs(x.a.at) : 'няма отчетено пристигане'}`).join(' · ') });
    }
    const needPhoto = pol.photos === 'always' || p.notDone;
    if (p.photos > 0) out.push({ key: 'photos', label: 'Снимки', state: 'present', ok: true, detail: `${p.photos} бр. (с час и местоположение)` });
    else if (needPhoto) out.push({ key: 'photos', label: 'Снимки', state: 'missing', ok: false, detail: 'Политиката изисква снимка' });
    else out.push({ key: 'photos', label: 'Снимки', state: 'not_required', ok: true, detail: V.POLICY_LABELS.photos[pol.photos] || 'Не се изискват' });
    return out;
  };

  // ---------------------------------------------------------------- Оплаквания и оспорвания
  V.DISPUTE_DAYS = 7;
  V.DISPUTE_STATUS = {
    open: ['Отворено', 'violet'],
    rejected: ['Отхвърлено — фактурира се', 'muted'],
    partial: ['Прието частично', 'warn'],
    accepted: ['Прието — не се фактурира', 'ok'],
  };
  V.DISPUTE_DECISIONS = { rejected: 'Отхвърля се', partial: 'Приема се частично', accepted: 'Приема се — не се фактурира', need_info: 'Нужна е още информация' };
  V.DISPUTE_REASONS = ['Работата не е извършена', 'Некачествено изпълнение', 'Извършено в друг ден или час', 'Друго'];
  V.DISPUTE_SOURCE = { office: 'Записано от офиса по обаждане на клиента', portal: 'Подадено от клиента през портала (етап 2)' };
  V.disputeUntil = (v) => D.add(v.date, V.DISPUTE_DAYS);
  /** Оспорване/оплакване за посещение: текущо (от състоянието) или минало (от базовите данни, past: true). */
  V.disputeOf = (id) => {
    if (V.S.disputes[id]) return V.S.disputes[id];
    const past = DATA().pastDisputes.find((p) => p.visitId === id);
    return past ? Object.assign({ past: true, source: 'portal' }, past) : null;
  };
  /** Клиентът може да оспори през портала (етап 2): само потвърдено посещение, в срок и без друго оспорване. */
  V.canDispute = (v) => {
    const st = V.effStatus(v);
    if (!['verified', 'verified_exc'].includes(st)) return false;
    if (V.disputeOf(v.id)) return false;
    return D.today() <= V.disputeUntil(v);
  };
  /** Офисът може да запише оплакване за всяко изпълнено посещение с протокол, за което няма друго оплакване. → { ok, reasons, late } */
  V.canRecordComplaint = (v) => {
    const reasons = [];
    if (!v || v.kind === 'plan') return { ok: false, reasons: ['Посещението още не е изпълнено'], late: false };
    const st = V.effStatus(v);
    if (V.disputeOf(v.id)) reasons.push('За това посещение вече има записано оплакване');
    else if (!['verified', 'verified_exc', 'review'].includes(st)) reasons.push(st === 'planned' || st === 'in_progress' ? 'Посещението още не е приключено' : 'Посещението не е изпълнено или е отхвърлено — няма какво да се оспорва');
    return { ok: !reasons.length, reasons, late: D.today() > V.disputeUntil(v) };
  };
  const nextDisputeNo = () => { const no = 'ОСП-' + String(42 + V.S.seq.dispute).padStart(4, '0'); V.S.seq.dispute++; return no; };
  V.nextDisputeNo = nextDisputeNo;
  /** Записва оплакване от офиса (променя V.S; извиква се във V.commit). o = { reason, comment, caller }. → { ok, reasons, no, dispute } */
  V.recordComplaint = (visitId, o = {}) => {
    const v = V.visit(visitId);
    const can = V.canRecordComplaint(v);
    const reasons = can.reasons.slice();
    if (!o.reason) reasons.push('Изберете причина');
    if (reasons.length) return { ok: false, reasons };
    const no = nextDisputeNo();
    const dueIso = V.workday(V.workday(D.today(), 1), 1);
    const at = V.nowStamp();
    const d = {
      no, source: 'office', status: 'open', reason: o.reason, comment: String(o.comment || '').trim(), caller: String(o.caller || '').trim(),
      by: who(), note: V.DISPUTE_SOURCE.office, at, due: D.fmt(dueIso), dueIso, photo: false, late: can.late,
      log: [{ at, who: who(), type: 'dispute', what: `Оплакване ${no} е записано от офиса по обаждане на клиента: ${o.reason.toLowerCase()}` }],
    };
    V.S.disputes[visitId] = d;
    V.audit(`Оплакване ${no} за ${v.code} от ${D.fmt(v.date)} (записано от офиса): ${o.reason}`, 'dispute:' + visitId, who());
    return { ok: true, reasons: [], no, dispute: d };
  };
  /** Решение по оплакване (променя V.S). o = { kind: 'rejected'|'partial'|'accepted'|'need_info', reason, percent, dueIso }.
      rejected → фактурира се изцяло; partial → фактурира се percent % от количествата; accepted → не се фактурира;
      need_info → остава отворено с нов срок. → { ok, reasons, dispute } */
  V.decideDispute = (visitId, o = {}) => {
    const d = V.S.disputes[visitId];
    const v = V.visit(visitId);
    const reasons = [];
    if (!d) reasons.push('Няма записано оплакване за това посещение');
    else if (d.status !== 'open') reasons.push('По оплакването вече има решение');
    if (!V.DISPUTE_DECISIONS[o.kind]) reasons.push('Изберете решение');
    const reason = String(o.reason || '').trim();
    if (reason.length < 3) reasons.push('Въведете причина за решението');
    let percent = null;
    if (o.kind === 'partial') { percent = Math.round(+o.percent || 50); if (!(percent >= 1 && percent <= 99)) reasons.push('Частта за фактуриране трябва да е между 1 и 99 %'); }
    if (reasons.length) return { ok: false, reasons };
    const at = V.nowStamp();
    d.log = d.log || [];
    if (o.kind === 'need_info') {
      const dueIso = o.dueIso && o.dueIso >= D.today() ? o.dueIso : V.workday(V.workday(D.today(), 1), 1);
      d.needInfo = { note: reason, at, who: who(), dueIso };
      d.due = D.fmt(dueIso); d.dueIso = dueIso;
      d.log.push({ at, who: who(), type: 'dispute', what: `Оплакване ${d.no}: нужна е още информация до ${D.fmt(dueIso)} — ${reason}` });
      V.audit(`Оплакване ${d.no}: нужна е още информация (срок ${D.fmt(dueIso)})`, 'dispute:' + visitId, who());
      return { ok: true, reasons: [], dispute: d };
    }
    d.status = o.kind;
    d.decision = { kind: o.kind, reason, percent, at, who: who() };
    d.resolvedAt = at;
    d.resolution = o.kind === 'rejected' ? `Оплакването е отхвърлено: ${reason}. Посещението се фактурира изцяло.`
      : o.kind === 'partial' ? `Оплакването е прието частично: ${reason}. Фактурират се ${percent} % от количествата.`
      : `Оплакването е прието: ${reason}. Посещението не се фактурира.`;
    delete d.needInfo;
    d.log.push({ at, who: who(), type: 'dispute', what: `Решение по ${d.no}: ${V.DISPUTE_DECISIONS[o.kind].toLowerCase()}${percent ? ` (${percent} %)` : ''} — ${reason}` });
    V.audit(`Решение по оплакване ${d.no} за ${v.code} от ${D.fmt(v.date)}: ${V.DISPUTE_DECISIONS[o.kind].toLowerCase()}${percent ? ` (${percent} %)` : ''}`, 'dispute:' + visitId, who());
    return { ok: true, reasons: [], dispute: d };
  };
  /** Отворените оплаквания: [{ id, d, v }] */
  V.openDisputes = () => Object.keys(V.S.disputes).filter((id) => V.S.disputes[id].status === 'open').map((id) => ({ id, d: V.S.disputes[id], v: V.visit(id) })).filter((x) => x.v);

  /** Всички посещения с протокол за даден клиент (история + днешните, приключени в приложението). */
  V.clientVisits = (clientId) => {
    const hist = DATA().visits.filter((v) => V.site(v.code).clientId === clientId);
    const today = DATA().sched.filter((v) => V.site(v.code).clientId === clientId && V.fv(v.id) && V.fv(v.id).finishedAt);
    return hist.concat(today).sort((a, b) => (a.date === b.date ? (b.actual ? b.actual.start : 0) - (a.actual ? a.actual.start : 0) : a.date < b.date ? 1 : -1));
  };

  // ---------------------------------------------------------------- Преглед на посещения („За преглед“)
  V.needsReview = (v) => V.baseStatus(v) === 'review' && !V.S.billing.approvedReview[v.id] && V.S.billing.decisions[v.id] !== 'exclude';
  /** Посещенията, които чакат решение при преглед (от периода за фактуриране насам), най-новите първи. */
  /** Включва и посещенията, отчетени от приложението като неизпълнени, докато офисът не ги отбележи като видени (V.ackProblem). */
  V.reviewQueue = () => DATA().visits.filter((v) => v.date >= V.BILL_MONTH + '-01').concat(DATA().sched).filter((v) => V.needsReview(v) || V.problemOpen(v) || V.qtyOpen(v)).sort((a, b) => -byDate(a, b));
  const logVisit = (id, type, what, whoName) => { (V.S.visitLog[id] = V.S.visitLog[id] || []).push({ at: V.nowStamp(), who: whoName || who(), type, what }); };
  V.logVisit = logVisit;
  /** Офисът приема съобщен от приложението проблем (променя V.S). Посещението остава „Неизпълнено“ и не се фактурира;
      пренасрочването не е част от прототипа. → { ok, reasons } */
  V.ackProblem = (visitId, note) => {
    const v = V.visit(visitId);
    const f = V.fieldProblem(v);
    if (!f) return { ok: false, reasons: ['За това посещение няма съобщен проблем'] };
    if (f.handled) return { ok: false, reasons: ['Проблемът вече е отбелязан като видян'] };
    const n = String(note || '').trim();
    f.handled = { at: V.nowStamp(), who: who(), note: n };
    logVisit(visitId, 'review', `Неизпълненото посещение е видяно от офиса — не се фактурира${n ? `: ${n}` : ''}`);
    V.audit(`Посещение ${v.code} от ${D.fmt(v.date)}: неизпълнено (${f.problem}) — видяно от офиса`, 'field:' + visitId, who());
    return { ok: true, reasons: [] };
  };
  /** Решение при преглед (променя V.S). o = { kind: 'approve'|'reject', reason }. → { ok, reasons } */
  V.reviewDecide = (visitId, o = {}) => {
    const v = V.visit(visitId);
    if (!v || !V.needsReview(v)) return { ok: false, reasons: ['Посещението не чака преглед'] };
    if (o.kind !== 'approve' && o.kind !== 'reject') return { ok: false, reasons: ['Изберете решение'] };
    const reason = String(o.reason || '').trim();
    const meta = { at: V.nowStamp(), who: who(), reason };
    if (o.kind === 'approve') V.S.billing.approvedReview[visitId] = meta;
    else { V.S.billing.decisions[visitId] = 'exclude'; V.S.billing.decisionMeta[visitId] = meta; }
    const what = o.kind === 'approve' ? `Одобрено след преглед — фактурира се${reason ? `: ${reason}` : ''}` : `Отхвърлено при преглед — не се фактурира${reason ? `: ${reason}` : ''}`;
    logVisit(visitId, 'review', what);
    V.audit(`Посещение ${v.code} от ${D.fmt(v.date)}: ${what.toLowerCase()}`, 'review:' + visitId, who());
    return { ok: true, reasons: [] };
  };
  /** Решение по изключение при фактуриране (липсваща цена и др.; променя V.S). d = 'include' | 'exclude'. → { ok, reasons } */
  V.billDecide = (visitId, d, reason) => {
    const v = V.visit(visitId);
    if (!v || (d !== 'include' && d !== 'exclude')) return { ok: false, reasons: ['Невалидно решение'] };
    V.S.billing.decisions[visitId] = d;
    V.S.billing.decisionMeta[visitId] = { at: V.nowStamp(), who: who(), reason: String(reason || '').trim() };
    const what = d === 'include' ? 'Решение при фактуриране: включва се в справката (зададена цена за допълнителната услуга)' : 'Решение при фактуриране: не се фактурира';
    logVisit(visitId, 'billing', what);
    V.audit(`Решение по изключение ${v.code} от ${D.fmt(v.date)}: ${d === 'include' ? 'фактурира се' : 'не се фактурира'}`, 'billing:' + V.site(v.code).entityId, who());
    return { ok: true, reasons: [] };
  };

  // ---------------------------------------------------------------- Фактуриране: месечна справка по фирма-получател
  V.BILL_MONTH = '2026-11';
  V.entityEik = (ent) => (V.S.billing.eikFixed[ent.id] || ent.eik);
  /** Намалява количествата в редовете до percent % (частично прието оплакване). */
  V.scaleLines = (amt, percent) => {
    const lines = amt.lines.map((l) => { const qty = V.round2((l.qty * percent) / 100); return Object.assign({}, l, { qty, fullQty: l.qty, amount: l.unitPrice == null ? null : V.round2(qty * l.unitPrice) }); });
    return { lines, net: V.round2(lines.reduce((s, l) => s + (l.amount || 0), 0)), missing: amt.missing, partial: { percent, fullNet: amt.net } };
  };
  const sameSnapshot = (snap, net, ids) => snap && snap.net === net && snap.ids.length === ids.length && snap.ids.every((x, i) => x === ids[i]);
  /** Справка за фирма: { ent, lines, exceptions, excluded, net, vat, total, eikOk, sites, ids, status, blocking, snapshot, changedFrom, changedWhy }.
      status: ready | exceptions | blocked | approved | exported | changed (съдържанието се различава от одобреното/експортираното
      или има ново блокиращо изключение → нужно е ново одобрение). Всички изключения са блокиращи. */
  V.billingFor = (entityId) => {
    const ent = V.entity(entityId);
    const B = V.S.billing;
    const lines = [], exceptions = [], excluded = [];
    DATA().visits.forEach((v) => {
      if (!v.date.startsWith(V.BILL_MONTH)) return;
      const site = V.site(v.code);
      if (site.entityId !== entityId) return;
      let amt = V.visitLines(v);
      const dec = B.decisions[v.id];
      const disp = V.S.disputes[v.id];
      let note = '';
      if (v.status === 'not_done') { excluded.push({ v, amt, type: 'not_done', why: 'Неизпълнено — обектът е затворен (не се фактурира)' }); return; }
      if (v.status === 'rejected') { excluded.push({ v, amt, type: 'rejected', why: 'Отхвърлено при преглед (не се фактурира)' }); return; }
      if (disp) {
        if (disp.status === 'open') {
          const head = disp.source === 'office' ? `Оплакване ${disp.no}, записано от офиса` : `Оспорено от клиента (${disp.no})`;
          exceptions.push({ v, amt, type: 'dispute', blocking: true, why: disp.needInfo ? `${head}: чака се информация до ${D.fmt(disp.needInfo.dueIso)}` : `${head}: ${disp.reason}` });
          return;
        }
        if (disp.status === 'accepted') { excluded.push({ v, amt, type: 'dispute', why: `Оплакване ${disp.no} е прието — посещението не се фактурира` }); return; }
        if (disp.status === 'partial') { amt = V.scaleLines(amt, disp.decision.percent); note = `Оплакване ${disp.no} е прието частично — фактурират се ${disp.decision.percent} % от количествата`; }
        else note = `Оплакване ${disp.no} е отхвърлено — фактурира се изцяло`;
      }
      if (v.status === 'review' && !B.approvedReview[v.id]) {
        if (dec === 'exclude') { excluded.push({ v, amt, type: 'review', why: 'Отхвърлено при преглед (не се фактурира)' }); return; }
        exceptions.push({ v, amt, type: 'review', blocking: true, why: `За преглед: ${v.reasons[0] || ''}` });
        return;
      }
      if (amt.missing) {
        if (dec === 'exclude') { excluded.push({ v, amt, type: 'price', why: 'Допълнителната услуга не се фактурира' }); return; }
        exceptions.push({ v, amt, type: 'price', blocking: true, why: 'Липсва цена за „Почистване на LED екран (по заявка)“' });
        return;
      }
      lines.push({ v, amt, note, partial: amt.partial || null });
    });
    lines.sort((a, b) => (a.v.code === b.v.code ? (a.v.date < b.v.date ? -1 : 1) : a.v.code < b.v.code ? -1 : 1));
    const net = V.round2(lines.reduce((s, l) => s + l.amt.net, 0));
    const vat = V.round2(net * 0.2);
    const eikOk = V.eikValid(V.entityEik(ent));
    const ids = lines.map((l) => l.v.id);
    const blocking = exceptions.length + (eikOk ? 0 : 1);
    const snapE = B.exported[entityId] || null, snapA = B.approved[entityId] || null;
    const snapshot = snapE || snapA;
    let status = 'ready', changedFrom = null;
    const changedWhy = [];
    if (snapshot) {
      const from = snapE ? 'exported' : 'approved';
      if (!sameSnapshot(snapshot, net, ids)) {
        const before = new Set(snapshot.ids), now = new Set(ids);
        const added = ids.filter((x) => !before.has(x)).length, removed = snapshot.ids.filter((x) => !now.has(x)).length;
        if (added) changedWhy.push(`${V.pl(added, 'ново посещение', 'нови посещения')} в справката`);
        if (removed) changedWhy.push(`${V.pl(removed, 'посещение вече не е', 'посещения вече не са')} в справката`);
        if (snapshot.net !== net) changedWhy.push(`сумата без ДДС е ${V.money(net)} вместо ${V.money(snapshot.net)}`);
      }
      if (exceptions.length) changedWhy.push(`${V.pl(exceptions.length, 'нерешено изключение', 'нерешени изключения')}`);
      if (!eikOk) changedWhy.push('невалиден ЕИК');
      if (changedWhy.length) { status = 'changed'; changedFrom = from; } else status = from;
    } else if (!eikOk) status = 'blocked';
    else if (exceptions.length) status = 'exceptions';
    const sites = new Set(lines.map((l) => l.v.code));
    return { ent, lines, exceptions, excluded, net, vat, total: V.round2(net + vat), eikOk, status, sites: sites.size, ids, blocking, snapshot, changedFrom, changedWhy };
  };
  V.BILL_STATUS = {
    ready: ['Готово за одобрение', 'info'],
    exceptions: ['Има изключения', 'warn'],
    blocked: ['Блокирано: невалиден ЕИК', 'danger'],
    approved: ['Одобрено', 'ok'],
    exported: ['Експортирано', 'dark'],
    changed: ['Променена след одобрение', 'danger'],
  };
  /** Етикет на статуса: [текст, вид]. За променена след експорт справка — „Експортът е остарял“. */
  V.billStatus = (b) => (b.status === 'changed' && b.changedFrom === 'exported' ? ['Експортът е остарял', 'danger'] : V.BILL_STATUS[b.status]);
  // Like visit statuses, a statement status is drawn with an icon as well as a colour (ADR-006).
  V.BILL_ICON = { ready: 'check', exceptions: 'alert', blocked: 'xCircle', approved: 'checkCircle', exported: 'download', changed: 'refresh' };
  V.billChip = (b) => { const st = V.billStatus(b); return V.chip(st[0], st[1], V.BILL_ICON[b.status] || 'help'); };
  /** Може ли справката да бъде одобрена. → { ok, reasons, status } */
  V.canApprove = (entityId) => {
    const b = V.billingFor(entityId);
    const reasons = [];
    if (!b.eikOk) reasons.push(`Невалиден ЕИК (${V.entityEik(b.ent)}) — коригирайте данните на фирмата`);
    if (b.exceptions.length) reasons.push(`${V.pl(b.exceptions.length, 'нерешено изключение', 'нерешени изключения')} — решете ${b.exceptions.length === 1 ? 'го' : 'ги'} преди одобрение`);
    if (b.status === 'approved') reasons.push('Справката вече е одобрена');
    if (b.status === 'exported') reasons.push('Справката вече е експортирана');
    return { ok: !reasons.length, reasons, status: b.status };
  };
  /** Одобрява една справка и записва снимка на съдържанието (променя V.S). → { ok, reasons } */
  V.approveStatement = (entityId, opts = {}) => {
    const can = V.canApprove(entityId);
    if (!can.ok) return { ok: false, reasons: can.reasons };
    const b = V.billingFor(entityId);
    V.S.billing.approved[entityId] = { at: V.nowStamp(), by: who(), net: b.net, ids: b.ids.slice() };
    delete V.S.billing.exported[entityId]; // остарелият експорт вече не важи; нужен е нов
    if (!opts.quiet) V.audit(`Справка за ноември 2026 е одобрена (${V.pl(b.ids.length, 'посещение', 'посещения')}, ${V.money(b.net)} без ДДС)`, 'billing:' + entityId, who());
    return { ok: true, reasons: [] };
  };
  /** „Одобри готовите“: одобрява само справките без блокиращи изключения (по желание — само за един клиент/група).
      → { approved: [entityId], skipped: [{ entityId, reasons }] } */
  V.approveReady = (clientId) => {
    const approved = [], skipped = [];
    DATA().entities.filter((e) => !clientId || e.clientId === clientId).forEach((e) => {
      const st = V.billingFor(e.id).status;
      if (st === 'approved' || st === 'exported') return;
      const r = V.approveStatement(e.id, { quiet: true });
      if (r.ok) approved.push(e.id); else skipped.push({ entityId: e.id, reasons: r.reasons });
    });
    if (approved.length) V.audit(`Одобрени ${V.pl(approved.length, 'справка', 'справки')} за ноември 2026${skipped.length ? ` · ${skipped.length} пропуснати (изключения или невалидни данни)` : ''}`, 'billing', who());
    return { approved, skipped };
  };
  /** Фирмите, чиито справки могат да се експортират (одобрени, със същото съдържание). */
  V.exportable = (clientId) => DATA().entities.filter((e) => (!clientId || e.clientId === clientId) && V.billingFor(e.id).status === 'approved').map((e) => e.id);
  V.canExport = (entityId) => {
    const st = V.billingFor(entityId).status;
    const reasons = st === 'approved' ? [] : [st === 'exported' ? 'Справката вече е експортирана' : st === 'changed' ? 'Справката е променена след одобрението — нужно е ново одобрение' : 'Справката не е одобрена'];
    return { ok: !reasons.length, reasons, status: st };
  };
  /** Маркира справки като експортирани и записва снимка (променя V.S). → { exported: [entityId], skipped: [{ entityId, reasons }] } */
  V.exportStatements = (entityIds, fmt) => {
    const exported = [], skipped = [];
    entityIds.forEach((id) => {
      const can = V.canExport(id);
      if (!can.ok) { skipped.push({ entityId: id, reasons: can.reasons }); return; }
      const b = V.billingFor(id);
      V.S.billing.exported[id] = { at: V.nowStamp(), by: who(), net: b.net, ids: b.ids.slice(), fmt: fmt || 'csv' };
      exported.push(id);
    });
    if (exported.length) V.audit(`Експорт за счетоводството (${String(fmt || 'csv').toUpperCase()}): ${V.pl(exported.length, 'справка', 'справки')}`, 'billing', who());
    return { exported, skipped };
  };
  /** Къде е едно посещение във фактурирането. → { entityId, state: 'line'|'exception'|'excluded'|'not_billed_yet', why, amount, type, statementStatus, href } */
  V.billingOfVisit = (id) => {
    const v = V.visit(id);
    if (!v) return null;
    const entityId = V.site(v.code).entityId;
    const href = '#/office/billing/' + entityId;
    if (v.kind !== 'hist' || !v.date.startsWith(V.BILL_MONTH)) {
      const why = v.kind === 'plan' || ['planned', 'in_progress'].includes(V.baseStatus(v)) ? 'Посещението още не е изпълнено' : `Периодът ${D.monthTitle(D.y(v.date), D.m(v.date))} още не е приключен — справката се съставя на 1-во число`;
      return { entityId, state: 'not_billed_yet', why, amount: null, type: null, statementStatus: null, href: null };
    }
    const b = V.billingFor(entityId);
    const line = b.lines.find((l) => l.v.id === id);
    if (line) return { entityId, state: 'line', why: line.note || 'Ред в справката за ноември 2026', amount: line.amt.net, type: line.partial ? 'partial' : null, statementStatus: b.status, href };
    const exc = b.exceptions.find((x) => x.v.id === id);
    if (exc) return { entityId, state: 'exception', why: exc.why, amount: exc.amt.net, type: exc.type, statementStatus: b.status, href };
    const out = b.excluded.find((x) => x.v.id === id);
    return { entityId, state: 'excluded', why: out ? out.why : 'Не се фактурира', amount: 0, type: out ? out.type : null, statementStatus: b.status, href };
  };

  // ---------------------------------------------------------------- Картотека: клиенти, фирми, обекти, посещения
  V.clientEntities = (clientId) => DATA().entities.filter((e) => e.clientId === clientId);
  V.clientSites = (clientId) => DATA().sites.filter((s) => s.clientId === clientId);
  V.entitySites = (entityId) => DATA().sites.filter((s) => s.entityId === entityId);
  V.clientContract = (clientId) => DATA().contracts.find((c) => c.clientId === clientId) || null;
  /** Обектите на клиент, групирани по регион: [{ region, sites }] */
  V.clientSitesByRegion = (clientId) => DATA().regions.map((region) => ({ region, sites: V.clientSites(clientId).filter((s) => s.regionId === region.id) })).filter((g) => g.sites.length);

  /** Как договорът засяга посещение на дадена дата: null | 'after_end' (условно) | 'grace' | 'grace_expired' | 'stopped'. */
  V.contractFlagOn = (site, date) => {
    const c = V.contract(site.contractId);
    const st = V.contractStatus(c);
    if (st.code === 'stop') return date >= st.stopFrom ? 'stopped' : null;
    if (st.code === 'grace' || st.code === 'grace_expired') return date > c.end ? st.code : null;
    if (st.code === 'expiring') return date > c.end ? 'after_end' : null;
    return null;
  };
  V.CONTRACT_FLAG = { after_end: 'Условно — след края на договора', grace: 'Договорът е изтекъл (гратисен период)', grace_expired: 'Договорът е изтекъл, гратисният период също', stopped: 'Анулирано — договорът е спрян' };
  const planItem = (site, occ) => {
    const plan = V.planOn(site, occ.date);
    const flag = V.contractFlagOn(site, occ.date);
    return {
      id: site.code + '_' + occ.date, kind: 'plan', code: site.code, date: occ.date, nominal: occ.nominal, variant: occ.variant,
      start: T.p(plan.window[0]), dur: V.wallMinutes(site, occ.variant, plan), assignees: [plan.assignee].concat(plan.second ? [plan.second] : []), crew: plan.crew || 1,
      status: flag === 'stopped' ? 'cancelled' : 'planned', flags: occ.flags || [], pinned: occ.pinned || null, holiday: occ.holiday || null, contractFlag: flag,
    };
  };
  /** Бъдещо посещение, което съществува само в плана (без запис в дневния график). */
  V.planVisit = (id) => {
    const m = /^(S-\d+)_(\d{4}-\d\d-\d\d)$/.exec(id || '');
    if (!m || m[2] < D.today()) return undefined;
    const site = V.site(m[1]);
    if (!site) return undefined;
    const occ = V.siteOccurrences(site, m[2], m[2])[0];
    return occ ? planItem(site, occ) : undefined;
  };
  const recordItem = (v) => {
    const site = V.site(v.code);
    const st = V.effStatus(v);
    const occ = v.kind === 'sched' ? V.siteOccurrences(site, v.date, v.date)[0] : null;
    return {
      id: v.id, kind: v.kind, code: v.code, date: v.date, nominal: occ ? occ.nominal : v.date, variant: v.variant, start: v.start, dur: v.dur,
      assignees: V.assigneesOf(v), crew: v.crew || v.assignees.length || 1, status: st, flags: occ ? occ.flags : [], pinned: occ ? occ.pinned || null : null, holiday: null,
      contractFlag: v.kind === 'sched' ? V.contractFlagOn(site, v.date) : null, protocol: v.protocol || (V.fv(v.id) && V.fv(v.id).protocolNo) || null,
      reassigned: !!V.S.assign[v.id], request: v.request || null,
    };
  };
  /** Посещенията на обект: минали (най-новите първи) и предстоящи за следващите days дни (по записания план, със закрепените).
      → { site, past: [item], upcoming: [item] }; item = { id, kind: 'hist'|'sched'|'plan', code, date, nominal, variant, start, dur,
      assignees, status, flags, pinned, holiday, contractFlag, protocol, reassigned } */
  V.siteVisits = (code, opts = {}) => {
    const site = V.site(code);
    if (!site) return null;
    const today = D.today();
    const to = opts.to || D.add(today, opts.days || 60);
    const past = DATA().visits.filter((v) => v.code === code).map(recordItem);
    const upcoming = [];
    const have = {};
    DATA().sched.filter((v) => v.code === code).forEach((v) => {
      const it = recordItem(v);
      have[v.id] = true;
      if (['planned', 'in_progress'].includes(it.status)) upcoming.push(it); else past.push(it);
    });
    V.siteOccurrences(site, today, to).forEach((occ) => { const id = code + '_' + occ.date; if (!have[id] && !DATA().visitById[id]) upcoming.push(planItem(site, occ)); });
    past.sort((a, b) => -byDate(a, b));
    upcoming.sort(byDate);
    return { site, past, upcoming };
  };
  /** Предстоящите посещения по договор (всички обекти, следващите days дни). → { items (до limit), total, sites, to } */
  V.contractVisits = (contractId, opts = {}) => {
    const c = V.contract(contractId);
    if (!c) return null;
    const days = opts.days || 60;
    let all = [];
    let sites = 0;
    V.contractSites(c).forEach((s) => { const up = V.siteVisits(s.code, { days }).upcoming; if (up.length) sites++; all = all.concat(up); });
    all.sort(byDate);
    return { items: opts.limit ? all.slice(0, opts.limit) : all, total: all.length, sites, to: D.add(D.today(), days) };
  };
  /** Посещения в дневния график без изпълнител. */
  V.unassigned = () => DATA().sched.filter((v) => !V.assigneesOf(v).length && V.schedStatus(v) === 'planned').sort(byDate);

  /** История на едно посещение (хронологично): [{ ts, at, who, type, what }]; type: plan | reassign | exec | dispute | review | billing.
      Часовете са симулирани в прототипа. */
  V.visitHistory = (id) => {
    const v = V.visit(id);
    if (!v) return [];
    const site = V.site(v.code);
    const out = [];
    const push = (at, whoName, type, what, ts) => out.push({ ts: ts != null ? ts : stampTs(at), at, who: whoName, type, what });
    const occ = v.kind === 'hist' ? null : V.siteOccurrences(site, v.date, v.date)[0];
    push('', 'Системата', 'plan', v.request ? v.request : `Генерирано от плана на обекта: ${V.variantName(v.variant).toLowerCase()}`, '0');
    const pin = (occ && occ.pinned) || v.pinned;
    if (pin) push(pin.at || '', pin.by || 'Диспечер', 'plan', pin.note);
    const as = V.S.assign[v.id];
    if (as) push(as.at, as.by || 'Диспечер', 'reassign', `Изпълнителят е сменен: ${as.from.length ? as.from.map((e) => V.emp(e).short).join(', ') : 'без изпълнител'} → ${as.to.length ? as.to.map((e) => V.emp(e).short).join(', ') : 'без изпълнител'}${as.reason ? ` (${as.reason})` : ''}. Планът на обекта не е променен.`);
    const p = V.protocolOf(v);
    if (p) {
      const day = D.fmt(v.date);
      const team = p.team.map((e) => V.emp(e).short).join(', ');
      push(`${day} ${T.f(p.start / 60)}`, team, 'exec', p.notDone ? `Пристигане на обекта — ${p.reasons[0] ? p.reasons[0].t : 'неизпълнено'}` : 'Начало на работата на обекта');
      if (!p.notDone) {
        if (p.confirm && p.confirm.at != null) push(`${D.fmt(p.confirm.day || v.date)} ${T.f(p.confirm.at / 60)}`, p.confirm.name, 'exec', `Потвърждение от клиента: ${CONFIRM_GOT[p.confirm.method] || p.confirm.method}${p.confirm.pending ? ' (изпратен, очаква отговор)' : ''}`);
        push(`${day} ${T.f(p.end / 60)}`, 'Системата', 'exec', `Приключено · протокол ${p.no} · ${V.STATUS[p.status][0].toLowerCase()}`);
      }
    }
    const past = DATA().pastDisputes.find((x) => x.visitId === id);
    if (past) { push(past.at, `${past.by} (клиент)`, 'dispute', `Оспорване ${past.no}: ${past.reason}`); push(past.at, 'Ръководител „Витрини“', 'dispute', `Оспорване ${past.no} е отхвърлено. ${past.resolution}`, stampTs(past.at) + '~'); }
    const d = V.S.disputes[id];
    if (d) {
      if (d.log && d.log.length) d.log.forEach((e) => push(e.at, e.who, e.type || 'dispute', e.what));
      else push(d.at, d.source === 'office' ? d.by : `${d.by} (клиент)`, 'dispute', `${d.source === 'office' ? 'Оплакване' : 'Оспорване'} ${d.no}: ${d.reason}`);
    }
    (V.S.visitLog[id] || []).forEach((e) => push(e.at, e.who, e.type, e.what));
    const entityId = site.entityId;
    ['approved', 'exported'].forEach((k) => { const snap = V.S.billing[k][entityId]; if (snap && snap.ids.includes(id)) push(snap.at, snap.by, 'billing', k === 'approved' ? 'Включено в одобрената справка за ноември 2026' : `Включено в експорта за счетоводството (${String(snap.fmt || 'csv').toUpperCase()})`); });
    return out.map((e, i) => Object.assign(e, { i })).sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.i - b.i)).map((e) => { delete e.i; return e; });
  };

  // ---------------------------------------------------------------- „Нужно е внимание“: една обща опашка за всички екрани
  const KIND_RANK = { danger: 0, warn: 1, violet: 2, review: 3, info: 4 };
  V.ATTENTION_TYPES = { contract: 'Договори', absence: 'Отсъствия', unassigned: 'Неразпределени', review: 'За преглед', dispute: 'Оплаквания', billing: 'Фактуриране' };
  /** Всички отворени въпроси. Елемент: { id, type, kind, icon, title, sub, since, stage, href, recordHref, stageHref, cta, roles, refs }.
      href = елементът в „Днес“; recordHref = страницата на записа; stageHref = опашката на съответния етап.
      opts.role филтрира по роля (счетоводителят вижда само „Фактуриране“); без opts — всички. */
  V.attentionItems = (opts = {}) => {
    const items = [];
    const today = D.today();
    const add = (o) => { o.href = `#/office/today?type=${o.type}&sel=${encodeURIComponent(o.id)}`; items.push(o); };
    const OPS = ['manager', 'dispatcher', 'owner'], LEAD = ['manager', 'owner'], BILL = ['manager', 'accountant', 'owner'];

    DATA().contracts.forEach((c) => {
      const st = V.contractStatus(c);
      if (!['expiring', 'grace', 'grace_expired'].includes(st.code)) return;
      const client = V.client(c.clientId);
      const n = V.contractSites(c).length;
      const sitesTxt = V.pl(n, 'обект', 'обекта');
      const base = { id: 'contract-' + c.id, type: 'contract', icon: st.code === 'expiring' ? 'file' : 'clock', stage: 'contracts', recordHref: '#/office/contracts/' + c.id, cta: 'Реши', roles: LEAD, refs: { contractId: c.id, clientId: c.clientId } };
      if (st.code === 'expiring') add(Object.assign(base, { kind: st.kind, title: `Договор ${c.no} · ${client.short}: ${st.label.toLowerCase()}`, sub: `${sitesTxt} · ${st.amend ? 'анекс в подготовка — сигналът остава активен' : 'нужно е решение: поднови, измени или спри'}`, since: D.add(c.end, st.days <= 30 ? -30 : -60), stageHref: '#/office/contracts?tab=expiring' }));
      else if (st.code === 'grace') add(Object.assign(base, { kind: 'warn', title: `Договор ${c.no} · ${client.short}: изтекъл, гратисен период (ден ${st.day} от ${c.grace || 30})`, sub: `${sitesTxt} — посещенията продължават, маркирани · остават ${V.pl(st.daysLeft, 'ден', 'дни')} до ескалация`, since: D.add(c.end, 1), stageHref: '#/office/contracts?tab=grace' }));
      else add(Object.assign(base, { kind: 'danger', title: `Договор ${c.no} · ${client.short}: гратисният период изтече на ${D.fmt(st.graceEnd)}`, sub: `${sitesTxt} — посещенията не спират сами, но са маркирани · ескалирано до управителя`, since: D.add(st.graceEnd, 1), stageHref: '#/office/contracts?tab=grace' }));
    });

    const imp = V.impacted();
    V.S.absences.forEach((a) => {
      const mine = imp.filter((x) => x.absence.id === a.id);
      if (!mine.length) return; // всичко е покрито → въпросът е затворен
      const joint = mine.filter((x) => x.v.assignees.length > 1).length;
      add({ id: 'absence-' + a.id, type: 'absence', kind: 'danger', icon: 'medical', stage: 'plan', title: `${V.emp(a.emp).name} — ${a.type.toLowerCase()} ${D.fmtShort(a.from)}–${D.fmtShort(a.to)}`, sub: `${V.pl(mine.length, 'посещение без изпълнител', 'посещения без изпълнител')}${joint ? ` · ${joint} съвместно` : ''}`, since: a.from, recordHref: `#/office/plan/board?date=${mine[0].v.date}&panel=impacted`, stageHref: `#/office/plan/board?date=${mine[0].v.date}&panel=impacted`, cta: 'Преразпредели', roles: OPS, refs: { absenceId: a.id, empId: a.emp, visitIds: mine.map((x) => x.v.id) } });
    });

    V.unassigned().forEach((v) => {
      const site = V.site(v.code);
      add({ id: 'unassigned-' + v.id, type: 'unassigned', kind: v.date <= today ? 'danger' : 'warn', icon: 'user', stage: 'plan', title: `Без изпълнител: ${V.siteName(site)} · ${D.fmtShort(v.date)} ${T.f(v.start)}`, sub: v.request || 'Посещението няма назначен служител', since: today, recordHref: '#/office/visits/' + v.id, stageHref: `#/office/plan/board?date=${v.date}&panel=unassigned`, cta: 'Назначи', roles: OPS, refs: { visitId: v.id, code: v.code, clientId: site.clientId } });
    });

    V.openDisputes().forEach(({ id, d, v }) => {
      const site = V.site(v.code);
      const overdue = d.dueIso && d.dueIso < today;
      add({ id: 'dispute-' + id, type: 'dispute', kind: overdue ? 'danger' : 'violet', icon: 'flag', stage: 'review', title: `Оплакване ${d.no} · ${V.siteName(site)} · посещение от ${D.fmt(v.date)}`, sub: `${d.reason} · ${d.source === 'office' ? 'записано от офиса по обаждане на клиента' : 'подадено през портала'} · ${d.needInfo ? 'чака се информация' : 'отговор'} до ${d.due}`, since: stampTs(d.at).slice(0, 10), recordHref: '#/office/visits/' + id, stageHref: `#/office/review?tab=disputed&sel=${id}`, cta: 'Реши', roles: OPS, refs: { visitId: id, code: v.code, clientId: site.clientId, entityId: site.entityId } });
    });

    V.reviewQueue().forEach((v) => {
      if (V.S.disputes[v.id] && V.S.disputes[v.id].status === 'open') return; // вече е в опашката като оплакване
      const site = V.site(v.code);
      const p = V.protocolOf(v);
      const why = p && p.reasons.filter((r) => !r.ok).map((r) => r.t)[0];
      const prob = V.fieldProblem(v);
      if (!prob && !V.needsReview(v) && V.qtyOpen(v)) { add({ id: 'review-' + v.id, type: 'review', kind: 'warn', icon: 'edit', stage: 'review', title: `Коригирани количества: ${V.siteName(site)} · ${D.fmt(v.date)}`, sub: V.qtyChanges(v).map(V.qtyText).join(' · '), since: v.date, recordHref: '#/office/visits/' + v.id, stageHref: `#/office/review?tab=queue&sel=${v.id}`, cta: 'Прегледай', roles: OPS, refs: { visitId: v.id, code: v.code, clientId: site.clientId, entityId: site.entityId } }); return; }
      if (prob) { add({ id: 'review-' + v.id, type: 'review', kind: 'danger', icon: 'alert', stage: 'review', title: `Неизпълнено: ${V.siteName(site)} · ${D.fmt(v.date)}`, sub: `${prob.problem}${prob.by && V.emp(prob.by) ? ` · съобщено от ${V.emp(prob.by).short}` : ''} · посещението не е извършено`, since: v.date, recordHref: '#/office/visits/' + v.id, stageHref: `#/office/review?tab=queue&sel=${v.id}`, cta: 'Прегледай', roles: OPS, refs: { visitId: v.id, code: v.code, clientId: site.clientId, entityId: site.entityId } }); return; }
      add({ id: 'review-' + v.id, type: 'review', kind: 'review', icon: 'eye', stage: 'review', title: `За преглед: ${V.siteName(site)} · ${D.fmt(v.date)}`, sub: why || 'Доказателствата изискват човешка проверка', since: v.date, recordHref: '#/office/visits/' + v.id, stageHref: `#/office/review?tab=queue&sel=${v.id}`, cta: 'Прегледай', roles: OPS, refs: { visitId: v.id, code: v.code, clientId: site.clientId, entityId: site.entityId } });
    });

    DATA().entities.forEach((e) => {
      const b = V.billingFor(e.id);
      const refs = { entityId: e.id, clientId: e.clientId };
      const rec = '#/office/billing/' + e.id;
      const closed = V.BILL_MONTH + '-01';
      if (!b.eikOk) add({ id: 'billing-eik-' + e.id, type: 'billing', kind: 'danger', icon: 'alert', stage: 'billing', title: `Невалиден ЕИК: ${e.name}`, sub: `ЕИК ${V.entityEik(e)} — контролната цифра не съвпада · справката не може да бъде одобрена`, since: D.addMonths(closed, 1), recordHref: rec, stageHref: `#/office/billing?group=${e.clientId}&status=blocked`, cta: 'Коригирай', roles: BILL, refs });
      b.exceptions.filter((x) => x.type === 'price').forEach((x) => add({ id: 'billing-exc-' + x.v.id, type: 'billing', kind: 'warn', icon: 'invoice', stage: 'billing', title: `Изключение при фактуриране: ${e.name}`, sub: `${x.v.code} · ${D.fmt(x.v.date)} · ${x.why}`, since: D.addMonths(closed, 1), recordHref: rec, stageHref: `#/office/billing?group=${e.clientId}&status=exceptions`, cta: 'Реши', roles: BILL, refs: Object.assign({ visitId: x.v.id, code: x.v.code }, refs) }));
      if (b.status === 'changed') add({ id: 'billing-changed-' + e.id, type: 'billing', kind: 'danger', icon: 'refresh', stage: 'billing', title: `${V.billStatus(b)[0]}: ${e.name}`, sub: `${b.changedWhy.join(' · ')} · нужно е ново одобрение`, since: today, recordHref: rec, stageHref: `#/office/billing?group=${e.clientId}&status=changed`, cta: 'Прегледай', roles: BILL, refs });
    });

    items.sort((a, b) => (KIND_RANK[a.kind] - KIND_RANK[b.kind]) || (a.since < b.since ? -1 : a.since > b.since ? 1 : 0) || (a.id < b.id ? -1 : 1));
    return opts.role ? items.filter((x) => x.roles.includes(opts.role)) : items;
  };
  /** Брой отворени въпроси по етап за ролята (по подразбиране — текущата). → { today, contracts, plan, review, billing } */
  V.stageCounts = (role) => {
    const out = { today: 0, contracts: 0, plan: 0, review: 0, billing: 0 };
    V.attentionItems({ role: role || V.S.role }).forEach((x) => { out.today++; out[x.stage]++; });
    return out;
  };

  // ---------------------------------------------------------------- Общо търсене
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[„“”"'’]/g, '').replace(/\s+/g, ' ').trim();

  // ---------------------------------------------------------------- Промени по посещение от графика: отказ, преместване, връщане в неразпределени,
  // корекция на количества от служителя и връщане за корекция от офиса (Deliverable 10 D-10, D-18, D-19, D-20). Всички променят V.S и връщат { ok, reasons }.
  V.CANCEL_REASONS = ['Клиентът отказа посещението', 'Обектът е затворен за деня', 'Дублирано посещение', 'Друго'];
  V.BOARD_DATES = () => [D.today(), D.tomorrow()];
  const fail = (t) => ({ ok: false, reasons: [t] });
  /** Само планирано посещение от графика, което още не е започнато и не е отказано, може да се мести, връща или отказва. */
  V.canChangeVisit = (v) => !!v && v.kind === 'sched' && V.schedStatus(v) === 'planned';
  V.cancelVisit = (id, reason, note) => {
    const v = V.visit(id);
    if (!V.canChangeVisit(v)) return fail('Само планирано посещение, което още не е започнато, може да бъде отказано');
    const r = String(reason || '').trim();
    if (!r) return fail('Изберете причина');
    V.S.cancelled[id] = { reason: r, note: String(note || '').trim(), at: V.nowStamp(), who: who() };
    logVisit(id, 'plan', `Посещението е отменено: ${r}${note ? ` — ${String(note).trim()}` : ''}. Остава в историята на обекта.`);
    V.audit(`Посещение ${v.code} от ${D.fmt(v.date)} е отменено: ${r}`, 'plan:' + id, who());
    return { ok: true, reasons: [] };
  };
  V.restoreVisit = (id) => {
    const v = V.visit(id);
    if (!V.cancelOf(v)) return fail('Посещението не е отменено');
    delete V.S.cancelled[id];
    logVisit(id, 'plan', 'Отмяната е върната — посещението отново е планирано');
    return { ok: true, reasons: [] };
  };
  V.unassignVisit = (id, reason) => {
    const v = V.visit(id);
    if (!V.canChangeVisit(v)) return fail('Само планирано посещение, което още не е започнато, може да бъде върнато');
    const from = V.assigneesOf(v);
    if (!from.length) return fail('Посещението вече е без изпълнител');
    const r = String(reason || '').trim();
    V.S.assign[id] = { to: [], from, at: V.nowStamp(), by: who(), reason: r || 'върнато в неразпределени' }; // историята на посещението показва тази смяна от V.S.assign
    return { ok: true, reasons: [] };
  };
  /** Застъпвания, ако посещението се сложи при служителя на тази дата. → ['10:40 Зенит Мобайл', …] */
  V.moveConflicts = (v, date, emp) => {
    if (!emp) return [];
    const abs = V.absenceOf(emp, date);
    const out = abs ? [`${V.emp(emp).short} е в ${abs.type.toLowerCase()} на тази дата`] : [];
    V.empDay(emp, date).filter((x) => x.id !== v.id).forEach((x) => { if (x.start < v.start + v.dur && v.start < x.start + x.dur) out.push(`${T.f(x.start)} ${V.client(V.site(x.code).clientId).short}`); });
    return out;
  };
  /** Преместване на друга дата и/или при друг служител. o = { date, to (id на служител или '' за „без изпълнител“), reason } */
  V.moveVisit = (id, o = {}) => {
    const v = V.visit(id);
    if (!V.canChangeVisit(v)) return fail('Само планирано посещение, което още не е започнато, може да бъде преместено');
    const date = o.date || v.date;
    if (!V.BOARD_DATES().includes(date)) return fail('В прототипа графикът е попълнен само за днес и утре');
    const from = V.assigneesOf(v);
    const to = o.to == null ? from : o.to ? [o.to] : [];
    if (o.to && !V.emp(o.to)) return fail('Няма такъв служител');
    const sameWho = to.length === from.length && to.every((e) => from.includes(e));
    if (date === v.date && sameWho) return fail('Няма промяна: същата дата и същият изпълнител');
    const r = String(o.reason || '').trim();
    const fromDate = v.date;
    const what = [];
    if (date !== fromDate) {
      if (date === v.plannedDate) delete V.S.moved[id]; else V.S.moved[id] = { date, from: v.plannedDate, at: V.nowStamp(), who: who(), reason: r };
      what.push(`от ${D.fmt(fromDate)} на ${D.fmt(date)}`);
    }
    if (!sameWho) {
      V.S.assign[id] = { to, from, at: V.nowStamp(), by: who(), reason: r || 'преместено от офиса' }; // историята показва смяната от V.S.assign
    }
    if (what.length) logVisit(id, 'reassign', `Преместено ${what.join('; ')}${r ? ` (${r})` : ''}. Планът на обекта не се променя.`);
    return { ok: true, reasons: [], date, to };
  };

  /** Услугите на посещението с количествата, коригирани от служителя: [{ id, name, unit, qty, planned, changed }] */
  V.visitQty = (v) => {
    const f = v.kind === 'sched' ? V.fv(v.id) : null;
    return V.svcLines(V.site(v.code), v.variant).map((l) => {
      const q = f && f.qty && f.qty[l.id] != null ? f.qty[l.id] : l.qty;
      return { id: l.id, name: l.name, unit: l.unit, qty: q, planned: l.qty, changed: q !== l.qty };
    });
  };
  V.qtyChanges = (v) => (v && v.kind === 'sched' ? V.visitQty(v).filter((l) => l.changed) : []);
  /** „Витрини – отвън: 10,8 → 5 м²“ — един и същ текст в протокола, историята и опашката. */
  V.qtyText = (l) => `${l.name}: ${V.num(l.planned, l.unit === 'бр.' ? 0 : 1)} → ${V.num(l.qty, l.unit === 'бр.' ? 0 : 1)} ${l.unit}`;
  /** Служителят коригира количество преди приключване (0 = услугата не е извършена). */
  V.setVisitQty = (id, lineId, qty) => {
    const v = V.visit(id);
    if (!V.canChangeVisit(v)) return fail('Количествата се коригират само преди приключване');
    const line = V.svcLines(V.site(v.code), v.variant).find((l) => l.id === lineId);
    if (!line) return fail('Няма такава услуга в посещението');
    const q = Math.round(Number(qty) * 10) / 10;
    if (!isFinite(q) || q < 0) return fail('Въведете количество 0 или повече');
    if (q > line.qty * 3) return fail(`Твърде голямо количество (по план ${line.qty} ${line.unit})`);
    const f = (V.S.field.visits[id] = V.S.field.visits[id] || {});
    f.qty = f.qty || {};
    if (q === line.qty) delete f.qty[lineId]; else f.qty[lineId] = q;
    if (!Object.keys(f.qty).length) delete f.qty;
    return { ok: true, reasons: [] };
  };
  /** Приключено посещение с коригирани количества, което офисът още не е видял (стои в „Проверка › За преглед“). */
  V.qtyOpen = (v) => { const f = v && v.kind === 'sched' ? V.fv(v.id) : null; return !!f && !!f.finishedAt && V.qtyChanges(v).length > 0 && !f.qtyAck; };
  V.ackQty = (id) => {
    const v = V.visit(id);
    if (!V.qtyOpen(v)) return fail('Няма корекция на количества, която чака преглед');
    V.S.field.visits[id].qtyAck = { at: V.nowStamp(), who: who() };
    logVisit(id, 'review', `Коригираните количества са видени от офиса: ${V.qtyChanges(v).map(V.qtyText).join('; ')}`);
    return { ok: true, reasons: [] };
  };
  /** Офисът връща приключено от приложението посещение за корекция: то отново е планирано, а приключването остава в историята. */
  V.returnVisit = (id, reason) => {
    const v = V.visit(id);
    const f = v && v.kind === 'sched' ? V.fv(id) : null;
    if (!f || !f.finishedAt) return fail('Връща се само посещение, приключено от приложението');
    const r = String(reason || '').trim();
    if (!r) return fail('Въведете причина');
    logVisit(id, 'exec', `Приключено от приложението в ${T.fs(f.finishedAt)}${f.confirm ? ` · потвърдено от ${f.confirm.name}` : ''}${f.protocolNo ? ` · протокол ${f.protocolNo}` : ''}`, f.finishedBy && V.emp(f.finishedBy) ? V.emp(f.finishedBy).short : null);
    logVisit(id, 'review', `Върнато за корекция: ${r}`);
    const keep = { qty: f.qty, returned: { reason: r, at: V.nowStamp(), who: who(), protocolNo: f.protocolNo || null } };
    V.S.field.visits[id] = keep.qty ? keep : { returned: keep.returned };
    V.audit(`Посещение ${v.code} от ${D.fmt(v.date)} е върнато за корекция: ${r}`, 'field:' + id, who());
    return { ok: true, reasons: [] };
  };

  // ---------------------------------------------------------------- Договори: табове на списъка (както в сегашната система; „Всички“ е първи)
  V.CONTRACT_TABS = [
    ['all', 'Всички', () => true],
    ['expiring', 'Изтичащи до месец', (st) => st.code === 'expiring'],
    ['grace', 'Гратисен период', (st) => st.code === 'grace'],
    ['active', 'Активни', (st) => ['active', 'auto', 'renewed'].includes(st.code)],
    ['expired', 'Изтекли', (st) => st.code === 'grace_expired'],
    ['stopped', 'Спрени', (st) => st.code === 'stop'],
  ];
  V.contractTab = (key) => V.CONTRACT_TABS.find((t) => t[0] === key) || V.CONTRACT_TABS[0];
  V.contractsIn = (key) => DATA().contracts.filter((c) => V.contractTab(key)[2](V.contractStatus(c)));

  // ---------------------------------------------------------------- Навигация на офиса: ред и етикети (Deliverable 10 §10.4)
  // [ключ, адрес, икона, етикет, група]: main = основни, sub = под предходния, dir = „Картотека“, foot = под чертата
  V.NAV = [
    ['plan', '/office/plan/board', 'board', 'График', 'main'],
    ['today', '/office/today', 'home', 'Днес', 'main'],
    ['contracts', '/office/contracts', 'file', 'Договори', 'main'],
    ['clients', '/office/clients', 'users', 'Клиенти', 'main'],
    ['sites', '/office/sites', 'building', 'Обекти', 'sub'],
    ['review', '/office/review', 'checkCircle', 'Проверка', 'main'],
    ['billing', '/office/billing', 'invoice', 'Фактуриране', 'main'],
    ['reports', '/office/reports', 'chart', 'Справки', 'main'],
    ['fleet', '/office/fleet', 'truck', 'Автопарк', 'main'],
    ['people', '/office/people', 'user', 'Екип', 'dir'],
    ['catalog', '/office/catalog', 'book', 'Каталог', 'dir'],
    ['settings', '/office/settings/proof', 'settings', 'Настройки', 'foot'],
  ];
  V.NAV_ROLE = {
    manager: ['plan', 'today', 'contracts', 'clients', 'sites', 'review', 'billing', 'reports', 'fleet', 'people', 'catalog', 'settings'],
    dispatcher: ['plan', 'today', 'contracts', 'clients', 'sites', 'review', 'fleet', 'people'],
    accountant: ['billing', 'reports', 'contracts', 'clients'],
    owner: ['plan', 'today', 'contracts', 'clients', 'sites', 'review', 'billing', 'reports', 'fleet', 'people', 'catalog', 'settings'],
  };
  /** Менюто за ролята, в реда на V.NAV. */
  V.navFor = (role) => { const allowed = V.NAV_ROLE[role] || V.NAV_ROLE.manager; return V.NAV.filter((n) => allowed.includes(n[0])); };
  /** Начален екран. Ръководител и диспечер започват от „График“, управителят — от „Днес“, счетоводителят — от „Фактуриране“.
      „Начален екран“ (S.landing: 'plan' | 'today') е личен избор за ролите, които имат и двата екрана в менюто. */
  V.LANDINGS = { plan: '/office/plan/board', today: '/office/today' };
  V.canChooseLanding = (role) => role !== 'accountant';
  V.landingFor = (role, S) => {
    S = S || V.S;
    if (!V.canChooseLanding(role)) return '/office/billing';
    return V.LANDINGS[S.landing] || V.LANDINGS[role === 'owner' ? 'today' : 'plan'];
  };

  // ---------------------------------------------------------------- Списък с клиенти: табове както в сегашната система, буква и търсене
  V.CLIENT_TABS = [['all', 'Всички'], ['contract', 'Договор'], ['casual', 'Случайни'], ['inactive', 'Деактивирани']];
  V.clientKind = (c) => (c.inactive ? 'inactive' : V.clientContract(c.id) ? 'contract' : 'casual');
  V.clientLetter = (c) => c.name.trim().charAt(0).toUpperCase();
  /** f = { status: all | contract | casual | inactive, letter, q }. „Всички“ не включва деактивираните. Подредени по име. */
  V.clientList = (f = {}) => {
    const status = V.CLIENT_TABS.some((t) => t[0] === f.status) ? f.status : 'all';
    const needle = norm(f.q);
    return DATA().clients.filter((c) => {
      const kind = V.clientKind(c);
      if (status === 'all' ? kind === 'inactive' : kind !== status) return false;
      if (f.letter && V.clientLetter(c) !== f.letter) return false;
      if (needle && !norm(`${c.name} ${c.short} ${V.clientEntities(c.id).map((e) => `${e.name} ${V.entityEik(e)}`).join(' ')}`).includes(needle)) return false;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name, 'bg'));
  };
  V.clientLetters = () => Array.from(new Set(DATA().clients.map(V.clientLetter))).sort((a, b) => a.localeCompare(b, 'bg'));

  // ---------------------------------------------------------------- План с думи и „Без план“ (ред на обект в договора)
  V.hasPlan = (site) => { const p = V.planOf(site); return !!(p && p.rules && p.rules.length); };
  V.planWords = (site) => (V.hasPlan(site) ? V.planSummary(V.planOf(site)) : 'Без план');

  // ---------------------------------------------------------------- Справки по региони за периода на фактуриране
  /** → { rows: [{ region, visits, sites, net }], visits, net }. net е сборът на справките по фирми (същите редове като във „Фактуриране“). */
  V.regionReport = () => {
    const by = {};
    let net = 0, visits = 0;
    DATA().entities.forEach((e) => {
      const b = V.billingFor(e.id);
      net += b.net;
      b.lines.forEach((l) => {
        const s = V.site(l.v.code);
        const r = (by[s.regionId] = by[s.regionId] || { region: V.region(s.regionId), visits: 0, codes: {}, net: 0 });
        r.visits++; visits++; r.codes[s.code] = 1; r.net += l.amt.net;
      });
    });
    const rows = Object.values(by).map((r) => ({ region: r.region, visits: r.visits, sites: Object.keys(r.codes).length, net: V.round2(r.net) })).sort((a, b) => a.region.name.localeCompare(b.region.name, 'bg'));
    return { rows, visits, net: V.round2(net) };
  };

  // ---------------------------------------------------------------- Правило „само име и подпис“ (както в сегашната система)
  /** Вярно, когато политиката не иска проверка на присъствието и приема подпис на екрана: тогава служителят минава направо от „Приключи“ към подписа. */
  V.isBasicProof = (pol) => pol.presence === 'none' && pol.confirm === 'signature';
  /** Какво липсва във формата за приключване. → '' | 'name' | 'signature' */
  V.completionMissing = (name, signed) => (!String(name || '').trim() ? 'name' : !signed ? 'signature' : '');
  V.COMPLETION_ERR = { name: 'Моля, въведете името на представителя на клиента.', signature: 'Няма поставен подпис.' };
  const dateToken = (t) => {
    if (/^\d{4}-\d\d-\d\d$/.test(t)) return t;
    const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{2}|\d{4}))?\.?$/.exec(t);
    if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12) return null;
    const dm = `-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
    if (m[3]) return (m[3].length === 2 ? '20' + m[3] : m[3]) + dm;
    const y = D.y(D.today());
    return D.diff(y + dm, D.today()) > 183 ? y + 1 + dm : y + dm; // без година: най-близката дата около днес
  };
  /** Търсене по код, име, адрес, ЕИК, номер на договор, име на служител, id на посещение или „обект + дата“.
      → { sites, clients, entities, contracts, people, visits }, всяко: [{ label, sub, href }] (до opts.limit, по подразбиране 6). */
  V.searchAll = (q, opts = {}) => {
    const limit = opts.limit || 6;
    const out = { sites: [], clients: [], entities: [], contracts: [], people: [], visits: [] };
    const nq = norm(q);
    if (nq.length < 2) return out;
    let date = null;
    const tokens = nq.split(' ').map((t) => t.replace(/^d-/, 'д-').replace(/^п-/, 'п-')).filter((t) => { const d = date ? null : dateToken(t); if (d) { date = d; return false; } return true; });
    const hit = (hay) => tokens.every((t) => hay.includes(t));
    const visitRow = (v) => { const site = V.site(v.code); const pr = v.protocol || (V.fv(v.id) && V.fv(v.id).protocolNo); return { label: `${v.code} · ${D.fmt(v.date)} · ${V.siteName(site)}`, sub: `${V.STATUS[V.effStatus(v)][0]}${pr ? ' · ' + pr : ''}${V.S.disputes[v.id] ? ' · ' + V.S.disputes[v.id].no : ''}`, href: '#/office/visits/' + v.id }; };
    const siteHay = (s) => norm(`${s.code} ${V.client(s.clientId).short} ${V.client(s.clientId).name} ${s.address} ${s.city} ${V.region(s.regionId).name} ${V.entity(s.entityId).name}`);

    if (tokens.length) {
      const sites = DATA().sites.filter((s) => hit(siteHay(s)));
      const exact = sites.filter((s) => tokens.includes(s.code.toLowerCase()));
      out.sites = exact.concat(sites.filter((s) => !exact.includes(s))).slice(0, limit).map((s) => ({ label: `${s.code} · ${V.siteName(s)}`, sub: `${s.city} · ${V.region(s.regionId).name} · ${V.entity(s.entityId).name}`, href: '#/office/sites/' + s.code }));
      if (!date) {
        out.clients = DATA().clients.filter((c) => hit(norm(`${c.name} ${c.short} ${c.segment}`))).slice(0, limit).map((c) => ({ label: c.name, sub: `${c.segment} · ${V.pl(V.clientSites(c.id).length, 'обект', 'обекта')}`, href: '#/office/clients/' + c.id }));
        out.entities = DATA().entities.filter((e) => hit(norm(`${e.name} ${e.eik} ${V.entityEik(e)} bg${V.entityEik(e)} ${e.address}`))).slice(0, limit).map((e) => ({ label: e.name, sub: `ЕИК ${V.entityEik(e)}${V.eikValid(V.entityEik(e)) ? '' : ' (невалиден)'} · ${V.client(e.clientId).name}`, href: '#/office/entities/' + e.id }));
        out.contracts = DATA().contracts.filter((c) => hit(norm(`${c.no} договор ${V.client(c.clientId).name} ${V.client(c.clientId).short}`))).slice(0, limit).map((c) => ({ label: `Договор ${c.no}`, sub: `${V.client(c.clientId).name} · ${V.contractStatus(c).label}`, href: '#/office/contracts/' + c.id }));
        out.people = DATA().employees.filter((e) => hit(norm(`${e.name} ${e.vehicle || ''} ${V.region(e.region).name}`))).slice(0, limit).map((e) => ({ label: e.name, sub: `${e.mode === 'van' ? e.vehicle : 'пешеходец'} · ${V.region(e.region).name}`, href: '#/office/people/' + e.id }));
      }
    }
    if (date) {
      // „обект + дата“ (или само дата): посещенията на тази дата
      const pool = tokens.length ? DATA().sites.filter((s) => hit(siteHay(s))).map((s) => V.visit(s.code + '_' + date)).filter(Boolean) : DATA().visits.concat(DATA().sched).filter((v) => v.date === date);
      out.visits = pool.sort(byDate).slice(0, limit).map(visitRow);
    } else if (tokens.length) {
      const dispNo = (v) => (V.S.disputes[v.id] ? V.S.disputes[v.id].no : '');
      out.visits = DATA().visits.concat(DATA().sched)
        .filter((v) => hit(norm(`${v.id} ${v.protocol || ''} ${(V.fv(v.id) && V.fv(v.id).protocolNo) || ''} ${dispNo(v)}`)))
        .sort((a, b) => -byDate(a, b)).slice(0, limit).map(visitRow);
    }
    return out;
  };

  // ---------------------------------------------------------------- Сценарии: връщане само на частта от състоянието на един сценарий
  /** W1 договор на Зенит · W2 отсъствия и преназначения · W3 план на S-001284 · W4 оплаквания по Зенит (записани от офиса) и справката на Зенит ·
      W5 фактуриране на група Лавандула · F мобилното приложение (и решенията за днешните и утрешните посещения) · P портал (оспорвания, подадени през портала).
      Връща true, ако id е познат. Не пипа началното състояние на другите сценарии. */
  V.SCENARIO_ALIASES = { D1: 'W1', D2: 'W3', D3: 'F', D4: 'W2', D7: 'P', D8: 'W5' };
  V.resetScenarioState = (rawId) => {
    const id = V.SCENARIO_ALIASES[rawId] || rawId;
    const S = V.S;
    const fresh = V.defaultState();
    const clientOfVisit = (vid) => { const m = /^(S-\d+)_/.exec(vid); const s = m && V.site(m[1]); return s ? s.clientId : null; };
    const dropAudit = (test) => { S.audit = S.audit.filter((a) => !test(String(a.ref || ''))); };
    const isSched = (k) => !!DATA().schedById[k]; // днешните и утрешните посещения принадлежат на сценария „Приложение на служителя“
    const dropVisitKeys = (obj, clientId) => Object.keys(obj).forEach((k) => { if (clientOfVisit(k) === clientId && !isSched(k)) delete obj[k]; });
    if (id === 'W1') { delete S.contracts['c-zenit']; dropAudit((r) => r === 'c-zenit'); return true; }
    if (id === 'W2') { S.absences = []; S.assign = {}; S.moved = {}; S.cancelled = {}; dropAudit((r) => r === 'absence' || r.startsWith('absence:') || r.startsWith('plan:')); return true; }
    if (id === 'W3') { delete S.plans['S-001284']; dropAudit((r) => r === 'S-001284'); return true; }
    if (id === 'W4') {
      Object.keys(S.disputes).forEach((k) => { if (clientOfVisit(k) === 'zenit' && S.disputes[k].source !== 'portal') delete S.disputes[k]; });
      Object.keys(fresh.disputes).forEach((k) => { if (clientOfVisit(k) === 'zenit') S.disputes[k] = fresh.disputes[k]; });
      delete S.billing.approved['e-zenit']; delete S.billing.exported['e-zenit'];
      dropAudit((r) => r === 'billing:e-zenit' || (r.startsWith('dispute:') && clientOfVisit(r.slice(8)) === 'zenit'));
      return true;
    }
    if (id === 'W5') {
      const B = S.billing;
      V.clientEntities('lav').forEach((e) => { delete B.approved[e.id]; delete B.exported[e.id]; delete B.eikFixed[e.id]; dropAudit((r) => r === 'billing:' + e.id); });
      [B.decisions, B.decisionMeta, B.approvedReview, S.visitLog, S.disputes].forEach((o) => dropVisitKeys(o, 'lav'));
      Object.keys(fresh.disputes).forEach((k) => { if (clientOfVisit(k) === 'lav') S.disputes[k] = fresh.disputes[k]; });
      return true;
    }
    if (id === 'F') {
      S.field = fresh.field;
      // решенията и бележките за днешните и утрешните посещения (преглед, видян проблем, молба за пренасрочване) са част от този сценарий
      [S.billing.approvedReview, S.billing.decisions, S.billing.decisionMeta, S.visitLog].forEach((o) => Object.keys(o).forEach((k) => { if (isSched(k)) delete o[k]; }));
      dropAudit((r) => r.startsWith('field:') || (r.startsWith('review:') && isSched(r.slice(7))));
      return true;
    }
    if (id === 'P') {
      Object.keys(S.disputes).forEach((k) => { if (S.disputes[k].source === 'portal' || (!S.disputes[k].source && !S.disputes[k].seed)) delete S.disputes[k]; });
      dropAudit((r) => r === 'dispute');
      return true;
    }
    return false;
  };
  /** Оставащи връзки между сценариите (за страницата на водещия). */
  V.SCENARIO_COUPLINGS = [
    'W2 и „Приложение на служителя“: преназначените посещения се появяват в „График“ на телефона на новия изпълнител; нулирането на W2 ги връща, но не изтрива вече отчетена в приложението работа.',
    '„Приложение на служителя“ и „Проверка“: посещение, отчетено от приложението като неизпълнено или със статус „За преглед“, се появява в „Проверка › За преглед“ и в „Днес“. Нулирането на приложението го маха оттам заедно с решението по него.',
    'Порталът и W4: оспорване, подадено през портала за ноемврийско посещение, добавя изключение в справката на Зенит Мобайл; маха се с нулиране на портала.',
    'W4 и порталът: и двете работят със справката на Зенит Мобайл. Нулирането на W4 връща оплакването ОСП-0041 и одобрението на тази справка, но не пипа оспорванията, подадени през портала.',
    'W4 и W5 са независими: W4 е по Зенит Мобайл, W5 — по група Лавандула. „Одобри готовите“ без филтър по група обаче одобрява и справки на други клиенти; те се връщат само с „Нулирай всичко“.',
    'Решенията при преглед извън група Лавандула и коригираните политики за доказване се връщат само с „Нулирай всичко“.',
  ];
})();
