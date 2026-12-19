import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../app/globals.css';

import Welcome from '../../../app/welcome';
import '../../../app/welcome.css';
const Survey = lazy(() => import('../../../app/survei/survey-loader.tsx'));
const AdminShell = lazy(() => import('./admin-shell.jsx'));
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
  const [started,begin]=React.useState(false)
  const [large,resize]=React.useState(false)
  if(pathname==='/'&&!started)return <Welcome large={large} resize={()=>resize(!large)} start={()=>{
    history.pushState(null,'','/survei?start=1'+(large?'&besar=1':''))
    window.addEventListener('popstate',()=>location.reload(),{once:true})
    begin(true)
  }}/>
  const Page = pathname === '/survei' ? Survey : pathname === '/admin/login' ? Login : pathname === '/admin' || pathname.startsWith('/admin/') ? AdminShell : Unavailable;
  return <Suspense fallback={<main className="survey-wrap" aria-busy="true" aria-label="Memuat halaman"/>}><Page /></Suspense>;
}
// Revalidate protected UI when a browser restores it from the back/forward cache.
window.addEventListener('pageshow', event => { if (event.persisted && window.location.pathname.startsWith('/admin') && window.location.pathname !== '/admin/login') window.location.reload(); });
createRoot(document.getElementById('root')).render(<App />);
import './design.css';
const theme=document.createElement('button')
theme.className='theme'
theme.ariaLabel='Ganti tema'
theme.textContent='◐'
const applyTheme=(dark)=>{document.documentElement.classList.toggle('dark',dark);theme.setAttribute('aria-pressed',String(dark))}
try{applyTheme(localStorage.skmTheme==='dark')}catch{}
theme.onclick=()=>{const dark=!document.documentElement.classList.contains('dark');applyTheme(dark);try{localStorage.skmTheme=dark?'dark':'light'}catch{}}
document.body.append(theme)
