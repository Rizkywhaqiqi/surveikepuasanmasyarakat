import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const legacy=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'));
const sql=await readFile(new URL('../../database/010_skm_v1_service_hierarchy.sql',import.meta.url),'utf8');
const modern=JSON.parse(sql.split('$bio$')[1]);
const q=[{code:'1',group:'Pelayanan',type:'rating4',text:'Bagaimana pelayanan?'},{code:'comment',group:'Penutup',type:'text',text:'Kritik dan saran'}];
const url='http://127.0.0.1:4207';
const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4207','--strictPort'],{cwd:fileURLToPath(new URL('../frontend/',import.meta.url)),stdio:'inherit'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({executablePath:process.env.SKM_CHROMIUM_EXECUTABLE||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const viewport of [{width:390,height:844},{width:1440,height:900}])for(const version of [0,1]){
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));let sent;
  await page.route('**/api/survei/config',r=>r.fulfill({json:{version,questions:q,biodata:version?modern:legacy.biodata,token:'test'}}));
  await page.route('**/api/survei',r=>{sent=r.request().postDataJSON();return r.fulfill({status:201,json:{ok:true}})});
  await page.goto(url+'/survei');await page.getByRole('heading',{name:'Informasi responden'}).waitFor();
  await page.getByLabel(/Unit.*pelayanan/).selectOption(version?'INSTALASI RAWAT JALAN':'FARMASI');
  if(version)await page.getByLabel(/Jenis layanan/).selectOption('POLI ANAK');
  await page.getByLabel(/Usia/).selectOption('35');
  if(version&&await page.getByLabel(/^Nama/).count())await page.getByLabel(/^Nama/).fill('Private test');
  await page.getByRole('radio',{name:/Isi secara anonim/}).check();
  assert.equal(await page.getByLabel(/Usia/).count(),0);
  assert.equal(await page.getByLabel(/^Nama/).count(),0);
  assert.equal(await page.getByLabel(/Pendidikan/).count(),0);
  await page.getByRole('radio',{name:/Isi biodata/}).check();
  assert.equal(await page.getByLabel(/Usia/).inputValue(),'');
  if(version&&await page.getByLabel(/^Nama/).count())assert.equal(await page.getByLabel(/^Nama/).inputValue(),'');
  await page.getByRole('radio',{name:/Isi secara anonim/}).check();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.getByRole('button',{name:'Selanjutnya'}).click();
  await page.getByRole('button',{name:/Sangat Baik/}).click();
  await page.getByRole('button',{name:'Selanjutnya'}).click();
  await page.getByRole('button',{name:'Kirim survei'}).click();await page.getByRole('heading',{name:'Terima kasih!'}).waitFor();
  assert.equal(sent.anonymous,true);assert.equal(sent.answers['1'],4);
  const b=version?sent.biodata:sent;assert.deepEqual(Object.keys(b).sort(),(version?['unit','service_date','service_type']:['unit','service_date','anonymous','token','answers']).sort());
  assert(!JSON.stringify(sent).includes('Private test'));assert.deepEqual(errors,[]);
  console.log('PASS anonymous v'+version+' width '+viewport.width);await page.close();
 }
}finally{await browser?.close();server.kill()}
