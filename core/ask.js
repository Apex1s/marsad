// Reads a plain question (English or French) into a plan the user can edit. No language model needed.
import { addDays, isoDay } from './geo.js';
const MONTHS = {
  january: 1, janvier: 1, jan: 1, february: 2, fevrier: 2, feb: 2, march: 3, mars: 3, mar: 3, april: 4, avril: 4, apr: 4, may: 5, mai: 5,
  june: 6, juin: 6, jun: 6, july: 7, juillet: 7, jul: 7, august: 8, aout: 8, aug: 8, september: 9, septembre: 9, sept: 9, sep: 9,
  october: 10, octobre: 10, oct: 10, november: 11, novembre: 11, nov: 11, december: 12, decembre: 12, dec: 12,
};
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
const M = `(?:${Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|')})`;
const DATE = `(?:\\d{4}-\\d{2}-\\d{2}|(?:\\d{1,2}(?:st|nd|rd|th|er)? )?${M}\\.?(?: \\d{1,2},?)?(?: \\d{4})?\\b|\\b(?:19|20)\\d{2}\\b)`;
const METHOD_WORDS = [
  ['vessels', /\b(ships?|vessels?|tankers?|boats?|traffic|anchorage|navires?|bateaux?|petroliers?|trafic)\b/],
  ['heat', /\b(flar\w*|fires?|burn\w*|heat|hot ?spots?|torch\w*|torcheres?|feux?|incendies?)\b/],
  ['water', /\b(water|ponds?|lakes?|reservoirs?|dams?|flood\w*|brine|eau|bassins?|lacs?|barrages?|inond\w*)\b/],
  ['green', /\b(vegetation|crops?|forests?|deforest\w*|green\w*|farm\w*|cultures?|forets?)\b/],
  ['bare', /\b(cleared|clearing|bare|stripped|deblai\w*|terrain nu)\b/],
  ['change', /\b(chang\w*|activity|activit\w*|construct\w*|built|building|expan\w*|progress\w*|new|chantier|travaux|evolu\w*)\b/],
];
const KIND = /^(ponds?|lakes?|reservoirs?|dams?|lacs?|barrages?|forests?|forets?|anchorage)$/;
const FILLER = /\b(show|me|satellite|satellites|imagery|images?|pictures?|photos?|of|the|a|an|has|have|had|is|are|was|were|been|there|any|visible|how|much|many|what|which|did|does|do|at|in|on|near|around|over|to|for|and|or|with|versus|vs|compared?|comparing|compare|between|from|since|until|before|after|now|today|recent\w*|latest|currently|happening|going|up|down|it|its|this|that|more|less|size|area|level|count|number|see|look|like|looks|can|you|please|activity|le|la|les|l|un|une|des|du|de|d|au|aux|a|en|dans|sur|pres|autour|est|ce|que|qu|qui|y|t|il|elle|ont|combien|montre|moi|depuis|entre|et|avant|apres|avec|quel\w*|quoi|comment|semaine|mois|annee|site|facility)\b/g;

function toDay(text, today) {
  const iso = /\d{4}-\d{2}-\d{2}/.exec(text);
  if (iso) return iso[0];
  const year = /\b((?:19|20)\d{2})\b/.exec(text)?.[1];
  const month = new RegExp(`\\b${M}\\b`).exec(text)?.[0];
  if (!month) return year ? `${year}-07-01` : null;
  const day = /\b(\d{1,2})(?:st|nd|rd|th|er)?\b(?!\d)/.exec(text.replace(/\b\d{4}\b/, ''))?.[1];
  let y = +(year ?? today.slice(0, 4));
  const make = () => `${y}-${String(MONTHS[month]).padStart(2, '0')}-${String(Math.min(28, day ?? 1)).padStart(2, '0')}`;
  if (!year && make() > today) y--;
  return make();
}

function readDates(q, today) {
  const cut = [];
  const take = (re) => { const m = re.exec(q); if (m) cut.push(m[0]); return m; };
  let m;
  if ((m = take(new RegExp(`(?:between|from|entre|de|du) (${DATE}) (?:and|to|until|et|a|au) (${DATE})`)))) {
    const [a, b] = [toDay(m[1], today), toDay(m[2], today)].sort();
    return { before: a, after: b > today ? today : b, cut };
  }
  if ((m = take(new RegExp(`(?:since|depuis|after|apres|before|avant|from|in|en|vs|versus|against|than) (?:le |the )?(${DATE})`)))) {
    // “Since 2024” starts in January; a bare year elsewhere means its middle.
    const d = /^\d{4}$/.test(m[1]) && /since|depuis|from/.test(m[0]) ? `${m[1]}-01-01` : toDay(m[1], today);
    if (d && d < today) return { before: d, after: today, cut };
  }
  const UNIT = { day: 1, jour: 1, week: 7, semaine: 7, month: 30, mois: 30, year: 365, an: 365, annee: 365 };
  if ((m = take(/(?:last|past|previous|since|over|il y a|depuis|ces|derniers?)? ?(?:the )?(?:last |past )?(\d{1,3}) (day|week|month|year|jour|semaine|mois|annee|an)s?(?: ago)?/))) {
    return { before: addDays(today, -Math.max(5, m[1] * UNIT[m[2]])), after: today, cut };
  }
  const near = [[/\b(?:this|last|past|previous) week\b|\bsemaine derniere\b|\bcette semaine\b/g, 7], [/\b(?:this|last|past|previous) month\b|\bmois dernier\b|\bce mois\b/g, 30], [/\b(?:last|past|previous|a) year\b|\bannee derniere\b|\bun an\b|\ban dernier\b/g, 365]];
  for (const [re, n] of near) if ((m = q.match(re))) return { before: addDays(today, -n), after: today, cut: m };
  return { before: addDays(today, -90), after: today, cut, assumed: true };
}

export function matchPlaces(text, places) {
  const q = ` ${plain(text).replace(/[^a-z0-9]+/g, ' ')} `;
  return places.map((p) => {
    const words = plain(p.name).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 2 && !GENERIC.has(w));
    const hit = words.filter((w) => q.includes(` ${w} `));
    return { p, score: words.length ? hit.length / words.length : 0, hits: hit.length };
  }).filter((x) => x.score >= 0.5).sort((a, b) => b.score - a.score || b.hits - a.hits).map((x) => x.p);
}
const GENERIC = new Set(['port', 'mine', 'mines', 'strait', 'bay', 'anchorage', 'the', 'salar', 'basin', 'sample', 'field', 'complex', 'plant', 'and', 'campus', 'island', 'chemical', 'tank', 'farms', 'new', 'data', 'center', 'alley', 'ras', 'potash', 'ponds', 'south', 'lng', 'mount', 'silver']);

export function readQuestion(text, places, today = isoDay(Date.now())) {
  const q = plain(text);
  const dates = readDates(q, today);
  const known = matchPlaces(text, places);
  const method = METHOD_WORDS.find(([, re]) => re.test(q))?.[0] ?? known[0]?.method ?? 'change';
  const point = /(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/.exec(text);
  const coords = point && Math.abs(point[1]) <= 90 && Math.abs(point[2]) <= 180 ? { lat: +point[1], lon: +point[2] } : null;
  let rest = q;
  for (const c of dates.cut) rest = rest.replace(c, ' ');
  const tidy = (s) => s.replace(FILLER, ' ').replace(/[^\p{L}\d\- ]/gu, ' ').replace(/\s+/g, ' ').trim();
  // “dam” or “lake” is part of the name on a map, so the first search keeps such words.
  const full = tidy(METHOD_WORDS.reduce((s, [, re]) => s.replace(new RegExp(re.source, 'g'), (w) => (KIND.test(w) ? w : ' ')), rest));
  for (const [, re] of METHOD_WORDS) rest = rest.replace(new RegExp(re.source, 'g'), ' ');
  rest = tidy(rest);
  return { text, method, before: dates.before, after: dates.after, assumedDates: !!dates.assumed, known, coords, search: rest, searches: [...new Set([full, rest])].filter(Boolean) };
}
