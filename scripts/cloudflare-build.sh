#!/usr/bin/env bash
set -euo pipefail
# Cloudflare Workers Builds only; no production writes during build.
test "${WORKERS_CI_BRANCH:-}" = main
test "${WORKERS_CI_COMMIT_SHA:-}" = "$(git rev-parse HEAD)"
if ! command -v rustup >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs -o /tmp/skm-rustup.sh
  sh /tmp/skm-rustup.sh -y --profile minimal --default-toolchain stable
fi
export PATH="$HOME/.cargo/bin:$PATH"
rustup target add wasm32-unknown-unknown
v=0.2.130
tool="wasm-bindgen-$v-x86_64-unknown-linux-musl"
if ! command -v wasm-bindgen >/dev/null || [ "$(wasm-bindgen --version)" != "wasm-bindgen $v" ]; then
  curl -fsSL --retry 2 "https://github.com/wasm-bindgen/wasm-bindgen/releases/download/$v/$tool.tar.gz" -o /tmp/skm-bindgen.tar.gz
  tar xzf /tmp/skm-bindgen.tar.gz -C /tmp "$tool/wasm-bindgen"
  export PATH="/tmp/$tool:$PATH"
fi
npm ci
npm ci --prefix migration/frontend
bash migration/backend/build.sh
node migration/backend/config-concurrency.mjs
npm run build
WRANGLER_SEND_METRICS=false npm run check:package
node scripts/cloudflare-release.mjs --self-test
node scripts/cloudflare-release.mjs gate
