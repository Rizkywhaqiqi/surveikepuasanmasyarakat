import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=JSON.parse(await readFile(new URL('../backend/fixtures/legacy-config.json',import.meta.url),'utf8'))
await mkdir('preview',{recursive:true})
const browser=await chromium.launch({args:['--no-sandbox']})
try {
 for (const [width,height] of [[320,568],[390,844],[430,932],[844,390],[768,1024],[1024,768],[1280,800],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true})
  page.setDefaultTimeout(7000)
  page.on('pageerror',e=>console.error(e.message))
  await page.route('**/api/survei/config',r=>r.fulfill({json:{...legacy,version:0,token:'mock'}}))
  await page.goto('http://127.0.0.1:4207/')
  const start=page.getByRole('button',{name:'Mulai Survei'})
  await start.waitFor()
  await page.waitForLoadState('networkidle')
  await page.screenshot({path:'preview/'+width+'.png',fullPage:true})
  const bounds=await start.boundingBox()
  console.log(width,height,bounds)
  assert(bounds.y+bounds.height<=height+1)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.getByRole('button',{name:'Teks besar'}).tap()
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await start.tap()
  await page.locator('.tablet.large .fields').waitFor()
  await page.getByRole('button',{name:'Kembali'}).tap()
  await start.waitFor()
  await page.close()
 }
}finally{await browser.close()}
