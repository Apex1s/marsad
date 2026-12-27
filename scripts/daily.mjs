// Refreshes the data. Usage: node scripts/daily.mjs [output folder]
// MODE=quick skips the satellite readings and pictures.
// STAGE=collect gathers, STAGE=write only writes the story lines with open models, which needs Docker. Without STAGE it gathers only.
import fs from 'node:fs/promises';
import path from 'node:path';
import { updateHistory, judge, METHODS } from '../core/measure.js';
import { isoDay } from '../core/geo.js';
import { readNews } from './news.mjs';
import { writeLines, briefing } from './write.mjs';
import { publish } from './publish.mjs';
import * as world from './world.mjs';
import * as watch from './watch.mjs';
import * as more from './more.mjs';
import { weight } from '../core/stories.js';
import { countNews, countrySigns, laneSigns } from '../core/signals.js';
import { makePictures } from './pics.mjs';
import { format } from '../core/measure.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'data'));
const only = process.env.ONLY?.split(',');
const today = isoDay(Date.now());
const readJson = async (f, fallback) => {
  try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
};
const save = async (name, data) => {
  const f = path.join(out, name);
  await fs.writeFile(`${f}.tmp`, JSON.stringify(data));
  await fs.rename(`${f}.tmp`, f);
};

// Raise this when the measuring rules change, so old and new readings are never mixed.
const RULES = 4;
async function readings(trackers, old) {
  const next = {};
  const queue = trackers.filter((t) => !only || only.includes(t.id));
  let failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let t; (t = queue.shift());) {
      const was = old.trackers?.[t.id];
      // Changing what a tracker measures or where starts a fresh history.
      const key = [RULES, t.method, t.lat, t.lon, t.km].join();
      const kept = was?.key === key ? was.history : [];
      try {
        const r = await updateHistory(t, kept, { today });
        next[t.id] = { key, history: r.history, every: r.every, checked: r.checked, status: judge(t.method, r.history).state };
        console.log(`${t.id}: +${r.added}, ${r.history.length} readings`);
      } catch (e) {
        failed++;
        next[t.id] = { key, history: kept, every: was?.every ?? null, checked: was?.checked ?? null, status: judge(t.method, kept).state, error: 'Could not be refreshed today' };
        console.log(`${t.id}: failed, ${e.message}`);
      }
    }
  }));
  if (failed > trackers.length / 2) throw new Error(`${failed} of ${trackers.length} places failed: keeping yesterday's data`);
  return next;
}

function events(trackers, state, old) {
  // An alert stays only while its reading still stands and would still be called unusual today.
  const stands = (e) => {
    const h = state[e.id]?.history ?? [], at = h.findIndex((x) => x.date === e.date && x.value === e.value);
    return at >= 0 && judge(trackers.find((t) => t.id === e.id).method, h.slice(0, at + 1)).state === e.dir;
  };
  const list = (old.events ?? []).filter((e) => (Date.now() - new Date(e.date)) / 864e5 < 45 && stands(e));
  for (const t of trackers) {
    const j = judge(t.method, state[t.id]?.history);
    if (j.state !== 'up' && j.state !== 'down') continue;
    if (list.some((e) => e.id === t.id && e.date === j.now.date)) continue;
    if ((Date.now() - new Date(j.now.date)) / 864e5 > 45) continue;
    list.push({ id: t.id, date: j.now.date, dir: j.state, value: j.now.value, typical: +j.typical.toFixed(METHODS[t.method].digits), items: j.now.items, found: today });
  }
  return list.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 80);
}

await fs.mkdir(out, { recursive: true });
const trackers = JSON.parse(await fs.readFile(path.join(root, 'data/trackers.json'), 'utf8'));
const quick = process.env.MODE === 'quick';
const now = () => new Date().toISOString();

const textFile = process.env.TEXTS;
if (process.env.STAGE === 'write') {
  const news = await readJson(path.join(out, 'news.json'), null), kept = await readJson(textFile, []);
  try { await writeLines(news, new Map(kept), null, quick ? 14 : 45, quick ? 9 : 24); } catch (e) { console.log(`lines: ${e.message}`); }
  await save('news.json', news);
  const b = briefing(news);
  if (b.sections.length) await save('brief.json', b);
  process.exit(0);
}

// 1. Satellite readings: only on the full run.
let state = await readJson(path.join(out, 'state.json'), {});
if (!quick || !state.trackers) {
  const fresh = await readings(trackers, state);
  state = { asof: now(), trackers: fresh, events: events(trackers, fresh, state) };
  try { state.pics = await makePictures(trackers, state, path.join(out, 'pics')); } catch (e) { console.log(`pictures: ${e.message}`); }
  await save('state.json', state);
}

// 2. News: every run. Sentences already written stay with their story.
const oldNews = await readJson(path.join(out, 'news.json'), null);
let news = oldNews, texts = new Map();
try {
  ({ file: news, texts } = await readNews(oldNews, trackers));
  await writeLines(news, texts, oldNews, 0);
  await save('news.json', news);
  if (textFile) await fs.writeFile(textFile, JSON.stringify([...texts]));
  const b = briefing(news);
  if (b.sections.length) await save('brief.json', b);
} catch (e) { console.log(`news: kept old copy, ${e.message}`); }

// 3. Everything else. A source that fails keeps its last good values and their date.
const keeper = (box) => async (name, hours, job) => {
  if ((Date.now() - new Date(box.asof?.[name] ?? 0)) / 36e5 < hours) return;
  try { box[name] = await job(box[name]); box.asof = { ...box.asof, [name]: now() }; console.log(`${name}: ok`); } catch (e) { console.log(`${name}: kept old copy, ${e.message}`); }
};
const data = await readJson(path.join(out, 'world.json'), {});
const guard = keeper(data);
if (data.v !== 2) { data.v = 2; if (data.asof) delete data.asof.markets; }
await guard('hazards', 0, world.hazards);
await guard('launches', 2.5, world.launches);
await guard('fx', 5, world.currencies);
await guard('markets', 5, world.markets);
await guard('fertilizer', 5, world.fertilizer);
await guard('transits', 11, world.transits);
await guard('orbits', 11, world.orbits);
await save('world.json', data);

const countryFile = path.join(out, 'countries.json');
const known = await readJson(countryFile, null);
if (!known || known.v !== 2 || (Date.now() - new Date(known.asof)) / 864e5 > 6) {
  try { await save('countries.json', { v: 2, asof: now(), facts: world.FACTS.map(([key, , label, unit]) => ({ key, label, unit })), list: await world.countries() }); console.log('countries: ok'); } catch (e) { console.log(`countries: kept old copy, ${e.message}`); }
}

// 4. Geopolitics, law, economy and trade.
const seen = await readJson(path.join(out, 'watch.json'), {}), past = await readJson(path.join(out, 'pulse.json'), {});
const book = watch.codeBook(await readJson(countryFile, null)), look = keeper(seen);
await look('advice', 5, (old) => watch.advice(old, book));
await look('outages', 0.4, (old) => watch.outages(old, book));
await look('outbreaks', 5, watch.outbreaks);
await look('crowd', 2.5, watch.crowd);
await look('diary', 0.9, watch.diary);
await look('rules', 2.5, watch.rules);
await look('rates', 11, (old) => watch.rates(old, book));
await look('ahead', 11, (old) => watch.ahead(old, book, seen.rules ?? []));
await look('skies', 11, more.skies);
await look('volcanoes', 11, more.volcanoes);
await look('cables', 0.9, more.cables);
await look('food', 70, (old) => more.food(old, book));
await look('curve', 5, more.curve);
await guard('risk', 11, watch.risk);
// Larger lists live in their own files and are read only when someone opens them.
const own = async (name, hours, job) => {
  const f = path.join(out, `${name}.json`), old = await readJson(f, null);
  if (old && (Date.now() - new Date(old.asof)) / 36e5 < hours) return;
  try { await save(`${name}.json`, { asof: now(), ...(await job(old)) }); console.log(`${name}: ok`); } catch (e) { console.log(`${name}: kept old copy, ${e.message}`); }
};
await own('conflicts', 22, (old) => more.violence(old, book));
await own('sanctions', 22, more.sanctions);
await own('tenders', 5, async (old) => ({ list: await more.tenders(old?.list, book) }));
await own('heat', 2.5, async () => ({ list: await more.heat() }));
const tradeFile = path.join(out, 'trade.json'), trade = await readJson(tradeFile, null);
if (trade?.v !== 2 || Date.now() - new Date(trade.asof) > 30 * 864e5) try { await save('trade.json', await watch.trade()); console.log('trade: ok'); } catch (e) { console.log(`trade: ${e.message}`); }

// What is usual: news per country and exchange rates of the last days.
past.news ??= {}; past.fx ??= {};
const day = isoDay(Date.now());
const newsDays = Object.fromEntries(Object.entries(past.news).filter(([d]) => d !== day));
if (news) past.news[day] = countNews(news.stories);
if (data.fx) past.fx[data.fx.date] = data.fx.rates;
for (const box of [past.news, past.fx]) for (const d of Object.keys(box).sort().slice(0, -15)) delete box[d];
const money = {}, week = Object.keys(past.fx).sort().find((d) => { const n = (new Date(data.fx?.date) - new Date(d)) / 864e5; return n >= 4 && n <= 9; });
if (week) for (const [cur, r] of Object.entries(data.fx.rates)) { const code = cur === 'USD' ? null : book.two(cur.slice(0, 2)), was = past.fx[week][cur]; if (code && was) money[code] = { cur, pct: (was / r - 1) * 100, days: Math.round((new Date(data.fx.date) - new Date(week)) / 864e5) }; }
await save('pulse.json', past);

// 5. Signs that several independent sources show at once.
if (news) {
  const places = (state.events ?? []).filter((e) => Date.now() - new Date(e.date) < 14 * 864e5).map((e) => { const p = trackers.find((t) => t.id === e.id); return p && { id: p.id, name: p.name, country: p.country, cat: p.cat, method: p.method, text: `${METHODS[p.method].label.toLowerCase()} ${format(p.method, e.value)}, usually ${format(p.method, e.typical)}` }; }).filter(Boolean);
  const all = { ...seen, stories: news.stories, newsDays, hazards: data.hazards, transits: data.transits, markets: data.markets, money, places };
  const memory = await readJson(path.join(out, 'history.json'), null);
  seen.signs = { countries: countrySigns(all).slice(0, 40).map((c) => { const was = more.weekEarlier(memory, c.code); return was ? { ...c, was } : c; }), lanes: laneSigns(all) };
  await save('history.json', more.remember(memory, news, seen.signs, Date.now(), weight));
  console.log(`signs: ${seen.signs.countries.length} countries, ${seen.signs.lanes.length} passages`);
}
seen.asof = { ...seen.asof, all: now() };
await save('watch.json', seen);
if (data.risk) data.markets = [...(data.markets ?? []).filter((m) => m.id !== 'gpr'), data.risk];
await save('world.json', data);
await publish({ out, trackers, state, data, watch: seen, news });
console.log('Done');
