#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Build-only pipeline: no secrets, database queries, or deployment.
npm ci
npm ci --prefix migration/frontend
npm run build --prefix migration/frontend
test -f migration/frontend/dist/index.html
test ! -f migration/frontend/dist/survei.html
test ! -f migration/frontend/dist/admin/login.html
cargo test --locked --manifest-path migration/backend/Cargo.toml
cargo build --locked --manifest-path migration/backend/Cargo.toml --target wasm32-unknown-unknown --release
