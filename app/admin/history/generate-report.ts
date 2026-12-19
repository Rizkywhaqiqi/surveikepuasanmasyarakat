import {questionStats,type Distribution} from '@/lib/question-stats';
import {monthlySeries,monthLabel,unitSeries,shareLabel,trendNote,unitNote,trendColor} from '@/lib/report-charts';
type Cell=string|number|null;type Row=Cell[];
type Question={code:string;text:string;group:string;type:string};
type Metric={name:string;mean:number|null;converted:number|null};
type Payload={heat?:{unit:string,elements:(number|null)[]}[];distribution?:Distribution;service?:string;hierarchy?:boolean;format:string;version:number;legacy:boolean;unit:string;period:string;method:string;category:{grade:string;label:string}|null;m:{index:number|null;avg:number|null;total:number;valid:number;comments:number;elements:Metric[]};summary:Row[];elements:Row[];base:string;questions:Question[];rawHeader:Row;records:{id:string;date:string;unit:string;service_type?:string;answers:Record<string,number>}[];raw:Row[];demo:{kind:string;label:string;total:number}[];groups:string[][];demographics:Row[];units:Row[];services?:Row[];feedback:Row[];dictionary:Row[];monthly:{label:string;total:number}[]};
const fmt=(n:number)=>new Intl.NumberFormat('id-ID').format(n);
const dec=(n:number|null)=>n===null?'—':n.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});
const clean=(v:unknown)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/[^\u0020-\u007e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g,'?');
const number=(v:number|null)=>v===null?'—':dec(v);
const logoPng='data:image/png;base64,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';
function download(bytes:Uint8Array,type:string,name:string){const blob=new Blob([new Uint8Array(bytes).buffer],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
const reportTitle='LAPORAN SURVEI KEPUASAN MASYARAKAT';
function serviceDates(period:string){
 const custom=period.match(/^Periode (.+) sampai (.+)$/i);
 if(custom)return custom[1]===custom[2]?custom[1]:custom[1]+' – '+custom[2];
 const year=Number(period.match(/\b(\d{4})$/)?.[1]);
 if(!year)return period;
 const months='Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
 const [kind,value]=period.split(' ');
 const length=({Tahun:12,Semester:6,Triwulan:3,Bulan:1} as Record<string,number>)[kind];
 const first=kind==='Tahun'?0:kind==='Bulan'?months.indexOf(value):['I','II','III','IV'].indexOf(value)*length;
 if(!length||first<0||first+length>12)return period;
 const last=first+length-1,day=new Date(Date.UTC(year,last+1,0)).getUTCDate();
 return '1 '+months[first]+' '+year+' – '+day+' '+months[last]+' '+year;
}
export async function generate(data:Payload,others:Payload[]=[]){
 const list=[data,...others],multi=list.length>1;
 const combined:Row[]=[['Versi','Pengisian','Lengkap untuk indeks','Masukan','Periode pelayanan'],...list.map(d=>['SKM v.'+d.version,d.m.total,d.m.valid,d.m.comments,d.period]),['Total',list.reduce((n,d)=>n+d.m.total,0),list.reduce((n,d)=>n+d.m.valid,0),list.reduce((n,d)=>n+d.m.comments,0),data.period]];
 if(multi&&data.format!=='xlsx'){
  const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica);
  let page=doc.addPage(),y=774;
  const line=(t:string,size=11)=>{if(y<55){page=doc.addPage();y=774}page.drawText(clean(t),{x:40,y,size,font,color:rgb(.07,.27,.2)});y-=24};
  line('RSUD Sultan Muhammad Jamaludin I',14);line(reportTitle,16);line(data.period.toUpperCase());line('Tanggal pelayanan '+serviceDates(data.period));line('Indeks dihitung terpisah untuk setiap kuesioner.');
  for(const [i,r] of combined.slice(1).entries())line((i===list.length?'Total':'Kuesioner '+(i+1))+'   |   '+r[1]+' pengisian   |   '+r[2]+' lengkap untuk indeks   |   '+r[3]+' masukan');
  for(const [i,d] of list.entries()){const part=await PDFDocument.load(await render(d,undefined,'Kuesioner '+(i+1)+' | '));for(const page of await doc.copyPages(part,part.getPageIndices()))doc.addPage(page)}
  return download(await doc.save(),'application/pdf','Laporan-SKM-gabungan-'+data.period+'.pdf')
 }
 if(data.format==='xlsx'){
  const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();
  if(multi){const sheet=book.addWorksheet('Ringkasan gabungan');sheet.addRows(combined);sheet.getRow(1).font={bold:true};sheet.columns.forEach(c=>c.width=28);sheet.getColumn(5).width=50;}
  for(const d of list)await render(d,book,multi?'v'+d.version+' ':'');
  return download(new Uint8Array(await book.xlsx.writeBuffer()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',(multi?'SKM-lintas-versi-'+data.period:data.base)+'.xlsx')
 }
 return download(await render(data),'application/pdf',data.base+(data.format==='full'?'-lengkap':'-ringkas')+'.pdf')
}
async function render(data:Payload,workbook?:import('exceljs').Workbook,prefix=''):Promise<Uint8Array>{const {format,version,legacy,unit,period,method,category,m,summary,elements,base,questions,rawHeader,records,raw,demo:sourceDemo,groups,demographics,units,feedback,dictionary}=data;
// Accept both the historical labels and the compact labels returned by the Worker.
const ageBands=[
 ['≤20','20 tahun ke bawah'],['21–30','21–30 tahun'],['31–40','31–40 tahun'],
 ['41–50','41–50 tahun'],['51–60','51–60 tahun'],['>60','Di atas 60 tahun']
]
const ageBand=(label:string)=>ageBands.findIndex(([key])=>key===label.toLowerCase().replace(/tahun|\s/g,'').replace('<=','≤').replace(/[-—]/g,'–'))
const ages=sourceDemo.filter(r=>r.kind==='age').map(r=>({...r,rank:ageBand(r.label)}))
 .sort((a,b)=>(a.rank<0?Infinity:a.rank)-(b.rank<0?Infinity:b.rank))
 .map(r=>({...r,label:ageBands[r.rank]?.[1]??r.label}))
const demo=[...sourceDemo.filter(r=>r.kind!=='age'),...ages]
const stats=questionStats(questions,data.distribution,version);
const c={version,legacy,unit,labels:(_kind:string,value:string)=>value};
 if(format==='xlsx'){const book=workbook!;book.creator='RSUD Sultan Muhammad Jamaludin I';function sheet(name:string,rows:Row[]){const s=book.addWorksheet(prefix+name,{views:[{state:'frozen',ySplit:1}]});s.addRows(rows);s.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};s.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176B46'}};s.columns.forEach((col,i)=>{col.width=i===0?32:22});s.eachRow((r,i)=>{r.eachCell(cell=>{cell.alignment={vertical:'top',wrapText:true};if(typeof cell.value==='number')cell.numFmt=Number.isInteger(cell.value)?'0':'0.00';if(i>1&&i%2===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF0F5F1'}}})});return s}
 sheet('Ringkasan',[['Indikator','Nilai'],...summary]);sheet('Analisis unsur',elements);sheet('Demografi',demographics);sheet('Unit pelayanan',units);if(data.hierarchy&&data.services)sheet('Jenis layanan',data.services);
 const analysis:Row[]=[['Kolom','Bagian','Pertanyaan','Skala','Valid','Kosong / tidak valid','Rata-rata'],...stats.map(q=>[q.column,q.category,q.text,'1-'+q.scale,q.answered,m.total-q.answered,q.mean])];
 sheet('Per pertanyaan',analysis).getColumn(3).width=68;
 for(const category of new Set(stats.map(q=>q.category))){
  const rows:Row[]=[['Kolom','Pertanyaan','Nilai','Jumlah','% dari jawaban valid']];
  for(const q of stats.filter(q=>q.category===category))q.counts.forEach((n,i)=>rows.push([q.column,q.text,i+1,n,q.answered?n*100/q.answered:null]));
  sheet(category,rows).getColumn(2).width=65;
 }
 if(data.heat)sheet('Peta nilai',[['Instalasi',...m.elements.map(e=>e.name)],...data.heat.map(u=>[u.unit,...u.elements])]).eachRow((r,i)=>{if(i>1)r.eachCell((c,j)=>{if(j>1&&typeof c.value==='number')c.fill={type:'pattern',pattern:'solid',fgColor:{argb:c.value>=3.5?'FFCCE5CF':c.value>=3?'FFF3E7BC':'FFF3CEBF'}}})})
 sheet('Data mentah',[rawHeader,...raw]);
 const fb=sheet('Kritik dan saran',data.hierarchy?[['ID','Tanggal pelayanan','Unit','Jenis layanan','Skor','Masukan'],...feedback]:[['ID','Tanggal pelayanan','Unit','Skor','Masukan'],...feedback.map(r=>r.filter((_,i)=>i!==3))]);fb.getColumn(data.hierarchy?6:5).width=85;const dict=sheet('Kamus pertanyaan',dictionary);dict.getColumn(4).width=90;
 const chartSheet=book.addWorksheet(prefix+'Grafik biodata');chartSheet.columns=Array.from({length:12},()=>({width:12}));let chartRow=0;
 for(const [key,label] of groups){const rows=demo.filter(r=>r.kind===key);if(!rows.length)continue;
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=100+rows.length*42;const ctx=canvas.getContext('2d');if(!ctx)continue;
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#153D3B';ctx.font='bold 24px sans-serif';ctx.fillText(label,24,37);ctx.font='16px sans-serif';
  rows.forEach((r,i)=>{const y=75+i*42,p=m.total?Math.min(1,r.total/m.total):0;ctx.fillStyle='#153D3B';ctx.fillText(r.label,24,y,300);ctx.fillStyle='#E6F4EF';ctx.fillRect(340,y-16,450,20);ctx.fillStyle='#12665D';ctx.fillRect(340,y-16,450*p,20);ctx.fillStyle='#153D3B';ctx.fillText(fmt(r.total)+' | '+shareLabel(p),810,y,165)});
  const image=book.addImage({base64:canvas.toDataURL('image/png'),extension:'png'});chartSheet.addImage(image,{tl:{col:0,row:chartRow},ext:{width:850,height:canvas.height*.85}});chartRow+=Math.ceil(canvas.height*.85/20)+2;
 }
 return new Uint8Array()}
 const monthly=monthlySeries(data.monthly);
 const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');const pdf=await PDFDocument.create();pdf.setTitle('Laporan Survei Kepuasan Masyarakat - '+period);const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);const green=rgb(.09,.36,.24),ink=rgb(.12,.18,.15),muted=rgb(.35,.42,.38),line=rgb(.88,.92,.89);let page=pdf.addPage([595.28,841.89]),y=0;
 const text=(v:unknown,x:number,at:number,size=10,b=false,color=ink)=>page.drawText(clean(v),{x,y:at,size,font:b?bold:font,color});
 const rule=(at:number)=>page.drawLine({start:{x:36,y:at},end:{x:page.getWidth()-36,y:at},thickness:.6,color:line});
 let logo:Awaited<ReturnType<typeof pdf.embedPng>>|undefined;try{logo=await pdf.embedPng(logoPng)}catch{/* logo optional */}
 function header(){const w=page.getWidth(),h=page.getHeight();if(logo)page.drawImage(logo,{x:36,y:h-78,width:33,height:40});text('PEMERINTAH KABUPATEN KAYONG UTARA',78,h-47,10,true,green);text('RSUD Sultan Muhammad Jamaludin I',78,h-64,14,true);page.drawLine({start:{x:36,y:h-88},end:{x:w-36,y:h-88},thickness:2,color:green});y=h-109}
 function next(landscape=false){page=pdf.addPage(landscape?[841.89,595.28]:[595.28,841.89]);header()}
 function ensure(height:number){if(y-height<48)next(page.getWidth()>page.getHeight())}
 function wrap(v:unknown,width:number,size=9,b=false){const words=clean(v).split(/\s+/),out:string[]=[];let s='';for(let word of words){while((b?bold:font).widthOfTextAtSize(word,size)>width&&word.length>1){let cut=word.length-1;while(cut>1&&(b?bold:font).widthOfTextAtSize(word.slice(0,cut),size)>width)cut--;if(s){out.push(s);s=''}out.push(word.slice(0,cut));word=word.slice(cut)}const a=s?s+' '+word:word;if((b?bold:font).widthOfTextAtSize(a,size)>width&&s){out.push(s);s=word}else s=a}if(s)out.push(s);return out.length?out:['']}
 function paragraph(v:unknown,size=10){const lines=wrap(v,page.getWidth()-72,size);for(const l of lines){ensure(size+5);text(l,36,y,size);y-=size+5}y-=5}
 function section(v:string){ensure(55);y-=10;text(v,36,y,13,true,green);y-=19}
 function table(rows:Row[],widths:number[],size=9){const width=widths.reduce((a,b)=>a+b,0);const render=(r:Row,head=false)=>{const lines=r.map((v,i)=>wrap(typeof v==='number'?(Number.isInteger(v)?fmt(v):dec(v)):v,widths[i]-12,size,head));const h=Math.max(22,...lines.map(l=>l.length*(size+3)+10));if(!head&&y-h<48){next(page.getWidth()>page.getHeight());render(rows[0],true)}if(head)page.drawRectangle({x:36,y:y-h,width,height:h,color:green});let x=36;lines.forEach((ls,i)=>{ls.forEach((l,j)=>text(l,x+6,y-size-5-j*(size+3),size,head,head?rgb(1,1,1):ink));x+=widths[i]});y-=h;rule(y)};ensure(50);rows.forEach((r,i)=>render(r,i===0));y-=12}
 header();text(reportTitle,36,y,16,true,green);y-=22;for(const titleLine of wrap(/^Periode /i.test(period)?'PERIODE KHUSUS':period.toUpperCase(),page.getWidth()-72,15,true)){text(titleLine,36,y,15,true,green);y-=20}y-=4;paragraph(prefix+'Tanggal pelayanan '+serviceDates(period)+' | '+(c.unit||'Semua unit pelayanan')+(data.service?' / '+data.service:''));ensure(100);page.drawRectangle({x:36,y:y-90,width:523,height:90,color:green});text(c.legacy?'NILAI IKM HISTORIS':'INDEKS DESKRIPTIF',50,y-20,10,true,rgb(1,1,1));text(number(m.index),50,y-55,30,true,rgb(1,1,1));text(category?('Mutu '+category.grade+' | '+category.label):'Metode resmi belum ditetapkan',250,y-48,12,true,rgb(1,1,1));y-=106;
 table([['Indikator','Nilai'],['Total responden',m.total],['Lengkap untuk indeks',m.valid],['Rata-rata unsur',m.avg],['Kritik dan saran',m.comments]],[300,223]);paragraph(method);
 if(format==='publication'){paragraph('Terima kasih atas partisipasi Anda dalam meningkatkan mutu pelayanan RSUD.');return pdf.save()}
 section(c.legacy?'IKM per unit pelayanan':'Indeks deskriptif per unit pelayanan');
 table([['Unit pelayanan','Responden','Lengkap untuk indeks',c.legacy?'IKM':'Indeks'],...units.slice(1)],[235,95,105,88],8);if(data.services&&data.services.length>1){section('Indeks per jenis layanan');table(data.services,[140,155,75,85,68],8);}
 // Vector charts stay sharp when printed; existing detail tables are retained.
 next();section('Grafik survei');paragraph(period+' | '+(c.unit||'Semua unit pelayanan'));
 const chartColor=(hex:string)=>rgb(Number.parseInt(hex.slice(1,3),16)/255,Number.parseInt(hex.slice(3,5),16)/255,Number.parseInt(hex.slice(5,7),16)/255);
 section('Tren responden bulanan');paragraph(trendNote,9);
 if(!monthly.length)paragraph('Belum ada data pada filter ini.');
 else {
  ensure(132);
  const area=page.getWidth()-72,step=area/Math.max(4,monthly.length),max=Math.max(...monthly.map(r=>r.total));
  const floor=y-96;
  rule(floor);
  monthly.forEach((r,i)=>{
   const center=36+step*(i+.5),width=Math.min(52,step*.58),height=74*r.total/max;
   page.drawRectangle({x:center-width/2,y:floor,width,height,color:chartColor(trendColor)});
   const count=fmt(r.total),label=monthLabel(r.label);
   text(count,center-bold.widthOfTextAtSize(count,8)/2,floor+height+5,8,true);
   text(label,center-font.widthOfTextAtSize(label,8)/2,floor-13,8,false,muted);
  });
  y=floor-27;
 }
 const piePalette=['#12665D','#D5A234','#5384B0','#E98178','#72AE9A','#8464A5','#667A8C','#D09A68','#5B8D54','#B65A79','#8D9DAA','#B8B16A'];
 function pie(title:string,rows:{label:string,total:number}[],multiple=false){
  const valid=rows.filter(r=>Number.isFinite(r.total)&&r.total>0);
  const total=valid.reduce((n,r)=>n+r.total,0);
  if(!total){section(title);paragraph('Belum ada data pada filter ini.',9);return}
  const legend=valid.map((r,i)=>({r,color:chartColor(piePalette[i%piePalette.length]),lines:wrap(r.label,196,9)}));
  const legendHeight=legend.reduce((n,r)=>n+Math.max(24,r.lines.length*12+13),0);
  // Keep each pie together with at least the first legend entries; paginate longer legends.
  ensure(230);section(title);
  if(multiple)paragraph('Persentase irisan berdasarkan total pilihan, bukan total responden.',9);
  const cx=132,cy=y-88,radius=74;
  let theta=Math.PI/2;
  for(let i=0;i<valid.length;i++){
   const r=valid[i],arc=r.total/total*Math.PI*2;
   if(arc>=Math.PI*2-1e-8){page.drawCircle({x:cx,y:cy,size:radius,color:legend[i].color});theta+=arc;continue}
   // Vector wedges, subdivided into short chords for reliable PDF rendering.
   const steps=Math.max(2,Math.ceil(arc/(Math.PI/90)));
   const points=Array.from({length:steps+1},(_,j)=>{const t=theta+arc*j/steps;return [cx+radius*Math.cos(t),cy+radius*Math.sin(t)]});
   // drawSvgPath uses SVG coordinates (positive Y downward).
   const path='M 0 0 '+points.map(([x,yy])=>'L '+(x-cx).toFixed(4)+' '+(cy-yy).toFixed(4)).join(' ')+' Z';
   page.drawSvgPath(path,{x:cx,y:cy,color:legend[i].color,borderColor:rgb(1,1,1),borderWidth:.6});
   theta+=arc;
  }
  let ly=y-5;
  for(let i=0;i<legend.length;i++){
   const item=legend[i],height=Math.max(24,item.lines.length*12+13);
   if(ly-height<48){next();section(title+' (lanjutan)');ly=y-5}
   page.drawRectangle({x:224,y:ly-2,width:9,height:9,color:item.color});
   item.lines.forEach((line,i)=>text(line,240,ly-i*12,9));
   const value=fmt(item.r.total)+' | '+shareLabel(item.r.total/total);
   text(value,240,ly-item.lines.length*12,9,true);
   ly-=height;
  }
  y=legendHeight<=y-53?Math.min(y-174,ly-10):ly-10;
  y=Math.max(48,y);
 }
 section('Distribusi unit pelayanan');paragraph('Proporsi berdasarkan jumlah pengisian per unit.',9);
 pie('Proporsi unit pelayanan',demo.filter(r=>r.kind==='unit'));
 next();section('Profil responden');paragraph('Diagram lingkaran berdasarkan periode dan unit pelayanan terpilih. Jumlah dan persentase disajikan pada legenda. Untuk pilihan ganda, persentase irisan menggunakan total pilihan.',9);
 for(const [key,label] of groups){
  if(key==='unit')continue;
  const rows=demo.filter(r=>r.kind===key);
  if(key!=='age')rows.sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'id'));
  pie(label,rows,label.includes('(pilihan ganda)'));
 }
 section('Analisis unsur pelayanan');table(elements,[229,70,72,70,82],8);const low=m.elements.filter(e=>e.mean!==null).sort((a,b)=>(a.mean??0)-(b.mean??0))[0];if(low)paragraph('Prioritas evaluasi: '+low.name+' (rata-rata '+dec(low.mean)+').');
 next();section('Analisis per pertanyaan');paragraph('Setiap nilai diikuti jumlah jawaban valid. Rata-rata dihitung per pertanyaan. Hanya jawaban kepuasan lengkap yang masuk indeks.');
 for(const category of new Set(stats.map(q=>q.category))){
  section(category+(category==='Kepuasan'?'':' (di luar indeks)'));
  const rows:Row[]=[['Kolom','Pertanyaan','Valid','Rerata','Nilai : jumlah']];
  for(const q of stats.filter(q=>q.category===category))rows.push([q.column,q.text,q.answered,q.mean===null?'-':dec(q.mean)+' / '+q.scale,q.counts.map((n,i)=>(i+1)+': '+n).join(' | ')]);
  table(rows,[45,231,45,65,137],8);
 }
 for(const [k,l] of groups){section(l);table([['Kategori','Jumlah','Persentase (%)'],...demo.filter(r=>r.kind===k).map(r=>[c.labels(k,String(r.label)),Number(r.total),m.total?Number(r.total)/m.total*100:0])],[303,100,120])}
 paragraph('Masukan tertulis: '+fmt(m.comments)+'. Isi komentar tersedia pada export Excel internal; tidak disertakan pada PDF untuk menjaga kerahasiaan.');
 if(format==='full'&&data.heat){
 for(let j=0;j<m.elements.length;j+=8){
 next(true);section('Peta nilai unsur per instalasi | skala 1-4')
 const cols=m.elements.slice(j,j+8)
 table([['Instalasi',...cols.map(e=>e.name)],...data.heat.map(u=>[u.unit,...u.elements.slice(j,j+8)])],[200,...cols.map(()=>550/cols.length)],8)
 }}
 if(format==='full'){next(true);section('Lampiran data mentah');paragraph('Kolom Q mengikuti urutan kuesioner terpilih. Nama, kontak dan komentar tidak disertakan.');const per=12;for(let offset=0;offset<questions.length;offset+=per){if(offset)next(true);const subset=questions.slice(offset,offset+per);section('Jawaban Q'+(offset+1)+' - Q'+(offset+subset.length));const fixed=[75,85,160];const remaining=(page.getWidth()-72-fixed.reduce((a,b)=>a+b,0))/Math.max(1,subset.length);table([['ID','Tanggal','Unit',...subset.map((_,i)=>'Q'+(offset+i+1))],...records.map(r=>[r.id,r.date,r.service_type?r.unit+' / '+r.service_type:r.unit,...subset.map(q=>typeof r.answers?.[q.code]==='number'?r.answers[q.code]:null)])],[...fixed,...subset.map(()=>remaining)],8)}next();section('Kamus pertanyaan');table(dictionary,[48,75,115,285],8)}
 const pages=pdf.getPages();pages.forEach((p,i)=>{page=p;rule(38);text('RSUD Sultan Muhammad Jamaludin I | Survei Kepuasan Masyarakat',36,23,8,false,muted);text((i+1)+' / '+pages.length,p.getWidth()-85,23,8,false,muted)});
 return pdf.save()
}
