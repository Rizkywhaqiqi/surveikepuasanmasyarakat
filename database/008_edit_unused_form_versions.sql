-- Add a narrow, owner-mediated edit path; do not grant table UPDATE to management.
-- Apply as the database owner in a single transaction. No survey data is changed.
CREATE FUNCTION skm.form_version_editable(target_version integer)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog
AS $fn$
 SELECT target_version > 0
   AND EXISTS (SELECT 1 FROM skm.form_versions f WHERE f.version=target_version)
   AND NOT EXISTS (SELECT 1 FROM skm.activation a WHERE a.version=target_version
                   AND a.effective_at <= clock_timestamp() + interval '1 minute')
   AND NOT EXISTS (SELECT 1 FROM skm.submission_receipts r WHERE r.version=target_version)
   AND NOT EXISTS (SELECT 1 FROM skm.submissions s WHERE
      s.format_version='skm-v'||target_version::text OR
      (target_version=1 AND s.format_version='farmasi-v1'))
$fn$;
CREATE FUNCTION skm.edit_unused_form_version(target_version integer, new_questions jsonb, new_biodata jsonb, expected_revision text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog
SET lock_timeout = '5s'
AS $fn$
DECLARE saved text;
BEGIN
 -- Same transaction-wide lock as immediate and scheduled activation.
 PERFORM pg_advisory_xact_lock(20261218,2);
 IF NOT skm.form_version_editable(target_version) THEN RETURN NULL; END IF;
 IF jsonb_typeof(new_questions) IS DISTINCT FROM 'array' OR jsonb_typeof(new_biodata) IS DISTINCT FROM 'array'
    OR jsonb_array_length(new_questions)=0 OR octet_length(new_questions::text)>200000
    OR octet_length(new_biodata::text)>2000000 THEN RETURN NULL; END IF;
 UPDATE skm.form_versions f SET questions=new_questions,biodata=new_biodata
 WHERE f.version=target_version
   AND md5(jsonb_build_array(f.questions,f.biodata)::text)=expected_revision
   AND skm.form_version_editable(target_version)
 RETURNING f.version::text INTO saved;
 RETURN saved;
END
$fn$;
REVOKE ALL ON FUNCTION skm.form_version_editable(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION skm.edit_unused_form_version(integer,jsonb,jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION skm.form_version_editable(integer) TO skm_v2_prod_manage_rw;
GRANT EXECUTE ON FUNCTION skm.edit_unused_form_version(integer,jsonb,jsonb,text) TO skm_v2_prod_manage_rw;
