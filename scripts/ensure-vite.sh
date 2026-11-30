#!/usr/bin/env bash
set -euo pipefail
APP_DIR="/agent/sales-mix"
URL="http://127.0.0.1:5173/"
HOST="127.0.0.1"
PORT="5173"

if curl -sf -o /dev/null "$URL"; then
  exit 0
fi

cd "$APP_DIR"
export PATH="/home/ubuntu/.nvm/versions/node/v22.23.4/bin:/usr/local/bin:$PATH"

# Prefer tmux session so it survives the launcher exit
SESSION="sales-mix-vite"
if command -v tmux >/dev/null 2>&1; then
  TMUX_CFG="/exec-daemon/tmux.portal.conf"
  TMUX=(tmux)
  if [[ -f "$TMUX_CFG" ]]; then TMUX=(tmux -f "$TMUX_CFG"); fi
  "${TMUX[@]}" has-session -t "=$SESSION" 2>/dev/null || \
    "${TMUX[@]}" new-session -d -s "$SESSION" -c "$APP_DIR" -- bash -lc "npm run dev -- --host $HOST --port $PORT"
else
  nohup npm run dev -- --host "$HOST" --port "$PORT" >/tmp/sales-mix-vite.log 2>&1 &
fi

for i in $(seq 1 40); do
  if curl -sf -o /dev/null "$URL"; then exit 0; fi
  sleep 0.25
done
echo "Vite did not become ready on $URL" >&2
exit 1
