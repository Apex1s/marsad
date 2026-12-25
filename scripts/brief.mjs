// The daily briefing. NVIDIA Nemotron 3 Nano 4B, an open model, runs on the job's own processor through llama.cpp.
// It only rewrites reported facts: every sentence names its story and is checked against it, or it is dropped.
import { weight } from '../core/stories.js';
import { supported, copies } from '../core/check.js';
import { METHODS, format } from '../core/measure.js';
const API = process.env.LLM_URL ?? 'http://127.0.0.1:8080';
export const MODEL = 'NVIDIA Nemotron 3 Nano 4B';

const SECTIONS = [
  ['World', (s) => s.by.length > 1 && s.topics.includes('world'), 7],
  ['Morocco and Africa', (s) => s.where.slice(0, 2).some((c) => ['MAR', 'DZA', 'TUN', 'EGY', 'SEN', 'NGA', 'KEN', 'ZAF', 'ETH', 'SDN', 'COD', 'GHA', 'CIV', 'MLI', 'LBY'].includes(c)), 5],
  ['Economy, energy and trade', (s) => s.topics.some((t) => ['business', 'energy', 'metals', 'shipping', 'fertilizer'].includes(t)), 6],
  ['Science and technology', (s) => s.topics.some((t) => ['tech', 'science', 'space', 'security', 'health', 'climate'].includes(t)), 5],
];
async function ask(system, user, schema, max) {
  const r = await fetch(`${API}/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(9 * 60e3),
    body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.2, max_tokens: max, chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_schema', json_schema: { name: 'answer', schema } } }),
  });
  if (!r.ok) throw new Error(`model answered ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return JSON.parse((await r.json()).choices[0].message.content.replace(/^[\s\S]*<\/think>/, ''));
}
const write = async (system, user, n) => (await ask(system, user, { type: 'object', properties: { lines: { type: 'array', minItems: 1, maxItems: n, items: { type: 'object', properties: { story: { type: 'integer' }, sentence: { type: 'string', maxLength: 260 } }, required: ['story', 'sentence'] } } }, required: ['lines'] }, 900)).lines;
// A second look by the same model, with only one question to answer.
const confirm = async (sentence, facts) => (await ask(
  'You check a sentence against its source. Answer true only if every part of the sentence is stated in the source. Answer false if the sentence turns a plan, a claim or a possibility into something that happened, adds a cause, changes who did what, or adds any detail.',
  `Source: ${facts}\n\nSentence: ${sentence}`, { type: 'object', properties: { stated: { type: 'boolean' } }, required: ['stated'] }, 20)).stated === true;
export async function brief({ news, texts, state, places }) {
  const used = new Set(), sections = [];
  let kept = 0, dropped = 0;
  for (const [name, fits, n] of SECTIONS) {
    const list = news.stories.filter((s) => s.lang === 'en' && !used.has(s.id) && !s.topics.includes('sport') && fits(s)).sort((a, b) => weight(b) - weight(a)).slice(0, n);
    if (!list.length) continue;
    const facts = list.map((s) => [...new Set(s.by.slice(0, 4).flatMap((b) => [b.title, (texts.get(b.url) ?? '').slice(0, 300)]))].filter(Boolean).join(' | '));
    const lines = [];
    try {
      const t = Date.now();
      const got = await write(
        'You are a careful news editor. For each numbered story write ONE plain sentence of at most 28 words, in your own words, saying what happened, where and to whom. Keep the time as given: if something is planned, announced or possible, say so, and never write it as done. Use only facts given for that story. Never add causes, opinions, dates or numbers that are not given. Keep who said what: if it is a claim, say who claims it. Return the story number with each sentence.',
        list.map((s, i) => `Story ${i + 1}: ${facts[i]}`).join('\n\n'), list.length);
      for (const { story, sentence } of got) {
        const s = list[story - 1], line = sentence?.replace(/\s+/g, ' ').trim();
        if (!s || !line || lines.some((l) => l.id === s.id)) continue;
        if (supported(line, facts[story - 1]) && !copies(line, facts[story - 1]) && await confirm(line, facts[story - 1])) { lines.push({ id: s.id, text: line }); used.add(s.id); kept++; } else { dropped++; console.log(`brief dropped: ${line}`); }
      }
      console.log(`brief ${name}: ${lines.length} of ${list.length}, ${Math.round((Date.now() - t) / 1000)} s`);
    } catch (e) { console.log(`brief ${name}: ${e.message}`); }
    if (lines.length) sections.push({ name, lines });
  }
  if (!sections.length) throw new Error('nothing usable was written');
  const seen = (state.events ?? []).slice(0, 4).map((e) => { const p = places.find((x) => x.id === e.id); return { place: p.id, text: `${p.name}: ${METHODS[p.method].label.toLowerCase()} ${format(p.method, e.value)}, usually ${format(p.method, e.typical)}.` }; });
  return { asof: new Date().toISOString(), model: MODEL, sections, seen, kept, dropped };
}
