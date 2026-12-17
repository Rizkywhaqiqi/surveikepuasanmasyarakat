-- Apply to the isolated test branch first. Existing bcrypt hashes and costs are unchanged.
-- The extension moves bcrypt computation out of the 10ms Worker request budget.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
