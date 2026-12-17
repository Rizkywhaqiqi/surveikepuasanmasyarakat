import {db} from './db';
import {getFormConfig,activeVersion} from './forms';import {edgeCached} from './edge-cache';
// Only aggregate queries call this cache. No respondent rows, comments or personal data.
const cachedAggregate=(sql:string,args:unknown[])=>edgeCached('history-aggregate-v4',[sql,args],60,async()=>({rows:(await db().query(sql,args)).rows}));
export type Params=Record<string,string|string[]|undefined>;
export const tabs=[['overview','Ringkasan'],['elements','Analisis unsur'],['demography','Demografi'],['respondents','Responden'],['feedback','Kritik & saran']] as const;
export const periods=[['all','Semua periode'],['year','Tahunan'],['month','Bulanan'],['q1','Triwulan I'],['q2','Triwulan II'],['q3','Triwulan III'],['q4','Triwulan IV'],['s1','Semester I'],['s2','Semester II'],['custom','Rentang tanggal']] as const;
export const fmt=(v:number)=>new Intl.NumberFormat('id-ID').format(v);
export const dec=(v:number|null,d=2)=>v===null||!Number.isFinite(v)?'—':v.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
export function quality(v:number|null){if(v===null||!Number.isFinite(v)||v<24.9||v>100)return {label:'Tidak tersedia',grade:'—',tone:'neutral'};const n=Math.round(v*100)/100;return n>=88.31?{label:'Sangat Baik',grade:'A',tone:'green'}:n>=76.61?{label:'Baik',grade:'B',tone:'green'}:n>=65?{label:'Kurang Baik',grade:'C',tone:'amber'}:{label:'Tidak Baik',grade:'D',tone:'red'}}
const names=['Persyaratan','Sistem, Mekanisme, dan Prosedur','Waktu Penyelesaian','Biaya/Tarif','Produk Spesifikasi Jenis Pelayanan','Kompetensi Pelaksana','Perilaku Pelaksana','Sarana dan Prasarana','Penanganan Pengaduan, Saran dan Masukan'];
const integrity=['Diskriminasi Layanan','Kecurangan Pelayanan','Penerimaan Di Luar Ketentuan','Pungutan Liar','Percaloan'];
const date=(y:number,m:number,d:number)=>new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);
const valid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const iso=(d:Date)=>d.toISOString().slice(0,10);
const number=(s:string,lo:number,hi:number,fallback:number)=>Number.isInteger(Number(s))&&s!==''&&Number(s)>=lo&&Number(s)<=hi?Number(s):fallback;
const getVersions=async()=>[0,...(await db().query('SELECT version FROM skm.form_versions ORDER BY version')).rows.map(r=>Number(r.version))];
const getUnits=(version:number)=>edgeCached('units-v3',[version],60,async()=>{const r=version===0?await db().query("SELECT DISTINCT coalesce(nullif(btrim(survey_purpose),''),'Tidak diisi') AS unit FROM public.respondents ORDER BY 1"):await db().query("SELECT DISTINCT service_unit AS unit FROM skm.submissions WHERE format_version=$1 OR ($1='skm-v1' AND format_version='farmasi-v1') ORDER BY 1",['skm-v'+version]);return r.rows.map(r=>String(r.unit))});
export async function context(p:Params){
 const get=(k:string)=>typeof p[k]==='string'?p[k] as string:'';
 const [versions,active]=await Promise.all([getVersions(),activeVersion()]);
 const version=get('version')!==''&&versions.includes(Number(get('version')))?Number(get('version')):active;
 const legacy=version===0;const [config,unitOptions]=await Promise.all([getFormConfig(version),getUnits(version)]);const qs=config.questions;const bio=legacy?[]:config.biodata;
 const scoring=legacy?names.map((group,i)=>({group,codes:[String(i+1)]})):Array.from(new Set(qs.filter(q=>q.type==='rating4'&&!integrity.includes(q.group)).map(q=>q.group))).map(group=>({group,codes:qs.filter(q=>q.type==='rating4'&&q.group===group).map(q=>q.code)}));
 const keys=scoring.flatMap(g=>g.codes);const commentKeys=legacy?[]:qs.filter(q=>q.type==='text').map(q=>q.code);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Pontianak',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const year=number(get('year'),1900,2100,Number(today.slice(0,4))),month=number(get('month'),1,12,Number(today.slice(5,7)));
 const currentSemester=Number(today.slice(5,7))<=6?'s1':'s2';
 const period=periods.some(x=>x[0]===get('period'))?get('period'):currentSemester;
 const unit=get('unit').slice(0,150),search=get('q').trim().slice(0,150);
 const tab=tabs.some(x=>x[0]===get('tab'))?get('tab'):'overview';
 let start:string|null=null,end:string|null=null,error='';
 if(period==='year'){start=date(year,1,1);end=date(year+1,1,1)}
 if(period==='month'){start=date(year,month,1);end=date(year,month+1,1)}
 if(/^q[1-4]$/.test(period)){const m=(Number(period[1])-1)*3+1;start=date(year,m,1);end=date(year,m+3,1)}
 if(/^s[12]$/.test(period)){const m=period==='s1'?1:7;start=date(year,m,1);end=date(year,m+6,1)}
 if(period==='custom'){const a=get('start'),b=get('end');if(valid(a)&&valid(b)&&a<=b){start=a;end=iso(new Date(Date.parse(b)+86400000))}else error='Rentang tanggal tidak valid.'}
 const base=legacy?`SELECT r.id::text AS id,s.id AS response_id,r.survey_date AS day,coalesce(nullif(btrim(r.survey_purpose),''),'Tidak diisi') AS unit,r.age,coalesce(nullif(btrim(r.gender),''),'Tidak diisi') AS gender,coalesce(nullif(btrim(r.education),''),'Tidak diisi') AS education,coalesce(nullif(btrim(r.occupation),''),'Tidak diisi') AS occupation,coalesce(nullif(btrim(r.address),''),'Tidak diisi') AS address,s.additional_comments AS comment,jsonb_build_object(${Array.from({length:9},(_,i)=>"'"+(i+1)+"',s.question"+(i+1)).join(',')}) AS answers, CASE WHEN s.question1 BETWEEN 1 AND 4 AND s.question2 BETWEEN 1 AND 4 AND s.question3 BETWEEN 1 AND 4 AND s.question4 BETWEEN 1 AND 4 AND s.question5 BETWEEN 1 AND 4 AND s.question6 BETWEEN 1 AND 4 AND s.question7 BETWEEN 1 AND 4 AND s.question8 BETWEEN 1 AND 4 AND s.question9 BETWEEN 1 AND 4 THEN (s.question1+s.question2+s.question3+s.question4+s.question5+s.question6+s.question7+s.question8+s.question9)/9.0 END::float AS legacy_score,'{}'::jsonb AS profile FROM public.respondents r JOIN public.survey_responses s ON s.respondent_id=r.id WHERE $5::int=0 AND cardinality($6::text[])>=0`:`SELECT id::text AS id,id AS response_id,service_date AS day,service_unit AS unit,age,coalesce(biodata->>'gender','Tidak tersedia') AS gender,coalesce(education::text,'Tidak diisi') AS education,coalesce(occupation::text,'Tidak diisi') AS occupation,coalesce(biodata->>'address','Tidak tersedia') AS address,(SELECT string_agg(e.value,E'\\n' ORDER BY e.key) FROM jsonb_each_text(answers) e WHERE e.key=ANY($6::text[])) AS comment,answers,coalesce(biodata,'{}'::jsonb) AS profile FROM skm.submissions WHERE format_version=('skm-v'||$5::text) OR ($5::int=1 AND format_version='farmasi-v1')`;
 const validSnapshot=(value:string)=>/^\d{1,19}$/.test(value)&&BigInt(value)<=9223372036854775807n;
 const snapshot=get('snapshot');let boundary=validSnapshot(snapshot)?snapshot:null;
 const pinSnapshot=(value:string)=>{if(!validSnapshot(value))throw Error('Snapshot tidak valid');boundary=value};
 const args=[start,end,unit,!!error,version,commentKeys,keys];
 const cte=()=>`WITH source AS (${base}), filtered AS (SELECT * FROM source WHERE ($1::date IS NULL OR day >= $1) AND ($2::date IS NULL OR day < $2) AND ($3::text='' OR unit=$3) AND NOT $4::boolean${boundary===null?'':' AND response_id <= '+boundary+'::bigint'}), scored AS (SELECT f.*, ${legacy?`CASE WHEN cardinality($7::text[])=9 THEN f.legacy_score END`:`CASE WHEN cardinality($7::text[])>0 AND (SELECT count(*) FROM jsonb_each(f.answers) e WHERE e.key=ANY($7::text[]) AND jsonb_typeof(e.value)='number' AND CASE WHEN jsonb_typeof(e.value)='number' THEN (e.value #>> '{}')::numeric BETWEEN 1 AND 4 ELSE false END)=cardinality($7::text[]) THEN (SELECT avg((e.value #>> '{}')::numeric)::float FROM jsonb_each(f.answers) e WHERE e.key=ANY($7::text[]) AND jsonb_typeof(e.value)='number') END`} AS score FROM filtered f)`;
 const query=(sql:string,extra:unknown[]=[],range?:[string,string])=>db().query(cte()+' '+sql,[...(range?[...range,...args.slice(2)]:args),...extra]);
 const aggregate=async(sql:string,range?:[string,string])=>cachedAggregate(cte()+' '+sql,range?[...range,...args.slice(2)]:args);
 const labels=(kind:string,value:string)=>bio.find(f=>f.key===kind)?.options.find(o=>o.value===value)?.label??value;
 const units=Array.from(new Set([...unitOptions,...(bio.find(f=>f.key==='unit')?.options.map(o=>o.value)??[])]));
 const params=new URLSearchParams();for(const k of ['version','unit','period','year','month','start','end','tab','q','sort','dir','page','compare']){const v=get(k);if(v)params.set(k,v)}params.set('version',String(version));params.set('tab',tab);params.set('period',period);params.set('year',String(year));params.set('month',String(month));
 const href=(changes:Record<string,string>)=>{const next=new URLSearchParams(params);for(const [k,v] of Object.entries(changes)){if(v)next.set(k,v);else next.delete(k)}return '/admin/history?'+next.toString()};
 const sortMap:Record<string,string>={date:'day',unit:'unit',age:'age',education:'education',occupation:'occupation',score:'score',id:'response_id'};
 const sort=Object.hasOwn(sortMap,get('sort'))?get('sort'):'date',dir=get('dir')==='asc'?'asc':'desc';
 const page=number(get('page'),1,100000,1);
 return {version,versions,legacy,scoring,qs,bio,year,month,period,unit,units,start,end,error,tab,search,sort,dir,page,order:sortMap[sort]+' '+dir+' NULLS LAST,response_id DESC',query,aggregate,pinSnapshot,labels,href,params,rawStart:get('start'),rawEnd:get('end')};
}
export type Context=Awaited<ReturnType<typeof context>>;
export type ElementMetric={index:number,name:string,mean:number|null,converted:number|null};
export type HistoryMetrics={total:number,valid:number,comments:number,elements:ElementMetric[],avg:number|null,index:number|null};
export async function metrics(c:Context,range?:[string,string]):Promise<HistoryMetrics>{
 const result=await c.aggregate("SELECT count(*)::int AS total,count(*) FILTER(WHERE score IS NOT NULL)::int AS valid,count(*) FILTER(WHERE nullif(btrim(comment),'') IS NOT NULL)::int AS comments,(SELECT coalesce(jsonb_object_agg(code,mean),'{}'::jsonb) FROM (SELECT e.key AS code,avg(CASE WHEN jsonb_typeof(e.value)='number' THEN (e.value #>> '{}')::numeric END)::float AS mean FROM scored CROSS JOIN LATERAL jsonb_each(answers) e WHERE score IS NOT NULL AND e.key=ANY($7::text[]) GROUP BY e.key) a) AS means FROM scored",range);
 const s=result.rows[0];const map=new Map<string,number>(Object.entries(s.means??{}).map(([k,v])=>[k,Number(v)]));
 const elements=c.scoring.map((g,i)=>{const values=g.codes.map(k=>map.get(k));const mean=values.length&&values.every(v=>v!==undefined)?values.reduce<number>((n,v)=>n+(v??0),0)/values.length:null;return {index:i+1,name:g.group,mean,converted:mean===null?null:mean*25}});
 const avg=elements.length&&elements.every(e=>e.mean!==null)?elements.reduce((a,e)=>a+(e.mean??0),0)/elements.length:null;
 const index=avg===null?null:avg*25*(c.legacy?elements.length*0.111:1);
 return {total:Number(s.total),valid:Number(s.valid),comments:Number(s.comments),elements,avg,index};
}
export const monthlyTrendSql = "SELECT to_char(date_trunc('month',day),'YYYY-MM') AS label,count(*)::int AS total FROM scored WHERE day IS NOT NULL GROUP BY 1 ORDER BY 1 DESC LIMIT 12";
export const searchWhere="($8::text='' OR strpos(lower(concat_ws(' ',id,unit,education,occupation,gender,age::text,day::text)),lower($8))>0)";
export const feedbackWhere="nullif(btrim(comment),'') IS NOT NULL AND ($8::text='' OR strpos(lower(concat_ws(' ',unit,comment,day::text)),lower($8))>0)";

