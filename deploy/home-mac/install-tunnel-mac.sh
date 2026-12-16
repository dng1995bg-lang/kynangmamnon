#!/usr/bin/env bash
# Register Cloudflare Tunnel + Anti-Sleep LaunchAgents on macOS (Apple Silicon / Intel)
# Usage (secure — never exposes token in ps or shell history):
#   bash deploy/home-mac/install-tunnel-mac.sh             # prompts silently with read -rs
#   printf '%s' "$TOKEN" | bash deploy/home-mac/install-tunnel-mac.sh --stdin
set -euo pipefail

TOKEN=""
if [[ "${1:-}" == "--stdin" ]]; then
  IFS= read -r TOKEN || true
elif [[ -n "${TUNNEL_TOKEN:-}" ]]; then
  TOKEN="${TUNNEL_TOKEN}"
else
  read -r -s -p "🔐 Dán Cloudflare Tunnel Token (eyJ...) rồi nhấn Enter: " TOKEN
  echo ""
fi

TOKEN="$(printf '%s' "$TOKEN" | tr -d '\r\n ')"
if [[ -z "$TOKEN" || "$TOKEN" == *"[DÁN_"* ]]; then
  echo "❌ Vui lòng cung cấp Cloudflare Tunnel Token hợp lệ (bắt đầu bằng eyJ...)." >&2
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

TOKEN_FILE="${CONF_DIR}/tunnel.token"
umask 077
printf '%s' "$TOKEN" > "$TOKEN_FILE"
chmod 600 "$TOKEN_FILE"

RUNNER_SH="${CONF_DIR}/run-tunnel.sh"
TOKEN_FILE_Q="$(printf '%q' "$TOKEN_FILE")"
CF_BIN_Q="$(printf '%q' "$CF_BIN")"
cat > "$RUNNER_SH" <<EOF
#!/usr/bin/env bash
set -euo pipefail
export TUNNEL_TOKEN="\$(cat ${TOKEN_FILE_Q})"
exec ${CF_BIN_Q} tunnel --no-autoupdate run
EOF
chmod 700 "$RUNNER_SH"

TUNNEL_PLIST="${LAUNCH_DIR}/vn.vuihoccungcon.cloudflared.plist"
AWAKE_PLIST="${LAUNCH_DIR}/vn.vuihoccungcon.keepawake.plist"

# Serialize plists cleanly with Python plistlib (safe against &, <, >, spaces in paths)
python3 - "$TUNNEL_PLIST" "$AWAKE_PLIST" "$RUNNER_SH" "$LOG_DIR" <<'PY'
import plistlib, sys
tunnel_plist, awake_plist, runner_sh, log_dir = sys.argv[1:5]

with open(tunnel_plist, "wb") as f:
    plistlib.dump({
        "Label": "vn.vuihoccungcon.cloudflared",
        "ProgramArguments": [runner_sh],
        "RunAtLoad": True,
        "KeepAlive": True,
        "ThrottleInterval": 5,
        "StandardOutPath": f"{log_dir}/cloudflared.out.log",
        "StandardErrorPath": f"{log_dir}/cloudflared.err.log",
    }, f)

with open(awake_plist, "wb") as f:
    plistlib.dump({
        "Label": "vn.vuihoccungcon.keepawake",
        "ProgramArguments": ["/usr/bin/caffeinate", "-ims"],
        "RunAtLoad": True,
        "KeepAlive": True,
    }, f)
PY

UID_NUM="$(id -u)"
launchctl bootout "gui/${UID_NUM}" "$TUNNEL_PLIST" 2>/dev/null || true
launchctl bootout "gui/${UID_NUM}" "$AWAKE_PLIST" 2>/dev/null || true
launchctl bootstrap "gui/${UID_NUM}" "$AWAKE_PLIST"
launchctl bootstrap "gui/${UID_NUM}" "$TUNNEL_PLIST"

echo "✅ Đã cài đặt & khởi chạy dịch vụ chạy ngầm:"
echo "   • Cloudflare Tunnel: vn.vuihoccungcon.cloudflared"
echo "   • Chống ngủ macOS:   vn.vuihoccungcon.keepawake (caffeinate -ims)"
echo "   • Log Tunnel:        ${LOG_DIR}/cloudflared.err.log"
