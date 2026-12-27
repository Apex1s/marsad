import { boxAround, isoDay, addDays, days } from '../core/geo.js';
import * as img from '../core/imagery.js';
import { coverOnBoth } from '../core/analysis.js';
import { METHODS, format, judge, loadOptical, loadVessels, compare, opticalReading, updateHistory } from '../core/measure.js';
import { readQuestion } from '../core/ask.js';
import { writeAnswer, limits, longDate } from '../core/report.js';
import { $, $$, esc, safeUrl, shortDate, toast, store, download, lineChart } from './ui.js';
import { CATS, createMap, points, lineOf, nightShape, satelliteShapes } from './map.js';
import * as sv from './services.js';
import * as wd from './world.js';
import * as tl from './tools.js';
import * as al from './alerts.js';
import { inMorocco } from './morocco.js';
import { readFeed } from '../core/rss.js';
import { joinStories } from '../core/stories.js';
import * as chat from './assistant.js';

const REPO = 'https://github.com/Apex1s/marsad';
const LIVE = 'https://apex1s.github.io/marsad/data/';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const today = () => isoDay(Date.now());
const S = {
  places: [], state: { trackers: {}, events: [] }, world: {}, news: null, countries: null, brief: null, words: store.get('words', []),
  newsFilter: { q: '', topic: 'all', where: '', lang: 'all', sort: 'top' }, conv: store.get('conv', { n: 100, from: 'EUR', to: 'MAD' }), versus: store.get('versus', ''), briefFr: store.get('briefFr', false), tab: 'today', find: '', only: 'all', open: new Set(['shipping', 'fertilizer']),
  mine: store.get('mine', []), watch: new Set(store.get('watch', [])), questions: store.get('questions', []),
  lands: store.get('lands', []), worldView: store.get('worldView', 'signs'), biz: store.get('biz', 'prices'), seenAt: store.get('seenAt', null),
  off: new Set(store.get('off', [])), base: 'mosaic', layers: { names: true }, flat: store.get('flat', false), run: 0, pick: null, group: 'none',
};
const all = () => [...S.places, ...S.mine];
const placeById = (id) => all().find((p) => p.id === id);
const historyOf = (p) => (p.cat === 'mine' ? p.history : S.state.trackers[p.id]?.history) ?? [];
const statusOf = (p) => judge(p.method, historyOf(p));
const saveMine = () => { if (!store.set('mine', S.mine)) toast('This browser will not keep your places after you close the page'); };

// ---------- Data ----------
async function json(url) { const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status); return r.json(); }
const REMOTE = LOCAL ? LIVE : 'data/';
async function newest(name, stamp) {
  const found = await Promise.allSettled([json(`data/${name}`), ...(LOCAL ? [json(LIVE + name)] : [])]);
  return found.filter((f) => f.status === 'fulfilled').map((f) => f.value).sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0];
}

// ---------- Map ----------
let map, ready = false, popup;
function noMap() { $('#map').innerHTML = '<p style="color:#fff;padding:120px 24px;text-align:center">The map needs WebGL, which this browser has switched off. Places, readings and questions still work.</p>'; }
const script = (url) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = url; el.onload = ok; el.onerror = no; document.head.append(el); });
let tracker;
const src = (id, data) => ready && map.getSource(id)?.setData(data);
const show = (id, on) => ready && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
function drawPlaces() {
  if (!ready) return;
  src('places', points(all().filter((p) => !S.off.has(p.cat)).map((p) => ({ lon: p.lon, lat: p.lat, id: p.id, name: p.name, cat: p.cat, alert: ['up', 'down'].includes(statusOf(p).state) ? 1 : 0 }))));
}
function setBase(b) { S.base = b; for (const id of ['mosaic', 'daily', 'night']) show(id, id === b); }
function setGround() {
  if (!ready) return;
  map.setProjection({ type: S.flat || long ? 'mercator' : 'globe' });
  $('#ground').textContent = S.flat ? 'Globe' : 'Flat';
}
function sideSpace() {
  if (innerWidth <= 860) return { top: 70, bottom: innerHeight * 0.47, left: 0, right: 0 };
  return { left: 390, right: $('#sheet').hidden ? 0 : 470, top: 0, bottom: 0 };
}
function flyTo(p, zoom) { map?.flyTo({ center: [p.lon, p.lat], zoom: zoom ?? Math.min(13, 14.6 - Math.log2(p.km ?? 4)), padding: sideSpace(), essential: false }); }
function frame(p) {
  if (!p) return src('frame', points([]));
  const [w, s, e, n] = boxAround(p.lat, p.lon, p.km);
  src('frame', { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[w, s], [e, s], [e, n], [w, n], [w, s]] } });
}
function showScene(pass) {
  if (!ready) return;
  $$('[data-scene]').forEach((b) => { b.textContent = 'Show on map'; });
  for (let i = 0; i < 4; i++) { if (map.getLayer(`scene${i}`)) map.removeLayer(`scene${i}`); if (map.getSource(`scene${i}`)) map.removeSource(`scene${i}`); }
  pass?.items.slice(0, 4).forEach((_, i) => {
    map.addSource(`scene${i}`, { type: 'raster', tiles: [img.tileUrl(pass, i)], tileSize: 512, minzoom: 8, maxzoom: 15, attribution: 'Contains modified Copernicus Sentinel data, via Microsoft Planetary Computer' });
    map.addLayer({ id: `scene${i}`, type: 'raster', source: `scene${i}`, minzoom: 7 }, 'names');
  });
}
function bubble(at, html) { popup?.remove(); popup = new maplibregl.Popup({ closeButton: false, maxWidth: '270px' }).setLngLat(at).setHTML(html).addTo(map); }

const liveOn = (id) => !!S.layers[id];
function setLayer(id, on) {
  S.layers[id] = on;
  for (const l of { sats: ['sats', 'sat-names', 'orbits'], newsdots: ['newsdots', 'news-n'], signs: ['signs', 'signs-n'] }[id] ?? [id]) show(l, on);
  if (on) loadLive(id).catch(() => toast('That layer could not be loaded right now'));
}
const loaded = {};
async function loadLive(id) {
  if (!map && ['dark', 'sats'].includes(id)) return;
  if (id === 'dark') return src('dark', nightShape());
  if (id === 'signs') return src('signs', points(wd.signDots()));
  if (id === 'sats') { await (tracker ??= script('web/vendor/satellite.min.js')); const s = satelliteShapes(S.world.orbits); src('sats', s.spots); return src('orbits', s.lines); }
  if (id === 'alerts') return src('alerts', points((S.world.hazards ?? []).map((h) => ({ lon: h.lon, lat: h.lat, title: h.title, level: h.level, kind: h.kind, url: h.url }))));
  if (id === 'newsdots') return src('newsdots', points(sv.newsDots()));
  if (id === 'volcanoes') return src('volcanoes', points(S.watchData?.volcanoes ?? []));
  if (id === 'war') { const l = await tl.warDots(); src('war', points(l)); if (S.tab === 'live') render(); return; }
  if (id === 'heat') { const h = await tl.file('heat'); src('heat', points(h.list.map(([lat, lon, power, n]) => ({ lat, lon, power, n })))); if (S.tab === 'live') render(); return; }
  if (id === 'lanes') return src('lanes', points(laneList().map((l) => ({ lon: l.at[1], lat: l.at[0], label: `${l.name}\n${l.now} ships a day` }))));
  if (loaded[id] && Date.now() - loaded[id] < 6e5) return src(id, points(S[id] ?? []));
  if (id === 'quakes') {
    const d = await json('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
    S.quakes = d.features.map((f) => ({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], mag: f.properties.mag, place: f.properties.place, time: f.properties.time, url: f.properties.url }));
    src('quakes', points(S.quakes));
  }
  if (id === 'hazards') {
    const d = await json('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=20&limit=300');
    S.hazards = d.events.map((e) => { const g = e.geometry?.at(-1); return g?.type === 'Point' ? { lon: g.coordinates[0], lat: g.coordinates[1], title: e.title, kind: e.categories?.[0]?.title ?? '', time: g.date, url: e.sources?.[0]?.url ?? e.link } : null; }).filter(Boolean);
    src('hazards', points(S.hazards));
  }
  loaded[id] = Date.now();
  if (S.tab === 'live') render();
}
const LANES = {
  'Suez Canal': [30.6, 32.3], 'Panama Canal': [9.1, -79.7], 'Bosporus Strait': [41.1, 29.1], 'Bab el-Mandeb Strait': [12.6, 43.4], 'Malacca Strait': [2.5, 101.5], 'Strait of Hormuz': [26.5, 56.5],
  'Cape of Good Hope': [-35.2, 18.5], 'Gibraltar Strait': [35.95, -5.6], 'Dover Strait': [51, 1.5], 'Oresund Strait': [55.9, 12.7], 'Taiwan Strait': [24.5, 119.6], 'Korea Strait': [34.3, 129.3],
  'Tsugaru Strait': [41.4, 140.6], 'Luzon Strait': [20.4, 121], 'Lombok Strait': [-8.7, 115.8], 'Bohai Strait': [38.4, 121], 'Sunda Strait': [-6, 105.8], 'Makassar Strait': [-1.5, 118], 'Yucatan Channel': [21.8, -85.7], 'Mindoro Strait': [12.4, 120.6],
};
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function laneList() {
  return Object.entries(S.world.transits ?? {}).filter(([k, v]) => LANES[k] && v.length > 14).map(([name, v]) => {
    const now = Math.round(mean(v.slice(-7).map((r) => r[1]))), past = mean(v.slice(0, -7).map((r) => r[1]));
    return { name, at: LANES[name], now, past, rows: v };
  }).sort((a, b) => b.now - a.now);
}
const laneFor = (p) => (p.cat === 'shipping' ? { hormuz: 'Strait of Hormuz', 'bab-el-mandeb': 'Bab el-Mandeb Strait', gibraltar: 'Gibraltar Strait', 'suez-south': 'Suez Canal', 'port-said': 'Suez Canal', singapore: 'Malacca Strait', panama: 'Panama Canal', dover: 'Dover Strait', marmara: 'Bosporus Strait' }[p.id] : null);

// ---------- Left panel ----------
const STATE_TEXT = { up: 'Above usual', down: 'Below usual', normal: 'Usual', new: 'Building history', none: 'Waiting for a clear view' };
function placeRow(p) {
  const s = statusOf(p);
  const mark = s.state === 'up' || s.state === 'down' ? s.state : '';
  return `<button class="row" data-place="${esc(p.id)}"><b>${esc(p.name)}</b><span class="val ${mark}">${s.now ? esc(format(p.method, s.now.value)) : ''}</span>
    <span class="soft">${esc(p.country || METHODS[p.method].label)}</span><span class="soft when">${s.now ? shortDate(s.now.date) : 'no reading yet'}</span></button>`;
}
const VIEWS = {
  places() {
    const q = S.find.trim().toLowerCase();
    const list = all().filter((p) => (S.only === 'all' || (S.only === 'odd' ? isOdd(p) : p.country.includes('Morocco'))) && (!q || `${p.name} ${p.country} ${p.note} ${CATS[p.cat][0]}`.toLowerCase().includes(q)));
    const groups = Object.keys(CATS).map((c) => [c, list.filter((p) => p.cat === c)]).filter(([, l]) => l.length);
    return `<label class="sr" for="find">Search places</label><input id="find" class="search" type="search" placeholder="Search ${all().length} places" value="${esc(S.find)}">
      <div class="chips">${[['all', 'All'], ['odd', 'Unusual'], ['ma', 'Morocco']].map(([k, l]) => `<button data-only="${k}" aria-pressed="${S.only === k}">${l}</button>`).join('')}</div>
      ${groups.map(([c, l]) => { const open = q || S.only !== 'all' || S.open.has(c); return `<section class="group"><button data-group="${c}" aria-expanded="${!!open}"><i class="dot" style="--c:${c === 'mine' ? 'var(--ink)' : CATS[c][1]}"></i>${CATS[c][0]}<span class="soft num">${l.length}</span></button>${open ? l.map(placeRow).join('') : ''}</section>`; }).join('')}
      ${groups.length ? '' : S.find ? `<p class="empty">No place matches “${esc(S.find)}”.</p><button class="btn main" data-askfor="${esc(S.find)}">Ask about it instead</button>` : '<p class="empty">No place here right now.</p>'}
      <div class="btns" style="margin-top:20px"><button class="btn" data-do="add">Add your own place</button><a class="btn" target="_blank" rel="noopener" href="${REPO}/issues/new?title=${encodeURIComponent('New place: ')}&body=${encodeURIComponent('Name:\nCoordinates:\nWhat to measure (vessels, change, water, heat):\nWhy it matters:')}">Suggest one for everyone</a></div>`;
  },
  today() {
    const list = (S.state.events ?? []).filter((e) => placeById(e.id));
    const fresh = S.lastVisit ? list.filter((e) => e.found > S.lastVisit) : [];
    const mine = all().filter((p) => S.watch.has(p.id) || p.cat === 'mine');
    const alerts = S.moreAlerts ? list : list.slice(0, 5);
    const red = (S.world.hazards ?? []).filter((h) => h.level === 'Red'), top = sv.topStories(S.brief ? 5 : 8);
    const words = S.words.map((w) => [w, sv.byWord(w)]).filter(([, l]) => l.length);
    const lead = top[0] ? top[0].title : !S.state.asof ? 'Data is on its way' : 'Here is today';
    return `${top[0] ? `<button class="leadbox" data-story="${esc(top[0].id)}"><span class="soft small">Most covered story now</span><span class="lead">${esc(lead)}</span><span class="soft">${esc(sv.coverage(top[0]))}, ${sv.ago(top[0].date)}</span></button>` : `<p class="lead">${lead}</p>`}
      ${red.length ? `<section class="sec"><h3>Red disaster alerts</h3>${red.slice(0, 3).map(sv.hazardRow).join('')}</section>` : ''}
      ${wd.sinceHtml()}
      ${wd.followed()}
      ${words.length ? `<section class="sec"><h3>Your topics</h3>${words.map(([w, l]) => `<h4>${esc(w)}</h4>${l.slice(0, 3).map(sv.storyRow).join('')}`).join('')}</section>` : ''}
      ${sv.briefHtml()}
      ${wd.closeWatch()}
      ${top.length > 1 ? `<section class="sec"><h3>Top stories</h3>${top.slice(1).map(sv.storyRow).join('')}<button class="btn" data-tab="news" style="margin-top:10px">${S.partial ? 'All stories' : `All ${sv.stories().length} stories`}</button></section>` : ''}
      ${wd.nextDates()}
      <section class="sec"><h3>Seen from space${list.length ? `: ${list.length} unusual` : ''}</h3><p class="soft small">${S.state.asof ? `${S.places.filter((p) => historyOf(p).length).length} of ${S.places.length} places have readings.${fresh.length ? ` ${fresh.length} new since your last visit.` : ''}${list.length ? '' : ' All are close to their usual level.'}` : 'Readings could not be loaded.'}</p>
      ${alerts.map(alertRow).join('')}${list.length > 5 ? `<button class="btn" style="margin-top:8px" data-do="alerts">${S.moreAlerts ? 'Show fewer' : `Show all ${list.length}`}</button>` : ''}</section>
      ${mine.length ? `<section class="sec"><h3>You are watching</h3>${mine.slice(0, 6).map(placeRow).join('')}</section>` : ''}
      <section class="sec"><h3>Ask something</h3>${tryThese().map((t) => `<button class="tryit" data-askfor="${esc(t)}">${esc(t)}</button>`).join('')}</section>`;
  },
  news: () => sv.newsView(),
  world: () => wd.worldView(),
  markets: () => tl.business(),
  live() {
    const lanes = laneList();
    const toggles = [['alerts', 'Disaster alerts, orange and red', S.world.hazards?.length], ['sats', 'Satellites and Space Station', S.world.orbits?.length], ['lanes', 'Ships a day in each strait', lanes.length], ['quakes', 'Earthquakes this week', S.quakes?.length], ['heat', 'Heat seen from space, last day', S.files?.heat?.list.length], ['volcanoes', 'Volcanoes active this week', S.watchData?.volcanoes?.length], ['war', 'Deadly events of the last month counted', S.files?.conflicts?.events.length], ['hazards', 'All natural events', S.hazards?.length], ['dark', 'Day and night']];
    return `<h2>Live Earth</h2><p class="soft small" style="margin:4px 0 8px">Tap anything on the map.</p>
      ${toggles.map(([id, name, n]) => `<label class="row" style="display:flex;gap:10px;cursor:pointer"><input type="checkbox" data-layer="${id}" ${liveOn(id) ? 'checked' : ''}><b>${name}</b><span class="soft num" style="margin-left:auto">${n ?? ''}</span></label>`).join('')}
      ${lanes.length ? `<h3 style="margin:22px 0 4px">Ship passages, seven-day average</h3><table><thead><tr><th>Strait</th><th>A day</th><th>Vs earlier</th></tr></thead><tbody>${lanes.map((l) => { const d = l.past ? ((l.now - l.past) / l.past) * 100 : 0; return `<tr><td>${esc(l.name)}</td><td>${l.now}</td><td class="${d > 15 ? 'up' : d < -15 ? 'down' : ''}">${Math.abs(d) < 0.5 ? '' : d > 0 ? '+' : '−'}${Math.abs(d).toFixed(0)}%</td></tr>`; }).join('')}</tbody></table><p class="soft small" style="margin-top:8px">Source: IMF PortWatch, ship transponder data to ${shortDate(lanes[0].rows.at(-1)[0])}. “Earlier” is the three months before.</p>` : ''}${sv.liveExtras()}`;
  },
  mine() {
    const q = (S.findQ ?? '').toLowerCase();
    const list = S.questions.filter((x) => !q || `${x.text} ${x.headline}`.toLowerCase().includes(q));
    const by = S.group === 'none' ? [['', list]] : [...Map.groupBy ? Map.groupBy(list, (x) => (S.group === 'place' ? x.place.name : METHODS[x.method].label)) : [['', list]]];
    const watched = all().filter((p) => S.watch.has(p.id) || p.cat === 'mine');
    return `${S.lands.length ? `<h2>Countries you follow</h2><div class="chips">${S.lands.map((k) => `<button data-country="${k}">${esc(sv.nation(k))}</button>`).join('')}</div><h2 class="sec">Topics you follow</h2>` : '<h2>Topics you follow</h2>'}<p class="soft small" style="margin:4px 0 8px">Matching stories appear first on Today.</p>
      <form id="wordForm" class="inline"><label class="sr" for="word">Word to follow</label><input id="word" class="search" maxlength="40" placeholder="For example phosphate"><button class="btn main">Follow</button></form>
      <div class="chips">${S.words.map((w) => `<button data-unword="${esc(w)}" aria-label="Stop following ${esc(w)}">${esc(w)} ✕</button>`).join('')}</div>
      <h2 class="sec">Places you watch</h2>${watched.length ? watched.map(placeRow).join('') : '<p class="soft">None yet. Open a place and choose Watch, or add your own.</p>'}
      <div class="btns" style="margin-top:12px"><button class="btn" data-do="add">Add your own place</button>${S.mine.length ? '<button class="btn" data-do="refresh">Update my places now</button>' : ''}</div>
      <h2 class="sec">Image comparisons</h2>${S.questions.length ? `<label class="sr" for="findQ">Search questions</label><input id="findQ" class="search" type="search" style="margin-top:10px" placeholder="Search your questions" value="${esc(S.findQ ?? '')}">
      <div class="chips">${[['none', 'Newest'], ['place', 'By place'], ['measure', 'By measure']].map(([k, l]) => `<button data-by="${k}" aria-pressed="${S.group === k}">${l}</button>`).join('')}</div>` : ''}
      ${by.map(([k, l]) => `${k ? `<h3 style="margin-top:16px">${esc(k)}</h3>` : ''}${l.map((x) => `<button class="row" data-question="${x.id}"><b>${esc(x.headline)}</b><span class="soft when">${shortDate(x.asked)}</span><span class="soft">${esc(x.text)}</span></button>`).join('')}`).join('') || ''}
      ${list.length ? '<div class="btns" style="margin-top:16px"><button class="btn" data-do="forget">Clear all questions</button></div>' : `<p class="empty">${S.questions.length ? 'No question matches.' : 'Comparisons you run are kept here, on this device only.'}</p>`}
      ${al.view()}
      <h2 class="sec">Take it with you</h2><p class="small">Free feeds that update by themselves:</p><ul class="small"><li><a href="${LIVE}alerts.xml" target="_blank" rel="noopener">Alerts</a>, for any news reader app</li><li><a href="${LIVE}ahead.ics">Elections, central banks and key figures</a>, for your calendar</li><li><a href="${LIVE}launches.ics">Rocket launches</a>, for your calendar</li><li><a href="${LIVE}feeds/top.xml" target="_blank" rel="noopener">Top stories</a>, and a feed for every country (open its profile) and every topic: ${[['geopolitics', 'geopolitics'], ['trade', 'trade'], ['energy', 'energy'], ['fertilizer', 'fertilizer'], ['shipping', 'shipping'], ['tech', 'tech'], ['law', 'law']].map(([k, l]) => `<a href="${LIVE}feeds/${k}.xml" target="_blank" rel="noopener">${l}</a>`).join(', ')}</li><li><a href="${REPO}/blob/main/docs/DATA.md" target="_blank" rel="noopener">Open data and assistant tools</a>, how to use Marsad from your own programs</li><li>Files: <a href="${LIVE}news.json" target="_blank" rel="noopener">news</a>, <a href="${LIVE}state.json" target="_blank" rel="noopener">readings</a>, <a href="${LIVE}world.json" target="_blank" rel="noopener">markets and alerts</a>, <a href="${LIVE}watch.json" target="_blank" rel="noopener">signs, laws and dates</a></li></ul>
      <p class="soft small">On a phone, use “Add to home screen” to install Marsad like an app.</p>`;
  },
};
const isOdd = (p) => ['up', 'down'].includes(statusOf(p).state);
function alertRow(e) {
  const p = placeById(e.id);
  return `<button class="alert" data-place="${esc(p.id)}">${pictures(passOf(p, e), p, 200, 'pic')}<b>${esc(p.name)}</b><strong class="${e.dir}">${e.dir === 'up' ? '▲' : '▼'} ${esc(format(p.method, e.value))}</strong><span class="soft small">usually ${esc(format(p.method, e.typical))}. ${esc(METHODS[p.method].label)}, ${shortDate(e.date)}</span></button>`;
}
function tryThese() {
  const list = ['Has Jorf Lasfar changed since last year?', 'How many ships at Tanger Med this month?', 'Water at Al Massira dam between March 2018 and March 2026', 'Flaring at Hassi Messaoud since 2024', 'Construction at Nador West Med since 2020', 'Navires à Casablanca depuis 1 mois'];
  const k = Math.floor(Date.now() / 864e5) % list.length;
  return [0, 1, 2].map((i) => list[(k + i) % list.length]);
}
function render() {
  const hot = all().filter((p) => (S.watch.has(p.id) || p.cat === 'mine') && isOdd(p)).length;
  if (S.tab === 'markets') sv.loadCrypto();
  if (S.tab === 'live') sv.loadKp();
  $('#badge').hidden = !hot; $('#badge').textContent = hot;
  $$('nav button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
  const body = $('#body'), top = body.scrollTop, focus = document.activeElement?.id;
  body.innerHTML = VIEWS[S.tab]();
  body.scrollTop = top;
  if (['find', 'findQ', 'findNews', 'findLaw', 'findTender', 'convN'].includes(focus)) { const i = $(`#${focus}`); i?.focus(); try { i?.setSelectionRange(i.value.length, i.value.length); } catch { /* number fields have no selection */ } }
}
function go(tab) {
  const was = S.tab;
  S.tab = tab; $('#body').scrollTop = 0; render();
  $('#skyline').hidden = tab !== 'live';
  // The words appear first, the map follows.
  setTimeout(() => {
    if (S.tab !== tab) return;
    showTabMap(); mapExtras(); if (!$('#layers').hidden) drawLayers();
  });
}
let mapFor = 'today';
function showTabMap() {
  const was = mapFor, tab = S.tab; if (!ready || was === tab) return; mapFor = tab;
  if (was === 'live') { setBase(S.back ?? 'mosaic'); for (const l of ['alerts', 'sats', 'lanes', 'dark', 'quakes', 'hazards', 'heat', 'volcanoes', 'war']) setLayer(l, false); }
  if (was === 'news' || was === 'world') { for (const l of was === 'news' ? ['newsdots'] : ['signs', 'war']) setLayer(l, false); if (tab !== 'news' && tab !== 'world') watched(true); }
  if (tab === 'live') { S.back = S.base; setBase('night'); $('#world').click(); for (const l of ['alerts', 'sats', 'lanes', 'dark', 'quakes']) setLayer(l, true); render(); }
  if (tab === 'news' || tab === 'world') { if (tab === 'news') setLayer('newsdots', true); watched(false); if (map.getZoom() > 2.6 && $('#sheet').hidden) $('#world').click(); }
}

// What the map adds for the view that is open: signs or deadly events on World, the voyage on Sea routes.
let voyage = '', long = false;
function mapExtras() {
  if (!ready || mapFor !== S.tab) return;
  const war = S.worldView === 'war';
  if (S.tab === 'world') { if (liveOn('signs') === war) setLayer('signs', !war); if (liveOn('war') !== war) setLayer('war', war); }
  drawRoute();
}
function drawRoute() {
  if (!ready) return;
  const on = S.tab === 'markets' && tl.bizView() === 'routes' && S.sea, r = on ? tl.routeLines() : null, key = r ? JSON.stringify([r.stops, r.now?.length, r.before?.length]) : '';
  if (key === voyage) return; voyage = key;
  src('route', lineOf(r?.now)); src('before', lineOf(r?.before)); src('stops', points(r?.stops ?? []));
  if (S.tab === 'markets') watched(!r);
  if (!r && long) { long = false; setGround(); }
  const l = r && [...(r.now ?? []), ...(r.before ?? [])]; if (!l?.length) return;
  const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), w = Math.min(...xs), e = Math.max(...xs), s = Math.min(...ys), n = Math.max(...ys), pad = sideSpace(), W = innerWidth - pad.left - pad.right, H = innerHeight - pad.top - pad.bottom;
  const zoom = Math.min(Math.log2((W * 0.8 * 360) / (512 * Math.max(4, e - w))), Math.log2((H * 0.62 * 360) / (512 * Math.max(3, (n - s) * 1.25))));
  // Half the globe is always hidden, so a voyage around the world is drawn on a flat map.
  long = e - w > 125 || n - s > 125; setGround();
  map.flyTo({ center: [(w + e) / 2, Math.max(-50, Math.min(55, (s + n) / 2))], zoom: Math.max(0.6, Math.min(6, zoom)), padding: pad, duration: 900 });
}

// On News and World the map shows countries instead of the watched places.
function watched(on) { for (const l of ['clusters', 'cluster-n', 'alert', 'places', 'place-names']) show(l, on); }

// ---------- Layers ----------
function drawLayers() {
  const count = (c) => all().filter((p) => p.cat === c).length;
  $('#layers').innerHTML = `<fieldset><legend>Base image</legend>${[['mosaic', 'Cloud-free mosaic'], ['daily', `Yesterday’s Earth, ${shortDate(Date.now() - 864e5)}`], ['night', 'City lights']].map(([k, l]) => `<label><input type="radio" name="base" value="${k}" ${S.base === k ? 'checked' : ''}>${l}</label>`).join('')}
    <label><input type="checkbox" data-layer="names" ${S.layers.names ? 'checked' : ''}>Place names and borders</label></fieldset>
    <fieldset><legend>Places</legend>${Object.keys(CATS).filter(count).map((c) => `<label><input type="checkbox" data-cat="${c}" ${S.off.has(c) ? '' : 'checked'}><i class="dot" style="--c:${c === 'mine' ? 'var(--ink)' : CATS[c][1]}"></i>${CATS[c][0]}<span class="soft num">${count(c)}</span></label>`).join('')}</fieldset>
    <fieldset style="margin:0"><legend>Live</legend>${[['newsdots', 'News by country'], ['signs', 'Signs by country'], ['alerts', 'Disaster alerts'], ['sats', 'Satellites'], ['lanes', 'Ships a day'], ['quakes', 'Earthquakes'], ['heat', 'Heat seen from space'], ['volcanoes', 'Volcanoes'], ['war', 'Deadly events'], ['hazards', 'All natural events'], ['dark', 'Day and night']].map(([k, l]) => `<label><input type="checkbox" data-layer="${k}" ${liveOn(k) ? 'checked' : ''}>${l}</label>`).join('')}</fieldset>`;
}

// ---------- Right sheet ----------
const passOf = (p, r) => ({ collection: METHODS[p.method ?? p].sensor === 'radar' ? 'sentinel-1-grd' : 'sentinel-2-l2a', items: r.items, date: r.date });
const pictures = (pass, p, size, cls = '') => `<span class="${cls}" style="display:block">${pass.items.slice(0, 4).map((_, i) => photo(img.pictureUrl(pass, boxAround(p.lat, p.lon, p.km), size, i), 'loading="lazy" alt=""')).join('')}</span>`;
// A picture saved in advance opens at once. If it is missing, the satellite archive cuts it out on demand.
const photo = (url, more = '') => { const n = img.pictureName(url); return S.state.pics?.includes(n) ? `<img ${more} src="${REMOTE}pics/${n}.webp" data-far="${esc(url)}">` : `<img ${more} src="${esc(url)}">`; };
const layersOf = (pass, p) => pass.items.slice(0, 4).map((_, i) => photo(img.pictureUrl(pass, boxAround(p.lat, p.lon, p.km), 768, i), 'alt="" crossorigin="anonymous"')).join('');
const fullDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const slider = (a, b, p) => `<div class="compare">${layersOf(a, p)}<div class="after">${layersOf(b, p)}</div><div class="edge"></div><span class="tag l">${fullDate(a.date)}</span><span class="tag r">${fullDate(b.date)}</span><input type="range" min="0" max="100" value="50" aria-label="Slide between ${shortDate(a.date)} and ${shortDate(b.date)}"></div>`;

function openSheet(title, sub, html, foot = '') {
  stopFilm(); S.inChat = false; S.spot = null;
  const s = $('#sheet');
  s.innerHTML = `<div class="top"><div><h2>${esc(title)}</h2><p class="soft small">${sub}</p></div>${S.chat?.length && title !== 'Assistant' ? '<button class="round" data-do="chat" aria-label="Back to the assistant" title="Back to the assistant">💬</button>' : ''}<button class="round" data-do="close" aria-label="Close">✕</button></div><div class="in">${html}</div>${foot}`;
  s.hidden = false; document.body.classList.add('sheet'); $('#layers').hidden = true; $('#layersBtn').setAttribute('aria-expanded', false);
  s.focus({ preventScroll: true });
}
function closeSheet() {
  stopFilm(); S.run++; S.current = null; $('#sheet').hidden = true; document.body.classList.remove('sheet'); frame(null); showScene(null);
  if (location.hash) history.replaceState(null, '', location.pathname);
}
// Shows one reading against the image it was compared with.
function showReading(i) {
  const p = S.current, h = historyOf(p), now = h[i];
  if (!now) return;
  stopFilm();
  const base = now.baseItems ? { date: now.base, items: now.baseItems } : h[i - 1] ?? (h.length > 1 ? h[1] : null);
  const pair = base && [base, now].sort((a, b) => (a.date < b.date ? -1 : 1));
  $('#view').innerHTML = pair ? slider(passOf(p, pair[0]), passOf(p, pair[1]), p) : pictures(passOf(p, now), p, 640, 'pic compare');
  $$('.seg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === 'compare'));
  $('#view').scrollIntoView({ block: 'nearest' });
}
let film;
function stopFilm() { clearInterval(film); film = null; const b = $('[data-do=film]'); if (b) b.textContent = 'Play'; }
function drawFilm() {
  const p = S.current, h = historyOf(p).slice(-12);
  $('#view').innerHTML = `<div class="film">${h.map((r) => `<span>${layersOf(passOf(p, r), p)}</span>`).join('')}<b class="tag"></b></div>
    <div class="reel"><button class="btn" data-do="film">Pause</button><input type="range" id="frame" min="0" max="${h.length - 1}" value="0" aria-label="Image date"></div>`;
  frameTo(0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) stopFilm(); else playFilm();
}
function frameTo(i) {
  const h = historyOf(S.current).slice(-12);
  $$('.film > span').forEach((f, k) => f.classList.toggle('on', k === i));
  $('.film .tag').textContent = `${fullDate(h[i].date)}: ${format(S.current.method, h[i].value)}`;
  $('#frame').value = i;
}
function playFilm() {
  clearInterval(film);
  $('[data-do=film]').textContent = 'Pause';
  film = setInterval(() => {
    const f = $('#frame');
    if (!f) return stopFilm();
    const next = (+f.value + 1) % (+f.max + 1);
    // Wait for a picture that is still loading instead of showing an empty frame.
    if ($$(`.film > span:nth-of-type(${next + 1}) img`).every((im) => im.complete)) frameTo(next);
  }, 1100);
}
function openPlace(id, fly = true) {
  const p = placeById(id);
  if (!p) return;
  S.run++; S.current = p; showScene(null);
  const h = historyOf(p), s = statusOf(p), m = METHODS[p.method], t = S.state.trackers[p.id];
  const last = h.at(-1);
  const earlier = last && (last.baseItems ? { date: last.base, items: last.baseItems } : h.at(-2) && days(h.at(-2).date, last.date) >= 1 ? h.at(-2) : null);
  const lane = S.world.transits?.[laneFor(p)];
  const every = p.cat === 'mine' ? p.every : t?.every;
  const next = every && last ? new Date(+new Date(p.cat === 'mine' ? p.checked ?? last.date : t.checked ?? last.date) + every * 864e5) : null;
  const news = sv.stories().filter((x) => x.spots.includes(p.id)).slice(0, 5);
  openSheet(p.name, `${esc([CATS[p.cat][0], p.country].filter(Boolean).join(', '))}${p.note ? `. ${esc(p.note)}` : ''}`, `
    ${last ? `<div><p class="soft">${m.label}, ${longDate(last.date)}</p><p class="big">${esc(format(p.method, last.value))}</p><p class="small" style="margin-top:6px"><span class="${s.state}">${STATE_TEXT[s.state]}</span>${s.typical != null ? `, typical ${esc(format(p.method, s.typical))}` : ''}. ${m.says}.</p></div>`
    : `<p class="box">No reading yet. ${m.sensor === 'optical' ? 'The place needs a cloud-free image.' : 'The next radar pass will add one.'}</p>`}
    ${last ? `<div>${h.length > 1 ? `<div class="seg"><button data-view="compare" aria-pressed="true">Compare</button><button data-view="play" aria-pressed="false">Play ${h.length} images</button></div>` : ''}<div id="view">${earlier ? slider(passOf(p, earlier), passOf(p, last), p) : pictures(passOf(p, last), p, 640, 'pic compare')}</div></div>` : ''}
    <div class="btns"><button class="btn main" data-do="ask-place">Compare other dates</button><button class="btn" data-do="watch">${S.watch.has(p.id) || p.cat === 'mine' ? 'Stop watching' : 'Watch'}</button>${last ? '<button class="btn" data-scene>Show on map</button><button class="btn" data-do="csv">Download readings</button>' : ''}</div>
    ${h.length > 1 ? `<div><h3>History</h3>${lineChart(h, (v) => format(p.method, v), s.typical, true)}<p class="soft small">Choose a point to see that day’s image.</p></div>` : ''}
    ${lane?.length > 14 ? `<div><h3>${esc(laneFor(p))}: ships passing each day</h3>${lineChart(lane.map((r) => ({ date: r[0], value: r[1] })).filter((_, i, a) => (a.length - 1 - i) % 3 === 0), (v) => Math.round(v).toString())}<p class="soft small">IMF PortWatch, from ship transponders. The count above is a radar snapshot, so the two are not the same number.</p></div>` : ''}
    ${news.length ? `<div><h3>In the news</h3>${news.map(sv.storyRow).join('')}</div>` : ''}
    <details id="placeWeather"><summary>Weather here</summary><div><p class="soft">Loading</p></div></details>
    <p class="soft small">${esc(limits(p.method))}</p>
    <p class="soft small">${next ? `A satellite comes by about every ${every === 1 ? 'day' : `${every} days`}. Next look around ${shortDate(Math.max(+next, Date.now()))}${m.sensor === 'optical' ? ', if the sky is clear' : ''}.` : ''} ${t?.error ? esc(t.error) + '.' : ''} Contains modified Copernicus Sentinel data.</p>`);
  frame(p); if (fly) flyTo(p);
  history.replaceState(null, '', `#place=${encodeURIComponent(p.id)}`);
}

// ---------- Ask, plan, run ----------
const steps = (n) => `<ol class="steps">${['Ask', 'Plan', 'Run'].map((s, i) => `<li class="${i <= n ? 'on' : ''}">${s}</li>`).join('')}</ol>`;
async function geocode(text) {
  const r = await json(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=en&q=${encodeURIComponent(text)}`);
  return r.map((x) => {
    const [s, n, w, e] = x.boundingbox.map(Number);
    const half = Math.max((n - s) * 55, (e - w) * 55 * Math.cos((x.lat * Math.PI) / 180));
    return { id: `osm${x.place_id}`, name: x.name || x.display_name.split(',')[0], country: inMorocco(x.display_name), lat: +x.lat, lon: +x.lon, km: Math.min(12, Math.max(2, Math.round(half * 10) / 10)) };
  });
}
async function ask(text) {
  text = text.trim();
  if (!text) return $('#q').focus();
  const run = ++S.run;
  const plan = readQuestion(text, S.places.concat(S.mine), today());
  let options = plan.known.slice(0, 5);
  if (plan.coords) options = [{ id: 'point', name: `${plan.coords.lat}, ${plan.coords.lon}`, country: 'Coordinates', ...plan.coords, km: 4 }];
  $('#q').value = '';
  openSheet('Finding the place', esc(text), `${steps(0)}<ul class="log"><li class="now">Looking for the place</li></ul>`);
  if (!plan.coords && plan.search && !options.length) {
    try {
      for (const words of plan.searches) options.push(...(await geocode(words)));
      options = options.filter((o, i, l) => l.findIndex((x) => x.id === o.id) === i).slice(0, 8);
    } catch { toast('Place search is not answering. Pick the spot on the map instead.'); }
  }
  if (run !== S.run) return;
  drawPlan({ ...plan, options });
}
function drawPlan(plan) {
  S.plan = plan;
  const p = plan.options[0];
  // Ships need sea room, and a lake found by its dam needs more than the dam.
  const wide = (x) => (!x ? 4 : plan.method === 'vessels' ? Math.max(x.km, 10) : plan.method === 'water' && /^osm/.test(x.id) ? Math.max(x.km, 8) : x.km);
  openSheet('Check the plan', esc(plan.text), `${steps(1)}
    ${p ? '' : `<p class="box">I could not tell which place you mean${plan.search ? ` by “${esc(plan.search)}”` : ''}. Type its name, or pick the spot on the map.</p>`}
    <form id="plan" class="form">
      <label class="wide">Place${p ? `<select name="place">${plan.options.map((o, i) => `<option value="${i}">${esc(o.name)}${o.country ? `, ${esc(o.country.slice(0, 70))}` : ''}</option>`).join('')}</select>` : ''}</label>
      <div class="wide" style="display:flex;gap:8px"><input name="other" aria-label="Another place" placeholder="Another place, or 33.11, -8.61"><button type="button" class="btn" data-do="find">Find</button><button type="button" class="btn" data-do="pick">On map</button></div>
      <label class="wide">Measure<select name="method">${Object.entries(METHODS).map(([k, m]) => `<option value="${k}" ${k === plan.method ? 'selected' : ''}>${m.label} (${m.sensor === 'radar' ? 'radar, works through cloud' : 'colour images, need clear sky'})</option>`).join('')}</select></label>
      <label>Before<input type="date" name="before" value="${plan.before}" min="2015-07-01" max="${today()}" required></label>
      <label>After<input type="date" name="after" value="${plan.after}" min="2015-07-01" max="${today()}" required></label>
      <label class="wide">Area, distance from centre to edge: <span><output>${wide(p)}</output> km</span><input type="range" name="km" min="1" max="20" step="0.5" value="${wide(p)}" style="padding:0"></label>
      <div class="wide chips quick">${[[7, '1 week'], [30, '1 month'], [90, '3 months'], [365, '1 year'], [1096, '3 years'], [1826, '5 years']].map(([d, l]) => `<button type="button" data-back="${d}">${l}</button>`).join('')}</div>
      <div class="wide btns"><button class="btn main" ${p ? '' : 'disabled'} style="flex:1">Run</button></div>
    </form>
    <p class="soft small">${plan.assumedDates ? 'No dates in your question, so this compares with three months ago. ' : ''}The closest usable image to each date is used. Images start in mid-2015, and in many places in 2017.</p>`);
  if (p) { frame({ ...p, km: wide(p) }); flyTo({ ...p, km: wide(p) }); }
}
const planPlace = () => { const f = $('#plan'); const o = S.plan.options[+f.place?.value || 0]; return o && { ...o, km: +f.km.value }; };

function logger() {
  const ul = $('#sheet .log');
  return {
    step(t) { $('.now', ul)?.classList.remove('now'); ul.insertAdjacentHTML('beforeend', `<li class="now">${esc(t)}</li>`); },
    end(bad) { const l = $('.now', ul); l?.classList.remove('now'); if (bad) l?.classList.add('bad'); },
  };
}
async function nearest(place, method, target, notAfter, notBefore, log, alive) {
  const radar = METHODS[method].sensor === 'radar';
  const box = boxAround(place.lat, place.lon, place.km);
  for (const reach of radar ? [20, 60] : [20, 60, 120]) {
    const to = addDays(target, reach) < notAfter ? addDays(target, reach) : notAfter;
    const from = addDays(target, -reach) > notBefore ? addDays(target, -reach) : notBefore;
    if (from > to) continue;
    const passes = (radar ? await img.radarPasses(box, from, to, 100) : await img.opticalPasses(box, from, to, 150, 70));
    const wanted = +new Date(`${target}T12:00:00Z`);
    // One more percent of cloud costs as much as eight hours further from the date.
    const weight = (p) => Math.abs(p.time - wanted) + (p.cloud ?? 0) * 8 * 36e5;
    passes.sort((a, b) => weight(a) - weight(b));
    for (const pass of passes.slice(0, 7)) {
      if (!alive()) return null;
      log.step(`Reading ${longDate(pass.date)}`);
      const r = radar ? await loadVessels(pass, place) : await loadOptical(pass, place, 512);
      if (r.ok) return r;
    }
  }
  return null;
}
async function runPlan() {
  const f = $('#plan'), place = planPlace(), method = f.method.value;
  let [before, after] = [f.before.value, f.after.value].sort();
  if (!place) return;
  if (days(before, after) < 3) return toast('Choose dates at least three days apart');
  const run = ++S.run, alive = () => run === S.run, text = S.plan.text;
  openSheet(place.name, esc(text), `${steps(2)}<ul class="log"></ul>`);
  const log = logger();
  try {
    const middle = isoDay((+new Date(before) + +new Date(after)) / 2);
    log.step(`Looking for ${METHODS[method].sensor === 'radar' ? 'radar' : 'clear'} images near ${longDate(before)}`);
    const a = await nearest(place, method, before, middle, '2015-06-23', log, alive);
    if (!alive()) return;
    if (!a) throw new Error(`No usable image was found near ${longDate(before)}. Try another date or a smaller area.`);
    log.step(`Looking for images near ${longDate(after)}`);
    const b = await nearest(place, method, after, today(), addDays(a.pass.date, 1), log, alive);
    if (!alive()) return;
    if (!b) throw new Error(`No usable image was found near ${longDate(after)}. Try another date or a smaller area.`);
    log.step('Measuring');
    await new Promise((r) => setTimeout(r, 30));
    const radar = METHODS[method].sensor === 'radar';
    const change = radar ? null : compare(a, b, place.km);
    const cover = radar ? null : coverOnBoth(a.info, b.info, place.km, a.scene.n);
    const side = (x, k) => {
      const table = cover && { ...cover[k], heat: x.info.hotspots };
      return { date: x.pass.date, items: x.pass.items, value: radar ? x.count : table[method] ?? null, clear: radar ? x.coverage : x.info.clearShare, table };
    };
    const result = { id: Date.now(), asked: new Date().toISOString(), text, method, place: { id: place.id, name: place.name, country: place.country ?? '', lat: place.lat, lon: place.lon, km: place.km }, before: side(a, 'before'), after: side(b, 'after'), change: change && { share: change.share, km2: change.km2 } };
    Object.assign(result, writeAnswer(result));
    log.end();
    S.questions = [result, ...S.questions].slice(0, 100); store.set('questions', S.questions);
    drawResult(result, radar ? { targets: [a.targets, b.targets] } : { mask: change.mask, n: b.scene.n });
    if (S.tab === 'mine') render();
  } catch (e) {
    if (!alive()) return;
    log.end(true);
    const plain = /No usable image/.test(e.message) ? e.message : 'The image service did not answer properly. Wait a minute and run it again.';
    $('#sheet .in').insertAdjacentHTML('beforeend', `<p class="box">${esc(plain)}</p><div class="btns"><button class="btn main" data-do="replan">Change the plan</button></div>`);
  }
}
function drawResult(r, extra) {
  S.run++; S.result = r; S.current = null;
  const p = r.place, A = passOf({ method: r.method }, r.before), B = passOf({ method: r.method }, r.after);
  const T = r.before.table && [['Open water', 'water'], ['Vegetation', 'green'], ['Bare or built', 'bare'], ...(r.method === 'heat' ? [['Hot spots', 'heat']] : [])];
  openSheet(r.headline, esc(r.text), `
    <div id="answer">${r.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
    ${slider(A, B, p)}
    ${extra ? `<label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="marks" checked>${extra.mask ? 'Mark what changed, in bright blue' : 'Circle the ships that were counted'}</label>` : ''}
    <div class="box"><p><b>Confidence: ${r.trust.level.toLowerCase()}</b></p><p>${esc(r.trust.why)}</p><p class="soft">${esc(r.limits)}</p></div>
    ${T ? `<table><thead><tr><th>Ground clear on both dates</th><th>${fullDate(r.before.date)}</th><th>${fullDate(r.after.date)}</th></tr></thead><tbody>${T.map(([l, k]) => `<tr><td>${l}</td><td>${esc(format(k, r.before.table[k]))}</td><td>${esc(format(k, r.after.table[k]))}</td></tr>`).join('')}</tbody></table>` : ''}
    <div class="btns"><button class="btn main" data-do="save">Save report</button><button class="btn" data-do="keep">Watch this place</button><button class="btn" data-scene>Show on map</button><button class="btn" data-do="again">New dates</button></div>
    <details><summary>Images used</summary><p class="links soft" style="margin-top:6px">${[...r.before.items, ...r.after.items].map(esc).join('<br>')}<br>Contains modified Copernicus Sentinel data, via Microsoft Planetary Computer.</p></details>`);
  if (extra) marks(extra);
  frame(p); flyTo(p);
}
function marks({ mask, n, targets }) {
  const box = $('#sheet .compare');
  const canvas = (cls) => { const c = document.createElement('canvas'); c.className = `marks ${cls}`; return c; };
  if (mask) {
    const c = canvas(''); c.width = c.height = n;
    const x = c.getContext('2d'), im = x.createImageData(n, n);
    for (let i = 0; i < mask.length; i++) if (mask[i]) im.data.set([56, 225, 255, 165], i * 4);
    x.putImageData(im, 0, 0); $('.after', box).append(c);
  } else {
    [[box, targets[0]], [$('.after', box), targets[1]]].forEach(([el, list]) => {
      const c = canvas(''); c.width = c.height = 840;
      const x = c.getContext('2d'); x.strokeStyle = '#ffb000'; x.lineWidth = 2;
      for (const [u, v] of list) { x.beginPath(); x.arc(u * 840, v * 840, 9, 0, 7); x.stroke(); }
      el === box ? $('.after', box).before(c) : el.append(c);
    });
  }
}
async function saveReport() {
  const r = S.result, copy = $('#sheet .in').cloneNode(true);
  toast('Preparing the report');
  const real = $$('#sheet .compare img'), marksOf = $$('#sheet .compare canvas');
  $$('.compare img', copy).forEach((im, i) => {
    try { const c = document.createElement('canvas'); c.width = real[i].naturalWidth; c.height = real[i].naturalHeight; c.getContext('2d').drawImage(real[i], 0, 0); im.src = c.toDataURL('image/webp', 0.9); im.removeAttribute('data-far'); } catch { /* the picture keeps its web address */ }
  });
  $$('.compare canvas', copy).forEach((c, i) => { const im = document.createElement('img'); im.src = marksOf[i].toDataURL(); im.hidden = marksOf[i].hidden; c.replaceWith(im); });
  const box = $('.compare', copy), after = $('.after', box);
  const stack = (nodes, date) => `<figure><div class="stack">${nodes.map((n) => n.outerHTML).join('')}</div><figcaption>${longDate(date)}</figcaption></figure>`;
  const left = [...box.children].filter((n) => n.tagName === 'IMG'), right = [...after.children];
  const pair = `<div class="pair">${stack(left, r.before.date)}${stack(right, r.after.date)}</div>`;
  $$('.btns, label', copy).forEach((n) => n.remove());
  box.outerHTML = '<!--pair-->'; $('details', copy)?.setAttribute('open', '');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(r.headline)}</title><style>body{font:16px/1.5 system-ui,sans-serif;color:#17143a;max-width:900px;margin:32px auto;padding:0 20px}h1{line-height:1.2}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}figure{margin:0}.stack{position:relative;aspect-ratio:1;background:#ddd}.stack img{position:absolute;inset:0;width:100%;height:100%}[hidden]{display:none}.box{background:#f3f2fa;padding:12px 16px;border-radius:8px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:7px 0;border-bottom:1px solid #ddd}.links{font-size:13px;overflow-wrap:anywhere}</style><h1>${esc(r.headline)}</h1><p>${esc(r.text)}</p>${copy.innerHTML.replace('<!--pair-->', () => pair)}<p>${esc(r.place.name)}, ${r.place.lat.toFixed(4)}, ${r.place.lon.toFixed(4)}. Made with Marsad on ${longDate(r.asked)}.</p></html>`;
  download(`marsad-${r.place.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${r.after.date.slice(0, 10)}.html`, html, 'text/html');
}
// ---------- Your own places ----------
function addDialog(start = {}) {
  const d = $('#dialog');
  d.innerHTML = `<h2>${'Add your own place'}</h2><form id="mine" class="form"><label class="wide">Name<input name="name" required maxlength="60" value="${esc(start.name)}"></label>
    <label class="wide">Coordinates<input name="at" required placeholder="33.11, -8.61" value="${start.lat != null ? `${start.lat.toFixed(4)}, ${start.lon.toFixed(4)}` : ''}"></label>
    <label>Measure<select name="method">${Object.entries(METHODS).map(([k, m]) => `<option value="${k}" ${k === (start.method ?? 'change') ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
    <label>Centre to edge, km<input name="km" type="number" min="1" max="20" step="0.5" value="${start.km ?? 4}" required></label>
    <div class="wide btns"><button class="btn main">Add</button><button type="button" class="btn" data-do="pickmine">Pick on map</button><button type="button" class="btn" data-do="shut">Cancel</button></div></form>`;
  if (!d.open) d.showModal();
}
async function refreshMine(force) {
  const due = S.mine.filter((p) => force || !p.updated || Date.now() - new Date(p.updated) > 20 * 36e5).slice(0, force ? 50 : 6);
  if (!due.length || S.busy) return;
  S.busy = true;
  if (force) toast('Updating your places');
  let failed = 0;
  for (const p of due) {
    try { const r = await updateHistory(p, p.history, { today: today(), max: 5 }); Object.assign(p, { history: r.history, every: r.every, checked: r.checked, updated: new Date().toISOString() }); saveMine(); } catch { failed++; }
    if (S.tab === 'mine' || S.tab === 'places' || S.tab === 'today') render();
    if (S.current === p) openPlace(p.id, false);
  }
  S.busy = false; drawPlaces();
  if (force || failed) toast(failed ? `${failed} of your places could not be updated. Try again later.` : 'Your places are up to date');
}
function pickOnMap(done) {
  if (!ready) return toast('The map is not available here');
  $('#dialog').close(); S.pick = done; map.getCanvas().style.cursor = 'crosshair';
  if (innerWidth <= 860) { $('#sheet').hidden = true; document.body.classList.remove('sheet'); }
  toast('Click the spot on the map');
}
function helpDialog() {
  const d = $('#dialog');
  d.innerHTML = `<h2>How Marsad works</h2>
    <p>Marsad compares free images from the European Sentinel satellites. Colour images show about 10 metres per pixel and need a clear sky. Radar works at night and through cloud.</p>
    <p><b>The assistant</b> understands English and French. It finds the answer in the sources below and links them. It does not guess: when the sources have nothing, it says so.</p>
    <p><b>News</b> comes from ${S.news?.sources.length ?? 'many'} outlets. Headlines about the same event are grouped, and ranked by how many outlets and countries carry them. The sentences about them are written by NVIDIA Nemotron and translated by Qwen, two open models, from the outlets’ own words. Each one is checked for names, numbers, tense and causes, then confirmed in a second pass. Lines that fail are dropped. A mistake can still slip through, so the sources are always one tap away.</p>
    <p><b>Signs</b> count how many kinds of independent sources show something about a country at the same time: fighting in the news, disaster alerts, travel warnings, internet, currency, new laws, elections, satellites. The rules are fixed and the same for every country. A sign says something moved, never what comes next.</p>
    <p><b>What is here:</b> right-click the map, or press the Here button and pick a spot.</p>
    <h3>What each measure can and cannot tell you</h3>
    <ul>${Object.entries(METHODS).map(([k, m]) => `<li><b>${m.label}</b>: ${m.says[0].toLowerCase()}${m.says.slice(1)}. ${esc(limits(k))}</li>`).join('')}</ul>
    <p>A reading is marked unusual when it is far from that place’s own recent past. It never says why. This is not financial advice.</p>
    <h3>Shortcuts</h3><p><kbd>/</kbd> search &nbsp; <kbd>A</kbd> assistant &nbsp; <kbd>N</kbd> news &nbsp; <kbd>E</kbd> world &nbsp; <kbd>W</kbd> what is here &nbsp; <kbd>L</kbd> layers &nbsp; <kbd>G</kbd> globe or flat &nbsp; <kbd>T</kbd> light or dark &nbsp; <kbd>0</kbd> whole Earth &nbsp; <kbd>Esc</kbd> close</p>
    <p>Free data from the Uppsala Conflict Data Program, FEWS NET, EASA, NASA FIRMS, the Smithsonian, GeoCables, US Treasury, the sanctions lists of the US, EU, UK and UN, World Bank, TED and UNDP tenders, US Federal Register, EUR-Lex, legislation.gov.uk, UN, WHO, UNHCR, BIS, CEPII and OEC, IODA, Manifold, Nager.Date, Wikipedia, US and Canadian travel advice, Caldara and Iacoviello, Copernicus, Microsoft Planetary Computer, NASA, NOAA, USGS, GDACS, IMF, World Bank, US EIA, FRED, PortWatch, Open-Meteo, Wikipedia, The Space Devs, CoinGecko, CelesTrak, ESA WorldCover, EOX and OpenStreetMap. <a href="${REPO}" target="_blank" rel="noopener">Source code</a>, MIT licence.</p>
    <button class="btn main" data-do="shut">Close</button>`;
  d.showModal(); d.scrollTop = 0; d.focus({ preventScroll: true });
}

// ---------- Events ----------
document.addEventListener('error', (e) => { const far = e.target.dataset?.far; if (far) { delete e.target.dataset.far; e.target.src = far; } }, true);
const DO = {
  listen(b) { b.classList.toggle('on', sv.listen()); }, moreSigns() { S.moreSigns = !S.moreSigns; render(); }, moreLaw() { S.moreLaw = (S.moreLaw ?? 25) + 40; render(); }, moreAhead() { S.moreAhead = (S.moreAhead ?? 40) + 60; render(); }, moreDiary() { S.moreDiary = true; render(); }, moreRates() { S.moreRates = !S.moreRates; render(); },
  alerts() { S.moreAlerts = !S.moreAlerts; render(); }, moreNews() { S.newsMore = (S.newsMore ?? 30) + 40; render(); }, chat: () => chat.open(),
  swap() { [S.conv.from, S.conv.to] = [S.conv.to, S.conv.from]; store.set('conv', S.conv); render(); },
  here() { pickOnMap((at) => sv.openSpot({ lat: at.lat, lon: at.lng })); },
  spotCompare() { const o = S.spot; drawPlan({ text: `Compare ${o.name}`, method: 'change', before: addDays(today(), -365), after: today(), options: [o], search: '' }); }, spotKeep() { addDialog({ ...S.spot }); },
  fresh() { $('#fresh').hidden = true; S.newsFilter = { ...S.newsFilter, q: '', topic: 'all', where: '', sort: 'new' }; go('news'); render(); },
  film() { film ? stopFilm() : playFilm(); },
  routeSwap() { [S.route.from, S.route.to] = [S.route.to, S.route.from]; tl.keepRoute(); render(); drawRoute(); }, moreTenders() { S.tender.n += 40; render(); }, moreWar() { S.moreWar = !S.moreWar; render(); }, lastDays() { S.diaryDay = null; render(); },
  alertsOn: () => al.turnOn(), alertsOff: () => al.turnOff(),
  close: closeSheet, shut: () => $('#dialog').close(), add: () => addDialog(), refresh: () => refreshMine(true), replan: () => drawPlan(S.plan), save: saveReport,
  forget() { if (confirm('Clear all your saved questions?')) { S.questions = []; store.set('questions', []); render(); } },
  'ask-place'() { const p = S.current; drawPlan({ text: `Compare ${p.name}`, method: p.method, before: addDays(today(), -365), after: today(), options: [p], search: '' }); },
  again() { const r = S.result; drawPlan({ text: r.text, method: r.method, before: r.before.date.slice(0, 10), after: r.after.date.slice(0, 10), options: [r.place], search: '' }); },
  watch() {
    const p = S.current;
    if (p.cat === 'mine') { if (!confirm(`Remove ${p.name} and its readings?`)) return; S.mine = S.mine.filter((x) => x !== p); saveMine(); closeSheet(); drawPlaces(); drawLayers(); return render(); }
    S.watch.has(p.id) ? S.watch.delete(p.id) : S.watch.add(p.id);
    store.set('watch', [...S.watch]); openPlace(p.id, false); render();
  },
  keep() {
    const r = S.result;
    if (S.places.some((p) => p.id === r.place.id)) { S.watch.add(r.place.id); store.set('watch', [...S.watch]); toast(`Watching ${r.place.name}`); return render(); }
    addDialog({ ...r.place, method: r.method });
  },
  csv() { const p = S.current; download(`marsad-${p.id}.csv`, `date,${p.method},clear_share,images\n${historyOf(p).map((h) => `${h.date},${h.value},${h.clear},${h.items.join(' ')}`).join('\n')}\n`, 'text/csv'); },
  async find() {
    const t = $('#plan').other.value.trim(); if (!t) return;
    const run = S.run, now = { ...S.plan, method: $('#plan').method.value, before: $('#plan').before.value, after: $('#plan').after.value };
    const c = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(t);
    if (c && Math.abs(c[1]) <= 85 && Math.abs(c[2]) <= 180) return drawPlan({ ...now, options: [{ id: 'point', name: t, country: 'Coordinates', lat: +c[1], lon: +c[2], km: 4 }] });
    try { const o = await geocode(t); if (run !== S.run) return; o.length ? drawPlan({ ...now, options: o }) : toast(`Nothing found for “${t}”`); } catch { toast('Place search is not answering. Pick the spot on the map instead.'); }
  },
  pick() { const f = $('#plan'), now = { ...S.plan, method: f.method.value, before: f.before.value, after: f.after.value }; pickOnMap((at) => drawPlan({ ...now, options: [{ id: 'point', name: `${at.lat.toFixed(3)}, ${at.lng.toFixed(3)}`, country: 'Picked on the map', lat: at.lat, lon: at.lng, km: 4 }] })); },
  pickmine() { const f = $('#mine'); const keep = { name: f.name.value, method: f.method.value, km: +f.km.value }; pickOnMap((at) => addDialog({ ...keep, lat: at.lat, lon: at.lng })); },
};
document.addEventListener('click', (e) => {
  const point = e.target.closest('[data-point]');
  if (point) return showReading(+point.dataset.point);
  if (!e.target.closest('#ask')) hideHints();
  const b = e.target.closest('button, a');
  if (!b) return;
  const d = b.dataset;
  if (d.do) DO[d.do](b);
  else if (d.tab) go(d.tab);
  else if (d.place) openPlace(d.place);
  else if (d.group) { S.open.has(d.group) ? S.open.delete(d.group) : S.open.add(d.group); render(); }
  else if (d.only) { S.only = d.only; render(); }
  else if (d.view) { $$('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b)); d.view === 'play' ? drawFilm() : showReading(historyOf(S.current).length - 1); }
  else if (d.back) { const f = $('#plan'); f.before.value = addDays(f.after.value || today(), -d.back); }
  else if (d.hint) { $('#q').value = d.hint; hideHints(); $('#q').value = ''; chat.say(d.hint); }
  else if (d.viewWorld) { S.worldView = d.viewWorld; store.set('worldView', S.worldView); if (S.tab !== 'world') go('world'); else { $('#body').scrollTop = 0; render(); mapExtras(); } }
  else if (d.biz) { S.biz = d.biz; store.set('biz', d.biz); $('#body').scrollTop = 0; render(); mapExtras(); }
  else if (d.shut) { const r = S.route; r.closed = r.closed.includes(d.shut) ? r.closed.filter((x) => x !== d.shut) : [...r.closed, d.shut]; tl.keepRoute(); render(); drawRoute(); }
  else if (d.copy) tl.copyLink(d.copy);
  else if (d.tenders) { S.tender = { q: '', where: d.tenders, kind: '', n: 25 }; S.biz = 'tenders'; if (innerWidth <= 860) closeSheet(); go('markets'); }
  else if (d.route) { if (innerWidth <= 860) closeSheet(); tl.openRoute(d.route); }
  else if (d.check) { S.check = { q: d.check, done: d.check }; S.biz = 'check'; if (innerWidth <= 860) closeSheet(); go('markets'); }
  else if (d.lawOn != null) { S.law = { tag: 'all', by: 'all', q: '', on: d.lawOn }; S.worldView = 'law'; S.moreLaw = 25; if (innerWidth <= 860) closeSheet(); if (S.tab !== 'world') go('world'); else { $('#body').scrollTop = 0; render(); } }
  else if (d.themeLaw) { S.law.tag = d.themeLaw; S.moreLaw = 25; render(); }
  else if (d.ahead) { S.aheadKind = d.ahead; S.moreAhead = 40; render(); }
  else if (d.diary) { S.diaryCat = d.diary; render(); }
  else if (d.stories) { const l = d.stories.split(' '); l.length === 1 ? sv.openStory(l[0]) : sv.openStories(l); }
  else if (d.follow) { S.lands = S.lands.includes(d.follow) ? S.lands.filter((x) => x !== d.follow) : [...S.lands, d.follow].slice(-20); wd.saveLands(); sv.openCountry(d.follow); if (['today', 'mine'].includes(S.tab)) render(); toast(S.lands.includes(d.follow) ? 'Following. It now appears on Today.' : 'No longer following'); }
  else if (d.brief) { speechSynthesis?.cancel(); S.briefFr = d.brief === 'fr'; store.set('briefFr', S.briefFr); render(); }
  else if (d.story) sv.openStory(d.story);
  else if (d.topic) { S.newsFilter.topic = d.topic; S.newsMore = 30; render(); }
  else if (d.country) sv.openCountry(d.country);
  else if (d.market) sv.openMarket(d.market);
  else if (d.unword) { S.words = S.words.filter((w) => w !== d.unword); store.set('words', S.words); render(); }
  else if (d.by) { S.group = d.by; render(); }
  else if (d.question) drawResult(S.questions.find((q) => q.id === +d.question));
  else if (d.askfor != null) chat.say(d.askfor);
  else if ('scene' in d) {
    if (b.textContent === 'Hide from map') return showScene(null);
    const p = S.current ?? S.result.place, r = S.current ? historyOf(p).at(-1) : S.result.after;
    showScene(passOf(S.current ?? { method: S.result.method }, r)); b.textContent = 'Hide from map'; flyTo(p);
    if (innerWidth <= 860) { $('#sheet').hidden = true; document.body.classList.remove('sheet'); }
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'find') { S.find = t.value; render(); }
  if (t.id === 'q') drawHints();
  if (t.id === 'frame') { stopFilm(); frameTo(+t.value); }
  if (t.id === 'findLaw') { S.law.q = t.value; S.moreLaw = 25; render(); }
  if (t.id === 'findTender') { S.tender.q = t.value; S.tender.n = 25; render(); }
  if (t.id === 'rFrom' || t.id === 'rTo') tl.fillPorts(t.value);
  if (t.id === 'findNews') { S.newsFilter.q = t.value; S.newsMore = 30; render(); }
  if (t.id === 'convN') { S.conv.n = Math.max(0, +t.value || 0); store.set('conv', S.conv); const x = sv.rate(S.conv.from, S.conv.to); $('#convOut').textContent = `${sv.num(S.conv.n * x, 2)} ${S.conv.to}`; }
  if (t.id === 'findQ') { S.findQ = t.value; render(); }
  if (t.closest('.compare')) t.closest('.compare').style.setProperty('--x', `${t.value}%`);
  if (t.name === 'km' && t.type === 'range') { t.closest('label').querySelector('output').value = t.value; frame(planPlace()); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'base') setBase(t.value);
  if (t.id === 'rFrom' || t.id === 'rTo') { const p = tl.findPort(t.value); S.route[t.id === 'rFrom' ? 'from' : 'to'] = p?.label ?? t.value; tl.keepRoute(); render(); drawRoute(); }
  if (t.id === 'rShip') { S.route.ship = t.value; tl.keepRoute(); render(); drawRoute(); }
  if (t.id === 'tWhere' || t.id === 'tKind') { S.tender[t.id === 'tWhere' ? 'where' : 'kind'] = t.value; S.tender.n = 25; render(); }
  if (t.id === 'diaryDay') { const ok = t.value >= '2010-01-01' && t.value <= today(); S.diaryDay = ok ? t.value : null; if (t.value && !ok) toast('Choose a day between 2010 and today'); render(); }
  if (t.id === 'newsWhere') { S.newsFilter.where = t.value; render(); }
  if (t.id === 'newsSort') { S.newsFilter.sort = t.value; render(); }
  if (t.id === 'lawBy') { S.law.by = t.value; S.moreLaw = 25; render(); }
  if (t.id === 'newsLang') { S.newsFilter.lang = t.value; render(); }
  if (t.id === 'convFrom' || t.id === 'convTo') { S.conv[t.id === 'convFrom' ? 'from' : 'to'] = t.value; store.set('conv', S.conv); render(); }
  if (t.id === 'versus') { S.versus = t.value; store.set('versus', t.value); sv.openCountry(S.country); }
  if (t.dataset.layer) { setLayer(t.dataset.layer, t.checked); drawLayers(); }
  if (t.dataset.cat) { t.checked ? S.off.delete(t.dataset.cat) : S.off.add(t.dataset.cat); store.set('off', [...S.off]); drawPlaces(); }
  if (t.id === 'marks') $$('#sheet .marks').forEach((c) => { c.hidden = !t.checked; });
  if (t.closest('#plan') && t.name === 'place') { const f = $('#plan'), p = S.plan.options[+t.value]; f.km.value = p.km; f.querySelector('output').value = p.km; frame(p); flyTo(p); }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'ask') { const on = $('#hints [aria-selected=true]'); if (on) $('#q').value = on.dataset.hint; hideHints(); const text = $('#q').value; $('#q').value = ''; if (text.trim()) chat.say(text); else chat.open(); }
  if (e.target.id === 'checkForm') { const q = $('#checkName').value.trim(); if (q.replace(/\W/g, '').length < 3 && !/[^\x00-\x7f]{2}/.test(q)) return toast('Write at least three letters'); S.check = { q, done: q }; render(); }
  if (e.target.id === 'follow') { const text = $('#fq').value; $('#fq').value = ''; chat.say(text); }
  if (e.target.id === 'wordForm') { const w = $('#word').value.trim(); if (w && !S.words.some((x) => x.toLowerCase() === w.toLowerCase())) { S.words = [...S.words, w].slice(-20); store.set('words', S.words); render(); const n = sv.byWord(w).length; toast(n ? `${n === 6 ? 'Several' : n} ${n === 1 ? 'story matches' : 'stories match'} now` : 'Following. No story matches yet.'); } }
  if (e.target.id === 'plan') (document.activeElement?.name === 'other' && $('#plan').other.value ? DO.find() : runPlan());
  if (e.target.id === 'mine') {
    const f = e.target, c = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(f.at.value);
    if (!c || Math.abs(c[1]) > 85 || Math.abs(c[2]) > 180) return toast('Write coordinates as latitude, longitude, for example 33.11, -8.61');
    const p = { id: `mine-${Date.now()}`, name: f.name.value.trim(), country: '', cat: 'mine', method: f.method.value, lat: +c[1], lon: +c[2], km: +f.km.value, note: '', history: [] };
    S.mine.push(p); saveMine(); $('#dialog').close(); drawPlaces(); drawLayers(); render(); openPlace(p.id); toast('Added. The first readings take a minute or two.'); refreshMine();
  }
});
function hideHints() { $('#hints').hidden = true; $('#hints').innerHTML = ''; $('#q').setAttribute('aria-expanded', false); $('#q').removeAttribute('aria-activedescendant'); }
function drawHints() {
  const text = $('#q').value.trim().toLowerCase();
  const ask = { change: 'Has {} changed since last year?', vessels: 'How many ships at {} this month?', water: 'Water at {} since last year', heat: 'Flaring at {} since last year', green: 'Vegetation at {} since last year', bare: 'Bare ground at {} since last year' };
  const hits = text.length < 2 ? [] : all().filter((p) => `${p.name} ${p.country}`.toLowerCase().split(/[^\p{L}\d]+/u).some((w) => w.startsWith(text)) || p.name.toLowerCase().startsWith(text)).slice(0, 5);
  if (!hits.length) return hideHints();
  $('#hints').innerHTML = hits.map((p, i) => `<button type="button" role="option" id="hint${i}" tabindex="-1" data-hint="${esc(ask[p.method].replace('{}', p.name))}"><span>${esc(ask[p.method].replace('{}', p.name))}</span><span class="soft">${esc(CATS[p.cat][0])}</span></button>`).join('');
  $('#hints').hidden = false; $('#q').setAttribute('aria-expanded', true);
}
$('#q').addEventListener('keydown', (e) => {
  const list = $$('#hints button');
  if (e.key === 'Escape') { hideHints(); return e.stopPropagation(); }
  if ($('#hints').hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const at = list.findIndex((b) => b.getAttribute('aria-selected') === 'true');
  const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
  list.forEach((b, i) => b.setAttribute('aria-selected', i === (at < 0 && e.key === 'ArrowUp' ? list.length - 1 : next)));
  $('#q').setAttribute('aria-activedescendant', $('#hints [aria-selected=true]').id);
});
$('#theme').onclick = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light'; store.set('theme', r.dataset.theme); };
$('#sheet').addEventListener('toggle', (e) => {
  const part = e.target.dataset?.part;
  if (part && e.target.open && !e.target.dataset.done) { const x = e.target; x.dataset.done = 1; tl.PARTS[part](x.dataset.of).then((h) => { $('div', x).innerHTML = h; }).catch(() => { $('div', x).innerHTML = '<p class="soft">This source is not answering right now.</p>'; delete x.dataset.done; }); }
  const d = e.target, code = d.dataset?.trade ?? d.dataset?.ports;
  if (code && d.open && !d.dataset.done) {
    d.dataset.done = 1;
    (d.dataset.trade ? wd.loadTrade().then((t) => wd.tradeHtml(code, t)) : wd.portsHtml(code)).then((h) => { $('div', d).innerHTML = h; }).catch(() => { $('div', d).innerHTML = '<p class="soft">This source is not answering right now.</p>'; delete d.dataset.done; });
  }
  if (e.target.id !== 'placeWeather' || !e.target.open || e.target.dataset.done) return;
  const p = S.current, box = $('div', e.target); e.target.dataset.done = 1;
  sv.weatherAt(p.lat, p.lon).then((w) => { box.innerHTML = sv.weatherHtml(w); });
}, true);
$('#here').onclick = DO.here;
$('#help').onclick = helpDialog;
$('#layersBtn').onclick = () => { const l = $('#layers'); l.hidden = !l.hidden; $('#layersBtn').setAttribute('aria-expanded', !l.hidden); if (!l.hidden) drawLayers(); };
$('#ground').onclick = () => { S.flat = !S.flat; store.set('flat', S.flat); setGround(); };
$('#world').onclick = () => map?.flyTo({ center: [-2, 24], zoom: 2, padding: sideSpace() });
$('#zin').onclick = () => map?.zoomIn(); $('#zout').onclick = () => map?.zoomOut();
document.addEventListener('keydown', (e) => {
  if (e.target.dataset?.point && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return showReading(+e.target.dataset.point); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && !$('#dialog').open) { S.pick = null; if (map) map.getCanvas().style.cursor = ''; return $('#layers').hidden ? closeSheet() : $('#layersBtn').click(); }
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || $('#dialog').open) return;
  const k = { '/': () => { go('places'); $('#find').focus(); }, a: () => chat.open(), n: () => go('news'), e: () => go('world'), w: () => DO.here(), l: () => $('#layersBtn').click(), t: () => $('#theme').click(), g: () => $('#ground').click(), 0: () => $('#world').click(), '?': helpDialog }[e.key.toLowerCase()];
  if (k) { e.preventDefault(); k(); }
});
function mapEvents() {
map.on('click', async (e) => {
  if (S.pick) { const done = S.pick; S.pick = null; map.getCanvas().style.cursor = ''; return done(e.lngLat.wrap()); }
  const f = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ['places', 'clusters', 'newsdots', 'signs', 'alerts', 'volcanoes', 'quakes', 'hazards', 'lanes', 'sats', 'war', 'heat'] })[0];
  if (!f) return;
  if (f.layer.id === 'newsdots' || f.layer.id === 'signs') return sv.openCountry(f.properties.code);
  if (f.layer.id === 'alerts') return bubble(f.geometry.coordinates, `<b>${esc(f.properties.title)}</b><br>${esc(f.properties.level)} alert. <a href="${safeUrl(f.properties.url)}" target="_blank" rel="noopener">GDACS</a>`);
  const at = f.geometry.coordinates, p = f.properties;
  if (f.layer.id === 'places') openPlace(p.id);
  if (f.layer.id === 'clusters') map.easeTo({ center: at, zoom: (await map.getSource('places').getClusterExpansionZoom(p.cluster_id)) + 0.3 });
  if (f.layer.id === 'quakes') bubble(at, `<b>Magnitude ${(+p.mag).toFixed(1)}</b><br>${esc(p.place)}<br>${shortDate(+p.time)}. <a href="${safeUrl(p.url)}" target="_blank" rel="noopener">USGS</a>`);
  if (f.layer.id === 'hazards') bubble(at, `<b>${esc(p.title)}</b><br>${esc(p.kind)}, ${shortDate(p.time)}. <a href="${safeUrl(p.url)}" target="_blank" rel="noopener">Source</a>`);
  if (f.layer.id === 'war') bubble(at, tl.warText(p));
  if (f.layer.id === 'volcanoes') bubble(at, `<b>${esc(p.name)}</b>, ${esc(p.country)}<br>${esc(p.text)}… <a href="${safeUrl(p.url)}" target="_blank" rel="noopener">Smithsonian and USGS</a>`);
  if (f.layer.id === 'heat') bubble(at, `<b>${p.n} hot points in the last day</b><br>${sv.num(+p.power, 0)} megawatts in a square of about 40 km. A wildfire, burning fields, gas flares or a volcano look the same from here. <a href="https://firms.modaps.eosdis.nasa.gov" target="_blank" rel="noopener">NASA FIRMS</a>`);
  if (f.layer.id === 'lanes') bubble(at, `<b>${esc(p.label)}</b><br>Seven-day average, IMF PortWatch`);
  if (f.layer.id === 'sats') bubble(at, `<b>${esc(p.name)}</b><br>${/Sentinel-1/.test(p.name) ? 'Radar satellite. Marsad counts ships with it.' : /Sentinel-2/.test(p.name) ? 'Colour imaging satellite. Marsad measures ground change with it.'   : /Space Station/.test(p.name) ? 'The International Space Station, with its crew.' : 'NASA and USGS imaging satellite.'}`);
});
// Hovering a place shows its reading without a click.
let hover;
map.on('mousemove', 'places', (e) => {
  if (S.pick || !matchMedia('(hover: hover)').matches) return;
  const f = e.features[0], p = placeById(f.properties.id);
  if (!p || hover?.id === p.id) return;
  hover?.box.remove();
  const s = statusOf(p);
  hover = { id: p.id, box: new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'hover' }).setLngLat(f.geometry.coordinates).setHTML(`<b>${esc(p.name)}</b><br>${s.now ? `${esc(METHODS[p.method].label)}: ${esc(format(p.method, s.now.value))}${isOdd(p) ? `<br><span class="${s.state}">${STATE_TEXT[s.state]}</span>` : ''}` : 'No reading yet'}`).addTo(map) };
});
map.on('mouseleave', 'places', () => { hover?.box.remove(); hover = null; });
map.on('contextmenu', (e) => { e.preventDefault(); const at = e.lngLat.wrap(); sv.openSpot({ lat: at.lat, lon: at.lng }); });
for (const l of ['places', 'clusters', 'newsdots', 'signs', 'alerts', 'quakes', 'hazards', 'lanes', 'sats', 'war', 'volcanoes', 'heat']) {
  map.on('mouseenter', l, () => { if (!S.pick) map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', l, () => { if (!S.pick) map.getCanvas().style.cursor = ''; });
}
}

// ---------- Shared with the other modules, and refreshing ----------
const ctx = { live: LIVE, render: () => render(), go: (t) => go(t), drawRoute,  newest, S, all, placeById, statusOf, json, openSheet, toast, frame, geocode, lanes: laneList, satellite: ask, loadLive, zoom: () => map?.getZoom() ?? 3, flyTo: (at, z) => flyTo(at, z) };
const FILES = { state: (x) => x.asof ?? '', news: (x) => x.asof ?? '', world: (x) => x.asof?.hazards ?? '', brief: (x) => x.asof ?? '', watch: (x) => x.asof?.all ?? '', countries: (x) => x.asof ?? '' };
const KEY = { watch: 'watchData' };
function take(name, x) {
  if (!x) return false;
  const k = KEY[name] ?? name, was = S[k];
  if (was && !was.partial && FILES[name](x) <= FILES[name](was) && was !== x && Object.keys(was).length > 2) return false;
  S[k] = x; if (name === 'news') S.partial = !!x.partial;
  return true;
}
// Each file is shown as soon as it lands, without waiting for the others.
async function loadData(land) {
  const known = new Set(sv.stories().map((x) => x.id)), first = !S.news || S.partial;
  await Promise.all(Object.keys(FILES).filter((n) => n !== 'countries' || !S.countriesFresh).map(async (n) => { const x = await newest(`${n}.json`, FILES[n]).catch(() => null); if (n === 'countries' && x) S.countriesFresh = true; if (take(n, x)) land?.(n); }));
  S.checked = Date.now();
  clock();
  return first ? 0 : sv.stories().filter((x) => !known.has(x.id)).length;
}
// What this device saw last time, shown while the new files travel.
async function loadKept(land) {
  if (!('caches' in window)) return;
  await Promise.all(Object.keys(FILES).map(async (n) => { const r = await caches.match(`data/${n}.json`, { ignoreSearch: true }).catch(() => null); if (r && !S.landed?.has(n) && take(n, await r.json().catch(() => null))) land(n); }));
}
// Between two runs of the job, the browser itself reads the outlets that allow it, so the page is never older than its reader.
const LIVE_EVERY = 12 * 6e4;
async function liveNews(land) {
  const news = S.news; if (!news || S.partial || S.liveBusy || document.hidden || navigator.connection?.saveData) return 0;
  if (Date.now() - Math.max(+new Date(news.asof), S.liveAt ?? 0) < LIVE_EVERY) return 0;
  S.liveBusy = true;
  try {
    const items = [], from = (news.sources ?? []).filter((x) => x.live), cut = Date.now() - 2 * 864e5; let ok = 0;
    await Promise.all(from.map(async (x) => {
      try {
        const r = await fetch(x.live, { signal: AbortSignal.timeout(15000), credentials: 'omit' }); if (!r.ok) return;
        items.push(...readFeed(await r.text()).filter((n) => +new Date(n.date) > cut).slice(0, 40).map(({ text, ...n }) => ({ ...n, site: x.site, from: x.from, lang: x.lang, topic: x.topic }))); ok++;
      } catch { /* the next round tries again */ }
    }));
    if (ok < 3 || S.news !== news) return 0;
    const { stories, fresh } = joinStories(news.stories, items, S.places);
    S.news = { ...news, stories }; S.liveAt = Date.now(); clock();
    land?.(fresh);
    return fresh;
  } finally { S.liveBusy = false; }
}
const offer = (n) => { if (!n) return; if (['today', 'news'].includes(S.tab) && !$('#body').scrollTop && !document.activeElement?.closest?.('#body input')) return render(); $('#fresh').hidden = false; $('#fresh').textContent = `${n} new ${n === 1 ? 'story' : 'stories'}`; };
const clock = () => { const at = Math.max(+new Date(S.news?.asof ?? S.state.asof ?? 0), S.liveAt ?? 0); $('#asof').textContent = at ? `Updated ${sv.ago(at)}` : ''; };
// New data arrives while the page is open. Reading is never interrupted: a button offers the new stories.
async function refresh() {
  if (document.hidden) return;
  if (Date.now() - S.checked < 9.5 * 6e4) return void liveNews(offer);
  S.checked = Date.now();
  const n = await loadData().catch(() => 0);
  if (n) { $('#fresh').hidden = false; $('#fresh').textContent = `${n} new ${n === 1 ? 'story' : 'stories'}`; }
  drawPlaces();
  if (S.tab === 'today' && !$('#body').scrollTop) render();
  liveNews(offer);
  for (const l of ['alerts', 'lanes', 'newsdots', 'signs']) if (liveOn(l)) loadLive(l);
}
setInterval(() => { clock(); refresh(); al.tick(); }, 6e4);
document.addEventListener('visibilitychange', refresh);

// ---------- Start ----------
chat.connect(ctx); sv.connect(ctx); wd.connect(ctx); tl.connect(ctx); al.connect(ctx);
// The page itself carries the top of the news, so there is something to read before anything else loads.
try { const b = JSON.parse($('#boot')?.textContent || 'null'); if (b) { take('news', { ...b.news, partial: true }); take('brief', b.brief); if (b.watch) take('watch', { ...b.watch, partial: true }); } } catch { /* the files follow */ }
render(); clock();
S.lastVisit = store.get('visit', null); store.set('visit', today());
const leaving = () => { if (document.hidden) store.set('seenAt', Date.now()); };
document.addEventListener('visibilitychange', leaving); addEventListener('pagehide', () => store.set('seenAt', Date.now()));
let drawing;
S.landed = new Set();
const landed = (n, fresh = true) => { if (fresh) S.landed.add(n); cancelAnimationFrame(drawing); drawing = requestAnimationFrame(() => { if (!document.activeElement?.closest?.('#body input')) render(); clock(); if (n === 'state') drawPlaces(); }); };
const kept = loadKept((n) => landed(n, false));
json('data/trackers.json').then((l) => { S.places = l; landed('places'); drawPlaces(); drawLayers(); hash(); }, () => toast('The list of places could not be loaded. Reload the page.'));
const files = loadData(landed);
// Links to one place, story, country, voyage or tab.
function hash() {
  const h = new URLSearchParams(location.hash.slice(1)), id = h.get('place'), tab = h.get('tab');
  if (id && S.current?.id !== id) files.then(() => openPlace(id));
  if (h.get('country')) files.then(() => sv.openCountry(h.get('country')));
  if (h.get('story')) files.then(() => sv.openStory(h.get('story')));
  if (h.get('route')) tl.openRoute(h.get('route'));
  if (tab && VIEWS[tab]) go(tab);
}
addEventListener('hashchange', hash);
async function startMap() {
  try { await script('web/vendor/maplibre-gl.js'); await document.fonts.load('14px Archivo').catch(() => {}); map = createMap(); } catch { return noMap(); }
  mapEvents();
  await new Promise((ok) => map.once('style.load', ok));
  ready = true; map.setPadding(sideSpace()); setGround(); drawPlaces(); showTabMap(); mapExtras();
  if (S.current) { frame(S.current); flyTo(S.current); }
  for (const [k, on] of Object.entries(S.layers)) if (on) setLayer(k, true);
}
requestAnimationFrame(() => setTimeout(startMap));
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
setInterval(() => { if (liveOn('sats')) loadLive('sats'); if (liveOn('dark')) loadLive('dark'); }, 5000);
await Promise.all([kept, files]);
liveNews(offer);
refreshMine();
