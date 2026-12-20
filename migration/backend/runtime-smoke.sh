#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
log="$(mktemp)"
export WRANGLER_SEND_METRICS=false
port=8791
../../node_modules/.bin/wrangler dev --config wrangler.test.jsonc --ip 127.0.0.1 --port "$port" >"$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat "$log"; rm -f "$log"' EXIT
base="http://127.0.0.1:$port"
ready=0
for _ in $(seq 1 90); do
  if curl -fsS --max-time 2 "$base/api/health" > /tmp/skm-runtime-health.json; then ready=1; break; fi
  kill -0 "$pid" || exit 1
  sleep 1
done
test "$ready" = 1
node -e 'const x=require("/tmp/skm-runtime-health.json"); if(x.ok!==true||x.productionReady!==false||x.surveyConfigEnabled!==false) process.exit(1)'
test "$(curl -sS -o /dev/null -w '%{http_code}' "$base/api/survei/config")" = 503
test "$(curl -sS -o /dev/null -w '%{http_code}' "$base/admin/forms")" = 503
test "$(curl -sS -o /dev/null -w '%{http_code}' "$base/admin/login")" = 200
echo 'PASS actual Worker default-off health, endpoint guards, login assets'
