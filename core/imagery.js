// Free, keyless access to Sentinel-1, Sentinel-2 and land cover
// through the Microsoft Planetary Computer.
import { readNpy } from './npy.js';
const ROOT = 'https://planetarycomputer.microsoft.com/api';
const S2 = 'sentinel-2-l2a';
const S1 = 'sentinel-1-grd';
export const S2_BANDS = ['B03', 'B04', 'B08', 'B11', 'B12', 'SCL'];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function get(url, options = {}, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...options, signal: AbortSignal.timeout(options.timeout ?? 45000) });
      if (r.ok) return r;
      last = new Error(`${new URL(url).host} answered ${r.status}`);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) { last = e; }
    if (i < tries - 1) await wait(1200 * (i + 1));
  }
  throw last;
}

async function search(collection, bbox, from, to, limit, query) {
  const body = {
    collections: [collection], bbox, limit,
    ...(from ? { datetime: `${from}T00:00:00Z/${to}T23:59:59Z` } : {}),
    ...(query ? { query } : {}),
    sortby: [{ field: 'datetime', direction: 'desc' }],
  };
  const r = await get(`${ROOT}/stac/v1/search`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return (await r.json()).features ?? [];
}

// Neighbouring tiles from one overpass are one picture, so they are grouped.
export function groupPasses(items) {
  const passes = [];
  const ordered = [...items].sort((a, b) => new Date(b.properties.datetime) - new Date(a.properties.datetime));
  for (const it of ordered) {
    const time = +new Date(it.properties.datetime);
    const tile = it.properties['s2:mgrs_tile'] ?? it.id;
    const platform = it.properties.platform ?? it.id.slice(0, 3);
    const pass = passes.find((p) => p.platform === platform && Math.abs(p.time - time) < 4 * 60e3);
    if (!pass) {
      passes.push({ time, date: new Date(time).toISOString(), platform, collection: it.collection, items: [it.id], tiles: [tile], clouds: [it.properties['eo:cloud_cover'] ?? 0] });
    } else if (!pass.tiles.includes(tile)) {
      pass.items.push(it.id); pass.tiles.push(tile); pass.clouds.push(it.properties['eo:cloud_cover'] ?? 0);
    }
  }
  for (const p of passes) p.cloud = p.clouds.reduce((a, b) => a + b, 0) / p.clouds.length;
  return passes;
}

export const opticalPasses = async (bbox, from, to, limit = 60, maxCloud = 80) =>
  groupPasses(await search(S2, bbox, from, to, limit, { 'eo:cloud_cover': { lt: maxCloud } }));
export const radarPasses = async (bbox, from, to, limit = 40) =>
  groupPasses((await search(S1, bbox, from, to, limit)).filter((i) => i.assets?.vv));

const assets = (list) => list.map((a) => `&assets=${a}`).join('');
// True colour with headroom, so bright desert, salt and roofs keep their detail.
const colour = (pass) => {
  const zero = new Date(pass.date) >= new Date('2022-01-25') ? 1000 : 0;
  return `&assets=B04&assets=B03&assets=B02&rescale=${zero + 100},${zero + 6500}&color_formula=${encodeURIComponent('Gamma RGB 1.7 Saturation 1.15')}&nodata=0`;
};
export const pictureUrl = (pass, bbox, size = 640, item = 0) => {
  const base = `${ROOT}/data/v1/item/bbox/${bbox.join(',')}/${size}x${size}.webp?collection=${pass.collection}&item=${pass.items[item]}`;
  return pass.collection === S1
    ? `${base}&assets=vv&asset_bidx=vv%7C1&rescale=0,600&nodata=0`
    : `${base}${colour(pass)}`;
};
export const tileUrl = (pass, item = 0) => {
  const base = `${ROOT}/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@2x.webp?collection=${pass.collection}&item=${pass.items[item]}`;
  return pass.collection === S1
    ? `${base}&assets=vv&asset_bidx=vv%7C1&rescale=0,600&nodata=0`
    : `${base}${colour(pass)}`;
};

// Reads every tile of a pass and joins them. The last plane is the validity mask.
async function readBands(collection, ids, bands, bbox, n) {
  const parts = await Promise.all(ids.slice(0, 4).map(async (id) => {
    const r = await get(`${ROOT}/data/v1/item/bbox/${bbox.join(',')}/${n}x${n}.npy?collection=${collection}&item=${id}${assets(bands)}`);
    return readNpy(await r.arrayBuffer());
  }));
  const size = n * n;
  const out = {};
  const valid = new Uint8Array(size);
  bands.forEach((b) => { out[b] = new Uint16Array(size); });
  for (const { shape, data } of parts) {
    if (shape[0] !== bands.length + 1 || shape[1] !== n) throw new Error('Unexpected image layout');
    const mask = bands.length * size;
    for (let i = 0; i < size; i++) {
      if (valid[i] || !data[mask + i] || !data[i]) continue;
      valid[i] = 1;
      for (let b = 0; b < bands.length; b++) out[bands[b]][i] = data[b * size + i];
    }
  }
  return { n, bands: out, valid };
}
export const readOptical = (pass, bbox, n = 384) => readBands(S2, pass.items, S2_BANDS, bbox, n).then((s) => ({ ...s, date: pass.date }));
export const readRadar = (pass, bbox, n = 1024) => readBands(S1, pass.items, ['vv'], bbox, n).then((s) => ({ ...s, date: pass.date }));

// 1 = land. Open sea has no land cover class, so it counts as water.
export async function readLand(bbox, n = 1024) {
  const items = (await search('esa-worldcover', bbox, null, null, 20)).filter((i) => /2021/.test(i.id));
  const land = new Uint8Array(n * n);
  await Promise.all(items.map(async (it) => {
    const r = await get(`${ROOT}/data/v1/item/bbox/${bbox.join(',')}/${n}x${n}.npy?collection=esa-worldcover&item=${it.id}&assets=map`);
    const { data } = readNpy(await r.arrayBuffer());
    for (let i = 0; i < land.length; i++) if (data[i] && data[i] !== 80) land[i] = 1;
  }));
  return land;
}

// Short name of a picture, so a copy made in advance can be found again.
export const pictureName = (url) => { let a = 5381, b = 52711; for (const c of url) { a = ((a * 33) ^ c.charCodeAt(0)) >>> 0; b = ((b * 31) ^ c.charCodeAt(0)) >>> 0; } return a.toString(36) + b.toString(36); };
