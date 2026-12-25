#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js。请先安装 Node.js 24 或更高版本：https://nodejs.org"
  open "https://nodejs.org" >/dev/null 2>&1 || true
  echo
  read -r -p "按回车键关闭窗口…" _
  exit 1
fi

node scripts/launch.mjs
status=$?
if [ $status -ne 0 ]; then
  echo
  read -r -p "按回车键关闭窗口…" _
fi
exit $status
