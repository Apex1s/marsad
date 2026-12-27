// The map: globe, base images, places and live layers.
import { isoDay } from '../core/geo.js';
import { wholeMorocco } from './morocco.js';
export const CATS = {
  shipping: ['Shipping lanes', '#3f9bff'], ports: ['Ports', '#12b8a6'], fertilizer: ['Fertilizer', '#86c232'], metals: ['Metals and mines', '#f0743e'],
  energy: ['Energy', '#f5b916'], battery: ['Battery metals', '#e36bc8'], datacentres: ['Data centres', '#a99cff'], mine: ['My places', '#ffffff'],
};
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';
const raster = (tiles, maxzoom, attribution) => ({ type: 'raster', tiles: [tiles], tileSize: 256, maxzoom, attribution });
// Slightly dimmed: bright deserts and cloud are tiring next to dark panels.
const SOFT = { 'raster-brightness-max': 0.76, 'raster-saturation': -0.35, 'raster-contrast': -0.05 };
const empty = { type: 'FeatureCollection', features: [] };
export const dailyTiles = (day) => `${GIBS}/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;

export function createMap() {
  const color = ['match', ['get', 'cat'], ...Object.entries(CATS).flatMap(([k, v]) => [k, v[1]]), '#fff'];
  const text = (size, extra = {}) => ({ 'text-font': ['Archivo'], 'text-size': size, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true, ...extra });
  const halo = { 'text-color': '#fff', 'text-halo-color': '#0b0a24', 'text-halo-width': 1.6 };
  const geo = (extra) => ({ type: 'geojson', data: empty, ...extra });
  wholeMorocco(maplibregl);
  const map = new maplibregl.Map({
    container: 'map', center: [-2, 24], zoom: 2, minZoom: 0.6, maxZoom: 17, attributionControl: false, maxPitch: 60,
    style: {
      version: 8,
      projection: { type: 'globe' },
      sources: {
        mosaic: raster('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', 14, '<a href="https://s2maps.eu">Sentinel-2 cloudless</a> by <a href="https://eox.at">EOX</a> (Copernicus 2016)'),
        daily: raster(dailyTiles(isoDay(Date.now() - 864e5)), 9, 'NASA GIBS, NOAA-20 VIIRS'),
        night: raster(`${GIBS}/VIIRS_CityLights_2012/default/2012-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg`, 8, 'NASA Earth at Night'),
        names: raster('names://tiles.maps.eox.at/wmts/1.0.0/overlay_bright_3857/default/g/{z}/{y}/{x}.png', 14, '© OpenStreetMap contributors, overlay by EOX, Morocco’s outline from Natural Earth'),
        dark: geo(), orbits: geo(), sats: geo(), quakes: geo(), hazards: geo(), alerts: geo(), newsdots: geo(), signs: geo(), lanes: geo(), frame: geo(), heat: geo(), volcanoes: geo(), war: geo(), route: geo(), before: geo(), stops: geo(),
        places: geo({ cluster: true, clusterRadius: 34, clusterMaxZoom: 7 }),
      },
      layers: [
        { id: 'back', type: 'background', paint: { 'background-color': '#0b1230' } },
        { id: 'mosaic', type: 'raster', source: 'mosaic', paint: SOFT },
        { id: 'daily', type: 'raster', source: 'daily', layout: { visibility: 'none' }, paint: SOFT },
        { id: 'night', type: 'raster', source: 'night', layout: { visibility: 'none' } },
        { id: 'names', type: 'raster', source: 'names', paint: { 'raster-opacity': 0.6 } },
        { id: 'dark', type: 'fill', source: 'dark', layout: { visibility: 'none' }, paint: { 'fill-color': '#03020f', 'fill-opacity': 0.5 } },
        { id: 'frame', type: 'line', source: 'frame', paint: { 'line-color': '#fff', 'line-width': 2 } },
        { id: 'orbits', type: 'line', source: 'orbits', layout: { visibility: 'none' }, paint: { 'line-color': '#9be8c7', 'line-opacity': 0.55, 'line-width': 1.2 } },
        { id: 'heat', type: 'circle', source: 'heat', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'power']], 2, 1.6, 70, 9], 'circle-color': '#ff7a3c', 'circle-opacity': 0.62, 'circle-blur': 0.25 } },
        { id: 'war', type: 'circle', source: 'war', layout: { visibility: 'none', 'circle-sort-key': ['get', 'dead'] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'dead']], 0, 2.6, 3, 6, 15, 20], 'circle-color': '#f0605a', 'circle-opacity': 0.5, 'circle-stroke-color': '#ffd0cb', 'circle-stroke-width': 0.8 } },
        { id: 'before', type: 'line', source: 'before', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c3cad8', 'line-width': 2, 'line-dasharray': [1.5, 2], 'line-opacity': 0.85 } },
        { id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#a99cff', 'line-width': 3.4 } },
        { id: 'stops', type: 'circle', source: 'stops', paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#6557d8', 'circle-stroke-width': 3 } },
        { id: 'stop-names', type: 'symbol', source: 'stops', layout: { 'text-field': ['get', 'name'], ...text(14) }, paint: halo },
        { id: 'volcanoes', type: 'circle', source: 'volcanoes', layout: { visibility: 'none' }, paint: { 'circle-radius': 6, 'circle-color': '#d3463a', 'circle-stroke-color': '#ffe1a8', 'circle-stroke-width': 2 } },
        { id: 'hazards', type: 'circle', source: 'hazards', layout: { visibility: 'none' }, paint: { 'circle-radius': 6, 'circle-color': '#ff5c39', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
        { id: 'quakes', type: 'circle', source: 'quakes', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['exponential', 1.8], ['get', 'mag'], 4, 4, 8, 24], 'circle-color': '#ffd23f', 'circle-opacity': 0.25, 'circle-stroke-color': '#ffd23f', 'circle-stroke-width': 1.5 } },
        { id: 'alerts', type: 'circle', source: 'alerts', layout: { visibility: 'none' }, paint: { 'circle-radius': ['match', ['get', 'level'], 'Red', 11, 7], 'circle-color': ['match', ['get', 'level'], 'Red', '#ff4d4d', '#ffa53a'], 'circle-opacity': 0.75, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } },
        { id: 'newsdots', type: 'circle', source: 'newsdots', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'n']], 1, 9, 9, 26], 'circle-color': '#6557d8', 'circle-opacity': 0.82, 'circle-stroke-color': '#cfc9ff', 'circle-stroke-width': 1 } },
        { id: 'news-n', type: 'symbol', source: 'newsdots', layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': ['Archivo'], 'text-size': 12, 'text-allow-overlap': true, 'symbol-sort-key': ['-', 0, ['get', 'n']] }, paint: { 'text-color': '#fff' } },
        { id: 'signs', type: 'circle', source: 'signs', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 2, 9, 7, 24], 'circle-color': ['interpolate', ['linear'], ['get', 'n'], 2, '#e8c35a', 4, '#f0883e', 6, '#ef5b5b'], 'circle-opacity': 0.85, 'circle-stroke-color': '#0b0a24', 'circle-stroke-width': 1.5 } },
        { id: 'signs-n', type: 'symbol', source: 'signs', layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': ['Archivo'], 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#1b1408' } },
        { id: 'clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'], paint: { 'circle-color': '#272c39', 'circle-stroke-color': '#a9b0c0', 'circle-stroke-width': 1.2, 'circle-radius': ['step', ['get', 'point_count'], 13, 5, 16, 12, 20] } },
        { id: 'cluster-n', type: 'symbol', source: 'places', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Archivo'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#e4e6ed' } },
        { id: 'alert', type: 'circle', source: 'places', filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'alert'], 1]], paint: { 'circle-radius': 13, 'circle-color': color, 'circle-opacity': 0.28, 'circle-stroke-color': color, 'circle-stroke-width': 1.5 } },
        { id: 'places', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': 6.5, 'circle-color': color, 'circle-stroke-color': '#0b0a24', 'circle-stroke-width': 1.5 } },
        { id: 'place-names', type: 'symbol', source: 'places', minzoom: 2.6, filter: ['!', ['has', 'point_count']], layout: { 'text-field': ['get', 'name'], ...text(13) }, paint: halo },
        { id: 'lanes', type: 'symbol', source: 'lanes', layout: { visibility: 'none', 'text-field': ['get', 'label'], ...text(13, { 'text-offset': [0, -1.4], 'text-anchor': 'bottom' }) }, paint: { ...halo, 'text-color': '#a9d4ff' } },
        { id: 'sats', type: 'circle', source: 'sats', layout: { visibility: 'none' }, paint: { 'circle-radius': 5, 'circle-color': '#9be8c7', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } },
        { id: 'sat-names', type: 'symbol', source: 'sats', layout: { visibility: 'none', 'text-field': ['get', 'name'], ...text(12) }, paint: { ...halo, 'text-color': '#c9f5e0' } },
      ],
      sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.8, 5, 0.5, 7, 0] },
    },
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  // Start the credits folded: one tap opens them, and they stay clear of the ask bar.
  for (const e of ['load', 'idle']) map.once(e, () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  return map;
}
export const lineOf = (l) => ({ type: 'FeatureCollection', features: l ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l } }] : [] });
export const points = (list) => ({ type: 'FeatureCollection', features: list.map(({ lon, lat, ...properties }) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties })) });

// The half of the Earth where the sun is below the horizon.
export function nightShape(now = new Date()) {
  const rad = Math.PI / 180;
  const day = (now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5;
  const b = 2 * Math.PI * (day - 81) / 364;
  let decl = 23.44 * Math.sin(b);
  if (Math.abs(decl) < 0.3) decl = 0.3;
  const minutes = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const sunLon = -15 * (now.getUTCHours() + now.getUTCMinutes() / 60 - 12 + minutes / 60);
  const ring = [];
  for (let lon = -180; lon <= 180; lon += 2) ring.push([lon, Math.atan(-Math.cos((lon - sunLon) * rad) / Math.tan(decl * rad)) / rad]);
  const pole = decl > 0 ? -89.9 : 89.9;
  ring.push([180, pole], [-180, pole], ring[0]);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

export function satelliteShapes(elements, now = new Date()) {
  const at = (rec, t) => {
    const r = satellite.propagate(rec, t);
    if (!r?.position) return null;
    const g = satellite.eciToGeodetic(r.position, satellite.gstime(t));
    return [satellite.degreesLong(g.longitude), satellite.degreesLat(g.latitude)];
  };
  const spots = [], lines = [];
  for (const e of elements ?? []) {
    let rec;
    try { rec = satellite.twoline2satrec(e.l1, e.l2); } catch { continue; }
    const p = at(rec, now);
    if (!p) continue;
    spots.push({ lon: p[0], lat: p[1], name: e.name });
    let part = [];
    for (let m = -10; m <= 40; m += 1) {
      const q = at(rec, new Date(+now + m * 6e4));
      if (!q) continue;
      if (part.length && Math.abs(q[0] - part[part.length - 1][0]) > 180) { lines.push(part); part = []; }
      part.push(q);
    }
    lines.push(part);
  }
  return { spots: points(spots), lines: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines.filter((l) => l.length > 1) } } };
}
