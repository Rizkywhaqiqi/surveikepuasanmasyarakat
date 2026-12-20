# SKM RSUD Sultan Muhammad Jamaludin I — Production

**Release aplikasi 56** · React/Vite + Rust WASM · Cloudflare Workers + Neon PostgreSQL 18.
Survey publik: https://survei.rsudsmj1.workers.dev/ · Admin/Monitoring: https://survei.rsudsmj1.workers.dev/admin

## 1. Satu alur maintenance

GitHub `main` → GitHub Actions (build + tes data sintetis + artefak) → Cloudflare Workers Builds (menunggu kedua job sukses pada SHA yang sama) → upload versi, pemeriksaan binding dan smoke GET → Worker `survei` → Neon `production/dbsurvei`. Workflow GitHub sendiri tidak memiliki token Cloudflare dan tidak melakukan deploy. Worker `survei-rust-pilot` adalah arsip pengujian dan akses publiknya dinonaktifkan; jangan gunakan sebagai tujuan deployment. Jangan membuat Worker baru setiap pembaruan. Branch kerja sementara boleh dibuat, lalu digabungkan setelah tes dan dihapus hanya setelah commit tersimpan.

Baseline rilis aktif: commit `6229a1aa80ffbf5bba141ceb15cb4393495d7adb`; Cloudflare versi `a8691093-519d-40b5-b6d1-e3c0bd888402` (100%). Versi rollback sebelumnya: `ff10d593-85a1-4873-9a3c-6aa32f0defb8`. Release aplikasi bukan versi kuesioner; data SKM v.0/v.1 tetap dibaca.

## 2. Struktur yang digunakan

| Lokasi | Fungsi |
|---|---|
| `migration/frontend/` | React SPA; Vite entrypoint; halaman publik/admin/monitoring |
| `migration/backend/` | Rust, WASM, shim, SQL berparameter, validasi, autentikasi, laporan |
| `app/`, `lib/`, `public/` | Komponen, CSS, utilitas dan aset lama yang masih direferensikan Vite; beberapa sumber legacy dipertahankan untuk regresi |
| `database/` | Migrasi schema historis, **bukan** script reset production |
| `migration/browser-tests/`, `migration/sql-tests/` | Regresi browser dan PostgreSQL sintetis (PGlite) |
| `wrangler.jsonc` | Satu konfigurasi deploy production dari root |
| `migration/backend/wrangler.test.jsonc` | Lokal saja, default-off, tanpa secrets production |
| `.github/workflows/skm-production-check.yml` | Satu workflow paket dan regresi (tanpa deploy langsung) |
| `scripts/cloudflare-build.sh`, `scripts/cloudflare-release.mjs` | Build, gate SHA dan CI, pemeriksaan versi/binding, smoke read-only, aktivasi dan rollback |

## 3. Build dan pengujian

Siapkan Node.js 22, Rust (lockfile), target WASM, wasm-bindgen-cli **0.2.130**. Di root:
```sh
npm ci
npm ci --prefix migration/frontend
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
npm run build
npm run build:worker
npm run check:package
npm ci --prefix migration/sql-tests
npm test --prefix migration/sql-tests
npm ci --prefix migration/browser-tests
(cd migration/browser-tests && npx playwright install --with-deps chromium --only-shell)
npm run preview --prefix migration/frontend -- --host 127.0.0.1 --port 4207
# Terminal terpisah:
(cd migration/browser-tests && node welcome.mjs && node tablet.mjs && node polish.mjs)
```
Gunakan workflow GitHub untuk hasil `verify` dan `package` sukses, screenshot, SHA256SUMS. Jangan memakai data responden asli, akun production atau melakukan POST uji ke situs production. Build/paket tidak mengubah Cloudflare atau Neon.

## 4. Konfigurasi ulang Neon (pemulihan, bukan perubahan saat ini)

Project `surveikepuasanmasyarakat`, region Singapore (AWS), PostgreSQL 18, branch `production`, database `dbsurvei`. Gunakan compute read-write/hostname langsung (bukan hostname pooler hasil tebakan). Owner khusus pemulihan, bukan runtime. Ambil backup schema **dan** data dari penyimpanan privat RSUD: restore ke database kosong/branch terisolasi, validasi tabel, sequence, extension pgcrypto, role dan grant, fungsi SECURITY DEFINER serta index. Migrasi 001–015 adalah sejarah incremental; tidak memuat seluruh schema public awal dan grant instance. Jangan dijalankan buta pada production atau mengganti data yang sudah ada. Bila backup schema/role belum tersedia gunakan ekspor schema-only dan definisi grant yang diverifikasi oleh administrator pada sumber asli terlebih dahulu.

Gunakan role terpisah (jangan menyatukan hak akses):
| Secret Worker | Role yang sesuai |
|---|---|
| PILOT_DATABASE_URL | skm_v2_prod_config_ro |
| PILOT_WRITE_DATABASE_URL | skm_v2_prod_submit_rw |
| PILOT_AUTH_DATABASE_URL | skm_v2_prod_auth_ro |
| PILOT_REPORT_DATABASE_URL | skm_v2_prod_report_ro |
| PILOT_MANAGEMENT_DATABASE_URL | skm_v2_prod_manage_rw |
| PILOT_BACKUP_DATABASE_URL | skm_v2_prod_backup_ro |
| PILOT_SESSION_SECRET | rahasia penandatanganan sesi/token lama (simpan di vault) |

Format connection string: `postgresql://ROLE:PASSWORD@HOST/dbsurvei?sslmode=require`; semua HOST harus sama dengan `PILOT_DATABASE_HOST`. Jangan menyimpan nilai password, URL dengan password, token, atau dump di repo publik. Pertahankan session secret lama agar sesi/QR-token tidak mendadak terputus. Nama PILOT adalah kontrak kode production saat ini, jangan diganti secara sepihak. Dalam pemulihan baru, buat secrets melalui Cloudflare dashboard storage/secret version staging sebelum mengaktifkan traffic; jangan gunakan owner untuk runtime.

## 5. Cloudflare dan deployment

Pilih akun RSUD yang menaungi hostname `rsudsmj1.workers.dev`, Worker **survei**. Konfigurasi root menyalin routing aset dan lima rate limiter Release 56, flag fitur aktif, compatibility date/flag; bila pindah akun sesuaikan hostname Neon yang benar dan identitas resource sebelum build. Jangan mengaktifkan pilot. Sebelum upload bandingkan semua binding dan secrets (nama saja), pastikan route publik dan API/admin menuju Worker, bukan static SPA untuk endpoint terlindungi. Pastikan trigger Workers Builds hanya mengikuti `main` dengan build command `bash scripts/cloudflare-build.sh` dan deploy command `node scripts/cloudflare-release.mjs deploy`. Jangan aktifkan OpenNext atau pilot. Script gagal tertutup jika tes, SHA, token, binding, preview atau smoke tidak cocok; rollback aplikasi dilakukan jika smoke production gagal setelah aktivasi.

1. Push commit yang telah ditinjau ke main. Workers Builds membangun paket yang sama secara independen dan menunggu GitHub Actions `verify` dan `package` lulus untuk SHA commit tersebut. Langkah manual di bawah hanya untuk pemulihan atau override yang terkontrol, bukan alur normal.
2. Build menggunakan langkah 3 di clone bersih; jalankan dry-run.
3. Operator yang berwenang memilih akun benar (`npx wrangler whoami`). Staging versi baru (tidak langsung mengalihkan traffic): `npx wrangler versions upload --config wrangler.jsonc`. **Periksa** secrets versi baru sudah lengkap; bila tidak, hentikan dan gunakan jalur API deployment yang mempertahankan secret binding atau mekanisme versions secret. Jangan menimpa secrets dengan nilai kosong. Jangan uji tulis lewat preview yang memakai database nyata.
4. Cloudflare > Worker survei > Deployments: verifikasi versi baru dan lakukan aktivasi manual hanya bila semua tes lulus, dengan rencana rollback. Jangan gunakan `opennextjs-cloudflare deploy` atau deploy pilot.
5. Smoke test GET /, /survei, /admin/login, GET /api/survei/config (200), /admin tanpa sesi redirect, /api/admin/report tanpa sesi 401. Uji role Admin dan Monitoring dengan akun berwenang secara read-only; tidak ada submission dummy pada production. Pantau error dan CPU P50/P95/P99; target 7 ms belum dijamin semua endpoint.
6. Nomor versi Cloudflare berubah setiap upload; catat commit, version ID, tanggal dan status. QR lama tetap mengarah ke domain utama.

## 6. Backup, rollback, dan pemulihan

Backup Admin (lihat [docs/BACKUP.md](docs/BACKUP.md)) adalah data-only, bukan backup lengkap schema/role/kredensial. Simpan backup terenkripsi di penyimpanan RSUD, akses terbatas; minta DBA membuat backup schema/data/role/grants independen. Pemulihan uji di lingkungan terisolasi; cek jumlah/baris historis, versi formulir, aktivasi, transaksi, relasi respondent-response, dan kesetaraan IKM sebelum mengalihkan production. Audit 20 Desember 2026: retention Neon 6 jam, tidak ada snapshot terdaftar; jangan mengandalkan PITR saja. Jangan menghapus branch test, tabel, role, index atau data tanpa persetujuan terpisah.
Rollback aplikasi via Cloudflare Deployments pilih version ID sebelumnya pada Worker yang sama (bukan membuat Worker baru); cek request dan akses. Rollback kode tidak mengembalikan data Neon. Untuk membatalkan perubahan source, gunakan git revert dan tes kembali, bukan force push main.

## 7. Troubleshooting

| Gejala | Pemeriksaan |
|---|---|
| 503 konfigurasi | Host/secret config sesuai, flag, role SELECT, Neon compute, jangan menonaktifkan guard |
| 401/redirect | Sesuai autentikasi; jika login gagal periksa secret auth, session dan role |
| 429 | Rate limit; jangan bypass; cek volume IP pengguna |
| 0 responden | Filter tanggal pelayanan dan versi; jangan mengubah IKM untuk mengatasi tampilan |
| CPU tinggi | Cloudflare Metrics, bandingkan endpoint dan sampling; jangan ubah SQL tanpa uji parity |

Audit terpisah: [docs/CONSOLIDATION.md](docs/CONSOLIDATION.md). Dokumen migrasi lama tersedia dalam riwayat Git; bukan panduan deploy.
