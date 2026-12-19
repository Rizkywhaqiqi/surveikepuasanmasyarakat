import React,{useState,useRef} from 'react';
import {ArrowDownToLine} from 'lucide-react';
let recent:string[]=[]
function save(blob:Blob,name:string){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
async function get(params:URLSearchParams){
 const r=await fetch('/admin/history/export?'+params,{credentials:'same-origin',cache:'no-store'});
 if(!r.ok)throw Error(r.status===401?'Sesi berakhir. Silakan login kembali.':'Laporan gagal dimuat (HTTP '+r.status+'). Coba lagi.');
 return r;
}
export default function ExportMenu({params,versions}:{params:string;versions:number[]}){
 const [busy,setBusy]=useState(''),[error,setError]=useState('');const lock=useRef(false);
 const [history,update]=useState(recent)
 const filters=new URLSearchParams(params);
 const scoped=!!(filters.get('unit')||filters.get('service_type'));
 async function run(id:string){
  if(lock.current)return;
  lock.current=true;setBusy(id);setError('');
  let failed=false
  try{
   const multi=id.startsWith('all-'),format=id.replace('all-','');
   const reports=[];
   for(const v of multi?versions:[Number(filters.get('version'))]){
    const p=new URLSearchParams(params);
    for(const k of ['q','page','cursor','part','snapshot','compare','status'])p.delete(k);
    p.set('version',String(v));p.set('format',format==='word'||format==='publication'?'pdf':format);
    const response=await get(p);
    if(format==='summary'){save(await response.blob(),response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1]??'laporan.csv');return}
    const data=await response.json();
    if(data.version!==v)throw Error('Versi laporan berubah. Silakan muat ulang.');
    if(format==='word'){const {word}=await import('./document');save(await word(data),data.base+'.docx');return}
    if(format==='publication')data.format='publication'
    p.set('snapshot',String(data.snapshot));
    async function pages(part:string){
     const rows:any[]=[];let cursor:string|null='0';p.set('part',part);
     while(cursor!==null){p.set('cursor',cursor);const batch=await (await get(p)).json();rows.push(...batch.rows);cursor=batch.next}
     if(rows.length!==(part==='records'?data.m.total:data.m.comments))throw Error('Data berubah saat ekspor. Ulangi unduhan.');
     return rows;
    }
    if(format==='raw'){
     const rows=await pages('records');const cell=(v:unknown)=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
     save(new Blob(['\uFEFF'+[data.rawHeader,...rows].map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),data.base+'-data.csv');return
    }
    if(format==='full')data.records=await pages('records');
    if(format==='xlsx'&&data.m.total){data.raw=await pages('records');if(data.m.comments)data.feedback=await pages('feedback')}
    reports.push(data);
   }
   const {generate}=await import('../../../app/admin/history/generate-report');
   await generate(reports[0],reports.slice(1));
  }catch(e){failed=true;setError(e instanceof Error?e.message:'Ekspor gagal. Coba kembali.')}finally{
   if(!failed){
    const clock=new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB'
    const v=id.startsWith('all-')?'Semua versi':'SKM v.'+filters.get('version')
    const format=({word:'Word',publication:'PDF publikasi',summary:'CSV ringkas',raw:'CSV mentah',full:'PDF lengkap'} as Record<string,string>)[id]||id.replace('all-','').toUpperCase()
    recent=[clock+' · '+v+' · '+format,...recent].slice(0,20)
    update(recent)
   }
   setBusy('');lock.current=false
  }
 }
 const buttons=(choices:string[][])=>choices.map(([f,l])=><button type="button" className="hist-button" key={f} disabled={!!busy} onClick={()=>void run(f)}>{busy===f?'Memproses…':l}</button>);
 return <div><details className="hist-export"><summary className="hist-button solid"><ArrowDownToLine size={18}/> {busy?'Memproses laporan…':'Ekspor laporan'}</summary><div style={{maxHeight:'70vh',overflowY:'auto'}}>
 <small>SKM v.{filters.get('version')} · seluruh hasil filter pelayanan, tanpa pencarian</small>
 {buttons([['pdf','PDF ringkas'],['full','PDF lengkap + lampiran'],['word','Word — laporan dapat diedit'],['publication','Publikasi · PDF satu halaman'],['xlsx','Excel — data & analitik'],['raw','CSV — data mentah'],['summary','CSV — ringkasan']])}
 {versions.length>1&&<><small>{scoped?'Pilih semua unit dan jenis layanan untuk ekspor lintas versi.':'Semua versi · periode yang sama'}</small>{!scoped&&buttons([['all-xlsx','Excel lintas versi'],['all-pdf','PDF lintas versi']])}</>}
 </div></details>
 {history.length>0&&<details><summary>Riwayat ekspor sesi ini ({history.length})</summary>
 <small>Unduhan yang dimulai sejak halaman dibuka. Riwayat hilang saat halaman dimuat ulang.</small>
 {history.map((item,i)=><p key={i}>{item}</p>)}</details>}
 <span role="status">{busy?'Laporan sedang dibuat di perangkat Anda.':''}</span>{error&&<p role="alert" className="hist-error">{error}</p>}</div>
}
