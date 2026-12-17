WITH modified AS (
 UPDATE skm.form_drafts SET questions=$2::jsonb,biodata=$3::jsonb,updated_at=now()
 WHERE id=$1::int AND $1::int>0 RETURNING id
), inserted AS (
 INSERT INTO skm.form_drafts(questions,biodata) SELECT $2::jsonb,$3::jsonb WHERE $1::int=0 RETURNING id
)
SELECT id::text FROM modified UNION ALL SELECT id::text FROM inserted
