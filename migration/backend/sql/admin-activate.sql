INSERT INTO skm.activation(version,effective_at,actor)
SELECT $1::int,coalesce($2::timestamptz,now()),$3::text
WHERE ($1::int=0 OR EXISTS(SELECT FROM skm.form_versions WHERE version=$1::int))
 AND ($2::timestamptz IS NULL OR $2::timestamptz>now())
 AND ($2::timestamptz IS NULL OR NOT EXISTS(SELECT FROM skm.activation WHERE effective_at=$2::timestamptz))
RETURNING id::text
