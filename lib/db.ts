import {Client} from 'pg';
import type {QueryResult,QueryResultRow} from 'pg';

// Request-scoped connections for Neon pooled endpoints and Workers.
export function db(){
 const raw=process.env.DATABASE_URL?.trim();
 if(!raw)throw Object.assign(new Error('Database configuration missing'),{code:'DB_CONFIG'});
 let parsed:URL;
 try{parsed=new URL(raw)}catch{throw Object.assign(new Error('Invalid database URI'),{code:'DB_CONFIG'})}
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||parsed.pathname!=='/dbsurvei')throw Object.assign(new Error('Invalid database target'),{code:'DB_CONFIG'});
 for(const k of ['sslmode','ssl','sslcert','sslkey','sslrootcert','channel_binding'])parsed.searchParams.delete(k);
 // Neon already pools the upstream connections. Do not create a second local pool
 // for a single query: releasing a pg Pool client before end adds an idle lifecycle.
 const makeClient=()=>{
  const client=new Client({connectionString:parsed.toString(),ssl:{rejectUnauthorized:true},connectionTimeoutMillis:8000,query_timeout:15000});
  client.on('error',(e)=>console.error('[db] client connection error',{code:safeCode(e)}));
  return client;
 };
 const safeCode=(e:unknown)=>{const code=(e as {code?:unknown})?.code;return typeof code==='string'&&/^[A-Z0-9_]{1,64}$/.test(code)?code:'UNKNOWN'};
 // A cleanup failure must not replace the result of a committed write or its error.
 const close=async(client:Client)=>{try{await client.end()}catch(e){console.warn('[db] connection cleanup failed',{code:safeCode(e)})}};
 return {
  async query<R extends QueryResultRow=any>(sql:string,args?:unknown[]):Promise<QueryResult<R>>{
   const client=makeClient();
   try{await client.connect();return await client.query<R>(sql,args)}finally{await close(client)}
  },
  async connect(){
   const client=makeClient();
   try{await client.connect();return {query:client.query.bind(client) as typeof client.query,release:()=>close(client)}}catch(e){await close(client);throw e}
  }
 };
}
