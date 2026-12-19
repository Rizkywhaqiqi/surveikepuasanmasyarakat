-- One read-only statement, with bounded records and no direct PII fields.
WITH cfg AS (
 SELECT coalesce($1::int,(SELECT version FROM skm.activation WHERE effective_at<=now() ORDER BY effective_at DESC,id DESC LIMIT 1),0) AS version
), settings AS (
 SELECT cfg.version, CASE WHEN cfg.version=0 THEN $2::jsonb ELSE f.questions END AS questions,
   CASE WHEN cfg.version=0 THEN $3::jsonb ELSE coalesce(f.biodata,$3::jsonb) END AS fields
 FROM cfg LEFT JOIN skm.form_versions f USING(version)
), source AS (
 SELECT r.id::text AS id,s.id AS response_id,r.survey_date AS day,
 coalesce(nullif(btrim(r.survey_purpose),''),'Tidak diisi') AS unit,NULL::text AS service_type,r.age,
 coalesce(nullif(btrim(r.gender),''),'Tidak diisi') AS gender,
 coalesce(nullif(btrim(r.education),''),'Tidak diisi') AS education,
 coalesce(nullif(btrim(r.occupation),''),'Tidak diisi') AS occupation,
 coalesce(nullif(btrim(r.address),''),'Tidak diisi') AS address,
 '{}'::jsonb AS profile,s.additional_comments AS comment,
 jsonb_build_object('1',s.question1,'2',s.question2,'3',s.question3,'4',s.question4,'5',s.question5,'6',s.question6,'7',s.question7,'8',s.question8,'9',s.question9) AS answers
 FROM public.respondents r JOIN public.survey_responses s ON s.respondent_id=r.id CROSS JOIN settings f WHERE f.version=0
 UNION ALL
 SELECT s.id::text,s.id,s.service_date,s.service_unit,
 CASE WHEN EXISTS(SELECT 1 FROM jsonb_array_elements(f.fields) fld CROSS JOIN LATERAL jsonb_array_elements(fld->'options') opt
 WHERE fld->>'key'='service_type' AND fld->>'visible'='true' AND opt->>'parent'=s.service_unit AND opt->>'value'=s.biodata->>'service_type')
 THEN s.biodata->>'service_type' END,s.age,coalesce(s.biodata->>'gender','Tidak tersedia'),
 coalesce(s.education::text,'Tidak diisi'),coalesce(s.occupation::text,'Tidak diisi'),coalesce(s.biodata->>'address','Tidak tersedia'),coalesce(s.biodata,'{}'::jsonb),
 (SELECT string_agg(e.value,E'\n' ORDER BY e.key) FROM jsonb_each_text(s.answers) e WHERE e.key IN
  (SELECT q->>'code' FROM jsonb_array_elements(f.questions) q WHERE q->>'type'='text')),
 s.answers FROM skm.submissions s CROSS JOIN settings f
 WHERE f.version>0 AND (s.format_version='skm-v'||f.version::text OR (f.version=1 AND s.format_version='farmasi-v1'))
), filtered AS MATERIALIZED (
 SELECT * FROM source WHERE ($4::date IS NULL OR day >= $4::date) AND ($5::date IS NULL OR day < $5::date)
 AND ($6::text='' OR unit=$6) AND ($13::text='' OR service_type=$13) AND ($10::bigint IS NULL OR response_id <= $10::bigint)
), keys AS (
 SELECT q->>'code' AS code FROM settings f CROSS JOIN LATERAL jsonb_array_elements(f.questions) q
 WHERE q->>'type'='rating4' AND q->>'group' NOT IN ('Diskriminasi Layanan','Kecurangan Pelayanan','Penerimaan Di Luar Ketentuan','Pungutan Liar','Percaloan')
), scored AS MATERIALIZED (
 SELECT f.*,coalesce(review.value='excluded',false) excluded,
 CASE profile->>'_anonymous' WHEN 'true' THEN 'Anonim' WHEN 'false' THEN 'Non-Anonim' ELSE 'Tidak tercatat' END privacy,
 CASE WHEN review.value IS DISTINCT FROM 'excluded' AND (SELECT count(*) FROM keys)>0 AND
 (SELECT count(*) FROM keys k WHERE CASE WHEN jsonb_typeof(f.answers->k.code)='number' THEN (f.answers->>k.code)::numeric BETWEEN 1 AND 4 ELSE false END)=(SELECT count(*) FROM keys)
 THEN (SELECT avg((f.answers->>k.code)::numeric)::float FROM keys k) END AS score
 FROM filtered f
 LEFT JOIN LATERAL (SELECT value FROM skm.review_events WHERE version=(SELECT version FROM settings)
 AND response_id=f.response_id AND kind='validity' ORDER BY id DESC LIMIT 1) review ON true
), searched AS (
 SELECT scored.*,coalesce(tag.category,'') category,coalesce(fu.status,'new') AS followup_status,coalesce(fu.note,'') AS followup_note FROM scored
 LEFT JOIN skm.feedback_followup fu ON $7::text='feedback' AND fu.version=(SELECT version FROM settings) AND fu.response_id=scored.response_id
 LEFT JOIN LATERAL (SELECT category FROM skm.review_events WHERE version=(SELECT version FROM settings)
 AND response_id=scored.response_id AND kind='feedback' ORDER BY id DESC LIMIT 1) tag ON $7='feedback'
 WHERE ($7<>'respondents' OR $17::text='' OR privacy=$17)
 AND ($7<>'feedback' OR $18::text='' OR coalesce(nullif(tag.category,''),'Belum dikategorikan')=$18)

 AND ($7::text<>'feedback' OR nullif(btrim(comment),'') IS NOT NULL)
 AND ($8::text='' OR strpos(lower(CASE WHEN $7='feedback' THEN concat_ws(' ',unit,service_type,comment,day) ELSE concat_ws(' ',scored.id,scored.response_id,CASE WHEN $16::boolean THEN profile->>'name' END,unit,service_type,education,occupation,gender,age,day) END),lower($8))>0)
), final_set AS (SELECT * FROM searched WHERE $7<>'feedback' OR $14::text='' OR followup_status=$14), items AS (
 SELECT id,response_id::text,privacy,excluded,category,
 CASE WHEN $16 AND $7='respondents' AND privacy<>'Anonim' THEN profile->>'name' END AS name,
 CASE WHEN $16 AND $7 IN ('respondents','feedback') THEN
 (SELECT jsonb_agg(jsonb_build_object('status',value,'at',created_at,'actor',actor,'note',note,'category',category) ORDER BY id DESC)
 FROM skm.review_events h WHERE h.version=(SELECT version FROM settings) AND h.response_id=final_set.response_id
 AND kind=CASE WHEN $7='feedback' THEN 'feedback' ELSE 'validity' END) END AS history,
 to_char(day,'DD/MM/YYYY') AS date,unit,service_type,age,gender,education,occupation,score,
 CASE WHEN $7='feedback' THEN left(comment,4000) END AS comment,
 CASE WHEN $7='feedback' THEN followup_status END AS followup_status, CASE WHEN $7='feedback' AND $16 THEN followup_note END AS followup_note,
 CASE WHEN $7='respondents' THEN (SELECT jsonb_object_agg(q->>'code',CASE WHEN jsonb_typeof(answers->(q->>'code'))='number' THEN answers->(q->>'code') END) FROM settings CROSS JOIN LATERAL jsonb_array_elements(questions) q WHERE q->>'type'<>'text') END AS answers
 FROM final_set WHERE $7 IN ('respondents','feedback','overview')
 ORDER BY 
 CASE WHEN $11::text='date' AND $12::text='asc' THEN day END ASC NULLS LAST,
 CASE WHEN $11='date' AND $12='desc' THEN day END DESC NULLS LAST,
 CASE WHEN $11='id' AND $12='asc' THEN final_set.response_id END ASC NULLS LAST,
 CASE WHEN $11='id' AND $12='desc' THEN final_set.response_id END DESC NULLS LAST,
 CASE WHEN $11='unit' AND $12='asc' THEN unit END ASC NULLS LAST,
 CASE WHEN $11='unit' AND $12='desc' THEN unit END DESC NULLS LAST,
 CASE WHEN $11='age' AND $12='asc' THEN age END ASC NULLS LAST,
 CASE WHEN $11='age' AND $12='desc' THEN age END DESC NULLS LAST,
 CASE WHEN $11='education' AND $12='asc' THEN education END ASC NULLS LAST,
 CASE WHEN $11='education' AND $12='desc' THEN education END DESC NULLS LAST,
 CASE WHEN $11='occupation' AND $12='asc' THEN occupation END ASC NULLS LAST,
 CASE WHEN $11='occupation' AND $12='desc' THEN occupation END DESC NULLS LAST,
 CASE WHEN $11='score' AND $12='asc' THEN score END ASC NULLS LAST,
 CASE WHEN $11='score' AND $12='desc' THEN score END DESC NULLS LAST,
 day DESC NULLS LAST,final_set.response_id DESC LIMIT CASE WHEN $7='overview' THEN 5 ELSE $15::int END OFFSET $9::int
), rating_counts AS (
 SELECT e.key AS code,(e.value#>>'{}')::numeric AS rating,count(*) AS n
 FROM scored s CROSS JOIN LATERAL jsonb_each(s.answers) e
 WHERE NOT s.excluded AND $7::text IN ('analytics','overview') AND jsonb_typeof(e.value)='number'
 GROUP BY 1,2
), distribution AS (
 SELECT q->>'code' AS code,jsonb_agg(coalesce(c.n,0) ORDER BY r) AS counts,
 sum(coalesce(c.n,0)) AS answered,sum(r*c.n)::float/nullif(sum(c.n),0) AS mean
 FROM settings CROSS JOIN LATERAL jsonb_array_elements(questions) q
 CROSS JOIN LATERAL generate_series(1,CASE WHEN q->>'type'='rating10' THEN 10 ELSE 4 END) r
 LEFT JOIN rating_counts c ON c.code=q->>'code' AND c.rating=r
 WHERE q->>'type' IN ('rating4','rating10') AND $7::text IN ('analytics','overview')
 GROUP BY 1
), unit_stats AS (
 SELECT unit,e.key AS code,avg((e.value #>> '{}')::numeric)::float AS mean
 FROM scored CROSS JOIN LATERAL jsonb_each(answers) e
 WHERE $7::text IN ('analytics','overview','units') AND score IS NOT NULL AND e.key IN(SELECT code FROM keys) AND jsonb_typeof(e.value)='number'
 GROUP BY unit,e.key
), service_stats AS (
 SELECT unit,service_type,e.key AS code,avg((e.value #>> '{}')::numeric)::float AS mean
 FROM scored CROSS JOIN LATERAL jsonb_each(answers) e
 WHERE $7::text IN ('analytics','overview','units') AND service_type IS NOT NULL AND score IS NOT NULL AND e.key IN(SELECT code FROM keys) AND jsonb_typeof(e.value)='number'
 GROUP BY unit,service_type,e.key
), stats AS (
 SELECT e.key AS code,avg((e.value #>> '{}')::numeric)::float AS mean
 FROM scored CROSS JOIN LATERAL jsonb_each(answers) e
 WHERE score IS NOT NULL AND e.key IN(SELECT code FROM keys) AND jsonb_typeof(e.value)='number'
 GROUP BY e.key
)
SELECT jsonb_build_object(
 'version',f.version,'versions',(SELECT jsonb_agg(version ORDER BY version) FROM (SELECT 0 AS version UNION SELECT version FROM skm.form_versions) v),
 'unscoped',($6='' AND $13=''),'questions',f.questions,'fields',f.fields,
 'distribution',coalesce((SELECT jsonb_object_agg(code,to_jsonb(d)) FROM distribution d),'{}'::jsonb),
 'total',(SELECT count(*) FROM scored),'valid',(SELECT count(*) FROM scored WHERE score IS NOT NULL),
 'privacyCounts',(SELECT jsonb_object_agg(privacy,n) FROM (SELECT privacy,count(*) n FROM scored GROUP BY privacy) pc),
 'statusCounts',(SELECT jsonb_object_agg(followup_status,n) FROM (SELECT followup_status,count(*) n FROM searched WHERE $7='feedback' GROUP BY followup_status) sc),
 'comments',(SELECT count(*) FROM scored WHERE nullif(btrim(comment),'') IS NOT NULL),
 'means',coalesce((SELECT jsonb_object_agg(code,mean) FROM stats),'{}'::jsonb),
 'units',coalesce((SELECT jsonb_agg(t ORDER BY t.unit) FROM (SELECT unit,count(*) AS total,count(*) FILTER(WHERE score IS NOT NULL) AS valid,(SELECT coalesce(jsonb_object_agg(code,mean),'{}'::jsonb) FROM unit_stats us WHERE us.unit=s.unit) AS means FROM scored s GROUP BY unit) t),'[]'::jsonb),
 'services',coalesce((SELECT jsonb_agg(t ORDER BY t.unit,t.service_type) FROM (SELECT unit,service_type,count(*) AS total,count(*) FILTER(WHERE score IS NOT NULL) AS valid,(SELECT coalesce(jsonb_object_agg(code,mean),'{}'::jsonb) FROM service_stats us WHERE us.unit=s.unit AND us.service_type=s.service_type) AS means FROM scored s WHERE service_type IS NOT NULL GROUP BY unit,service_type) t),'[]'::jsonb),
 'unitOptions',coalesce((SELECT jsonb_agg(unit ORDER BY unit) FROM (SELECT DISTINCT unit FROM source) u),'[]'::jsonb),
 'trend',coalesce((SELECT jsonb_agg(t ORDER BY label) FROM (SELECT to_char(date_trunc('month',day),'YYYY-MM') label,count(*) total FROM scored WHERE $7::text IN ('analytics','overview') AND day IS NOT NULL GROUP BY 1 ORDER BY 1 DESC LIMIT 12) t),'[]'::jsonb),
 'demography',coalesce((SELECT jsonb_agg(t ORDER BY kind,label) FROM (SELECT v.kind,v.label,count(*) total FROM scored CROSS JOIN LATERAL (VALUES ('gender',gender),('education',education),('occupation',occupation),('address',address),('unit',unit),('age',CASE WHEN age IS NULL THEN 'Tidak diisi' WHEN age<1 OR age>120 THEN 'Tidak valid / kosong' WHEN age<=20 THEN '≤20' WHEN age<=30 THEN '21–30' WHEN age<=40 THEN '31–40' WHEN age<=50 THEN '41–50' WHEN age<=60 THEN '51–60' ELSE '>60' END)) v(kind,label) WHERE $7::text IN ('analytics','overview','demography') GROUP BY 1,2 UNION ALL
 SELECT field->>'key' AS kind,coalesce(selected.value,'Tidak diisi') AS label,count(*) AS total
 FROM scored s CROSS JOIN settings cfg
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(cfg.fields)='array' THEN cfg.fields ELSE '[]'::jsonb END) field
 LEFT JOIN LATERAL (
   SELECT DISTINCT v.value
   FROM jsonb_array_elements_text(CASE jsonb_typeof(s.profile->(field->>'key'))
     WHEN 'array' THEN s.profile->(field->>'key') WHEN 'string' THEN jsonb_build_array(s.profile->(field->>'key')) ELSE '[]'::jsonb END) v(value)
   WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(field->'options')='array' THEN field->'options' ELSE '[]'::jsonb END) opt WHERE opt->>'value'=v.value)
 ) selected ON true
 WHERE $7::text IN ('analytics','overview','demography') AND cfg.version>0 AND field->>'visible'='true' AND field->>'type' IN ('select','radio','multiselect')
 AND field->>'key' NOT IN ('unit','age','gender','address','education','occupation','name','email','phone','service_date','nik','no_rm','medical_record_number')
 GROUP BY 1,2) t),'[]'::jsonb),
  'integrity',coalesce((SELECT jsonb_object_agg(code,mean) FROM (SELECT e.key code,avg((e.value #>> '{}')::numeric)::float mean FROM filtered CROSS JOIN LATERAL jsonb_each(answers) e WHERE jsonb_typeof(e.value)='number' AND e.key IN(SELECT q->>'code' FROM settings CROSS JOIN LATERAL jsonb_array_elements(questions) q WHERE q->>'type'='rating10' OR q->>'group' IN ('Diskriminasi Layanan','Kecurangan Pelayanan','Penerimaan Di Luar Ketentuan','Pungutan Liar','Percaloan')) GROUP BY e.key) i),'{}'::jsonb),
 'records',coalesce((SELECT jsonb_agg(i) FROM items i),'[]'::jsonb),'matched',(SELECT count(*) FROM final_set),
 'snapshot',coalesce((SELECT max(response_id)::text FROM filtered),'0')
)::text AS result FROM settings f WHERE f.questions IS NOT NULL;

