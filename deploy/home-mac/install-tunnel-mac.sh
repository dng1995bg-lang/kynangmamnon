#!/usr/bin/env bash
# Register Cloudflare Tunnel + Anti-Sleep LaunchAgents on macOS (Apple Silicon / Intel)
# Usage: bash deploy/home-mac/install-tunnel-mac.sh "<CLOUDFLARE_TUNNEL_TOKEN>"
set -euo pipefail

TOKEN="${1:-}"
if [[ -z "$TOKEN" || "$TOKEN" == *"[DÁN_"* ]]; then
  echo "❌ Vui lòng truyền Cloudflare Tunnel Token thật (bắt đầu bằng eyJ...)." >&2
  exit 1
fi

CF_BIN="${HOME}/.local/bin/cloudflared"
if [[ ! -x "$CF_BIN" ]]; then
  CF_BIN="$(command -v cloudflared || true)"
fi
if [[ -z "$CF_BIN" || ! -x "$CF_BIN" ]]; then
  echo "❌ Chưa tìm thấy cloudflared. Vui lòng cài vào ~/.local/bin/cloudflared trước." >&2
  exit 1
fi

CONF_DIR="${HOME}/.config/vuihoccungcon"
LAUNCH_DIR="${HOME}/Library/LaunchAgents"
LOG_DIR="${HOME}/Library/Logs/vuihoccungcon"
mkdir -p "$CONF_DIR" "$LAUNCH_DIR" "$LOG_DIR"

# Store token securely with 0600 permissions (never exposed in ps args)
TOKEN_FILE="${CONF_DIR}/tunnel.token"
umask 077
printf '%s' "$TOKEN" > "$TOKEN_FILE"
chmod 600 "$TOKEN_FILE"

RUNNER_SH="${CONF_DIR}/run-tunnel.sh"
cat > "$RUNNER_SH" <<EOF
#!/usr/bin/env bash
set -euo pipefail
export TUNNEL_TOKEN="\$(cat "${TOKEN_FILE}")"
exec "${CF_BIN}" tunnel --no-autoupdate run
EOF
chmod 700 "$RUNNER_SH"

# 1. Cloudflare Tunnel LaunchAgent (auto-starts on login & auto-restarts on crash/network drop)
TUNNEL_PLIST="${LAUNCH_DIR}/vn.vuihoccungcon.cloudflared.plist"
cat > "$TUNNEL_PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>vn.vuihoccungcon.cloudflared</string>
  <key>ProgramArguments</key>
  <array>
    <string>${RUNNER_SH}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>5</integer>
  <key>StandardOutPath</key>
  <string>${LOG_DIR}/cloudflared.out.log</string>
  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/cloudflared.err.log</string>
</dict>
</plist>
EOF

# 2. Anti-Sleep KeepAwake LaunchAgent (keeps CPU & network alive 24/7 even when display turns off)
AWAKE_PLIST="${LAUNCH_DIR}/vn.vuihoccungcon.keepawake.plist"
cat > "$AWAKE_PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>vn.vuihoccungcon.keepawake</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/caffeinate</string>
    <string>-ims</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
EOF

UID_NUM="$(id -u)"
launchctl bootout "gui/${UID_NUM}" "$TUNNEL_PLIST" 2>/dev/null || true
launchctl bootout "gui/${UID_NUM}" "$AWAKE_PLIST" 2>/dev/null || true
launchctl bootstrap "gui/${UID_NUM}" "$AWAKE_PLIST"
launchctl bootstrap "gui/${UID_NUM}" "$TUNNEL_PLIST"

echo "✅ Đã cài đặt & khởi chạy dịch vụ chạy ngầm:"
echo "   • Cloudflare Tunnel: vn.vuihoccungcon.cloudflared"
echo "   • Chống ngủ macOS:   vn.vuihoccungcon.keepawake (caffeinate -ims: cho phép tắt màn hình nhưng giữ CPU & mạng 24/7)"
echo "   • Log Tunnel:        ${LOG_DIR}/cloudflared.err.log"
