import Accounts from './accounts'
import React,{useEffect,useState} from 'react';
import {navigateAdmin,clearReports,expireSession} from './navigation.js';
import Units from './units'
import Editor from './editor.tsx';
import BackupClient from '../../../app/admin/backup/backup-client.tsx';
import '../../../app/admin/dashboard.css';
const titles={'/admin/units':'Unit Pelayanan','/admin/forms':'Manajemen kuesioner','/admin/monitoring':'Akun monitoring','/admin/backup':'Backup Database'};
async function api(url,body){const r=await fetch(url,{cache:'no-store',credentials:'same-origin',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});if(r.status===401){expireSession();throw Error('Sesi berakhir.')}const data=await r.json();if(!r.ok)throw Error(data.error||'Layanan belum siap.');return data}
const dateLabel=v=>new Date(v).toLocaleString('id-ID',{timeZone:'Asia/Pontianak'})+' WIB';
export default function Management({role,path,search}){
 const [data,D]=useState(null),[error,E]=useState(''),[busy,B]=useState(false),[notice,N]=useState('');
 const route=path==='/admin/units'?'/api/admin/forms':'/api'+path;
 const load=async()=>{if(path!=='/admin/backup')D(await api(route+search));};
 useEffect(()=>{load().catch(e=>E(e.message))},[]);
 const action=async (body,message)=>{if(busy)return;if(message&&!window.confirm(message))return;B(true);E('');N('');try{await api(route,body);clearReports();N('Perubahan berhasil disimpan.');if(path==='/admin/units')navigateAdmin('/admin/forms');else if(body.action==='publish')navigateAdmin('/admin/forms');else await load();return true}catch(e){E(e.message)}finally{B(false)}};
 const title=titles[path];
 const versions=data?[{version:0,total:10,editable:false,ever_active:true},...(data.versions||[])]:[];
 return <><header className="skm-top"><span className="skm-breadcrumb">Administrator / {title}</span><span className="skm-pill">Administrator</span></header><section className="skm-main" aria-busy={!data&&path!=='/admin/backup'&&!error}><div className="skm-heading"><div><h1>{title}</h1><p>{path==='/admin/forms'?'Kelola versi, draft, dan jadwal aktivasi survei.':path==='/admin/monitoring'?'Kelola akses baca untuk petugas pemantauan.':path==='/admin/units'?'Instalasi dan jenis layanan per versi.':'Cadangkan data survei dengan aman.'}</p></div></div>{error&&<article className="skm-panel" role="alert">{error}</article>}{notice&&<article className="skm-panel" role="status">{notice}</article>}
 {path==='/admin/units'&&data&&<Units data={data} save={action} busy={busy}/>}
 {path==='/admin/forms'&&data&&(data.edit_requested!=null?<>{data.edit_version?<Editor key={'edit-'+data.edit_version+'-'+data.revision} initial={data.questions} initialBio={data.biodata} draft={0} version={data.edit_version} revision={data.revision}/>:<article className="skm-panel" role="alert">Versi tidak ditemukan atau terkunci. Duplikasi untuk membuat versi baru. <a className="secondary" href="/admin/forms">Kembali</a></article>}</>:<>
 {new URLSearchParams(search).has('saved')&&<article className="skm-panel" role="status">Perubahan versi berhasil disimpan.</article>}
 <div className="skm-cards skm-version-cards">{versions.map(v=><article className="skm-card" key={v.version}><h2>SKM v.{v.version}</h2><p>{v.total} item</p><span className={'skm-version-status '+(v.version===data.active?'is-active':'')}>{v.version===data.active?'Aktif':v.ever_active?'Pernah aktif':v.scheduled?'Terjadwal':'Belum aktif'}</span><button className="primary" disabled={busy||v.version===data.active} onClick={()=>action({action:'activate',version:v.version},'Aktifkan versi untuk responden baru?')}>{v.version===data.active?'Sedang digunakan':'Aktifkan'}</button>{v.editable&&!v.scheduled&&v.version!==data.active?<a className="secondary" aria-label={'Edit SKM v.'+v.version} href={'/admin/forms?edit='+v.version}>Edit</a>:<span className="skm-muted">Edit terkunci</span>}<a className="secondary" href={'/admin/forms?copy='+v.version}>Duplikasi</a></article>)}</div>
 <article className="skm-panel"><h2>Jadwal aktivasi kuesioner</h2><p>Form baru berlaku pada tanggal dan jam yang ditentukan (WIB).</p><form onSubmit={e=>{e.preventDefault();action({action:'schedule',...Object.fromEntries(new FormData(e.currentTarget))},'Simpan jadwal aktivasi?')}} className="fields"><label>Versi kuesioner<select name="version" required defaultValue={data.active}>{versions.map(v=><option key={v.version} value={v.version}>SKM v.{v.version}</option>)}</select></label><label>Tanggal efektif<input type="date" name="date" required/></label><label>Jam efektif (WIB)<input type="time" name="time" defaultValue="00:00" required/></label><button className="primary" disabled={busy}>Simpan jadwal aktivasi</button></form><h3>Jadwal mendatang</h3>{!data.logs.some(r=>r.pending)&&<p className="skm-empty-state">Belum ada jadwal aktivasi.</p>}{data.logs.filter(r=>r.pending).map(r=><div key={r.id} className="skm-list-row"><b>SKM v.{r.version}</b><span>{dateLabel(r.effective_at)}</span><button className="secondary" disabled={busy} onClick={()=>action({action:'cancel',id:r.id},'Batalkan jadwal ini?')}>Batalkan</button></div>)}</article>
 <article className="skm-panel"><h2>Draft</h2>{data.drafts.map(r=><div className="skm-list-row" key={r.id}><a href={'/admin/forms?draft='+r.id}>Draft #{r.id} · Edit</a><button className="secondary" disabled={busy} onClick={()=>action({action:'publish',draft:r.id},'Publikasikan draft menjadi versi baru?')}>Publikasikan versi</button></div>)}{!data.drafts.length&&<p>Belum ada draft.</p>}</article>
 <Editor key={data.draft||search} initial={data.questions} initialBio={data.biodata} draft={data.draft}/>
 <article className="skm-panel"><h2>Riwayat aktivasi</h2>{data.logs.map(r=><div className="skm-list-row" key={r.id}>SKM v.{r.version}{r.pending?' · Terjadwal':''}<span>{dateLabel(r.effective_at)}</span></div>)}</article>
 </>)}
 {path==='/admin/monitoring'&&data&&<Accounts data={data} action={action} busy={busy}/>}
 {path==='/admin/backup'&&<><BackupClient/><article className="skm-panel"><h2>Pemulihan data</h2><p>Gunakan database testing kosong dengan skema yang sama. Pulihkan akun administrator secara terpisah.</p></article></>}
 </section></>
}

