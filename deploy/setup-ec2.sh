#!/usr/bin/env bash
# [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함
# EC2 처음 한 번 실행: Node.js 20, Nginx, PM2 설치
# Amazon Linux 2023 과 Ubuntu 둘 다 지원 (패키지 관리자로 자동 구분)
# 사용법: bash deploy/setup-ec2.sh
# [본인 설명] EC2를 처음 만들고 한 번만 실행하는 설치 스크립트. Node.js, Nginx, PM2, 스왑 메모리를 준비한다.
# [본인 설명] set -euo pipefail: 명령 하나라도 실패하면 바로 멈춘다(-e), 없는 변수를 쓰면 에러(-u), 파이프 중간 실패도 잡는다(pipefail).
set -euo pipefail

# [본인 설명] OS마다 패키지 관리자가 다르다. Amazon Linux는 dnf, Ubuntu는 apt-get. 있는 명령으로 OS를 구분한다.
# [본인 설명] gcc-c++, make, python3는 sqlite3 같은 네이티브 모듈을 직접 컴파일해야 할 때 필요하다.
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

# [본인 설명] PM2: Node 서버를 백그라운드에서 돌리고, 죽으면 자동으로 다시 켜 주는 프로세스 관리자
echo "▶ PM2 설치"
sudo npm install -g pm2

# [본인 설명] enable --now: 지금 바로 켜고, 서버가 재부팅돼도 자동으로 켜지게 등록한다.
echo "▶ Nginx 켜기 + 부팅 때 자동 실행"
sudo systemctl enable --now nginx

# [본인 설명] 프리티어 EC2는 메모리가 1GB라 React 빌드 중 메모리가 모자라 멈춘다.
# [본인 설명] 디스크 1GB를 메모리처럼 쓰는 스왑 파일을 만든다. /etc/fstab에 적어서 재부팅 후에도 유지된다.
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
