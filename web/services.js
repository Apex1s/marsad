// News, markets, countries, disasters, launches and "what is here". Each view reads the shared state passed in `c`.
import { esc, safeUrl, shortDate, lineChart, $ } from './ui.js';
import { weight, searchStories } from '../core/stories.js';
import { countryName } from '../core/names.js';
import { days } from '../core/geo.js';
import * as wd from './world.js';
import * as tl from './tools.js';
import { oneSided, silentAtHome } from '../core/angles.js';
import { inMorocco } from './morocco.js';

export const TOPICS = { world: 'World', geopolitics: 'Geopolitics', morocco: 'Morocco', business: 'Economy', trade: 'Trade', law: 'Law', energy: 'Energy', metals: 'Metals', fertilizer: 'Fertilizer', shipping: 'Shipping', tech: 'Tech and AI', science: 'Science', space: 'Space', climate: 'Climate', health: 'Health', security: 'Cyber security', aid: 'Aid', sport: 'Sport' };
const ORG = { UNO: 'United Nations', EUR: 'European Union', HKG: 'Hong Kong', CYP: 'Cyprus' };
export const nation = (code, fr) => { const k = c?.S.countries?.list[code]; if (fr && k?.iso2) try { return new Intl.DisplayNames(['fr'], { type: 'region' }).of(k.iso2); } catch { /* the English name follows */ } return countryName(code) ?? ORG[code] ?? k?.name.replace(/^(.+), The$/, 'The $1') ?? code; };
let c;
export const connect = (context) => { c = context; };

export function ago(d) {
  const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 6e4));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 36 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}
export const num = (v, digits) => (Math.abs(v) >= 1e12 ? `${(v / 1e12).toFixed(2)} trillion` : Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(1)} billion` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : v.toLocaleString('en-GB', { maximumFractionDigits: digits ?? (Math.abs(v) < 10 ? 2 : Math.abs(v) < 1000 ? 1 : 0) }));
export const coverage = (s) => (s.by.length === 1 ? `Only ${s.by[0].site}` : `${s.by.length} outlets${s.nations > 1 ? ` in ${s.nations} countries` : ''}`);
export const stories = () => c.S.news?.stories ?? [];
export const lineOf = (s, fr) => (fr ? s.fr : s.line);
export const storyRow = (s) => `<button class="story" data-story="${esc(s.id)}"><b>${esc(s.title)}</b><span class="soft">${esc(coverage(s))}, ${ago(s.date)}</span></button>`;
export const byWord = (w) => searchStories(stories(), w, { limit: 6 });

// ---------- News ----------
export function newsView() {
  const { S } = c, all = stories(), f = S.newsFilter;
  if (!all.length) return '<h2>News</h2><p class="empty">The headlines could not be loaded. Check your connection, then reload the page.</p>';
  let list = f.q.trim() ? searchStories(all, f.q, { limit: 60 }) : all;
  if (f.lang !== 'all') list = list.filter((s) => s.lang === f.lang);
  if (f.where) list = list.filter((s) => s.where.includes(f.where));
  const count = (t) => list.filter((s) => s.topics.includes(t)).length;
  const topics = Object.keys(TOPICS).filter((t) => t === f.topic || count(t));
  const shown = list.filter((s) => f.topic === 'all' || s.topics.includes(f.topic));
  // Under the radar: several outlets carry it, but none from the United States or Britain.
  if (f.sort === 'radar') shown.splice(0, shown.length, ...shown.filter((s) => s.by.length > 1 && !s.by.some((b) => b.from === 'USA' || b.from === 'GBR') && !s.topics.includes('sport')));
  if (f.sort === 'side') shown.splice(0, shown.length, ...shown.filter((s) => oneSided(s) && !s.topics.includes('sport')));
  if (f.sort === 'silent') shown.splice(0, shown.length, ...shown.filter((s) => !s.topics.includes('sport') && silentAtHome(s)));
  if (f.sort === 'open') { const free = new Set((S.news.sources ?? []).filter((x) => x.open).map((x) => x.site)); shown.splice(0, shown.length, ...shown.filter((s) => s.by.some((b) => free.has(b.site)))); }
  if (!f.q.trim()) shown.sort(f.sort === 'new' ? (a, b) => (a.date < b.date ? 1 : -1) : (a, b) => weight(b) - weight(a));
  const where = Object.entries(all.reduce((t, s) => { for (const w of s.where) t[w] = (t[w] ?? 0) + 1; return t; }, {})).sort((a, b) => b[1] - a[1]);
  const ok = S.news.sources.filter((s) => s.ok).length;
  return `<label class="sr" for="findNews">Search the news</label><input id="findNews" class="search" type="search" placeholder="Search ${all.length} stories" value="${esc(f.q)}">
    <div class="chips scroll">${['all', ...topics].map((t) => `<button data-topic="${t}" aria-pressed="${f.topic === t}">${t === 'all' ? 'All' : TOPICS[t]}</button>`).join('')}</div>
    <div class="picks"><label class="sr" for="newsWhere">Country in the news</label><select id="newsWhere"><option value="">Any country</option>${where.slice(0, 70).map(([w, n]) => `<option value="${w}" ${f.where === w ? 'selected' : ''}>${esc(nation(w))} (${n})</option>`).join('')}</select>
      <label class="sr" for="newsSort">Order</label><select id="newsSort"><option value="top">Top first</option><option value="new" ${f.sort === 'new' ? 'selected' : ''}>Newest</option><option value="radar" ${f.sort === 'radar' ? 'selected' : ''}>Under the radar</option><option value="side" ${f.sort === 'side' ? 'selected' : ''}>Told by one side</option><option value="silent" ${f.sort === 'silent' ? 'selected' : ''}>Silent at home</option><option value="open" ${f.sort === 'open' ? 'selected' : ''}>Free to republish</option></select>
      <label class="sr" for="newsLang">Language</label><select id="newsLang"><option value="all">EN + FR</option><option value="en" ${f.lang === 'en' ? 'selected' : ''}>English</option><option value="fr" ${f.lang === 'fr' ? 'selected' : ''}>Français</option></select></div>
    ${f.where ? `<button class="btn" data-country="${f.where}" style="margin:4px 0 6px">${esc(nation(f.where))}: profile and figures</button>` : ''}
    ${f.sort === 'radar' ? '<p class="soft small">Carried by at least two outlets, none of them American or British.</p>' : ''}
    ${f.sort === 'side' ? '<p class="soft small">Carried by three outlets or more, all based in the same part of the world. I found no headline like it elsewhere among those I read.</p>' : ''}
    ${f.sort === 'silent' ? '<p class="soft small">About a country, carried by four outlets or more abroad, with no headline like it among the outlets I read in that country. I read English and French editions only.</p>' : ''}
    ${f.sort === 'open' ? '<p class="soft small">From outlets that publish under a Creative Commons licence. Open the story to see which one, and check the article itself: some photos and guest texts are excluded.</p>' : ''}
    ${shown.slice(0, S.newsMore ?? 30).map(storyRow).join('') || '<p class="empty">No story matches. Try another word or topic.</p>'}
    ${shown.length > (S.newsMore ?? 30) ? '<button class="btn" data-do="moreNews" style="margin-top:12px">Show more</button>' : ''}
    <details class="srcs"><summary>${ok} outlets read ${ago(S.news.asof)}</summary><p class="soft small">Stories are ordered by how many outlets and countries carry them, not by opinion or clicks. Marsad shows headlines and links, the articles stay with their publishers.</p>
    <p class="small">${S.news.sources.map((s) => `<a href="${safeUrl(s.home)}" target="_blank" rel="noopener noreferrer">${esc(s.site)}</a> <span class="soft">(${esc(nation(s.from))}${s.state ? ', state-run' : ''}${s.open ? `, ${esc(s.open)}` : ''}${s.ok ? '' : ', not answering'})</span>`).join(', ')}</p></details>`;
}
export function openStory(id) {
  const s = stories().find((x) => x.id === id);
  if (!s) return c.toast('That story has left the list');
  const spots = s.spots.map(c.placeById).filter(Boolean);
  const open = new Map((c.S.news.sources ?? []).filter((x) => x.open).map((x) => [x.site, x.open]));
  const state = new Set((c.S.news.sources ?? []).filter((x) => x.state).map((x) => x.site)), first = s.by.length > 2 ? [...s.by].sort((a, b) => (a.date < b.date ? -1 : 1))[0] : null;
  const near = searchStories(stories().filter((x) => x.id !== s.id), s.title, { limit: 4 });
  c.openSheet(s.title, `${esc(coverage(s))}, ${ago(s.date)}`, `
    ${s.line ? `<div><p class="said">${esc(s.line)}</p>${s.fr ? `<p lang="fr" class="soft" style="margin-top:6px">${esc(s.fr)}</p>` : ''}<p class="soft small" style="margin-top:6px">Written by ${esc(c.S.news.writer)}${s.fr ? ` and translated by ${esc(c.S.news.translator)}` : ''}, open models, and checked automatically against the outlets below. Mistakes remain possible.</p></div>` : ''}
    ${spots.length ? `<div class="btns">${spots.map((p) => `<button class="btn main" data-place="${esc(p.id)}">See ${esc(p.name)} from space</button>`).join('')}</div>` : ''}
    <div><h3>${s.by.length > 1 ? 'How each outlet puts it' : 'Read it'}</h3>${s.by.map((b) => `<a class="news" href="${safeUrl(b.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(b.title)}</span><span class="soft">${esc(b.site)}, ${esc(nation(b.from))}${state.has(b.site) ? ', state-run' : ''}, ${ago(b.date)}${open.has(b.site) ? `. Openly licensed, ${esc(open.get(b.site))}` : ''}</span></a>`).join('')}${first ? `<p class="soft small" style="margin-top:8px">Earliest headline among them: ${esc(first.site)}, ${ago(first.date)}.</p>` : ''}</div>
    ${tl.tellers(s)}
    ${s.by.length === 1 ? '<p class="box small">One outlet only so far. Wait for a second source before relying on it.</p>' : ''}
    ${s.where.length ? `<div><h3>Countries in this story</h3><div class="chips">${s.where.map((w) => `<button data-country="${w}">${esc(nation(w))}</button>`).join('')}</div></div>` : ''}
    ${near.length ? `<div><h3>Related</h3>${near.map(storyRow).join('')}</div>` : ''}
    <div class="btns"><button class="btn" data-copy="story=${esc(s.id)}">Copy link</button></div>`);
  const at = c.S.countries?.list[s.where[0]];
  if (spots[0]) c.flyTo(spots[0], 6); else if (at) c.flyTo(at, 3.6);
}

// Several stories behind one sign.
export function openStories(ids) {
  const l = ids.map((id) => stories().find((s) => s.id === id)).filter(Boolean);
  if (l.length < 2) return l[0] ? openStory(l[0].id) : c.toast('Those stories have left the list');
  c.openSheet('The stories behind this sign', 'The most covered ones', `<div>${l.map(storyRow).join('')}</div>`);
}

// ---------- Markets ----------
const change = (rows, back) => { const a = rows.at(-1)[1], b = rows.at(-1 - back)?.[1]; return b ? (a / b - 1) * 100 : null; };
const points = (rows, back) => { const a = rows.at(-1)[1], b = rows.at(-1 - back)?.[1]; return b == null ? '' : `<span class="${a > b ? 'up' : a < b ? 'down' : 'soft'}">${a > b ? '▲' : a < b ? '▼' : ''} ${Math.abs(a - b).toFixed(2)} pt</span>`; };
// Rates move in points, prices in percent.
const move = (m, back) => (m.unit === '%' ? points(m.rows, back) : pct(change(m.rows, back)));
const pct = (v) => (v == null ? '' : `<span class="${v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'soft'}">${v > 0.05 ? '▲' : v < -0.05 ? '▼' : ''} ${Math.abs(v).toFixed(1)}%</span>`);
export function spark(values) {
  const lo = Math.min(...values), hi = Math.max(...values), y = (v) => 21 - ((v - lo) / (hi - lo || 1)) * 18;
  return `<svg class="spark" viewBox="0 0 72 24" aria-hidden="true"><polyline points="${values.map((v, i) => `${((i / (values.length - 1)) * 70 + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke-width="1.7"/></svg>`;
}
const when = (m) => (m.freq === 'd' ? shortDate(m.rows.at(-1)[0]) : new Date(m.rows.at(-1)[0]).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }));
const priceRow = (m) => `<button class="price" data-market="${esc(m.id)}"><span><b>${esc(m.name)}</b><span class="soft">${esc(m.unit)}, ${when(m)}</span></span>${spark(m.rows.slice(m.freq === 'd' ? -60 : -24).map((r) => r[1]))}<span class="val"><b>${num(m.rows.at(-1)[1])}</b>${move(m, m.freq === 'd' ? 5 : 1)}</span></button>`;
export const rate = (from, to) => { const r = c.S.world.fx?.rates; return r?.[from] && r?.[to] ? r[to] / r[from] : null; };
const MONEY = ['MAD', 'USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AED', 'SAR', 'CNY', 'JPY', 'INR', 'BRL', 'TRY', 'EGP', 'TND', 'DZD', 'XOF', 'ZAR', 'NGN', 'AUD', 'SEK', 'PLN', 'KRW', 'SGP'];
export function marketsView() {
  const w = c.S.world, list = w.markets ?? [], fx = w.fx, conv = c.S.conv;
  const codes = MONEY.filter((m) => fx?.rates[m]);
  const pick = (id, v) => `<select id="${id}" aria-label="Currency">${codes.map((m) => `<option ${m === v ? 'selected' : ''}>${m}</option>`).join('')}</select>`;
  const r = fx && rate(conv.from, conv.to);
  return `${fx ? `<section class="sec" style="margin-top:12px"><h3>Convert money</h3><div class="conv"><input id="convN" type="number" inputmode="decimal" min="0" value="${esc(conv.n)}" aria-label="Amount">${pick('convFrom', conv.from)}<button class="round" data-do="swap" aria-label="Swap currencies">⇄</button>${pick('convTo', conv.to)}</div>
      <p class="big2 num" id="convOut">${num(conv.n * r, 2)} ${conv.to}</p><p class="soft small">1 ${conv.from} is ${num(r, 4)} ${conv.to}. Middle rate of ${shortDate(fx.date)}, banks add a margin. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a></p></section>` : ''}
    ${wd.ratesHtml()}
    ${tl.curveHtml()}
    ${['Risk and money', 'Energy', 'Metals', 'Food'].map((g) => { const l = list.filter((m) => m.group === g); return l.length ? `<section class="sec"><h3>${g}</h3>${l.map(priceRow).join('')}</section>` : ''; }).join('')}
    ${w.fertilizer?.length ? `<section class="sec"><h3>Fertilizer</h3><table><thead><tr><th>Trade price</th><th>$/tonne</th><th>Month</th></tr></thead><tbody>${w.fertilizer.map((f) => `<tr><td>${esc(f.name)}</td><td>${num(f.value, 0)}</td><td>${new Date(f.date).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' })}</td></tr>`).join('')}</tbody></table><p class="soft small" style="margin-top:8px">Averages of what importers paid, from <a href="https://apex1s.github.io/PriceWatch/" target="_blank" rel="noopener">PriceWatch</a>.</p></section>` : ''}
    <section class="sec"><h3>Crypto, live</h3><div id="crypto">${cryptoRows()}</div></section>
    <p class="soft small sec">Change: over five trading days for daily prices, over one month for monthly ones. Oil and US gas from the US EIA, dollar and rates from the US Federal Reserve, other goods from the IMF, through FRED. Not financial advice.</p>`;
}
function cryptoRows() {
  const p = c.S.crypto;
  if (!p) return '<p class="soft">Loading</p>';
  if (p === 'none') return '<p class="soft">Not answering right now.</p>';
  return `<table><tbody>${[['bitcoin', 'Bitcoin'], ['ethereum', 'Ethereum']].map(([k, n]) => `<tr><td>${n}</td><td>$${num(p[k].usd, 0)}</td><td>${pct(p[k].usd_24h_change)}</td></tr>`).join('')}</tbody></table><p class="soft small" style="margin-top:6px">24-hour change. <a href="https://www.coingecko.com" target="_blank" rel="noopener">Data by CoinGecko</a></p>`;
}
export async function loadCrypto() {
  if (c.S.cryptoAt && Date.now() - c.S.cryptoAt < 12e4) return;
  c.S.cryptoAt = Date.now();
  try { const d = await c.json('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true'); if (!d.bitcoin || !d.ethereum) throw 0; c.S.crypto = d; } catch { c.S.crypto ??= 'none'; }
  const el = $('#crypto'); if (el) el.innerHTML = cryptoRows();
}
const ABOUT = {
  gpr: 'How often ten large newspapers write about wars, terrorism and international tension, averaged over seven days. 100 is the average of 1985 to 2019. Index by Dario Caldara and Matteo Iacoviello.',
  epu: 'How often newspapers in about twenty countries write about uncertainty over economic policy. Monthly.',
  dollar: 'The dollar against the currencies of the main trading partners of the United States. Higher means a stronger dollar, which makes oil, wheat and dollar debt dearer elsewhere.',
  us10: 'What the United States pays to borrow for ten years. Loans around the world follow it.', us2: 'What the United States pays to borrow for two years. It moves with what is expected of the Federal Reserve.',
};
export function openMarket(id) {
  const m = c.S.world.markets?.find((x) => x.id === id); if (!m) return c.toast('That price could not be loaded');
  const v = m.rows.map((r) => r[1]), last = m.rows.at(-1);
  const rows = m.freq === 'd' ? m.rows.filter((_, i) => (m.rows.length - 1 - i) % 5 === 0) : m.rows;
  const news = searchStories(stories(), m.name.replace(/\(.*\)|, .*/g, ''), { limit: 5 });
  c.openSheet(m.name, `${esc(m.unit)}, ${m.freq === 'd' ? 'daily' : 'monthly average'}. Source: ${esc(m.source)}`, `
    <div><p class="soft">${when(m)}</p><p class="big">${num(last[1])}</p><p style="margin-top:8px">${m.freq === 'd' ? `${m.every ? 'Seven days' : 'Five trading days'} ${move(m, m.every ? 7 : 5)}, one month ${move(m, m.every ? 30 : 21)}, one year ${move(m, m.every ? 365 : 250)}` : `One month ${move(m, 1)}, one year ${move(m, 12)}`}</p></div>
    <div>${lineChart(rows.map((r) => ({ date: r[0], value: r[1] })), (x) => num(x))}</div>
    ${ABOUT[m.id] ? `<p>${ABOUT[m.id]}</p>` : ''}
    <p class="box">Over this period: lowest ${num(Math.min(...v))}, highest ${num(Math.max(...v))}.</p>
    ${news.length ? `<div><h3>In the news</h3>${news.map(storyRow).join('')}</div>` : ''}`);
}

// ---------- Countries ----------
export function factText(f, value) {
  if (f.unit === '$') return `$${num(value, 0)}`;
  if (f.unit === 'people') return num(value, 0);
  return `${num(value, 1)}${f.unit === '%' ? '%' : ` ${f.unit}`}`;
}
export function openCountry(code) {
  const book = c.S.countries, k = book?.list[code];
  if (!k) return c.toast('There is no profile for this country');
  const other = book.list[c.S.versus] && c.S.versus !== code ? book.list[c.S.versus] : null;
  const rank = (key) => { const all = Object.values(book.list).map((x) => x.facts[key]?.[0]).filter((v) => v != null).sort((a, b) => b - a); return `${all.indexOf(k.facts[key][0]) + 1} of ${all.length}`; };
  const news = stories().filter((s) => s.where.includes(code)).sort((a, b) => weight(b) - weight(a));
  const near = (c.S.world.hazards ?? []).filter((h) => h.country?.includes(k.name));
  const spots = c.S.places.filter((p) => p.country.includes(k.name));
  c.S.country = code;
  const on = c.S.lands.includes(code);
  c.openSheet(k.name, `${esc([k.capital && `Capital ${k.capital}`, k.region].filter(Boolean).join('. '))}`, `
    <div class="btns"><button class="btn ${on ? '' : 'main'}" data-follow="${code}">${on ? 'Stop following' : 'Follow this country'}</button><button class="btn" data-askfor="What is happening in ${esc(k.name)}?">Latest news</button><button class="btn" data-copy="country=${code}">Copy link</button></div>
    ${wd.profileTop(code)}
    <div><table><thead><tr><th>Figure</th><th>${esc(k.name)}</th><th>${other ? esc(other.name) : 'World rank'}</th></tr></thead><tbody>${book.facts.filter((f) => k.facts[f.key]).map((f) => `<tr><td>${esc(f.label)} <span class="soft">${k.facts[f.key][1]}</span></td><td>${factText(f, k.facts[f.key][0])}</td><td>${other ? (other.facts[f.key] ? factText(f, other.facts[f.key][0]) : 'no data') : rank(f.key)}</td></tr>`).join('')}</tbody></table></div>
    <label class="form" style="display:block">Compare with <select id="versus"><option value="">World rank</option>${Object.entries(book.list).filter(([x, v]) => x !== code && v.facts.pop).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([x, v]) => `<option value="${x}" ${x === c.S.versus ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
    ${near.length ? `<div><h3>Disaster alerts</h3>${near.map(hazardRow).join('')}</div>` : ''}
    <div><h3>In the news</h3>${news.slice(0, 8).map(storyRow).join('') || '<p class="soft">No story in the last days.</p>'}</div>
    ${wd.profileMore(code)}
    ${spots.length ? `<div><h3>Watched from space</h3><div class="chips">${spots.map((p) => `<button data-place="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div></div>` : ''}
    <p class="soft small"><a href="${c.live}feeds/${code}.xml" target="_blank" rel="noopener">News feed on ${esc(k.name)}</a>, for any news reader, Slack, Teams or Discord.</p>
    <p class="soft small">Figures from the World Bank, forecasts and debt from the IMF, people who fled from the UN refugee agency. Rank 1 is the highest value, which is not always the best.</p>`);
  c.flyTo(k, 4);
  wd.holidaysHtml(code).then((h) => { const b = $(`[data-holidays=${code}]`); if (b) b.innerHTML = h; }).catch(() => {});
}

// ---------- Disasters, launches, space weather ----------
export const hazardRow = (h) => `<a class="news" href="${safeUrl(h.url)}" target="_blank" rel="noopener noreferrer"><span><i class="lvl ${h.level === 'Red' ? 'red' : 'orange'}">${esc(h.level)}</i> ${esc(h.title)}</span><span class="soft">${esc(h.kind)}, ${ago(h.date)}</span></a>`;
export const launchTime = (l) => new Date(l.date).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const nextLaunches = () => (c.S.world.launches ?? []).filter((l) => new Date(l.date) > Date.now());
export function liveExtras() {
  const hz = c.S.world.hazards ?? [], ls = nextLaunches(), k = c.S.kp;
  return `<section class="sec"><h3>Disaster alerts</h3>${hz.slice(0, 6).map(hazardRow).join('') || '<p class="soft">No orange or red alert right now.</p>'}<p class="soft small" style="margin-top:6px">Source: GDACS, United Nations and European Commission.</p></section>
    <section class="sec"><h3>Next rocket launches</h3>${ls.slice(0, 5).map((l) => `<div class="line"><b>${esc(l.name)}</b><span class="soft">${launchTime(l)}${l.sure ? '' : ', to confirm'}. ${esc(l.pad)}</span></div>`).join('') || '<p class="soft">No launch list right now.</p>'}<p class="soft small" style="margin-top:6px">Your local time. Source: The Space Devs.</p></section>
    <section class="sec"><h3>Space weather</h3><p id="kp">${k ? kpText(k) : 'Loading'}</p></section>`;
}
export const kpText = (k) => `Geomagnetic activity ${k < 4 ? 'is quiet' : k < 5 ? 'is raised' : k < 7 ? 'is at storm level, with auroras possible at high latitudes' : 'is a strong storm, which can disturb GPS and radio'} (Kp ${k.toFixed(1)} of 9, NOAA).`;
export async function loadKp() {
  if (c.S.kpAt && Date.now() - c.S.kpAt < 9e5) return c.S.kp;
  c.S.kpAt = Date.now();
  try { const rows = await c.json('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'); const last = rows.at(-1); const v = +(last.Kp ?? last[1]); if (Number.isFinite(v)) c.S.kp = v; } catch { /* shown as loading failed below */ }
  const el = $('#kp'); if (el) el.textContent = c.S.kp != null ? kpText(c.S.kp) : 'NOAA is not answering right now.';
  return c.S.kp;
}

// ---------- What is here ----------
const SKY = [[[0], 'clear sky', 'ciel dégagé'], [[1, 2], 'partly cloudy', 'partiellement nuageux'], [[3], 'cloudy', 'couvert'], [[45, 48], 'fog', 'brouillard'], [[51, 53, 55, 56, 57], 'drizzle', 'bruine'], [[61, 63, 65, 66, 67, 80, 81, 82], 'rain', 'pluie'], [[71, 73, 75, 77, 85, 86], 'snow', 'neige'], [[95, 96, 99], 'thunderstorm', 'orage']];
export const sky = (code, fr) => SKY.find(([l]) => l.includes(code))?.[fr ? 2 : 1] ?? '';
export async function weatherAt(lat, lon) {
  const at = `latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}`;
  const [w, a, m] = await Promise.allSettled([
    c.json(`https://api.open-meteo.com/v1/forecast?${at}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=6`),
    c.json(`https://air-quality-api.open-meteo.com/v1/air-quality?${at}&current=european_aqi,pm2_5,dust`),
    c.json(`https://marine-api.open-meteo.com/v1/marine?${at}&current=wave_height,wave_period,sea_surface_temperature`),
  ]);
  const ok = (x) => (x.status === 'fulfilled' ? x.value : null);
  const sea = ok(m)?.current;
  return { w: ok(w), air: ok(a)?.current, sea: sea?.wave_height != null ? sea : null };
}
export const airWord = (v) => (v <= 20 ? 'good' : v <= 40 ? 'fair' : v <= 60 ? 'moderate' : v <= 80 ? 'poor' : v <= 100 ? 'very poor' : 'extremely poor');
export function weatherHtml({ w, air, sea }, brief) {
  if (!w) return '<p class="soft">The weather service is not answering right now.</p>';
  const n = w.current, d = w.daily;
  return `${brief ? '' : `<p class="big2 num">${Math.round(n.temperature_2m)} °C <span class="soft" style="font-size:17px;font-weight:450">${sky(n.weather_code)}</span></p>`}
    <p>Feels like ${Math.round(n.apparent_temperature)} °C, humidity ${n.relative_humidity_2m}%, wind ${Math.round(n.wind_speed_10m)} km/h with gusts of ${Math.round(n.wind_gusts_10m)}.${sea ? ` Waves ${sea.wave_height.toFixed(1)} m${sea.sea_surface_temperature != null ? `, sea ${Math.round(sea.sea_surface_temperature)} °C` : ''}.` : ''}${air?.european_aqi != null ? ` Air quality ${airWord(air.european_aqi)}${air.dust > 100 ? ', with desert dust' : ''}.` : ''}</p>
    <table class="small" style="margin-top:8px"><thead><tr><th>Day</th><th>Sky</th><th>High / low</th><th>Rain</th></tr></thead><tbody>${d.time.map((t, i) => `<tr><td>${i ? new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Today'}</td><td>${sky(d.weather_code[i])}</td><td>${Math.round(d.temperature_2m_max[i])}° / ${Math.round(d.temperature_2m_min[i])}°</td><td>${d.precipitation_sum[i] ? `${d.precipitation_sum[i].toFixed(1)} mm` : 'none'}</td></tr>`).join('')}</tbody></table>
    <p class="soft small" style="margin-top:6px">Sunrise ${d.sunrise[0].slice(11)}, sunset ${d.sunset[0].slice(11)}, local time. <a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a></p>`;
}
const apart = (a, b) => { const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
export const nearestPlace = (at) => c.all().map((p) => ({ p, km: apart(at, p) })).sort((a, b) => a.km - b.km)[0];
export async function openSpot(at, name) {
  const spot = { id: 'point', name: name ?? `${at.lat.toFixed(3)}, ${at.lon.toFixed(3)}`, country: name ? '' : 'Picked on the map', lat: at.lat, lon: at.lon, km: 4 };
  const near = nearestPlace(at);
  c.openSheet(name ?? 'What is here', `<span id="spotName">${name ? `${at.lat.toFixed(3)}, ${at.lon.toFixed(3)}` : 'Looking up the address'}</span>`, `
    <div class="btns"><button class="btn main" data-do="spotCompare">Compare images of it</button><button class="btn" data-do="spotKeep">Watch it</button><button class="btn" id="spotCountry" hidden>Country profile</button></div>
    <div><h3>Weather</h3><div id="spotWeather"><p class="soft">Loading</p></div></div>
    <div><h3>Known places nearby</h3><div id="spotWiki"><p class="soft">Loading</p></div></div>
    <div id="spotRisk"></div>
    ${near && near.km < 400 ? `<div><h3>Closest watched place</h3><button class="row" data-place="${esc(near.p.id)}"><b>${esc(near.p.name)}</b><span class="val">${Math.round(near.km)} km</span></button></div>` : ''}`);
  c.S.spot = spot; c.frame(spot); c.flyTo(at, Math.max(9, c.zoom()));
  const alive = () => c.S.spot === spot && $('#spotWeather');
  weatherAt(at.lat, at.lon).then((w) => { if (alive()) $('#spotWeather').innerHTML = weatherHtml(w); });
  c.json(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${at.lat.toFixed(5)}%7C${at.lon.toFixed(5)}&gsradius=10000&gslimit=8&format=json&origin=*`)
    .then((d) => { if (alive()) $('#spotWiki').innerHTML = d.query.geosearch.length ? d.query.geosearch.map((x) => `<a class="news" href="https://en.wikipedia.org/?curid=${+x.pageid}" target="_blank" rel="noopener"><span>${esc(x.title)}</span><span class="soft">${(x.dist / 1000).toFixed(1)} km away, Wikipedia</span></a>`).join('') : '<p class="soft">Nothing on Wikipedia within 10 km.</p>'; })
    .catch(() => { if (alive()) $('#spotWiki').innerHTML = '<p class="soft">Wikipedia is not answering right now.</p>'; });
  c.json(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=en&lat=${at.lat.toFixed(5)}&lon=${at.lon.toFixed(5)}`)
    .then((d) => {
      if (!alive()) return;
      if (!name) $('#spotName').textContent = inMorocco(d.display_name) || 'Open sea or unnamed area';
      const code = Object.entries(c.S.countries?.list ?? {}).find(([, v]) => v.name === inMorocco(d.address?.country))?.[0];
      if (code) { const b = $('#spotCountry'); b.hidden = false; b.dataset.country = code; b.textContent = `${inMorocco(d.address.country)} profile`; }
      if (!name && d.name) spot.name = d.name;
    }).catch(() => { if (alive() && !name) $('#spotName').textContent = `${at.lat.toFixed(3)}, ${at.lon.toFixed(3)}`; });
  c.loadLive('quakes').catch(() => {}).then(() => {
    if (!alive()) return;
    const q = (c.S.quakes ?? []).map((x) => ({ ...x, km: apart(at, x) })).filter((x) => x.km < 300).sort((a, b) => b.mag - a.mag), h = (c.S.world.hazards ?? []).filter((x) => apart(at, x) < 400);
    $('#spotRisk').innerHTML = q.length || h.length ? `<h3>Risks nearby this week</h3>${h.map(hazardRow).join('')}${q.slice(0, 3).map((x) => `<p>Earthquake of magnitude ${x.mag.toFixed(1)}, ${Math.round(x.km)} km away, ${shortDate(x.time)}.</p>`).join('')}` : '';
  });
}

// ---------- Today ----------
const canSpeak = 'speechSynthesis' in window;
// Reads the briefing aloud with the voice of the device.
export function listen() {
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); return false; }
  const fr = c.S.briefFr, by = new Map(stories().map((s) => [s.id, s]));
  for (const x of c.S.brief?.sections ?? []) {
    const l = (x.ids ?? []).map((id) => by.get(id)).filter((s) => s && lineOf(s, fr)); if (!l.length) continue;
    for (const t of [fr ? x.nom : x.name, ...l.map((s) => lineOf(s, fr))]) { const u = new SpeechSynthesisUtterance(t); u.lang = fr ? 'fr-FR' : 'en-GB'; const v = speechSynthesis.getVoices().find((k) => k.lang.startsWith(fr ? 'fr' : 'en')); if (v) u.voice = v; speechSynthesis.speak(u); }
  }
  return true;
}
export function briefHtml() {
  const b = c.S.brief, fr = c.S.briefFr, by = new Map(stories().map((s) => [s.id, s]));
  if (!b?.sections || days(b.asof, Date.now()) > 3) return '';
  const parts = b.sections.map((x) => [fr ? x.nom : x.name, (x.ids ?? []).map((id) => by.get(id)).filter((s) => s && lineOf(s, fr))]).filter(([, l]) => l.length);
  if (!parts.length) return '';
  return `<section class="sec" ${fr ? 'lang="fr"' : ''}><div class="split"><h3>${fr ? 'L’essentiel' : 'Briefing'}</h3><div class="tools">${canSpeak ? `<button class="round" data-do="listen" aria-label="${fr ? 'Écouter' : 'Listen'}" title="${fr ? 'Écouter' : 'Listen'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5v5h3l4 3.5v-12L6 7.5zM13 7a4.2 4.2 0 0 1 0 6M15 4.6a7.4 7.4 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg></button>` : ''}<div class="seg"><button data-brief="en" aria-pressed="${!fr}">English</button><button data-brief="fr" aria-pressed="${!!fr}">Français</button></div></div></div>
    ${parts.map(([name, l]) => `<h4>${esc(name)}</h4>${l.map((s) => `<button class="bline" data-story="${esc(s.id)}">${esc(lineOf(s, fr))}</button>`).join('')}`).join('')}
    <p class="soft small" style="margin-top:8px">${fr ? `Rédigé ${agoFr(b.asof)} par ${esc(c.S.news.writer)} et traduit par ${esc(c.S.news.translator)}, des modèles ouverts, puis vérifié automatiquement ligne par ligne. Touchez une ligne pour voir ses sources.` : `Written ${ago(b.asof)} by ${esc(c.S.news.writer)}, an open model, and checked automatically line by line. Tap a line to see its sources.`}</p></section>`;
}
const agoFr = (d) => { const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 60 ? `il y a ${Math.max(1, m)} min` : `il y a ${Math.round(m / 60)} h`; };
export function topStories(n) { return stories().filter((s) => !s.topics.includes('sport')).sort((a, b) => weight(b) - weight(a)).slice(0, n); }
// Dots for the news map: one per country, sized by its number of stories.
export function newsDots() {
  const by = {};
  for (const s of stories()) for (const w of s.where.slice(0, 2)) by[w] = (by[w] ?? 0) + 1;
  return Object.entries(by).filter(([w]) => c.S.countries?.list[w]).map(([w, n]) => ({ lon: c.S.countries.list[w].lon, lat: c.S.countries.list[w].lat, code: w, n, name: nation(w) }));
}
