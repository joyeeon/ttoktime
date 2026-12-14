#!/usr/bin/env bash
# [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함
# 코드 수정 반영: GitHub 에서 받아서 다시 빌드하고 서버 재시작
# 사용법 (EC2 에서): bash deploy/update.sh
# [본인 설명] 코드를 고친 뒤 EC2에서 한 줄로 반영하는 스크립트. 받기 -> 설치 -> 빌드 -> 재시작 순서.
# [본인 설명] cd "$(dirname "$0")/..": 어디서 실행하든 프로젝트 폴더로 이동한다.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ 최신 코드 받기"
# [본인 설명] GitHub에 push한 최신 코드를 받는다.
git pull

# [본인 설명] package.json이 바뀌었을 수 있어서 패키지를 다시 맞춘다.
echo "▶ 패키지 설치"
npm install --no-audit --no-fund

# [본인 설명] 화면(React)을 client/dist로 빌드한다. Express가 이 결과물을 보여준다.
echo "▶ React 빌드"
npm run build

# [본인 설명] PM2로 서버를 재시작해서 새 코드를 적용한다.
echo "▶ 서버 재시작"
pm2 restart ttoktime
pm2 status ttoktime

echo "✅ 반영 완료"
