import {Pool} from 'pg';
import {X509Certificate} from 'node:crypto';
const globalDb=globalThis as typeof globalThis & {__skmPool?:Pool};
export function db(){
 if(globalDb.__skmPool)return globalDb.__skmPool;
 const raw=process.env.DATABASE_URL?.trim();
 if(!raw)throw Object.assign(new Error('Database configuration missing'),{code:'DB_CONFIG'});
 let parsed:URL;
 try{parsed=new URL(raw)}catch{throw Object.assign(new Error('Invalid database URI'),{code:'DB_CONFIG'})}
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||parsed.pathname!=='/dbsurvei')throw Object.assign(new Error('Invalid database target'),{code:'DB_CONFIG'});
 for(const k of ['sslmode','ssl','sslcert','sslkey','sslrootcert'])parsed.searchParams.delete(k);
 const value=process.env.DATABASE_CA_BASE64?.trim();
 let ca:string|undefined;
 if(value){try{ca=(value.includes('-----BEGIN CERTIFICATE-----')?value:Buffer.from(value,'base64').toString('utf8')).replace(/\\n/g,'\n');new X509Certificate(ca)}catch{throw Object.assign(new Error('Invalid CA certificate'),{code:'DB_CA_CONFIG'})}}
 const pool=new Pool({connectionString:parsed.toString(),ssl:{rejectUnauthorized:true,...(ca?{ca}:{})},max:2,connectionTimeoutMillis:8000,idleTimeoutMillis:30000,keepAlive:true,keepAliveInitialDelayMillis:10000,statement_timeout:12000,query_timeout:15000,lock_timeout:5000});
 pool.on('error',()=>console.error('[db] idle connection error'));
 globalDb.__skmPool=pool;
 return pool;
}