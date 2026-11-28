#!/usr/bin/env bash
# Fresh fork, fresh deploy, fork-mode web server, then the full browser test. No keys of value, no mainnet writes.
set -euo pipefail
cd "$(dirname "$0")/.."
export MUSTER_CHAIN=fork
./scripts/fork.sh
node scripts/deploy.mjs | tail -1
node web/scripts/sync.mjs >/dev/null
pkill -f "vite --port 5174" 2>/dev/null || true
(cd web && VITE_CHAIN=fork nohup npx vite --port 5174 --host 127.0.0.1 > /tmp/vite-fork.log 2>&1 &)
for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:5174/ && break; sleep 1; done
node scripts/e2e.mjs
