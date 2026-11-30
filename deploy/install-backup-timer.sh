#!/usr/bin/env bash
# 매일 새벽 4시(한국 시간)에 S3 백업이 자동으로 돌게 systemd 타이머 등록 (EC2 에서 한 번만)
# (Amazon Linux 2023 에는 cron 이 기본으로 없어서 systemd 타이머 사용. Ubuntu 도 동일)
# 사용법: bash deploy/install-backup-timer.sh
set -euo pipefail
cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
RUN_USER="$(id -un)"
NODE_DIR="$(dirname "$(command -v node)")"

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

sudo systemctl daemon-reload
sudo systemctl enable --now ttoktime-backup.timer
echo "✅ 등록 완료. 다음 실행 시각:"
systemctl list-timers ttoktime-backup.timer --no-pager
echo
echo "지금 한 번 돌려 보기:  sudo systemctl start ttoktime-backup.service"
echo "실행 기록 보기:       journalctl -u ttoktime-backup.service -n 30 --no-pager"
