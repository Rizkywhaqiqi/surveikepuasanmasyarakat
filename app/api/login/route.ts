import {permitted} from '@/lib/limit';
import {boundedText,BodyTooLarge} from '@/lib/request';
import {db} from '@/lib/db';
import {login,sameOrigin} from '@/lib/auth';
const fail=(status:number,error:string)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 if(!sameOrigin(req)){console.warn('[login] origin rejected');return fail(403,'Permintaan tidak diizinkan. Buka ulang halaman login.')}
 let stage='rate-limit';
 try{
  if(!await permitted(req,'LOGIN_LIMITER'))return fail(429,'Terlalu banyak percobaan login. Coba lagi dalam satu menit.');
  stage='input';
  const raw=await boundedText(req,8192);const f=await new Response(raw,{headers:{'Content-Type':req.headers.get('content-type')||''}}).formData(),u=String(f.get('username')||'').trim(),p=String(f.get('password')||'');
  if(!u||u.length>50||!p||Buffer.byteLength(p)>72)return fail(400,'Periksa username dan password.');
  stage='database';
  // Normalize bcrypt prefixes without reducing cost. Verify in PostgreSQL, not JS CPU.
  // Always check one hash (including unknown usernames) to avoid username timing leaks.
  const r=await db().query(`WITH accounts AS MATERIALIZED (
   SELECT id::bigint AS id,password,'admin' AS role,0 AS session_version,encode(sha256(convert_to(password,'UTF8')),'hex') AS admin_version FROM public.admin WHERE username=$1
   UNION ALL SELECT id,password,'viewer' AS role,session_version,NULL::text AS admin_version FROM skm.viewer_accounts WHERE username=$1 AND enabled
  ), candidate AS MATERIALIZED (
   SELECT a.*,CASE WHEN btrim(a.password) ~ '^[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}$' THEN '$2a$'||substring(btrim(a.password) from 5) END AS normalized FROM accounts a WHERE (SELECT count(*) FROM accounts)=1
  ), check_hash AS MATERIALIZED (
   SELECT public.crypt($2,coalesce((SELECT normalized FROM candidate),'$2a$10$C6UzMDM.H6dfI/f/IKcEe.8.4S7Qe7nN.aLfi/V77wC0XQJ9VjG1S')) AS verified
  )
  SELECT c.id,c.role,c.session_version,c.admin_version FROM check_hash h LEFT JOIN candidate c ON h.verified=c.normalized`,[u,p]);
  if(r.rows.length!==1||r.rows[0].id==null)return fail(401,'Username atau password tidak sesuai.');
  stage='session';
  await login(String(r.rows[0].id),r.rows[0].role==='viewer'?'viewer':'admin',Number(r.rows[0].session_version),r.rows[0].admin_version??undefined);
  return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch(e){
  if(e instanceof BodyTooLarge)return fail(413,'Permintaan terlalu besar.');
  const c=(e as {code?:unknown})?.code;
  const code=typeof c==='string'&&/^[A-Z0-9_]{1,64}$/.test(c)?c:'UNKNOWN';
  console.error('[login] failure',{stage,code});
  return fail(503,stage==='database'?'Koneksi database belum siap. Hubungi administrator.':stage==='session'?'Konfigurasi sesi belum siap. Hubungi administrator.':'Login tidak dapat diproses. Hubungi administrator.');
 }
}