// Who tells a story: from which part of the world, from inside or outside the country concerned, and how many are government media.
import { words } from './stories.js';
import { COUNTRY, findCountries } from './names.js';
export const SIDES = { west: 'North America, Europe and Oceania', russia: 'Russia and Belarus', east: 'China and East Asia', asia: 'South and Southeast Asia', mena: 'Middle East and North Africa', africa: 'Sub-Saharan Africa', latin: 'Latin America and Caribbean', world: 'United Nations' };
const OF = {
  west: 'USA CAN GBR IRL FRA DEU BEL NLD LUX CHE AUT ITA ESP PRT GRC CYP MLT POL CZE SVK HUN ROU BGR HRV SVN SRB MNE BIH ALB MKD XKX EST LVA LTU FIN SWE NOR DNK ISL UKR MDA EUR AUS NZL GEO ARM',
  russia: 'RUS BLR', east: 'CHN HKG MAC TWN JPN KOR PRK MNG', asia: 'IND PAK BGD LKA NPL AFG KAZ KGZ UZB TJK TKM AZE SGP MYS IDN PHL VNM THA MMR KHM LAO BRN MDV BTN PNG FJI TLS',
  mena: 'MAR DZA TUN LBY EGY MRT SDN ISR PSE LBN SYR JOR IRQ IRN SAU YEM OMN ARE QAT BHR KWT TUR', latin: 'MEX CUB HTI DOM GTM HND SLV NIC CRI PAN COL VEN ECU PER BOL BRA PRY URY ARG CHL JAM TTO GUY SUR BLZ', world: 'UNO',
};
const SIDE = Object.fromEntries(Object.entries(OF).flatMap(([k, l]) => l.split(' ').map((c) => [c, k])));
export const sideOf = (code) => SIDE[code] ?? 'africa';

export function told(story, sources = []) {
  const state = new Set(sources.filter((x) => x.state).map((x) => x.site)), sides = {};
  for (const b of story.by) (sides[sideOf(b.from)] ??= []).push(b.site);
  const list = Object.entries(sides).map(([side, sites]) => ({ side, sites, share: sites.length / story.by.length })).sort((a, b) => b.sites.length - a.sites.length);
  return { sides: list, state: story.by.filter((b) => state.has(b.site)).map((b) => b.site) };
}
// Headlines about one event are not always grouped together. Before saying that nobody else carries a story, every headline read is compared:
// two or three words in common, country names aside, are enough to think it is the same subject.
const names = (s) => new Set(findCountries(s).flatMap((c) => (COUNTRY[c] ?? []).flatMap(words)));
export function quietOnes(stories, items, sources) {
  const bags = items.map((n) => ({ from: n.from, at: +new Date(n.date), w: new Set(words(n.title).filter((x) => x.length > 3)) }));
  const read = {}; for (const x of sources) if (x.ok && x.n > 0 && !['tech', 'science', 'sport', 'space'].includes(x.topic)) read[x.from] = (read[x.from] ?? 0) + 1;
  for (const s of stories) {
    delete s.quiet; delete s.side;
    if (s.by.length < 3 || s.topics.includes('sport')) continue;
    const home = s.where[0], sides = new Set(s.by.map((b) => sideOf(b.from))), absent = s.by.length >= 4 && read[home] >= 3 && !s.by.some((b) => b.from === home);
    if (!absent && sides.size > 1) continue;
    const land = names(s.title), seen = {}, at = +new Date(s.date);
    for (const b of s.by) for (const x of new Set(words(b.title))) seen[x] = (seen[x] ?? 0) + 1;
    const key = Object.keys(seen).filter((x) => x.length > 3 && !land.has(x) && (seen[x] > 1 || words(s.title).includes(x)));
    const echo = (n) => new Set(bags.filter((b) => Math.abs(b.at - at) < 72 * 36e5 && key.filter((x) => b.w.has(x)).length >= n).map((b) => b.from));
    if (absent && !echo(2).has(home)) s.quiet = read[home];
    if (sides.size === 1 && [...echo(3)].every((c) => sides.has(sideOf(c)))) s.side = [...sides][0];
  }
  return stories;
}
// The browser can add an outlet later, so both are looked at again.
export const oneSided = (s) => !!s.side && s.by.every((b) => sideOf(b.from) === s.side);
export const silentAtHome = (s) => (s.quiet && !s.by.some((b) => b.from === s.where[0]) ? { home: s.where[0], read: s.quiet } : null);
export function insideOut(stories, code) {
  const about = stories.filter((s) => s.where.slice(0, 2).includes(code) && !s.topics.includes('sport'));
  return { inside: about.filter((s) => s.by.some((b) => b.from === code)), abroad: about.filter((s) => !s.by.some((b) => b.from === code)) };
}
