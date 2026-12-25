// Turns satellite passes into one dated reading per place.
import { boxAround, days, median } from './geo.js';
import * as img from './imagery.js';
import { describeOptical, compareOptical, findVessels } from './analysis.js';

export const METHODS = {
  change: { label: 'Ground change', unit: '%', digits: 1, sensor: 'optical', says: 'Share of clear land that looks different from about a month earlier' },
  vessels: { label: 'Vessels in view', unit: '', digits: 0, sensor: 'radar', says: 'Ship-like radar targets at the moment of the pass' },
  water: { label: 'Open water', unit: 'km²', digits: 2, sensor: 'optical', says: 'Area of ponds and open water' },
  heat: { label: 'Hot spots', unit: '', digits: 0, sensor: 'optical', says: 'Flame-hot spots, such as gas flares' },
  green: { label: 'Vegetation', unit: 'km²', digits: 2, sensor: 'optical', says: 'Area of dense green vegetation' },
  bare: { label: 'Bare or built ground', unit: 'km²', digits: 2, sensor: 'optical', says: 'Area of bare or built ground' },
};
export const MIN_CLEAR = 0.6;
export const MIN_SEEN = 0.9;
const KEY = { water: 'waterKm2', heat: 'hotspots', green: 'greenKm2', bare: 'bareKm2' };
const round = (v, d) => (v == null || Number.isNaN(v) ? null : +v.toFixed(d));

export const format = (method, v) => {
  if (v == null) return 'no reading';
  const m = METHODS[method];
  const n = v.toLocaleString('en-GB', { maximumFractionDigits: m.digits, minimumFractionDigits: m.unit ? Math.min(1, m.digits) : 0 });
  return m.unit === '%' ? `${n}%` : m.unit ? `${n} ${m.unit}` : n;
};

export async function loadOptical(pass, place, n) {
  const scene = await img.readOptical(pass, boxAround(place.lat, place.lon, place.km), n);
  const info = describeOptical(scene, place.km);
  return { pass, scene, info, ok: info.clearShare >= MIN_CLEAR && info.coverage >= MIN_SEEN };
}
const lands = new Map();
export async function loadVessels(pass, place) {
  const box = boxAround(place.lat, place.lon, place.km);
  const key = box.join();
  // Keep hold of the promise: another place may push this entry out while the radar image loads.
  let land = lands.get(key);
  if (!land) {
    if (lands.size > 3) lands.delete(lands.keys().next().value);
    land = img.readLand(box).catch((e) => { lands.delete(key); throw e; });
    lands.set(key, land);
  }
  const [radar, mask] = await Promise.all([img.readRadar(pass, box), land]);
  const found = findVessels(radar, mask);
  return { pass, ...found, ok: found.count != null && found.coverage >= MIN_SEEN };
}
export function compare(before, after, km) {
  return compareOptical(before.scene, after.scene, before.info, after.info, km);
}
export function opticalReading(method, now, base, km) {
  const row = { date: now.pass.date, items: now.pass.items, clear: round(now.info.clearShare, 2) };
  if (method !== 'change') return { ...row, value: round(now.info[KEY[method]], METHODS[method].digits) };
  const c = compare(base, now, km);
  if (c.share == null) return null;
  return { ...row, value: round(c.share * 100, 1), km2: round(c.km2, 2), base: base.pass.date, baseItems: base.pass.items };
}

// Brings a place's history up to date. Keeps what is already known, adds at most `max` readings.
export async function updateHistory(place, history = [], { today, max = 6, reach = 150 } = {}) {
  const box = boxAround(place.lat, place.lon, place.km);
  const known = new Set(history.map((h) => h.date.slice(0, 16)));
  const last = history.length ? history[history.length - 1].date : null;
  const from = new Date(new Date(today) - reach * 864e5).toISOString().slice(0, 10);
  const radar = METHODS[place.method].sensor === 'radar';
  const passes = radar ? await img.radarPasses(box, from, today, 80) : await img.opticalPasses(box, from, today, 120, 45);
  const gaps = passes.slice(0, 12).slice(1).map((p, i) => days(p.date, passes[i].date)).filter((d) => d > 0.5);
  const every = gaps.length ? Math.max(1, Math.round(median(gaps))) : null;
  const added = [];
  let looked = 0;
  const cache = new Map();
  const load = async (p) => {
    if (!cache.has(p.date)) { looked++; cache.set(p.date, await loadOptical(p, place)); }
    return cache.get(p.date);
  };
  for (const pass of passes) {
    if (added.length >= max || looked >= max * 3) break;
    if (last && pass.date <= last) break;
    if (known.has(pass.date.slice(0, 16))) continue;
    if (radar) {
      looked++;
      const v = await loadVessels(pass, place);
      if (v.ok) added.push({ date: pass.date, items: pass.items, value: v.count, clear: round(v.coverage, 2) });
      continue;
    }
    // Readings a few days apart are enough for a trend and keep the daily job light.
    if (added.length && days(added[added.length - 1].date, pass.date) < 4) continue;
    const now = await load(pass);
    if (!now.ok) continue;
    let base = null;
    if (place.method === 'change') {
      for (const p of passes.filter((q) => days(q.date, pass.date) >= 25 && q.date < pass.date).slice(0, 5)) {
        const b = await load(p);
        if (b.ok) { base = b; break; }
      }
      if (!base) continue;
    }
    const row = opticalReading(place.method, now, base, place.km);
    if (row) added.push(row);
  }
  const all = [...history, ...added].sort((a, b) => (a.date < b.date ? -1 : 1));
  return { history: all.slice(-60), every, checked: passes[0]?.date ?? null, added: added.length };
}

// A reading is unusual only against enough of the place's own past.
export function judge(method, history) {
  if (!history?.length) return { state: 'none' };
  const now = history[history.length - 1];
  const past = history.slice(0, -1).slice(-20).map((h) => h.value);
  if (past.length < 4) return { state: 'new', now };
  const typical = median(past);
  const spread = 1.4826 * median(past.map((v) => Math.abs(v - typical)));
  const floor = { change: Math.max(6, typical), vessels: Math.max(5, typical * 0.25), water: Math.max(0.1, typical * 0.12), heat: 3, green: typical * 0.15, bare: typical * 0.15 }[method];
  const gap = now.value - typical;
  const unusual = Math.abs(gap) >= Math.max(floor, 2.5 * spread) && !(method === 'change' && gap < 0);
  return { state: unusual ? (gap > 0 ? 'up' : 'down') : 'normal', now, typical, gap };
}
