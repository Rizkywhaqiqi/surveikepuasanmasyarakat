-- Widen storage for new 1–200 age inputs; keep existing age 0 records valid.
-- Run atomically before deploying the updated survey validator.
ALTER TABLE skm.submissions DROP CONSTRAINT submissions_age_check, ADD CONSTRAINT submissions_age_check CHECK (age BETWEEN 0 AND 200);
