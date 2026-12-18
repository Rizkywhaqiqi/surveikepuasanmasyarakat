-- Isolated synthetic Neon pilot ONLY. Never run against production.
-- Inserts a NEW form version and activation; preserves existing versions/responses.
-- Run with the pilot owner role, not the read-only Worker role.
BEGIN;
DO $guard$
BEGIN
  IF current_database() <> 'dbsurvei' OR current_user <> 'skm_pilot' THEN
    RAISE EXCEPTION 'Expected isolated SKM pilot owner and dbsurvei';
  END IF;
END
$guard$;
LOCK TABLE skm.form_versions, skm.activation IN SHARE ROW EXCLUSIVE MODE;
WITH config AS (
  SELECT
    '[{"code":"r1","text":"PILOT - Bagaimana kemudahan prosedur pelayanan?","group":"Pelayanan","type":"rating4"},{"code":"i1","text":"PILOT - Bagaimana tingkat kepentingan pelayanan?","group":"Pelayanan","type":"rating10"},{"code":"comment","text":"PILOT - Saran pengujian (jangan masukkan data pribadi)","group":"Saran","type":"text"}]'::jsonb AS questions,
    '[{"key":"unit","label":"Unit uji (PILOT)","type":"select","visible":true,"required":true,"options":[{"value":"1","label":"Unit uji sintetis"}]},{"key":"service_date","label":"Tanggal layanan uji","type":"date","visible":true,"required":true,"options":[]},{"key":"age","label":"Usia sintetis","type":"number","visible":true,"required":false,"options":[]}]'::jsonb AS biodata
), inserted AS (
  INSERT INTO skm.form_versions(version,questions,biodata)
  SELECT (SELECT coalesce(max(version),0)+1 FROM skm.form_versions), questions, biodata
  FROM config RETURNING version
)
INSERT INTO skm.activation(id,version,effective_at,actor)
SELECT (SELECT coalesce(max(id),0)+1 FROM skm.activation), version, now(), 'pilot-v2-synthetic-audit'
FROM inserted RETURNING version;
COMMIT;
