// Walks through the whole app. MOCK=path uses simulated services. AI=1 also runs the browser model.
import { chromium } from 'playwright';
import fs from 'node:fs';
const OUT = process.env.OUT ?? 'shots'; fs.mkdirSync(OUT, { recursive: true });
const URL0 = process.env.SITE ?? 'http://localhost:8790/';
const mock = process.env.MOCK ? (await import(process.env.MOCK)).respondAll : null;
const errs = new Map(), bad = []; const note = (k) => errs.set(k, (errs.get(k) ?? 0) + 1);
const check = (name, ok, more = '') => { console.log(ok ? 'PASS' : 'FAIL', name, more); if (!ok) bad.push(name); };
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP marsad.test 127.0.0.1', '--unsafely-treat-insecure-origin-as-secure=http://marsad.test:8790'] });
async function page(opts, init, keep) {
  const c = keep ? await chromium.launchPersistentContext('/tmp/profile-' + keep, { executablePath: process.env.CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...opts }) : await b.newContext({ serviceWorkers: 'block', ...opts });
  if (init) await c.addInitScript(init);
  if (mock) await c.route((u) => !u.href.startsWith(URL0) && u.protocol !== 'file:' && u.protocol !== 'blob:', async (r) => { const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); const a = mock(q.url(), q.postData()); a ? r.fulfill({ status: 200, body: a.body, headers: { 'content-type': a.type, 'access-control-allow-origin': '*' } }) : r.abort(); });
  const p = await c.newPage();
  p.on('pageerror', (e) => { note('PAGEERROR ' + e.stack?.slice(0, 300)); bad.push('pageerror'); });
  p.on('response', (r) => { if (r.status() >= 400) note(`${r.status()} ${new URL(r.url()).host}`); });
  p.on('requestfailed', (r) => { if (!/ABORTED/.test(r.failure()?.errorText)) note(`${r.failure()?.errorText} ${new URL(r.url()).host}`); });
  p.on('dialog', (d) => d.accept());
  return p;
}
if (process.env.AI !== 'only') {
const W = (ms) => g.waitForTimeout(mock ? Math.min(ms, 900) : ms);
const g = process.env.AI === 'only' ? null : await page({ viewport: { width: 1366, height: 800 }, acceptDownloads: true }, () => { if (!localStorage.getItem('marsad.ai')) localStorage.setItem('marsad.ai', '"off"'); });
const shot = (n) => g.screenshot({ path: `${OUT}/${n}.png` });
const text = (s) => g.innerText(s).then((t) => t.replace(/\s+/g, ' ').trim()).catch(() => '');
const pics = (sel) => g.waitForFunction((s) => { const i = [...document.querySelectorAll(s)]; return i.length && i.every((x) => x.complete); }, sel, { timeout: 60000 }).then(() => g.$$eval(sel, (l) => l.length + ' images, broken ' + l.filter((x) => !x.naturalWidth).length)).catch(() => 'timeout');
const close = async () => { if (await g.isVisible('#sheet')) await g.click('#sheet [data-do=close]'); };
const tab = async (t) => { await g.click(`nav [data-tab=${t}]`); await W(400); };
await g.goto(URL0); await g.waitForSelector('.leadbox', { timeout: 40000 }); await W(9000); await shot('01-today');
const today = await text('#body'); check('today', /Top stories/.test(today) && /Seen from space/.test(today), today.slice(0, 150));
check('briefing shown', /Written .* by NVIDIA/.test(today) || !process.env.WROTE);
if (/Written .* by NVIDIA/.test(today)) {
  await g.click('[data-brief=fr]'); await W(400); const f = await text('#body'); check('briefing in French', /Rédigé .* par NVIDIA/.test(f), f.slice(f.indexOf('L’essentiel'), f.indexOf('L’essentiel') + 400)); await shot('01b-today-fr'); await g.click('[data-brief=en]');
  await g.click('.bline'); await W(1500); check('a line opens its sources', /Written by NVIDIA/.test(await text('#sheet')), (await text('#sheet')).slice(0, 300)); await shot('01c-line'); await close();
}
await g.$eval('#body', (e) => { e.scrollTop = 520; }); await W(500); await shot('02-today-more');
await tab('news'); await W(4000); await shot('03-news');
const total = await g.$$eval('#body .story', (l) => l.length); check('news list', total >= (mock ? 10 : 30), String(total));
await g.click('[data-topic=energy]'); check('topic filter', (await g.$$('#body .story')).length > 0, await text('#body .story')); await g.click('[data-topic=all]');
await g.selectOption('#newsWhere', 'JPN'); check('country filter', (await g.$$('#body .story')).length > 0, await text('#body .story')); await g.selectOption('#newsWhere', '');
await g.fill('#findNews', 'zzqx'); check('empty search is explained', /No story matches/.test(await text('#body'))); await g.fill('#findNews', 'oil'); check('news search keeps focus', await g.evaluate(() => document.activeElement.id === 'findNews')); await g.fill('#findNews', '');
await g.click('#body .story'); await W(3500); await shot('04-story'); check('story opens', /outlet|Only/.test(await text('#sheet')), (await text('#sheet')).slice(0, 200));
check('no injected markup', await g.$$eval('#body script, #sheet script, #body .story i, #sheet .news i:not(.lvl)', (l) => l.length === 0) && await g.$$eval('a', (l) => l.every((a) => !/^javascript/i.test(a.href))));
await g.selectOption('#newsSort', 'radar').catch(() => {}); 
await close(); await tab('world'); await W(3500); await g.click('[data-view-world=signs]'); await W(500); await shot('30-world'); let wt = await text('#body'); check('signs', /Countries/.test(wt) && /●/.test(wt) && !/NaN|undefined|null/.test(wt), wt.slice(0, 900));
await g.$eval('#body', (e) => { e.scrollTop = 1400; }); await W(400); await shot('31-world-more'); check('forecasts', /What forecasters expect/.test(wt) && /%/.test(wt)); check('outbreaks and internet', /Outbreak notices/.test(wt) && /Internet disturbances/.test(wt));
if (await g.$('#body .sign[data-stories]')) { await g.$eval('#body .sign[data-stories]', (b) => b.click()); await W(1200); check('a sign opens its stories', /outlet|Only/.test(await text('#sheet'))); await close(); }
await g.click('[data-view-world=law]'); await W(500); await shot('32-law'); wt = await text('#body'); check('laws', (await g.$$('#body a.news')).length > 10 && !/NaN|undefined|Invalid/.test(wt), wt.slice(0, 700));
await g.click('[data-theme-law=trade]'); check('law theme', (await g.$$('#body a.news')).length > 0, (await text('#body a.news')).slice(0, 250)); await g.selectOption('#lawBy', 'EUR'); check('law by the EU', (await g.$$('#body a.news')).length > 0, (await text('#body a.news')).slice(0, 250)); await g.selectOption('#lawBy', 'all'); await g.fill('#findLaw', 'russia'); check('law search keeps focus', await g.evaluate(() => document.activeElement.id === 'findLaw'), (await text('#body a.news')).slice(0, 200)); await g.fill('#findLaw', '');
await g.click('[data-view-world=ahead]'); await W(500); await shot('33-ahead'); wt = await text('#body'); check('dates ahead', /interest rate decision|minutes of/.test(wt) && !/Invalid|undefined/.test(wt), wt.slice(0, 700)); for (const k of ['vote', 'bank', 'figure', 'closed']) { await g.click(`[data-ahead=${k}]`); check(`dates: ${k}`, (await g.$$('#body .news')).length > 0, (await text('#body')).slice(60, 330)); } await g.click('[data-ahead=all]');
await g.click('[data-view-world=diary]'); await W(500); await shot('34-diary'); wt = await text('#body'); check('diary', (await g.$$('#body a.news')).length > 5 && !/\[\[|\{\{|<ref/.test(wt), wt.slice(0, 700));
await g.evaluate(() => { const b = document.createElement('button'); b.dataset.country = 'MAR'; document.body.append(b); b.click(); b.remove(); }); await W(2500); await shot('35-morocco'); wt = await text('#sheet'); check('dossier', /Travel advice/.test(wt) && /Central bank rate/.test(wt) && /Growth forecast/.test(wt), wt.slice(0, 900)); check('holidays', /Next public holidays/.test(wt));
await g.click('#sheet [data-follow]'); await W(500); await g.click('#sheet details[data-trade] summary'); await g.waitForSelector('#sheet .bars', { timeout: 30000 }).catch(() => {}); await W(400); await g.$eval('#sheet details[data-trade]', (e) => e.scrollIntoView()); await shot('36-trade'); wt = await text('#sheet details[data-trade]'); check('trade table', /Who depends on it/.test(wt) && /France|Spain/.test(wt), wt.slice(0, 700));
await g.click('#sheet details[data-ports] summary'); await g.waitForSelector('#sheet details[data-ports] table', { timeout: 30000 }).catch(() => {}); await g.$eval('#sheet details[data-ports]', (e) => e.scrollIntoView()); await shot('37-ports'); wt = await text('#sheet details[data-ports]'); check('ports', /Jorf Lasfar|Casablanca|Tanger/.test(wt), wt.slice(0, 500)); await close();
await tab('today'); await W(600); wt = await text('#body'); check('followed country on Today', /Countries you follow/.test(wt) && /Watch closely/.test(wt) && /Coming up/.test(wt));
await tab('markets'); await W(3500); await shot('05-markets'); const mk = await text('#body'); check('markets', /Brent/.test(mk) && /Central bank rates/.test(mk) && /Geopolitical risk/.test(mk) && /US 10-year/.test(mk) && /Bitcoin/.test(mk) && /Copper/.test(mk) && /DAP|MAP/.test(mk));
await g.fill('#convN', '250'); check('converter', /MAD/.test(await text('#convOut')) && !/NaN/.test(await text('#convOut')), await text('#convOut')); await g.click('[data-do=swap]'); check('swap', /EUR/.test(await text('#convOut')), await text('#convOut'));
await g.click('[data-market=brent]'); await W(500); await shot('06-market'); check('price chart', !!(await g.$('#sheet .chart')) && !/NaN|undefined/.test(await text('#sheet')), (await text('#sheet')).slice(0, 180));
await tab('live'); await W(9000); await close(); await W(500); await shot('07-live'); const lv = await text('#body'); check('live', /Next rocket/.test(lv) && /Kp/.test(lv) && /Disaster alerts/.test(lv) && !/Loading/.test(lv), lv.slice(-330));
await tab('mine'); await g.fill('#word', 'oil'); await g.click('#wordForm button'); await shot('08-mine'); await tab('today'); check('followed topic on Today', /Your topics/.test(await text('#body')));

// Assistant
const say = async (q, re, name) => {
  await close(); await g.fill('#q', q); await g.keyboard.press('Escape'); await g.press('#q', 'Enter');
  await g.waitForFunction(() => { const t = document.querySelector('#chat .turn:last-child'); return t && !t.querySelector('.wait'); }, null, { timeout: 60000 }).catch(() => {});
  const a = await text('#chat .turn:last-child .said'), rest = (await text('#chat .turn:last-child')).slice(q.length);
  check(`says: ${q}`, re.test(rest) && !/NaN|undefined|null|\[object/.test(rest), `\n   ${a.slice(0, 330)}`); if (name) { await W(1500); await shot(name); }
};
await say('100 EUR to MAD', /100 EUR = [\d,. ]+ MAD/, '09-chat-money');
await say('combien font 1 500 dirhams en euros ?', /1.500 MAD = \d+/);
await say('Weather in Casablanca tomorrow?', /°C.*(rain|clear|cloud|fog|drizzle|storm)/i, '10-chat-weather');
await say('météo à Safi', /(Safi|Massira).* : .*°C/);
await say('price of oil', /Brent oil: [\d.]+ \$\/barrel/);
await say('prix du cuivre', /Cuivre : /);
await say('DAP price', /DAP/);
await say('Ships a day in Hormuz', /ships a day passed Strait of Hormuz/);
await say('inflation in Morocco', /Morocco: [\d.-]+%/);
await say('population of Japan and France', /Japan: .*France: /);
await say('any earthquakes this week?', /magnitude|alert/i);
await say('next rocket launch', /Next: /);
await say('anything unusual?', /unusual|usual level/);
await say('What’s new?', /most covered/i, '11-chat-news');
await say('What is happening in Japan?', /stor(y|ies) from|outlets? I read/);
await say('actualités de la Chine', /média/, '11b-chat-fr'); await say('que se passe-t-il au Liban ?', /média|Aucun/); await say('quoi de neuf au Maroc', /média|Aucun/, '11c-chat-maroc'); await say('news about AI chips', /outlet/); await say('latest on oil', /outlet/);
await say('actualités phosphate', /sujet|Aucun article/i);
await say('who was Marie Curie?', /Curie|solid/);
await say('Tell me about Jorf Lasfar', /Jorf Lasfar/);
await g.fill('#fq', 'and in Safi?'); await g.press('#fq', 'Enter'); await W(4000); check('follow-up field', (await g.$$('#chat .turn')).length > 15);
await say('Is Mali safe?', /do not travel|avoid all travel/, '38-chat-safe');
await say('Le Maroc est-il dangereux ?', /niveau/);
await say('Who does Morocco trade with?', /sold goods worth/, '39-chat-trade');
await say('qui sont les clients du Maroc ?', /premiers clients/);
await say('next elections', /Next dates/);
await say('prochaine réunion de la BCE', /dates/i);
await say('new tariffs', /official texts|outlets? I read|stories/);
await say('sanctions Russia', /official texts|outlets? I read/, '40-chat-law');
await say('Where are tensions high?', /signs/);
await say('What are the odds of war with Iran?', /forecasters|No forecast/);
await say('interest rate in Morocco', /%/);
await say('taux directeur de la BCE', /Zone euro/);
await say('asdkjh qwpoei zzz', /not guess|solid|\w/);

// Satellite questions still go through the plan
const ask = async (q, name, place, method) => {
  await close(); await g.fill('#q', q); await g.keyboard.press('Escape'); await g.press('#q', 'Enter');
  await g.waitForSelector('#plan', { timeout: 30000 });
  const plan = await g.$eval('#plan', (f) => [f.place?.selectedOptions[0].textContent, f.method.value, f.before.value, f.after.value, f.km.value].join(' | '));
  await g.click('#plan .btn.main');
  await g.waitForFunction(() => document.querySelector('#answer') || document.querySelector('#sheet .log .bad'), null, { timeout: 240000 });
  const ok = await g.$('#answer'), r = await pics('#sheet .compare img'); await W(600); await shot(name);
  check(`compare: ${q}`, !!ok && plan.toLowerCase().includes(place) && plan.includes(`| ${method} |`) && /broken 0/.test(r), `\n   ${plan}\n   ${await text('#sheet h2')} :: ${await text('#answer')}`);
};
await ask('Has Jorf Lasfar changed since last year?', '12-change', 'jorf lasfar', 'change');
const [d] = await Promise.all([g.waitForEvent('download'), g.click('[data-do=save]')]); await d.saveAs(`${OUT}/report.html`);
await ask('Navires à Casablanca depuis 1 mois', '13-ships', 'casablanca', 'vessels');
await ask('Water at Al Massira dam between March 2018 and March 2026', '14-water', 'massira dam', 'water');
check('way back to the assistant', !!(await g.$('#sheet [data-do=chat]'))); await g.click('#sheet [data-do=chat]'); check('assistant kept the conversation', (await g.$$('#chat .turn')).length > 10); await close();

// Places, country, what is here
await tab('places'); await g.click('[data-place=jorf-lasfar]'); let r = await pics('#view img'); check('place images', /broken 0/.test(r), r); await g.click('[data-view=play]'); r = await pics('.film img'); check('playback', /broken 0/.test(r), r);
await g.$eval('#placeWeather', (e) => { e.open = true; }); await W(5000); check('weather at a place', /°C/.test(await text('#placeWeather')), (await text('#placeWeather')).slice(0, 160)); await g.$eval('#sheet .in', (e) => { e.scrollTop = 9999; }); await W(300); await shot('15-place');
await close(); await g.click('#world'); await W(2500); await g.mouse.click(760, 330, { button: 'right' }); await W(9000); await shot('16-here'); const h = await text('#sheet'); check('what is here', /°C|not answering/.test(h) && !/Loading|Looking up/.test(h), h.slice(0, 260));
if (await g.isVisible('#spotCountry')) { await g.click('#spotCountry'); await W(2500); }
else await g.evaluate(() => { const b = document.createElement('button'); b.dataset.country = 'MAR'; document.body.append(b); b.click(); b.remove(); });
await g.selectOption('#versus', 'FRA'); await W(2500); await shot('17-country'); check('country profile and comparison', /France/.test(await text('#sheet table')) && !/NaN|undefined/.test(await text('#sheet')), (await text('#sheet table')).slice(0, 220));
await close(); await tab('mine'); check('comparisons kept', (await g.$$('#body [data-question]')).length === 3); await g.click('#body [data-question]'); r = await pics('#sheet .compare img'); check('old comparison reopens', /broken 0/.test(r), r);
await g.keyboard.press('t'); await close(); await tab('news'); await W(4000); await shot('18-light'); await g.click('#help'); await W(300); await shot('19-help'); await g.keyboard.press('Escape');
await g.reload(); await g.waitForSelector('.leadbox', { timeout: 40000 }); await g.waitForFunction(() => /Your topics/.test(document.querySelector('#body').innerText), null, { timeout: 20000 }).catch(() => {}); check('survives reload', /Your topics/.test(await text('#body')));
const v = await page({ viewport: { width: 900, height: 1200 } }); await v.goto('file://' + fs.realpathSync(`${OUT}/report.html`)); await v.waitForTimeout(700); check('report images inside', (await v.$$eval('img', (l) => l.every((i) => i.src.startsWith('data:') && i.naturalWidth))));
const m = await page({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await m.goto(URL0); await m.waitForSelector('.leadbox', { timeout: 40000 }); await m.waitForTimeout(mock ? 900 : 7000); await m.screenshot({ path: `${OUT}/20-phone.png` });
await m.tap('nav [data-tab=news]'); await m.waitForTimeout(700); await m.screenshot({ path: `${OUT}/21-phone.png` }); await m.fill('#q', 'price of oil'); await m.press('#q', 'Enter'); await m.waitForTimeout(1500); await m.screenshot({ path: `${OUT}/22-phone.png` });
check('phone fits', await m.evaluate(() => document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('nav button')].every((x) => x.getBoundingClientRect().right <= 391)));
}
{
  const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 800 } });
  await c.addInitScript(() => { let real, seen; Object.defineProperty(window, 'maplibregl', { configurable: true, set(v) { real = v; class M extends v.Map { constructor(o) { super(o); window.__map = this; } } seen = new Proxy({}, { get: (_, k) => (k === 'Map' ? M : real[k]) }); }, get() { return seen; } }); });
  const q = await c.newPage(); q.on('pageerror', (e) => { bad.push('page error'); console.log('FAIL page error', e.message); });
  const site = process.env.SITE; let old; await q.route(/data\/news\.json/, async (r) => { const j = await (await fetch(r.request().url().replace('marsad.test', '127.0.0.1'))).json(); old = new Date(Date.now() - 3 * 36e5).toISOString(); j.asof = old; await r.fulfill({ json: j }); });
  await q.goto(site); await q.waitForFunction(() => window.__map?.loaded(), null, { timeout: 90000 }); await q.waitForTimeout(20000);
  const head = await q.innerText('#asof'); check('the browser refreshes the news itself', /just now|min ago/.test(head), head);
  await q.click('nav [data-tab=news]'); await q.selectOption('#newsSort', 'open'); await q.waitForTimeout(500); const open = await q.innerText('#body'); check('free to republish', /Creative Commons/.test(open) && (await q.$$('#body [data-story]')).length > 3, open.slice(0, 500)); await q.screenshot({ path: `${OUT}/50-open.png` });
  await q.evaluate(() => document.querySelector('#body [data-story]').click()); await q.waitForTimeout(1200); const st = await q.innerText('#sheet'); check('licence shown', /Openly licensed, CC BY/.test(st), st.slice(0, 400)); await q.click('#sheet [data-do=close]'); await q.click('nav [data-tab=today]');
  await q.click('#layersBtn').catch(() => {}); await q.click('#layersBtn').catch(() => {});
  for (const [n, lon, lat, z] of [['a', -8, 27, 3.2], ['b', -10, 28, 4.6], ['c', -13, 25.5, 5.6], ['d', -13.2, 27.4, 7.4], ['e', -15.6, 22.6, 7], ['f', -13.1, 27.4, 9.3], ['g', -9.3, 27, 8]]) { await q.evaluate(([a, o, k]) => window.__map.jumpTo({ center: [a, o], zoom: k }), [lon, lat, z]); await q.evaluate(() => new Promise((ok) => { window.__map.once('idle', ok); setTimeout(ok, 9000); })); await q.screenshot({ path: `${OUT}/m-${n}.png`, clip: { x: 420, y: 0, width: 840, height: 800 } }); }
  await c.close();
}
console.log('NETWORK', JSON.stringify([...errs])); console.log(bad.length ? `FAILED ${bad.join('; ')}` : 'ALL PASS'); await b.close(); process.exit(bad.length ? 1 : 0);
