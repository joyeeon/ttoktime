#!/usr/bin/env bash
# [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함
# 매일 새벽 4시(한국 시간)에 S3 백업이 자동으로 돌게 systemd 타이머 등록 (EC2 에서 한 번만)
# (Amazon Linux 2023 에는 cron 이 기본으로 없어서 systemd 타이머 사용. Ubuntu 도 동일)
# 사용법: bash deploy/install-backup-timer.sh
# [본인 설명] 매일 04:00(한국 시간)에 백업이 자동으로 돌도록 systemd 타이머를 등록한다. EC2에서 한 번만 실행한다.
# [본인 설명] Amazon Linux 2023에는 cron이 기본으로 없어서 systemd 타이머를 썼다.
set -euo pipefail
cd "$(dirname "$0")/.."
# [본인 설명] 프로젝트 폴더, 실행할 사용자, node가 있는 폴더를 알아낸다. 타이머는 로그인 환경이 아니라서 PATH에 node 위치를 직접 넣어 줘야 한다.
APP_DIR="$(pwd)"
RUN_USER="$(id -un)"
NODE_DIR="$(dirname "$(command -v node)")"

# [본인 설명] service 파일: 무엇을 실행할지. Type=oneshot은 한 번 실행하고 끝나는 작업이라는 뜻.
sudo tee /etc/systemd/system/ttoktime-backup.service >/dev/null <<UNIT
[Unit]
Description=TtokTime DB backup to S3
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=$RUN_USER
WorkingDirectory=$APP_DIR
Environment=PATH=$NODE_DIR:/usr/local/bin:/usr/bin:/bin
ExecStart=/bin/bash $APP_DIR/deploy/backup-s3.sh
UNIT

# [본인 설명] timer 파일: 언제 실행할지. OnCalendar로 매일 04:00 한국 시간.
# [본인 설명] Persistent=true: 서버가 꺼져 있어서 그 시각을 놓치면 켜진 뒤에 한 번 실행한다. RandomizedDelaySec: 정각에 몰리지 않게 최대 5분 늦춘다.
sudo tee /etc/systemd/system/ttoktime-backup.timer >/dev/null <<UNIT
[Unit]
Description=TtokTime DB backup every day 04:00 KST

[Timer]
OnCalendar=*-*-* 04:00:00 Asia/Seoul
Persistent=true
RandomizedDelaySec=5min

[Install]
WantedBy=timers.target
UNIT

# [본인 설명] 새 설정 파일을 읽고(daemon-reload), 타이머를 지금 켜면서 재부팅 후에도 켜지게 등록한다(enable --now).
sudo systemctl daemon-reload
sudo systemctl enable --now ttoktime-backup.timer
echo "✅ 등록 완료. 다음 실행 시각:"
systemctl list-timers ttoktime-backup.timer --no-pager
echo
echo "지금 한 번 돌려 보기:  sudo systemctl start ttoktime-backup.service"
echo "실행 기록 보기:       journalctl -u ttoktime-backup.service -n 30 --no-pager"
