# SKM — Migrasi React + Vite + Rust + Neon

Prinsip: hanya mengganti stack. Pertahankan UI, URL, QR, data, kontrak API, rumus IKM, format laporan, hak akses. Jangan deploy pilot ke production.

## P0 — Baseline
- [x] Branch migrasi terpisah
- [x] Scaffold React/Vite dan Rust health endpoint (Rust unit tests lulus, runtime belum)
- [x] Inventaris seluruh route, komponen, API, schema dan konfigurasi — pemetaan baseline di INVENTORY.md; verifikasi schema live lengkap tetap pending
- [ ] Rekam screenshot desktop/mobile dan contoh PDF/XLSX lama
- [ ] Rekam CPU p50/p95/p99, latency, error rate dan query count
- [x] Siapkan database pengujian terisolasi tanpa data pribadi production — PGlite + Neon project skm-rust-pilot, branch pilot dan database dbsurvei dibuat; schema legacy/modern, pgcrypto dan index disiapkan

## P1 — Build
- [x] Konfigurasi Vite, Rust WASM, Wrangler preview terpisah — konfigurasi dibuat; Vite dan Rust WASM release build lulus; Worker dry-run bundle lulus; runtime lokal belum
- [ ] Lockfile, CI build/test, dependency audit — CI workflow run #16 pada commit 6ba2e00 PASS: Rust 29 tests, Worker bundle dry-run, runtime smoke default-off tanpa secret, browser smoke synthetic desktop/mobile. Frontend/npm audit dan sql-tests 0 temuan; audit root sebelumnya 12 advisories (2 high, 10 moderate); audit Rust dan pembaruan advisory belum selesai.
- [x] Port CSS, assets, layout, routing dan navigasi — halaman publik, login, laporan, form builder, monitoring dan backup terhubung; pemeriksaan visual terhadap baseline tetap di P3.

## P2 — Backend
- [ ] Uji Neon HTTP driver dan transaksi; parameterized SQL; secret server-side — adapter HTTP baca/tulis fixed SQL dengan secret terpisah, guard lulus; Neon SQL/schema sudah dites langsung dengan data sintetis; koneksi dari Worker belum diuji
- [ ] Port autentikasi, session, hashing, rate limit dan role admin/viewer — login/logout/session HS256, bcrypt PostgreSQL, admin/viewer dan pencabutan sesi diport; unit/SQL sintetis PASS; guard route admin dan API laporan diport; runtime belum
- [x] Port konfigurasi survei, validasi dan submission atomik — historis/modern default-off; unit dan SQL sintetis lulus, schema Neon diperiksa read-only; runtime dan parity E2E belum
- [x] Port dashboard, analitik, responden, kritik/saran dan riwayat — filter, snapshot, pagination, pencarian, per-unit, compare, sort, detail jawaban dan integrity diimplementasikan; SQL sintetis lulus; parity runtime tetap di P4.
- [x] Port manajemen form, pengguna, monitoring dan backup — fitur default-off; draft/publish/aktivasi, akun viewer dan backup terbatas; SQL sintetis & browser mock lulus; runtime Neon belum.
- [ ] Pertahankan format API, pagination, snapshot dan filter

## P3 — Frontend
- [x] Port form survei historis dan IKM 2027 — komponen asli, browser smoke historis dan form modern baseline (mock API) sampai submit PASS desktop/mobile; integrasi Neon/Worker tetap pending
- [x] Port login, dashboard, grafik, seluruh halaman admin/viewer — halaman laporan dan manajemen dibundel; navigasi role dan browser mock lulus.
- [x] Port PDF/XLSX client-side dan IKM per unit — generator asli digunakan; browser sintetis menghasilkan file PDF/XLSX/CSV; hasil dibandingkan dengan baseline di P4.
- [ ] Verifikasi visual desktop/mobile, aksesibilitas dan navigasi

## P4 — Release gates
- [x] Build Rust WASM dan Vite berhasil — Vite PASS, Rust release WASM PASS; Worker dry-run lulus
- [ ] Unit/integration/E2E dan regression tests lulus — Rust 29 unit tests, 25 skenario PostgreSQL sintetis, browser smoke desktop/mobile PASS; runtime integration dan regresi penuh belum
- [ ] IKM, agregat, filter dan export sama dengan baseline
- [ ] Uji akses langsung role viewer, input invalid, CSRF, XSS, SQL injection
- [ ] Benchmark concurrency, CPU p95 dan error CPU limit; target <10 ms tanpa melemahkan keamanan
- [ ] Preview terisolasi, smoke test dan rollback plan
- [ ] Review parity dan keamanan sebelum merge main
- [ ] Deploy production, smoke test, pantau error dan rollback bila gagal

Status 2026-12-17: 14/27 (51,9%). P0 5/6, P1 2/3, P2 3/6, P3 3/4, P4 1/8. CI run #16 pada commit 6ba2e00 lulus seluruh 9 langkah termasuk Rust unit tests, Worker dry-run, runtime smoke default-off tanpa secrets dan browser smoke sintetis desktop/mobile. Ini belum membuktikan koneksi Neon Worker, performa, parity atau kelayakan production. Production tidak diubah.

## Neon + Worker pilot bootstrap — 2026-12-17
- Neon project terisolasi skm-rust-pilot dibuat di Singapore, PostgreSQL 18, compute 0.25 CU; branch main dan database dbsurvei siap. Tidak ada data production yang disalin.
- Schema pilot dibuat dari fixture sintetis: public.respondents, public.survey_responses, skm.submissions, skm.form_versions, skm.activation, skm.form_drafts, skm.submission_receipts, skm.viewer_accounts; pgcrypto dan index tanggal/unit ditambahkan.
- Legacy submission SQL, modern submission SQL, report legacy dan report modern dijalankan langsung di Neon dengan record sintetis. Ini memvalidasi SQL/schema, bukan Neon HTTP adapter dari Worker.
- Wrangler pilot dipisahkan menjadi Worker survei-rust-pilot, workers.dev aktif, seluruh feature flags tetap default-off, tidak ada production route/domain dan tidak ada deploy otomatis.
- Wrangler config sekarang mengaktifkan Workers Logs dan Traces dengan sampling 10% dan 1% untuk mengendalikan volume. Belum ada deployment, sehingga observability belum terlihat pada runtime.
- Belum ada Worker deployment atau secret injection. Secrets yang diperlukan: PILOT_DATABASE_URL (read-only), PILOT_WRITE_DATABASE_URL (write), PILOT_SESSION_SECRET, PILOT_DATABASE_HOST, PILOT_REPORT_DATABASE_URL, PILOT_MANAGEMENT_DATABASE_URL. Jangan menaruh URI/password di GitHub, source code, atau chat.
- Endpoint pilot berada di Singapore; untuk Worker yang melakukan beberapa query berurutan, placement dekat database harus ditentukan dan diuji sebelum deploy. Jangan klaim CPU <10ms sebelum benchmark request nyata.
- Runtime Neon HTTP, auth/write roles, CPU/latency benchmark, E2E parity, audit dependency dan release gates tetap pending.

- Pipeline deployment pilot: workflow now publishes a short-lived (3-day) artifact containing only the Vite dist, Rust/WASM Worker bundle and Wrangler pilot config. Artifact upload is validated by the next CI run; it contains no secrets and does not deploy.
