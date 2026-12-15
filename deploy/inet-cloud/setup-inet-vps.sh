#!/usr/bin/env bash
# Vuihoccungcon 24/7 One-Command Setup for iNET Cloud Server (Ubuntu 22.04 / 24.04)
# Usage:
#   sudo bash setup-inet-vps.sh [--restore /path/to/vuontoan.db] [--admin-pass "MatKhauManh"]
set -euo pipefail

REPO_URL="https://github.com/dng1995bg-lang/kynangmamnon.git"
APP_DIR="/opt/vuihoccungcon"
BACKUP_DIR="/opt/vuihoccungcon-backups"
ENV_FILE="${APP_DIR}/deploy/inet-cloud/.env"
RESTORE_DB=""
EXPLICIT_ADMIN_PASS="${ADMIN_PASSWORD:-}"
GENERATED_PASS=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --restore) RESTORE_DB="${2:-}"; shift 2 ;;
    --admin-pass) EXPLICIT_ADMIN_PASS="${2:-}"; shift 2 ;;
    *) echo "Unknown arg: $1"; exit 1 ;;
  esac
done

echo "🌸 [1/6] Cài đặt Docker, sqlite3, openssl, ufw và tạo 2GB Swap chống tràn RAM..."
apt-get update -y
apt-get install -y ca-certificates curl gnupg git sqlite3 openssl ufw

if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "🛡️ [2/6] Mở tường lửa SSH (22), HTTP (80), HTTPS (443)..."
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "📦 [3/6] Tải / cập nhật mã nguồn Vuihoccungcon..."
if [[ -d "$APP_DIR/.git" ]]; then
  git -C "$APP_DIR" fetch --all
  git -C "$APP_DIR" reset --hard origin/main
else
  git clone "$REPO_URL" "$APP_DIR"
fi
mkdir -p "$APP_DIR/data/tts_cache" "$BACKUP_DIR"

if [[ -n "$RESTORE_DB" ]]; then
  if [[ ! -f "$RESTORE_DB" ]]; then
    echo "❌ Không tìm thấy file sao lưu: $RESTORE_DB" >&2
    exit 1
  fi
  echo "♻️ Kiểm tra toàn vẹn bản sao lưu và tạm dừng ứng dụng để khôi phục SQLite an toàn..."
  SRC_CHECK=$(sqlite3 "$RESTORE_DB" "PRAGMA integrity_check;" | tr -d '\r\n')
  if [[ "$SRC_CHECK" != "ok" ]]; then
    echo "❌ File sao lưu bị lỗi toàn vẹn ($SRC_CHECK), hủy khôi phục!" >&2
    exit 1
  fi
  if [[ -f "$APP_DIR/deploy/inet-cloud/docker-compose.yml" ]]; then
    (cd "$APP_DIR/deploy/inet-cloud" && docker compose down || true)
  fi
  rm -f "$APP_DIR/data/vuontoan.db" "$APP_DIR/data/vuontoan.db-wal" "$APP_DIR/data/vuontoan.db-shm"
  sqlite3 "$RESTORE_DB" ".backup '${APP_DIR}/data/vuontoan.db'"
  DST_CHECK=$(sqlite3 "$APP_DIR/data/vuontoan.db" "PRAGMA integrity_check;" | tr -d '\r\n')
  if [[ "$DST_CHECK" != "ok" ]]; then
    echo "❌ CSDL sau khi khôi phục lỗi toàn vẹn ($DST_CHECK)!" >&2
    exit 1
  fi
  echo "✅ Khôi phục CSDL thành công (PRAGMA integrity_check = ok)!"
fi
chown -R 1000:1000 "$APP_DIR/data"

echo "📝 [4/6] Cấu hình .env bảo mật (không ghi đè mật khẩu cũ khi cập nhật)..."
if [[ -n "$EXPLICIT_ADMIN_PASS" ]]; then
  if [[ ${#EXPLICIT_ADMIN_PASS} -lt 8 || ${#EXPLICIT_ADMIN_PASS} -gt 100 ]]; then
    echo "❌ Mật khẩu quản trị phải từ 8 đến 100 ký tự." >&2
    exit 1
  fi
  umask 077
  printf 'ADMIN_EMAIL=admin@vuihoccungcon.ap.vn\nADMIN_PASSWORD=%s\n' "$EXPLICIT_ADMIN_PASS" > "$ENV_FILE"
elif [[ ! -f "$ENV_FILE" ]]; then
  GENERATED_PASS="Vhc$(openssl rand -base64 15 | tr -dc 'A-Za-z0-9' | head -c 13)"
  umask 077
  printf 'ADMIN_EMAIL=admin@vuihoccungcon.ap.vn\nADMIN_PASSWORD=%s\n' "$GENERATED_PASS" > "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"

echo "🚀 [5/6] Build & khởi chạy Vuihoccungcon + Caddy HTTPS 24/7..."
cd "$APP_DIR/deploy/inet-cloud"
docker compose up -d --build

echo "💾 [6/6] Thiết lập tự động sao lưu SQLite mỗi đêm lúc 03:00 (giữ 14 ngày)..."
cat > /etc/cron.d/vuihoccungcon-backup <<'CRON'
0 3 * * * root sqlite3 /opt/vuihoccungcon/data/vuontoan.db ".backup '/opt/vuihoccungcon-backups/vuontoan-$(date +\%Y\%m\%d).db'" && find /opt/vuihoccungcon-backups -name "vuontoan-*.db" -mtime +14 -delete
CRON
chmod 644 /etc/cron.d/vuihoccungcon-backup

SERVER_IP=$(curl -4 -s https://ifconfig.me || hostname -I | awk '{print $1}')
echo ""
echo "=================================================================="
echo "✅ HOÀN TẤT! VUIHOCCUNGCON ĐANG CHẠY 24/7 KHÔNG BAO GIỜ NGỦ ĐÔNG!"
if [[ -n "$GENERATED_PASS" ]]; then
  echo "🔐 Mật khẩu Quản trị viên tự sinh (lưu ngay, chỉ hiển thị 1 lần):"
  echo "   Email: admin@vuihoccungcon.ap.vn | Mật khẩu: ${GENERATED_PASS}"
fi
echo "👉 Vào iNET OneShield DNS (vuihoccungcon.ap.vn) cập nhật 2 bản ghi:"
echo "   1) Tên: @   | Loại: A | Nội dung: ${SERVER_IP} | Bảo vệ: Tắt"
echo "   2) Tên: www | Loại: A | Nội dung: ${SERVER_IP} | Bảo vệ: Tắt"
echo "   (Giữ nguyên 5 bản ghi email oxmail.vn!)"
echo "🔒 Caddy sẽ tự cấp chứng chỉ HTTPS trong ~30 giây sau khi đổi DNS."
echo "=================================================================="
