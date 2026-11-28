#!/usr/bin/env bash
# 똑타임 Nginx 설정 적용 (Amazon Linux 2023 / Ubuntu 자동 구분)
# 사용법: bash deploy/install-nginx.sh
set -euo pipefail
cd "$(dirname "$0")"

if [ -d /etc/nginx/sites-available ]; then
  # Ubuntu: sites-available 에 두고 sites-enabled 에 링크, 기본 사이트는 끔
  sudo cp nginx-ttoktime.conf /etc/nginx/sites-available/ttoktime
  sudo ln -sf /etc/nginx/sites-available/ttoktime /etc/nginx/sites-enabled/ttoktime
  sudo rm -f /etc/nginx/sites-enabled/default
else
  # Amazon Linux: conf.d 폴더의 *.conf 를 자동으로 읽음
  sudo cp nginx-ttoktime.conf /etc/nginx/conf.d/ttoktime.conf
  # SELinux 가 켜져 있으면 Nginx → Node(3000) 연결을 허용 (꺼져 있으면 그냥 넘어감)
  if command -v setsebool >/dev/null 2>&1 && [ "$(getenforce 2>/dev/null)" != "Disabled" ]; then
    sudo setsebool -P httpd_can_network_connect 1 || true
  fi
fi

# Amazon Linux 기본 설정에도 80번 server 블록이 있어서 "conflicting server name" 경고가 나올 수 있어요.
# 우리 설정이 default_server 라서 IP 로 들어오는 요청은 우리 쪽이 받으므로 무시해도 됩니다.
sudo nginx -t
sudo systemctl reload nginx
echo "✅ Nginx 설정 적용 완료"
