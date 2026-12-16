import {cookies} from 'next/headers';import {SignJWT,jwtVerify} from 'jose';import {db} from './db';
export type Role='admin'|'viewer';
type Identity={id:string,role:Role};
function key(){const s=process.env.SESSION_SECRET;if(!s||s.length<32)throw new Error('SESSION_SECRET belum aman');return new TextEncoder().encode(s)}
export async function identity():Promise<Identity|null>{try{const t=(await cookies()).get('skm_session')?.value;if(!t)return null;const {payload}=await jwtVerify(t,key(),{algorithms:['HS256'],issuer:'skm',audience:['admin','viewer']});const id=payload.sub;if(typeof id!=='string'||!/^\d+$/.test(id))return null;if(payload.aud==='admin')return {id,role:'admin'};if(payload.aud!=='viewer')return null;const r=await db().query('SELECT 1 FROM skm.viewer_accounts WHERE id=$1 AND enabled AND session_version=$2',[id,typeof payload.sv==='number'?payload.sv:0]);return r.rowCount===1?{id,role:'viewer'}:null}catch{return null}}
export async function session(){return (await identity())?.id??null}
export async function adminSession(){const i=await identity();return i?.role==='admin'?i.id:null}
export async function login(id:string,role:Role='admin',sv=0){const t=await new SignJWT({sv}).setProtectedHeader({alg:'HS256'}).setSubject(id).setIssuer('skm').setAudience(role).setIssuedAt().setExpirationTime('8h').sign(key());(await cookies()).set('skm_session',t,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/',maxAge:28800})}
export function sameOrigin(req:Request){const o=req.headers.get('origin');return o===new URL(req.url).origin||o===`https://${req.headers.get('host')}`}
