import Sidebar from '@/app/admin/sidebar';
import {adminSession} from '@/lib/auth';
import {redirect} from 'next/navigation';
import BackupClient from './backup-client';
import '../dashboard.css';
export const dynamic='force-dynamic';
export default async function Page(){if(!await adminSession())redirect('/admin');return <main className="skm-admin"><Sidebar/><section className="skm-main"><div className="skm-heading"><div><h1>Backup Database</h1><p>Cadangkan data survei dan konfigurasi untuk pemeliharaan jangka panjang.</p></div></div><BackupClient/><article className="skm-panel"><h2>Cakupan backup</h2><p>Responden dan jawaban historis, respons versi modern, versi kuesioner, draft, jadwal aktivasi dan bukti submit.</p><h2>Pemulihan data</h2><p>Gunakan database testing kosong dengan skema yang sama. Pulihkan akun administrator secara terpisah. Uji hasil sebelum digunakan untuk pemulihan production.</p></article></section></main>}
