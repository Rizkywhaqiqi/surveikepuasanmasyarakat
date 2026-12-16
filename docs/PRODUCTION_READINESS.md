# Production readiness — SKM RSUD

## Implemented
- Static survey shell; unique form token via no-store config endpoint.
- Atomic PostgreSQL statement for both survey versions; idempotent receipt.
- Aggregate cache TTL 60 s; active configuration tag invalidated on activation.
- Browser PDF/XLSX/CSV generation; export pages of 500 rows.
- Login rate-limit binding (10 attempts per IP per minute; regional Cloudflare limiter). Existing bcrypt cost preserved.
- Existing 17 database indexes retained; default current-semester dashboard.

## Release acceptance (not yet certified)
- Verify Cloudflare build and deployment commit; authenticated admin login; export all five formats on desktop/iOS.
- Test 10 concurrent submissions in isolated Neon test branch; verify distinct tokens, retries, totals and no orphan rows. Never insert test responses into production.
- Verify cache effectiveness across isolates, CPU p95 and errors. If 1102 persists, move remaining dynamic admin rendering to static shell + lightweight API; consider Neon HTTP/Hyperdrive only after measured benefit.
- Encrypted external database backup, access review, documented restore drill; verify actual provider retention and quotas. Do not commit backups or secrets into the public repository.
- Pagination currently uses OFFSET and can shift if rows change while exporting. For large/active datasets use stable snapshot boundary and keyset pagination before certifying archival reports.
