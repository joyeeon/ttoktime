#!/usr/bin/env bash
# S3 백업으로 DB 되살리기 (EC2 에서 실행)
#
# 사용법:
#   bash deploy/restore-s3.sh                 → 가장 최근 백업(latest.db.gz)
#   bash deploy/restore-s3.sh list            → 백업 목록 보기
#   bash deploy/restore-s3.sh 2026/12/ttoktime-20261201-0400.db.gz   → 그 백업으로
#
# 순서: 내려받기 → 압축 풀기 → 정상인지 검사 → 서버 멈춤 → 지금 DB 는 data/before-restore-*.db 로 보관 → 바꾸기 → 서버 시작
set -euo pipefail
cd "$(dirname "$0")/.."

env_value() { grep -E "^$1=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '"'"'"' \r' || true; }
BUCKET="${BACKUP_S3_BUCKET:-$(env_value BACKUP_S3_BUCKET)}"
PREFIX="${BACKUP_S3_PREFIX:-$(env_value BACKUP_S3_PREFIX)}"; PREFIX="${PREFIX:-ttoktime}"
REGION="${BACKUP_S3_REGION:-$(env_value BACKUP_S3_REGION)}"; REGION="${REGION:-ap-northeast-2}"
DB_PATH="$(env_value DB_PATH)"; DB_PATH="${DB_PATH:-data/ttoktime.db}"
[ -n "$BUCKET" ] || { echo "❌ .env 에 BACKUP_S3_BUCKET 이 없어요" >&2; exit 1; }

if [ "${1:-}" = "list" ]; then
  aws s3 ls "s3://$BUCKET/$PREFIX/" --recursive --region "$REGION" | sort
  exit 0
fi

KEY="$PREFIX/${1:-latest.db.gz}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "▶ 내려받기: s3://$BUCKET/$KEY"
aws s3 cp "s3://$BUCKET/$KEY" "$TMP/restore.db.gz" --region "$REGION" --only-show-errors
gunzip "$TMP/restore.db.gz"
node scripts/db-snapshot.js check "$TMP/restore.db"

read -r -p "이 백업으로 지금 DB 를 바꿀까요? 서버가 잠깐 멈춰요 [y/N] " answer
[ "$answer" = "y" ] || [ "$answer" = "Y" ] || { echo "취소했어요."; exit 0; }

echo "▶ 서버 멈춤"
pm2 stop ttoktime >/dev/null

if [ -f "$DB_PATH" ]; then
  KEEP="$(dirname "$DB_PATH")/before-restore-$(TZ=Asia/Seoul date +%Y%m%d-%H%M%S).db"
  mv "$DB_PATH" "$KEEP"
  rm -f "$DB_PATH-wal" "$DB_PATH-shm" "$DB_PATH-journal"
  echo "  지금 DB 는 $KEEP 로 보관했어요"
fi
mkdir -p "$(dirname "$DB_PATH")"
cp "$TMP/restore.db" "$DB_PATH"

echo "▶ 서버 시작"
pm2 start ttoktime >/dev/null
pm2 status ttoktime
echo "✅ 복구 완료"
