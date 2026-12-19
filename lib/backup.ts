// Fixed allowlist; identifiers are never accepted directly from a request.
export const backupTables=[
 {name:'public.respondents',key:'id',type:'integer',identity:true},
 {name:'public.survey_responses',key:'id',type:'integer',identity:true},
 {name:'skm.form_versions',key:'version',type:'integer',identity:false},
 {name:'skm.form_drafts',key:'id',type:'integer',identity:true},
 {name:'skm.activation',key:'id',type:'integer',identity:true},
 {name:'skm.submission_receipts',key:'token_id',type:'uuid',identity:false},
 {name:'skm.submissions',key:'id',type:'bigint',identity:true},
 {name:'skm.feedback_followup',key:'id',type:'bigint',identity:true}
] as const;
export const backupPageSize=200;
export const backupManifestSql=backupTables.map(t=>`SELECT '${t.name}' AS name,count(*)::text AS count,md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' ORDER BY t.${t.key}),'')) AS fingerprint FROM ${t.name} t`).join(' UNION ALL ')+' ORDER BY name';

