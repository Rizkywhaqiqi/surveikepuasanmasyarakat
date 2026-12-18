#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
expected="0.2.130"
[[ "$(wasm-bindgen --version)" == "wasm-bindgen $expected" ]] || { echo "Install wasm-bindgen-cli $expected with --locked"; exit 1; }
cargo build --locked --release --target wasm32-unknown-unknown
mkdir -p build/worker
wasm-bindgen --target web --out-dir build/worker --out-name index target/wasm32-unknown-unknown/release/skm_worker_pilot.wasm
cargo build --locked --release --target wasm32-unknown-unknown --features public-only
wasm-bindgen --target web --out-dir build/worker --out-name public_index target/wasm32-unknown-unknown/release/skm_worker_pilot.wasm
cat > build/worker/shim.mjs <<'SHIM'
import module from './index_bg.wasm';
import { initSync, fetch } from './index.js';
import publicModule from './public_index_bg.wasm';
import { initSync as initPublic, fetch as fetchPublic } from './public_index.js';
let adminReady = false;
let publicReady = false;
const publicPaths = new Set(['/api/health','/api/survei/config','/api/survei']);
// worker-rs 0.5 validates the JS constructor name, but the native
// Cloudflare Rate Limit binding may expose a different constructor name.
// Preserve the real native limit() operation and its receiver; never bypass it.
class RateLimiter {
  #native;
  constructor(binding) { this.#native = binding; }
  limit(options) { return this.#native.limit(options); }
}
const names = ['CONFIG_LIMITER','SURVEY_LIMITER','LOGIN_LIMITER','REPORT_LIMITER','BACKUP_LIMITER'];
export default {
  fetch(request, env, ctx) {
    const adapted = Object.create(env);
    for (const name of names) {
      const binding = env[name];
      if (binding && typeof binding.limit === 'function') {
        Object.defineProperty(adapted, name, { value: new RateLimiter(binding) });
      }
    }
    if (publicPaths.has(new URL(request.url).pathname)) {
      if (!publicReady) { initPublic({module: publicModule}); publicReady = true; }
      return fetchPublic(request, adapted, ctx);
    }
    if (!adminReady) { initSync({module}); adminReady = true; }
    return fetch(request, adapted, ctx);
  }
};
SHIM
