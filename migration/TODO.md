# SKM — Migrasi React + Vite + Rust + Neon

Prinsip: hanya mengganti stack. Pertahankan UI, URL, QR, data, kontrak API, rumus IKM, format laporan, hak akses. Jangan deploy pilot ke production.

## P0 — Baseline
- [x] Branch migrasi terpisah
- [x] Scaffold React/Vite dan Rust health endpoint (Rust unit tests lulus, runtime belum)
- [ ] Inventaris seluruh route, komponen, API, schema dan konfigurasi — sebagian: INVENTORY.md
- [ ] Rekam screenshot desktop/mobile dan contoh PDF/XLSX lama
- [ ] Rekam CPU p50/p95/p99, latency, error rate dan query count
- [ ] Siapkan database pengujian terisolasi tanpa data pribadi production

## P1 — Build
- [x] Konfigurasi Vite, Rust WASM, Wrangler preview terpisah — konfigurasi dibuat; Vite dan Rust WASM release build lulus; Worker bundle/runtime belum
- [ ] Lockfile, CI build/test, dependency audit — frontend dan Rust lockfile, workflow build-only dibuat; audit dependency dan hasil CI belum diverifikasi
- [ ] Port CSS, assets, layout, routing dan navigasi tanpa redesign — home, survei dan login sudah terhubung ke Vite; admin lain belum

## P2 — Backend
- [ ] Uji Neon HTTP driver dan transaksi; parameterized SQL; secret server-side — adapter HTTP baca-saja dibuat dan unit test guard lulus; belum koneksi Neon nyata
- [ ] Port autentikasi, session, hashing, rate limit dan role admin/viewer — token form HS256 dan verifikasi lulus, sesi login/role belum
- [ ] Port konfigurasi survei, validasi dan submission atomik — konfigurasi historis dan validasi jawaban lulus unit test; integrasi dan writes belum
- [ ] Port dashboard, analitik, responden, kritik/saran dan riwayat — helper bobot IKM Rust lulus unit test, dashboard belum
- [ ] Port manajemen form, pengguna, monitoring dan backup
- [ ] Pertahankan format API, pagination, snapshot dan filter

## P3 — Frontend
- [ ] Port form survei historis dan IKM 2027 — komponen asli sudah berhasil dibundel, backend belum terhubung
- [ ] Port login, dashboard, grafik, seluruh halaman admin/viewer — login UI dibundel, dashboard belum
- [ ] Port PDF/XLSX client-side dan IKM per unit
- [ ] Verifikasi visual desktop/mobile, aksesibilitas dan navigasi

## P4 — Release gates
- [x] Build Rust WASM dan Vite berhasil — Vite PASS (sebelumnya), Rust release WASM PASS; Worker bundle belum
- [ ] Unit/integration/E2E dan regression tests lulus — HTTP shell dan aset PASS; Rust 11 unit tests PASS; browser E2E, integration dan regresi penuh belum
- [ ] IKM, agregat, filter dan export sama dengan baseline
- [ ] Uji akses langsung role viewer, input invalid, CSRF, XSS, SQL injection
- [ ] Benchmark concurrency, CPU p95 dan error CPU limit; target <10 ms tanpa melemahkan keamanan
- [ ] Preview terisolasi, smoke test dan rollback plan
- [ ] Review parity dan keamanan sebelum merge main
- [ ] Deploy production, smoke test, pantau error dan rollback bila gagal

Status 2026-12-17: 4/27 checklist tercapai. Rust 1.100.1: 11 unit tests PASS, release wasm32-unknown-unknown PASS; Vite build dan HTTP shell sebelumnya PASS. CI workflow dibuat, hasil remote belum terverifikasi. Neon live, autentikasi, submission writes, Worker runtime, benchmark dan deployment masih PENDING. Tidak ada perubahan database atau production.
