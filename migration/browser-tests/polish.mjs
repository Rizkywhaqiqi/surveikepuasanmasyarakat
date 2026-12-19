import {chromium} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const fixture=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'));
const url='http://127.0.0.1:4207';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
await mkdir('preview/polish',{recursive:true});
const day='2026-12-19';
const errors=[];
const state={active:0,versions:[{version:1,total:10,editable:true}],drafts:[],logs:[],draft:0,questions:fixture.questions,biodata:fixture.biodata};
const data={version:0,versions:[0,1],questions:fixture.questions,fields:fixture.biodata,total:1254,valid:1200,comments:1,index:88.2,elements:[{name:'Persyaratan pelayanan',mean:3.2,converted:80}],units:[{unit:'FARMASI',total:1254,valid:1200,index:88.2,elements:[3.2]}],unitOptions:['FARMASI'],trend:[{label:'2026-12',total:1254}],demography:[{kind:'age',label:'21–30',total:1254}],records:[],matched:1254,snapshot:'1',statusCounts:{new:1,progress:0,done:0}};
const paths=[['/admin','Dashboard monitoring'],['/admin/respondents','Data responden'],['/admin/feedback','Kritik dan saran'],['/admin/analytics','Analitik & IKM'],['/admin/analytics?tab=units','Instalasi & Layanan'],['/admin/analytics?tab=demography','Kelompok usia'],['/admin/analytics?tab=questions','Analisis per pertanyaan'],['/admin/analytics?tab=compare','Perbandingan'],['/admin/analytics?tab=elements','Analisis unsur pelayanan'],['/admin/history','Laporan & Ekspor'],['/admin/qr','Link & QR Survei'],['/admin/forms','Manajemen kuesioner'],['/admin/units','Unit Pelayanan'],['/admin/monitoring','Akun monitoring'],['/admin/backup','Backup Database']];
try{
for(const [width,height] of [[390,844],[768,1024],[1024,768],[1440,900]]){
 for(const dark of [false,true]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  let role='admin';page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(d=>localStorage.setItem('skmTheme',d?'dark':'light'),dark);
  await page.route('**/api/session',r=>r.fulfill({json:{role,id:'1'}}));
  await page.route('**/api/admin/dashboard?*',r=>r.fulfill({json:{activeVersion:0,asOf:day+'T00:00:00Z',today:day,weekStart:'2026-12-14',monthStart:'2026-12-01',todayCount:12,weekCount:74,monthCount:321,yearCount:1254,priorDay:8,weekly:[{day,total:12}],participation:[{unit:'FARMASI',total:12}],latest:[],feedback:[],statusCounts:data.statusCounts}}));
  await page.route('**/api/admin/report?*',r=>r.fulfill({json:data}));
  await page.route('**/api/admin/forms*',r=>r.fulfill({json:state}));
  await page.route('**/api/admin/monitoring',r=>r.fulfill({json:{accounts:[{id:'1',username:'monitoring',enabled:true}]}}));
  await page.route('**/api/survei/config',r=>r.fulfill({json:{...fixture,version:0,token:'mock'}}));
  const capture=async(name)=>{
   await page.waitForTimeout(90);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow '+width+' dark='+dark);
   if(await page.locator('.skm-admin').count()){
    const errors=await page.evaluate(()=>{
      const rgb=v=>v.match(/[\d.]+/g)?.slice(0,3).map(Number);
      const luminance=v=>rgb(v).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
      const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
      return [...document.querySelectorAll('.skm-top,.skm-panel,.skm-card,.skm-content input:not([type=hidden],[type=checkbox],[type=radio]),.skm-content select,.skm-content textarea')].filter(e=>e.getClientRects().length).flatMap(e=>{
        const s=getComputedStyle(e);return ratio(s.color,s.backgroundColor)<4.5?[e.className+' '+s.color+' '+s.backgroundColor]:[];
      });
    });
    assert.deepEqual(errors,[],name+' contrast '+width+' dark='+dark);
   }
   await page.screenshot({path:'preview/polish/'+width+'-'+(dark?'dark':'light')+'-'+name+'.png'});
  };
  for(const [path] of paths){
    await page.goto(url+path);
    await page.locator(path.includes('/analytics')||['/admin/respondents','/admin/feedback','/admin/history'].includes(path)?'.skm-filter-panel':'.skm-main .skm-panel').first().waitFor({timeout:12000});
    await capture(path.split('/').pop().replace('?tab=','-')||'dashboard');
  }
  role='viewer';await page.goto(url+'/admin');await page.getByText('Respons hari ini').waitFor();
  assert.equal(await page.locator('nav a[href="/admin/forms"]').count(),0);
  await capture('viewer');
  await page.goto(url+'/admin/login');await page.getByRole('heading',{name:'Masuk ke SKM'}).waitFor();await capture('login');
  await page.goto(url+'/');await page.getByRole('button',{name:'Mulai Survei'}).waitFor();await capture('welcome');
  await page.getByRole('button',{name:'Mulai Survei'}).click();await page.locator('.tablet .fields').waitFor();await capture('survey');
  await page.close();
 }
}
assert.deepEqual(errors,[]);
console.log('PASS all admin sections, viewer dashboard, login, welcome, survey across 4 viewports and 2 themes');
}finally{await browser.close()}
