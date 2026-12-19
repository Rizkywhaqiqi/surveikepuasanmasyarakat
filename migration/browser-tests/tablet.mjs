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
for(const role of ['viewer','admin']){
 const page=await browser.newPage({viewport:{width:1280,height:900}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.setDefaultTimeout(12000)
 await page.route('**/api/session',r=>r.fulfill({json:{role,id:'1'}}))
 await page.route('**/api/admin/dashboard?basis=service',r=>r.fulfill({json:{basis:'service',asOf:'2026-12-19T12:00:00Z',activeVersion:1,weekStart:'2026-12-14',monthStart:'2026-12-01',today:'2026-12-19',todayCount:1,weekCount:2,monthCount:3,yearCount:4,latest:[],feedback:[],weekly:[]}}))
 await page.route('**/api/survei/config',r=>r.fulfill({json:{biodata:modern}}))
 await page.route('**/api/admin/monitoring',r=>r.fulfill({json:{accounts:[{id:'1',username:'monitor_1',enabled:true}]}}))
 await page.goto(url+'/admin')
 await page.getByText('Respons hari ini',{exact:true}).waitFor()
 assert.equal(await page.getByText(/Dasar tanggal|Waktu kirim/i).count(),0)
 assert.equal(await page.locator('.monitor select').count(),1)
 await page.getByLabel('Rentang tren').selectOption('30')
 await page.getByRole('button',{name:'Ubah kata sandi'}).click()
 await page.getByRole('button',{name:'Batal'}).click()
 await page.goto(url+'/admin/qr')
 await page.locator('select').selectOption('INSTALASI RAWAT JALAN')
 assert.match(await page.getByText('Buka survei',{exact:true}).getAttribute('href'),/unit=INSTALASI/)
 for(const button of ['Unduh PNG','Poster PDF']){
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByText(button,{exact:true}).click()])
  assert.equal(await download.failure(),null)
 }
 await page.goto(url+'/admin/monitoring')
 await page.getByText(role==='admin'?'monitor_1':'Akses administrator diperlukan.',{exact:true}).waitFor()
 assert.deepEqual(errors,[])
 await page.close()
}
console.log('PASS synthetic dashboard, QR downloads, accounts and Monitoring route isolation')
}finally{await browser.close()}
