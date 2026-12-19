import {useState} from 'react'
import {bioSchema} from '@/lib/biodata'
import {navigateAdmin} from './navigation'
export default function Units({data,save,busy}){
 const [term,T]=useState(''),[err,E]=useState('')
 const [fields,F]=useState(data.biodata)
 const units=fields.find(f=>f.key==='unit').options
 const services=fields.find(f=>f.key==='service_type')?.options||[]
 const [inactive,D]=useState([])
 const change=(key,options)=>F(fields.map(f=>f.key===key?{...f,options}:f))
 function saveDraft(){
  const draft=fields.map(f=>['unit','service_type'].includes(f.key)?{...f,options:f.options.filter(o=>!inactive.includes(o.parent||o.value))}:f)
  const parse=bioSchema.safeParse(draft)
  if(!parse.success)return E(parse.error.issues[0].message)
  if([units,services].some(opts=>new Set(opts.map(o=>o.label.trim().toLowerCase())).size!==opts.length))return E('Nama tidak boleh berulang.')
  save({action:'save',draft:0,biodata:parse.data,questions:data.questions},'Simpan sebagai draf baru? Formulir aktif tetap sama.')
 }
 function download(){
  const rows=units.flatMap(u=>[u,...services.filter(s=>s.parent===u.value)].map(s=>[u.value,u.label,s===u?'':s.value,s===u?'':s.label,inactive.includes(u.value)?'Nonaktif':'Aktif']))
  const csv=['Kode,Instalasi,Kode layanan,Layanan,Status',...rows.map(r=>r.map(x=>JSON.stringify(x.replace(/^\s*[=+@-]/,"'$&")).replaceAll('\\"','""')).join(','))].join('\r\n')
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv'}));a.download='Instalasi.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function reorder(i,dir){const copy=units.slice();copy.splice(i+dir,0,...copy.splice(i,1));change('unit',copy)}
 return <article className="skm-panel"><h2>{units.length} instalasi · {services.length} layanan</h2>
 <p>Perubahan masuk ke draf kuesioner baru. Instalasi yang dinonaktifkan hanya dikeluarkan dari draf. Riwayat versi sebelumnya tetap tersedia.</p>
 <div className="tools"><select aria-label="Versi sumber" value={new URLSearchParams(location.search).get('copy')??data.active} onChange={e=>navigateAdmin('/admin/units?copy='+e.target.value)}>{[0,...data.versions.map(v=>v.version)].map(v=><option key={v} value={v}>SKM v.{v}</option>)}</select>
 <input placeholder="Cari instalasi atau layanan" value={term} onChange={e=>T(e.target.value)}/><button className="secondary" onClick={download}>Ekspor CSV</button></div>
 {units.map((u,i)=>{
 const children=services.filter(c=>c.parent===u.value)
 if(![u,...children].some(x=>(x.label+' '+x.value).toLowerCase().includes(term.toLowerCase())))return null
 return <details key={u.value}><summary>{u.label} · {children.length} layanan · {inactive.includes(u.value)?'Nonaktif':'Aktif'}</summary>
 <div className="tools"><label>Nama instalasi<input value={u.label} onChange={e=>change('unit',units.map(o=>o===u?{...o,label:e.target.value}:o))}/></label>
 <button disabled={!i} onClick={()=>reorder(i,-1)}>↑ Naik</button><button disabled={i===units.length-1} onClick={()=>reorder(i,1)}>↓ Turun</button>
 <button className="secondary" onClick={()=>D(inactive.includes(u.value)?inactive.filter(k=>k!==u.value):[...inactive,u.value])}>{inactive.includes(u.value)?'Aktifkan':'Nonaktifkan'}</button></div>
 {children.map(c=><div className="tools" key={c.value}><label>Layanan<input value={c.label} onChange={e=>change('service_type',services.map(o=>o===c?{...o,label:e.target.value}:o))}/></label><button onClick={()=>change('service_type',services.filter(o=>o!==c))}>Keluarkan dari draf</button></div>)}
 {services.length>0&&<button className="secondary" onClick={()=>change('service_type',[...services,{value:crypto.randomUUID(),parent:u.value,label:'Layanan baru'}])}>Tambah layanan</button>}</details>})}
 <div className="tools"><button className="secondary" onClick={()=>{T('');change('unit',[...units,{value:crypto.randomUUID(),label:'Instalasi baru'}])}}>Tambah instalasi</button><button className="primary" disabled={busy} onClick={saveDraft}>Simpan draf baru</button></div><p role="alert">{err}</p></article>
}
