// Files other programs can subscribe to: an alert feed for any news reader, and a launch calendar.
import fs from 'node:fs/promises';
import path from 'node:path';
import { METHODS, format } from '../core/measure.js';
const SITE = 'https://apex1s.github.io/marsad/';
const x = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const ics = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\s+/g, ' ');
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

export async function publish({ out, trackers, state, data, watch = {} }) {
  const alerts = [
    ...(state.events ?? []).map((e) => { const p = trackers.find((t) => t.id === e.id); return p && { id: `${e.id}-${e.date}`, title: `${p.name}: ${format(p.method, e.value)}, usually ${format(p.method, e.typical)}`, text: `${METHODS[p.method].label}. ${METHODS[p.method].says}.`, url: `${SITE}#place=${p.id}`, date: e.date }; }).filter(Boolean),
    ...(data.hazards ?? []).filter((h) => h.level === 'Red').map((h) => ({ id: h.url, title: `${h.kind}: ${h.title}`, text: h.country, url: h.url, date: h.date })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 50);
  await fs.writeFile(path.join(out, 'alerts.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Marsad alerts</title><link>${SITE}</link><description>Unusual satellite readings and red disaster alerts</description>${alerts.map((a) => `<item><title>${x(a.title)}</title><link>${x(a.url)}</link><guid isPermaLink="false">${x(a.id)}</guid><pubDate>${new Date(a.date).toUTCString()}</pubDate><description>${x(a.text)}</description></item>`).join('')}</channel></rss>\n`);
  const days = (watch.ahead ?? []).filter((e) => e.kind !== 'closed').map((e) => ['BEGIN:VEVENT', `UID:${e.date}-${ics(e.title).replace(/\W+/g, '').slice(0, 60)}@marsad`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `SUMMARY:${ics(e.title)}`, `URL:${e.url}`, 'END:VEVENT'].join('\r\n'));
  await fs.writeFile(path.join(out, 'ahead.ics'), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marsad//Ahead//EN', 'X-WR-CALNAME:World calendar', ...days, 'END:VCALENDAR', ''].join('\r\n'));
  const events = (data.launches ?? []).map((l) => ['BEGIN:VEVENT', `UID:${stamp(l.date)}-${ics(l.name).replace(/\W+/g, '')}@marsad`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(l.date)}`, `SUMMARY:${ics(`${l.sure ? '' : '(to confirm) '}${l.name}`)}`, `LOCATION:${ics(l.pad)}`, 'END:VEVENT'].join('\r\n'));
  await fs.writeFile(path.join(out, 'launches.ics'), ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Marsad//Launches//EN', 'X-WR-CALNAME:Rocket launches', ...events, 'END:VCALENDAR', ''].join('\r\n'));
}
