// One checked sentence per important story, in English and French.
// NVIDIA Nemotron writes from the outlets' own words. A sentence that adds, reverses or overstates anything is dropped.
import { weight } from '../core/stories.js';
import { supported, copies, sameFigures, tooManyFigures } from '../core/check.js';
import { withModel, MODELS } from './models.mjs';

const AFRICA = ['MAR', 'DZA', 'TUN', 'LBY', 'EGY', 'MRT', 'SEN', 'MLI', 'NER', 'NGA', 'GHA', 'CIV', 'BFA', 'TCD', 'CMR', 'COD', 'RWA', 'UGA', 'KEN', 'TZA', 'ETH', 'SOM', 'SDN', 'SSD', 'MOZ', 'ZMB', 'ZWE', 'AGO', 'ZAF', 'MDG'];
export const SECTIONS = [
  ['World', 'Monde', (s) => s.by.length > 1 && s.topics.includes('world'), 7],
  ['Morocco and Africa', 'Maroc et Afrique', (s) => s.where.slice(0, 2).some((c) => AFRICA.includes(c)), 6],
  ['Economy, energy and trade', 'Économie, énergie et commerce', (s) => s.topics.some((t) => ['business', 'energy', 'metals', 'shipping', 'fertilizer', 'trade'].includes(t)), 7],
  ['Law and diplomacy', 'Droit et diplomatie', (s) => s.topics.some((t) => ['law', 'geopolitics'].includes(t)), 5],
  ['Science and technology', 'Sciences et technologies', (s) => s.topics.some((t) => ['tech', 'science', 'space', 'security', 'health', 'climate'].includes(t)), 6],
];
const CHECK = 'You check a sentence against its source. Answer true only if everything in the sentence is stated in the source. Answer false if it turns a plan, a claim or a possibility into something that happened, adds a cause, swaps who did what to whom, or adds any detail.';
const yes = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] };
const tidy = (t) => t.replace(/\s+/g, ' ').replace(/[\s{}[\]"]+$/, '').trim();
// A greeting or “the article says” tells the reader nothing.
const empty = (t) => /^(the|this) (article|text|story|piece|author|report)\b|^(greetings|welcome|hello)\b/i.test(t);
const line = (max) => ({ type: 'object', properties: { sentence: { type: 'string', maxLength: max } }, required: ['sentence'] });

export function choose(stories, limit) {
  const pick = new Map(), add = (list, n) => list.slice(0, n).forEach((s) => pick.set(s.id, s));
  const ranked = stories.filter((s) => s.lang === 'en' && !s.topics.includes('sport')).sort((a, b) => weight(b) - weight(a));
  for (const [, , fits, n] of SECTIONS) add(ranked.filter(fits), n + 2);
  add(ranked.filter((s) => s.where.includes('MAR')), 6);
  for (const t of ['fertilizer', 'energy', 'shipping', 'metals', 'tech', 'health', 'climate']) add(ranked.filter((s) => s.topics.includes(t)), 3);
  add(ranked, 24);
  return [...pick.values()].slice(0, limit);
}

export async function writeLines(news, texts, old, most, minutes = 9) {
  const end = Date.now() + minutes * 6e4, late = (part) => Date.now() > end - minutes * 6e4 * part;
  // On the first pass old lines are carried over. On the writing pass they are already in place.
  const before = new Map((old?.stories ?? []).filter((s) => s.line || s.no).map((s) => [s.id, s]));
  const source = (s) => [...new Set(s.by.slice(0, 5).flatMap((b) => [b.title, (texts.get(b.url) ?? '').slice(0, 320)]))].filter(Boolean).join(' | ');
  // A line is kept while its story still leads with the same headline. Tolls and outcomes change, and so must the line.
  for (const s of news.stories) { const w = before.get(s.id); if (w && w.title === s.title) for (const k of ['line', 'fr', 'no', 'non']) if (w[k]) s[k] = w[k]; }
  const todo = choose(news.stories, 70).filter((s) => !s.line && !s.no).slice(0, most);
  let kept = 0, dropped = 0;
  const fresh = new Set();
  if (todo.length) await withModel('writer', async (ask) => {
    for (const s of todo) {
      if (late(0.45)) break;
      const facts = source(s);
      try {
        const { sentence } = await ask('You are a careful news editor. From the outlets\' words below, write ONE plain English sentence of at most 28 words, in your own words, saying what happened, where and to whom. Keep the time as given: if something is planned, possible or claimed, say so and say by whom. Never add a cause, an opinion, a date, a number or a detail that is not given. If the text is a comment or a feature rather than an event, say what it is about.', facts, line(280), 120);
        const t = tidy(sentence);
        const why = empty(t) ? 'empty' : tooManyFigures(t, s.by.map((b) => b.title).join(' | ')) ? 'too many figures' : !supported(t, facts) ? 'unsupported' : copies(t, facts) ? 'copied' : !(await ask(CHECK, `Source: ${facts}\n\nSentence: ${t}`, yes, 20)).ok ? 'not confirmed' : '';
        if (why) { s.no = 1; dropped++; console.log(`line dropped (${why}): ${t}`); } else { s.line = t; fresh.add(s.id); kept++; }
      } catch (e) { console.log(`line failed: ${e.message}`); }
    }
  });
  const french = choose(news.stories, 70).filter((s) => s.line && !s.fr && !s.non).slice(0, most + 10);
  let done = 0;
  if (french.length) await withModel('translator', async (ask) => {
    // New lines first: they are not shown before the second model has agreed.
    for (const s of french.sort((a, b) => fresh.has(b.id) - fresh.has(a.id))) {
      if (late(0)) break;
      try {
        // A second model, from another maker, must agree with each new line.
        if (fresh.has(s.id) && !(await ask(CHECK, `Source: ${source(s)}\n\nSentence: ${s.line}`, yes, 20)).ok) { console.log(`line dropped (second model): ${s.line}`); delete s.line; s.no = 1; fresh.delete(s.id); kept--; dropped++; continue; }
        fresh.delete(s.id);
        const { sentence } = await ask('Translate this news sentence into correct, natural French, as a French newspaper would write it. Keep every name, number and nuance. Translate the meaning, not word for word: a truce is une trêve, retaliation is des représailles, to ban is interdire.', s.line, line(420), 180);
        const t = tidy(sentence);
        const ok = sameFigures(s.line, t) && (await ask('Compare an English sentence with its French translation. Answer true only if the French says exactly the same thing, with the same people doing the same things to the same people, at the same time, in correct French.', `English: ${s.line}\n\nFrench: ${t}`, yes, 20)).ok;
        if (ok) { s.fr = t; done++; } else { s.non = 1; console.log(`translation dropped: ${s.line} => ${t}`); }
      } catch (e) { console.log(`translation failed: ${e.message}`); }
    }
  });
  // Lines the second model had no time to read wait for the next run.
  for (const s of news.stories) if (fresh.has(s.id)) { delete s.line; kept--; }
  if (most) console.log(`lines: ${kept} written, ${dropped} dropped, ${done} translated, ${news.stories.filter((s) => s.line).length} in all`);
  news.writer = MODELS.writer.name; news.translator = MODELS.translator.name;
  return { kept, dropped };
}

export function briefing(news) {
  const used = new Set();
  const sections = SECTIONS.map(([name, nom, fits, n]) => ({ name, nom, ids: news.stories.filter((s) => s.line && !used.has(s.id) && !s.topics.includes('sport') && fits(s)).sort((a, b) => weight(b) - weight(a)).slice(0, n).map((s) => { used.add(s.id); return s.id; }) })).filter((x) => x.ids.length);
  return { asof: new Date().toISOString(), sections };
}
