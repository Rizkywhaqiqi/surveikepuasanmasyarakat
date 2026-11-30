CREATE INDEX IF NOT EXISTS skm_submissions_version_unit_date_idx ON skm.submissions(format_version,service_unit,service_date);
CREATE INDEX IF NOT EXISTS skm_activation_effective_idx ON skm.activation(effective_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS respondents_survey_date_idx ON public.respondents(survey_date);
CREATE INDEX IF NOT EXISTS respondents_unit_date_idx ON public.respondents(survey_purpose,survey_date);
CREATE TABLE IF NOT EXISTS skm.submission_receipts(token_id uuid PRIMARY KEY,version integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now());