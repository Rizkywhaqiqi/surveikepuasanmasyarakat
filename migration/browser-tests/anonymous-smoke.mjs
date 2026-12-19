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
  if(version){
   await page.getByLabel(/Pendidikan/).selectOption('4');await page.getByLabel(/Pekerjaan/).selectOption('1');
   for(const [name,value] of [['Nama','Private test'],['Email','test@example.com'],['Telepon','0123456789']])if(await page.getByLabel(new RegExp('^'+name)).count())await page.getByLabel(new RegExp('^'+name)).fill(value);
   await page.getByRole('radio',{name:/Isi secara anonim/}).check();
   for(const name of ['Nama','Email','Telepon'])assert.equal(await page.getByLabel(new RegExp('^'+name)).count(),0);
   assert.equal(await page.getByLabel(/Usia/).inputValue(),'35');assert.equal(await page.getByLabel(/Pendidikan/).inputValue(),'4');assert.equal(await page.getByLabel(/Pekerjaan/).inputValue(),'1');
   await page.getByRole('radio',{name:/Isi biodata/}).check();
   for(const name of ['Nama','Email','Telepon'])if(await page.getByLabel(new RegExp('^'+name)).count())assert.equal(await page.getByLabel(new RegExp('^'+name)).inputValue(),'');
   await page.getByRole('radio',{name:/Isi secara anonim/}).check();
  }else{
   assert.equal(await page.getByRole('radio',{name:/Isi secara anonim/}).count(),0);
   await page.getByRole('button',{name:'Selanjutnya'}).click();await page.getByRole('heading',{name:'Informasi responden'}).waitFor();
   for(const [name,value] of [['Pendidikan','SMA/SMK/sederajat'],['Pekerjaan','PNS'],['Jenis kelamin','perempuan'],['Domisili','Sukadana']])await page.locator('label').filter({hasText:name}).locator('select').selectOption(value);
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.getByRole('button',{name:'Selanjutnya'}).click();
  await page.getByRole('button',{name:/Sangat Baik/}).click();
  await page.getByRole('button',{name:'Selanjutnya'}).click();
  await page.getByRole('button',{name:'Kirim survei'}).click();await page.getByRole('heading',{name:'Terima kasih!'}).waitFor();
  assert.equal(sent.answers['1'],4);
  if(version){assert.equal(sent.anonymous,true);assert.equal(sent.biodata.age,'35');assert.equal(sent.biodata.education,'4');assert.equal(sent.biodata.occupation,'1');assert.equal(sent.biodata.service_type,'POLI ANAK');for(const key of ['name','email','phone'])assert(!(key in sent.biodata));}
  else{assert(!sent.anonymous);assert.equal(sent.age,35);assert.equal(sent.gender,'perempuan');assert.equal(sent.education,'SMA/SMK/sederajat');assert.equal(sent.occupation,'PNS');assert.equal(sent.address,'Sukadana');}
  assert(!JSON.stringify(sent).includes('Private test'));assert.deepEqual(errors,[]);
  console.log('PASS privacy rules v'+version+' width '+viewport.width);await page.close();
 }
}finally{await browser?.close();server.kill()}
