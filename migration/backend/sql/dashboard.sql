-- Operational activity is based on submission time, not service date (WIB).
WITH bounds AS (
 SELECT (now() AT TIME ZONE 'Asia/Pontianak')::date AS today,
 date_trunc('week',now() AT TIME ZONE 'Asia/Pontianak')::date AS week,
 date_trunc('month',now() AT TIME ZONE 'Asia/Pontianak')::date AS month
), entries AS MATERIALIZED (
 SELECT 0 AS version,s.id::text AS id,s.submitted_at AS submitted_at,r.survey_date AS service_date,
 r.survey_purpose AS unit,NULL::text AS service_type,s.additional_comments AS comment
 FROM public.survey_responses s JOIN public.respondents r ON r.id=s.respondent_id
 UNION ALL
 SELECT f.version,s.id::text,s.created_at,s.service_date,s.service_unit,s.biodata->>'service_type',
 (SELECT string_agg(e.value,E'\n' ORDER BY e.key) FROM jsonb_each_text(s.answers) e
 WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(f.questions) q WHERE q->>'code'=e.key AND q->>'type'='text'))
 FROM skm.submissions s JOIN skm.form_versions f ON s.format_version='skm-v'||f.version::text OR (f.version=1 AND s.format_version='farmasi-v1')
), activity AS MATERIALIZED (
 SELECT *, (submitted_at AT TIME ZONE 'Asia/Pontianak')::date AS day FROM entries WHERE submitted_at IS NOT NULL
), latest AS (
 SELECT version,id,submitted_at,service_date,unit,service_type FROM activity ORDER BY submitted_at DESC,version DESC,id::bigint DESC LIMIT 5
), feedback AS (
 SELECT version,id,submitted_at,unit,service_type,left(comment,1000) AS comment FROM activity
 WHERE nullif(btrim(comment),'') IS NOT NULL ORDER BY submitted_at DESC,version DESC,id::bigint DESC LIMIT 3
)
SELECT jsonb_build_object(
 'activeVersion',coalesce((SELECT version FROM skm.activation WHERE effective_at<=now() ORDER BY effective_at DESC,id DESC LIMIT 1),0),
 'asOf',now(),'today',b.today,'weekStart',b.week,'monthStart',b.month,
 'todayCount',(SELECT count(*) FROM activity WHERE day=b.today),
 'weekCount',(SELECT count(*) FROM activity WHERE day BETWEEN b.week AND b.today),
 'monthCount',(SELECT count(*) FROM activity WHERE day BETWEEN b.month AND b.today),
 'todayFeedback',(SELECT count(*) FROM activity WHERE day=b.today AND nullif(btrim(comment),'') IS NOT NULL),
 'unknownTime',(SELECT count(*) FROM entries WHERE submitted_at IS NULL),
 'weekly',(SELECT jsonb_agg(jsonb_build_object('day',d::date,'total',CASE WHEN d::date>b.today THEN NULL ELSE (SELECT count(*) FROM activity WHERE day=d::date) END) ORDER BY d) FROM generate_series(b.week::timestamp,(b.week+6)::timestamp,interval '1 day') d),
 'latest',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY submitted_at DESC,version DESC,id::bigint DESC) FROM latest t),'[]'::jsonb),
 'feedback',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY submitted_at DESC,version DESC,id::bigint DESC) FROM feedback t),'[]'::jsonb)
)::text AS result FROM bounds b;
