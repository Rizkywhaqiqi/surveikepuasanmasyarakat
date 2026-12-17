WITH active AS (SELECT coalesce((SELECT version FROM skm.activation WHERE effective_at<=now() ORDER BY effective_at DESC,id DESC LIMIT 1),0) version),
chosen AS (SELECT CASE WHEN $2::int=0 OR EXISTS(SELECT FROM skm.form_versions WHERE version=$2::int) THEN $2::int ELSE (SELECT version FROM active) END version),
draft AS (SELECT id,questions,biodata FROM skm.form_drafts WHERE id=$1::int)
SELECT jsonb_build_object(
 'active',(SELECT version FROM active),
 'versions',coalesce((SELECT jsonb_agg(jsonb_build_object('version',version,'total',jsonb_array_length(questions)) ORDER BY version) FROM skm.form_versions),'[]'::jsonb),
 'drafts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id) ORDER BY id DESC) FROM (SELECT id FROM skm.form_drafts ORDER BY id DESC LIMIT 200) x),'[]'::jsonb),
 'logs',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY effective_at DESC,id DESC) FROM (SELECT id,version,effective_at,actor,effective_at>now() pending FROM skm.activation ORDER BY effective_at DESC,id DESC LIMIT 100) x),'[]'::jsonb),
 'draft',coalesce((SELECT id FROM draft),0),
 'questions',coalesce((SELECT questions FROM draft),(SELECT f.questions FROM skm.form_versions f JOIN chosen c USING(version)),$3::jsonb),
 'biodata',coalesce((SELECT biodata FROM draft),(SELECT f.biodata FROM skm.form_versions f JOIN chosen c USING(version)),$4::jsonb)
)::text
