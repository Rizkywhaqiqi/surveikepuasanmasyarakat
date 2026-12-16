import {session} from '@/lib/auth';
import {context,metrics,quality,dec,fmt,monthlyTrendSql} from '@/lib/history';
import {monthlySeries,monthLabel,unitSeries,shareLabel,trendNote,unitNote,trendColor} from '@/lib/report-charts';
import {logoPng} from '@/lib/logo';
export const dynamic='force-dynamic';export const runtime='nodejs';export const maxDuration=60;
type Cell=string|number|null;type Row=Cell[];
const cell=(x:unknown)=>{let s=String(x??'');if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
const clean=(v:unknown)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/[^\u0020-\u007e\u00a0-\u00ff]/g,'?');
const number=(v:number|null)=>v===null?'—':dec(v);
function download(bytes:Uint8Array|string,type:string,name:string){return new Response(typeof bytes==='string'?bytes:new Uint8Array(bytes).buffer,{headers:{'Content-Type':type,'Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
export async function GET(req:Request){
 if(!await session())return new Response('Unauthorized',{status:401});
 const p=Object.fromEntries(new URL(req.url).searchParams);const format=p.format||'summary';if(!['summary','raw','pdf','full','xlsx'].includes(format))return new Response('Format tidak valid',{status:400});
 const c=await context(p);if(c.error)return new Response(c.error,{status:400});const m=await metrics(c);
 const period=c.start&&c.end?c.start+' s.d. '+new Date(Date.parse(c.end)-86400000).toISOString().slice(0,10):'Semua periode';
 const method=c.legacy?'Historis: bobot 0,111 per unsur x 25':'Deskriptif: bobot sama per kelompok, bukan IKM resmi';
 const category=c.legacy?quality(m.index):null;
 const summary:Row[]=[['Versi','SKM v.'+c.version],['Periode',period],['Unit',c.unit||'Semua layanan'],['Responden',m.total],['Jawaban lengkap',m.valid],['Indeks',m.index],['Mutu',category?.grade??'Deskriptif'],['Kinerja',category?.label??'Belum ditetapkan'],['Rata-rata unsur',m.avg],['Kritik dan saran',m.comments],['Metode',method]];
 const elements:Row[]=[['Unsur','Rata-rata','Konversi','NRR','Kategori'],...m.elements.map(e=>[e.name,e.mean,e.converted,e.mean===null?null:e.mean*(c.legacy?0.111:1/m.elements.length),c.legacy?quality(e.converted).label:'Deskriptif'])];
 const base='laporan-skm-v'+c.version+'-'+(c.start??'semua-periode');
 if(format==='summary')return download('\uFEFF'+[...summary,[],...elements].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv; charset=utf-8',base+'-ringkasan.csv');
 const questions=c.qs.filter(q=>q.type!=='text');
 const rawHeader:Row=['ID responden','Tanggal','Unit','Usia','Jenis kelamin','Pendidikan','Pekerjaan',...questions.map((q,i)=>'Q'+(i+1)+' ['+q.code+']'),'Skor'];
 const needRaw=['raw','full','xlsx'].includes(format);const records=needRaw?(await c.query("SELECT id,to_char(day,'YYYY-MM-DD') AS date,unit,age,gender,education,occupation,answers,score FROM scored ORDER BY day NULLS LAST,response_id")).rows:[];
 const raw:Row[]=records.map(r=>[r.id,r.date,r.unit,r.age,r.gender,c.labels('education',r.education),c.labels('occupation',r.occupation),...questions.map(q=>typeof r.answers?.[q.code]==='number'?r.answers[q.code]:null),r.score]);
 if(format==='raw')return download('\uFEFF'+[rawHeader,...raw].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv; charset=utf-8',base+'-data.csv');
 const demo=(await c.aggregate("SELECT v.kind,v.label,count(*)::int AS total FROM scored CROSS JOIN LATERAL (VALUES ('gender',gender),('education',education),('occupation',occupation),('address',address),('unit',unit),('age',CASE WHEN age IS NULL OR age<0 OR age>120 THEN 'Tidak valid / kosong' WHEN age<=20 THEN '<=20 tahun' WHEN age<=30 THEN '21-30 tahun' WHEN age<=40 THEN '31-40 tahun' WHEN age<=50 THEN '41-50 tahun' WHEN age<=60 THEN '51-60 tahun' ELSE '>60 tahun' END)) v(kind,label) GROUP BY 1,2 ORDER BY 1,3 DESC,2")).rows;
 const groups=[['gender','Jenis kelamin'],['age','Kelompok usia'],['education','Pendidikan'],['occupation','Pekerjaan'],['address','Domisili'],['unit','Unit pelayanan']];
 const demographics:Row[]=[['Kelompok','Kategori','Jumlah','Persentase (%)'],...groups.flatMap(([k,l])=>demo.filter(r=>r.kind===k).map(r=>[l,c.labels(k,String(r.label)),Number(r.total),m.total?Number(r.total)/m.total*100:0]))];
 const unitStats=(await c.aggregate("SELECT unit,e.key AS code,avg(CASE WHEN jsonb_typeof(e.value)='number' THEN (e.value #>> '{}')::numeric END)::float AS mean FROM scored CROSS JOIN LATERAL jsonb_each(answers) e WHERE score IS NOT NULL AND e.key=ANY($7::text[]) GROUP BY unit,e.key ORDER BY unit,e.key")).rows;
 const counts=(await c.aggregate("SELECT unit,count(*)::int AS total,count(*) FILTER(WHERE score IS NOT NULL)::int AS valid FROM scored GROUP BY unit ORDER BY unit")).rows;
 const units:Row[]=[['Unit','Responden','Jawaban lengkap','Indeks'],...counts.map(r=>{const map=new Map(unitStats.filter(x=>x.unit===r.unit).map(x=>[String(x.code),Number(x.mean)]));const groups=c.scoring.map(g=>g.codes.every(k=>map.has(k))?g.codes.reduce((s,k)=>s+(map.get(k)??0),0)/g.codes.length:null);const ix=groups.length&&groups.every(g=>g!==null)?groups.reduce<number>((s,g)=>s+(g??0),0)/groups.length*25*(c.legacy?groups.length*.111:1):null;return [r.unit,r.total,r.valid,ix]})];
 const feedback:Row[]=format==='xlsx'?(await c.query("SELECT id,to_char(day,'YYYY-MM-DD') AS date,unit,score,comment FROM scored WHERE nullif(btrim(comment),'') IS NOT NULL ORDER BY day DESC NULLS LAST,response_id DESC")).rows.map(r=>[r.id,r.date,r.unit,r.score,r.comment]):[];
 const dictionary:Row[]=[['Kolom','Kode','Kelompok','Pertanyaan'],...questions.map((q,i)=>['Q'+(i+1),q.code,q.group,q.text])];
 if(format==='xlsx'){const {default:ExcelJS}=await import('exceljs');const book=new ExcelJS.Workbook();book.creator='RSUD Sultan Muhammad Jamaludin I';function sheet(name:string,rows:Row[]){const s=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1}]});s.addRows(rows);s.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};s.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176B46'}};s.columns.forEach((col,i)=>{col.width=i===0?32:22});s.eachRow((r,i)=>{r.eachCell(cell=>{cell.alignment={vertical:'top',wrapText:true};if(typeof cell.value==='number')cell.numFmt=Number.isInteger(cell.value)?'0':'0.00';if(i>1&&i%2===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF0F5F1'}}})});return s}
 sheet('Ringkasan',[['Indikator','Nilai'],...summary]);sheet('Analisis unsur',elements);sheet('Demografi',demographics);sheet('Unit pelayanan',units);sheet('Data mentah',[rawHeader,...raw]);const fb=sheet('Kritik dan saran',[['ID','Tanggal','Unit','Skor','Masukan'],...feedback]);fb.getColumn(5).width=85;const dict=sheet('Kamus pertanyaan',dictionary);dict.getColumn(4).width=90;
 return download(new Uint8Array(await book.xlsx.writeBuffer()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',base+'.xlsx')}
 const monthly=monthlySeries((await c.aggregate(monthlyTrendSql)).rows.map(r=>({label:String(r.label),total:Number(r.total)})));
 const mix=unitSeries(demo.filter(r=>r.kind==='unit').map(r=>({label:String(r.label),total:Number(r.total)})));
 const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');const pdf=await PDFDocument.create();pdf.setTitle('Laporan Indeks Kepuasan Masyarakat');const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);const green=rgb(.09,.36,.24),ink=rgb(.12,.18,.15),muted=rgb(.35,.42,.38),line=rgb(.88,.92,.89);let page=pdf.addPage([595.28,841.89]),y=0;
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
 header();text('LAPORAN INDEKS KEPUASAN MASYARAKAT',36,y,16,true,green);y-=24;paragraph('SKM v.'+c.version+' | '+period+' | '+(c.unit||'Semua unit pelayanan'));ensure(100);page.drawRectangle({x:36,y:y-90,width:523,height:90,color:green});text(c.legacy?'NILAI IKM HISTORIS':'INDEKS DESKRIPTIF',50,y-20,10,true,rgb(1,1,1));text(number(m.index),50,y-55,30,true,rgb(1,1,1));text(category?('Mutu '+category.grade+' | '+category.label):'Metode resmi belum ditetapkan',250,y-48,12,true,rgb(1,1,1));y-=106;
 table([['Indikator','Nilai'],['Total responden',m.total],['Jawaban lengkap',m.valid],['Rata-rata unsur',m.avg],['Kritik dan saran',m.comments]],[300,223]);paragraph(method);
 // Vector charts stay sharp when printed; existing detail tables are retained.
 next();section('Grafik survei');paragraph('SKM v.'+c.version+' | '+period+' | '+(c.unit||'Semua unit pelayanan'));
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
 section('Distribusi unit pelayanan');paragraph(unitNote,9);
 if(!mix.length)paragraph('Belum ada data pada filter ini.');
 else {
  ensure(38);
  let x=36;const area=page.getWidth()-72;
  mix.forEach(r=>{const width=area*r.share;page.drawRectangle({x,y:y-14,width,height:14,color:chartColor(r.color)});x+=width});
  y-=31;
  for(const r of mix){
   const lines=wrap(r.label,350,9),height=lines.length*13+7;
   ensure(height);
   page.drawRectangle({x:36,y:y-1,width:8,height:8,color:chartColor(r.color)});
   lines.forEach((l,i)=>text(l,51,y-i*13,9));
   const value=fmt(r.total)+' | '+shareLabel(r.share);
   text(value,page.getWidth()-36-bold.widthOfTextAtSize(value,9),y,9,true);
   y-=height;
  }
 }
 section('Analisis unsur pelayanan');table(elements,[229,70,72,70,82],8);const low=m.elements.filter(e=>e.mean!==null).sort((a,b)=>(a.mean??0)-(b.mean??0))[0];if(low)paragraph('Prioritas evaluasi: '+low.name+' (rata-rata '+dec(low.mean)+').');
 for(const [k,l] of groups){section(l);table([['Kategori','Jumlah','Persentase (%)'],...demo.filter(r=>r.kind===k).map(r=>[c.labels(k,String(r.label)),Number(r.total),m.total?Number(r.total)/m.total*100:0])],[303,100,120])}
 section('Rekap unit pelayanan');table(units,[235,95,105,88],8);paragraph('Masukan tertulis: '+fmt(m.comments)+'. Isi komentar tersedia pada export Excel internal; tidak disertakan pada PDF untuk menjaga kerahasiaan.');
 if(format==='full'){next(true);section('Lampiran data mentah');paragraph('Kolom Q mengikuti urutan kuesioner versi terpilih. Nama, kontak dan komentar tidak disertakan.');const per=12;for(let offset=0;offset<questions.length;offset+=per){if(offset)next(true);const subset=questions.slice(offset,offset+per);section('Jawaban Q'+(offset+1)+' - Q'+(offset+subset.length));const fixed=[75,85,160];const remaining=(page.getWidth()-72-fixed.reduce((a,b)=>a+b,0))/Math.max(1,subset.length);table([['ID','Tanggal','Unit',...subset.map((_,i)=>'Q'+(offset+i+1))],...records.map(r=>[r.id,r.date,r.unit,...subset.map(q=>typeof r.answers?.[q.code]==='number'?r.answers[q.code]:null)])],[...fixed,...subset.map(()=>remaining)],8)}next();section('Kamus pertanyaan');table(dictionary,[48,75,115,285],8)}
 const pages=pdf.getPages();pages.forEach((p,i)=>{page=p;rule(38);text('RSUD Sultan Muhammad Jamaludin I | SKM v.'+c.version,36,23,8,false,muted);text((i+1)+' / '+pages.length,p.getWidth()-85,23,8,false,muted)});
 return download(await pdf.save(),'application/pdf',base+(format==='full'?'-lengkap':'-ringkas')+'.pdf')
}