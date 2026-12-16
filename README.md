# Survei Kepuasan Masyarakat

Next.js, TypeScript, PostgreSQL (Neon), and Cloudflare Workers (OpenNext). The production database is dbsurvei. Legacy responses are stored in public; modern responses and published form versions are stored in skm. Do not commit database dumps or credentials.

## Build and deploy

Use Node.js 22.22.0 or compatible. Run `npm install`, `npm run typecheck`, `npm run build:worker`, and `npx wrangler deploy --dry-run`. Configure DATABASE_URL (pooled Neon connection) and SESSION_SECRET as Worker runtime secrets. Use `npx opennextjs-cloudflare deploy` after the build. Preview must use an isolated Neon branch. Do not enable production traffic before runtime tests.
