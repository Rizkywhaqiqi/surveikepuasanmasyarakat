# SKM — Migrasi React + Vite + Rust + Neon

Prinsip: hanya mengganti stack. Pertahankan UI, URL, QR, data, kontrak API, rumus IKM, format laporan, hak akses. Jangan deploy pilot ke production.

## P0 — Baseline
- [x] Branch migrasi terpisah
- [x] Scaffold React/Vite dan Rust health endpoint (Rust unit tests lulus, runtime belum)
- [ ] Inventaris seluruh route, komponen, API, schema dan konfigurasi — sebagian: INVENTORY.md
- [ ] Rekam screenshot desktop/mobile dan contoh PDF/XLSX lama
- [ ] Rekam CPU p50/p95/p99, latency, error rate dan query count
- [x] Siapkan database pengujian terisolasi tanpa data pribadi production — PostgreSQL sintetis PGlite; Neon test compute belum dibuat

## P1 — Build
- [x] Konfigurasi Vite, Rust WASM, Wrangler preview terpisah — konfigurasi dibuat; Vite dan Rust WASM release build lulus; Worker bundle/runtime belum
- [ ] Lockfile, CI build/test, dependency audit — frontend dan Rust lockfile, workflow build-only dibuat; CI commit 5d70deb PASS; audit dependency masih pending; SQL test diperluas
- [ ] Port CSS, assets, layout, routing dan navigasi tanpa redesign — home, survei dan login sudah terhubung ke Vite; admin lain belum

## P2 — Backend
- [ ] Uji Neon HTTP driver dan transaksi; parameterized SQL; secret server-side — adapter HTTP baca/tulis fixed SQL dengan secret terpisah, guard lulus; belum koneksi Neon nyata
- [ ] Port autentikasi, session, hashing, rate limit dan role admin/viewer — login/logout/session HS256, bcrypt PostgreSQL, admin/viewer dan pencabutan sesi diport; unit/SQL sintetis PASS; runtime dan guard akses seluruh halaman belum
- [x] Port konfigurasi survei, validasi dan submission atomik — historis/modern default-off; unit dan SQL sintetis lulus, schema Neon diperiksa read-only; runtime dan parity E2E belum
- [ ] Port dashboard, analitik, responden, kritik/saran dan riwayat — helper bobot IKM Rust lulus unit test, dashboard belum
- [ ] Port manajemen form, pengguna, monitoring dan backup
- [ ] Pertahankan format API, pagination, snapshot dan filter

## P3 — Frontend
- [ ] Port form survei historis dan IKM 2027 — komponen asli sudah berhasil dibundel; API historis/modern diport, integrasi browser belum
- [ ] Port login, dashboard, grafik, seluruh halaman admin/viewer — login UI dibundel, dashboard belum
- [ ] Port PDF/XLSX client-side dan IKM per unit
- [ ] Verifikasi visual desktop/mobile, aksesibilitas dan navigasi

## P4 — Release gates
- [x] Build Rust WASM dan Vite berhasil — Vite PASS (sebelumnya), Rust release WASM PASS; Worker bundle belum
- [ ] Unit/integration/E2E dan regression tests lulus — HTTP shell dan aset PASS; Rust 23 unit tests dan 16 skenario PostgreSQL sintetis PASS; browser E2E, integration dan regresi penuh belum
- [ ] IKM, agregat, filter dan export sama dengan baseline
- [ ] Uji akses langsung role viewer, input invalid, CSRF, XSS, SQL injection
- [ ] Benchmark concurrency, CPU p95 dan error CPU limit; target <10 ms tanpa melemahkan keamanan
- [ ] Preview terisolasi, smoke test dan rollback plan
- [ ] Review parity dan keamanan sebelum merge main
- [ ] Deploy production, smoke test, pantau error dan rollback bila gagal

Status 2026-12-17: 6/27 checklist tercapai. Rust 1.100.1: 23 unit tests PASS, release wasm32-unknown-unknown PASS; 16 skenario SQL sintetis PASS. Schema tabel modern dan akun Neon diperiksa read-only. Vite build dan HTTP shell sebelumnya PASS. CI commit 5d70deb PASS; CI commit baru belum terverifikasi. Semua API pilot tetap default-off, Neon live integration, guard seluruh halaman admin, dashboard, Worker runtime, benchmark dan deployment masih PENDING. Tidak ada perubahan database production atau deployment.
