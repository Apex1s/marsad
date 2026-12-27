// Armed violence, sanctions lists, tenders, food crises, airspace warnings, volcanoes, sea cables, heat seen from space, US yields. Free, without a key.
import { get } from '../core/imagery.js';
import { isoDay } from '../core/geo.js';
import { findCountries } from '../core/names.js';
import { itemsOf, tagOf, clean } from '../core/rss.js';
import { apart } from '../core/route.js';
import { inMorocco } from '../web/morocco.js';

const UA = { 'user-agent': 'Marsad (https://github.com/Apex1s/marsad)' }, DAY = 864e5;
const text = async (url, ms = 60000) => (await get(url, { headers: UA, timeout: ms }, 2)).text();
const json = async (url, ms = 60000) => JSON.parse(await text(url, ms));
const need = (l, what, n = 1) => { if (l.length < n) throw new Error(`no ${what}`); return l; };

export function table(csv, sep = ',') {
  const rows = []; let row = [], cell = '', open = false;
  for (let i = csv.charCodeAt(0) === 0xfeff ? 1 : 0; i < csv.length; i++) {
    const c = csv[i];
    if (open) { if (c === '"') { if (csv[i + 1] === '"') { cell += '"'; i++; } else open = false; } else cell += c; } else if (c === '"' && cell === '') open = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const records = (rows) => { const h = rows[0]; return rows.slice(1).filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); };

// ---------- Armed violence: UCDP candidate events ----------
const WAS = { 'Yemen (North Yemen)': 'YEM', 'DR Congo (Zaire)': 'COD', 'Myanmar (Burma)': 'MMR', 'Russia (Soviet Union)': 'RUS', 'Bosnia-Herzegovina': 'BIH', 'Serbia (Yugoslavia)': 'SRB', 'Kingdom of eSwatini (Swaziland)': 'SWZ', 'Zimbabwe (Rhodesia)': 'ZWE', 'Cambodia (Kampuchea)': 'KHM', 'Madagascar (Malagasy)': 'MDG', 'Macedonia, FYR': 'MKD', 'United States of America': 'USA', 'Western Sahara': 'MAR' };
export function readViolence(csv, book) {
  return records(table(csv)).map((r) => ({ id: r.id, code: WAS[r.country] ?? book.name(r.country.replace(/\s*\([^)]*\)/, '')), date: r.date_start.slice(0, 10), lat: +(+r.latitude).toFixed(3), lon: +(+r.longitude).toFixed(3), dead: +r.best, low: +r.low, high: +r.high, a: inMorocco(r.side_a), b: inMorocco(r.side_b), kind: +r.type_of_violence, place: inMorocco(r.where_coordinates || r.adm_1 || ''), exact: +r.where_prec <= 3, by: r.source_office.split(';')[0] }))
    .filter((r) => r.code && /^\d{4}-\d\d-\d\d$/.test(r.date) && Number.isFinite(r.lat) && Number.isFinite(r.dead));
}
const release = (d) => `https://ucdp.uu.se/downloads/candidateged/GEDEvent_v${String(d.getUTCFullYear()).slice(2)}_0_${d.getUTCMonth() + 1}.csv`;
export async function violence(old, book) {
  const now = new Date(), months = Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 12 + i, 1))), kept = old?.sums ?? {}, sums = {};
  let last = null, events = null;
  for (const m of months) {
    const key = m.toISOString().slice(0, 7), recent = months.length - months.indexOf(m) <= 3;
    if (kept[key] && !recent) { sums[key] = kept[key]; continue; }
    let l; try { l = readViolence(await text(release(m), 90000), book).filter((e) => e.date.startsWith(key)); } catch (e) { if (kept[key]) sums[key] = kept[key]; if (!recent) console.log(`violence ${key}: ${e.message}`); continue; }
    if (l.length < 100) continue;
    const by = {}; for (const e of l) { const c = (by[e.code] ??= [0, 0]); c[0]++; c[1] += e.dead; }
    sums[key] = by; last = key; events = l;
  }
  if (!events && old?.month && sums[old.month]) return { ...old, sums };
  if (!events) throw new Error('no month of events');
  const sides = [...new Set(events.flatMap((e) => [e.a, e.b]))], n = Object.fromEntries(sides.map((x, i) => [x, i]));
  return { month: last, sums, sides, events: events.map((e) => [e.lat, e.lon, e.date.slice(8), e.dead, n[e.a], n[e.b], e.kind, e.place.slice(0, 70), e.by.slice(0, 40), e.code]) };
}

// ---------- Sanctions and export control lists ----------
const nice = (s) => (s === s.toUpperCase() && s.length > 5 ? s.toLowerCase().replace(/(^|[\s\-('’.])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : s).replace(/\s+/g, ' ').trim();
const kindOf = (s) => (/indiv|person|^p$/i.test(s) ? 'p' : /ship|vessel/i.test(s) ? 's' : /aircraft/i.test(s) ? 'a' : 'e');
const region = new Intl.DisplayNames(['en'], { type: 'region' });
const land = (s) => { if (!/^[A-Z]{2}$/.test(s)) return s; try { return region.of(s); } catch { return s; } };
const uniq = (l) => [...new Set(l.filter(Boolean))];
const years = (s) => uniq([...String(s).matchAll(/\b(19\d\d|20[0-2]\d)\b/g)].map((m) => m[1])).slice(0, 2).join(' or ');
export function american(csv) {
  return records(table(csv)).map((r) => ({ list: 'US', kind: kindOf(r.type), name: nice(r.name), why: `${r.source.replace(/ - .*$/, '').replace(/ \([A-Z-]+( List)?\)/g, '')}${r.programs ? `: ${r.programs.split(';').slice(0, 2).join(', ')}` : ''}`, where: (r.citizenships || r.nationalities || r.vessel_flag || /, ([A-Z]{2})(?:;|$)/.exec(r.addresses)?.[1] || '').split(';')[0].trim(), born: years(r.dates_of_birth), also: uniq([...r.alt_names.split(';').map((x) => nice(x.trim())), ...[...r.ids.matchAll(/IMO (\d{7})/g)].map((m) => `IMO ${m[1]}`)]) }));
}
export function british(csv) {
  const rows = table(csv.slice(csv.indexOf('\n') + 1)), by = new Map();
  for (const r of records(rows)) {
    const name = nice([r['Name 1'], r['Name 2'], r['Name 3'], r['Name 4'], r['Name 5'], r['Name 6']].filter((x) => x.trim()).join(' ')); if (!name) continue;
    const e = by.get(r['Unique ID']) ?? { list: 'UK', kind: kindOf(r['Designation Type']), name: '', why: r['Regime Name'].replace(/^The /, '').replace(/ \(Sanctions\).*$| \(EU Exit\).*$| Regulations.*$/g, ''), where: r['Nationality(/ies)'] || r['Address Country'] || r['Current believed flag of ship'] || '', born: years(r['D.O.B']), also: [] };
    if (/primary/i.test(r['Name type']) && !e.name) e.name = name; else e.also.push(name);
    if (r['IMO number']) e.also.push(`IMO ${r['IMO number'].replace(/\D/g, '')}`);
    by.set(r['Unique ID'], e);
  }
  return [...by.values()].map((e) => ({ ...e, name: e.name || e.also[0], also: uniq(e.also).filter((x) => x !== e.name), where: nice(e.where.replace(/^\(\d+\)\s*/, '').split(/ \(2\)/)[0]) }));
}
export function european(csv) {
  const by = new Map();
  for (const r of records(table(csv, ';'))) {
    const id = r.Entity_LogicalId, e = by.get(id) ?? { list: 'EU', kind: kindOf(r.Entity_SubjectType_ClassificationCode || r.Entity_SubjectType), name: '', why: r.Entity_Regulation_Programme, where: '', born: '', also: [] };
    const n = nice(r.NameAlias_WholeName || ''); if (n) { if (!e.name) e.name = n; else if (n !== e.name) e.also.push(n); }
    if (r.BirthDate_Year) e.born = years(`${e.born} ${r.BirthDate_Year}`);
    if (!e.where) e.where = nice(r.Citizenship_CountryDescription || r.Address_CountryDescription || '');
    by.set(id, e);
  }
  // The first spelling can be Cyrillic or Arabic, or a nickname. A full name in Latin letters reads better.
  const latin = (x) => /^[\p{Script=Latin}\p{M}\d\s\p{P}\p{S}]+$/u.test(x) && x.replace(/[^\p{L}]/gu, '').length > 4;
  return [...by.values()].filter((e) => e.name).map((e) => ({ ...e, name: [e.name, ...e.also].find(latin) ?? e.name, also: uniq([e.name, ...e.also]), where: /^unknown/i.test(e.where) ? '' : e.where }));
}
export function united(xml) {
  const val = (s, t) => tagOf(s, t);
  return [['INDIVIDUAL', 'p'], ['ENTITY', 'e']].flatMap(([t, kind]) => [...xml.matchAll(new RegExp(`<${t}>[\\s\\S]*?</${t}>`, 'g'))].map(([s]) => ({ list: 'UN', kind, name: nice(['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME'].map((k) => val(s, k)).filter(Boolean).join(' ')), why: val(s, 'UN_LIST_TYPE'), where: clean(/<NATIONALITY>([\s\S]*?)<\/NATIONALITY>/.exec(s)?.[1] ?? /<COUNTRY>([^<]+)</.exec(s)?.[1] ?? ''), born: years([...s.matchAll(/<YEAR>(\d{4})</g)].map((m) => m[1]).join(' ')), also: uniq([...s.matchAll(/<ALIAS_NAME>([^<]+)</g)].flatMap((m) => clean(m[1]).split(/;/)).map((x) => nice(x.trim()))) })));
}
const UNSC = { 'Al-Qaida': 'ISIL and Al-Qaida', DRC: 'DR Congo', CAR: 'Central African Republic', DPRK: 'North Korea', SOMALIA: 'Somalia', 'SOUTH SUDAN': 'South Sudan', GB: 'Guinea-Bissau' };
const EUWHY = { UKR: 'Ukraine, territorial integrity', RUS: 'Russia', BLR: 'Belarus', IRN: 'Iran', IRQ: 'Iraq', SYR: 'Syria', PRK: 'North Korea', TAQA: 'ISIL and Al-Qaida', AFG: 'Afghanistan', LBY: 'Libya', MMR: 'Myanmar', COD: 'DR Congo', VEN: 'Venezuela', CYB: 'Cyber attacks', HR: 'Human rights', CHEM: 'Chemical weapons', TERR: 'Terrorism', SDN: 'Sudan', SSD: 'South Sudan', SOM: 'Somalia', YEM: 'Yemen', MLI: 'Mali', NIC: 'Nicaragua', TUN: 'Tunisia, misuse of public funds', TUR: 'Turkey, drilling', GTM: 'Guatemala', HTI: 'Haiti', CAF: 'Central African Republic', GIN: 'Guinea', GNB: 'Guinea-Bissau', BDI: 'Burundi', ZWE: 'Zimbabwe', LBN: 'Lebanon', BIH: 'Bosnia and Herzegovina', MDA: 'Moldova', NER: 'Niger', EUAQ: 'ISIL and Al-Qaida', HAM: 'Hamas', RUSDA: 'Russia, destabilising activities' };
export const SCREEN = { US: 'https://www.trade.gov/consolidated-screening-list', EU: 'https://www.sanctionsmap.eu', UK: 'https://www.gov.uk/government/publications/the-uk-sanctions-list', UN: 'https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list' };
export async function sanctions(old) {
  const JOB = { US: [american, 'https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv', 8000], EU: [european, 'https://webgate.ec.europa.eu/fsd/fsf/public/files/csvFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw', 3000], UK: [british, 'https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv', 3000], UN: [united, 'https://scsanctions.un.org/resources/xml/en/consolidated.xml', 500] };
  const lists = Object.keys(JOB), why = [], where = new Map(), rows = [], dates = {};
  for (const [i, k] of lists.entries()) {
    const [read, url, least] = JOB[k];
    try {
      const l = read(await text(url, 180000)); if (l.length < least) throw new Error(`only ${l.length} entries`);
      for (const e of l) { const w = (k === 'EU' ? EUWHY[e.why] : k === 'UN' ? UNSC[e.why] : null) ?? e.why; if (!where.has(w)) where.set(w, why.push(w) - 1); rows.push([i, e.kind, e.name.slice(0, 160), where.get(w), land(e.where).slice(0, 40), e.born, e.also.filter((x) => x.length > 2 && x !== e.name).slice(0, 14).join('|')]); }
      dates[k] = isoDay(Date.now()); console.log(`sanctions ${k}: ${l.length}`);
    } catch (e) {
      console.log(`sanctions ${k}: ${e.message}`); if (!old?.rows) continue;
      for (const r of old.rows) if (old.lists[r[0]] === k) { const w = old.why[r[3]]; if (!where.has(w)) where.set(w, why.push(w) - 1); rows.push([i, r[1], r[2], where.get(w), r[4], r[5], r[6]]); }
      dates[k] = old.dates?.[k];
    }
  }
  need(rows, 'sanctions lists', 5000);
  return { lists, dates, links: SCREEN, why, rows };
}

// ---------- Open tenders ----------
const NEAR = 'MAR DZA TUN LBY EGY MRT SEN CIV MLI NER BFA GIN BEN TGO GHA NGA CMR GAB COG COD TCD CAF KEN TZA UGA RWA ETH SOM SDN SSD DJI MOZ MDG ZMB ZWE MWI AGO NAM ZAF JOR LBN IRQ PSE YEM SAU ARE TUR UKR MDA GEO ARM AZE KAZ UZB KGZ TJK PAK BGD NPL LKA IND IDN PHL VNM KHM LAO MMR BRA COL PER BOL ECU HTI DOM'.split(' ');
const shout = (s) => (s.length > 12 && s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s);
const line = (s) => { const t = shout(clean(String(s ?? '')).replace(/ï¿½/g, '’').replace(/\s+/g, ' ')); return t.length > 200 ? `${t.slice(0, t.lastIndexOf(' ', 190))}…` : t; };
export function bankTenders(d, book) {
  return (d.procnotices ?? []).map((n) => ({ by: 'World Bank', title: line(n.bid_description || n.project_name), about: line(n.project_name), code: book.name(n.project_ctry_name ?? '') ?? findCountries(n.project_name ?? '')[0] ?? null, kind: { GO: 'Goods', CW: 'Works', CS: 'Consulting', NC: 'Services' }[n.procurement_group] ?? '', out: isoDay(+new Date(`${n.noticedate} UTC`)), ends: n.submission_deadline_date?.slice(0, 10) ?? null, url: `https://projects.worldbank.org/en/projects-operations/procurement-detail/${n.id}` })).filter((n) => n.title && n.ends);
}
export function euTenders(d) {
  const say = (o) => { const v = o?.eng ?? o?.fra ?? Object.values(o ?? {})[0]; return Array.isArray(v) ? v[0] : v ?? ''; };
  return (d.notices ?? []).map((n) => { const where = [n['place-of-performance-country-lot'] ?? []].flat(), ends = [n['deadline-receipt-tender-date-lot'] ?? n['deadline-receipt-request-date-lot'] ?? []].flat()[0]; return { by: 'EU TED', title: line(String(say(n['notice-title'])).replace(/^[^–]{2,40}\s–\s[^–]{2,160}\s–\s/, '').replace(/^\d{6,}\s*-\s*/, '')), about: line(say(n['buyer-name'])), code: where.find((c) => NEAR.includes(c)) ?? where[0] ?? null, kind: { services: 'Services', supplies: 'Goods', works: 'Works' }[[n['contract-nature'] ?? []].flat()[0]] ?? '', out: n['publication-date']?.slice(0, 10), ends: ends?.slice(0, 10) ?? null, url: `https://ted.europa.eu/en/notice/-/detail/${n['publication-number']}` }; }).filter((n) => n.title && n.ends);
}
export function unTenders(xml, book) {
  return itemsOf(xml).map((i) => { const where = tagOf(i, 'undpprocnot:duty_station_cty'); return { by: 'UNDP', title: line(tagOf(i, 'dc:subject').replace(/^[A-Z]+-[A-Z]+-[\d,]+\s*-\s*/, '').replace(/\s+-\s+UNDP$/i, '')), about: line(tagOf(i, 'undpprocnot:area_desc')), code: book.name(where) ?? findCountries(where)[0] ?? null, kind: '', out: tagOf(i, 'dc:date').slice(0, 10), ends: tagOf(i, 'undpprocnot:deadline').slice(0, 10), url: tagOf(i, 'link') }; })
    .filter((n) => n.title && n.ends && new Date(n.ends) - Date.now() < 300 * DAY && !/enregistrer|how to register/i.test(n.title));
}
export async function tenders(old = [], book) {
  const FIELDS = '&fl=id,notice_type,noticedate,project_ctry_name,project_name,bid_description,submission_deadline_date,procurement_group';
  const JOB = {
    'World Bank': async () => { const all = []; for (const t of ['Invitation for Bids', 'Request for Expression of Interest', 'Invitation for Prequalification']) all.push(...bankTenders(await json(`https://search.worldbank.org/api/v2/procnotices?format=json&rows=250&os=0&notice_type_exact=${t.replace(/ /g, '+')}&srt=noticedate&order=desc${FIELDS}`), book)); return all; },
    'EU TED': async () => { const r = await get('https://api.ted.europa.eu/v3/notices/search', { method: 'POST', timeout: 60000, headers: { ...UA, 'content-type': 'application/json' }, body: JSON.stringify({ query: `place-of-performance-country-lot IN (${NEAR.join(' ')}) AND form-type = competition SORT BY publication-date DESC`, limit: 200, scope: 'ACTIVE', fields: ['notice-title', 'publication-date', 'deadline-receipt-tender-date-lot', 'deadline-receipt-request-date-lot', 'buyer-name', 'place-of-performance-country-lot', 'contract-nature'] }) }, 2); return euTenders(await r.json()); },
    UNDP: async () => unTenders(new TextDecoder('iso-8859-1').decode(await (await get('https://procurement-notices.undp.org/rss_feeds/rss.xml', { headers: UA, timeout: 60000 }, 2)).arrayBuffer()), book),
  };
  const out = [], today = isoDay(Date.now());
  for (const [by, job] of Object.entries(JOB)) try { const l = await job(); console.log(`tenders ${by}: ${l.length}`); out.push(...(l.length ? l : old.filter((x) => x.by === by))); } catch (e) { console.log(`tenders ${by}: ${e.message}`); out.push(...old.filter((x) => x.by === by)); }
  const seen = new Set();
  return need(out.filter((x) => x.ends >= today && !seen.has(x.url) && seen.add(x.url)).sort((a, b) => (a.out < b.out ? 1 : -1)), 'tenders').slice(0, 700);
}

// ---------- Food crises: FEWS NET ----------
const PHASE = ['', 'minimal', 'stressed', 'crisis', 'emergency', 'famine'];
export function readFood(list, book) {
  const by = {}, whole = {};
  for (const r of list) {
    if (r.scenario !== 'CS' || !(r.value >= 1 && r.value <= 5)) continue;
    const code = book.two(r.country_code); if (!code) continue;
    // Some countries, Sudan among them, are only described as a whole: the worst level that some households face.
    if (/household/i.test(r.classification_scale ?? '')) { if (!(whole[code]?.date > r.projection_start)) whole[code] = { code, date: r.projection_start, phase: r.value, word: PHASE[Math.round(r.value)], share: null, areas: 0 }; continue; }
    const b = (by[code] ??= { date: '' }); if (r.projection_start > b.date) by[code] = { date: r.projection_start, n: 0, bad: 0, top: 0 };
    const c = by[code]; if (r.projection_start !== c.date) continue;
    c.n++; if (r.value >= 3) c.bad++; if (r.value > c.top) c.top = r.value;
  }
  const areas = Object.entries(by).filter(([, c]) => c.n > 2).map(([code, c]) => ({ code, date: c.date, phase: c.top, word: PHASE[Math.round(c.top)], share: Math.round((c.bad / c.n) * 100), areas: c.n }));
  return [...areas, ...Object.values(whole).filter((x) => !areas.some((y) => y.code === x.code))].sort((a, b) => b.phase - a.phase || (b.share ?? 101) - (a.share ?? 101));
}
const HUNGRY = 'AF AO BF BI CM CF TD CD ET GT HT HN KE LB LS MG MW ML MZ NE NG NI PK SV SO SS SD TZ UG YE ZM ZW'.split(' ');
export async function food(_, book) {
  // This service refuses offsets and pages of 1,000 or more, so each country is asked for on its own.
  const all = [], from = isoDay(Date.now() - 170 * DAY); let lost = 0;
  for (const two of HUNGRY) {
    try { const d = await json(`https://fdw.fews.net/api/ipcphase.json?format=json&scenario=CS&country_code=${two}&start_date=${from}&page_size=900`, 60000); all.push(...d.results.map(({ scenario, value, classification_scale, country_code, projection_start, geographic_unit_name }) => ({ scenario, value, classification_scale, country_code, projection_start, geographic_unit_name }))); } catch (e) { if (++lost > 6) throw e; }
    await new Promise((ok) => setTimeout(ok, 900));
  }
  return need(readFood(all, book), 'food phases', 5);
}

// ---------- Airspace: EASA conflict zone bulletins ----------
export function readSkies(html) {
  return [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].filter(([, r]) => /cz-status-Active/.test(r)).map(([, r]) => {
    const date = (k) => { const m = new RegExp(`conflict-zone-${k}-table-column"[^>]*>\\s*(\\d\\d)/(\\d\\d)/(\\d{4})`).exec(r); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
    const title = clean(/cz-title">([\s\S]*?)<\/div>/.exec(r)?.[1] ?? ''), path = /href="(\/en\/domains\/air-operations\/czibs\/[^"]+)"/.exec(r)?.[1];
    return { title, since: date('up-date'), revised: date('revdate'), until: date('until'), where: findCountries(title.replace(/ of the Persian Gulf.*/, '')), url: path ? `https://www.easa.europa.eu${path}` : 'https://www.easa.europa.eu/en/domains/air-operations/czibs' };
  }).filter((x) => x.title);
}
export const skies = async () => need(readSkies(await text('https://www.easa.europa.eu/en/domains/air-operations/czibs')), 'airspace bulletins', 3);

// ---------- Volcanoes: Smithsonian and USGS weekly report ----------
export function readVolcanoes(xml) {
  return itemsOf(xml).map((i) => { const m = /^(.+?) \(([^)]+)\) - Report for (.+?) - (.+)$/.exec(tagOf(i, 'title')), p = tagOf(i, 'georss:point').split(/\s+/).map(Number); return m && p.length === 2 ? { name: m[1], country: m[2], week: m[3], fresh: /new/i.test(m[4]), text: tagOf(i, 'description').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260), lat: p[0], lon: p[1], url: tagOf(i, 'guid', 'link') } : null; }).filter(Boolean);
}
export const volcanoes = async () => need(readVolcanoes(new TextDecoder('iso-8859-1').decode(await (await get('https://volcano.si.edu/news/WeeklyVolcanoRSS.xml', { headers: UA, timeout: 40000 }, 2)).arrayBuffer())), 'volcanoes', 3);

// ---------- Sea cables: only faults that something else confirmed ----------
export const readCables = (d, now = Date.now()) => (d.data ?? []).filter((x) => ['external', 'hold', 'witnessed'].includes(x.check) && (x.status === 'active' || now - new Date(x.resolved_at_utc ?? x.detected_at_utc) < 21 * DAY))
  .map((x) => ({ name: x.cable_name, date: x.detected_at_utc.slice(0, 10), ended: x.resolved_at_utc?.slice(0, 10) ?? null, how: x.check, url: x.url }));
export const cables = async () => { const d = await json('https://geocables.com/api/v1/incidents?limit=100'); if (!Array.isArray(d.data)) throw new Error('no cable list'); return readCables(d).slice(0, 12); };

// ---------- Heat seen from space in the last day: NASA FIRMS, gathered in squares of about 40 km ----------
export function readHeat(csv, cell = 0.4) {
  const lines = csv.split('\n'), h = lines[0].split(','), at = Object.fromEntries(['latitude', 'longitude', 'frp', 'confidence'].map((k) => [k, h.indexOf(k)])), by = new Map();
  for (const l of lines.slice(1)) {
    const c = l.split(','); if (c.length < 8 || /^l/i.test(c[at.confidence])) continue;
    const lat = +c[at.latitude], lon = +c[at.longitude], frp = +c[at.frp]; if (!Number.isFinite(lat) || !(frp > 0)) continue;
    const k = `${Math.floor(lat / cell)},${Math.floor(lon / cell)}`, b = by.get(k) ?? [0, 0, 0, 0]; b[0] += lat * frp; b[1] += lon * frp; b[2] += frp; b[3]++; by.set(k, b);
  }
  return [...by.values()].filter((b) => b[3] >= 4).sort((a, b) => b[2] - a[2]).slice(0, 1800).map(([la, lo, f, n]) => [+(la / f).toFixed(2), +(lo / f).toFixed(2), Math.round(f), n]);
}
export const heat = async () => need(readHeat(await text('https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv', 120000)), 'heat points', 50);

// ---------- What the United States pays to borrow, by length ----------
export function readCurve(csv) {
  const rows = table(csv.trim()), h = rows[0], iso = (d) => { const [m, x, y] = d.split('/'); return `${y}-${m}-${x}`; };
  const list = rows.slice(1).map((r) => ({ date: iso(r[0]), v: r.slice(1).map((x) => (x === '' ? null : +x)) })).sort((a, b) => (a.date < b.date ? 1 : -1));
  return { terms: h.slice(1).map((x) => x.replace(/ Mo$| Month$/, ' months').replace(/ Yr$/, ' years').replace(/^1 months$/, '1 month').replace(/^1 years$/, '1 year')), list };
}
export async function curve() {
  const y = new Date().getUTCFullYear(), url = (n) => `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${n}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${n}&page&_format=csv`;
  const now = await text(url(y)).then(readCurve).catch(() => ({ list: [] })), was = readCurve(await text(url(y - 1))), all = [...now.list, ...was.list], terms = now.terms ?? was.terms;
  if (all.length < 200) throw new Error('no yield curve');
  const back = (n) => all.find((r) => new Date(all[0].date) - new Date(r.date) >= n * DAY), ten = terms.indexOf('10 years'), two = terms.indexOf('2 years');
  // Early 2026 files can have one column more than those of the year before, so only full rows of the same length are drawn.
  const same = (r) => (r && r.v.length === all[0].v.length ? r : null);
  return { terms, now: all[0], month: same(back(30)), year: same(back(364)), gap: now.list.filter((r) => r.v[ten] != null && r.v[two] != null).map((r) => [r.date, +(r.v[ten] - r.v[two]).toFixed(2)]).reverse() };
}

// ---------- The memory: what was most covered each day, and how many signs each country showed ----------
export function remember(old, news, signs, now = Date.now(), weigh) {
  const days = { ...(old?.days ?? {}) }, day = isoDay(now), seen = new Map((days[day]?.top ?? []).map((t) => [t[4], t]));
  for (const s of [...news.stories].filter((x) => !x.topics.includes('sport') && now - new Date(x.date) < DAY).sort((a, b) => weigh(b) - weigh(a)).slice(0, 12)) if (!(seen.get(s.id)?.[1] > s.by.length)) seen.set(s.id, [s.title, s.by.length, s.nations, s.by.find((b) => b.title === s.title)?.url ?? s.by[0].url, s.id, s.where.slice(0, 3)]);
  days[day] = { top: [...seen.values()].sort((a, b) => b[1] + b[2] - a[1] - a[2]).slice(0, 10), signs: Object.fromEntries((signs?.countries ?? []).map((c) => [c.code, c.signs.length])) };
  for (const d of Object.keys(days).sort().slice(0, -400)) delete days[d];
  return { days };
}
// The count about a week earlier, when it is known.
export function weekEarlier(past, code, now = Date.now()) {
  const d = Object.keys(past?.days ?? {}).sort().filter((x) => { const n = (now - new Date(x)) / DAY; return n >= 4 && n <= 10; })[0];
  return d ? { date: d, n: past.days[d].signs[code] ?? 0 } : null;
}
export const nearPlaces = (list, places, km) => places.map((p) => [p, list.filter((h) => apart([p.lon, p.lat], [h[1], h[0]]) < km)]).filter(([, l]) => l.length);
