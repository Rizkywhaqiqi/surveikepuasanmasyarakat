import {useState,useRef} from 'react'
import {clearReports,navigateAdmin} from './navigation'
const number=n=>typeof n==='number'?n.toFixed(2).replace('.',','):'—'
export function History({r}){
 return r.history?.length?<details><summary>Riwayat ({r.history.length})</summary>{r.history.map((e,i)=><p key={i}>{new Date(e.at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB · Admin {e.actor} · {e.category} · {e.status} — {e.note}</p>)}</details>:null
}
export function Detail({r,data,role}){
 const dialog=useRef(null),[msg,M]=useState(''),[busy,B]=useState(false)
 async function change(e){
  e.preventDefault();B(true)
  try{
   const res=await fetch('/api/admin/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'validity',version:data.version,response_id:r.response_id,note:e.target.reason.value,status:r.excluded?'valid':'excluded'})})
   if(!res.ok)throw Error()
   dialog.current.close();clearReports();navigateAdmin(location.href)
  }catch{M('Perubahan gagal. Periksa alasan dan coba lagi.')}finally{B(false)}
 }
 return <><button className="secondary" onClick={()=>dialog.current.showModal()}>Detail #{r.response_id}</button>
 <dialog className="drawer" ref={dialog}><button className="secondary" onClick={()=>dialog.current.close()}>Tutup</button>
 <h2>SKM v.{data.version} · #{r.response_id}</h2><p>{r.date} · {['unit','service_type'].map(k=>data.fields?.find(f=>f.key===k)?.options?.find(o=>o.value===r[k])?.label||r[k]).filter(Boolean).join(' / ')}</p>
 <p>{r.privacy} {role==='admin'&&r.name} · {r.age} tahun · {r.gender} · {r.education} · {r.occupation}</p>
 {data.questions.filter(q=>q.type!=='text').map(q=><p key={q.code}>{q.text} <b>{r.answers?.[q.code]??'—'}</b></p>)}
 {r.excluded&&<b>Dikecualikan dari indeks</b>}
 {role==='admin'&&<><History r={r}/><form onSubmit={change}><label>Alasan perubahan<textarea name="reason" maxLength={1000} required/></label><button disabled={busy} className="primary">{r.excluded?'Pulihkan validitas':'Kecualikan dari indeks'}</button><p role="alert">{msg}</p></form></>}
 </dialog></>
}
export function Matrix({data,href,label}){
 const [term,T]=useState(''),[order,O]=useState('nama')
 const rows=data.units.filter(r=>label('unit',r.unit).toLowerCase().includes(term.toLowerCase())).sort((a,b)=>order==='nama'?label('unit',a.unit).localeCompare(label('unit',b.unit)):order==='jumlah'?b.total-a.total:(b.index??-1)-(a.index??-1))
 return <article className="skm-panel"><h2>Instalasi & Layanan</h2><p>{data.units.filter(u=>u.total).length} dari {data.units.length} instalasi memiliki respons. Pilih instalasi untuk melihat analitiknya.</p>
 <div className="tools"><input placeholder="Cari instalasi" aria-label="Cari instalasi" value={term} onChange={e=>T(e.target.value)}/><select aria-label="Urutan" onChange={e=>O(e.target.value)}><option value="nama">Nama A–Z</option><option value="jumlah">Responden terbanyak</option><option value="nilai">Indeks tertinggi</option></select></div>
 <div className="skm-table-scroll"><table><thead><tr><th>Instalasi</th><th>Respons</th><th>Lengkap</th><th>Indeks</th>{data.elements.map((e,i)=><th title={e.name} key={e.name}>U{i+1}</th>)}</tr></thead><tbody>{rows.map(u=><tr key={u.unit}><td><a href={href({tab:'analytics',unit:u.unit,service_type:null})}>{label('unit',u.unit)}</a></td><td>{u.total}</td><td>{u.valid}</td><td>{number(u.index)}</td>{data.elements.map((e,i)=>{const v=u.elements?.[i];return <td key={e.name} title={e.name} style={{background:v==null?'#eee':'hsl('+((v-1)*42)+' 48% 84%)'}}>{number(v)}</td>})}</tr>)}</tbody></table></div>
 <p>{data.elements.map((e,i)=>'U'+(i+1)+' '+e.name).join(' · ')}</p><small>Skala 1–4. Tanda — berarti nilai belum tersedia.</small></article>
}
export function Compare({data,previous}){
 return <article className="skm-panel"><h2>Perbandingan periode</h2>{previous&&previous.version===data.version?<><p>Indeks sebelumnya {number(previous.index)} · sekarang {number(data.index)}</p>
 {data.elements.map((e,i)=><div className="skm-list-row" key={e.name}>{e.name}<b>{number(previous.elements[i]?.mean)} → {number(e.mean)}</b></div>)}</>:<p>Pilih periode tertentu dan terapkan filter untuk melihat periode sebelumnya pada versi yang sama.</p>}</article>
}
