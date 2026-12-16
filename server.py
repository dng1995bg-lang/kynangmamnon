#!/usr/bin/env python3
"""
Vuihoccungcon (vuihoccungcon.ap.vn) — Hardened HTTP & REST API Server.
Zero external dependencies — Python 3 stdlib ThreadingHTTPServer with:
- Strict JSON framing & size limits (413/400/415)
- Same-Origin validation on state-changing endpoints
- Per-IP auth rate limiting
- Socket read timeouts & bounded concurrency semaphore
"""

from __future__ import annotations

import collections
import gzip
import hmac
import http.cookies
import http.server
import ipaddress
import json
import mimetypes
import os
import re
import sys
import threading
import time
import urllib.parse
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from db import Database, MAX_SQLITE_INT, PAYMENT_PLANS, VALID_AGES
import classroom_store
import support_store
from vbee_tts import VbeeTTSService

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
SESSION_COOKIE = "vtbn_session"
MAX_BODY_BYTES = 128 * 1024
MAX_MEDIA_UPLOAD_BYTES = 1_600_000
SOCKET_TIMEOUT_SEC = 15.0
MAX_CONCURRENT_REQUESTS = 48
_GZIP_CACHE_LOCK = threading.Lock()
_GZIP_STATIC_CACHE: Dict[Tuple[str, int, int], bytes] = {}
_COMPRESSIBLE_EXTS = {".html", ".js", ".mjs", ".css", ".json", ".svg", ".webmanifest", ".txt", ".mobileconfig"}
_EXTRA_MIMES = {
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".mobileconfig": "application/x-apple-aspen-config",
    ".ico": "image/x-icon",
    ".zip": "application/zip",
}


def _accepts_gzip(header_val: str) -> bool:
    for part in (header_val or "").lower().split(","):
        segs = [s.strip() for s in part.split(";") if s.strip()]
        if not segs or segs[0] != "gzip":
            continue
        q = 1.0
        for p in segs[1:]:
            if p.startswith("q="):
                try:
                    q = float(p[2:])
                except ValueError:
                    q = 0.0
        return q > 0.0
    return False


def _sniff_image_mime(raw: bytes) -> Optional[str]:
    if len(raw) < 12:
        return None
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    return None

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")


def _reject_non_finite_json(val: str) -> None:
    raise ValueError(f"Non-finite JSON constant: {val}")


def _parse_int(val: Any, default: Optional[int] = None) -> Optional[int]:
    if val is None or isinstance(val, bool):
        return default
    if isinstance(val, int):
        return val
    if isinstance(val, str) and val.strip():
        try:
            return int(val.strip())
        except ValueError:
            return default
    return default


def _valid_id(raw: str) -> Optional[int]:
    try:
        n = int(raw)
        if 1 <= n <= MAX_SQLITE_INT:
            return n
    except ValueError:
        pass
    return None


class SlidingWindowRateLimiter:
    def __init__(self, max_hits: int = 25, window_sec: float = 60.0):
        self.max_hits = max_hits
        self.window_sec = window_sec
        self._lock = threading.Lock()
        self._buckets: Dict[str, collections.deque] = collections.defaultdict(collections.deque)

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_sec
        with self._lock:
            dq = self._buckets[key]
            while dq and dq[0] < cutoff:
                dq.popleft()
            if len(dq) >= self.max_hits:
                return False
            dq.append(now)
            return True


class AppHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address, RequestHandlerClass, db: Database):
        self.db = db
        self.tts = VbeeTTSService(data_dir=BASE_DIR / "data")
        self.auth_limiter = SlidingWindowRateLimiter(max_hits=30, window_sec=60.0)
        self.tts_limiter = SlidingWindowRateLimiter(max_hits=120, window_sec=60.0)
        self.tts_bg_limiter = SlidingWindowRateLimiter(max_hits=300, window_sec=60.0)
        self.req_semaphore = threading.BoundedSemaphore(MAX_CONCURRENT_REQUESTS)
        classroom_store.ensure_tables(self.db)
        super().__init__(server_address, RequestHandlerClass)


class RequestHandler(http.server.BaseHTTPRequestHandler):
    server_version = "Vuihoccungcon/11.3"

    def setup(self) -> None:
        self.request.settimeout(SOCKET_TIMEOUT_SEC)
        super().setup()

    def handle(self) -> None:
        acquired = self.server.req_semaphore.acquire(timeout=5.0)
        if not acquired:
            try:
                self.send_error(503, "Server busy")
            except Exception:
                pass
            return
        try:
            super().handle()
        finally:
            self.server.req_semaphore.release()

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("QUIET_LOGS") == "1":
            return
        sys.stdout.write(f"[VTBN] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()

    # ---------- Helpers ----------

    def _is_trusted_proxy_peer(self) -> bool:
        peer = self.client_address[0] if self.client_address else "local"
        if peer in ("127.0.0.1", "::1"):
            return True
        if os.environ.get("TRUST_PROXY") == "1":
            try:
                ip = ipaddress.ip_address(peer)
                return ip.is_private or ip.is_loopback
            except ValueError:
                return False
        return False

    def _is_https(self) -> bool:
        if os.environ.get("COOKIE_SECURE", "0") == "1":
            return True
        if not self._is_trusted_proxy_peer():
            return False
        cf_visitor = (self.headers.get("CF-Visitor") or "").lower()
        return (
            self.headers.get("X-Forwarded-Proto", "").lower() == "https"
            or '"scheme":"https"' in cf_visitor
        )

    def _client_ip(self) -> str:
        peer = self.client_address[0] if self.client_address else "local"
        if self._is_trusted_proxy_peer():
            cf_ip = (self.headers.get("CF-Connecting-IP") or "").strip()
            if cf_ip:
                return cf_ip[:64]
            xff = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            if xff:
                return xff[:64]
        return peer

    def _check_same_origin(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        trust_fwd = self._is_trusted_proxy_peer()
        allowed_hosts = set()
        host_hdr = (self.headers.get("Host") or "").strip().lower()
        if host_hdr:
            allowed_hosts.add(host_hdr)
        if trust_fwd:
            xfh = (self.headers.get("X-Forwarded-Host") or "").split(",")[0].strip().lower()
            if xfh:
                allowed_hosts.add(xfh)
        if not allowed_hosts:
            return True
        expected_scheme = "https" if self._is_https() else "http"
        try:
            parsed = urllib.parse.urlsplit(origin)
            if parsed.scheme.lower() not in ("http", "https"):
                return False
            if parsed.scheme.lower() != expected_scheme:
                return False
            return parsed.netloc.lower() in allowed_hosts
        except Exception:
            return False

    def _get_session_token(self) -> Optional[str]:
        raw_cookie = self.headers.get("Cookie", "")
        if not raw_cookie:
            return None
        jar = http.cookies.SimpleCookie()
        try:
            jar.load(raw_cookie)
        except Exception:
            return None
        morsel = jar.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def _current_user(self) -> Optional[Dict[str, Any]]:
        return self.server.db.get_user_by_session(self._get_session_token())

    def _require_role(self, user: Dict[str, Any], *roles: str, msg: str = "Bạn không có quyền truy cập mục này.") -> bool:
        if user.get("role") not in roles:
            self._send_json({"error": msg}, status=403)
            return False
        return True

    def _require_active(self, user: Dict[str, Any]) -> bool:
        """Hard paywall gate: blocks all learning/game/profile APIs once 3-day trial or paid plan expires."""
        state = user.get("access_state") or self.server.db.access_state(user)
        if state == "ok":
            return True
        chk_tok = self.server.db.create_checkout_token(user["id"])
        if state == "trial_expired":
            msg = "Đã hết thời gian dùng thử miễn phí! Vui lòng nâng cấp gói học để tiếp tục mở khóa toàn bộ 128 trò chơi."
        elif state == "pending":
            msg = "Tài khoản đang chờ kích hoạt hoặc thanh toán VietQR."
        else:
            msg = "Thời hạn học của tài khoản đã hết. Vui lòng gia hạn gói học để tiếp tục!"
        self._send_json(
            {
                "error": msg,
                "code": state,
                "checkout_token": chk_tok,
                "payments": self.server.db.get_payment_config(),
                "user": user,
            },
            status=403,
        )
        return False

    def _read_json(self, skip_origin: bool = False) -> Tuple[Optional[Dict[str, Any]], Optional[Tuple[int, str]]]:
        if not skip_origin and not self._check_same_origin():
            return None, (403, "Yêu cầu bị từ chối do khác nguồn (Origin mismatch).")

        if self.headers.get("Transfer-Encoding"):
            return None, (400, "Không hỗ trợ Transfer-Encoding cho API JSON.")

        ct = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ct != "application/json":
            return None, (415, "Yêu cầu Content-Type: application/json.")

        cl_headers = self.headers.get_all("Content-Length") or []
        if len(cl_headers) > 1 and len(set(cl_headers)) > 1:
            return None, (400, "Header Content-Length không hợp lệ.")

        try:
            length = int(cl_headers[0]) if cl_headers else 0
        except ValueError:
            return None, (400, "Content-Length không hợp lệ.")

        if length < 0:
            return None, (400, "Content-Length không hợp lệ.")
        if length > MAX_BODY_BYTES:
            return None, (413, "Dữ liệu gửi lên vượt quá giới hạn cho phép.")

        if length == 0:
            return {}, None

        try:
            raw = self.rfile.read(length)
        except Exception:
            return None, (408, "Hết thời gian đọc dữ liệu gửi lên.")

        if len(raw) != length:
            return None, (400, "Dữ liệu gửi lên bị cắt cụt (truncated body).")

        try:
            data = json.loads(raw.decode("utf-8"), parse_constant=_reject_non_finite_json)
            if not isinstance(data, dict):
                return None, (400, "Payload phải là JSON object.")
            return data, None
        except Exception:
            return None, (400, "Định dạng JSON không hợp lệ.")

    def _read_binary_image(self) -> Tuple[Optional[bytes], Optional[str], Optional[Tuple[int, str]]]:
        if not self._check_same_origin():
            return None, None, (403, "Yêu cầu bị từ chối do khác nguồn (Origin mismatch).")
        if self.headers.get("Transfer-Encoding"):
            return None, None, (400, "Không hỗ trợ Transfer-Encoding cho tải ảnh.")
        cl_headers = self.headers.get_all("Content-Length") or []
        if len(cl_headers) > 1 and len(set(cl_headers)) > 1:
            return None, None, (400, "Header Content-Length không hợp lệ.")
        try:
            length = int(cl_headers[0]) if cl_headers else 0
        except ValueError:
            return None, None, (400, "Content-Length không hợp lệ.")
        if length <= 0:
            return None, None, (400, "Ảnh tải lên bị rỗng.")
        if length > MAX_MEDIA_UPLOAD_BYTES:
            return None, None, (413, "Ảnh tải lên vượt quá 1.5 MB. Vui lòng chọn ảnh nhẹ hơn.")
        try:
            raw = self.rfile.read(length)
        except Exception:
            return None, None, (408, "Hết thời gian đọc dữ liệu ảnh.")
        if len(raw) != length:
            return None, None, (400, "Dữ liệu ảnh bị cắt cụt.")
        mime = _sniff_image_mime(raw)
        if not mime:
            return None, None, (415, "Chỉ chấp nhận ảnh thật định dạng PNG, JPG hoặc WebP (không hỗ trợ SVG).")
        return raw, mime, None

    def _resolve_payment_user(self, body: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
        user = self._current_user()
        if user:
            return user
        tok = self.headers.get("X-Checkout-Token") or (body.get("checkout_token") if isinstance(body, dict) else None)
        if isinstance(tok, str) and tok.strip():
            return self.server.db.get_user_by_checkout_token(tok.strip())
        return None

    def _is_hf_space(self) -> bool:
        return os.environ.get("HF_SPACE", "0") == "1"

    def _send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        embed_origins = '"https://vdo.ninja" "https://meet.ffmuc.net" "https://jitsi.riot.im"'
        if self._is_hf_space():
            self.send_header("Content-Security-Policy", "frame-ancestors 'self' https://huggingface.co https://*.hf.space")
            self.send_header(
                "Permissions-Policy",
                f'camera=(self "https://huggingface.co" {embed_origins}), microphone=(self {embed_origins}), display-capture=(self {embed_origins})',
            )
        else:
            self.send_header("X-Frame-Options", "SAMEORIGIN")
            self.send_header(
                "Permissions-Policy",
                f"camera=(self {embed_origins}), microphone=(self {embed_origins}), display-capture=(self {embed_origins})",
            )

    def _send_json(
        self,
        payload: Dict[str, Any],
        status: int = 200,
        set_cookie: Optional[str] = None,
        clear_cookie: bool = False,
    ) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_security_headers()
        is_https = self._is_https()
        samesite = "None" if (self._is_hf_space() and is_https) else "Lax"
        secure_attr = "; Secure" if is_https else ""
        if set_cookie:
            cookie_val = (
                f"{SESSION_COOKIE}={set_cookie}; Path=/; HttpOnly; SameSite={samesite}; "
                f"Max-Age={14 * 86400}{secure_attr}"
            )
            self.send_header("Set-Cookie", cookie_val)
        elif clear_cookie:
            self.send_header(
                "Set-Cookie",
                f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite={samesite}; Max-Age=0{secure_attr}",
            )
        self.end_headers()
        self.wfile.write(body)

    def _serve_static(self, rel_path: str, head_only: bool = False) -> None:
        clean = urllib.parse.unquote(rel_path).lstrip("/")
        if not clean:
            clean = "index.html"
        target = (STATIC_DIR / clean).resolve()
        try:
            target.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self.send_error(403, "Forbidden")
            return

        if not target.exists() or not target.is_file():
            if "." not in Path(clean).name:
                target = STATIC_DIR / "index.html"
            else:
                self.send_error(404, "Not Found")
                return

        ext = target.suffix.lower()
        if ext in _EXTRA_MIMES:
            content_type = _EXTRA_MIMES[ext]
        else:
            content_type, _ = mimetypes.guess_type(str(target))
            if not content_type:
                content_type = "application/octet-stream"
            if content_type.startswith("text/") or content_type in ("application/javascript", "image/svg+xml"):
                content_type += "; charset=utf-8"

        st = target.stat()
        raw_data = target.read_bytes()
        accept_enc = self.headers.get("Accept-Encoding") or ""
        use_gzip = ext in _COMPRESSIBLE_EXTS and len(raw_data) >= 512 and _accepts_gzip(accept_enc)
        if use_gzip:
            ck = (str(target), st.st_mtime_ns, st.st_size)
            with _GZIP_CACHE_LOCK:
                gz_data = _GZIP_STATIC_CACHE.get(ck)
            if gz_data is None:
                gz_data = gzip.compress(raw_data, compresslevel=6)
                with _GZIP_CACHE_LOCK:
                    if len(_GZIP_STATIC_CACHE) > 256:
                        _GZIP_STATIC_CACHE.clear()
                    _GZIP_STATIC_CACHE[ck] = gz_data
            data = gz_data
        else:
            data = raw_data

        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        if clean.startswith("downloads/") or ext == ".mobileconfig":
            safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", target.name)
            self.send_header("Content-Disposition", f'attachment; filename="{safe_name}"')
        # HTML/JS/CSS must never be served stale: ES sub-modules (./audio.js...) have no version query,
        # so a cached old audio.js silently broke the voice studio in some browsers / WebViews.
        if ext in (".html", ".js", ".mjs", ".css", ".json") or clean == "sw.js":
            self.send_header("Cache-Control", "no-store, max-age=0")
        else:
            self.send_header("Cache-Control", "public, max-age=86400")
        self._send_security_headers()
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    # ---------- HTTP Verbs ----------

    def do_HEAD(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        if path in ("/api/health", "/healthz"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self._send_security_headers()
            self.end_headers()
            return
        if path.startswith("/api/"):
            self.send_response(404)
            self.end_headers()
            return
        self._serve_static(path, head_only=True)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if path in ("/api/health", "/healthz"):
            self._send_json({"ok": True, "app": "Vuihoccungcon", "domain": "vuihoccungcon.ap.vn", "version": "13.0"})
            return

        if path == "/api/app/releases":
            viewer = self._current_user()
            self._send_json(self.server.db.list_app_releases(user_id=viewer["id"] if viewer else None))
            return

        if path == "/api/admin/releases/next":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền phát hành phiên bản."}, status=403)
                return
            self._send_json(self.server.db.suggest_next_release_version())
            return

        if path == "/api/reminders":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            qs = urllib.parse.parse_qs(parsed.query)
            local_date = (qs.get("date") or [None])[0]
            start_utc = (qs.get("start_utc") or [None])[0]
            end_utc = (qs.get("end_utc") or [None])[0]
            tz_raw = (qs.get("tz_offset") or ["-420"])[0]
            cid_raw = (qs.get("child_id") or [None])[0]
            cid = None
            if cid_raw is not None and str(cid_raw).strip() != "":
                cid = _valid_id(cid_raw)
                if cid is None:
                    self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                    return
            try:
                tz_off = int(tz_raw)
            except Exception:
                tz_off = -420
            res_rem, rem_err = self.server.db.get_study_reminders(
                user["id"],
                local_date=local_date,
                tz_offset_min=tz_off,
                child_id=cid,
                start_utc=start_utc,
                end_utc=end_utc,
            )
            if rem_err or res_rem is None:
                self._send_json({"error": rem_err or "Ngày tra cứu không hợp lệ."}, status=400)
                return
            self._send_json(res_rem)
            return

        if path == "/api/site-config":
            self._send_json(self.server.db.get_public_site_config())
            return

        if path == "/api/payments/config":
            self._send_json(self.server.db.get_payment_config())
            return

        if path == "/api/site-media":
            self._send_json({"media": self.server.db.list_site_media()})
            return

        if path.startswith("/media/"):
            slot = urllib.parse.unquote(path[len("/media/"):]).strip()
            parsed_slot = self.server.db.parse_media_slot(slot)
            if not parsed_slot:
                self._send_json({"error": "Không tìm thấy ảnh tùy chỉnh."}, status=404)
                return
            scope, _, _ = parsed_slot
            if scope == "scoped":
                viewer = self._current_user()
                if not self.server.db.can_access_media_slot(slot, viewer):
                    self._send_json({"error": "Không tìm thấy ảnh."}, status=404)
                    return
            item = self.server.db.get_site_media(slot)
            if not item:
                self._send_json({"error": "Không tìm thấy ảnh tùy chỉnh."}, status=404)
                return
            qs = urllib.parse.parse_qs(parsed.query)
            req_ver = (qs.get("v") or [""])[0]
            cur_ver = str(item["sha256"])[:10]
            if scope == "scoped":
                cache_hdr = "private, no-cache"
            else:
                cache_hdr = "public, max-age=31536000, immutable" if (req_ver and req_ver == cur_ver) else "no-cache"
            data_bytes = bytes(item["data"])
            self.send_response(200)
            self.send_header("Content-Type", item["mime"])
            self.send_header("Content-Length", str(len(data_bytes)))
            self.send_header("Cache-Control", cache_hdr)
            self._send_security_headers()
            self.end_headers()
            self.wfile.write(data_bytes)
            return

        if path == "/api/admin/site-config":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xem cấu hình."}, status=403)
                return
            self._send_json({"config": self.server.db.get_site_config(), "public_config": self.server.db.get_public_site_config()})
            return

        if path == "/api/admin/site-config/export":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xuất bản sao lưu."}, status=403)
                return
            self._send_json(self.server.db.export_site_config())
            return

        if path == "/api/admin/events":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền quản lý sự kiện."}, status=403)
                return
            self._send_json({"events": self.server.db.admin_list_events()})
            return

        if path == "/api/events":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            self._send_json(self.server.db.list_events_for_user(user["id"]))
            return

        if path == "/api/admin/users":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên (Cô Trang) mới có quyền truy cập mục này."}, status=403)
                return
            self._send_json(self.server.db.admin_list_users())
            return

        if path == "/api/admin/users/export.csv":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xuất dữ liệu khách hàng."}, status=403)
                return
            if not self.server.auth_limiter.allow(f"csv_export:{user['id']}"):
                self._send_json({"error": "Xuất CSV quá nhanh. Vui lòng đợi 1 phút."}, status=429)
                return
            csv_bytes = self.server.db.admin_export_users_csv()
            self.send_response(200)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="vuihoccungcon-khach-hang.csv"')
            self.send_header("Content-Length", str(len(csv_bytes)))
            self.send_header("Cache-Control", "no-store")
            self._send_security_headers()
            self.end_headers()
            self.wfile.write(csv_bytes)
            return

        m_admin_u_detail = re.fullmatch(r"/api/admin/users/(\d+)", path)
        if m_admin_u_detail:
            uid = _valid_id(m_admin_u_detail.group(1))
            if uid is None:
                self._send_json({"error": "Mã tài khoản không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xem chi tiết khách hàng."}, status=403)
                return
            detail = self.server.db.admin_get_user_detail(uid)
            if not detail:
                self._send_json({"error": "Không tìm thấy tài khoản."}, status=404)
                return
            self._send_json(detail)
            return

        if path == "/api/admin/payments":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xem đơn thanh toán."}, status=403)
                return
            self._send_json(self.server.db.admin_list_payments())
            return

        if path == "/api/tts/status":
            status = self.server.tts.get_status()
            status["can_configure"] = os.environ.get("ALLOW_TTS_CONFIG", "1") != "0"
            self._send_json(status)
            return

        if path == "/api/auth/me":
            user = self._current_user()
            if not user:
                self._send_json({"authenticated": False, "user": None, "children": []})
                return
            state = user.get("access_state") or self.server.db.access_state(user)
            if state != "ok":
                chk_tok = self.server.db.create_checkout_token(user["id"])
                self._send_json(
                    {
                        "authenticated": True,
                        "locked": True,
                        "access_state": state,
                        "user": user,
                        "children": [],
                        "checkout_token": chk_tok,
                        "payments": self.server.db.get_payment_config(),
                    }
                )
                return
            children = self.server.db.list_children(user["id"])
            self._send_json({"authenticated": True, "locked": False, "access_state": "ok", "user": user, "children": children})
            return

        if path == "/api/children":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            self._send_json({"children": self.server.db.list_children(user["id"])})
            return

        m_pts = re.fullmatch(r"/api/children/(\d+)/points", path)
        if m_pts:
            cid = _valid_id(m_pts.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            data = self.server.db.get_child_points(user["id"], cid, is_admin=(user.get("role") == "admin"))
            if not data:
                self._send_json({"error": "Không tìm thấy hồ sơ bé."}, status=404)
                return
            self._send_json(data)
            return

        m = re.fullmatch(r"/api/children/(\d+)/dashboard", path)
        if m:
            cid = _valid_id(m.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            data = self.server.db.get_child_dashboard(user["id"], cid)
            if not data:
                self._send_json({"error": "Không tìm thấy hồ sơ bé."}, status=404)
                return
            self._send_json(data)
            return

        if path == "/api/messages/mine":
            user = self._current_user()
            if not user:
                self._send_json({"messages": []})
                return
            self._send_json({"messages": support_store.list_my_messages(self.server.db, user["id"])})
            return

        if path in ("/api/admin/messages", "/api/admin/promos", "/api/admin/inbox-count"):
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới xem được mục này."}, status=403)
                return
            if path == "/api/admin/messages":
                self._send_json(support_store.admin_list_messages(self.server.db))
            elif path == "/api/admin/promos":
                self._send_json({"promos": support_store.admin_list_promos(self.server.db)})
            else:
                self._send_json({"unread_messages": support_store.count_unread_messages(self.server.db)})
            return

        # ---------- v13.0 Online Classroom & Scoped Teacher RBAC (GET) ----------
        if path == "/api/classroom/mine":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            self._send_json(classroom_store.student_list_my_classes(self.server.db, user))
            return

        m_cls_join = re.fullmatch(r"/api/classroom/(\d+)/join", path)
        if m_cls_join:
            cid = _valid_id(m_cls_join.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            if not self.server.auth_limiter.allow(f"cls_join:{user['id']}"):
                self._send_json({"error": "Bạn thao tác vào lớp quá nhanh. Vui lòng thử lại sau vài giây."}, status=429)
                return
            data, jerr, jst = classroom_store.student_join_class(self.server.db, user, cid)
            if jerr or not data:
                self._send_json({"error": jerr or "Không thể vào lớp học lúc này."}, status=jst)
                return
            self._send_json(data)
            return

        if path == "/api/teacher/classes":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên hoặc Quản trị viên mới xem được mục này."):
                return
            if not self._require_active(user):
                return
            self._send_json(classroom_store.teacher_list_classes(self.server.db, user))
            return

        m_tch_cls = re.fullmatch(r"/api/teacher/classes/(\d+)", path)
        if m_tch_cls:
            cid = _valid_id(m_tch_cls.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên hoặc Quản trị viên mới xem được lớp học này."):
                return
            if not self._require_active(user):
                return
            detail = classroom_store.teacher_get_class_detail(self.server.db, user, cid)
            if not detail:
                self._send_json({"error": "Không tìm thấy lớp học."}, status=404)
                return
            self._send_json(detail)
            return

        if path in ("/api/admin/teachers", "/api/admin/classes"):
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới xem được mục này."):
                return
            if path == "/api/admin/teachers":
                self._send_json({"teachers": classroom_store.admin_list_teachers(self.server.db)})
            else:
                self._send_json(classroom_store.admin_list_classes(self.server.db))
            return

        if path.startswith("/api/"):
            self._send_json({"error": "API endpoint không tồn tại."}, status=404)
            return

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        client_ip = self._client_ip()

        if path == "/api/auth/register":
            if not self.server.auth_limiter.allow(f"reg:{client_ip}"):
                self._send_json({"error": "Quá nhiều yêu cầu đăng ký. Vui lòng thử lại sau 1 phút."}, status=429)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            child_age = _parse_int(body.get("child_age"), default=4)
            if child_age not in VALID_AGES:
                self._send_json({"error": "Độ tuổi của bé phải từ 2 đến 6 tuổi."}, status=400)
                return
            user, rerr = self.server.db.register_user(
                email=body.get("email"),
                password=body.get("password"),
                full_name=body.get("full_name"),
                role="parent",
                first_child_name=body.get("child_name"),
                first_child_age=child_age,
                first_child_avatar=body.get("child_avatar", "capybara"),
                phone=body.get("phone", ""),
                auto_approve=False,
                allow_trial=True,
            )
            if rerr or not user:
                self._send_json({"error": rerr or "Không thể đăng ký."}, status=400)
                return
            checkout_token = self.server.db.create_checkout_token(user["id"])
            plan_req = str(body.get("plan") or "").strip().lower()
            created_order = None
            if plan_req in PAYMENT_PLANS:
                created_order, _ = self.server.db.create_payment_order(user["id"], plan_req)

            if user.get("access_state") == "ok":
                sess_tok = self.server.db.create_session(user["id"])
                children = self.server.db.list_children(user["id"])
                t_days = int(user.get("trial_days") or 3)
                self._send_json(
                    {
                        "trial_started": True,
                        "trial_days": t_days,
                        "pending_approval": False,
                        "message": f"🎉 Chào mừng gia đình! Bé được dùng thử MIỄN PHÍ {t_days} ngày trọn bộ 230 trò chơi Vuihoccungcon!",
                        "user": user,
                        "children": children,
                        "checkout_token": checkout_token,
                        "order": created_order,
                    },
                    status=201,
                    set_cookie=sess_tok,
                )
                return

            self._send_json(
                {
                    "trial_started": False,
                    "pending_approval": True,
                    "message": "Đăng ký thành công! Bạn có thể quét mã VietQR để thanh toán & kích hoạt ngay, hoặc chờ Cô Trang (Quản trị viên) duyệt tài khoản nhé!",
                    "user": user,
                    "checkout_token": checkout_token,
                    "order": created_order,
                },
                status=201,
            )
            return

        if path == "/api/auth/login":
            if not self.server.auth_limiter.allow(f"login:{client_ip}"):
                self._send_json({"error": "Thử đăng nhập quá nhiều lần. Vui lòng đợi 1 phút."}, status=429)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            user, token, auth_code, auth_msg = self.server.db.login_create_session(body.get("email"), body.get("password"))
            if not user or not token:
                status_code = 403 if auth_code in ("pending", "expired", "trial_expired", "suspended") else 401
                payload: Dict[str, Any] = {
                    "error": auth_msg or "Email hoặc mật khẩu chưa đúng.",
                    "code": auth_code or "invalid",
                }
                if auth_code in ("pending", "expired", "trial_expired"):
                    chk_user = self.server.db.authenticate_for_checkout(body.get("email"), body.get("password"))
                    if chk_user:
                        payload["checkout_token"] = self.server.db.create_checkout_token(chk_user["id"])
                        payload["user"] = chk_user
                        payload["payments"] = self.server.db.get_payment_config()
                self._send_json(payload, status=status_code)
                return
            children = self.server.db.list_children(user["id"])
            self._send_json({"user": user, "children": children}, status=200, set_cookie=token)
            return

        if path == "/api/auth/logout":
            if not self._check_same_origin():
                self._send_json({"error": "Origin không hợp lệ."}, status=403)
                return
            self.server.db.delete_session(self._get_session_token())
            self._send_json({"ok": True}, status=200, clear_cookie=True)
            return

        if path == "/api/children":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            age = _parse_int(body.get("age"), default=4)
            if age not in VALID_AGES:
                self._send_json({"error": "Độ tuổi của bé phải từ 2 đến 6 tuổi."}, status=400)
                return
            child, cerr = self.server.db.create_child(
                user_id=user["id"],
                name=body.get("name"),
                age=age,
                class_name=body.get("class_name", ""),
                avatar=body.get("avatar", "bear"),
            )
            if cerr or not child:
                self._send_json({"error": cerr or "Không thể tạo hồ sơ bé."}, status=400)
                return
            self._send_json({"child": child, "children": self.server.db.list_children(user["id"])}, status=201)
            return

        m_chk = re.fullmatch(r"/api/children/(\d+)/checkin", path)
        if m_chk:
            cid = _valid_id(m_chk.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            _, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            res, cerr = self.server.db.daily_checkin_child(user["id"], cid)
            if cerr or not res:
                self._send_json({"error": cerr or "Không thể điểm danh."}, status=400)
                return
            self._send_json(res, status=200)
            return

        m_sess = re.fullmatch(r"/api/children/(\d+)/sessions", path)
        if m_sess:
            cid = _valid_id(m_sess.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            score = _parse_int(body.get("score"))
            total = _parse_int(body.get("total"), default=5)
            first_try = _parse_int(body.get("first_try_correct"), default=score)
            duration_sec = _parse_int(body.get("duration_sec"), default=0)
            if score is None or total is None or first_try is None or duration_sec is None:
                self._send_json({"error": "Tham số điểm số không hợp lệ."}, status=400)
                return
            result, serr = self.server.db.record_game_session(
                user_id=user["id"],
                child_id=cid,
                topic_id=body.get("topic_id") if isinstance(body.get("topic_id"), str) else "",
                game_id=body.get("game_id") if isinstance(body.get("game_id"), str) else "",
                game_title=body.get("game_title") if isinstance(body.get("game_title"), str) else "Trò chơi toán vui",
                score=score,
                total=total,
                first_try_correct=first_try,
                duration_sec=duration_sec,
                issuer_name=(
                    body.get("issuer_name")
                    if isinstance(body.get("issuer_name"), str) and body.get("issuer_name").strip()
                    else f"Vuihoccungcon • {user['full_name']}"
                ),
                cert_theme=body.get("cert_theme") if isinstance(body.get("cert_theme"), str) else None,
                praise_note=body.get("praise_note") if isinstance(body.get("praise_note"), str) else None,
                play_id=body.get("play_id") if isinstance(body.get("play_id"), str) else None,
            )
            if serr or not result:
                self._send_json({"error": serr or "Không thể lưu kết quả."}, status=400)
                return
            self._send_json(result, status=201)
            return

        m_cert = re.fullmatch(r"/api/children/(\d+)/certificates", path)
        if m_cert:
            cid = _valid_id(m_cert.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            flowers = _parse_int(body.get("flowers"), default=3)
            if flowers is None:
                self._send_json({"error": "Số hoa không hợp lệ."}, status=400)
                return
            cert, cerr = self.server.db.create_custom_certificate(
                user_id=user["id"],
                child_id=cid,
                title=body.get("title"),
                reason=body.get("reason"),
                praise_note=body.get("praise_note"),
                issuer_name=body.get("issuer_name") or user["full_name"],
                theme=body.get("theme", "rose"),
                flowers=flowers,
            )
            if cerr or not cert:
                self._send_json({"error": cerr or "Không thể tạo phiếu bé ngoan."}, status=400)
                return
            self._send_json({"certificate": cert}, status=201)
            return

        if path == "/api/tts/config":
            if os.environ.get("ALLOW_TTS_CONFIG", "1") == "0":
                self._send_json({"error": "Chức năng cấu hình Vbee trên web đang tắt."}, status=403)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            if body.get("clear") is True:
                self.server.tts.clear_config()
                st = self.server.tts.get_status()
                st["can_configure"] = True
                self._send_json(st)
                return
            status, cerr = self.server.tts.discover_and_configure(
                app_id=str(body.get("app_id") or ""),
                token=str(body.get("token") or ""),
                custom_codes=body.get("voice_codes") if isinstance(body.get("voice_codes"), dict) else None,
            )
            if cerr or not status:
                self._send_json({"error": cerr or "Không thể lưu cấu hình Vbee."}, status=400)
                return
            status["can_configure"] = True
            self._send_json(status)
            return

        if path == "/api/tts":
            user = self._current_user()
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            is_preview = bool(body.get("preview"))
            text = (body.get("text") or "")[:1600] if isinstance(body.get("text"), str) else ""
            # Strict fixed preview allowlist so anonymous/inactive callers can preview the 6 voices
            # without exposing arbitrary TTS synthesis or burning paid quota.
            _PREVIEW_SAMPLES = {
                "Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá thế giới Vui Học Cùng Con thật vui nhé!",
                "Xin chào bé ngoan! Chú Bình Minh đến chơi cùng con đây, mình cùng giải câu đố thật vui nhé!",
                "Chào con nha! Cô Hoa Mai chơi cùng con nè, mình cùng chọn đáp án thật xinh nhé!",
                "Chào bé cưng! Cô Sao Mai sẽ đọc thật chậm và rõ để con chọn đúng ngay nhé!",
                "Bé yêu ơi, cô Hạt Sen thương con lắm! Con nhìn kỹ hai bức tranh rồi chọn đáp án đúng nha!",
                "Ngày xửa ngày xưa trong khu vườn Vui Học Cùng Con xanh mát, các bạn nhỏ đang chờ bé khám phá đấy!",
                "Xin chào bé yêu! Đây là giọng Cô Trang.",
                "Xin chào bé yêu! Đây là giọng Chú Bình Minh.",
                "Xin chào bé yêu! Đây là giọng Cô Hoa Mai.",
                "Xin chào bé yêu! Đây là giọng Cô Sao Mai.",
                "Xin chào bé yêu! Đây là giọng Cô Hạt Sen.",
                "Xin chào bé yêu! Đây là giọng Cô Mây Hồng.",
                "Quả táo tiếng Anh là [[en]]apple[[/en]]. Cầu vồng là [[en]]rainbow[[/en]]. [[en]]Hello! Thank you![[/en]]",
            }
            norm_text = " ".join(text.strip().split())
            is_allowed_preview = is_preview and norm_text in _PREVIEW_SAMPLES
            if not user:
                if not is_allowed_preview:
                    self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                    return
            elif not is_allowed_preview and not self._require_active(user):
                return
            is_prefetch = bool(body.get("prefetch"))
            cache_only = bool(body.get("cache_only"))
            is_bg = is_prefetch or cache_only
            limiter = self.server.tts_bg_limiter if is_bg else self.server.tts_limiter
            if not limiter.allow(f"tts:{'bg:' if is_bg else ''}{client_ip}"):
                if is_bg:
                    self.send_response(204)
                    self._send_security_headers()
                    self.end_headers()
                    return
                self._send_json({"error": "Quá nhiều yêu cầu giọng nói."}, status=429)
                return
            if is_prefetch and not cache_only and self.server.tts.is_busy():
                # Never let background prefetches queue ahead of active questions/answers!
                self.send_response(204)
                self._send_security_headers()
                self.end_headers()
                return
            profile = body.get("profile") if isinstance(body.get("profile"), str) else "ngoc_huyen"
            accent = body.get("accent") if isinstance(body.get("accent"), str) else "gb"
            mood = body.get("mood") if isinstance(body.get("mood"), str) else "normal"
            try:
                speed = float(body.get("speed", 0.95))
            except Exception:
                speed = 0.95
            audio_fmt = "wav" if str(body.get("format") or "").lower() == "wav" else "mp3"
            audio_bytes, content_type, terr = self.server.tts.synthesize(
                text=text,
                profile_id=profile,
                speed_rate=speed,
                en_accent=accent,
                mood=mood,
                cache_only=cache_only,
                audio_format=audio_fmt,
            )
            if cache_only and terr == "cache_miss":
                self.send_response(204)
                self._send_security_headers()
                self.end_headers()
                return
            if terr or not audio_bytes:
                self._send_json({"error": terr or "Không tạo được âm thanh AI."}, status=503)
                return
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(audio_bytes)))
            self.send_header("Cache-Control", "private, max-age=604800")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(audio_bytes)
            return

        if path == "/api/admin/users":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền tạo tài khoản khách hàng."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            created, temp_pw, cerr = self.server.db.admin_create_user(user["id"], body, ip=client_ip)
            if cerr or not created:
                self._send_json({"error": cerr or "Không thể tạo tài khoản."}, status=400)
                return
            self._send_json({"user": created, "temp_password": temp_pw, **self.server.db.admin_list_users()}, status=201)
            return

        m_admin_pw = re.fullmatch(r"/api/admin/users/(\d+)/reset-password", path)
        if m_admin_pw:
            uid = _valid_id(m_admin_pw.group(1))
            if uid is None:
                self._send_json({"error": "Mã tài khoản không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền đổi mật khẩu khách hàng."}, status=403)
                return
            if not self.server.auth_limiter.allow(f"adm_pw:{user['id']}"):
                self._send_json({"error": "Đổi mật khẩu quá nhiều lần. Vui lòng đợi 1 phút."}, status=429)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            new_pw = body.get("password") if isinstance(body.get("password"), str) else ""
            updated, final_pw, rerr = self.server.db.admin_reset_user_password(
                user["id"], uid, new_password=new_pw, ip=client_ip
            )
            if rerr or not updated:
                self._send_json({"error": rerr or "Không thể đổi mật khẩu."}, status=400)
                return
            self._send_json({"user": updated, "temp_password": final_pw, **self.server.db.admin_list_users()})
            return

        m_admin_add_child = re.fullmatch(r"/api/admin/users/(\d+)/children", path)
        if m_admin_add_child:
            uid = _valid_id(m_admin_add_child.group(1))
            if uid is None:
                self._send_json({"error": "Mã tài khoản không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền thêm hồ sơ bé cho khách."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            child, cerr = self.server.db.admin_manage_child(user["id"], uid, "create", payload=body, ip=client_ip)
            if cerr or not child:
                self._send_json({"error": cerr or "Không thể thêm hồ sơ bé."}, status=400)
                return
            self._send_json({"child": child, "detail": self.server.db.admin_get_user_detail(uid), **self.server.db.admin_list_users()}, status=201)
            return

        m_admin = re.fullmatch(r"/api/admin/users/(\d+)/access", path)
        if m_admin:
            uid = _valid_id(m_admin.group(1))
            if uid is None:
                self._send_json({"error": "Mã tài khoản không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền duyệt tài khoản."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            custom_days = _parse_int(body.get("custom_days")) if body.get("custom_days") is not None else None
            updated, aerr = self.server.db.admin_update_user_access(
                admin_id=user["id"],
                target_user_id=uid,
                action=str(body.get("action") or ""),
                plan=str(body.get("plan") or "") if body.get("plan") is not None else None,
                custom_days=custom_days,
                custom_date=str(body.get("custom_date") or "") if body.get("custom_date") is not None else None,
                note=body.get("note") if isinstance(body.get("note"), str) else None,
            )
            if aerr or not updated:
                self._send_json({"error": aerr or "Không thể cập nhật quyền truy cập."}, status=400)
                return
            self._send_json({"user": updated, **self.server.db.admin_list_users()})
            return

        if path == "/api/payments/orders":
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            puser = self._resolve_payment_user(body)
            if not puser:
                self._send_json({"error": "Vui lòng đăng nhập hoặc đăng ký tài khoản trước khi thanh toán."}, status=401)
                return
            plan_key = str(body.get("plan") or "monthly").strip().lower()
            promo = body.get("promo_code") if isinstance(body.get("promo_code"), str) else ""
            if promo and not self.server.auth_limiter.allow(f"promo:{client_ip}"):
                self._send_json({"error": "Thử mã quá nhiều lần. Vui lòng đợi 1 phút."}, status=429)
                return
            order, oerr = self.server.db.create_payment_order(puser["id"], plan_key, promo_code=promo)
            if oerr or not order:
                self._send_json({"error": oerr or "Không tạo được đơn thanh toán."}, status=400)
                return
            self._send_json({"order": order, "config": self.server.db.get_payment_config()}, status=201)
            return

        m_report = re.fullmatch(r"/api/payments/orders/([A-Za-z0-9]+)/report", path)
        if m_report:
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            puser = self._resolve_payment_user(body)
            if not puser:
                self._send_json({"error": "Vui lòng đăng nhập hoặc dùng phiên đăng ký để báo chuyển khoản."}, status=401)
                return
            order, instant_granted, rerr = self.server.db.report_payment_order(
                user_id=puser["id"],
                order_code=m_report.group(1),
                payer_note=body.get("note", ""),
            )
            if rerr or not order:
                self._send_json({"error": rerr or "Không thể báo chuyển khoản."}, status=400)
                return
            set_tok = None
            children = None
            if instant_granted:
                set_tok = self.server.db.create_session(puser["id"])
                children = self.server.db.list_children(puser["id"])
            self._send_json(
                {
                    "order": order,
                    "instant_granted": instant_granted,
                    "children": children,
                    "message": (
                        "🎉 Đã mở khóa tạm thời 24h để bé vào học NGAY! Cô Trang sẽ đối soát giao dịch BIDV và kích hoạt trọn gói cho bạn."
                        if instant_granted
                        else "📩 Đã ghi nhận thông báo chuyển khoản! Bạn hãy nhắn kèm mã đơn qua Zalo 0355346135 để Cô Trang duyệt siêu tốc nhé!"
                    ),
                },
                status=200,
                set_cookie=set_tok,
            )
            return

        if path == "/api/payments/webhook":
            secret = os.environ.get("PAYMENT_WEBHOOK_SECRET", "").strip()
            if not secret:
                self._send_json({"error": "Webhook secret chưa được cấu hình trên máy chủ."}, status=503)
                return
            auth_hdr = (self.headers.get("Authorization") or "").strip()
            provided = ""
            if auth_hdr.lower().startswith("apikey "):
                provided = auth_hdr[7:].strip()
            elif auth_hdr.lower().startswith("bearer "):
                provided = auth_hdr[7:].strip()
            else:
                provided = (self.headers.get("X-Webhook-Secret") or self.headers.get("secure-token") or "").strip()
            if not provided or not hmac.compare_digest(provided, secret):
                self._send_json({"error": "Unauthorized webhook signature."}, status=401)
                return
            body, err = self._read_json(skip_origin=True)
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            txns = []
            raw_data = body.get("data")
            if isinstance(raw_data, list):
                # Casso V1 payload: data is array of transactions
                for item in raw_data:
                    if isinstance(item, dict):
                        amt = _parse_int(item.get("amount"), default=0) or 0
                        txns.append({
                            "txn_id": f"casso:{item.get('id') or item.get('tid') or ''}",
                            "amount": amt,
                            "content": str(item.get("description") or item.get("content") or ""),
                            "transfer_type": "in" if amt > 0 else "out",
                        })
            elif isinstance(raw_data, dict):
                # Casso V2 payload: data is a single transaction object
                amt = _parse_int(raw_data.get("amount"), default=0) or 0
                txns.append({
                    "txn_id": f"casso2:{raw_data.get('id') or raw_data.get('reference') or ''}",
                    "amount": amt,
                    "content": str(raw_data.get("description") or raw_data.get("content") or ""),
                    "transfer_type": "in" if amt > 0 else "out",
                })
            else:
                # SePay payload: prefer unique provider id over bank referenceCode!
                sepay_id = body.get("id") or body.get("transactionId") or body.get("referenceCode") or ""
                txns.append({
                    "txn_id": f"sepay:{sepay_id}" if sepay_id else "",
                    "amount": _parse_int(body.get("transferAmount") or body.get("amount"), default=0) or 0,
                    "content": str(body.get("content") or body.get("description") or ""),
                    "transfer_type": str(body.get("transferType") or "in"),
                })
            results = []
            for tx in txns:
                ord_res, reason = self.server.db.process_payment_webhook(
                    txn_id=tx["txn_id"],
                    transfer_amount=tx["amount"],
                    content=tx["content"],
                    transfer_type=tx["transfer_type"],
                )
                results.append({"txn_id": tx["txn_id"], "status": reason, "order_code": ord_res["code"] if ord_res else None})
            self._send_json({"success": True, "results": results}, status=200)
            return

        m_pay_res = re.fullmatch(r"/api/admin/payments/(\d+)/resolve", path)
        if m_pay_res:
            oid = _valid_id(m_pay_res.group(1))
            if oid is None:
                self._send_json({"error": "Mã đơn không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xác nhận đơn thanh toán."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            updated, perr = self.server.db.admin_resolve_payment_order(
                admin_id=user["id"],
                order_id=oid,
                action=str(body.get("action") or ""),
                note=body.get("note") if isinstance(body.get("note"), str) else None,
            )
            if perr or not updated:
                self._send_json({"error": perr or "Không thể xử lý đơn thanh toán."}, status=400)
                return
            self._send_json({"order": updated, **self.server.db.admin_list_payments()})
            return

        if path == "/api/admin/settings":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền đổi cài đặt."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            pmode = str(body.get("payment_mode") or "").strip()
            if pmode not in ("strict", "instant24h"):
                self._send_json({"error": "Chế độ thanh toán không hợp lệ."}, status=400)
                return
            self.server.db.set_setting("payment_mode", pmode)
            self._send_json({"ok": True, "payment_mode": self.server.db.get_payment_mode()})
            return

        if path == "/api/events/read-all":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            _, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            self.server.db.mark_all_events_read(user["id"])
            self._send_json(self.server.db.list_events_for_user(user["id"]))
            return

        m_ev_read = re.fullmatch(r"/api/events/(\d+)/read", path)
        if m_ev_read:
            eid = _valid_id(m_ev_read.group(1))
            if eid is None:
                self._send_json({"error": "Mã sự kiện không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            _, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            if not self.server.db.mark_event_read(user["id"], eid):
                self._send_json({"error": "Không tìm thấy sự kiện."}, status=404)
                return
            self._send_json(self.server.db.list_events_for_user(user["id"]))
            return

        m_ev_rsvp = re.fullmatch(r"/api/events/(\d+)/rsvp", path)
        if m_ev_rsvp:
            eid = _valid_id(m_ev_rsvp.group(1))
            if eid is None:
                self._send_json({"error": "Mã sự kiện không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            ev_out, rerr = self.server.db.set_event_rsvp(user["id"], eid, str(body.get("status") or ""))
            if rerr or not ev_out:
                self._send_json({"error": rerr or "Không thể cập nhật tham gia."}, status=400)
                return
            self._send_json({"event": ev_out, **self.server.db.list_events_for_user(user["id"])})
            return

        m_admin_pts = re.fullmatch(r"/api/admin/children/(\d+)/points", path)
        if m_admin_pts:
            cid = _valid_id(m_admin_pts.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền cộng/trừ điểm thưởng."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            delta = _parse_int(body.get("delta"))
            if delta is None:
                self._send_json({"error": "Số điểm điều chỉnh không hợp lệ."}, status=400)
                return
            res, perr = self.server.db.admin_adjust_child_points(user["id"], cid, delta, body.get("reason", ""))
            if perr or not res:
                self._send_json({"error": perr or "Không thể cộng/trừ điểm."}, status=400)
                return
            self._send_json({"result": res, **self.server.db.admin_list_users()})
            return

        if path == "/api/admin/site-config/import":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền nhập cấu hình."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.import_site_config(body)
            if serr or not saved:
                self._send_json({"error": serr or "Không nhập được bản sao lưu."}, status=400)
                return
            self._send_json({"config": saved, "public_config": self.server.db.get_public_site_config(), "backup_saved": True})
            return

        if path == "/api/admin/site-config/rollback":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền khôi phục cấu hình."}, status=403)
                return
            _, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.rollback_site_config()
            if serr or not saved:
                self._send_json({"error": serr or "Không khôi phục được cấu hình."}, status=400)
                return
            self._send_json({"config": saved, "public_config": self.server.db.get_public_site_config()})
            return

        if path == "/api/admin/site-config/reset":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền khôi phục mặc định."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.reset_site_config_section(str(body.get("section") or ""))
            if serr or not saved:
                self._send_json({"error": serr or "Không đặt lại được mặc định."}, status=400)
                return
            self._send_json({"config": saved, "public_config": self.server.db.get_public_site_config()})
            return

        # ---------- Customer messages (public) -> Admin inbox ----------
        if path == "/api/messages":
            if not self.server.auth_limiter.allow(f"msg:{client_ip}"):
                self._send_json({"error": "Gửi quá nhanh. Vui lòng thử lại sau 1 phút."}, status=429)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            if str(body.get("website") or "").strip():  # honeypot field for bots
                self._send_json({"ok": True}, status=201)
                return
            msg, merr = support_store.create_message(self.server.db, self._current_user(), body, client_ip)
            if merr or not msg:
                self._send_json({"error": merr or "Không gửi được tin nhắn."}, status=400)
                return
            self._send_json({"ok": True, "message": msg}, status=201)
            return

        # ---------- Promo codes (user side) ----------
        if path in ("/api/promos/validate", "/api/promos/redeem"):
            if not self.server.auth_limiter.allow(f"promo:{client_ip}"):
                self._send_json({"error": "Thử mã quá nhiều lần. Vui lòng đợi 1 phút."}, status=429)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            puser = self._resolve_payment_user(body)
            code = body.get("code") if isinstance(body.get("code"), str) else ""
            if path == "/api/promos/validate":
                plans_cfg = self.server.db.get_site_config().get("plans", {})
                info, verr = support_store.validate_promo(self.server.db, code, puser["id"] if puser else None, plans_cfg)
                if verr or not info:
                    self._send_json({"error": verr or "Mã không hợp lệ."}, status=400)
                    return
                self._send_json({"promo": info})
                return
            if not puser:
                self._send_json({"error": "Vui lòng đăng nhập hoặc đăng ký trước khi nhập mã."}, status=401)
                return
            res, rerr = support_store.redeem_free_access(self.server.db, code, puser["id"])
            if rerr or not res:
                self._send_json({"error": rerr or "Không áp dụng được mã."}, status=400)
                return
            set_tok = None
            if not self._current_user():
                set_tok = self.server.db.create_session(puser["id"])
            self._send_json(
                {"ok": True, "result": res, "children": self.server.db.list_children(puser["id"])},
                status=200,
                set_cookie=set_tok,
            )
            return

        # ---------- Admin: messages & promos ----------
        m_adm_msg = re.fullmatch(r"/api/admin/messages/(\d+)", path)
        if m_adm_msg or path == "/api/admin/promos" or re.fullmatch(r"/api/admin/promos/(\d+)/toggle", path):
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền này."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            if m_adm_msg:
                mid = _valid_id(m_adm_msg.group(1))
                if mid is None:
                    self._send_json({"error": "Mã tin nhắn không hợp lệ."}, status=400)
                    return
                ok, uerr = support_store.admin_update_message(
                    self.server.db, mid, str(body.get("action") or ""), body.get("reply", "")
                )
                if not ok:
                    self._send_json({"error": uerr or "Không cập nhật được."}, status=400)
                    return
                self._send_json(support_store.admin_list_messages(self.server.db))
                return
            if path == "/api/admin/promos":
                promo, perr = support_store.admin_create_promo(self.server.db, user["id"], body)
                if perr or not promo:
                    self._send_json({"error": perr or "Không tạo được mã."}, status=400)
                    return
                self._send_json({"promo": promo, "promos": support_store.admin_list_promos(self.server.db)}, status=201)
                return
            pid = _valid_id(re.fullmatch(r"/api/admin/promos/(\d+)/toggle", path).group(1))
            if pid is None or not support_store.admin_toggle_promo(self.server.db, pid, bool(body.get("active"))):
                self._send_json({"error": "Không tìm thấy mã."}, status=404)
                return
            self._send_json({"promos": support_store.admin_list_promos(self.server.db)})
            return

        if path == "/api/app/releases/read":
            if not self._check_same_origin():
                self._send_json({"error": "Origin không hợp lệ."}, status=403)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            ver = str((body or {}).get("version") or "").strip() or None
            self.server.db.mark_release_read(user["id"], ver)
            self._send_json(self.server.db.list_events_for_user(user["id"]))
            return

        if path == "/api/admin/releases":
            if not self._check_same_origin():
                self._send_json({"error": "Origin không hợp lệ."}, status=403)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền phát hành phiên bản mới."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            created, rerr, st_code = self.server.db.admin_publish_release(user["id"], body)
            if rerr or not created:
                self._send_json({"error": rerr or "Không phát hành được phiên bản mới."}, status=st_code)
                return
            self._send_json({"release": created, **self.server.db.list_app_releases(user_id=user["id"])}, status=201)
            return

        if path == "/api/admin/events":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền tạo sự kiện."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.admin_save_event(user["id"], None, body)
            if serr or not saved:
                self._send_json({"error": serr or "Không tạo được sự kiện."}, status=400)
                return
            self._send_json({"event": saved, "events": self.server.db.admin_list_events()}, status=201)
            return

        # ---------- v13.0 Online Classroom & Scoped Teacher RBAC (POST) ----------
        if path == "/api/admin/teachers":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được tạo tài khoản giáo viên."):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            t_user, temp_pw, terr = classroom_store.admin_create_teacher(self.server.db, user["id"], body, ip=client_ip)
            if terr or not t_user:
                self._send_json({"error": terr or "Không tạo được tài khoản giáo viên."}, status=400)
                return
            self._send_json(
                {
                    "teacher": t_user,
                    "temp_password": temp_pw,
                    "teachers": classroom_store.admin_list_teachers(self.server.db),
                },
                status=201,
            )
            return

        if path == "/api/admin/classes":
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được tạo lớp học mới."):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            cls, cerr = classroom_store.admin_create_class(self.server.db, user["id"], body)
            if cerr or not cls:
                self._send_json({"error": cerr or "Không tạo được lớp học."}, status=400)
                return
            self._send_json({"classroom": cls, **classroom_store.admin_list_classes(self.server.db)}, status=201)
            return

        m_adm_enr = re.fullmatch(r"/api/admin/classes/(\d+)/students", path)
        if m_adm_enr:
            cid = _valid_id(m_adm_enr.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được xếp học sinh vào lớp."):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            enr, eerr = classroom_store.admin_enroll_student(self.server.db, cid, body)
            if eerr or not enr:
                self._send_json({"error": eerr or "Không xếp được học viên vào lớp."}, status=400)
                return
            self._send_json({"enrollment": enr, **classroom_store.admin_list_classes(self.server.db)}, status=201)
            return

        m_tch_live = re.fullmatch(r"/api/teacher/classes/(\d+)/live", path)
        if m_tch_live:
            cid = _valid_id(m_tch_live.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên hoặc Quản trị viên mới được mở/đóng lớp học."):
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            detail, lerr, lst = classroom_store.teacher_set_live(self.server.db, user, cid, body.get("action") or "")
            if lerr or not detail:
                self._send_json({"error": lerr or "Không thể thay đổi trạng thái phòng học."}, status=lst)
                return
            self._send_json(detail)
            return

        m_tch_hb = re.fullmatch(r"/api/teacher/classes/(\d+)/heartbeat", path)
        if m_tch_hb:
            cid = _valid_id(m_tch_hb.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            if not self._check_same_origin():
                self._send_json({"error": "Origin không hợp lệ."}, status=403)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "teacher", "admin"):
                return
            if not self._require_active(user):
                return
            ok, hst = classroom_store.teacher_heartbeat(self.server.db, user, cid)
            if hst == 404:
                self._send_json({"error": "Không tìm thấy lớp học."}, status=404)
                return
            self._send_json({"ok": ok})
            return

        m_tch_att = re.fullmatch(r"/api/teacher/classes/(\d+)/attendance", path)
        if m_tch_att:
            cid = _valid_id(m_tch_att.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên phụ trách lớp mới được điểm danh."):
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            res, aerr, ast = classroom_store.teacher_mark_attendance(self.server.db, user, cid, body)
            if aerr or not res:
                self._send_json({"error": aerr or "Không lưu được điểm danh."}, status=ast)
                return
            self._send_json(res)
            return

        m_tch_note = re.fullmatch(r"/api/teacher/classes/(\d+)/notes", path)
        if m_tch_note:
            cid = _valid_id(m_tch_note.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            user = self._current_user()
            if not user:
                self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên phụ trách lớp mới gửi được nhận xét."):
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            res, nerr, nst = classroom_store.teacher_add_note(self.server.db, user, cid, body)
            if nerr or not res:
                self._send_json({"error": nerr or "Không lưu được nhận xét."}, status=nst)
                return
            self._send_json({"note": res}, status=201)
            return

        self._send_json({"error": "API endpoint không tồn tại."}, status=404)

    def do_PATCH(self) -> None:
        self.do_PUT()

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        client_ip = self._client_ip()

        user = self._current_user()
        if not user:
            self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
            return

        if path == "/api/reminders":
            if not self._check_same_origin():
                self._send_json({"error": "Origin không hợp lệ."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.save_study_reminders(user["id"], body)
            if serr or not saved:
                self._send_json({"error": serr or "Không lưu được lịch nhắc học."}, status=400)
                return
            self._send_json({"ok": True, "prefs": saved})
            return

        # ---------- v13.0 Online Classroom & Scoped Teacher RBAC (PUT) ----------
        m_adm_tch_upd = re.fullmatch(r"/api/admin/teachers/(\d+)", path)
        if m_adm_tch_upd:
            tid = _valid_id(m_adm_tch_upd.group(1))
            if tid is None:
                self._send_json({"error": "Mã giáo viên không hợp lệ."}, status=400)
                return
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được sửa tài khoản giáo viên."):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            res, uerr = classroom_store.admin_update_teacher(self.server.db, user["id"], tid, body, ip=client_ip)
            if uerr or not res:
                self._send_json({"error": uerr or "Không cập nhật được giáo viên."}, status=400)
                return
            self._send_json({"ok": True, "teachers": classroom_store.admin_list_teachers(self.server.db)})
            return

        m_adm_cls_upd = re.fullmatch(r"/api/admin/classes/(\d+)", path)
        if m_adm_cls_upd:
            cid = _valid_id(m_adm_cls_upd.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được chỉnh sửa lớp học."):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            res, cerr = classroom_store.admin_update_class(self.server.db, cid, body)
            if cerr or not res:
                self._send_json({"error": cerr or "Không cập nhật được lớp học."}, status=400)
                return
            self._send_json({"classroom": res, **classroom_store.admin_list_classes(self.server.db)})
            return

        m_tch_room = re.fullmatch(r"/api/teacher/classes/(\d+)/room", path)
        if m_tch_room:
            cid = _valid_id(m_tch_room.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên phụ trách mới cấu hình được phòng học."):
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            detail, rerr, rst = classroom_store.teacher_update_room(self.server.db, user, cid, body)
            if rerr or not detail:
                self._send_json({"error": rerr or "Không lưu được cấu hình phòng học."}, status=rst)
                return
            self._send_json(detail)
            return

        m_stu_slots = re.fullmatch(r"/api/teacher/classes/(\d+)/students/(\d+)/slots", path)
        if m_stu_slots:
            cid = _valid_id(m_stu_slots.group(1))
            suid = _valid_id(m_stu_slots.group(2))
            if cid is None or suid is None:
                self._send_json({"error": "Mã lớp hoặc mã học viên không hợp lệ."}, status=400)
                return
            if not self._require_role(user, "teacher", "admin", msg="Chỉ Giáo viên phụ trách hoặc Quản trị viên mới xếp được lịch riêng."):
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            res, serr, sst = classroom_store.set_student_schedule_override(self.server.db, user, cid, suid, body)
            if serr or not res:
                self._send_json({"error": serr or "Không cập nhật được lịch học riêng."}, status=sst)
                return
            self._send_json(res)
            return

        m_admin_user_upd = re.fullmatch(r"/api/admin/users/(\d+)", path)
        if m_admin_user_upd:
            uid = _valid_id(m_admin_user_upd.group(1))
            if uid is None:
                self._send_json({"error": "Mã tài khoản không hợp lệ."}, status=400)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền sửa hồ sơ khách hàng."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            updated, uerr = self.server.db.admin_update_user_profile(user["id"], uid, body, ip=client_ip)
            if uerr or not updated:
                self._send_json({"error": uerr or "Không cập nhật được thông tin khách hàng."}, status=400)
                return
            self._send_json({"user": updated, "detail": self.server.db.admin_get_user_detail(uid), **self.server.db.admin_list_users()})
            return

        m_admin_child_upd = re.fullmatch(r"/api/admin/users/(\d+)/children/(\d+)", path)
        if m_admin_child_upd:
            uid = _valid_id(m_admin_child_upd.group(1))
            cid = _valid_id(m_admin_child_upd.group(2))
            if uid is None or cid is None:
                self._send_json({"error": "Mã tài khoản hoặc mã bé không hợp lệ."}, status=400)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền sửa hồ sơ bé."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            updated, uerr = self.server.db.admin_manage_child(user["id"], uid, "update", child_id=cid, payload=body, ip=client_ip)
            if uerr or not updated:
                self._send_json({"error": uerr or "Không sửa được hồ sơ bé."}, status=400)
                return
            self._send_json({"child": updated, "detail": self.server.db.admin_get_user_detail(uid), **self.server.db.admin_list_users()})
            return

        if path == "/api/admin/site-config":
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền sửa cấu hình trang web."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.save_site_config(body)
            if serr or not saved:
                self._send_json({"error": serr or "Không lưu được cấu hình."}, status=400)
                return
            self._send_json({"config": saved, "public_config": self.server.db.get_public_site_config()})
            return

        m_admin_ev = re.fullmatch(r"/api/admin/events/(\d+)", path)
        if m_admin_ev:
            eid = _valid_id(m_admin_ev.group(1))
            if eid is None:
                self._send_json({"error": "Mã sự kiện không hợp lệ."}, status=400)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền sửa sự kiện."}, status=403)
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            saved, serr = self.server.db.admin_save_event(user["id"], eid, body)
            if serr or not saved:
                self._send_json({"error": serr or "Không cập nhật được sự kiện."}, status=400)
                return
            self._send_json({"event": saved, "events": self.server.db.admin_list_events()})
            return

        m_child = re.fullmatch(r"/api/children/(\d+)", path)
        if m_child:
            cid = _valid_id(m_child.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            age_val = None
            if "age" in body and body["age"] is not None:
                age_val = _parse_int(body["age"])
                if age_val not in VALID_AGES:
                    self._send_json({"error": "Độ tuổi bé phải từ 2 đến 6 tuổi."}, status=400)
                    return
            child, uerr = self.server.db.update_child(
                user_id=user["id"],
                child_id=cid,
                name=body.get("name") if "name" in body else None,
                age=age_val,
                class_name=body.get("class_name") if "class_name" in body else None,
                avatar=body.get("avatar") if "avatar" in body else None,
            )
            if uerr or not child:
                self._send_json({"error": uerr or "Không thể cập nhật hồ sơ bé."}, status=400)
                return
            self._send_json({"child": child, "children": self.server.db.list_children(user["id"])})
            return

        m_cert = re.fullmatch(r"/api/certificates/(\d+)", path)
        if m_cert:
            cert_id = _valid_id(m_cert.group(1))
            if cert_id is None:
                self._send_json({"error": "Mã phiếu không hợp lệ."}, status=400)
                return
            if not self._require_active(user):
                return
            body, err = self._read_json()
            if err:
                self._send_json({"error": err[1]}, status=err[0])
                return
            cert, uerr = self.server.db.update_certificate_note(
                user_id=user["id"],
                cert_id=cert_id,
                praise_note=body.get("praise_note") if "praise_note" in body else None,
                issuer_name=body.get("issuer_name") if "issuer_name" in body else None,
                theme=body.get("theme") if "theme" in body else None,
            )
            if uerr or not cert:
                self._send_json({"error": uerr or "Không thể cập nhật lời khen."}, status=400)
                return
            self._send_json({"certificate": cert})
            return

        if path.startswith("/api/me/media/"):
            if not self._require_active(user):
                return
            slot = urllib.parse.unquote(path[len("/api/me/media/"):]).strip()
            parsed_slot = self.server.db.parse_media_slot(slot)
            if not parsed_slot or parsed_slot[0] != "scoped":
                self._send_json({"error": "Vị trí ảnh cá nhân không hợp lệ."}, status=400)
                return
            _, kind, _ = parsed_slot
            pts_cfg = self.server.db.get_site_config().get("points", {})
            if user.get("role") != "admin":
                if kind == "user_bg" and not pts_cfg.get("allow_parent_custom_bg", True):
                    self._send_json({"error": "Quản trị viên đang khóa quyền tự đổi ảnh nền riêng."}, status=403)
                    return
                if kind in ("user_avatar", "child_avatar") and not pts_cfg.get("allow_parent_avatar_upload", True):
                    self._send_json({"error": "Quản trị viên đang khóa quyền tự tải ảnh đại diện."}, status=403)
                    return
            if not self.server.db.can_access_media_slot(slot, user):
                self._send_json({"error": "Bạn không có quyền chỉnh sửa ảnh này."}, status=403)
                return
            raw_bytes, mime, merr = self._read_binary_image()
            if merr or not raw_bytes or not mime:
                self._send_json({"error": merr[1] if merr else "Ảnh không hợp lệ."}, status=merr[0] if merr else 400)
                return
            saved, serr = self.server.db.put_site_media(slot, mime, raw_bytes, user["id"])
            if serr or not saved:
                self._send_json({"error": serr or "Không lưu được ảnh."}, status=400)
                return
            fresh_user = self._current_user()
            self._send_json(
                {"saved": saved, "user": fresh_user, "children": self.server.db.list_children(user["id"])},
                status=200,
            )
            return

        if path.startswith("/api/admin/media/"):
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền tải ảnh lên."}, status=403)
                return
            slot = urllib.parse.unquote(path[len("/api/admin/media/"):]).strip()
            if not self.server.db.is_valid_media_slot(slot):
                self._send_json({"error": "Vị trí ảnh không hợp lệ."}, status=400)
                return
            raw_bytes, mime, merr = self._read_binary_image()
            if merr or not raw_bytes or not mime:
                self._send_json({"error": merr[1] if merr else "Ảnh không hợp lệ."}, status=merr[0] if merr else 400)
                return
            saved, serr = self.server.db.put_site_media(slot, mime, raw_bytes, user["id"])
            if serr or not saved:
                self._send_json({"error": serr or "Không lưu được ảnh."}, status=400)
                return
            self._send_json({"saved": saved, "media": self.server.db.list_site_media()}, status=200)
            return

        self._send_json({"error": "API endpoint không tồn tại."}, status=404)

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if not self._check_same_origin():
            self._send_json({"error": "Origin không hợp lệ."}, status=403)
            return

        user = self._current_user()
        if not user:
            self._send_json({"error": "Vui lòng đăng nhập."}, status=401)
            return

        m_del_msg = re.fullmatch(r"/api/admin/messages/(\d+)", path)
        m_del_promo = re.fullmatch(r"/api/admin/promos/(\d+)", path)
        if m_del_msg or m_del_promo:
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xóa."}, status=403)
                return
            rid = _valid_id((m_del_msg or m_del_promo).group(1))
            if rid is None:
                self._send_json({"error": "Mã không hợp lệ."}, status=400)
                return
            if m_del_msg:
                if not support_store.admin_delete_message(self.server.db, rid):
                    self._send_json({"error": "Không tìm thấy tin nhắn."}, status=404)
                    return
                self._send_json(support_store.admin_list_messages(self.server.db))
                return
            if not support_store.admin_delete_promo(self.server.db, rid):
                self._send_json({"error": "Không tìm thấy mã."}, status=404)
                return
            self._send_json({"promos": support_store.admin_list_promos(self.server.db)})
            return

        # ---------- v13.0 Online Classroom (DELETE — Admin Only) ----------
        m_del_cls = re.fullmatch(r"/api/admin/classes/(\d+)", path)
        if m_del_cls:
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được xóa/lưu trữ lớp học."):
                return
            cid = _valid_id(m_del_cls.group(1))
            if cid is None:
                self._send_json({"error": "Mã lớp học không hợp lệ."}, status=400)
                return
            ok, derr = classroom_store.admin_archive_class(self.server.db, cid)
            if not ok:
                self._send_json({"error": derr or "Không tìm thấy lớp học."}, status=404)
                return
            self._send_json({"ok": True, **classroom_store.admin_list_classes(self.server.db)})
            return

        m_del_enr = re.fullmatch(r"/api/admin/classes/(\d+)/students/(\d+)", path)
        if m_del_enr:
            if not self._require_role(user, "admin", msg="Chỉ Quản trị viên chính mới được gỡ học viên khỏi lớp."):
                return
            cid = _valid_id(m_del_enr.group(1))
            suid = _valid_id(m_del_enr.group(2))
            if cid is None or suid is None:
                self._send_json({"error": "Mã lớp hoặc học viên không hợp lệ."}, status=400)
                return
            if not classroom_store.admin_remove_student(self.server.db, cid, suid):
                self._send_json({"error": "Không tìm thấy học viên trong lớp."}, status=404)
                return
            self._send_json({"ok": True, **classroom_store.admin_list_classes(self.server.db)})
            return

        m_child = re.fullmatch(r"/api/children/(\d+)", path)
        if m_child:
            cid = _valid_id(m_child.group(1))
            if cid is None:
                self._send_json({"error": "Mã hồ sơ bé không hợp lệ."}, status=400)
                return
            if not self._require_active(user):
                return
            ok, derr = self.server.db.delete_child(user["id"], cid)
            if not ok:
                self._send_json({"error": derr or "Không thể xóa hồ sơ bé."}, status=400)
                return
            self._send_json({"ok": True, "children": self.server.db.list_children(user["id"])})
            return

        if path.startswith("/api/me/media/"):
            if not self._require_active(user):
                return
            slot = urllib.parse.unquote(path[len("/api/me/media/"):]).strip()
            parsed_slot = self.server.db.parse_media_slot(slot)
            if not parsed_slot or parsed_slot[0] != "scoped":
                self._send_json({"error": "Vị trí ảnh cá nhân không hợp lệ."}, status=400)
                return
            if not self.server.db.can_access_media_slot(slot, user):
                self._send_json({"error": "Bạn không có quyền xóa ảnh này."}, status=403)
                return
            self.server.db.delete_site_media(slot)
            fresh_user = self._current_user()
            self._send_json({"ok": True, "user": fresh_user, "children": self.server.db.list_children(user["id"])})
            return

        m_admin_ev_del = re.fullmatch(r"/api/admin/events/(\d+)", path)
        if m_admin_ev_del:
            eid = _valid_id(m_admin_ev_del.group(1))
            if eid is None:
                self._send_json({"error": "Mã sự kiện không hợp lệ."}, status=400)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xóa sự kiện."}, status=403)
                return
            if not self.server.db.admin_delete_event(eid):
                self._send_json({"error": "Không tìm thấy sự kiện."}, status=404)
                return
            self._send_json({"ok": True, "events": self.server.db.admin_list_events()})
            return

        m_admin_child_del = re.fullmatch(r"/api/admin/users/(\d+)/children/(\d+)", path)
        if m_admin_child_del:
            uid = _valid_id(m_admin_child_del.group(1))
            cid = _valid_id(m_admin_child_del.group(2))
            if uid is None or cid is None:
                self._send_json({"error": "Mã tài khoản hoặc mã bé không hợp lệ."}, status=400)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xóa hồ sơ bé."}, status=403)
                return
            res, derr = self.server.db.admin_manage_child(user["id"], uid, "delete", child_id=cid, ip=self._client_ip())
            if derr or not res:
                self._send_json({"error": derr or "Không xóa được hồ sơ bé."}, status=400)
                return
            self._send_json({"ok": True, "detail": self.server.db.admin_get_user_detail(uid), **self.server.db.admin_list_users()})
            return

        m_admin_del = re.fullmatch(r"/api/admin/users/(\d+)", path)
        if m_admin_del:
            uid = _valid_id(m_admin_del.group(1))
            if uid is None:
                self._send_json({"error": "Mã tài khoản không hợp lệ."}, status=400)
                return
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xóa tài khoản."}, status=403)
                return
            ok, derr = self.server.db.admin_delete_user(user["id"], uid)
            if not ok:
                self._send_json({"error": derr or "Không thể xóa tài khoản."}, status=400)
                return
            self._send_json({"ok": True, **self.server.db.admin_list_users()})
            return

        if path.startswith("/api/admin/media/"):
            if user.get("role") != "admin":
                self._send_json({"error": "Chỉ Quản trị viên mới có quyền xóa ảnh."}, status=403)
                return
            slot = urllib.parse.unquote(path[len("/api/admin/media/"):]).strip()
            if not self.server.db.delete_site_media(slot):
                self._send_json({"error": "Vị trí ảnh không hợp lệ."}, status=400)
                return
            self._send_json({"ok": True, "media": self.server.db.list_site_media()})
            return

        self._send_json({"error": "API endpoint không tồn tại."}, status=404)


def run_server(host: str = "0.0.0.0", port: int = 8088, db_path: Optional[Path] = None) -> None:
    db = Database(db_path=db_path)
    server = AppHTTPServer((host, port), RequestHandler, db=db)
    print(f"🌸 Vuihoccungcon đang chạy trên cổng {port} (bind {host}):")
    print(f"   • Trên máy này: http://127.0.0.1:{port}")
    print("   Nhấn Ctrl+C để dừng máy chủ.")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nĐã dừng máy chủ Vuihoccungcon.")
    finally:
        server.server_close()


if __name__ == "__main__":
    host_env = os.environ.get("HOST", "0.0.0.0")
    port_env = int(os.environ.get("PORT", "8088"))
    run_server(host=host_env, port=port_env)
