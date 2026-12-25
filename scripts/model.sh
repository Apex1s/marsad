#!/usr/bin/env bash
# Starts NVIDIA Nemotron 3 Nano 4B on this computer's processor with llama.cpp, and tells the next step it is ready.
set -euo pipefail
mkdir -p ~/llm && cd ~/llm
MODEL=NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf
SUM=be5d9a656a51922f24f1f09a759cebb694e1f5d9728bf0ef9f8c972c5a0b5ef2
if [ ! -f ok ]; then
  curl -fsSL --retry 3 -o "$MODEL" "https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF/resolve/main/$MODEL"
  echo "$SUM  $MODEL" | sha256sum -c -
  URL=$(gh api repos/ggml-org/llama.cpp/releases/latest -q '[.assets[]|select(.name|test("bin-ubuntu-x64\\.(tar\\.gz|zip)$"))][0].browser_download_url')
  echo "llama.cpp: $URL"
  curl -fsSL --retry 3 -o pack "$URL"
  mkdir -p bin && { tar xzf pack -C bin 2>/dev/null || unzip -qo pack -d bin; } && rm pack
  touch ok
fi
SERVER=$(find bin -name llama-server -type f | head -1)
export LD_LIBRARY_PATH="$(dirname "$SERVER")"
chmod +x "$SERVER"
nohup "$SERVER" -m "$MODEL" -c 8192 -t "$(nproc)" --jinja --host 127.0.0.1 --port 8080 > server.log 2>&1 &
for _ in $(seq 60); do
  if curl -fs http://127.0.0.1:8080/health > /dev/null; then echo "Model ready"; echo "BRIEF=1" >> "${GITHUB_ENV:-/dev/null}"; exit 0; fi
  sleep 2
done
tail -20 server.log; exit 1
