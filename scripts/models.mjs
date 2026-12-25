// Runs open language models on this computer's processor, one at a time, with llama.cpp in Docker. No key, no service.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const DIR = path.join(os.homedir(), 'llm');
export const MODELS = {
  writer: { name: 'NVIDIA Nemotron 3 Nano 4B', repo: 'nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF', file: 'NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf', sum: 'be5d9a656a51922f24f1f09a759cebb694e1f5d9728bf0ef9f8c972c5a0b5ef2' },
  translator: { name: 'Qwen3.5 4B', repo: 'unsloth/Qwen3.5-4B-GGUF', file: 'Qwen3.5-4B-Q4_K_M.gguf' },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (...a) => execFileSync('docker', a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
async function sum(file) { const h = createHash('sha256'); for await (const c of fs.createReadStream(file)) h.update(c); return h.digest('hex'); }

export async function withModel(key, job) {
  const m = MODELS[key], file = path.join(DIR, m.file);
  fs.mkdirSync(DIR, { recursive: true });
  if (!fs.existsSync(file)) {
    execFileSync('curl', ['-fsSL', '--retry', '3', '-o', `${file}.part`, `https://huggingface.co/${m.repo}/resolve/main/${m.file}`], { stdio: 'inherit' });
    if (m.sum && await sum(`${file}.part`) !== m.sum) throw new Error('the model file does not match its published checksum');
    fs.renameSync(`${file}.part`, file);
  }
  const box = `marsad-${key}`;
  docker('run', '-d', '--rm', '--name', box, '-p', '127.0.0.1:8080:8080', '-v', `${DIR}:/models:ro`, 'ghcr.io/ggml-org/llama.cpp:server', '-m', `/models/${m.file}`, '-c', '6144', '-np', '1', '-t', String(os.cpus().length), '--jinja', '--host', '0.0.0.0', '--port', '8080');
  try {
    for (let i = 0; ; i++) {
      if (await fetch('http://127.0.0.1:8080/health').then((r) => r.ok, () => false)) break;
      if (i > 90) throw new Error(`${m.name} did not start`);
      await wait(2000);
    }
    return await job(ask);
  } finally { try { docker('stop', '-t', '1', box); } catch { /* already gone */ } await wait(1500); }
}
async function ask(system, user, schema, max) {
  const r = await fetch('http://127.0.0.1:8080/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(5 * 60e3),
    body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.1, max_tokens: max, chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_schema', json_schema: { name: 'answer', schema } } }),
  });
  if (!r.ok) throw new Error(`model answered ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return JSON.parse((await r.json()).choices[0].message.content.replace(/^[\s\S]*<\/think>/, ''));
}
