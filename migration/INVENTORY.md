# Inventaris migrasi tanpa redesign

## Frontend yang telah dihubungkan ke Vite
- / — app/page.tsx, CSS dan aset asli
- /survei — survey-loader, survey-client, bio-fields, validasi biodata asli
- /admin/login — komponen login dan CSS asli
- Navigasi URL relatif tetap dipakai; backend pilot belum melayani login atau penyimpanan.

## Halaman yang masih perlu dimigrasikan
- /admin, /admin/analytics, /admin/respondents, /admin/feedback
- /admin/history, /admin/forms, /admin/monitoring, /admin/backup
- app/admin/report.tsx, report-charts.tsx, sidebar.tsx
- app/admin/history/generate-report.ts dan export-menu.tsx; PDF/XLSX tetap browser-side.
- Server actions forms/monitoring perlu dirutekan ke Rust dengan pemeriksaan role.

## Kontrak backend yang harus dipertahankan
- GET /api/survei/config — versi aktif, pertanyaan, biodata, token; rate limiting; no-store.
- POST /api/survei — same-origin, max 128 KiB, validasi versi/token/biodata/jawaban; receipt idempoten dan insert SQL atomik.
- POST /api/login — autentikasi, hashing, rate limiter, cookie; jangan ubah format sesi sebelum diuji.
- /api/logout, POST /api/admin/backup, GET /admin/history/export.
- Hak admin/viewer harus diperiksa server-side untuk semua endpoint baru, bukan sekadar menyembunyikan navigasi.

## Database
- public.respondents/public.survey_responses (historis)
- skm.submissions, skm.form_versions, skm.activation, skm.submission_receipts
- Tabel autentikasi/monitoring mengikuti schema existing; inventaris lengkap masih diperlukan.
- Tidak melakukan migrasi schema ataupun writes production.

## Verifikasi awal
Vite build berhasil 17 Desember 2026 dengan source frontend lama yang diambil dari GitHub dan dependensi root yang sudah terpasang lokal. Vite 7.3.8 menghasilkan bundle route terpisah. Rust belum dikompilasi. Belum ada uji browser visual, autentikasi, data atau benchmark runtime. Jangan merge/deploy production.
