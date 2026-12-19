import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const source=await readFile(new URL('../../database/010_skm_v1_service_hierarchy.sql',import.meta.url),'utf8');
const biodata=JSON.parse(source.split('$bio$')[1]),questions=[{code:'q1',group:'Persyaratan',text:'Bagaimana layanan?',type:'rating4'}];
const url='http://127.0.0.1:4202';const frontend=fileURLToPath(new URL('../frontend/',import.meta.url));const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4202','--strictPort'],{cwd:frontend,stdio:'inherit'});let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true,...(process.env.SKM_CHROMIUM_EXECUTABLE?{executablePath:process.env.SKM_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));let sent=false;
 await page.route('**/api/survei/config',r=>r.fulfill({json:{version:1,questions,biodata,token:'test'}}));await page.route('**/api/survei',r=>{const body=r.request().postDataJSON();assert.equal(body.biodata.unit,'PERAWATAN INTENSIF');assert.equal(body.biodata.service_type,'ICU');sent=true;return r.fulfill({status:201,json:{ok:true}})});
 await page.route('**/api/session',r=>r.fulfill({json:{role:'admin',id:'1'}}));
 await page.route('**/api/admin/report?*',r=>r.fulfill({json:{version:1,versions:[0,1],fields:biodata,questions,total:1,valid:1,comments:0,index:100,elements:[{name:'Persyaratan',mean:4}],units:[{unit:'PERAWATAN INTENSIF',total:1,valid:1,index:100}],services:[{unit:'PERAWATAN INTENSIF',service_type:'ICU',total:1,valid:1,index:100}],unitOptions:['PERAWATAN INTENSIF'],trend:[],demography:[],records:[],matched:1,snapshot:'1'}}));
 await page.goto(url+'/survei');await page.getByRole('heading',{name:'Informasi responden'}).waitFor();const unit=page.getByLabel(/Unit\/Instalasi pelayanan/),service=page.getByLabel(/Jenis layanan yang diterima/);assert(await service.isDisabled());await unit.selectOption('INSTALASI RAWAT JALAN');assert.equal(await service.locator('option').count(),8);await service.selectOption('POLI ANAK');await unit.selectOption('PERAWATAN INTENSIF');assert.equal(await service.inputValue(),'');assert.deepEqual(await service.locator('option').evaluateAll(a=>a.map(o=>o.value)),['','ICU','PICU','NICU']);await service.selectOption('ICU');await page.getByLabel(/Usia/).selectOption('120');await page.getByLabel(/Pendidikan/).selectOption('4');await page.getByLabel(/Pekerjaan/).selectOption('1');await page.getByRole('button',{name:'Selanjutnya'}).click();await page.getByRole('button',{name:/Sangat Baik/}).click();await page.getByRole('button',{name:'Kirim survei'}).click();await page.getByRole('heading',{name:'Terima kasih!'}).waitFor();assert(sent);
 await page.goto(url+'/admin/analytics?version=1');await page.getByRole('heading',{name:'Indeks per jenis layanan'}).waitFor();await page.getByLabel('Unit pelayanan',{exact:true}).selectOption('PERAWATAN INTENSIF');const filter=page.getByLabel('Jenis layanan',{exact:true});assert.equal(await filter.locator('option').count(),4);await filter.selectOption('ICU');await page.getByRole('button',{name:'Terapkan filter'}).click();await page.waitForURL(u=>u.searchParams.get('service_type')==='ICU');await page.getByRole('heading',{name:'Indeks per jenis layanan'}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);await page.close();console.log('PASS hierarchy survey and report',viewport.width);
 }
}finally{await browser?.close();server.kill()}
