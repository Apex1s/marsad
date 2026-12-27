// Files other programs can subscribe to: an alert feed for any news reader, and a launch calendar.
import fs from 'node:fs/promises';
import path from 'node:path';
import { METHODS, format } from '../core/measure.js';
import { weight } from '../core/stories.js';
import { countryName } from '../core/names.js';
const SITE = 'https://apex1s.github.io/marsad/';
const x = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const ics = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\s+/g, ' ');
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

const feed = (title, about, items) => `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${x(title)}</title><link>${SITE}</link><description>${x(about)}</description>${items.map((a) => `<item><title>${x(a.title)}</title><link>${x(a.url)}</link><guid isPermaLink="false">${x(a.id)}</guid><pubDate>${new Date(a.date).toUTCString()}</pubDate><description>${x(a.text)}</description></item>`).join('')}</channel></rss>\n`;
export const TOPIC_FEEDS = { geopolitics: 'Geopolitics', trade: 'Trade', law: 'Law', business: 'Economy', energy: 'Energy', metals: 'Metals', fertilizer: 'Fertilizer', shipping: 'Shipping', tech: 'Tech and AI', climate: 'Climate', health: 'Health', security: 'Cyber security' };
export const storyItem = (s) => { const b = s.by.find((o) => o.title === s.title) ?? s.by[0]; return { id: s.id, title: s.title, url: b.url, date: s.date, text: `${s.line ? `${s.line} ` : ''}${s.by.length === 1 ? `Only ${b.site}` : `${s.by.length} outlets in ${s.nations} ${s.nations === 1 ? 'country' : 'countries'}: ${s.by.slice(0, 6).map((o) => o.site).join(', ')}`}.` }; };

export async function publish({ out, trackers, state, data, watch = {}, news = null }) {
  if (news) {
    const dir = path.join(out, 'feeds'); await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir, { recursive: true });
    const list = news.stories.filter((s) => !s.topics.includes('sport')).sort((a, b) => weight(b) - weight(a)), lands = {};
    for (const s of list) for (const w of s.where.slice(0, 2)) (lands[w] ??= []).push(s);
    const put = (name, title, l) => fs.writeFile(path.join(dir, `${name}.xml`), feed(`Marsad: ${title}`, `Stories on ${title}, grouped from many outlets, most covered first`, l.slice(0, 25).map(storyItem)));
    await Promise.all([put('top', 'top stories', list), ...Object.entries(lands).filter(([c]) => countryName(c)).map(([c, l]) => put(c, countryName(c), l)), ...Object.entries(TOPIC_FEEDS).map(([k, n]) => put(k, n, list.filter((s) => s.topics.includes(k))))]);
    // A small file for alerts on a phone or computer: what several outlets carry, and red alerts.
    await fs.writeFile(path.join(out, 'flash.json'), JSON.stringify({ asof: news.asof, stories: list.filter((s) => s.by.length >= 3 && Date.now() - new Date(s.date) < 864e5).slice(0, 80).map((s) => ({ id: s.id, title: s.title, n: s.by.length, where: s.where })), red: (data.hazards ?? []).filter((h) => h.level === 'Red').map((h) => ({ id: h.url, title: `${h.kind}: ${h.title}` })) }));
  }
  const alerts = [
    ...(state.events ?? []).map((e) => { const p = trackers.find((t) => t.id === e.id); return p && { id: `${e.id}-${e.date}`, title: `${p.name}: ${format(p.method, e.value)}, usually ${format(p.method, e.typical)}`, text: `${METHODS[p.method].label}. ${METHODS[p.method].says}.`, url: `${SITE}#place=${p.id}`, date: e.date }; }).filter(Boolean),
    ...(data.hazards ?? []).filter((h) => h.level === 'Red').map((h) => ({ id: h.url, title: `${h.kind}: ${h.title}`, text: h.country, url: h.url, date: h.date })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 50);
  await fs.writeFile(path.join(out, 'alerts.xml'), feed('Marsad alerts', 'Unusual satellite readings and red disaster alerts', alerts));
  const days = (watch.ahead ?? []).filter((e) => e.kind !== 'closed').map((e) => ['BEGIN:VEVENT', `UID:${e.date}-${ics(e.title).replace(/\W+/g, '').slice(0, 60)}@marsad`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `SUMMARY:${ics(e.title)}`, `URL:${e.url}`, 'END:VEVENT'].join('\r\n'));
  await fs.writeFile(path.join(out, 'ahead.ics'), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marsad//Ahead//EN', 'X-WR-CALNAME:World calendar', ...days, 'END:VCALENDAR', ''].join('\r\n'));
  const events = (data.launches ?? []).map((l) => ['BEGIN:VEVENT', `UID:${stamp(l.date)}-${ics(l.name).replace(/\W+/g, '')}@marsad`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(l.date)}`, `SUMMARY:${ics(`${l.sure ? '' : '(to confirm) '}${l.name}`)}`, `LOCATION:${ics(l.pad)}`, 'END:VEVENT'].join('\r\n'));
  await fs.writeFile(path.join(out, 'launches.ics'), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marsad//Launches//EN', 'X-WR-CALNAME:Rocket launches', ...events, 'END:VCALENDAR', ''].join('\r\n'));
}
