import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac, webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
globalThis.crypto ??= webcrypto;
const dataUrl = s => 'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const dir = new URL('../build/worker/',import.meta.url);
const lean = dataUrl(readFileSync(new URL('lean.js',dir),'utf8'));
let shim = readFileSync(new URL('shim.mjs',dir),'utf8')
 .replace("import module from './index_bg.wasm';","const module = null;")
 .replace("import { initSync, fetch } from './index.js';","const initSync=()=>{throw Error('unexpected full runtime')}; const fetch=initSync;")
 .replace("import leanModule from './lean_bg.wasm';","import {readFileSync} from 'node:fs'; const leanModule=readFileSync("+JSON.stringify(fileURLToPath(new URL('lean_bg.wasm',dir)))+");")
 .replace("from './lean.js';","from "+JSON.stringify(lean)+";");
const {default:worker} = await import(dataUrl(shim));
const legacy = JSON.parse(readFileSync(new URL('../fixtures/legacy-config.json',import.meta.url)));
const row = (v,q,b) => JSON.stringify({rows:[[String(v),q==null?null:JSON.stringify(q),b==null?null:JSON.stringify(b)]]});
let raw = row(0,null,null), calls=0, status=200;
globalThis.fetch=async(url,options)=>{
 assert.equal(url,'https://api.ap-southeast-1.aws.neon.tech/sql');
 assert.equal(options.method,'POST');
 assert.equal(options.redirect,'error');
 calls++;return new Response(raw,{status});
};
const env = {CONFIG_LIMITER:{limit:async()=>({success:true})},PILOT_DATABASE_URL:'postgresql://sample:sample@ep-test.ap-southeast-1.aws.neon.tech/dbsurvei?sslmode=require',PILOT_DATABASE_HOST:'ep-test.ap-southeast-1.aws.neon.tech',PILOT_SESSION_SECRET:'test-only-abcdefghijklmnopqrstuvwxyz-漢字',PILOT_ENABLE_SURVEY_CONFIG:'1',PILOT_ENABLE_MODERN:'1'};
const request = () => worker.fetch(new Request('https://example.test/api/survei/config'),env,{});
async function get(version,questions,biodata) {
 const response=await request();assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 const body=await response.json();
 assert.equal(body.version,version);assert.deepEqual(body.questions,questions);assert.deepEqual(body.biodata,biodata);
 const [h,p,s]=body.token.split('.');
 assert.deepEqual(JSON.parse(Buffer.from(h,'base64url')),{alg:'HS256'});
 const claim=JSON.parse(Buffer.from(p,'base64url'));
 assert.equal(claim.version,version);assert.equal(claim.aud,'skm-form');assert.equal(claim.exp-claim.iat,7200);
 assert.ok(Math.abs(claim.iat-Math.floor(Date.now()/1000))<5);
 assert.match(claim.jti,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.equal(s,createHmac('sha256',env.PILOT_SESSION_SECRET).update(h+'.'+p).digest('base64url'));
 return claim.jti;
}
const first=await get(0,legacy.questions,legacy.biodata);
assert.notEqual(first,await get(0,legacy.questions,legacy.biodata));
assert.equal(calls,2,'cache must never bypass fresh database query');
const q=structuredClone(legacy.questions);q[0].text='Changed survey';
raw=row(4,q,legacy.biodata);
await get(4,q,legacy.biodata);
env.PILOT_SESSION_SECRET='changed-test-key-abcdefghijklmnopqrstuvwxyz';
await get(4,q,legacy.biodata);
env.PILOT_ENABLE_MODERN='0';assert.equal((await request()).status,503);
env.PILOT_ENABLE_MODERN='1';
raw=row(4,[],legacy.biodata);assert.equal((await request()).status,503);
raw=row(4,q,legacy.biodata);await get(4,q,legacy.biodata);
env.PILOT_SESSION_SECRET='short';assert.equal((await request()).status,503);
env.CONFIG_LIMITER.limit=async()=>({success:false});const before=calls;assert.equal((await request()).status,429);assert.equal(calls,before);
console.log('Config bridge: HMAC, rotation, freshness, rate limit, invalid payload, modern flag passed');
