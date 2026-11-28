#!/usr/bin/env bash
# EC2(Ubuntu) 처음 한 번 실행: Node.js, Nginx, PM2 설치
# 사용법: bash deploy/setup-ec2.sh
set -euo pipefail

echo "▶ 패키지 목록 업데이트"
sudo apt-get update -y

echo "▶ Nginx, Git, 빌드 도구 설치 (빌드 도구: sqlite3 를 직접 컴파일해야 할 때 대비)"
sudo apt-get install -y nginx git build-essential python3 curl

echo "▶ Node.js 20 설치"
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "▶ PM2 설치"
sudo npm install -g pm2

echo "▶ 스왑 메모리 1GB 추가 (프리티어 1GB 메모리에서 React 빌드가 멈추는 것 방지)"
if ! sudo swapon --show | grep -q /swapfile; then
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

echo "✅ 설치 완료"
node -v
npm -v
pm2 -v
nginx -v
