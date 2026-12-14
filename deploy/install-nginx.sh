#!/usr/bin/env bash
# [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함
# 똑타임 Nginx 설정 적용 (Amazon Linux 2023 / Ubuntu 자동 구분)
# 사용법: bash deploy/install-nginx.sh
# [본인 설명] Nginx 설정 파일을 OS에 맞는 위치에 복사하고 적용한다.
set -euo pipefail
cd "$(dirname "$0")"

# [본인 설명] Ubuntu는 sites-available에 두고 sites-enabled에 링크를 거는 방식, Amazon Linux는 conf.d 폴더의 .conf 파일을 자동으로 읽는 방식이다.
# [본인 설명] SELinux가 켜져 있으면 Nginx가 다른 포트(3000)로 연결하는 걸 막아서 502 에러가 난다. setsebool로 허용한다.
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
# [본인 설명] nginx -t: 설정 문법을 먼저 검사한다. 통과하면 reload로 서버를 끄지 않고 새 설정을 적용한다.
sudo nginx -t
sudo systemctl reload nginx
echo "✅ Nginx 설정 적용 완료"
