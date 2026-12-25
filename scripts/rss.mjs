// Small reader for RSS, RDF and Atom: title, link, date and the publisher's own short description.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç' };
const decode = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => { const c = h ? parseInt(h, 16) : d ? +d : 0; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : NAMED[n] ?? m; });
export const clean = (s) => decode(decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?[a-z!][^>]*>/gi, ' ').replace(/\s+/g, ' ').trim();
export const tagOf = (item, ...names) => {
  for (const t of names) { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i').exec(item); if (m) return clean(m[1]); }
  return '';
};
export const itemsOf = (xml) => [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].map((m) => m[0]);
export function readFeed(xml, now = Date.now()) {
  return itemsOf(xml).map((item) => {
    const when = new Date(tagOf(item, 'pubDate', 'published', 'dc:date', 'updated', 'a10:updated', 'date'));
    const link = tagOf(item, 'link') || decode(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/i.exec(item)?.[1] ?? /<link[^>]*href=["']([^"']+)/i.exec(item)?.[1] ?? '') || tagOf(item, 'guid');
    return { title: tagOf(item, 'title').slice(0, 220), url: link, date: Number.isNaN(+when) ? '' : new Date(Math.min(+when, now)).toISOString(), text: tagOf(item, 'description', 'summary', 'content').slice(0, 420) };
  }).filter((n) => n.title && n.date && /^https?:\/\//.test(n.url));
}
