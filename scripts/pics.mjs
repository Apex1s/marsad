// Saves the pictures people open most, so they load from the site at once instead of being cut out of a satellite scene each time.
import fs from 'node:fs/promises';
import path from 'node:path';
import { boxAround } from '../core/geo.js';
import { get, pictureUrl, pictureName } from '../core/imagery.js';
import { METHODS } from '../core/measure.js';

export function wanted(trackers, state) {
  const urls = [], pass = (t, r) => ({ collection: METHODS[t.method].sensor === 'radar' ? 'sentinel-1-grd' : 'sentinel-2-l2a', items: r.items, date: r.date });
  const add = (t, r, size) => { const p = pass(t, r); p.items.slice(0, 4).forEach((_, i) => urls.push(pictureUrl(p, boxAround(t.lat, t.lon, t.km), size, i))); };
  for (const t of trackers) {
    const h = state.trackers?.[t.id]?.history ?? [], last = h.at(-1); if (!last) continue;
    add(t, last, 768);
    const before = last.baseItems ? { date: last.base, items: last.baseItems } : h.at(-2); if (before) add(t, before, 768);
  }
  for (const e of (state.events ?? []).slice(0, 30)) { const t = trackers.find((x) => x.id === e.id); if (t) add(t, e, 200); }
  return [...new Set(urls)];
}
export async function makePictures(trackers, state, dir) {
  await fs.mkdir(dir, { recursive: true });
  const have = new Set((await fs.readdir(dir)).map((f) => f.replace('.webp', ''))), keep = new Set(), queue = wanted(trackers, state);
  let made = 0, failed = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let u; (u = queue.shift());) {
      const name = pictureName(u);
      if (have.has(name)) { keep.add(name); continue; }
      try { const b = Buffer.from(await (await get(u, { timeout: 60000 }, 2)).arrayBuffer()); if (b.subarray(8, 12).toString() !== 'WEBP') throw new Error('not a picture'); await fs.writeFile(path.join(dir, `${name}.webp`), b); keep.add(name); made++; } catch { failed++; }
    }
  }));
  for (const name of have) if (!keep.has(name)) await fs.rm(path.join(dir, `${name}.webp`), { force: true });
  console.log(`pictures: ${made} made, ${keep.size - made} kept, ${failed} failed`);
  return [...keep];
}
