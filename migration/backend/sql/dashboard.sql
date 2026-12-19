-- One explicit date basis per view, with no inferred submission timestamps.
WITH bounds AS (
 SELECT $1::text AS basis,(now() AT TIME ZONE 'Asia/Pontianak')::date AS today,
 date_trunc('week',now() AT TIME ZONE 'Asia/Pontianak')::date AS week,
 date_trunc('month',now() AT TIME ZONE 'Asia/Pontianak')::date AS month
), names AS MATERIALIZED (
 SELECT version,f->>'key' kind,jsonb_object_agg(o->>'value',o->>'label') labels
 FROM skm.form_versions CROSS JOIN LATERAL jsonb_array_elements(biodata) f
 CROSS JOIN LATERAL jsonb_array_elements(f->'options') o
 WHERE f->>'key' IN ('unit','service_type') AND o->>'value' IS NOT NULL GROUP BY 1,2
), entries AS MATERIALIZED (
 SELECT 0 AS version,s.id::text AS id,s.submitted_at AS submitted_at,r.survey_date AS service_date,
 r.survey_purpose AS unit,NULL::text AS service_type,s.additional_comments AS comment
 FROM public.survey_responses s JOIN public.respondents r ON r.id=s.respondent_id
 UNION ALL
 SELECT f.version,s.id::text,s.created_at,s.service_date,coalesce(u.labels->>s.service_unit,s.service_unit),coalesce(t.labels->>(s.biodata->>'service_type'),s.biodata->>'service_type'),
 (SELECT string_agg(e.value,E'\n' ORDER BY e.key) FROM jsonb_each_text(s.answers) e
 WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(f.questions) q WHERE q->>'code'=e.key AND q->>'type'='text'))
 FROM skm.submissions s JOIN skm.form_versions f ON s.format_version='skm-v'||f.version::text OR (f.version=1 AND s.format_version='farmasi-v1')
 LEFT JOIN names u ON u.version=f.version AND u.kind='unit'
 LEFT JOIN names t ON t.version=f.version AND t.kind='service_type'
), activity AS MATERIALIZED (
 SELECT e.*, CASE WHEN b.basis='service' THEN service_date ELSE (submitted_at AT TIME ZONE 'Asia/Pontianak')::date END AS day
 FROM entries e CROSS JOIN bounds b
 WHERE CASE WHEN b.basis='service' THEN service_date ELSE (submitted_at AT TIME ZONE 'Asia/Pontianak')::date END <= b.today
), latest AS (
 SELECT version,id,submitted_at,service_date,day,unit,service_type FROM activity ORDER BY day DESC,submitted_at DESC NULLS LAST,version DESC,id::bigint DESC LIMIT 5
), feedback AS (
 SELECT version,id,submitted_at,service_date,day,unit,service_type,left(comment,1000) AS comment FROM activity
 WHERE nullif(btrim(comment),'') IS NOT NULL ORDER BY day DESC,submitted_at DESC NULLS LAST,version DESC,id::bigint DESC LIMIT 5
)
SELECT jsonb_build_object(
 'activeVersion',coalesce((SELECT version FROM skm.activation WHERE effective_at<=now() ORDER BY effective_at DESC,id DESC LIMIT 1),0),
 'basis',b.basis,'asOf',now(),'today',b.today,'weekStart',b.week,'monthStart',b.month,
 'yearCount',(SELECT count(*) FROM activity WHERE day>=date_trunc('year',b.today)),
 'priorDay',(SELECT count(*) FROM activity WHERE day=b.today-1),
 'scheduled',(SELECT jsonb_build_object('version',version,'at',effective_at) FROM skm.activation WHERE effective_at>now() ORDER BY effective_at LIMIT 1),
 'daily',(SELECT jsonb_agg(jsonb_build_object('day',d::date,'total',coalesce(n,0)) ORDER BY d) FROM generate_series((b.today-29)::timestamp,b.today::timestamp,'1 day') d LEFT JOIN (SELECT day,count(*) n FROM activity GROUP BY day) x ON x.day=d::date),
 'monthly',(SELECT jsonb_agg(jsonb_build_object('day',d::date,'total',coalesce(n,0)) ORDER BY d) FROM generate_series(b.month-interval '11 months',b.month::timestamp,'1 month') d LEFT JOIN (SELECT date_trunc('month',day) m,count(*) n FROM activity GROUP BY 1) x ON x.m=d),
 'participation',(SELECT jsonb_agg(t ORDER BY t.total DESC,t.unit) FROM (
 SELECT unit,count(*) total FROM activity WHERE day>=b.month GROUP BY unit) t),
 'statusCounts',(SELECT jsonb_object_agg(state,n) FROM (SELECT coalesce(f.status,'new') state,count(*) n FROM entries a LEFT JOIN skm.feedback_followup f ON f.version=a.version AND f.response_id=a.id::bigint WHERE nullif(btrim(comment),'') IS NOT NULL GROUP BY 1) t),
 'todayCount',(SELECT count(*) FROM activity WHERE day=b.today),
 'weekCount',(SELECT count(*) FROM activity WHERE day BETWEEN b.week AND b.today),
 'monthCount',(SELECT count(*) FROM activity WHERE day BETWEEN b.month AND b.today),
 'todayFeedback',(SELECT count(*) FROM activity WHERE day=b.today AND nullif(btrim(comment),'') IS NOT NULL),
 'unknownTime',(SELECT count(*) FROM entries WHERE submitted_at IS NULL),
 'unknownService',(SELECT count(*) FROM entries WHERE service_date IS NULL),
 'weekly',(SELECT jsonb_agg(jsonb_build_object('day',d::date,'total',CASE WHEN d::date>b.today THEN NULL ELSE (SELECT count(*) FROM activity WHERE day=d::date) END) ORDER BY d) FROM generate_series(b.week::timestamp,(b.week+6)::timestamp,interval '1 day') d),
 'latest',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY day DESC,submitted_at DESC NULLS LAST,version DESC,id::bigint DESC) FROM latest t),'[]'::jsonb),
 'feedback',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY day DESC,submitted_at DESC NULLS LAST,version DESC,id::bigint DESC) FROM feedback t),'[]'::jsonb)
)::text AS result FROM bounds b;
