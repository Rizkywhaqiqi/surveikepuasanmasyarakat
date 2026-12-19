import React,{useEffect,useState,useRef} from 'react';
import {ClipboardCheck,CalendarDays,CalendarRange,MessageSquare,RefreshCw} from 'lucide-react';
import {expireSession,readReport,saveReport} from './navigation.js';
import './monitor.css';
const fmt=n=>n.toLocaleString('id-ID');
const date=(s,opts)=>new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Pontianak',...opts}).format(new Date(s));
const stamp=s=>date(s,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' WIB';
function Feed({items,feedback=false,version}){
 return <article className="skm-panel"><div className="skm-panel-head"><h2>{feedback?'Masukan terbaru':'Pelayanan terbaru'}</h2><a href={(feedback?'/admin/feedback':'/admin/respondents')+'?period=all&version='+version}>Lihat semua · SKM v.{version}</a></div>
 {!items.length&&<p>{feedback?'Belum ada masukan dengan tanggal pelayanan.':'Belum ada respons dengan tanggal pelayanan.'}</p>}
 {items.map(r=><div className="activity-entry" key={r.version+'-'+r.id}>
 <strong>{r.unit||'Unit tidak diisi'}{r.service_type&&r.unit!==r.service_type?' / '+r.service_type:''}</strong>
 <small><a href={(feedback?'/admin/feedback':'/admin/respondents')+'?period=all&version='+r.version}>SKM v.{r.version}</a> · {'Pelayanan '+date(r.service_date,{day:'numeric',month:'short',year:'numeric'})}</small>
 {feedback&&<p>{r.comment}</p>}
 </div>)}
 </article>
}
export default function Dashboard({role}){
 const cacheKey='activity-service';
 const [data,setData]=useState(()=>readReport(cacheKey)),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useRef(null);
 useEffect(()=>{
  const controller=new AbortController();let pending=false;
  async function load(){
   if(document.hidden||pending)return;
   pending=true;setBusy(true);
   try{
    const response=await fetch('/api/admin/dashboard?basis=service',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
    if(response.status===401||response.status===403){expireSession();return}
    if(!response.ok)throw Error();
    const value=await response.json();
    if(!controller.signal.aborted){saveReport(cacheKey,value);setData(value);setError('')}
   }catch{if(!controller.signal.aborted)setError('Pembaruan gagal. '+(data?'Periksa waktu pembaruan terakhir.':'Silakan coba lagi.'))}
   finally{pending=false;if(!controller.signal.aborted)setBusy(false)}
  }
  const tick=setInterval(load,60000);refresh.current=load;void load();
  document.addEventListener('visibilitychange',load);
  return ()=>{clearInterval(tick);controller.abort();document.removeEventListener('visibilitychange',load)}
 },[]);
 const [span,range]=useState(7)
 const series=span===12?(data?.monthly||[]):(data?.daily||data?.weekly||[]).slice(-span)
 const max=Math.max(1,...series.map(x=>x.total||0));
 return <><header className="skm-top"><span>{role==='viewer'?'Monitoring':'Administrator'} / Dashboard</span>{data&&<span className="skm-pill">SKM v.{data.activeVersion} aktif</span>}</header>
 <section className="skm-main monitor" aria-busy={!data&&!error}><div className="skm-heading"><div><h1>Dashboard monitoring</h1><p>Semua versi · Berdasarkan tanggal pelayanan (WIB)</p></div>
 <div className="activity-controls">
 <button className="secondary" disabled={busy} onClick={()=>refresh.current?.()}><RefreshCw size={15}/> {busy?'Memperbarui…':'Perbarui'}</button></div></div>
 {error&&<div role="alert">{error}</div>}
 {!data&&!error&&<span className="activity-pending" role="status" aria-label="Memuat aktivitas survei"/>}
 {data&&<><div className="skm-cards skm-kpis">{[
 ['Respons hari ini',data.todayCount,ClipboardCheck,data.today],['Minggu ini',data.weekCount,CalendarDays,data.weekStart],['Bulan ini',data.monthCount,CalendarRange,data.monthStart],['Tahun ini',data.yearCount??data.monthCount,CalendarRange,data.today.slice(0,4)+'-01-01']
 ].map(([title,n,Icon,day],i)=><article key={title} className={'skm-card '+(!i?'skm-featured':'')}><div className="skm-card-top">{title}<span className="skm-card-icon"><Icon size={17}/></span></div><strong>{fmt(n)}</strong><small>{i===0&&data.priorDay!=null?'Kemarin '+fmt(data.priorDay)+' · ':''}{i>=1?'Sejak ':''}{date(day,{day:'numeric',month:'long',year:'numeric'})}</small></article>)}</div>
 <article className="skm-panel"><div className="skm-panel-head"><h2>Tren respons</h2><select aria-label="Rentang tren" value={span} onChange={e=>range(+e.target.value)}>{[7,30,12].map(n=><option value={n} key={n}>{n}{n===12?' bulan':' hari'}</option>)}</select><p>Diperbarui {stamp(data.asOf)}</p></div>
 <div className="activity-week" style={{gridTemplateColumns:"repeat("+series.length+",minmax(40px,1fr))",overflowX:"auto"}}>{series.map(({day,total},i)=><div key={day} className={day===data.today?'current':''}><b>{total===null?'—':fmt(total)}</b><i style={{height:total?Math.max(3,88*total/max):2}}/><span>{date(day,span===12?{month:'short'}:{day:'numeric',month:'short'})}</span></div>)}</div>
 {data.unknownService>0&&<p>{fmt(data.unknownService)} respons tanpa tanggal pelayanan tidak masuk hitungan per periode.</p>}</article>
 {data.scheduled&&<p>Aktivasi SKM v.{data.scheduled.version} · {stamp(data.scheduled.at)}</p>}
 <div className="skm-middle"><article className="skm-panel"><h2>Partisipasi bulan ini</h2>
 <p>{data.participation?.length||0} instalasi menerima survei</p>
 {(data.participation||[]).map(u=><div className="skm-list-row" key={u.unit}>{u.unit}<b>{u.total}</b></div>)}
 <a href="/admin/analytics?tab=units&period=month">Seluruh instalasi versi aktif · tanggal pelayanan</a></article>
 <article className="skm-panel"><h2>Masukan · seluruh periode</h2>
 {Object.entries({new:'Belum ditinjau',progress:'Dalam proses',done:'Selesai'}).map(([s,t])=><div className="skm-list-row" key={s}>{t}<b>{data.statusCounts?.[s]||0}</b></div>)}</article></div>
 <div className="skm-middle"><Feed items={data.latest} version={data.activeVersion}/><Feed items={data.feedback} version={data.activeVersion} feedback/></div>

 </>}</section></>
}
