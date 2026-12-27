#!/usr/bin/env node
// Lets an assistant or an editor that speaks MCP use Marsad: node mcp.mjs. It reads the public files of the site. No key, nothing to install.
import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { searchStories, weight } from './core/stories.js';
import { findCountries, countryName } from './core/names.js';
import { readSea, findRoute, nautical, sailing, PASSAGES, CLOSABLE } from './core/route.js';
import { readLists, searchNames } from './core/lists.js';
import { told, SIDES } from './core/angles.js';

const SITE = process.env.MARSAD ?? 'https://apex1s.github.io/marsad/data/', kept = new Map();
async function data(name) {
  const k = kept.get(name); if (k && Date.now() - k.at < 6e5) return k.x;
  const r = await fetch(`${SITE}${name}.json`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`${name} answered ${r.status}`);
  const x = await r.json(); kept.set(name, { at: Date.now(), x }); return x;
}
const own = async (f) => JSON.parse(await readFile(new URL(`./web/vendor/${f}`, import.meta.url), 'utf8'));
const land = (s) => { const c = /^[A-Z]{3}$/.test(s ?? '') ? s : findCountries(s ?? '')[0]; if (!c) throw new Error(`I do not know the country “${s}”`); return c; };
const story = (s, sources) => ({ title: s.title, outlets: s.by.length, countries: s.nations, date: s.date, about: s.where.map((w) => countryName(w) ?? w), summary: s.line, told_by: told(s, sources).sides.map((x) => `${SIDES[x.side]}: ${x.sites.length}`), links: s.by.slice(0, 5).map((b) => `${b.site}: ${b.url}`) });
const text = (d) => ({ type: 'string', description: d }), some = (d) => ({ type: 'integer', description: d, minimum: 1, maximum: 40 });
let sea;
const TOOLS = {
  top_stories: ['The stories most outlets and countries carry now. Optional topic: geopolitics, trade, law, business, energy, metals, fertilizer, shipping, tech, climate, health, security.', { topic: text('Topic'), limit: some('How many') }, [], async ({ topic, limit = 10 }) => { const n = await data('news'); return n.stories.filter((s) => (topic ? s.topics.includes(topic) : !s.topics.includes('sport'))).sort((a, b) => weight(b) - weight(a)).slice(0, limit).map((s) => story(s, n.sources)); }],
  search_news: ['Searches recent headlines from about 200 outlets, in English or French.', { query: text('Words or a country'), limit: some('How many') }, ['query'], async ({ query, limit = 8 }) => { const n = await data('news'); return searchStories(n.stories, query, { limit }).map((s) => story(s, n.sources)); }],
  country: ['Signs, travel advice, airspace warning, food phase, key figures, interest rate, trade and armed violence for one country.', { country: text('Name or ISO code') }, ['country'], async ({ country }) => { const c = land(country), [w, k, t, v] = await Promise.all([data('watch'), data('countries'), data('trade').catch(() => null), data('conflicts').catch(() => null)]), f = k.list[c]; return { country: countryName(c) ?? f?.name, signs: w.signs?.countries.find((x) => x.code === c)?.signs.map((s) => s.text) ?? [], advice: w.advice?.[c], airspace: w.skies?.find((x) => x.where.includes(c)), food: w.food?.find((x) => x.code === c), rate: w.rates?.find((x) => x.code === c), figures: f && Object.fromEntries(k.facts.filter((x) => f.facts[x.key]).map((x) => [x.label, `${f.facts[x.key][0]} ${x.unit} (${f.facts[x.key][1]})`])), trade: t?.list[c] && { year: t.year, ...t.list[c] }, deaths_by_month: v && Object.fromEntries(Object.entries(v.sums).map(([m, s]) => [m, s[c]?.[1] ?? 0])) }; }],
  signs: ['Countries and sea passages where several independent sources show something at once. It counts, it does not predict.', {}, [], async () => { const w = await data('watch'); return { countries: w.signs.countries.slice(0, 15).map((x) => ({ country: countryName(x.code) ?? x.code, signs: x.signs.map((s) => s.text) })), passages: w.signs.lanes }; }],
  sea_route: ['Distance and sailing time between two ports, with passages closed if asked.', { from: text('Port, for example Jorf Lasfar'), to: text('Port'), closed: { type: 'array', items: { type: 'string', enum: CLOSABLE }, description: 'Passages to close' }, knots: { type: 'number', description: 'Speed, 12.5 if left out' } }, ['from', 'to'], async ({ from, to, closed = [], knots = 12.5 }) => {
    sea ??= { net: readSea(await own('sea.json')), ports: await own('ports.json') };
    const find = (n) => { const [q, , ] = n.toLowerCase().split(','), l = sea.ports.filter((p) => p[0].toLowerCase() === q.trim()).concat(sea.ports.filter((p) => p[0].toLowerCase().startsWith(q.trim()))), c = findCountries(n.split(',')[1] ?? '')[0]; const p = l.find((x) => !c || x[1] === c); if (!p) throw new Error(`No port called “${n}”`); return p; };
    const a = find(from), b = find(to), r = findRoute(sea.net, a.slice(2, 4), b.slice(2, 4), closed), o = findRoute(sea.net, a.slice(2, 4), b.slice(2, 4)); if (!r) return { from: a[0], to: b[0], result: 'No way by sea with these passages closed' };
    return { from: `${a[0]}, ${countryName(a[1]) ?? a[1]}`, to: `${b[0]}, ${countryName(b[1]) ?? b[1]}`, nautical_miles: Math.round(nautical(r.km)), days: +sailing(r.km, knots).toFixed(1), knots, extra_days: +(sailing(r.km, knots) - sailing(o.km, knots)).toFixed(1), passages: r.via.map((p) => PASSAGES[p]), note: 'Sailing time only. Not for navigation.' };
  }],
  sanctions_check: ['Looks a company, person, ship or IMO number up in the US, EU, UK and UN lists. A first look, not legal advice.', { name: text('Name') }, ['name'], async ({ name }) => { const d = await data('sanctions'); return { entries: searchNames(readLists(d), name, 15).map((x) => ({ match: x.score >= 0.97 ? 'same name' : 'close name', list: x.list, name: x.name, reason: x.why, country: x.where, born: x.born, matched_as: x.by })), read_on: d.dates, official_lists: d.links, note: 'People can share a name. The official lists decide.' }; }],
  tenders: ['Open tenders of the World Bank, the EU and UNDP.', { country: text('Name or ISO code'), query: text('Words in the title') }, [], async ({ country, query }) => { const c = country ? land(country) : null, d = await data('tenders'), today = new Date().toISOString().slice(0, 10), w = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean); return d.list.filter((t) => t.ends >= today && (!c || t.code === c) && w.every((x) => `${t.title} ${t.about}`.toLowerCase().includes(x))).slice(0, 25); }],
  prices: ['Latest energy, metal, food and money prices with their change.', {}, [], async () => { const w = await data('world'); return (w.markets ?? []).map((m) => ({ name: m.name, unit: m.unit, value: m.rows.at(-1)[1], date: m.rows.at(-1)[0], a_month_before: m.rows.at(m.freq === 'd' ? -22 : -2)?.[1] })); }],
};
const send = (id, body) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, ...body })}\n`);
createInterface({ input: process.stdin }).on('line', async (l) => {
  let m; try { m = JSON.parse(l); } catch { return; }
  if (m.id === undefined) return;
  if (m.method === 'initialize') return send(m.id, { result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'marsad', version: '1.0.0' } } });
  if (m.method === 'ping') return send(m.id, { result: {} });
  if (m.method === 'tools/list') return send(m.id, { result: { tools: Object.entries(TOOLS).map(([name, [description, properties, required]]) => ({ name, description, inputSchema: { type: 'object', properties, required } })) } });
  if (m.method === 'tools/call') { const t = TOOLS[m.params?.name]; if (!t) return send(m.id, { error: { code: -32602, message: 'Unknown tool' } }); try { return send(m.id, { result: { content: [{ type: 'text', text: JSON.stringify(await t[3](m.params.arguments ?? {}), null, 1) }] } }); } catch (e) { return send(m.id, { result: { isError: true, content: [{ type: 'text', text: e.message }] } }); } }
  send(m.id, { error: { code: -32601, message: 'Unknown method' } });
});
