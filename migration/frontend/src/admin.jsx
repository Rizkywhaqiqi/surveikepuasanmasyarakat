import React,{useEffect,useState} from 'react';
import Sidebar from './sidebar.jsx';
import ExportMenu from './export-menu.tsx';
import '../../../app/admin/history/history.css';
import ReportCharts from './charts.jsx';
import '../../../app/admin/dashboard.css';
const titles={'/admin':'Dashboard','/admin/analytics':'Analitik SKM','/admin/respondents':'Data responden','/admin/feedback':'Kritik dan saran','/admin/history':'Riwayat SKM'};
const path=window.location.pathname.replace(/\/+$/,'');
const tabs=[['overview','Ringkasan'],['elements','Analisis unsur'],['demography','Demografi'],['respondents','Responden'],['feedback','Kritik & saran']];
const periods=[['all','Semua periode'],['year','Tahunan'],['month','Bulanan'],['q1','Triwulan I'],['q2','Triwulan II'],['q3','Triwulan III'],['q4','Triwulan IV'],['s1','Semester I'],['s2','Semester II'],['custom','Rentang tanggal']];
const fmt=n=>new Intl.NumberFormat('id-ID').format(n);
const dec=n=>typeof n==='number'?n.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const local=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Pontianak',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const qs=new URLSearchParams(window.location.search);
const historyTab=qs.get('tab');
const tab=path==='/admin/history'?(historyTab==='analytics'?'elements':tabs.some(([key])=>key===historyTab)?historyTab:'overview'):path==='/admin/analytics'?'analytics':path==='/admin/respondents'?'respondents':path==='/admin/feedback'?'feedback':'overview';
const rawPage=Number(qs.get('page')||1);
const page=Number.isSafeInteger(rawPage)&&rawPage>=1&&rawPage<=100000?rawPage:1;
const periodsAlias={tahunan:'year',bulanan:'month',triwulan1:'q1',triwulan2:'q2',triwulan3:'q3',triwulan4:'q4',semester1:'s1',semester2:'s2'};
const requestedPeriod=periodsAlias[qs.get('period')]||qs.get('period');
const period=periods.some(([key])=>key===requestedPeriod)?requestedPeriod:(Number(local.slice(5,7))<=6?'s1':'s2');
function previousRange(){
 const y=Number(qs.get('year')||local.slice(0,4)),m=Number(qs.get('month')||local.slice(5,7));
 const f=(y,m,d=1)=>new Date(Date.UTC(y,m-1,d));let a,b,prev;
 if(period==='all')return null;
 if(period==='custom'){a=new Date(qs.get('start')+'T00:00:00Z');b=new Date(qs.get('end')+'T00:00:00Z');b=new Date(b.getTime()+86400000);if(!Number.isFinite(a.getTime())||!Number.isFinite(b.getTime())||a>=b)return null;prev=new Date(a.getTime()-(b-a))}
 else{const length=period==='year'?12:period==='month'?1:period.startsWith('q')?3:6;const start=period==='year'?1:period==='month'?m:period.startsWith('q')?(Number(period[1])-1)*3+1:period==='s1'?1:7;a=f(y,start);prev=f(y,start-length)}
 return {start:prev.toISOString().slice(0,10),end:new Date(a.getTime()-86400000).toISOString().slice(0,10)};
}
const href=changes=>{const p=new URLSearchParams(qs);for(const [k,v] of Object.entries(changes)){if(v===null)p.delete(k);else p.set(k,String(v))}return path+'?'+p.toString()};
function Bars({title,rows}){const max=Math.max(1,...rows.map(r=>r.total));return <article className="skm-panel"><h2>{title}</h2>{rows.length? <div className="skm-metrics">{rows.map(r=><div className="skm-metric" key={r.label}><div><span>{r.label}</span><b>{fmt(r.total)}</b></div><div className="skm-mini-track"><i style={{width:r.total/max*100+'%'}}/></div></div>)}</div>:<p>Belum ada data.</p>}</article>}
export default function Admin(){
 const [role,setRole]=useState(null),[data,setData]=useState(null),[error,setError]=useState(''),[previous,setPrevious]=useState(null);
 useEffect(()=>{const abort=new AbortController();const opts={signal:abort.signal,cache:'no-store',credentials:'same-origin'};async function load(){
  try{const session=await fetch('/api/session',opts);if(session.status===401){window.location.replace('/admin/login');return}if(!session.ok)throw Error('Sesi pilot belum tersedia.');const identity=await session.json();if(!['admin','viewer'].includes(identity.role))throw Error('Akun tidak diizinkan.');setRole(identity.role);
   if(!Object.hasOwn(titles,path)){setError(identity.role==='viewer'?'Akses administrator diperlukan.':'Fitur pengelolaan belum tersedia pada pilot.');return}
   const p=new URLSearchParams(qs);p.set('tab',tab);p.set('period',period);p.set('page',String(page));const response=await fetch('/api/admin/report?'+p,opts);if(response.status===401){window.location.replace('/admin/login');return}if(!response.ok){const item=await response.json().catch(()=>null);throw Error(item?.error||'Data belum dapat dimuat.')}const result=await response.json();setData(result);
   if(qs.get('compare')==='1'&&tab==='overview'){const range=previousRange();if(range){const prev=new URLSearchParams({...Object.fromEntries(p),...range,period:'custom',version:String(result.version),tab:'analytics'});prev.delete('snapshot');prev.delete('page');const rr=await fetch('/api/admin/report?'+prev,opts);if(rr.ok)setPrevious(await rr.json())}}
  }catch(e){if(e.name!=='AbortError')setError(e.message||'Koneksi terputus.')}
 }load();return ()=>abort.abort()},[]);
 if(!role)return error?<main className="survey-wrap"><section className="panel" role="alert">{error}<p><a href="/admin/login">Kembali ke login</a></p></section></main>:<main className="survey-wrap" aria-busy="true" aria-label="Memuat halaman"/>;
 const title=titles[path]||'Pengelolaan SKM';
 const label=(kind,value)=>data?.fields?.find(f=>f.key===kind)?.options?.find(o=>String(o.value)===String(value))?.label||value||'—';
 const pages=Math.max(1,Math.ceil((data?.matched||0)/15));
 const snapshot=data?.snapshot;
 return <main className="skm-admin"><Sidebar role={role}/><div className="skm-content"><header className="skm-top"><span className="skm-breadcrumb">{role==='viewer'?'Monitoring':'Administrator'} / {title}</span><span className="skm-pill">Pilot migrasi</span></header><section className="skm-main"><div className="skm-heading"><div><h1>{title}</h1><p>Survei Kepuasan Masyarakat · RSUD Sultan Muhammad Jamaludin I</p></div></div>
 {error&&<article className="skm-panel" role="alert"><p>{error}</p><a href="/admin">Kembali ke dashboard</a></article>}
 {!error&&!data&&<article className="skm-panel" role="status">Memuat data…</article>}
 {data&&<>
 {path!=='/admin/history'&&<p><a className="secondary" href={'/admin/history?'+new URLSearchParams({...Object.fromEntries(qs),version:String(data.version),period,tab:'overview'}).toString()}>Laporan &amp; export</a></p>}
 {path==='/admin/history'&&<ExportMenu params={new URLSearchParams({...Object.fromEntries(qs),version:String(data.version),period}).toString()}/>}
 <form className="skm-panel" method="get"><input type="hidden" name="tab" value={tab}/>{tab==='overview'&&<label className="check"><input type="checkbox" name="compare" value="1" defaultChecked={qs.get('compare')==='1'}/> Bandingkan periode sebelumnya</label>}<div className="fields">
 <label>Versi survei<select name="version" defaultValue={data.version}>{data.versions.map(v=><option key={v} value={v}>SKM v.{v}</option>)}</select></label>
 <label>Unit pelayanan<select name="unit" defaultValue={qs.get('unit')||''}><option value="">Semua unit</option>{[...new Set([...(data.unitOptions||[]),...(data.fields?.find(f=>f.key==='unit')?.options||[]).map(o=>o.value)])].map(u=><option key={u}>{u}</option>)}</select></label>
 <label>Periode<select name="period" defaultValue={period}>{periods.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Tahun<input type="number" name="year" min="1900" max="2100" defaultValue={qs.get('year')||local.slice(0,4)}/></label>
 <label>Bulan<select name="month" defaultValue={qs.get('month')||Number(local.slice(5,7))}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Intl.DateTimeFormat('id-ID',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,i,1)))}</option>)}</select></label>
 <label>Tanggal awal<input name="start" type="date" defaultValue={qs.get('start')||''}/></label><label>Tanggal akhir<input name="end" type="date" defaultValue={qs.get('end')||''}/></label>
 </div><button className="primary">Terapkan filter</button> <a className="secondary" href={path}>Reset</a></form>
 <div className="skm-cards">{[['Total responden',fmt(data.total)], [data.version===0?'Indeks IKM historis':'Indeks deskriptif',dec(data.index)],['Jawaban lengkap',fmt(data.valid)],['Kritik dan saran',fmt(data.comments)]].map(([l,v],i)=><article key={l} className={'skm-card '+(i===0?'skm-featured':'')}><div className="skm-card-top">{l}</div><strong>{v}</strong><small>{previous?([data.total-previous.total,data.index===null||previous.index===null?null:data.index-previous.index,data.valid-previous.valid,data.comments-previous.comments][i]===null?'Tidak tersedia':dec([data.total-previous.total,data.index-previous.index,data.valid-previous.valid,data.comments-previous.comments][i])+' vs periode sebelumnya'):'Sesuai filter'}</small></article>)}</div>
 {path==='/admin/history'&&<nav className="skm-panel" aria-label="Bagian laporan">{tabs.map(([v,l])=><a key={v} className="secondary" aria-current={tab===v?'page':undefined} href={href({tab:v,page:null,q:null,snapshot:null})}>{l}</a>)}</nav>}
 {(tab==='overview'||tab==='analytics'||tab==='elements')&&<><ReportCharts months={data.trend} units={data.units.map(r=>({label:r.unit,total:r.total}))}/><article className="skm-panel"><h2>Analisis unsur pelayanan</h2><p>{data.version===0?'Bobot historis 0,111 × 25.':'Bobot sama per unsur; bukan IKM resmi.'}</p>{data.elements.map((r,i)=><div className="skm-metric" key={r.name}><div><span>U{i+1} · {r.name}</span><b>{dec(r.mean)} / 4</b></div><div className="skm-mini-track"><i style={{width:(r.mean??0)/4*100+'%'}}/></div></div>)}</article></>}
 {['analytics','demography'].includes(tab)&&<div className="skm-middle">{[['age','Kelompok usia'],['education','Pendidikan'],['occupation','Pekerjaan'],['gender','Jenis kelamin'],...(role==='admin'?[['address','Domisili']]:[]),...(tab==='demography'?[['unit','Unit pelayanan']]:[]),...(data.version>0?(data.fields||[]).filter(f=>f.visible&&['select','radio','multiselect'].includes(f.type)&&!['unit','age','gender','address','education','occupation','name','email','phone','service_date','nik','no_rm','medical_record_number'].includes(f.key)).map(f=>[f.key,f.label]):[])].map(([k,l])=><Bars key={k} title={l} rows={data.demography.filter(r=>r.kind===k).map(r=>({...r,label:label(k,r.label)}))}/>)}</div>}
 {data.version!==0&&['analytics','overview'].includes(tab)&&<article className="skm-panel"><h2>Integritas & kepercayaan pemerintah</h2><p>Di luar indeks kepuasan.</p>{(data.questions||[]).filter(q=>q.type==='rating10'||['Diskriminasi Layanan','Kecurangan Pelayanan','Penerimaan Di Luar Ketentuan','Pungutan Liar','Percaloan'].includes(q.group)).map(q=><div className="skm-list-row" key={q.code}><span>{q.text}</span><b>{dec(data.integrity?.[q.code])}</b></div>)}</article>}
 {['respondents','feedback'].includes(tab)&&<form className="skm-panel" method="get">{[...qs].filter(([k])=>!['page','tab','q','snapshot'].includes(k)).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<input name="tab" type="hidden" value={tab}/><label>Cari data<input name="q" maxLength={150} defaultValue={qs.get('q')||''}/></label><button className="primary">Cari</button></form>}
 {['overview','respondents'].includes(tab)&&<article className="skm-panel"><h2>Data responden</h2><p>Tanpa nama, alamat, atau kontak.</p>{tab==='overview'&&<a className="secondary" href={'/admin/history?'+new URLSearchParams({...Object.fromEntries(qs),version:String(data.version),period,tab:'respondents'}).toString()}>Lihat seluruh responden</a>}<div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'left'}}><thead><tr>{[['date','Tanggal'],['unit','Unit'],['age','Usia'],['education','Pendidikan'],['occupation','Pekerjaan'],['score','Skor']].map(([k,l])=><th key={k}><a href={href({sort:k,dir:qs.get('sort')===k&&qs.get('dir')==='asc'?'desc':'asc',page:null,snapshot})}>{l}</a></th>)}</tr></thead><tbody>{data.records.map(r=><tr key={r.response_id}><td>{r.date||'—'}</td><td>{r.unit}</td><td>{r.age??'—'}</td><td>{label('education',r.education)}</td><td>{label('occupation',r.occupation)}</td><td>{dec(r.score)}{tab==='respondents'&&r.answers&&<details><summary>Jawaban</summary>{(data.questions||[]).filter(q=>q.type!=='text').map(q=><div key={q.code}>{q.text}: {r.answers[q.code]??'—'}</div>)}</details>}</td></tr>)}</tbody></table></div>{!data.records.length&&<p>Belum ada data.</p>}</article>}
 {tab==='feedback'&&<article className="skm-panel"><h2>Kritik dan saran</h2>{data.records.map(r=><div className="skm-list-row" key={r.response_id}><div><small>{r.date} · {r.unit}</small><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{r.comment}</p></div></div>)}{!data.records.length&&<p>Belum ada masukan.</p>}</article>}
 {['respondents','feedback'].includes(tab)&&<div className="skm-panel">Halaman {page} / {pages} · {fmt(data.matched)} data <div>{page>1&&<a className="secondary" href={href({page:page-1,snapshot})}>Sebelumnya</a>} {page<pages&&<a className="secondary" href={href({page:page+1,snapshot})}>Berikutnya</a>}</div></div>}
 {['overview','analytics'].includes(tab)&&<article className="skm-panel"><h2>Indeks per unit pelayanan</h2><div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'left'}}><thead><tr><th>Unit</th><th>Responden</th><th>Jawaban lengkap</th><th>Indeks</th></tr></thead><tbody>{data.units.map(r=><tr key={r.unit}><td>{r.unit}</td><td>{fmt(r.total)}</td><td>{fmt(r.valid)}</td><td>{dec(r.index)}</td></tr>)}</tbody></table></div></article>}
 <footer className="skm-footer">RSUD Sultan Muhammad Jamaludin I · Sistem Survei Kepuasan Masyarakat</footer>
 </>}
 </section></div></main>
}
