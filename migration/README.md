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
To build the actual Worker shim, install the lock-compatible CLI with `cargo install wasm-bindgen-cli --version 0.2.130 --locked`, then run `bash migration/backend/build.sh` and use repository Wrangler from migration/backend. No production secrets, DNS, or remote deploys. The pilot has a default-disabled GET /api/survei/config implementation for legacy and modern forms, using a fixed SQL read and token HS256. For an isolated synthetic database only: configure PILOT_DATABASE_URL secret, PILOT_DATABASE_HOST exact Neon compute hostname, PILOT_SESSION_SECRET distinct test secret (32+ characters), CONFIG_LIMITER binding and PILOT_ENABLE_SURVEY_CONFIG=1. Use a database role with SELECT on only necessary configuration tables. Do not use production credentials. POST /api/survei (legacy and modern) is implemented but disabled by default. Modern form additionally requires PILOT_ENABLE_MODERN=1; SQL checks that the published config used for validation still matches at write time. For synthetic testing only, it also requires PILOT_ENABLE_SUBMISSION=1, SURVEY_LIMITER and a distinct PILOT_WRITE_DATABASE_URL secret for a least-privilege writer on the exact same isolated Neon host (never production). Origin, signed token, size, biodata and nine ratings are checked; fixed parameterized SQL inserts receipt, respondent and response in one atomic statement. Login, logout and GET /api/session are implemented behind PILOT_ENABLE_AUTH=0 by default. Synthetic-only auth testing requires PILOT_AUTH_DATABASE_URL (distinct least-privilege reader, same isolated host), PILOT_SESSION_SECRET and LOGIN_LIMITER. SQL checks the existing bcrypt hashes in Postgres and checks account revocation on each identity request. The secure cookie uses the existing name and claims. Do not enable login before the remaining admin routes and access guards are implemented; private records still return 503. Health is not proof of DB connectivity.

CI: .github/workflows/skm-migration-check.yml executes migration/check.sh only on the migration branch, with no deploy or secrets. Previous commit 5d70deb passed GitHub Actions; current commit extends synthetic SQL regression tests.

## Verification (2026-12-17)
- Vite production build PASS with original source fetched from GitHub and root dependencies reused locally.
- HTTP local preview PASS: /, /survei, /admin/login and logo.
- Browser DOM/visual test BLOCKED: Chromium executable missing in environment.
- Rust 1.100.1 release WASM build PASS; 23 native unit tests PASS (score, config, endpoint guard, signature/expiry/tamper, answers). Worker shim/runtime not tested.
- 16 synthetic PostgreSQL scenarios PASS, covering legacy and modern creation/replay, JSONB/array mapping, constraint and trigger rollback, config snapshot/activation changes, future dates, bcrypt for admin/viewer, bad credentials/injection, ambiguous username, and session revocation. Production Neon column types for modern submissions/form config/receipts/admin/viewer were inspected read-only; no records accessed. Run `npm ci --prefix migration/sql-tests` then `npm test --prefix migration/sql-tests`. No private data or production credentials are used. Neon HTTP adapter implemented; actual Neon query and rate-limit binding runtime remain PENDING. Full dashboard, exports, security/regression and CPU testing PENDING.
- No production database changes or deployment.

See INVENTORY.md and TODO.md for outstanding tasks.

## Report pilot (2026-12-17)
- GET /api/admin/report is disabled unless both PILOT_ENABLE_AUTH=1 and PILOT_ENABLE_REPORT=1. Requires a verified active session, REPORT_LIMITER, and separate PILOT_REPORT_DATABASE_URL secret for a least-privilege read-only role on the isolated PILOT_DATABASE_HOST. No production credentials.
- Fixed SQL returns filtered totals, valid-rating means, unit index, demographics without address, trends, and bounded records; no name/contact columns selected. Free-text feedback may contain voluntarily submitted sensitive information; not a guarantee of anonymization. React uses escaped text. Rate limits and auth remain server-side.
- /admin and /admin/* run Worker first; unauthenticated requests redirect to /admin/login (when auth enabled); viewer requests for unimplemented management endpoints are denied. Unimplemented endpoints remain unavailable; no production feature flags changed.
- Vite links dashboard, analytics, respondents, feedback, history; original CSS/chart style reused. Export, forms/monitoring/backup, full historical parity (compare, sorting, detailed answers, integrity chart, original dashboard scoring differences), browser E2E and runtime checks remain outstanding.
- Local checks: 25 Rust unit tests, WASM release build, 20 SQL scenarios (including 4 report scenarios), Vite build PASS. Browser smoke now passes with Chromium headless (desktop 1440×900 and mobile 390×844), historical and baseline modern questions through synthetic submit, five report views, escaped feedback, viewer navigation and unauthenticated redirect. Mock API only; no full visual parity or live runtime verification claim. CI f62e9a9 passed build/SQL tests. Added browser smoke to subsequent CI. Report SQL has synthetic test coverage only. Production remains unchanged.

Run browser smoke after Vite build: `npm ci --prefix migration/browser-tests`, then from that directory `npx playwright install --with-deps chromium --only-shell`, then `npm test --prefix migration/browser-tests` from repository root. Uses mocked API and synthetic data only.

## Management and export pilot — 2026-12-17

- Management endpoints require active admin session, REPORT_LIMITER and same-origin JSON for writes, and are disabled unless PILOT_ENABLE_MANAGEMENT=1. Use distinct least-privilege PILOT_MANAGEMENT_DATABASE_URL and PILOT_BACKUP_DATABASE_URL on the isolated host only. Form mutations use Neon HTTP batch transactions and locks to serialize lifecycle changes. Viewer has no management access.
- Report export reuses the original browser-side PDF/XLSX generator. CSV is formula-escaped; raw export and backups use bounded cursor pages. Demographic address aggregation is admin-only; viewer receives no address breakdown. Compare, sort, answer detail and integrity statistics are implemented. Export parity is not yet verified against the legacy system.
- Current local checks: 29 Rust tests, 25 synthetic SQL cases, Vite/WASM build and browser mock management/download smoke PASS. Browser tests are synthetic, not a live Neon or workerd test. Root npm audit has 12 advisories (2 high, 10 moderate); Rust audit pending. Production release blocked until TODO release gates pass.

### Worker build verification
Pinned wasm-bindgen 0.2.130 build shim and Wrangler dry-run passed (334.05 KiB gzipped). Local workerd HTTP runtime unavailable due to environment networking errors. CI adds default-off local Worker smoke with no secrets. Production Neon selected as eventual target; read-only report v0 SQL ran successfully and returned aggregate 5,710 total/valid. No production records were changed, no connection secrets copied, and no live HTTP-driver or production deployments were performed.

Logout: frontend POST melalui fetch dan redirect eksplisit; gagal logout tidak mengklaim sukses. Admin dan viewer smoke menguji logout serta akses langsung setelah sesi berakhir. Asset responses sekarang menyalin immutable headers sebelum menambah Cache-Control. CI runtime sebelumnya mendeteksi bug tersebut; cek ulang pada commit terbaru.


## Isolated Neon pilot — 2026-12-17

A separate Neon project has been bootstrapped for migration runtime testing:
- Project: `skm-rust-pilot` (PostgreSQL 18, Singapore, 0.25 CU).
- Branch: `main`; database: `dbsurvei`. The database name is intentional: the Rust Neon HTTP endpoint guard currently accepts only the `/dbsurvei` path.
- Compute host: `ep-mute-waterfall-bi1ltj83.c-5.ap-southeast-1.aws.neon.tech`.
- The pilot contains schema-only legacy and modern tables plus two clearly synthetic respondent/response rows. It contains no production rows.
- The report SQL was executed directly against this Neon database and returned the expected two synthetic records and per-unit aggregates. This is a SQL/schema check, not proof that the Worker's Neon HTTP transport is working.

### Worker preview and low-CPU rules

The Wrangler config now names a separate `survei-rust-pilot` Worker and enables only its workers.dev hostname. Every `PILOT_ENABLE_*` feature flag remains `0`; no production route, custom domain, secret, or deployment is changed by this commit. The Worker serves Vite assets through the static asset binding and runs the Rust WASM handler only for API/admin paths. Keep PDF/XLSX generation in the browser, use bounded/paginated SQL, and keep aggregation in PostgreSQL rather than computing over full respondent sets in Worker memory.

Before a preview deployment, add pilot-only secrets in Cloudflare (never commit them):
- `PILOT_DATABASE_URL` — pilot Neon URI for database `dbsurvei`, SSL required.
- `PILOT_DATABASE_HOST` — exact host above.
- `PILOT_SESSION_SECRET` — unique random secret of at least 32 characters.
- Add separate least-privilege pilot credentials for write, report, management and backup roles before enabling those features. Do not reuse a production credential or the Neon owner role.
- Bind the configured rate limiters from Wrangler.

The Neon connection string must be copied into the Cloudflare secret manager by an authorized operator; it is not stored in this repository or chat. Deploy only the `survei-rust-pilot` Worker and verify its workers.dev URL. Start with health/static assets; enable config read only after the database secret is configured; enable submission/report/auth/management independently only after their role grants and runtime tests pass. Do not enable all flags at once.

Remaining blockers: Neon HTTP runtime from Worker, separate role credentials, end-to-end submit/login/report tests, full parity against Next.js, security review, and CPU/latency benchmark. Production remains on the existing Next.js Worker until all release gates pass.

## CPU release gate (18 December 2026)
- Only the isolated `survei-rust-pilot` Worker is eligible for this benchmark. Production stays on Next.js. The pilot config uses Singapore placement and 100% invocation-log sampling for a short controlled benchmark; restore lower sampling after collecting evidence. All feature flags stay off until isolated credentials and grants are verified.
- Run `node migration/backend/pilot-benchmark.mjs --self-test` without network or secrets. After deploying the complete pilot bundle and enabling only survey config against the synthetic database, run `node migration/backend/pilot-benchmark.mjs --collect /tmp/skm-pilot-latency.json`. It sends 30 GET requests for each of health and survey config in batches of 10; it never submits surveys and never saves response bodies or tokens.
- Export matching Cloudflare invocation CPU timings for the pilot, correlated by query parameter `skm_bench` or the returned Ray ID, with one invocation per request. Verify script version, time window, outcome and that every sample is present. CPU data must not be derived from HTTP elapsed time. Create a local JSON file with shape `{"origin":"https://survei-rust-pilot.rsudsmj1.workers.dev","runId":"<report runId>","precision":"floor-ms","samples":[{"id":"<report request id>","path":"/api/health","cpuMs":3}]}`. Do not commit reports or raw logs.
- Run `node migration/backend/pilot-benchmark.mjs --evaluate /tmp/skm-pilot-latency.json /tmp/skm-pilot-cpu.json`. Actual target CPU p95 <= 5 ms, p99 <= 6 ms, observed max <= 7 ms. Workers Logs floor to integer ms, so the gate uses conservative logged thresholds of 4/5/6 ms (respectively); use exact-ms only when the source actually provides precise timing. With just 30 samples per route the nearest-rank p99 equals max; this initial gate is intentionally conservative, not a long-duration SLO.
- This is only a read-only preflight gate, NOT production approval. Submission, login, viewer, reports, export and backup benchmarks and security/parity remain mandatory. Do not claim the full application meets the target until those tests pass. No changes to the existing Worker address, production data, or credentials are authorized by this benchmark.
