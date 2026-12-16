import {Pool} from 'pg';

// Request-scoped connections for Neon pooled endpoints and Workers.
export function db(){
 const raw=process.env.DATABASE_URL?.trim();
 if(!raw)throw Object.assign(new Error('Database configuration missing'),{code:'DB_CONFIG'});
 let parsed:URL;
 try{parsed=new URL(raw)}catch{throw Object.assign(new Error('Invalid database URI'),{code:'DB_CONFIG'})}
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||parsed.pathname!=='/dbsurvei')throw Object.assign(new Error('Invalid database target'),{code:'DB_CONFIG'});
 for(const k of ['sslmode','ssl','sslcert','sslkey','sslrootcert','channel_binding'])parsed.searchParams.delete(k);
 const pool=new Pool({connectionString:parsed.toString(),ssl:{rejectUnauthorized:true},max:2,maxUses:1,connectionTimeoutMillis:8000,idleTimeoutMillis:5000,query_timeout:15000});
 pool.on('error',()=>console.error('[db] idle connection error'));
 return pool;
}
