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
import {initSync as initLean, config_query, render_config} from './lean.js';
// Initialize once per isolate, before serving the first admin request or submission.
initSync({module});
initLean({module:leanModule});
const configBody = JSON.stringify({query:config_query(),params:[]});
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const unavailable = () => Response.json({error:'Kuesioner belum dapat dimuat. Coba lagi.'},{status:503,headers});
// Share only a pending public read in the same isolate. Never share a
// response stream or form token. Discard immediately when the read settles.
let pending;
async function readConfig(env) {
    const connection = env.PILOT_DATABASE_URL;
    const u = new URL(connection);
    const host = u.hostname;
    if (!['postgres:','postgresql:'].includes(u.protocol) || host !== env.PILOT_DATABASE_HOST || !host.startsWith('ep-') || !host.endsWith('.neon.tech') || u.pathname !== '/dbsurvei' || !u.username || !u.password || (u.port && u.port !== '5432') || u.hash || !u.searchParams.getAll('sslmode').some(v=>v==='require'||v==='verify-full')) throw new Error('config unavailable');
    const response = await globalThis.fetch('https://api.'+host.slice(host.indexOf('.')+1)+'/sql', {method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json','Neon-Connection-String':connection,'Neon-Raw-Text-Output':'true','Neon-Array-Mode':'true'},body:configBody});
    if (response.status!==200) throw new Error('config unavailable');
    return await response.text();
}
async function currentConfig(env) {
  if (pending && pending.env===env && Date.now()-pending.started<750) {
    try { return await pending.text; }
    catch { return readConfig(env); }
  }
  const job = {env, started:Date.now(), text:readConfig(env)};
  pending=job;
  try { return await job.text; }
  finally { if (pending===job) pending=undefined; }
}
async function config(request, env) {
  try {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!(await env.CONFIG_LIMITER.limit({key})).success) return Response.json({error:'Terlalu banyak permintaan. Coba lagi sebentar.'},{status:429,headers});
    const body = render_config(await currentConfig(env),env.PILOT_SESSION_SECRET,env.PILOT_ENABLE_MODERN==='1',crypto.randomUUID(),BigInt(Math.floor(Date.now()/1000)));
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
const pageSecurity = {
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
};
function securePage(response) {
  if (!response.headers.get('Content-Type')?.toLowerCase().includes('text/html')) return response;
  const h = new Headers(response.headers);
  for (const [name,value] of Object.entries(pageSecurity)) h.set(name,value);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}
const names = ['CONFIG_LIMITER','SURVEY_LIMITER','LOGIN_LIMITER','REPORT_LIMITER','BACKUP_LIMITER'];
export default {
  fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    const isAdmin = path==='/admin' || path.startsWith('/admin/');
    const isApi = path==='/api' || path.startsWith('/api/');
    if (!isAdmin && !isApi && ['GET','HEAD'].includes(request.method)) return env.ASSETS.fetch(request).then(securePage);
    if (request.method==='GET' && path==='/api/health') {
      const enabled=env.PILOT_ENABLE_SURVEY_CONFIG==='1';
      return Response.json({ok:true,service:'skm-pilot',surveyConfigEnabled:enabled,submissionEnabled:enabled&&env.PILOT_ENABLE_SUBMISSION==='1',modernEnabled:enabled&&env.PILOT_ENABLE_MODERN==='1',databaseReady:false,productionReady:false},{headers});
    }
    if (request.method==='GET' && path==='/api/survei/config' && env.PILOT_ENABLE_SURVEY_CONFIG==='1') return config(request,env);
    // The public login shell has no session or data. Authenticated pages
    // and every API operation still go through the Rust request handlers.
    if (request.method==='GET' && path.replace(/\/+$/, '')==='/admin/login') {
      return env.ASSETS.fetch(new URL('/',request.url).href).then(response=>{
        const h = new Headers(response.headers);
        h.set('Cache-Control','private, no-store');
        return securePage(new Response(response.body,{status:response.status,headers:h}));
      });
    }
    const adapted = Object.create(env);
    for (const name of names) {
      const binding = env[name];
      if (binding && typeof binding.limit === 'function') {
        Object.defineProperty(adapted, name, { value: new RateLimiter(binding) });
      }
    }
    const result = fetch(request, adapted, ctx);
    return isAdmin ? Promise.resolve(result).then(securePage) : result;
  }
};
SHIM
