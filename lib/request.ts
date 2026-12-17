// Enforce a byte limit even when Content-Length is missing or dishonest.
export class BodyTooLarge extends Error {}
export async function boundedText(req:Request, max:number):Promise<string>{
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))throw new BodyTooLarge();
 if(!req.body)return '';
 const reader=req.body.getReader(),decoder=new TextDecoder();
 let size=0,text='';
 try{
  while(true){const {value,done}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>max){await reader.cancel().catch(()=>{});throw new BodyTooLarge()}
   text+=decoder.decode(value,{stream:true});
  }
  return text+decoder.decode();
 }finally{reader.releaseLock()}
}
