// Reads every outlet and groups the headlines into stories.
import { get } from '../core/imagery.js';
import { groupStories, weight } from '../core/stories.js';
import { readFeed } from '../core/rss.js';
import { quietOnes } from '../core/angles.js';
import { SOURCES } from './sources.mjs';

export async function readNews(old, places) {
  const queue = [...SOURCES], items = [], sources = [];
  await Promise.all(Array.from({ length: 16 }, async () => {
    for (let s; (s = queue.shift());) {
      const row = { site: s.site, from: s.from, topic: s.topic, ...(s.state ? { state: 1 } : {}), ...(s.open ? { open: s.open } : {}), ...(s.live ? { live: s.url, lang: s.lang } : {}), home: new URL(s.url).origin };
      try {
        const r = await get(s.url, { timeout: 25000, headers: { 'user-agent': 'Marsad (https://github.com/Apex1s/marsad)' } }, 2);
        const list = readFeed(await r.text()).filter((n) => Date.now() - new Date(n.date) < (['world', 'business', 'morocco'].includes(s.topic) ? 3 : 7) * 864e5).slice(0, 40);
        items.push(...list.map((n) => ({ ...n, site: s.site, from: s.from, lang: s.lang, topic: s.topic })));
        sources.push({ ...row, ok: true, n: list.length });
      } catch (e) {
        console.log(`news ${s.site}: ${e.message}`);
        sources.push({ ...row, ok: false, n: 0 });
      }
    }
  }));
  const good = sources.filter((s) => s.ok).length;
  console.log(`news: ${good} of ${SOURCES.length} outlets, ${items.length} headlines`);
  if (good < SOURCES.length / 3) throw new Error('too few outlets answered');
  const seen = new Set();
  const unique = items.filter((n) => !seen.has(n.url) && seen.add(n.url));
  const stories = quietOnes(groupStories(unique, places), unique, sources);
  // Keep what matters most and what is newest, within a size a phone can load.
  const keep = new Set([...stories].sort((a, b) => weight(b) - weight(a)).slice(0, 450).concat(stories.slice(0, 250), stories.filter((s) => s.topics.includes('morocco') || s.topics.includes('fertilizer') || s.topics.includes('law') || s.where.includes('MAR'))).map((s) => s.id));
  const texts = new Map(unique.map((n) => [n.url, n.text])); // used by the briefing only, never published
  return { file: { asof: new Date().toISOString(), sources: sources.sort((a, b) => a.site.localeCompare(b.site)), stories: stories.filter((s) => keep.has(s.id)) }, texts };
}
