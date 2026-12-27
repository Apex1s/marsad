// Looks at each country and each sea passage through independent sources, and counts how many of them show something at once.
// Signs are counted, never weighed or guessed. Same code in the job and the tests.
import { fold, weight } from './stories.js';
import { findCountries, countryName } from './names.js';

const FIGHT = /\b(?<!cyber[- ]?|heart |shark |panic |ransomware )attack(?:s|ed)?\b|\b(air ?strikes?|strikes? (?:on|in|near|against|kill|leave|hit|target|destroy)\w*|missiles?|drone strikes?|shelling|shelled|bomb(?:s|ed|er|ing|ings|ardment)?|gunmen|clashes|offensive|invasion|invaded|ceasefire|(?<!trade )truce|troops|militants?|insurgents?|rebels?|fighters|hostages?|coup|blockade|warship|military (?:action|operation|intervention)s?|attaques?|attentats?|frappes?|affrontements?|treve|cessez-le-feu|guerre)\b|\b(?<!trade |price |culture |tariff |cold |star )war\b(?! room| gaming| games?)/;
export const isFight = (s) => FIGHT.test(fold(`${s.title} ${s.by.map((b) => b.title).join(' ')}`));
const HOUR = 36e5, DAY = 864e5;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
export const KINDS = { fight: 'Fighting', news: 'News', disaster: 'Disaster', advice: 'Travel warning', sky: 'Airspace warning', food: 'Food crisis', web: 'Internet', health: 'Outbreak', money: 'Currency', rate: 'Interest rate', law: 'New law', vote: 'Election', space: 'Satellite', ships: 'Ships', price: 'Price' };

// How often each country is in the news today, kept from day to day to know what is usual for it.
export function countNews(stories, now = Date.now()) {
  const out = {};
  for (const s of stories) if (now - new Date(s.date) < DAY && !s.topics.includes('sport')) for (const w of s.where.slice(0, 2)) out[w] = (out[w] ?? 0) + 1;
  return out;
}

// d: stories, news history, hazards, advice, airspace, food phases, outages, outbreaks, fx moves, rates, rules, ahead, events with their places.
export function countrySigns(d, now = Date.now()) {
  const signs = {}, add = (code, kind, text, more = {}) => { if (countryName(code) && !(signs[code] ??= []).some((x) => x.kind === kind)) signs[code].push({ kind, text, ...more }); };
  const fresh = d.stories.filter((s) => now - new Date(s.date) < 48 * HOUR && !s.topics.includes('sport'));
  const fights = {};
  for (const s of fresh) if (isFight(s)) for (const w of s.where.slice(0, 2)) (fights[w] ??= []).push(s);
  const log = {};
  for (const e of d.diary ?? []) if (/armed conflict/i.test(e.cat)) for (const w of e.where) log[w] = (log[w] ?? 0) + 1;
  for (const w of new Set([...Object.keys(fights), ...Object.keys(log)])) {
    const l = fights[w] ?? [], outlets = new Set(l.flatMap((s) => s.by.map((b) => b.site))).size, noted = log[w] >= 3 ? `, and ${log[w]} entries in the diary of armed conflicts` : '';
    if (l.length >= 3 && outlets >= 4) add(w, 'fight', `${many(l.length, 'story', 'stories')} about war, attacks or truces in 48 hours, from ${outlets} outlets${noted}`, { stories: l.sort((a, b) => weight(b, now) - weight(a, now)).slice(0, 3).map((s) => s.id) });
    else if (noted) add(w, 'fight', `${log[w]} entries in the diary of armed conflicts since ${d.diary.at(-1).date}`, { diary: 1 });
  }
  const today = countNews(d.stories, now), days = Object.values(d.newsDays ?? {});
  if (days.length >= 5) for (const [w, n] of Object.entries(today)) {
    const usual = median(days.map((x) => x[w] ?? 0));
    if (n >= 6 && n >= 2 * Math.max(usual, 1.5)) add(w, 'news', `${n} stories in a day, usually about ${usual}`);
  }
  // A drought that covers ten countries for a year says little about today.
  for (const h of d.hazards ?? []) if (h.kind !== 'Drought') for (const w of findCountries(h.country ?? '')) add(w, 'disaster', `${h.level} alert: ${h.title}`, { url: h.url });
  for (const [w, a] of Object.entries(d.advice ?? {})) {
    const recent = a.moved && now - new Date(a.moved.date) < 14 * DAY;
    if (recent) add(w, 'advice', `Travel warning ${a.moved.up ? 'raised' : 'lowered'} by ${a.moved.by} on ${a.moved.date}`, { url: a.url });
    else if (a.us === 4 && (a.ca === 3 || a.ca == null)) add(w, 'advice', a.ca === 3 ? 'The United States and Canada both say: do not travel' : 'The United States says: do not travel', { url: a.url });
  }
  for (const x of d.skies ?? []) for (const w of x.where) add(w, 'sky', `European aviation regulator warns airlines about its airspace, in force until ${x.until ?? 'further notice'}`, { url: x.url });
  for (const f of d.food ?? []) if (f.phase >= 4) add(f.code, 'food', `${f.phase >= 5 ? 'Famine' : 'Emergency'} level hunger in part of the country (FEWS NET, ${f.date})`, { url: 'https://fews.net' });
  for (const o of d.outages ?? []) add(o.code, 'web', `Internet disturbed on ${o.date}, seen by ${o.sources} measuring methods`, { url: o.url });
  for (const o of d.outbreaks ?? []) if (now - new Date(o.date) < 30 * DAY) for (const w of o.where) add(w, 'health', `WHO outbreak notice: ${o.title}`, { url: o.url });
  for (const [w, m] of Object.entries(d.money ?? {})) if (Math.abs(m.pct) >= 3) add(w, 'money', `${m.cur} ${m.pct < 0 ? 'lost' : 'gained'} ${Math.abs(m.pct).toFixed(1)}% against the dollar in ${m.days} days`);
  for (const r of d.rates ?? []) if (r.was != null && now - new Date(r.since) < 30 * DAY) add(r.code, 'rate', `Central bank ${r.rate > r.was ? 'raised' : 'cut'} its rate from ${r.was}% to ${r.rate}%`);
  const acts = {};
  for (const r of d.rules ?? []) if (now - new Date(r.date) < 14 * DAY && r.tags.some((t) => ['trade', 'sanctions', 'defence'].includes(t)) && !/\b(appoint\w*|alternate|members? of the .*committee)\b/i.test(r.title)) for (const w of r.where) if (w !== r.by) (acts[w] ??= []).push(r);
  for (const [w, l] of Object.entries(acts)) add(w, 'law', l.length === 1 ? `Named in a new trade, sanctions or defence text: ${l[0].title}` : `Named in ${l.length} new trade, sanctions or defence texts in two weeks`, { law: w });
  for (const e of d.ahead ?? []) { const left = (new Date(e.date) - now) / DAY; if (e.kind === 'vote' && left > -2 && left < 30) for (const w of e.where) add(w, 'vote', `${e.title}, ${e.date}`, { url: e.url }); }
  for (const e of d.places ?? []) if (e.cat !== 'shipping' && ['vessels', 'heat'].includes(e.method)) for (const w of findCountries(e.country)) add(w, 'space', `${e.name}: ${e.text}`, { place: e.id });
  return Object.entries(signs).map(([code, list]) => ({ code, signs: list, news: today[code] ?? 0 }))
    .filter((x) => x.signs.length > 1).sort((a, b) => b.signs.length - a.signs.length || b.news - a.news);
}

const VAGUE = /^(strait|canal|channel|cape|good|hope)$/;
// A passage: ships against their own past three months, stories that name it, and the price that depends on it.
export function laneSigns(d, now = Date.now()) {
  const mean = (l) => l.reduce((s, v) => s + v, 0) / l.length, out = [];
  for (const [name, rows] of Object.entries(d.transits ?? {})) {
    if (rows.length < 40) continue;
    const signs = [], a = mean(rows.slice(-7).map((r) => r[1])), b = mean(rows.slice(0, -7).map((r) => r[1])), pct = b ? (a / b - 1) * 100 : 0;
    if (b >= 5 && Math.abs(pct) >= 15) signs.push({ kind: 'ships', text: `${Math.round(a)} ships a day, ${Math.abs(Math.round(pct))}% ${pct < 0 ? 'fewer' : 'more'} than in the three months before (to ${rows.at(-1)[0]})` });
    const key = fold(name).split(/[^a-z]+/).filter((w) => w.length > 3 && !VAGUE.test(w))[0];
    const said = key ? d.stories.filter((s) => now - new Date(s.date) < 72 * HOUR && new RegExp(`\\b${key}\\b`).test(fold(`${s.title} ${s.by.map((x) => x.title).join(' ')}`)) && /\b(ship\w*|strait|canal|tankers?|navy|naval|vessels?|mines?|blockade|transit\w*|navires?|detroit|sea)\b/.test(fold(s.title))) : [];
    if (said.length >= 2) signs.push({ kind: isFight(said[0]) || said.some(isFight) ? 'fight' : 'news', text: `${said.length} stories in three days`, stories: said.sort((x, y) => weight(y, now) - weight(x, now)).slice(0, 3).map((s) => s.id) });
    const seen = key && (d.places ?? []).find((e) => e.cat === 'shipping' && fold(e.name).includes(key));
    if (seen) signs.push({ kind: 'space', text: `${seen.name}: ${seen.text}`, place: seen.id });
    const oil = /hormuz|mandeb|suez/i.test(name) && d.markets?.find((m) => m.id === 'brent');
    if (oil && said.length >= 2) { const p = (oil.rows.at(-1)[1] / oil.rows.at(-11)[1] - 1) * 100; if (Math.abs(p) >= 6) signs.push({ kind: 'price', text: `Brent oil ${p < 0 ? 'fell' : 'rose'} ${Math.abs(p).toFixed(1)}% in ten trading days`, market: 'brent' }); }
    if (signs.length > 1) out.push({ lane: name, signs });
  }
  return out.sort((x, y) => y.signs.length - x.signs.length);
}
