/* Lux 360 — прототип. СИНТЕТИЧНИ ДАННИ: всички клиенти, обекти, служители, адреси, ЕИК и суми са измислени.
   Наборът се генерира детерминистично (едни и същи стойности при всяко зареждане). */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const R = V.rng(20261203);
  const rint = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pick = (a) => a[Math.floor(R() * a.length)];
  const r1 = (x) => Math.round(x * 10) / 10;
  const weighted = (pairs) => { let x = R(), acc = 0; for (const [v, w] of pairs) { acc += w; if (x <= acc) return v; } return pairs[pairs.length - 1][0]; };

  // ЕИК (9 цифри) с контролна цифра по алгоритъма на регистър БУЛСТАТ. Префиксът 999 е избран умишлено като демо.
  function eikCheck(d8) {
    let s = 0;
    for (let i = 0; i < 8; i++) s += +d8[i] * (i + 1);
    let r = s % 11;
    if (r === 10) { s = 0; for (let i = 0; i < 8; i++) s += +d8[i] * (i + 3); r = s % 11; if (r === 10) r = 0; }
    return r;
  }
  V.eik = (d8) => d8 + eikCheck(d8);
  V.eikValid = (e) => /^\d{9}$/.test(e) && eikCheck(e.slice(0, 8)) === +e[8];

  const DATA = (V.DATA = {});
  DATA.tenant = { name: V.CONFIG.tenant.name, web: V.CONFIG.tenant.web }; // без измислен ЕИК за реална фирма

  DATA.holidays = {
    '2026-12-24': 'Бъдни вечер', '2026-12-25': 'Рождество Христово', '2026-12-26': 'Рождество Христово',
    '2027-01-01': 'Нова година', '2027-03-03': 'Ден на Освобождението', '2027-04-30': 'Велики петък',
    '2027-05-01': 'Ден на труда; Велика събота', '2027-05-02': 'Великден', '2027-05-03': 'Великден',
    '2027-05-06': 'Гергьовден', '2027-05-24': 'Ден на светите Кирил и Методий', '2027-09-06': 'Ден на Съединението',
    '2027-09-22': 'Ден на Независимостта', '2027-12-24': 'Бъдни вечер', '2027-12-25': 'Рождество Христово', '2027-12-26': 'Рождество Христово',
  };

  // ---------------------------------------------------------------- Каталог услуги, варианти, ценови листи
  DATA.SETUP_MIN = 5;
  DATA.services = {
    win_out: { name: 'Витрини – отвън', unit: 'м²', min: 1.2, price: 0.95 },
    win_in: { name: 'Витрини – отвътре', unit: 'м²', min: 1.0, price: 0.8 },
    signs: { name: 'Рекламни табели и стикери', unit: 'бр.', min: 3, price: 2.5 },
    facade: { name: 'Фасадни стъкла (до 3 м)', unit: 'м²', min: 1.3, price: 1.2 },
    glass_in: { name: 'Вътрешни стъклени прегради', unit: 'м²', min: 1.0, price: 0.85 },
    atm: { name: 'Банкомат и зона пред него', unit: 'бр.', min: 6, price: 4.0 },
    led: { name: 'Почистване на LED екран (по заявка)', unit: 'бр.', min: 10, price: null },
  };
  DATA.variants = {
    out: { name: 'Отвън', short: 'Б', services: ['win_out', 'signs'] },
    inout: { name: 'Отвън + отвътре', short: 'А', services: ['win_out', 'win_in', 'signs'] },
    bank: { name: 'Фасада + банкомат', short: 'Б', services: ['facade', 'atm'] },
    bankfull: { name: 'Фасада + вътрешни прегради + банкомат', short: 'А', services: ['facade', 'glass_in', 'atm'] },
    facade: { name: 'Фасадни стъкла', short: 'Ф', services: ['facade'] },
  };
  DATA.priceLists = {
    base: { name: 'Основна', factor: 1 },
    zenit: { name: 'Зенит Мобайл (Основна −10 %)', factor: 0.9 },
    lav: { name: 'Лавандула (Основна −5 %)', factor: 0.95 },
    merida: { name: 'Мерида Банк (договорна)', factor: 1, overrides: { facade: 1.1, atm: 3.8 } },
  };

  // ---------------------------------------------------------------- Региони, служители
  DATA.regions = [
    { id: 'sof-e', name: 'София – Изток', city: 'София' },
    { id: 'sof-w', name: 'София – Запад', city: 'София' },
    { id: 'pld', name: 'Пловдив', city: 'Пловдив' },
    { id: 'vna', name: 'Варна', city: 'Варна' },
    { id: 'bgs', name: 'Бургас', city: 'Бургас' },
    { id: 'sz', name: 'Стара Загора', city: 'Стара Загора' },
    { id: 'rse', name: 'Русе', city: 'Русе' },
    { id: 'plv', name: 'Плевен', city: 'Плевен' },
  ];
  const STREETS = {
    'sof-e': ['бул. „Цариградско шосе“', 'бул. „Александър Малинов“', 'ж.к. „Младост 1“', 'ж.к. „Дружба 2“', 'бул. „Шипченски проход“', 'ул. „Оборище“', 'бул. „Ситняково“', 'бул. „Самоковско шосе“', 'ул. „Шипка“', 'бул. „Мадрид“'],
    'sof-w': ['бул. „Витоша“', 'ул. „Граф Игнатиев“', 'бул. „Тодор Александров“', 'ул. „Пиротска“', 'бул. „Сливница“', 'ж.к. „Люлин 5“', 'бул. „България“', 'ул. „Алабин“', 'бул. „Христо Ботев“', 'бул. „Константин Величков“'],
    pld: ['ул. „Княз Александър I“', 'бул. „Шести септември“', 'ул. „Иван Вазов“', 'бул. „Марица“', 'ж.к. „Тракия“', 'бул. „Руски“', 'бул. „Христо Ботев“'],
    vna: ['бул. „Сливница“', 'бул. „Приморски“', 'ул. „Цар Симеон I“', 'бул. „Владислав Варненчик“', 'ж.к. „Чайка“', 'бул. „Осми приморски полк“'],
    bgs: ['ул. „Александровска“', 'бул. „Стефан Стамболов“', 'ж.к. „Лазур“', 'ул. „Богориди“', 'бул. „Демокрация“'],
    sz: ['бул. „Цар Симеон Велики“', 'ул. „Генерал Столетов“', 'бул. „Руски“', 'ул. „Цар Иван Шишман“'],
    rse: ['ул. „Александровска“', 'бул. „Липник“', 'бул. „Цар Освободител“', 'ул. „Борисова“'],
    plv: ['ул. „Васил Левски“', 'бул. „Данаил Попов“', 'бул. „Русе“', 'ул. „Дойран“'],
  };
  DATA.employees = [
    { id: 'georgi', name: 'Георги Иванов', mode: 'van', vehicle: 'Бус 07', region: 'sof-w' },
    { id: 'stoyan', name: 'Стоян Димитров', mode: 'walk', region: 'sof-w' },
    { id: 'kalin', name: 'Калин Петков', mode: 'van', vehicle: 'Бус 12', region: 'sof-w' },
    { id: 'elena', name: 'Елена Василева', mode: 'walk', region: 'sof-w' },
    { id: 'martin', name: 'Мартин Колев', mode: 'walk', region: 'sof-e' },
    { id: 'petya', name: 'Петя Николова', mode: 'walk', region: 'sof-e' },
    { id: 'boris', name: 'Борис Христов', mode: 'van', vehicle: 'Бус 03', region: 'sof-w' },
    { id: 'ivaylo', name: 'Ивайло Ненов', mode: 'van', vehicle: 'Бус 05', region: 'sof-e' },
    { id: 'ivan', name: 'Иван Петров', mode: 'van', vehicle: 'Бус 15', region: 'pld' },
    { id: 'krasimir', name: 'Красимир Тодоров', mode: 'van', vehicle: 'Бус 21', region: 'vna' },
    { id: 'vasil', name: 'Васил Ангелов', mode: 'van', vehicle: 'Бус 24', region: 'bgs' },
    { id: 'dimitar', name: 'Димитър Желев', mode: 'van', vehicle: 'Бус 18', region: 'sz' },
    { id: 'plamen', name: 'Пламен Йорданов', mode: 'van', vehicle: 'Бус 27', region: 'rse' },
    { id: 'hristo', name: 'Христо Минчев', mode: 'van', vehicle: 'Бус 30', region: 'plv' },
  ];
  DATA.employees.forEach((e) => { const p = e.name.split(' '); e.short = `${p[0][0]}. ${p[1]}`; });
  DATA.boardLanes = ['georgi', 'stoyan', 'kalin', 'elena', 'martin', 'petya', 'boris', 'ivaylo'];
  const POOL = { 'sof-e': ['martin', 'petya', 'ivaylo'], 'sof-w': ['georgi', 'kalin', 'elena', 'boris'], pld: ['ivan'], vna: ['krasimir'], bgs: ['vasil'], sz: ['dimitar'], rse: ['plamen'], plv: ['hristo'] };

  // ---------------------------------------------------------------- Клиенти, фирми-получатели, договори
  DATA.clients = [
    { id: 'zenit', name: 'Зенит Мобайл ЕАД', short: 'Зенит Мобайл', segment: 'Телекомуникации (верига магазини)', domain: 'zenit-mobile.example', kind: 'shop', role: 'Управител на магазина', color: '#5b21b6' },
    { id: 'merida', name: 'Мерида Банк АД', short: 'Мерида Банк', segment: 'Банка (клонова мрежа)', domain: 'meridabank.example', kind: 'bank', role: 'Управител на клона', color: '#0f766e' },
    { id: 'lav', name: 'Група Лавандула', short: 'Аптеки Лавандула', segment: 'Аптеки (12 дружества)', domain: 'lavandula.example', kind: 'shop', role: 'Ръководител на аптеката', color: '#7c3aed', group: true },
    { id: 'prizma', name: 'Оптики Призма ООД', short: 'Оптики Призма', segment: 'Оптики', domain: 'optiki-prizma.example', kind: 'shop', role: 'Управител на магазина' },
    { id: 'horizont', name: 'Бизнес център Хоризонт АД', short: 'БЦ Хоризонт', segment: 'Офис сгради', domain: 'bc-horizont.example', kind: 'office', role: 'Администратор на сградата' },
    { id: 'stapka', name: 'Обувки Стъпка ЕООД', short: 'Обувки Стъпка', segment: 'Търговия', domain: 'stapka.example', kind: 'shop', role: 'Управител на магазина' },
    { id: 'stranica', name: 'Книжарници Страница ООД', short: 'Книжарници Страница', segment: 'Търговия', domain: 'stranica.example', kind: 'shop', role: 'Управител на книжарницата' },
    { id: 'zvezda', name: 'Хотел Морска звезда ЕООД', short: 'Хотел Морска звезда', segment: 'Хотели', domain: 'morska-zvezda.example', kind: 'shop', role: 'Управител на хотела' },
  ];
  const ent = (id, clientId, name, d8, city, street) => ({ id, clientId, name, eik: V.eik(d8), city, address: `гр. ${city}, ${street}`, email: `fakturi@${DATA.clients.find((c) => c.id === clientId).domain}` });
  DATA.entities = [
    ent('e-zenit', 'zenit', 'Зенит Мобайл ЕАД', '99910112', 'София', 'бул. „Тодор Александров“ 99, ет. 6'),
    ent('e-merida', 'merida', 'Мерида Банк АД', '99910227', 'София', 'бул. „Витоша“ 41'),
    ent('e-prizma', 'prizma', 'Оптики Призма ООД', '99910345', 'Пловдив', 'ул. „Иван Вазов“ 12'),
    ent('e-horizont', 'horizont', 'Бизнес център Хоризонт АД', '99910459', 'София', 'бул. „Цариградско шосе“ 135'),
    ent('e-stapka', 'stapka', 'Обувки Стъпка ЕООД', '99910563', 'Варна', 'бул. „Сливница“ 40'),
    ent('e-stranica', 'stranica', 'Книжарници Страница ООД', '99910678', 'София', 'ул. „Шипка“ 18'),
    ent('e-zvezda', 'zvezda', 'Хотел Морска звезда ЕООД', '99910782', 'Бургас', 'ж.к. „Лазур“, ул. „Морска“ 3'),
  ];
  const LAV_ENT = [
    ['e-lav-sof', 'Аптека Лавандула София ЕООД', 'sof-w', 6, 'София'],
    ['e-lav-mld', 'Аптека Лавандула Младост ЕООД', 'sof-e', 6, 'София'],
    ['e-lav-lul', 'Аптека Лавандула Люлин ЕООД', 'sof-w', 6, 'София'],
    ['e-lav-hq', 'Лавандула Фарма ЕООД', 'sof-e', 4, 'София'],
    ['e-lav-pld', 'Аптека Лавандула Пловдив ЕООД', 'pld', 5, 'Пловдив'],
    ['e-lav-trk', 'Аптека Лавандула Тракия ЕООД', 'pld', 5, 'Пловдив'],
    ['e-lav-vna', 'Аптека Лавандула Варна ЕООД', 'vna', 5, 'Варна'],
    ['e-lav-prm', 'Аптека Лавандула Приморски ЕООД', 'vna', 5, 'Варна'],
    ['e-lav-bgs', 'Аптека Лавандула Бургас ЕООД', 'bgs', 6, 'Бургас'],
    ['e-lav-sz', 'Аптека Лавандула Стара Загора ЕООД', 'sz', 6, 'Стара Загора'],
    ['e-lav-rse', 'Аптека Лавандула Русе ЕООД', 'rse', 5, 'Русе'],
    ['e-lav-plv', 'Аптека Лавандула Плевен ЕООД', 'plv', 5, 'Плевен'],
  ];
  LAV_ENT.forEach(([id, name, region, n, city], i) => {
    const e = ent(id, 'lav', name, '999103' + String(i + 1).padStart(2, '0'), city, `${STREETS[region][i % STREETS[region].length]} ${10 + i * 7}`);
    e.region = region; e.siteCount = n;
    DATA.entities.push(e);
  });
  // Умишлено невалиден ЕИК (грешна контролна цифра) — показва проверката на данните при фактуриране.
  (function () { const e = DATA.entities.find((x) => x.id === 'e-lav-rse'); e.eik = e.eik.slice(0, 8) + ((+e.eik[8] + 3) % 10); e.validEik = V.eik(e.eik.slice(0, 8)); })();

  DATA.contracts = [
    { id: 'c-zenit', no: 'Д-2024-003', clientId: 'zenit', term: 'fixed', start: '2024-01-03', end: '2027-01-02', notice: 30, grace: 30, priceList: 'zenit', payment: '30 дни от датата на фактурата', indexation: 'Веднъж годишно по ИПЦ, до 5 % (последна: 01.03.2026)', billing: 'Месечно, по изпълнени посещения', docs: ['Договор Д-2024-003 (PDF, подписан)', 'Анекс № 1 — нови обекти (PDF)', 'Анекс № 2 — индексация 2026 (PDF)'], ack: 'Клауза за електронно потвърждение: да (чл. 7.4)' },
    { id: 'c-merida', no: 'Д-2022-041', clientId: 'merida', term: 'evergreen', start: '2022-11-01', end: '2027-10-31', renewal: 12, lastRenewal: '2026-11-01', notice: 60, priceList: 'merida', payment: '15 дни', indexation: 'По договаряне', billing: 'Месечно, по изпълнени посещения', docs: ['Договор Д-2022-041 (PDF)'], ack: 'Клауза за електронно потвърждение: да' },
    { id: 'c-lav', no: 'Д-2025-012', clientId: 'lav', term: 'fixed', start: '2025-01-01', end: '2027-12-31', notice: 60, grace: 30, priceList: 'lav', payment: '30 дни', indexation: 'Веднъж годишно по ИПЦ', billing: 'Месечно, отделна справка и фактура за всяко дружество', docs: ['Рамков договор Д-2025-012 (PDF)'], ack: 'Клауза за електронно потвърждение: да' },
    { id: 'c-prizma', no: 'Д-2023-077', clientId: 'prizma', term: 'fixed', start: '2023-12-01', end: '2026-11-30', notice: 30, grace: 30, priceList: 'base', payment: '30 дни', indexation: 'Няма клауза', billing: 'Месечно', docs: ['Договор Д-2023-077 (PDF)'] },
    { id: 'c-horizont', no: 'Д-2025-020', clientId: 'horizont', term: 'fixed', start: '2025-02-01', end: '2027-01-31', notice: 30, grace: 30, priceList: 'base', payment: '30 дни', indexation: 'Веднъж годишно по ИПЦ', billing: 'Месечно', docs: ['Договор Д-2025-020 (PDF)'] },
    { id: 'c-stapka', no: 'Д-2024-019', clientId: 'stapka', term: 'evergreen', start: '2024-04-01', end: '2027-03-31', renewal: 12, lastRenewal: '2026-04-01', notice: 30, priceList: 'base', payment: '30 дни', indexation: 'Няма клауза', billing: 'Месечно', docs: ['Договор Д-2024-019 (PDF)'] },
    { id: 'c-stranica', no: 'Д-2026-002', clientId: 'stranica', term: 'indefinite', start: '2026-02-01', end: null, notice: 60, priceList: 'base', payment: '30 дни', indexation: 'Веднъж годишно по ИПЦ', billing: 'Месечно', docs: ['Договор Д-2026-002 (PDF)'] },
    { id: 'c-zvezda', no: 'Д-2021-008', clientId: 'zvezda', term: 'fixed', start: '2021-07-01', end: '2026-10-31', notice: 30, grace: 30, priceList: 'base', payment: '15 дни', indexation: 'Няма клауза', billing: 'Месечно', docs: ['Договор Д-2021-008 (PDF)'] },
  ];
  DATA.TERM_LABEL = { fixed: 'Срочен (без автоматично подновяване)', evergreen: 'С автоматично подновяване', indefinite: 'Безсрочен' };

  // Индекси (нужни на генератора по-долу)
  DATA.clientById = {}; DATA.clients.forEach((c) => (DATA.clientById[c.id] = c));
  DATA.entityById = {}; DATA.entities.forEach((e) => (DATA.entityById[e.id] = e));
  DATA.contractById = {}; DATA.contracts.forEach((c) => (DATA.contractById[c.id] = c));
  DATA.empById = {}; DATA.employees.forEach((e) => (DATA.empById[e.id] = e));
  DATA.regionById = {}; DATA.regions.forEach((r) => (DATA.regionById[r.id] = r));

  // ---------------------------------------------------------------- Обекти
  DATA.clusters = { 'mall-iztok': { id: 'mall-iztok', name: 'МОЛ „Изток Парк“', region: 'sof-e', radius: 30 } };
  const CODE_RANGE = { zenit: 1101, merida: 401, lav: 2001, prizma: 3101, horizont: 3201, stranica: 3401, stapka: 3501, zvezda: 3601 };
  const CONTACT_NAMES = ['Габриела Стоева', 'Деница Костова', 'Владимир Петков', 'Марияна Илчева', 'Симона Кирова', 'Анета Борисова', 'Емил Василев', 'Йоана Димова', 'Камен Тонев', 'Лора Атанасова', 'Росен Добрев', 'Христина Велева', 'Галя Минкова', 'Ивета Колева', 'Петър Стамов', 'Таня Жекова', 'Мирослава Ганчева', 'Стефан Райков', 'Десислава Пейчева', 'Борислава Цонева', 'Ангел Митев', 'Велина Русева', 'Яна Пашова', 'Огнян Белчев'];

  function planFromSpec(s) {
    const r = [];
    if (s.pattern === 'weekly') r.push({ kind: 'weekly', dow: s.dow, every: 1, variant: s.varB });
    if (s.pattern === 'w1AB') { r.push({ kind: 'nth', nth: [1], dow: s.dow, variant: s.varA }); r.push({ kind: 'weekly', dow: s.dow, every: 1, variant: s.varB }); }
    if (s.pattern === 'm2') r.push({ kind: 'nth', nth: [1, 3], dow: s.dow, variant: s.varB });
    if (s.pattern === 'biweekly') r.push({ kind: 'weekly', dow: s.dow, every: 2, parity: s.parity || 0, variant: s.varB });
    if (s.pattern === 'monthly') r.push({ kind: 'nth', nth: [1], dow: s.dow, variant: s.varA });
    return { rules: r, fifth: 'asRule', holiday: 'prev', window: s.window, crew: s.crew || 1, assignee: s.assignee, second: s.second || null };
  }
  DATA.planFromSpec = planFromSpec;

  const varsFor = (kind) => (kind === 'bank' ? ['bankfull', 'bank'] : kind === 'office' ? ['facade', 'facade'] : ['inout', 'out']);
  function measuresFor(kind) {
    if (kind === 'bank') return { facade: rint(18, 40), glass: rint(8, 26), atm: rint(1, 2) };
    if (kind === 'office') return { facade: rint(40, 60) };
    const out = r1(9 + R() * 17);
    return { out, in: r1(out * (0.75 + R() * 0.25)), signs: rint(0, 3) };
  }
  const PATTERNS = {
    zenit: [['w1AB', 0.2], ['m2', 0.45], ['biweekly', 0.15], ['monthly', 0.2]],
    merida: [['weekly', 0.6], ['w1AB', 0.4]],
    lav: [['m2', 0.5], ['weekly', 0.3], ['biweekly', 0.2]],
    other: [['m2', 0.5], ['weekly', 0.25], ['biweekly', 0.25]],
  };

  DATA.sites = [];
  DATA.siteByCode = {};
  const usedCodes = new Set();
  const contractOf = (clientId) => DATA.contracts.find((c) => c.clientId === clientId);
  const entityOf = (clientId) => DATA.entities.find((e) => e.clientId === clientId);
  let contactIdx = 0;

  function makeSite(o) {
    const client = DATA.clients.find((c) => c.id === o.c);
    const region = DATA.regions.find((r) => r.id === o.r);
    const [varA, varB] = varsFor(client.kind);
    const spec = Object.assign({ pattern: 'm2', dow: 1, varA, varB, window: client.kind === 'bank' ? ['08:00', '09:30'] : client.kind === 'office' ? ['07:00', '08:00'] : ['08:00', '10:00'], crew: 1 }, o.spec || {});
    const name = o.contact ? o.contact.name : CONTACT_NAMES[contactIdx++ % CONTACT_NAMES.length];
    const site = {
      code: o.code, clientId: o.c, entityId: o.e || entityOf(o.c).id, contractId: contractOf(o.c).id, regionId: o.r, city: region.city,
      address: o.addr, cluster: o.cluster || null, m: o.m || measuresFor(client.kind), spec,
      contact: o.contact || { name, role: client.role, phone: `+359 8${rint(7, 9)} *** **${String(rint(10, 99))}`, email: `obekt.${o.code.slice(2)}@${client.domain}` },
      hours: o.hours || (client.kind === 'bank' ? '08:30–17:00' : client.kind === 'office' ? '07:00–20:00' : '09:00–20:00'),
      access: o.access || (client.kind === 'bank' ? 'Звънец за служебен вход; охраната проверява личната карта.' : client.kind === 'office' ? 'Ключ за техническото помещение — при охраната на рецепцията.' : 'Влизане през главния вход; работа отвън преди отваряне.'),
      since: o.since || contractOf(o.c).start, featured: !!o.featured, mallPos: o.mallPos || null,
    };
    site.plan = planFromSpec(spec);
    DATA.sites.push(site);
    DATA.siteByCode[site.code] = site;
    usedCodes.add(site.code);
    return site;
  }

  // Обекти, използвани в сценариите (зададени ръчно)
  const FEATURED = [
    { code: 'S-001284', c: 'zenit', r: 'sof-e', addr: 'МОЛ „Изток Парк“, ет. 1, маг. 112', cluster: 'mall-iztok', m: { out: 18.4, in: 18.4, signs: 2 }, spec: { pattern: 'w1AB', dow: 4, window: ['08:00', '10:00'], assignee: 'martin' }, contact: { name: 'Радина Андонова', role: 'Управител на магазина', phone: '+359 88 *** **12', email: 'r.andonova@zenit-mobile.example' }, hours: '10:00–21:00', access: 'Служебен вход от паркинг Б (ниво −1). Охраната пуска персонал от 07:30.', featured: true, mallPos: [16, 9, 1] },
    { code: 'S-002031', c: 'lav', e: 'e-lav-mld', r: 'sof-e', addr: 'МОЛ „Изток Парк“, ет. 1, маг. 108', cluster: 'mall-iztok', m: { out: 12.6, in: 12.6, signs: 1 }, spec: { pattern: 'weekly', dow: 4, assignee: 'martin' }, hours: '10:00–21:00', access: 'Служебен вход от паркинг Б (ниво −1).', mallPos: [7, 9, 1] },
    { code: 'S-003118', c: 'prizma', r: 'sof-e', addr: 'МОЛ „Изток Парк“, ет. 2, маг. 214', cluster: 'mall-iztok', m: { out: 9.8, in: 9.8, signs: 1 }, spec: { pattern: 'm2', dow: 4, assignee: 'martin' }, hours: '10:00–21:00', access: 'Служебен вход от паркинг Б (ниво −1).', mallPos: [13, 23, 2] },
    { code: 'S-003407', c: 'stranica', r: 'sof-e', addr: 'МОЛ „Изток Парк“, ет. 1, маг. 131', cluster: 'mall-iztok', m: { out: 14.2, in: 14.2, signs: 2 }, spec: { pattern: 'weekly', dow: 4, assignee: 'martin' }, hours: '10:00–21:00', access: 'Служебен вход от паркинг Б (ниво −1).', mallPos: [26, 9, 1] },
    { code: 'S-003505', c: 'stapka', r: 'sof-e', addr: 'МОЛ „Изток Парк“, ет. 2, маг. 207', cluster: 'mall-iztok', m: { out: 11.5, in: 11.5, signs: 1 }, spec: { pattern: 'weekly', dow: 2, assignee: 'martin' }, hours: '10:00–21:00', mallPos: [24, 23, 2] },
    { code: 'S-000437', c: 'merida', r: 'sof-e', addr: 'МОЛ „Изток Парк“, ет. 0, банков офис', cluster: 'mall-iztok', m: { facade: 16, glass: 8, atm: 1 }, spec: { pattern: 'weekly', dow: 1, assignee: 'martin' }, hours: '10:00–19:00', mallPos: [34, 16, 0] },
    { code: 'S-001291', c: 'zenit', r: 'sof-e', addr: 'бул. „Цариградско шосе“ 87', m: { out: 22.5, in: 22.5, signs: 2 }, spec: { pattern: 'weekly', dow: 4, assignee: 'martin' } },
    { code: 'S-000455', c: 'merida', r: 'sof-e', addr: 'клон „Младост“, бул. „Александър Малинов“ 51', m: { facade: 24, glass: 12, atm: 1 }, spec: { pattern: 'weekly', dow: 4, window: ['08:00', '13:00'], assignee: 'martin' } },
    { code: 'S-002057', c: 'lav', e: 'e-lav-mld', r: 'sof-e', addr: 'ж.к. „Младост 1“, бл. 36', m: { out: 10.8, in: 10.8, signs: 1 }, spec: { pattern: 'weekly', dow: 4, window: ['08:00', '14:00'], assignee: 'martin' } },
    { code: 'S-001107', c: 'zenit', r: 'sof-e', addr: 'ж.к. „Дружба 2“, ул. „Обиколна“ 48', m: { out: 15.2, in: 15.2, signs: 1 }, spec: { pattern: 'm2', dow: 4, window: ['08:00', '14:00'], assignee: 'martin' } },
    { code: 'S-000401', c: 'merida', r: 'sof-w', addr: 'Централен клон, бул. „Витоша“ 41', m: { facade: 64, glass: 38, atm: 3 }, spec: { pattern: 'weekly', dow: 4, window: ['08:00', '09:30'], crew: 2, assignee: 'georgi', second: 'stoyan', fixedDur: 90 }, access: 'Работа преди отваряне (08:00–09:30). Пропуски за двама души при охраната.' },
    { code: 'S-003201', c: 'horizont', r: 'sof-e', addr: 'бул. „Цариградско шосе“ 135, вход А', m: { facade: 48 }, spec: { pattern: 'weekly', dow: 4, window: ['07:00', '08:00'], assignee: 'ivaylo' }, access: 'Рано сутрин няма персонал; потвърждение по линк до администратора на сградата.' },
    { code: 'S-001233', c: 'zenit', r: 'bgs', addr: 'ул. „Александровска“ 58', m: { out: 19.0, in: 19.0, signs: 2 }, spec: { pattern: 'weekly', dow: 5, assignee: 'vasil' } },
    { code: 'S-001150', c: 'zenit', r: 'sof-w', addr: 'бул. „Сливница“ 182', m: { out: 21.0, in: 21.0, signs: 2 }, spec: { pattern: 'weekly', dow: 2, assignee: 'boris' } },
  ];
  FEATURED.forEach(makeSite);

  // Генерирани обекти по региони (броевете включват ръчно зададените)
  const COUNTS = {
    zenit: { 'sof-e': 34, 'sof-w': 34, pld: 30, vna: 28, bgs: 24, sz: 22, rse: 22, plv: 22 },
    merida: { 'sof-e': 9, 'sof-w': 9, pld: 7, vna: 6, bgs: 5, sz: 4, rse: 4, plv: 4 },
    prizma: { 'sof-e': 4, 'sof-w': 4, pld: 3, vna: 3, bgs: 2, sz: 1, rse: 1 },
    horizont: { 'sof-e': 3 },
    stranica: { 'sof-e': 3, 'sof-w': 2, pld: 2, vna: 1, bgs: 1 },
    stapka: { 'sof-e': 3, 'sof-w': 3, pld: 2, vna: 2, bgs: 2 },
    zvezda: { bgs: 1 },
  };
  const nextCode = (clientId) => { let n = CODE_RANGE[clientId]; while (usedCodes.has('S-' + String(n).padStart(6, '0'))) n++; return 'S-' + String(n).padStart(6, '0'); };
  const isSofia = (r) => r === 'sof-e' || r === 'sof-w';
  const pools = {};
  function genSite(c, r, e) {
    const client = DATA.clients.find((x) => x.id === c);
    const pattern = weighted(PATTERNS[c] || PATTERNS.other);
    const street = pick(STREETS[r]);
    const addr = client.kind === 'bank' ? `клон, ${street} ${rint(2, 140)}` : client.kind === 'office' ? `${street} ${rint(2, 160)}, сграда ${pick(['Б', 'В', 'Г'])}` : `${street} ${rint(1, 180)}`;
    const dow = isSofia(r) ? rint(1, 3) : rint(1, 5); // в София четвъртък и петък са зададени ръчно (графикът на таблото)
    const assignee = pick(POOL[r]);
    const site = makeSite({ code: nextCode(c), c, e, r, addr, spec: { pattern, dow, assignee, parity: rint(0, 1) } });
    if (isSofia(r)) (pools[c + '|' + r] = pools[c + '|' + r] || []).push(site);
    return site;
  }
  Object.entries(COUNTS).forEach(([c, byRegion]) => {
    Object.entries(byRegion).forEach(([r, n]) => {
      const have = DATA.sites.filter((s) => s.clientId === c && s.regionId === r).length;
      for (let i = have; i < n; i++) genSite(c, r);
    });
  });
  LAV_ENT.forEach(([id, , r, n]) => {
    const have = DATA.sites.filter((s) => s.entityId === id).length;
    for (let i = have; i < n; i++) genSite('lav', r, id);
  });

  // ---------------------------------------------------------------- Днешен и утрешен график за София (дисплей на таблото)
  const ROUTES = {
    '2026-12-03': {
      georgi: { travel: 20, stops: [{ site: 'S-000401', at: '08:00' }, { c: 'merida', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'lav', r: 'sof-w' }, { c: 'stapka', r: 'sof-w' }] },
      stoyan: { travel: 12, stops: [{ site: 'S-000401', at: '08:00' }, { c: 'zenit', r: 'sof-w', at: '09:50' }, { c: 'lav', r: 'sof-w', at: '10:50' }, { c: 'merida', r: 'sof-w', at: '11:45' }, { c: 'prizma', r: 'sof-w', at: '13:15' }, { c: 'zenit', r: 'sof-w', at: '14:10' }, { c: 'stranica', r: 'sof-w', at: '15:05' }] },
      kalin: { travel: 20, stops: [{ c: 'zenit', r: 'sof-w', at: '10:40' }, { c: 'merida', r: 'sof-w', at: '12:00' }, { c: 'lav', r: 'sof-w', at: '13:30' }] },
      elena: { travel: 12, stops: [{ c: 'zenit', r: 'sof-w', at: '08:00' }, { c: 'prizma', r: 'sof-w', at: '09:00' }, { c: 'zenit', r: 'sof-w', at: '10:00' }] },
      martin: { travel: 6, stops: [{ site: 'S-001284', at: '08:00' }, { site: 'S-002031' }, { site: 'S-003118' }, { site: 'S-003407' }, { site: 'S-001291', travel: 18 }, { site: 'S-000455', travel: 15 }, { site: 'S-002057', travel: 12 }, { site: 'S-001107', travel: 15 }] },
      petya: { start: '08:00', travel: 12, stops: [{ c: 'zenit', r: 'sof-e' }, { c: 'lav', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'stranica', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'prizma', r: 'sof-e' }] },
      boris: { start: '08:00', travel: 20, stops: [{ c: 'zenit', r: 'sof-w' }, { c: 'merida', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'lav', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'stapka', r: 'sof-w' }] },
      ivaylo: { travel: 20, stops: [{ site: 'S-003201', at: '07:00' }, { c: 'merida', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'stapka', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }] },
    },
    '2026-12-04': {
      stoyan: { travel: 12, stops: [{ c: 'zenit', r: 'sof-w', at: '08:30' }, { c: 'zenit', r: 'sof-w', at: '09:25' }, { c: 'lav', r: 'sof-w', at: '10:20' }, { c: 'merida', r: 'sof-w', at: '11:15' }, { c: 'stranica', r: 'sof-w', at: '13:00' }, { c: 'prizma', r: 'sof-w', at: '13:55' }] },
      kalin: { travel: 20, stops: [{ c: 'zenit', r: 'sof-w', at: '14:45' }] },
      elena: { start: '08:00', travel: 12, stops: [{ c: 'zenit', r: 'sof-w' }, { c: 'lav', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'merida', r: 'sof-w' }] },
      martin: { start: '08:00', travel: 10, stops: [{ c: 'zenit', r: 'sof-e' }, { c: 'lav', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'merida', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'stranica', r: 'sof-e' }] },
      georgi: { start: '08:00', travel: 20, stops: [{ c: 'merida', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'lav', r: 'sof-w' }, { c: 'merida', r: 'sof-w' }] },
      petya: { start: '08:30', travel: 12, stops: [{ c: 'zenit', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'lav', r: 'sof-e' }, { c: 'prizma', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }] },
      boris: { start: '08:00', travel: 20, stops: [{ c: 'zenit', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }, { c: 'merida', r: 'sof-w' }, { c: 'stapka', r: 'sof-w' }, { c: 'zenit', r: 'sof-w' }] },
      ivaylo: { start: '08:00', travel: 20, stops: [{ c: 'zenit', r: 'sof-e' }, { c: 'merida', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }, { c: 'horizont', r: 'sof-e' }, { c: 'zenit', r: 'sof-e' }] },
    },
  };
  function claim(c, r, date, emp) {
    let site = (pools[c + '|' + r] || []).shift();
    if (!site) site = (pools['zenit|' + r] || []).shift();
    if (!site) throw new Error('Няма свободен обект за ' + c + ' / ' + r);
    site.spec.dow = D.dow(date);
    site.spec.assignee = emp;
    site.spec.parity = ((D.weekIndex(date) % 2) + 2) % 2;
    site.plan = planFromSpec(site.spec);
    return site;
  }
  DATA.sched = [];
  DATA.schedById = {};
  Object.entries(ROUTES).forEach(([date, byEmp]) => {
    Object.entries(byEmp).forEach(([emp, route]) => {
      let t = null;
      route.stops.forEach((stop, i) => {
        const site = stop.site ? DATA.siteByCode[stop.site] : claim(stop.c, stop.r, date, emp);
        const id = site.code + '_' + date;
        let v = DATA.schedById[id];
        if (v) { if (!v.assignees.includes(emp)) v.assignees.push(emp); t = v.start + v.dur; return; }
        const occ = V.occurrenceOn(site.plan, date);
        const variant = occ ? occ.variant : site.spec.varB;
        const dur = V.wallMinutes(site, variant, site.plan);
        const travel = i === 0 ? 0 : stop.travel != null ? stop.travel : route.travel;
        let start = t == null ? T.p(stop.at || route.start || site.plan.window[0]) : t + travel;
        if (stop.at) start = Math.max(start, T.p(stop.at));
        v = { id, kind: 'sched', code: site.code, date, start, dur, variant, assignees: [emp], crew: site.plan.crew || 1 };
        DATA.sched.push(v);
        DATA.schedById[id] = v;
        t = start + dur;
      });
    });
  });
  // Извънредно посещение по заявка, все още без изпълнител (опашка „Неразпределени“)
  (function () {
    const site = DATA.siteByCode['S-001150'];
    const date = '2026-12-04';
    const v = { id: site.code + '_' + date, kind: 'sched', code: site.code, date, start: T.p('10:30'), dur: V.wallMinutes(site, 'inout', site.plan), variant: 'inout', assignees: [], crew: 1, request: 'Извънредно посещение по заявка на клиента (нова витринна подредба) — още няма изпълнител' };
    DATA.sched.push(v);
    DATA.schedById[v.id] = v;
  })();
  // Сутрешното посещение в БЦ Хоризонт вече е приключило (рано сутрин, без персонал: геозона + снимки + линк)
  DATA.schedById['S-003201_2026-12-03'].done = { status: 'verified', start: 7 * 60 + 3, end: 8 * 60 + 6 };

  // ---------------------------------------------------------------- История: ноември 2026 и 01–02.12.2026
  const HIST_FROM = '2026-11-01';
  const HIST_TO = '2026-12-02';
  function mkConfirm(site, pol) {
    const c = site.contact;
    const base = { name: c.name, role: c.role };
    if (pol.confirm === 'otp') return Object.assign({ method: 'otp' }, base);
    if (pol.confirm === 'signature') return Object.assign({ method: 'signature' }, base);
    if (pol.confirm === 'link') return Object.assign({ method: 'link' }, base);
    if (pol.confirm === 'signature_or_link') return Object.assign({ method: R() < 0.78 ? 'signature' : 'link' }, base);
    return null;
  }
  function mkHistory(site, o) {
    const pol = V.policyFor(site, true).eff;
    const est = V.wallMinutes(site, o.variant, site.plan);
    const plannedStart = T.p(site.plan.window[0]) + 15 * rint(0, 3);
    const actualStart = plannedStart + rint(-5, 12);
    let dwell = Math.round(est * (0.86 + R() * 0.24));
    const method = pol.presence === 'qr' ? 'qr' : pol.presence === 'none' ? 'none' : pol.presence === 'geofence_or_qr' && site.cluster ? 'qr' : 'geofence';
    const presence = { method, ok: true, dist: rint(6, 60), acc: rint(5, 22), at: actualStart * 60 + rint(0, 50) };
    let confirm = mkConfirm(site, pol);
    let status = 'verified';
    const reasons = [];
    let photos = pol.photos === 'always' ? rint(1, 3) : 0;
    const roll = R();
    if (roll < 0.008) { status = 'not_done'; reasons.push('Неизпълнено — обектът е затворен (снимка при пристигане)'); dwell = 0; confirm = null; photos = 1; }
    else if (roll < 0.0145) {
      status = 'review';
      const k = rint(0, 2);
      if (k === 0) { reasons.push('Старт извън геозоната (≈ 260 м от обекта)'); presence.ok = false; presence.dist = 260; presence.method = 'geofence'; }
      else if (k === 1) { reasons.push('Липсва потвърждение от клиента'); confirm = null; }
      else reasons.push('Часът на телефона се различава от сървърния с 52 мин');
    } else if (roll < 0.042) {
      status = 'verified_exc';
      const k = rint(0, 2);
      if (k === 0) { dwell = Math.max(5, Math.round(est * 0.36)); reasons.push(`Кратък престой: ${dwell} от ${est} мин`); }
      else if (k === 1) { reasons.push('Без QR: стикерът липсва (въведена причина)'); presence.method = 'geofence'; }
      else { reasons.push('Потвърждение по линк — получено след 26 ч'); confirm = { method: 'link', name: site.contact.name, role: site.contact.role, late: true }; }
    } else if (roll < 0.045) { status = 'rejected'; reasons.push('Отхвърлено при преглед: дублиран запис'); }
    const actualEnd = actualStart + Math.max(dwell, status === 'not_done' ? 5 : dwell);
    if (confirm) {
      if (confirm.method === 'link') { confirm.day = confirm.late ? D.add(o.date, 1) : o.date; confirm.at = Math.min(actualEnd * 60 + 2 * 3600 + rint(0, 3000), 23 * 3600); }
      else { confirm.day = o.date; confirm.at = actualEnd * 60 + rint(20, 90); }
    }
    const assignees = [site.plan.assignee].concat(site.plan.second ? [site.plan.second] : []);
    return { id: site.code + '_' + o.date, kind: 'hist', code: site.code, date: o.date, start: plannedStart, dur: est, variant: o.variant, assignees, status, reasons, actual: { start: actualStart, end: actualEnd }, dwell, presence, confirm, photos };
  }
  DATA.visits = [];
  DATA.sites.forEach((site) => V.expandPlan(site.plan, HIST_FROM, HIST_TO).forEach((o) => DATA.visits.push(mkHistory(site, o))));
  DATA.visitById = {};
  DATA.visits.forEach((v) => (DATA.visitById[v.id] = v));

  // Подредени сценарийни случаи
  const forceClean = (v) => { if (!v) return; v.status = 'verified'; v.reasons = []; v.dwell = Math.max(v.dwell, Math.round(v.dur * 0.92)); v.actual.end = v.actual.start + v.dwell; v.presence.ok = true; if (v.presence.dist > 150) v.presence.dist = 24; if (v.presence.method === 'geofence' && V.site(v.code).cluster) v.presence.method = 'qr'; if (!v.confirm) { const s = V.site(v.code); v.confirm = mkConfirm(s, V.policyFor(s, true).eff); if (v.confirm) { v.confirm.day = v.date; v.confirm.at = v.actual.end * 60 + 40; } } };
  DATA.visits.filter((v) => v.code === 'S-001284' || v.code === 'S-001291' || v.code === 'S-000401').forEach(forceClean);
  (function () {
    const v = DATA.visitById['S-001233_2026-11-27'];
    if (v) { forceClean(v); v.status = 'verified_exc'; v.dwell = 12; v.actual.end = v.actual.start + 12; v.reasons = [`Кратък престой: 12 от ${v.dur} мин`]; if (v.confirm) v.confirm.at = v.actual.end * 60 + 35; }
    const w = DATA.visitById['S-001150_2026-11-17'];
    if (w) { forceClean(w); w.extra = ['led']; }
  })();

  // Сценарийни случаи за проверка и фактуриране (подредени ръчно, за да не зависят от случайните стойности)
  // Посещение от графика може да бъде преместено на друга дата от офиса (V.S.moved). Датата се чете през самото посещение,
  // така че всички екрани виждат едно и също; планираната по график дата остава в plannedDate.
  DATA.sched.forEach((v) => {
    const planned = v.date;
    Object.defineProperty(v, 'plannedDate', { value: planned, enumerable: false });
    Object.defineProperty(v, 'date', { enumerable: true, configurable: true, get() { const m = V.S && V.S.moved && V.S.moved[v.id]; return m ? m.date : planned; } });
  });

  DATA.seeds = {
    disputeVisit: 'S-001233_2026-11-27', // оплакване, записано от офиса (началното състояние е в V.seedDisputes)
    reviewVisit: 'S-000455_2026-11-26', // противоречиви доказателства → „За преглед“
    lavExceptionVisit: 'S-002021_2026-11-19', lavExceptionEntity: 'e-lav-pld', // изключение при фактуриране в едно дружество от групата
    lavInvalidEikEntity: 'e-lav-rse',
    pinnedVisit: 'S-001284_2026-12-16', pinnedSite: 'S-001284',
    unassignedVisit: 'S-001150_2026-12-04',
    absence: { emp: 'stoyan', from: '2026-12-03', to: '2026-12-04', jointVisit: 'S-000401_2026-12-03' },
    contracts: { expiring: 'c-zenit', grace: 'c-prizma', graceExpired: 'c-zvezda' },
  };
  (function () {
    // В група Лавандула остава точно едно изключение при фактуриране (плюс невалидният ЕИК в Русе)
    DATA.visits.filter((v) => v.status === 'review' && V.site(v.code).clientId === 'lav').forEach(forceClean);
    const x = DATA.visitById[DATA.seeds.lavExceptionVisit];
    forceClean(x); x.extra = ['led'];
    // Посещение с противоречиви доказателства: клиентът е потвърдил с код, но пристигането е извън геозоната
    const r = DATA.visitById[DATA.seeds.reviewVisit];
    forceClean(r);
    r.status = 'review';
    r.presence = { method: 'geofence', ok: false, dist: 260, acc: 14, at: r.actual.start * 60 + 20 };
    r.photos = 0;
    r.reasons = ['Противоречиви доказателства: пристигане извън геозоната (≈ 260 м от обекта), а клиентът е потвърдил с еднократен код', 'Няма снимка, която да покаже къде е извършена работата'];
  })();

  // Номера на протоколи по реда на посещенията
  DATA.visits.sort((a, b) => (a.date === b.date ? a.start - b.start || (a.code < b.code ? -1 : 1) : a.date < b.date ? -1 : 1));
  DATA.visits.forEach((v, i) => { v.protocol = 'П-2026-' + (118000 + i); });
  DATA.protoNext = 118000 + DATA.visits.length;

  // Ръчно преместено (закрепено) посещение в плана на S-001284
  DATA.pinned = { 'S-001284': { '2026-12-17': { date: '2026-12-16', note: 'Преместено ръчно от диспечера: инвентаризация в магазина на 17.12', by: 'Диспечер', at: '28.11.2026 14:20' } } };

  // Минало оспорване (решено с доказателствата)
  DATA.pastDisputes = [{ visitId: 'S-001291_2026-11-12', no: 'ОСП-0039', reason: 'Работата не е извършена', by: 'Теодора Маркова', at: '13.11.2026 10:05', status: 'rejected', resolution: 'Доказателства: QR сканиране, престой над минимума и потвърждение с еднократен код от управителя на магазина. Клиентът прие отговора на 13.11.2026.' }];

  DATA.sites.sort((a, b) => (a.code < b.code ? -1 : 1));
})();
