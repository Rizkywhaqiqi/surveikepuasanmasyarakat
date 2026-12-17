import {getCloudflareContext} from '@opennextjs/cloudflare';
type Limiter={limit(input:{key:string}):Promise<{success:boolean}>};
type Name='LOGIN_LIMITER'|'SURVEY_LIMITER'|'CONFIG_LIMITER'|'REPORT_LIMITER';
export async function permitted(req:Request,name:Name){
 if(process.env.NODE_ENV!=='production')return true;
 const {env}=await getCloudflareContext({async:true});
 const limiter=(env as unknown as Partial<Record<Name,Limiter>>)[name];
 if(!limiter)throw Error('Missing rate limiter: '+name);
 return (await limiter.limit({key:req.headers.get('cf-connecting-ip')||'unknown'})).success;
}
