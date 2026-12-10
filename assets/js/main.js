/* Lux 360 — прототип. Неутрален вход за участниците, страница за водещия (сценарии W1–W5, приложение, портал),
   подсказки за водещия (клавиш G, изключени по подразбиране), маршрути и стартиране. */
(function () {
  'use strict';
  const V = window.V;
  const { D } = V;
  const html = V.html, ic = V.ic;

  // ---------------------------------------------------------------- Сценарии за проверка на структурата (Deliverable 10, §6.10 и §8.2)
  // task = задачата, която водещият казва на участника; state = какво има в началното състояние; steps = очакваният път (само за водещия).
  V.SCENARIOS = [
    { id: 'W1', title: 'Изтичащ договор', device: 'tablet', role: 'manager', start: '/office',
      task: '„Един от договорите с клиент скоро изтича. Намерете кой е и ми кажете кои магазини засяга. После направете така, че работата по него да продължи и догодина.“',
      state: 'Договор Д-2024-003 (Зенит Мобайл, 216 обекта) изтича след 30 дни. Оптики Призма е в гратисен период, Хотел Морска звезда — след него.',
      steps: [
        { t: 'Първи клик: „Днес“ (опашката „Нужно е внимание“) или „Договори › Изтичащи“. И двата пътя са верни.', go: '/office/today?type=contract' },
        { t: 'В детайла вдясно: срок, обхват, какво става без решение. „Отвори договора“.', go: '/office/today?type=contract&sel=contract-c-zenit' },
        { t: 'Страница на договора: таб „Обекти“ (засегнатите обекти, по региони) и таб „Посещения“ (условните след края).', go: '/office/contracts/c-zenit?tab=sites' },
        { t: '„Поднови“ → диалог с ефекта (нова дата, обекти, посещения) → потвърждение.', go: '/office/contracts/c-zenit' },
        { t: 'Проверка: статус „Подновен“, запис в таб „История“, въпросът е изчезнал от „Днес“; „← Назад към „Днес““ връща в опашката.', go: '/office/contracts/c-zenit?tab=history' },
      ] },
    { id: 'W2', title: 'Отсъствие и преразпределяне', device: 'tablet', role: 'manager', start: '/office',
      task: '„Стоян Димитров току-що се обади, че е болен днес и утре. Погрижете се работата му да бъде свършена.“',
      state: 'Няма записано отсъствие. Стоян има 7 посещения днес (едното съвместно с Георги Иванов в Централния клон на Мерида Банк, 08:00) и 6 утре. Има и едно неразпределено посещение по заявка за утре.',
      steps: [
        { t: 'Първи клик: „График“. „Ново отсъствие“ (или „Отсъства“ в реда на Стоян) → днес–утре → запис.', go: '/office/plan/board' },
        { t: 'Панелът вдясно, таб „Засегнати“: посещенията по дни; съвместното е отбелязано „съвместно с Г. Иванов — заменя се само С. Димитров“.', go: '/office/plan/board?panel=impacted' },
        { t: 'Изберете посещения → „Преразпредели избраните“: за всеки служител се вижда натовареност преди → след и застъпвания. Всичко на един човек дава конфликти.', go: null },
        { t: 'Диалогът казва: „Променя се само изпълнителят за тези дати. Планът на обекта не се променя.“ Потвърждение на части (напр. утре → Калин; днес разделено).', go: null },
        { t: 'Проверка: „0 засегнати остават“; въпросът изчезва от „Днес“; в историята на всяко посещение има запис; новият изпълнител го вижда в „График“ на телефона си.', go: '/office/today' },
      ] },
    { id: 'W3', title: 'Промяна на плана на обект', device: 'tablet', role: 'manager', start: '/office',
      task: '„Магазинът на Зенит Мобайл в МОЛ „Изток Парк“ (маг. 112) занапред ще се чисти отвън през седмица, а не всяка седмица. Първият четвъртък от месеца остава както досега. Направете промяната и ми кажете какво ще бъде различно.“',
      state: 'Обект S-001284: 1-ви четвъртък — отвън + отвътре; останалите четвъртъци — отвън. Посещението от 17.12 е преместено ръчно на 16.12 (закрепено).',
      steps: [
        { t: 'Намиране на обекта: поле „Търсене“ („мол 112“, „S-001284“) или „Обекти“ с филтър. Отбележете откъде тръгва участникът.', go: '/office/search?q=S-001284' },
        { t: 'Страница на обекта → таб „План на посещенията“: правилата с думи, преглед за 12 месеца, изпълнител по подразбиране. Отваря се само за четене.', go: '/office/sites/S-001284?tab=plan' },
        { t: '„Промени плана“ → редактор. Промяна на правило Б на „През седмица“. Прегледът вдясно се обновява.', go: '/office/sites/S-001284?tab=plan&edit=1' },
        { t: '„Прегледай промените“: дата на влизане в сила (не със задна дата), нови / променени / премахнати, закрепеното на 16.12 се пази.', go: null },
        { t: 'Запис → обратно в таб „План на посещенията“ („В сила от …“); таб „Посещения“ показва новия списък; таб „История“ — промяната.', go: '/office/sites/S-001284?tab=visits' },
      ] },
    { id: 'W4', title: 'Оспорено посещение', device: 'tablet', role: 'manager', start: '/office',
      task: '„От Зенит Мобайл се обадиха: недоволни са от почистването на 27 ноември в магазина на ул. „Александровска“ 58 в Бургас. Разберете какво е станало и решете какво правим.“',
      state: 'Оплакване ОСП-0041 за посещение S-001233 от 27.11 (престой 12 мин), записано от офиса по обаждане на клиента. Посещението е изключение в справката на Зенит Мобайл.',
      steps: [
        { t: 'Три верни пътя: „Търсене“ („александровска 58“, „S-001233 27.11“, „ОСП-0041“), „Днес“ или „Проверка › Оспорени“.', go: '/office/review?tab=disputed' },
        { t: 'Детайл: причина, кой се е обадил, доказателствата като отделни сигнали (налично / липсва / не се изисква), планирано и реално време.', go: '/office/review?tab=disputed&sel=S-001233_2026-11-27' },
        { t: '„Отвори цялата страница“: Изпълнение → Доказателства → Протокол → Фактуриране → История; връзки към обект, договор, справка.', go: '/office/visits/S-001233_2026-11-27' },
        { t: 'Решение през диалог (отхвърля се / частично / приема се / нужна е информация) с причина и преглед на ефекта върху сумата.', go: null },
        { t: 'Проверка: раздел „Фактуриране“ на посещението и справката на Зенит Мобайл показват ефекта; въпросът е излязъл от опашките.', go: '/office/billing/e-zenit' },
      ] },
    { id: 'W5', title: 'Месечни справки за група от фирми', device: 'laptop', role: 'accountant', start: '/office',
      task: '„Месецът приключи. Подгответе за счетоводството данните за ноември за аптеки Лавандула — клиентът има няколко отделни фирми.“',
      state: 'Група Лавандула: 12 фирми = 12 справки. Пловдив има едно изключение (услуга без цена), Русе е с невалиден ЕИК. Останалите 10 са готови.',
      steps: [
        { t: 'Първи клик: „Фактуриране“ (за счетоводителя това е началният екран). Филтър „Група Лавандула“ → 12 справки с междинна сума.', go: '/office/billing?group=lav' },
        { t: 'Двете справки с проблем личат по статуса и причината под него. „Одобри готовите“ показва кои ще минат и кои не.', go: '/office/billing?group=lav' },
        { t: 'Пловдив → изключение „липсва цена“ → решение на място. Русе → „Коригирай ЕИК“. Превключвателят между фирмите е над справката.', go: '/office/billing/e-lav-pld' },
        { t: '„← Назад към „Фактуриране““ пази филтъра. „Одобри готовите“ → „Експорт за счетоводството“ с преглед на файла (CSV/XML).', go: '/office/billing?group=lav' },
        { t: 'Проверка: всички 12 са „Експортирано“. Ако след това се промени посещение, статусът става „Експортът е остарял“.', go: '/office/billing?group=lav' },
      ] },
    { id: 'F', title: 'Приложение на служителя', device: 'phone', role: null, start: '/field',
      task: '„Вие сте Мартин Колев. Започнете работния си ден и свършете първата задача.“ После: „Следващият магазин е затворен. Какво правите?“; „Вие сте Георги Иванов. Първата Ви задача днес е заедно с колега — направете я.“ (после същото като Стоян Димитров); „Клиент Ви моли да измиете още днес витрина, която е за утре. Опитайте.“',
      state: 'Мартин има 8 посещения днес; първото е в мол (QR код). Георги Иванов и Стоян Димитров имат общо посещение в 08:00 (Мерида Банк, Централен клон). Утрешните не могат да се започнат предварително. Потвърждението с код, QR кодът, местоположението, подписът и часовете са симулирани.',
      steps: [
        { t: 'Първо отваряне: какво записва приложението. После „График“ — денят на служителя.', go: '/field' },
        { t: 'Нормално посещение: пристигане (QR) → чек-лист → потвърждение от клиента → протокол.', go: '/field/visit/S-001284_2026-12-03' },
        { t: 'Неизпълнимо посещение: „Проблем на обекта“ с причина и снимка. В офиса то се появява в „Днес“ и в „Проверка › За преглед“ като „Неизпълнено“.', go: '/field' },
        { t: 'Съвместно посещение: сменете служителя на Георги Иванов (поле „Служител“ над телефона; на телефон — бутон „Демо“). Картата показва „с С. Димитров“. Георги отчита пристигане; после като Стоян Димитров — „Пристигнах и аз“. Чек-листът и потвърждението са общи.', go: '/field' },
        { t: '„Един ден напред“: утрешното посещение не може да се започне преди датата си.', go: '/field' },
        { t: 'Проверка в офиса: страницата на посещението показва изпълнението, доказателствата (вкл. „Пристигане на екипа“) и протокола. Декември още не се фактурира.', go: '/office/visits/S-000401_2026-12-03' },
      ] },
    { id: 'P', title: 'Клиентски портал (по-късен етап)', device: 'laptop', role: null, start: '/portal',
      task: '„Вие отговаряте за магазините на Зенит Мобайл. Намерете протокола за магазина в Бургас от миналата седмица.“ Порталът е етап 2 — проверява се само дали структурата е разбираема.',
      state: 'Портал на Зенит Мобайл: обекти по региони, протоколи, оспорвания, справки. Оспорването през портала е етап 2; в първата версия оплакванията се записват от офиса.',
      steps: [
        { t: 'Обекти по региони → филтър „Бургас“ → обект → протоколи.', go: '/portal' },
        { t: 'Протоколът от 27.11 за ул. „Александровска“ 58 показва оплакването ОСП-0041, записано от офиса — през портала то не може да се подаде втори път.', go: '/portal/protocol/S-001233_2026-11-27' },
        { t: 'Оспорване през портала (етап 2) — на друго посещение: ул. „Богориди“ 61 в Бургас (S-001240), протокол от 02.12 → „Оспори посещението“. В офиса то се появява в „Проверка › Оспорени“ и в „Днес“ с източник „подадено през портала“.', go: '/portal/protocol/S-001240_2026-12-02' },
        { t: 'Смяна на потребителя („Управител на магазин“) → вижда само своя обект.', go: '/portal' },
      ] },
  ];
  const SC = {};
  V.SCENARIOS.forEach((s) => (SC[s.id] = s));

  /** Чисто начало на сценарий: връща само неговата част от състоянието (логиката е във V.resetScenarioState, domain.js)
      и временното състояние на интерфейса за него. id: W1…W5, F (приложение на служителя), P (портал). Връща true, ако id е познат. */
  V.scenarioReset = (rawId) => {
    const id = V.SCENARIO_ALIASES[rawId] || rawId;
    if (!V.resetScenarioState(id)) return false;
    if (id === 'W2') V.U.boardSel = {};
    if (id === 'W3') V.U.planDraft = {};
    if (id === 'F') { V.U.sms = null; V.U.fsheet = null; V.U.fieldTab = 'today'; V.U.qr = {}; V.U.geo = {}; V.U.otp = ''; }
    if (id === 'P') V.U.portal = { role: 'admin', region: '', q: '', period: 'last30', status: '', page: 0, sitePage: 0 };
    V.save();
    return true;
  };
  V.act('scen-reset', (d) => { if (V.scenarioReset(d.id)) { V.render(); V.toast(`${d.id} е върнат в начално състояние`, { kind: 'info' }); } });
  // „Отвори“ не нулира и не показва подсказките: само запомня сценария (за клавиш G) и отваря входа.
  V.act('scen-open', (d) => {
    const sc = SC[d.id];
    V.commit((S) => { S.guide = { scen: sc.id, step: 0, open: false }; if (sc.role) { S.role = sc.role; S.dept = 'win'; } }, { silent: true });
    V.go(sc.start);
  });
  V.act('demo-reset', () => { V.resetDemo('/presenter'); V.toast('Всичко е върнато в начално състояние', { kind: 'info' }); });

  // ---------------------------------------------------------------- Подсказки за водещия (клавиш G; изключени по подразбиране; участникът не вижда нищо, докато не се включат)
  V.toggleGuide = () => { if (!V.S.guide || !V.S.guide.scen) return; V.S.guide.open = !V.S.guide.open; V.save(); V.render(); };
  V.act('guide-toggle', () => V.toggleGuide());
  V.act('guide-close', () => { V.S.guide = { scen: null, step: 0, open: false }; V.save(); V.render(); });
  V.act('guide-step', (d) => { const g = V.S.guide; const sc = SC[g.scen]; g.step = Math.max(0, Math.min(sc.steps.length - 1, g.step + +d.d)); V.save(); V.render(); });
  V.act('guide-go', () => { const g = V.S.guide; const st = SC[g.scen].steps[g.step]; if (st.go) V.go(st.go); });
  V.renderGuide = () => {
    const g = V.S.guide;
    const p = V.path();
    if (!g || !g.scen || !g.open || !SC[g.scen] || p === '/' || p === '/presenter' || p.startsWith('/doc/')) return '';
    const sc = SC[g.scen];
    const st = sc.steps[Math.min(g.step, sc.steps.length - 1)];
    return html`<div class="guide no-print" role="note" aria-label="Подсказки за водещия">
      <div class="guide-h"><b>За водещия · ${sc.id} · ${sc.title}</b><span>${g.step + 1}/${sc.steps.length}</span><button class="icon-btn" data-act="guide-toggle" title="Скрий (G)" aria-label="Скрий подсказките">${ic('chevD')}</button><button class="icon-btn" data-act="guide-close" title="Затвори" aria-label="Затвори подсказките">${ic('x')}</button></div>
      <div class="guide-t">${st.t}</div>
      <div class="guide-a"><button class="btn btn-sm" data-act="guide-step" data-d="-1" ${g.step ? '' : 'disabled'} aria-label="Предишна стъпка">${ic('chevL')}</button>${st.go && V.full() !== st.go ? html`<button class="btn btn-sm" data-act="guide-go">Отиди</button>` : ''}<button class="btn btn-sm btn-primary" data-act="guide-step" data-d="1" ${g.step < sc.steps.length - 1 ? '' : 'disabled'} aria-label="Следваща стъпка">${ic('chevR')}</button></div>
    </div>`;
  };

  // ---------------------------------------------------------------- Вход за участниците (неутрален: без задачи и сценарии)
  V.views.home = () => html`<div class="home">
    <header class="home-h"><div class="home-brand">${V.brandLockup('lockup-lg')}</div><span class="chip chip-proto">${ic('alert')} Прототип</span></header>
    <section class="home-hero">
      <h1>${V.CONFIG.product} — прототип</h1>
      <p>Изберете откъде да влезете. <b>Това не е работещ продукт</b> и <b>не използва реални данни</b>: всички клиенти, обекти, служители, ЕИК и суми са измислени.</p>
      <div class="home-meta">${V.chip('Дата в прототипа: ' + D.long(D.today()), 'info', 'calendar')}</div>
    </section>
    <section class="entry-grid">
      <a class="entry" href="#/office">${ic('monitor')}<span><b>Офис</b><span>ръководител, диспечер, счетоводител, управител · таблет или лаптоп</span></span>${ic('chevR')}</a>
      <a class="entry" href="#/field">${ic('phone')}<span><b>Приложение на служителя</b><span>служител на терен · телефон</span></span>${ic('chevR')}</a>
      <a class="entry" href="#/portal">${ic('globe')}<span><b>Клиентски портал</b> ${V.chip('по-късен етап', 'muted')}<span>представител на клиента · лаптоп или телефон</span></span>${ic('chevR')}</a>
    </section>
    <footer class="home-foot"><span class="muted small">Прототип за проверка на структурата и навигацията.</span><span class="top-spacer"></span><a class="presenter-link" href="#/presenter">За водещия</a></footer>
  </div>`;

  // ---------------------------------------------------------------- Страница за водещия
  const DEV = { tablet: ['tablet', 'Офис · таблет'], phone: ['phone', 'Телефон'], laptop: ['monitor', 'Лаптоп'] };
  V.views.presenter = () => html`<div class="home presenter">
    <header class="home-h"><div class="home-brand">${V.brandLockup('lockup-md')}</div><span class="chip chip-proto">${ic('alert')} Прототип · страница за водещия</span></header>
    <section class="home-hero">
      <h1>За водещия на сесията</h1>
      <p>Тази страница не се показва на участниците. „Нулирай“ връща само частта от данните за съответната задача; „Отвори“ отваря входа за участника, без да нулира и без подсказки.</p>
      <div class="home-meta">
        <label class="presenter-role">Демо роля в офиса: <select data-change="presenter-role" aria-label="Демо роля в офиса">${Object.entries(V.ROLES).map(([k, l]) => html`<option value="${k}" ${V.S.role === k ? 'selected' : ''}>${l}</option>`)}</select></label>
        <button class="btn btn-sm" data-act="demo-reset">${ic('refresh')} Нулирай всичко</button>
        <a class="btn btn-sm btn-ghost" href="#/">${ic('home')} Вход за участниците</a>
      </div>
    </section>
    <section class="scen-list">${V.SCENARIOS.map((s) => html`<article class="scen">
      <div class="scen-top"><span class="scen-id">${s.id}</span><h2>${s.title}</h2><span class="scen-dev">${ic(DEV[s.device][0])} ${DEV[s.device][1]}${s.role ? html` · роля: ${V.ROLES[s.role]}` : ''}</span></div>
      <div class="scen-b"><div><div class="lbl">Задача за участника</div><p>${s.task}</p></div><div><div class="lbl">Начално състояние</div><p>${s.state}</p></div></div>
      <details class="details"><summary>Очакван път (${s.steps.length} стъпки) — само за водещия</summary><ol class="scen-steps">${s.steps.map((st) => html`<li>${st.t}</li>`)}</ol></details>
      <div class="scen-a"><button class="btn btn-sm" data-act="scen-reset" data-id="${s.id}">${ic('refresh')} Нулирай ${s.id}</button><button class="btn btn-sm btn-primary" data-act="scen-open" data-id="${s.id}">${ic('play')} Отвори${s.role ? ` като ${V.ROLES[s.role]}` : ''}</button></div>
    </article>`)}</section>
    <section class="card"><div class="card-h"><h2>${ic('link')} Връзки между задачите</h2></div><div class="card-b"><ul class="plain">${V.SCENARIO_COUPLINGS.map((t) => html`<li>${t}</li>`)}</ul></div></section>
    <section class="card"><div class="card-h"><h2>${ic('info')} Бележки</h2></div><div class="card-b"><ul class="plain">
      <li><b>Навици от сегашната система (Deliverable 11, HT7, HT10, HT11) — нулират се с W2 и F:</b> „Двама души няма да стигнат до обектите си утре следобед — преместете посещенията им; едно от тях клиентът отказа.“ („График“ → „Местене на посещения“ или „Премести“; на страницата на посещението → „Отмени посещението“ с причина); „Това посещение да стане утре при същия човек.“ („Премести“ → ден и служител); „Засега не знаем кой ще го поеме.“ („Върни в неразпределени“); на телефона, Мартин Колев, аптека Лавандула в „Младост 1“: „Свършихте по-малко от планираното — отбележете го и приключете.“ („Коригирай количествата“ → „Приключи“; в офиса разликата е на страницата на посещението и в „Проверка › За преглед“; „Върни за корекция“ връща посещението на служителя).</li>
      <li><b>Допълнителни задачи без нулиране:</b> „Трябва ми магазинът на Зенит Мобайл на ул. „Богориди“ 61 в Бургас: кога е чистен последно и от кого?“ (търсене → обект S-001240 → „Преглед“); „Току-що идвате на работа. С какво ще се заемете най-напред?“ (начален екран; задава се първа, преди всичко друго).</li>
      <li><b>Подсказки за водещия:</b> след „Отвори“ клавиш <b>G</b> показва или скрива очаквания път в ъгъла на екрана. По подразбиране са скрити и участникът не вижда нищо.</li>
      <li><b>Роли:</b> полето „Демо: роля“ в офиса е демо превключвател, а не реален контрол на достъпа. Менюто и началният екран зависят от ролята; диспечерът не вижда цени; управителят само преглежда.</li>
      <li><b>Симулирано в прототипа:</b> SMS и еднократни кодове, местоположение, QR кодове, подписи, часове и отпечатъци на документи. Нищо от тях не е реална проверка.</li>
      <li><b>Автопарк:</b> автомобилите, сроковете, сервизът, щетите и сесиите на шофьорите са измислени; GPS следата е симулирана от дневния график към 11:35. Картата е OpenStreetMap, когато прототипът е отворен локално с интернет; онлайн версията показва схема.</li>
      <li><b>Не е представено:</b> AI асистент, индексации; отдели „Основно почистване“ и „Ежедневно почистване“ (само състояние „по-късен етап“).</li>
    </ul></div></section>
  </div>`;
  V.onChange('presenter-role', (el) => { V.commit((S) => { S.role = el.value; S.dept = el.value === 'owner' ? 'all' : 'win'; }); });

  V.views.notFound = () => html`<div class="home"><section class="home-hero"><h1>Страницата не е намерена</h1><p><a href="#/">Към входа на прототипа</a></p></section></div>`;
  V.views.error = (err) => html`<div class="home"><section class="home-hero"><h1>Грешка в прототипа</h1><p class="mono small">${String(err && err.message ? err.message : err)}</p><p><a href="#/">Към входа</a> · <a href="#/presenter">Страница за водещия (нулиране)</a></p></section></div>`;

  // ---------------------------------------------------------------- Маршрути
  const R = (p, name) => V.route(p, (params) => V.views[name](params));
  R('/', 'home');
  R('/presenter', 'presenter');
  V.redirect('/office', () => V.landingFor(V.S.role));
  V.redirect('/office/plan', () => '/office/plan/board');
  V.redirect('/office/settings', () => '/office/settings/proof');
  V.redirect('/office/board', () => '/office/plan/board'); // стари адреси
  V.redirect('/office/policies', () => '/office/settings/proof');
  V.redirect('/office/x/:what', () => V.landingFor(V.S.role));
  R('/office/today', 'today');
  R('/office/contracts', 'contracts');
  R('/office/contracts/:id', 'contract');
  R('/office/plan/board', 'board');
  R('/office/plan/week', 'week');
  R('/office/plan/absences', 'absences');
  R('/office/review', 'review');
  R('/office/billing', 'billing');
  R('/office/billing/:id', 'statement');
  R('/office/reports', 'reports');
  R('/office/clients', 'clients');
  R('/office/clients/:clientId', 'client');
  R('/office/entities/:entityId', 'entity');
  R('/office/sites', 'sites');
  R('/office/sites/:code', 'site');
  R('/office/visits/:id', 'visit');
  R('/office/people', 'people');
  R('/office/people/:id', 'person');
  R('/office/catalog', 'catalog');
  R('/office/fleet', 'fleet');
  R('/office/fleet/vehicles', 'vehicles');
  R('/office/fleet/vehicles/:id', 'vehicle');
  R('/office/settings/proof', 'policies');
  R('/office/search', 'search');
  R('/field', 'field');
  R('/field/visit/:id', 'fieldVisit');
  R('/field/visit/:id/:step', 'fieldVisit');
  R('/portal', 'portal');
  R('/portal/protocols', 'portalProtocols');
  R('/portal/site/:code', 'portalSite');
  R('/portal/protocol/:id', 'portalProtocol');
  R('/portal/disputes', 'portalDisputes');
  R('/portal/statements', 'portalStatements');
  R('/doc/protocol/:id', 'docProtocol');
  R('/doc/statement/:id', 'docStatement');

  // Началното временно състояние на интерфейса (зададено от модулите при зареждане) — връща се изцяло при „Нулирай всичко“
  const U_INIT = JSON.stringify(V.U);
  V.onReset = () => { V.U = Object.assign(V.freshU(), JSON.parse(U_INIT)); };
  V.render();
})();
