-- One read-only statement, with bounded records and no direct PII fields.
WITH cfg AS (
 SELECT coalesce($1::int,(SELECT version FROM skm.activation WHERE effective_at<=now() ORDER BY effective_at DESC,id DESC LIMIT 1),0) AS version
), settings AS (
 SELECT cfg.version, CASE WHEN cfg.version=0 THEN $2::jsonb ELSE f.questions END AS questions,
   CASE WHEN cfg.version=0 THEN $3::jsonb ELSE coalesce(f.biodata,$3::jsonb) END AS fields
 FROM cfg LEFT JOIN skm.form_versions f USING(version)
), source AS (
 SELECT r.id::text AS id,s.id AS response_id,r.survey_date AS day,
 coalesce(nullif(btrim(r.survey_purpose),''),'Tidak diisi') AS unit,r.age,
 coalesce(nullif(btrim(r.gender),''),'Tidak diisi') AS gender,
 coalesce(nullif(btrim(r.education),''),'Tidak diisi') AS education,
 coalesce(nullif(btrim(r.occupation),''),'Tidak diisi') AS occupation,
 s.additional_comments AS comment,
 jsonb_build_object('1',s.question1,'2',s.question2,'3',s.question3,'4',s.question4,'5',s.question5,'6',s.question6,'7',s.question7,'8',s.question8,'9',s.question9) AS answers
 FROM public.respondents r JOIN public.survey_responses s ON s.respondent_id=r.id CROSS JOIN settings f WHERE f.version=0
 UNION ALL
 SELECT s.id::text,s.id,s.service_date,s.service_unit,s.age,coalesce(s.biodata->>'gender','Tidak tersedia'),
 coalesce(s.education::text,'Tidak diisi'),coalesce(s.occupation::text,'Tidak diisi'),
 (SELECT string_agg(e.value,E'\n' ORDER BY e.key) FROM jsonb_each_text(s.answers) e WHERE e.key IN
  (SELECT q->>'code' FROM jsonb_array_elements(f.questions) q WHERE q->>'type'='text')),
 s.answers FROM skm.submissions s CROSS JOIN settings f
 WHERE f.version>0 AND (s.format_version='skm-v'||f.version::text OR (f.version=1 AND s.format_version='farmasi-v1'))
), filtered AS MATERIALIZED (
 SELECT * FROM source WHERE ($4::date IS NULL OR day >= $4::date) AND ($5::date IS NULL OR day < $5::date)
 AND ($6::text='' OR unit=$6) AND ($10::bigint IS NULL OR response_id <= $10::bigint)
), keys AS (
 SELECT q->>'code' AS code FROM settings f CROSS JOIN LATERAL jsonb_array_elements(f.questions) q
 WHERE q->>'type'='rating4' AND q->>'group' NOT IN ('Diskriminasi Layanan','Kecurangan Pelayanan','Penerimaan Di Luar Ketentuan','Pungutan Liar','Percaloan')
), scored AS MATERIALIZED (
 SELECT f.*, CASE WHEN (SELECT count(*) FROM keys)>0 AND
 (SELECT count(*) FROM keys k WHERE CASE WHEN jsonb_typeof(f.answers->k.code)='number' THEN (f.answers->>k.code)::numeric BETWEEN 1 AND 4 ELSE false END)=(SELECT count(*) FROM keys)
 THEN (SELECT avg((f.answers->>k.code)::numeric)::float FROM keys k) END AS score
 FROM filtered f
), searched AS (
 SELECT * FROM scored WHERE ($7::text<>'feedback' OR nullif(btrim(comment),'') IS NOT NULL)
 AND ($8::text='' OR strpos(lower(CASE WHEN $7='feedback' THEN concat_ws(' ',unit,comment,day) ELSE concat_ws(' ',id,unit,education,occupation,gender,age,day) END),lower($8))>0)
), items AS (
 SELECT id,response_id::text,to_char(day,'DD/MM/YYYY') AS date,unit,age,gender,education,occupation,score,
 CASE WHEN $7='feedback' THEN left(comment,4000) END AS comment,
 CASE WHEN $7='respondents' THEN (SELECT jsonb_object_agg(k.code,answers->k.code) FROM keys k) END AS answers
 FROM searched WHERE $7 IN ('respondents','feedback','overview')
 ORDER BY day DESC NULLS LAST,searched.response_id DESC LIMIT CASE WHEN $7='overview' THEN 5 ELSE 15 END OFFSET $9::int
), unit_stats AS (
 SELECT unit,e.key AS code,avg((e.value #>> '{}')::numeric)::float AS mean
 FROM scored CROSS JOIN LATERAL jsonb_each(answers) e
 WHERE score IS NOT NULL AND e.key IN(SELECT code FROM keys) AND jsonb_typeof(e.value)='number'
 GROUP BY unit,e.key
), stats AS (
 SELECT e.key AS code,avg((e.value #>> '{}')::numeric)::float AS mean
 FROM scored CROSS JOIN LATERAL jsonb_each(answers) e
 WHERE score IS NOT NULL AND e.key IN(SELECT code FROM keys) AND jsonb_typeof(e.value)='number'
 GROUP BY e.key
)
SELECT jsonb_build_object(
 'version',f.version,'versions',(SELECT jsonb_agg(version ORDER BY version) FROM (SELECT 0 AS version UNION SELECT version FROM skm.form_versions) v),
 'questions',f.questions,'fields',f.fields,
 'total',(SELECT count(*) FROM scored),'valid',(SELECT count(*) FROM scored WHERE score IS NOT NULL),
 'comments',(SELECT count(*) FROM scored WHERE nullif(btrim(comment),'') IS NOT NULL),
 'means',coalesce((SELECT jsonb_object_agg(code,mean) FROM stats),'{}'::jsonb),
 'units',coalesce((SELECT jsonb_agg(t ORDER BY t.unit) FROM (SELECT unit,count(*) AS total,count(*) FILTER(WHERE score IS NOT NULL) AS valid,(SELECT coalesce(jsonb_object_agg(code,mean),'{}'::jsonb) FROM unit_stats us WHERE us.unit=s.unit) AS means FROM scored s GROUP BY unit) t),'[]'::jsonb),
 'unitOptions',coalesce((SELECT jsonb_agg(unit ORDER BY unit) FROM (SELECT DISTINCT unit FROM source) u),'[]'::jsonb),
 'trend',coalesce((SELECT jsonb_agg(t ORDER BY label) FROM (SELECT to_char(date_trunc('month',day),'YYYY-MM') label,count(*) total FROM scored WHERE day IS NOT NULL GROUP BY 1 ORDER BY 1 DESC LIMIT 12) t),'[]'::jsonb),
 'demography',coalesce((SELECT jsonb_agg(t ORDER BY kind,label) FROM (SELECT v.kind,v.label,count(*) total FROM scored CROSS JOIN LATERAL (VALUES ('gender',gender),('education',education),('occupation',occupation),('age',CASE WHEN age IS NULL OR age<0 OR age>120 THEN 'Tidak valid / kosong' WHEN age<=20 THEN '≤20' WHEN age<=30 THEN '21–30' WHEN age<=40 THEN '31–40' WHEN age<=50 THEN '41–50' WHEN age<=60 THEN '51–60' ELSE '>60' END)) v(kind,label) GROUP BY 1,2) t),'[]'::jsonb),
 'records',coalesce((SELECT jsonb_agg(i) FROM items i),'[]'::jsonb),'matched',(SELECT count(*) FROM searched),
 'snapshot',coalesce((SELECT max(response_id)::text FROM filtered),'0')
)::text AS result FROM settings f WHERE f.questions IS NOT NULL;
