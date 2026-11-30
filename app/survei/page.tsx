import {activeVersion,getQuestions,formToken,getBiodata} from '@/lib/forms';import Survey from './survey-client';
export const dynamic='force-dynamic';
export default async function Page(){const version=await activeVersion();return <Survey version={version} questions={await getQuestions(version)} token={await formToken(version)} biodata={await getBiodata(version)}/>}