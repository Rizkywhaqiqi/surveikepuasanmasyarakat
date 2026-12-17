import {permitted} from '@/lib/limit';
import {identity} from '@/lib/auth';
import {context,metrics,quality,dec,fmt,monthlyTrendSql} from '@/lib/history';
export const dynamic='force-dynamic';export const runtime='nodejs';export const maxDuration=60;
type Cell=string|number|null;type Row=Cell[];
const cell=(x:unknown)=>{let s=String(x??'');if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
function download(bytes:Uint8Array|string,type:string,name:string){return new Response(typeof bytes==='string'?bytes:new Uint8Array(bytes).buffer,{headers:{'Content-Type':type,'Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
export async function GET(req:Request){
 const account=await identity();if(!account)return new Response('Unauthorized',{status:401});
 if(!await permitted(req,'REPORT_LIMITER'))return new Response('Terlalu banyak permintaan',{status:429});
 const p=Object.fromEntries(new URL(req.url).searchParams);const format=p.format||'summary';if(!['summary','raw','pdf','full','xlsx'].includes(format))return new Response('Format tidak valid',{status:400});
 let c=await context(p);if(c.error)return new Response(c.error,{status:400}); const questions=c.qs.filter(q=>q.type!=='text');
 const rawHeader:Row=['ID responden','Tanggal','Unit','Usia','Jenis kelamin','Pendidikan','Pekerjaan',...questions.map((q,i)=>'Q'+(i+1)+' ['+q.code+']'),'Skor'];

 const pageSize=500;
 const part=p.part||'';
 let snapshot=p.snapshot||'';
 if(part){if(!/^\d{1,19}$/.test(snapshot)||BigInt(snapshot)>9223372036854775807n)return new Response('Snapshot tidak valid',{status:400});}
 else{snapshot=String((await c.query('SELECT coalesce(max(response_id),0)::text AS snapshot FROM filtered')).rows[0].snapshot);c=await context({...p,snapshot});}
 if(part==='records'||part==='feedback'){
  if(!['raw','full','xlsx'].includes(format)||part==='feedback'&&format!=='xlsx')return new Response('Format tidak valid',{status:400});
  const cursor=p.cursor||'0';if(!/^\d{1,19}$/.test(cursor)||BigInt(cursor)>9223372036854775807n)return new Response('Cursor tidak valid',{status:400});
  const feedbackPart=part==='feedback';
  const result=await c.query(feedbackPart?"SELECT id,response_id::text AS cursor,to_char(day,'YYYY-MM-DD') AS date,unit,score,comment FROM scored WHERE nullif(btrim(comment),'') IS NOT NULL AND response_id>$8::bigint ORDER BY response_id LIMIT $9":"SELECT id,response_id::text AS cursor,to_char(day,'YYYY-MM-DD') AS date,unit,age,gender,education,occupation,answers,score FROM scored WHERE response_id>$8::bigint ORDER BY response_id LIMIT $9",[cursor,pageSize]);
  const rows=result.rows.map(r=>feedbackPart?[r.id,r.date,r.unit,r.score,r.comment]:format==='full'?{id:r.id,date:r.date,unit:r.unit,answers:Object.fromEntries(questions.map(q=>[q.code,r.answers?.[q.code]??null]))}:[r.id,r.date,r.unit,r.age,r.gender,c.labels('education',r.education),c.labels('occupation',r.occupation),...questions.map(q=>typeof r.answers?.[q.code]==='number'?r.answers[q.code]:null),r.score]);
  return Response.json({rows,next:rows.length===pageSize?result.rows.at(-1).cursor:null},{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }

 const base='laporan-skm-v'+c.version+'-'+(c.start??'semua-periode');
 if(format==='raw')return Response.json({base,rawHeader,snapshot},{headers:{'Cache-Control':'private, no-store'}});
 const m=await metrics(c);
 const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
 const humanDate=(iso:string)=>{const [y,m,d]=iso.split('-').map(Number);return d+' '+monthNames[m-1]+' '+y};
 const endInclusive=c.end?new Date(Date.parse(c.end)-86400000).toISOString().slice(0,10):null;
 const period=c.period==='s1'?'Semester I Tahun '+c.year:c.period==='s2'?'Semester II Tahun '+c.year:/^q[1-4]$/.test(c.period)?'Triwulan '+['I','II','III','IV'][Number(c.period[1])-1]+' Tahun '+c.year:c.period==='month'?'Bulan '+monthNames[c.month-1]+' Tahun '+c.year:c.period==='year'?'Tahun '+c.year:c.period==='custom'&&c.start&&endInclusive?'Periode '+humanDate(c.start)+' sampai '+humanDate(endInclusive):'Seluruh Periode';
 const method=c.legacy?'Historis: bobot 0,111 per unsur x 25':'Deskriptif: bobot sama per kelompok, bukan IKM resmi';
 const category=c.legacy?quality(m.index):null;
 const summary:Row[]=[['Versi','SKM v.'+c.version],['Periode',period],['Unit',c.unit||'Semua layanan'],['Responden',m.total],['Jawaban lengkap',m.valid],['Indeks',m.index],['Mutu',category?.grade??'Deskriptif'],['Kinerja',category?.label??'Belum ditetapkan'],['Rata-rata unsur',m.avg],['Kritik dan saran',m.comments],['Metode',method]];
 const elements:Row[]=[['Unsur','Rata-rata','Konversi','NRR','Kategori'],...m.elements.map(e=>[e.name,e.mean,e.converted,e.mean===null?null:e.mean*(c.legacy?0.111:1/m.elements.length),c.legacy?quality(e.converted).label:'Deskriptif'])];

 if(format==='summary')return download('\uFEFF'+[...summary,[],...elements].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv; charset=utf-8',base+'-ringkasan.csv');

 const demo=(await c.aggregate("SELECT v.kind,v.label,count(*)::int AS total FROM scored CROSS JOIN LATERAL (VALUES ('gender',gender),('education',education),('occupation',occupation),('address',address),('unit',unit),('age',CASE WHEN age IS NULL OR age<0 OR age>120 THEN 'Tidak valid / kosong' WHEN age<=20 THEN '<=20 tahun' WHEN age<=30 THEN '21-30 tahun' WHEN age<=40 THEN '31-40 tahun' WHEN age<=50 THEN '41-50 tahun' WHEN age<=60 THEN '51-60 tahun' ELSE '>60 tahun' END)) v(kind,label) GROUP BY 1,2 ORDER BY 1,3 DESC,2")).rows;
 const groups=[['gender','Jenis kelamin'],['age','Kelompok usia'],['education','Pendidikan'],['occupation','Pekerjaan'],['address','Domisili'],['unit','Unit pelayanan']];
 const extra=c.legacy?[]:c.bio.filter(f=>f.visible&&['select','radio','multiselect'].includes(f.type)&&!['unit','age','gender','address','education','occupation','name','email','phone','service_date','nik','no_rm','medical_record_number'].includes(f.key));
 // Aggregate configured choices only. No free text or identifying values enter charts.
 if(extra.length){
  const fields=extra.map(f=>({key:f.key,options:f.options.map(o=>o.value)}));
  const result=await c.query("SELECT f.key AS kind,coalesce(o.value,'Tidak diisi') AS label,count(*)::int AS total FROM scored CROSS JOIN LATERAL jsonb_to_recordset($8::jsonb) AS f(key text,options jsonb) LEFT JOIN LATERAL (SELECT DISTINCT v.value FROM jsonb_array_elements_text(CASE jsonb_typeof(profile->f.key) WHEN 'array' THEN profile->f.key WHEN 'string' THEN jsonb_build_array(profile->f.key) ELSE '[]'::jsonb END) v(value) WHERE f.options ? v.value) o ON true GROUP BY 1,2 ORDER BY 1,3 DESC,2",[JSON.stringify(fields)]);
  demo.push(...result.rows);
  groups.push(...extra.map(f=>[f.key,f.label+(f.type==='multiselect'?' (pilihan ganda)':'')]));
 }
 if(!c.legacy){for(const key of ['gender','address']){if(!c.bio.some(f=>f.key===key&&f.visible)){const i=groups.findIndex(g=>g[0]===key);if(i>=0)groups.splice(i,1)}}}

 if(account.role==='viewer'){const i=groups.findIndex(g=>g[0]==='address');if(i>=0)groups.splice(i,1);for(let j=demo.length-1;j>=0;j--)if(demo[j].kind==='address')demo.splice(j,1);}
 const demographics:Row[]=[['Kelompok','Kategori','Jumlah','Persentase (%)'],...groups.flatMap(([k,l])=>demo.filter(r=>r.kind===k).map(r=>[l,c.labels(k,String(r.label)),Number(r.total),m.total?Number(r.total)/m.total*100:0]))];
 const unitStats=(await c.aggregate("SELECT unit,e.key AS code,avg(CASE WHEN jsonb_typeof(e.value)='number' THEN (e.value #>> '{}')::numeric END)::float AS mean FROM scored CROSS JOIN LATERAL jsonb_each(answers) e WHERE score IS NOT NULL AND e.key=ANY($7::text[]) GROUP BY unit,e.key ORDER BY unit,e.key")).rows;
 const counts=(await c.aggregate("SELECT unit,count(*)::int AS total,count(*) FILTER(WHERE score IS NOT NULL)::int AS valid FROM scored GROUP BY unit ORDER BY unit")).rows;
 const units:Row[]=[['Unit','Responden','Jawaban lengkap','Indeks'],...counts.map(r=>{const map=new Map(unitStats.filter(x=>x.unit===r.unit).map(x=>[String(x.code),Number(x.mean)]));const groups=c.scoring.map(g=>g.codes.every(k=>map.has(k))?g.codes.reduce((s,k)=>s+(map.get(k)??0),0)/g.codes.length:null);const ix=groups.length&&groups.every(g=>g!==null)?groups.reduce<number>((s,g)=>s+(g??0),0)/groups.length*25*(c.legacy?groups.length*.111:1):null;return [r.unit,r.total,r.valid,ix]})];
 const feedback:Row[]=[];
 const dictionary:Row[]=[['Kolom','Kode','Kelompok','Pertanyaan'],...questions.map((q,i)=>['Q'+(i+1),q.code,q.group,q.text])];
 const monthly=(await c.aggregate(monthlyTrendSql)).rows.map(r=>({label:String(r.label),total:Number(r.total)}));
 return Response.json({snapshot,format,version:c.version,legacy:c.legacy,unit:c.unit,period,method,category,m,summary,elements,base,questions,rawHeader,records:[],raw:[],demo:demo.map(r=>({kind:String(r.kind),label:c.labels(r.kind,String(r.label)),total:Number(r.total)})),groups,demographics,units,feedback,dictionary,monthly},{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
