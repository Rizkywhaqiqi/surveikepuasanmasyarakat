import React,{useEffect,useState} from 'react';
import Sidebar from './sidebar.jsx';
import Editor from './editor.tsx';
import BackupClient from '../../../app/admin/backup/backup-client.tsx';
import '../../../app/admin/dashboard.css';
const path=window.location.pathname.replace(/\/+$/,'');
const titles={'/admin/forms':'Manajemen kuesioner','/admin/monitoring':'Akun monitoring','/admin/backup':'Backup Database'};
async function api(url,body){const r=await fetch(url,{cache:'no-store',credentials:'same-origin',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});if(r.status===401){window.location.replace('/admin/login');throw Error('Sesi berakhir.')}const data=await r.json();if(!r.ok)throw Error(data.error||'Layanan belum siap.');return data}
const dateLabel=v=>new Date(v).toLocaleString('id-ID',{timeZone:'Asia/Pontianak'})+' WIB';
export default function Management(){
 const [role,R]=useState(null),[data,D]=useState(null),[error,E]=useState(''),[busy,B]=useState(false),[notice,N]=useState('');
 const route='/api'+path;
 const load=async()=>{const i=await api('/api/session');R(i.role);if(i.role!=='admin')throw Error('Akses administrator diperlukan.');if(path!=='/admin/backup')D(await api(route+window.location.search));};
 useEffect(()=>{load().catch(e=>E(e.message))},[]);
 const action=async (body,message)=>{if(busy)return;if(message&&!window.confirm(message))return;B(true);E('');N('');try{await api(route,body);N('Perubahan berhasil disimpan.');if(body.action==='publish')window.location.assign('/admin/forms');else await load()}catch(e){E(e.message)}finally{B(false)}};
 const title=titles[path];
 if(role!=='admin')return <main className="survey-wrap"><section className="panel" role={error?'alert':'status'}>{error||'Memeriksa sesi…'}{error&&<p><a href="/admin">Kembali ke dashboard</a></p>}</section></main>;
 const versions=data?[{version:0,total:10},...(data.versions||[])]:[];
 return <main className="skm-admin"><Sidebar role={role}/><div className="skm-content"><header className="skm-top"><span className="skm-breadcrumb">Administrator / {title}</span><span className="skm-pill">Pilot migrasi</span></header><section className="skm-main"><div className="skm-heading"><div><h1>{title}</h1><p>RSUD Sultan Muhammad Jamaludin I</p></div></div>{error&&<article className="skm-panel" role="alert">{error}</article>}{notice&&<article className="skm-panel" role="status">{notice}</article>}{!data&&path!=='/admin/backup'&&!error&&<article className="skm-panel" role="status">Memuat…</article>}
 {path==='/admin/forms'&&data&&<>
 <div className="skm-cards">{versions.map(v=><article className="skm-card" key={v.version}><h2>SKM v.{v.version}</h2><p>{v.total} item · {v.version===data.active?'Aktif':'Tidak aktif'}</p><button className="primary" disabled={busy||v.version===data.active} onClick={()=>action({action:'activate',version:v.version},'Aktifkan versi untuk responden baru?')}>{v.version===data.active?'Sedang digunakan':'Aktifkan'}</button><a className="secondary" href={'/admin/forms?copy='+v.version}>Duplikasi</a></article>)}</div>
 <article className="skm-panel"><h2>Jadwal aktivasi kuesioner</h2><p>Form baru berlaku pada tanggal dan jam yang ditentukan (WIB).</p><form onSubmit={e=>{e.preventDefault();action({action:'schedule',...Object.fromEntries(new FormData(e.currentTarget))},'Simpan jadwal aktivasi?')}} className="fields"><label>Versi kuesioner<select name="version" required defaultValue={data.active}>{versions.map(v=><option key={v.version} value={v.version}>SKM v.{v.version}</option>)}</select></label><label>Tanggal efektif<input type="date" name="date" required/></label><label>Jam efektif (WIB)<input type="time" name="time" defaultValue="00:00" required/></label><button className="primary" disabled={busy}>Simpan jadwal aktivasi</button></form><h3>Jadwal mendatang</h3>{data.logs.filter(r=>r.pending).map(r=><div key={r.id} className="skm-list-row"><b>SKM v.{r.version}</b><span>{dateLabel(r.effective_at)}</span></div>)}</article>
 <article className="skm-panel"><h2>Draft</h2>{data.drafts.map(r=><div className="skm-list-row" key={r.id}><a href={'/admin/forms?draft='+r.id}>Draft #{r.id} · Edit</a><button className="secondary" disabled={busy} onClick={()=>action({action:'publish',draft:r.id},'Publikasikan draft menjadi versi baru?')}>Publikasikan versi</button></div>)}{!data.drafts.length&&<p>Belum ada draft.</p>}</article>
 <Editor key={data.draft||window.location.search} initial={data.questions} initialBio={data.biodata} draft={data.draft}/>
 <article className="skm-panel"><h2>Riwayat aktivasi</h2>{data.logs.map(r=><div className="skm-list-row" key={r.id}>SKM v.{r.version}{r.pending?' · Terjadwal':''}<span>{dateLabel(r.effective_at)}</span></div>)}</article>
 </>}
 {path==='/admin/monitoring'&&data&&<article className="skm-panel"><h2>Petugas monitoring</h2><p>Username: <b>monitoring</b> · {data.exists?(data.enabled?'Aktif':'Dinonaktifkan'):'Belum dibuat'}</p><form style={{display:'grid',gap:12,maxWidth:420}} onSubmit={e=>{e.preventDefault();const f=e.currentTarget;const password=new FormData(f).get('password');action({action:'save',password},'Atur ulang kata sandi dan cabut sesi lama?');f.reset()}}><label>Kata sandi baru<input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password"/></label><button disabled={busy} className="primary">{data.exists?'Atur ulang kata sandi & aktifkan':'Buat akun monitoring'}</button></form>{data.enabled&&<button className="secondary" disabled={busy} onClick={()=>action({action:'disable'},'Nonaktifkan akses monitoring?')}>Nonaktifkan akun monitoring</button>}<p>Bagikan kata sandi secara pribadi hanya kepada petugas berwenang.</p></article>}
 {path==='/admin/backup'&&<><BackupClient/><article className="skm-panel"><h2>Pemulihan data</h2><p>Gunakan database testing kosong dengan skema yang sama. Pulihkan akun administrator secara terpisah.</p></article></>}
 </section></div></main>
}
