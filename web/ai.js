// The open language model. It runs in the page through llama.cpp, on the graphics chip when there is one and on the
// processor otherwise, or in Ollama on the local edition. No key, no server.
import { store } from './ui.js';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export const SIZES = {
  small: { label: 'Qwen3.5 0.8B, 0.5 GB, English and French', name: 'Qwen3.5 0.8B', repo: 'unsloth/Qwen3.5-0.8B-GGUF', file: 'Qwen3.5-0.8B-Q4_K_M.gguf' },
  medium: { label: 'Qwen3.5 2B, 1.3 GB, English and French, writes better', name: 'Qwen3.5 2B', repo: 'unsloth/Qwen3.5-2B-GGUF', file: 'Qwen3.5-2B-Q4_K_M.gguf' },
  large: { label: 'NVIDIA Nemotron 3 Nano 4B, 2.8 GB, English, for strong computers', name: 'NVIDIA Nemotron 3 Nano 4B', repo: 'nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF', file: 'NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf' },
};
export const ai = { state: 'off', progress: 0, name: '', note: '' };
let engine, starting, tell = () => {};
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
    set({ state: 'loading', progress: 0, name: (SIZES[size] ?? SIZES.small).name, note: '' });
    if (await ollama()) return;
    const { Wllama, LoggerWithoutDebug } = await import('./vendor/wllama.js');
    const w = new Wllama({ default: new URL('./vendor/wllama.wasm', import.meta.url).href }, { logger: LoggerWithoutDebug });
    engine = w;
    const m = SIZES[size] ?? SIZES.small;
    await w.loadModelFromHF({ repo: m.repo, file: m.file }, { n_ctx: 3072, reasoning: false, progressCallback: ({ loaded, total }) => { if (engine === w && ai.state === 'loading') set({ progress: total ? loaded / total : 0 }); } });
    if (engine !== w) return w.exit();
    set({ state: 'ready', progress: 1 });
  })().catch((e) => { console.warn(e); stopAi(); set({ state: 'failed', note: `${/quota|space/i.test(`${e?.name} ${e?.message}`) ? 'There is not enough free disk space for the open model.' : 'The open model could not start on this computer.'} Answers still work without it.` }); }).finally(() => { starting = null; });
  return starting;
}
export function stopAi() { engine?.exit?.().catch(() => {}); engine = null; set({ state: 'off', progress: 0 }); }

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
  // Weak computers can take minutes. Give up instead of heating them for nothing.
  const wait = store.get('aiWait', 90) * 1000, quit = new AbortController();
  signal?.addEventListener('abort', () => quit.abort());
  let slow = false;
  const late = () => { slow = true; quit.abort(); };
  let clock = setTimeout(late, wait);
  try {
    await engine.createChatCompletion({
      messages, stream: true, temperature: 0.2, repeat_penalty: 1.1, max_tokens: 220, chat_template_kwargs: { enable_thinking: false }, abortSignal: quit.signal,
      onData: (c) => { out += c.choices?.[0]?.delta?.content ?? ''; if (out) { clearTimeout(clock); clock = setTimeout(late, wait / 3); } onText(clean()); },
    });
  } catch (e) { if (!slow && !signal?.aborted) throw e; } finally { clearTimeout(clock); }
  if (slow) throw new Error('slow');
  return clean();
}
