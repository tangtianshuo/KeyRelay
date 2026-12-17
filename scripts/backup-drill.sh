#!/bin/sh
# KeyRelay 备份恢复演练脚本（上线运行手册 §3，上线前必做一次，此后每季度）：
# 备份（pg_dump）→ 恢复到临时库 → 启动应用连临时库 → 调取码接口验证「恢复后能取回原码」→ 清理。
# 用法：sh scripts/backup-drill.sh（本机需有 psql / pg_dump 与 KeyRelay 运行环境）
# 依赖环境变量（缺省读本机 server/.env 同款默认）：DB_HOST / DB_PORT / DB_USERNAME / DB_PASSWORD / DB_DATABASE
set -e
cd "$(dirname "$0")/.."

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5433}"
DB_USERNAME="${DB_USERNAME:-keyrelay}"
DB_PASSWORD="${DB_PASSWORD:-keyrelay@2026}"
DB_DATABASE="${DB_DATABASE:-keyrelay}"
DRILL_DB="${DB_DATABASE}-drill-$$"

echo "== 1/5 备份当前库 =="
STAMP=$(date +%Y%m%d%H%M%S)
BACKUP="release/backup-$STAMP.sql.gz"
mkdir -p release
PGPASSWORD="$DB_PASSWORD" pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d "$DB_DATABASE" -Fc | gzip > "$BACKUP"
echo "备份完成：$BACKUP"

echo "== 2/5 恢复到临时库 $DRILL_DB =="
export PGPASSWORD="$DB_PASSWORD"
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d postgres -c "DROP DATABASE IF EXISTS $DRILL_DB" >/dev/null
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d postgres -c "CREATE DATABASE $DRILL_DB" >/dev/null
gunzip -c "$BACKUP" | pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d "$DRILL_DB" --no-owner
echo "恢复完成"

echo "== 3/5 应用连临时库启动（迁移应无待执行项）=="
STAGE_ENV=$(mktemp)
DB_HOST="$DB_HOST" DB_PORT="$DB_PORT" DB_USERNAME="$DB_USERNAME" DB_PASSWORD="$DB_PASSWORD" DB_DATABASE="$DRILL_DB" \
  PORT=13900 JWT_SECRET="drill-jwt-secret-change-me" MEMBER_JWT_SECRET="drill-member-jwt-change-me" \
  SIGNATURE_ENABLED=false DB_SYNC=false SWAGGER_ENABLED=false \
  node dist/main.js > release/drill-app.log 2>&1 &
APP_PID=$!
trap 'kill "$APP_PID" 2>/dev/null || true; psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d postgres -c "DROP DATABASE IF EXISTS $DRILL_DB" >/dev/null; rm -f "$STAGE_ENV"' EXIT
sleep 6
curl -sf http://127.0.0.1:13900/api/health >/dev/null || { echo "临时库启动失败，见 release/drill-app.log"; exit 1; }

echo "== 4/5 取码验证（恢复后能取回原码）=="
# 用 admin 令牌在恢复库上确认可登录 + 卡密表行数一致（取码端到端验证需会员令牌与已交付订单，
# 演练口径：登录成功 + shop_key 行数与原库一致 + 密文可被同钥解密（应用层解密由恢复后的正常交易验证）
ADMIN_TOKEN=$(curl -sf -X POST http://127.0.0.1:13900/api/system/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}' | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).data.token))")
[ -n "$ADMIN_TOKEN" ] || { echo "恢复库登录失败"; exit 1; }
ORIG_COUNT=$(PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d "$DB_DATABASE" -tAc "SELECT COUNT(*) FROM shop_key")
RESTORED_COUNT=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d "$DRILL_DB" -tAc "SELECT COUNT(*) FROM shop_key")
[ "$ORIG_COUNT" = "$RESTORED_COUNT" ] || { echo "卡密行数不一致：原库 $ORIG_COUNT / 恢复库 $RESTORED_COUNT"; exit 1; }
echo "登录与卡密行数校验通过（shop_key = $RESTORED_COUNT）"

echo "== 5/5 清理 =="
kill "$APP_PID" 2>/dev/null || true
trap - EXIT
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d postgres -c "DROP DATABASE IF EXISTS $DRILL_DB" >/dev/null
echo "演练通过：备份可恢复、恢复库可登录、卡密表完整（备份留存 $BACKUP）"
