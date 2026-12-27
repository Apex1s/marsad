// The World tab: signs that several sources show at once, new laws, dates ahead, and a diary of events.
import { esc, safeUrl, shortDate, store } from './ui.js';
import { KINDS } from '../core/signals.js';
import { weight, fold } from '../core/stories.js';
import * as sv from './services.js';
import * as tl from './tools.js';

let c;
export const connect = (context) => { c = context; };
const W = () => c.S.watchData ?? {};
const link = (url, label, soft = '') => `<a class="news" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer"><span>${label}</span>${soft ? `<span class="soft">${soft}</span>` : ''}</a>`;
const nation = (code) => sv.nation(code);
const asof = (name) => W().asof?.[name];
const src = (label, url) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
const soon = (d) => { const n = Math.round((new Date(d) - new Date(new Date().toISOString().slice(0, 10))) / 864e5); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 15 ? `in ${n} days` : shortDate(d); };

// ---------- Signs ----------
export const signsOf = (code) => W().signs?.countries?.find((x) => x.code === code)?.signs ?? [];
function signLine(s) {
  const text = `<i class="kind">${KINDS[s.kind]}</i> ${esc(s.text)}`;
  if (s.stories?.length) return `<button class="sign" data-stories="${esc(s.stories.join(' '))}">${text}</button>`;
  if (s.place) return `<button class="sign" data-place="${esc(s.place)}">${text}</button>`;
  if (s.market) return `<button class="sign" data-market="${esc(s.market)}">${text}</button>`;
  if (s.diary) return `<button class="sign" data-view-world="diary">${text}</button>`;
  if (s.law) return `<button class="sign" data-law-on="${s.law}">${text}</button>`;
  return s.url ? `<a class="sign" href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">${text}</a>` : `<p class="sign">${text}</p>`;
}
// More or fewer kinds of signs than about a week ago.
const trend = (x) => (x.was && x.was.n !== x.signs.length ? `<span class="soft trend">${x.signs.length > x.was.n ? '▲' : '▼'} was ${x.was.n} on ${shortDate(x.was.date)}</span>` : '');
const dots = (n) => `<span class="count" aria-label="${n} signs">${n}<span aria-hidden="true">${'●'.repeat(Math.min(n, 7))}</span></span>`;
function countryCard(x, open) {
  return `<details class="card" ${open ? 'open' : ''}><summary><b>${esc(nation(x.code))}${trend(x)}</b>${dots(x.signs.length)}</summary>${x.signs.map(signLine).join('')}<button class="btn" data-country="${x.code}">Full profile</button></details>`;
}
const laneCard = (x, open) => `<details class="card" ${open ? 'open' : ''}><summary><b>${esc(x.lane)}</b>${dots(x.signs.length)}</summary>${x.signs.map(signLine).join('')}</details>`;
export function closeWatch(n = 3) {
  const l = W().signs?.countries ?? [];
  if (!l.length) return '';
  return `<section class="sec"><h3>Watch closely</h3>${l.slice(0, n).map((x) => `<button class="row" data-country="${x.code}"><b>${esc(nation(x.code))}</b><span class="val">${dots(x.signs.length)}</span><span class="soft wide">${x.signs.map((s) => KINDS[s.kind]).join(', ')}</span></button>`).join('')}<button class="btn" data-view-world="signs" style="margin-top:8px">All signs</button></section>`;
}
function signsView() {
  const s = W().signs;
  if (!s) return '<p class="empty">The signs could not be loaded. Reload the page in a minute.</p>';
  const l = s.countries ?? [], more = c.S.moreSigns;
  return `<p class="soft small">Several independent sources showing something about the same place at once. More dots, more kinds of sources. It counts, it does not predict.</p>
    ${s.lanes?.length ? `<h3 class="gap">Sea passages</h3>${s.lanes.map((x, i) => laneCard(x, i === 0)).join('')}` : ''}
    <h3 class="gap">Countries</h3>${l.slice(0, more ? 40 : 10).map((x, i) => countryCard(x, i < 2)).join('') || '<p class="soft">No country shows two signs at once.</p>'}
    ${l.length > 10 ? `<button class="btn" data-do="moreSigns">${more ? 'Show fewer' : `Show all ${l.length}`}</button>` : ''}
    ${crowdHtml()}${healthHtml()}${webHtml()}${tl.cablesHtml()}`;
}
function crowdHtml() {
  const l = W().crowd ?? [];
  if (!l.length) return '';
  const row = (m) => { const was = m.past?.find(([d]) => (Date.now() - new Date(d)) / 864e5 >= 3 && (Date.now() - new Date(d)) / 864e5 < 16), diff = was ? m.p - was[1] : 0; return `<a class="odds" href="${safeUrl(m.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(m.q)}<span class="soft">${m.n} forecasters, ends ${shortDate(m.ends)}${Math.abs(diff) >= 3 ? `. Was ${was[1]}% on ${shortDate(was[0])}` : ''}</span></span><b class="num">${m.p}%</b><i style="--p:${m.p}%"></i></a>`; };
  return `<section class="sec"><h3>What forecasters expect</h3><p class="soft small">Play-money forecasts on ${src('Manifold', 'https://manifold.markets')}. An opinion of a crowd, not a fact.</p>${l.slice(0, 8).map(row).join('')}</section>`;
}
const healthHtml = () => { const l = W().outbreaks ?? []; return l.length ? `<section class="sec"><h3>Outbreak notices</h3>${l.slice(0, 5).map((o) => link(o.url, esc(o.title), `World Health Organization, ${shortDate(o.date)}`)).join('')}</section>` : ''; };
const webHtml = () => { const l = W().outages; return l ? `<section class="sec"><h3>Internet disturbances</h3>${l.slice(0, 6).map((o) => link(o.url, esc(nation(o.code)), `Since ${shortDate(o.date)}, seen by ${o.sources} methods`)).join('') || '<p class="soft">None confirmed by two methods in the last three days.</p>'}<p class="soft small">Source: ${src('IODA, Georgia Tech', 'https://ioda.inetintel.cc.gatech.edu')}. A cable cut, a power cut or a shutdown can look the same.</p></section>` : ''; };

// ---------- Law ----------
const THEME = { all: 'All', trade: 'Trade', sanctions: 'Sanctions', tech: 'Technology', finance: 'Finance', energy: 'Energy', food: 'Food and farming', people: 'Work and people', defence: 'Defence' };
const WHO = { all: 'Everywhere', USA: 'United States', EUR: 'European Union', GBR: 'United Kingdom', UNO: 'United Nations' };
export const ruleRow = (r) => link(r.url, esc(r.title), `${esc(r.by === 'UNO' ? 'United Nations' : `${nation(r.by)}, ${r.kind}`)}, ${shortDate(r.date)}${r.starts ? `. Takes effect ${shortDate(r.starts)}` : ''}${r.closes && new Date(r.closes) > Date.now() ? `. Open for comments until ${shortDate(r.closes)}` : ''}`);
function lawView() {
  const all = W().rules ?? [], f = (c.S.law ??= { tag: 'all', by: 'all', q: '' });
  if (!all.length) return '<p class="empty">The list of new laws could not be loaded. Reload the page in a minute.</p>';
  const q = fold(f.q.trim()), base = all.filter((r) => (!f.on || r.where.includes(f.on)) && (f.by === 'all' || r.by === f.by) && (!q || fold(`${r.title} ${r.about} ${r.kind}`).includes(q)));
  const list = base.filter((r) => f.tag === 'all' || r.tags.includes(f.tag)), n = c.S.moreLaw ?? 25;
  return `<label class="sr" for="findLaw">Search new laws</label><input id="findLaw" class="search" type="search" placeholder="Search ${all.length} laws and rules" value="${esc(f.q)}">
    <div class="chips scroll">${Object.entries(THEME).filter(([k]) => k === 'all' || k === f.tag || base.some((r) => r.tags.includes(k))).map(([k, l]) => `<button data-theme-law="${k}" aria-pressed="${f.tag === k}">${l}</button>`).join('')}</div>
    ${f.on ? `<div class="chips"><button data-law-on="" aria-pressed="true">Names ${esc(nation(f.on))} ✕</button></div>` : ''}
    <div class="picks"><label class="sr" for="lawBy">Made by</label><select id="lawBy">${Object.entries(WHO).map(([k, l]) => `<option value="${k}" ${f.by === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${list.slice(0, n).map(ruleRow).join('') || '<p class="empty">Nothing matches in the last 45 days.</p>'}
    ${list.length > n ? '<button class="btn" data-do="moreLaw" style="margin-top:12px">Show more</button>' : ''}
    <p class="soft small sec">Official texts of the last 45 days: US Federal Register and Congress, EUR-Lex, legislation.gov.uk and the UN Security Council. Road closures and routine notices are left out. Other countries, Morocco included, publish no open feed that can be read here. Read the original before acting on it.</p>`;
}

// ---------- Ahead ----------
const AHEAD = { all: 'All', vote: 'Elections', bank: 'Central banks', figure: 'Economic figures', closed: 'Holidays', law: 'Laws start', space: 'Launches' };
const listed = (e) => (e.kind === 'closed' && e.where.length > 1 ? `Closed in ${e.where.length} countries: ${e.where.slice(0, 5).map(nation).join(', ')}${e.where.length > 5 ? ' and others' : ''}` : e.kind === 'closed' ? `Public holiday in ${e.where.map(nation).join(', ')}` : AHEAD[e.kind]);
export function dates() {
  const now = new Date().toISOString().slice(0, 10);
  return [...(W().ahead ?? []).filter((e) => e.date >= now && (e.kind !== 'closed' || e.where.length)), ...sv.nextLaunches().map((l) => ({ date: l.date.slice(0, 10), kind: 'space', title: l.name, where: [], url: '', by: 'The Space Devs' }))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
const dateRow = (e) => (e.url ? link(e.url, esc(e.title), `${listed(e)}${e.by ? `, ${esc(e.by)}` : ''}`) : `<div class="news"><span>${esc(e.title)}</span><span class="soft">${listed(e)}</span></div>`);
export function nextDates(n = 4) {
  const l = dates().filter((e) => ['vote', 'bank', 'figure'].includes(e.kind)).slice(0, n);
  return l.length ? `<section class="sec"><h3>Coming up</h3>${l.map((e) => `<div class="line"><b>${esc(e.title)}</b><span class="soft">${soon(e.date)}${/in \d|to/.test(soon(e.date)) ? `, ${shortDate(e.date)}` : ''}</span></div>`).join('')}<button class="btn" data-view-world="ahead" style="margin-top:8px">All dates</button></section>` : '';
}
function aheadView() {
  const all = dates(), k = c.S.aheadKind ?? 'all', n = c.S.moreAhead ?? 40, fits = (e) => (k === 'all' ? e.kind !== 'closed' || e.where.length > 9 : e.kind === k), list = all.filter(fits).slice(0, n);
  if (!all.length) return '<p class="empty">The calendar could not be loaded. Reload the page in a minute.</p>';
  const by = new Map(); for (const e of list) by.set(e.date, [...(by.get(e.date) ?? []), e]);
  return `<div class="chips scroll">${Object.entries(AHEAD).filter(([x]) => x === 'all' || all.some((e) => e.kind === x)).map(([x, l]) => `<button data-ahead="${x}" aria-pressed="${k === x}">${l}</button>`).join('')}</div>
    ${[...by].map(([d, l]) => `<h4 class="day">${new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(d.slice(0, 4) !== String(new Date().getUTCFullYear()) ? { year: 'numeric' } : {}), timeZone: 'UTC' })}</h4>${l.map(dateRow).join('')}`).join('')}
    ${all.filter(fits).length > n ? '<button class="btn" data-do="moreAhead" style="margin-top:12px">Show more</button>' : ''}
    <p class="soft small sec">Dates can move: check the source before planning. <a href="${c.live}ahead.ics">Add to your calendar</a></p>`;
}

// ---------- Diary ----------
export const diaryRow = (e) => link(e.url, esc(e.text), `${e.topic ? `${esc(e.topic)}. ` : ''}${esc(e.site || 'Source')}`);
function diaryView() {
  const day = c.S.diaryDay, today = new Date().toISOString().slice(0, 10);
  const pick = `<div class="picks"><label for="diaryDay" class="soft small" style="align-self:center">Go to any day since 2010</label><input id="diaryDay" type="date" min="2010-01-01" max="${today}" value="${day ?? ''}">${day ? '<button class="btn" data-do="lastDays">Last days</button>' : ''}</div>`, credit = `<p class="soft small sec">What happened, day by day, written by ${src('Wikipedia', 'https://en.wikipedia.org/wiki/Portal:Current_events')} editors under CC BY-SA 4.0, each with its source.</p>`;
  if (day) return `${pick}<p class="lead" style="margin:12px 0 4px">${new Date(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>${tl.dayView(day)}${credit}`;
  const all = W().diary ?? [], f = c.S.diaryCat ?? 'all';
  if (!all.length) return '<p class="empty">The diary could not be loaded. Reload the page in a minute.</p>';
  const cats = [...new Set(all.map((e) => e.cat))], days = [...new Set(all.map((e) => e.date))];
  const n = c.S.moreDiary ? days.length : 3;
  return `${pick}<div class="chips scroll"><button data-diary="all" aria-pressed="${f === 'all'}">All</button>${cats.map((x) => `<button data-diary="${esc(x)}" aria-pressed="${f === x}">${esc(x)}</button>`).join('')}</div>
    ${days.slice(0, n).map((d) => { const l = all.filter((e) => e.date === d && (f === 'all' || e.cat === f)); return l.length ? `<h4 class="day">${new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</h4>${l.map(diaryRow).join('')}` : ''; }).join('') || '<p class="soft gap">Nothing of this kind in the last days.</p>'}
    ${days.length > n ? '<button class="btn" data-do="moreDiary" style="margin-top:12px">Earlier days</button>' : ''}
    ${credit}`;
}

const VIEWS = { signs: ['Signs', signsView], war: ['Conflict', tl.warView], law: ['Law', lawView], ahead: ['Ahead', aheadView], diary: ['Diary', diaryView] };
export function worldView() {
  const v = VIEWS[c.S.worldView] ? c.S.worldView : 'signs';
  return `<div class="seg full">${Object.entries(VIEWS).map(([k, [l]]) => `<button data-view-world="${k}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>${VIEWS[v][1]()}`;
}
export const signDots = () => (W().signs?.countries ?? []).filter((x) => c.S.countries?.list[x.code]).map((x) => { const k = c.S.countries.list[x.code]; return { lon: k.lon, lat: k.lat, code: x.code, n: x.signs.length, name: nation(x.code) }; });

// ---------- Parts of a country profile ----------
const LEVEL = { us: ['', 'normal precautions', 'increased caution', 'reconsider travel', 'do not travel'] };
export function profileTop(code) {
  const a = W().advice?.[code], r = W().rates?.find((x) => x.code === code), signs = signsOf(code);
  const bits = [a?.us && `United States: ${LEVEL.us[a.us]} (level ${a.us} of 4)`, a?.caText && `Canada: ${a.caText.charAt(0).toLowerCase()}${a.caText.slice(1)}`].filter(Boolean);
  return `${signs.length ? `<div class="box"><h3>${signs.length} ${signs.length === 1 ? 'sign' : 'signs'} right now</h3>${signs.map(signLine).join('')}</div>` : ''}
    ${bits.length || r ? `<div>${bits.length ? `<h3>Travel advice</h3><p>${esc(bits.join('. '))}. ${a.url ? src('Read it', safeUrl(a.url)) : ''}</p>` : ''}${r ? `<p style="margin-top:8px"><b>Central bank rate ${r.rate}%</b><span class="soft">, since ${shortDate(r.since)}${r.was != null ? `, before that ${r.was}%` : ''}</span></p>` : ''}${tl.profileFacts(code)}</div>` : tl.profileFacts(code)}`;
}
const bars = (l, name) => `<div class="bars">${l.map(([k, v]) => `<div style="--p:${Math.min(100, v)}%"><span>${name(k)}</span><b class="num">${v < 1 ? '<1' : Math.round(v)}%</b></div>`).join('')}</div>`;
const bigMoney = (v) => `$${sv.num(v, 0)}`;
export function tradeHtml(code, trade) {
  const t = trade?.list[code];
  if (!t) return '<p class="soft">No trade table for this country.</p>';
  const land = (k) => `<button class="link" data-country="${k}">${esc(nation(k))}</button>`, good = (k) => esc(k);
  return `<p class="soft small">${trade.year}, goods only. Sold ${bigMoney(t.x)}, bought ${bigMoney(t.m)}.</p>
    <h4>Sells most</h4>${bars(t.sells, good)}<h4>Buys most</h4>${bars(t.buys, good)}
    <h4>Main buyers</h4>${bars(t.to, land)}<h4>Main suppliers</h4>${bars(t.from, land)}
    ${t.tied.length ? `<h4>Who depends on it</h4><p class="soft small">Share of each country’s whole trade that is with ${esc(nation(code))}. They would feel a break first.</p>${bars(t.tied, land)}` : ''}
    <p class="soft small" style="margin-top:8px">Source: CEPII BACI, through ${src('the OEC', 'https://oec.world')}.</p>`;
}
export async function loadTrade() {
  c.S.trade ??= await c.newest('trade.json', (x) => x?.asof ?? '');
  return c.S.trade;
}
export function profileMore(code) {
  const laws = (W().rules ?? []).filter((r) => r.where.includes(code) || r.by === code), log = (W().diary ?? []).filter((e) => e.where.includes(code)), soonest = dates().filter((e) => e.where.includes(code) && e.kind !== 'closed');
  return `<details data-trade="${code}"><summary>Trade: what it sells, to whom, and who depends on it</summary><div><p class="soft">Loading</p></div></details>
    <details data-ports="${code}"><summary>Its ports in the last weeks</summary><div><p class="soft">Loading</p></div></details>
    ${tl.profileParts(code)}
    ${soonest.length ? `<div><h3>Coming up</h3>${soonest.slice(0, 4).map((e) => `<div class="line"><b>${esc(e.title)}</b><span class="soft">${shortDate(e.date)}</span></div>`).join('')}</div>` : ''}
    <div data-holidays="${code}"></div>
    ${log.length ? `<div><h3>Diary of the last days</h3>${log.slice(0, 6).map((e) => link(e.url, esc(e.text), `${shortDate(e.date)}, ${esc(e.site)}`)).join('')}</div>` : ''}
    ${laws.length ? `<div><h3>New laws that name it or come from it</h3>${laws.slice(0, 5).map(ruleRow).join('')}</div>` : ''}`;
}
// Ship calls and cargo at a country's ports, read when asked.
export async function portsHtml(code) {
  const stats = JSON.stringify(['portcalls', 'import', 'export'].map((x) => ({ statisticType: 'sum', onStatisticField: x, outStatisticFieldName: `s_${x}` })));
  const base = 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Ports_Data/FeatureServer/0/query?f=json&outStatistics=';
  // The ports of Laayoune and Dakhla are filed apart by PortWatch.
  const land = code === 'MAR' ? "ISO3 IN ('MAR','ESH')" : `ISO3='${code}'`;
  const since = new Date(Date.now() - 75 * 864e5).toISOString().slice(0, 10), where = encodeURIComponent(`${land} AND date>=date '${since}'`);
  const daily = (await c.json(`${base}${encodeURIComponent(stats)}&where=${where}&groupByFieldsForStatistics=date&orderByFields=date`)).features?.map((f) => f.attributes) ?? [];
  if (daily.length < 21) return '<p class="soft">No port data for this country.</p>';
  const last = daily.at(-1).date, from = daily.at(-28)?.date ?? daily[0].date;
  const ports = (await c.json(`${base}${encodeURIComponent(stats)}&where=${encodeURIComponent(`${land} AND date>=date '${from}'`)}&groupByFieldsForStatistics=portname&orderByFields=${encodeURIComponent('s_portcalls DESC')}`)).features?.map((f) => f.attributes) ?? [];
  const sum = (l, k) => l.reduce((s, r) => s + (r[`s_${k}`] ?? 0), 0), now = daily.slice(-14), before = daily.slice(-56, -14), per = (k) => { const a = sum(now, k) / now.length, b = sum(before, k) / before.length; return b ? Math.round((a / b - 1) * 100) : 0; };
  const way = (n) => (Math.abs(n) < 3 ? 'about the same as' : `${Math.abs(n)}% ${n > 0 ? 'above' : 'below'}`);
  return `<p>Ship calls in the last two weeks were ${way(per('portcalls'))} the six weeks before. Cargo in ${way(per('import'))}, cargo out ${way(per('export'))}.</p>
    <table class="small"><thead><tr><th>Port, 28 days</th><th>Ship calls</th><th>In, 1,000 t</th><th>Out, 1,000 t</th></tr></thead><tbody>${ports.filter((p) => p.s_portcalls > 0).slice(0, 9).map((p) => `<tr><td>${esc(p.portname)}</td><td>${p.s_portcalls}</td><td>${Math.round(p.s_import / 1000)}</td><td>${Math.round(p.s_export / 1000)}</td></tr>`).join('')}</tbody></table>
    <p class="soft small" style="margin-top:6px">Estimates from ship transponders to ${shortDate(last)}. Source: ${src('IMF PortWatch', 'https://portwatch.imf.org')}.</p>`;
}
export async function holidaysHtml(code) {
  const two = c.S.countries?.list[code]?.iso2; if (!two) return '';
  const y = new Date().getUTCFullYear(), today = new Date().toISOString().slice(0, 10);
  const l = (await Promise.all([y, y + 1].map((x) => c.json(`https://date.nager.at/api/v3/PublicHolidays/${x}/${two}`).catch(() => [])))).flat().filter((h) => h.global && h.date >= today && h.types?.includes('Public')).slice(0, 4);
  return l.length ? `<h3>Next public holidays</h3>${l.map((h) => `<div class="line"><b>${esc(h.name)}</b><span class="soft">${shortDate(h.date)}</span></div>`).join('')}<p class="soft small">Source: Nager.Date. Religious dates can move by a day.</p>` : '';
}

// ---------- Central bank rates, for the Markets tab ----------
export function ratesHtml() {
  const l = W().rates ?? []; if (!l.length) return '';
  const first = [...c.S.lands, 'MAR', 'USA', 'EUR', 'GBR', 'CHN', 'JPN'], moved = l.filter((r) => Date.now() - new Date(r.since) < 60 * 864e5 && r.was != null).map((r) => r.code);
  const order = [...new Set([...first, ...moved, ...l.map((r) => r.code)])], shown = order.map((k) => l.find((r) => r.code === k)).filter(Boolean), n = c.S.moreRates ? 99 : 9;
  return `<section class="sec"><h3>Central bank rates</h3><table><thead><tr><th>Country</th><th>Rate</th><th>Last change</th></tr></thead><tbody>${shown.slice(0, n).map((r) => `<tr><td>${esc(r.code === 'EUR' ? 'Euro area' : nation(r.code))}</td><td>${r.rate}%</td><td>${r.was == null ? '' : `<span class="${r.rate > r.was ? 'up' : 'down'}">${r.rate > r.was ? '▲' : '▼'} from ${r.was}%</span> `}${shortDate(r.since)}</td></tr>`).join('')}</tbody></table>${shown.length > 9 ? `<button class="btn" data-do="moreRates" style="margin-top:8px">${c.S.moreRates ? 'Show fewer' : `Show all ${shown.length}`}</button>` : ''}<p class="soft small" style="margin-top:8px">Yours and the largest first, then recent changes. Source: ${src('Bank for International Settlements', 'https://data.bis.org/topics/CBPOL')}.</p></section>`;
}

// ---------- Since your last visit ----------
export function sinceHtml() {
  const at = c.S.seenAt; if (!at || Date.now() - at < 2 * 36e5) return '';
  const l = sv.stories().filter((s) => { const first = Math.min(...s.by.map((b) => +new Date(b.date))); return first > at && s.by.length > 1 && !s.topics.includes('sport'); }).sort((a, b) => weight(b) - weight(a)).slice(0, 5);
  const laws = (W().rules ?? []).filter((r) => +new Date(r.date) > at && r.tags.some((t) => t === 'trade' || t === 'sanctions')).length;
  if (!l.length) return '';
  return `<section class="sec"><h3>New since your last visit, ${sv.ago(at)}</h3>${l.map(sv.storyRow).join('')}${laws ? `<button class="btn" data-view-world="law" style="margin-top:8px">${laws} new trade and sanctions ${laws === 1 ? 'text' : 'texts'}</button>` : ''}</section>`;
}
export const followed = () => (c.S.lands.length ? `<section class="sec"><h3>Countries you follow</h3>${c.S.lands.map((k) => { const top = sv.stories().filter((s) => s.where.slice(0, 2).includes(k)).sort((a, b) => weight(b) - weight(a))[0], n = signsOf(k).length; return `<button class="row" data-country="${k}"><b>${esc(nation(k))}</b><span class="val">${n ? dots(n) : ''}</span><span class="soft wide">${top ? esc(top.title) : 'No story in the last days'}</span></button>`; }).join('')}</section>` : '');
export const saveLands = () => store.set('lands', c.S.lands);
export const refreshed = () => asof('all');
