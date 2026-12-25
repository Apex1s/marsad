import { chromium } from 'playwright';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const FPS = 30, W = 1200, H = 580, ONLY = process.env.STILLS === '1';
const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.6, serviceWorkers: 'block' });
await c.addInitScript(() => { let real, seen; Object.defineProperty(window, 'maplibregl', { configurable: true, set(v) { real = v; class M extends v.Map { constructor(o) { super({ ...o, fadeDuration: 0 }); window.__map = this; } } seen = new Proxy({}, { get: (_, k) => (k === 'Map' ? M : real[k]) }); }, get() { return seen; } }); });
const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('dialog', (d) => d.accept());
const wait = (ms) => p.waitForTimeout(ms), ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const idle = () => p.evaluate(() => new Promise((ok) => { const m = window.__map; if (!m || (m.loaded() && m.areTilesLoaded())) return ok(); m.once('idle', ok); setTimeout(ok, 6000); }));
const look = (lon, lat, zoom) => p.evaluate(([a, o, z]) => window.__map.jumpTo({ center: [a, o], zoom: z, padding: { left: 390, right: 60, top: 0, bottom: 50 } }), [lon, lat, zoom]);
const scroll = (sel, y) => p.evaluate(([s, v]) => { document.querySelector(s).scrollTop = v; }, [sel, y]);
const open = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
fs.mkdirSync('shots', { recursive: true });
async function scene(name, seconds, step, warm) {
  const n = Math.round(seconds * FPS);
  if (warm) for (let i = 0; i < n; i += 6) { await step(i / (n - 1), i); await idle(); }
  await step(0, 0); await idle(); await wait(250);
  if (ONLY) { await step(0.7, Math.round(n * 0.7)); await wait(300); await p.screenshot({ path: `shots/f-${name}.jpg`, type: 'jpeg', quality: 90 }); console.log('still', name); return; }
  const dir = `/tmp/f/${name}`; fs.mkdirSync(dir, { recursive: true }); const t = Date.now();
  for (let i = 0; i < n; i++) { await step(i / (n - 1), i); await p.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-crf', '12', '-preset', 'medium', '-pix_fmt', 'yuv420p', `shots/s-${name}.mp4`]); console.log('scene', name, n, Math.round((Date.now() - t) / 1000) + 's');
  fs.copyFileSync(`${dir}/${String(Math.round(n * 0.7)).padStart(4, '0')}.jpg`, `shots/f-${name}.jpg`);
}
await p.goto('https://apex1s.github.io/marsad/'); await p.waitForSelector('#map canvas'); await p.waitForFunction(() => window.__map?.loaded(), null, { timeout: 60000 }); await wait(5000);
await scene('01-globe', 1.8, (t) => look(-30 + 42 * ease(t), 24, 1.5), true);
await open('nav [data-tab=news]'); await wait(1500); await open('[data-topic=trade]'); await wait(500);
await scene('02-news', 1.4, async (t) => { await look(12 + 10 * t, 26, 1.5); await scroll('#body', 210 * ease(t)); }, true);
await open('nav [data-tab=world]'); await wait(1500); await open('[data-view-world=signs]'); await wait(500);
await scene('03-signs', 1.5, async (t) => { await look(24 + 14 * t, 28, 1.5); await scroll('#body', 90 + 170 * ease(t)); }, true);
await open('[data-view-world=law]'); await wait(400); await open('[data-theme-law=trade]'); await wait(300);
await scene('04-law', 1.3, async (t) => { await look(40 - 14 * t, 28, 1.5); await scroll('#body', 60 + 240 * ease(t)); }, true);
await open('[data-view-world=ahead]'); await wait(300); await open('[data-ahead=vote]'); await wait(300);
await scene('05-ahead', 1.3, async (t) => { await look(26 - 14 * t, 24, 1.5); await scroll('#body', 40 + 260 * ease(t)); }, true);
await p.evaluate(() => { const x = document.createElement('button'); x.dataset.country = 'MAR'; document.body.append(x); x.click(); x.remove(); }); await wait(2500); await open('#sheet details[data-trade] summary'); await p.waitForSelector('#sheet .bars', { timeout: 30000 }); await wait(600);
const at = await p.evaluate(() => { const s = document.querySelector('#sheet .in'), d = document.querySelector('#sheet details[data-trade]'); return d.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop; });
await scene('06-trade', 1.6, (t) => scroll('#sheet .in', at - 10 + 420 * ease(t)));
await open('#sheet [data-do=close]'); await open('nav [data-tab=markets]'); await wait(2500); await look(0, 24, 1.5);
await scene('07-markets', 1.4, async (t) => { await look(-6 + 10 * t, 24, 1.5); await scroll('#body', 420 * ease(t)); }, true);
await open('nav [data-tab=live]'); await wait(6000); if (await p.$('#sheet:not([hidden]) [data-do=close]')) await open('#sheet [data-do=close]');
await scene('08-live', 1.6, (t) => look(20 + 46 * ease(t), 22, 1.55), true);
await open('nav [data-tab=today]'); await wait(800);
await p.fill('#q', 'Construction at Nador West Med since 2020'); await p.keyboard.press('Escape'); await p.press('#q', 'Enter'); await p.waitForSelector('#plan', { timeout: 30000 }); await p.click('#plan .btn.main'); await p.waitForSelector('#answer', { timeout: 240000 }); await wait(1500);
console.log('ANSWER', (await p.innerText('#answer')).slice(0, 300)); await p.evaluate(() => { const m = document.querySelector('#marks'); if (m?.checked) m.click(); });
await p.waitForFunction(() => [...document.querySelectorAll('#sheet .compare img')].every((i) => i.complete)); await wait(3000);
const cmp = await p.evaluate(() => { const s = document.querySelector('#sheet .in'), d = document.querySelector('#sheet .compare'); return d.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop; }); await scroll('#sheet .in', cmp - 12);
await scene('09-space', 2.0, (t) => p.evaluate((v) => document.querySelector('#sheet .compare').style.setProperty('--x', `${v}%`), 96 - 90 * ease(Math.min(1, t * 1.12))));
await open('#sheet [data-do=close]'); await wait(1500); await p.evaluate(() => window.__map.jumpTo({ center: [0, 24], zoom: 1.5, padding: { left: 390, right: 0, top: 0, bottom: 50 } })); await idle();
const Q = 'Price of oil'; let sent = false;
await scene('10-ask', 1.7, async (t, i) => { if (i < 15) { await p.evaluate(([q, k]) => { document.querySelector('#q').value = q.slice(0, k); }, [Q, Math.ceil(((i + 1) / 15) * Q.length)]); return; } if (!sent && !(i === 0)) { sent = true; await p.evaluate((q) => { document.querySelector('#q').value = q; }, Q); await p.press('#q', 'Enter'); } });
await b.close();
