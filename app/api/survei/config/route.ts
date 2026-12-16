import {activeVersion,getFormConfig,formToken} from '@/lib/forms';
export const dynamic='force-dynamic';
export async function GET(){try{const version=await activeVersion();const [config,token]=await Promise.all([getFormConfig(version),formToken(version)]);return Response.json({version,questions:config.questions,biodata:config.biodata,token},{headers:{'Cache-Control':'private, no-store'}})}catch{console.error('[survey] config failed');return Response.json({error:'Kuesioner belum dapat dimuat. Coba lagi.'},{status:503,headers:{'Cache-Control':'no-store'}})}}
