import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const frontend=fileURLToPath(new URL('../frontend/',import.meta.url));
const fixture=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'));
const url='http://127.0.0.1:4201';
const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4201','--strictPort'],{cwd:frontend,stdio:'inherit'});let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true,...(process.env.SKM_CHROMIUM_EXECUTABLE?{executablePath:process.env.SKM_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}: {})});
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));let role='admin',locked=false,saves=0,questions=structuredClone(fixture.questions),revision='a'.repeat(32);
 await page.route('**/api/session',r=>r.fulfill({json:{role,id:'1'}}));
 await page.route('**/api/admin/forms*',r=>{
  if(r.request().method()==='POST'){const body=r.request().postDataJSON();assert.equal(body.action,'edit');assert.equal(body.version,1);assert.equal(body.revision,revision);if(locked)return r.fulfill({status:409,json:{error:'Versi terkunci atau telah diubah administrator lain. Muat ulang halaman.'}});saves++;questions=body.questions;revision='b'.repeat(32);return r.fulfill({json:{ok:true,id:'1'}});}
  const p=new URL(r.request().url()).searchParams;const edit=p.has('edit')?Number(p.get('edit')):null;return r.fulfill({json:{active:0,versions:[{version:1,total:10,editable:!locked,ever_active:locked,scheduled:!locked},{version:2,total:10,editable:false,ever_active:true,scheduled:false}],logs:[{id:1,version:1,effective_at:'2099-01-01T00:00:00+07:00',pending:true}],drafts:[],draft:0,questions,biodata:fixture.biodata,edit_requested:edit,edit_version:edit===1&&!locked?1:null,revision}});
 });
 await page.goto(url+'/admin/forms');await page.getByRole('link',{name:'Edit SKM v.1'}).waitFor();assert.equal(await page.getByRole('link',{name:'Edit SKM v.2'}).count(),0);
 await page.getByRole('link',{name:'Edit SKM v.1'}).click();await page.getByRole('heading',{name:'Edit SKM v.1',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Kuesioner',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByLabel('Pertanyaan',{exact:true}).first().fill('Pertanyaan yang diperbarui');await page.getByRole('button',{name:'Simpan perubahan versi'}).click();await page.getByText('Perubahan versi berhasil disimpan.').waitFor();assert.equal(saves,1);assert.equal(questions[0].text,'Pertanyaan yang diperbarui');
 await page.getByRole('link',{name:'Edit SKM v.1'}).click();await page.getByRole('heading',{name:'Edit SKM v.1',exact:true}).waitFor();locked=true;await page.getByRole('button',{name:'Simpan perubahan versi'}).click();await page.getByText('Versi terkunci atau telah diubah administrator lain. Muat ulang halaman.').waitFor();assert.equal(saves,1);
 await page.goto(url+'/admin/forms?edit=2');await page.getByRole('alert').filter({hasText:'Versi tidak ditemukan atau terkunci.'}).waitFor();assert.equal(await page.getByRole('button',{name:'Simpan perubahan versi'}).count(),0);
 role='viewer';await page.goto(url+'/admin/forms?edit=1');await page.getByRole('heading',{name:'Akses administrator diperlukan.'}).waitFor();assert.deepEqual(errors,[]);await page.close();console.log('PASS edit unused version, saved same version, stale activation conflict, locked direct URL, viewer denied',viewport.width);
 }
}finally{await browser?.close();server.kill()}
