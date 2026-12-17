#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
expected="0.2.130"
[[ "$(wasm-bindgen --version)" == "wasm-bindgen $expected" ]] || { echo "Install wasm-bindgen-cli $expected with --locked"; exit 1; }
cargo build --locked --release --target wasm32-unknown-unknown
mkdir -p build/worker
wasm-bindgen --target web --out-dir build/worker --out-name index target/wasm32-unknown-unknown/release/skm_worker_pilot.wasm
cat > build/worker/shim.mjs <<'SHIM'
import module from './index_bg.wasm';
import { initSync, fetch } from './index.js';
initSync({module});
export default { fetch };
SHIM
