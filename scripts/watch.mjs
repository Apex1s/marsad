// Geopolitics, law, economy and trade: official and open sources, free and without a key.
import zlib from 'node:zlib';
import { get } from '../core/imagery.js';
import { isoDay } from '../core/geo.js';
import { COUNTRY, findCountries } from '../core/names.js';
import { itemsOf, tagOf, clean } from './rss.mjs';

const UA = { headers: { 'user-agent': 'Marsad (https://github.com/Apex1s/marsad)' } };
const text = async (url, ms = 40000) => (await get(url, { ...UA, timeout: ms }, 2)).text();
const json = async (url, ms = 40000) => JSON.parse(await text(url, ms));
const bytes = async (url, ms = 90000) => Buffer.from(await (await get(url, { ...UA, timeout: ms }, 2)).arrayBuffer());
const DAY = 864e5;
const need = (list, what) => { if (!list.length) throw new Error(`no ${what}`); return list; };

// ---------- Names and codes ----------
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^the /, '').replace(/[^a-z]+/g, ' ').trim();
const ALIAS = { 'burma myanmar': 'MMR', burma: 'MMR', 'democratic republic of the congo': 'COD', 'republic of the congo': 'COG', 'israel the west bank and gaza': 'ISR', 'israel west bank and gaza': 'ISR', 'mainland china': 'CHN', 'cote d ivoire': 'CIV', 'cote d ivoire ivory coast': 'CIV', 'north korea democratic people s republic of korea': 'PRK', turkiye: 'TUR', 'kyrgyz republic': 'KGZ', 'south sudan': 'SSD', 'united kingdom': 'GBR', macau: 'MAC', 'hong kong': 'HKG', bosnia: 'BIH', czechia: 'CZE', georgia: 'GEO', bahamas: 'BHS', gaza: 'PSE', 'west bank': 'PSE', 'republic of congo': 'COG', 'saint lucia': 'LCA', 'saint vincent and the grenadines': 'VCT', 'saint kitts and nevis': 'KNA', 'federated states of micronesia': 'FSM', curacao: 'CUW', 'sint maarten': 'SXM', 'bosnia and herzegovina': 'BIH' };
export function codeBook(countries) {
  const byName = { ...ALIAS }, by2 = { TW: 'TWN' };
  for (const [code, names] of Object.entries(COUNTRY)) byName[plain(names[0])] ??= code;
  for (const [code, c] of Object.entries(countries?.list ?? {})) { byName[plain(c.name)] ??= code; if (c.iso2) by2[c.iso2] ??= code; }
  return { name: (n) => byName[plain(n)] ?? null, two: (c) => by2[c] ?? null };
}

// ---------- Travel advice of two governments ----------
export async function advice(old = {}, book) {
  const [us, ca] = await Promise.all([json('https://cadataapi.state.gov/api/TravelAdvisories'), json('https://data.international.gc.ca/travel-voyage/index-alpha-eng.json')]);
  const next = {}, lost = [];
  for (const a of us) {
    const m = /^(.+?)\s*-\s*Level (\d)/.exec(a.Title); if (!m) continue;
    const code = book.name(m[1].replace(/ Travel Advisory$/i, '')); if (!code) { lost.push(m[1]); continue; }
    if (next[code]?.us > +m[2]) continue;
    next[code] = { us: +m[2], usDate: a.Updated?.slice(0, 10), url: a.Link };
  }
  for (const a of Object.values(ca.data)) {
    const code = book.two(a['country-iso']); if (!code) continue;
    (next[code] ??= {}).ca = a['advisory-state']; next[code].caText = a.eng?.['advisory-text']?.replace(/ \(with regional advisories\)/, ', more in some regions');
    next[code].url ??= `https://travel.gc.ca/destinations/${a.eng?.['url-slug']}`;
  }
  if (lost.length) console.log(`advice, not matched: ${lost.join('; ')}`);
  if (Object.keys(next).length < 150) throw new Error('advice list too short');
  for (const [code, a] of Object.entries(next)) {
    const was = old[code]; if (!was) continue;
    if (was.moved) a.moved = was.moved;
    if (was.us && a.us && was.us !== a.us) a.moved = { by: 'the United States', up: a.us > was.us, from: was.us, date: isoDay(Date.now()) };
    else if (was.ca != null && a.ca != null && was.ca !== a.ca) a.moved = { by: 'Canada', up: a.ca > was.ca, from: was.ca, date: isoDay(Date.now()) };
  }
  return next;
}

// ---------- Internet disturbances ----------
// One method alone is often a measuring fault, so two that agree within a day are asked for.
export async function outages(_, book) {
  const until = Math.floor(Date.now() / 1000), from = until - 3 * 86400;
  const d = await json(`https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events?from=${from}&until=${until}&entityType=country&limit=2000`);
  if (!Array.isArray(d.data)) throw new Error('no outage list');
  const by = {};
  for (const e of d.data) if (e.start >= from && e.duration >= 3600 && e.score >= 1500) (by[e.location.split('/')[1]] ??= []).push(e);
  return Object.entries(by).flatMap(([two, l]) => {
    const code = book.two(two), main = l.sort((a, b) => b.score - a.score)[0];
    const near = l.filter((e) => Math.abs(e.start - main.start) < 86400), sources = new Set(near.map((e) => e.datasource)).size;
    return code && sources >= 2 ? [{ code, date: isoDay(main.start * 1000), hours: Math.round(main.duration / 3600), sources, score: Math.round(main.score), url: `https://ioda.inetintel.cc.gatech.edu/country/${two}` }] : [];
  }).sort((a, b) => b.score - a.score).slice(0, 12);
}

// ---------- Outbreaks ----------
export async function outbreaks() {
  const d = await json('https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDateAndTime%20desc&$top=12&$select=Title,PublicationDateAndTime,ItemDefaultUrl');
  return need(d.value.map((x) => ({ title: x.Title.replace(/\s*-\s*/, ', '), date: x.PublicationDateAndTime.slice(0, 10), url: `https://www.who.int/emergencies/disease-outbreak-news/item${x.ItemDefaultUrl}`, where: findCountries(x.Title) })), 'outbreak notices');
}

// ---------- What crowds expect ----------
const RELEVANT = /\b(war|strikes?|invade|invasion|ceasefire|nuclear|missile|troops|nato|sanctions?|election|president|prime minister|coup|regime|parliament|recession|inflation|interest rates?|oil|tariffs?|trade|gdp|unemployment|treaty|european union|china|russia|ukraine|iran|israel|taiwan|north korea|venezuela|cuba|pandemic|supreme court)\b/i;
export async function crowd(old = []) {
  const all = [];
  for (const topic of ['geopolitics', 'economics-default', 'world-default', 'politics-default']) all.push(...await json(`https://api.manifold.markets/v0/search-markets?term=&topicSlug=${topic}&sort=24-hour-vol&filter=open&contractType=BINARY&limit=100`).catch((e) => { console.log(`forecasts ${topic}: ${e.message}`); return []; }));
  const seen = new Set(), now = Date.now(), day = isoDay(now);
  const list = all.filter((m) => m.uniqueBettorCount >= 40 && m.closeTime > now + 5 * DAY && m.closeTime < now + 1100 * DAY && /\?\s*$/.test(m.question) && m.question.length < 150 && !/polymarket|\bbet\b|manifold|S&P|bitcoin|tesla|trump say/i.test(m.question) && RELEVANT.test(m.question) && m.probability > 0.02 && m.probability < 0.98)
    .filter((m) => { const k = plain(m.question.replace(/^\s*\[[^\]]*\]/, '')); return !seen.has(k) && seen.add(k); }).sort((a, b) => b.uniqueBettorCount - a.uniqueBettorCount).slice(0, 16)
    .map((m) => { const past = (old.find((o) => o.id === m.id)?.past ?? []).filter(([d]) => d !== day); return { id: m.id, q: m.question.replace(/^\s*\[[^\]]*\]\s*/, '').trim(), p: Math.round(m.probability * 100), n: m.uniqueBettorCount, ends: isoDay(m.closeTime), url: m.url, past: [...past, [day, Math.round(m.probability * 100)]].slice(-15) }; });
  return need(list, 'forecasts');
}

// ---------- Diary of the world: Wikipedia's day pages ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const unwiki = (s) => clean(s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{(?:nowrap|lang\|[a-z]+)\|([^{}]*)\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, ''));
export function readDiary(wikitext, date) {
  const out = [], path = []; let cat = '';
  for (const line of wikitext.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const head = /^'''(.+?)'''\s*$/.exec(line.trim()) ?? /^;\s*(.+)$/.exec(line.trim());
    if (head) { cat = unwiki(head[1]); path.length = 0; continue; }
    const m = /^(\*+)\s*(.+)$/.exec(line); if (!m || !cat) continue;
    const depth = m[1].length, links = [...m[2].matchAll(/\[(https?:\/\/[^\s\]]+)\s+\(?([^\]]*?)\)?\]/g)];
    const said = unwiki(m[2].replace(/\[https?:\/\/[^\]]*\]/g, ''));
    path.length = depth - 1;
    if (!links.length) { path[depth - 1] = said; continue; }
    if (said.length < 25) continue;
    const topic = path.filter(Boolean).at(-1) ?? '';
    out.push({ date, cat, topic, text: said.slice(0, 420), url: links[0][1], site: unwiki(links[0][2]).replace(/[()]/g, ''), where: findCountries(`${said} ${topic}`).slice(0, 4) });
  }
  return out;
}
export async function diary() {
  const names = Array.from({ length: 9 }, (_, i) => new Date(Date.now() - i * DAY)).map((d) => [isoDay(+d), `Portal:Current events/${d.getUTCFullYear()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`]);
  const d = await json(`https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&formatversion=2&format=json&titles=${encodeURIComponent(names.map(([, n]) => n).join('|'))}`);
  const list = names.flatMap(([date, n]) => { const p = d.query.pages.find((x) => x.title === n); return p?.revisions ? readDiary(p.revisions[0].slots.main.content, date) : []; });
  return need(list.filter((x) => !/^sports?$/i.test(x.cat)), 'diary').slice(0, 170);
}

// ---------- New laws and rules ----------
const THEMES = {
  sanctions: /\b(sanction\w*|restrictive measures|blocking|blocked persons|asset freez\w*|foreign assets control|embargo)\b/i,
  trade: /\b(tariff\w*|customs|duties|dumping|countervail\w*|import\w*|export\w*|trade|quota\w*|free trade|section 301|section 232|partnership agreement)\b/i,
  tech: /\b(artificial intelligence|\bAI\b|semiconductor\w*|chips?|data protection|cyber\w*|digital|telecom\w*|spectrum|online|satellite)\b/i,
  energy: /\b(energy|oil|gas|nuclear|electric\w*|emission\w*|carbon|climate|wind farm\w*|pipeline|mineral\w*|coal|hydrogen)\b/i,
  finance: /\b(bank\w*|financial|securities|tax\w*|money laundering|credit|insurance|investment|capital requirements|currency|crypto\w*)\b/i,
  food: /\b(agricultur\w*|food\w*|fish\w*|fertili[sz]er\w*|pesticide\w*|animal|plant health|maximum residue|feed additive)\b/i,
  people: /\b(immigra\w*|visa|asylum|migrat\w*|employment|labou?r|workers?|health\w*|medic\w*|education|housing|social security)\b/i,
  defence: /\b(defen[cs]e|military|arms|armed forces|national security|weapons?|munition\w*|security council)\b/i,
};
const themesOf = (s) => Object.entries(THEMES).filter(([, re]) => re.test(s)).map(([k]) => k);
const act = (x) => { const all = `${x.kind} ${x.title} ${x.about ?? ''}`; return { ...x, title: x.title.slice(0, 260), about: (x.about ?? '').slice(0, 260), tags: themesOf(all), where: findCountries(`${x.title} ${x.about ?? ''}`).filter((c) => c !== x.by).slice(0, 4) }; };
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nice = (d) => (d && !Number.isNaN(+new Date(d)) ? isoDay(+new Date(d)) : null);

async function american() {
  const fields = ['title', 'type', 'subtype', 'publication_date', 'html_url', 'abstract', 'agencies', 'effective_on', 'comments_close_on'].map((f) => `&fields[]=${f}`).join('');
  const base = 'https://www.federalregister.gov/api/v1/documents.json?order=newest';
  const since = `&conditions[publication_date][gte]=${isoDay(Date.now() - 45 * DAY)}`;
  const lists = await Promise.all([
    json(`${base}&per_page=30&conditions[type][]=PRESDOCU${since}${fields}`),
    json(`${base}&per_page=60&${['foreign-assets-control-office', 'industry-and-security-bureau', 'trade-representative-office-of-united-states', 'u-s-customs-and-border-protection'].map((a) => `conditions[agencies][]=${a}`).join('&')}${since}${fields}`),
    json(`${base}&per_page=20&conditions[significant]=1&conditions[type][]=RULE${since}${fields}`),
  ]);
  const seen = new Set();
  return lists.flatMap((l) => l.results ?? []).filter((r) => !seen.has(r.html_url) && seen.add(r.html_url) && !/information collection|sunshine act|privacy act|meeting\b.*notice|notice of meeting|advisory committee/i.test(r.title))
    .map((r) => act({ by: 'USA', kind: r.subtype || (r.type === 'Presidential Document' ? 'Presidential document' : `${r.type}${r.agencies?.length ? `, ${r.agencies.at(-1).name ?? r.agencies.at(-1).raw_name}` : ''}`), title: r.title, about: r.abstract ?? '', url: r.html_url, date: r.publication_date, starts: r.effective_on ?? undefined, closes: r.comments_close_on ?? undefined }));
}
async function european() {
  const out = [], seen = new Set();
  for (const [id, all] of [[162, true], [222, false]]) for (const i of itemsOf(await text(`https://eur-lex.europa.eu/EN/display-feed.rss?rssId=${id}`))) {
    const raw = tagOf(i, 'title'), m = /^CELEX:(\S+?):\s*(.+)$/.exec(raw);
    if (!m || /^corrigendum/i.test(m[2]) || seen.has(m[1])) continue;
    seen.add(m[1]);
    // “Commission Regulation (EU) 2026/1 of 5 May 2026 amending …” reads better as a kind and a subject.
    const p = /^((?:Council|Commission|Regulation|Directive|Decision|Political)[^]*?\d{4}\/\d+)(?: of the European Parliament and of the Council)? of \d+ \w+ \d{4},? (.+)$/.exec(m[2]);
    const x = act({ by: 'EUR', kind: p ? p[1] : 'EU act', title: up(p ? p[2] : m[2]), url: `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:${m[1]}`, date: nice(tagOf(i, 'pubDate')) });
    if (x.date && (all || x.tags.some((t) => ['sanctions', 'trade', 'tech', 'energy', 'finance'].includes(t)))) out.push(x);
  }
  return out;
}
async function british() {
  const pages = await Promise.all([1, 2, 3].map((n) => text(`https://www.legislation.gov.uk/new/data.feed?page=${n}`)));
  const seen = new Set();
  return pages.flatMap(itemsOf).map((i) => act({ by: 'GBR', kind: 'UK legislation', title: tagOf(i, 'title'), about: tagOf(i, 'summary'), url: (tagOf(i, 'id') || '').replace(/^http:/, 'https:'), date: nice(tagOf(i, 'published', 'updated')) }))
    .filter((x) => x.date && x.url && !/traffic|trunk road|motorway|speed limit|restriction of flying|air navigation|parking|street works|road closure|footpath/i.test(x.title) && !seen.has(x.title) && seen.add(x.title));
}
async function united() {
  return itemsOf(await text('https://press.un.org/en/rss.xml')).map((i) => ({ title: tagOf(i, 'title'), url: tagOf(i, 'link'), date: nice(tagOf(i, 'pubDate')) }))
    .filter((x) => x.date && /security council|sanctions committee|resolution/i.test(x.title)).map((x) => act({ by: 'UNO', kind: 'United Nations', ...x }));
}
async function congress() {
  return itemsOf(await text('https://www.govinfo.gov/rss/plaw.xml')).map((i) => ({ raw: tagOf(i, 'title'), url: tagOf(i, 'link'), date: nice(tagOf(i, 'pubDate')) })).map((x) => ({ ...x, m: /^(Public Law \d+ - \d+) - (.+)$/.exec(x.raw) }))
    .filter((x) => x.m && x.date && Date.now() - new Date(x.date) < 45 * DAY && /^Public Law 1(19|2\d)/.test(x.m[1])).map((x) => act({ by: 'USA', kind: `${x.m[1].replace(' - ', '-')}, Congress`, title: x.m[2], url: x.url, date: x.date }));
}
export async function rules(old = []) {
  const parts = { USA: [american, congress], EUR: [european], GBR: [british], UNO: [united] }, out = [];
  for (const [by, jobs] of Object.entries(parts)) {
    const got = [];
    for (const job of jobs) try { got.push(...await job()); } catch (e) { console.log(`rules ${job.name}: ${e.message}`); }
    out.push(...(got.length ? got : old.filter((x) => x.by === by)));
  }
  const cut = Date.now() - 45 * DAY, count = {};
  return need(out.filter((x) => new Date(x.date) > cut).sort((a, b) => (a.date < b.date ? 1 : -1)).filter((x) => (count[x.by] = (count[x.by] ?? 0) + 1) <= 75), 'rules');
}

// ---------- What is ahead ----------
export function readElections(wikitext, year) {
  return wikitext.split('\n').flatMap((l) => {
    const m = /^\*+\s*(\d{1,2})(?:\s*[–-]\s*\d{1,2})? (January|February|March|April|May|June|July|August|September|October|November|December)[^:]*:\s*(.+)$/.exec(l); if (!m) return [];
    const said = unwiki(m[3]).replace(/\s+,/g, ','), where = said.split(',')[0].trim();
    return [{ date: `${year}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`, kind: 'vote', title: `${where}: ${said.slice(where.length + 1).trim() || 'election'}`, where: findCountries(where), url: `https://en.wikipedia.org/wiki/${year}_national_electoral_calendar`, by: 'Wikipedia' }];
  });
}
async function elections() {
  const y = new Date().getUTCFullYear(), out = [];
  for (const year of [y, y + 1]) { const d = await json(`https://en.wikipedia.org/w/api.php?action=parse&page=${year}_national_electoral_calendar&prop=wikitext&format=json&redirects=1`); out.push(...readElections(d.parse?.wikitext['*'] ?? '', year)); }
  return out;
}
async function holidays() {
  const d = await json('https://date.nager.at/api/v3/NextPublicHolidaysWorldwide'), by = new Map();
  for (const h of d) if (h.global && h.types?.includes('Public')) { const k = `${h.date}|${h.name}`; by.set(k, [...(by.get(k) ?? []), h.countryCode]); }
  return [...by].map(([k, l]) => { const [date, name] = k.split('|'); return { date, kind: 'closed', title: name, two: [...new Set(l)], url: 'https://date.nager.at', by: 'Nager.Date' }; });
}
async function centralBanks() {
  const out = [];
  try { for (const e of (await json('https://www.federalreserve.gov/json/calendar.json')).events) if (/^(FOMC|Beige)$/.test(e.type) && !/press conference/i.test(e.title) && /^\d+$/.test(e.days ?? '')) out.push({ date: `${e.month}-${e.days.padStart(2, '0')}`, kind: 'bank', title: `US Federal Reserve: ${e.title.replace(/^FOMC Meeting$/, 'interest rate decision').replace(/^FOMC Minutes$/, 'minutes of the last meeting')}`, where: ['USA'], url: 'https://www.federalreserve.gov/newsevents/calendar.htm', by: 'Federal Reserve' }); } catch (e) { console.log(`ahead, Fed: ${e.message}`); }
  try {
    const page = await text('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm');
    for (const [, year, part] of page.matchAll(/(20\d\d) FOMC Meetings([\s\S]*?)(?=20\d\d FOMC Meetings|$)/g)) for (const [, month, days] of part.matchAll(/fomc-meeting__month[^>]*>\s*(?:<strong>)?\s*([A-Za-z/]+)[\s\S]*?fomc-meeting__date[^>]*>\s*([\d-]+)/g)) {
      const day = days.split('-').at(-1), name = month.split('/').at(-1), i = MONTHS.findIndex((x) => x.startsWith(name.slice(0, 3))); if (i < 0 || !day) continue;
      const date = `${year}-${String(i + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
      if (!out.some((x) => x.date === date && /rate decision/.test(x.title))) out.push({ date, kind: 'bank', title: 'US Federal Reserve: interest rate decision', where: ['USA'], url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', by: 'Federal Reserve' });
    }
  } catch (e) { console.log(`ahead, FOMC: ${e.message}`); }
  try { for (const [, d, m, y, said] of (await text('https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html')).matchAll(/<dt>\s*(\d\d)\/(\d\d)\/(\d{4})\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)) if (/monetary policy meeting/.test(said) && /Day 2/.test(said) && !/non-monetary/.test(said)) out.push({ date: `${y}-${m}-${d}`, kind: 'bank', title: 'European Central Bank: interest rate decision', where: [], url: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html', by: 'ECB' }); } catch (e) { console.log(`ahead, ECB: ${e.message}`); }
  return out;
}
const FIGURES = [[/^Employment Situation$/, 'US jobs report'], [/^Consumer Price Index$/, 'US inflation (CPI)'], [/^Gross Domestic Product$/, 'US economic growth (GDP)'], [/^Personal Income and Outlays$/, 'US spending and PCE inflation'], [/^Advance Monthly Sales for Retail/, 'US retail sales'], [/^U\.S\. International Trade in Goods and Services$/, 'US trade balance']];
async function figures() {
  const out = [];
  try {
    const page = await text(`https://fred.stlouisfed.org/releases/calendar?od=asc&vs=${isoDay(Date.now())}&ve=${isoDay(Date.now() + 45 * DAY)}`);
    let date = null;
    for (const [, day, name] of page.matchAll(/font-weight: bold;">\s*\w+ (\w+ \d+, \d{4})\s*<|<a href="\/release[^"]*"[^>]*>\s*([^<]+?)\s*<\/a>/g)) {
      if (day) { date = isoDay(+new Date(`${day} 12:00 UTC`)); continue; }
      const hit = date && FIGURES.find(([re]) => re.test(name)); if (hit) out.push({ date, kind: 'figure', title: hit[1], where: ['USA'], url: 'https://fred.stlouisfed.org/releases/calendar', by: 'FRED' });
    }
  } catch (e) { console.log(`ahead, US figures: ${e.message}`); }
  try {
    const d = await json(`https://api.beta.ons.gov.uk/v1/search/releases?limit=200&release-type=type-upcoming&fromDate=${isoDay(Date.now())}&toDate=${isoDay(Date.now() + 45 * DAY)}`);
    for (const r of d.releases) { const t = r.description.title.trim(), hit = [[/^Consumer price inflation, UK/, 'UK inflation'], [/^GDP (monthly|first quarterly) estimate/, 'UK economic growth (GDP)'], [/^Labour market overview, UK/, 'UK jobs figures']].find(([re]) => re.test(t)); if (hit) out.push({ date: r.description.release_date.slice(0, 10), kind: 'figure', title: hit[1], where: ['GBR'], url: `https://www.ons.gov.uk${r.uri}`, by: 'ONS' }); }
  } catch (e) { console.log(`ahead, UK figures: ${e.message}`); }
  return out;
}
export async function ahead(old = [], book, acts = []) {
  const parts = { vote: elections, closed: holidays, bank: centralBanks, figure: figures }, out = [];
  for (const [kind, job] of Object.entries(parts)) {
    let got = []; try { got = await job(); } catch (e) { console.log(`ahead ${kind}: ${e.message}`); }
    out.push(...(got.length ? got : old.filter((x) => x.kind === kind)));
  }
  for (const x of out) if (x.two) x.where = x.two.map(book.two).filter(Boolean);
  for (const r of acts) {
    if (r.starts && r.tags.some((t) => ['trade', 'sanctions', 'tech', 'energy', 'finance'].includes(t))) out.push({ date: r.starts, kind: 'law', title: `Takes effect in the US: ${r.title}`, where: r.where, url: r.url, by: 'Federal Register' });
  }
  const today = isoDay(Date.now()), end = isoDay(Date.now() + 400 * DAY), seen = new Set();
  return need(out.map(({ two, ...x }) => x).filter((x) => x.date >= today && x.date <= end && !seen.has(x.date + x.title) && seen.add(x.date + x.title)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), 'dates').slice(0, 220);
}

// ---------- Central bank rates, from the BIS ----------
export function unzipOne(buf) {
  let end = buf.length - 22; while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  const dir = buf.readUInt32LE(end + 16), size = buf.readUInt32LE(dir + 20), at = buf.readUInt32LE(dir + 42), way = buf.readUInt16LE(dir + 10);
  const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), part = buf.subarray(start, start + size);
  return way === 8 ? zlib.inflateRawSync(part) : part;
}
const cells = (l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replace(/""/g, '"'));
export function readRates(csv, book, now = Date.now()) {
  const lines = csv.trim().split(/\r?\n/), head = cells(lines[0]), dates = head.map((h, i) => [h, i]).filter(([h]) => /^\d{4}-\d\d-\d\d$/.test(h));
  const freq = head.indexOf('FREQ'), area = head.indexOf('REF_AREA'), out = [];
  for (const l of lines.slice(1)) {
    const c = cells(l); if (c[freq] !== 'D') continue;
    const code = c[area] === 'XM' ? 'EUR' : book.two(c[area]); if (!code) continue;
    const v = dates.map(([d, i]) => [d, c[i]]).filter(([, x]) => x !== '' && x != null && x !== 'NaN' && Number.isFinite(+x)).map(([d, x]) => [d, +x]);
    if (!v.length || now - new Date(v.at(-1)[0]) > 120 * DAY) continue;
    const rate = v.at(-1)[1]; let i = v.length - 1; while (i > 0 && v[i - 1][1] === rate) i--;
    out.push({ code, rate, date: v.at(-1)[0], since: v[i][0], was: i > 0 ? v[i - 1][1] : null });
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}
export const rates = async (_, book) => need(readRates(unzipOne(await bytes('https://data.bis.org/static/bulk/WS_CBPOL_csv_col.zip')).toString('utf8'), book), 'policy rates');

// ---------- Geopolitical risk index (Caldara and Iacoviello), from its Stata file ----------
export function readStata(buf) {
  const find = (tag) => { const i = buf.indexOf(tag); if (i < 0) throw new Error(`no ${tag}`); return i + tag.length; };
  const k = buf.readUInt16LE(find('<K>')), n = Number(buf.readBigUInt64LE(find('<N>')));
  let at = find('<variable_types>'); const types = Array.from({ length: k }, (_, i) => buf.readUInt16LE(at + 2 * i));
  at = find('<varnames>'); const names = Array.from({ length: k }, (_, i) => { const p = buf.subarray(at + 129 * i, at + 129 * i + 129); return p.subarray(0, p.indexOf(0)).toString(); });
  at = find('<data>');
  const SIZE = { 65526: 8, 65527: 4, 65528: 4, 65529: 2, 65530: 1 }, rows = [];
  for (let r = 0; r < n; r++) {
    const row = {};
    for (let i = 0; i < k; i++) {
      const t = types[i];
      row[names[i]] = t === 65526 ? buf.readDoubleLE(at) : t === 65527 ? buf.readFloatLE(at) : t === 65528 ? buf.readInt32LE(at) : t === 65529 ? buf.readInt16LE(at) : t === 65530 ? buf.readInt8(at) : buf.subarray(at, at + t).toString().replace(/\0[\s\S]*$/, '');
      at += SIZE[t] ?? t;
    }
    rows.push(row);
  }
  return rows;
}
export async function risk() {
  const rows = readStata(await bytes('https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.dta'));
  const list = rows.map((r) => [String(r.DAY ?? r.day ?? ''), r.GPRD ?? r.gprd]).filter(([d, v]) => /^\d{8}$/.test(d) && v > 0 && v < 1e6).map(([d, v]) => [`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, v]);
  if (list.length < 400) throw new Error(`risk index not read: ${Object.keys(rows[0] ?? {}).join()}`);
  // One day jumps a lot, so each point is the mean of seven days.
  const smooth = list.slice(6).map(([d], i) => [d, +(list.slice(i, i + 7).reduce((s, x) => s + x[1], 0) / 7).toPrecision(4)]);
  return { id: 'gpr', name: 'Geopolitical risk', unit: 'index, 100 = 1985 to 2019', freq: 'd', every: 1, source: 'Caldara and Iacoviello', group: 'Risk and money', rows: smooth.slice(-400) };
}

// ---------- Trade between countries (CEPII BACI, through the OEC) ----------
export function readTrade(pairs, sells, buys) {
  const iso = (id) => String(id).slice(2).toUpperCase(), out = {}, box = (c) => (out[c] ??= { x: 0, m: 0, to: {}, from: {} });
  for (const r of pairs) { const a = iso(r['Exporter Country ID']), b = iso(r['Importer Country ID']), v = r['Trade Value']; if (!COUNTRY_CODE.test(a) || !COUNTRY_CODE.test(b) || !(v > 0)) continue; box(a).x += v; box(b).m += v; out[a].to[b] = (out[a].to[b] ?? 0) + v; out[b].from[a] = (out[b].from[a] ?? 0) + v; }
  const label = (s) => { const t = s.replace(/\s*\([^)]*\)/g, '').replace(/; parts and accessories/i, ' parts').replace(/;.*$/, '').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const goods = (rows, side) => { const by = {}; for (const r of rows) (by[iso(r[`${side} Country ID`])] ??= []).push([label(r.HS4), r['Trade Value']]); return by; };
  const S = goods(sells, 'Exporter'), B = goods(buys, 'Importer');
  const share = (o, total, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +((v / total) * 100).toFixed(1)]);
  const list = {};
  for (const [c, t] of Object.entries(out)) {
    if (t.x + t.m < 1e8) continue;
    // Who would feel it most if trade with this country stopped: its share of each partner's whole trade.
    const tied = Object.entries(out).filter(([p, q]) => p !== c && q.x + q.m > 2e9).map(([p, q]) => [p, +((((q.to[c] ?? 0) + (q.from[c] ?? 0)) / (q.x + q.m)) * 100).toFixed(1)]).filter(([, v]) => v >= 3).sort((a, b) => b[1] - a[1]).slice(0, 8);
    list[c] = { x: Math.round(t.x), m: Math.round(t.m), to: share(t.to, t.x, 6), from: share(t.from, t.m, 6), sells: share(Object.fromEntries(S[c] ?? []), t.x, 6), buys: share(Object.fromEntries(B[c] ?? []), t.m, 6), tied };
  }
  return list;
}
const COUNTRY_CODE = /^[A-Z]{3}$/;
export async function trade() {
  const year = new Date().getUTCFullYear() - 2, base = 'https://api.oec.world/tesseract/data.jsonrecords?cube=trade_i_baci_a_92&measures=Trade+Value';
  const of = async (drill, y) => (await json(`${base}&drilldowns=${drill}&include=Year:${y}`, 180000)).data ?? [];
  for (const y of [year, year - 1]) {
    const pairs = await of('Exporter+Country,Importer+Country', y); if (pairs.length < 5000) continue;
    const list = readTrade(pairs, await of('Exporter+Country,HS4', y), await of('Importer+Country,HS4', y));
    if (Object.keys(list).length > 120) return { asof: new Date().toISOString(), year: y, list };
  }
  throw new Error('no trade table');
}
