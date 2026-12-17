# SKM — Migrasi React + Vite + Rust + Neon

Prinsip: hanya mengganti stack. Pertahankan UI, URL, QR, data, kontrak API, rumus IKM, format laporan, hak akses. Jangan deploy pilot ke production.

## P0 — Baseline
- [x] Branch migrasi terpisah
- [x] Scaffold React/Vite dan Rust health endpoint (Rust unit tests lulus, runtime belum)
- [x] Inventaris seluruh route, komponen, API, schema dan konfigurasi — pemetaan baseline di INVENTORY.md; verifikasi schema live lengkap tetap pending
- [ ] Rekam screenshot desktop/mobile dan contoh PDF/XLSX lama
- [ ] Rekam CPU p50/p95/p99, latency, error rate dan query count
- [x] Siapkan database pengujian terisolasi tanpa data pribadi production — PGlite + Neon project `skm-rust-pilot`, branch pilot dan database `dbsurvei` dibuat; schema legacy/modern, pgcrypto dan index disiapkan

## P1 — Build
- [x] Konfigurasi Vite, Rust WASM, Wrangler preview terpisah — konfigurasi dibuat; Vite dan Rust WASM release build lulus; Worker dry-run bundle lulus; runtime lokal belum
- [ ] Lockfile, CI build/test, dependency audit — frontend dan Rust lockfile, workflow build-only dibuat; CI commit f62e9a9 PASS; audit npm frontend dan sql-tests 0 temuan; audit root menemukan 12 advisories (2 high, 10 moderate); audit Rust belum; SQL test diperluas
- [x] Port CSS, assets, layout, routing dan navigasi — halaman publik, login, laporan, form builder, monitoring dan backup terhubung; pemeriksaan visual terhadap baseline tetap di P3.

## P2 — Backend
- [ ] Uji Neon HTTP driver dan transaksi; parameterized SQL; secret server-side — adapter HTTP baca/tulis fixed SQL dengan secret terpisah, guard lulus; belum koneksi Neon nyata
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
- [x] Build Rust WASM dan Vite berhasil — Vite PASS (sebelumnya), Rust release WASM PASS; Worker dry-run lulus
- [ ] Unit/integration/E2E dan regression tests lulus — HTTP shell dan aset PASS; Rust 29 unit tests dan 25 skenario PostgreSQL sintetis PASS; browser smoke API sintetis desktop/mobile PASS; runtime integration dan regresi penuh belum
- [ ] IKM, agregat, filter dan export sama dengan baseline
- [ ] Uji akses langsung role viewer, input invalid, CSRF, XSS, SQL injection
- [ ] Benchmark concurrency, CPU p95 dan error CPU limit; target <10 ms tanpa melemahkan keamanan
- [ ] Preview terisolasi, smoke test dan rollback plan
- [ ] Review parity dan keamanan sebelum merge main
- [ ] Deploy production, smoke test, pantau error dan rollback bila gagal

Status 2026-12-17: 14/27 (51,9%). P0 5/6, P1 2/3, P2 3/6, P3 3/4, P4 1/8. Rust 29 unit tests PASS; WASM release dan Vite build PASS; 25 skenario SQL sintetis PASS; browser mock mencakup pengisian survei, laporan, manajemen dan download PDF/XLSX/CSV/backup. Tahap implementasi bukan bukti runtime Neon, kesetaraan hasil atau layak production. Runtime Worker, audit dependency, parity, keamanan E2E, baseline CPU, preview, cutover dan rollback masih open. Production tidak diubah. Query report v0 yang sama dijalankan read-only di Neon production dan mengembalikan agregat 5.710 total/valid; ini bukan pengujian driver HTTP. Wrangler dry-run lulus (334,05 KiB gzip). Runtime lokal terhalang error jaringan lingkungan; CI smoke ditambahkan.

Update logout: submit melalui fetch POST, redirect eksplisit ke login, error ditampilkan, back/forward cache memvalidasi ulang sesi; browser admin & viewer desktop/mobile PASS. CI cfa987a menunjukkan login Worker HTTP 500 karena immutable asset headers; perbaikan menyalin headers sebelum menetapkan Cache-Control. Rust 29/29 dan Wrangler dry-run PASS; runtime CI perlu rerun.


## Neon + Worker pilot bootstrap — 2026-12-17
- Neon project terisolasi `skm-rust-pilot` dibuat di Singapore, PostgreSQL 18, compute 0.25 CU; branch `main` dan database `dbsurvei` (path ini diwajibkan oleh endpoint guard Rust) siap. Tidak ada data production yang disalin.
- Schema pilot dibuat dari struktur fixture sintetis: `public.respondents`, `public.survey_responses`, `skm.submissions`, `skm.form_versions`, `skm.activation`, `skm.form_drafts`, `skm.submission_receipts`, `skm.viewer_accounts`; pgcrypto dan index tanggal/unit ditambahkan.
- Dua responden dan jawaban sintetis dimasukkan hanya untuk uji. Report SQL versi legacy dijalankan langsung di Neon dan menghasilkan total=2, valid=2, trend Desember 2026, dan agregat per unit. Ini memvalidasi SQL dan schema di Neon, bukan Neon HTTP adapter dari Worker.
- Endpoint pilot: `ep-mute-waterfall-bi1ltj83.c-5.ap-southeast-1.aws.neon.tech`; database harus `dbsurvei`, SSL required. Gunakan pooled host untuk koneksi HTTP bila sesuai dan pastikan `PILOT_DATABASE_HOST` persis sama dengan hostname pada URL.
- Wrangler pilot dipisahkan menjadi Worker `survei-rust-pilot`, workers.dev aktif, seluruh feature flags tetap default-off, tidak ada production route/domain dan tidak ada deploy otomatis.
- Belum ada Worker deployment atau secret injection: Neon connection string harus dimasukkan sebagai Cloudflare secret dari Console karena pengambilan connection string lewat konektor tidak tersedia. Jangan menaruh URI/password di GitHub, source code, atau chat. Runtime Neon HTTP, auth/write roles, CPU/latency benchmark, E2E parity dan release gates tetap pending.

- Verifikasi tambahan pada Neon pilot (2026-12-17): legacy submission SQL menghasilkan `created`; modern submission SQL menghasilkan `created`; report SQL membaca versi modern dan menghasilkan total=1, valid=1, mean rating4=4, integrity rating10=9. Dua versi query report (legacy dan modern) berhasil dijalankan langsung di Neon. Seluruh record yang dibuat berlabel sintetis. Ini belum menjalankan Rust Worker HTTP adapter dan bukan E2E.
