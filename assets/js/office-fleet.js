/* Lux 360 — прототип. Офис: „Автопарк“ (FL-01) — карта с автомобилите и маршрута за деня, регистър на автомобилите, страница на автомобил.
   Картата: подложка от OpenStreetMap, когато прототипът е отворен локално и има интернет; в онлайн версията (артефакт) външни
   изображения не се зареждат, затова под тях винаги е начертана схема на България и София в същата проекция. */
(function () {
  'use strict';
  const V = window.V;
  const { D, T } = V;
  const html = V.html, ic = V.ic, raw = V.raw;
  const DATA = () => V.DATA;
  const q = () => V.query();

  // ---------------------------------------------------------------- Проекция (Web Mercator, както плочките на OpenStreetMap)
  const W = 960, H = 560, TS = 256;
  const wx = (lon, z) => ((lon + 180) / 360) * TS * 2 ** z;
  const wy = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TS * 2 ** z; };
  const view = (center, z) => { const ox = wx(center[1], z) - W / 2, oy = wy(center[0], z) - H / 2; return { z, ox, oy, P: (g) => [wx(g[1], z) - ox, wy(g[0], z) - oy] }; };
  const fit = (pts, maxZ, minZ) => {
    const lat = pts.map((p) => p[0]), lon = pts.map((p) => p[1]);
    const c = [(Math.min(...lat) + Math.max(...lat)) / 2, (Math.min(...lon) + Math.max(...lon)) / 2];
    for (let z = maxZ; z > minZ; z--) {
      const w = wx(Math.max(...lon), z) - wx(Math.min(...lon), z), h = wy(Math.min(...lat), z) - wy(Math.max(...lat), z);
      if (w <= W - 220 && h <= H - 150) return view(c, z);
    }
    return view(c, minZ);
  };
  const path = (vw, pts, close) => pts.map((g, i) => { const [x, y] = vw.P(g); return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); }).join('') + (close ? 'Z' : '');
  const pct = (vw, g) => { const [x, y] = vw.P(g); return { x, y, s: `left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%` }; };
  const inside = (vw, g, m = 0) => { const [x, y] = vw.P(g); return x >= -m && x <= W + m && y >= -m && y <= H + m; };

  // ---------------------------------------------------------------- Схема (подложка без интернет). Геометрията е приблизителна.
  const LL = (arr) => arr.map(([lon, lat]) => [lat, lon]);
  const BG = LL([[22.67, 44.21], [22.99, 43.81], [23.24, 43.83], [23.96, 43.73], [24.65, 43.73], [24.89, 43.70], [25.35, 43.62], [25.97, 43.86], [26.6, 44.05], [27.26, 44.12], [27.7, 43.95], [28.0, 43.85], [28.58, 43.74], [28.6, 43.54], [28.46, 43.36], [28.16, 43.41], [27.95, 43.2], [27.9, 42.87], [27.9, 42.7], [27.73, 42.66], [27.47, 42.49], [27.7, 42.42], [27.76, 42.27], [27.85, 42.17], [28.03, 41.98], [27.52, 41.98], [26.95, 42.0], [26.36, 41.71], [26.12, 41.36], [25.28, 41.24], [25.0, 41.4], [24.5, 41.55], [24.0, 41.47], [23.62, 41.38], [22.94, 41.34], [22.95, 41.62], [22.8, 42.0], [22.36, 42.32], [22.55, 42.55], [22.73, 42.88], [22.95, 43.1], [22.75, 43.25], [22.5, 43.43], [22.36, 43.8], [22.53, 44.0]]);
  const SEA = LL([[28.58, 43.74], [28.6, 43.54], [28.46, 43.36], [28.16, 43.41], [27.95, 43.2], [27.9, 42.87], [27.9, 42.7], [27.73, 42.66], [27.47, 42.49], [27.7, 42.42], [27.76, 42.27], [27.85, 42.17], [28.03, 41.98], [28.6, 41.6], [31, 41.2], [31, 46], [29.6, 45.3], [28.8, 44.6], [28.62, 44.2]]);
  const DANUBE = LL([[22.4, 44.45], [22.67, 44.21], [22.99, 43.81], [23.24, 43.83], [23.96, 43.73], [24.65, 43.73], [24.89, 43.70], [25.35, 43.62], [25.97, 43.86], [26.6, 44.05], [27.26, 44.12], [27.9, 44.3], [28.1, 44.9]]);
  const BG_ROADS = [
    LL([[23.32, 42.7], [24.0, 42.4], [24.75, 42.14], [25.33, 42.2], [25.63, 42.43], [26.0, 42.49], [26.5, 42.48], [27.0, 42.65], [27.46, 42.5]]),
    LL([[23.32, 42.7], [23.79, 42.91], [24.1, 43.03], [24.61, 43.42], [25.3, 43.6], [25.96, 43.85]]),
    LL([[24.1, 43.03], [24.9, 43.05], [25.62, 43.08], [26.3, 43.2], [26.93, 43.27], [27.5, 43.22], [27.91, 43.21]]),
    LL([[27.91, 43.21], [27.88, 42.9], [27.75, 42.68], [27.46, 42.5]]),
    LL([[23.32, 42.7], [23.04, 42.6], [23.1, 42.02], [23.36, 41.4]]),
    LL([[25.62, 43.08], [25.63, 42.43]]),
  ];
  const BG_CITIES = [['София', 42.6977, 23.3219, 1], ['Пловдив', 42.1438, 24.7489, 1], ['Варна', 43.2141, 27.9147, 1], ['Бургас', 42.5048, 27.4626, 1], ['Русе', 43.8356, 25.9657, 1], ['Стара Загора', 42.4258, 25.6345, 1], ['Плевен', 43.417, 24.6067, 1], ['Велико Търново', 43.0757, 25.6172, 0], ['Благоевград', 42.0209, 23.0943, 0], ['Шумен', 43.2712, 26.9361, 0], ['Видин', 43.99, 22.88, 0], ['Хасково', 41.934, 25.555, 0]];
  const SOF = {
    vitosha: [[42.62, 23.2], [42.625, 23.28], [42.615, 23.33], [42.6, 23.36], [42.56, 23.37], [42.52, 23.3], [42.54, 23.19], [42.59, 23.16]],
    parks: [[[42.688, 23.335], [42.684, 23.344], [42.677, 23.346], [42.674, 23.338], [42.681, 23.332]], [[42.675, 23.3], [42.672, 23.312], [42.664, 23.31], [42.666, 23.297]], [[42.705, 23.268], [42.701, 23.28], [42.695, 23.273], [42.699, 23.262]], [[42.66, 23.345], [42.655, 23.356], [42.648, 23.35], [42.652, 23.34]]],
    airport: [[42.7, 23.39], [42.699, 23.44], [42.689, 23.444], [42.69, 23.394]],
    lake: [[42.603, 23.405], [42.6, 23.415], [42.592, 23.413], [42.595, 23.402]],
    ring: [[42.737, 23.255], [42.744, 23.3], [42.74, 23.345], [42.728, 23.4], [42.7, 23.43], [42.668, 23.425], [42.643, 23.41], [42.628, 23.385], [42.623, 23.345], [42.628, 23.3], [42.645, 23.268], [42.668, 23.245], [42.7, 23.24], [42.725, 23.245], [42.737, 23.255]],
    roads: [
      [[42.6955, 23.33], [42.69, 23.341], [42.68, 23.356], [42.668, 23.372], [42.655, 23.395], [42.645, 23.415], [42.635, 23.44]],
      [[42.692, 23.312], [42.682, 23.304], [42.67, 23.291], [42.655, 23.282], [42.63, 23.275]],
      [[42.686, 23.32], [42.672, 23.322], [42.655, 23.321], [42.64, 23.318], [42.615, 23.312]],
      [[42.712, 23.235], [42.708, 23.27], [42.705, 23.29], [42.7, 23.305], [42.697, 23.322]],
      [[42.69, 23.3], [42.68, 23.28], [42.67, 23.262], [42.655, 23.24]],
      [[42.7, 23.335], [42.712, 23.355], [42.725, 23.38], [42.74, 23.42]],
      [[42.706, 23.29], [42.712, 23.26], [42.722, 23.225]],
      [[42.668, 23.372], [42.652, 23.365], [42.638, 23.36], [42.622, 23.372]],
      [[42.692, 23.355], [42.688, 23.38], [42.69, 23.41]],
      [[42.67, 23.33], [42.655, 23.338], [42.638, 23.345], [42.62, 23.35]],
      [[42.697, 23.322], [42.71, 23.32], [42.722, 23.318], [42.75, 23.31]],
      [[42.7, 23.305], [42.69, 23.33], [42.682, 23.33]],
    ],
    iskar: [[42.58, 23.42], [42.62, 23.44], [42.66, 23.445], [42.69, 23.45], [42.72, 23.455], [42.76, 23.47]],
    labels: [['Център', 42.6977, 23.3219], ['Люлин', 42.718, 23.252], ['Младост', 42.646, 23.38], ['Дружба', 42.66, 23.405], ['Надежда', 42.735, 23.298], ['Лозенец', 42.676, 23.32], ['Студентски град', 42.651, 23.343], ['Овча купел', 42.681, 23.252], ['Бояна', 42.645, 23.262], ['Изток', 42.676, 23.352], ['Красно село', 42.684, 23.289], ['Летище София', 42.7015, 23.418], ['Витоша', 42.568, 23.282]],
  };
  const schematic = (vw, area) => {
    if (vw.z <= 9) {
      const cities = BG_CITIES.filter(([, la, lo]) => inside(vw, [la, lo], 40)).map(([n, la, lo, big]) => { const [x, y] = vw.P([la, lo]); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${big ? 4 : 2.6}" class="sch-city"/><text x="${(x + 7).toFixed(1)}" y="${(y + 4).toFixed(1)}" class="sch-lbl ${big ? 'big' : ''}">${n}</text>`; }).join('');
      return `<rect width="${W}" height="${H}" class="sch-bg"/><path d="${path(vw, SEA, true)}" class="sch-sea"/><path d="${path(vw, BG, true)}" class="sch-land"/>`
        + `<path d="${path(vw, DANUBE)}" class="sch-river"/>${BG_ROADS.map((r) => `<path d="${path(vw, r)}" class="sch-hwy"/>`).join('')}${cities}`
        + `<text x="${vw.P([43.62, 28.9])[0].toFixed(0)}" y="${vw.P([43.62, 28.9])[1].toFixed(0)}" class="sch-water-lbl">Черно море</text><text x="${vw.P([44.3, 24.2])[0].toFixed(0)}" y="${vw.P([44.3, 24.2])[1].toFixed(0)}" class="sch-country">Румъния</text><text x="${vw.P([41.25, 24.0])[0].toFixed(0)}" y="${vw.P([41.25, 24.0])[1].toFixed(0)}" class="sch-country">Гърция</text><text x="${vw.P([41.6, 27.0])[0].toFixed(0)}" y="${vw.P([41.6, 27.0])[1].toFixed(0)}" class="sch-country">Турция</text><text x="${vw.P([43.15, 22.2])[0].toFixed(0)}" y="${vw.P([43.15, 22.2])[1].toFixed(0)}" class="sch-country">Сърбия</text>`;
    }
    const labels = SOF.labels.filter(([, la, lo]) => inside(vw, [la, lo], 20)).map(([n, la, lo]) => { const [x, y] = vw.P([la, lo]); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="sch-district">${n}</text>`; }).join('');
    return `<rect width="${W}" height="${H}" class="sch-land-city"/><path d="${path(vw, SOF.vitosha, true)}" class="sch-park mtn"/>${SOF.parks.map((p) => `<path d="${path(vw, p, true)}" class="sch-park"/>`).join('')}`
      + `<path d="${path(vw, SOF.airport, true)}" class="sch-airport"/><path d="${path(vw, SOF.lake, true)}" class="sch-lake"/><path d="${path(vw, SOF.iskar)}" class="sch-river thin"/>`
      + `${SOF.roads.map((r) => `<path d="${path(vw, r)}" class="sch-road-case"/>`).join('')}<path d="${path(vw, SOF.ring)}" class="sch-ring-case"/>`
      + `${SOF.roads.map((r) => `<path d="${path(vw, r)}" class="sch-road"/>`).join('')}<path d="${path(vw, SOF.ring)}" class="sch-ring"/>${labels}`;
  };
  // Плочки: първо копията в assets/tiles (tools/fetch-osm-tiles.mjs; те са и в онлайн версията), иначе — от сървъра на OpenStreetMap,
  // само локално и с интернет. Онлайн версията не зарежда външни изображения: там липсваща плочка остава схема.
  let bundled = null;
  const tileSrc = (z, x, y) => {
    if (!bundled) bundled = new Set(window.V_TILES || []);
    const key = `${z}/${x}/${y}`;
    if (bundled.has(key)) return `assets/tiles/${key}.png`;
    return window.V_HOSTED ? null : `https://tile.openstreetmap.org/${key}.png`;
  };
  const tiles = (vw) => {
    const x0 = Math.floor(vw.ox / TS), x1 = Math.floor((vw.ox + W) / TS), y0 = Math.floor(vw.oy / TS), y1 = Math.floor((vw.oy + H) / TS);
    let s = '', n = 0, all = 0;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { all++; const src = tileSrc(vw.z, tx, ty); if (!src) continue; n++; s += `<image href="${src}" x="${(tx * TS - vw.ox).toFixed(1)}" y="${(ty * TS - vw.oy).toFixed(1)}" width="${TS}" height="${TS}" preserveAspectRatio="none"/>`; }
    vw.tiled = n === all ? 'all' : n ? 'some' : 'none';
    return n ? `<g class="fm-tiles">${s}</g>` : '';
  };

  // ---------------------------------------------------------------- Общи елементи
  const stateChip = (day) => { const s = V.VEH_STATE[day.state]; return V.chip(s[0], s[1], s[2]); };
  const docChip = (state) => { const s = V.DOC_STATE[state]; return V.chip(s[0], s[1], s[2]); };
  const left = (d) => (d.key === 'service' && d.by === 'km' ? (d.kmLeft < 0 ? `просрочено с ${V.num(-d.kmLeft)} км` : `след ${V.num(d.kmLeft)} км`) : d.daysLeft < 0 ? `изтекъл преди ${-d.daysLeft} дни` : d.daysLeft === 0 ? 'изтича днес' : `след ${d.daysLeft} дни · ${D.fmt(d.to)}`);
  const driverLine = (day) => {
    if (day.state === 'service') return html`<span class="muted">не се ползва</span>`;
    if (!day.session) return html`<span class="muted">няма пътуване днес</span>`;
    if (!day.driver) return html`<span class="warn-text">${ic('alert')} шофьорът не е известен — няма сканиран QR</span>`;
    return html`${V.lk.person(day.driver)} <span class="muted small">· QR в колата от ${T.f(day.session.from)}</span>`;
  };
  const siteShort = (v) => { const s = V.site(v.code); return `${V.client(s.clientId).short}, ${s.address}`; };
  const statusLine = (day) => {
    if (day.state === 'service') return 'Сервиз Транзит Юг · очаква се на 08.12.2026';
    if (day.state === 'onsite') { const s = day.stops[day.at]; return s ? `от ${T.f(day.since)} · ${siteShort(s.v)}` : `спрял · ${V.region(day.veh.region).city}`; }
    if (day.state === 'moving') { const s = day.next != null ? day.stops[day.next] : null; return `${day.speed} км/ч${s ? ' · към ' + siteShort(s.v) : ''}`; }
    if (day.stops.length && day.now >= 0 && day.since) return `от ${T.f(day.since)} · след последното посещение`;
    return day.stops.length ? 'на паркинга на фирмата · тръгва по-късно' : 'на паркинга';
  };
  const fleetTabs = (on) => V.linkTabs([[V.href('/office/fleet'), 'Карта', on === 'map'], [V.href('/office/fleet/vehicles'), 'Автомобили', on === 'list', DATA().vehicles.length]]);
  const asOf = () => `GPS данни към ${V.CONFIG.fleetNow} · ${D.fmt(D.today())}`;

  // ---------------------------------------------------------------- Карта
  const mapCard = (days, area, sel) => {
    const selDay = sel ? days.find((d) => d.veh.id === sel) : null;
    let vw;
    if (area === 'bg') vw = view([42.72, 25.45], 7);
    else if (selDay && selDay.stops.length) vw = fit([...selDay.track, ...selDay.stops.map((s) => s.geo), selDay.pos], 13, 11);
    else vw = view([42.684, 23.338], 12);
    const sofiaDays = days.filter((d) => d.veh.region === 'sof-e' || d.veh.region === 'sof-w');
    // Маршрут на избрания автомобил
    let route = '', stopMarks = '';
    if (selDay && area !== 'bg' && selDay.stops.length) {
      if (selDay.track.length > 1) route += `<path d="${path(vw, selDay.track)}" class="fm-track"/>`;
      if (selDay.ahead.length > 1) route += `<path d="${path(vw, selDay.ahead)}" class="fm-ahead"/>`;
      const seen = {};
      stopMarks = selDay.stops.map((s) => { const k = s.geo.join(','); const n = (seen[k] = (seen[k] || 0) + 1) - 1; const p = pct(vw, s.geo); return html`<a class="fm-stop k-${s.rec.kind}" style="${p.s};margin-left:${n * 16}px" href="${V.href('/office/visits/' + s.v.id)}" title="${s.i + 1}. ${T.f(s.plan)} · ${siteShort(s.v)} · ${s.rec.label}">${s.i + 1}</a>`; });
      const b = pct(vw, V.GEO.base);
      stopMarks = html`${stopMarks}<span class="fm-base" style="${b.s}" title="Паркинг на фирмата">Б</span>`;
    }
    // Автомобили
    let marks;
    if (area === 'bg') {
      const c = pct(vw, V.GEO.city['София']);
      marks = html`<a class="fm-veh fm-group up" style="${c.s}" href="${V.href('/office/fleet', { area: 'sofia', v: '' })}" title="Автомобили в София">${ic('truck')} София · ${sofiaDays.length}</a>
        ${days.filter((d) => !sofiaDays.includes(d)).map((d) => { const p = pct(vw, d.pos); return html`<button class="fm-veh up st-${d.state} ${sel === d.veh.id ? 'sel' : ''}" style="${p.s}" data-act="q" data-q="${V.qbtn({ v: d.veh.id })}" title="${d.veh.name} · ${V.VEH_STATE[d.state][0]}">${d.veh.name}</button>`; })}`;
    } else {
      marks = sofiaDays.filter((d) => inside(vw, d.pos, 10)).map((d) => { const p = pct(vw, d.pos); return html`<button class="fm-veh st-${d.state} ${sel === d.veh.id ? 'sel' : ''}" style="${p.s}" data-act="q" data-q="${V.qbtn({ v: sel === d.veh.id ? '' : d.veh.id })}" title="${d.veh.name} · ${V.VEH_STATE[d.state][0]}">${d.veh.name}</button>`; });
    }
    const tileLayer = tiles(vw);
    const credit = vw.tiled === 'none'
      ? html`<span class="fm-credit">Схема за прототипа · в продукта: OpenStreetMap</span>`
      : html`<span class="fm-credit">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">сътрудници на OpenStreetMap</a>${vw.tiled === 'some' ? ' · извън покритието: схема' : ''}</span>`;
    return html`<section class="card fm-card"><div class="card-h"><h2>${ic('pin')} Карта</h2>
        <div class="seg" role="group" aria-label="Обхват на картата">${[['sofia', 'София'], ['bg', 'Цяла България']].map(([k, l]) => html`<button class="seg-i ${area === k ? 'on' : ''}" aria-pressed="${area === k}" data-act="q" data-q="${V.qbtn({ area: k })}">${l}</button>`)}</div>
        ${V.chip(asOf(), 'muted', 'clock')}</div>
      <div class="fmap" aria-label="Карта на автомобилите">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${raw(schematic(vw, area))}${raw(tileLayer)}${raw(route)}</svg>
        ${stopMarks}${marks}${credit}
        <div class="fm-legend">${Object.entries(V.VEH_STATE).map(([k, s]) => html`<span><i class="dot st-${k}"></i>${s[0]}</span>`)}</div>
      </div></section>`;
  };

  const listCard = (days, sel, area) => html`<section class="card fl-list-card"><div class="card-h"><h2>${ic('truck')} Автомобили</h2><span class="small muted">кой кара — от QR кода в колата</span></div>
      <div class="fl-list">${days.map((d) => html`<button class="fl-item ${sel === d.veh.id ? 'sel' : ''}" data-act="q" data-q="${V.qbtn(sel === d.veh.id ? { v: '' } : { v: d.veh.id, area: d.veh.region === 'sof-e' || d.veh.region === 'sof-w' ? (area === 'bg' ? 'sofia' : area) : 'bg' })}" aria-pressed="${sel === d.veh.id}">
        <span class="dot st-${d.state}" aria-hidden="true"></span>
        <span class="fl-main"><span class="fl-name"><b>${d.veh.name}</b> <span class="mono small">${d.veh.plate}</span> ${stateChip(d)}</span>
          <span class="fl-sub">${d.state === 'service' ? 'не се ползва' : d.driver ? V.emp(d.driver).name : d.session ? 'шофьорът не е известен' : 'няма пътуване днес'}${d.state !== 'parked' || d.stops.length ? ' · ' : ''}${d.state !== 'parked' || d.stops.length ? statusLine(d) : ''}</span>
          ${d.stops.length ? html`<span class="fl-sub">${routeSummary(d)}</span>` : ''}</span></button>`)}</div></section>`;

  const routeCounts = (d) => {
    const c = { done: 0, flag: 0, ahead: 0 };
    d.stops.forEach((s) => { if (s.rec.flag) c.flag++; else if (s.rec.kind === 'muted' || s.rec.kind === 'info') c.ahead++; else c.done++; });
    return c;
  };
  const routeSummary = (d) => { const c = routeCounts(d); return html`${d.stops.length} посещения · ${c.done} отчетени${c.flag ? html` · <span class="warn-text">${c.flag} за сверка</span>` : ''} · ${c.ahead} предстоят · ${V.num(d.kmToday, 1)} км`; };

  const routeCard = (d) => {
    const veh = d.veh;
    const c = routeCounts(d);
    const head = html`<div class="card-h"><h2>${ic('truck')} ${veh.name} · <span class="mono">${veh.plate}</span> — днес</h2>${stateChip(d)}
      <a class="btn btn-sm" href="${V.href('/office/fleet/vehicles/' + veh.id)}">${ic('file')} Страница на автомобила</a>
      ${d.driver && V.canView('plan') && d.stops.length ? html`<a class="btn btn-sm" href="${V.href('/office/plan/board', { date: d.date, emp: d.driver })}">${ic('board')} Виж в График</a>` : ''}
      <button class="icon-btn" data-act="q" data-q="${V.qbtn({ v: '' })}" aria-label="Затвори">${ic('x')}</button></div>`;
    const kv = V.kv([
      ['Шофьор', driverLine(d)],
      ['Състояние', html`${stateChip(d)} <span class="small">${statusLine(d)}</span>`],
      ['Изминати днес', `${V.num(d.kmToday, 1)} км (по GPS)`],
      d.stops.length ? ['Маршрут', html`${d.stops.length} посещения: ${c.done} отчетени, ${c.flag} за сверка, ${c.ahead} предстоят`] : null,
      ['Бележка', d.note || veh.note || '—'],
    ]);
    const table = d.stops.length ? html`<div class="table-wrap"><table class="table compact fl-route"><thead><tr><th>#</th><th>План</th><th>GPS: пристигане – тръгване</th><th>Обект</th><th>В системата</th><th>Сверка GPS и отчет</th></tr></thead><tbody>
      ${d.stops.map((s) => html`<tr class="${s.rec.flag ? 'row-flag' : ''}"><td><span class="fm-stop static k-${s.rec.kind}">${s.i + 1}</span></td>
        <td class="nowrap mono">${V.lk.visit(s.v.id, T.f(s.plan))}</td>
        <td class="nowrap mono">${s.gps === 'ahead' ? html`<span class="muted">—</span>` : s.gps === 'here' ? html`${T.f(s.arr)} – <span class="muted">още е там</span>` : `${T.f(s.arr)} – ${T.f(s.dep)}`}</td>
        <td>${V.lk.siteName(V.site(s.v.code))}${V.assigneesOf(s.v).length > 1 ? html` ${V.chip('съвместно', 'violet', 'users')}` : ''}</td>
        <td>${V.statusChip(s.st)}</td><td>${V.chip(s.rec.label, s.rec.kind, s.rec.icon)}</td></tr>`)}</tbody></table></div>
      <p class="small muted fl-explain">${ic('info')} Сверката сравнява спирките на автомобила (GPS) с отчета от приложението. „Автомобилът е спрял, посещението не е отчетено“ — бусът е бил при обекта, но посещението не е приключено. „Отчетено, без спиране на автомобила“ — приключено, преди бусът да е стигнал до обекта. Двете отиват за преглед.</p>`
      : html`<div class="card-b"><p class="muted">${d.note || 'Няма планирани посещения в графика за днес.'}</p></div>`;
    return html`<section class="card fl-route-card" id="route">${head}<div class="card-b">${kv}</div>${table}</section>`;
  };

  const alertsCard = () => {
    const ev = DATA().fleetEvents.filter((e) => e.date >= D.add(D.today(), -1)).sort((a, b) => (a.date + a.at < b.date + b.at ? 1 : -1));
    return html`<section class="card"><div class="card-h"><h2>${ic('alert')} Сигнали</h2><span class="small muted">днес и вчера</span></div>
      <div class="table-wrap"><table class="table compact"><tbody>${ev.map((e) => { const k = V.FLEET_EVENT[e.kind]; const s = V.driverAt(e.veh, e.date, T.p(e.at)); return html`<tr><td class="nowrap mono">${e.date === D.today() ? '' : D.fmtShort(e.date) + ' '}${e.at}</td><td>${V.chip(k[0], k[1])}</td><td><a href="${V.href('/office/fleet/vehicles/' + e.veh)}"><b>${V.vehicle(e.veh).name}</b></a> · ${e.text}<div class="small muted">${e.where} · ${s && s.emp ? V.emp(s.emp).name : 'шофьорът не е известен'}</div></td></tr>`; })}</tbody></table></div>
      <p class="small muted fl-explain">${ic('lock')} Извън работно време позициите не се записват (режим „поверителност“); сигналът идва без местоположение.</p></section>`;
  };
  const dueCard = () => {
    const due = V.fleetDue();
    return html`<section class="card"><div class="card-h"><h2>${ic('calendar')} Срокове до 30 дни</h2><a class="small" href="${V.href('/office/fleet/vehicles')}">Всички автомобили</a></div>
      ${due.length ? html`<div class="table-wrap"><table class="table compact"><tbody>${due.map((d) => html`<tr class="row-link" data-href="${V.href('/office/fleet/vehicles/' + d.veh, { tab: d.key === 'service' ? 'service' : 'docs' })}"><td><a href="${V.href('/office/fleet/vehicles/' + d.veh, { tab: d.key === 'service' ? 'service' : 'docs' })}"><b>${V.vehicle(d.veh).name}</b></a></td><td>${d.label}</td><td class="small">${left(d)}</td><td>${docChip(d.state)}</td></tr>`)}</tbody></table></div>` : html`<div class="card-b muted">Няма срокове в следващите 30 дни.</div>`}</section>`;
  };

  V.views.fleet = () => V.officeShell('fleet', () => {
    const days = V.fleetToday();
    const sel = q().v && V.vehicle(q().v) ? q().v : '';
    const selVeh = sel ? V.vehicle(sel) : null;
    let area = q().area === 'bg' ? 'bg' : 'sofia';
    if (selVeh && !q().area && !(selVeh.region === 'sof-e' || selVeh.region === 'sof-w')) area = 'bg';
    const n = (st) => days.filter((d) => d.state === st).length;
    const todayEv = V.fleetEventsOn(D.today()).length;
    const due = V.fleetDue();
    const selDay = sel ? days.find((d) => d.veh.id === sel) : null;
    return html`${V.pageHead('Автопарк', { sub: html`${DATA().vehicles.length} автомобила · ${asOf()} · в прототипа следата е симулирана; в продукта идва от сегашния GPS доставчик` })}
      ${fleetTabs('map')}
      <div class="grid kpis">
        <div class="kpi"><div class="kpi-l">В движение</div><div class="kpi-v">${n('moving')}</div><div class="kpi-s">по маршрута за деня</div></div>
        <div class="kpi"><div class="kpi-l">На обект</div><div class="kpi-v">${n('onsite')}</div><div class="kpi-s">спрели при обект от графика</div></div>
        <div class="kpi"><div class="kpi-l">Паркирани · в сервиз</div><div class="kpi-v">${n('parked')} · ${n('service')}</div><div class="kpi-s">на паркинга или в сервиза</div></div>
        <div class="kpi ${todayEv + due.length ? 'kpi-warn' : ''}"><div class="kpi-l">Сигнали · срокове</div><div class="kpi-v">${todayEv} · ${due.length}</div><div class="kpi-s">сигнали днес · срокове до 30 дни</div></div>
      </div>
      <div class="grid fl-top">${mapCard(days, area, sel)}${listCard(days, sel, area)}</div>
      ${selDay ? routeCard(selDay) : html`<div class="grid two">${alertsCard()}${dueCard()}</div>`}`;
  });

  // ---------------------------------------------------------------- Регистър на автомобилите
  V.views.vehicles = () => V.officeShell('fleet', () => {
    const days = V.fleetToday();
    return html`${V.pageHead('Автопарк', { sub: `${DATA().vehicles.length} автомобила · срокове, сервиз и щети на едно място` })}
      ${fleetTabs('list')}
      <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Автомобил</th><th>Марка и модел</th><th>Регион</th><th>Шофьор днес</th><th class="num">Пробег</th><th>Днес</th><th>Най-близък срок</th></tr></thead><tbody>
        ${days.map((d) => { const v = d.veh; const n = V.vehicleDeadlines(v)[0]; const href = V.href('/office/fleet/vehicles/' + v.id); return html`<tr class="row-link" data-href="${href}">
          <td><a href="${href}"><b>${v.name}</b></a><div class="mono small">${v.plate}</div></td><td>${v.model}<div class="small muted">${v.year} г. · ${v.kind === 'van' ? 'бус' : 'лек'}</div></td>
          <td class="small">${V.region(v.region).name}</td>
          <td class="small">${d.state === 'service' ? html`<span class="muted">—</span>` : d.driver ? V.lk.person(d.driver) : d.session ? html`<span class="warn-text">не е известен</span>` : html`<span class="muted">${v.id === 'car02' ? 'споделен' : '—'}</span>`}</td>
          <td class="num">${V.num(v.km)} км</td><td>${stateChip(d)}</td>
          <td>${n.state === 'ok' ? html`<span class="small">${n.label} · ${D.fmt(n.to)}</span>` : html`${docChip(n.state)} <span class="small">${n.label} · ${left(n)}</span>`}</td></tr>`; })}</tbody></table></div></section>`;
  });

  // ---------------------------------------------------------------- Страница на автомобил
  const VTABS = [['overview', 'Преглед'], ['docs', 'Документи и срокове'], ['service', 'Сервиз и ремонти'], ['damage', 'Щети'], ['drivers', 'Шофьори']];
  V.views.vehicle = ({ id }) => V.officeShell('fleet', () => {
    const v = V.vehicle(id);
    if (!v) return V.missing('Няма такъв автомобил.');
    const tab = VTABS.some((t) => t[0] === q().tab) ? q().tab : 'overview';
    const day = V.fleetDay(v.id);
    const dl = V.vehicleDeadlines(v);
    const dmg = DATA().damages.filter((x) => x.veh === v.id);
    const svc = DATA().serviceLog.filter((x) => x.veh === v.id);
    const ses = V.sessionsOf(v.id);
    const sd = V.serviceDue(v);
    const warnN = dl.filter((x) => x.state !== 'ok').length;
    const dmgDriver = (x) => { const s = V.driverAt(v.id, x.date, T.p(x.at)); return s && s.emp ? V.lk.person(s.emp) : html`<span class="warn-text">${ic('alert')} не е известен — няма сканиран QR</span>`; };
    let body;
    if (tab === 'overview') {
      body = html`<div class="grid two">
        <section class="card"><div class="card-h"><h2>${ic('truck')} Автомобил</h2></div><div class="card-b">${V.kv([
          ['Рег. №', html`<span class="mono">${v.plate}</span>`], ['Марка и модел', `${v.model} · ${v.year} г.`], ['VIN', html`<span class="mono small">${v.vin}</span>`],
          ['Регион', V.region(v.region).name], ['Шофьор по подразбиране', v.driver ? V.lk.person(v.driver) : v.id === 'car02' ? 'споделен — по QR кода' : '—'],
          ['Пробег', `${V.num(v.km)} км (от GPS)`], ['GPS устройство', v.gps], v.note ? ['Бележка', v.note] : null])}</div></section>
        <div class="stack">
          <section class="card"><div class="card-h"><h2>${ic('pin')} Днес</h2>${stateChip(day)}<a class="btn btn-sm" href="${V.href('/office/fleet', { v: v.id })}">${ic('pin')} Виж на картата</a></div><div class="card-b">${V.kv([
            ['Шофьор', driverLine(day)], ['Състояние', statusLine(day)], ['Изминати днес', `${V.num(day.kmToday, 1)} км`], day.stops.length ? ['Маршрут', routeSummary(day)] : null])}</div></section>
          <section class="card"><div class="card-h"><h2>${ic('calendar')} Срокове</h2>${warnN ? V.chip(`${warnN} за внимание`, 'warn', 'alert') : V.chip('всичко е валидно', 'ok', 'checkCircle')}</div>
            <div class="table-wrap"><table class="table compact"><tbody>${dl.map((x) => html`<tr><td>${x.label}</td><td class="small">${left(x)}</td><td>${docChip(x.state)}</td></tr>`)}</tbody></table></div></section>
        </div></div>`;
    } else if (tab === 'docs') {
      body = html`<section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Документ</th><th>Валиден до</th><th>Остават</th><th>Състояние</th><th>Издаден от</th><th>№</th></tr></thead><tbody>
        ${v.docs.map((d) => { const x = { key: d.type, to: d.to, daysLeft: Math.round((D.parse(d.to) - D.parse(D.today())) / 86400000) }; const st = V.docState(d.to); return html`<tr><td><b>${V.DOC_TYPES[d.type]}</b></td><td class="nowrap">${D.fmt(d.to)}</td><td class="small">${left(x)}</td><td>${docChip(st)}</td><td class="small">${d.by}</td><td class="mono small">${d.no || '—'}</td></tr>`; })}</tbody></table></div>
        <div class="card-b small muted">${ic('bell')} Напомняне 30 дни преди всеки срок до отговорника за автопарка (в продукта — по имейл и в „Нужно е внимание“). ${v.docs.some((d) => d.type === 'kasko') ? '' : 'Автомобилът няма Каско.'}</div></section>`;
    } else if (tab === 'service') {
      body = html`<section class="card"><div class="card-h"><h2>${ic('settings')} Следващо обслужване</h2>${docChip(sd.state)}</div><div class="card-b">${V.kv([
          ['Кога', `при ${V.num(sd.atKm)} км или до ${D.fmt(sd.date)} — което настъпи първо`],
          ['Остават', sd.kmLeft < 0 ? `просрочено с ${V.num(-sd.kmLeft)} км` : `${V.num(sd.kmLeft)} км · ${sd.daysLeft} дни`],
          ['Интервал', `на ${V.num(v.service.km)} км или ${v.service.months} месеца`], ['Последно', `${D.fmt(v.service.last.date)} при ${V.num(v.service.last.km)} км`],
          ['Пробег сега', `${V.num(v.km)} км (от GPS)`]])}</div></section>
        <section class="card"><div class="card-h"><h2>${ic('list')} История</h2></div><div class="table-wrap"><table class="table compact"><thead><tr><th>Дата</th><th class="num">Пробег</th><th>Вид</th><th>Описание</th><th>Сервиз</th><th class="num">Сума</th></tr></thead><tbody>
          ${svc.map((s) => html`<tr><td class="nowrap">${D.fmt(s.date)}</td><td class="num">${V.num(s.km)} км</td><td>${s.open ? V.chip('в ремонт', 'info') : s.kind}</td><td>${s.text}</td><td class="small">${s.where}</td><td class="num">${s.cost == null ? html`<span class="muted">—</span>` : V.price(s.cost)}</td></tr>`)}</tbody></table></div></section>`;
    } else if (tab === 'damage') {
      body = dmg.length ? html`<section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>№</th><th>Кога</th><th>Шофьор</th><th>Какво и къде</th><th>Състояние</th><th>Застраховка</th><th class="num">Оценка</th></tr></thead><tbody>
          ${dmg.map((x) => { const s = V.DAMAGE_STATE[x.state]; return html`<tr><td class="mono small nowrap">${x.id}</td><td class="nowrap">${D.fmt(x.date)} ${x.at}</td><td>${dmgDriver(x)}</td><td>${x.text}<div class="small muted">${x.where} · ${ic('camera')} ${x.photos} снимки</div></td><td>${V.chip(s[0], s[1])}</td><td class="small">${x.claim}</td><td class="num">${x.estimate == null ? html`<span class="muted">—</span>` : V.price(x.estimate)}</td></tr>`; })}</tbody></table></div>
          <div class="card-b small muted">${ic('info')} Шофьорът към щетата се определя от сесиите: кой е сканирал QR кода в колата по това време.</div></section>`
        : html`<section class="card state-card"><div class="card-b"><h1>${ic('checkCircle')} Няма записани щети</h1></div></section>`;
    } else {
      body = html`<section class="card"><div class="table-wrap"><table class="table compact"><thead><tr><th>Дата</th><th>Шофьор</th><th>От – до</th><th>Как е определен</th></tr></thead><tbody>
          ${ses.map((s) => html`<tr><td class="nowrap">${D.fmt(s.date)}</td><td>${s.emp ? V.lk.person(s.emp) : html`<span class="warn-text">не е известен</span>`}</td><td class="nowrap mono">${T.f(s.from)} – ${s.to == null ? 'сега' : T.f(s.to)}</td><td>${s.method === 'qr' ? V.chip(V.DRIVER_METHOD.qr, 'ok', 'qr') : V.chip(V.DRIVER_METHOD.none, 'warn', 'alert')}</td></tr>`)}</tbody></table></div>
          <div class="card-b small muted">${ic('qr')} Шофьорът сканира QR кода в колата с приложението на служителя при тръгване. Без сканиране пътуването се записва, но шофьорът не се знае — при глоба или щета не може да се каже кой е карал.</div></section>`;
    }
    return html`${V.pageHead(html`${v.name} · <span class="mono">${v.plate}</span>`, { back: true, crumbs: [['Автопарк', V.href('/office/fleet')], ['Автомобили', V.href('/office/fleet/vehicles')], [v.name]], chips: stateChip(day), sub: `${v.model} · ${v.year} г. · ${V.region(v.region).name}`, actions: html`<a class="btn" href="${V.href('/office/fleet', { v: v.id })}">${ic('pin')} Виж на картата</a>` })}
      ${V.qtabs('tab', tab, VTABS.map(([k, l]) => [k, l, k === 'docs' ? v.docs.filter((d) => V.docState(d.to) !== 'ok').length || '' : k === 'damage' ? dmg.length || '' : '']))}
      ${body}`;
  });
})();
