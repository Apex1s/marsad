// Daily job: refreshes every reading and feed. Usage: node scripts/daily.mjs [output folder]
import fs from 'node:fs/promises';
import path from 'node:path';
import { updateHistory, judge, METHODS } from '../core/measure.js';
import { get } from '../core/imagery.js';
import { isoDay } from '../core/geo.js';
import { readFeed } from './rss.mjs';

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

// Headlines come from the feeds publishers offer for this purpose: title, link and date only.
const FEEDS = {
  shipping: ['https://gcaptain.com/feed/', 'https://splash247.com/feed/'],
  ports: ['https://www.porttechnology.org/feed/', 'https://container-news.com/feed/'],
  fertilizer: ['https://www.worldfertilizer.com/rss/worldfertilizer.xml', 'https://www.fertilizerdaily.com/feed/'],
  metals: ['https://www.mining.com/feed/', 'https://www.northernminer.com/feed/'],
  energy: ['https://oilprice.com/rss/main', 'https://www.offshore-energy.biz/feed/'],
  battery: ['https://www.mining.com/commodity/lithium/feed/', 'https://www.electrive.com/feed/'],
  datacentres: ['https://www.datacenterdynamics.com/en/rss/', 'https://www.datacenterknowledge.com/rss.xml'],
};
async function news(old = []) {
  const items = [];
  await Promise.all(Object.entries(FEEDS).flatMap(([cat, urls]) => urls.map(async (url) => {
    const site = new URL(url).host.replace(/^www\./, '');
    try {
      const r = await get(url, { timeout: 30000, headers: { 'user-agent': 'Marsad (https://github.com/Apex1s/marsad)' } }, 2);
      const found = readFeed(await r.text()).filter((n) => Date.now() - new Date(n.date) < 10 * 864e5).slice(0, 15);
      items.push(...found.map((n) => ({ cat, site, ...n })));
      console.log(`news ${site}: ${found.length}`);
    } catch (e) {
      console.log(`news ${site}: ${e.message}`);
      items.push(...old.filter((n) => n.cat === cat && n.site === site));
    }
  })));
  const seen = new Set();
  return items.filter((n) => !seen.has(n.url) && seen.add(n.url)).sort((a, b) => (a.date < b.date ? 1 : -1));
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
      if (!/^(SENTINEL-1[ACD]|SENTINEL-2[A-D]|LANDSAT [89])$/.test(title) || !lines[i + 1].startsWith('1 ')) continue;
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
