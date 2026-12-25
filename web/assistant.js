// The assistant: finds the right service for a question, answers with sourced facts at once,
// then lets the open model phrase them when it is ready. English and French.
import { $, esc, safeUrl, shortDate, store } from './ui.js';
import * as sv from './services.js';
import { plain, readQuestion, matchPlaces } from '../core/ask.js';
import { searchStories, weight } from '../core/stories.js';
import { findCountries } from '../core/names.js';
import { supported } from '../core/check.js';
import { numbersAgree } from '../core/report.js';
import { METHODS, format } from '../core/measure.js';
import { ai, startAi, stopAi, mayAutoStart, writeWith, onAi, SIZES } from './ai.js';

let c, busy = 0, abort;
export const connect = (context) => { c = context; onAi(showAi); };
export const isFrench = (t) => /[àâçéèêëîïôùûœ]/i.test(t) || /\b(le|la|les|des|du|est|quel\w*|combien|meteo|prix|cours|depuis|au|aux|pourquoi|comment|bonjour|quoi|sur|dans|demain|aujourd)\b/i.test(plain(t));
const CODES = { dollar: 'USD', dollars: 'USD', euro: 'EUR', euros: 'EUR', dirham: 'MAD', dirhams: 'MAD', dh: 'MAD', dhs: 'MAD', pound: 'GBP', pounds: 'GBP', livres: 'GBP', yen: 'JPY', yuan: 'CNY', $: 'USD', '€': 'EUR', '£': 'GBP' };
const code = (s) => { const u = s?.trim(); const x = CODES[plain(u ?? '')] ?? u?.toUpperCase(); return c.S.world.fx?.rates[x] ? x : null; };
const src = (label, url) => ({ label, url });
const fromStory = (s) => src(`${s.by[0].site}: ${s.by[0].title}`, s.by[0].url);
const GOODS = [['brent', /brent|\boil\b|petrole|crude|baril|barrel/], ['wti', /\bwti\b/], ['henryhub', /henry hub|us (natural )?gas|gaz americain/], ['ttf', /europe\w* gas|gas in europe|gaz (en )?europe\w*|natural gas|gaz naturel/], ['copper', /copper|cuivre/], ['aluminium', /alumini?um/], ['ironore', /iron ore|minerai de fer|\bfer\b/], ['nickel', /nickel/], ['uranium', /uranium/], ['wheat', /wheat|\bble\b/], ['maize', /maize|\bcorn\b|\bmais\b/], ['soy', /soy\w*|soja/], ['rice', /\brice\b|\briz\b/], ['sugar', /sugar|sucre/], ['coffee', /coffee|cafe/]];
const FRENCH = { brent: 'Pétrole Brent', wti: 'Pétrole américain (WTI)', henryhub: 'Gaz naturel américain', ttf: 'Gaz, Europe', copper: 'Cuivre', aluminium: 'Aluminium', ironore: 'Minerai de fer', nickel: 'Nickel', uranium: 'Uranium', wheat: 'Blé', maize: 'Maïs', soy: 'Soja', rice: 'Riz', sugar: 'Sucre', coffee: 'Café arabica' };
const FACT = [['inflation', /inflation/], ['jobless', /unemployment|chomage|jobless/], ['growth', /(economic|gdp) growth|croissance/], ['gdpcap', /gdp per (capita|person)|pib par (habitant|personne)/], ['gdp', /\bgdp\b|\bpib\b|size of the economy/], ['pop', /population|how many people|combien d habitants|habitants/], ['life', /life expectancy|esperance de vie/], ['internet', /internet users|acces a internet/], ['renew', /renewable|renouvelable/], ['exports', /exports? share|part des exportations/]];
const PRICE = /\b(prices?|prix|cours|cost|coute|worth|market|marche|rate|taux|trading at)\b/;
const cut = (q, re) => q.replace(re, ' ').replace(/\b(what|whats|is|the|in|at|for|of|like|will|it|be|today|tomorrow|now|this|week|weekend|how|quel\w*|quelle|est|le|la|les|a|au|aux|en|de|du|des|d|l|il|fait|fera|t|demain|aujourd|hui|cette|semaine|ce|sera|sur|pour|near|there|any|going|to|on|s)\b/g, ' ').replace(/[^\p{L}\d\-,. ]/gu, ' ').replace(/\s+/g, ' ').trim();

// Decides whether a question needs a satellite comparison. Those go through the plan screen.
export function wantsSatellite(text, places) {
  const q = plain(text);
  if (/\b(news|headline\w*|actualite\w*|price|prix|cours|why|pourquoi|weather|meteo|inflation|gdp|pib|who|qui|attack\w*|war|guerre)\b/.test(q)) return false;
  const p = readQuestion(text, places), where = p.known.length || p.coords || p.search;
  if (!where) return false;
  if (/\b(ships?|vessels?|navires?|bateaux|tankers?)\b.*\b(a day|per day|each day|daily|par jour)\b/.test(q)) return false;
  if (/\b(satellite|imagery|images? of|before and after|avant apres|compare|comparer)\b/.test(q) || p.coords) return true;
  if (/\b(ships?|vessels?|navires?|bateaux|tankers?|flar\w*|torch\w*|ponds?|reservoirs?|dams?|barrages?|vegetation|deforest\w*|water|eau|hot ?spots?|cleared|bare)\b/.test(q)) return true;
  return /\b(chang\w*|construct\w*|expan\w*|built|building|chantier|travaux|evolu\w*)\b/.test(q) && (p.known.length > 0 || !p.assumedDates) && !findCountries(text).length;
}

async function reply(text) {
  const fr = isFrench(text), L = (en, f) => (fr ? f : en), q = plain(text), S = c.S, loc = fr ? 'fr-FR' : 'en-GB';
  const nf = (v, d = 2) => v.toLocaleString(loc, { maximumFractionDigits: d });
  const lands = findCountries(text);
  let m;
  // Money
  if ((m = /([\d][\d\s.,]*)?\s*([a-z$€£]+)\s+(?:to|in|into|en|a|vers)\s+([a-z$€£]+)\s*\??$/i.exec(text.trim().replace(/à/g, 'a').replace(/^(convert|convertir|combien font|how much is|what is)\s+/i, '')))) {
    const a = code(m[2]), b = code(m[3]), n = m[1] ? +m[1].replace(/[\s,](?=\d{3}\b)/g, '').replace(',', '.') : 1;
    if (a && b && a !== b && n >= 0) return { text: `${nf(n)} ${a} = ${nf(n * sv.rate(a, b))} ${b}`, note: L(`Middle rate of ${shortDate(S.world.fx.date)}. Banks add a margin.`, `Taux moyen du ${shortDate(S.world.fx.date)}. Les banques ajoutent une marge.`), sources: [src('Rates By Exchange Rate API', 'https://www.exchangerate-api.com')], next: [L('Price of oil', 'Prix du pétrole')] };
  }
  // Weather
  const W = /\b(weather|forecast|temperature|rain\w*|snow\w*|wind\w*|waves?|swell|air quality|pollution|meteo|pluie|pleu\w*|neige|vent|vagues?|houle|qualite de l air|chaud|froid|sunny|soleil)\b/g;
  if (W.test(q)) {
    const name = cut(q, W);
    if (!name) return { text: L('For which place? For example: weather in Safi.', 'Pour quel lieu ? Par exemple : météo à Safi.'), kind: 'weather' };
    // A town is meant more often than the watched site near it, unless the site's full name is given.
    const known = matchPlaces(name, c.all())[0], exact = known && plain(name).includes(plain(known.name));
    const at = exact ? known : (await c.geocode(name).catch(() => []))[0] ?? known;
    if (!at) return { text: L(`I could not find “${name}” on the map.`, `Je n’ai pas trouvé « ${name} » sur la carte.`) };
    const w = await sv.weatherAt(at.lat, at.lon), n = w.w?.current, d = w.w?.daily;
    c.flyTo(at, 7);
    return {
      kind: 'weather', text: n ? L(`${at.name}: ${Math.round(n.temperature_2m)} °C and ${sv.sky(n.weather_code)}. Tomorrow ${Math.round(d.temperature_2m_min[1])} to ${Math.round(d.temperature_2m_max[1])} °C, ${d.precipitation_sum[1] ? `${nf(d.precipitation_sum[1], 1)} mm of rain` : 'no rain'}.`, `${at.name} : ${Math.round(n.temperature_2m)} °C, ${sv.sky(n.weather_code, true)}. Demain ${Math.round(d.temperature_2m_min[1])} à ${Math.round(d.temperature_2m_max[1])} °C, ${d.precipitation_sum[1] ? `${nf(d.precipitation_sum[1], 1)} mm de pluie` : 'sans pluie'}.`) : L('The weather service is not answering right now.', 'Le service météo ne répond pas pour l’instant.'),
      html: n ? sv.weatherHtml(w, true) : '', sources: [],
    };
  }
  // Ships through a strait
  if (/\b(ships?|vessels?|navires?|bateaux|transits?|passages?|traffic|trafic|tankers?)\b/.test(q)) {
    const lane = c.lanes().find((l) => plain(l.name).split(/[^a-z]+/).some((w) => w.length > 4 && !['strait', 'canal', 'channel'].includes(w) && q.includes(w)));
    if (lane) { const d = Math.round((lane.now / lane.past - 1) * 100); return { text: L(`${lane.now} ships a day passed ${lane.name} in the latest week, ${Math.abs(d) < 3 ? 'about the same as' : `${Math.abs(d)}% ${d > 0 ? 'more' : 'fewer'} than`} in the three months before.`, `${lane.now} navires par jour ont franchi ${lane.name} la dernière semaine connue, ${Math.abs(d) < 3 ? 'à peu près comme' : `${Math.abs(d)} % ${d > 0 ? 'de plus que' : 'de moins que'}`} sur les trois mois précédents.`), note: L(`Data to ${shortDate(lane.rows.at(-1)[0])}.`, `Données jusqu’au ${shortDate(lane.rows.at(-1)[0])}.`), sources: [src('IMF PortWatch', 'https://portwatch.imf.org')], next: [L(`News about ${lane.name}`, `Actualités ${lane.name}`)] }; }
  }
  // Prices
  if (/\b(bitcoin|btc|ethereum|crypto)\b/.test(q)) { await sv.loadCrypto(); const p = S.crypto; if (p?.bitcoin) return { text: `Bitcoin $${nf(p.bitcoin.usd, 0)}, Ethereum $${nf(p.ethereum.usd, 0)}.`, note: L('Live price. Not financial advice.', 'Prix en direct. Ceci n’est pas un conseil financier.'), sources: [src('CoinGecko', 'https://www.coingecko.com')] }; }
  if (/\b(dap|map|tsp|phosphat\w*|fertili[sz]er|engrais|sulphur|soufre|urea|uree|potash)\b/.test(q) && PRICE.test(q) && S.world.fertilizer?.length) {
    const kinds = ['dap', 'map', 'tsp', 'sulphur', 'urea', 'potash'].filter((k) => new RegExp(`\\b${k}\\b`).test(q) || (k === 'sulphur' && /soufre/.test(q)));
    const l = S.world.fertilizer.filter((f) => !kinds.length || kinds.some((k) => plain(f.name).includes(k))).slice(0, 5);
    if (l.length) return { text: L('Latest trade prices I have:', 'Derniers prix d’échange connus :'), html: `<ul>${l.map((f) => `<li>${esc(f.name)}: <b>$${nf(f.value, 0)}</b>/t, ${new Date(f.date).toLocaleDateString(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</li>`).join('')}</ul>`, note: L('Averages of what importers paid, not spot quotes.', 'Moyennes payées par les importateurs, pas des cotations.'), sources: [src('PriceWatch', 'https://apex1s.github.io/PriceWatch/')], next: [L('News about phosphate', 'Actualités phosphate')] };
  }
  const good = GOODS.find(([, re]) => re.test(q));
  if (good && (PRICE.test(q) || q.split(' ').length <= 2)) {
    const k = S.world.markets?.find((x) => x.id === good[0]);
    if (k) { const a = k.rows.at(-1), b = k.rows.at(k.freq === 'd' ? -22 : -2), y = k.rows.at(k.freq === 'd' ? -251 : -13), p = (z) => (z ? `${a[1] >= z[1] ? '+' : '−'}${nf(Math.abs(a[1] / z[1] - 1) * 100, 1)}%` : '?'); const day = new Date(a[0]).toLocaleDateString(loc, { day: k.freq === 'd' ? 'numeric' : undefined, month: 'long', year: 'numeric', timeZone: 'UTC' }); return { text: L(`${k.name}: ${nf(a[1])} ${k.unit} (${day}). ${p(b)} over a month, ${p(y)} over a year.`, `${FRENCH[k.id] ?? k.name} : ${nf(a[1])} ${k.unit} (${day}). ${p(b)} sur un mois, ${p(y)} sur un an.`), html: `<button class="btn" data-market="${k.id}">${L('See the chart', 'Voir le graphique')}</button>`, note: L(k.freq === 'd' ? 'Daily price. Not financial advice.' : 'Monthly average. Not financial advice.', 'Ceci n’est pas un conseil financier.'), sources: [src(`${k.source}, FRED`, 'https://fred.stlouisfed.org')], next: [L(`News about ${k.name.split(/[ ,]/)[0].toLowerCase()}`, `Actualités ${(FRENCH[k.id] ?? k.name).split(/[ ,]/)[0].toLowerCase()}`)] }; }
  }
  // Country figures
  const fact = FACT.find(([, re]) => re.test(q));
  if (fact && lands.length && S.countries) {
    const f = S.countries.facts.find((x) => x.key === fact[0]);
    const l = lands.map((x) => S.countries.list[x]).filter((k) => k?.facts[f.key]);
    if (l.length) return { text: l.map((k) => `${k.name}: ${sv.factText(f, k.facts[f.key][0])} (${f.label.toLowerCase()}, ${k.facts[f.key][1]})`).join('. ') + '.', html: `<div class="btns">${lands.map((x) => `<button class="btn" data-country="${x}">${esc(sv.nation(x))}: ${L('full profile', 'profil complet')}</button>`).join('')}</div>`, sources: [src('World Bank', 'https://data.worldbank.org')] };
  }
  // Disasters
  if (/\b(earthquakes?|seismes?|tremblements?|cyclones?|hurricanes?|typhoons?|volcano\w*|volcans?|wildfires?|tsunami|disasters?|catastrophes?|floods?|inondations?)\b/.test(q)) {
    await c.loadLive('quakes').catch(() => {});
    const only = /earthquake|seisme|tremblement/.test(q) ? 'Earthquake' : /cyclone|hurricane|typhoon/.test(q) ? 'Cyclone' : /volca/.test(q) ? 'Volcano' : /flood|inondation/.test(q) ? 'Flood' : /wildfire/.test(q) ? 'Wildfire' : null;
    const h = (S.world.hazards ?? []).filter((x) => (!only || x.kind === only) && (!lands.length || lands.some((l) => x.country?.includes(sv.nation(l)))));
    const qk = only === 'Earthquake' || !only ? [...(S.quakes ?? [])].filter((x) => !lands.length || lands.some((l) => x.place?.includes(sv.nation(l)))).sort((a, b) => b.mag - a.mag).slice(0, 3) : [];
    const st = searchStories(sv.stories(), text, { limit: 3 });
    return { text: h.length || qk.length ? L(`${h.length ? `${h.length} orange or red alert${h.length === 1 ? '' : 's'} right now.` : 'No orange or red alert right now.'}${qk[0] ? ` Strongest earthquake this week: magnitude ${qk[0].mag.toFixed(1)}, ${qk[0].place}.` : ''}`, `${h.length ? `${h.length} alerte${h.length > 1 ? 's' : ''} orange ou rouge.` : 'Aucune alerte orange ou rouge.'}${qk[0] ? ` Plus fort séisme de la semaine : magnitude ${nf(qk[0].mag, 1)}, ${qk[0].place}.` : ''}`) : L('No orange or red alert matches right now.', 'Aucune alerte orange ou rouge ne correspond pour l’instant.'), html: h.slice(0, 5).map(sv.hazardRow).join('') + st.map(sv.storyRow).join(''), sources: [src('GDACS', 'https://www.gdacs.org'), src('USGS', 'https://earthquake.usgs.gov')] };
  }
  // Space
  if (/\b(launch\w*|rocket\w*|lancements?|fusees?)\b/.test(q)) { const l = sv.nextLaunches().slice(0, 4); if (l.length) return { text: L(`Next: ${l[0].name}, ${sv.launchTime(l[0])}${l[0].sure ? '' : ' (to confirm)'}.`, `Prochain : ${l[0].name}, ${new Date(l[0].date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}${l[0].sure ? '' : ' (à confirmer)'}.`), html: `<ul>${l.slice(1).map((x) => `<li>${esc(x.name)}: ${sv.launchTime(x)}</li>`).join('')}</ul>`, sources: [src('The Space Devs', 'https://thespacedevs.com')] }; }
  if (/\b(solar storm|aurora\w*|geomagnetic|space weather|tempete solaire|aurores?)\b/.test(q)) { const k = await sv.loadKp(); if (k != null) return { text: sv.kpText(k), sources: [src('NOAA', 'https://www.swpc.noaa.gov')] }; }
  // Unusual readings
  if (/\b(unusual|alerts?|anomal\w*|inhabituel\w*|alertes?|anormal\w*)\b/.test(q)) {
    const l = (S.state.events ?? []).filter((e) => c.placeById(e.id));
    return { text: l.length ? L(`${l.length} watched places are far from their usual level.`, `${l.length} lieux suivis s’écartent de leur niveau habituel.`) : L('Nothing unusual in the latest satellite readings.', 'Rien d’inhabituel dans les dernières mesures satellite.'), html: l.slice(0, 6).map((e) => { const p = c.placeById(e.id); return `<button class="row" data-place="${esc(p.id)}"><b>${esc(p.name)}</b><span class="val ${e.dir}">${esc(format(p.method, e.value))}</span><span class="soft">${METHODS[p.method].label}, ${L('usually', 'd’habitude')} ${esc(format(p.method, e.typical))}</span></button>`; }).join(''), sources: [] };
  }
  // A watched place by name
  const spot = matchPlaces(text, c.all())[0];
  if (spot && !/\b(news|actualite\w*)\b/.test(q)) {
    const s = c.statusOf(spot), st = sv.stories().filter((x) => x.spots.includes(spot.id)).slice(0, 4), h = METHODS[spot.method];
    const facts = [s.now ? `${spot.name}: ${h.label} ${format(spot.method, s.now.value)} on ${shortDate(s.now.date)}${s.typical != null ? `, usually ${format(spot.method, s.typical)}` : ''}. ${h.says}.` : `${spot.name}: no satellite reading yet.`, spot.note, ...st.map((x) => x.title)].filter(Boolean);
    return { text: s.now ? L(`${spot.name}: ${h.label.toLowerCase()} ${format(spot.method, s.now.value)} on ${shortDate(s.now.date)}${s.typical != null ? `, usually ${format(spot.method, s.typical)}` : ''}.`, `${spot.name} : ${format(spot.method, s.now.value)} le ${new Date(s.now.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} (${h.label.toLowerCase()})${s.typical != null ? `, d’habitude ${format(spot.method, s.typical)}` : ''}.`) : facts[0], html: `<div class="btns"><button class="btn main" data-place="${esc(spot.id)}">${L('Open it', 'Ouvrir')}</button></div>${st.map(sv.storyRow).join('')}`, facts: st.length ? facts : null, sources: st.map(fromStory), next: [L(`Has ${spot.name} changed since last year?`, `${spot.name} a-t-il changé depuis 1 an ?`), L(`Weather at ${spot.name}`, `Météo à ${spot.name}`)] };
  }
  // The day in brief
  if (/\b(briefing|brief|what s new|what is new|top stories|main news|quoi de neuf|resume du jour|a la une)\b/.test(q) && !lands.length && q.split(' ').length < 9) {
    const st = sv.topStories(6);
    return { text: L('The most covered stories right now:', 'Les sujets les plus couverts en ce moment :'), html: st.map(sv.storyRow).join(''), facts: st.map((s) => s.title), sources: st.map(fromStory) };
  }
  // News
  const st = searchStories(sv.stories(), text, { limit: 6 });
  const about = /^(who|what|qui|qu|c est quoi|define|definition)\b/.test(q) && !/\b(happen\w*|news|latest|passe|going)\b/.test(q);
  if (st.length && !about) {
    const only = lands.length === 1 && c.S.countries?.list[lands[0]];
    const outlets = new Set(st.flatMap((s) => s.by.map((b) => b.site))).size;
    return { kind: 'news', text: L(`${st.length} recent ${st.length === 1 ? 'story' : 'stories'} from ${outlets} ${outlets === 1 ? 'outlet' : 'outlets'}. Most covered: ${[...st].sort((a, b) => weight(b) - weight(a))[0].title}`, `${st.length} sujet${st.length > 1 ? 's' : ''} récent${st.length > 1 ? 's' : ''} dans ${outlets} média${outlets > 1 ? 's' : ''}. Le plus couvert : ${[...st].sort((a, b) => weight(b) - weight(a))[0].title}`), html: st.map(sv.storyRow).join('') + (only ? `<div class="btns" style="margin-top:8px"><button class="btn" data-country="${lands[0]}">${esc(only.name)}: ${L('profile', 'profil')}</button></div>` : ''), facts: st.flatMap((s) => s.by.slice(0, 3).map((b) => b.title)).filter((t, i, l) => l.indexOf(t) === i).slice(0, 12), sources: st.map(fromStory) };
  }
  // Asked for news, and there is none: say so instead of answering something else.
  if (/\b(news|latest|headlines?|actualites?|nouvelles|happen\w*|passe)\b/.test(q)) return { text: L('No recent story on that from the outlets I read. Follow the word in Mine and it will show on Today when one appears.', 'Aucun article récent là-dessus dans les médias que je lis. Suivez ce mot dans Mine : il apparaîtra sur Today dès qu’un article sort.'), sources: [], next: [L('What’s new?', 'Quoi de neuf ?')] };
  // Encyclopedia
  const lang = fr ? 'fr' : 'en', term = cut(q, /\b(who|qui|tell me about|parle moi de|define|definition|explain|explique|c est quoi|que|qu|are|was|does|mean|do|you|know|about|connais|tu|un|une|an)\b/g) || text;
  try {
    const d = await c.json(`https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(term)}&gsrlimit=1&prop=extracts|info&exintro=1&explaintext=1&exsentences=4&inprop=url&format=json&origin=*`);
    const page = Object.values(d.query?.pages ?? {})[0];
    // A search engine always returns something. Only a page about the words asked for counts.
    const asked = plain(term).split(/[^a-z0-9]+/).filter((x) => x.length > 2), page0 = plain(`${page?.title} ${page?.extract?.slice(0, 300)}`);
    if (page?.extract && asked.length && asked.filter((x) => page0.includes(x)).length >= Math.ceil(asked.length / 2)) { const x = page.extract.replace(/\s+/g, ' ').trim(); return { text: x.length > 520 ? `${x.slice(0, x.lastIndexOf(' ', 500))}…` : x, html: st.slice(0, 3).map(sv.storyRow).join(''), sources: [src(`Wikipedia: ${page.title}`, page.fullurl)], wiki: true }; }
  } catch { /* falls through to the honest answer */ }
  return { text: L('I found nothing solid on that in my sources, so I will not guess. I can search recent news, prices, weather, countries, disasters, launches and satellite images.', 'Je n’ai rien trouvé de solide là-dessus dans mes sources, donc je ne vais pas deviner. Je peux chercher dans l’actualité, les prix, la météo, les pays, les catastrophes, les lancements et les images satellite.'), sources: [], next: [L('What’s new?', 'Quoi de neuf ?')] };
}

// ---------- Conversation ----------
export function open() {
  const { S } = c;
  S.chat ??= [];
  const intro = `<p>Ask about the news, a country, a price, the weather or any place on Earth. En français aussi.</p><div class="chips">${['What’s new?', 'Latest on phosphate', 'Weather in Casablanca', 'Price of oil', '100 EUR to MAD', 'Ships a day in Hormuz', 'Inflation in Morocco', 'Has Jorf Lasfar changed since last year?'].map((t) => `<button data-hint="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  c.openSheet('Assistant', 'Answers from the sources in Marsad', `<div id="chat" aria-live="polite">${S.chat.length ? S.chat.map(turn).join('') : intro}</div><div id="aiBox"></div>`, `<form id="follow"><label class="sr" for="fq">Your question</label><input id="fq" maxlength="300" autocomplete="off" placeholder="Ask a follow-up"><button class="btn main">Send</button></form>`);
  c.S.inChat = true;
  showAi(); scroll();
  if (matchMedia('(hover: hover)').matches) $('#fq')?.focus({ preventScroll: true });
}
const turn = (t) => `<article class="turn" data-turn="${t.id}"><p class="mine">${esc(t.q)}</p>${t.a ? body(t.a) : `<p class="soft wait">${isFrench(t.q) ? 'Je cherche' : 'Looking it up'}</p>`}</article>`;
function body(a) {
  return `<div class="said">${a.ai ? `<p>${esc(a.ai).replace(/\n+/g, '</p><p>')}</p>` : `<p>${esc(a.text)}</p>`}</div>${a.aiBy ? `<p class="soft small">${esc(a.aiBy)}</p>` : ''}${a.html ?? ''}${a.note ? `<p class="soft small">${esc(a.note)}</p>` : ''}
    ${a.sources?.length ? `<details class="small"><summary>${a.sources.length === 1 ? 'Source' : `${a.sources.length} sources`}</summary>${a.sources.map((s) => `<a class="ref" href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`).join('')}</details>` : ''}
    ${a.next?.length ? `<div class="chips">${a.next.map((t) => `<button data-hint="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}`;
}
const scroll = () => { const l = $('#chat .turn:last-child'); l?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
function redraw(t) { const el = $(`[data-turn="${t.id}"]`); if (el) el.outerHTML = turn(t); }

export async function say(text) {
  text = text.trim();
  if (!text) return;
  const { S } = c;
  abort?.abort();
  let full = text;
  // “And in Safi?” repeats the previous kind of question for the new place.
  const more = /^(?:and|et|what about|how about|and what about)\s+(?:in |at |for |a |à |au |en |pour )?(.{2,60}?)\??$/i.exec(text);
  if (more && S.lastKind) full = `${S.lastKind === 'weather' ? (isFrench(text) ? 'météo à' : 'weather in') : (isFrench(text) ? 'actualités' : 'news about')} ${more[1]}`;
  if (wantsSatellite(full, c.all())) return c.satellite(full);
  const t = { id: ++busy, q: text };
  (S.chat ??= []).push(t);
  if (S.chat.length > 30) S.chat.shift();
  open();
  try { t.a = await reply(full); } catch (e) { console.warn(e); t.a = { text: isFrench(text) ? 'Une source n’a pas répondu. Réessayez dans une minute.' : 'A source did not answer. Try again in a minute.' }; }
  S.lastKind = t.a.kind ?? null;
  redraw(t);
  scroll();
  if (t.a.facts?.length) {
    if (ai.state === 'ready') await phrase(t);
    else if (await mayAutoStart()) { startAi().then(() => { if (ai.state === 'ready' && S.chat.at(-1) === t) phrase(t); }); }
  }
}
async function phrase(t) {
  const fr = isFrench(t.q), a = t.a, facts = a.facts.map((f, i) => `${i + 1}. ${f}`).join('\n');
  const mine = (abort = new AbortController());
  const label = fr ? `Rédigé par ${ai.name}, un modèle ouvert, à partir des sources ci-dessous.` : `Written by ${ai.name}, an open model, from the sources below.`;
  try {
    const out = await writeWith(
      `You answer questions from a numbered list of recent headlines and facts. Use only that list. Do not add names, numbers, dates, causes or opinions that are not in it. If the list does not answer the question, say so. Answer in ${fr ? 'French' : 'English'}, in two to four short plain sentences, without lists or headings.`,
      `Facts:\n${facts}\n\nQuestion: ${t.q}`,
      (x) => { a.ai = x; a.aiBy = fr ? `${ai.name} écrit` : `${ai.name} is writing`; redraw(t); }, mine.signal);
    if (mine.signal.aborted) { delete a.ai; delete a.aiBy; return redraw(t); }
    const { text, removed } = vet(out, facts, fr);
    if (text) { a.ai = text; a.aiBy = `${label}${removed ? (fr ? ' Des phrases non vérifiables ont été retirées.' : ' Sentences it could not support were removed.') : ''}`; } else { delete a.ai; a.aiBy = fr ? 'Le modèle a ajouté des éléments absents des sources, son texte a été refusé.' : 'The model added things that are not in the sources, so its text was refused.'; }
  } catch (e) {
    console.warn(e); delete a.ai; delete a.aiBy;
    if (e.message === 'slow') { stopAi(); store.set('ai', 'off'); ai.note = 'The open model is too slow on this device, so it was switched off. Answers still work without it.'; showAi(); }
  }
  redraw(t);
}
// Keeps only sentences whose numbers and names are in the facts.
export function vet(out, facts, fr) {
  const plainOut = out.replace(/\s*[[(]\d+(?:\s*,\s*\d+)*[\])]/g, '').replace(/[*_#`]/g, '').trim();
  const parts = plainOut.match(/[^.!?\n]+(?:[.!?](?=\s|$)|\.(?=\S)[^.!?\n]*)*[.!?]?/g)?.map((s) => s.trim()).filter((s) => s.length > 2) ?? [];
  const bare = facts.replace(/^\d+\. /gm, '');
  const ok = parts.filter((s) => (fr ? numbersAgree(s, bare) : supported(s, bare)));
  return { text: ok.length >= Math.max(1, parts.length / 2) ? ok.join(' ') : '', removed: parts.length - ok.length };
}

// ---------- Model status ----------
export function aiHtml() {
  if (ai.state === 'ready') return `<p class="soft small">${esc(ai.name)} is running on this computer. <button class="link" data-do="aiOff">Turn it off</button></p>`;
  if (ai.state === 'loading') return `<div class="box small"><p>Getting the open model ${esc(ai.name)}, once. You can keep asking.</p><progress max="1" value="${ai.progress}" aria-label="Download"></progress><button class="link" data-do="aiOff">Stop, answer without it</button></div>`;
  if (ai.note) return `<p class="soft small">${esc(ai.note)}</p>`;
  return `<div class="box small"><p>Want answers written in full sentences? An open model can run on this device: free, private, one download.</p><div class="btns">${Object.entries(SIZES).map(([k, s]) => `<button class="btn" data-ai="${k}">${esc(s.label)}</button>`).join('')}</div></div>`;
}
export function showAi() { for (const el of [$('#aiBox'), $('#aiMine')]) if (el) el.innerHTML = aiHtml(); }
export { startAi, stopAi, ai };
