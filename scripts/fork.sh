#!/usr/bin/env bash
# Start (or restart) a local anvil fork of QIE Mainnet on chain id 31990. No keys, no money.
set -euo pipefail
PORT="${FORK_PORT:-8545}"
pkill -f "anvil --fork-url" 2>/dev/null || true
sleep 1
nohup anvil --fork-url "${QIE_RPC:-https://rpc1mainnet.qie.digital}" --chain-id 31990 --port "$PORT" --silent > /tmp/muster-anvil.log 2>&1 &
for i in $(seq 1 30); do
  if cast chain-id --rpc-url "http://127.0.0.1:$PORT" >/dev/null 2>&1; then echo "fork ready on :$PORT (chain $(cast chain-id --rpc-url http://127.0.0.1:$PORT))"; exit 0; fi
  sleep 1
done
echo "fork did not start, see /tmp/muster-anvil.log" >&2
exit 1
