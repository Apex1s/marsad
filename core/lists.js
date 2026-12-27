// Looks a name up in the public sanctions lists of the United States, the European Union, the United Kingdom and the United Nations.
const LETTER = { ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' };
export const letters = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[øłđßæœı]/g, (c) => LETTER[c]).replace(/['’`.]/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
// Words that many company names share say nothing on their own.
const COMMON = new Set('co company ltd limited llc inc corp corporation gmbh sa sarl srl spa ag plc fze fzc fzco jsc ojsc pjsc cjsc oao ooo zao ao pte pvt bv nv kg the of and for de la el al bin ben ibn abu trading general international group holding holdings industries industrial import export shipping bank national'.split(' '));
function close(a, b) {
  if (a === b) return 1;
  if (a.length > 3 && b.startsWith(a)) return 0.85;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return 0;
  let i = 0, j = 0, miss = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++miss > 1) return 0; if (a.length > b.length) i++; else if (b.length > a.length) j++; else if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else { i++; j++; } }
  return miss + (a.length - i) + (b.length - j) <= 1 ? 0.8 : 0;
}
export function searchNames(rows, query, limit = 30) {
  const q = [...new Set(letters(query).split(' ').filter(Boolean))], key = q.filter((w) => !COMMON.has(w)), must = key.length ? key : q;
  if (!must.join('').length || must.join('').length < 3) return [];
  const out = [];
  for (const r of rows) {
    let best = 0, by = '';
    for (const name of [r.name, ...r.also]) {
      const w = letters(name).split(' ');
      let sum = 0; for (const x of must) { let top = 0; for (const y of w) { const c = close(x, y); if (c > top) top = c; if (top === 1) break; } if (!top) { sum = 0; break; } sum += top; }
      if (!sum) continue;
      const own = w.filter((x) => !COMMON.has(x)).length || 1, score = (sum / must.length) * (0.55 + 0.45 * Math.min(1, must.length / own));
      if (score > best) { best = score; by = name; }
    }
    if (best) out.push({ ...r, score: best, by });
  }
  return out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}
export const KIND = { p: 'Person', e: 'Organisation', s: 'Ship', a: 'Aircraft' };
export const readLists = (file) => file.rows.map(([l, kind, name, why, where, born, also]) => ({ list: file.lists[l], kind, name, why: file.why[why], where, born, also: also ? also.split('|') : [] }));
