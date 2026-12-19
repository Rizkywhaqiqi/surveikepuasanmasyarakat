'use client'
import {useEffect,useState} from 'react'
import {ArrowRight,Maximize,Minimize} from 'lucide-react'

export default function Welcome({start,large,resize}:{start?:()=>void,large:boolean,resize:()=>void}){
 const [full,setFull]=useState(false)
 const [available,allow]=useState(false)
 useEffect(()=>{
   const sync=()=>setFull(Boolean(document.fullscreenElement))
   sync()
   allow(document.fullscreenEnabled)
   document.addEventListener('fullscreenchange',sync)
   return ()=>document.removeEventListener('fullscreenchange',sync)
 },[])
 const action=<>Mulai Survei <ArrowRight strokeWidth={2.5}/></>
 return <main className={'rs-intro'+(large?' rs-big':'')}>
   <header>
     <img src="/logo-kayong-utara.webp" width="64" height="76" alt=""/>
     <div><strong>RSUD Sultan Muhammad Jamaludin I</strong><span>Pemerintah Kabupaten Kayong Utara</span></div>
     <button type="button" aria-label="Teks besar" aria-pressed={large} onClick={resize}>Aa</button>
     {available&&<button type="button" aria-label={full?'Keluar layar penuh':'Layar penuh'} aria-pressed={full} onClick={async()=>{
       try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{allow(false)}
     }}>{full?<Minimize/>:<Maximize/>}</button>}
   </header>
   <div className="rs-hero">
     <section>
       <div className="rs-year">SKM {new Intl.DateTimeFormat('id-ID',{year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date())}</div>
       <h1>Survei Kepuasan <span>Masyarakat<svg viewBox="0 0 310 22" aria-hidden="true"><path fill="#eba900" d="M4 16Q146 -12 302 12Q317 16 297 19L266 20L284 16Q158 1 8 22Q-3 22 4 16Z"/></svg></span></h1>
       <p>Suara Anda membantu kami meningkatkan kualitas pelayanan.</p>
       {start?<button className="rs-start" onClick={start}>{action}</button>:<a className="rs-start" href="/survei?start=1">{action}</a>}
     </section>
     <div className="rs-art" aria-hidden="true"/>
   </div>
   <div className="rs-trim" aria-hidden="true"/>
 </main>
}
