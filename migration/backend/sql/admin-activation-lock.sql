-- Transaction-scoped lock; activation roles retain INSERT/SELECT only.
SELECT pg_advisory_xact_lock(20261218, 2)
