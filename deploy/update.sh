#!/usr/bin/env bash
# 코드 수정 반영: GitHub 에서 받아서 다시 빌드하고 서버 재시작
# 사용법 (EC2 에서): bash deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ 최신 코드 받기"
git pull

echo "▶ 패키지 설치"
npm install --no-audit --no-fund

echo "▶ React 빌드"
npm run build

echo "▶ 서버 재시작"
pm2 restart ttoktime
pm2 status ttoktime

echo "✅ 반영 완료"
