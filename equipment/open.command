#!/bin/bash
# 設備仕様くらべ を開く（Finder でダブルクリック）
# equipment/ の data.json と deductions.json を読み込んだ状態でブラウザが開き、編集はそのまま書き込まれる。
# このウィンドウを閉じるか Ctrl+C で終了。
cd "$(dirname "$0")" || exit 1
PORT=8000
URL="http://localhost:$PORT/equipment/"

# すでに動いていれば、ブラウザで開くだけ
if curl -fs "http://localhost:$PORT/equipment/__save" >/dev/null 2>&1; then
  open "$URL"
  exit 0
fi
exec python3 serve.py "$PORT"
