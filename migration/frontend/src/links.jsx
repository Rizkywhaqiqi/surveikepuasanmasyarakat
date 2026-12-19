import {useEffect,useState,useRef} from 'react'
import QR from './qr-encoder.js'
export default function Links(){
 const [fields,set]=useState([]),[id,pick]=useState(''),[msg,M]=useState('')
 const canvas=useRef(null)
 const link=new URL('/survei',location.origin)
 if(id)link.searchParams.set('unit',id)
 const url=link.href
 const units=fields.find(f=>f.key==='unit'&&f.visible)?.options||[]
 const title=units.find(o=>o.value===id)?.label||'Seluruh instalasi'
 useEffect(()=>{fetch('/api/survei/config',{cache:'no-store'}).then(r=>r.json()).then(c=>{if(!c.biodata)throw Error();set(c.biodata)}).catch(()=>M('Daftar instalasi belum tersedia.'))},[])
 useEffect(()=>{
   const qr=new QR(-1,0);qr.addData(url);qr.make()
   const n=qr.getModuleCount(),scale=12,el=canvas.current,ctx=el.getContext('2d')
   el.width=el.height=(n+8)*scale;ctx.fillStyle='white';ctx.fillRect(0,0,el.width,el.height)
   ctx.fillStyle='black'
   for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*scale,(i+4)*scale,scale,scale)
 },[url])
 async function download(pdf){
  try{
   const uri=canvas.current.toDataURL(),a=document.createElement('a')
   a.href=uri
   if(pdf){
    const {PDFDocument,StandardFonts}=await import('pdf-lib')
    const doc=await PDFDocument.create(),p=doc.addPage(),font=await doc.embedFont(StandardFonts.HelveticaBold)
    const line=(t,y,size)=>{const s=Math.min(size,size*510/font.widthOfTextAtSize(t,size));p.drawText(t,{font,size:s,x:(p.getWidth()-font.widthOfTextAtSize(t,s))/2,y})}
    line('RSUD Sultan Muhammad Jamaludin I',755,20)
    line('Survei Kepuasan Masyarakat',681,31)
    p.drawImage(await doc.embedPng(uri),{x:98,y:230,width:400,height:400})
    line(title,177,24);line('Pindai untuk mengisi survei',104,16)
    a.href=URL.createObjectURL(new Blob([await doc.save()],{type:'application/pdf'}))
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   }
   a.download='QR-'+title+(pdf?'.pdf':'.png');a.click()
  }catch{M('Unduhan gagal. Silakan coba kembali.')}
 }
 return <section className="skm-main"><h1>Link & QR Survei</h1><article className="skm-panel">
 <label>Instalasi<select value={id} onChange={e=>{pick(e.target.value);M('')}}><option value="">Seluruh instalasi</option>{units.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}</select></label>
 <canvas ref={canvas} aria-label={'QR '+title} style={{width:'min(100%,320px)',display:'block',margin:'auto'}}/>
 <p style={{overflowWrap:'anywhere'}}>{url}</p>
 <div className="tools"><button className="primary" onClick={()=>navigator.clipboard.writeText(url).then(()=>M('Link disalin.'),()=>M('Salin alamat di atas.'))}>Salin link</button>
 <a className="secondary" href={url} target="_blank" rel="noopener">Buka survei</a>
 <button className="secondary" onClick={()=>download(false)}>Unduh PNG</button><button className="secondary" onClick={()=>download(true)}>Poster PDF</button></div>
 <p role="status">{msg}</p></article></section>
}
