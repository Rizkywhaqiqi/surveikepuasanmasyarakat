import Sidebar from '../sidebar';
import {adminSession} from '@/lib/auth';
import {db} from '@/lib/db';
import {redirect} from 'next/navigation';
import {saveViewer,disableViewer} from './actions';
import '../dashboard.css';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{saved?:string,disabled?:string,error?:string}>}){
 if(!await adminSession())redirect('/admin');
 const p=await searchParams;
 const r=await db().query("SELECT enabled FROM skm.viewer_accounts WHERE username='monitoring'");
 const exists=r.rows.length===1;
 return <main className="skm-admin"><Sidebar/><section className="skm-main"><div className="skm-heading"><div><h1>Akun monitoring</h1><p>Akses baca untuk dashboard, analitik, responden, kritik dan saran, serta riwayat dan laporan.</p></div></div><article className="skm-panel"><h2>Petugas monitoring</h2><p>Username: <strong>monitoring</strong> · {exists?(r.rows[0].enabled?'Aktif':'Dinonaktifkan'):'Belum dibuat'}</p>{p.saved&&<p role="status">Akun berhasil disimpan. Bagikan kata sandi secara pribadi.</p>}{p.disabled&&<p role="status">Akun dinonaktifkan.</p>}{p.error&&<p role="alert">{p.error==='password'?'Gunakan kata sandi minimal 12 karakter dan maksimal 72 byte.':'Username sudah dipakai administrator.'}</p>}<form action={saveViewer} style={{display:'grid',gap:12,maxWidth:420}}><label>Kata sandi baru<input type="password" name="password" minLength={12} maxLength={72} required autoComplete="new-password"/></label><button className="primary">{exists?'Atur ulang kata sandi & aktifkan':'Buat akun monitoring'}</button></form>{exists&&r.rows[0].enabled&&<form action={disableViewer} style={{marginTop:16}}><button className="secondary">Nonaktifkan akun monitoring</button></form>}<p>Jangan membagikan kata sandi di grup. Kritik dan saran dapat berisi informasi pribadi; berikan akses hanya kepada petugas berwenang.</p></article></section></main>
}
