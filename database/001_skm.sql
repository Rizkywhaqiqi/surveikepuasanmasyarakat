BEGIN;
CREATE SCHEMA IF NOT EXISTS skm;
CREATE TABLE IF NOT EXISTS skm.submissions(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, format_version text NOT NULL DEFAULT 'farmasi-v1', name varchar(150), email text, phone varchar(40), service_date date NOT NULL, age integer NOT NULL CHECK(age BETWEEN 0 AND 120), education integer NOT NULL CHECK(education BETWEEN 1 AND 8), occupation integer NOT NULL CHECK(occupation BETWEEN 1 AND 11), disability integer[] NOT NULL DEFAULT '{}', answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='object'), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS submissions_date_idx ON skm.submissions(service_date);
COMMIT;