import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const directory=new URL('./build/worker/',import.meta.url)
const source=await readFile(new URL('shim.mjs',directory),'utf8')
const {initSync, render_config}=await import(new URL('lean.js',directory))
initSync({module:await readFile(new URL('lean_bg.wasm',directory))})
let reads=0,limits=0
const data={URL,Response,AbortSignal,crypto,configBody:'',headers:{},render_config,
  fetch:async()=>{reads++;await new Promise(r=>setTimeout(r,15));return Response.json({rows:[['0',null,null]]})},
  unavailable:()=>new Response('',{status:503})}
const fn=vm.runInNewContext(source.slice(source.indexOf('let pending;'),source.indexOf('// worker-rs'))+'\nconfig',data)
const env={CONFIG_LIMITER:{limit:async()=>{limits++;return {success:true}}},PILOT_SESSION_SECRET:crypto.randomUUID(),PILOT_DATABASE_HOST:'ep-test.neon.tech',PILOT_DATABASE_URL:'postgresql://fixture:synthetic@ep-test.neon.tech/dbsurvei?sslmode=require'}
const call=async()=> (await fn({headers:new Headers()},env)).json()
const rows=await Promise.all(Array.from({length:10},call))
assert.equal(new Set(rows.map(x=>x.token)).size,10)
assert(rows.every(r=>r.version===0&&r.questions.length>0))
assert.equal(reads,1)
assert.equal(limits,10)
await call()
assert.equal(reads,2)
console.log('PASS per-request limits and unique Rust tokens, one pending public read, no stale results')
