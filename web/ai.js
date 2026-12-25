// The open language model. It runs on the visitor's own graphics chip, or in Ollama on the local edition. No key, no server.
import { store } from './ui.js';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export const SIZES = {
  small: { label: 'Qwen3.5 0.8B, about 0.5 GB', name: 'Qwen3.5 0.8B', base: 'Qwen3.5-0.8B' },
  medium: { label: 'Qwen3.5 2B, about 1.2 GB, writes better', name: 'Qwen3.5 2B', base: 'Qwen3.5-2B' },
};
export const ai = { state: 'off', progress: 0, name: '', note: '' };
let engine, worker, starting, tell = () => {};
export const onAi = (f) => { tell = f; };
const set = (s) => { Object.assign(ai, s); tell(ai); };
export const pref = () => store.get('ai', 'auto');

// Starting by itself is polite only on a computer with room and an unmetered connection.
export async function mayAutoStart() {
  if (pref() === 'off' || ai.state !== 'off') return false;
  if (pref() === 'on') return true;
  const c = navigator.connection;
  if (c?.saveData || c?.type === 'cellular' || /2g|3g/.test(c?.effectiveType ?? '')) return false;
  if (!matchMedia('(hover: hover)').matches || innerWidth < 860 || (navigator.deviceMemory ?? 8) < 8) return false;
  const room = await navigator.storage?.estimate?.().catch(() => null);
  return !room || room.quota - room.usage > 2.5e9;
}
async function ollama() {
  if (!LOCAL) return false;
  try {
    const { models = [] } = await (await fetch('http://localhost:11434/api/tags', { signal: AbortSignal.timeout(1500) })).json();
    const m = models.find((x) => /nemotron/i.test(x.name)) ?? models[0];
    if (!m) return false;
    engine = { ollama: m.name };
    set({ state: 'ready', name: `${m.name} in Ollama`, progress: 1 });
    return true;
  } catch { return false; }
}
export function startAi(size = store.get('aiSize', 'small')) {
  starting ??= (async () => {
    set({ state: 'loading', progress: 0, name: SIZES[size].name, note: '' });
    if (await ollama()) return;
    const adapter = await navigator.gpu?.requestAdapter?.({ powerPreference: 'high-performance' }).catch(() => null);
    if (!adapter || ((adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter) && !store.get('aiForce', false))) return set({ state: 'unsupported', note: 'This browser cannot run an AI model. Chrome or Edge on a computer usually can.' });
    const lib = await import('./vendor/web-llm.js');
    const kind = adapter.features.has('shader-f16') ? 'q4f16_1' : 'q4f32_1';
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    const failed = new Promise((_, no) => { worker.onerror = () => no(new Error('worker')); });
    engine = await Promise.race([failed, lib.CreateWebWorkerMLCEngine(worker, store.get('aiModel', null) ?? `${SIZES[size].base}-${kind}-MLC`, { initProgressCallback: (p) => { if (ai.state === 'loading') set({ progress: p.progress }); } })]);
    if (ai.state !== 'loading') return;
    set({ state: 'ready', progress: 1 });
  })().catch((e) => { console.warn(e); stopAi(); set({ state: 'failed', note: 'The model could not start on this computer. Answers still work without it.' }); }).finally(() => { starting = null; });
  return starting;
}
export function stopAi() { worker?.terminate(); worker = null; engine = null; set({ state: 'off', progress: 0 }); }

export async function writeWith(system, user, onText, signal) {
  let out = '';
  const clean = () => out.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  if (engine.ollama) {
    const r = await fetch('http://localhost:11434/api/chat', { method: 'POST', signal, body: JSON.stringify({ model: engine.ollama, messages, stream: true, think: false, options: { temperature: 0.2 } }) });
    if (!r.ok) throw new Error(`Ollama ${r.status}`);
    const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      const lines = (rest + value).split('\n'); rest = lines.pop();
      for (const l of lines) if (l) out += JSON.parse(l).message?.content ?? '';
      onText(clean());
    }
    return clean();
  }
  const e = engine;
  const stop = () => e.interruptGenerate();
  signal?.addEventListener('abort', stop);
  // Weak graphics chips can take minutes. Give up instead of heating the computer for nothing.
  const wait = store.get('aiWait', 75) * 1000;
  let quit;
  const slow = new Promise((_, no) => { quit = no; });
  let clock = setTimeout(() => quit(new Error('slow')), wait);
  const run = async () => {
    for await (const c of await e.chat.completions.create({ messages, stream: true, temperature: 0.2, frequency_penalty: 0.3, max_tokens: 260, extra_body: { enable_thinking: false } })) { out += c.choices[0]?.delta?.content ?? ''; onText(clean()); clearTimeout(clock); clock = setTimeout(() => quit(new Error('slow')), wait / 3); }
  };
  try { await Promise.race([run(), slow]); } finally { clearTimeout(clock); signal?.removeEventListener('abort', stop); }
  return clean();
}
