# Inventaris konsolidasi Release 56 — 20 Desember 2026

## GitHub
Main baseline `6229a1aa80ffbf5bba141ceb15cb4393495d7adb`. 24 branch terdaftar (23 selain main). Perbandingan ancestry sebelum perubahan:
| Branch | SHA | Status |
|---|---|---|
| feature/skm-monitoring-role | `0adbccda90a8` | Commit unik; arsipkan dahulu |
| feature/skm-tablet-monitoring-20261219 | `7fe27e22fa2a` | Sudah tercakup main |
| feature/skm-ui-polish | `6229a1aa80ff` | Sudah tercakup main |
| fix/db-client-export-20261217 | `4d1da49c2893` | Commit unik; arsipkan dahulu |
| fix/performance-runtime-audit | `fae9c673665c` | Commit unik; arsipkan dahulu |
| hardening/worker-stability | `3cd0165e9131` | Commit unik; arsipkan dahulu |
| migration/neon-cloudflare | `d1c187879bc5` | Sudah tercakup main |
| migration/react-vite-rust | `ca16d703b91b` | Sudah tercakup main |
| release/client-report-export | `97b09983bc18` | Commit unik; arsipkan dahulu |
| release/skm-2.0 | `583f6e1cdaad` | Commit unik; arsipkan dahulu |
| release/skm-admin-login-redesign | `957636862b8d` | Commit unik; arsipkan dahulu |
| release/skm-demographic-charts | `157fdaab31dd` | Commit unik; arsipkan dahulu |
| release/skm-hospital-theme | `0bd78bdc7ced` | Commit unik; arsipkan dahulu |
| release/skm-kiosk-home | `dbdf15e5f3e1` | Commit unik; arsipkan dahulu |
| release/skm-kiosk-polish | `8129b4d7276c` | Commit unik; arsipkan dahulu |
| release/skm-operational-hardening | `1e676573b992` | Commit unik; arsipkan dahulu |
| release/skm-performance | `10f1451f2c4b` | Commit unik; arsipkan dahulu |
| release/skm-period-report-title | `0d82840a91b1` | Commit unik; arsipkan dahulu |
| release/skm-pie-semester | `dd6af85e5a54` | Commit unik; arsipkan dahulu |
| release/skm-scheduled-activation | `715b0dd6abd7` | Commit unik; arsipkan dahulu |
| release/skm-sql-backup | `e7c56c0c6444` | Commit unik; arsipkan dahulu |
| release/skm-worker-hostname | `137e174b6f67` | Commit unik; arsipkan dahulu |
| release/v1-nextjs | `b2588de0125a` | Sudah tercakup main |

Seluruh 23 branch historis diarsipkan dengan tag `archive/2026-12-20/<nama-branch>`; SHA tag diverifikasi sama dengan head branch sebelum penghapusan refs. Tidak ada PR terbuka saat audit. Penghapusan refs dilakukan atomik; histori commit tidak ditulis ulang. Workflow satu kali hanya berada pada branch maintenance terpisah (tidak masuk main). Audit: https://github.com/Rizkywhaqiqi/surveikepuasanmasyarakat/actions/runs/50579972873. Tag ini untuk pemulihan kode, bukan backup data. 

## Cloudflare
Production `survei` Release 56 tidak di-deploy ulang. Pilot `survei-rust-pilot` tidak memiliki dependency service binding/route/cron terdeteksi, flag submit 0 dan host Neon berbeda; 10 invocation setelah deploy Release 56. Workers.dev dan preview pilot dinonaktifkan reversibel, kode dan secrets tetap tersimpan. Konfigurasi production dan preview tidak diubah. Trigger lama `c949ef57-e742-480e-a9a4-e3377aab0e87` ditemukan melalui script tag production. Deploy command hanya echo (no-op); branch_includes dipindahkan dari main ke `disabled-legacy-build` (branch tidak ada) dan diverifikasi. Tidak ada deploy hook pada kedua Worker atau trigger pilot. Jangan membuat branch bernama tersebut. 

## Neon
Project surveikepuasanmasyarakat, branch production (default) dan migration-test (idle). Masing-masing memiliki dbsurvei; hanya production aktif untuk situs utama. Production compute 0,25 CU; retention 21600 detik, snapshot terdaftar 0. Tidak ada perubahan DB, grants, schema, role, koneksi atau branch. 
- Schema public: admin, respondents, survey_responses (rekam historis; **bukan** legacy yang boleh dibuang).
- Schema skm: activation, feedback_followup, form_drafts, form_versions, operation_log, review_events, submission_receipts, submissions, viewer_accounts.
- 12 tabel, 10 sequence, 0 view/materialized view, 24 index, 42 function (37 pgcrypto public overloads, 5 function skm), 0 trigger terlihat dalam information_schema.triggers. Function SKM: edit_unused_form_version, form_version_editable, manage_access, review_response, save_feedback_followup; seluruhnya SECURITY DEFINER. 
- 8 role aplikasi/owner pada production (6 role least-privilege, skm_runtime lama, owner). 43 grup grant tabel SKM diperiksa. Koneksi saat audit: 4 idle auth, 5 idle report, 1 query audit. Tidak ada bukti skm_runtime bisa dihapus: tetap pertahankan untuk rollback; tidak mengubah izin. Tidak ada index identik yang langsung dapat dihapus dari inventaris definisi; butuh workload analysis jika ingin optimasi.
- migration-test masih dipertahankan; tidak menghapus objek/data. Project terpisah `skm-rust-pilot` (branch main) memiliki compute idle 0,25 CU, serta database dbsurvei dan dbsurvei_pilot. Host cocok dengan Worker pilot; tidak melakukan query data atau perubahan pada project ini. Tetap dipertahankan sampai ada persetujuan terpisah. 

Backup dan restore lengkap **belum diuji**; backup SQL Admin tidak meliputi semua schema, auth/role/DDL. Jangan simpan data pribadi di repo. Tidak ada migrasi SQL yang dijalankan.
