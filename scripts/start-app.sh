#!/bin/zsh
set -u

PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
NODE="${NODE_BIN:-$(command -v node || echo /usr/local/bin/node)}"

cd "$PROJECT" || exit 1
mkdir -p data

# 每次打开应用时自动备份一次用户数据（失败不阻止启动）
"$NODE" "$PROJECT/scripts/backup-data.mjs" --quiet >/dev/null 2>&1 || true

is_up() {
  "$NODE" -e 'fetch("http://127.0.0.1:3000").then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))' >/dev/null 2>&1
}

if ! is_up; then
  nohup "$NODE" "$PROJECT/node_modules/next/dist/bin/next" dev --hostname 127.0.0.1 \
    > "$PROJECT/data/server.log" 2>&1 &
  for _ in {1..60}; do
    if is_up; then break; fi
    sleep 0.5
  done
fi

if is_up; then
  open "http://localhost:3000"
else
  osascript -e 'display dialog "信用卡管家启动失败，请查看 data/server.log" buttons {"好"} default button 1 with icon caution'
  exit 1
fi
