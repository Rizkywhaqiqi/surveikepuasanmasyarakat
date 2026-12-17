-- Atomic move from draft to immutable version. Concurrent publishers may
-- collide on version PK; the losing transaction rolls back and can retry.
WITH chosen AS (
 SELECT id,questions,coalesce(biodata,$3::jsonb) biodata FROM skm.form_drafts
 WHERE id=$1::int AND questions=$2::jsonb AND coalesce(biodata,$3::jsonb)=$3::jsonb FOR UPDATE
), inserted AS (
 INSERT INTO skm.form_versions(version,questions,biodata)
 SELECT (SELECT coalesce(max(version),0)+1 FROM skm.form_versions),questions,biodata FROM chosen RETURNING version
), deleted AS (
 DELETE FROM skm.form_drafts WHERE id IN(SELECT id FROM chosen) AND EXISTS(SELECT FROM inserted) RETURNING id
)
SELECT version::text FROM inserted WHERE EXISTS(SELECT FROM deleted)
