// Writes the plain-language answer. Every number comes from the measurement passed in.
import { METHODS, format } from './measure.js';
export const longDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function writeAnswer({ place, method, before, after, change }) {
  const m = METHODS[method];
  const a = longDate(before.date), b = longDate(after.date);
  const lines = [];
  let headline;
  if (method === 'change') {
    if (change?.share == null) headline = `${place.name}: not enough clear land on both dates to compare`;
    else {
      const p = change.share * 100;
      const size = p >= 15 ? 'Large' : p >= 5 ? 'Clear' : p >= 1.5 ? 'Small' : 'Almost no';
      headline = `${size} visible change at ${place.name}`;
      lines.push(`Between ${a} and ${b}, ${format('change', p)} of the clear land in view changed appearance, about ${change.km2.toFixed(2)} km².`);
      const x = before.table?.green, y = after.table?.green;
      if (x != null && Math.abs(y - x) > Math.max(0.3, change.km2 * 0.3)) lines.push(`Dense vegetation went from ${format('green', x)} to ${format('green', y)}, so part of this is ${y > x ? 'greening' : 'drying'} rather than building.`);
    }
  } else {
    const d = after.value - before.value;
    const rel = before.value ? (d / before.value) * 100 : null;
    // Counts jump about between passes, and tiny areas are within the error of the method.
    const least = { vessels: Math.max(5, before.value * 0.25), heat: Math.max(3, before.value * 0.2) }[method] ?? Math.max(0.05, before.value * 0.05);
    const flat = Math.abs(d) < least;
    headline = `${m.label} at ${place.name}: ${flat ? 'little difference' : d > 0 ? 'up' : 'down'}`;
    lines.push(`${format(method, before.value)} on ${a}, ${format(method, after.value)} on ${b}${rel != null && !flat ? ` (${rel > 0 ? '+' : '−'}${Math.abs(rel).toFixed(0)}%)` : ''}. ${m.says}.`);
    if (change?.share != null) lines.push(`Separately, ${format('change', change.share * 100)} of the clear land changed appearance.`);
  }
  return { headline, lines, trust: trust({ method, before, after }), limits: limits(method) };
}

export function trust({ method, before, after }) {
  const seen = Math.min(before.clear, after.clear);
  if (METHODS[method].sensor === 'radar') return { level: 'Medium', why: 'Radar sees through cloud, but each count is one moment, not a daily total.' };
  const apart = Math.abs(new Date(before.date).getUTCMonth() - new Date(after.date).getUTCMonth());
  const season = Math.min(apart, 12 - apart) >= 3;
  if (seen < 0.75) return { level: 'Low', why: `Cloud or missing data hid ${Math.round((1 - seen) * 100)}% of the frame on one date.` };
  if (season) return { level: 'Medium', why: 'The two dates fall in different seasons, so crops, shadows and soil moisture also differ.' };
  return { level: 'High', why: seen > 0.99 ? 'The whole frame was clear on both dates.' : `At least ${Math.round(seen * 100)}% of the frame was clear on each date.` };
}

export const limits = (method) => ({
  change: 'It shows that the ground looks different, not why. Crops, shadows and wet soil also count as change.',
  vessels: 'Small boats are missed. Platforms, buoys and radar echoes can be counted as ships.',
  water: 'Muddy, very shallow or salt-crusted ponds can be missed.',
  heat: 'Only flames burning at the moment of the pass are seen. Bright metal roofs can be mistaken for heat.',
  green: 'Follows the seasons. Compare the same month across years for a fair reading.',
  bare: 'Bare soil and buildings look alike at this resolution.',
}[method]);

// Used to accept or refuse text from a local language model: it may not introduce new numbers.
export function numbersAgree(text, facts) {
  const nums = (s) => (s.replace(/(\d)[,\s](?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  const allowed = nums(facts);
  return nums(text).every((n) => allowed.some((a) => Math.abs(a - n) < 1e-9 || Math.round(a) === n));
}
