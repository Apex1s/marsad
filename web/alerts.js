// Alerts on this device, without an account or a server: the page or the installed app looks at a small file and compares it with what you follow.
import { esc, store } from './ui.js';
let c, last = 0;
export const connect = (context) => { c = context; };
const able = () => 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext;
const on = () => able() && store.get('alerts', false) && Notification.permission === 'granted';
const words = () => ({ on: on(), lands: c.S.lands, words: c.S.words });
async function tell(message) { const r = await navigator.serviceWorker.ready; r.active?.postMessage(message); }
export function view() {
  if (!able()) return '';
  const l = [...c.S.lands.length ? [`${c.S.lands.length} ${c.S.lands.length === 1 ? 'country' : 'countries'}`] : [], ...c.S.words.length ? [`${c.S.words.length} ${c.S.words.length === 1 ? 'topic' : 'topics'}`] : []];
  return `<h2 class="sec">Alerts on this device</h2>${on() ? `<p class="small" style="margin:4px 0 8px">On, for ${l.length ? `your ${esc(l.join(' and '))}, and ` : ''}red disaster alerts anywhere. A story counts once three outlets carry it.</p><button class="btn" data-do="alertsOff">Turn off</button>`
    : `<p class="small" style="margin:4px 0 8px">A notification when a story breaks about a country or topic you follow, or a red disaster alert is raised. Free, no account, nothing leaves your device.</p><button class="btn main" data-do="alertsOn">Turn on alerts</button>`}
    <p class="soft small" style="margin-top:8px">They come while Marsad is open, in a background tab too. Installed as an app with Chrome or Edge, it can also look a few times a day while closed. Your browser decides how often.</p>`;
}
export async function turnOn() {
  if (await Notification.requestPermission() !== 'granted') return c.toast('Your browser refused. Allow notifications for this site in its settings, then try again.');
  store.set('alerts', true);
  await tell({ marsad: 'follow', ...words(), fresh: true });
  try { const r = await navigator.serviceWorker.ready; if ('periodicSync' in r) await r.periodicSync.register('marsad', { minInterval: 3 * 36e5 }); } catch { /* only for installed apps */ }
  c.render(); c.toast('Alerts are on');
}
export async function turnOff() {
  store.set('alerts', false); await tell({ marsad: 'follow', on: false, lands: [], words: [] });
  try { await (await navigator.serviceWorker.ready).periodicSync?.unregister('marsad'); } catch { /* never registered */ }
  c.render(); c.toast('Alerts are off');
}
// Called every minute. The worker reads the file at most every ten.
export function tick() { if (!on() || Date.now() - last < 6e5) return; last = Date.now(); tell({ marsad: 'follow', ...words() }).then(() => tell({ marsad: 'look' })).catch(() => {}); }
