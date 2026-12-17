// Explicitly cache ONLY immutable configuration and already-aggregated reports.
// Named cache is not the public CDN cache. On cache failure, read the database.
export async function edgeCached<T>(namespace:string,args:unknown[],ttl:number,load:()=>Promise<T>):Promise<T>{
 let cache:Cache|undefined,key:Request|undefined;
 try{
  if(typeof caches!=='undefined'){
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([namespace,args])));
   const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   key=new Request('https://skm-cache.invalid/'+hex);
   cache=await caches.open('skm-aggregates-v1');
   const match=await cache.match(key);if(match)return await match.json() as T;
  }
 }catch{/* no cache in local preview or unavailable */}
 const value=await load();
 if(cache&&key){try{await cache.put(key,new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl}}))}catch{/* cache is optional */}}
 return value;
}
