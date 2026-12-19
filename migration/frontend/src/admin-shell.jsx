import React,{lazy,Suspense,useEffect,useRef,useState} from 'react';
import Sidebar from './sidebar.jsx';
import {currentRoute,managementPaths,navigateFromClick,clearReports,expireSession} from './navigation.js';
import '../../../app/admin/dashboard.css';
const Links=lazy(()=>import('./links.jsx'));
const Dashboard=lazy(()=>import('./dashboard.jsx'));
const Admin=lazy(()=>import('./admin.jsx'));
const Management=lazy(()=>import('./management.jsx'));
export default function AdminShell(){
 const [route,setRoute]=useState(()=>({...currentRoute(),revision:0}));
 const [identity,setIdentity]=useState(null),[error,setError]=useState('');
 const active=useRef(null);
 useEffect(()=>{
  const controller=new AbortController();
  let sequence=0;
  async function verify(){
   const request=++sequence;
   try{
    const response=await fetch('/api/session',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
    if(controller.signal.aborted||request!==sequence)return;
    if(response.status===401||response.status===403){expireSession();return}
    if(!response.ok)throw Error('Sesi belum tersedia.');
    const next=await response.json();
    if(controller.signal.aborted||request!==sequence)return;
    if(!['admin','viewer'].includes(next.role)){expireSession();return}
    if(active.current&&(active.current.role!==next.role||active.current.id!==next.id)){
     clearReports();window.location.reload();return;
    }
    active.current=next;setIdentity(next);setError('');
   }catch(e){
    if(controller.signal.aborted||request!==sequence)return;
    clearReports();setIdentity(null);setError(e.message||'Koneksi terputus.');
   }
  }
  const onRoute=()=>{setRoute(old=>({...currentRoute(),revision:old.revision+1}));window.scrollTo(0,0)};
  const onVisibility=()=>{if(document.visibilityState==='visible'){clearReports();void verify()}};
  window.addEventListener('popstate',onRoute);
  window.addEventListener('skm:navigate',onRoute);
  document.addEventListener('visibilitychange',onVisibility);
  void verify();
  return ()=>{controller.abort();clearReports();window.removeEventListener('popstate',onRoute);window.removeEventListener('skm:navigate',onRoute);document.removeEventListener('visibilitychange',onVisibility)};
 },[]);
 if(!identity)return error?<main className="survey-wrap"><section className="panel" role="alert"><p>{error}</p><button className="primary" onClick={()=>window.location.reload()}>Coba lagi</button></section></main>:<main className="survey-wrap" aria-busy="true" aria-label="Memuat halaman"/>;
 const management=managementPaths.includes(route.path);
 const Page=route.path==="/admin/qr"?Links:management?Management:route.path==='/admin'?Dashboard:Admin;
 const key=route.path+route.search+':'+route.revision;
 return <main className="skm-admin" onClick={navigateFromClick}>
  <Sidebar role={identity.role} pathname={route.path}/>
  <div className="skm-content">
   {management&&identity.role!=='admin'?<section className="skm-main" role="alert"><h1>Akses administrator diperlukan.</h1><a href="/admin">Kembali ke dashboard</a></section>:
    <Suspense fallback={<section className="skm-main" aria-busy="true" aria-label="Memuat halaman"/>}><Page key={key} role={identity.role} path={route.path} search={route.search}/></Suspense>}
  </div>
 </main>;
}

