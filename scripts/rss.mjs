// Small RSS reader: enough for title, link and date.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const clean = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '')
  .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => (h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : NAMED[n] ?? m)).replace(/\s+/g, ' ').trim();
export function readFeed(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(([item]) => {
    const tag = (t) => clean(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`).exec(item)?.[1] ?? '');
    const when = new Date(tag('pubDate'));
    return { title: tag('title').slice(0, 200), url: tag('link'), date: Number.isNaN(+when) ? '' : when.toISOString() };
  }).filter((n) => n.title && n.date && /^https?:\/\//.test(n.url));
}
