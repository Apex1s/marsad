// Accepts a sentence written by a language model only if the source text supports it.
import { fold, words } from './stories.js';
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, hundred: 100 };
const nums = (s) => [...(s.replace(/(\d)[,\s\u202f\u00a0](?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number), ...fold(s).split(/[^a-z]+/).map((w) => NUM[w]).filter(Boolean)];
// “To sign” is not “signed”: something announced must not be told as done.
export function sameTense(sentence, source) {
  const said = fold(sentence), src = fold(source);
  for (const [, verb] of src.matchAll(/\b(?:to|will|could|may|might|would|should|plans to|set to) ([a-z]{3,})\b/g)) {
    const past = [`${verb}ed`, `${verb}d`, verb.replace(/y$/, 'ied'), `${verb}${verb.at(-1)}ed`, IRREGULAR[verb]].filter((w) => w && w !== verb);
    for (const w of past) if (new RegExp(`\\b${w}\\b`).test(said) && !new RegExp(`\\b${w}\\b`).test(src)) return false;
  }
  return true;
}
const IRREGULAR = { ban: 'banned', cut: 'has cut', buy: 'bought', sell: 'sold', build: 'built', send: 'sent', give: 'gave', take: 'took', make: 'made', begin: 'began', leave: 'left', meet: 'met', win: 'won', lose: 'lost', pay: 'paid', hold: 'held', withdraw: 'withdrew', strike: 'struck', go: 'went', become: 'became', bring: 'brought', rise: 'rose', fall: 'fell', lead: 'led', keep: 'kept', find: 'found', spend: 'spent' };
// A cause may be repeated, never added.
const sameCause = (sentence, source) => !/\b(creat(?:e|ed|es|ing)|caus(?:e|ed|es|ing)|due to|because|as a result|resulting|leading to|led to|triggering|triggered|prompting|prompted)\b/.test(fold(sentence))
  || /\b(creat\w*|caus\w*|due to|because|result\w*|lead\w*|led|over|after|amid|as|trigger\w*|prompt\w*|spark\w*|follow\w*|from)\b/.test(fold(source).replace(/\beven as\b/g, ' '));
export function supported(sentence, source) {
  const have = nums(source);
  if (!nums(sentence).every((n) => have.some((h) => Math.abs(h - n) < 1e-9 || Math.round(h) === n))) return false;
  if (!sameTense(sentence, source) || !sameCause(sentence, source)) return false;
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
// A translation must carry the same numbers, both ways. Words for small numbers count in both languages.
const FR = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, douzaine: 12, cent: 100 };
export function sameFigures(english, french) {
  const digits = (s) => (s.replace(/(\d)[,.\s\u202f\u00a0](?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1.').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  const a = digits(english), b = digits(french);
  const spoken = (s, book) => fold(s).split(/[^a-z]+/).map((w) => book[w]).filter(Boolean);
  const all = [...a, ...spoken(english, NUM)], tous = [...b, ...spoken(french, FR)];
  return a.every((n) => tous.includes(n)) && b.every((n) => all.includes(n));
}
// Small models mix up figures when there are many. At most one may come from outside the headlines.
export const tooManyFigures = (sentence, headlines) => { const h = nums(headlines); return new Set(nums(sentence).filter((n) => !h.includes(n))).size > 1; };
