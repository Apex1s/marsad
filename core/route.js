// The shortest way by sea between two ports, with some passages closed if asked. Distances follow usual shipping lanes, not a captain's plan.
const RAD = Math.PI / 180;
export function apart(a, b) {
  const dx = (b[0] - a[0]) * RAD, dy = (b[1] - a[1]) * RAD, h = Math.sin(dy / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dx / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
// Names as IMF PortWatch writes them, so a passage can be matched with its ship traffic.
export const PASSAGES = {
  suez: 'Suez Canal', babalmandab: 'Bab el-Mandeb Strait', ormuz: 'Strait of Hormuz', panama: 'Panama Canal', malacca: 'Malacca Strait', gibraltar: 'Gibraltar Strait', bosporus: 'Bosporus Strait',
  south_africa: 'Cape of Good Hope', sunda: 'Sunda Strait', dardanelles: 'Dardanelles', chili: 'Strait of Magellan',
};
export const CLOSABLE = ['suez', 'babalmandab', 'ormuz', 'panama', 'malacca', 'gibraltar', 'bosporus'];

export function readSea(file) {
  const at = [], next = []; let x = 0, y = 0;
  for (let i = 0; i < file.xy.length; i += 2) { x += file.xy[i]; y += file.xy[i + 1]; at.push([x / 1000, y / 1000]); next.push([]); }
  const pass = new Map(file.passages); let a = 0;
  for (let i = 0; i < file.edges.length; i += 2) {
    a += file.edges[i]; const b = a + file.edges[i + 1], km = apart(at[a], at[b]), p = file.names[pass.get(i / 2) ?? 0];
    next[a].push([b, km, p]); next[b].push([a, km, p]);
  }
  // Only the open sea: a point on a lake or a cut-off bay would lead nowhere.
  const group = new Int32Array(at.length).fill(-1), sizes = [];
  for (let s = 0; s < at.length; s++) if (group[s] < 0) {
    const stack = [s]; let n = 0; group[s] = sizes.length;
    while (stack.length) { const u = stack.pop(); n++; for (const [v] of next[u]) if (group[v] < 0) { group[v] = sizes.length; stack.push(v); } }
    sizes.push(n);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  return { at, next, open: at.map((_, i) => group[i] === main) };
}
function nearest(sea, q) {
  let best = -1, d = Infinity;
  sea.at.forEach((p, i) => { if (!sea.open[i]) return; const k = apart(p, q); if (k < d) { d = k; best = i; } });
  return [best, d];
}
export function findRoute(sea, from, to, closed = []) {
  const shut = new Set(closed), [s, ds] = nearest(sea, from), [t, dt] = nearest(sea, to), far = new Float64Array(sea.at.length).fill(Infinity), back = new Int32Array(sea.at.length).fill(-1), via = new Array(sea.at.length);
  // Two neighbours on one coast sail along it, not out to the lane and back.
  const near = apart(from, to); if (near < Math.max(ds + dt, 60)) return { km: near * 1.1, line: [from, to], via: [] };
  const heap = [[0, s]]; far[s] = 0;
  const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [d, u] = pop(); if (d > far[u]) continue; if (u === t) break;
    for (const [v, km, p] of sea.next[u]) { if (p && shut.has(p)) continue; const e = d + km; if (e < far[v]) { far[v] = e; back[v] = u; via[v] = p; push([e, v]); } }
  }
  if (!Number.isFinite(far[t])) return null;
  const line = [to], names = [];
  for (let u = t; u >= 0; u = back[u]) { line.push(sea.at[u]); if (via[u] && u !== s && !names.includes(via[u])) names.push(via[u]); }
  line.push(from); line.reverse();
  // Longitudes run on past 180 so the line does not jump across the map.
  for (let i = 1; i < line.length; i++) { let x = line[i][0]; while (x - line[i - 1][0] > 180) x -= 360; while (x - line[i - 1][0] < -180) x += 360; line[i] = [x, line[i][1]]; }
  return { km: far[t] + ds + dt, line, via: names.reverse() };
}
export const nautical = (km) => km / 1.852;
export const sailing = (km, knots) => nautical(km) / knots / 24;
