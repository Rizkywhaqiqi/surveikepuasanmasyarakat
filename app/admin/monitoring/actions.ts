'use server';
import bcrypt from 'bcryptjs';
import {adminSession} from '@/lib/auth';
import {db} from '@/lib/db';
import {redirect} from 'next/navigation';
export async function saveViewer(form:FormData){
 if(!await adminSession())throw Error('Forbidden');
 const password=String(form.get('password')??'');
 if(password.length<12||Buffer.byteLength(password)>72)redirect('/admin/monitoring?error=password');
 const hash=await bcrypt.hash(password,10);
 const r=await db().query("INSERT INTO skm.viewer_accounts(username,password) SELECT 'monitoring',$1 WHERE NOT EXISTS(SELECT 1 FROM public.admin WHERE username='monitoring') ON CONFLICT(username) DO UPDATE SET password=EXCLUDED.password,enabled=true,session_version=skm.viewer_accounts.session_version+1 RETURNING id",[hash]);
 if(r.rowCount!==1)redirect('/admin/monitoring?error=username');
 redirect('/admin/monitoring?saved=1');
}
export async function disableViewer(){
 if(!await adminSession())throw Error('Forbidden');
 await db().query("UPDATE skm.viewer_accounts SET enabled=false,session_version=session_version+1 WHERE username='monitoring'");
 redirect('/admin/monitoring?disabled=1');
}
