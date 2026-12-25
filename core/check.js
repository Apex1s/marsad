// Accepts a sentence written by a language model only if the source text supports it.
import { fold, words } from './stories.js';
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, hundred: 100 };
const nums = (s) => [...(s.replace(/(\d)[,\s\u202f\u00a0](?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number), ...fold(s).split(/[^a-z]+/).map((w) => NUM[w]).filter(Boolean)];
export function supported(sentence, source) {
  const have = nums(source);
  if (!nums(sentence).every((n) => have.some((h) => Math.abs(h - n) < 1e-9 || Math.round(h) === n))) return false;
  const src = ` ${fold(source).replace(/[^\p{L}\d]+/gu, ' ')} `;
  // Names must come from the source. The first word is checked too unless it is an ordinary word.
  const names = [...sentence.matchAll(/(?<![\p{L}])(\p{Lu}[\p{L}'’-]+)/gu)].map((m) => ({ w: m[1].replace(/['’]s?$/, ''), first: m.index === 0 }));
  for (const { w, first } of names) for (const part of fold(w).split(/['’-]/)) if (part.length > 2 && !first && !src.includes(` ${part}`) && !src.includes(` ${part.slice(0, 5)}`)) return false;
  const mine = [...new Set(words(sentence))], theirs = new Set(words(source));
  const near = (w) => theirs.has(w) || (w.length > 4 && [...theirs].some((t) => t.length > 4 && t.slice(0, 5) === w.slice(0, 5)));
  return mine.length >= 3 && mine.filter(near).length >= Math.max(2, mine.length * 0.45);
}
// True when the sentence copies a long run of words from the source.
export function copies(sentence, source, run = 12) {
  const a = fold(sentence).split(/[^\p{L}\d]+/u).filter(Boolean), b = ` ${fold(source).split(/[^\p{L}\d]+/u).filter(Boolean).join(' ')} `;
  for (let i = 0; i + run <= a.length; i++) if (b.includes(` ${a.slice(i, i + run).join(' ')} `)) return true;
  return false;
}
