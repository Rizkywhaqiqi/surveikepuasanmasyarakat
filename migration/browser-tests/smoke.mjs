import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const frontend=fileURLToPath(new URL('../frontend/',import.meta.url));
const fixture=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'));
const modernQuestions=JSON.parse(await readFile(new URL('../../lib/new-questions.json',import.meta.url),'utf8')).map(q=>({...q,type:q.code==='2537226'?'text':['2537227','2537228'].includes(q.code)?'rating10':'rating4'}));
const url='http://127.0.0.1:4198';
const auditDir=fileURLToPath(new URL('./ui-audit/',import.meta.url));await mkdir(auditDir,{recursive:true});
const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4198','--strictPort'],{cwd:frontend,stdio:'inherit'});
let browser;
try {
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{} await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,...(process.env.SKM_CHROMIUM_EXECUTABLE?{executablePath:process.env.SKM_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport});const errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  let role='viewer',submitted=false,modern=false;
  await page.route('**/api/logout',r=>{assert.equal(r.request().method(),'POST');role=null;return r.fulfill({json:{ok:true}})});
  let holdSession=null,holdData=null,sessionCalls=0;
  await page.route('**/api/session',async r=>{sessionCalls++;if(holdSession)await holdSession;return role?r.fulfill({json:{role,id:'1'}}):r.fulfill({status:401,json:{error:'Silakan login'}})});
  await page.route('**/api/survei/config',r=>r.fulfill({json:{...fixture,questions:modern?modernQuestions:fixture.questions,version:modern?1:0,token:'synthetic-token'}}));
  await page.route('**/api/survei',r=>{const body=r.request().postDataJSON();assert.equal(body.token,'synthetic-token');if(modern){assert.equal(body.biodata.unit,'FARMASI');assert.equal(body.biodata.age,'120');assert.equal(body.answers['2537227'],10);assert.equal(body.answers['2537228'],10);assert.equal(body.answers['2537173'],4);}else{assert.equal(body.age,1);assert.equal(body.answers['1'],4);assert.equal(body.answers['9'],4);}submitted=true;return r.fulfill({status:201,json:{ok:true}})});
  await page.route('**/api/admin/dashboard?*',async r=>{if(holdData)await holdData;return r.fulfill({json:{basis:new URL(r.request().url()).searchParams.get('basis'),activeVersion:0,asOf:'2026-12-19T07:00:00Z',today:'2026-12-19',weekStart:'2026-12-14',monthStart:'2026-12-01',todayCount:1,weekCount:1,monthCount:1,todayFeedback:0,unknownTime:0,unknownService:0,weekly:[0,0,0,0,0,1,null].map((total,i)=>({day:'2026-12-'+(14+i),total})),latest:[],feedback:[]}})});
  await page.route('**/api/admin/report?*',async r=>{
   if(holdData)await holdData;
   const tab=new URL(r.request().url()).searchParams.get('tab');
   return r.fulfill({json:{version:0,versions:[0,1],fields:fixture.biodata,questions:fixture.questions,total:1,valid:1,comments:1,index:99.9,elements:[{name:'Persyaratan',mean:4,converted:100}],units:[{unit:'FARMASI',total:1,valid:1,index:99.9}],unitOptions:['FARMASI'],trend:[{label:'2026-07',total:1}],demography:[{kind:'age',label:'21–30',total:1}],records:[{response_id:'1',date:'01/07/2026',unit:'FARMASI',age:25,education:'SMA',occupation:'PNS',score:4,comment:tab==='feedback'?'<script>window.injected=true</script>':null}],matched:1,snapshot:'1'}});
  });
  await page.route('**/api/admin/monitoring',async r=>{if(holdData)await holdData;return r.fulfill({json:{exists:true,enabled:true}})});
  const shot=async name=>page.screenshot({path:auditDir+viewport.width+'-'+name+'.png',animations:'disabled'});
  const noOverflow=async name=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true,'horizontal overflow '+name);
  await page.goto(url+'/');await page.getByRole('link',{name:'Mulai survei'}).waitFor();await noOverflow('home');await shot('home');
  await page.goto(url+'/admin/login');await page.getByRole('heading',{name:'Masuk ke SKM'}).waitFor();await page.getByRole('button',{name:'Tampilkan password'}).click();assert.equal(await page.locator('#auth-password').getAttribute('type'),'text');await noOverflow('login');await shot('login');
  await page.goto(url+'/survei');
  await page.getByRole('heading',{name:'Informasi responden'}).waitFor();await noOverflow('biodata');assert.equal(await page.locator('.step').evaluate(e=>getComputedStyle(e).animationName),'skm-step-in');assert.equal(await page.locator('.survey-biodata-grid > label').first().evaluate(e=>getComputedStyle(e).animationName),'skm-field-in');await shot('biodata');assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'0');
  for(const [name,value] of [['Unit pelayanan','FARMASI'],['Pendidikan','SMA/SMK/sederajat'],['Pekerjaan','PNS'],['Jenis kelamin','perempuan'],['Domisili','Sukadana']])await page.locator('label').filter({hasText:name}).locator('select').selectOption(value);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Pontianak',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const date=page.getByLabel('Tanggal pelayanan'),age=page.getByLabel('Usia',{exact:true});
  assert.equal(await date.inputValue(),today);assert.equal(await date.getAttribute('max'),today);
  assert.deepEqual(await age.locator('option').evaluateAll(o=>o.map(x=>x.value)),['',...Array.from({length:120},(_,i)=>String(i+1))]);
  assert.equal(await page.locator('.survey-biodata-grid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),2);
  await date.fill('2099-01-01');assert.equal(await date.evaluate(e=>e.validity.rangeOverflow),true);
  await date.fill('2025-01-01');await age.selectOption('1');await page.getByRole('button',{name:'Selanjutnya'}).click();
  await noOverflow('rating');assert.equal(await page.locator('.choices .choice').first().evaluate(e=>getComputedStyle(e).animationName),'skm-field-in');await shot('rating');assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'1');await page.getByRole('button',{name:/Sangat Baik/}).click();assert.equal(await page.locator('.choice.selected svg').evaluate(e=>getComputedStyle(e).animationName),'skm-answer-confirm');await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.choice.selected svg').evaluate(e=>getComputedStyle(e).animationName),'none');assert.equal(await page.locator('.step').evaluate(e=>getComputedStyle(e).animationName),'none');assert.equal(await page.locator('.choice.selected').evaluate(e=>getComputedStyle(e).transform),'none');await page.emulateMedia({reducedMotion:'no-preference'});await page.getByRole('button',{name:'Selanjutnya'}).click();await page.getByRole('button',{name:'Kembali',exact:true}).click();assert.equal(await page.getByRole('button',{name:/Sangat Baik/}).getAttribute('aria-pressed'),'true');
  for(let i=0;i<9;i++){await page.getByRole('button',{name:/Sangat Baik/}).click();await page.getByRole('button',{name:'Selanjutnya'}).click();}
  await page.getByRole('textbox',{name:'Kritik dan saran'}).fill('Synthetic');await page.getByRole('button',{name:'Kirim survei'}).click();await page.getByRole('heading',{name:'Terima kasih!'}).waitFor();assert(submitted);assert.equal(await page.locator('.thanks > svg').evaluate(e=>getComputedStyle(e).animationName),'skm-answer-confirm');
  modern=true;submitted=false;await page.goto(url+'/survei');await page.getByRole('heading',{name:'Informasi responden'}).waitFor();await page.getByRole('radio',{name:/Isi secara anonim/}).check();
  for(const [name,value] of [['Unit pelayanan','FARMASI'],['Pendidikan','4'],['Pekerjaan','1']])await page.locator('label').filter({hasText:name}).locator('select').selectOption(value);
  assert.equal(await page.getByLabel(/Tanggal pelayanan/).inputValue(),today);assert.equal(await page.getByLabel(/Tanggal pelayanan/).getAttribute('max'),today);await page.getByLabel(/Tanggal pelayanan/).fill('2025-01-01');await page.getByLabel(/Usia/).selectOption('120');await page.getByRole('button',{name:'Selanjutnya'}).click();
  for(let i=0;i<modernQuestions.length;i++){
   const q=modernQuestions[i];if(q.type==='rating4')await page.getByRole('button',{name:/Sangat Baik/}).click();else if(q.type==='rating10')await page.getByRole('button',{name:'10',exact:true}).click();else await page.getByRole('textbox').fill('Synthetic modern');
   await page.getByRole('button',{name:i===modernQuestions.length-1?'Kirim survei':'Selanjutnya'}).click();
  }
  await page.getByRole('heading',{name:'Terima kasih!'}).waitFor();assert(submitted);
  // A pending session check remains silent and does not render protected content.
  for(const [route,heading] of [['/admin','Dashboard monitoring'],['/admin/forms','Manajemen kuesioner']]){
    let release;holdSession=new Promise(resolve=>{release=resolve});
    await page.goto(url+route,{waitUntil:'domcontentloaded'});
    try {
      await page.locator('main[aria-busy="true"]').waitFor();
      assert.equal(await page.getByText('Memeriksa sesi…',{exact:true}).count(),0);
      assert.equal(await page.getByRole('heading',{name:heading,exact:true,level:1}).count(),0);
    } finally {release();holdSession=null;}
    if(route==='/admin')await page.getByRole('heading',{name:heading,exact:true,level:1}).waitFor();
    else await page.getByText('Akses administrator diperlukan.',{exact:true}).waitFor();
  }
  // Menus render their shell without a visible loading message, even with a delayed data response.
  for(const [route,heading,done] of [['/admin','Dashboard monitoring','Respons hari ini'],['/admin/monitoring','Akun monitoring','Petugas monitoring']]){
    role=route==='/admin'?'viewer':'admin';let release;holdData=new Promise(resolve=>{release=resolve});
    await page.goto(url+route,{waitUntil:'domcontentloaded'});
    try {
      await page.getByRole('heading',{name:heading,exact:true,level:1}).waitFor();
      await page.locator('section.skm-main[aria-busy="true"]').waitFor();
      assert.equal(await page.getByText(/^Memuat(?: data)?…$/).count(),0);
      assert.equal(await page.getByText(done,{exact:true}).count(),0);
    } finally {release();holdData=null;}
    await page.getByText(done,{exact:true}).waitFor();
    await page.locator('section.skm-main[aria-busy="false"]').waitFor();
  }
  role='viewer';
  for(const [path,title] of [['/admin','Dashboard monitoring'],['/admin/analytics','Analitik SKM'],['/admin/respondents','Data responden'],['/admin/feedback','Kritik dan saran'],['/admin/history','Laporan SKM']]){
   await page.goto(url+path);await page.getByRole('heading',{name:title,exact:true,level:1}).waitFor();await page.getByText(path==='/admin'?'Respons hari ini':path==='/admin/feedback'?'Total masukan':'Total responden',{exact:true}).waitFor();
   assert.equal(await page.getByText('99,90',{exact:true}).count(),['/admin/history','/admin/analytics'].includes(path)?1:0);assert.equal(await page.getByRole('link',{name:'Backup Database'}).count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true,'horizontal overflow '+path);
  }
  // SPA sidebar, report tabs, browser back and exact-route cache.
  await page.goto(url+'/admin');await page.getByText('Respons hari ini',{exact:true}).waitFor();
  const sessionBefore=sessionCalls;
  await page.evaluate(()=>{window.__skmDocument=document;window.__skmSidebar=document.querySelector('.skm-sidebar')});
  async function clickMenu(name){
   if(viewport.width<500)await page.getByRole('button',{name:'Buka menu'}).click();
   await page.getByRole('navigation',{name:'Navigasi SKM'}).getByRole('link',{name,exact:true}).click();
  }
  const assertSameDocument=async()=>assert.equal(await page.evaluate(()=>window.__skmDocument===document&&window.__skmSidebar===document.querySelector('.skm-sidebar')),true);
  await clickMenu('Analitik SKM');await page.waitForURL('**/admin/analytics');await page.getByText('Total responden',{exact:true}).waitFor();await assertSameDocument();
  await page.getByRole('link',{name:'Demografi',exact:true}).click();await page.waitForURL(u=>u.searchParams.get('tab')==='demography');await page.getByRole('heading',{name:'Kelompok usia',exact:true}).waitFor();await assertSameDocument();
  let releaseCache;holdData=new Promise(resolve=>{releaseCache=resolve});
  try {
   await page.goBack();await page.waitForURL('**/admin/analytics');await page.getByText('Total responden',{exact:true}).waitFor();await assertSameDocument();
   assert.equal(await page.getByRole('link',{name:'Ringkasan',exact:true}).getAttribute('aria-current'),'page');
  }finally{holdData=null;releaseCache()}
  assert.equal(sessionCalls,sessionBefore,'SPA navigation should not repeat session endpoint');
  assert.equal(await page.getByRole('link',{name:'Backup Database'}).count(),0);
  await page.goto(url+'/admin/history');await page.getByRole('heading',{name:'Filter data'}).waitFor();assert.equal(await page.getByRole('link',{name:'Demografi',exact:true}).count(),0);
  await page.getByText('Ekspor laporan',{exact:true}).click();await page.getByRole('button',{name:'PDF ringkas'}).waitFor();await noOverflow('export menu');await shot('export');await page.getByText('Ekspor laporan',{exact:true}).click();
  const periodSelect=page.getByLabel('Periode',{exact:true});await periodSelect.selectOption('custom');assert.equal(await page.getByLabel('Tanggal awal',{exact:true}).isVisible(),true);assert.equal(await page.getByLabel('Bulan',{exact:true}).isVisible(),false);await page.getByLabel('Tanggal awal',{exact:true}).fill('2026-08-01');await page.getByLabel('Tanggal akhir',{exact:true}).fill('2026-07-01');await page.getByRole('button',{name:'Terapkan filter'}).click();await page.getByText('Tanggal akhir tidak boleh lebih awal dari tanggal awal.',{exact:true}).waitFor();
  await periodSelect.selectOption('month');assert.equal(await page.getByLabel('Bulan',{exact:true}).isVisible(),true);assert.equal(await page.getByLabel('Tanggal awal',{exact:true}).isVisible(),false);await page.getByLabel('Bulan',{exact:true}).selectOption('7');await page.getByRole('button',{name:'Terapkan filter'}).click();await page.waitForURL(u=>u.searchParams.get('period')==='month'&&u.searchParams.get('month')==='7');assert(!new URL(page.url()).searchParams.has('start'));await page.getByRole('heading',{name:'Filter data'}).waitFor();await noOverflow('filter');
  if(viewport.width<500){const toggle=page.getByRole('button',{name:'Buka menu'});await toggle.click();assert.equal(await page.getByRole('button',{name:'Tutup menu'}).getAttribute('aria-expanded'),'true');await page.keyboard.press('Escape');assert.equal(await toggle.getAttribute('aria-expanded'),'false');}
  await page.goto(url+'/admin/feedback');await page.getByText('<script>window.injected=true</script>',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.injected),undefined);
  await page.goto(url+'/admin/forms');await page.getByText('Akses administrator diperlukan.',{exact:true}).waitFor();
  role='admin';await page.goto(url+'/admin');await page.getByText('Respons hari ini',{exact:true}).waitFor();await shot('dashboard');
  await page.route('**/api/admin/forms',r=>r.fulfill({json:{active:0,versions:[{version:1,total:modernQuestions.length}],logs:[],drafts:[],questions:modernQuestions,biodata:fixture.biodata,draft:0}}));
  await page.evaluate(()=>{window.__skmDocument=document;window.__skmSidebar=document.querySelector('.skm-sidebar')});await clickMenu('Manajemen kuesioner');await page.waitForURL('**/admin/forms');await page.getByRole('heading',{name:'Manajemen kuesioner',exact:true}).waitFor();await assertSameDocument();await page.getByRole('button',{name:'Kuesioner',exact:true}).click();await page.getByRole('button',{name:'Tambah pertanyaan',exact:true}).waitFor();await noOverflow('form builder');await shot('builder');
  await page.goto(url+'/admin/backup');await page.getByRole('button',{name:'Unduh backup SQL'}).waitFor();await noOverflow('backup');await shot('backup');
  await page.goto(url+'/admin/monitoring');await page.getByRole('heading',{name:'Petugas monitoring'}).waitFor();await noOverflow('monitoring');await shot('monitoring');
  await page.goto(url+'/admin');await page.getByRole('heading',{name:'Dashboard monitoring',exact:true}).waitFor();if(viewport.width<500)await page.getByRole('button',{name:'Buka menu'}).click();await page.getByRole('button',{name:'Keluar',exact:true}).click();await page.waitForURL('**/admin/login');assert.equal(role,null);await page.goto(url+'/admin');await page.waitForURL('**/admin/login');
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS mocked API browser UI',viewport.width+'x'+viewport.height);
 }
}finally{await browser?.close();server.kill();}

