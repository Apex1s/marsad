// Refreshes the data. Usage: node scripts/daily.mjs [output folder]
// MODE=quick skips the satellite readings. WRITE=1 also writes story lines with open models, which needs Docker.
import fs from 'node:fs/promises';
import path from 'node:path';
import { updateHistory, judge, METHODS } from '../core/measure.js';
import { isoDay } from '../core/geo.js';
import { readNews } from './news.mjs';
import { writeLines, briefing } from './write.mjs';
import { publish } from './publish.mjs';
import * as world from './world.mjs';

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

// 1. Satellite readings: only on the full run.
let state = await readJson(path.join(out, 'state.json'), {});
if (!quick || !state.trackers) {
  const fresh = await readings(trackers, state);
  state = { asof: now(), trackers: fresh, events: events(trackers, fresh, state) };
  await save('state.json', state);
}

// 2. News: every run.
const oldNews = await readJson(path.join(out, 'news.json'), null);
let news = oldNews, texts = new Map();
try { ({ file: news, texts } = await readNews(oldNews, trackers)); await save('news.json', news); } catch (e) { console.log(`news: kept old copy, ${e.message}`); }

// 3. Everything else. A source that fails keeps its last good values and their date.
const data = await readJson(path.join(out, 'world.json'), {});
const age = (name) => (Date.now() - new Date(data.asof?.[name] ?? 0)) / 36e5;
const guard = async (name, hours, job) => {
  if (age(name) < hours) return;
  try { data[name] = await job(data[name]); data.asof = { ...data.asof, [name]: now() }; console.log(`${name}: ok`); } catch (e) { console.log(`${name}: kept old copy, ${e.message}`); }
};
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
if (!known || (Date.now() - new Date(known.asof)) / 864e5 > 6) {
  try { await save('countries.json', { asof: now(), facts: world.FACTS.map(([key, , label, unit]) => ({ key, label, unit })), list: await world.countries() }); console.log('countries: ok'); } catch (e) { console.log(`countries: kept old copy, ${e.message}`); }
}

// 4. The written lines and the briefing. Lines already written are carried over even when the models are off.
if (news && news !== oldNews) {
  try { await writeLines(news, texts, oldNews, process.env.WRITE === '1' ? (quick ? 14 : 45) : 0, quick ? 9 : 24); } catch (e) { console.log(`lines: ${e.message}`); }
  await save('news.json', news);
  const b = briefing(news);
  if (b.sections.length) await save('brief.json', b);
}
await publish({ out, trackers, state, data });
console.log('Done');
