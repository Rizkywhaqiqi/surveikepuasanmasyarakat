#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
expected="0.2.130"
[[ "$(wasm-bindgen --version)" == "wasm-bindgen $expected" ]] || { echo "Install wasm-bindgen-cli $expected with --locked"; exit 1; }
cargo build --locked --release --target wasm32-unknown-unknown
mkdir -p build/worker
wasm-bindgen --target web --out-dir build/worker --out-name index target/wasm32-unknown-unknown/release/skm_worker_pilot.wasm
cargo build --locked --release --target wasm32-unknown-unknown --features lean-config
wasm-bindgen --target web --out-dir build/worker --out-name lean target/wasm32-unknown-unknown/release/skm_worker_pilot.wasm
cat > build/worker/shim.mjs <<'SHIM'
import module from './index_bg.wasm';
import { initSync, fetch } from './index.js';
import leanModule from './lean_bg.wasm';
import {initSync as initLean, config_query, validate_config} from './lean.js';
let fullReady = false;
// Eagerly initialize only the minimal Rust config validator at isolate startup.
// The full administrative runtime is still lazy.
initLean({module:leanModule});
const configBody = JSON.stringify({query:config_query(),params:[]});
// Cache only the last exact successful database response, never tokens or secrets.
// The active version is queried on every request, including every cache hit.
let lastConfig;
function validatedConfig(raw) {
  if (lastConfig?.raw === raw) return lastConfig;
  const data = validate_config(raw);
  const split = data.indexOf('\n');
  if (split < 1) throw Error('invalid-config');
  const entry = {version:Number(data.slice(0,split)),prefix:data.slice(split+1)};
  if (!Number.isSafeInteger(entry.version) || entry.version<0 || entry.version>4294967295) throw Error('invalid-config');
  if (raw.length <= 65536) lastConfig = {...entry,raw};
  return entry;
}
const encoder = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
async function signForm(secret, version) {
  if (typeof secret !== 'string' || secret.length < 32) throw Error('invalid-config');
  const now = Math.floor(Date.now()/1000);
  if (!Number.isSafeInteger(now) || now<0) throw Error('invalid-config');
  const payload = {aud:'skm-form',exp:now+7200,iat:now,jti:crypto.randomUUID(),version};
  const unsigned = 'eyJhbGciOiJIUzI1NiJ9.'+b64url(encoder.encode(JSON.stringify(payload)));
  // Non-extractable native key, scoped to this request; no secret/key cache.
  const key = await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature = await crypto.subtle.sign('HMAC',key,encoder.encode(unsigned));
  return unsigned+'.'+b64url(new Uint8Array(signature));
}
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const unavailable = () => Response.json({error:'Kuesioner belum dapat dimuat. Coba lagi.'},{status:503,headers});
async function config(request, env) {
  try {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!(await env.CONFIG_LIMITER.limit({key})).success) return Response.json({error:'Terlalu banyak permintaan. Coba lagi sebentar.'},{status:429,headers});
    const connection = env.PILOT_DATABASE_URL;
    const u = new URL(connection);
    const host = u.hostname;
    if (!['postgres:','postgresql:'].includes(u.protocol) || host !== env.PILOT_DATABASE_HOST || !host.startsWith('ep-') || !host.endsWith('.neon.tech') || u.pathname !== '/dbsurvei' || !u.username || !u.password || (u.port && u.port !== '5432') || u.hash || !u.searchParams.getAll('sslmode').some(v=>v==='require'||v==='verify-full')) return unavailable();
    const response = await globalThis.fetch('https://api.'+host.slice(host.indexOf('.')+1)+'/sql', {method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Neon-Connection-String':connection,'Neon-Raw-Text-Output':'true','Neon-Array-Mode':'true'},body:configBody});
    if (response.status!==200) return unavailable();
    const {version,prefix} = validatedConfig(await response.text());
    if (version!==0 && env.PILOT_ENABLE_MODERN!=='1') throw 'modern-disabled';
    const token = await signForm(env.PILOT_SESSION_SECRET,version);
    const body = prefix+',\"token\":'+JSON.stringify(token)+'}';
    return new Response(body,{headers:{...headers,'Content-Type':'application/json'}});
  } catch(e) {
    if (e==='modern-disabled') return Response.json({error:'Versi modern belum tersedia pada pilot.'},{status:503,headers});
    return unavailable();
  }
}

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
    const path = new URL(request.url).pathname;
    if (request.method==='GET' && path==='/api/health') {
      const enabled=env.PILOT_ENABLE_SURVEY_CONFIG==='1';
      return Response.json({ok:true,service:'skm-pilot',surveyConfigEnabled:enabled,submissionEnabled:enabled&&env.PILOT_ENABLE_SUBMISSION==='1',modernEnabled:enabled&&env.PILOT_ENABLE_MODERN==='1',databaseReady:false,productionReady:false},{headers});
    }
    if (request.method==='GET' && path==='/api/survei/config' && env.PILOT_ENABLE_SURVEY_CONFIG==='1') return config(request,env);
    if (!fullReady) { initSync({module}); fullReady = true; }
    const adapted = Object.create(env);
    for (const name of names) {
      const binding = env[name];
      if (binding && typeof binding.limit === 'function') {
        Object.defineProperty(adapted, name, { value: new RateLimiter(binding) });
      }
    }
    return fetch(request, adapted, ctx);
  }
};
SHIM

node tests/config-bridge.mjs
