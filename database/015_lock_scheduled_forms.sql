BEGIN;
CREATE OR REPLACE FUNCTION skm.form_version_editable(target_version integer)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog
AS $fn$
 SELECT target_version > 0
   AND EXISTS (SELECT 1 FROM skm.form_versions f WHERE f.version=target_version)
   AND NOT EXISTS (SELECT 1 FROM skm.activation a WHERE a.version=target_version
                   )
   AND NOT EXISTS (SELECT 1 FROM skm.submission_receipts r WHERE r.version=target_version)
   AND NOT EXISTS (SELECT 1 FROM skm.submissions s WHERE
      s.format_version='skm-v'||target_version::text OR
      (target_version=1 AND s.format_version='farmasi-v1'))
$fn$;
COMMIT;
