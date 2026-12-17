import {boundedText,BodyTooLarge} from '@/lib/request';import {permitted} from '@/lib/limit';
import {adminSession,sameOrigin} from '@/lib/auth';
import {db} from '@/lib/db';
import {backupTables,backupPageSize,backupManifestSql} from '@/lib/backup';
export const dynamic='force-dynamic';export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
const fail=(status:number,error:string)=>Response.json({error},{status,headers});
export async function POST(req:Request){
 if(!await adminSession())return fail(403,'Akses khusus administrator.');
 if(!sameOrigin(req))return fail(403,'Permintaan tidak diizinkan.');
 try{
  if(!await permitted(req,'REPORT_LIMITER'))return fail(429,'Terlalu banyak permintaan.');
  const raw=await boundedText(req,4096);
  const body=JSON.parse(raw);
  if(!body||typeof body!=='object'||Array.isArray(body))return fail(400,'Format tidak valid.');
  if(body.action==='manifest'){const r=await db().query(backupManifestSql);return Response.json({tables:r.rows},{headers});}
  if(body.action!=='rows')return fail(400,'Permintaan tidak valid.');
  const table=backupTables.find(t=>t.name===body.table);if(!table)return fail(400,'Tabel tidak valid.');
  const cursor=body.cursor===null?null:typeof body.cursor==='string'?body.cursor:'';
  if(cursor!==null&&!(table.type==='uuid'?/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cursor):/^\d{1,19}$/.test(cursor)&&BigInt(cursor)<=(table.type==='integer'?2147483647n:9223372036854775807n)))return fail(400,'Cursor tidak valid.');
  const r=await db().query(`SELECT t.${table.key}::text AS key,to_jsonb(t)::text AS data FROM ${table.name} t WHERE ($1::${table.type} IS NULL OR t.${table.key}>$1::${table.type}) ORDER BY t.${table.key} LIMIT $2`,[cursor,backupPageSize]);
  return Response.json({rows:r.rows,next:r.rows.length===backupPageSize?r.rows.at(-1).key:null},{headers});
 }catch(e){if(e instanceof BodyTooLarge)return fail(413,'Permintaan terlalu besar.');if(e instanceof SyntaxError)return fail(400,'Format tidak valid.');console.error('[backup] request failed');return fail(503,'Backup belum dapat diproses. Coba kembali.');}
}

