import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const legacy=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'));
const sql=await readFile(new URL('../../database/010_skm_v1_service_hierarchy.sql',import.meta.url),'utf8');
const modern=JSON.parse(sql.split('$bio$')[1]);
const q=[{code:'1',group:'Pelayanan',type:'rating4',text:'Bagaimana pelayanan?'},{code:'comment',group:'Penutup',type:'text',text:'Kritik dan saran'}];
const url='http://127.0.0.1:4207';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']})
try{
await Promise.all(Array.from({length:10},async(_,i)=>{
 const version=i%3?1:0,anon=i%3===1
 const page=await browser.newPage({viewport:[{width:1024,height:768},{width:768,height:1024},{width:360,height:740}][i%3]})
 page.setDefaultTimeout(30000)
 page.on('pageerror',e=>console.error(e.message))
 const sent=[]
 await page.route('**/api/survei/config',r=>r.fulfill({json:{version,biodata:version?modern:legacy.biodata,questions:q,token:'mock'}}))
 await page.route('**/api/survei',r=>{sent.push(r.request().postDataJSON());return r.fulfill({json:{ok:true}})})
 await page.goto(url+'/survei?unit=INSTALASI+RAWAT+JALAN')
 const tap=async name=>page.getByRole('button',{name}).click()
 await tap('Mulai Survei')
 if(version)await tap(anon?/^Anonim/:/^Non-Anonim/)
 await page.locator('.tablet .fields').waitFor()
 if(version)assert.equal(await page.locator('select').first().inputValue(),'INSTALASI RAWAT JALAN')
 for(let n=0;n<10&&await page.locator('.fields').count();n++){
  assert(await page.locator('.fields > *').count()<=2)
  for(const s of await page.locator('select').all())if(!await s.inputValue())await s.selectOption({index:1})
  for(const input of await page.locator('input[type=email],input[type=text],input[type=tel]').all()){
   assert(!anon)
   await input.fill(({email:'test@example.org',text:'Contoh',tel:'08123456789'})[await input.getAttribute('type')])
  }
  await tap('Lanjutkan')
 }
 if(i===0)await page.screenshot({path:'/tmp/form.png'})
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await tap('Sangat baik')
 await page.locator('textarea').waitFor()
 await tap('Kembali')
 await tap(/^Baik$/)
 await page.locator('textarea').waitFor()
 await tap('Kirim Survei')
 await page.getByText('Terima kasih!').waitFor()
 assert.equal(sent.length,1);assert.equal(sent[0].answers['1'],3)
 if(version){assert.equal(sent[0].anonymous,anon);for(const k of ['name','email','phone'])assert.equal(k in sent[0].biodata,!anon)}
 await page.close()
}))
console.log('PASS 10 concurrent browser contexts with mocked transport, v0 + anonymous + identified')
}finally{await browser.close()}
