// Small geometry helpers shared by the site and the daily job.
export const KM_LAT = 110.57;
export function boxAround(lat, lon, km) {
  const dy = km / KM_LAT;
  const dx = km / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return [lon - dx, lat - dy, lon + dx, lat + dy].map((v) => +v.toFixed(5));
}
export const days = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
export const isoDay = (d) => new Date(d).toISOString().slice(0, 10);
export const addDays = (d, n) => isoDay(new Date(d).getTime() + n * 864e5);
export function median(list) {
  if (!list.length) return NaN;
  const a = Float64Array.from(list).sort();
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
