// Collects everything that is not a satellite reading or a headline. Every source is free and needs no key.
import { get } from '../core/imagery.js';
import { isoDay } from '../core/geo.js';
import { COUNTRY, EXTRA } from '../core/names.js';
import { itemsOf, tagOf } from '../core/rss.js';

const UA = { headers: { 'user-agent': 'Marsad (https://github.com/Apex1s/marsad)' } };
const text = async (url, ms = 30000) => (await get(url, { ...UA, timeout: ms }, 2)).text();
const json = async (url, ms = 30000) => JSON.parse(await text(url, ms));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const SERIES = [
  ['brent', 'Brent oil', '$/barrel', 'DCOILBRENTEU', 'd', 'US EIA'], ['wti', 'US oil (WTI)', '$/barrel', 'DCOILWTICO', 'd', 'US EIA'], ['henryhub', 'US natural gas', '$/MMBtu', 'DHHNGSP', 'd', 'US EIA'],
  ['ttf', 'Gas, Europe', '$/MMBtu', 'PNGASEUUSDM', 'm', 'IMF'], ['copper', 'Copper', '$/tonne', 'PCOPPUSDM', 'm', 'IMF'], ['aluminium', 'Aluminium', '$/tonne', 'PALUMUSDM', 'm', 'IMF'],
  ['ironore', 'Iron ore', '$/tonne', 'PIORECRUSDM', 'm', 'IMF'], ['nickel', 'Nickel', '$/tonne', 'PNICKUSDM', 'm', 'IMF'], ['uranium', 'Uranium', '$/lb', 'PURANUSDM', 'm', 'IMF'],
  ['wheat', 'Wheat', '$/tonne', 'PWHEAMTUSDM', 'm', 'IMF'], ['maize', 'Maize', '$/tonne', 'PMAIZMTUSDM', 'm', 'IMF'], ['soy', 'Soybeans', '$/tonne', 'PSOYBUSDM', 'm', 'IMF'], ['rice', 'Rice', '$/tonne', 'PRICENPQUSDM', 'm', 'IMF'],
  ['dollar', 'US dollar', 'index, 100 = 2006', 'DTWEXBGS', 'd', 'US Federal Reserve'], ['us10', 'US 10-year rate', '%', 'DGS10', 'd', 'US Federal Reserve'], ['us2', 'US 2-year rate', '%', 'DGS2', 'd', 'US Federal Reserve'], ['epu', 'Policy uncertainty, world', 'index', 'GEPUCURRENT', 'm', 'Baker, Bloom and Davis'],
  ['sugar', 'Sugar', 'US cents/lb', 'PSUGAISAUSDM', 'm', 'IMF'], ['coffee', 'Coffee, arabica', 'US cents/lb', 'PCOFFOTMUSDM', 'm', 'IMF'],
];
export async function markets(old = []) {
  const out = [];
  for (const [id, name, unit, code, freq, source] of SERIES) {
    try {
      const from = isoDay(Date.now() - (freq === 'd' ? 400 : 365 * 6) * 864e5);
      const rows = (await text(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${code}&cosd=${from}`)).trim().split(/\r?\n/).slice(1)
        .map((l) => l.split(',')).filter(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && v !== '' && v !== '.' && Number.isFinite(+v)).map(([d, v]) => [d, +(+v).toPrecision(6)]);
      if (rows.length < 5) throw new Error('too few values');
      out.push({ id, name, unit, freq, source, group: ['dollar', 'us10', 'us2', 'epu'].includes(id) ? 'Risk and money' : freq === 'd' || id === 'ttf' || id === 'uranium' ? 'Energy' : ['copper', 'aluminium', 'ironore', 'nickel'].includes(id) ? 'Metals' : 'Food', rows: freq === 'd' ? rows.slice(-260) : rows.slice(-72) });
    } catch (e) {
      console.log(`market ${id}: ${e.message}`);
      const was = old.find((m) => m.id === id); if (was) out.push(was);
    }
    await wait(250);
  }
  if (!out.length) throw new Error('no prices');
  return out;
}

// Fertilizer trade prices from the sister project PriceWatch.
export async function fertilizer() {
  const d = await json('https://apex1s.github.io/PriceWatch/data/state.json');
  const list = d.series.filter((s) => s.summary?.last && s.unit === '$/t' && /DAP|MAP|TSP|phosph|sulphur|urea|potash|MOP/i.test(s.name))
    .map((s) => ({ id: s.id, name: s.name.replace(/^[A-Z]+: /, ''), unit: '$/tonne', date: s.summary.last.date, value: s.summary.last.value, pct: s.summary.pct, low: s.summary.low12, high: s.summary.high12, from: s.name.split(':')[0] }))
    .filter((s) => (Date.now() - new Date(s.date)) / 864e5 < 200).sort((a, b) => /morocco/i.test(b.name) - /morocco/i.test(a.name)).slice(0, 14);
  if (!list.length) throw new Error('no fertilizer series');
  return list;
}

export async function currencies(old) {
  const d = await json('https://open.er-api.com/v6/latest/USD');
  if (d.result !== 'success') throw new Error('no rates');
  const date = isoDay(d.time_last_update_unix * 1000);
  const past = (old?.past ?? []).filter(([x]) => x !== date);
  const keep = ['MAD', 'EUR', 'GBP', 'CNY', 'JPY'];
  return { date, rates: d.rates, past: [...past, [date, ...keep.map((k) => d.rates[k])]].slice(-400), keep };
}

export async function hazards() {
  const xml = await text('https://www.gdacs.org/xml/rss.xml');
  const KIND = { EQ: 'Earthquake', TC: 'Cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire', TS: 'Tsunami' };
  const all = itemsOf(xml).map((i) => {
    const point = tagOf(i, 'georss:point').split(/\s+/).map(Number);
    return { level: tagOf(i, 'gdacs:alertlevel'), kind: KIND[tagOf(i, 'gdacs:eventtype')] ?? 'Event', title: tagOf(i, 'title'), url: tagOf(i, 'link'), date: new Date(tagOf(i, 'gdacs:datemodified', 'pubDate')), country: tagOf(i, 'gdacs:country'), lat: point[0], lon: point[1] };
  }).filter((h) => h.title && Number.isFinite(h.lat) && Number.isFinite(h.lon) && !Number.isNaN(+h.date));
  if (!all.length) throw new Error('no hazard list');
  return all.filter((h) => /Red|Orange/.test(h.level)).map((h) => ({ ...h, date: h.date.toISOString() })).sort((a, b) => (a.level === b.level ? (a.date < b.date ? 1 : -1) : a.level === 'Red' ? -1 : 1)).slice(0, 40);
}

export async function launches() {
  const d = await json('https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=12&mode=normal&hide_recent_previous=true', 60000);
  const list = (d.results ?? []).filter((l) => new Date(l.net) > Date.now() - 36e5).map((l) => ({ name: l.name, date: l.net, sure: l.status?.abbrev === 'Go', by: l.launch_service_provider?.name ?? '', pad: l.pad?.location?.name ?? l.pad?.name ?? '', lat: +l.pad?.latitude || null, lon: +l.pad?.longitude || null, about: l.mission?.type ?? '' }));
  if (!list.length) throw new Error('no launches');
  return list;
}

export async function transits() {
  const from = isoDay(Date.now() - 100 * 864e5);
  const rows = [];
  for (let offset = 0; offset < 6000;) {
    const u = new URL('https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query');
    u.search = new URLSearchParams({ where: `date>=date '${from}'`, outFields: 'date,portname,n_total,n_tanker', orderByFields: 'date,portid', resultOffset: offset, resultRecordCount: 1000, f: 'json' });
    const d = await json(u);
    if (!d.features) throw new Error(d.error?.message ?? 'no transit data');
    rows.push(...d.features.map((f) => f.attributes));
    offset += d.features.length;
    if (!d.features.length || !d.exceededTransferLimit) break;
  }
  const by = {};
  for (const r of rows) (by[r.portname] ??= []).push([typeof r.date === 'number' ? isoDay(r.date) : r.date, r.n_total, r.n_tanker]);
  if (!Object.keys(by).length) throw new Error('no transit data');
  return by;
}

export async function orbits() {
  const all = [];
  for (const name of ['SENTINEL-1', 'SENTINEL-2', 'LANDSAT', 'ISS']) {
    const lines = (await text(`https://celestrak.org/NORAD/elements/gp.php?NAME=${name}&FORMAT=tle`)).split(/\r?\n/).map((l) => l.trimEnd());
    for (let i = 0; i + 2 < lines.length; i += 3) {
      const title = lines[i].trim();
      if (!/^(SENTINEL-1[ACD]|SENTINEL-2[A-D]|LANDSAT [89]|ISS \(ZARYA\))$/.test(title) || !lines[i + 1].startsWith('1 ')) continue;
      all.push({ name: /^ISS/.test(title) ? 'Space Station' : title[0] + title.slice(1, -1).toLowerCase() + title.at(-1), l1: lines[i + 1], l2: lines[i + 2] });
    }
    await wait(1500);
  }
  if (!all.length) throw new Error('no orbits');
  return all;
}

export const FACTS = [
  ['pop', 'SP.POP.TOTL', 'Population', 'people'], ['gdp', 'NY.GDP.MKTP.CD', 'Economy (GDP)', '$'], ['gdpcap', 'NY.GDP.PCAP.CD', 'GDP per person', '$'], ['growth', 'NY.GDP.MKTP.KD.ZG', 'Economic growth', '%'],
  ['inflation', 'FP.CPI.TOTL.ZG', 'Inflation', '%'], ['jobless', 'SL.UEM.TOTL.ZS', 'Unemployment', '%'], ['exports', 'NE.EXP.GNFS.ZS', 'Exports', '% of GDP'], ['life', 'SP.DYN.LE00.IN', 'Life expectancy', 'years'],
  ['growth27', 'NGDP_RPCH', 'Growth forecast', '%'], ['inflation27', 'PCPIPCH', 'Inflation forecast', '%'], ['debt', 'GGXWDG_NGDP', 'Government debt', '% of GDP'], ['balance', 'BCA_NGDPD', 'Current account', '% of GDP'], ['fled', 'UNHCR', 'People who fled abroad', 'people'],
  ['internet', 'IT.NET.USER.ZS', 'Internet users', '%'], ['renew', 'EG.FEC.RNEW.ZS', 'Renewable energy', '%'],
];
const IMF = { growth27: 1, inflation27: 1, debt: 0, balance: 0 };
export async function countries() {
  const [, list] = await json('https://api.worldbank.org/v2/country?format=json&per_page=400');
  const out = {};
  for (const c of list) if (c.region?.id !== 'NA' && c.latitude) out[c.id] = { name: COUNTRY[c.id]?.[0] ?? c.name, iso2: c.iso2Code, capital: c.capitalCity, region: c.region.value.trim(), lat: +c.latitude, lon: +c.longitude, facts: {} };
  for (const [code, [lat, lon]] of Object.entries(EXTRA)) out[code] ??= { name: COUNTRY[code][0], capital: '', region: '', lat, lon, facts: {} };
  for (const [key, code] of FACTS) {
    if (key in IMF) {
      // The coming year for forecasts, the current one for debt and trade balance.
      const y = new Date().getUTCFullYear() + (new Date().getUTCMonth() > 8 ? IMF[key] : 0);
      try { const d = await json(`https://www.imf.org/external/datamapper/api/v1/${code}`); for (const [c, v] of Object.entries(d.values?.[code] ?? {})) if (out[c] && Number.isFinite(v[y])) out[c].facts[key] = [+v[y].toPrecision(4), y]; } catch (e) { console.log(`IMF ${key}: ${e.message}`); }
      continue;
    }
    if (code === 'UNHCR') {
      for (const y of [new Date().getUTCFullYear(), new Date().getUTCFullYear() - 1]) try { const d = await json(`https://api.unhcr.org/population/v1/population/?limit=1000&year=${y}&coo_all=true`); if (d.items?.length > 100) { for (const r of d.items) { const n = (+r.refugees || 0) + (+r.asylum_seekers || 0); if (out[r.coo_iso] && n > 5000) out[r.coo_iso].facts[key] = [n, y]; } break; } } catch (e) { console.log(`UNHCR: ${e.message}`); }
      continue;
    }
    const [, rows] = await json(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrnev=1&per_page=400`, 60000);
    for (const r of rows ?? []) if (out[r.countryiso3code] && r.value != null) out[r.countryiso3code].facts[key] = [+r.value.toPrecision(6), +r.date];
    await wait(300);
  }
  if (Object.keys(out).length < 150) throw new Error('country list too short');
  return out;
}
