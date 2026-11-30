# Survei Kepuasan Masyarakat RSUD SMJ I

Next.js, TypeScript, Tailwind, PostgreSQL (Aiven). New survey data lives in skm.submissions; historical public tables are read-only in this app. Configure DATABASE_URL, DATABASE_CA_BASE64 and SESSION_SECRET in Vercel before use. Run npm install and npm run build. Preview only until security and database integration testing is complete.

## Survey versions
SKM v.0 = historical public tables (read-only). SKM v.1 = skm.submissions with format_version `skm-v1`. Farmasi is a service unit, not a version. The old `farmasi-v1` identifier is accepted for read compatibility.
