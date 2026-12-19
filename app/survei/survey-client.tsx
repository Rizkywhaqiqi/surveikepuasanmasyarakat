'use client';
import Welcome from '../welcome';
import {useState,useRef,useEffect} from 'react';import {UserRound,EyeOff,Maximize,Minimize,ArrowRight,ArrowLeft,CheckCircle} from 'lucide-react';import type {Question} from '@/lib/forms';import {validateBio,todayWib,anonymousFields,withoutIdentity,type BioField,type BioValue} from '@/lib/biodata';import BioFields,{AgeSelect} from './bio-fields';
const units=["RANAP BEDAH ANAK","RANAP PENYAKIT DALAM","NIFAS","VK","RADIOLOGI","RAWAT JALAN","FARMASI"];
const oldEdu=['SD/MI','SMP/MTs/sederajat','SMA/SMK/sederajat','D1/D3','D4/S1','S2 atau lebih'],oldJobs=['PNS','TNI/POLRI','Pegawai Swasta','Wirausaha/Swasta','Pelajar/Mahasiswa','Lainnya'],addresses=['Kepulauan Karimata','Pulau Maya','Seponti','Simpang Hilir','Sukadana','Teluk Batang','Luar Kota'];
const legacy = (key:string,label:string,items?:string[]):BioField=>({
 key,label,required:true,visible:true,type:items?'select':key==='age'?'number':'date',
 options:(items||[]).map(value=>({value,label:value}))
})
const historical=[legacy('unit','Instalasi',units),legacy('service_date','Tanggal pelayanan'),legacy('age','Usia'),legacy('gender','Jenis kelamin',['laki-laki','perempuan']),legacy('education','Pendidikan',oldEdu),legacy('occupation','Pekerjaan',oldJobs),legacy('address','Domisili',addresses)]
const order=['unit','service_type','service_date','age','gender','education','occupation','address','name','phone','email']
function Face({i}:{i:number}){
 return <svg width="112" viewBox="0 0 110 110" aria-hidden="true" fill="#202925">
 <circle cx="58" cy="58" r="47"/><circle cx="54" cy="53" r="47" stroke="#202925" strokeWidth="3" fill={['#efb6a3','#f2d68b','#c6dfdd','#b8d5b5'][i]}/>
 <path d="M22 35Q28 23 40 20" stroke="white" opacity=".65" strokeWidth="6" strokeLinecap="round" fill="none"/>
 {[36,72].map(x=><g key={x}><ellipse cx={x} cy="47" rx="5" ry="7"/><circle cx={x+1} cy="44" r="2" fill="white"/><ellipse cx={x===36?26:82} cy="61" rx="7" ry="4" fill="#c75040" opacity=".35"/></g>)}
 <path d={['M36 78Q54 54 72 78','M38 72Q54 66 70 72','M36 66Q54 86 72 66','M33 64Q54 69 75 64Q54 99 33 64Z'][i]} stroke="#202925" strokeWidth="4" strokeLinecap="round" fill={i===3?'white':'none'}/>
 </svg>
}
export default function Survey({version,questions,token,biodata}:{version:number,questions:Question[],token:string,biodata:BioField[]}){
 const old=version===0, root=useRef<HTMLDivElement>(null), heading=useRef<HTMLHeadingElement>(null)
 const [step,S]=useState(new URLSearchParams(location.search).has("start")?(version===0?0:-1):-2),[anonymous,mode]=useState(false),[large,L]=useState(()=>new URLSearchParams(location.search).has('besar'))
 const [warning,W]=useState(false)
 const [full,F]=useState(()=>!!document.fullscreenElement),[busy,B]=useState(false),[error,E]=useState(''),[done,T]=useState(false)
 const [answers,A]=useState<Record<string,string|number>>({})
 const fields=anonymousFields(old?historical:biodata,anonymous).filter(f=>f.visible).map(f=>!old&&!anonymous&&['name','email','phone'].includes(f.key)?{...f,required:true}:f).sort((a,b)=>(order.includes(a.key)?order.indexOf(a.key):99)-(order.includes(b.key)?order.indexOf(b.key):99))
 const [bio,SB]=useState<Record<string,BioValue>>(()=>{
   const id=new URLSearchParams(location.search).get('unit')
   const unit=fields.find(f=>f.key==='unit')?.options.find(o=>o.value===id)
   return {service_date:todayWib(),...(unit?{unit:unit.value}:{})}
 })
 const pages=Math.ceil(fields.length/2),current=fields.slice(step*2,step*2+2),q=questions[step-pages]
 const last=pages+questions.length-1, sending=useRef(false),timer=useRef<number|undefined>(undefined)
 const move=(n:number)=>{window.clearTimeout(timer.current);timer.current=undefined;E('');S(n)}
 useEffect(()=>{heading.current?.focus({preventScroll:true});root.current?.scrollTo(0,0);window.scrollTo(0,0)
 return ()=>window.clearTimeout(timer.current)},[step])
 useEffect(()=>{
   const sync=()=>F(!!document.fullscreenElement)
   const reset=()=>location.replace(location.href)
   const restore=(e:PageTransitionEvent)=>{if(e.persisted)reset()}
   let idle:number,warn:number
   const touch=()=>{W(false);clearTimeout(idle);clearTimeout(warn);warn=window.setTimeout(()=>W(true),540000);idle=window.setTimeout(()=>{if(!sending.current)reset();else touch()},600000)}
   document.addEventListener('fullscreenchange',sync);window.addEventListener('pageshow',restore)
   window.addEventListener('pointerdown',touch);window.addEventListener('keydown',touch);touch()
   return ()=>{clearTimeout(warn);clearTimeout(idle);document.removeEventListener('fullscreenchange',sync);window.removeEventListener('pageshow',restore);window.removeEventListener('pointerdown',touch);window.removeEventListener('keydown',touch)}
 },[])
 const pick=(value:number)=>{
  if(busy||timer.current!==undefined)return
  A({...answers,[q.code]:value})
  if(step<last)timer.current=window.setTimeout(()=>move(step+1),380)
 }
 async function next(){
   if(sending.current)return
   E('')
   if(step<pages){
    try{validateBio(current,bio)}catch(err){E((err as Error).message);return}
   }
   if(q&&q.type!=='text'&&!answers[q.code])return
   if(step<last)return move(step+1)
   sending.current=true;B(true)
   try{
    const values=validateBio(fields,anonymous?withoutIdentity(bio):bio)
    const payload=old?{token,...values,age:Number(values.age),disability:[],answers}:{token,anonymous,biodata:values,answers}
    const r=await fetch('/api/survei',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    const data=await r.json()
    if(!r.ok)throw Error(data.error||'Pengiriman gagal. Silakan coba lagi.')
    SB({});A({});T(true)
   }catch(e){E((e as Error).message+' Jawaban masih ada di layar ini.')}
   finally{sending.current=false;B(false)}
 }
 const start=()=>move(old?0:-1)
 if(step===-2)return <Welcome large={large} resize={()=>L(!large)} start={start}/>
 const title=step===-1?'Pilih metode pengisian':q?q.text:step===0?'Informasi pelayanan':'Biodata Anda'
 return <div ref={root} className={'tablet '+(large?'large ':'')+(full?'fullscreen':'')}>
 <header><div className="brand"><img width="36" src="/logo-kayong-utara.webp" alt=""/>RSUD Sultan Muhammad Jamaludin I</div>
 <button aria-label="Teks besar" aria-pressed={large} onClick={()=>L(!large)}>Aa</button>
 <button aria-label="Layar penuh" onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(full)F(false);else await root.current!.requestFullscreen()}catch{F(!full)}}}>{full?<Minimize/>:<Maximize/>}</button></header>
  {warning&&step>=0&&!done&&!busy&&<div role="alert" style={{background:'#fff2bb',padding:16,textAlign:'center'}}>Sesi akan dihapus setelah 10 menit tanpa aktivitas. Sentuh layar untuk melanjutkan.</div>}
 {done?<section><CheckCircle size={88}/><h1>Terima kasih!</h1><p>Jawaban Anda telah tersimpan.</p><button className="go" onClick={()=>location.replace(location.href)}>Mulai Survei Baru</button></section>:
 <section>
 {step>=0&&<><b>{q?'Pertanyaan '+(step-pages+1)+' dari '+questions.length+' · '+q.group:'Informasi · '+(step+1)+' dari '+pages}</b>
 <progress aria-label="Progres pengisian" value={step+Number(!!q&&!!answers[q.code])} max={last+1}/></>}
 <h1 ref={heading} tabIndex={-1}>{title}</h1>
 {step===-1?
 <div className="identity">{[true,false].map(a=><button key={String(a)} onClick={()=>{mode(a);if(a)SB(withoutIdentity);move(0)}}>{a?<EyeOff/>:<UserRound/>}<strong>{a?'Anonim':'Non-Anonim'}</strong><small>{a?'Tanpa nama, email, dan nomor telepon. Biodata lainnya tetap diisi.':'Mengisi biodata lengkap.'}</small></button>)}</div>:
 <form autoComplete="off" onSubmit={e=>{e.preventDefault();void next()}}>
 <fieldset key={step} disabled={busy} className="slide">
 {!q?<BioFields fields={current} values={bio} showOptional onChange={(k,v)=>SB(p=>({...p,[k]:v,...(k==='unit'?{service_type:''}:{})}))}/>:
 q.type==='text'?<label>Opsional · Hindari menyebutkan data pribadi<textarea maxLength={2000} rows={4} value={answers[q.code]||''} onChange={e=>A({...answers,[q.code]:e.target.value})}/></label>:
 <div className={q.type==='rating4'?'faces':'numbers'}>
 {(q.type==='rating4'?['Tidak baik','Kurang baik','Baik','Sangat baik']:Array.from({length:10},(_,i)=>String(i+1))).map((label,i)=>
 <button key={i} type="button" aria-pressed={answers[q.code]===i+1} onClick={()=>pick(i+1)}>{q.type==='rating4'&&<Face i={i}/>}{label}</button>)}</div>}
 </fieldset>
 {error&&<p role="alert">{error}</p>}
 <footer><button type="button" disabled={busy} onClick={()=>move(old&&step===0?-2:step-1)}><ArrowLeft/> Kembali</button>
 <button className="go" disabled={busy||!!(q&&q.type!=='text'&&!answers[q.code])}>{busy?'Mengirim…':step===last?'Kirim Survei':'Lanjutkan'} <ArrowRight/></button></footer>
 </form>}</section>}</div>
}
