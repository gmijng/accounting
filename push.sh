#!/bin/bash
# 一键提交 + 推送 + 校验 Pages。用法: ./push.sh "提交说明"
set -e
export HOME=/Users/yst          # 关键：gh 的登录态在 /Users/yst/.config/gh
cd "$(dirname "$0")"

MSG="${1:-更新}"
REPO_URL="https://yst1511.github.io/accounting"

git add -A
if git diff --cached --quiet; then
  echo "没有改动，跳过提交"
else
  git commit -q -m "$MSG"
  echo "已提交: $MSG"
fi

git -c credential.helper='!gh auth git-credential' push origin main 2>&1 | tail -2

echo "等待 Pages 构建..."
for i in $(seq 1 20); do
  s=$(GH_TOKEN=$(gh auth token) gh api repos/yst1511/accounting/pages --jq '.status' 2>/dev/null || echo unknown)
  [ "$s" = "built" ] && break
  sleep 5
done
echo "Pages 状态: $s"

echo "线上自检:"
for f in "" app.js style.css manifest.json; do
  printf '  /%-14s %s\n' "${f:-}" "$(curl -s -o /dev/null -w '%{http_code}' "$REPO_URL/$f")"
done
