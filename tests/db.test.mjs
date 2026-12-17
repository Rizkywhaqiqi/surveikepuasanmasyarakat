import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from 'pg';
import {db} from '../lib/db.ts';

function fakeClient(t,{queryError,connectError,closeError}={}){
 const calls=[];
 const old=process.env.DATABASE_URL;
 process.env.DATABASE_URL='postgresql://test:test@localhost/dbsurvei?sslmode=require';
 t.after(()=>{if(old===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=old});
 t.mock.method(Client.prototype,'connect',async()=>{calls.push('connect');if(connectError)throw connectError});
 t.mock.method(Client.prototype,'query',async(sql)=>{calls.push(sql);if(queryError)throw queryError;return {rows:[{one:1}],rowCount:1}});
 t.mock.method(Client.prototype,'end',async()=>{calls.push('end');if(closeError)throw closeError});
 return calls;
}
test('standalone database query opens and closes exactly one client',async t=>{
 const calls=fakeClient(t);assert.equal((await db().query('SELECT 1')).rowCount,1);
 assert.deepEqual(calls,['connect','SELECT 1','end']);
});
test('database query error is preserved and client closes',async t=>{
 const error=new Error('test query failure');const calls=fakeClient(t,{queryError:error});
 await assert.rejects(db().query('SELECT 1'),e=>e===error);
 assert.deepEqual(calls,['connect','SELECT 1','end']);
});
test('connection failure also closes the client',async t=>{
 const error=new Error('test connection failure');const calls=fakeClient(t,{connectError:error});
 await assert.rejects(db().connect(),e=>e===error);
 assert.deepEqual(calls,['connect','end']);
});
test('transaction uses one connected client until release',async t=>{
 const calls=fakeClient(t);const client=await db().connect();
 await client.query('BEGIN');await client.query('SELECT 1');await client.query('COMMIT');await client.release();
 assert.deepEqual(calls,['connect','BEGIN','SELECT 1','COMMIT','end']);
});
test('cleanup failure does not turn a successful write into a failed write',async t=>{
 const calls=fakeClient(t,{closeError:new Error('test close failure')});
 t.mock.method(console,'warn',()=>{});
 assert.equal((await db().query('INSERT test')).rowCount,1);
 assert.deepEqual(calls,['connect','INSERT test','end']);
});
