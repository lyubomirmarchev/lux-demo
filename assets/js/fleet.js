/* Lux 360 — прототип. Автопарк (FL-01): СИНТЕТИЧНИ ДАННИ за автомобилите, сроковете, сервиза, щетите, сесиите на шофьорите
   и симулирана GPS следа, плюс правилата върху тях (чисти функции, без DOM).
   В продукта позициите идват от сегашния GPS доставчик на клиента през адаптер (Deliverable 04 §8.4); тук следата се изчислява
   детерминистично от дневния график. Зарежда се след data.js. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const DATA = V.DATA;

  V.CONFIG.fleetNow = '11:35'; // демо час на GPS данните за днес

  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const unit = (s) => (hash(s) % 10007) / 10007;

  // ---------------------------------------------------------------- Координати (приблизителни; само за картата на прототипа)
  V.GEO = {
    city: { 'София': [42.6977, 23.3219], 'Пловдив': [42.1438, 24.7489], 'Варна': [43.2141, 27.9147], 'Бургас': [42.5048, 27.4626], 'Стара Загора': [42.4258, 25.6345], 'Русе': [43.8356, 25.9657], 'Плевен': [43.417, 24.6067] },
    street: {
      'бул. „Цариградско шосе“': [42.6745, 23.3605], 'бул. „Александър Малинов“': [42.6405, 23.3725], 'ж.к. „Младост 1“': [42.6555, 23.3745],
      'ж.к. „Дружба 2“': [42.6475, 23.4045], 'бул. „Шипченски проход“': [42.6805, 23.3555], 'ул. „Оборище“': [42.6955, 23.3385],
      'бул. „Ситняково“': [42.6905, 23.3465], 'бул. „Самоковско шосе“': [42.641, 23.392], 'ул. „Шипка“': [42.6935, 23.3335], 'бул. „Мадрид“': [42.6965, 23.3475],
      'бул. „Витоша“': [42.6915, 23.3195], 'ул. „Граф Игнатиев“': [42.6915, 23.3265], 'бул. „Тодор Александров“': [42.6985, 23.3045],
      'ул. „Пиротска“': [42.6995, 23.3135], 'бул. „Сливница“': [42.7085, 23.2955], 'ж.к. „Люлин 5“': [42.7145, 23.2505], 'бул. „България“': [42.6705, 23.2885],
      'ул. „Алабин“': [42.6955, 23.3205], 'бул. „Христо Ботев“': [42.6945, 23.3125], 'бул. „Константин Величков“': [42.7045, 23.2925],
    },
    cluster: { 'mall-iztok': [42.6655, 23.3815] },
    base: [42.6655, 23.4135], // паркинг на фирмата (измислено място)
    workshop: [42.7225, 23.2785], // „Сервиз Транзит Юг“ (измислен)
  };
  const isSofia = (r) => r === 'sof-e' || r === 'sof-w';
  /** Местоположение на обект [ширина, дължина]: по улицата от адреса, с малко отместване по кода; обектите в един мол са на едно място. */
  V.siteGeo = (site) => {
    if (site.cluster && V.GEO.cluster[site.cluster]) return V.GEO.cluster[site.cluster];
    const street = Object.keys(V.GEO.street).find((s) => site.address.includes(s));
    const region = V.region(site.regionId);
    const anchor = (isSofia(site.regionId) && street && V.GEO.street[street]) || V.GEO.city[region.city] || V.GEO.city['София'];
    const spread = isSofia(site.regionId) ? [0.0045, 0.006] : [0.012, 0.016];
    return [anchor[0] + (unit(site.code + 'a') - 0.5) * 2 * spread[0], anchor[1] + (unit(site.code + 'o') - 0.5) * 2 * spread[1]];
  };
  /** Разстояние в км по права линия. */
  V.km = (a, b) => {
    const R = 6371, r = Math.PI / 180;
    const dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const ROAD = 1.35; // пътят е по-дълъг от правата линия
  const KMH = 24; // средна градска скорост с паркиране

  // ---------------------------------------------------------------- Автомобили
  const VEH = [
    // id, име, рег. №, марка и модел, вид, година, регион, шофьор по подразбиране, пробег
    ['bus03', 'Бус 03', 'СВ 6214 ВК', 'Renault Trafic', 'van', 2021, 'sof-w', 'boris', 96420],
    ['bus05', 'Бус 05', 'СВ 3087 НТ', 'Ford Transit Custom', 'van', 2022, 'sof-e', 'ivaylo', 71880],
    ['bus07', 'Бус 07', 'СВ 4127 КМ', 'Ford Transit Custom', 'van', 2022, 'sof-w', 'georgi', 84210],
    ['bus09', 'Бус 09', 'СВ 9356 ТА', 'Renault Trafic', 'van', 2020, 'sof-w', null, 132650],
    ['bus12', 'Бус 12', 'СВ 5741 РС', 'Volkswagen Transporter', 'van', 2021, 'sof-w', 'kalin', 118850],
    ['bus15', 'Бус 15', 'РВ 2268 НК', 'Renault Trafic', 'van', 2021, 'pld', 'ivan', 102300],
    ['bus18', 'Бус 18', 'СТ 4471 АМ', 'Peugeot Expert', 'van', 2019, 'sz', 'dimitar', 151200],
    ['bus21', 'Бус 21', 'В 7713 КР', 'Ford Transit Custom', 'van', 2023, 'vna', 'krasimir', 48900],
    ['bus24', 'Бус 24', 'А 1559 МТ', 'Peugeot Expert', 'van', 2020, 'bgs', 'vasil', 129400],
    ['bus27', 'Бус 27', 'Р 6032 ВС', 'Renault Trafic', 'van', 2019, 'rse', 'plamen', 163750],
    ['bus30', 'Бус 30', 'ЕН 3840 ВТ', 'Volkswagen Transporter', 'van', 2022, 'plv', 'hristo', 77520],
    ['car01', 'Лек 01', 'СВ 1290 НМ', 'Toyota Corolla', 'car', 2023, 'sof-e', null, 38140],
    ['car02', 'Лек 02', 'СВ 8805 КТ', 'Dacia Logan', 'car', 2021, 'sof-w', null, 89960],
  ];
  const NOTE = {
    bus09: 'Резервен бус. В сервиз след щета от 24.11.2026; очаква се да излезе на 08.12.2026.',
    car01: 'Служебен автомобил на офиса. Ползва се без сканиране на QR кода, затова шофьорът не се знае.',
    car02: 'Споделен автомобил: доставка на консумативи и замествания. Шофьорът се определя от QR кода в колата.',
  };
  // Срокове: [ГО, Каско, ГТП, винетка]; останалите се изчисляват. Близките до демо датата (03.12.2026) са нарочни.
  const DUE = {
    bus03: ['2027-04-18', '2027-04-18', '2027-06-02', '2027-03-11'], bus05: ['2027-02-09', '2027-02-09', '2026-12-15', '2027-05-20'],
    bus07: ['2027-03-01', '2027-03-01', '2027-08-14', '2027-02-27'], bus09: ['2027-01-24', '2027-01-24', '2027-05-30', '2027-01-19'],
    bus12: ['2027-06-30', '2026-12-22', '2027-07-08', '2027-06-30'], bus15: ['2027-05-12', '2027-05-12', '2027-09-21', '2027-04-02'],
    bus18: ['2027-01-17', '2027-01-17', '2027-03-26', '2027-01-30'], bus21: ['2027-09-05', '2027-09-05', '2028-04-11', '2027-08-16'],
    bus24: ['2027-02-22', '2027-02-22', '2027-04-09', '2027-02-14'], bus27: ['2026-11-28', '2027-03-14', '2027-02-03', '2027-03-14'],
    bus30: ['2027-07-19', '2027-07-19', '2027-10-27', '2027-07-01'], car01: ['2027-05-03', '2027-05-03', '2028-02-15', '2026-12-31'],
    car02: ['2027-04-25', null, '2027-01-12', '2027-04-25'],
  };
  const LEASE = { bus05: '2027-06-30', bus07: '2027-09-30', bus21: '2028-03-31', bus30: '2027-12-31', car01: '2028-05-31' };
  const INSURER = (id) => (hash(id) % 2 ? 'Орбита Застраховане АД' : 'Сигма Иншурънс АД');
  // Последно обслужване: [дата, км]. Интервал: 20 000 км за бусовете, 15 000 км за леките, или 12 месеца.
  const LAST_SERVICE = {
    bus03: ['2026-05-14', 81200], bus05: ['2026-07-02', 60100], bus07: ['2026-03-19', 69400], bus09: ['2026-01-27', 118900],
    bus12: ['2026-02-10', 100000], bus15: ['2026-06-23', 88900], bus18: ['2025-12-18', 133600], bus21: ['2026-09-08', 40200],
    bus24: ['2026-04-07', 114100], bus27: ['2026-08-11', 150900], bus30: ['2026-10-05', 71000], car01: ['2026-06-09', 30200], car02: ['2026-09-29', 80100],
  };
  DATA.vehicles = VEH.map(([id, name, plate, model, kind, year, region, driver, km]) => ({
    id, name, plate, model, kind, year, region, driver, km,
    gps: `GPS тракер · № ${String(860000 + (hash(id) % 99999)).padStart(6, '0')}`,
    vin: `WF0X${String(hash(id + 'vin')).slice(0, 9)}…`,
    note: NOTE[id] || '',
    service: { km: kind === 'van' ? 20000 : 15000, months: 12, last: { date: LAST_SERVICE[id][0], km: LAST_SERVICE[id][1] } },
    docs: [
      { type: 'go', to: DUE[id][0], by: INSURER(id + 'go'), no: `ГО-${String(hash(id + 'g')).slice(0, 8)}` },
      DUE[id][1] ? { type: 'kasko', to: DUE[id][1], by: INSURER(id + 'k'), no: `КС-${String(hash(id + 'k')).slice(0, 8)}` } : null,
      { type: 'gtp', to: DUE[id][2], by: 'Пункт за технически преглед', no: '' },
      { type: 'vignette', to: DUE[id][3], by: 'Годишна електронна винетка', no: '' },
      { type: 'tax', to: '2027-06-30', by: 'Данък МПС за 2026 г. — платен', no: '' },
      LEASE[id] ? { type: 'leasing', to: LEASE[id], by: 'Примо Лизинг ЕАД', no: `Л-${String(hash(id + 'l')).slice(0, 6)}` } : null,
    ].filter(Boolean),
  }));
  DATA.vehicleById = {};
  DATA.vehicles.forEach((v) => { DATA.vehicleById[v.id] = v; });
  V.vehicle = (id) => DATA.vehicleById[id] || null;
  V.vehicleOfEmp = (emp) => DATA.vehicles.find((v) => v.driver === emp) || null;
  V.DOC_TYPES = { go: 'Гражданска отговорност', kasko: 'Каско', gtp: 'Технически преглед (ГТП)', vignette: 'Винетка', tax: 'Данък МПС', leasing: 'Лизингов договор' };

  // ---------------------------------------------------------------- Сервиз, щети
  const WS = 'Сервиз Транзит Юг';
  DATA.serviceLog = [];
  DATA.vehicles.forEach((v) => {
    DATA.serviceLog.push({ veh: v.id, date: v.service.last.date, km: v.service.last.km, kind: 'Обслужване', text: 'Годишно обслужване: масло, филтри, проверка на спирачките', where: WS, cost: v.kind === 'van' ? 312 + (hash(v.id) % 90) : 224 + (hash(v.id) % 60) });
    if (v.id !== 'bus09') DATA.serviceLog.push({ veh: v.id, date: D.add('2026-11-09', hash(v.id) % 14), km: v.km - 900 - (hash(v.id + 't') % 1400), kind: 'Гуми', text: 'Смяна на зимни гуми и баланс', where: 'Гуми Експрес', cost: 64 });
  });
  DATA.serviceLog.push(
    { veh: 'bus12', date: '2026-11-24', km: 118020, kind: 'Ремонт', text: 'Смяна на предни накладки и дискове', where: WS, cost: 286 },
    { veh: 'bus07', date: '2026-10-06', km: 80140, kind: 'Ремонт след щета', text: 'Смяна на предно стъкло (щета ЩТ-2026-031, Каско)', where: 'Авто Стъкла Сердика', cost: 640 },
    { veh: 'bus27', date: '2026-10-20', km: 160800, kind: 'Ремонт', text: 'Смяна на съединител', where: 'Сервиз Дунав', cost: 920 },
    { veh: 'bus09', date: '2026-11-25', km: 132650, kind: 'Ремонт след щета', text: 'Задна броня и врата: огледът от Каско е приет, ремонтът е започнат', where: WS, cost: null, open: true },
  );
  DATA.serviceLog.sort((a, b) => (a.date < b.date ? 1 : -1));
  // Щети: шофьорът се определя от сесиите (кой е сканирал QR кода в колата по това време).
  DATA.damages = [
    { id: 'ЩТ-2026-044', veh: 'bus09', date: '2026-11-24', at: '13:40', where: 'гр. София, ул. „Пиротска“ (паркиране)', text: 'Удар в задната броня и задната лява врата при паркиране', state: 'repair', claim: 'КЩ-2026-01844 (Каско)', estimate: 1180, photos: 4 },
    { id: 'ЩТ-2026-046', veh: 'bus03', date: '2026-11-27', at: '10:15', where: 'гр. София, бул. „Сливница“ 182', text: 'Одраскана дясна плъзгаща врата', state: 'new', claim: 'чака оглед от застрахователя', estimate: null, photos: 2 },
    { id: 'ЩТ-2026-041', veh: 'car02', date: '2026-11-12', at: '15:05', where: 'гр. София, ж.к. „Люлин 5“', text: 'Счупено дясно огледало', state: 'fixed', claim: 'без Каско — платено от фирмата', estimate: 95, photos: 1 },
    { id: 'ЩТ-2026-031', veh: 'bus07', date: '2026-10-02', at: '09:30', where: 'АМ „Тракия“, км 27', text: 'Пукнато предно стъкло от камък', state: 'fixed', claim: 'КЩ-2026-01377 (Каско) — изплатена', estimate: 640, photos: 3 },
  ];
  V.DAMAGE_STATE = { new: ['Заведена · чака оглед', 'warn'], repair: ['В ремонт', 'info'], fixed: ['Отремонтирана', 'ok'] };

  // ---------------------------------------------------------------- Сесии на шофьорите (QR кодът в колата)
  // method: qr — сканиран QR код в автомобила; none — пътуване без сканиране (шофьорът не е известен)
  DATA.driverSessions = [];
  const S = (veh, emp, date, from, to, method) => DATA.driverSessions.push({ veh, emp, date, from: T.p(from), to: to == null ? null : T.p(to), method });
  const WORKDAYS = ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
  DATA.vehicles.filter((v) => v.driver).forEach((v) => {
    WORKDAYS.forEach((d) => {
      if (v.id === 'bus12' && d === '2026-11-24') return;
      const a = 7 * 60 + 30 + (hash(v.id + d) % 25);
      S(v.id, v.driver, d, T.f(a), d === D.today() ? null : T.f(15 * 60 + 40 + (hash(v.id + d + 'e') % 70)), 'qr');
    });
  });
  S('bus07', 'georgi', '2026-10-02', '07:41', '16:12', 'qr'); // денят на щетата ЩТ-2026-031
  S('bus09', 'kalin', '2026-11-24', '07:52', '15:10', 'qr'); // Бус 12 беше в сервиз; Калин кара резервния бус
  S('car02', null, '2026-11-12', '14:20', '16:05', 'none');
  S('car02', null, '2026-11-28', '14:10', '15:20', 'none');
  S('car02', 'stoyan', '2026-12-01', '09:10', '12:40', 'qr');
  S('car02', 'elena', '2026-12-01', '13:30', '16:05', 'qr');
  S('car02', 'martin', '2026-12-02', '08:20', '11:00', 'qr');
  S('car01', null, '2026-12-02', '08:40', '17:55', 'none');
  S('car01', null, '2026-12-03', '09:05', null, 'none');
  DATA.driverSessions.sort((a, b) => (a.date === b.date ? b.from - a.from : a.date < b.date ? 1 : -1));
  V.sessionsOf = (vehId) => DATA.driverSessions.filter((s) => s.veh === vehId);
  /** Кой е карал автомобила в даден момент (сесия или null). minute — минути от полунощ. */
  V.driverAt = (vehId, date, minute) => V.sessionsOf(vehId).find((s) => s.date === date && s.from <= minute && (s.to == null || minute <= s.to)) || null;
  V.DRIVER_METHOD = { qr: 'QR кодът в колата', none: 'няма сканиран QR' };

  // ---------------------------------------------------------------- Сигнали от GPS (в продукта — правила върху данните на доставчика)
  DATA.fleetEvents = [
    { veh: 'bus05', date: '2026-12-03', at: '10:12', kind: 'speed', text: 'Скорост 78 км/ч при ограничение 50', where: 'бул. „Цариградско шосе“' },
    { veh: 'car01', date: '2026-12-02', at: '21:40', kind: 'offhours', text: 'Запалване извън работно време', where: 'местоположението не се записва (режим „поверителност“)' },
    { veh: 'bus24', date: '2026-12-03', at: '08:55', kind: 'idle', text: 'Работа на място с включен двигател 24 мин', where: 'гр. Бургас, ж.к. „Лазур“' },
  ];
  V.FLEET_EVENT = { speed: ['Скорост', 'danger'], offhours: ['Извън работно време', 'warn'], idle: ['Работа на място', 'muted'], zone: ['Забранена зона', 'danger'] };
  V.fleetEventsOn = (date) => DATA.fleetEvents.filter((e) => e.date === date);

  // ---------------------------------------------------------------- Срокове и сервиз (правила)
  const days = (a, b) => Math.round((D.parse(b) - D.parse(a)) / 86400000);
  /** Състояние на срок спрямо днес: expired (изтекъл), soon (до 30 дни включително), ok. */
  V.docState = (to, today = D.today()) => { const n = days(today, to); return n < 0 ? 'expired' : n <= 30 ? 'soon' : 'ok'; };
  V.DOC_STATE = { expired: ['Изтекъл', 'danger', 'alert'], soon: ['Изтича скоро', 'warn', 'clock'], ok: ['Валиден', 'ok', 'checkCircle'] };
  /** Следващото обслужване: по километри или по дата — което настъпи първо. */
  V.serviceDue = (veh, today = D.today()) => {
    const atKm = veh.service.last.km + veh.service.km;
    const kmLeft = atKm - veh.km;
    const date = D.add(veh.service.last.date, Math.round(veh.service.months * 30.44));
    const daysLeft = days(today, date);
    const state = kmLeft < 0 || daysLeft < 0 ? 'expired' : kmLeft <= 2000 || daysLeft <= 30 ? 'soon' : 'ok';
    return { atKm, kmLeft, date, daysLeft, state, by: kmLeft <= 2000 && (daysLeft > 30 || kmLeft / 2000 < daysLeft / 30) ? 'km' : 'date' };
  };
  /** Всички срокове на автомобил, най-близкият първи: документите и сервизът. */
  V.vehicleDeadlines = (veh, today = D.today()) => {
    const out = veh.docs.filter((d) => d.type !== 'tax').map((d) => ({ key: d.type, label: V.DOC_TYPES[d.type], to: d.to, state: V.docState(d.to, today), daysLeft: days(today, d.to) }));
    const s = V.serviceDue(veh, today);
    out.push({ key: 'service', label: 'Обслужване', to: s.date, state: s.state, daysLeft: s.daysLeft, kmLeft: s.kmLeft, by: s.by });
    const rank = { expired: 0, soon: 1, ok: 2 };
    return out.sort((a, b) => rank[a.state] - rank[b.state] || (a.key === 'service' && a.by === 'km' ? -1 : b.key === 'service' && b.by === 'km' ? 1 : a.daysLeft - b.daysLeft));
  };
  /** Сроковете, които изискват внимание (изтекли или до 30 дни), за всички автомобили. */
  V.fleetDue = (today = D.today()) => DATA.vehicles.flatMap((v) => V.vehicleDeadlines(v, today).filter((d) => d.state !== 'ok').map((d) => ({ ...d, veh: v.id })))
    .sort((a, b) => (a.state === b.state ? a.daysLeft - b.daysLeft : a.state === 'expired' ? -1 : 1));

  // ---------------------------------------------------------------- Денят на автомобила: маршрут от графика + симулирана GPS следа
  V.VEH_STATE = { moving: ['В движение', 'info', 'truck'], onsite: ['На обект', 'ok', 'pin'], parked: ['Паркиран', 'muted', 'stop'], service: ['В сервиз', 'warn', 'settings'] };
  const REGIONAL = { bus15: 'moving', bus18: 'parked', bus21: 'onsite', bus24: 'moving', bus27: 'parked', bus30: 'moving' };
  const FINISHED = ['verified', 'verified_exc', 'review', 'rejected', 'disputed'];
  /** Сверка между GPS и системата за една спирка. gps: visited | here | ahead; st: статус на посещението. */
  V.reconcile = (gps, st) => {
    if (st === 'not_done') return { label: 'Неизпълнено', kind: 'danger', icon: 'xCircle' };
    if (FINISHED.includes(st) || st === 'in_progress') {
      if (gps === 'ahead') return { label: 'Отчетено, без спиране на автомобила при обекта', kind: 'review', icon: 'eye', flag: true };
      const s = V.STATUS[st];
      return { label: s[0], kind: s[1], icon: V.statusIcon(st) };
    }
    if (gps === 'visited') return { label: 'Автомобилът е спрял, посещението не е отчетено', kind: 'warn', icon: 'alert', flag: true };
    if (gps === 'here') return { label: 'Автомобилът е при обекта', kind: 'info', icon: 'pin' };
    return { label: 'Предстои', kind: 'muted', icon: 'calendar' };
  };
  /** Минутата „сега“ за GPS данните на дадена дата: демо часът за днес, край на деня за минала дата, −1 за бъдеща. */
  V.fleetNow = (date) => (date === D.today() ? T.p(V.CONFIG.fleetNow) : date < D.today() ? 24 * 60 : -1);
  /**
   * Денят на автомобила. Връща { veh, date, now, session, driver, stops[], state, pos, speed, kmToday, track[], ahead[], note }.
   * stops: посещенията от графика на шофьора по ред, с план, GPS пристигане/тръгване, статус в системата и сверка.
   */
  V.fleetDay = (vehId, date = D.today()) => {
    const veh = V.vehicle(vehId);
    const now = V.fleetNow(date);
    const session = now >= 0 ? V.driverAt(vehId, date, Math.min(now, 24 * 60 - 1)) || V.sessionsOf(vehId).find((s) => s.date === date && s.from <= now) || null : null;
    const driver = session ? session.emp : null;
    const out = { veh, date, now, session, driver, stops: [], state: 'parked', pos: V.GEO.base, speed: 0, kmToday: 0, track: [], ahead: [], note: '' };
    if (vehId === 'bus09') return Object.assign(out, { state: 'service', pos: V.GEO.workshop, note: 'В сервиз — не участва в графика.' });
    if (!isSofia(veh.region)) {
      const c = V.GEO.city[V.region(veh.region).city];
      const st = REGIONAL[vehId] || 'parked';
      return Object.assign(out, { state: st, pos: [c[0] + (unit(vehId + 'la') - 0.5) * 0.03, c[1] + (unit(vehId + 'lo') - 0.5) * 0.04], speed: st === 'moving' ? 22 + (hash(vehId) % 25) : 0, kmToday: 31 + (hash(vehId + date) % 70), note: 'Регионът няма дневен график в прототипа: виждат се позицията и километрите, без сверка с посещенията.' });
    }
    if (vehId === 'car01') return Object.assign(out, { state: 'moving', pos: [42.6868, 23.3402], speed: 31, kmToday: 23, track: [V.GEO.base, [42.676, 23.37], [42.6868, 23.3402]], note: 'Служебен автомобил без маршрут в графика.' });
    if (!driver || !V.empDay) { out.track = []; return out; }
    const visits = V.empDay(driver, date);
    let prev = V.GEO.base, prevDep = null, km = 0;
    visits.forEach((v, i) => {
      const geo = V.siteGeo(V.site(v.code));
      const legKm = V.km(prev, geo) * ROAD;
      const travel = Math.max(6, Math.round((legKm / KMH) * 60));
      const delay = (hash(v.id) % 12) + i * 4;
      const arr = prevDep == null ? v.start + delay : Math.max(v.start + delay, prevDep + travel);
      const dwell = Math.round(v.dur * (0.85 + unit(v.id + 'd') * 0.3));
      const dep = arr + dwell;
      const gps = now < 0 || arr > now ? 'ahead' : dep > now ? 'here' : 'visited';
      const st = V.effStatus(v);
      out.stops.push({ v, i, geo, plan: v.start, arr, dep, legKm, gps, st, rec: V.reconcile(gps, st) });
      prev = geo; prevDep = dep;
    });
    if (!out.stops.length) return out;
    const first = out.stops[0];
    const leave = first.arr - Math.max(6, Math.round(((first.legKm / KMH) * 60)));
    out.track = [V.GEO.base];
    if (now < leave) { out.state = 'parked'; out.ahead = [V.GEO.base, ...out.stops.map((s) => s.geo)]; return out; }
    let from = V.GEO.base, fromT = leave;
    for (const s of out.stops) {
      if (now < s.arr) { // на път към спирката
        const f = Math.max(0, Math.min(1, (now - fromT) / Math.max(1, s.arr - fromT)));
        out.pos = [from[0] + (s.geo[0] - from[0]) * f, from[1] + (s.geo[1] - from[1]) * f];
        km += s.legKm * f;
        out.state = 'moving'; out.speed = 26 + (hash(s.v.id + 'v') % 18); out.next = s.i;
        out.track.push(out.pos);
        out.ahead = [out.pos, ...out.stops.filter((x) => x.i >= s.i).map((x) => x.geo)];
        out.kmToday = Math.round(km * 10) / 10;
        return out;
      }
      km += s.legKm; out.track.push(s.geo);
      if (now < s.dep) { out.state = 'onsite'; out.pos = s.geo; out.at = s.i; out.since = s.arr; out.ahead = out.stops.filter((x) => x.i >= s.i).map((x) => x.geo); out.kmToday = Math.round(km * 10) / 10; return out; }
      from = s.geo; fromT = s.dep;
    }
    out.state = 'parked'; out.pos = from; out.kmToday = Math.round(km * 10) / 10; out.since = fromT;
    return out;
  };
  /** Всички автомобили за деня — за картата и списъка. */
  V.fleetToday = (date = D.today()) => DATA.vehicles.map((v) => V.fleetDay(v.id, date));
})();
