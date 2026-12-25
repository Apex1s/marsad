// Shared bits of interface.
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);
export const safeUrl = (u) => (/^https?:\/\//i.test(u) ? esc(u) : '#');
export const shortDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(new Date(d).getUTCFullYear() !== new Date().getUTCFullYear() ? { year: 'numeric' } : {}), timeZone: 'UTC' });
let timer;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 3800);
}
export const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(`marsad.${k}`)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(`marsad.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
export function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// History chart: one line, readable axis labels, latest point marked.
export function lineChart(rows, fmt, typical) {
  if (rows.length < 2) return '';
  const W = 420, H = 150, L = 4, R = 4, T = 14, B = 22;
  const t0 = +new Date(rows[0].date), t1 = +new Date(rows[rows.length - 1].date) || t0 + 1;
  const top = Math.max(...rows.map((r) => r.value), typical ?? 0) * 1.08 || 1;
  const x = (d) => L + ((+new Date(d) - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v) => T + (1 - v / top) * (H - T - B);
  const pts = rows.map((r) => `${x(r.date).toFixed(1)},${y(r.value).toFixed(1)}`);
  const end = rows[rows.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${rows.length} readings from ${shortDate(rows[0].date)} to ${shortDate(end.date)}, latest ${esc(fmt(end.value))}">
    <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#c9c7dc"/>
    <text x="${L}" y="${T - 3}">${esc(fmt(top / 1.08))}</text>
    ${typical != null ? `<line x1="${L}" x2="${W - R}" y1="${y(typical)}" y2="${y(typical)}" stroke="#8f8cab" stroke-dasharray="3 4"/><text x="${W - R}" y="${y(typical) - 5}" text-anchor="end">typical ${esc(fmt(typical))}</text>` : ''}
    <polyline points="${pts.join(' ')}" fill="none" stroke="#5a4bdc" stroke-width="2.2" stroke-linejoin="round"/>
    ${rows.map((r) => `<circle cx="${x(r.date).toFixed(1)}" cy="${y(r.value).toFixed(1)}" r="${r === end ? 5 : 3}" fill="${r === end ? '#5a4bdc' : '#fff'}" stroke="#5a4bdc" stroke-width="1.6"><title>${shortDate(r.date)}: ${esc(fmt(r.value))}</title></circle>`).join('')}
    <text x="${L}" y="${H - 4}">${shortDate(rows[0].date)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${shortDate(end.date)}</text></svg>`;
}
