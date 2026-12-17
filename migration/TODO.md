# SKM — Migrasi React + Vite + Rust + Neon

Prinsip: hanya mengganti stack. Pertahankan UI, URL, QR, data, kontrak API, rumus IKM, format laporan, hak akses. Jangan deploy pilot ke production.

## P0 — Baseline
- [x] Branch migrasi terpisah
- [x] Scaffold React/Vite dan Rust health endpoint (Rust unit tests lulus, runtime belum)
- [x] Inventaris seluruh route, komponen, API, schema dan konfigurasi — pemetaan baseline di INVENTORY.md; verifikasi schema live lengkap tetap pending
- [ ] Rekam screenshot desktop/mobile dan contoh PDF/XLSX lama
- [ ] Rekam CPU p50/p95/p99, latency, error rate dan query count
- [x] Siapkan database pengujian terisolasi tanpa data pribadi production — PostgreSQL sintetis PGlite; Neon test compute belum dibuat

## P1 — Build
- [x] Konfigurasi Vite, Rust WASM, Wrangler preview terpisah — konfigurasi dibuat; Vite dan Rust WASM release build lulus; Worker bundle/runtime belum
- [ ] Lockfile, CI build/test, dependency audit — frontend dan Rust lockfile, workflow build-only dibuat; CI commit f62e9a9 PASS; audit npm frontend dan sql-tests 0 temuan; audit root/Rust masih pending; SQL test diperluas
- [ ] Port CSS, assets, layout, routing dan navigasi tanpa redesign — home, survei dan login sudah terhubung ke Vite; 5 halaman laporan admin/viewer pilot sudah terhubung; form builder, monitoring, backup, visual parity belum

## P2 — Backend
- [ ] Uji Neon HTTP driver dan transaksi; parameterized SQL; secret server-side — adapter HTTP baca/tulis fixed SQL dengan secret terpisah, guard lulus; belum koneksi Neon nyata
- [ ] Port autentikasi, session, hashing, rate limit dan role admin/viewer — login/logout/session HS256, bcrypt PostgreSQL, admin/viewer dan pencabutan sesi diport; unit/SQL sintetis PASS; guard route admin dan API laporan diport; runtime belum
- [x] Port konfigurasi survei, validasi dan submission atomik — historis/modern default-off; unit dan SQL sintetis lulus, schema Neon diperiksa read-only; runtime dan parity E2E belum
- [ ] Port dashboard, analitik, responden, kritik/saran dan riwayat — read-only report API Rust + React untuk kelima halaman, per-unit index, filter, snapshot, pagination dan pencarian; compare, sort, detail, statistik integrity, export/parity masih pending
- [ ] Port manajemen form, pengguna, monitoring dan backup
- [ ] Pertahankan format API, pagination, snapshot dan filter

## P3 — Frontend
- [x] Port form survei historis dan IKM 2027 — komponen asli, browser smoke historis dan form modern baseline (mock API) sampai submit PASS desktop/mobile; integrasi Neon/Worker tetap pending
- [ ] Port login, dashboard, grafik, seluruh halaman admin/viewer — login dan lima halaman laporan pilot dibundel; admin management dan visual parity belum
- [ ] Port PDF/XLSX client-side dan IKM per unit
- [ ] Verifikasi visual desktop/mobile, aksesibilitas dan navigasi

## P4 — Release gates
- [x] Build Rust WASM dan Vite berhasil — Vite PASS (sebelumnya), Rust release WASM PASS; Worker bundle belum
- [ ] Unit/integration/E2E dan regression tests lulus — HTTP shell dan aset PASS; Rust 25 unit tests dan 20 skenario PostgreSQL sintetis PASS; browser smoke API sintetis desktop/mobile PASS; runtime integration dan regresi penuh belum
- [ ] IKM, agregat, filter dan export sama dengan baseline
- [ ] Uji akses langsung role viewer, input invalid, CSRF, XSS, SQL injection
- [ ] Benchmark concurrency, CPU p95 dan error CPU limit; target <10 ms tanpa melemahkan keamanan
- [ ] Preview terisolasi, smoke test dan rollback plan
- [ ] Review parity dan keamanan sebelum merge main
- [ ] Deploy production, smoke test, pantau error dan rollback bila gagal

Status 2026-12-17: 8/27 checklist tercapai (29,6%). Rust 25 unit tests PASS, WASM release PASS; 20 skenario SQL sintetis PASS; Vite build PASS. Tambahan: inventaris baseline, API laporan Rust default-off dan guard route admin/viewer, dashboard React dan indeks per unit. Browser smoke Chromium headless 1440×900 dan 390×844 PASS (historis, modern, lima halaman laporan, teks feedback aman, viewer dan unauthenticated dengan mock API); CI f62e9a9 PASS. Worker shim/runtime, Neon integration, benchmark CPU, fitur manajemen, ekspor dan deployment masih pending. Tidak ada perubahan database production atau deployment.
