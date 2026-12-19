CREATE TABLE IF NOT EXISTS skm.feedback_followup (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 version integer NOT NULL CHECK (version >= 0),
 response_id bigint NOT NULL CHECK (response_id > 0),
 status text NOT NULL CHECK (status IN ('new','progress','done')),
 note text NOT NULL DEFAULT '' CHECK (char_length(note)<=1000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by bigint NOT NULL,
 UNIQUE(version,response_id)
);
CREATE OR REPLACE FUNCTION skm.save_feedback_followup(v integer,r bigint,s text,n text,actor bigint)
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 INSERT INTO skm.feedback_followup(version,response_id,status,note,updated_by)
 SELECT v,r,s,n,actor WHERE
 (v=0 AND EXISTS (SELECT 1 FROM public.survey_responses x WHERE x.id=r AND nullif(btrim(x.additional_comments),'') IS NOT NULL))
 OR (v>0 AND EXISTS (SELECT 1 FROM skm.submissions x JOIN skm.form_versions f ON f.version=v
 CROSS JOIN LATERAL jsonb_array_elements(f.questions) q
 WHERE x.id=r AND (x.format_version='skm-v'||v::text OR (v=1 AND x.format_version='farmasi-v1'))
 AND q->>'type'='text' AND nullif(btrim(x.answers->>(q->>'code')),'') IS NOT NULL))
 ON CONFLICT(version,response_id) DO UPDATE SET status=EXCLUDED.status,note=EXCLUDED.note,updated_at=now(),updated_by=EXCLUDED.updated_by
 RETURNING id
$$;
REVOKE ALL ON FUNCTION skm.save_feedback_followup(integer,bigint,text,text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION skm.save_feedback_followup(integer,bigint,text,text,bigint) TO skm_v2_prod_manage_rw;
GRANT SELECT ON skm.feedback_followup TO skm_v2_prod_report_ro,skm_v2_prod_backup_ro;
