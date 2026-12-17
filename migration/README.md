# SKM migration pilot

Only replace stack, preserve layout, features, API and database. Do not deploy to the existing survei Worker. This branch is NOT production ready.

## Build frontend (from repo root)
1. Install root dependencies using the existing package manager/lockfile.
2. Run `npm ci --prefix migration/frontend`.
3. Run `npm run build --prefix migration/frontend`.
4. Run `npm run preview --prefix migration/frontend` for static preview.

Vite reuses original home, survey, biodata, login components, styles, logos; route-specific JS is lazy-loaded. Only approved original assets are copied. Legacy Next.js generated HTML must not shadow SPA routes. No backend proxy to production exists.

## Rust local preview
Rust 1.100.1 and wasm32-unknown-unknown target used in verification. Run:
```sh
cargo test --locked --manifest-path migration/backend/Cargo.toml
cargo build --locked --manifest-path migration/backend/Cargo.toml --target wasm32-unknown-unknown --release
```
To build the actual Worker shim, install compatible worker-build (not yet tested), then use repository Wrangler from migration/backend. No production secrets, DNS, or remote deploys. The pilot has a default-disabled GET /api/survei/config implementation for legacy and modern forms, using a fixed SQL read and token HS256. For an isolated synthetic database only: configure PILOT_DATABASE_URL secret, PILOT_DATABASE_HOST exact Neon compute hostname, PILOT_SESSION_SECRET distinct test secret (32+ characters), CONFIG_LIMITER binding and PILOT_ENABLE_SURVEY_CONFIG=1. Use a database role with SELECT on only necessary configuration tables. Do not use production credentials. POST /api/survei (legacy and modern) is implemented but disabled by default. Modern form additionally requires PILOT_ENABLE_MODERN=1; SQL checks that the published config used for validation still matches at write time. For synthetic testing only, it also requires PILOT_ENABLE_SUBMISSION=1, SURVEY_LIMITER and a distinct PILOT_WRITE_DATABASE_URL secret for a least-privilege writer on the exact same isolated Neon host (never production). Origin, signed token, size, biodata and nine ratings are checked; fixed parameterized SQL inserts receipt, respondent and response in one atomic statement. Login, logout and GET /api/session are implemented behind PILOT_ENABLE_AUTH=0 by default. Synthetic-only auth testing requires PILOT_AUTH_DATABASE_URL (distinct least-privilege reader, same isolated host), PILOT_SESSION_SECRET and LOGIN_LIMITER. SQL checks the existing bcrypt hashes in Postgres and checks account revocation on each identity request. The secure cookie uses the existing name and claims. Do not enable login before the remaining admin routes and access guards are implemented; private records still return 503. Health is not proof of DB connectivity.

CI: .github/workflows/skm-migration-check.yml executes migration/check.sh only on the migration branch, with no deploy or secrets. Previous commit 5d70deb passed GitHub Actions; current commit extends synthetic SQL regression tests.

## Verification (2026-12-17)
- Vite production build PASS with original source fetched from GitHub and root dependencies reused locally.
- HTTP local preview PASS: /, /survei, /admin/login and logo.
- Browser DOM/visual test BLOCKED: Chromium executable missing in environment.
- Rust 1.100.1 release WASM build PASS; 23 native unit tests PASS (score, config, endpoint guard, signature/expiry/tamper, answers). Worker shim/runtime not tested.
- 16 synthetic PostgreSQL scenarios PASS, covering legacy and modern creation/replay, JSONB/array mapping, constraint and trigger rollback, config snapshot/activation changes, future dates, bcrypt for admin/viewer, bad credentials/injection, ambiguous username, and session revocation. Production Neon column types for modern submissions/form config/receipts/admin/viewer were inspected read-only; no records accessed. Run `npm ci --prefix migration/sql-tests` then `npm test --prefix migration/sql-tests`. No private data or production credentials are used. Neon HTTP adapter implemented; actual Neon query and rate-limit binding runtime remain PENDING. Full dashboard, exports, security/regression and CPU testing PENDING.
- No production database changes or deployment.

See INVENTORY.md and TODO.md for outstanding tasks.
