// Isolated read-only SKM pilot benchmark; no production traffic or secrets.
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';

const PILOT = 'https://survei-rust-pilot.rsudsmj1.workers.dev';
const routes = ['/api/health', '/api/survei/config'];
const concurrency = 10;
const rounds = 3; // 30 requests per route, below the pilot config rate limit.
const quantile = (values, q) => [...values].sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*q)-1)];
function stats(values) {
  assert(values.length > 0 && values.every(v => Number.isFinite(v) && v >= 0), 'invalid or absent measurements');
  return { count: values.length, p50: quantile(values,.5), p95: quantile(values,.95), p99: quantile(values,.99), max: Math.max(...values) };
}
function evaluate(report, telemetry) {
  assert(report.origin === PILOT && telemetry.origin === PILOT, 'pilot only');
  assert(report.runId === telemetry.runId && typeof report.runId === 'string', 'benchmark run mismatch');
  assert(report.requests.length === rounds*concurrency*routes.length, 'incomplete request sample');
  assert(report.requests.every(r=>r.status===200 && r.ok===true), 'HTTP or payload checks failed');
  assert(new Set(report.requests.map(r=>r.id)).size===report.requests.length,'duplicate request IDs');
  assert(Array.isArray(telemetry.samples), 'missing CPU samples');
  assert(['floor-ms','exact-ms'].includes(telemetry.precision), 'declare CPU timing precision');
  const allowance = telemetry.precision === 'floor-ms' ? 1 : 0;
  // Workers Logs floor CPU milliseconds. Use a conservative upper bound.
  const limit = {p95:5-allowance,p99:6-allowance,max:7-allowance};
  const unique = new Map();
  for (const s of telemetry.samples) {
    assert(typeof s.id === 'string' && !unique.has(s.id), 'missing or duplicate CPU sample ID');
    assert(Number.isFinite(s.cpuMs) && s.cpuMs >= 0, 'invalid CPU value');
    unique.set(s.id,s);
  }
  assert(unique.size===report.requests.length,'CPU sample count mismatch; sampling is not permitted');
  const summaries={};
  for (const path of routes) {
    const calls=report.requests.filter(r=>r.path===path);
    assert(calls.length===rounds*concurrency,'route sample count mismatch');
    const cpu=calls.map(r=>{const s=unique.get(r.id);assert(s && s.path===path,'missing or mismatched CPU sample');return s.cpuMs;});
    summaries[path]={latencyMs:stats(calls.map(r=>r.latencyMs)),cpuMs:stats(cpu)};
  }
  return {runId:report.runId,scope:'pilot read-only health and config only',precision:telemetry.precision,loggedLimitsMs:limit,routes:summaries,pass:Object.values(summaries).every(s=>s.cpuMs.p95<=limit.p95 && s.cpuMs.p99<=limit.p99 && s.cpuMs.max<=limit.max)};
}
async function collect(output) {
  const runId=randomUUID(); const startedAt=new Date().toISOString(); const requests=[];
  for (const path of routes) for (let round=0;round<rounds;round++) {
    const batch=await Promise.all(Array.from({length:concurrency},async (_,i)=>{
      const id=`${runId}-${routes.indexOf(path)}-${round}-${i}`;
      const url=new URL(path,PILOT); url.searchParams.set('skm_bench',id);
      const start=performance.now();
      try {
        const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'cache-control':'no-cache'}});
        const body=await res.json().catch(()=>null);
        // Never print or persist the form token, response body or credentials.
        const ok=path==='/api/health' ? body?.ok===true && body?.productionReady===false && body?.surveyConfigEnabled===true : Number.isInteger(body?.version) && body.version>=0 && Array.isArray(body.questions) && body.questions.length>0 && Array.isArray(body.biodata) && typeof body.token==='string' && body.token.length>0 && !body.error;
        return {id,path,status:res.status,rayId:res.headers.get('cf-ray'),ok,latencyMs:Math.round((performance.now()-start)*100)/100};
      } catch {return {id,path,status:0,ok:false,latencyMs:Math.round((performance.now()-start)*100)/100};}
    })); requests.push(...batch);
  }
  const report={origin:PILOT,runId,startedAt,finishedAt:new Date().toISOString(),concurrency,requests};
  await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({runId,output,requests:requests.length,failed:requests.filter(r=>r.status!==200||!r.ok).length,note:'Latency is not CPU; export correlated Cloudflare CPU samples and use --evaluate.'},null,2));
  if(requests.some(r=>r.status!==200||!r.ok)) process.exitCode=1;
}
function selfTest(){
  const requests=routes.flatMap(path=>Array.from({length:rounds*concurrency},(_,i)=>({id:`${path}-${i}`,path,status:200,ok:true,latencyMs:30})));
  const report={origin:PILOT,runId:'test',requests};
  const telemetry={origin:PILOT,runId:'test',precision:'exact-ms',samples:requests.map(r=>({id:r.id,path:r.path,cpuMs:4}))};
  assert(evaluate(report,telemetry).pass); telemetry.samples[0].cpuMs=7.01; assert(!evaluate(report,telemetry).pass); telemetry.samples[0].cpuMs=6; assert(evaluate(report,telemetry).pass); telemetry.precision='floor-ms'; assert(!evaluate(report,telemetry).pass);
  telemetry.samples.pop(); assert.throws(()=>evaluate(report,telemetry));
  assert.throws(()=>evaluate({...report,origin:'https://survei.rsudsmj1.workers.dev'},telemetry));
  console.log('PASS CPU gate: threshold, missing sample and production isolation');
}
const [mode,a,b]=process.argv.slice(2);
if(mode==='--self-test') selfTest();
else if(mode==='--collect' && a) await collect(a);
else if(mode==='--evaluate' && a && b){const result=evaluate(JSON.parse(await readFile(a,'utf8')),JSON.parse(await readFile(b,'utf8')));console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;}
else {console.error('Usage: node pilot-benchmark.mjs --self-test | --collect report.json | --evaluate report.json cpu.json');process.exitCode=2;}
