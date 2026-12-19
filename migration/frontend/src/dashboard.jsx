import React,{useEffect,useState,useRef} from 'react';
import {ClipboardCheck,CalendarDays,CalendarRange,MessageSquare,RefreshCw} from 'lucide-react';
import {expireSession,readReport,saveReport} from './navigation.js';
import './monitor.css';
const fmt=n=>n.toLocaleString('id-ID');
const date=(s,opts)=>new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Pontianak',...opts}).format(new Date(s));
const stamp=s=>date(s,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' WIB';
function Feed({items,basis,feedback=false,version}){
 return <article className="skm-panel"><div className="skm-panel-head"><h2>{feedback?'Masukan terbaru':basis==='service'?'Pelayanan terbaru':'Pengisian terbaru'}</h2><a href={(feedback?'/admin/feedback':'/admin/respondents')+'?period=all&version='+version}>Lihat semua · SKM v.{version}</a></div>
 {!items.length&&<p>{basis==='submitted'?(feedback?'Belum ada masukan dengan waktu kirim tercatat.':'Belum ada pengisian dengan waktu kirim tercatat.'):(feedback?'Belum ada masukan untuk tanggal pelayanan tercatat.':'Belum ada respons dengan tanggal pelayanan tercatat.')}</p>}
 {items.map(r=><div className="activity-entry" key={r.version+'-'+r.id}>
 <strong>{r.unit||'Unit tidak diisi'}{r.service_type&&r.unit!==r.service_type?' / '+r.service_type:''}</strong>
 <small><a href={(feedback?'/admin/feedback':'/admin/respondents')+'?period=all&version='+r.version}>SKM v.{r.version}</a> · {basis==='service'?'Pelayanan '+date(r.service_date,{day:'numeric',month:'short',year:'numeric'}):stamp(r.submitted_at)}</small>
 {feedback&&<p>{r.comment}</p>}
 </div>)}
 </article>
}
export default function Dashboard({role}){
 const [basis,setBasis]=useState('submitted');
 const [data,setData]=useState(()=>readReport('activity-submitted')),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useRef(null);
 useEffect(()=>{
  const controller=new AbortController();let pending=false;
  const cacheKey='activity-'+basis;setData(readReport(cacheKey));setError('');
  async function load(){
   if(document.hidden||pending)return;
   pending=true;setBusy(true);
   try{
    const response=await fetch('/api/admin/dashboard?basis='+basis,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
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
 },[basis]);
 const service=basis==='service';
 const current=data?.basis===basis?data:null;
 const [span,range]=useState(7)
 const series=span===12?(data?.monthly||[]):(data?.daily||data?.weekly||[]).slice(-span)
 const max=Math.max(1,...series.map(x=>x.total||0));
 return <><header className="skm-top"><span>{role==='viewer'?'Monitoring':'Administrator'} / Dashboard</span>{data&&<span className="skm-pill">SKM v.{data.activeVersion} aktif</span>}</header>
 <section className="skm-main monitor" aria-busy={!current&&!error}><div className="skm-heading"><div><h1>Dashboard monitoring</h1><p>Semua versi · Berdasarkan {service?'tanggal pelayanan':'waktu kirim'} (WIB)</p></div>
 <div className="activity-controls"><label>Dasar tanggal<select value={basis} onChange={e=>{setData(null);setBasis(e.target.value)}}><option value="service">Tanggal pelayanan</option><option value="submitted">Waktu kirim</option></select></label>
 <button className="secondary" disabled={busy} onClick={()=>refresh.current?.()}><RefreshCw size={15}/> {busy?'Memperbarui…':'Perbarui'}</button></div></div>
 {error&&<div role="alert">{error}</div>}
 {!current&&!error&&<span className="activity-pending" role="status" aria-label="Memuat aktivitas survei"/>}
 {current&&<><div className="skm-cards skm-kpis">{[
 [service?'Respons hari ini':'Pengisian hari ini',data.todayCount,ClipboardCheck,data.today],['Minggu ini',data.weekCount,CalendarDays,data.weekStart],['Bulan ini',data.monthCount,CalendarRange,data.monthStart],['Tahun ini',data.yearCount??data.monthCount,CalendarRange,data.today.slice(0,4)+'-01-01']
 ].map(([title,n,Icon,day],i)=><article key={title} className={'skm-card '+(!i?'skm-featured':'')}><div className="skm-card-top">{title}<span className="skm-card-icon"><Icon size={17}/></span></div><strong>{fmt(n)}</strong><small>{i===0&&data.priorDay!=null?'Kemarin '+fmt(data.priorDay)+' · ':''}{i>=1?'Sejak ':''}{date(day,{day:'numeric',month:'long',year:'numeric'})}</small></article>)}</div>
 <article className="skm-panel"><div className="skm-panel-head"><h2>{service?'Respons':'Pengisian'} · Tren</h2><select aria-label="Rentang tren" value={span} onChange={e=>range(+e.target.value)}>{[7,30,12].map(n=><option value={n} key={n}>{n}{n===12?' bulan':' hari'}</option>)}</select><p>Diperbarui {stamp(data.asOf)}</p></div>
 <div className="activity-week" style={{gridTemplateColumns:"repeat("+series.length+",minmax(40px,1fr))",overflowX:"auto"}}>{series.map(({day,total},i)=><div key={day} className={day===data.today?'current':''}><b>{total===null?'—':fmt(total)}</b><i style={{height:total?Math.max(3,88*total/max):2}}/><span>{date(day,span===12?{month:'short'}:{day:'numeric',month:'short'})}</span></div>)}</div>
 <p>{service?'Angka mengikuti tanggal pelayanan yang dipilih responden.':'Angka mengikuti waktu survei dikirim ke sistem.'} {service&&data.unknownTime>0?'Data lama tetap dihitung berdasarkan tanggal pelayanan. Gunakan Waktu kirim untuk melihat aktivitas pengiriman sebenarnya.':''}{!service&&data.unknownTime>0?fmt(data.unknownTime)+' respons tanpa waktu kirim tidak masuk hitungan. Pilih Tanggal pelayanan untuk menyertakannya.':''}{service&&data.unknownService>0?' '+fmt(data.unknownService)+' respons tanpa tanggal pelayanan tidak masuk hitungan.':''}</p></article>
 {data.scheduled&&<p>Aktivasi SKM v.{data.scheduled.version} · {stamp(data.scheduled.at)}</p>}
 <div className="skm-middle"><article className="skm-panel"><h2>Partisipasi bulan ini</h2>
 <p>{data.participation?.length||0} instalasi menerima survei</p>
 {(data.participation||[]).map(u=><div className="skm-list-row" key={u.unit}>{u.unit}<b>{u.total}</b></div>)}
 <a href="/admin/analytics?tab=units&period=month">Seluruh instalasi versi aktif · tanggal pelayanan</a></article>
 <article className="skm-panel"><h2>Masukan · seluruh periode</h2>
 {Object.entries({new:'Belum ditinjau',progress:'Dalam proses',done:'Selesai'}).map(([s,t])=><div className="skm-list-row" key={s}>{t}<b>{data.statusCounts?.[s]||0}</b></div>)}</article></div>
 <div className="skm-middle"><Feed items={data.latest} basis={basis} version={data.activeVersion}/><Feed items={data.feedback} basis={basis} version={data.activeVersion} feedback/></div>

 </>}</section></>
}
