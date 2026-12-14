#!/usr/bin/env bash
# [AI 활용 여부] Claude를 활용하여 코드를 작성하고, 각 부분의 동작 원리를 질문하며 분석함
# DB 를 S3 로 백업 (EC2 에서 실행. 매일 자동 실행은 deploy/install-backup-timer.sh)
#
# 필요한 것
#  - EC2 에 S3 쓰기 권한이 있는 IAM 역할 (액세스 키를 서버에 두지 않음)
#  - .env 에 BACKUP_S3_BUCKET=버킷이름  (BACKUP_S3_PREFIX, BACKUP_S3_REGION 은 선택)
#  - AWS CLI (Amazon Linux 2023 에는 기본 설치)
#
# 올라가는 곳: s3://<버킷>/<prefix>/2026/12/ttoktime-20261201-0400.db.gz  + 같은 내용의 latest.db.gz
# 사용법: bash deploy/backup-s3.sh
# [본인 설명] DB를 S3로 백업한다. 매일 새벽 4시에 systemd 타이머가 이 스크립트를 실행한다.
# [본인 설명] 서버에 AWS 액세스 키를 두지 않고, EC2에 붙인 IAM 역할로 권한을 받는다.
set -euo pipefail
cd "$(dirname "$0")/.."

# .env 에서 필요한 값만 읽기 (KEY=VALUE 형식)
# [본인 설명] .env 파일에서 KEY=VALUE 형식의 값 하나를 꺼내는 함수. 따옴표와 공백, \r은 지운다.
env_value() { grep -E "^$1=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- | tr -d '"'"'"' \r' || true; }
BUCKET="${BACKUP_S3_BUCKET:-$(env_value BACKUP_S3_BUCKET)}"
PREFIX="${BACKUP_S3_PREFIX:-$(env_value BACKUP_S3_PREFIX)}"; PREFIX="${PREFIX:-ttoktime}"
REGION="${BACKUP_S3_REGION:-$(env_value BACKUP_S3_REGION)}"; REGION="${REGION:-ap-northeast-2}"
DB_PATH="$(env_value DB_PATH)"; DB_PATH="${DB_PATH:-data/ttoktime.db}"

# [본인 설명] 버킷 이름이 없거나 AWS CLI가 없으면 바로 멈춘다.
if [ -z "$BUCKET" ]; then
  echo "❌ .env 에 BACKUP_S3_BUCKET 이 없어요 (예: BACKUP_S3_BUCKET=ttoktime-backup-hy)" >&2
  exit 1
fi
command -v aws >/dev/null 2>&1 || { echo "❌ AWS CLI 가 없어요 (Ubuntu: sudo snap install aws-cli --classic)" >&2; exit 1; }

# [본인 설명] 파일 이름에 쓸 한국 시각과, 월별 폴더(2026/12)를 만든다.
STAMP="$(TZ=Asia/Seoul date +%Y%m%d-%H%M)"
MONTH_DIR="$(TZ=Asia/Seoul date +%Y/%m)"
# [본인 설명] 임시 폴더를 만들고, trap으로 스크립트가 끝나면(실패해도) 지운다.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
SNAP="$TMP/ttoktime-$STAMP.db"

echo "▶ [$STAMP] DB 스냅샷 ($DB_PATH)"
# [본인 설명] 쓰는 중인 DB를 그냥 복사하면 깨질 수 있어서 db-snapshot.js로 한 시점의 스냅샷을 만들고, 무결성 검사를 통과해야 다음으로 간다.
# [본인 설명] gzip -9로 최대한 압축해서 저장 공간과 비용을 줄인다.
node scripts/db-snapshot.js snapshot "$DB_PATH" "$SNAP"
node scripts/db-snapshot.js check "$SNAP"
gzip -9 "$SNAP"

# [본인 설명] 월별 폴더에 날짜가 붙은 파일로 하나, 복구하기 쉽게 latest.db.gz로 하나 올린다.
# [본인 설명] 30일 지난 파일은 S3 수명 주기 규칙이 자동으로 지운다.
KEY="$PREFIX/$MONTH_DIR/ttoktime-$STAMP.db.gz"
echo "▶ S3 업로드: s3://$BUCKET/$KEY"
aws s3 cp "$SNAP.gz" "s3://$BUCKET/$KEY" --region "$REGION" --only-show-errors
aws s3 cp "$SNAP.gz" "s3://$BUCKET/$PREFIX/latest.db.gz" --region "$REGION" --only-show-errors

echo "✅ 백업 완료: s3://$BUCKET/$KEY"
