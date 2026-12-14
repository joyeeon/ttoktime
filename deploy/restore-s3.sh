#!/usr/bin/env bash
# [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함
# S3 백업으로 DB 되살리기 (EC2 에서 실행)
#
# 사용법:
#   bash deploy/restore-s3.sh                 → 가장 최근 백업(latest.db.gz)
#   bash deploy/restore-s3.sh list            → 백업 목록 보기
#   bash deploy/restore-s3.sh 2026/12/ttoktime-20261201-0400.db.gz   → 그 백업으로
#
# 순서: 내려받기 → 압축 풀기 → 정상인지 검사 → 서버 멈춤 → 지금 DB 는 data/before-restore-*.db 로 보관 → 바꾸기 → 서버 시작
# [본인 설명] S3 백업으로 DB를 되살린다. 인자 없으면 latest, list면 목록, 파일 경로를 주면 그 백업으로 복구한다.
set -euo pipefail
cd "$(dirname "$0")/.."

env_value() { grep -E "^$1=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '"'"'"' \r' || true; }
BUCKET="${BACKUP_S3_BUCKET:-$(env_value BACKUP_S3_BUCKET)}"
PREFIX="${BACKUP_S3_PREFIX:-$(env_value BACKUP_S3_PREFIX)}"; PREFIX="${PREFIX:-ttoktime}"
REGION="${BACKUP_S3_REGION:-$(env_value BACKUP_S3_REGION)}"; REGION="${REGION:-ap-northeast-2}"
DB_PATH="$(env_value DB_PATH)"; DB_PATH="${DB_PATH:-data/ttoktime.db}"
[ -n "$BUCKET" ] || { echo "❌ .env 에 BACKUP_S3_BUCKET 이 없어요" >&2; exit 1; }

# [본인 설명] list: S3의 백업 목록을 보여주고 끝낸다.
if [ "${1:-}" = "list" ]; then
  aws s3 ls "s3://$BUCKET/$PREFIX/" --recursive --region "$REGION" | sort
  exit 0
fi

KEY="$PREFIX/${1:-latest.db.gz}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# [본인 설명] 내려받아서 압축을 풀고, 무결성 검사를 통과한 백업만 쓴다. 깨진 파일이면 여기서 멈춘다.
echo "▶ 내려받기: s3://$BUCKET/$KEY"
aws s3 cp "s3://$BUCKET/$KEY" "$TMP/restore.db.gz" --region "$REGION" --only-show-errors
gunzip "$TMP/restore.db.gz"
node scripts/db-snapshot.js check "$TMP/restore.db"

# [본인 설명] DB를 바꾸기 전에 한 번 더 묻는다. y가 아니면 아무것도 바꾸지 않는다.
read -r -p "이 백업으로 지금 DB 를 바꿀까요? 서버가 잠깐 멈춰요 [y/N] " answer
[ "$answer" = "y" ] || [ "$answer" = "Y" ] || { echo "취소했어요."; exit 0; }

# [본인 설명] 서버가 DB를 쓰는 중에 파일을 바꾸면 안 되니까 먼저 멈춘다.
echo "▶ 서버 멈춤"
pm2 stop ttoktime >/dev/null

# [본인 설명] 지금 DB는 지우지 않고 before-restore-날짜.db로 남겨 둔다. 복구를 잘못해도 되돌릴 수 있다.
if [ -f "$DB_PATH" ]; then
  KEEP="$(dirname "$DB_PATH")/before-restore-$(TZ=Asia/Seoul date +%Y%m%d-%H%M%S).db"
  mv "$DB_PATH" "$KEEP"
  rm -f "$DB_PATH-wal" "$DB_PATH-shm" "$DB_PATH-journal"
  echo "  지금 DB 는 $KEEP 로 보관했어요"
fi
mkdir -p "$(dirname "$DB_PATH")"
cp "$TMP/restore.db" "$DB_PATH"

# [본인 설명] 새 DB로 바꾼 뒤 서버를 다시 켠다.
echo "▶ 서버 시작"
pm2 start ttoktime >/dev/null
pm2 status ttoktime
echo "✅ 복구 완료"
