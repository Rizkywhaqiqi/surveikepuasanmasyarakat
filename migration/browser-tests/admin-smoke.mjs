import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const frontend=fileURLToPath(new URL('../frontend/',import.meta.url));
const fixture=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'));
const url='http://127.0.0.1:4199';
const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4199','--strictPort'],{cwd:frontend,stdio:'inherit'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true,...(process.env.SKM_CHROMIUM_EXECUTABLE?{executablePath:process.env.SKM_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const state={active:0,versions:[{version:1,total:10}],drafts:[],logs:[],draft:0,questions:fixture.questions,biodata:fixture.biodata};let enabled=false,exists=false;
 await page.route('**/api/session',r=>r.fulfill({json:{role:'admin',id:'1'}}));
 await page.route('**/api/admin/forms*',r=>{if(r.request().method()==='POST'){const body=r.request().postDataJSON();if(body.action==='save'){state.draft=1;state.drafts=[{id:1}];assert.equal(body.questions.length,10);}if(body.action==='publish'){state.draft=0;state.drafts=[];state.versions.push({version:2,total:10})}if(body.action==='activate')state.active=Number(body.version);if(body.action==='schedule')state.logs.push({id:1,version:Number(body.version),effective_at:'2099-01-01T00:00:00+07:00',pending:true});return r.fulfill({json:{ok:true,id:'1'}})}return r.fulfill({json:state})});
 await page.route('**/api/admin/monitoring',r=>{if(r.request().method()==='POST'){const body=r.request().postDataJSON();if(body.action==='save'){assert.equal(body.password,'synthetic-pass-123');exists=true;enabled=true}else enabled=false;return r.fulfill({json:{ok:true,id:'1'}})}return r.fulfill({json:{exists,enabled}})});
 const tables=['public.respondents','public.survey_responses','skm.form_versions','skm.form_drafts','skm.activation','skm.submission_receipts','skm.submissions'].map(name=>({name,count:'0',fingerprint:'d41d8cd98f00b204e9800998ecf8427e'}));
 await page.route('**/api/admin/backup',r=>r.fulfill({json:r.request().postDataJSON().action==='manifest'?{tables}:{rows:[],next:null}}));
 const report={version:0,versions:[0,1],questions:fixture.questions,fields:fixture.biodata,total:1,valid:1,comments:1,index:99.9,elements:[{name:'Persyaratan',mean:4,converted:100}],units:[{unit:'FARMASI',total:1,valid:1,index:99.9}],unitOptions:['FARMASI'],trend:[{label:'2026-07',total:1}],demography:[{kind:'age',label:'21–30',total:1}],records:[],matched:1,snapshot:'1'};
 await page.route('**/api/admin/report?*',r=>r.fulfill({json:report}));
 const data={snapshot:'1',version:0,legacy:true,unit:'FARMASI',period:'Semester II Tahun 2026',method:'Historis: bobot 0,111 x 25',category:{grade:'A',label:'Sangat Baik'},m:{index:99.9,avg:4,total:1,valid:1,comments:1,elements:report.elements},summary:[['Responden',1]],elements:[['Unsur','Rata-rata','Konversi','NRR','Kategori'],['Persyaratan',4,100,0.444,'Sangat Baik']],base:'laporan-test',questions:fixture.questions.filter(q=>q.type!=='text'),rawHeader:['ID','Tanggal','Unit'],records:[],raw:[],demo:[{kind:'age',label:'21–30',total:1}],groups:[['age','Kelompok umur']],demographics:[['Kelompok','Kategori','Jumlah','Persen'],['Kelompok umur','21–30',1,100]],units:[['Unit','Responden','Valid','IKM'],['FARMASI',1,1,99.9]],feedback:[],dictionary:[['Kolom','Kode','Kelompok','Pertanyaan']],monthly:report.trend};
 await page.route('**/admin/history/export?*',r=>{const p=new URL(r.request().url()).searchParams;const f=p.get('format');if(p.has('part'))return r.fulfill({json:{rows:[],next:null}});if(f==='summary')return r.fulfill({body:'Responden,1',contentType:'text/csv'});return r.fulfill({json:{...data,format:f}})});
 await page.goto(url+'/admin/forms');await page.getByRole('heading',{name:'Manajemen kuesioner'}).waitFor();await page.getByRole('button',{name:'Simpan draft'}).click();await page.waitForURL('**/admin/forms?draft=1');await page.getByRole('button',{name:'Publikasikan versi'}).click();await page.waitForURL('**/admin/forms');await page.getByRole('heading',{name:'SKM v.2'}).waitFor();await page.getByRole('button',{name:'Aktifkan',exact:true}).last().click();await page.getByText('Perubahan berhasil disimpan.').waitFor();assert.equal(state.active,2);
 await page.getByLabel('Tanggal efektif').fill('2099-01-01');await page.getByRole('button',{name:'Simpan jadwal aktivasi'}).click();await page.getByText('SKM v.2',{exact:true}).first().waitFor();await page.waitForFunction(()=>document.body.innerText.includes('Terjadwal'));assert.equal(state.logs.length,1);
 await page.goto(url+'/admin/monitoring');await page.getByLabel('Kata sandi baru').fill('synthetic-pass-123');await page.getByRole('button',{name:'Buat akun monitoring'}).click();await page.getByRole('button',{name:'Nonaktifkan akun monitoring'}).click();await page.getByText('Dinonaktifkan',{exact:false}).waitFor();assert.equal(enabled,false);
 await page.goto(url+'/admin/backup');const backup=page.waitForEvent('download');await page.getByRole('button',{name:'Unduh backup SQL'}).click();const backupFile=await backup;const sql=await readFile(await backupFile.path(),'utf8');assert(sql.includes('BEGIN;')&&sql.includes('COMMIT;')&&!sql.includes('public.admin'));
 await page.goto(url+'/admin/history');await page.getByText('Total responden',{exact:true}).waitFor();
 for(const [name,ext,sig] of [['PDF ringkas','.pdf','%PDF'],['Excel — data & analitik','.xlsx','PK'],['CSV — ringkasan','.csv','Responden']]){
  if(!(await page.getByRole('button',{name,exact:true}).isVisible()))await page.locator('summary.hist-button').click();
  const pending=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();const download=await pending;assert(download.suggestedFilename().endsWith(ext));const bytes=await readFile(await download.path());assert(bytes.subarray(0,16).toString().includes(sig));console.log('PASS browser download '+ext);
 }
 assert.deepEqual(errors,[]);console.log('PASS admin management, backup and report downloads (mock API)');
}finally{await browser?.close();server.kill()}
