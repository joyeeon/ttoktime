#!/usr/bin/env bash
# DB 를 S3 로 백업 (EC2 에서 실행. 매일 자동 실행은 deploy/install-backup-timer.sh)
#
# 필요한 것
#  - EC2 에 S3 쓰기 권한이 있는 IAM 역할 (액세스 키를 서버에 두지 않음)
#  - .env 에 BACKUP_S3_BUCKET=버킷이름  (BACKUP_S3_PREFIX, BACKUP_S3_REGION 은 선택)
#  - AWS CLI (Amazon Linux 2023 에는 기본 설치)
#
# 올라가는 곳: s3://<버킷>/<prefix>/2026/12/ttoktime-20261201-0400.db.gz  + 같은 내용의 latest.db.gz
# 사용법: bash deploy/backup-s3.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# .env 에서 필요한 값만 읽기 (KEY=VALUE 형식)
env_value() { grep -E "^$1=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '"'"'"' \r' || true; }
BUCKET="${BACKUP_S3_BUCKET:-$(env_value BACKUP_S3_BUCKET)}"
PREFIX="${BACKUP_S3_PREFIX:-$(env_value BACKUP_S3_PREFIX)}"; PREFIX="${PREFIX:-ttoktime}"
REGION="${BACKUP_S3_REGION:-$(env_value BACKUP_S3_REGION)}"; REGION="${REGION:-ap-northeast-2}"
DB_PATH="$(env_value DB_PATH)"; DB_PATH="${DB_PATH:-data/ttoktime.db}"

if [ -z "$BUCKET" ]; then
  echo "❌ .env 에 BACKUP_S3_BUCKET 이 없어요 (예: BACKUP_S3_BUCKET=ttoktime-backup-hy)" >&2
  exit 1
fi
command -v aws >/dev/null 2>&1 || { echo "❌ AWS CLI 가 없어요 (Ubuntu: sudo snap install aws-cli --classic)" >&2; exit 1; }

STAMP="$(TZ=Asia/Seoul date +%Y%m%d-%H%M)"
MONTH_DIR="$(TZ=Asia/Seoul date +%Y/%m)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
SNAP="$TMP/ttoktime-$STAMP.db"

echo "▶ [$STAMP] DB 스냅샷 ($DB_PATH)"
node scripts/db-snapshot.js snapshot "$DB_PATH" "$SNAP"
node scripts/db-snapshot.js check "$SNAP"
gzip -9 "$SNAP"

KEY="$PREFIX/$MONTH_DIR/ttoktime-$STAMP.db.gz"
echo "▶ S3 업로드: s3://$BUCKET/$KEY"
aws s3 cp "$SNAP.gz" "s3://$BUCKET/$KEY" --region "$REGION" --only-show-errors
aws s3 cp "$SNAP.gz" "s3://$BUCKET/$PREFIX/latest.db.gz" --region "$REGION" --only-show-errors

echo "✅ 백업 완료: s3://$BUCKET/$KEY"
