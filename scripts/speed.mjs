// Loads the published site cold and warm, on a phone-like line and on a normal one.
import { chromium } from 'playwright';
const U = process.env.SITE ?? 'https://apex1s.github.io/marsad/';
const b = await chromium.launch({ args: ['--host-resolver-rules=MAP marsad.test 127.0.0.1', '--unsafely-treat-insecure-origin-as-secure=http://marsad.test:8790', '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [name, down, lat, cpu] of [['fibre', 0, 0, 1], ['4g', 1.6e6 / 8 * 5, 80, 2]]) {
  const c = await b.newContext({ viewport: { width: 1366, height: 800 } });
  for (const turn of ['cold', 'warm', 'warm2']) {
    const p = await c.newPage(), s = await c.newCDPSession(p); if (down) { await s.send('Network.enable'); await s.send('Network.emulateNetworkConditions', { offline: false, latency: lat, downloadThroughput: down, uploadThroughput: down }); } await s.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    let bytes = 0; const slow = []; p.on('requestfinished', async (r) => { const t = r.timing(); if (t.responseEnd > 1500) slow.push(`${Math.round(t.responseEnd)}ms ${new URL(r.url()).host}`); try { bytes += (await r.sizes()).responseBodySize; } catch {} });
    const t0 = Date.now(); await p.goto(U, { waitUntil: 'commit' });
    await p.waitForSelector('.leadbox', { timeout: 60000 }); const first = Date.now() - t0;
    await p.waitForSelector('#map canvas', { timeout: 60000 }).catch(() => {}); const map = Date.now() - t0;
    await p.waitForTimeout(2500); const kb = Math.round(bytes / 1024);
    const tabs = {}; for (const x of await p.$$eval('nav button', (l) => l.map((e) => e.dataset.tab))) { tabs[x] = await p.evaluate((x) => new Promise((ok) => { const a = performance.now(); document.querySelector(`nav [data-tab=${x}]`).click(); requestAnimationFrame(() => requestAnimationFrame(() => ok(Math.round(performance.now() - a)))); }), x); await p.waitForTimeout(500); }
    console.log(`S ${name} ${turn}: first news ${first} ms, map ${map} ms, ${kb} KB, tabs ${JSON.stringify(tabs)}`);
    if (turn === 'cold') { await p.evaluate(() => document.querySelector('nav [data-tab=places]').click()); const a = Date.now(); await p.click('[data-place=jorf-lasfar]'); await p.waitForFunction(() => { const i = [...document.querySelectorAll('#view img')]; return i.length && i.every((x) => x.complete); }, null, { timeout: 90000 }).catch(() => {}); console.log(`S ${name} place images: ${Date.now() - a} ms`); }
    console.log('S slow', [...new Set(slow)].slice(0, 12).join(', ')); await p.close();
  }
  await c.close();
}
await b.close();
