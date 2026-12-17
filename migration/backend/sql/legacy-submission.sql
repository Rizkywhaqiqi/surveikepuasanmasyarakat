-- Single atomic statement. Parameters match public legacy form fields.
WITH active AS (
  SELECT coalesce((SELECT version FROM skm.activation
    WHERE effective_at <= now() ORDER BY effective_at DESC, id DESC LIMIT 1), 0) AS version
), receipt AS (
  INSERT INTO skm.submission_receipts(token_id,version)
  SELECT $1::uuid, 0 FROM active
  WHERE version=0 AND $3::date <= (now() AT TIME ZONE 'Asia/Pontianak')::date
  ON CONFLICT (token_id) DO NOTHING RETURNING token_id
), respondent AS (
  INSERT INTO public.respondents(survey_purpose,survey_date,age,gender,education,address,occupation)
  SELECT $2,$3::date,$4::integer,$5,$6,$7,$8 FROM receipt RETURNING id
), saved AS (
  INSERT INTO public.survey_responses(respondent_id,question1,question2,question3,
    question4,question5,question6,question7,question8,question9,additional_comments)
  SELECT id,$9::integer,$10::integer,$11::integer,$12::integer,$13::integer,
    $14::integer,$15::integer,$16::integer,$17::integer,$18 FROM respondent
  RETURNING id
)
SELECT CASE
  WHEN EXISTS(SELECT 1 FROM saved) THEN 'created'
  -- If a trigger suppresses either INSERT, force rollback of the receipt.
  WHEN EXISTS(SELECT 1 FROM receipt) THEN (1/(SELECT count(*) FROM saved))::text
  WHEN EXISTS(SELECT 1 FROM skm.submission_receipts WHERE token_id=$1::uuid AND version=0) THEN 'duplicate'
  WHEN (SELECT version FROM active)<>0 THEN 'version_changed'
  WHEN $3::date > (now() AT TIME ZONE 'Asia/Pontianak')::date THEN 'future_date'
  WHEN EXISTS(SELECT 1 FROM skm.submission_receipts WHERE token_id=$1::uuid) THEN 'token_conflict'
  ELSE 'duplicate'
END AS outcome
