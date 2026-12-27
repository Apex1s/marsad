// Business and conflict tools: sea routes with closed passages, open tenders, a name check against sanctions lists, armed violence, who tells a story.
import { esc, safeUrl, shortDate, store, $ } from './ui.js';
import { readSea, findRoute, nautical, sailing, PASSAGES, CLOSABLE } from '../core/route.js';
import { readLists, searchNames, KIND } from '../core/lists.js';
import { told, SIDES, insideOut, silentAtHome } from '../core/angles.js';
import { readDiary, dayPage, pagesUrl } from '../core/diary.js';
import { fold } from '../core/stories.js';
import * as sv from './services.js';
import * as wd from './world.js';

let c;
export const connect = (context) => { c = context; };
const link = (url, label, soft = '') => `<a class="news" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer"><span>${label}</span>${soft ? `<span class="soft">${soft}</span>` : ''}</a>`;
const src = (label, url) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
const whole = (n) => Math.round(n).toLocaleString('en-GB');
const BUSY = '<p class="soft gap">Loading</p>', FAIL = '<p class="empty">This list is not answering right now. Try again in a minute.</p>';

// Files that are only read when someone needs them. A failed one is asked for again next time.
const box = {};
export const file = (name) => (box[name] ??= c.newest(`${name}.json`, (x) => x?.asof ?? '').then((x) => { if (!x) throw new Error('missing'); return (c.S.files ??= {})[name] = x; }).catch((e) => { delete box[name]; throw e; }));
const have = (name) => c.S.files?.[name];
function need(name, then) { if (have(name)) return then(have(name)); if (c.S.missing?.[name]) return FAIL; file(name).then(() => c.render(), () => { (c.S.missing ??= {})[name] = 1; c.render(); setTimeout(() => { delete c.S.missing[name]; }, 3e4); }); return BUSY; }

// ---------- Business: one tab, four tools ----------
const BIZ = { prices: ['Prices', () => sv.marketsView()], routes: ['Routes', routesView], tenders: ['Tenders', tendersView], check: ['Sanctions', checkView] };
export const bizView = () => (BIZ[c.S.biz] ? c.S.biz : 'prices');
export const business = () => `<div class="seg full">${Object.entries(BIZ).map(([k, [l]]) => `<button data-biz="${k}" aria-pressed="${bizView() === k}">${l}</button>`).join('')}</div>${BIZ[bizView()][1]()}`;

// ---------- Sea routes ----------
const SHIP = { bulk: ['Bulk carrier, 12.5 knots', 12.5], tanker: ['Oil tanker, 12.5 knots', 12.5], box: ['Container ship, 16 knots', 16], big: ['Very large ship, 12 knots, too big for Panama', 12, ['panama']] };
let sea, ports;
const net = () => (sea ??= Promise.all([c.json('web/vendor/sea.json'), c.json('web/vendor/ports.json')]).then(([s, p]) => { ports = p.map(([name, code, lon, lat, main]) => ({ name, code, at: [lon, lat], main, label: `${name}, ${sv.nation(code)}` })); return (c.S.sea = readSea(s)); }).catch((e) => { sea = null; throw e; }));
export const ready = net;
export function findPort(text) {
  const q = fold(text ?? '').replace(/[^a-z0-9]+/g, ' ').trim(); if (!q || !ports) return null;
  const key = (p) => fold(p.label).replace(/[^a-z0-9]+/g, ' ').trim(), nm = (p) => fold(p.name).replace(/[^a-z0-9]+/g, ' ').trim();
  return ports.find((p) => key(p) === q) ?? [...ports].filter((p) => nm(p) === q || nm(p).startsWith(`${q} `)).sort((a, b) => (b.main ?? 0) - (a.main ?? 0) || a.name.length - b.name.length)[0] ?? null;
}
export function suggestPorts(text) {
  const q = fold(text).trim(); if (q.length < 2 || !ports) return [];
  return ports.filter((p) => fold(p.label).split(/[^a-z0-9]+/).some((w) => w.startsWith(q)) || fold(p.label).startsWith(q)).sort((a, b) => fold(b.name).startsWith(q) - fold(a.name).startsWith(q) || (b.main ?? 0) - (a.main ?? 0) || a.name.localeCompare(b.name)).slice(0, 12);
}
const route = () => (c.S.route ??= { from: 'Jorf Lasfar, Morocco', to: 'Paradip, India', ship: 'bulk', closed: [], ...store.get('route', {}) });
export const keepRoute = () => store.set('route', route());
const LANE = (p) => c.lanes().find((l) => l.name === PASSAGES[p]);
export function measure(from, to, closed = [], ship = 'bulk') {
  const a = findPort(from), b = findPort(to); if (!a || !b || a === b || !c.S.sea) return { a, b };
  const never = SHIP[ship]?.[2] ?? [], open = findRoute(c.S.sea, a.at, b.at, never), now = closed.length ? findRoute(c.S.sea, a.at, b.at, [...never, ...closed]) : open;
  return { a, b, open, now, knots: SHIP[ship]?.[1] ?? 12.5 };
}
const daysText = (d) => (d < 1.5 ? `${Math.max(1, Math.round(d * 24))} hours` : `${d < 10 ? d.toFixed(1) : Math.round(d)} days`);
// Voyages that show what a closed passage changes for world trade.
const LANES = [['Shanghai, China', 'Rotterdam, Netherlands', 'Asia to Europe'], ['Ras Tanura, Saudi Arabia', 'Rotterdam, Netherlands', 'Gulf oil to Europe'], ['Ras Tanura, Saudi Arabia', 'Ningbo, China', 'Gulf oil to China'], ['Jorf Lasfar, Morocco', 'Paradip, India', 'Moroccan fertilizer to India'], ['Jorf Lasfar, Morocco', 'Santos, Brazil', 'Moroccan fertilizer to Brazil'], ['Mumbai, India', 'Hamburg, Germany', 'India to Europe'], ['Shanghai, China', 'New York, United States', 'China to the US east coast'], ['Houston, United States', 'Tokyo, Japan', 'US gas and grain to Japan'], ['Santos, Brazil', 'Shanghai, China', 'Brazilian soy to China'], ['Odesa, Ukraine', 'Alexandria, Egypt', 'Black Sea grain to Egypt'], ['Singapore, Singapore', 'Genoa, Italy', 'Southeast Asia to the Mediterranean'], ['Ras Laffan, Qatar', 'Barcelona, Spain', 'Qatari gas to Spain']];
function routesView() {
  if (!c.S.sea) { net().then(() => { c.render(); c.drawRoute(); }, () => { c.S.noSea = 1; c.render(); }); return c.S.noSea ? FAIL : BUSY; }
  const r = route(), m = measure(r.from, r.to, r.closed, r.ship), k = m.knots, shut = r.closed.map((p) => PASSAGES[p]);
  const field = (id, v, l) => `<label>${l}<input id="${id}" list="portList" autocomplete="off" value="${esc(v)}" placeholder="Type a port or a country"></label>`;
  const via = (x) => x.via.filter((p) => PASSAGES[p]), extra = m.now && m.open ? m.now.km - m.open.km : 0;
  const result = !m.a || !m.b ? `<p class="box">${esc(!m.a ? r.from : r.to) || 'That'} is not in the list of ports. Choose one of the suggestions.</p>` : m.a === m.b ? '<p class="box">Choose two different ports.</p>' : !m.now ? `<p class="lead" style="margin-top:16px">No way by sea</p><p class="soft">With ${esc(shut.join(' and '))} closed, ships cannot get from ${esc(m.a.name)} to ${esc(m.b.name)}.</p>`
    : `<p class="big2 num" style="margin-top:16px">${daysText(sailing(m.now.km, k))}</p><p>${whole(nautical(m.now.km))} nautical miles, ${whole(m.now.km)} km, from ${esc(m.a.name)} to ${esc(m.b.name)}.</p>
      ${extra > 60 ? `<p class="box" style="margin-top:10px"><b>${daysText(sailing(extra, k))} longer</b> than with ${esc(shut.join(' and '))} open, ${whole(nautical(extra))} more nautical miles (${Math.round((extra / m.open.km) * 100)}%).</p>` : r.closed.length ? '<p class="soft">This voyage does not use a passage you closed.</p>' : ''}
      ${via(m.now).length ? `<h3 class="gap">Passages on the way</h3><table><thead><tr><th>Passage</th><th>Ships a day</th><th>Vs usual</th></tr></thead><tbody>${via(m.now).map((p) => { const l = LANE(p), d = l?.past ? Math.round((l.now / l.past - 1) * 100) : null; return `<tr><td>${esc(PASSAGES[p])}</td><td>${l ? l.now : ''}</td><td class="${d <= -15 ? 'down' : d >= 15 ? 'up' : 'soft'}">${d == null ? '' : Math.abs(d) < 1 ? 'same' : `${d < 0 ? '−' : '+'}${Math.abs(d)}%`}</td></tr>`; }).join('')}</tbody></table>` : '<p class="soft" style="margin-top:8px">Open sea all the way, no narrow passage.</p>'}`;
  const hit = r.closed.length ? LANES.map(([a, b, t]) => { const x = measure(a, b, r.closed, 'bulk'); return x.open && { t, a: x.a, b: x.b, cut: !x.now, more: x.now ? sailing(x.now.km - x.open.km, 12.5) : 0 }; }).filter((x) => x && (x.cut || x.more > 0.3)).sort((x, y) => y.cut - x.cut || y.more - x.more) : [];
  return `<form id="routeForm" class="form" style="margin-top:12px">${field('rFrom', r.from, 'From')}${field('rTo', r.to, 'To')}<datalist id="portList"></datalist>
      <label class="wide">Ship<select id="rShip">${Object.entries(SHIP).map(([v, [l]]) => `<option value="${v}" ${r.ship === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="wide btns"><button type="button" class="btn" data-do="routeSwap">Swap</button><button type="button" class="btn" data-copy="route">Copy link</button></div></form>
    <h3 class="gap">What if a passage closes?</h3><div class="chips">${CLOSABLE.map((p) => `<button data-shut="${p}" aria-pressed="${r.closed.includes(p)}">${esc(PASSAGES[p].replace(/ Strait$/, ''))}</button>`).join('')}</div>
    <div id="routeOut" aria-live="polite">${result}</div>
    ${hit.length ? `<section class="sec"><h3>What it changes elsewhere</h3><table><tbody>${hit.map((x) => `<tr><td>${esc(x.t)}<span class="soft" style="display:block;font-size:13px">${esc(x.a.name)} to ${esc(x.b.name)}</span></td><td>${x.cut ? '<span class="up">cut off by sea</span>' : `+${daysText(x.more)}`}</td></tr>`).join('')}</tbody></table><p class="soft small" style="margin-top:8px">At 12.5 knots.</p></section>` : ''}
    <p class="soft small sec">Sailing time only, without waiting, loading or canal queues. Distances follow usual shipping lanes and are within a few percent of published tables. Not for navigation. Lanes from Oak Ridge National Laboratory and Eurostat, through ${src('searoute', 'https://github.com/genthalili/searoute-py')}. Ship counts from IMF PortWatch.</p>`;
}
export function routeLines() {
  const r = route(), m = measure(r.from, r.to, r.closed, r.ship); if (!m.now && !m.open) return null;
  return { now: m.now?.line, before: r.closed.length && m.open && (!m.now || m.now.km - m.open.km > 60) ? m.open.line : null, stops: [m.a, m.b].map((p) => ({ lon: p.at[0], lat: p.at[1], name: p.name })) };
}
export const routeHash = () => { const r = route(); return `route=${encodeURIComponent([r.from, r.to, r.ship, r.closed.join('.')].join('~'))}`; };
export function openRoute(text) { const [from, to, ship, closed] = text.split('~'); c.S.route = { from, to: to ?? '', ship: SHIP[ship] ? ship : 'bulk', closed: (closed ?? '').split('.').filter((p) => CLOSABLE.includes(p)) }; keepRoute(); c.S.biz = 'routes'; c.go('markets'); }

// ---------- Tenders ----------
const left = (d) => { const n = Math.round((new Date(d) - new Date(new Date().toISOString().slice(0, 10))) / 864e5); return n <= 0 ? 'closes today' : n === 1 ? 'closes tomorrow' : `${n} days left`; };
export const tenderRow = (t) => link(t.url, esc(t.title), `${[t.code && esc(sv.nation(t.code)), t.kind, t.by].filter(Boolean).join(', ')}. ${left(t.ends)}, ${shortDate(t.ends)}`);
export const openTenders = (l) => l.filter((t) => t.ends >= new Date().toISOString().slice(0, 10));
function tendersView() {
  const f = (c.S.tender ??= { q: '', where: '', kind: '', n: 25 });
  return need('tenders', (d) => {
    const all = openTenders(d.list), q = fold(f.q.trim()).split(/\s+/).filter(Boolean), base = all.filter((t) => q.every((w) => fold(`${t.title} ${t.about}`).includes(w)));
    const list = base.filter((t) => (!f.where || t.code === f.where) && (!f.kind || t.kind === f.kind)), lands = {}; for (const t of all) if (t.code) lands[t.code] = (lands[t.code] ?? 0) + 1;
    return `<label class="sr" for="findTender">Search tenders</label><input id="findTender" class="search" type="search" style="margin-top:4px" placeholder="Search ${all.length} open tenders" value="${esc(f.q)}">
      <div class="picks"><label class="sr" for="tWhere">Country</label><select id="tWhere"><option value="">Any country</option>${Object.entries(lands).map(([k, n]) => [k, n, sv.nation(k)]).sort((a, b) => a[2].localeCompare(b[2])).map(([k, n, l]) => `<option value="${k}" ${f.where === k ? 'selected' : ''}>${esc(l)} (${n})</option>`).join('')}</select>
      <label class="sr" for="tKind">Kind</label><select id="tKind"><option value="">Any kind</option>${['Goods', 'Works', 'Services', 'Consulting'].map((k) => `<option ${f.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
      ${list.slice(0, f.n).map(tenderRow).join('') || '<p class="empty">No open tender matches. Try fewer words.</p>'}
      ${list.length > f.n ? '<button class="btn" data-do="moreTenders" style="margin-top:12px">Show more</button>' : ''}
      <p class="soft small sec">Open calls paid for by the World Bank, the European Union and its members abroad, and the UN Development Programme, in developing and emerging countries. Read ${sv.ago(d.asof)}. National tender portals, Morocco’s included, offer no open feed. Always check the date and the papers on the official page.</p>`;
  });
}

// ---------- Name check ----------
function checkView() {
  const f = (c.S.check ??= { q: '', done: '' });
  const head = `<form id="checkForm" class="inline" style="margin-top:12px"><label class="sr" for="checkName">Name to look up</label><input id="checkName" class="search" maxlength="90" autocomplete="off" placeholder="Company, person, ship or IMO number" value="${esc(f.q)}"><button class="btn main">Check</button></form>`;
  const foot = (d) => `<p class="soft small sec">${d ? `${whole(d.rows.length)} entries: ${Object.keys(d.links).map((k) => `${src(LISTS[k], d.links[k])}${d.dates[k] ? `, read ${shortDate(d.dates[k])}` : ''}`).join('; ')}. ` : ''}The search runs on your device: the name you type is not sent anywhere. A first look, not legal advice. The official lists decide, and companies owned by a listed person can be covered without being named.</p>`;
  if (!f.done) return `${head}<p style="margin-top:14px">Is a buyer, a supplier or a ship on a sanctions list? This looks in the lists of the United States, the European Union, the United Kingdom and the United Nations at once.</p>${foot()}`;
  return head + need('sanctions', (d) => {
    c.S.names ??= readLists(d);
    const l = searchNames(c.S.names, f.done), exact = l.filter((x) => x.score >= 0.97), close = l.filter((x) => x.score < 0.97).slice(0, 12);
    const row = (x) => `<div class="line"><b>${esc(x.name)}</b><span class="soft">${LISTS[x.list]}, ${esc(x.why)}. ${KIND[x.kind]}${x.where ? `, ${esc(x.where)}` : ''}${x.born ? `, born ${esc(x.born)}` : ''}${x.by !== x.name ? `. Also known as ${esc(x.by)}` : ''}</span></div>`;
    return `<p class="lead" style="margin-top:16px">${exact.length ? `${exact.length === 30 ? 'Many entries carry' : exact.length === 1 ? 'One entry carries' : `${exact.length} entries carry`} this name` : l.length ? 'No exact match' : 'Nothing found'}</p>
      ${exact.length ? `${exact.map(row).join('')}${exact.some((x) => x.kind === 'p') ? '<p class="box small" style="margin-top:10px">Many people share a name. Compare the country and the year of birth before you conclude anything.</p>' : ''}` : `<p class="soft">“${esc(f.done)}” is not in the four lists as written.${l.length ? ' These look alike:' : ' Try another spelling, or the name in its own country.'}</p>`}
      ${close.length ? `${exact.length ? '<h3 class="gap">Close names</h3>' : ''}${close.map(row).join('')}` : ''}${foot(d)}`;
  });
}
const LISTS = { US: 'United States', EU: 'European Union', UK: 'United Kingdom', UN: 'United Nations' };

// ---------- Armed violence ----------
const month = (k, long) => new Date(`${k}-15`).toLocaleDateString('en-GB', { month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const TYPE = { 1: 'Fighting between a state and an armed group or another state', 2: 'Fighting between armed groups', 3: 'Attack on civilians' };
export const tally = (d, code) => Object.keys(d.sums).sort().map((k) => [k, ...(d.sums[k][code] ?? [0, 0])]);
export function monthBars(rows) {
  const top = Math.max(1, ...rows.map((r) => r[2]));
  return `<div class="months" role="img" aria-label="Deaths each month: ${rows.map((r) => `${month(r[0])} ${r[2]}`).join(', ')}">${rows.map((r) => `<i style="--h:${Math.max(2, (r[2] / top) * 100)}%" title="${month(r[0], 1)}: ${whole(r[2])} deaths, ${r[1]} events"></i>`).join('')}</div>`;
}
export function warView() {
  return need('conflicts', (d) => {
    const now = d.sums[d.month], keys = Object.keys(d.sums).sort(), was = d.sums[keys.at(-2)] ?? {}, all = Object.entries(now).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0]), sum = (o, i) => Object.values(o).reduce((s, x) => s + x[i], 0), n = c.S.moreWar ? 60 : 12;
    return `<p class="soft small">Every dot on the map is one event of ${month(d.month, 1)}, the last month counted. Tap a dot to read it.</p>
      <p class="lead" style="margin-top:10px">${whole(sum(now, 1))} deaths in ${whole(sum(now, 0))} events</p><p class="soft">${month(d.month, 1)}, in ${all.length} countries. The month before: ${whole(sum(was, 1))} deaths.</p>
      ${all.slice(0, n).map(([k, [ev, dead]]) => { const b = was[k]?.[1] ?? 0; return `<button class="row" data-country="${k}"><b>${esc(sv.nation(k))}</b><span class="val">${whole(dead)}</span><span class="soft">${ev} ${ev === 1 ? 'event' : 'events'}</span><span class="soft when">${dead >= 20 || b >= 20 ? (dead > b * 1.25 ? `<span class="up">▲ from ${whole(b)}</span>` : dead < b * 0.75 ? `<span class="down">▼ from ${whole(b)}</span>` : `was ${whole(b)}`) : ''}</span></button>`; }).join('')}
      ${all.length > 12 ? `<button class="btn" data-do="moreWar" style="margin-top:10px">${c.S.moreWar ? 'Show fewer' : `Show all ${all.length}`}</button>` : ''}
      ${skiesHtml()}${foodHtml()}
      <p class="soft small sec">Deaths counted from news reports by the ${src('Uppsala Conflict Data Program', 'https://ucdp.uu.se')} (candidate events, CC BY 4.0), published about three weeks after each month ends. Real numbers can be higher. Names of armed groups are the researchers’ own.</p>`;
  });
}
const W = () => c.S.watchData ?? {};
export const skyOf = (code) => (W().skies ?? []).find((x) => x.where.includes(code));
export const foodOf = (code) => (W().food ?? []).find((x) => x.code === code);
const skiesHtml = () => { const l = W().skies ?? []; return l.length ? `<section class="sec"><h3>Airlines told to beware</h3>${l.map((x) => link(x.url, esc(x.title), `Since ${shortDate(x.since)}${x.until ? `, in force until ${shortDate(x.until)}` : ''}`)).join('')}<p class="soft small" style="margin-top:6px">Conflict zone bulletins of the European Union Aviation Safety Agency.</p></section>` : ''; };
const foodHtml = () => { const l = (W().food ?? []).filter((x) => x.phase >= 3); return l.length ? `<section class="sec"><h3>Where food runs short</h3>${l.slice(0, 14).map((x) => `<button class="row" data-country="${x.code}"><b>${esc(sv.nation(x.code))}</b><span class="val ${x.phase >= 4 ? 'up' : ''}">${x.word}</span><span class="soft">${x.share == null ? 'Some households, no detail by area' : `${x.share}% of its areas in crisis or worse`}</span></button>`).join('')}<p class="soft small" style="margin-top:6px">Worst level reached in part of each country, on the five-step IPC scale. Source: ${src('FEWS NET', 'https://fews.net')}.</p></section>` : ''; };
export async function warDots() {
  const d = await file('conflicts');
  return d.events.map(([lat, lon, day, dead, a, b, kind, place, by, code]) => ({ lat, lon, dead, day: `${d.month}-${day}`, a: d.sides[a], b: d.sides[b], kind, place, by, code })).sort((x, y) => y.dead - x.dead);
}
export const warText = (p) => `<b>${+p.dead ? `${whole(+p.dead)} ${+p.dead === 1 ? 'death' : 'deaths'} counted` : 'No death confirmed'}</b><br>${esc(p.place || sv.nation(p.code))}, ${shortDate(p.day)}<br>${+p.kind === 3 ? `${esc(p.a)}, attack on civilians` : `${esc(p.a)} and ${esc(p.b)}`}<br><span class="soft">Reported by ${esc(p.by)}. Counted by <a href="https://ucdp.uu.se" target="_blank" rel="noopener">UCDP</a></span>`;

// ---------- Any day in the past ----------
const DAYS = new Map();
export function dayView(day) {
  const got = DAYS.get(day);
  if (!got) {
    DAYS.set(day, 'wait');
    Promise.all([c.json(pagesUrl([dayPage(day)])).then((d) => { const p = d.query.pages[0]; return p?.revisions ? readDiary(p.revisions[0].slots.main.content, day).filter((x) => !/^sports?$/i.test(x.cat)) : []; }), file('history').then((h) => h.days[day] ?? null, () => null)]).then(([l, h]) => DAYS.set(day, { l, h }), () => DAYS.set(day, 'fail')).then(() => c.render());
  }
  if (!got || got === 'wait') return BUSY;
  if (got === 'fail') { DAYS.delete(day); return FAIL; }
  const cats = [...new Set(got.l.map((e) => e.cat))];
  return `${got.h?.top?.length ? `<h4 class="day">Most covered in Marsad that day</h4>${got.h.top.map(([t, n, k, url]) => link(url, esc(t), `${n} ${n === 1 ? 'outlet' : 'outlets'}${k > 1 ? ` in ${k} countries` : ''}`)).join('')}` : ''}
    ${cats.map((x) => `<h4 class="day">${esc(x)}</h4>${got.l.filter((e) => e.cat === x).map(wd.diaryRow).join('')}`).join('') || '<p class="empty">Wikipedia has no page for that day.</p>'}`;
}

// ---------- Who tells the story ----------
const TONE = { west: '#6f8cff', russia: '#e36b6b', east: '#e8b64c', asia: '#4fb8a5', mena: '#a689f0', africa: '#7fbf5a', latin: '#e58ab8', world: '#9aa3b5' };
export function tellers(s) {
  const t = told(s, c.S.news?.sources ?? []), quiet = silentAtHome(s);
  if (s.by.length < 2) return '';
  return `<div><h3>Who tells it</h3><div class="mix" aria-hidden="true">${t.sides.map((x) => `<i style="--w:${x.share * 100}%;--t:${TONE[x.side]}"></i>`).join('')}</div>
    <ul class="key">${t.sides.map((x) => `<li><i style="--t:${TONE[x.side]}"></i>${SIDES[x.side]}<b class="num">${x.sites.length}</b></li>`).join('')}</ul>
    ${t.state.length ? `<p class="soft small">${t.state.length} of ${s.by.length} state-run: ${esc(t.state.join(', '))}.</p>` : ''}
    ${quiet ? `<p class="box small">I found no headline like it among the ${quiet.read} outlets I read in ${esc(sv.nation(quiet.home))}. I read English and French editions only, so they may have it in another language.</p>` : ''}</div>`;
}
export function insideHtml(code) {
  const x = insideOut(sv.stories(), code), n = (c.S.news?.sources ?? []).filter((s) => s.from === code && s.ok).length;
  if (!n || !x.inside.length || !x.abroad.length) return '';
  const top = (l) => [...l].sort((a, b) => b.by.length - a.by.length || (a.date < b.date ? 1 : -1)).slice(0, 4).map(sv.storyRow).join('');
  return `<details><summary>Told from inside, told from abroad</summary><div><h4>Carried by outlets in ${esc(sv.nation(code))}</h4>${top(x.inside)}<h4>Only carried abroad</h4>${top(x.abroad)}<p class="soft small" style="margin-top:8px">I read ${n} ${n === 1 ? 'outlet' : 'outlets'} there, in English or French.</p></div></details>`;
}

// ---------- Parts of a country profile, read when opened ----------
export const PARTS = {
  war: async (code) => { const d = await file('conflicts'), rows = tally(d, code), sum = rows.reduce((s, r) => s + r[2], 0); if (!rows.some((r) => r[1])) return '<p class="soft">No deadly event counted in the last year.</p>'; const last = rows.at(-1), l = (await warDots()).filter((e) => e.code === code).slice(0, 5); return `<p>${whole(last[2])} deaths in ${month(last[0], 1)}, ${whole(sum)} over ${rows.length} months.</p>${monthBars(rows)}<p class="axis2 soft small"><span>${month(rows[0][0], 1)}</span><span>${month(last[0], 1)}</span></p>${l.length ? `<h4>Deadliest events of ${month(d.month, 1)}</h4>${l.map((e) => `<div class="line"><b>${esc(e.place || sv.nation(code))}: ${whole(e.dead)}</b><span class="soft">${shortDate(e.day)}. ${e.kind === 3 ? `${esc(e.a)}, attack on civilians` : `${esc(e.a)} and ${esc(e.b)}`}</span></div>`).join('')}` : ''}<p class="soft small" style="margin-top:6px">Source: Uppsala Conflict Data Program, from news reports.</p>`; },
  tenders: async (code) => { const l = openTenders((await file('tenders')).list).filter((t) => t.code === code); return l.length ? `${l.slice(0, 6).map(tenderRow).join('')}${l.length > 6 ? `<button class="btn" data-tenders="${code}" style="margin-top:8px">All ${l.length}</button>` : ''}` : '<p class="soft">No open tender right now from the World Bank, the EU or UNDP.</p>'; },
};
export const profileParts = (code) => `<details data-part="war" data-of="${code}"><summary>Armed violence, month by month</summary><div>${BUSY}</div></details><details data-part="tenders" data-of="${code}"><summary>Open tenders</summary><div>${BUSY}</div></details>${insideHtml(code)}`;
export const profileFacts = (code) => { const a = skyOf(code), f = foodOf(code); return `${a ? `<p style="margin-top:8px"><b>Airspace</b> <span class="soft">Europe warns airlines about it, until ${shortDate(a.until)}.</span> ${src('Bulletin', safeUrl(a.url))}</p>` : ''}${f && f.phase >= 3 ? `<p style="margin-top:8px"><b>Food</b> <span class="soft">Up to ${f.word} level in part of the country${f.share == null ? '' : `, ${f.share}% of its areas in crisis or worse`} (FEWS NET).</span></p>` : ''}`; };

// ---------- What the United States pays to borrow ----------
export function curveHtml() {
  const k = W().curve; if (!k?.now) return '';
  const T = [k.now, k.month, k.year].map((r) => r?.v), n = k.terms.length, flat = T.flat().filter((v) => v != null), lo = Math.min(...flat) - 0.1, hi = Math.max(...flat) + 0.1, X = (i) => 8 + (i / (n - 1)) * 404, Y = (v) => 14 + (1 - (v - lo) / (hi - lo)) * 104;
  const path = (v, cls) => (v ? `<polyline class="${cls}" points="${v.map((y, i) => (y == null ? null : `${X(i).toFixed(1)},${Y(y).toFixed(1)}`)).filter(Boolean).join(' ')}" fill="none"/>` : '');
  const gap = k.gap.at(-1)?.[1], ten = k.now.v[k.terms.indexOf('10 years')], two = k.now.v[k.terms.indexOf('2 years')];
  return `<section class="sec"><h3>US borrowing cost by length</h3><svg class="chart curve" viewBox="0 0 420 140" role="img" aria-label="From ${k.now.v[0]}% for one month to ${k.now.v.at(-1)}% for thirty years">${path(T[2], 'old')}${path(T[1], 'mid')}${path(T[0], 'ln')}${[0, k.terms.indexOf('2 years'), k.terms.indexOf('10 years'), n - 1].map((i) => `<text x="${X(i)}" y="136" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${k.terms[i].replace(/ months?/, ' mo').replace(/ years?/, ' y')}</text>`).join('')}</svg>
    <p class="key2 small"><span><i class="ln"></i>${shortDate(k.now.date)}</span>${T[1] ? '<span><i class="mid"></i>a month before</span>' : ''}${T[2] ? '<span><i class="old"></i>a year before</span>' : ''}</p>
    <p>Ten years ${ten}%, two years ${two}%. ${gap < 0 ? `Long loans cost less than short ones by ${Math.abs(gap)} points, which has often come before a recession.` : `Long loans cost ${gap} points more, the usual order.`}</p><p class="soft small">Source: US Treasury, daily.</p></section>`;
}
export const cablesHtml = () => { const l = W().cables; return l ? `<section class="sec"><h3>Sea cables</h3>${l.slice(0, 5).map((x) => link(x.url, esc(x.name), `Slower since ${shortDate(x.date)}${x.ended ? `, back to normal ${shortDate(x.ended)}` : ', still disturbed'}. ${{ external: 'Confirmed by the operator or the press', hold: 'Lasted over two days', witnessed: 'Seen from several places' }[x.how]}`)).join('') || '<p class="soft">No confirmed fault in the last three weeks.</p>'}<p class="soft small" style="margin-top:6px">Source: ${src('GeoCables', 'https://geocables.com')}, CC BY 4.0. Alerts that nothing else confirmed are left out.</p></section>` : ''; };

// ---------- Links to share ----------
export async function copyLink(what) {
  const url = `${location.origin}${location.pathname}#${what === 'route' ? routeHash() : what}`;
  try { await navigator.clipboard.writeText(url); c.toast('Link copied'); } catch { prompt('Copy this link', url); }
}
export const fillPorts = (text) => { const d = $('#portList'); if (d) d.innerHTML = suggestPorts(text).map((p) => `<option value="${esc(p.label)}"></option>`).join(''); };
