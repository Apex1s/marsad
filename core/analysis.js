// Measurements made on satellite pixels. Pure functions: same code in the browser, the daily job and the tests.
import { median } from './geo.js';

const CLEAR = new Set([4, 5, 6, 7, 11]); // vegetation, bare, water, unclassified, snow
// Sentinel-2 products processed since January 2022 carry a +1000 offset.
const offsetFor = (date) => (new Date(date) >= new Date('2022-01-25') ? 1000 : 0);
const pixelKm2 = (km, n) => (2 * km / n) ** 2;

export function describeOptical(scene, km) {
  const { B03, B04, B08, B11, B12, SCL } = scene.bands;
  const off = offsetFor(scene.date);
  const size = scene.n * scene.n;
  const clear = new Uint8Array(size);
  const water = new Uint8Array(size);
  const hot = new Uint8Array(size);
  const cover = new Uint8Array(size); // 1 water, 2 vegetation, 3 bare or built
  let nValid = 0, nClear = 0, nWater = 0, nGreen = 0, nBare = 0;
  for (let i = 0; i < size; i++) {
    if (!scene.valid[i]) continue;
    nValid++;
    const g = Math.max(1, B03[i] - off), r = Math.max(1, B04[i] - off), n = Math.max(1, B08[i] - off);
    const s1 = Math.max(1, B11[i] - off), s2 = Math.max(1, B12[i] - off);
    // Flames are brighter at 2.2 µm than at 1.6 µm, which sunlit ground almost never is.
    if (s2 > 5000 && s2 > s1 * 1.15 && s2 > n * 1.5) hot[i] = 1;
    if (!CLEAR.has(SCL[i])) continue;
    clear[i] = 1; nClear++;
    if ((g - n) / (g + n) > 0.05 && n < 2500) { water[i] = 1; cover[i] = 1; nWater++; continue; }
    const ndvi = (n - r) / (n + r);
    if (ndvi > 0.4) { nGreen++; cover[i] = 2; } else if (ndvi < 0.2) { nBare++; cover[i] = 3; }
  }
  const a = pixelKm2(km, scene.n);
  const share = nClear ? nValid / nClear : 0; // scales clear ground up to the whole frame
  return {
    clear, water, hot, cover,
    coverage: nValid / size,
    clearShare: nClear / size,
    waterKm2: nWater * a * share,
    greenKm2: nGreen * a * share,
    bareKm2: nBare * a * share,
    hotspots: components(hot, scene.n, 1, 1e6).length,
  };
}

// Land that looks different between two dates, after removing overall brightness shifts.
export function compareOptical(before, after, a, b, km) {
  const names = ['B03', 'B04', 'B08', 'B11'];
  const size = before.n * before.n;
  const both = [];
  // Ground that is under snow on one date only is left out: snowfall is not a change on the ground.
  const snow = (s, i, off) => {
    const g = s.bands.B03[i] - off, w = s.bands.B11[i] - off;
    return s.bands.SCL[i] === 11 || (g > 1500 && (g - w) / (g + w) > 0.4); // snow is bright in green, dark at 1.6 µm
  };
  const o1 = offsetFor(before.date), o2 = offsetFor(after.date);
  for (let i = 0; i < size; i++) if (a.clear[i] && b.clear[i] && !a.water[i] && !b.water[i] && snow(before, i, o1) === snow(after, i, o2)) both.push(i);
  const mask = new Uint8Array(size);
  if (both.length < size * 0.02) return { mask, share: null, km2: null, compared: both.length / size };
  const step = Math.max(1, Math.floor(both.length / 20000));
  const sample = both.filter((_, k) => k % step === 0);
  // Sun and haze brighten every band together, so one shared and bounded correction is used.
  // Correcting each band freely would hide a landscape that turned from green to dry.
  const shift = median(names.map((name) => {
    const x = before.bands[name], y = after.bands[name];
    return median(sample.map((i) => Math.max(1, y[i] - o2))) / median(sample.map((i) => Math.max(1, x[i] - o1)));
  }));
  const gain = Math.min(1.25, Math.max(0.8, shift));
  const diff = new Float32Array(size);
  for (const i of both) {
    let s = 0;
    for (let k = 0; k < names.length; k++) {
      const x = Math.max(1, before.bands[names[k]][i] - o1) * gain;
      const y = Math.max(1, after.bands[names[k]][i] - o2);
      s += Math.abs(y - x) / (y + x + 600);
    }
    diff[i] = s / names.length;
  }
  // The bar may rise a little with haze, but not far: when most of the frame really changed, it must still show.
  const typical = median(sample.map((i) => diff[i]));
  const limit = Math.min(0.14, Math.max(0.12, typical * 4));
  for (const i of both) if (diff[i] > limit) mask[i] = 1;
  // Single pixels are mostly noise and edge shifts.
  const kept = new Uint8Array(size);
  let count = 0;
  for (const c of components(mask, before.n, 5, size)) for (const i of c) { kept[i] = 1; count++; }
  return { mask: kept, share: count / both.length, km2: count * pixelKm2(km, before.n), compared: both.length / size };
}

// Land cover on both dates, using only ground seen clearly both times. Cloud on one date cannot fake a difference.
export function coverOnBoth(a, b, km, n) {
  const area = pixelKm2(km, n), out = [a, b].map(() => ({ water: 0, green: 0, bare: 0 }));
  let seen = 0;
  for (let i = 0; i < a.clear.length; i++) {
    if (!a.clear[i] || !b.clear[i]) continue;
    seen++;
    [a, b].forEach((s, k) => { const c = s.cover[i]; if (c) out[k][c === 1 ? 'water' : c === 2 ? 'green' : 'bare'] += area; });
  }
  return { before: out[0], after: out[1], seen: seen / a.clear.length };
}

// Bright compact targets standing out from the surrounding sea in radar.
export function findVessels(scene, land) {
  const { n, valid } = scene;
  const vv = scene.bands.vv;
  const size = n * n;
  const sea = new Uint8Array(size);
  const nearLand = dilate(land, n, 6);
  const values = [];
  let nSea = 0;
  for (let i = 0; i < size; i++) {
    if (nearLand[i]) continue;
    nSea++;
    if (!valid[i]) continue;
    sea[i] = 1;
    if (i % 17 === 0) values.push(vv[i]);
  }
  const seen = nSea ? sea.reduce((s, v) => s + v, 0) / nSea : 0;
  if (values.length < 200) return { count: null, coverage: seen, targets: [] };
  const typical = median(values);
  const cap = typical * 3; // keeps ships out of their own background estimate
  const W = n + 1;
  const sum = new Float64Array(W * W), cnt = new Uint32Array(W * W);
  for (let y = 0; y < n; y++) {
    let rs = 0, rc = 0;
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (sea[i]) { rs += Math.min(vv[i], cap); rc++; }
      const j = (y + 1) * W + x + 1;
      sum[j] = sum[j - W] + rs; cnt[j] = cnt[j - W] + rc;
    }
  }
  const R = 20;
  const hit = new Uint8Array(size);
  for (let y = 0; y < n; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(n, y + R + 1);
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (!sea[i] || vv[i] < typical * 3) continue;
      const x0 = Math.max(0, x - R), x1 = Math.min(n, x + R + 1);
      const box = (t) => t[y1 * W + x1] - t[y0 * W + x1] - t[y1 * W + x0] + t[y0 * W + x0];
      const c = box(cnt);
      if (c > 100 && vv[i] > 4.5 * (box(sum) / c)) hit[i] = 1;
    }
  }
  const joined = dilate(hit, n, 1);
  const targets = components(joined, n, 11, 1500).map((c) => {
    let x = 0, y = 0;
    for (const i of c) { x += i % n; y += Math.floor(i / n); }
    return [x / c.length / n, y / c.length / n];
  });
  return { count: targets.length, coverage: seen, targets };
}

export function dilate(src, n, r) {
  const pass = (a, dx) => {
    const out = new Uint8Array(a.length);
    for (let u = 0; u < n; u++) {
      let last = -1e9;
      const at = (v) => (dx ? u * n + v : v * n + u);
      for (let v = 0; v < n; v++) { if (a[at(v)]) last = v; if (v - last <= r) out[at(v)] = 1; }
      last = 1e9;
      for (let v = n - 1; v >= 0; v--) { if (a[at(v)]) last = v; if (last - v <= r) out[at(v)] = 1; }
    }
    return out;
  };
  return pass(pass(src, true), false);
}

export function components(mask, n, min, max) {
  const seen = new Uint8Array(mask.length);
  const out = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue;
    const list = [s];
    seen[s] = 1;
    for (let k = 0; k < list.length; k++) {
      const i = list[k], x = i % n, y = (i / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const j = Y * n + X;
        if (mask[j] && !seen[j]) { seen[j] = 1; list.push(j); }
      }
    }
    if (list.length >= min && list.length <= max) out.push(list);
  }
  return out;
}
