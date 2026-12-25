// Builds the folder that is published: the app, the data, and a page that already carries the top of the news.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { weight } from '../core/stories.js';

const root = path.resolve(import.meta.dirname, '..'), site = path.resolve(root, process.argv[2] ?? '_site');
await fs.rm(site, { recursive: true, force: true }); await fs.mkdir(site, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'web', 'core', 'data']) await fs.cp(path.join(root, f), path.join(site, f), { recursive: true });
await fs.rm(path.join(site, 'data/pulse.json'), { force: true });
const read = (f) => fs.readFile(path.join(site, 'data', f), 'utf8').then(JSON.parse, () => null);

const app = [...(await fs.readdir(path.join(site, 'web'))).filter((f) => /\.(js|css)$/.test(f)).map((f) => `web/${f}`), ...(await fs.readdir(path.join(site, 'core'))).map((f) => `core/${f}`)];
const vendor = ['maplibre-gl.js', 'maplibre-gl.css', 'archivo-latin-wght-normal.woff2'].map((f) => `web/vendor/${f}`);
const page = await fs.readFile(path.join(site, 'index.html'), 'utf8');
const hash = createHash('sha256').update(page);
for (const f of [...app, ...vendor].sort()) hash.update(await fs.readFile(path.join(site, f)));
const version = hash.digest('hex').slice(0, 12);

const [news, brief, watch] = await Promise.all(['news.json', 'brief.json', 'watch.json'].map(read));
let boot = null;
if (news) {
  const ids = new Set((brief?.sections ?? []).flatMap((s) => s.ids ?? []));
  const top = [...news.stories].filter((s) => !s.topics.includes('sport')).sort((a, b) => weight(b) - weight(a)).slice(0, 9);
  const stories = [...new Map([...top, ...news.stories.filter((s) => ids.has(s.id))].map((s) => [s.id, { ...s, by: s.by.slice(0, 1).concat(s.by.slice(1).map((b) => ({ site: b.site, from: b.from, date: b.date, title: '', url: '' }))) }])).values()];
  boot = { news: { asof: news.asof, writer: news.writer, translator: news.translator, sources: [], stories }, brief, watch: watch && { asof: watch.asof, signs: { countries: (watch.signs?.countries ?? []).slice(0, 6), lanes: [] }, ahead: (watch.ahead ?? []).filter((e) => ['vote', 'bank', 'figure'].includes(e.kind)).slice(0, 6) } };
}
const json = JSON.stringify(boot).replace(/</g, '\\u003c');
const early = `<link rel="preload" href="web/vendor/archivo-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>\n${app.filter((f) => f.endsWith('.js')).map((f) => `<link rel="modulepreload" href="${f}">`).join('\n')}`;
await fs.writeFile(path.join(site, 'index.html'), page.replace('<!--early-->', `<meta name="version" content="${version}">\n${early}`).replace('id="boot">null<', () => `id="boot">${json}<`));
const sw = await fs.readFile(path.join(site, 'sw.js'), 'utf8');
await fs.writeFile(path.join(site, 'sw.js'), sw.replace("const VERSION = 'local', FILES = [];", `const VERSION = '${version}', FILES = ${JSON.stringify([...app, ...vendor, 'manifest.webmanifest'])};`));
console.log(`site ${version}: page ${Math.round(json.length / 1024)} KB of news, ${stories(news)} stories`);
function stories(n) { return n?.stories.length ?? 0; }
