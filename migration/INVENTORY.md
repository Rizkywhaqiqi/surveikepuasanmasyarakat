# Inventaris migrasi tanpa redesign

Baseline: branch migration/react-vite-rust, commit bd61aa32d8e7d0b1b7f9791be671c7731226189f. Seluruh route dan modul baseline dipetakan; status implementasi bukan bukti parity produksi.

| URL / fitur | Sumber baseline | Status pada pilot React/Rust |
|---|---|---|
| / | app/page.tsx, public-nav, globals.css | Vite, aset asli |
| /survei | survey/page, survey-loader, survey-client, bio-fields, loading/error | Vite, validasi biodata, browser smoke mock historis/modern PASS; runtime E2E pending |
| /admin/login | login/page.tsx, login.css | Vite, POST login Rust |
| /admin | admin/page, report, dashboard.css | report API dan React, KPI, grafik |
| /admin/analytics | analytics/page, report, report-charts | React, demografi dasar dan unsur |
| /admin/respondents | respondents/page, report | React, data terbatas tanpa nama/kontak, pagination |
| /admin/feedback | feedback/page, report | React, pencarian masukan |
| /admin/history | history/page, history.css | React, versi/masa/unit/tab/snapshot; compare, sorting, detail, export dan parity belum |
| /admin/forms | forms/page, actions, editor, confirm-button | belum; admin-only |
| /admin/monitoring | monitoring/page, actions | belum; admin-only |
| /admin/backup | backup/page, backup-client | belum; admin-only |
| /admin/history/export | history/export/route, export-menu, generate-report | belum; summary/raw/pdf/full/xlsx, cursor/snapshot, unit & demografi |
| GET /api/survei/config | api/survei/config/route | read config + token, rate limit, default-off |
| POST /api/survei | api/survei/route | legacy/modern atomic receipt, version & body validation, default-off |
| POST /api/login | api/login/route | PostgreSQL bcrypt, signed session dan limiter, default-off |
| POST /api/logout | api/logout/route | same-origin, hapus cookie |
| POST /api/admin/backup | api/admin/backup/route | belum; admin-only, rate limit |
| Server actions (forms, monitoring) | app/admin/forms/actions, monitoring/actions | belum; ganti ke endpoint Rust |
| GET /api/session | pengganti identity dari lib/auth.ts | pilot, cek pencabutan sesi |
| GET /api/admin/report | pengganti query dari report.tsx dan lib/history.ts | pilot read-only, flag, auth, limiter |

## Modul lintas halaman
- app/layout, public-nav, admin/sidebar, admin/error/loading, survey/error/loading: layout, navigasi dan fallback.
- lib/auth (role, sesi, hashing), db (pool), edge-cache (agregat), limit (rate limits), request (body/origin), forms (active version dan validasi), biodata (dynamic fields), history (filter/scoring), report-charts (grafik), backup (SQL dump), logo (export), new-questions.json (konfigurasi modern).
- public/logo-kayong-utara.webp, survey-hero.svg, survey-mark.svg, _headers; hindari HTML hasil build Next yang menimpa SPA.
- React pilot mempertahankan nama route dan CSS dashboard; browser smoke desktop/mobile tanpa horizontal overflow PASS; layout belum dibandingkan screenshot; tidak boleh dianggap visual parity.

## Schema dan migrasi
| Migration | Isi |
|---|---|
| 001_skm.sql | skm.submissions dan index tanggal |
| 002_versions.sql | skm.form_versions, skm.form_drafts, skm.activation, service_unit |
| 003_reliability.sql | index versi/unit/tanggal, activation, responden; skm.submission_receipts |
| 004_biodata.sql | field JSONB, biodata jawaban, nullable demografi |
| 005_viewer_accounts.sql | skm.viewer_accounts, role akses monitoring |
| 006_viewer_session_version.sql | pencabutan sesi viewer via session_version |
| 007_pgcrypto_auth.sql | pgcrypto untuk autentikasi bcrypt |
- Legacy: public.respondents; public.survey_responses (sembilan rating dan komentar); public.admin (akun admin).
- Sumber schema: database/*.sql, query di lib, inspeksi kolom Neon read-only sebelumnya; belum dump schema lengkap actual production.
- Dataset tes PGlite sintetis; tidak mengakses atau menyalin data pasien/production.

## Konfigurasi dan operasi
- Baseline: .env.example DATABASE_URL/SESSION_SECRET, next.config.ts, open-next.config.ts, wrangler.jsonc, postcss.config.mjs, tsconfig.json, package*.json, scripts/stage-public.mjs.
- Pilot: migration/backend/Cargo.toml dan Cargo.lock, wrangler.jsonc (worker terpisah, default-off), migration/frontend/vite.config.js dan package lock, migration/sql-tests, migration/check.sh, .github/workflows/skm-migration-check.yml (build only).
- Deployment: production lama tetap Next/OpenNext; nama Worker pilot berbeda, tanpa domain/routing production. Secret pilot terpisah untuk database read/writer/auth/report dan session; exact host guard. Tidak menyimpan secret di Git.
- Referensi docs/BACKUP.md, PERFORMANCE_AUDIT.md, PRODUCTION_READINESS.md, VIEWER_ACCESS.md, WORKER_HARDENING.md.
- Regresi: tests/core.test.mjs dan tests/db.test.mjs baseline; migration/sql-tests dan Rust unit tests pilot. Browser smoke mock API PASS; benchmark CPU, visual parity dan runtime tetap pending.
