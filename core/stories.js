// Groups headlines from many outlets into stories, and searches them. Same code in the job, the site and the tests.
import { findCountries } from './names.js';
const STOP = new Set(('a an the of to in on at for from by with and or as is are was were be been it its this that these those his her their our your he she they we you i not no but after before over under into out up down off than then more most new says say said will would could may might can has have had how why what who when where which amid about against between during first last year years day days week time two three one live latest update updates news video report reports watch his'
  + ' le la les l un une des du de d au aux a en dans sur par pour avec et ou est sont qui que qu se sa son ses ce cette ces il elle ils plus pas ne apres avant entre contre fait faire comme leur leurs nous vous selon deux trois an ans jour jours').split(' '));
export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const words = (s) => fold(s).replace(/['’]s\b/g, '').split(/[^\p{L}\d]+/u).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));

const TOPIC_WORDS = {
  geopolitics: /\b(ceasefire|truce|sanctions?|nato|diplomat\w*|treaty|summit|missiles?|air ?strikes?|troops|invasion|nuclear (?:deal|talks|weapons?|programme|program)|security council|embass(?:y|ies)|foreign minist\w*|military|treve|cessez-le-feu|diplomat\w*|otan)\b/,
  law: /\b(court|judges?|lawsuit|ruling|supreme court|legislation|new law|bill|parliament (?:passes|approves|adopts)|regulat(?:ion|ions|or|ors)|convicted|sentenced|tribunal|projet de loi|loi|justice|verdict)\b/,
  trade: /\b(tariffs?|exports?|imports?|customs|trade (?:deal|war|talks|truce|pact|deficit|surplus|agreement)|supply chains?|freight|export controls?|douanes?|droits de douane|exportations?|importations?|commerce exterieur)\b/,
  fertilizer: /\b(phosphat\w*|fertili[sz]er\w*|potash|ammonia|urea|sulphur|sulfur|engrais|ocp)\b/,
  energy: /\b(oil|crude|opec|lng|gas prices?|natural gas|pipeline|refiner\w*|petrol\w*|petrole|gaz|solar power|wind farm|nuclear plant|electricity)\b/,
  metals: /\b(copper|iron ore|alumini?um|nickel|cobalt|lithium|mining|mines?|rare earths?|steel|gold prices?|cuivre|acier)\b/,
  shipping: /\b(shipping|container ships?|tankers?|suez|hormuz|panama canal|red sea|freight|seafarers?|vessels?|maritime)\b/,
  health: /\b(outbreak|virus|vaccin\w*|cholera|ebola|measles|flu|epidemic|disease|epidemie|sante|hospital)\b/,
  climate: /\b(climate|emissions?|carbon|drought|heatwave|flood\w*|wildfires?|cyclone|hurricane|typhoon|secheresse|inondation\w*|climat\w*)\b/,
  tech: /\b(ai|artificial intelligence|chip\w*|semiconductors?|openai|nvidia|software|data cent(?:er|re)s?|robots?|intelligence artificielle)\b/,
  security: /\b(ransomware|malware|hackers?|cyber\w*|vulnerabilit\w*|data breach|zero-day)\b/,
  space: /\b(nasa|esa|satellites?|rocket|spacex|orbit|moon|mars|astronauts?|asteroid)\b/,
  business: /\b(economy|inflation|interest rates?|central bank|stocks?|shares|tariffs?|trade deal|gdp|bourse|economie)\b/,
};
export const topicsOf = (title, own) => [...new Set([own, ...Object.entries(TOPIC_WORDS).filter(([, re]) => re.test(fold(title))).map(([k]) => k)])];

const hash = (s) => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

export function groupStories(items, places = []) {
  const docs = items.map((it) => ({ it, w: [...new Set(words(it.title))], time: +new Date(it.date) })).filter((d) => d.w.length > 1);
  const df = new Map();
  for (const d of docs) for (const w of d.w) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w) => Math.log(1 + docs.length / df.get(w));
  for (const d of docs) d.norm = Math.sqrt(d.w.reduce((s, w) => s + idf(w) ** 2, 0));
  docs.sort((a, b) => a.time - b.time);
  const index = new Map(), groups = [];
  for (const d of docs) {
    const scores = new Map();
    for (const w of d.w) for (const o of index.get(w) ?? []) {
      const s = scores.get(o) ?? { dot: 0, n: 0 };
      s.dot += idf(w) ** 2; s.n++; scores.set(o, s);
    }
    let best = null, top = 0;
    for (const [o, s] of scores) {
      if (d.time - o.time > 60 * 36e5 || o.it.lang !== d.it.lang) continue;
      const sim = s.dot / (d.norm * o.norm);
      if (s.n >= 3 && sim >= 0.42 && sim > top) { top = sim; best = o; }
    }
    if (best) { d.g = best.g; d.g.push(d); } else { d.g = [d]; groups.push(d.g); }
    for (const w of d.w) { if (!index.has(w)) index.set(w, []); index.get(w).push(d); }
  }
  return groups.map((g) => {
    const shared = (d) => g.reduce((s, o) => s + (o === d ? 0 : d.w.filter((w) => o.w.includes(w)).length / d.w.length), 0);
    const lead = g.length < 3 ? g[g.length - 1] : [...g].sort((a, b) => shared(b) - shared(a))[0];
    const seen = new Set();
    const by = [...g].sort((a, b) => b.time - a.time).filter((d) => !seen.has(d.it.site) && seen.add(d.it.site)).map((d) => ({ site: d.it.site, from: d.it.from, title: d.it.title, url: d.it.url, date: d.it.date }));
    const text = [...new Set(g.map((d) => d.it.title))].join(' . ');
    const where = [...findCountries(lead.it.title), ...findCountries(text)].filter((c, i, l) => l.indexOf(c) === i).slice(0, 4);
    return {
      id: hash(g[0].it.url), title: lead.it.title, lang: lead.it.lang, date: by[0].date, topics: [...new Set(g.flatMap((d) => topicsOf(d.it.title, d.it.topic)))],
      where, spots: places.filter((p) => mentions(text, p)).map((p) => p.id).slice(0, 3), by, nations: new Set(by.map((b) => b.from)).size,
    };
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
}

// Adds fresh headlines to stories that are already grouped, without renaming any of them.
export function joinStories(stories, items, places = []) {
  const known = new Set(stories.flatMap((s) => s.by.map((b) => b.url))), seen = new Set();
  const groups = groupStories(items.filter((n) => !known.has(n.url) && !seen.has(n.url) && seen.add(n.url)), places);
  const list = stories.map((s) => ({ ...s })), bags = list.map((s) => new Set(words(s.title))), df = new Map();
  for (const b of bags) for (const w of b) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w) => Math.log(1 + list.length / (df.get(w) ?? 1)), size = (b) => Math.sqrt([...b].reduce((t, w) => t + idf(w) ** 2, 0));
  let fresh = 0;
  for (const g of groups) {
    const w = new Set(words(g.title)); let best = null, top = 0;
    bags.forEach((b, i) => {
      if (list[i].lang !== g.lang || Math.abs(new Date(g.date) - new Date(list[i].date)) > 60 * 36e5) return;
      const both = [...w].filter((x) => b.has(x)); if (both.length < 3) return;
      const sim = both.reduce((t, x) => t + idf(x) ** 2, 0) / (size(w) * size(b)); if (sim >= 0.42 && sim > top) { top = sim; best = list[i]; }
    });
    if (!best) { list.push(g); fresh++; continue; }
    const more = g.by.filter((b) => !best.by.some((x) => x.site === b.site)); if (!more.length) continue;
    best.by = [...more, ...best.by].sort((a, b) => (a.date < b.date ? 1 : -1)); best.date = best.by[0].date; best.nations = new Set(best.by.map((b) => b.from)).size;
    best.topics = [...new Set([...best.topics, ...g.topics])];
  }
  return { stories: list.sort((a, b) => (a.date < b.date ? 1 : -1)), fresh };
}

const VAGUE = new Set(['strait', 'port', 'mine', 'mines', 'anchorage', 'complex', 'bay', 'sample', 'field', 'campus', 'plant', 'farm', 'tank', 'los', 'angeles', 'long', 'beach', 'basin', 'delaware', 'aurora', 'abilene', 'mount', 'pleasant', 'silver', 'peak', 'chemical', 'dead', 'sea', 'pond', 'potash', 'memphis', 'istanbul', 'singapore', 'gibraltar', 'island', 'aluminium', 'bahrain', 'jebel', 'ali', 'new', 'wale', 'dalle']);
export function mentions(text, place) {
  const t = ` ${fold(text).replace(/[^\p{L}\d]+/gu, ' ')} `;
  const full = fold(place.name).replace(/[^\p{L}\d]+/gu, ' ').trim();
  if (t.includes(` ${full} `)) return true;
  return words(place.name).filter((w) => w.length > 4 && !VAGUE.has(w)).some((w) => t.includes(` ${w} `));
}

// How much a story matters: how many outlets and countries carry it, and how fresh it is.
export const weight = (s, now = Date.now()) => (s.by.length + 1.5 * (s.nations - 1) + 0.5) * Math.exp(-(now - new Date(s.date)) / (26 * 36e5));

export function searchStories(stories, query, { limit = 8, countries = findCountries(query) } = {}) {
  const names = new Set(countries.flatMap((c) => words(c)));
  const q = [...new Set(words(query))].filter((w) => !names.has(w) && !ASK.has(w) && !findCountries(w).length);
  const docs = stories.map((s) => new Set(words(`${s.title} ${s.by.map((b) => b.title).join(' ')}`)));
  const idf = Object.fromEntries(q.map((w) => [w, Math.log(1 + stories.length / (1 + docs.filter((d) => d.has(w)).length))]));
  return stories.map((s, i) => {
    const hit = q.filter((w) => docs[i].has(w) || (w.length > 5 && [...docs[i]].some((x) => x.length > 5 && (x.startsWith(w) || w.startsWith(x)))));
    const place = countries.length ? countries.filter((c) => s.where.includes(c)).length / countries.length : 0;
    if ((q.length && !hit.length) || (countries.length && !place) || (!q.length && !countries.length)) return null;
    const cover = q.length ? hit.length / q.length : 1;
    if (q.length > 2 && cover < 0.5) return null;
    return { s, score: (hit.reduce((t, w) => t + idf[w], 0) + place * 3) * cover * (0.6 + Math.min(1, weight(s) / 6)) };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.s);
}
const ASK = new Set('tell show give me happening happen happened going headline actualite actualites nouvelle nouvelles info infos quoi neuf quelles quelle quel dernieres derniere passe today aujourd hui recent recently situation find anything something know story explain does do did are there any'.split(' ').map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)));
