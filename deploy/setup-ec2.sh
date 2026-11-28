#!/usr/bin/env bash
# EC2 처음 한 번 실행: Node.js 20, Nginx, PM2 설치
# Amazon Linux 2023 과 Ubuntu 둘 다 지원 (패키지 관리자로 자동 구분)
# 사용법: bash deploy/setup-ec2.sh
set -euo pipefail

if command -v dnf >/dev/null 2>&1; then
  echo "▶ Amazon Linux 감지 (dnf)"
  sudo dnf update -y
  # gcc-c++/make/python3: sqlite3 를 직접 컴파일해야 할 때 대비
  sudo dnf install -y nginx git gcc-c++ make python3 tar
  if ! command -v node >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
    sudo dnf install -y nodejs
  fi
elif command -v apt-get >/dev/null 2>&1; then
  echo "▶ Ubuntu 감지 (apt)"
  sudo apt-get update -y
  sudo apt-get install -y nginx git build-essential python3 curl
  if ! command -v node >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
  fi
else
  echo "지원하지 않는 OS 예요 (dnf / apt-get 없음)" >&2
  exit 1
fi

echo "▶ PM2 설치"
sudo npm install -g pm2

echo "▶ Nginx 켜기 + 부팅 때 자동 실행"
sudo systemctl enable --now nginx

echo "▶ 스왑 메모리 1GB 추가 (프리티어 1GB 메모리에서 React 빌드가 멈추는 것 방지)"
if ! sudo swapon --show | grep -q /swapfile; then
  sudo dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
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
