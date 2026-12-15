#!/bin/bash
cd "$(dirname "$0")"
CLOUDFLARED="$HOME/.local/bin/cloudflared"
if [ ! -x "$CLOUDFLARED" ]; then
  CLOUDFLARED="$(which cloudflared 2>/dev/null)"
fi

LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
echo "🌸 Đang khởi động Vuihoccungcon (chế độ mở ra mạng ngoài)..."
python3 server.py &
SERVER_PID=$!
trap "kill $SERVER_PID 2>/dev/null" EXIT

sleep 1
echo "   • Máy này:     http://127.0.0.1:8088"
[ -n "$LAN_IP" ] && echo "   • Cùng Wi-Fi:  http://$LAN_IP:8088"

if [ -x "$CLOUDFLARED" ]; then
  echo "🌍 Đang tạo đường link HTTPS công khai (dùng được cả 4G/5G mạng ngoài)..."
  echo "   (Chờ vài giây, sao chép link https://....trycloudflare.com hiện ra bên dưới!)"
  "$CLOUDFLARED" tunnel --edge-ip-version 4 --url http://127.0.0.1:8088 --no-autoupdate
else
  echo "⚠️ Chưa tìm thấy cloudflared tại $HOME/.local/bin/cloudflared."
  wait $SERVER_PID
fi
