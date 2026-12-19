'use client';
import {useState,useRef} from 'react';
import {ArrowRight,Eye,EyeOff,LockKeyhole,UserRound,ShieldCheck,LoaderCircle,AlertCircle} from 'lucide-react';
import './login.css';
export default function Login(){
 const [error,E]=useState(''),[busy,B]=useState(false),[visible,V]=useState(false);
 const lock=useRef(false);
 return <main className="admin-auth">
  <section className="auth-brand-panel" aria-label="Identitas rumah sakit">
   <div className="auth-brand"><img src="/logo-kayong-utara.webp" alt="Lambang Kabupaten Kayong Utara" width={54} height={65}/><div><strong>RSUD Sultan Muhammad Jamaludin I</strong><small>Kabupaten Kayong Utara</small></div></div>
   <div className="auth-story"><span className="auth-kicker"><span/> SISTEM INFORMASI SKM</span><h1>Pelayanan lebih baik,<br/><em>dimulai dari data.</em></h1><p>Kelola survei, pantau kepuasan masyarakat, dan susun laporan evaluasi pelayanan dalam satu ruang kerja.</p>
    <div className="auth-art" aria-hidden="true"><div className="auth-art-label">EVALUASI PELAYANAN <span>SKM</span></div><div className="auth-art-content"><div className="auth-art-ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="39" fill="none" stroke="#d9eee6" strokeWidth="15"/><circle cx="50" cy="50" r="39" fill="none" stroke="#12665d" strokeWidth="15" strokeDasharray="150 245" strokeLinecap="round" transform="rotate(-90 50 50)"/><circle cx="50" cy="50" r="39" fill="none" stroke="#e5b847" strokeWidth="15" strokeDasharray="53 245" strokeDashoffset="-166" transform="rotate(-90 50 50)"/></svg></div><div className="auth-art-bars"><i/><i/><i/><i/><i/><i/></div></div><div className="auth-art-foot"><span>Analitik</span><span>Pelaporan</span><span>Evaluasi</span></div></div>
   </div><div className="auth-brand-foot">Survei Kepuasan Masyarakat <span>·</span> RSUD SMJ I</div>
  </section>
  <section className="auth-form-panel"><div className="auth-mobile-brand"><img src="/logo-kayong-utara.webp" alt="Lambang Kabupaten Kayong Utara" width={44} height={53}/><div><strong>SKM RSUD</strong><small>Sultan Muhammad Jamaludin I</small></div></div>
   <div className="auth-form-wrap"><div className="auth-lock"><LockKeyhole size={26} aria-hidden="true"/></div><h2>Masuk ke SKM</h2><p className="auth-subtitle">Masuk menggunakan akun administrator atau monitoring Anda.</p>
   <form onSubmit={async e=>{e.preventDefault();if(lock.current)return;lock.current=true;B(true);E('');try{const r=await fetch('/api/login',{method:'POST',body:new URLSearchParams(Array.from(new FormData(e.currentTarget),([k,v])=>[k,String(v)]))});if(!r.ok){const body=await r.json().catch(()=>null);E(typeof body?.error==='string'?body.error:'Login gagal. Silakan coba lagi.');return}window.location.replace('/admin')}catch{E('Koneksi terputus. Periksa jaringan dan coba kembali.')}finally{B(false);lock.current=false}}}>
    <label htmlFor="auth-user">Username</label><div className="auth-field"><UserRound size={20} aria-hidden="true"/><input id="auth-user" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Masukkan username" required maxLength={50}/></div>
    <label htmlFor="auth-password">Password</label><div className="auth-field"><LockKeyhole size={20} aria-hidden="true"/><input id="auth-password" name="password" type={visible?'text':'password'} autoComplete="current-password" placeholder="Masukkan password" required maxLength={72}/><button type="button" className="auth-eye" aria-label={visible?'Sembunyikan password':'Tampilkan password'} aria-pressed={visible} onClick={()=>V(v=>!v)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div>
    {error&&<div className="auth-error" role="alert"><AlertCircle size={19}/><span>{error}</span></div>}
    <button className="auth-submit" disabled={busy} aria-busy={busy}>{busy?<><LoaderCircle className="auth-spinner" size={21}/> Memproses…</>:<>Masuk ke dashboard <ArrowRight size={21}/></>}</button>
   </form><a className="auth-back" href="/">Kembali ke halaman survei</a><div className="auth-security"><ShieldCheck size={20}/><span>Akses khusus petugas yang berwenang.</span></div></div>
   <p className="auth-footer">RSUD Sultan Muhammad Jamaludin I<br/>Sistem Survei Kepuasan Masyarakat</p>
  </section>
 </main>
}
