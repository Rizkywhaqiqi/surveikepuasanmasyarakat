# SKM migration pilot

Only replace stack, preserve layout, features, API and database. Do not deploy to the existing survei Worker. This branch is NOT production ready.

## Build frontend (from repo root)
1. Install root dependencies using the existing package manager/lockfile.
2. Run `npm ci --prefix migration/frontend`.
3. Run `npm run build --prefix migration/frontend`.
4. Run `npm run preview --prefix migration/frontend` for static preview.

Vite reuses original home, survey, biodata, login components, styles, logos; route-specific JS is lazy-loaded. Only approved original assets are copied. Legacy Next.js generated HTML must not shadow SPA routes. No backend proxy to production exists.

## Rust local preview (not compiled yet)
Install a compatible Rust toolchain including wasm32-unknown-unknown and worker-build; use the repository's Wrangler. From migration/backend, run `../../node_modules/.bin/wrangler dev --local --config wrangler.jsonc` after the frontend build. No production secrets, DNS, remote bindings or deploys. The pilot fails closed with HTTP 503 for all requests except health; it does not take login credentials or survey writes. Backend scoring helper preserves historical 0.111 weighting; tests are written but not run.

## Verification (2026-12-17)
- Vite production build PASS with original source fetched from GitHub and root dependencies reused locally.
- HTTP local preview PASS: /, /survei, /admin/login and logo.
- Browser DOM/visual test BLOCKED: Chromium executable missing in environment.
- Rust compile/WASM/unit tests BLOCKED: Rust toolchain unavailable.
- Neon integration, full dashboard, exports, security/regression and CPU testing PENDING.
- No production database changes or deployment.

See INVENTORY.md and TODO.md for outstanding tasks.
