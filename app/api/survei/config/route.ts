import {permitted} from '@/lib/limit';
import {activeVersion,getFormConfig,formToken} from '@/lib/forms';
export const dynamic='force-dynamic';
export async function GET(req:Request){try{if(!await permitted(req,'CONFIG_LIMITER'))return Response.json({error:'Terlalu banyak permintaan. Coba lagi sebentar.'},{status:429,headers:{'Cache-Control':'no-store'}});const version=await activeVersion();const [config,token]=await Promise.all([getFormConfig(version),formToken(version)]);return Response.json({version,questions:config.questions,biodata:config.biodata,token},{headers:{'Cache-Control':'private, no-store'}})}catch{console.error('[survey] config failed');return Response.json({error:'Kuesioner belum dapat dimuat. Coba lagi.'},{status:503,headers:{'Cache-Control':'no-store'}})}}
