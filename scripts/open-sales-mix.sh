#!/usr/bin/env bash
set -euo pipefail
export DISPLAY="${DISPLAY:-:1}"
export PATH="/home/ubuntu/.nvm/versions/node/v22.23.4/bin:/usr/local/bin:$PATH"
/agent/sales-mix/scripts/ensure-vite.sh
# Open Chrome to the app (reuse window/tab when possible)
exec google-chrome --new-window "http://127.0.0.1:5173/" >/tmp/sales-mix-chrome.log 2>&1
