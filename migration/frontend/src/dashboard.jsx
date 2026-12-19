import React,{useEffect,useState,useRef} from 'react';
import {ClipboardCheck,CalendarDays,CalendarRange,MessageSquare,RefreshCw} from 'lucide-react';
import {expireSession,readReport,saveReport} from './navigation.js';
import './monitor.css';
const fmt=n=>n.toLocaleString('id-ID');
const date=(s,opts)=>new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Pontianak',...opts}).format(new Date(s));
const stamp=s=>date(s,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' WIB';
function Feed({items,feedback=false}){
 return <article className="skm-panel"><div className="skm-panel-head"><h2>{feedback?'Masukan terbaru':'Pengisian terbaru'}</h2></div>
 {!items.length&&<p>{feedback?'Belum ada masukan dengan waktu kirim tercatat.':'Belum ada pengisian dengan waktu kirim tercatat.'}</p>}
 {items.map(r=><div className="activity-entry" key={r.version+'-'+r.id}>
 <strong>{r.unit||'Unit tidak diisi'}{r.service_type&&r.unit!==r.service_type?' / '+r.service_type:''}</strong>
 <small>SKM v.{r.version} · {stamp(r.submitted_at)}</small>
 {feedback&&<p>{r.comment}</p>}
 </div>)}
 </article>
}
export default function Dashboard({role}){
 const [data,setData]=useState(()=>readReport('activity')),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useRef(null);
 useEffect(()=>{
  const controller=new AbortController();let pending=false;
  async function load(){
   if(document.hidden||pending)return;
   pending=true;setBusy(true);
   try{
    const response=await fetch('/api/admin/dashboard',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
    if(response.status===401||response.status===403){expireSession();return}
    if(!response.ok)throw Error();
    const value=await response.json();
    if(!controller.signal.aborted){saveReport('activity',value);setData(value);setError('')}
   }catch{if(!controller.signal.aborted)setError('Pembaruan gagal. '+(data?'Periksa waktu pembaruan terakhir.':'Silakan coba lagi.'))}
   finally{pending=false;if(!controller.signal.aborted)setBusy(false)}
  }
  refresh.current=load;void load();const timer=setInterval(load,60000);
  document.addEventListener('visibilitychange',load);
  return ()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',load)}
 },[]);
 const max=Math.max(1,...(data?.weekly||[]).map(x=>x.total||0));
 return <><header className="skm-top"><span>{role==='viewer'?'Monitoring':'Administrator'} / Dashboard</span>{data&&<span className="skm-pill">SKM v.{data.activeVersion} aktif</span>}</header>
 <section className="skm-main monitor"><div className="skm-heading"><div><h1>Aktivitas survei</h1><p>Semua versi · Berdasarkan waktu kirim (WIB)</p></div>
 <button className="secondary" disabled={busy} onClick={()=>refresh.current?.()}><RefreshCw size={15}/> {busy?'Memperbarui…':'Perbarui'}</button></div>
 {error&&<div role="alert">{error}</div>}
 {data&&<><div className="skm-cards skm-kpis">{[
 ['Pengisian hari ini',data.todayCount,ClipboardCheck,data.today],['Minggu ini',data.weekCount,CalendarDays,data.weekStart],['Bulan ini',data.monthCount,CalendarRange,data.monthStart],['Masukan hari ini',data.todayFeedback,MessageSquare,data.today]
 ].map(([title,n,Icon,day],i)=><article key={title} className={'skm-card '+(!i?'skm-featured':'')}><div className="skm-card-top">{title}<span className="skm-card-icon"><Icon size={17}/></span></div><strong>{fmt(n)}</strong><small>{i===1||i===2?'Sejak ':''}{date(day,{day:'numeric',month:'long',year:'numeric'})}</small></article>)}</div>
 <article className="skm-panel"><div className="skm-panel-head"><h2>Pengisian minggu ini</h2><p>Diperbarui {stamp(data.asOf)}</p></div>
 <div className="activity-week">{data.weekly.map(({day,total},i)=><div key={day} className={day===data.today?'current':''}><b>{total===null?'—':fmt(total)}</b><i style={{height:total?Math.max(3,88*total/max):2}}/><span>{['Sen','Sel','Rab','Kam','Jum','Sab','Min'][i]}</span></div>)}</div>
 {data.unknownTime>0&&<p>{fmt(data.unknownTime)} pengisian lama tanpa waktu kirim tidak masuk hitungan aktivitas. <a href="/admin/history?version=0&period=all">Lihat riwayat berdasarkan tanggal pelayanan</a></p>}</article>
 <div className="skm-middle"><Feed items={data.latest}/><Feed items={data.feedback} feedback/></div>
 <div className="skm-panel-head"><a href={'/admin/respondents?period=all&version='+data.activeVersion}>Data responden v.{data.activeVersion}</a><a href={'/admin/feedback?period=all&version='+data.activeVersion}>Kritik dan saran v.{data.activeVersion}</a></div>
 </>}</section></>
}
