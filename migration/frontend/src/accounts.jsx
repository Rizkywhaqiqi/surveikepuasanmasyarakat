import React,{useRef,useState} from 'react'
const labels={password:'Ubah kata sandi sendiri',create:'Tambah akun',enable:'Aktifkan',suspend:'Nonaktifkan',reset:'Reset kata sandi',cancel:'Batalkan jadwal'}
function NewPassword(){
 return <label>Kata sandi baru<input required type="password" name="password" autoComplete="new-password" minLength={12} maxLength={72}/><small>Minimal 12 karakter, maksimal 72 byte.</small></label>
}
export function Password(){
 const dialog=useRef(null),[error,E]=useState(''),[busy,B]=useState(false)
 async function submit(e){
  e.preventDefault()
  const body=Object.fromEntries(new FormData(e.currentTarget))
  if(body.password!==body.repeat)return E('Kedua kata sandi baru harus sama.')
  B(true);E('')
  try{
   const response=await fetch('/api/admin/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'password',password:body.password,current:body.current})})
   if(!response.ok)throw Error((await response.json()).error||'Perubahan gagal.')
   location.replace('/admin/login')
  }catch(err){E(err.message)}finally{B(false)}
 }
 return <><button type="button" className="skm-public-link" onClick={()=>dialog.current.showModal()}>Ubah kata sandi</button>
 <dialog className="account-dialog" ref={dialog} onClose={()=>{dialog.current.querySelector('form').reset();E('')}}><form onSubmit={submit}>
 <h2>Ubah kata sandi</h2><p>Masuk kembali setelah menyimpan.</p>
 <label>Kata sandi saat ini<input required name="current" type="password" autoComplete="current-password"/></label>
 <NewPassword/><label>Ulangi kata sandi baru<input required type="password" name="repeat" autoComplete="new-password"/></label>
 {error&&<p role="alert">{error}</p>}<div className="tools"><button type="button" disabled={busy} onClick={()=>dialog.current.close()}>Batal</button><button disabled={busy} className="primary">Simpan</button></div></form></dialog></>
}
export default function Accounts({data,action,busy}){
 const [editing,set]=useState(null)
 return <><article className="skm-panel"><h2>Petugas Monitoring</h2>
 {data.accounts.map(a=><div key={a.id} className="tools"><strong>{a.username}</strong> #{a.id} · {a.enabled?'Aktif':'Nonaktif'}
 <button disabled={busy} onClick={()=>set(a)}>Reset kata sandi</button>
 <button disabled={busy} onClick={()=>action({action:a.enabled?'suspend':'enable',id:a.id},'Ubah akses '+a.username+' dan cabut sesi lama?')}>{a.enabled?'Nonaktifkan':'Aktifkan'}</button></div>)}
 <form className="tools" key={editing?.id||'new'} onSubmit={async e=>{
 e.preventDefault();const f=e.currentTarget
 if(await action({action:editing?'reset':'create',id:editing?.id,...Object.fromEntries(new FormData(f))},editing?'Reset kata sandi dan cabut sesi lama?':null)){f.reset();set(null)}
 }}>
 {editing?<b>{editing.username}</b>:<label>Nama pengguna<input name="username" required pattern="[a-z0-9][a-z0-9_.\-]{2,39}" placeholder="monitoring_01" autoComplete="off"/></label>}
 <NewPassword/><button disabled={busy} className="primary">{editing?'Simpan kata sandi':'Tambah akun'}</button>
 {editing&&<button type="button" onClick={()=>set(null)}>Batal</button>}</form></article>
 <article className="skm-panel"><h2>Aktivitas pengelolaan terbaru</h2>
 {!data.events?.length&&<p>Belum ada aktivitas.</p>}
 {data.events?.map(e=><div className="skm-list-row" key={e.id}><span>{e.actor_role==='viewer'?'Monitoring':'Admin'} #{e.actor} · {labels[e.operation]} · {e.target}</span><time>{new Date(e.occurred_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB</time></div>)}</article></>
}
