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
To build the actual Worker shim, install compatible worker-build (not yet tested), then use repository Wrangler from migration/backend. No production secrets, DNS, or remote deploys. The pilot has a default-disabled GET /api/survei/config implementation for legacy version 0, using a fixed SQL read and token HS256. For an isolated synthetic database only: configure PILOT_DATABASE_URL secret, PILOT_DATABASE_HOST exact Neon compute hostname, PILOT_SESSION_SECRET distinct test secret (32+ characters), CONFIG_LIMITER binding and PILOT_ENABLE_SURVEY_CONFIG=1. Use a database role with SELECT on only necessary configuration tables. Do not use production credentials. Modern config remains blocked until schema parity. Legacy POST /api/survei is implemented but disabled by default. For synthetic testing only, it also requires PILOT_ENABLE_SUBMISSION=1, SURVEY_LIMITER and a distinct PILOT_WRITE_DATABASE_URL secret for a least-privilege writer on the exact same isolated Neon host (never production). Origin, signed token, size, biodata and nine ratings are checked; fixed parameterized SQL inserts receipt, respondent and response in one atomic statement. Login and private records still return 503. Health is not proof of DB connectivity.

CI: .github/workflows/skm-migration-check.yml executes migration/check.sh only on the migration branch, with no deploy or secrets. Previous commit 5ff713e passed GitHub Actions; current commit adds synthetic SQL regression tests.

## Verification (2026-12-17)
- Vite production build PASS with original source fetched from GitHub and root dependencies reused locally.
- HTTP local preview PASS: /, /survei, /admin/login and logo.
- Browser DOM/visual test BLOCKED: Chromium executable missing in environment.
- Rust 1.100.1 release WASM build PASS; 14 native unit tests PASS (score, config, endpoint guard, signature/expiry/tamper, answers). Worker shim/runtime not tested.
- Five synthetic PostgreSQL tests PASS: creation/replay, literal feedback, rollback on constraint failure, future date, version switch and rollback on suppressed insert. Run `npm ci --prefix migration/sql-tests` then `npm test --prefix migration/sql-tests`. No private data or production credentials are used. Neon HTTP adapter implemented; actual Neon query and rate-limit binding runtime remain PENDING. Full dashboard, exports, security/regression and CPU testing PENDING.
- No production database changes or deployment.

See INVENTORY.md and TODO.md for outstanding tasks.
