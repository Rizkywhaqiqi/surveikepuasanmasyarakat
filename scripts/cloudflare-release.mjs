import {execFileSync} from 'node:child_process';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const repo='Rizkywhaqiqi/surveikepuasanmasyarakat';
const workflow=461011382;
const account='8d1835b49bc0420d5f3d712ff7e64fc3';
const worker='survei';
const host='survei.rsudsmj1.workers.dev';
const cfg=()=>JSON.parse(readFileSync('wrangler.jsonc','utf8'));
const required=['PILOT_DATABASE_URL','PILOT_WRITE_DATABASE_URL','PILOT_AUTH_DATABASE_URL','PILOT_REPORT_DATABASE_URL','PILOT_MANAGEMENT_DATABASE_URL','PILOT_BACKUP_DATABASE_URL','PILOT_SESSION_SECRET'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const shaPattern=/^[a-f0-9]{40}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function bindingSpec(b) {
  return JSON.stringify([b.type,b.name,b.type==='plain_text'?b.text:b.type==='ratelimit'?[String(b.namespace_id),b.simple?.limit,b.simple?.period]:null]);
}
function validateBindings(bindings,config) {
  const expected=[{type:'assets',name:config.assets.binding},...required.map(name=>({type:'secret_text',name})),...Object.entries(config.vars).map(([name,text])=>({type:'plain_text',name,text})),...config.ratelimits.map(b=>({...b,type:'ratelimit'}))];
  const actual=bindings.map(bindingSpec).sort();
  assert.deepEqual(actual,expected.map(bindingSpec).sort(),'Binding metadata differs from reviewed production configuration');
}
function gateRun(r,sha) {
  return r.head_sha===sha&&r.head_branch==='main'&&r.event==='push'&&r.workflow_id===workflow&&r.status==='completed'&&r.conclusion==='success';
}
function gateJobs(jobs) {
  return ['verify','package'].every(name=>jobs.some(j=>j.name===name&&j.status==='completed'&&j.conclusion==='success'));
}
async function json(url,headers={}) {
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!r.ok) throw Error('API request failed: '+r.status+' '+new URL(url).pathname);
  return r.json();
}
const gh=path=>json('https://api.github.com/repos/'+repo+path,{'Accept':'application/vnd.github+json','User-Agent':'SKM-RSUD-release'});
async function currentMain(sha) {
  const ref=await gh('/git/ref/heads/main');
  if(ref.object?.sha!==sha) throw Error('main advanced: stale build cannot deploy');
}
function checkContext() {
  const sha=process.env.WORKERS_CI_COMMIT_SHA;
  if(process.env.WORKERS_CI_BRANCH!=='main'||!shaPattern.test(sha??'')||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==sha) throw Error('Not an exact main checkout from Workers Builds');
  if(cfg().name!==worker) throw Error('Unexpected target Worker');
  return sha;
}
async function gate(sha) {
  for(let i=0;i<30;i++){
    await currentMain(sha);
    const data=await gh('/actions/workflows/'+workflow+'/runs?branch=main&event=push&head_sha='+sha+'&per_page=20');
    const run=data.workflow_runs?.filter(r=>r.head_sha===sha&&r.head_branch==='main'&&r.event==='push'&&r.workflow_id===workflow).sort((a,b)=>b.id-a.id)[0];
    if(run?.status==='completed'){
      if(!gateRun(run,sha)) throw Error('GitHub regression failed: '+run.conclusion);
      const jobs=(await gh('/actions/runs/'+run.id+'/jobs?per_page=100')).jobs;
      if(!gateJobs(jobs)) throw Error('Missing successful verify/package jobs');
      console.log('GitHub checks passed for '+sha+'; run '+run.id);
      return;
    }
    console.log('Waiting for exact GitHub CI run ('+(i+1)+'/30)');
    await sleep(20000);
  }
  throw Error('GitHub regression timed out; keeping production unchanged');
}
async function cf(path) {
  if(!process.env.CLOUDFLARE_API_TOKEN) throw Error('Build token not available; refusing deployment');
  const r=await json('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+worker+path,{Authorization:'Bearer '+process.env.CLOUDFLARE_API_TOKEN});
  if(!r.success) throw Error('Cloudflare API refused preflight');
  return r.result;
}
async function active() {
  const d=(await cf('/deployments')).deployments?.[0];
  if(d?.versions?.length!==1||d.versions[0].percentage!==100||!uuid.test(d.versions[0].version_id)) throw Error('Expected exactly one active production version');
  return d.versions[0].version_id;
}
async function checkVersion(id) {
  const v=await cf('/versions/'+id);
  validateBindings(v.resources.bindings,cfg());
  const r=v.resources.script_runtime;
  assert.equal(r.compatibility_date,cfg().compatibility_date);
  assert.deepEqual([...r.compatibility_flags].sort(),[...cfg().compatibility_flags].sort());
  assert.equal(r.assets.html_handling,cfg().assets.html_handling);
  assert.equal(r.assets.not_found_handling,cfg().assets.not_found_handling);
  assert.deepEqual([...r.assets.raw_run_worker_first].sort(),[...cfg().assets.run_worker_first].sort());
  return v;
}
function wrangler(args,extra={}) {
  execFileSync('./node_modules/.bin/wrangler',[...args,'--config','wrangler.jsonc'],{stdio:'inherit',env:{...process.env,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false',...extra}});
}
async function smoke(origin) {
  const get=path=>fetch('https://'+origin+path,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});
  for(let i=0;i<5;i++){
    try {
      for(const path of ['/','/survei','/admin/login']){
        const r=await get(path);
        if(r.status!==200||!r.headers.get('content-type')?.includes('text/html')) throw Error(path+' '+r.status);
      }
      const config=await get('/api/survei/config');
      if(config.status!==200) throw Error('config '+config.status);
      const data=await config.json();
      if(!Number.isInteger(data.version)||!Array.isArray(data.questions)||!data.biodata||!data.token) throw Error('Invalid survey config response');
      const auth=await get('/api/admin/report');
      if(auth.status!==401) throw Error('unauthenticated report '+auth.status);
      console.log('Read-only smoke passed: '+origin);
      return;
    }catch(e){ console.log('Smoke attempt '+(i+1)+': '+e.message); if(i===4)throw e; await sleep(5000); }
  }
}
async function deploy(sha) {
  const previous=await active();
  await checkVersion(previous);
  await smoke(host);
  const dir=mkdtempSync(join(tmpdir(),'skm-deploy-'));
  try {
    await gate(sha);
    const output=join(dir,'upload.jsonl');
    wrangler(['versions','upload','--message','SKM main '+sha,'--tag',sha.slice(0,12)],{WRANGLER_OUTPUT_FILE_PATH:output});
    const record=readFileSync(output,'utf8').trim().split('\n').map(s=>JSON.parse(s)).find(x=>x.type==='version-upload');
    if(record?.worker_name!==worker||!uuid.test(record.version_id??'')) throw Error('No verified uploaded version');
    const next=record.version_id;
    await checkVersion(next);
    await smoke(next.slice(0,8)+'-'+host);
    await currentMain(sha);
    if(await active()!==previous) throw Error('Production changed during staging; not deploying');
    try {
      wrangler(['versions','deploy',next+'@100%','-y','--message','SKM main '+sha]);
      if(await active()!==next) throw Error('Deployment version mismatch');
      await smoke(host);
    }catch(e){
      if(await active()===next){
        console.log('Rolling application code back to '+previous);
        wrangler(['versions','deploy',previous+'@100%','-y','--message','SKM automatic smoke rollback']);
        await smoke(host);
      }
      throw e;
    }
    console.log('Production deployed: '+next+'; previous: '+previous);
  } finally {rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[2]==='--self-test'){
  const sha='a'.repeat(40);
  const good={head_sha:sha,head_branch:'main',event:'push',workflow_id:workflow,status:'completed',conclusion:'success'};
  assert(gateRun(good,sha));
  for(const patch of [{head_sha:'b'.repeat(40)},{head_branch:'test'},{event:'pull_request'},{workflow_id:3},{status:'in_progress'},{conclusion:'failure'}])assert(!gateRun({...good,...patch},sha));
  assert(gateJobs(['verify','package'].map(name=>({name,status:'completed',conclusion:'success'}))));
  assert(!gateJobs([{name:'verify',status:'completed',conclusion:'success'}]));
  const c=cfg(),b=[{type:'assets',name:c.assets.binding},...required.map(name=>({type:'secret_text',name})),...Object.entries(c.vars).map(([name,text])=>({type:'plain_text',name,text})),...c.ratelimits.map(x=>({...x,type:'ratelimit'}))];
  validateBindings(b,c);assert.throws(()=>validateBindings(b.slice(1),c));assert.throws(()=>validateBindings([...b,{type:'secret_text',name:'EXTRA'}],c));
  console.log('PASS release gate and binding metadata checks');
}else{
  const sha=checkContext();
  if(process.argv[2]==='gate') await gate(sha);
  else if(process.argv[2]==='deploy') await deploy(sha);
  else throw Error('Specify gate or deploy');
}
