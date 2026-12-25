import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boxAround } from '../core/geo.js';
import { readNpy } from '../core/npy.js';
import { groupPasses } from '../core/imagery.js';
import { describeOptical, compareOptical, coverOnBoth, findVessels } from '../core/analysis.js';
import { judge, METHODS } from '../core/measure.js';
import { readQuestion } from '../core/ask.js';
import { readFeed } from '../scripts/rss.mjs';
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
  assert.deepEqual(readFeed(xml), [{ title: 'Ports ’busy’ & full', url: 'https://a.org/1', date: '2026-12-24T10:00:00.000Z' }]);
});
