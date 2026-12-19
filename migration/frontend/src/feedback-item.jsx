import {History} from './analysis'
import React,{useState} from 'react';
import {expireSession} from './navigation.js';
import './monitor.css';
const statuses={new:'Belum ditinjau',progress:'Dalam tindak lanjut',done:'Selesai'};
export default function FeedbackItem({record,version,role,onSaved}){
 const [category,C]=useState(record.category||"");const [status,setStatus]=useState(record.followup_status||'new'),[note,setNote]=useState(record.followup_note||''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function save(e){
  e.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   const r=await fetch('/api/admin/feedback',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',version,response_id:record.response_id,category,status,note:note.trim()})});
   if(r.status===401){expireSession();return}
   const result=await r.json();if(!r.ok)throw Error(result.error||'Gagal menyimpan.');
   onSaved({category,followup_status:status,followup_note:note.trim()});setMessage('Tindak lanjut tersimpan.');
  }catch(e){setError(e.message||'Gagal menyimpan.')}finally{setBusy(false)}
 }
 const saved=record.followup_status||'new';
 return <div className="feedback-item">
  <div className="feedback-meta"><small>{record.date||'Tanggal tidak tercatat'} · {record.unit}{record.service_type?' · '+record.service_type:''} · SKM v.{version}</small><span className={'feedback-status '+saved}>{statuses[saved]}</span></div>
  <small>{record.category||'Belum dikategorikan'}</small>{role==='admin'&&<History r={record}/>}<p className="feedback-comment">{record.comment}</p>
  {role==='admin'?<details><summary>Kelola tindak lanjut</summary><form className="feedback-form" onSubmit={save}>
   <label>Kategori<select value={category} onChange={e=>C(e.target.value)}><option value="">Belum dikategorikan</option>{['Kritik','Saran','Apresiasi','Lainnya'].map(n=><option key={n}>{n}</option>)}</select></label><label>Status<select aria-label="Status tindak lanjut masukan" value={status} onChange={e=>setStatus(e.target.value)} disabled={busy}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label>Catatan internal<textarea aria-label="Catatan internal" value={note} onChange={e=>setNote(e.target.value)} required={status==="done"} maxLength={1000} rows={3} disabled={busy} placeholder="Catat tindakan perbaikan tanpa menuliskan data pribadi."/></label>
   <button type="submit" className="primary" disabled={busy}>{busy?'Menyimpan…':'Simpan tindak lanjut'}</button>
   {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  </form></details>:null}
 </div>
}
