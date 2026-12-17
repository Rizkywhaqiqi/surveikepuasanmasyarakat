-- Compare the exact published config used for validation at write time.
WITH active AS (
 SELECT coalesce((SELECT version FROM skm.activation WHERE effective_at<=now()
 ORDER BY effective_at DESC,id DESC LIMIT 1),0) AS version
), matching AS (
 SELECT 1 FROM skm.form_versions f JOIN active a ON f.version=a.version
 WHERE f.version=$2::integer AND f.questions::jsonb=$15::jsonb
 AND f.biodata::jsonb IS NOT DISTINCT FROM $16::jsonb
), receipt AS (
 INSERT INTO skm.submission_receipts(token_id,version)
 SELECT $1::uuid,$2::integer FROM matching
 WHERE $6::date <= (now() AT TIME ZONE 'Asia/Pontianak')::date
 ON CONFLICT(token_id) DO NOTHING RETURNING token_id
), saved AS (
 INSERT INTO skm.submissions(name,email,phone,service_date,age,education,occupation,disability,answers,format_version,service_unit,biodata)
 SELECT $3,$4,$5,$6::date,$7::integer,$8::integer,$9::integer,$10::integer[],$11::jsonb,$12,$13,$14::jsonb FROM receipt
 RETURNING id
)
SELECT CASE
 WHEN EXISTS(SELECT 1 FROM saved) THEN 'created'
 WHEN EXISTS(SELECT 1 FROM receipt) THEN (1/(SELECT count(*) FROM saved))::text
 WHEN EXISTS(SELECT 1 FROM skm.submission_receipts WHERE token_id=$1::uuid AND version=$2::integer) THEN 'duplicate'
 WHEN NOT EXISTS(SELECT 1 FROM matching) THEN 'version_changed'
 WHEN $6::date > (now() AT TIME ZONE 'Asia/Pontianak')::date THEN 'future_date'
 WHEN EXISTS(SELECT 1 FROM skm.submission_receipts WHERE token_id=$1::uuid) THEN 'token_conflict'
 ELSE 'duplicate'
END AS outcome
