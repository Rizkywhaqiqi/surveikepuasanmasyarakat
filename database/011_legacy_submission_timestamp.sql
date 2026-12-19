-- Historical records deliberately remain NULL; only future inserts receive a real timestamp.
ALTER TABLE public.survey_responses ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
ALTER TABLE public.survey_responses ALTER COLUMN submitted_at SET DEFAULT now();
GRANT SELECT (submitted_at) ON public.survey_responses TO skm_v2_prod_report_ro;
