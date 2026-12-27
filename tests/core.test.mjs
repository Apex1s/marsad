import { countrySigns, laneSigns, isFight } from '../core/signals.js';
import { readDiary, readElections, readRates, readTrade, unzipOne, readStata, codeBook } from '../scripts/watch.mjs';
import { wanted } from '../scripts/pics.mjs';
import { pictureName } from '../core/imagery.js';
import zlibTest from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boxAround } from '../core/geo.js';
import { readNpy } from '../core/npy.js';
import { groupPasses } from '../core/imagery.js';
import { describeOptical, compareOptical, coverOnBoth, findVessels } from '../core/analysis.js';
import { judge, METHODS } from '../core/measure.js';
import { readQuestion } from '../core/ask.js';
import { readFeed } from '../core/rss.js';
import { groupStories, joinStories, searchStories } from '../core/stories.js';
import { findCountries } from '../core/names.js';
import { supported, copies, sameFigures, tooManyFigures } from '../core/check.js';
import { numbersAgree, writeAnswer } from '../core/report.js';

const places = JSON.parse(fs.readFileSync(new URL('../data/trackers.json', import.meta.url)));
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

test('every tracker is complete and unique', () => {
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
  for (const p of places) {
    assert.ok(METHODS[p.method], p.id);
    assert.ok(Math.abs(p.lat) < 85 && Math.abs(p.lon) <= 180 && p.km >= 1 && p.km <= 20, p.id);
  }
});
test('a box is square on the ground', () => {
  const [w, s, e, n] = boxAround(60, 10, 5);
  assert.ok(Math.abs((e - w) * 111.32 * 0.5 - 10) < 0.05 && Math.abs((n - s) * 110.57 - 10) < 0.05);
});
test('reads NumPy arrays', () => {
  const head = "{'descr': '<u2', 'fortran_order': False, 'shape': (1, 2, 2), }".padEnd(117) + '\n';
  const b = new Uint8Array(10 + head.length + 8);
  b.set([0x93, 78, 85, 77, 80, 89, 1, 0, head.length, 0]); b.set(new TextEncoder().encode(head), 10);
  new Uint16Array(b.buffer, 10 + head.length, 4).set([1, 2, 3, 65535]);
  const r = readNpy(b.buffer);
  assert.deepEqual(r.shape, [1, 2, 2]); assert.deepEqual([...r.data], [1, 2, 3, 65535]);
});
test('tiles of one overpass are joined and reprocessed copies dropped', () => {
  const item = (id, datetime, tile) => ({ id, collection: 'x', properties: { datetime, platform: 'S2A', 's2:mgrs_tile': tile, 'eo:cloud_cover': 10 } });
  const p = groupPasses([item('a', '2026-01-05T10:00:00Z', 'T1'), item('b', '2026-01-05T10:00:20Z', 'T2'), item('c', '2026-01-05T10:00:00Z', 'T1'), item('d', '2026-01-02T10:00:00Z', 'T1')]);
  assert.equal(p.length, 2); assert.equal(p[0].items.length, 2);
});

function ground(date, edit) {
  const n = 100, size = n * n, bands = {};
  for (const [b, v] of Object.entries({ B03: 2000, B04: 2300, B08: 2800, B11: 3300, B12: 3000 })) bands[b] = Uint16Array.from({ length: size }, () => v + rnd() * 80);
  bands.SCL = new Uint16Array(size).fill(5);
  const s = { n, bands, valid: new Uint8Array(size).fill(1), date };
  edit?.(s, (x0, y0, w, h, set) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) for (const k in set) bands[k][y * n + x] = set[k]; });
  return s;
}
test('finds a new building and ignores a brighter day', () => {
  const a = ground('2026-01-01');
  const b = ground('2026-02-01', (s, paint) => { for (const k of ['B03', 'B04', 'B08', 'B11']) s.bands[k] = s.bands[k].map((v) => 1000 + (v - 1000) * 1.15); paint(20, 20, 20, 20, { B03: 5000, B04: 5200, B08: 5600, B11: 5000 }); });
  const r = compareOptical(a, b, describeOptical(a, 1), describeOptical(b, 1), 1);
  assert.ok(Math.abs(r.share - 0.04) < 0.002, `share ${r.share}`);
  const same = ground('2026-02-01');
  assert.equal(compareOptical(a, same, describeOptical(a, 1), describeOptical(same, 1), 1).share, 0);
});
test('cloud is left out instead of counted as change', () => {
  const a = ground('2026-01-01');
  const b = ground('2026-02-01', (s, paint) => paint(0, 0, 100, 30, { B03: 9000, B04: 9000, B08: 9000, B11: 6000, SCL: 9 }));
  const i = describeOptical(b, 1);
  assert.ok(Math.abs(i.clearShare - 0.7) < 1e-9);
  assert.equal(compareOptical(a, b, describeOptical(a, 1), i, 1).share, 0);
});
test('a frame that mostly changed is reported as mostly changed', () => {
  const green = ground('2025-01-01', (_, paint) => paint(0, 0, 100, 70, { B03: 1700, B04: 1450, B08: 4500, B11: 2600, SCL: 4 }));
  const dry = ground('2026-01-01');
  const a = describeOptical(green, 1), b = describeOptical(dry, 1);
  assert.ok(compareOptical(green, dry, a, b, 1).share > 0.65);
  const c = coverOnBoth(a, b, 1, 100);
  assert.ok(Math.abs(c.before.green - 2.8) < 0.01 && c.after.green === 0);
});
test('cloud on one date does not change the compared areas', () => {
  const sea = (_, paint) => paint(0, 0, 50, 100, { B03: 1600, B04: 1300, B08: 1100, B11: 1050, SCL: 6 });
  const x = ground('2025-01-01', (s, paint) => { sea(s, paint); paint(0, 0, 30, 100, { SCL: 9 }); }), y = ground('2026-01-01', sea);
  const c = coverOnBoth(describeOptical(x, 1), describeOptical(y, 1), 1, 100);
  assert.equal(c.before.water, c.after.water);
});
test('snowfall is not counted as change', () => {
  const a = ground('2026-01-01');
  const b = ground('2026-02-01', (s, paint) => paint(0, 0, 100, 40, { B03: 8000, B04: 8000, B08: 7500, B11: 1800, SCL: 11 }));
  assert.equal(compareOptical(a, b, describeOptical(a, 1), describeOptical(b, 1), 1).share, 0);
  const missed = ground('2026-02-01', (s, paint) => paint(0, 0, 100, 40, { B03: 8000, B04: 8000, B08: 7500, B11: 1800, SCL: 5 }));
  assert.equal(compareOptical(a, missed, describeOptical(a, 1), describeOptical(missed, 1), 1).share, 0);
});
test('measures water and flares', () => {
  const s = ground('2026-01-01', (_, paint) => { paint(0, 0, 50, 100, { B03: 1600, B04: 1300, B08: 1100, B11: 1050, SCL: 6 }); paint(70, 70, 2, 2, { B11: 7000, B12: 12000 }); });
  const d = describeOptical(s, 1);
  assert.ok(Math.abs(d.waterKm2 - 2) < 0.01); assert.equal(d.hotspots, 1);
});
test('counts ships at sea and not on land', () => {
  const n = 300, vv = Uint16Array.from({ length: n * n }, () => 50 + rnd() * 50), land = new Uint8Array(n * n);
  const ship = (x, y) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) vv[(y + j) * n + x + i] = 1500; };
  for (let y = 0; y < n; y++) for (let x = 0; x < 60; x++) { land[y * n + x] = 1; vv[y * n + x] = 400 + rnd() * 900; }
  [[100, 50], [150, 150], [250, 200], [200, 280], [20, 20]].forEach(([x, y]) => ship(x, y));
  assert.equal(findVessels({ n, bands: { vv }, valid: new Uint8Array(n * n).fill(1) }, land).count, 4);
});
test('no count when the radar pass misses the area', () => {
  const n = 50;
  assert.equal(findVessels({ n, bands: { vv: new Uint16Array(n * n) }, valid: new Uint8Array(n * n) }, new Uint8Array(n * n)).count, null);
});
test('unusual needs enough history and a real gap', () => {
  const h = (list) => list.map((value, i) => ({ value, date: `2026-01-${String(i + 1).padStart(2, '0')}` }));
  assert.equal(judge('vessels', h([20, 21])).state, 'new');
  assert.equal(judge('vessels', h([20, 22, 19, 21, 20, 23])).state, 'normal');
  assert.equal(judge('vessels', h([335, 340, 330, 336, 334, 305])).state, 'normal');
  assert.equal(judge('vessels', h([20, 22, 19, 21, 20, 55])).state, 'up');
  assert.equal(judge('vessels', h([20, 22, 19, 21, 20, 3])).state, 'down');
});
test('reads questions in English and French', () => {
  const T = '2026-12-24';
  const q = (t) => readQuestion(t, places, T);
  let r = q('Has activity at Jorf Lasfar changed since October?');
  assert.deepEqual([r.known[0].id, r.method, r.before, r.after], ['jorf-lasfar', 'change', '2026-10-01', T]);
  r = q('How many tankers near Hormuz this week versus last week');
  assert.deepEqual([r.known[0].id, r.method, r.before], ['hormuz', 'vessels', '2026-12-17']);
  r = q('Combien de navires à Tanger Med depuis 3 mois ?');
  assert.deepEqual([r.known[0].id, r.method, r.before], ['tanger-med', 'vessels', '2026-09-25']);
  r = q('Al Massira dam water between March 2022 and November 2024');
  assert.deepEqual([r.search, r.method, r.before, r.after], ['al massira', 'water', '2022-03-01', '2024-11-01']);
  assert.equal(r.searches[0], 'al massira dam');
  assert.equal(q('Flaring at Hassi Messaoud since 2024').before, '2024-01-01');
  assert.deepEqual(q('flaring at 30.45, 47.33 last month').coords, { lat: 30.45, lon: 47.33 });
});
test('text from a language model may not add numbers', () => {
  assert.ok(numbersAgree('About 5% changed by 24 December 2026', '5.4% of land changed, 24 December 2026'.replace('5.4', '5.0')));
  assert.ok(!numbersAgree('Output rose 12%', '5.4% changed'));
});
test('answers state the measured values', () => {
  const side = (date, value) => ({ date, value, clear: 1 });
  const a = writeAnswer({ place: { name: 'X' }, method: 'vessels', before: side('2026-01-01', 10), after: side('2026-02-01', 20), change: null });
  const quiet = (method, x, y) => writeAnswer({ place: { name: 'X' }, method, before: side('2026-01-01', x), after: side('2026-02-01', y), change: null }).headline;
  assert.match(quiet('water', 0, 0.01), /little difference/); assert.match(quiet('vessels', 15, 18), /little difference/); assert.match(quiet('water', 40, 12), /down/);
  assert.match(a.headline, /up/); assert.match(a.lines[0], /10 on 1 January 2026, 20 on 1 February 2026 \(\+100%\)/);
});
test('reads headlines and drops unsafe links', () => {
  const xml = `<rss><channel><title>Site</title><item><title><![CDATA[Ports &#8217;busy&#8217; & full]]></title><link>https://a.org/1</link><pubDate>Thu, 24 Dec 2026 10:00:00 +0000</pubDate></item>
    <item><title>Bad</title><link>javascript:alert(1)</link><pubDate>Thu, 24 Dec 2026 10:00:00 +0000</pubDate></item><item><title>No date</title><link>https://a.org/2</link></item></channel></rss>`;
  assert.deepEqual(readFeed(xml), [{ title: 'Ports ’busy’ & full', url: 'https://a.org/1', date: '2026-12-24T10:00:00.000Z', text: '' }]);
  const atom = '<feed><entry><title type="html">A &amp;lt;b&amp;gt;bold&amp;lt;/b&amp;gt; move</title><link rel="alternate" href="https://b.org/x?a=1&amp;b=2"/><updated>2026-12-24T10:00:00Z</updated><summary>Text</summary></entry></feed>';
  assert.deepEqual(readFeed(atom)[0], { title: 'A bold move', url: 'https://b.org/x?a=1&b=2', date: '2026-12-24T10:00:00.000Z', text: 'Text' });
});

const item = (title, site, from, h = 1, extra = {}) => ({ title, site, from, lang: 'en', topic: 'world', url: `https://x.org/${site}/${encodeURIComponent(title)}`, date: new Date(Date.now() - h * 36e5).toISOString(), ...extra });
const pool = [
  item('Powerful earthquake strikes northern Japan, tsunami warning issued', 'A', 'GBR', 5), item('Japan issues tsunami warning after powerful earthquake', 'B', 'QAT', 4), item('Tsunami warning in Japan after strong earthquake off northern coast', 'C', 'USA', 3),
  item('Morocco raises phosphate exports to Brazil', 'D', 'MAR', 6), item('Ships avoid Red Sea after new Houthi attack', 'E', 'USA', 7), item('Houthi attack in Red Sea forces ships to divert', 'F', 'SGP', 6),
  item('Central bank of Japan holds interest rates', 'G', 'JPN', 8), item('Séisme au Japon : alerte au tsunami', 'H', 'FRA', 3, { lang: 'fr' }), item('South Sudan peace talks resume in Nairobi', 'I', 'KEN', 9),
];
test('the same event from several outlets becomes one story', () => {
  const s = groupStories(pool);
  const quake = s.find((x) => /tsunami/i.test(x.title) && x.lang === 'en');
  assert.equal(quake.by.length, 3); assert.equal(quake.nations, 3); assert.deepEqual(quake.where, ['JPN']);
  assert.equal(s.find((x) => /Houthi/.test(x.title)).by.length, 2);
  assert.equal(s.find((x) => /interest rates/.test(x.title)).by.length, 1);
});
test('countries are recognised in English and French without mix-ups', () => {
  assert.deepEqual(findCountries('South Sudan peace talks'), ['SSD']);
  assert.deepEqual(findCountries('Le Maroc et l’Algérie').sort(), ['DZA', 'MAR']);
  assert.deepEqual(findCountries('Join us for lunch'), []);
  assert.deepEqual(findCountries('US and UK sign deal').sort(), ['GBR', 'USA']);
  assert.deepEqual(findCountries('Omani, Nigerian and Papua New Guinea teams').sort(), ['NGA', 'OMN', 'PNG']);
});
test('search finds stories by subject, by country, and says nothing when there is nothing', () => {
  const s = groupStories(pool);
  assert.match(searchStories(s, 'what is the latest on phosphate?')[0].title, /phosphate/);
  assert.match(searchStories(s, 'quoi de neuf au Maroc')[0].title, /Morocco/);
  assert.equal(searchStories(s, 'news about penguins').length, 0);
  assert.ok(searchStories(s, 'Japan').every((x) => x.where.includes('JPN')));
});
test('sentences from a model need support in the source', () => {
  const src = 'Powerful earthquake strikes northern Japan, tsunami warning issued | A magnitude 7.2 quake hit off Hokkaido on Thursday';
  assert.ok(supported('A magnitude 7.2 earthquake struck off northern Japan and a tsunami warning was issued.', src));
  assert.ok(!supported('A magnitude 8.1 earthquake struck off northern Japan and a tsunami warning was issued.', src));
  assert.ok(!supported('An earthquake off northern Japan killed people in Osaka, a tsunami warning said.', src));
  assert.ok(!supported('The government of the country will meet to discuss the budget.', src));
  const bill = 'Trump to sign bill restricting China’s access to AI chips as Beijing threatens retaliation';
  assert.ok(!supported("Trump signed a bill restricting China's access to AI chips.", bill));
  assert.ok(supported("Trump is to sign a bill restricting China's access to AI chips.", bill));
  assert.ok(!supported('Copper prices slide, creating a $332 billion mining investment gap.', 'Copper faces a $332 billion mining investment gap even as prices slide'));
  assert.ok(copies('one two three four five six seven eight nine ten eleven twelve thirteen', 'zero one two three four five six seven eight nine ten eleven twelve thirteen'));
});

test('a translation keeps every number', () => {
  assert.ok(sameFigures('At least 27 people died and six were hurt', 'Au moins 27 personnes sont mortes et 6 ont été blessées'));
  assert.ok(sameFigures('A $1.5 billion deal for 1,200 trucks', 'Un accord de 1,5 milliard de dollars pour 1 200 camions'));
  assert.ok(!sameFigures('At least 27 people died', 'Au moins 72 personnes sont mortes'));
  assert.ok(!sameFigures('Talks resume', 'Les discussions reprennent le 5 janvier'));
});

test('a sentence may add one figure to the headlines, not several', () => {
  assert.ok(!tooManyFigures('Imports fell 15.4%, to 34.8 million tonnes', 'Imports fall 15.4%'));
  assert.ok(tooManyFigures('Imports fell 15.4%, urea 17.5% to 34.8 million tonnes', 'Imports fall 15.4%'));
});

const NOW = Date.now(), ago = (h) => new Date(NOW - h * 36e5).toISOString();
const tale = (id, title, where, sites, h = 3) => ({ id, title, where, topics: ['world'], date: ago(h), nations: sites.length, by: sites.map((site) => ({ site, from: site, title, url: `https://${site}.org/${id}`, date: ago(h) })) });
test('signs need several kinds of sources, and one story never counts twice', () => {
  const stories = [tale('a', 'Missile strike hits port in Yemen', ['YEM'], ['A', 'B']), tale('b', 'Yemen truce talks stall', ['YEM'], ['C', 'D']), tale('c', 'Troops advance in Yemen', ['YEM'], ['E']), tale('d', 'Peru opens a new museum', ['PER'], ['A', 'B', 'C'])];
  assert.ok(isFight(stories[0]) && !isFight(stories[3]));
  const alone = countrySigns({ stories }); assert.equal(alone.length, 0);
  const two = countrySigns({ stories, advice: { YEM: { us: 4, ca: 3, url: 'https://x.org' }, PER: { us: 2, ca: 1 } }, money: { YEM: { cur: 'YER', pct: -4.2, days: 7 } } });
  assert.deepEqual(two.map((x) => x.code), ['YEM']); assert.deepEqual(two[0].signs.map((s) => s.kind), ['fight', 'advice', 'money']);
  assert.match(two[0].signs[2].text, /YER lost 4.2%/);
});
test('a strait is flagged when ships and news agree', () => {
  const day = (i) => new Date(NOW - i * 864e5).toISOString().slice(0, 10), rows = Array.from({ length: 90 }, (_, i) => [day(90 - i), i > 82 ? 40 : 100, 10]);
  const stories = [tale('a', 'Tanker attacked in Strait of Hormuz', ['IRN'], ['A']), tale('b', 'Navy escorts ships through Hormuz', ['IRN'], ['B'])];
  const l = laneSigns({ stories, transits: { 'Strait of Hormuz': rows, 'Dover Strait': rows } });
  assert.equal(l.length, 1); assert.equal(l[0].lane, 'Strait of Hormuz'); assert.match(l[0].signs[0].text, /40 ships a day, 60% fewer/);
});
test('the diary keeps the sentence, its topic and its source', () => {
  const l = readDiary("<!-- x -->\n'''Armed conflicts and attacks'''\n*[[Middle Eastern crisis (2023–present)|Middle Eastern crisis]]\n**[[2026 Strait of Hormuz crisis]]\n***A [[tanker (ship)|tanker]] is attacked while transiting the Strait of Hormuz, near [[Iran]]. [https://www.iranintl.com/en/1 (''Iran International'')]\n\n'''Sports'''\n*Short. [https://a.org (A)]", '2026-12-24');
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].text, l[0].topic, l[0].site, l[0].cat, l[0].where], ['A tanker is attacked while transiting the Strait of Hormuz, near Iran.', '2026 Strait of Hormuz crisis', 'Iran International', 'Armed conflicts and attacks', ['IRN']]);
});
test('election dates are read with their country', () => {
  const l = readElections('* 16 January: [[Elections in Nigeria|Nigeria]], [[2027 Nigerian general election|President, Senate and House of Representatives]]\n* 3 February: [[Elections in Fiji|Fiji]], [[a|Parliament]] and [[b|Constitutional referendum]]<ref>{{Cite web |title=x: y |url=https://a.b}}</ref>\n* Unknown: nothing', 2027);
  assert.deepEqual(l.map((x) => [x.date, x.title, x.where[0]]), [['2027-01-16', 'Nigeria: President, Senate and House of Representatives', 'NGA'], ['2027-02-03', 'Fiji: Parliament and Constitutional referendum', 'FJI']]);
});
const book = codeBook({ list: { MAR: { name: 'Morocco', iso2: 'MA' }, USA: { name: 'United States', iso2: 'US' }, GNB: { name: 'Guinea-Bissau', iso2: 'GW' } } });
test('policy rates report the last change', () => {
  assert.equal(book.name('Guinea-Bissau'), 'GNB'); assert.equal(book.name('French Guiana'), null); assert.equal(book.name('The Bahamas'), 'BHS');
  const d = (i) => new Date(NOW - i * 864e5).toISOString().slice(0, 10);
  const l = readRates(`FREQ,"Frequency",REF_AREA,"Title, long",${d(4)},${d(3)},${d(2)},${d(1)}\nD,Daily,MA,"a, b",2.5,2.5,2.25,2.25\nM,Monthly,MA,x,1,1,1,1\nD,Daily,US,x,4,4,4,`, book);
  assert.deepEqual(l.map((r) => [r.code, r.rate, r.was, r.since]), [['MAR', 2.25, 2.5, d(2)], ['USA', 4, null, d(4)]]);
});
test('a one-file zip opens', () => {
  const body = Buffer.from('hello,world'), z = zlibTest.deflateRawSync(body), name = Buffer.from('a.csv'), h = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
  h.writeUInt32LE(0x04034b50); h.writeUInt16LE(8, 8); h.writeUInt16LE(name.length, 26);
  c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt16LE(name.length, 28);
  e.writeUInt32LE(0x06054b50); e.writeUInt32LE(30 + name.length + z.length, 16);
  assert.equal(unzipOne(Buffer.concat([h, name, z, c, name, e])).toString(), 'hello,world');
});
test('trade shares and dependence add up', () => {
  const row = (a, b, v) => ({ 'Exporter Country ID': `xx${a}`, 'Importer Country ID': `xx${b}`, 'Trade Value': v });
  const t = readTrade([row('aaa', 'bbb', 6e9), row('aaa', 'ccc', 2e9), row('bbb', 'aaa', 1e9), row('ccc', 'bbb', 8e9)], [{ ...row('aaa', 'x', 4e9), HS4: 'Cars' }], []);
  assert.deepEqual(t.AAA.to, [['BBB', 75], ['CCC', 25]]); assert.deepEqual(t.AAA.sells, [['Cars', 50]]); assert.deepEqual(t.AAA.tied, [['BBB', 46.7], ['CCC', 20]]);
});
test('pictures made in advance are the ones the site asks for', () => {
  const t = { id: 'a', method: 'change', lat: 33, lon: -8, km: 4 }, urls = wanted([t], { trackers: { a: { history: [{ date: '2026-12-01T11:00:00Z', items: ['one'] }, { date: '2026-12-11T11:00:00Z', items: ['two'] }] } }, events: [] });
  assert.equal(urls.length, 2); assert.match(urls[0], /768x768\.webp.*item=two/); assert.notEqual(pictureName(urls[0]), pictureName(urls[1]));
});
test('war words are told from trade talk and cyber crime', () => {
  const s = (title) => isFight({ title, by: [] });
  for (const x of ['Vessel struck as air attack kills two', 'US naval blockade tightens', 'Trois morts dans des affrontements']) assert.ok(s(x), x);
  for (const x of ['US and China extend trade truce', 'Trade war hits farmers', 'Ransomware attack shuts hospital', 'Heart attacks fall in Japan']) assert.ok(!s(x), x);
  assert.deepEqual(countrySigns({ stories: [], diary: Array(3).fill({ cat: 'Armed conflicts and attacks', where: ['COD'], date: '2026-12-20' }), outbreaks: [{ title: 'Ebola', date: ago(48), where: findCountries('Ebola, Democratic Republic of the Congo'), url: 'x' }] }).map((x) => [x.code, x.signs.length]), [['COD', 2]]);
});
test('fresh headlines join the stories already there', () => {
  const old = groupStories([{ title: 'Tanker catches fire near Strait of Hormuz after mine blast', url: 'https://a.org/1', date: ago(5), site: 'A', from: 'GBR', lang: 'en', topic: 'world' }]);
  const { stories, fresh } = joinStories(old, [{ title: 'Tanker on fire near Strait of Hormuz after hitting mine', url: 'https://b.org/2', date: ago(1), site: 'B', from: 'IND', lang: 'en', topic: 'world' }, { title: 'Morocco opens new high speed railway to Marrakech', url: 'https://b.org/3', date: ago(1), site: 'B', from: 'IND', lang: 'en', topic: 'world' }, { title: 'Copy', url: 'https://a.org/1', date: ago(1), site: 'A', from: 'GBR', lang: 'en', topic: 'world' }]);
  assert.equal(stories.length, 2); assert.equal(fresh, 1);
  const s = stories.find((x) => x.id === old[0].id); assert.deepEqual([s.by.length, s.nations], [2, 2]); assert.equal(old[0].by.length, 1);
});
test('Morocco is one country, from Tangier to Lagouira', async () => {
  assert.deepEqual(findCountries('New port works start in Dakhla'), ['MAR']); assert.deepEqual(findCountries('Western Sahara talks'), ['MAR']);
  const { inMorocco, isLine, touches } = await import('../web/morocco.js');
  assert.equal(inMorocco('Laayoune, Laayoune-Sakia El Hamra, Western Sahara'), 'Laayoune, Laayoune-Sakia El Hamra, Morocco'); assert.equal(inMorocco('Rabat, Morocco'), 'Rabat, Morocco'); assert.equal(inMorocco(undefined), '');
  assert.ok(isLine(255, 130, 40, 255) && isLine(255, 130, 40, 90) && !isLine(255, 255, 255, 255) && !isLine(85, 85, 85, 200));
  assert.ok(touches(3, 3, 3) && !touches(5, 16, 11));
  const row = (a, b, v, HS4) => ({ 'Exporter Country ID': `af${a}`, 'Importer Country ID': `af${b}`, 'Trade Value': v, HS4 });
  const t = readTrade([row('mar', 'esp', 6e9), row('esh', 'esp', 2e9), row('mar', 'esh', 1e9)], [row('mar', 'x', 4e9, 'Fish'), row('esh', 'x', 2e9, 'Fish')], []);
  assert.equal(t.ESH, undefined); assert.equal(t.MAR.x, 8e9); assert.deepEqual(t.MAR.sells, [['Fish', 75]]);
});

test('the dividing line goes, orange and dark dashes both, and the town name stays', async () => {
  const { clean } = await import('../web/morocco.js'), w = 32, d = new Uint8ClampedArray(w * w * 4), m = new Uint8ClampedArray(w * w * 4).fill(255);
  const put = (x, y, c) => d.set(c, (y * w + x) * 4), at = (x, y) => d[(y * w + x) * 4 + 3];
  for (let x = 0; x < w; x++) { put(x, 3, x % 6 < 3 ? [255, 130, 40, 255] : [90, 90, 95, 255]); put(x, 4, [90, 90, 95, 120]); }
  put(15, 20, [230, 230, 230, 255]); put(16, 20, [20, 20, 20, 160]);
  clean(d, m, w);
  for (let x = 0; x < w; x++) assert.equal(at(x, 3) + at(x, 4), 0);
  assert.equal(at(15, 20), 255); assert.equal(at(16, 20), 160);
  put(2, 2, [90, 90, 95, 255]); m.fill(0); clean(d, m, w); assert.equal(at(2, 2), 255);
});

test('sea routes: known distances, detours and a gulf with no way out', async () => {
  const fs = await import('node:fs'), R = await import('../core/route.js');
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../web/vendor/${f}`, import.meta.url), 'utf8'));
  const sea = R.readSea(read('sea.json')), ports = read('ports.json'), at = (n, c) => ports.find((p) => p[0] === n && p[1] === c).slice(2, 4);
  const miles = (a, b, shut) => { const r = R.findRoute(sea, a, b, shut); return r && R.nautical(r.km); }, near = (v, t) => assert.ok(Math.abs(v / t - 1) < 0.04, `${v} against ${t}`);
  const shanghai = at('Shanghai', 'CHN'), rotterdam = at('Rotterdam', 'NLD'), gulf = at('Ras Tanura', 'SAU');
  near(miles(shanghai, rotterdam), 10525); near(miles(shanghai, rotterdam, ['suez', 'panama']), 13843); near(miles(gulf, rotterdam), 6436); near(miles(gulf, rotterdam, ['suez']), 11169); near(miles(shanghai, at('Los Angeles', 'USA')), 5700); near(miles(at('Casablanca', 'MAR'), at('New York', 'USA')), 3180);
  assert.equal(R.findRoute(sea, gulf, rotterdam, ['ormuz']), null);
  const open = R.findRoute(sea, shanghai, rotterdam); assert.deepEqual(open.via, ['malacca', 'babalmandab', 'suez', 'gibraltar']);
  for (let i = 1; i < open.line.length; i++) assert.ok(Math.abs(open.line[i][0] - open.line[i - 1][0]) <= 180);
  const hop = R.findRoute(sea, at('Safi', 'MAR'), at('Jorf Lasfar', 'MAR')); assert.ok(R.nautical(hop.km) < 100);
  assert.ok(ports.some((p) => p[0] === 'Laayoune' && p[1] === 'MAR') && ports.some((p) => p[0] === 'Dakhla' && p[1] === 'MAR') || ports.some((p) => p[0] === 'Laayoune' && p[1] === 'MAR'));
});

test('sanctions lists: each format is read, names match with small mistakes, common words do not', async () => {
  const M = await import('../scripts/more.mjs'), L = await import('../core/lists.js');
  const us = M.american('_id,source,entity_number,type,programs,name,title,addresses,vessel_flag,alt_names,citizenships,dates_of_birth,nationalities,ids\n1,Specially Designated Nationals (SDN) - Treasury Department,1,Vessel,CUBA,EBANO,,,Panama,ANA I; SAND SWAN,,,,"IMO 7406784, Vessel Registration"\n2,Entity List (EL) - Bureau of Industry and Security,,,,"Example Trading, Ltd.",,"1 Road, Beijing, CN",,,,,,\n');
  assert.equal(us[0].kind, 's'); assert.ok(us[0].also.includes('IMO 7406784')); assert.equal(us[1].where, 'CN'); assert.equal(us[1].why, 'Entity List');
  const uk = M.british('Report Date: 23-Dec-2026\nUnique ID,Name 6,Name 1,Name 2,Name 3,Name 4,Name 5,Name type,Regime Name,Designation Type,D.O.B,Nationality(/ies),Address Country,Current believed flag of ship,IMO number\nX1,DOE,JOHN,,,,,Primary Name,The Russia (Sanctions) (EU Exit) Regulations 2019,Individual,01/02/1960,Russia,,,\nX1,DOH,JON,,,,,Alias,The Russia (Sanctions) (EU Exit) Regulations 2019,Individual,,,,,\n');
  assert.deepEqual([uk.length, uk[0].name, uk[0].also, uk[0].born, uk[0].why], [1, 'John Doe', ['Jon Doh'], '1960', 'Russia']);
  const un = M.united('<INDIVIDUAL><FIRST_NAME>ERIC</FIRST_NAME><SECOND_NAME>SAMPLE</SECOND_NAME><UN_LIST_TYPE>DRC</UN_LIST_TYPE><NATIONALITY><VALUE>Nowhere</VALUE></NATIONALITY><INDIVIDUAL_DATE_OF_BIRTH><YEAR>1971</YEAR></INDIVIDUAL_DATE_OF_BIRTH></INDIVIDUAL>');
  assert.deepEqual([un[0].name, un[0].born, un[0].where], ['Eric Sample', '1971', 'Nowhere']);
  const rows = [...us, ...uk].map((x) => ({ ...x }));
  assert.equal(L.searchNames(rows, 'Exampel Trading')[0].name, 'Example Trading, Ltd.'); assert.equal(L.searchNames(rows, 'IMO 7406784')[0].name, 'EBANO');
  assert.equal(L.searchNames(rows, 'OCP Group').length, 0); assert.equal(L.searchNames(rows, 'ab').length, 0);
});

test('violence, heat, airspace, volcanoes, tenders and the yield curve are read from their own formats', async () => {
  const M = await import('../scripts/more.mjs'), book = { name: (n) => ({ Mali: 'MLI', Morocco: 'MAR' })[n] ?? null, two: (c) => ({ SD: 'SDN' })[c] };
  const h = 'id,country,date_start,latitude,longitude,best,low,high,side_a,side_b,type_of_violence,where_coordinates,adm_1,where_prec,source_office';
  const v = M.readViolence(`${h}\n1,Mali,2026-11-03 00:00:00.000,14.5,-4.1,12,8,20,JNIM,Civilians,3,"Mopti, town",Mopti,1,Reuters;AFP\n2,Western Sahara,2026-11-04 00:00:00.000,27.1,-13.2,0,0,1,A,B,1,Laayoune,,1,X\n`, book);
  assert.deepEqual([v[0].code, v[0].dead, v[0].place, v[0].by, v[1].code], ['MLI', 12, 'Mopti, town', 'Reuters', 'MAR']);
  const heat = M.readHeat(`latitude,longitude,a,frp,b,c,d,confidence\n${Array.from({ length: 5 }, () => '10.1,20.1,0,50,0,0,0,nominal').join('\n')}\n10.1,20.1,0,999,0,0,0,low\n`); assert.deepEqual(heat, [[10.1, 20.1, 250, 5]]);
  const sky = M.readSkies('<tr><td class="x-conflict-zone-until-table-column">31/01/2027</td><td><div class="cz-title">Airspace of Lebanon</div><div class="cz-status cz-status-Active">Active</div><a href="/en/domains/air-operations/czibs/a">v</a></td></tr><tr><td><div class="cz-title">Airspace of Iran</div><div class="cz-status-Withdrawn"></div></td></tr>');
  assert.deepEqual([sky.length, sky[0].where, sky[0].until], [1, ['LBN'], '2027-01-31']);
  assert.equal(M.readVolcanoes('<item><title>Etna (Italy) - Report for 1 May-7 May 2026 - New Activity</title><description>&lt;p&gt;Lava.&lt;/p&gt;</description><georss:point>37.7 15.0</georss:point><link>https://x.y</link></item>')[0].lat, 37.7);
  const c = M.readCurve('Date,"1 Mo","2 Yr","10 Yr"\n12/24/2026,4.35,4.85,5.04\n12/23/2026,4.35,,5.03\n'); assert.deepEqual([c.terms, c.list[0].date, c.list[1].v[1]], [['1 month', '2 years', '10 years'], '2026-12-24', null]);
  const t = M.euTenders({ notices: [{ 'publication-number': '1-2026', 'notice-title': { eng: 'Morocco – Environmental engineering – Help desk' }, 'place-of-performance-country-lot': ['MAR'], 'publication-date': '2026-12-24+01:00', 'deadline-receipt-tender-date-lot': ['2027-01-25+01:00'], 'contract-nature': ['services'] }] });
  assert.deepEqual([t[0].title, t[0].code, t[0].ends, t[0].kind], ['Help desk', 'MAR', '2027-01-25', 'Services']);
  const f = M.readFood([1, 2, 3].map((n) => ({ scenario: 'CS', value: n + 1, country_code: 'SD', projection_start: '2026-10-01', geographic_unit_name: `A${n}` })), book); assert.deepEqual([f[0].phase, f[0].share, f.length], [4, 67, 1]);
  const whole = M.readFood([{ scenario: 'CS', value: 5, country_code: 'SD', projection_start: '2026-10-01', classification_scale: 'IPC Highest Household' }], book); assert.deepEqual([whole[0].word, whole[0].share], ['famine', null]);
});

test('who tells a story: one side, and silence at home, only when no similar headline exists', async () => {
  const A = await import('../core/angles.js'), date = new Date().toISOString(), src = ['R1', 'R2', 'R3'].map((site) => ({ site, from: 'RUS', ok: true, n: 5, topic: 'world', ...(site === 'R1' ? { state: 1 } : {}) }));
  const story = (from) => ({ title: 'Russia closes grain terminal after storm', where: ['RUS'], topics: [], date, by: from.map((f, i) => ({ site: `${f}${i}`, from: f, title: 'Russia closes grain terminal after storm' })) }), head = (from, title) => ({ from, title, date });
  const quiet = (s, items) => A.silentAtHome(A.quietOnes([s], items, src)[0]), side = (s, items) => A.oneSided(A.quietOnes([s], items, src)[0]);
  assert.deepEqual(quiet(story(['USA', 'GBR', 'IND', 'FRA']), [head('RUS', 'Russia wins ice hockey final')]), { home: 'RUS', read: 3 });
  assert.equal(quiet(story(['USA', 'GBR', 'IND', 'FRA']), [head('RUS', 'Novorossiysk grain terminal halted')]), null);
  assert.equal(quiet(story(['USA', 'GBR', 'IND', 'RUS']), []), null);
  assert.ok(side(story(['USA', 'GBR', 'FRA']), [])); assert.ok(!side(story(['USA', 'GBR', 'IND']), [])); assert.ok(!side(story(['USA', 'GBR', 'FRA']), [head('CHN', 'Storm shuts a grain terminal')]));
  assert.equal(A.told({ by: [{ site: 'R1', from: 'RUS' }, { site: 'U', from: 'USA' }] }, src).state[0], 'R1');
});

test('the memory keeps the best of each day and finds the count of a week earlier', async () => {
  const M = await import('../scripts/more.mjs'), day = 864e5, now = Date.parse('2026-12-27T12:00:00Z');
  const s = (id, n) => ({ id, title: id, nations: 1, topics: [], where: ['MAR'], date: new Date(now).toISOString(), by: Array.from({ length: n }, (_, i) => ({ site: `${i}`, title: id, url: `https://${id}` })) }), w = (x) => x.by.length;
  let m = M.remember(null, { stories: [s('a', 5), s('b', 2)] }, { countries: [{ code: 'MAR', signs: [1, 2] }] }, now, w); m = M.remember(m, { stories: [s('a', 3), s('c', 4)] }, { countries: [] }, now, w);
  assert.deepEqual(m.days['2026-12-27'].top.map((t) => [t[0], t[1]]), [['a', 5], ['c', 4], ['b', 2]]);
  m.days['2026-12-20'] = { top: [], signs: { MAR: 4 } }; assert.deepEqual(M.weekEarlier(m, 'MAR', now), { date: '2026-12-20', n: 4 }); assert.equal(M.weekEarlier({ days: { [new Date(now - day).toISOString().slice(0, 10)]: { signs: {} } } }, 'MAR', now), null);
});
