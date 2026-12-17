import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../app/globals.css';

const Home = lazy(() => import('../../../app/page.tsx'));
const Survey = lazy(() => import('../../../app/survei/survey-loader.tsx'));
const Management = lazy(() => import('./management.jsx'));
const Admin = lazy(() => import('./admin.jsx'));
const Login = lazy(() => import('../../../app/admin/login/page.tsx'));

function Unavailable() {
  return <main className="survey-wrap"><section className="panel">
    <h1>Halaman belum tersedia di versi migrasi</h1>
    <p>Lingkungan pengembangan ini belum terhubung ke database maupun autentikasi.</p>
    <a className="secondary" href="/">Kembali ke awal</a>
  </section></main>;
}
function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const Page = pathname === '/' ? Home : pathname === '/survei' ? Survey : pathname === '/admin/login' ? Login : ['/admin/forms','/admin/monitoring','/admin/backup'].includes(pathname) ? Management : pathname === '/admin' || pathname.startsWith('/admin/') ? Admin : Unavailable;
  return <Suspense fallback={<main className="survey-wrap"><section className="panel" role="status">Memuat…</section></main>}><Page /></Suspense>;
}
// Revalidate protected UI when a browser restores it from the back/forward cache.
window.addEventListener('pageshow', event => { if (event.persisted && window.location.pathname.startsWith('/admin') && window.location.pathname !== '/admin/login') window.location.reload(); });
createRoot(document.getElementById('root')).render(<App />);
