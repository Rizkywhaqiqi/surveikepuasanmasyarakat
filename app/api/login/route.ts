import {getCloudflareContext} from '@opennextjs/cloudflare';
import bcrypt from 'bcryptjs';
import {db} from '@/lib/db';
import {login,sameOrigin} from '@/lib/auth';
const fail=(status:number,error:string)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 if(!sameOrigin(req)){console.warn('[login] origin rejected');return fail(403,'Permintaan tidak diizinkan. Buka ulang halaman login.')}
 let stage='input';
 try{
  const f=await req.formData(),u=String(f.get('username')||'').trim(),p=String(f.get('password')||'');
  if(!u||u.length>50||!p||Buffer.byteLength(p)>72)return fail(400,'Periksa username dan password.');
  stage='rate-limit';
  if(process.env.NODE_ENV==='production'){const {env}=await getCloudflareContext({async:true});const limiter=(env as unknown as {LOGIN_LIMITER?:{limit(input:{key:string}):Promise<{success:boolean}>}}).LOGIN_LIMITER;if(limiter){const ip=req.headers.get('cf-connecting-ip')||'unknown';if(!(await limiter.limit({key:ip})).success)return fail(429,'Terlalu banyak percobaan login. Coba lagi dalam satu menit.');}}
  stage='database';
  const r=await db().query("SELECT id::bigint AS id,password,'admin' AS role,0 AS session_version FROM public.admin WHERE username=$1 UNION ALL SELECT id,password,'viewer' AS role,session_version FROM skm.viewer_accounts WHERE username=$1 AND enabled LIMIT 2",[u]);
  stage='password';
  const hash=r.rows.length===1?String(r.rows[0].password).trim().replace(/^\$2y\$/,'$2b$'):'$2b$10$C6UzMDM.H6dfI/f/IKcEe.8.4S7Qe7nN.aLfi/V77wC0XQJ9VjG1S';
  if(!await bcrypt.compare(p,hash)||r.rows.length!==1)return fail(401,'Username atau password tidak sesuai.');
  stage='session';
  await login(String(r.rows[0].id),r.rows[0].role==='viewer'?'viewer':'admin',Number(r.rows[0].session_version));
  return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch(e){
  const c=(e as {code?:unknown})?.code;
  const code=typeof c==='string'&&/^[A-Z0-9_]{1,64}$/.test(c)?c:'UNKNOWN';
  console.error('[login] failure',{stage,code});
  return fail(503,stage==='database'?'Koneksi database belum siap. Hubungi administrator.':stage==='session'?'Konfigurasi sesi belum siap. Hubungi administrator.':'Login tidak dapat diproses. Hubungi administrator.');
 }
}