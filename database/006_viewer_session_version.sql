ALTER TABLE skm.viewer_accounts ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;
