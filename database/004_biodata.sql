ALTER TABLE skm.form_versions ADD COLUMN IF NOT EXISTS biodata jsonb;
ALTER TABLE skm.form_drafts ADD COLUMN IF NOT EXISTS biodata jsonb;
ALTER TABLE skm.submissions ADD COLUMN IF NOT EXISTS biodata jsonb;
ALTER TABLE skm.submissions ALTER COLUMN age DROP NOT NULL;
ALTER TABLE skm.submissions ALTER COLUMN education DROP NOT NULL;
ALTER TABLE skm.submissions ALTER COLUMN occupation DROP NOT NULL;