-- Apply after 012, before deploying the new reporting worker.
BEGIN;
CREATE TABLE IF NOT EXISTS skm.review_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 version int NOT NULL, response_id bigint NOT NULL,
 kind text NOT NULL CHECK(kind IN ('validity','feedback')),
 value text NOT NULL, category text NOT NULL DEFAULT '',
 note text NOT NULL CHECK(length(note)<=1000),
 actor bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS review_latest ON skm.review_events(version,response_id,kind,id DESC);
CREATE OR REPLACE FUNCTION skm.review_response(v int,r bigint,k text,s text,c text,n text,a bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE event_id bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('skm.review'),hashtext(v::text||':'||r::text));
 IF k='feedback' THEN
  IF c NOT IN ('','Kritik','Saran','Apresiasi','Lainnya') OR (s='done' AND btrim(n)='') THEN RETURN NULL; END IF;
  IF skm.save_feedback_followup(v,r,s,n,a) IS NULL THEN RETURN NULL; END IF;
 ELSIF k='validity' THEN
  IF s NOT IN ('valid','excluded') OR btrim(n)='' THEN RETURN NULL; END IF;
  IF NOT ((v=0 AND EXISTS(SELECT FROM public.survey_responses WHERE id=r)) OR
   (v>0 AND EXISTS(SELECT FROM skm.submissions WHERE id=r AND (format_version='skm-v'||v OR (v=1 AND format_version='farmasi-v1'))))) THEN RETURN NULL; END IF;
 ELSE RETURN NULL;
 END IF;
 INSERT INTO skm.review_events(version,response_id,kind,value,category,note,actor)
 VALUES(v,r,k,s,c,n,a) RETURNING id INTO event_id;
 RETURN event_id;
END $$;
REVOKE ALL ON FUNCTION skm.review_response(int,bigint,text,text,text,text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION skm.review_response(int,bigint,text,text,text,text,bigint) TO skm_v2_prod_manage_rw;
GRANT SELECT ON skm.review_events TO skm_v2_prod_report_ro,skm_v2_prod_backup_ro;
COMMIT;
