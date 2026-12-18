
WITH active AS (
  SELECT coalesce((SELECT version FROM skm.activation
    WHERE effective_at <= now() ORDER BY effective_at DESC, id DESC LIMIT 1), 0) AS version
)
SELECT a.version::text, f.questions::text, f.biodata::text
FROM active a LEFT JOIN skm.form_versions f ON f.version = a.version
WHERE (f.questions IS NULL OR octet_length(f.questions::text) <= 200000)
  AND (f.biodata IS NULL OR octet_length(f.biodata::text) <= 2000000)
