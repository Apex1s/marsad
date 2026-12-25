#!/usr/bin/env bash
# Starts NVIDIA Nemotron 3 Nano 4B on this computer's processor with llama.cpp, and tells the next step it is ready.
set -euo pipefail
mkdir -p ~/llm && cd ~/llm
MODEL=NVIDIA-Nemotron3-Nano-4B-Q4_K_M.gguf
SUM=be5d9a656a51922f24f1f09a759cebb694e1f5d9728bf0ef9f8c972c5a0b5ef2
if [ ! -f "$MODEL" ]; then
  curl -fsSL --retry 3 -o part "https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF/resolve/main/$MODEL"
  echo "$SUM  part" | sha256sum -c -
  mv part "$MODEL"
fi
docker run -d --rm --name nemotron -p 127.0.0.1:8080:8080 -v "$PWD:/models:ro" ghcr.io/ggml-org/llama.cpp:server -m "/models/$MODEL" -c 8192 -t "$(nproc)" --jinja --host 0.0.0.0 --port 8080
for _ in $(seq 90); do
  if curl -fs http://127.0.0.1:8080/health > /dev/null; then echo "Model ready"; echo "BRIEF=1" >> "${GITHUB_ENV:-/dev/null}"; exit 0; fi
  sleep 2
done
docker logs --tail 20 nemotron; docker stop nemotron; exit 1
