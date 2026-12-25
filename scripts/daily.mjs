// Daily job: refreshes every reading and feed. Usage: node scripts/daily.mjs [output folder]
import fs from 'node:fs/promises';
import path from 'node:path';
import { updateHistory, judge, METHODS } from '../core/measure.js';
import { get } from '../core/imagery.js';
import { isoDay } from '../core/geo.js';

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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function readings(trackers, old) {
  const next = {};
  const queue = trackers.filter((t) => !only || only.includes(t.id));
  let failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let t; (t = queue.shift());) {
      const was = old.trackers?.[t.id];
      // Changing what a tracker measures or where starts a fresh history.
      const key = [t.method, t.lat, t.lon, t.km].join();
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
  const list = (old.events ?? []).filter((e) => (Date.now() - new Date(e.date)) / 864e5 < 45);
  for (const t of trackers) {
    const j = judge(t.method, state[t.id]?.history);
    if (j.state !== 'up' && j.state !== 'down') continue;
    if (list.some((e) => e.id === t.id && e.date === j.now.date)) continue;
    if ((Date.now() - new Date(j.now.date)) / 864e5 > 45) continue;
    list.push({ id: t.id, date: j.now.date, dir: j.state, value: j.now.value, typical: +j.typical.toFixed(METHODS[t.method].digits), items: j.now.items, found: today });
  }
  return list.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 80);
}

const TOPICS = {
  shipping: '("Strait of Hormuz" OR "Suez Canal" OR "Bab el-Mandeb" OR "Panama Canal") shipping',
  ports: '("container port" OR "port congestion" OR "port terminal")',
  fertilizer: '(phosphate OR fertilizer OR potash) (export OR price OR plant)',
  metals: '("iron ore" OR "copper mine" OR aluminium) (output OR export OR mine)',
  energy: '("LNG terminal" OR "oil terminal" OR refinery OR "gas flaring")',
  battery: '(lithium OR nickel OR cobalt) (mine OR brine OR output)',
  datacentres: '("data center" OR "data centre") (campus OR construction) AI',
};
async function news(old) {
  const items = [];
  for (const [cat, q] of Object.entries(TOPICS)) {
    try {
      const u = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
      u.search = new URLSearchParams({ query: `${q} sourcelang:english`, mode: 'artlist', maxrecords: '25', format: 'json', timespan: '3d', sort: 'hybridrel' });
      const { articles = [] } = await (await get(u, { timeout: 60000 }, 2)).json();
      const seen = new Set();
      for (const a of articles) {
        const k = a.title?.toLowerCase().replace(/\W+/g, ' ').trim();
        if (!k || seen.has(k) || !/^https?:/.test(a.url)) continue;
        seen.add(k);
        items.push({ cat, title: a.title.slice(0, 200), url: a.url, site: a.domain, date: a.seendate?.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d).*/, '$1-$2-$3T$4:$5:00Z') });
      }
    } catch (e) {
      console.log(`news ${cat}: ${e.message}`);
      items.push(...(old ?? []).filter((n) => n.cat === cat));
    }
    await wait(6000); // the service asks for at most one request every five seconds
  }
  return items;
}
async function transits() {
  const from = isoDay(Date.now() - 100 * 864e5);
  const rows = [];
  for (let offset = 0; offset < 6000; ) {
    const u = new URL('https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query');
    u.search = new URLSearchParams({ where: `date>=date '${from}'`, outFields: 'date,portname,n_total,n_tanker', orderByFields: 'date,portid', resultOffset: offset, resultRecordCount: 1000, f: 'json' });
    const d = await (await get(u)).json();
    if (!d.features) throw new Error(d.error?.message ?? 'no transit data');
    rows.push(...d.features.map((f) => f.attributes));
    offset += d.features.length;
    if (!d.features.length || !d.exceededTransferLimit) break;
  }
  const by = {};
  for (const r of rows) (by[r.portname] ??= []).push([typeof r.date === 'number' ? isoDay(r.date) : r.date, r.n_total, r.n_tanker]);
  return by;
}
async function orbits() {
  const all = [];
  for (const name of ['SENTINEL-1', 'SENTINEL-2', 'LANDSAT']) {
    const lines = (await (await get(`https://celestrak.org/NORAD/elements/gp.php?NAME=${name}&FORMAT=tle`)).text()).split(/\r?\n/).map((l) => l.trimEnd());
    for (let i = 0; i + 2 < lines.length; i += 3) {
      const title = lines[i].trim();
      if (!/^(SENTINEL-[12][A-D]|LANDSAT [89])$/.test(title) || !lines[i + 1].startsWith('1 ')) continue;
      all.push({ name: title[0] + title.slice(1, -1).toLowerCase() + title.at(-1), l1: lines[i + 1], l2: lines[i + 2] });
    }
    await wait(1500);
  }
  if (!all.length) throw new Error('no orbits');
  return all;
}

await fs.mkdir(out, { recursive: true });
const trackers = JSON.parse(await fs.readFile(path.join(root, 'data/trackers.json'), 'utf8'));
const old = await readJson(path.join(out, 'state.json'), {});
const feeds = await readJson(path.join(out, 'feeds.json'), {});
const state = await readings(trackers, old);
await save('state.json', { asof: new Date().toISOString(), trackers: state, events: events(trackers, state, old) });
const guard = async (name, job) => {
  try { feeds[name] = await job(); feeds.asof = { ...feeds.asof, [name]: new Date().toISOString() }; } catch (e) { console.log(`${name}: kept old copy, ${e.message}`); }
};
await guard('transits', transits);
await guard('orbits', orbits);
await guard('news', () => news(feeds.news));
await save('feeds.json', feeds);
console.log('Done');
