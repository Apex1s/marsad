// Wikipedia's day pages, read into events. The job reads the last days, the browser any day in the past.
import { clean } from './rss.js';
import { findCountries } from './names.js';
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const unwiki = (s) => clean(s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{(?:nowrap|lang\|[a-z]+)\|([^{}]*)\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, ''));
export function readDiary(wikitext, date) {
  const out = [], path = []; let cat = '';
  for (const line of wikitext.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const head = /^'''(.+?)'''\s*$/.exec(line.trim()) ?? /^;\s*(.+)$/.exec(line.trim());
    if (head) { cat = unwiki(head[1]); path.length = 0; continue; }
    const m = /^(\*+)\s*(.+)$/.exec(line); if (!m || !cat) continue;
    const depth = m[1].length, links = [...m[2].matchAll(/\[(https?:\/\/[^\s\]]+)\s+\(?([^\]]*?)\)?\]/g)];
    const said = unwiki(m[2].replace(/\[https?:\/\/[^\]]*\]/g, ''));
    path.length = depth - 1;
    if (!links.length) { path[depth - 1] = said; continue; }
    if (said.length < 25) continue;
    const topic = path.filter(Boolean).at(-1) ?? '';
    out.push({ date, cat, topic, text: said.slice(0, 420), url: links[0][1], site: unwiki(links[0][2]).replace(/[()]/g, ''), where: findCountries(`${said} ${topic}`).slice(0, 4) });
  }
  return out;
}
export const dayPage = (iso) => { const d = new Date(iso); return `Portal:Current events/${d.getUTCFullYear()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
export const pagesUrl = (names) => `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&formatversion=2&format=json&origin=*&titles=${encodeURIComponent(names.join('|'))}`;
