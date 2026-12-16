"""
SQLite data layer for Vườn Toán Bé Ngoan (Toán Mầm Non 4-5 tuổi).
Hardened with BEGIN IMMEDIATE transactions, atomic star updates, canonical game/topic validation,
play_id idempotency, and zero external dependencies.
"""

from __future__ import annotations

import copy
import csv
import datetime
import hashlib
import hmac
import io
import json
import math
import os
import re
import secrets
import sqlite3
import threading
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "vuontoan.db"
GAMES_CATALOG_PATH = BASE_DIR / "static" / "data" / "games_catalog.json"

SESSION_TTL_DAYS = 14
PBKDF2_ITERATIONS = 180_000
MAX_SQLITE_INT = (1 << 63) - 1
VALID_AGES = (2, 3, 4, 5, 6)

ALL_STICKER_IDS = [
    "stk-apple", "stk-bunny", "stk-star", "stk-rose",
    "stk-bear", "stk-sun", "stk-butterfly", "stk-rainbow",
    "stk-cat", "stk-cupcake", "stk-rocket", "stk-owl",
    "stk-fox", "stk-frog", "stk-crown", "stk-train",
    "stk-clock", "stk-giraffe", "stk-bee", "stk-balloon",
    "stk-trophy", "stk-unicorn", "stk-castle", "stk-diamond",
]

VALID_AVATARS = {
    "bear", "bunny", "cat", "fox", "owl", "frog", "duck", "bee",
    "hero-flash", "hero-ice", "hero-astro", "hero-eco",
    "capybara", "cloud-bunny", "astro-cat", "dino", "unicorn", "robot",
}
VALID_CERT_THEMES = {
    "rose",
    "star",
    "crown",
    "garden",
    "melon",
    "twins",
    "shark",
    "panda",
    "sprout",
}

CROCKFORD_ALPHA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
ORDER_CODE_RE = re.compile(r"\b(?:VHC|CTK)[2-9A-HJ-NP-Z]{6}\b", re.IGNORECASE)

VALID_THEME_PRESETS = (
    "sky_pastel",
    "co_trang_rose",
    "montessori_mint",
    "sunshine_honey",
    "lavender_dream",
)

VALID_EVENT_CATEGORIES = (
    "festival",
    "contest",
    "study",
    "notice",
    "holiday",
    "promo",
)

POINT_RANKS: List[Dict[str, Any]] = [
    {"id": "mam", "icon": "🌱", "label": "Mầm Non", "min": 0},
    {"id": "cham", "icon": "🌼", "label": "Bé Chăm Ngoan", "min": 100},
    {"id": "sieng", "icon": "🌟", "label": "Bé Siêng Năng", "min": 300},
    {"id": "gioi", "icon": "🏅", "label": "Bé Giỏi Giang", "min": 700},
    {"id": "xuatsac", "icon": "👑", "label": "Bé Xuất Sắc", "min": 1500},
]


def format_vnd(amount: Any) -> str:
    try:
        n = max(0, int(amount))
    except Exception:
        n = 0
    return f"{n:,}".replace(",", ".") + "đ"


def period_label_for_days(days: Optional[int]) -> str:
    if days is None:
        return "trọn đời"
    d = int(days)
    if d == 30:
        return "/ tháng"
    if d == 365:
        return "/ năm"
    return f"/ {d} ngày"


def get_rank_info(points: Any) -> Dict[str, Any]:
    try:
        pts = max(0, int(points or 0))
    except Exception:
        pts = 0
    current = POINT_RANKS[0]
    next_rank: Optional[Dict[str, Any]] = None
    for idx, r in enumerate(POINT_RANKS):
        if pts >= r["min"]:
            current = r
            next_rank = POINT_RANKS[idx + 1] if idx + 1 < len(POINT_RANKS) else None
    if next_rank:
        span = max(1, next_rank["min"] - current["min"])
        pct = min(100, max(0, round(((pts - current["min"]) / span) * 100)))
    else:
        pct = 100
    return {
        **current,
        "points": pts,
        "next_rank": next_rank,
        "progress_pct": pct,
    }


def normalize_email_for_trial(email: str) -> str:
    e = (email or "").strip().lower()
    if "@" not in e:
        return e
    local, domain = e.split("@", 1)
    if domain in ("gmail.com", "googlemail.com"):
        local = local.split("+", 1)[0].replace(".", "")
        domain = "gmail.com"
    else:
        local = local.split("+", 1)[0]
    return f"{local}@{domain}"


def parse_utc_iso(iso_str: Optional[str]) -> Optional[datetime.datetime]:
    if not iso_str or not isinstance(iso_str, str):
        return None
    try:
        dt = datetime.datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt.astimezone(datetime.timezone.utc)
    except Exception:
        return None


PAYMENT_PLANS: Dict[str, Dict[str, Any]] = {
    "monthly": {
        "id": "monthly",
        "name": "Gói 1 Tháng",
        "subtitle": "Mở khóa trọn bộ 200 trò chơi chuẩn Bộ GD&ĐT & 6 giọng AI trong 30 ngày",
        "amount": 99000,
        "original_amount": None,
        "price_label": "99.000đ",
        "period_label": "/ tháng",
        "days": 30,
        "badge": "Linh hoạt",
        "popular": False,
        "enabled": True,
        "perks": [
            "Trọn bộ 200 trò chơi (2–5 tuổi) chuẩn 5 lĩnh vực Bộ GD&ĐT",
            "88 trò cảm ứng iPad/iPhone & Chuột/Phím PC/Mac + 112 trò Camera",
            "6 Giọng AI đọc chậm 13 nấc + 5 nhạc nền & Phiếu Bé Ngoan PNG",
        ],
    },
    "yearly": {
        "id": "yearly",
        "name": "Gói 1 Năm",
        "subtitle": "Tiết kiệm 66% — chỉ ~33.000đ/tháng học trọn năm không quảng cáo",
        "amount": 399000,
        "original_amount": 1188000,
        "price_label": "399.000đ",
        "period_label": "/ năm",
        "days": 365,
        "badge": "Phổ biến nhất",
        "popular": True,
        "enabled": True,
        "perks": [
            "Tiết kiệm lớn — học xuyên suốt cả năm học 2–5 tuổi",
            "Mở khóa Phòng Chơi Diệu Kỳ, Xưởng Vẽ, Ghép hình, Song ngữ & Gõ phím PC",
            "Hỗ trợ nhiều hồ sơ bé, ảnh nền riêng & nhắc giờ học 20 phút an toàn",
        ],
    },
    "lifetime": {
        "id": "lifetime",
        "name": "Gói Vĩnh Viễn (VIP)",
        "subtitle": "Thanh toán 1 lần — bé học trọn đời + miễn phí mọi bản cập nhật",
        "amount": 999000,
        "original_amount": 1990000,
        "price_label": "999.000đ",
        "period_label": "trọn đời",
        "days": None,
        "badge": "VIP Trọn Đời",
        "popular": False,
        "enabled": True,
        "perks": [
            "Thanh toán 1 lần duy nhất — bé học mãi mãi trọn đời VIP",
            "Miễn phí toàn bộ trò chơi, sự kiện lớp & tính năng mới mãi mãi",
            "Ưu tiên hỗ trợ trực tiếp cùng Cô Trang qua Zalo",
        ],
    },
}


def get_bank_config() -> Dict[str, str]:
    zalo = os.environ.get("OWNER_ZALO_PHONE", "0355346135")
    return {
        "bank_bin": os.environ.get("VIETQR_BANK_BIN", "970418"),
        "bank_short": os.environ.get("VIETQR_BANK_SHORT", "BIDV"),
        "bank_name": os.environ.get("VIETQR_BANK_NAME", "BIDV - CN Kinh Bắc"),
        "account_no": os.environ.get("VIETQR_ACCOUNT_NO", "2562236522"),
        "account_name": os.environ.get("VIETQR_ACCOUNT_NAME", "THAN VAN DUNG"),
        "zalo_phone": zalo,
        "zalo_url": f"https://zalo.me/{zalo}",
        "support_facebook": "",
        "support_messenger": "",
        "support_hotline": zalo,
        "static_qr_url": "/images/vietqr-bidv.jpg",
    }


def build_default_site_config() -> Dict[str, Any]:
    total_games = sum(len(s) for s in VALID_GAMES_BY_TOPIC.values()) if "VALID_GAMES_BY_TOPIC" in globals() else 200
    return {
        "plans": copy.deepcopy(PAYMENT_PLANS),
        "trial": {
            "enabled": True,
            "days": 3,
            "banner_text": f"🎁 Bé đang dùng thử miễn phí {{days}} ngày trọn bộ {total_games} trò chơi — nâng cấp để bé học không giới hạn!",
        },
        "promo": {
            "enabled": False,
            "banner_text": "🔥 Ưu đãi đặc biệt tuần này — Đăng ký gói 1 Năm tặng thêm 30 ngày học!",
            "ends_at": "",
        },
        "bank": get_bank_config(),
        "brand": {
            "site_title": "Vuihoccungcon",
            "hero_badge": "🌸 Vuihoccungcon • 2–5 Tuổi • Chuẩn 5 Lĩnh Vực Bộ GD&ĐT",
            "hero_title": "Hãy để bé phát triển toàn diện nhất cùng Vuihoccungcon",
            "hero_subtitle": f"{total_games} trò chơi chuẩn Bộ GD&ĐT cho iPad, iPhone, Windows & MacBook — Toán tư duy, Tiếng Việt, Song ngữ Anh–Việt, Vẽ sáng tạo, Ghép hình & Luyện Chuột/Phím cùng 6 giọng đọc AI dịu dàng!",
            "teacher_name": "Cô Trang",
            "teacher_title": "Giáo viên mầm non tận tâm • Người sáng lập Vuihoccungcon",
            "school_name": "Vuihoccungcon — Vui Học Cùng Con",
            "announcement_bar": f"🎉 Tặng ngay 3 ngày dùng thử miễn phí toàn bộ {total_games} trò chơi không quảng cáo cho bé 2–5 tuổi!",
            "theme_preset": "sky_pastel",
            "bg_overlay_opacity": 20,
            "bg_fit": "cover",
            "show_sky_animation": True,
        },
        "certificate": {
            "cert_title": "PHIẾU BÉ NGOAN",
            "cert_org": "VUIHOCCUNGCON",
            "cert_signer_name": "Cô Trang",
            "cert_signer_role": "Giáo viên chủ nhiệm",
            "cert_default_note": "Con rất ngoan, tập trung và hoàn thành xuất sắc bài học hôm nay!",
            "flowers_per_cert": 3,
            "show_child_photo": True,
        },
        "points": {
            "points_per_game": 10,
            "points_bonus_3flowers": 20,
            "daily_checkin_points": 5,
            "allow_parent_custom_bg": True,
            "allow_parent_avatar_upload": True,
        },
        "display": {
            "show_pricing": True,
            "show_smart_filter": True,
            "show_roadmap": True,
            "font_scale": 100,
            "card_radius": "round",
            "footer_text": f"Vuihoccungcon (vuihoccungcon.ap.vn) • {total_games} trò chơi chuẩn Bộ GD&ĐT cho iPad, iPhone, Windows & MacBook",
        },
        "safety": {
            "session_limit_min": 20,
            "daily_limit_min": 60,
            "enable_kid_lock": True,
            "break_reminder_text": "🌸 Bé đã học rất chăm chỉ rồi! Cô Trang mời bé đứng dậy vươn vai, uống nước và nghỉ mắt 5 phút nhé!",
        },
    }


def build_vietqr_url(amount: int, code: str, bank_cfg: Optional[Dict[str, str]] = None) -> str:
    b = bank_cfg or get_bank_config()
    params = urllib.parse.urlencode(
        {
            "amount": str(int(amount)),
            "addInfo": code,
            "accountName": b["account_name"],
        }
    )
    return f"https://img.vietqr.io/image/{b['bank_bin']}-{b['account_no']}-compact2.png?{params}"


def _load_catalog_validation() -> Tuple[Dict[str, set], Dict[str, str]]:
    games_map: Dict[str, set] = {}
    theme_map: Dict[str, str] = {}
    if GAMES_CATALOG_PATH.exists():
        try:
            raw = json.loads(GAMES_CATALOG_PATH.read_text(encoding="utf-8"))
            for w in raw.get("worlds", []):
                wid = w.get("id")
                if wid:
                    games_map.setdefault(wid, set())
                    theme_map[wid] = w.get("theme", "rose")
            for g in raw.get("games", []):
                tid = g.get("topicId")
                gid = g.get("id")
                if tid and gid:
                    games_map.setdefault(tid, set()).add(gid)
        except Exception:
            pass
    if not games_map:
        games_map = {
            "numbers": {"num-count-garden", "num-fill-jar", "num-compare", "num-find-group", "num-more-less-one"},
            "split_merge": {"sm-share-cakes", "sm-magic-merge", "sm-number-house", "sm-five-fingers", "sm-hidden-box"},
            "thinking": {"think-odd-one", "think-sort-baskets", "think-clue-detective", "think-shadow-match", "think-logic-pair"},
            "measurement": {"meas-compare", "meas-order", "meas-blocks", "meas-heavy-light", "meas-full-empty"},
            "time_daily": {"time-day-parts", "time-sequence", "time-clock-week", "time-day-night", "time-week-seasons"},
            "patterns": {"pat-train", "pat-color-chain", "pat-matrix-2x2", "pat-matrix-3x3", "pat-symmetry"},
        }
    return games_map, theme_map


VALID_GAMES_BY_TOPIC, WORLD_THEME_MAP = _load_catalog_validation()
VALID_TOPIC_IDS = set(VALID_GAMES_BY_TOPIC.keys()) | {"custom"}


def default_class_for_age(age: int) -> str:
    if age <= 2:
        return "Lớp Nhà Trẻ (2-3 tuổi)"
    if age == 3:
        return "Lớp Mầm (3-4 tuổi)"
    if age == 4:
        return "Lớp Chồi (4-5 tuổi)"
    return "Lớp Lá (5 tuổi)"


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def today_local_str() -> str:
    return datetime.date.today().isoformat()


def clean_str(val: Any, max_len: int = 200) -> str:
    if not isinstance(val, str):
        return ""
    # Strip ASCII control characters except space/newline
    cleaned = "".join(ch for ch in val if ch >= " " or ch == "\n").strip()
    return cleaned[:max_len]


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    if salt is None:
        salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt_hex, dk_hex = stored_hash.split("$")
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(dk_hex)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


_TEMP_PW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"


def generate_temp_password(length: int = 10) -> str:
    body_len = max(6, int(length) - 3)
    return "Vhc" + "".join(secrets.choice(_TEMP_PW_ALPHABET) for _ in range(body_len))


def csv_safe_cell(val: Any) -> str:
    s = "" if val is None else str(val)
    if s and s.lstrip(" ")[0:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


class Database:
    def __init__(self, db_path: Optional[Path] = None, seed_demo: Optional[bool] = None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.seed_demo = (
            seed_demo
            if seed_demo is not None
            else os.environ.get("SEED_DEMO_ACCOUNTS", "0") == "1"
        )
        self._cfg_lock = threading.Lock()
        self._cfg_cache: Optional[Dict[str, Any]] = None
        self._init_schema()
        self._ensure_admin_account()
        self._migrate_brand_v10()
        self._migrate_trademarks_v112()
        self._migrate_trademarks_v114()
        self._seed_app_releases()
        if self.seed_demo:
            self._seed_demo_data()

    def connect(self, immediate: bool = False) -> sqlite3.Connection:
        conn = sqlite3.connect(
            str(self.db_path),
            timeout=15.0,
            isolation_level=None if immediate else "",
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA busy_timeout = 10000")
        return conn

    def _init_schema(self) -> None:
        conn = self.connect()
        try:
            with conn:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        email TEXT UNIQUE NOT NULL,
                        full_name TEXT NOT NULL,
                        phone TEXT NOT NULL DEFAULT '',
                        role TEXT NOT NULL DEFAULT 'parent' CHECK(role IN ('admin', 'parent', 'teacher')),
                        approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
                        access_expires_at TEXT,
                        approved_by INTEGER,
                        approved_at TEXT,
                        admin_note TEXT NOT NULL DEFAULT '',
                        password_hash TEXT NOT NULL,
                        created_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS sessions (
                        token_hash TEXT PRIMARY KEY,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        created_at TEXT NOT NULL,
                        expires_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS children (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        name TEXT NOT NULL,
                        age INTEGER NOT NULL DEFAULT 4 CHECK(age BETWEEN 2 AND 6),
                        class_name TEXT NOT NULL DEFAULT 'Lớp Chồi (4-5 tuổi)',
                        avatar TEXT NOT NULL DEFAULT 'capybara',
                        stars INTEGER NOT NULL DEFAULT 0,
                        streak_days INTEGER NOT NULL DEFAULT 1,
                        last_played_date TEXT,
                        created_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS game_progress (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                        topic_id TEXT NOT NULL,
                        game_id TEXT NOT NULL,
                        best_score INTEGER NOT NULL DEFAULT 0,
                        best_flowers INTEGER NOT NULL DEFAULT 0,
                        plays_count INTEGER NOT NULL DEFAULT 0,
                        total_correct INTEGER NOT NULL DEFAULT 0,
                        total_questions INTEGER NOT NULL DEFAULT 0,
                        last_played_at TEXT NOT NULL,
                        UNIQUE(child_id, game_id)
                    );

                    CREATE TABLE IF NOT EXISTS play_history (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                        play_id TEXT,
                        topic_id TEXT NOT NULL,
                        game_id TEXT NOT NULL,
                        game_title TEXT NOT NULL,
                        score INTEGER NOT NULL,
                        total INTEGER NOT NULL,
                        flowers INTEGER NOT NULL,
                        stars_earned INTEGER NOT NULL,
                        duration_sec INTEGER NOT NULL DEFAULT 0,
                        played_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS certificates (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                        play_id TEXT,
                        topic_id TEXT NOT NULL,
                        game_id TEXT,
                        title TEXT NOT NULL,
                        reason TEXT NOT NULL,
                        praise_note TEXT NOT NULL,
                        issuer_name TEXT NOT NULL,
                        theme TEXT NOT NULL DEFAULT 'rose',
                        flowers INTEGER NOT NULL DEFAULT 3,
                        awarded_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS unlocked_stickers (
                        child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                        sticker_id TEXT NOT NULL,
                        unlocked_at TEXT NOT NULL,
                        PRIMARY KEY(child_id, sticker_id)
                    );

                    CREATE TABLE IF NOT EXISTS site_settings (
                        key TEXT PRIMARY KEY,
                        value TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS checkout_tokens (
                        token_hash TEXT PRIMARY KEY,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        expires_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS payment_orders (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        plan TEXT NOT NULL CHECK(plan IN ('monthly', 'yearly', 'lifetime')),
                        amount INTEGER NOT NULL,
                        code TEXT UNIQUE NOT NULL,
                        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'reported', 'paid', 'rejected', 'expired')),
                        payer_note TEXT NOT NULL DEFAULT '',
                        admin_note TEXT NOT NULL DEFAULT '',
                        reported_at TEXT,
                        paid_at TEXT,
                        approved_by INTEGER,
                        provider_txn_id TEXT UNIQUE,
                        grant_until TEXT,
                        created_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS site_media (
                        slot TEXT PRIMARY KEY,
                        mime TEXT NOT NULL,
                        data BLOB NOT NULL,
                        sha256 TEXT NOT NULL,
                        size INTEGER NOT NULL,
                        updated_by INTEGER,
                        updated_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS point_ledger (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
                        delta INTEGER NOT NULL,
                        reason TEXT NOT NULL DEFAULT '',
                        source TEXT NOT NULL CHECK(source IN ('game', 'bonus3', 'checkin', 'admin')),
                        ref TEXT,
                        created_by INTEGER,
                        created_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS school_events (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        title TEXT NOT NULL,
                        category TEXT NOT NULL DEFAULT 'notice',
                        event_date TEXT NOT NULL,
                        event_time TEXT NOT NULL DEFAULT '',
                        location TEXT NOT NULL DEFAULT '',
                        summary TEXT NOT NULL DEFAULT '',
                        content TEXT NOT NULL DEFAULT '',
                        pinned INTEGER NOT NULL DEFAULT 0,
                        notify_parents INTEGER NOT NULL DEFAULT 1,
                        created_by INTEGER,
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS event_reads (
                        event_id INTEGER NOT NULL REFERENCES school_events(id) ON DELETE CASCADE,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        read_at TEXT NOT NULL,
                        rsvp_status TEXT CHECK(rsvp_status IN ('going', 'maybe', 'no') OR rsvp_status IS NULL),
                        PRIMARY KEY(event_id, user_id)
                    );

                    CREATE TABLE IF NOT EXISTS trial_registry (
                        normalized_email TEXT PRIMARY KEY,
                        first_user_id INTEGER,
                        granted_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS app_releases (
                        version TEXT PRIMARY KEY,
                        released_at TEXT NOT NULL,
                        title TEXT NOT NULL,
                        notes_json TEXT NOT NULL DEFAULT '[]',
                        new_games_json TEXT NOT NULL DEFAULT '[]',
                        total_games INTEGER NOT NULL DEFAULT 260,
                        created_by INTEGER,
                        created_at TEXT NOT NULL
                    );

                    CREATE TABLE IF NOT EXISTS release_reads (
                        version TEXT NOT NULL REFERENCES app_releases(version) ON DELETE CASCADE,
                        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        read_at TEXT NOT NULL,
                        PRIMARY KEY(version, user_id)
                    );

                    CREATE TABLE IF NOT EXISTS reminder_prefs (
                        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                        enabled INTEGER NOT NULL DEFAULT 1,
                        slots_json TEXT NOT NULL DEFAULT '[{"t":"19:00","on":true},{"t":"20:00","on":true},{"t":"21:00","on":true}]',
                        snooze_min INTEGER NOT NULL DEFAULT 15,
                        updated_at TEXT NOT NULL
                    );

                    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
                    CREATE INDEX IF NOT EXISTS idx_children_user ON children(user_id);
                    CREATE INDEX IF NOT EXISTS idx_progress_child ON game_progress(child_id);
                    CREATE INDEX IF NOT EXISTS idx_history_child ON play_history(child_id, played_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_certs_child ON certificates(child_id, awarded_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_orders_user ON payment_orders(user_id, created_at DESC);
                    CREATE INDEX IF NOT EXISTS idx_orders_status ON payment_orders(status, created_at DESC);
                    CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_idempotent ON point_ledger(child_id, source, ref) WHERE ref IS NOT NULL;
                    CREATE INDEX IF NOT EXISTS idx_ledger_child ON point_ledger(child_id, created_at DESC, id DESC);
                    CREATE INDEX IF NOT EXISTS idx_events_date ON school_events(event_date DESC, id DESC);
                    """
                )
                # Lightweight migration for existing databases missing play_id columns
                ph_cols = {r["name"] for r in conn.execute("PRAGMA table_info(play_history)").fetchall()}
                if "play_id" not in ph_cols:
                    conn.execute("ALTER TABLE play_history ADD COLUMN play_id TEXT")
                cert_cols = {r["name"] for r in conn.execute("PRAGMA table_info(certificates)").fetchall()}
                if "play_id" not in cert_cols:
                    conn.execute("ALTER TABLE certificates ADD COLUMN play_id TEXT")
                conn.execute(
                    "CREATE UNIQUE INDEX IF NOT EXISTS idx_history_child_play ON play_history(child_id, play_id) WHERE play_id IS NOT NULL"
                )
            # Safe atomic schema upgrade for v3 -> v4 (users approval/admin role & children age 2..6 CHECK)
            u_cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
            c_sql_row = conn.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='children'").fetchone()
            c_sql = (c_sql_row["sql"] if c_sql_row else "") or ""
            if "approval_status" not in u_cols or "IN (4, 5)" in c_sql:
                conn.execute("PRAGMA foreign_keys = OFF")
                try:
                    conn.execute("BEGIN IMMEDIATE")
                    if "approval_status" not in u_cols:
                        conn.execute("DROP TABLE IF EXISTS users_v4")
                        conn.execute(
                            """CREATE TABLE users_v4 (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                email TEXT UNIQUE NOT NULL,
                                full_name TEXT NOT NULL,
                                phone TEXT NOT NULL DEFAULT '',
                                role TEXT NOT NULL DEFAULT 'parent' CHECK(role IN ('admin', 'parent', 'teacher')),
                                approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
                                access_expires_at TEXT,
                                approved_by INTEGER,
                                approved_at TEXT,
                                admin_note TEXT NOT NULL DEFAULT '',
                                password_hash TEXT NOT NULL,
                                created_at TEXT NOT NULL
                            )"""
                        )
                        conn.execute(
                            """INSERT INTO users_v4 (id, email, full_name, phone, role, approval_status, password_hash, created_at)
                               SELECT id, email, full_name, '', role, 'approved', password_hash, created_at FROM users"""
                        )
                        conn.execute("DROP TABLE users")
                        conn.execute("ALTER TABLE users_v4 RENAME TO users")
                    if "IN (4, 5)" in c_sql:
                        conn.execute("DROP TABLE IF EXISTS children_v4")
                        conn.execute(
                            """CREATE TABLE children_v4 (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                                name TEXT NOT NULL,
                                age INTEGER NOT NULL DEFAULT 4 CHECK(age BETWEEN 2 AND 6),
                                class_name TEXT NOT NULL DEFAULT 'Lớp Chồi (4-5 tuổi)',
                                avatar TEXT NOT NULL DEFAULT 'capybara',
                                stars INTEGER NOT NULL DEFAULT 0,
                                streak_days INTEGER NOT NULL DEFAULT 1,
                                last_played_date TEXT,
                                created_at TEXT NOT NULL
                            )"""
                        )
                        conn.execute(
                            """INSERT INTO children_v4 (id, user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                               SELECT id, user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at FROM children"""
                        )
                        conn.execute("DROP TABLE children")
                        conn.execute("ALTER TABLE children_v4 RENAME TO children")
                        conn.execute("CREATE INDEX IF NOT EXISTS idx_children_user ON children(user_id)")
                    conn.execute("COMMIT")
                except Exception:
                    conn.execute("ROLLBACK")
                    raise
                finally:
                    conn.execute("PRAGMA foreign_keys = ON")

            # v6 lightweight column migrations (3-day trial, bonus points, order plan_days snapshot)
            with conn:
                u_cols_v6 = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
                if "is_trial" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN is_trial INTEGER NOT NULL DEFAULT 0")
                if "trial_used" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN trial_used INTEGER NOT NULL DEFAULT 0")
                if "normalized_email" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN normalized_email TEXT")
                if "access_revoked" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN access_revoked INTEGER NOT NULL DEFAULT 0")
                c_cols_v6 = {r["name"] for r in conn.execute("PRAGMA table_info(children)").fetchall()}
                if "bonus_points" not in c_cols_v6:
                    conn.execute("ALTER TABLE children ADD COLUMN bonus_points INTEGER NOT NULL DEFAULT 0")
                po_cols_v6 = {r["name"] for r in conn.execute("PRAGMA table_info(payment_orders)").fetchall()}
                if "plan_days" not in po_cols_v6:
                    conn.execute("ALTER TABLE payment_orders ADD COLUMN plan_days INTEGER")

                # v11 Pro Admin CRM additive columns & audit trail
                if "plan_code" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN plan_code TEXT NOT NULL DEFAULT ''")
                if "plan_label" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN plan_label TEXT NOT NULL DEFAULT ''")
                if "screen_time_override_min" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN screen_time_override_min INTEGER")
                if "last_login_at" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN last_login_at TEXT")
                if "updated_at" not in u_cols_v6:
                    conn.execute("ALTER TABLE users ADD COLUMN updated_at TEXT")
                conn.execute(
                    """CREATE TABLE IF NOT EXISTS admin_audit_logs (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        admin_id INTEGER,
                        target_user_id INTEGER,
                        action TEXT NOT NULL,
                        detail_json TEXT NOT NULL DEFAULT '{}',
                        ip TEXT NOT NULL DEFAULT '',
                        created_at TEXT NOT NULL
                    )"""
                )
                conn.execute(
                    "CREATE INDEX IF NOT EXISTS idx_audit_target_created ON admin_audit_logs(target_user_id, created_at DESC)"
                )
                # Backfill legacy payment_orders.plan_days from original plan defaults
                conn.execute("UPDATE payment_orders SET plan_days = 30 WHERE plan = 'monthly' AND plan_days IS NULL")
                conn.execute("UPDATE payment_orders SET plan_days = 365 WHERE plan = 'yearly' AND plan_days IS NULL")
                # Backfill normalized_email for existing users
                for urow in conn.execute("SELECT id, email FROM users WHERE normalized_email IS NULL").fetchall():
                    conn.execute(
                        "UPDATE users SET normalized_email = ? WHERE id = ?",
                        (normalize_email_for_trial(urow["email"]), urow["id"]),
                    )
                # Seed 1 friendly initial event once so parents see how the Events & Bell system works
                seeded = conn.execute("SELECT value FROM site_settings WHERE key = 'events_seeded_v6'").fetchone()
                if not seeded:
                    ev_count = conn.execute("SELECT COUNT(*) AS c FROM school_events").fetchone()["c"]
                    if ev_count == 0:
                        now_iso = utc_now_iso()
                        upcoming_date = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
                        conn.execute(
                            """INSERT INTO school_events
                               (title, category, event_date, event_time, location, summary, content, pinned, notify_parents, created_at, updated_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)""",
                            (
                                "🌸 Chào Mừng Năm Học Mới & Thử Thách Vẽ Tranh Cùng Vuihoccungcon!",
                                "festival",
                                upcoming_date,
                                "08:30 - 11:00",
                                "Vuihoccungcon (vuihoccungcon.ap.vn) • Trực tuyến trên ứng dụng",
                                "Bé tham gia vẽ tranh & hoàn thành 3 trò chơi mỗi ngày để nhận ngay +50 điểm thưởng và Phiếu Bé Ngoan Xuất Sắc!",
                                "Thân gửi Quý Phụ Huynh và các bé yêu,\n\nCô Trang trân trọng thông báo tuần lễ khai giảng trực tuyến kết hợp thử thách sáng tạo tại Xưởng Vẽ iPad & Vườn Toán.\n\n• Mỗi bé hoàn thành 3 trò chơi sẽ được cộng thêm điểm thưởng và nhận Phiếu Bé Ngoan có chữ ký Cô Trang.\n• Ba mẹ có thể nhấn nút 'Bé sẽ tham gia' bên dưới để Cô Trang chuẩn bị quà sao ngoan cho các con nhé!",
                                now_iso,
                                now_iso,
                            ),
                        )
                    conn.execute(
                        "INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES ('events_seeded_v6', '1', ?)",
                        (utc_now_iso(),),
                    )

            # Disable legacy seeded demo accounts in production when SEED_DEMO_ACCOUNTS is off
            if not self.seed_demo:
                with conn:
                    demo_rows = conn.execute(
                        "SELECT id FROM users WHERE email IN ('phuhuynh@vuontoan.vn', 'giaovien@vuontoan.vn') AND role != 'admin'"
                    ).fetchall()
                    for dr in demo_rows:
                        conn.execute(
                            "UPDATE users SET approval_status = 'suspended', admin_note = 'Legacy demo disabled' WHERE id = ?",
                            (dr["id"],),
                        )
                        conn.execute("DELETE FROM sessions WHERE user_id = ?", (dr["id"],))
        finally:
            conn.close()

    def _ensure_admin_account(self) -> None:
        """Always ensure the Vuihoccungcon admin account exists and syncs ADMIN_PASSWORD env when configured."""
        admin_email = clean_str(os.environ.get("ADMIN_EMAIL", "admin@vuihoccungcon.ap.vn"), 120).lower()
        env_pw = os.environ.get("ADMIN_PASSWORD")
        admin_pw = env_pw if env_pw else "CoTrang@2026"
        admin_name = clean_str(os.environ.get("ADMIN_NAME", "Quản trị Vuihoccungcon"), 80)
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT id, role, password_hash FROM users WHERE email = ?", (admin_email,)).fetchone()
            if not row:
                # Only migrate legacy default admin email (@cotrangkids.vn / @vuontoan.vn) — never rename custom admin emails!
                legacy_admin = conn.execute(
                    "SELECT id, email, role, password_hash FROM users WHERE role = 'admin' AND (email LIKE '%@cotrangkids.vn' OR email LIKE '%@vuontoan.vn') ORDER BY id ASC LIMIT 1"
                ).fetchone()
                if legacy_admin:
                    conn.execute("UPDATE users SET email = ? WHERE id = ?", (admin_email, legacy_admin["id"]))
                    row = legacy_admin
            if row:
                # Security: never silently promote a non-admin account with its existing password/sessions!
                if row["role"] != "admin":
                    conn.execute(
                        "UPDATE users SET role = 'admin', approval_status = 'approved', access_expires_at = NULL, password_hash = ? WHERE id = ?",
                        (hash_password(admin_pw), row["id"]),
                    )
                    conn.execute("DELETE FROM sessions WHERE user_id = ?", (row["id"],))
                elif env_pw and not verify_password(env_pw, row["password_hash"]):
                    conn.execute(
                        "UPDATE users SET role = 'admin', approval_status = 'approved', access_expires_at = NULL, password_hash = ? WHERE id = ?",
                        (hash_password(env_pw), row["id"]),
                    )
                    conn.execute("DELETE FROM sessions WHERE user_id = ?", (row["id"],))
                else:
                    conn.execute(
                        "UPDATE users SET role = 'admin', approval_status = 'approved', access_expires_at = NULL WHERE id = ?",
                        (row["id"],),
                    )
            else:
                cur = conn.execute(
                    """INSERT INTO users (email, full_name, phone, role, approval_status, access_expires_at, approved_at, password_hash, created_at)
                       VALUES (?, ?, '', 'admin', 'approved', NULL, ?, ?, ?)""",
                    (admin_email, admin_name, now, hash_password(admin_pw), now),
                )
                aid = cur.lastrowid
                cid = conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                       VALUES (?, ?, ?, ?, ?, 80, 5, ?, ?)""",
                    (aid, "Bé Bông", 4, "Lớp Chồi (4-5 tuổi)", "cloud-bunny", today_local_str(), now),
                ).lastrowid
                for stk in ALL_STICKER_IDS[:6]:
                    conn.execute(
                        "INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                        (cid, stk, now),
                    )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def _migrate_trademarks_v112(self) -> None:
        """One-shot idempotent cleanup removing legacy third-party app names from stored plan perks."""
        if self.get_setting("trademark_cleanup_v112_b", "") == "1":
            return
        raw_cfg = self.get_setting("site_config", "")
        if raw_cfg:
            try:
                cur = self._merge_site_config_raw(raw_cfg)
                plans = cur.get("plans")
                changed = False
                plan_items = list(plans.values()) if isinstance(plans, dict) else (plans if isinstance(plans, list) else [])
                for p in plan_items:
                    if isinstance(p, dict) and isinstance(p.get("perks"), list):
                        new_perks = []
                        for pk in p["perks"]:
                            if isinstance(pk, str) and re.search(r"Crayola|Vkids|Monkey|Typing Fingers|Pok Pok|Montessori", pk, re.I):
                                new_perks.append("Mở khóa Phòng Chơi Diệu Kỳ, Xưởng Vẽ, Ghép hình, Song ngữ & Gõ phím PC")
                                changed = True
                            else:
                                new_perks.append(pk)
                        p["perks"] = new_perks
                if changed:
                    saved, serr = self.save_site_config({"plans": plans}, save_backup=False)
                    if serr or not saved:
                        return
            except Exception:
                return
        self.set_setting("trademark_cleanup_v112_b", "1")

    def _migrate_trademarks_v114(self) -> None:
        """One-shot idempotent cleanup removing any leftover Montessori / Pok Pok wording from stored brand config."""
        if self.get_setting("trademark_cleanup_v114", "") == "1":
            return
        raw_cfg = self.get_setting("site_config", "")
        if raw_cfg:
            try:
                cur = self._merge_site_config_raw(raw_cfg)
                br = cur.get("brand")
                if isinstance(br, dict):
                    br_patch: Dict[str, Any] = {}
                    for k in ("hero_badge", "hero_title", "hero_subtitle", "announcement_bar"):
                        v = br.get(k)
                        if isinstance(v, str) and re.search(r"Montessori|Pok\s*Pok", v, re.I):
                            nv = re.sub(r"Chuẩn\s+Montessori", "Chuẩn 5 Lĩnh Vực Bộ GD&ĐT", v, flags=re.I)
                            nv = re.sub(r"\(?\s*Kiểu\s+Pok\s*Pok\s*\)?", "", nv, flags=re.I)
                            nv = re.sub(r"Montessori|Pok\s*Pok", "Mầm Non", nv, flags=re.I)
                            nv = re.sub(r"\s{2,}", " ", nv).strip()
                            if nv != v:
                                br_patch[k] = nv
                    if br_patch:
                        saved, serr = self.save_site_config({"brand": br_patch}, save_backup=False)
                        if serr or not saved:
                            return
            except Exception:
                return
        self.set_setting("trademark_cleanup_v114", "1")

    def _migrate_brand_v10(self) -> None:
        """One-shot idempotent migration updating legacy stored site_config & seeded events to Vuihoccungcon
        without altering custom pricing, bank details, promo codes, or uploaded media."""
        if self.get_setting("brand_migration_v10", "") == "1":
            return
        old_re = re.compile(
            r"Lớp Học Mầm Non Cô Trang Kids|LỚP HỌC MẦM NON CÔ TRANG KIDS|Lớp Học Mầm Non Cô Trang|Cô Trang Kids|CÔ TRANG KIDS|CoTrangKids|cotrangkids|kynangmamnon|Vườn Toán Bé Ngoan",
            re.IGNORECASE,
        )

        def swap_brand(val: str) -> str:
            if not isinstance(val, str) or not old_re.search(val):
                return val
            out = val
            # Replace full domain URLs FIRST before generic brand words!
            out = re.sub(r"cotrangkids\.vn|kynangmamnon\.onrender\.com", "vuihoccungcon.ap.vn", out, flags=re.IGNORECASE)
            out = re.sub(r"LỚP HỌC MẦM NON CÔ TRANG KIDS|CÔ TRANG KIDS", "VUIHOCCUNGCON", out)
            out = re.sub(r"Lớp Học Mầm Non Cô Trang Kids|Lớp Học Mầm Non Cô Trang", "Vuihoccungcon", out, flags=re.IGNORECASE)
            out = re.sub(r"Cô Trang Kids|CoTrangKids|Vườn Toán Bé Ngoan", "Vuihoccungcon", out, flags=re.IGNORECASE)
            out = re.sub(r"cotrangkids|kynangmamnon", "vuihoccungcon", out, flags=re.IGNORECASE)
            return out

        cfg_ok = True
        raw_cfg = self.get_setting("site_config", "")
        if raw_cfg:
            try:
                cur = self._merge_site_config_raw(raw_cfg)
                patch: Dict[str, Any] = {}
                for sec in ("brand", "certificate", "display", "safety"):
                    if isinstance(cur.get(sec), dict):
                        sec_patch = {}
                        for k, v in cur[sec].items():
                            if isinstance(v, str):
                                nv = swap_brand(v)
                                if nv != v:
                                    sec_patch[k] = nv
                        if sec_patch:
                            patch[sec] = sec_patch
                if patch:
                    saved, serr = self.save_site_config(patch, save_backup=True)
                    if serr or not saved:
                        cfg_ok = False
            except Exception:
                cfg_ok = False

        conn = self.connect(immediate=True)
        try:
            with conn:
                rows = conn.execute("SELECT id, title, location, summary, content FROM school_events").fetchall()
                for r in rows:
                    nt = swap_brand(r["title"] or "")
                    nl = swap_brand(r["location"] or "")
                    ns = swap_brand(r["summary"] or "")
                    nc = swap_brand(r["content"] or "")
                    if (nt, nl, ns, nc) != (r["title"] or "", r["location"] or "", r["summary"] or "", r["content"] or ""):
                        conn.execute(
                            "UPDATE school_events SET title = ?, location = ?, summary = ?, content = ?, updated_at = ? WHERE id = ?",
                            (nt, nl, ns, nc, utc_now_iso(), r["id"]),
                        )
                if cfg_ok:
                    conn.execute(
                        "INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES ('brand_migration_v10', '1', ?)",
                        (utc_now_iso(),),
                    )
        finally:
            conn.close()

    def _seed_demo_data(self) -> None:
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute("SELECT COUNT(*) AS c FROM users WHERE email = 'phuhuynh@vuontoan.vn'").fetchone()["c"]
            if existing > 0:
                conn.execute("COMMIT")
                return

            now = utc_now_iso()
            today = today_local_str()
            yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()

            # 1. Demo Parent Account (only when SEED_DEMO_ACCOUNTS=1 / unit tests)
            cur = conn.execute(
                "INSERT INTO users (email, full_name, role, approval_status, approved_at, password_hash, created_at) VALUES (?, ?, ?, 'approved', ?, ?, ?)",
                ("phuhuynh@vuontoan.vn", "Mẹ Minh Anh", "parent", now, hash_password("123456"), now),
            )
            parent_id = cur.lastrowid

            # Child 1: Bé Bông (4 tuổi)
            c1 = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (parent_id, "Bé Bông", 4, "Lớp Chồi 1 (4-5 tuổi)", "bunny", 68, 4, today, now),
            ).lastrowid

            bong_progress = [
                ("numbers", "num-count-garden", 5, 3, 3, 14, 15),
                ("numbers", "num-fill-jar", 4, 2, 2, 8, 10),
                ("split_merge", "sm-share-cakes", 5, 3, 2, 9, 10),
                ("measurement", "meas-compare", 5, 3, 2, 10, 10),
                ("time_daily", "time-day-parts", 4, 2, 1, 4, 5),
                ("patterns", "pat-train", 5, 3, 1, 5, 5),
            ]
            for topic_id, game_id, best_s, best_f, plays, cor, tot in bong_progress:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c1, topic_id, game_id, best_s, best_f, plays, cor, tot, now),
                )

            bong_history = [
                ("numbers", "num-count-garden", "Đếm Quả Vườn Xanh", 5, 5, 3, 20, 72),
                ("split_merge", "sm-share-cakes", "Chia Bánh Cho Hai Bạn", 5, 5, 3, 20, 85),
                ("measurement", "meas-compare", "Thám Tử Kích Thước", 5, 5, 3, 20, 64),
                ("patterns", "pat-train", "Đoàn Tàu Quy Luật", 5, 5, 3, 20, 90),
            ]
            for topic_id, game_id, title, sc, tot, fl, st, dur in bong_history:
                conn.execute(
                    """INSERT INTO play_history
                       (child_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c1, topic_id, game_id, title, sc, tot, fl, st, dur, now),
                )

            bong_certs = [
                (
                    "numbers", "num-count-garden",
                    "Phiếu Bé Ngoan Xuất Sắc",
                    "Hoàn thành trò chơi Đếm Quả Vườn Xanh (5/5 ngay lần đầu)",
                    "Bé Bông đếm số trong phạm vi 10 rất rõ ràng và tự tin! Cả nhà khen bé nhé!",
                    "Cô Trang • Vuihoccungcon",
                    "rose", 3,
                ),
                (
                    "split_merge", "sm-share-cakes",
                    "Phiếu Bé Ngoan Thông Minh",
                    "Hoàn thành trò chơi Chia Bánh Cho Hai Bạn (Tách số phạm vi 5)",
                    "Bé tách nhóm đồ vật rất khéo léo và biết chia sẻ cùng bạn bè!",
                    "Vuihoccungcon • Thầy Gấu Nâu",
                    "star", 3,
                ),
                (
                    "patterns", "pat-train",
                    "Phiếu Bé Ngoan Siêu Tư Duy",
                    "Hoàn thành xuất sắc Đoàn Tàu Quy Luật",
                    "Bé phát hiện quy luật lặp lại cực nhanh! Chúc bé luôn chăm ngoan học giỏi!",
                    "Mẹ Minh Anh & Vuihoccungcon",
                    "garden", 3,
                ),
            ]
            for topic_id, game_id, title, reason, note, issuer, theme, fl in bong_certs:
                conn.execute(
                    """INSERT INTO certificates
                       (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c1, topic_id, game_id, title, reason, note, issuer, theme, fl, now),
                )

            for stk in ALL_STICKER_IDS[:7]:
                conn.execute(
                    "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                    (c1, stk, now),
                )

            # Child 2: Bé Bin (5 tuổi)
            c2 = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (parent_id, "Bé Bin", 5, "Lớp Lá 2 (4-5 tuổi)", "bear", 112, 6, yesterday, now),
            ).lastrowid

            bin_progress = [
                ("numbers", "num-count-garden", 5, 3, 2, 10, 10),
                ("numbers", "num-fill-jar", 5, 3, 2, 9, 10),
                ("numbers", "num-compare", 5, 3, 1, 5, 5),
                ("split_merge", "sm-magic-merge", 5, 3, 2, 10, 10),
                ("thinking", "think-odd-one", 5, 3, 2, 9, 10),
                ("patterns", "pat-matrix-2x2", 5, 3, 2, 10, 10),
            ]
            for topic_id, game_id, best_s, best_f, plays, cor, tot in bin_progress:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (c2, topic_id, game_id, best_s, best_f, plays, cor, tot, now),
                )

            conn.execute(
                """INSERT INTO certificates
                   (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    c2, "patterns", "pat-matrix-2x2",
                    "Phiếu Bé Ngoan Vương Miện Vàng",
                    "Chinh phục Ma Trận 2×2 Kỳ Diệu với điểm tuyệt đối 5/5",
                    "Bé Bin có tư duy hàng ngang - cột dọc tuyệt vời! Xứng đáng nhận Vương Miện Toán Học!",
                    "Vuihoccungcon • Cú Mèo Thông Thái",
                    "crown", 3, now,
                ),
            )
            for stk in ALL_STICKER_IDS[:10]:
                conn.execute(
                    "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                    (c2, stk, now),
                )

            # 2. Demo Teacher Account
            tcur = conn.execute(
                "INSERT INTO users (email, full_name, role, approval_status, approved_at, password_hash, created_at) VALUES (?, ?, ?, 'approved', ?, ?, ?)",
                ("giaovien@vuontoan.vn", "Cô Trang", "teacher", now, hash_password("123456"), now),
            )
            teacher_id = tcur.lastrowid

            for name, age, cls, av, stars in [
                ("Bé Na", 4, "Lớp Chồi A", "cat", 45),
                ("Bé Tôm", 5, "Lớp Chồi A", "fox", 82),
                ("Bé Sóc", 5, "Lớp Chồi A", "owl", 60),
            ]:
                cid = conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (teacher_id, name, age, cls, av, stars, 3, today, now),
                ).lastrowid
                for stk in ALL_STICKER_IDS[:4]:
                    conn.execute(
                        "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                        (cid, stk, now),
                    )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Auth & Access State (3-Day Free Trial + Paywall) ----------

    def _media_url_from_conn(self, conn: sqlite3.Connection, slot: str) -> Optional[str]:
        row = conn.execute("SELECT sha256 FROM site_media WHERE slot = ?", (slot,)).fetchone()
        if not row:
            return None
        return f"/media/{urllib.parse.quote(slot, safe=':')}?v={row['sha256'][:10]}"

    def access_state(self, user_row: Any) -> str:
        if not user_row:
            return "suspended"
        role = user_row["role"] if isinstance(user_row, sqlite3.Row) else user_row.get("role")
        if role == "admin":
            return "ok"
        st = user_row["approval_status"] if isinstance(user_row, sqlite3.Row) else user_row.get("approval_status")
        if st in ("suspended", "rejected"):
            return "suspended"
        if role == "teacher":
            return "ok"
        if st == "pending":
            return "pending"
        exp = user_row["access_expires_at"] if isinstance(user_row, sqlite3.Row) else user_row.get("access_expires_at")
        if exp:
            exp_dt = parse_utc_iso(exp)
            now_dt = datetime.datetime.now(datetime.timezone.utc)
            if exp_dt is not None and exp_dt <= now_dt:
                is_trial = bool(user_row["is_trial"] if isinstance(user_row, sqlite3.Row) else user_row.get("is_trial"))
                return "trial_expired" if is_trial else "access_expired"
        return "ok"

    def register_user(
        self,
        email: Any,
        password: Any,
        full_name: Any,
        role: Any = "parent",
        first_child_name: Any = None,
        first_child_age: int = 4,
        first_child_avatar: Any = "capybara",
        phone: Any = "",
        auto_approve: bool = False,
        allow_trial: bool = True,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        email_clean = clean_str(email, 120).lower()
        name_clean = clean_str(full_name, 80)
        phone_clean = clean_str(phone, 30)
        if not email_clean or "@" not in email_clean or "." not in email_clean.split("@")[-1]:
            return None, "Email không hợp lệ. Vui lòng nhập đúng định dạng email."
        if len(name_clean) < 2:
            return None, "Họ tên cần từ 2 đến 80 ký tự."
        if not isinstance(password, str) or len(password) < 6 or len(password) > 100:
            return None, "Mật khẩu cần từ 6 đến 100 ký tự."
        if role not in ("parent", "teacher"):
            role = "parent"
        if first_child_age not in VALID_AGES:
            first_child_age = 4
        if first_child_avatar not in VALID_AVATARS:
            first_child_avatar = "capybara"

        child_name = clean_str(first_child_name, 40) or "Bé Yêu"
        norm_email = normalize_email_for_trial(email_clean)
        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now = now_dt.isoformat()

        cfg = self.get_site_config()
        trial_cfg = cfg.get("trial", {})
        trial_enabled = bool(allow_trial and trial_cfg.get("enabled", True))
        trial_days = max(0, min(60, int(trial_cfg.get("days", 3) or 0)))

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            grant_trial = False
            access_expires_at: Optional[str] = None
            is_trial_int = 0
            trial_used_int = 0

            if auto_approve:
                status_val = "approved"
                approved_at = now
            elif trial_enabled and trial_days > 0:
                already = conn.execute(
                    "SELECT 1 FROM trial_registry WHERE normalized_email = ?",
                    (norm_email,),
                ).fetchone()
                if not already:
                    grant_trial = True
                    status_val = "approved"
                    approved_at = now
                    is_trial_int = 1
                    trial_used_int = 1
                    access_expires_at = (now_dt + datetime.timedelta(days=trial_days)).isoformat()
                else:
                    status_val = "pending"
                    approved_at = None
                    trial_used_int = 1
            else:
                status_val = "pending"
                approved_at = None

            cur = conn.execute(
                """INSERT INTO users
                   (email, full_name, phone, role, approval_status, access_expires_at, approved_at,
                    is_trial, trial_used, normalized_email, admin_note, password_hash, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    email_clean,
                    name_clean,
                    phone_clean,
                    role,
                    status_val,
                    access_expires_at,
                    approved_at,
                    is_trial_int,
                    trial_used_int,
                    norm_email,
                    f"Dùng thử miễn phí {trial_days} ngày" if grant_trial else "",
                    hash_password(password),
                    now,
                ),
            )
            user_id = cur.lastrowid

            if grant_trial:
                conn.execute(
                    "INSERT OR IGNORE INTO trial_registry (normalized_email, first_user_id, granted_at) VALUES (?, ?, ?)",
                    (norm_email, user_id, now),
                )

            cid = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, bonus_points, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, 0, 0, 1, ?, ?)""",
                (
                    user_id,
                    child_name,
                    first_child_age,
                    default_class_for_age(first_child_age),
                    first_child_avatar,
                    today_local_str(),
                    now,
                ),
            ).lastrowid
            conn.execute(
                "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                (cid, ALL_STICKER_IDS[0], now),
            )
            conn.execute("COMMIT")
            user_out = {
                "id": user_id,
                "email": email_clean,
                "full_name": name_clean,
                "phone": phone_clean,
                "role": role,
                "approval_status": status_val,
                "access_expires_at": access_expires_at,
                "is_trial": bool(is_trial_int),
                "trial_used": bool(trial_used_int),
                "trial_days": trial_days if grant_trial else 0,
                "has_user_bg": False,
                "user_bg_url": None,
                "has_user_avatar": False,
                "user_avatar_url": None,
                "created_at": now,
            }
            user_out["access_state"] = self.access_state(user_out)
            return user_out, None
        except sqlite3.IntegrityError:
            conn.execute("ROLLBACK")
            return None, "Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác."
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def authenticate_user_detailed(
        self, email: Any, password: Any
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
        email_clean = clean_str(email, 120).lower()
        if not email_clean or not isinstance(password, str) or not password or len(password) > 100:
            return None, "invalid", "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT id, email, full_name, phone, role, approval_status, access_expires_at,
                          is_trial, trial_used, plan_code, plan_label, screen_time_override_min,
                          last_login_at, password_hash, created_at
                   FROM users WHERE email = ?""",
                (email_clean,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None, "invalid", "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
            state = self.access_state(row)
            if state == "pending":
                return None, "pending", "Tài khoản của bạn đang chờ Cô Trang duyệt hoặc hoàn tất chuyển khoản VietQR để mở khóa nhé!"
            if state == "suspended":
                return None, "suspended", "Tài khoản này đang tạm khóa. Vui lòng liên hệ Zalo Vuihoccungcon để được hỗ trợ."
            if state == "trial_expired":
                exp_date = (row["access_expires_at"] or "")[:10]
                return None, "trial_expired", f"Thời gian dùng thử miễn phí đã kết thúc ({exp_date}). Vui lòng nâng cấp gói học để tiếp tục mở khóa toàn bộ 128 trò chơi!"
            if state == "access_expired":
                exp_date = (row["access_expires_at"] or "")[:10]
                return None, "expired", f"Thời hạn học của tài khoản đã hết ({exp_date}). Vui lòng gia hạn gói học để tiếp tục!"
            bg_url = self._media_url_from_conn(conn, f"user_bg:{row['id']}")
            av_url = self._media_url_from_conn(conn, f"user_avatar:{row['id']}")
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "phone": row["phone"],
                "role": row["role"],
                "approval_status": row["approval_status"],
                "access_expires_at": row["access_expires_at"],
                "is_trial": bool(row["is_trial"]),
                "trial_used": bool(row["trial_used"]),
                "plan_code": row["plan_code"] or "",
                "plan_label": row["plan_label"] or "",
                "screen_time_override_min": row["screen_time_override_min"],
                "last_login_at": row["last_login_at"],
                "access_state": state,
                "has_user_bg": bool(bg_url),
                "user_bg_url": bg_url,
                "has_user_avatar": bool(av_url),
                "user_avatar_url": av_url,
                "created_at": row["created_at"],
            }, None, None
        finally:
            conn.close()

    def authenticate_user(self, email: Any, password: Any) -> Optional[Dict[str, Any]]:
        user, _, _ = self.authenticate_user_detailed(email, password)
        return user

    def login_create_session(
        self, email: Any, password: Any
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str], Optional[str]]:
        """Verify password and atomically issue session inside BEGIN IMMEDIATE,
        rechecking password_hash & active status to eliminate concurrent reset races."""
        email_clean = clean_str(email, 120).lower()
        if not email_clean or not isinstance(password, str) or not password or len(password) > 100:
            return None, None, "invalid", "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
        conn = self.connect()
        try:
            row = conn.execute("SELECT id, password_hash FROM users WHERE email = ?", (email_clean,)).fetchone()
        finally:
            conn.close()
        if not row or not verify_password(password, row["password_hash"]):
            return None, None, "invalid", "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại."
        verified_hash = row["password_hash"]
        uid = int(row["id"])

        raw_token = secrets.token_urlsafe(32)
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now.isoformat()
        expires = now + datetime.timedelta(days=SESSION_TTL_DAYS)
        conn2 = self.connect(immediate=True)
        try:
            conn2.execute("BEGIN IMMEDIATE")
            fresh = conn2.execute(
                """SELECT id, email, full_name, phone, role, approval_status, access_expires_at,
                          is_trial, trial_used, plan_code, plan_label, screen_time_override_min,
                          last_login_at, password_hash, created_at
                   FROM users WHERE id = ?""",
                (uid,),
            ).fetchone()
            if not fresh or not hmac.compare_digest(fresh["password_hash"], verified_hash):
                conn2.execute("ROLLBACK")
                return None, None, "invalid", "Mật khẩu vừa được thay đổi. Vui lòng đăng nhập lại bằng mật khẩu mới."
            state = self.access_state(fresh)
            if state == "pending":
                conn2.execute("ROLLBACK")
                return None, None, "pending", "Tài khoản của bạn đang chờ Cô Trang duyệt hoặc hoàn tất chuyển khoản VietQR để mở khóa nhé!"
            if state == "suspended":
                conn2.execute("ROLLBACK")
                return None, None, "suspended", "Tài khoản này đang tạm khóa. Vui lòng liên hệ Zalo Vuihoccungcon để được hỗ trợ."
            if state == "trial_expired":
                exp_date = (fresh["access_expires_at"] or "")[:10]
                conn2.execute("ROLLBACK")
                return None, None, "trial_expired", f"Thời gian dùng thử miễn phí đã kết thúc ({exp_date}). Vui lòng nâng cấp gói học để tiếp tục mở khóa toàn bộ 260 trò chơi!"
            if state == "access_expired":
                exp_date = (fresh["access_expires_at"] or "")[:10]
                conn2.execute("ROLLBACK")
                return None, None, "expired", f"Thời hạn học của tài khoản đã hết ({exp_date}). Vui lòng gia hạn gói học để tiếp tục!"
            conn2.execute("DELETE FROM sessions WHERE expires_at < ?", (now_iso,))
            conn2.execute(
                "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                (hash_token(raw_token), uid, now_iso, expires.isoformat()),
            )
            conn2.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now_iso, uid))
            bg_url = self._media_url_from_conn(conn2, f"user_bg:{uid}")
            av_url = self._media_url_from_conn(conn2, f"user_avatar:{uid}")
            conn2.execute("COMMIT")
            user_dict = {
                "id": fresh["id"],
                "email": fresh["email"],
                "full_name": fresh["full_name"],
                "phone": fresh["phone"],
                "role": fresh["role"],
                "approval_status": fresh["approval_status"],
                "access_expires_at": fresh["access_expires_at"],
                "is_trial": bool(fresh["is_trial"]),
                "trial_used": bool(fresh["trial_used"]),
                "plan_code": fresh["plan_code"] or "",
                "plan_label": fresh["plan_label"] or "",
                "screen_time_override_min": fresh["screen_time_override_min"],
                "last_login_at": now_iso,
                "access_state": state,
                "has_user_bg": bool(bg_url),
                "user_bg_url": bg_url,
                "has_user_avatar": bool(av_url),
                "user_avatar_url": av_url,
                "created_at": fresh["created_at"],
            }
            return user_dict, raw_token, None, None
        except Exception:
            conn2.execute("ROLLBACK")
            raise
        finally:
            conn2.close()

    def create_session(self, user_id: int) -> str:
        raw_token = secrets.token_urlsafe(32)
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        expires = now + datetime.timedelta(days=SESSION_TTL_DAYS)
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now.isoformat(),))
                conn.execute(
                    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                    (hash_token(raw_token), user_id, now.isoformat(), expires.isoformat()),
                )
                conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now.isoformat(), user_id))
        finally:
            conn.close()
        return raw_token

    def get_user_by_session(self, raw_token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not raw_token or len(raw_token) > 128:
            return None
        t_hash = hash_token(raw_token)
        now_dt = datetime.datetime.now(datetime.timezone.utc)
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status, u.access_expires_at,
                          u.is_trial, u.trial_used, u.plan_code, u.plan_label, u.screen_time_override_min,
                          u.last_login_at, u.created_at, s.expires_at
                   FROM sessions s
                   JOIN users u ON u.id = s.user_id
                   WHERE s.token_hash = ?""",
                (t_hash,),
            ).fetchone()
            if not row:
                return None
            sess_exp = parse_utc_iso(row["expires_at"])
            state = self.access_state(row)
            # Only destroy the session when the session token itself expired or Admin suspended/rejected the account.
            # For trial_expired / access_expired, keep the session so /api/auth/me & APIs return 403 + checkout_token!
            if (sess_exp is not None and sess_exp <= now_dt) or state == "suspended":
                with conn:
                    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (t_hash,))
                return None
            bg_url = self._media_url_from_conn(conn, f"user_bg:{row['id']}")
            av_url = self._media_url_from_conn(conn, f"user_avatar:{row['id']}")
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "phone": row["phone"],
                "role": row["role"],
                "approval_status": row["approval_status"],
                "access_expires_at": row["access_expires_at"],
                "is_trial": bool(row["is_trial"]),
                "trial_used": bool(row["trial_used"]),
                "plan_code": row["plan_code"] or "",
                "plan_label": row["plan_label"] or "",
                "screen_time_override_min": row["screen_time_override_min"],
                "last_login_at": row["last_login_at"],
                "access_state": state,
                "has_user_bg": bool(bg_url),
                "user_bg_url": bg_url,
                "has_user_avatar": bool(av_url),
                "user_avatar_url": av_url,
                "created_at": row["created_at"],
            }
        finally:
            conn.close()

    # ---------- Admin Approval, Trial, Per-Account Media, Pro CRM & Audit Log ----------

    def _log_audit(
        self,
        conn: sqlite3.Connection,
        admin_id: int,
        target_user_id: Optional[int],
        action: str,
        detail: Optional[Dict[str, Any]] = None,
        ip: str = "",
    ) -> None:
        safe_detail = {}
        if isinstance(detail, dict):
            for k, v in detail.items():
                if "pass" in str(k).lower() or "secret" in str(k).lower() or "token" in str(k).lower():
                    continue
                safe_detail[str(k)] = v
        conn.execute(
            """INSERT INTO admin_audit_logs (admin_id, target_user_id, action, detail_json, ip, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                admin_id,
                target_user_id,
                clean_str(action, 60),
                json.dumps(safe_detail, ensure_ascii=False)[:1500],
                clean_str(ip, 64),
                utc_now_iso(),
            ),
        )

    def admin_list_users(self) -> Dict[str, Any]:
        conn = self.connect()
        try:
            now_dt = datetime.datetime.now(datetime.timezone.utc)
            rows = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status,
                          u.access_expires_at, u.approved_at, u.admin_note, u.is_trial, u.trial_used,
                          u.plan_code, u.plan_label, u.screen_time_override_min, u.last_login_at, u.updated_at, u.created_at,
                          (SELECT GROUP_CONCAT(c.name || ' (' || c.age || 't)', ', ') FROM children c WHERE c.user_id = u.id) AS children_summary,
                          (SELECT COUNT(*) FROM children c WHERE c.user_id = u.id) AS children_count,
                          (SELECT COALESCE(SUM(c.stars), 0) FROM children c WHERE c.user_id = u.id) AS total_stars,
                          (SELECT COUNT(*) FROM play_history ph JOIN children c2 ON c2.id = ph.child_id WHERE c2.user_id = u.id) AS total_plays,
                          (SELECT COUNT(*) FROM payment_orders po WHERE po.user_id = u.id AND po.status = 'paid') AS paid_orders_count,
                          (SELECT COALESCE(SUM(po.amount), 0) FROM payment_orders po WHERE po.user_id = u.id AND po.status = 'paid') AS paid_total_vnd
                   FROM users u
                   ORDER BY
                     CASE WHEN u.approval_status = 'pending' THEN 0
                          WHEN u.role = 'teacher' THEN 2
                          WHEN u.role = 'admin' THEN 3
                          ELSE 1 END ASC,
                     u.created_at DESC"""
            ).fetchall()
            child_rows = conn.execute(
                "SELECT id, user_id, name, age, class_name, avatar, stars, bonus_points FROM children ORDER BY id ASC"
            ).fetchall()
            media_rows = conn.execute(
                "SELECT slot, sha256 FROM site_media WHERE slot LIKE 'user_%' OR slot LIKE 'child_%'"
            ).fetchall()
            media_lookup = {
                r["slot"]: f"/media/{urllib.parse.quote(r['slot'], safe=':')}?v={r['sha256'][:10]}"
                for r in media_rows
            }
            children_by_user: Dict[int, List[Dict[str, Any]]] = {}
            for cr in child_rows:
                cd = dict(cr)
                cd["avatar_url"] = media_lookup.get(f"child_avatar:{cd['id']}")
                cd["rank"] = get_rank_info(cd.get("bonus_points", 0))
                children_by_user.setdefault(cd["user_id"], []).append(cd)

            users = []
            stats = {
                "pending": 0,
                "trial": 0,
                "active": 0,
                "expired": 0,
                "suspended": 0,
                "expiring_soon": 0,
                "lifetime": 0,
                "total": 0,
            }
            for r in rows:
                d = dict(r)
                state = self.access_state(r)
                is_expired = state in ("trial_expired", "access_expired")
                d["is_trial"] = bool(d.get("is_trial"))
                d["trial_used"] = bool(d.get("trial_used"))
                d["plan_code"] = d.get("plan_code") or ""
                d["plan_label"] = d.get("plan_label") or ""
                d["access_state"] = state
                d["is_expired"] = is_expired
                exp_dt = parse_utc_iso(d.get("access_expires_at"))
                days_rem: Optional[int] = None
                if exp_dt is not None:
                    days_rem = int(math.ceil((exp_dt - now_dt).total_seconds() / 86400.0))
                d["days_remaining"] = days_rem
                d["is_lifetime"] = bool(
                    d["role"] not in ("admin", "teacher")
                    and d["approval_status"] == "approved"
                    and d["access_expires_at"] is None
                    and state == "ok"
                )
                d["expiring_soon"] = bool(
                    d["role"] not in ("admin", "teacher")
                    and state == "ok"
                    and days_rem is not None
                    and 0 < days_rem <= 7
                )
                d["user_bg_url"] = media_lookup.get(f"user_bg:{d['id']}")
                d["user_avatar_url"] = media_lookup.get(f"user_avatar:{d['id']}")
                d["children"] = children_by_user.get(d["id"], [])
                if d["role"] not in ("admin", "teacher"):
                    stats["total"] += 1
                    if state == "pending":
                        stats["pending"] += 1
                    elif state == "suspended":
                        stats["suspended"] += 1
                    elif is_expired:
                        stats["expired"] += 1
                    elif d["is_trial"]:
                        stats["trial"] += 1
                        stats["active"] += 1
                    else:
                        stats["active"] += 1
                    if d["expiring_soon"]:
                        stats["expiring_soon"] += 1
                    if d["is_lifetime"]:
                        stats["lifetime"] += 1
                users.append(d)
            return {"stats": stats, "users": users}
        finally:
            conn.close()

    def admin_update_user_access(
        self,
        admin_id: int,
        target_user_id: int,
        action: str,
        plan: Optional[str] = None,
        custom_days: Optional[int] = None,
        custom_date: Optional[str] = None,
        note: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if action not in ("approve", "extend", "grant_trial", "revoke", "suspend", "reject"):
            return None, "Hành động quản trị không hợp lệ."

        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        plan_days = {"3d": 3, "7d": 7, "1m": 30, "3m": 90, "6m": 180, "1y": 365}

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy tài khoản người dùng."
            if target["role"] == "admin":
                conn.execute("ROLLBACK")
                return None, "Không thể thay đổi trạng thái của tài khoản Quản trị viên."

            note_clean = clean_str(note, 200) if note is not None else target["admin_note"]

            if action in ("suspend", "reject"):
                new_status = "suspended" if action == "suspend" else "rejected"
                conn.execute(
                    "UPDATE users SET approval_status = ?, admin_note = ? WHERE id = ?",
                    (new_status, note_clean, target_user_id),
                )
                conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_user_id,))
                conn.execute("DELETE FROM checkout_tokens WHERE user_id = ?", (target_user_id,))
            elif action == "revoke":
                # Immediately expire access and mark revoked so instant24h cannot restore access without payment
                past_iso = (now_dt - datetime.timedelta(seconds=5)).isoformat()
                conn.execute(
                    "UPDATE users SET approval_status = 'approved', access_revoked = 1, access_expires_at = ?, admin_note = ? WHERE id = ?",
                    (past_iso, note_clean or "Admin thu hồi thời hạn học", target_user_id),
                )
            elif action == "grant_trial":
                # Never overwrite active paid or lifetime access with a shorter trial
                cur_exp_dt = parse_utc_iso(target["access_expires_at"])
                has_active_paid = (
                    target["approval_status"] == "approved"
                    and not target["is_trial"]
                    and (target["access_expires_at"] is None or (cur_exp_dt is not None and cur_exp_dt > now_dt))
                )
                if has_active_paid:
                    conn.execute("ROLLBACK")
                    return None, "Tài khoản này đang có gói trả phí còn hạn, không thể ghi đè bằng gói dùng thử."
                cfg_days = int(self.get_site_config().get("trial", {}).get("days", 3) or 3)
                days_n = max(1, min(60, int(custom_days) if custom_days is not None else cfg_days))
                new_exp = (now_dt + datetime.timedelta(days=days_n)).isoformat()
                conn.execute(
                    """UPDATE users
                       SET approval_status = 'approved',
                           is_trial = 1,
                           trial_used = 1,
                           access_revoked = 0,
                           access_expires_at = ?,
                           approved_by = ?,
                           approved_at = ?,
                           admin_note = ?
                       WHERE id = ?""",
                    (new_exp, admin_id, now_iso, note_clean or f"Admin tặng dùng thử {days_n} ngày", target_user_id),
                )
            else:
                # approve or extend (paid access -> clears is_trial)
                base_dt = now_dt
                if action == "extend" and not target["is_trial"] and target["access_expires_at"]:
                    parsed_exp = parse_utc_iso(target["access_expires_at"])
                    if parsed_exp and parsed_exp > now_dt:
                        base_dt = parsed_exp

                new_exp: Optional[str] = None
                if plan == "unlimited":
                    new_exp = None
                elif plan == "custom_date":
                    if not custom_date:
                        conn.execute("ROLLBACK")
                        return None, "Vui lòng chọn ngày hết hạn hợp lệ (YYYY-MM-DD)."
                    try:
                        d_obj = datetime.date.fromisoformat(clean_str(custom_date, 20)[:10])
                        exp_dt = datetime.datetime(d_obj.year, d_obj.month, d_obj.day, 23, 59, 59, tzinfo=datetime.timezone.utc)
                        if exp_dt <= now_dt:
                            conn.execute("ROLLBACK")
                            return None, "Ngày hết hạn phải lớn hơn ngày hôm nay."
                        new_exp = exp_dt.isoformat()
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Định dạng ngày hết hạn không hợp lệ (YYYY-MM-DD)."
                elif plan == "custom_days":
                    if custom_days is None:
                        conn.execute("ROLLBACK")
                        return None, "Vui lòng nhập số ngày gia hạn hợp lệ (1–3650)."
                    days_n = int(custom_days)
                    if days_n < 1 or days_n > 3650:
                        conn.execute("ROLLBACK")
                        return None, "Số ngày gia hạn phải từ 1 đến 3650 ngày."
                    new_exp = (base_dt + datetime.timedelta(days=days_n)).isoformat()
                else:
                    days_n = plan_days.get(plan or "1m", 30)
                    new_exp = (base_dt + datetime.timedelta(days=days_n)).isoformat()

                conn.execute(
                    """UPDATE users
                       SET approval_status = 'approved',
                           is_trial = 0,
                           access_revoked = 0,
                           access_expires_at = ?,
                           approved_by = ?,
                           approved_at = ?,
                           admin_note = ?
                       WHERE id = ?""",
                    (new_exp, admin_id, now_iso, note_clean, target_user_id),
                )

            self._log_audit(
                conn,
                admin_id,
                target_user_id,
                f"access_{action}",
                {"plan": plan, "custom_days": custom_days, "custom_date": custom_date, "note": note_clean},
            )
            updated = conn.execute(
                "SELECT id, email, full_name, phone, role, approval_status, is_trial, trial_used, access_expires_at, approved_at, admin_note, created_at FROM users WHERE id = ?",
                (target_user_id,),
            ).fetchone()
            conn.execute("COMMIT")
            if action in ("suspend", "reject"):
                try:
                    import classroom_store
                    classroom_store.close_teacher_live_rooms(self, target_user_id, reason="locked")
                except Exception:
                    pass
            out = dict(updated)
            out["access_state"] = self.access_state(updated)
            return out, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_delete_user(self, admin_id: int, target_user_id: int) -> Tuple[bool, Optional[str]]:
        if admin_id == target_user_id:
            return False, "Không thể tự xóa tài khoản quản trị đang đăng nhập."
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT id, role FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return False, "Không tìm thấy tài khoản."
            if target["role"] == "admin":
                conn.execute("ROLLBACK")
                return False, "Không thể xóa tài khoản quản trị viên."
            child_ids = [r["id"] for r in conn.execute("SELECT id FROM children WHERE user_id = ?", (target_user_id,)).fetchall()]
            conn.execute("DELETE FROM site_media WHERE slot IN (?, ?)", (f"user_bg:{target_user_id}", f"user_avatar:{target_user_id}"))
            for cid in child_ids:
                conn.execute("DELETE FROM site_media WHERE slot = ?", (f"child_avatar:{cid}",))
            conn.execute("DELETE FROM users WHERE id = ?", (target_user_id,))
            self._log_audit(conn, admin_id, target_user_id, "delete_user", {"deleted_user_id": target_user_id})
            conn.execute("COMMIT")
            try:
                import classroom_store
                classroom_store.close_teacher_live_rooms(self, target_user_id, reason="locked")
            except Exception:
                pass
            return True, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_create_user(
        self,
        admin_id: int,
        payload: Dict[str, Any],
        ip: str = "",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
        """Admin creates a customer account directly with chosen plan & optional child.
        Returns (user_dict, one_time_plaintext_password, error_message)."""
        full_name = clean_str(payload.get("full_name"), 100)
        email = clean_str(payload.get("email"), 120).lower()
        phone = clean_str(payload.get("phone"), 32)
        role = clean_str(payload.get("role") or "parent", 20).lower()
        if role not in ("parent", "teacher"):
            role = "parent"
        raw_pw = payload.get("password")
        raw_pw_str = str(raw_pw).strip() if isinstance(raw_pw, str) else ""
        if len(full_name) < 2:
            return None, None, "Vui lòng nhập họ tên phụ huynh/học viên (tối thiểu 2 ký tự)."
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return None, None, "Email không hợp lệ."
        if raw_pw_str:
            if len(raw_pw_str) < 6 or len(raw_pw_str) > 100:
                return None, None, "Mật khẩu phải từ 6 đến 100 ký tự."
            final_pw = raw_pw_str
        else:
            final_pw = generate_temp_password(10)

        plan = clean_str(payload.get("plan") or "1m", 30).lower()
        plan_label = clean_str(payload.get("plan_label"), 80)
        admin_note = clean_str(payload.get("admin_note"), 300)
        child_name = clean_str(payload.get("child_name"), 60)
        try:
            child_age = int(payload.get("child_age") or 4)
        except Exception:
            child_age = 4
        if child_age not in VALID_AGES:
            child_age = 4
        st_override: Optional[int] = None
        if payload.get("screen_time_override_min") not in (None, ""):
            try:
                st_val = int(payload["screen_time_override_min"])
                if not (5 <= st_val <= 300):
                    return None, None, "Giới hạn phút/ngày riêng phải từ 5 đến 300 phút."
                st_override = st_val
            except Exception:
                return None, None, "Giới hạn phút/ngày riêng không hợp lệ."

        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        plan_days_map = {
            "trial": (3, "Dùng thử 3 ngày", True),
            "3d": (3, "Dùng thử 3 ngày", True),
            "7d": (7, "Gói 7 ngày", False),
            "1m": (30, "Gói 1 Tháng", False),
            "monthly": (30, "Gói 1 Tháng", False),
            "3m": (90, "Gói 3 Tháng", False),
            "6m": (180, "Gói 6 Tháng", False),
            "1y": (365, "Gói 1 Năm", False),
            "yearly": (365, "Gói 1 Năm", False),
        }

        approval_status = "approved"
        is_trial = 0
        trial_used = 0
        expires_iso: Optional[str] = None
        plan_code = plan
        if plan == "pending":
            approval_status = "pending"
            plan_label = plan_label or "Chờ kích hoạt"
        elif plan == "lifetime":
            expires_iso = None
            plan_code = "lifetime"
            plan_label = plan_label or "Gói Vĩnh Viễn"
        elif plan == "custom_days":
            try:
                days_n = int(payload.get("custom_days"))
                if not (1 <= days_n <= 3650):
                    return None, None, "Số ngày tùy chỉnh phải từ 1 đến 3650 ngày."
            except Exception:
                return None, None, "Vui lòng nhập số ngày hợp lệ."
            expires_iso = (now_dt + datetime.timedelta(days=days_n)).isoformat()
            plan_label = plan_label or f"Gói {days_n} ngày"
        elif plan == "custom_date":
            try:
                d_obj = datetime.date.fromisoformat(clean_str(payload.get("custom_date"), 20)[:10])
                exp_dt = datetime.datetime(d_obj.year, d_obj.month, d_obj.day, 23, 59, 59, tzinfo=datetime.timezone.utc)
                if exp_dt <= now_dt:
                    return None, None, "Ngày hết hạn phải lớn hơn hôm nay."
                expires_iso = exp_dt.isoformat()
            except Exception:
                return None, None, "Ngày hết hạn không hợp lệ (YYYY-MM-DD)."
            plan_label = plan_label or f"Đến {d_obj.strftime('%d/%m/%Y')}"
        else:
            days_n, default_lbl, trial_flag = plan_days_map.get(plan, (30, "Gói 1 Tháng", False))
            expires_iso = (now_dt + datetime.timedelta(days=days_n)).isoformat()
            is_trial = 1 if trial_flag else 0
            trial_used = 1 if trial_flag else 0
            plan_label = plan_label or default_lbl

        norm_email = normalize_email_for_trial(email)
        pw_hash = hash_password(final_pw)

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            exists = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
            if exists:
                conn.execute("ROLLBACK")
                return None, None, "Email này đã tồn tại trong hệ thống."

            cur = conn.execute(
                """INSERT INTO users (
                       email, normalized_email, full_name, phone, role, approval_status,
                       access_expires_at, approved_by, approved_at, admin_note,
                       is_trial, trial_used, access_revoked,
                       plan_code, plan_label, screen_time_override_min,
                       password_hash, created_at, updated_at
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)""",
                (
                    email,
                    norm_email,
                    full_name,
                    phone,
                    role,
                    approval_status,
                    expires_iso,
                    admin_id if approval_status == "approved" else None,
                    now_iso if approval_status == "approved" else None,
                    admin_note,
                    is_trial,
                    trial_used,
                    plan_code,
                    plan_label,
                    st_override,
                    pw_hash,
                    now_iso,
                    now_iso,
                ),
            )
            new_uid = int(cur.lastrowid)
            if child_name:
                conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, bonus_points, streak_days, created_at)
                       VALUES (?, ?, ?, ?, 'capybara', 0, 0, 1, ?)""",
                    (new_uid, child_name, child_age, default_class_for_age(child_age), now_iso),
                )
            self._log_audit(
                conn,
                admin_id,
                new_uid,
                "create_user",
                {"email": email, "plan": plan_code, "plan_label": plan_label, "expires_at": expires_iso},
                ip=ip,
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (new_uid,)).fetchone()
            conn.execute("COMMIT")
            out = dict(row)
            out.pop("password_hash", None)
            out["access_state"] = self.access_state(row)
            return out, final_pw, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_get_user_detail(self, target_user_id: int) -> Optional[Dict[str, Any]]:
        conn = self.connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not row:
                return None
            u = dict(row)
            u.pop("password_hash", None)
            u["is_trial"] = bool(u.get("is_trial"))
            u["trial_used"] = bool(u.get("trial_used"))
            u["access_state"] = self.access_state(row)
            u["is_expired"] = u["access_state"] in ("trial_expired", "access_expired")
            u["user_bg_url"] = self._media_url_from_conn(conn, f"user_bg:{target_user_id}")
            u["user_avatar_url"] = self._media_url_from_conn(conn, f"user_avatar:{target_user_id}")

            c_rows = conn.execute(
                """SELECT c.*,
                          (SELECT COUNT(*) FROM play_history ph WHERE ph.child_id = c.id) AS plays_count,
                          (SELECT COUNT(*) FROM certificates ct WHERE ct.child_id = c.id) AS certs_count
                   FROM children c WHERE c.user_id = ? ORDER BY c.id ASC""",
                (target_user_id,),
            ).fetchall()
            children = []
            for cr in c_rows:
                cd = dict(cr)
                cd["avatar_url"] = self._media_url_from_conn(conn, f"child_avatar:{cd['id']}")
                cd["rank"] = get_rank_info(cd.get("bonus_points", 0))
                children.append(cd)

            orders = [
                dict(r)
                for r in conn.execute(
                    """SELECT id, code, plan, amount, plan_days, status, payer_note, admin_note, paid_at, created_at
                       FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 25""",
                    (target_user_id,),
                ).fetchall()
            ]
            plays = [
                dict(r)
                for r in conn.execute(
                    """SELECT ph.id, c.name AS child_name, ph.topic_id, ph.game_id, ph.game_title,
                              ph.score, ph.total, ph.flowers, ph.played_at
                       FROM play_history ph
                       JOIN children c ON c.id = ph.child_id
                       WHERE c.user_id = ?
                       ORDER BY ph.played_at DESC LIMIT 25""",
                    (target_user_id,),
                ).fetchall()
            ]
            audit_rows = conn.execute(
                """SELECT a.id, a.admin_id, u2.full_name AS admin_name, a.action, a.detail_json, a.ip, a.created_at
                   FROM admin_audit_logs a
                   LEFT JOIN users u2 ON u2.id = a.admin_id
                   WHERE a.target_user_id = ?
                   ORDER BY a.created_at DESC LIMIT 30""",
                (target_user_id,),
            ).fetchall()
            audit_logs = []
            for ar in audit_rows:
                ad = dict(ar)
                try:
                    ad["detail"] = json.loads(ad.get("detail_json") or "{}")
                except Exception:
                    ad["detail"] = {}
                audit_logs.append(ad)
            return {
                "user": u,
                "children": children,
                "orders": orders,
                "plays": plays,
                "audit_logs": audit_logs,
            }
        finally:
            conn.close()

    def admin_update_user_profile(
        self,
        admin_id: int,
        target_user_id: int,
        payload: Dict[str, Any],
        ip: str = "",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        """Update customer profile, contact info, package metadata, screen-time override, and optional expiry."""
        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy tài khoản người dùng."
            is_target_admin = target["role"] == "admin"

            updates: Dict[str, Any] = {}
            audit_diff: Dict[str, Any] = {}

            if "full_name" in payload and payload["full_name"] is not None:
                fn = clean_str(payload["full_name"], 100)
                if len(fn) < 2:
                    conn.execute("ROLLBACK")
                    return None, "Họ tên phải có ít nhất 2 ký tự."
                updates["full_name"] = fn
                audit_diff["full_name"] = fn

            if "email" in payload and payload["email"] is not None:
                em = clean_str(payload["email"], 120).lower()
                if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", em):
                    conn.execute("ROLLBACK")
                    return None, "Định dạng email không hợp lệ."
                dup = conn.execute(
                    "SELECT id FROM users WHERE lower(email) = ? AND id != ?",
                    (em, target_user_id),
                ).fetchone()
                if dup:
                    conn.execute("ROLLBACK")
                    return None, "Email này đã được tài khoản khác sử dụng."
                updates["email"] = em
                updates["normalized_email"] = normalize_email_for_trial(em)
                audit_diff["email"] = em

            if "phone" in payload and payload["phone"] is not None:
                ph = clean_str(payload["phone"], 32)
                updates["phone"] = ph
                audit_diff["phone"] = ph

            if "admin_note" in payload and payload["admin_note"] is not None:
                note = clean_str(payload["admin_note"], 300)
                updates["admin_note"] = note
                audit_diff["admin_note"] = note

            if "role" in payload and payload["role"] is not None and not is_target_admin:
                new_role = clean_str(payload["role"], 20).lower()
                if new_role not in ("parent", "teacher"):
                    conn.execute("ROLLBACK")
                    return None, "Vai trò khách hàng chỉ có thể là Phụ huynh (parent) hoặc Giáo viên (teacher)."
                updates["role"] = new_role
                audit_diff["role"] = new_role

            if "plan_code" in payload and payload["plan_code"] is not None and not is_target_admin:
                pc = clean_str(payload["plan_code"], 32).lower()
                updates["plan_code"] = pc
                audit_diff["plan_code"] = pc

            if "plan_label" in payload and payload["plan_label"] is not None and not is_target_admin:
                pl = clean_str(payload["plan_label"], 80)
                updates["plan_label"] = pl
                audit_diff["plan_label"] = pl

            if "screen_time_override_min" in payload:
                raw_st = payload["screen_time_override_min"]
                if raw_st in (None, "", 0, "0"):
                    updates["screen_time_override_min"] = None
                    audit_diff["screen_time_override_min"] = None
                else:
                    try:
                        st_n = int(raw_st)
                        if not (5 <= st_n <= 300):
                            conn.execute("ROLLBACK")
                            return None, "Giới hạn phút học riêng phải từ 5 đến 300 phút (hoặc để trống)."
                        updates["screen_time_override_min"] = st_n
                        audit_diff["screen_time_override_min"] = st_n
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Giới hạn phút học không hợp lệ."

            # Optional package / expiry adjustment in the same edit modal (non-admin only)
            plan_action = clean_str(payload.get("plan_action") or "", 30).lower()
            if plan_action and plan_action != "keep":
                if is_target_admin:
                    conn.execute("ROLLBACK")
                    return None, "Không thể đổi trạng thái gói của tài khoản Quản trị viên."
                if plan_action == "lifetime":
                    updates.update(
                        {
                            "approval_status": "approved",
                            "is_trial": 0,
                            "access_revoked": 0,
                            "access_expires_at": None,
                            "approved_by": admin_id,
                            "approved_at": now_iso,
                        }
                    )
                    if not updates.get("plan_label"):
                        updates["plan_label"] = "Gói Vĩnh Viễn"
                    if not updates.get("plan_code"):
                        updates["plan_code"] = "lifetime"
                    audit_diff["plan_action"] = "lifetime"
                elif plan_action == "extend_days":
                    try:
                        add_days = int(payload.get("extend_days"))
                        if not (1 <= add_days <= 3650):
                            conn.execute("ROLLBACK")
                            return None, "Số ngày cộng thêm phải từ 1 đến 3650."
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Số ngày cộng thêm không hợp lệ."
                    cur_exp = parse_utc_iso(target["access_expires_at"])
                    base_dt = cur_exp if (cur_exp is not None and cur_exp > now_dt) else now_dt
                    new_exp = (base_dt + datetime.timedelta(days=add_days)).isoformat()
                    updates.update(
                        {
                            "approval_status": "approved",
                            "is_trial": 0,
                            "access_revoked": 0,
                            "access_expires_at": new_exp,
                            "approved_by": admin_id,
                            "approved_at": now_iso,
                        }
                    )
                    audit_diff["plan_action"] = f"+{add_days}d"
                    audit_diff["access_expires_at"] = new_exp
                elif plan_action == "set_date":
                    try:
                        d_obj = datetime.date.fromisoformat(clean_str(payload.get("custom_date"), 20)[:10])
                        exp_dt = datetime.datetime(d_obj.year, d_obj.month, d_obj.day, 23, 59, 59, tzinfo=datetime.timezone.utc)
                        if exp_dt <= now_dt:
                            conn.execute("ROLLBACK")
                            return None, "Ngày hết hạn phải lớn hơn hôm nay."
                        new_exp = exp_dt.isoformat()
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Ngày hết hạn không hợp lệ (YYYY-MM-DD)."
                    updates.update(
                        {
                            "approval_status": "approved",
                            "is_trial": 0,
                            "access_revoked": 0,
                            "access_expires_at": new_exp,
                            "approved_by": admin_id,
                            "approved_at": now_iso,
                        }
                    )
                    audit_diff["plan_action"] = "set_date"
                    audit_diff["access_expires_at"] = new_exp
                elif plan_action == "suspend":
                    updates["approval_status"] = "suspended"
                    conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_user_id,))
                    conn.execute("DELETE FROM checkout_tokens WHERE user_id = ?", (target_user_id,))
                    audit_diff["plan_action"] = "suspend"
                elif plan_action == "activate":
                    updates["approval_status"] = "approved"
                    updates["access_revoked"] = 0
                    audit_diff["plan_action"] = "activate"

            if not updates:
                conn.execute("ROLLBACK")
                return None, "Không có thông tin nào thay đổi."

            updates["updated_at"] = now_iso
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            vals = list(updates.values()) + [target_user_id]
            conn.execute(f"UPDATE users SET {set_clause} WHERE id = ?", vals)
            self._log_audit(conn, admin_id, target_user_id, "update_profile", audit_diff, ip=ip)
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            conn.execute("COMMIT")
            out = dict(updated)
            out.pop("password_hash", None)
            out["access_state"] = self.access_state(updated)
            return out, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_reset_user_password(
        self,
        admin_id: int,
        target_user_id: int,
        new_password: str = "",
        ip: str = "",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
        """Reset a customer's password, revoke all active sessions, and log audit (never logging plaintext pw)."""
        raw_pw = str(new_password or "").strip()
        if raw_pw:
            if len(raw_pw) < 6 or len(raw_pw) > 100:
                return None, None, "Mật khẩu mới phải từ 6 đến 100 ký tự."
            final_pw = raw_pw
            mode = "custom"
        else:
            final_pw = generate_temp_password(10)
            mode = "generated"

        pw_hash = hash_password(final_pw)
        now_iso = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return None, None, "Không tìm thấy tài khoản khách hàng."
            if target["role"] == "admin":
                conn.execute("ROLLBACK")
                return None, None, "Không dùng tính năng này để đổi mật khẩu Quản trị viên."

            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (pw_hash, now_iso, target_user_id),
            )
            cur = conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_user_id,))
            conn.execute("DELETE FROM checkout_tokens WHERE user_id = ?", (target_user_id,))
            revoked_sessions = cur.rowcount or 0
            self._log_audit(
                conn,
                admin_id,
                target_user_id,
                "reset_password",
                {"mode": mode, "revoked_sessions": revoked_sessions},
                ip=ip,
            )
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (target_user_id,)).fetchone()
            conn.execute("COMMIT")
            out = dict(updated)
            out.pop("password_hash", None)
            out["access_state"] = self.access_state(updated)
            return out, final_pw, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_manage_child(
        self,
        admin_id: int,
        target_user_id: int,
        action: str,
        child_id: Optional[int] = None,
        payload: Optional[Dict[str, Any]] = None,
        ip: str = "",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        payload = payload or {}
        now_iso = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            target = conn.execute("SELECT id FROM users WHERE id = ?", (target_user_id,)).fetchone()
            if not target:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy tài khoản khách hàng."
            if action == "create":
                cnt = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (target_user_id,)).fetchone()["c"]
                if cnt >= 12:
                    conn.execute("ROLLBACK")
                    return None, "Tài khoản này đã đạt tối đa 12 hồ sơ bé."
                name = clean_str(payload.get("name"), 60)
                if len(name) < 1:
                    conn.execute("ROLLBACK")
                    return None, "Vui lòng nhập tên bé."
                try:
                    age = int(payload.get("age") or 4)
                except Exception:
                    age = 4
                if age not in VALID_AGES:
                    conn.execute("ROLLBACK")
                    return None, "Độ tuổi bé phải từ 2 đến 6 tuổi."
                cls_name = clean_str(payload.get("class_name"), 60) or default_class_for_age(age)
                avatar = clean_str(payload.get("avatar") or "capybara", 30)
                cur = conn.execute(
                    """INSERT INTO children (user_id, name, age, class_name, avatar, stars, bonus_points, streak_days, created_at)
                       VALUES (?, ?, ?, ?, ?, 0, 0, 1, ?)""",
                    (target_user_id, name, age, cls_name, avatar, now_iso),
                )
                cid = int(cur.lastrowid)
                self._log_audit(conn, admin_id, target_user_id, "admin_create_child", {"child_id": cid, "name": name, "age": age}, ip=ip)
                row = conn.execute("SELECT * FROM children WHERE id = ?", (cid,)).fetchone()
                conn.execute("COMMIT")
                return dict(row), None
            elif action == "update":
                if not child_id:
                    conn.execute("ROLLBACK")
                    return None, "Thiếu mã hồ sơ bé."
                row = conn.execute("SELECT * FROM children WHERE id = ? AND user_id = ?", (child_id, target_user_id)).fetchone()
                if not row:
                    conn.execute("ROLLBACK")
                    return None, "Không tìm thấy hồ sơ bé của tài khoản này."
                name = clean_str(payload.get("name"), 60) if payload.get("name") is not None else row["name"]
                if len(name) < 1:
                    conn.execute("ROLLBACK")
                    return None, "Tên bé không được để trống."
                age = row["age"]
                if payload.get("age") is not None:
                    try:
                        age = int(payload["age"])
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Tuổi bé không hợp lệ."
                    if age not in VALID_AGES:
                        conn.execute("ROLLBACK")
                        return None, "Độ tuổi bé phải từ 2 đến 6 tuổi."
                cls_name = clean_str(payload.get("class_name"), 60) if payload.get("class_name") is not None else row["class_name"]
                conn.execute(
                    "UPDATE children SET name = ?, age = ?, class_name = ? WHERE id = ?",
                    (name, age, cls_name or default_class_for_age(age), child_id),
                )
                self._log_audit(conn, admin_id, target_user_id, "admin_update_child", {"child_id": child_id, "name": name, "age": age}, ip=ip)
                updated = conn.execute("SELECT * FROM children WHERE id = ?", (child_id,)).fetchone()
                conn.execute("COMMIT")
                return dict(updated), None
            elif action == "delete":
                if not child_id:
                    conn.execute("ROLLBACK")
                    return None, "Thiếu mã hồ sơ bé."
                row = conn.execute("SELECT id, name FROM children WHERE id = ? AND user_id = ?", (child_id, target_user_id)).fetchone()
                if not row:
                    conn.execute("ROLLBACK")
                    return None, "Không tìm thấy hồ sơ bé."
                conn.execute("DELETE FROM site_media WHERE slot = ?", (f"child_avatar:{child_id}",))
                conn.execute("DELETE FROM children WHERE id = ?", (child_id,))
                self._log_audit(conn, admin_id, target_user_id, "admin_delete_child", {"child_id": child_id, "name": row["name"]}, ip=ip)
                conn.execute("COMMIT")
                return {"deleted_child_id": child_id}, None
            conn.execute("ROLLBACK")
            return None, "Hành động hồ sơ bé không hợp lệ."
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_export_users_csv(self) -> bytes:
        data = self.admin_list_users()
        buf = io.StringIO()
        writer = csv.writer(buf, quoting=csv.QUOTE_ALL)
        writer.writerow([
            "ID", "Họ tên", "Email", "SĐT / Zalo", "Vai trò", "Trạng thái",
            "Gói học", "Hạn sử dụng", "Còn lại (ngày)", "Giới hạn phút/ngày",
            "Danh sách bé", "Tổng sao", "Lượt chơi", "Tổng thanh toán (VNĐ)",
            "Đăng nhập gần nhất", "Ngày tạo", "Ghi chú quản trị",
        ])
        for u in data.get("users", []):
            state_lbl = u.get("access_state") or ""
            plan_lbl = u.get("plan_label") or ("Vĩnh viễn" if u.get("is_lifetime") else ("Dùng thử" if u.get("is_trial") else u.get("plan_code") or ""))
            exp_txt = "Vĩnh viễn" if (u.get("role") != "admin" and u.get("access_expires_at") is None and state_lbl == "ok") else (u.get("access_expires_at") or "")
            row_vals = [
                u.get("id"),
                u.get("full_name"),
                u.get("email"),
                u.get("phone"),
                u.get("role"),
                state_lbl,
                plan_lbl,
                exp_txt,
                "" if u.get("days_remaining") is None else u.get("days_remaining"),
                "" if u.get("screen_time_override_min") is None else u.get("screen_time_override_min"),
                u.get("children_summary") or "",
                u.get("total_stars", 0),
                u.get("total_plays", 0),
                u.get("paid_total_vnd", 0),
                u.get("last_login_at") or "",
                u.get("created_at") or "",
                u.get("admin_note") or "",
            ]
            writer.writerow([csv_safe_cell(v) for v in row_vals])
        return ("\ufeff" + buf.getvalue()).encode("utf-8")

    def delete_session(self, raw_token: Optional[str]) -> None:
        if not raw_token:
            return
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(raw_token),))
        finally:
            conn.close()

    # ---------- Children ----------

    def _enrich_child_dict(self, conn: sqlite3.Connection, child_dict: Dict[str, Any]) -> Dict[str, Any]:
        cid = child_dict["id"]
        child_dict["avatar_url"] = self._media_url_from_conn(conn, f"child_avatar:{cid}")
        pts = int(child_dict.get("bonus_points") or 0)
        child_dict["bonus_points"] = pts
        child_dict["rank"] = get_rank_info(pts)
        checked = conn.execute(
            "SELECT 1 FROM point_ledger WHERE child_id = ? AND source = 'checkin' AND ref = ? LIMIT 1",
            (cid, today_local_str()),
        ).fetchone()
        child_dict["checked_in_today"] = bool(checked)
        return child_dict

    def list_children(self, user_id: int) -> List[Dict[str, Any]]:
        conn = self.connect()
        try:
            rows = conn.execute(
                """SELECT c.*,
                          (SELECT COUNT(*) FROM certificates cert WHERE cert.child_id = c.id) AS certificates_count,
                          (SELECT COUNT(*) FROM unlocked_stickers stk WHERE stk.child_id = c.id) AS stickers_count,
                          (SELECT COUNT(*) FROM game_progress gp WHERE gp.child_id = c.id AND gp.best_flowers >= 1) AS completed_games
                   FROM children c
                   WHERE c.user_id = ?
                   ORDER BY c.id ASC""",
                (user_id,),
            ).fetchall()
            return [self._enrich_child_dict(conn, dict(r)) for r in rows]
        finally:
            conn.close()

    def create_child(
        self,
        user_id: int,
        name: Any,
        age: int = 4,
        class_name: Any = "",
        avatar: Any = "bear",
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        name_clean = clean_str(name, 40)
        if not name_clean:
            return None, "Tên bé cần từ 1 đến 40 ký tự."
        if age not in VALID_AGES:
            age = 4
        if avatar not in VALID_AVATARS:
            avatar = "capybara"
        cls_clean = clean_str(class_name, 50) or default_class_for_age(age)
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            count = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (user_id,)).fetchone()["c"]
            if count >= 30:
                conn.execute("ROLLBACK")
                return None, "Đã đạt giới hạn 30 hồ sơ bé cho mỗi tài khoản."
            cur = conn.execute(
                """INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
                   VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)""",
                (user_id, name_clean, age, cls_clean, avatar, today_local_str(), now),
            )
            cid = cur.lastrowid
            conn.execute(
                "INSERT INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                (cid, ALL_STICKER_IDS[0], now),
            )
            child = conn.execute("SELECT * FROM children WHERE id = ?", (cid,)).fetchone()
            conn.execute("COMMIT")
            return dict(child), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def update_child(
        self,
        user_id: int,
        child_id: int,
        name: Any = None,
        age: Optional[int] = None,
        class_name: Any = None,
        avatar: Any = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        updates: List[str] = []
        params: List[Any] = []

        if name is not None:
            name_clean = clean_str(name, 40)
            if not name_clean:
                return None, "Tên bé không hợp lệ."
            updates.append("name = ?")
            params.append(name_clean)
        if age is not None:
            if age not in VALID_AGES:
                return None, "Độ tuổi bé phải từ 2 đến 6 tuổi."
            updates.append("age = ?")
            params.append(age)
        if class_name is not None:
            cls_clean = clean_str(class_name, 50)
            if cls_clean:
                updates.append("class_name = ?")
                params.append(cls_clean)
        if avatar is not None:
            if avatar not in VALID_AVATARS:
                return None, "Nhân vật đại diện không hợp lệ."
            updates.append("avatar = ?")
            params.append(avatar)

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not existing:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."
            if updates:
                params.extend([child_id, user_id])
                conn.execute(
                    f"UPDATE children SET {', '.join(updates)} WHERE id = ? AND user_id = ?",
                    params,
                )
            row = conn.execute("SELECT * FROM children WHERE id = ? AND user_id = ?", (child_id, user_id)).fetchone()
            conn.execute("COMMIT")
            return (dict(row), None) if row else (None, "Không tìm thấy hồ sơ bé.")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def delete_child(self, user_id: int, child_id: int) -> Tuple[bool, Optional[str]]:
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            total = conn.execute("SELECT COUNT(*) AS c FROM children WHERE user_id = ?", (user_id,)).fetchone()["c"]
            if total <= 1:
                conn.execute("ROLLBACK")
                return False, "Cần giữ lại ít nhất 1 hồ sơ bé trong tài khoản."
            cur = conn.execute("DELETE FROM children WHERE id = ? AND user_id = ?", (child_id, user_id))
            if cur.rowcount == 0:
                conn.execute("ROLLBACK")
                return False, "Không tìm thấy hồ sơ bé."
            conn.execute("DELETE FROM site_media WHERE slot = ?", (f"child_avatar:{child_id}",))
            conn.execute("COMMIT")
            try:
                import classroom_store
                classroom_store.close_teacher_live_rooms(self, target_user_id, reason="locked")
            except Exception:
                pass
            return True, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Child Full State & Progress ----------

    def get_child_dashboard(self, user_id: int, child_id: int) -> Optional[Dict[str, Any]]:
        conn = self.connect()
        try:
            child_row = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not child_row:
                return None
            progress_rows = conn.execute(
                "SELECT * FROM game_progress WHERE child_id = ?",
                (child_id,),
            ).fetchall()
            history_rows = conn.execute(
                "SELECT * FROM play_history WHERE child_id = ? ORDER BY played_at DESC, id DESC LIMIT 30",
                (child_id,),
            ).fetchall()
            cert_rows = conn.execute(
                "SELECT * FROM certificates WHERE child_id = ? ORDER BY awarded_at DESC, id DESC",
                (child_id,),
            ).fetchall()
            sticker_rows = conn.execute(
                "SELECT sticker_id, unlocked_at FROM unlocked_stickers WHERE child_id = ? ORDER BY unlocked_at ASC",
                (child_id,),
            ).fetchall()

            return {
                "child": self._enrich_child_dict(conn, dict(child_row)),
                "progress": [dict(r) for r in progress_rows],
                "history": [dict(r) for r in history_rows],
                "certificates": [dict(r) for r in cert_rows],
                "stickers": [r["sticker_id"] for r in sticker_rows],
            }
        finally:
            conn.close()

    def record_game_session(
        self,
        user_id: int,
        child_id: int,
        topic_id: str,
        game_id: str,
        game_title: str,
        score: int,
        total: int,
        first_try_correct: int,
        duration_sec: int,
        issuer_name: str,
        cert_theme: Optional[str] = None,
        praise_note: Optional[str] = None,
        play_id: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if topic_id not in VALID_GAMES_BY_TOPIC:
            return None, "Chủ đề không hợp lệ."
        if game_id not in VALID_GAMES_BY_TOPIC[topic_id]:
            return None, "Mã trò chơi không khớp với chủ đề."

        total = max(1, min(20, int(total)))
        score = max(0, min(total, int(score)))
        first_try_correct = max(0, min(score, int(first_try_correct)))
        duration_sec = max(0, min(3600, int(duration_sec)))
        play_id_clean = clean_str(play_id, 64) if play_id else None

        # True mastery accuracy is based on first-try correct answers; preschoolers always get >= 1 flower for completing!
        first_ratio = first_try_correct / total
        if score == total and first_ratio >= 0.8:
            flowers = 3
        elif score >= total * 0.8 and first_ratio >= 0.6:
            flowers = 2
        else:
            flowers = 1

        stars_earned = first_try_correct * 3 + (score - first_try_correct) + (5 if flowers == 3 else 2 if flowers == 2 else 1)

        now = utc_now_iso()
        today = today_local_str()
        yesterday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()

        chosen_theme = cert_theme if cert_theme in VALID_CERT_THEMES else WORLD_THEME_MAP.get(topic_id, "rose")
        title_clean = clean_str(game_title, 80) or "Trò chơi Vuihoccungcon"
        issuer_clean = clean_str(issuer_name, 80) or "Vuihoccungcon • Cô Trang"

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            child = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not child:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."

            # Idempotency check for network retries / double submits
            if play_id_clean:
                dup = conn.execute(
                    "SELECT * FROM play_history WHERE child_id = ? AND play_id = ?",
                    (child_id, play_id_clean),
                ).fetchone()
                if dup:
                    dup_cert = conn.execute(
                        "SELECT * FROM certificates WHERE child_id = ? AND play_id = ? ORDER BY id DESC LIMIT 1",
                        (child_id, play_id_clean),
                    ).fetchone()
                    conn.execute("COMMIT")
                    return {
                        "stars_earned": dup["stars_earned"],
                        "total_stars": child["stars"],
                        "points_earned": 0,
                        "total_points": int(child["bonus_points"] or 0),
                        "rank": get_rank_info(child["bonus_points"] or 0),
                        "flowers": dup["flowers"],
                        "streak_days": child["streak_days"],
                        "certificate": dict(dup_cert) if dup_cert else None,
                        "newly_unlocked_stickers": [],
                        "deduplicated": True,
                    }, None

            last_date = child["last_played_date"]
            streak = child["streak_days"] or 1
            if last_date == today:
                new_streak = max(1, streak)
            elif last_date == yesterday:
                new_streak = streak + 1
            else:
                new_streak = 1

            conn.execute(
                "UPDATE children SET stars = stars + ?, streak_days = ?, last_played_date = ? WHERE id = ?",
                (stars_earned, new_streak, today, child_id),
            )
            new_stars = conn.execute("SELECT stars FROM children WHERE id = ?", (child_id,)).fetchone()["stars"]

            # Store true first-try accuracy into game_progress so parent analytics are honest and informative
            existing_prog = conn.execute(
                "SELECT * FROM game_progress WHERE child_id = ? AND game_id = ?",
                (child_id, game_id),
            ).fetchone()
            if existing_prog:
                conn.execute(
                    """UPDATE game_progress
                       SET topic_id = ?,
                           best_score = MAX(best_score, ?),
                           best_flowers = MAX(best_flowers, ?),
                           plays_count = plays_count + 1,
                           total_correct = total_correct + ?,
                           total_questions = total_questions + ?,
                           last_played_at = ?
                       WHERE id = ?""",
                    (topic_id, first_try_correct, flowers, first_try_correct, total, now, existing_prog["id"]),
                )
            else:
                conn.execute(
                    """INSERT INTO game_progress
                       (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
                       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)""",
                    (child_id, topic_id, game_id, first_try_correct, flowers, first_try_correct, total, now),
                )

            conn.execute(
                """INSERT INTO play_history
                   (child_id, play_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (child_id, play_id_clean, topic_id, game_id, title_clean, first_try_correct, total, flowers, stars_earned, duration_sec, now),
            )

            cert_title = (
                "Phiếu Bé Ngoan Xuất Sắc"
                if flowers == 3
                else "Phiếu Bé Ngoan Chăm Chỉ"
                if flowers == 2
                else "Phiếu Bé Ngoan Cố Gắng"
            )
            default_praise = (
                f"{child['name']} hoàn thành xuất sắc trò chơi {title_clean}! Bé thật thông minh và tập trung!"
                if flowers == 3
                else f"{child['name']} làm bài rất chăm chỉ ở trò chơi {title_clean}! Cố gắng thêm chút nữa nhé!"
            )
            final_praise = clean_str(praise_note, 240) or default_praise

            certificate = None
            if score >= total * 0.6:
                cur = conn.execute(
                    """INSERT INTO certificates
                       (child_id, play_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        child_id,
                        play_id_clean,
                        topic_id,
                        game_id,
                        cert_title,
                        f"Hoàn thành {title_clean} ({first_try_correct}/{total} câu đúng ngay lần đầu)",
                        final_praise,
                        issuer_clean,
                        chosen_theme,
                        flowers,
                        now,
                    ),
                )
                cert_row = conn.execute("SELECT * FROM certificates WHERE id = ?", (cur.lastrowid,)).fetchone()
                certificate = dict(cert_row)

            owned_rows = conn.execute(
                "SELECT sticker_id FROM unlocked_stickers WHERE child_id = ?",
                (child_id,),
            ).fetchall()
            owned_set = {r["sticker_id"] for r in owned_rows}
            target_stickers = min(len(ALL_STICKER_IDS), 1 + new_stars // 12)
            newly_unlocked: List[str] = []
            for stk_id in ALL_STICKER_IDS:
                if len(owned_set) >= target_stickers and (flowers < 3 or len(newly_unlocked) >= 1):
                    break
                if stk_id not in owned_set:
                    conn.execute(
                        "INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)",
                        (child_id, stk_id, now),
                    )
                    owned_set.add(stk_id)
                    newly_unlocked.append(stk_id)
                    if len(owned_set) >= target_stickers and len(newly_unlocked) >= 1:
                        break

            # Award idempotent bonus points ONLY for verified passing completions with a unique play_id
            pts_cfg = self.get_site_config().get("points", {})
            raw_game_pts = pts_cfg.get("points_per_game")
            raw_bonus3_pts = pts_cfg.get("points_bonus_3flowers")
            pts_game = 10 if raw_game_pts is None else max(0, min(500, int(raw_game_pts)))
            pts_bonus3 = 20 if raw_bonus3_pts is None else max(0, min(500, int(raw_bonus3_pts)))
            points_earned = 0
            if play_id_clean and score >= total * 0.6:
                if pts_game > 0:
                    cur_p = conn.execute(
                        """INSERT OR IGNORE INTO point_ledger (child_id, delta, reason, source, ref, created_at)
                           VALUES (?, ?, ?, 'game', ?, ?)""",
                        (child_id, pts_game, f"Hoàn thành trò chơi: {title_clean}", play_id_clean, now),
                    )
                    if cur_p.rowcount > 0:
                        points_earned += pts_game
                if flowers >= 3 and pts_bonus3 > 0:
                    cur_b = conn.execute(
                        """INSERT OR IGNORE INTO point_ledger (child_id, delta, reason, source, ref, created_at)
                           VALUES (?, ?, ?, 'bonus3', ?, ?)""",
                        (child_id, pts_bonus3, f"Thưởng xuất sắc 3 Hoa Bé Ngoan ({title_clean})", play_id_clean, now),
                    )
                    if cur_b.rowcount > 0:
                        points_earned += pts_bonus3
            if points_earned > 0:
                conn.execute("UPDATE children SET bonus_points = bonus_points + ? WHERE id = ?", (points_earned, child_id))
            total_points = int(conn.execute("SELECT bonus_points FROM children WHERE id = ?", (child_id,)).fetchone()["bonus_points"] or 0)

            conn.execute("COMMIT")
            return {
                "stars_earned": stars_earned,
                "total_stars": new_stars,
                "points_earned": points_earned,
                "total_points": total_points,
                "rank": get_rank_info(total_points),
                "flowers": flowers,
                "streak_days": new_streak,
                "certificate": certificate,
                "newly_unlocked_stickers": newly_unlocked,
            }, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Bonus Points & Daily Check-In ----------

    def daily_checkin_child(self, user_id: int, child_id: int) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        pts_cfg = self.get_site_config().get("points", {})
        raw_daily = pts_cfg.get("daily_checkin_points")
        daily_pts = 5 if raw_daily is None else max(0, min(200, int(raw_daily)))
        today = today_local_str()
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            child = conn.execute("SELECT * FROM children WHERE id = ? AND user_id = ?", (child_id, user_id)).fetchone()
            if not child:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."
            if daily_pts == 0:
                total_points = int(child["bonus_points"] or 0)
                conn.execute("COMMIT")
                return {
                    "awarded": False,
                    "already_checked_in": False,
                    "points_earned": 0,
                    "total_points": total_points,
                    "rank": get_rank_info(total_points),
                }, None
            cur = conn.execute(
                """INSERT OR IGNORE INTO point_ledger (child_id, delta, reason, source, ref, created_at)
                   VALUES (?, ?, ?, 'checkin', ?, ?)""",
                (child_id, daily_pts, f"Điểm danh chăm ngoan ngày {today}", today, now),
            )
            awarded = cur.rowcount > 0
            if awarded:
                conn.execute("UPDATE children SET bonus_points = bonus_points + ? WHERE id = ?", (daily_pts, child_id))
            total_points = int(conn.execute("SELECT bonus_points FROM children WHERE id = ?", (child_id,)).fetchone()["bonus_points"] or 0)
            conn.execute("COMMIT")
            return {
                "awarded": awarded,
                "already_checked_in": not awarded,
                "points_earned": daily_pts if awarded else 0,
                "total_points": total_points,
                "rank": get_rank_info(total_points),
            }, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def get_child_points(self, user_id: int, child_id: int, is_admin: bool = False) -> Optional[Dict[str, Any]]:
        conn = self.connect()
        try:
            if is_admin:
                child = conn.execute("SELECT * FROM children WHERE id = ?", (child_id,)).fetchone()
            else:
                child = conn.execute("SELECT * FROM children WHERE id = ? AND user_id = ?", (child_id, user_id)).fetchone()
            if not child:
                return None
            ledger = conn.execute(
                """SELECT id, delta, reason, source, created_at
                   FROM point_ledger WHERE child_id = ?
                   ORDER BY id DESC LIMIT 30""",
                (child_id,),
            ).fetchall()
            checked = conn.execute(
                "SELECT 1 FROM point_ledger WHERE child_id = ? AND source = 'checkin' AND ref = ? LIMIT 1",
                (child_id, today_local_str()),
            ).fetchone()
            pts = int(child["bonus_points"] or 0)
            return {
                "child_id": child_id,
                "child_name": child["name"],
                "bonus_points": pts,
                "rank": get_rank_info(pts),
                "ranks": POINT_RANKS,
                "checked_in_today": bool(checked),
                "ledger": [dict(r) for r in ledger],
            }
        finally:
            conn.close()

    def admin_adjust_child_points(
        self, admin_id: int, child_id: int, delta: int, reason: Any
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        try:
            d_int = int(delta)
        except Exception:
            return None, "Số điểm cộng/trừ không hợp lệ."
        if d_int == 0 or d_int < -1000 or d_int > 1000:
            return None, "Số điểm điều chỉnh phải từ -1000 đến +1000 (khác 0)."
        reason_clean = clean_str(reason, 120)
        if not reason_clean:
            reason_clean = "Cô Trang thưởng điểm chăm ngoan!" if d_int > 0 else "Điều chỉnh điểm thưởng"
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            child = conn.execute("SELECT id, name, bonus_points FROM children WHERE id = ?", (child_id,)).fetchone()
            if not child:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."
            cur_pts = int(child["bonus_points"] or 0)
            new_pts = max(0, cur_pts + d_int)
            applied_delta = new_pts - cur_pts
            if applied_delta == 0:
                conn.execute("ROLLBACK")
                return None, "Điểm thưởng của bé đang là 0, không thể trừ thêm."
            conn.execute("UPDATE children SET bonus_points = ? WHERE id = ?", (new_pts, child_id))
            conn.execute(
                """INSERT INTO point_ledger (child_id, delta, reason, source, ref, created_by, created_at)
                   VALUES (?, ?, ?, 'admin', NULL, ?, ?)""",
                (child_id, applied_delta, reason_clean, admin_id, now),
            )
            conn.execute("COMMIT")
            return {
                "child_id": child_id,
                "child_name": child["name"],
                "applied_delta": applied_delta,
                "bonus_points": new_pts,
                "rank": get_rank_info(new_pts),
            }, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def create_custom_certificate(
        self,
        user_id: int,
        child_id: int,
        title: Any,
        reason: Any,
        praise_note: Any,
        issuer_name: Any,
        theme: Any = "rose",
        flowers: int = 3,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        title_c = clean_str(title, 80) or "Phiếu Bé Ngoan Đặc Biệt"
        reason_c = clean_str(reason, 160) or "Bé chăm ngoan, lễ phép và ham học toán"
        issuer_c = clean_str(issuer_name, 80) or "Phụ huynh / Giáo viên"
        theme_c = theme if theme in VALID_CERT_THEMES else "rose"
        fl_c = max(1, min(3, int(flowers)))
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            child = conn.execute(
                "SELECT * FROM children WHERE id = ? AND user_id = ?",
                (child_id, user_id),
            ).fetchone()
            if not child:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy hồ sơ bé."
            note_c = clean_str(praise_note, 240) or f"Khen tặng {child['name']} luôn chăm ngoan, học giỏi!"
            cur = conn.execute(
                """INSERT INTO certificates
                   (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
                   VALUES (?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?)""",
                (child_id, title_c, reason_c, note_c, issuer_c, theme_c, fl_c, now),
            )
            conn.execute("UPDATE children SET stars = stars + 10 WHERE id = ?", (child_id,))
            row = conn.execute("SELECT * FROM certificates WHERE id = ?", (cur.lastrowid,)).fetchone()
            conn.execute("COMMIT")
            return dict(row), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def update_certificate_note(
        self,
        user_id: int,
        cert_id: int,
        praise_note: Any = None,
        issuer_name: Any = None,
        theme: Any = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        note_c = clean_str(praise_note, 240) if praise_note is not None else None
        if praise_note is not None and not note_c:
            return None, "Lời khen không được để trống."
        issuer_c = clean_str(issuer_name, 80) if issuer_name is not None else ""
        theme_c = clean_str(theme, 32) if theme is not None else None
        if theme_c is not None and theme_c not in VALID_CERT_THEMES:
            return None, "Mẫu Phiếu Bé Ngoan không hợp lệ."

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                """SELECT cert.* FROM certificates cert
                   JOIN children c ON c.id = cert.child_id
                   WHERE cert.id = ? AND c.user_id = ?""",
                (cert_id, user_id),
            ).fetchone()
            if not row:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy Phiếu Bé Ngoan."
            final_note = note_c if note_c is not None else row["praise_note"]
            final_issuer = issuer_c if issuer_c else row["issuer_name"]
            final_theme = theme_c if theme_c is not None else row["theme"]
            conn.execute(
                "UPDATE certificates SET praise_note = ?, issuer_name = ?, theme = ? WHERE id = ?",
                (final_note, final_issuer, final_theme, cert_id),
            )
            updated = conn.execute("SELECT * FROM certificates WHERE id = ?", (cert_id,)).fetchone()
            conn.execute("COMMIT")
            return (dict(updated), None) if updated else (None, "Không tìm thấy Phiếu Bé Ngoan.")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Site Settings, Checkout Tokens & Payment Orders (VietQR + Zalo + SePay/Casso) ----------

    def get_setting(self, key: str, default: str = "") -> str:
        conn = self.connect()
        try:
            row = conn.execute("SELECT value FROM site_settings WHERE key = ?", (key,)).fetchone()
            return row["value"] if row else default
        finally:
            conn.close()

    def set_setting(self, key: str, value: str) -> None:
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
                   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
                (key, value, now),
            )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def get_payment_mode(self) -> str:
        val = self.get_setting("payment_mode", "strict")
        return val if val in ("strict", "instant24h") else "strict"

    def create_checkout_token(self, user_id: int) -> str:
        raw = secrets.token_urlsafe(24)
        now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        exp = (now + datetime.timedelta(hours=2)).isoformat()
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM checkout_tokens WHERE expires_at < ?", (now.isoformat(),))
                conn.execute(
                    "INSERT INTO checkout_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                    (hash_token(raw), user_id, exp),
                )
        finally:
            conn.close()
        return raw

    def get_user_by_checkout_token(self, raw_token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not raw_token or len(raw_token) > 128:
            return None
        now_iso = utc_now_iso()
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status, u.access_expires_at, ct.expires_at
                   FROM checkout_tokens ct
                   JOIN users u ON u.id = ct.user_id
                   WHERE ct.token_hash = ?""",
                (hash_token(raw_token),),
            ).fetchone()
            if not row or row["expires_at"] < now_iso:
                return None
            return dict(row)
        finally:
            conn.close()

    def authenticate_for_checkout(self, email: Any, password: Any) -> Optional[Dict[str, Any]]:
        """Verify credentials for a pending/expired user to safely issue a payment-only checkout token."""
        email_clean = clean_str(email, 120).lower()
        if not email_clean or not isinstance(password, str) or not password or len(password) > 100:
            return None
        conn = self.connect()
        try:
            row = conn.execute(
                """SELECT id, email, full_name, phone, role, approval_status, access_expires_at, password_hash
                   FROM users WHERE email = ?""",
                (email_clean,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return None
            if row["approval_status"] in ("rejected", "suspended"):
                return None
            return {
                "id": row["id"],
                "email": row["email"],
                "full_name": row["full_name"],
                "phone": row["phone"],
                "role": row["role"],
                "approval_status": row["approval_status"],
                "access_expires_at": row["access_expires_at"],
            }
        finally:
            conn.close()

    # ---------- Live Self-Serve Site Config (Prices, Trial, Bank, Brand, Certificate, Points) ----------

    def _merge_site_config_raw(self, raw: str) -> Dict[str, Any]:
        defaults = build_default_site_config()
        stored: Dict[str, Any] = {}
        if raw:
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, dict):
                    stored = parsed
            except Exception:
                stored = {}

        merged = copy.deepcopy(defaults)
        for section in ("trial", "promo", "bank", "brand", "certificate", "points", "display", "safety"):
            if isinstance(stored.get(section), dict):
                for k, v in stored[section].items():
                    if k in merged[section]:
                        merged[section][k] = v
        if isinstance(stored.get("plans"), dict):
            for pid in ("monthly", "yearly", "lifetime"):
                if isinstance(stored["plans"].get(pid), dict):
                    for k, v in stored["plans"][pid].items():
                        if k in merged["plans"][pid] and k != "id":
                            merged["plans"][pid][k] = v

        for pid in ("monthly", "yearly", "lifetime"):
            p = merged["plans"][pid]
            p["id"] = pid
            p["amount"] = max(1000, min(100_000_000, int(p.get("amount") or defaults["plans"][pid]["amount"])))
            p["price_label"] = format_vnd(p["amount"])
            orig = p.get("original_amount")
            if orig is not None:
                try:
                    orig_i = int(orig)
                    p["original_amount"] = orig_i if orig_i > p["amount"] else None
                except Exception:
                    p["original_amount"] = None
            p["original_price_label"] = format_vnd(p["original_amount"]) if p.get("original_amount") else None
            if pid == "lifetime":
                p["days"] = None
            else:
                try:
                    p["days"] = max(1, min(3650, int(p.get("days") or defaults["plans"][pid]["days"])))
                except Exception:
                    p["days"] = defaults["plans"][pid]["days"]
            p["period_label"] = period_label_for_days(p["days"])
            p["enabled"] = bool(p.get("enabled", True))
            p["popular"] = bool(p.get("popular", pid == "yearly"))
            raw_perks = p.get("perks")
            if isinstance(raw_perks, list):
                cleaned_perks = [clean_str(x, 100) for x in raw_perks if isinstance(x, str) and clean_str(x, 100)]
                p["perks"] = cleaned_perks[:6] if cleaned_perks else copy.deepcopy(defaults["plans"][pid]["perks"])
            else:
                p["perks"] = copy.deepcopy(defaults["plans"][pid]["perks"])

        zalo_p = clean_str(merged["bank"].get("zalo_phone", "0355346135"), 15) or "0355346135"
        merged["bank"]["zalo_phone"] = zalo_p
        merged["bank"]["zalo_url"] = f"https://zalo.me/{zalo_p}"
        return merged

    def get_site_config(self) -> Dict[str, Any]:
        # Always read directly from SQLite WAL (<0.05ms PK lookup) so concurrent writers never leave stale caches
        raw = self.get_setting("site_config", "")
        return self._merge_site_config_raw(raw)

    def save_site_config(self, patch: Dict[str, Any], save_backup: bool = False) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if not isinstance(patch, dict):
            return None, "Dữ liệu cấu hình không hợp lệ."

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT value FROM site_settings WHERE key = 'site_config'").fetchone()
            prev_raw = row["value"] if row else ""
            current = self._merge_site_config_raw(prev_raw)
            prev_bank_key = (current["bank"].get("bank_bin"), current["bank"].get("account_no"))

            if isinstance(patch.get("plans"), dict):
                for pid in ("monthly", "yearly", "lifetime"):
                    if pid not in patch["plans"] or not isinstance(patch["plans"][pid], dict):
                        continue
                    src = patch["plans"][pid]
                    dst = current["plans"][pid]
                    if "name" in src:
                        nm = clean_str(src["name"], 60)
                        if not nm:
                            conn.execute("ROLLBACK")
                            return None, f"Tên gói ({pid}) không được để trống."
                        dst["name"] = nm
                    if "subtitle" in src:
                        dst["subtitle"] = clean_str(src["subtitle"], 160)
                    if "badge" in src:
                        dst["badge"] = clean_str(src["badge"], 40)
                    if "amount" in src:
                        try:
                            amt = int(src["amount"])
                        except Exception:
                            conn.execute("ROLLBACK")
                            return None, f"Giá tiền của gói {dst['name']} không hợp lệ."
                        if amt < 1000 or amt > 100_000_000:
                            conn.execute("ROLLBACK")
                            return None, f"Giá tiền của gói {dst['name']} phải từ 1.000đ đến 100.000.000đ."
                        dst["amount"] = amt
                    if "original_amount" in src:
                        raw_orig = src["original_amount"]
                        if raw_orig in (None, "", 0, "0"):
                            dst["original_amount"] = None
                        else:
                            try:
                                o_amt = int(raw_orig)
                            except Exception:
                                conn.execute("ROLLBACK")
                                return None, f"Giá gốc gạch ngang của gói {dst['name']} không hợp lệ."
                            dst["original_amount"] = o_amt if (dst["amount"] < o_amt <= 200_000_000) else None
                    if "days" in src and pid != "lifetime":
                        try:
                            d_int = int(src["days"])
                        except Exception:
                            conn.execute("ROLLBACK")
                            return None, f"Số ngày của gói {dst['name']} không hợp lệ."
                        if d_int < 1 or d_int > 3650:
                            conn.execute("ROLLBACK")
                            return None, f"Số ngày của gói {dst['name']} phải từ 1 đến 3650."
                        dst["days"] = d_int
                    if "enabled" in src:
                        dst["enabled"] = bool(src["enabled"])
                    if "popular" in src:
                        dst["popular"] = bool(src["popular"])
                    if "perks" in src and isinstance(src["perks"], list):
                        clean_perks = [clean_str(x, 100) for x in src["perks"] if isinstance(x, str) and clean_str(x, 100)]
                        if clean_perks:
                            dst["perks"] = clean_perks[:6]
                if not any(current["plans"][p]["enabled"] for p in ("monthly", "yearly", "lifetime")):
                    conn.execute("ROLLBACK")
                    return None, "Cần bật ít nhất 1 gói học để phụ huynh có thể nâng cấp."

            if isinstance(patch.get("trial"), dict):
                t_in = patch["trial"]
                if "enabled" in t_in:
                    current["trial"]["enabled"] = bool(t_in["enabled"])
                if "days" in t_in:
                    try:
                        td = int(t_in["days"])
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Số ngày dùng thử không hợp lệ."
                    if td < 0 or td > 60:
                        conn.execute("ROLLBACK")
                        return None, "Số ngày dùng thử phải từ 0 đến 60 ngày."
                    current["trial"]["days"] = td
                if "banner_text" in t_in:
                    current["trial"]["banner_text"] = clean_str(t_in["banner_text"], 200) or current["trial"]["banner_text"]

            if isinstance(patch.get("bank"), dict):
                b_in = patch["bank"]
                if "bank_bin" in b_in:
                    bb = clean_str(b_in["bank_bin"], 10)
                    if not re.fullmatch(r"\d{6}", bb):
                        conn.execute("ROLLBACK")
                        return None, "Mã BIN ngân hàng VietQR phải gồm đúng 6 chữ số (VD: BIDV là 970418)."
                    current["bank"]["bank_bin"] = bb
                if "bank_short" in b_in:
                    current["bank"]["bank_short"] = clean_str(b_in["bank_short"], 24) or current["bank"]["bank_short"]
                if "bank_name" in b_in:
                    current["bank"]["bank_name"] = clean_str(b_in["bank_name"], 80) or current["bank"]["bank_name"]
                if "account_no" in b_in:
                    acc = clean_str(b_in["account_no"], 24)
                    if not re.fullmatch(r"[A-Za-z0-9]{6,20}", acc):
                        conn.execute("ROLLBACK")
                        return None, "Số tài khoản ngân hàng phải từ 6 đến 20 ký tự."
                    current["bank"]["account_no"] = acc
                if "account_name" in b_in:
                    an = clean_str(b_in["account_name"], 80).upper()
                    if len(an) < 2:
                        conn.execute("ROLLBACK")
                        return None, "Tên chủ tài khoản không hợp lệ."
                    current["bank"]["account_name"] = an
                if "zalo_phone" in b_in:
                    zp = re.sub(r"\D+", "", str(b_in["zalo_phone"] or ""))
                    if not re.fullmatch(r"0\d{8,10}", zp):
                        conn.execute("ROLLBACK")
                        return None, "Số Zalo phải bắt đầu bằng số 0 và gồm 9–11 chữ số."
                    current["bank"]["zalo_phone"] = zp
                    current["bank"]["zalo_url"] = f"https://zalo.me/{zp}"
                if "support_hotline" in b_in:
                    current["bank"]["support_hotline"] = clean_str(b_in["support_hotline"], 30)
                if "support_facebook" in b_in:
                    fb = clean_str(b_in["support_facebook"], 180)
                    if fb:
                        try:
                            u_fb = urllib.parse.urlsplit(fb)
                            _ = u_fb.port
                            fb_valid = (
                                u_fb.scheme == "https"
                                and bool(u_fb.hostname)
                                and not u_fb.username
                                and not u_fb.password
                                and not any(ch.isspace() for ch in fb)
                            )
                        except ValueError:
                            fb_valid = False
                        if not fb_valid:
                            conn.execute("ROLLBACK")
                            return None, "Link Facebook phải là địa chỉ https:// hợp lệ (VD: https://facebook.com/...)"
                    current["bank"]["support_facebook"] = fb
                if "support_messenger" in b_in:
                    ms = clean_str(b_in["support_messenger"], 180)
                    if ms:
                        try:
                            u_ms = urllib.parse.urlsplit(ms)
                            _ = u_ms.port
                            ms_valid = (
                                u_ms.scheme == "https"
                                and bool(u_ms.hostname)
                                and not u_ms.username
                                and not u_ms.password
                                and not any(ch.isspace() for ch in ms)
                            )
                        except ValueError:
                            ms_valid = False
                        if not ms_valid:
                            conn.execute("ROLLBACK")
                            return None, "Link Messenger phải là địa chỉ https:// hợp lệ (VD: https://m.me/...)"
                    current["bank"]["support_messenger"] = ms

            if isinstance(patch.get("brand"), dict):
                br_in = patch["brand"]
                str_limits = {
                    "site_title": 50,
                    "hero_badge": 100,
                    "hero_title": 140,
                    "hero_subtitle": 320,
                    "teacher_name": 60,
                    "teacher_title": 120,
                    "school_name": 100,
                    "announcement_bar": 220,
                }
                for k, mx in str_limits.items():
                    if k in br_in:
                        val = clean_str(br_in[k], mx)
                        if k in ("site_title", "hero_title", "teacher_name") and not val:
                            conn.execute("ROLLBACK")
                            return None, f"Trường {k} không được để trống."
                        current["brand"][k] = val
                if "theme_preset" in br_in:
                    tp = clean_str(br_in["theme_preset"], 32)
                    if tp not in VALID_THEME_PRESETS:
                        conn.execute("ROLLBACK")
                        return None, "Bảng màu giao diện không hợp lệ."
                    current["brand"]["theme_preset"] = tp
                if "bg_overlay_opacity" in br_in:
                    try:
                        op = int(br_in["bg_overlay_opacity"])
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Độ mờ lớp phủ ảnh nền không hợp lệ."
                    current["brand"]["bg_overlay_opacity"] = max(0, min(85, op))
                if "bg_fit" in br_in:
                    bf = clean_str(br_in["bg_fit"], 16)
                    if bf not in ("cover", "contain"):
                        conn.execute("ROLLBACK")
                        return None, "Kiểu hiển thị ảnh nền phải là 'cover' hoặc 'contain'."
                    current["brand"]["bg_fit"] = bf
                if "show_sky_animation" in br_in:
                    current["brand"]["show_sky_animation"] = bool(br_in["show_sky_animation"])

            if isinstance(patch.get("certificate"), dict):
                c_in = patch["certificate"]
                c_limits = {
                    "cert_title": 60,
                    "cert_org": 90,
                    "cert_signer_name": 60,
                    "cert_signer_role": 80,
                    "cert_default_note": 240,
                }
                for k, mx in c_limits.items():
                    if k in c_in:
                        val = clean_str(c_in[k], mx)
                        if val or k == "cert_default_note":
                            current["certificate"][k] = val
                if "flowers_per_cert" in c_in:
                    try:
                        fl = int(c_in["flowers_per_cert"])
                    except Exception:
                        fl = 3
                    current["certificate"]["flowers_per_cert"] = max(1, min(5, fl))
                if "show_child_photo" in c_in:
                    current["certificate"]["show_child_photo"] = bool(c_in["show_child_photo"])

            if isinstance(patch.get("points"), dict):
                p_in = patch["points"]
                for k, lo, hi in [
                    ("points_per_game", 0, 200),
                    ("points_bonus_3flowers", 0, 500),
                    ("daily_checkin_points", 0, 200),
                ]:
                    if k in p_in:
                        try:
                            current["points"][k] = max(lo, min(hi, int(p_in[k])))
                        except Exception:
                            conn.execute("ROLLBACK")
                            return None, f"Giá trị điểm {k} không hợp lệ."
                if "allow_parent_custom_bg" in p_in:
                    current["points"]["allow_parent_custom_bg"] = bool(p_in["allow_parent_custom_bg"])
                if "allow_parent_avatar_upload" in p_in:
                    current["points"]["allow_parent_avatar_upload"] = bool(p_in["allow_parent_avatar_upload"])

            if isinstance(patch.get("promo"), dict):
                pr_in = patch["promo"]
                if "enabled" in pr_in:
                    current["promo"]["enabled"] = bool(pr_in["enabled"])
                if "banner_text" in pr_in or "text" in pr_in:
                    raw_promo_txt = pr_in["banner_text"] if "banner_text" in pr_in else pr_in.get("text")
                    current["promo"]["banner_text"] = clean_str(raw_promo_txt, 200)
                if "ends_at" in pr_in:
                    ea = clean_str(pr_in["ends_at"], 25)
                    if ea:
                        try:
                            datetime.date.fromisoformat(ea[:10])
                            current["promo"]["ends_at"] = ea[:10]
                        except Exception:
                            conn.execute("ROLLBACK")
                            return None, "Ngày kết thúc khuyến mãi không hợp lệ (YYYY-MM-DD)."
                    else:
                        current["promo"]["ends_at"] = ""

            if isinstance(patch.get("display"), dict):
                d_in = patch["display"]
                for bk in ("show_pricing", "show_smart_filter", "show_roadmap"):
                    if bk in d_in:
                        current["display"][bk] = bool(d_in[bk])
                if "font_scale" in d_in:
                    try:
                        fs = int(d_in["font_scale"])
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Cỡ chữ phải là số nguyên từ 90 đến 125."
                    current["display"]["font_scale"] = max(90, min(125, fs))
                if "card_radius" in d_in:
                    cr = clean_str(d_in["card_radius"], 16)
                    if cr == "classic":
                        cr = "sharp"
                    if cr not in ("sharp", "round", "pill"):
                        conn.execute("ROLLBACK")
                        return None, "Kiểu bo góc thẻ không hợp lệ (chọn sharp, round hoặc pill)."
                    current["display"]["card_radius"] = cr
                if "footer_text" in d_in:
                    current["display"]["footer_text"] = clean_str(d_in["footer_text"], 200)

            if isinstance(patch.get("safety"), dict):
                s_in = patch["safety"]
                if "session_limit_min" in s_in:
                    try:
                        sl = int(s_in["session_limit_min"])
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Thời lượng mỗi lượt học không hợp lệ."
                    current["safety"]["session_limit_min"] = max(5, min(60, sl))
                if "daily_limit_min" in s_in:
                    try:
                        dl = int(s_in["daily_limit_min"])
                    except Exception:
                        conn.execute("ROLLBACK")
                        return None, "Giới hạn tổng thời gian học mỗi ngày không hợp lệ."
                    current["safety"]["daily_limit_min"] = max(10, min(240, dl))
                if "enable_kid_lock" in s_in:
                    current["safety"]["enable_kid_lock"] = bool(s_in["enable_kid_lock"])
                if "break_reminder_text" in s_in:
                    bt = clean_str(s_in["break_reminder_text"], 180)
                    if bt:
                        current["safety"]["break_reminder_text"] = bt

            # Clear stale custom static QR if receiving bank BIN or account number changed
            next_bank_key = (current["bank"].get("bank_bin"), current["bank"].get("account_no"))
            if next_bank_key != prev_bank_key:
                conn.execute("DELETE FROM site_media WHERE slot = 'payment_qr'")

            now_iso = utc_now_iso()
            if save_backup:
                backup_blob = prev_raw if prev_raw else json.dumps(self._merge_site_config_raw(""), ensure_ascii=False)
                conn.execute(
                    """INSERT INTO site_settings (key, value, updated_at) VALUES ('site_config_backup_prev', ?, ?)
                       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
                    (backup_blob, now_iso),
                )

            rev_row = conn.execute("SELECT value FROM site_settings WHERE key = 'site_config_revision'").fetchone()
            try:
                next_rev = int(rev_row["value"]) + 1 if rev_row else 1
            except Exception:
                next_rev = 1
            conn.execute(
                """INSERT INTO site_settings (key, value, updated_at) VALUES ('site_config_revision', ?, ?)
                   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
                (str(next_rev), now_iso),
            )

            serialized = json.dumps(current, ensure_ascii=False)
            conn.execute(
                """INSERT INTO site_settings (key, value, updated_at) VALUES ('site_config', ?, ?)
                   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
                (serialized, now_iso),
            )
            conn.execute("COMMIT")
            return self._merge_site_config_raw(serialized), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def export_site_config(self) -> Dict[str, Any]:
        """Exports sanitized site_config JSON backup (never includes secrets/tokens/passwords)."""
        return {
            "schema_version": 7,
            "exported_at": utc_now_iso(),
            "config": self.get_site_config(),
            "media_slots": sorted(self.list_site_media().keys()),
        }

    def import_site_config(self, payload: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if not isinstance(payload, dict):
            return None, "Tệp sao lưu cấu hình không hợp lệ."
        if "config" in payload:
            if not isinstance(payload["config"], dict):
                return None, "Trường 'config' trong tệp sao lưu bị lỗi định dạng."
            cfg_patch = payload["config"]
        else:
            cfg_patch = payload
        known_sections = {"plans", "trial", "promo", "bank", "brand", "certificate", "points", "display", "safety"}
        if not any(k in cfg_patch and isinstance(cfg_patch[k], dict) for k in known_sections):
            return None, "Tệp sao lưu không chứa mục cấu hình hợp lệ nào."
        return self.save_site_config(cfg_patch, save_backup=True)

    def rollback_site_config(self) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        prev_raw = self.get_setting("site_config_backup_prev", "")
        if not prev_raw:
            return None, "Chưa có bản sao lưu trước đó để khôi phục."
        try:
            parsed = json.loads(prev_raw)
            if not isinstance(parsed, dict):
                return None, "Bản sao lưu bị lỗi định dạng."
        except Exception:
            return None, "Bản sao lưu bị lỗi định dạng."
        return self.save_site_config(parsed, save_backup=True)

    def reset_site_config_section(self, section: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        defaults = build_default_site_config()
        if section == "display_safety":
            return self.save_site_config({"display": defaults["display"], "safety": defaults["safety"]}, save_backup=True)
        if section not in ("plans", "trial", "promo", "brand", "certificate", "points", "display", "safety"):
            return None, "Mục cấu hình cần khôi phục không hợp lệ."
        return self.save_site_config({section: defaults[section]}, save_backup=True)

    def get_public_site_config(self) -> Dict[str, Any]:
        conn = self.connect()
        try:
            row = conn.execute("SELECT value, updated_at FROM site_settings WHERE key = 'site_config'").fetchone()
            rev_row = conn.execute("SELECT value FROM site_settings WHERE key = 'site_config_revision'").fetchone()
            cfg = self._merge_site_config_raw(row["value"] if row else "")
            cfg_version = row["updated_at"] if row else "default"
            try:
                cfg_revision = int(rev_row["value"]) if rev_row else 0
            except Exception:
                cfg_revision = 0
        finally:
            conn.close()
        media_map = self.list_site_media()
        bank = copy.deepcopy(cfg["bank"])
        default_bank = get_bank_config()
        if "payment_qr" in media_map:
            bank["static_qr_url"] = media_map["payment_qr"]
        elif bank.get("bank_bin") == default_bank["bank_bin"] and bank.get("account_no") == default_bank["account_no"]:
            bank["static_qr_url"] = "/images/vietqr-bidv.jpg"
        else:
            bank["static_qr_url"] = ""
        enabled_plans = [cfg["plans"][k] for k in ("monthly", "yearly", "lifetime") if cfg["plans"][k].get("enabled", True)]
        if not enabled_plans:
            enabled_plans = [cfg["plans"]["monthly"]]
        public_promo = copy.deepcopy(cfg["promo"])
        ends_at = str(public_promo.get("ends_at") or "").strip()[:10]
        if public_promo.get("enabled") and ends_at:
            try:
                if datetime.date.fromisoformat(ends_at) < datetime.date.today():
                    public_promo["enabled"] = False
            except Exception:
                pass
        return {
            "version": cfg_version,
            "revision": cfg_revision,
            "plans": enabled_plans,
            "all_plans": cfg["plans"],
            "trial": cfg["trial"],
            "promo": public_promo,
            "bank": bank,
            "brand": cfg["brand"],
            "certificate": cfg["certificate"],
            "points": cfg["points"],
            "display": cfg["display"],
            "safety": cfg["safety"],
            "ranks": POINT_RANKS,
            "payment_mode": self.get_payment_mode(),
            "webhook_configured": bool(os.environ.get("PAYMENT_WEBHOOK_SECRET", "").strip()),
        }

    def get_payment_config(self) -> Dict[str, Any]:
        pub = self.get_public_site_config()
        return {
            "plans": pub["plans"],
            "all_plans": pub["all_plans"],
            "trial": pub["trial"],
            "bank": pub["bank"],
            "payment_mode": pub["payment_mode"],
            "webhook_configured": pub["webhook_configured"],
        }

    def _enrich_order_dict(self, row_dict: Dict[str, Any]) -> Dict[str, Any]:
        cfg = self.get_site_config()
        plan_key = row_dict.get("plan", "monthly")
        plan_meta = cfg["plans"].get(plan_key, cfg["plans"]["monthly"])
        out = dict(row_dict)
        out["plan_name"] = plan_meta["name"]
        out["price_label"] = format_vnd(out.get("amount", plan_meta["amount"]))
        if out.get("original_amount") and int(out["original_amount"]) > int(out.get("amount") or 0):
            out["original_price_label"] = format_vnd(out["original_amount"])
        out["vietqr_url"] = build_vietqr_url(out["amount"], out["code"], cfg["bank"])
        return out

    def create_payment_order(
        self, user_id: int, plan_key: str, promo_code: str = ""
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        import support_store

        support_store.ensure_tables(self)
        promo_code = (promo_code or "").strip()
        cfg = self.get_site_config()
        if plan_key not in cfg["plans"]:
            return None, "Gói học không hợp lệ (chọn 1 tháng, 1 năm hoặc vĩnh viễn)."
        plan_meta = cfg["plans"][plan_key]
        if not plan_meta.get("enabled", True):
            return None, "Gói học này hiện đang tạm ngưng. Vui lòng chọn gói khác."
        live_amount = int(plan_meta["amount"])
        live_days = plan_meta["days"]
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            u = conn.execute("SELECT id, email, full_name, phone, approval_status FROM users WHERE id = ?", (user_id,)).fetchone()
            if not u:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy tài khoản."
            if u["approval_status"] in ("suspended", "rejected"):
                conn.execute("ROLLBACK")
                return None, "Tài khoản đang bị tạm khóa. Vui lòng liên hệ Zalo Vuihoccungcon."
            original_amount = live_amount
            applied_code = None
            if promo_code:
                final_amt, applied_code, perr = support_store.apply_discount_in_tx(
                    conn, promo_code, user_id, plan_key, live_amount
                )
                if perr or final_amt is None:
                    conn.execute("ROLLBACK")
                    return None, perr or "Mã giảm giá không hợp lệ."
                live_amount = int(final_amt)
            # Reuse existing open reported order or pending order with matching live price/days
            existing = conn.execute(
                """SELECT * FROM payment_orders
                   WHERE user_id = ? AND plan = ? AND status IN ('pending', 'reported')
                   ORDER BY id DESC LIMIT 1""",
                (user_id, plan_key),
            ).fetchone()
            if existing and (
                (existing["status"] == "reported" and not promo_code)
                or (
                    int(existing["amount"]) == live_amount
                    and existing["plan_days"] == live_days
                    and (existing["promo_code"] or None) == applied_code
                )
            ):
                conn.execute("COMMIT")
                return self._enrich_order_dict(dict(existing)), None

            code = ""
            for _ in range(12):
                cand = "VHC" + "".join(secrets.choice(CROCKFORD_ALPHA) for _ in range(6))
                taken = conn.execute("SELECT 1 FROM payment_orders WHERE code = ?", (cand,)).fetchone()
                if not taken:
                    code = cand
                    break
            if not code:
                conn.execute("ROLLBACK")
                return None, "Không thể tạo mã đơn hàng lúc này. Vui lòng thử lại."

            cur = conn.execute(
                """INSERT INTO payment_orders (user_id, plan, amount, plan_days, code, status, created_at, promo_code, original_amount)
                   VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)""",
                (user_id, plan_key, live_amount, live_days, code, now, applied_code, original_amount),
            )
            row = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (cur.lastrowid,)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(row)), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def report_payment_order(
        self, user_id: int, order_code: str, payer_note: Any = ""
    ) -> Tuple[Optional[Dict[str, Any]], bool, Optional[str]]:
        """Marks an order as reported by customer; optionally grants ONE-TIME 24h instant access when payment_mode='instant24h'."""
        code_clean = clean_str(order_code, 20).upper()
        note_clean = clean_str(payer_note, 200)
        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        mode = self.get_payment_mode()
        instant_granted = False

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            order = conn.execute(
                "SELECT * FROM payment_orders WHERE code = ? AND user_id = ?",
                (code_clean, user_id),
            ).fetchone()
            if not order:
                conn.execute("ROLLBACK")
                return None, False, "Không tìm thấy đơn thanh toán này."
            if order["status"] == "paid":
                conn.execute("COMMIT")
                return self._enrich_order_dict(dict(order)), False, None
            if order["status"] in ("rejected", "expired"):
                conn.execute("ROLLBACK")
                return None, False, "Đơn thanh toán này đã bị hủy. Vui lòng tạo đơn mới hoặc liên hệ Zalo 0355346135."

            grant_until = order["grant_until"]
            if mode == "instant24h" and grant_until is None:
                # Strict anti-abuse: allow 24h instant preview at most ONCE per account,
                # ONLY when account does NOT already have active paid/approved access, and never after a rejected order!
                prior_used = conn.execute(
                    """SELECT COUNT(*) AS c FROM payment_orders
                       WHERE user_id = ? AND (grant_until IS NOT NULL OR status = 'rejected')""",
                    (user_id,),
                ).fetchone()["c"]
                u = conn.execute(
                    "SELECT id, role, approval_status, access_revoked, access_expires_at FROM users WHERE id = ?",
                    (user_id,),
                ).fetchone()
                has_active_access = bool(
                    u
                    and (
                        u["role"] == "admin"
                        or (
                            u["approval_status"] == "approved"
                            and (u["access_expires_at"] is None or u["access_expires_at"] > now_iso)
                        )
                    )
                )
                if (
                    prior_used == 0
                    and u
                    and not has_active_access
                    and not u["access_revoked"]
                    and u["approval_status"] not in ("suspended", "rejected")
                ):
                    exp_24h = (now_dt + datetime.timedelta(hours=24)).isoformat()
                    grant_until = exp_24h
                    instant_granted = True
                    conn.execute(
                        """UPDATE users
                           SET approval_status = 'approved',
                               is_trial = 0,
                               access_expires_at = ?,
                               admin_note = 'Tự mở tạm 24h chờ đối soát VietQR'
                           WHERE id = ?""",
                        (exp_24h, user_id),
                    )

            conn.execute(
                """UPDATE payment_orders
                   SET status = 'reported',
                       payer_note = CASE WHEN ? != '' THEN ? ELSE payer_note END,
                       reported_at = COALESCE(reported_at, ?),
                       grant_until = ?
                   WHERE id = ?""",
                (note_clean, note_clean, now_iso, grant_until, order["id"]),
            )
            updated = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order["id"],)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(updated)), instant_granted, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def _grant_plan_in_tx(
        self,
        conn: sqlite3.Connection,
        user_id: int,
        plan_key: str,
        admin_id: Optional[int],
        note: str,
        plan_days_snapshot: Optional[int] = None,
    ) -> None:
        cfg = self.get_site_config()
        plan_meta = cfg["plans"].get(plan_key, cfg["plans"]["monthly"])
        # Lifetime is always None; otherwise prefer the snapshotted order plan_days if present
        if plan_key == "lifetime":
            days_to_grant: Optional[int] = None
        else:
            days_to_grant = int(plan_days_snapshot) if plan_days_snapshot is not None else int(plan_meta["days"] or 30)

        now_dt = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
        now_iso = now_dt.isoformat()
        u = conn.execute(
            "SELECT id, role, approval_status, is_trial, access_expires_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not u or u["role"] == "admin":
            return
        if days_to_grant is None:
            new_exp = None
        else:
            base_dt = now_dt
            if u["approval_status"] == "approved" and not u["is_trial"] and u["access_expires_at"] is None:
                # Already paid lifetime — keep lifetime!
                new_exp = None
            else:
                # Preserve remaining real paid access, but NEVER carry over free trial or 24h temp preview!
                if u["approval_status"] == "approved" and not u["is_trial"] and u["access_expires_at"]:
                    parsed = parse_utc_iso(u["access_expires_at"])
                    if parsed and parsed > now_dt:
                        is_temp_preview = bool(
                            conn.execute(
                                "SELECT 1 FROM payment_orders WHERE user_id = ? AND grant_until = ? LIMIT 1",
                                (user_id, u["access_expires_at"]),
                            ).fetchone()
                        )
                        if not is_temp_preview:
                            base_dt = parsed
                new_exp = (base_dt + datetime.timedelta(days=int(days_to_grant))).isoformat()

        conn.execute(
            """UPDATE users
               SET approval_status = 'approved',
                   is_trial = 0,
                   access_revoked = 0,
                   access_expires_at = ?,
                   approved_by = COALESCE(?, approved_by),
                   approved_at = ?,
                   admin_note = ?
               WHERE id = ?""",
            (new_exp, admin_id, now_iso, clean_str(note, 200), user_id),
        )

    def admin_list_payments(self) -> Dict[str, Any]:
        conn = self.connect()
        try:
            rows = conn.execute(
                """SELECT o.*, u.email AS user_email, u.full_name AS user_name, u.phone AS user_phone,
                          u.approval_status AS user_status, u.access_expires_at AS user_expires_at
                   FROM payment_orders o
                   JOIN users u ON u.id = o.user_id
                   ORDER BY
                     CASE o.status WHEN 'reported' THEN 0 WHEN 'pending' THEN 1 WHEN 'paid' THEN 2 ELSE 3 END,
                     o.id DESC
                   LIMIT 200"""
            ).fetchall()
            orders = [self._enrich_order_dict(dict(r)) for r in rows]
            stats = {"total": len(orders), "reported": 0, "pending": 0, "paid": 0, "revenue": 0}
            for o in orders:
                st = o["status"]
                if st in ("reported", "pending", "paid"):
                    stats[st] += 1
                if st == "paid":
                    stats["revenue"] += int(o["amount"] or 0)
            return {
                "stats": stats,
                "orders": orders,
                "payment_mode": self.get_payment_mode(),
                "webhook_configured": bool(os.environ.get("PAYMENT_WEBHOOK_SECRET", "").strip()),
            }
        finally:
            conn.close()

    def admin_resolve_payment_order(
        self, admin_id: int, order_id: int, action: str, note: Optional[str] = None
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if action not in ("approve", "reject"):
            return None, "Hành động xử lý đơn không hợp lệ."
        now_iso = utc_now_iso()
        cfg = self.get_site_config()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            order = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order_id,)).fetchone()
            if not order:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy đơn thanh toán."
            if order["status"] == "paid":
                conn.execute("ROLLBACK")
                return None, "Đơn thanh toán này đã được xác nhận trước đó."

            note_clean = clean_str(note, 200) if note is not None else order["admin_note"]
            plan_name = cfg["plans"].get(order["plan"], {}).get("name", order["plan"])
            if action == "approve":
                conn.execute(
                    """UPDATE payment_orders
                       SET status = 'paid', paid_at = ?, approved_by = ?, admin_note = ?
                       WHERE id = ?""",
                    (now_iso, admin_id, note_clean or "Đã xác nhận thanh toán VietQR", order_id),
                )
                self._grant_plan_in_tx(
                    conn,
                    order["user_id"],
                    order["plan"],
                    admin_id,
                    f"Đã thanh toán {plan_name} ({order['code']})",
                    plan_days_snapshot=order["plan_days"],
                )
                import support_store
                support_store.finalize_order_promo_in_tx(conn, order)
            else:
                conn.execute(
                    """UPDATE payment_orders
                       SET status = 'rejected', approved_by = ?, admin_note = ?
                       WHERE id = ?""",
                    (admin_id, note_clean or "Không tìm thấy giao dịch chuyển khoản", order_id),
                )
                if order["grant_until"] is not None:
                    cur_u = conn.execute(
                        "SELECT access_expires_at, role FROM users WHERE id = ?",
                        (order["user_id"],),
                    ).fetchone()
                    if cur_u and cur_u["role"] != "admin" and cur_u["access_expires_at"] == order["grant_until"]:
                        conn.execute(
                            "UPDATE users SET approval_status = 'suspended', admin_note = 'Thu hồi do đơn thanh toán bị từ chối' WHERE id = ? AND role != 'admin'",
                            (order["user_id"],),
                        )
                        conn.execute("DELETE FROM sessions WHERE user_id = ?", (order["user_id"],))

            updated = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order_id,)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(updated)), None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def process_payment_webhook(
        self, txn_id: str, transfer_amount: int, content: str, transfer_type: str = "in"
    ) -> Tuple[Optional[Dict[str, Any]], str]:
        """Idempotent automatic bank transfer matching (SePay / Casso compatible)."""
        if str(transfer_type).lower() not in ("in", "credit", "+"):
            return None, "ignored_outgoing"
        txn_clean = clean_str(str(txn_id), 120)
        if not txn_clean:
            return None, "missing_txn_id"
        m = ORDER_CODE_RE.search(str(content or ""))
        if not m:
            return None, "no_order_code"
        code = m.group(0).upper()
        now_iso = utc_now_iso()
        cfg = self.get_site_config()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            dup = conn.execute("SELECT id, code FROM payment_orders WHERE provider_txn_id = ?", (txn_clean,)).fetchone()
            if dup:
                conn.execute("COMMIT")
                return {"id": dup["id"], "code": dup["code"], "deduplicated": True}, "already_processed"

            order = conn.execute("SELECT * FROM payment_orders WHERE code = ?", (code,)).fetchone()
            if not order:
                conn.execute("ROLLBACK")
                return None, "order_not_found"
            if order["status"] not in ("pending", "reported"):
                conn.execute("COMMIT")
                return {"id": order["id"], "code": code, "deduplicated": True}, "already_settled"
            if int(transfer_amount) < int(order["amount"]):
                conn.execute("ROLLBACK")
                return None, "insufficient_amount"

            owner_row = conn.execute("SELECT approval_status FROM users WHERE id = ?", (order["user_id"],)).fetchone()
            if not owner_row or owner_row["approval_status"] in ("suspended", "rejected"):
                conn.execute("ROLLBACK")
                return None, "user_suspended"

            plan_name = cfg["plans"].get(order["plan"], {}).get("name", order["plan"])
            conn.execute(
                """UPDATE payment_orders
                   SET status = 'paid', paid_at = ?, provider_txn_id = ?, admin_note = 'Tự động khớp Webhook VietQR'
                   WHERE id = ?""",
                (now_iso, txn_clean, order["id"]),
            )
            self._grant_plan_in_tx(
                conn,
                order["user_id"],
                order["plan"],
                None,
                f"Tự động kích hoạt {plan_name} ({code})",
                plan_days_snapshot=order["plan_days"],
            )
            import support_store
            support_store.finalize_order_promo_in_tx(conn, order)
            updated = conn.execute("SELECT * FROM payment_orders WHERE id = ?", (order["id"],)).fetchone()
            conn.execute("COMMIT")
            return self._enrich_order_dict(dict(updated)), "paid"
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ---------- Media Upload CMS (Public Slots + Scoped Per-Account Backgrounds & Photo Avatars) ----------

    def parse_media_slot(self, slot: str) -> Optional[Tuple[str, str, Optional[int]]]:
        """Returns (scope, kind, target_id) or None if invalid.
        scope: 'public' or 'scoped'."""
        if not isinstance(slot, str) or not slot or len(slot) > 80:
            return None
        if slot in (
            "site_bg",
            "cover_bg",
            "cover_hero_1",
            "cover_hero_2",
            "teacher_avatar",
            "cert_bg",
            "payment_qr",
            "promo_slide_1",
            "promo_slide_2",
            "promo_slide_3",
            "hero_slide_1",
            "hero_slide_2",
            "hero_slide_3",
        ):
            return ("public", slot, None)
        if slot.startswith("world_card:"):
            tid = slot.split(":", 1)[1]
            if tid in VALID_GAMES_BY_TOPIC:
                return ("public", "world_card", None)
            return None
        m_ev = re.fullmatch(r"event_img:([1-9]\d{0,11})", slot)
        if m_ev:
            eid = int(m_ev.group(1))
            if 1 <= eid <= MAX_SQLITE_INT:
                return ("public", "event_img", eid)
            return None
        m_u = re.fullmatch(r"(user_bg|user_avatar):([1-9]\d{0,11})", slot)
        if m_u:
            uid = int(m_u.group(2))
            if 1 <= uid <= MAX_SQLITE_INT:
                return ("scoped", m_u.group(1), uid)
            return None
        m_c = re.fullmatch(r"child_avatar:([1-9]\d{0,11})", slot)
        if m_c:
            cid = int(m_c.group(1))
            if 1 <= cid <= MAX_SQLITE_INT:
                return ("scoped", "child_avatar", cid)
            return None
        return None

    def is_valid_media_slot(self, slot: str) -> bool:
        return self.parse_media_slot(slot) is not None

    def can_access_media_slot(self, slot: str, user: Optional[Dict[str, Any]]) -> bool:
        parsed = self.parse_media_slot(slot)
        if not parsed:
            return False
        scope, kind, target_id = parsed
        if scope == "public":
            return True
        if not user:
            return False
        if user.get("role") == "admin":
            return True
        if kind in ("user_bg", "user_avatar"):
            return user.get("id") == target_id
        if kind == "child_avatar":
            conn = self.connect()
            try:
                row = conn.execute("SELECT user_id FROM children WHERE id = ?", (target_id,)).fetchone()
                return bool(row and row["user_id"] == user.get("id"))
            finally:
                conn.close()
        return False

    def verify_scoped_target_exists(self, slot: str) -> bool:
        parsed = self.parse_media_slot(slot)
        if not parsed:
            return False
        scope, kind, target_id = parsed
        if scope == "public":
            if kind == "event_img":
                conn = self.connect()
                try:
                    return bool(conn.execute("SELECT 1 FROM school_events WHERE id = ?", (target_id,)).fetchone())
                finally:
                    conn.close()
            return True
        conn = self.connect()
        try:
            if kind in ("user_bg", "user_avatar"):
                return bool(conn.execute("SELECT 1 FROM users WHERE id = ?", (target_id,)).fetchone())
            if kind == "child_avatar":
                return bool(conn.execute("SELECT 1 FROM children WHERE id = ?", (target_id,)).fetchone())
            return False
        finally:
            conn.close()

    def list_site_media(self) -> Dict[str, str]:
        """Lists ONLY public site media slots (excludes private per-account/child scoped media)."""
        conn = self.connect()
        try:
            rows = conn.execute(
                "SELECT slot, sha256 FROM site_media WHERE slot NOT LIKE 'user_%' AND slot NOT LIKE 'child_%'"
            ).fetchall()
            return {
                r["slot"]: f"/media/{urllib.parse.quote(r['slot'], safe=':')}?v={r['sha256'][:10]}"
                for r in rows
            }
        finally:
            conn.close()

    def get_site_media(self, slot: str) -> Optional[Dict[str, Any]]:
        if not self.is_valid_media_slot(slot):
            return None
        conn = self.connect()
        try:
            row = conn.execute(
                "SELECT slot, mime, data, sha256, size, updated_at FROM site_media WHERE slot = ?",
                (slot,),
            ).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def put_site_media(self, slot: str, mime: str, data_bytes: bytes, actor_id: int) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if not self.is_valid_media_slot(slot):
            return None, "Vị trí ảnh không hợp lệ."
        if not self.verify_scoped_target_exists(slot):
            return None, "Đối tượng gắn ảnh không tồn tại."
        if mime not in ("image/png", "image/jpeg", "image/webp"):
            return None, "Chỉ hỗ trợ định dạng ảnh PNG, JPG hoặc WebP."
        if not data_bytes or len(data_bytes) > 1_600_000:
            return None, "Ảnh tải lên phải nhỏ hơn 1.5 MB."
        digest = hashlib.sha256(data_bytes).hexdigest()
        now_iso = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """INSERT INTO site_media (slot, mime, data, sha256, size, updated_by, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(slot) DO UPDATE SET
                     mime = excluded.mime,
                     data = excluded.data,
                     sha256 = excluded.sha256,
                     size = excluded.size,
                     updated_by = excluded.updated_by,
                     updated_at = excluded.updated_at""",
                (slot, mime, sqlite3.Binary(data_bytes), digest, len(data_bytes), actor_id, now_iso),
            )
            conn.execute("COMMIT")
            return {
                "slot": slot,
                "url": f"/media/{urllib.parse.quote(slot, safe=':')}?v={digest[:10]}",
                "size": len(data_bytes),
                "mime": mime,
            }, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def delete_site_media(self, slot: str) -> bool:
        if not self.is_valid_media_slot(slot):
            return False
        conn = self.connect()
        try:
            with conn:
                conn.execute("DELETE FROM site_media WHERE slot = ?", (slot,))
            return True
        finally:
            conn.close()

    # ---------- School Events Calendar & Parent Notifications ----------

    def _enrich_events(self, conn: sqlite3.Connection, rows: List[sqlite3.Row], user_id: Optional[int] = None) -> List[Dict[str, Any]]:
        if not rows:
            return []
        ev_media = {
            r["slot"]: f"/media/{urllib.parse.quote(r['slot'], safe=':')}?v={r['sha256'][:10]}"
            for r in conn.execute("SELECT slot, sha256 FROM site_media WHERE slot LIKE 'event_img:%'").fetchall()
        }
        reads_map: Dict[int, Dict[str, Any]] = {}
        if user_id is not None:
            for rr in conn.execute(
                "SELECT event_id, read_at, rsvp_status FROM event_reads WHERE user_id = ?",
                (user_id,),
            ).fetchall():
                reads_map[rr["event_id"]] = {"read_at": rr["read_at"], "rsvp_status": rr["rsvp_status"]}

        stats_rows = conn.execute(
            """SELECT event_id,
                      COUNT(*) AS read_count,
                      SUM(CASE WHEN rsvp_status = 'going' THEN 1 ELSE 0 END) AS going_count,
                      SUM(CASE WHEN rsvp_status = 'maybe' THEN 1 ELSE 0 END) AS maybe_count
               FROM event_reads GROUP BY event_id"""
        ).fetchall()
        stats_map = {
            sr["event_id"]: {
                "read_count": int(sr["read_count"] or 0),
                "going_count": int(sr["going_count"] or 0),
                "maybe_count": int(sr["maybe_count"] or 0),
            }
            for sr in stats_rows
        }

        today_str = today_local_str()
        out = []
        for r in rows:
            d = dict(r)
            eid = d["id"]
            d["pinned"] = bool(d["pinned"])
            d["notify_parents"] = bool(d["notify_parents"])
            d["image_url"] = ev_media.get(f"event_img:{eid}")
            d["is_upcoming"] = bool((d["event_date"] or "") >= today_str)
            st = stats_map.get(eid, {"read_count": 0, "going_count": 0, "maybe_count": 0})
            d.update(st)
            if user_id is not None:
                uinfo = reads_map.get(eid)
                d["is_read"] = bool(uinfo)
                d["rsvp_status"] = uinfo["rsvp_status"] if uinfo else None
            out.append(d)
        return out

    def list_events_for_user(self, user_id: int) -> Dict[str, Any]:
        conn = self.connect()
        try:
            rows = conn.execute(
                """SELECT * FROM school_events
                   ORDER BY pinned DESC, event_date DESC, id DESC
                   LIMIT 100"""
            ).fetchall()
            events = self._enrich_events(conn, rows, user_id=user_id)
            rel_data = self._list_app_releases_conn(conn, user_id=user_id)
            unread_events = sum(1 for e in events if e["notify_parents"] and not e["is_read"])
            unread_releases = sum(1 for r in rel_data["releases"] if not r.get("is_read"))
            unread_count = unread_events + unread_releases
            pinned = next((e for e in events if e["pinned"]), None)
            return {
                "events": events,
                "releases": rel_data["releases"],
                "current_version": rel_data["current"],
                "latest_release": rel_data["latest_release"],
                "unread_releases": unread_releases,
                "unread_count": unread_count,
                "pinned_event": pinned,
            }
        finally:
            conn.close()

    def mark_event_read(self, user_id: int, event_id: int) -> bool:
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            exists = conn.execute("SELECT 1 FROM school_events WHERE id = ?", (event_id,)).fetchone()
            if not exists:
                conn.execute("ROLLBACK")
                return False
            conn.execute(
                """INSERT INTO event_reads (event_id, user_id, read_at, rsvp_status)
                   VALUES (?, ?, ?, NULL)
                   ON CONFLICT(event_id, user_id) DO NOTHING""",
                (event_id, user_id, now),
            )
            conn.execute("COMMIT")
            return True
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def mark_all_events_read(self, user_id: int) -> int:
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                """INSERT OR IGNORE INTO event_reads (event_id, user_id, read_at, rsvp_status)
                   SELECT id, ?, ?, NULL FROM school_events""",
                (user_id, now),
            )
            cur_rel = conn.execute(
                """INSERT OR IGNORE INTO release_reads (version, user_id, read_at)
                   SELECT version, ?, ? FROM app_releases""",
                (user_id, now),
            )
            conn.execute("COMMIT")
            return (cur.rowcount or 0) + (cur_rel.rowcount or 0)
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def set_event_rsvp(self, user_id: int, event_id: int, rsvp_status: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if rsvp_status not in ("going", "maybe", "no"):
            return None, "Trạng thái xác nhận tham gia không hợp lệ."
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            ev = conn.execute("SELECT * FROM school_events WHERE id = ?", (event_id,)).fetchone()
            if not ev:
                conn.execute("ROLLBACK")
                return None, "Không tìm thấy sự kiện."
            conn.execute(
                """INSERT INTO event_reads (event_id, user_id, read_at, rsvp_status)
                   VALUES (?, ?, ?, ?)
                   ON CONFLICT(event_id, user_id) DO UPDATE SET rsvp_status = excluded.rsvp_status""",
                (event_id, user_id, now, rsvp_status),
            )
            enriched = self._enrich_events(conn, [ev], user_id=user_id)[0]
            conn.execute("COMMIT")
            return enriched, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_list_events(self) -> List[Dict[str, Any]]:
        conn = self.connect()
        try:
            rows = conn.execute(
                "SELECT * FROM school_events ORDER BY pinned DESC, event_date DESC, id DESC LIMIT 200"
            ).fetchall()
            return self._enrich_events(conn, rows, user_id=None)
        finally:
            conn.close()

    def admin_save_event(
        self, admin_id: int, event_id: Optional[int], payload: Dict[str, Any]
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        title = clean_str(payload.get("title"), 120)
        if len(title) < 2:
            return None, "Tiêu đề sự kiện cần ít nhất 2 ký tự."
        category = clean_str(payload.get("category") or "notice", 24)
        if category not in VALID_EVENT_CATEGORIES:
            category = "notice"
        event_date = clean_str(payload.get("event_date"), 20)[:10]
        try:
            datetime.date.fromisoformat(event_date)
        except Exception:
            return None, "Ngày sự kiện không hợp lệ (định dạng YYYY-MM-DD)."
        event_time = clean_str(payload.get("event_time", ""), 40)
        location = clean_str(payload.get("location", ""), 140)
        summary = clean_str(payload.get("summary", ""), 240)
        content = clean_str(payload.get("content", ""), 2500)
        pinned = 1 if payload.get("pinned") else 0
        notify = 1 if payload.get("notify_parents", True) else 0
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            if event_id is None:
                cur = conn.execute(
                    """INSERT INTO school_events
                       (title, category, event_date, event_time, location, summary, content,
                        pinned, notify_parents, created_by, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (title, category, event_date, event_time, location, summary, content, pinned, notify, admin_id, now, now),
                )
                eid = cur.lastrowid
            else:
                exists = conn.execute("SELECT id FROM school_events WHERE id = ?", (event_id,)).fetchone()
                if not exists:
                    conn.execute("ROLLBACK")
                    return None, "Không tìm thấy sự kiện để cập nhật."
                conn.execute(
                    """UPDATE school_events
                       SET title = ?, category = ?, event_date = ?, event_time = ?, location = ?,
                           summary = ?, content = ?, pinned = ?, notify_parents = ?, updated_at = ?
                       WHERE id = ?""",
                    (title, category, event_date, event_time, location, summary, content, pinned, notify, now, event_id),
                )
                eid = event_id
            row = conn.execute("SELECT * FROM school_events WHERE id = ?", (eid,)).fetchone()
            enriched = self._enrich_events(conn, [row], user_id=None)[0]
            conn.execute("COMMIT")
            return enriched, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_delete_event(self, event_id: int) -> bool:
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute("DELETE FROM school_events WHERE id = ?", (event_id,))
            conn.execute("DELETE FROM site_media WHERE slot = ?", (f"event_img:{event_id}",))
            conn.execute("COMMIT")
            return cur.rowcount > 0
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ==================== v11.3: Versioned App Releases & 1-Click Update ====================

    @staticmethod
    def _parse_and_normalize_version(version: str) -> Tuple[Optional[str], Optional[Tuple[int, int, int]]]:
        m = re.fullmatch(r"v([0-9]{1,6})\.([0-9]{1,6})(?:\.([0-9]{1,6}))?", str(version or "").strip(), re.ASCII)
        if not m:
            return None, None
        maj, mn, patch = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)
        canon = f"v{maj}.{mn}" if patch == 0 else f"v{maj}.{mn}.{patch}"
        return canon, (maj, mn, patch)

    @staticmethod
    def _version_tuple(version: str) -> Tuple[int, int, int]:
        _, tup = Database._parse_and_normalize_version(version)
        return tup if tup is not None else (0, 0, 0)

    def _seed_app_releases(self) -> None:
        now = utc_now_iso()
        seeds = [
            (
                "v11.0",
                "2026-12-15",
                "Ra mắt Phòng Chơi Diệu Kỳ (+30 trò chơi tương tác mới) & Giọng AI Cô Trang",
                [
                    "Thêm 30 trò Phòng Chơi Diệu Kỳ: Nấu ăn, Bảng bận rộn, Thị trấn, Hộp nhạc, Xứ tuyết & Khủng long",
                    "Nâng cấp giọng đọc chính Cô Trang ấm áp dịu dàng với 13 mức tốc độ chậm cho bé 2–5 tuổi",
                    "Nâng cấp bảng quản trị chăm sóc phụ huynh toàn diện & hỗ trợ cài App 1 chạm",
                ],
                [
                    {"id": "pok-cook-soup", "name": "Bếp Nấu Súp Cầu Vồng", "emoji": "🍲"},
                    {"id": "pok-busy-switch", "name": "Bảng Công Tắc Thông Minh", "emoji": "⚙️"},
                    {"id": "pok-town-train", "name": "Ga Tàu Hỏa Xuyên Rừng", "emoji": "🚂"},
                    {"id": "pok-music-rainbow", "name": "Đàn Gỗ Cầu Vồng", "emoji": "🎹"},
                    {"id": "pok-snow-man", "name": "Đắp Người Tuyết Mùa Đông", "emoji": "⛄"},
                    {"id": "pok-dino-egg", "name": "Ấp Trứng Khủng Long Nhí", "emoji": "🦕"},
                ],
                260,
            ),
            (
                "v11.2",
                "2026-12-16",
                "Bìa 1 trang không cuộn, Phiếu Bé Ngoan gọn đẹp & Chống vuốt nhầm iPhone",
                [
                    "Thiết kế bìa ngoài gọn đúng 1 trang trên iPhone, Android, macOS & Windows",
                    "Phiếu Bé Ngoan mới nhiều hình ảnh to rực rỡ, hiện trọn nút Trò tiếp không cần kéo xuống",
                    "Thêm nút tắt/bật toàn bộ nhạc nền 1 chạm ngay bên ngoài",
                    "Chống chạm nhầm đáp án khi vuốt cuộn màn hình trên iPhone & Android",
                ],
                [],
                260,
            ),
            (
                "v11.3",
                "2026-12-16",
                "Nút Cập Nhật 1 Chạm, Thông Báo Phiên Bản Mới & Lịch Nhắc Học 19h–20h–21h",
                [
                    "Thêm nút Cập nhật 1 chạm giúp phụ huynh nhận ngay trò chơi & ứng dụng mới nhất",
                    "Thông báo tự động theo số phiên bản mỗi khi Cô Trang thêm trò chơi hoặc tính năng mới",
                    "Tạo lịch nhắc học buổi tối 7h tối, 8h tối, 9h tối kèm lời năn nỉ siêu dễ thương khi bé chưa vào học",
                    "Hỗ trợ tải file lịch nhắc (.ics) tự reo trên iPhone, Android, Mac & Windows kể cả khi tắt app",
                ],
                [],
                260,
            ),
            (
                "v11.4",
                "2026-12-16",
                "Giao Diện Bìa Rực Rỡ, Logo Lớn, Nhân Vật Hoạt Hình Động & Nút Liên Hệ Nhanh",
                [
                    "Nâng cấp Logo & chữ Vuihoccungcon lớn nổi bật, màu sắc tươi vui bắt mắt cho bé & phụ huynh",
                    "Thêm dàn nhân vật hoạt hình động sinh động cùng nền bầu trời cầu vồng giữ trọn 1 trang không cuộn",
                    "Thêm cụm nút liên hệ nhanh nổi góc phải: Facebook, Messenger, Zalo & Gọi Hotline 1 chạm",
                    "Cho phép Quản trị viên tự chỉnh link Facebook, Messenger, Zalo & Hotline ngay trong trang Quản Trị",
                ],
                [],
                260,
            ),
            (
                "v11.5",
                "2026-12-16",
                "Logo Động Mẹ Dạy Con Vui Vẻ, Trang Bìa Siêu Nhiều Hình Ngộ Nghĩnh & Đổi Tên 5 Giọng Độc Quyền",
                [
                    "Ra mắt Logo hoạt hình động 'Mẹ dạy con vui vẻ' mở màn 2.6 giây mượt mà (bấm vào Logo để xem lại bất kỳ lúc nào)",
                    "Thiết kế lại trang bìa ít chữ hơn, nhiều hình ngộ nghĩnh hơn với 6 thẻ tranh trò chơi nhún nhảy & 5 linh vật hoạt hình",
                    "Giữ nguyên giọng chính Cô Trang và đổi tên 5 giọng AI còn lại hoàn toàn độc quyền, sạch bản quyền: Chú Bình Minh, Cô Hoa Mai, Cô Sao Mai, Cô Hạt Sen, Cô Mây Hồng",
                ],
                [],
                260,
            ),
            (
                "v12.0",
                "2026-12-16",
                "Giao Diện Bìa Đẳng Cấp Kiểu Monkey, 2 Thanh Ảnh Chuyển Đổi Tự Quản Trị & Fix Toàn Diện Điện Thoại Dọc",
                [
                    "Thiết kế lại toàn bộ trang bìa chuyên nghiệp hiện đại: Header trắng thanh lịch, Thanh ảnh ưu đãi tự chạy trên cùng, Banner ảnh lớn chuyển cảnh & Dải 5 chỉ số nổi bật",
                    "Cho phép Quản trị viên tự tải & thay đổi trực tiếp 6 ảnh chuyển đổi (3 banner đầu trang + 3 ảnh bìa lớn) ngay trong mục Quản Trị",
                    "Sửa dứt điểm lỗi hộp Thông báo 🔔 bị che cạnh chữ & căn gọn thanh tiêu đề khi cầm dọc iPhone/Android",
                ],
                [],
                260,
            ),
            (
                "v13.0",
                "2026-12-16",
                "Lớp Học Online Trực Tuyến Kiểu Zoom, Lịch Học Theo Tài Khoản & Phân Quyền Giáo Viên Riêng",
                [
                    "Ra mắt mục Lớp Học Online (kiểu Zoom / VDO tương tác trực tiếp ngay trong web) để bé vào nghe cô giảng đúng khung giờ",
                    "Xếp lịch học linh hoạt theo từng tài khoản học viên (Thứ 2–Chủ Nhật, khung giờ riêng & bảng đếm ngược giờ học)",
                    "Hệ thống phân quyền Giáo viên (teacher) độc lập: mỗi cô quản lý riêng lớp học, mở/đóng phòng trực tuyến, điểm danh & nhận xét học sinh lớp mình mà không ảnh hưởng quyền Quản trị chính",
                    "Nâng cấp nút Tải App nổi bật góc trên phải & hộp thoại Cài App kiểu App Store cho đủ 5 nền tảng",
                ],
                [],
                260,
            ),
        ]
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            for ver, rel_date, title, notes, new_games, total_games in seeds:
                conn.execute(
                    """INSERT OR IGNORE INTO app_releases
                       (version, released_at, title, notes_json, new_games_json, total_games, created_by, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, NULL, ?)""",
                    (
                        ver,
                        rel_date,
                        title,
                        json.dumps(notes, ensure_ascii=False),
                        json.dumps(new_games, ensure_ascii=False),
                        int(total_games),
                        now,
                    ),
                )
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def _list_app_releases_conn(self, conn: sqlite3.Connection, user_id: Optional[int] = None) -> Dict[str, Any]:
        rows = conn.execute("SELECT * FROM app_releases").fetchall()
        read_set = set()
        if user_id is not None:
            rrows = conn.execute("SELECT version FROM release_reads WHERE user_id = ?", (user_id,)).fetchall()
            read_set = {r["version"] for r in rrows}
        items = []
        for r in rows:
            try:
                notes = json.loads(r["notes_json"] or "[]")
            except Exception:
                notes = []
            try:
                new_games = json.loads(r["new_games_json"] or "[]")
            except Exception:
                new_games = []
            item = {
                "version": r["version"],
                "released_at": r["released_at"],
                "title": r["title"],
                "notes": notes if isinstance(notes, list) else [],
                "new_games": new_games if isinstance(new_games, list) else [],
                "total_games": int(r["total_games"] or 260),
                "created_at": r["created_at"],
            }
            if user_id is not None:
                item["is_read"] = r["version"] in read_set
            items.append(item)
        items.sort(key=lambda x: self._version_tuple(x["version"]), reverse=True)
        latest = items[0] if items else None
        return {
            "current": latest["version"] if latest else "v11.3",
            "total_games": latest["total_games"] if latest else 260,
            "latest_release": latest,
            "releases": items,
        }

    def list_app_releases(self, user_id: Optional[int] = None) -> Dict[str, Any]:
        conn = self.connect()
        try:
            return self._list_app_releases_conn(conn, user_id=user_id)
        finally:
            conn.close()

    def suggest_next_release_version(self) -> Dict[str, Any]:
        data = self.list_app_releases()
        cur = data["current"]
        maj, mn, _patch = self._version_tuple(cur)
        nxt = f"v{maj}.{mn + 1}" if maj > 0 else "v11.4"
        return {"current": cur, "next_version": nxt, "total_games": data["total_games"]}

    def mark_release_read(self, user_id: int, version: Optional[str] = None) -> int:
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            if version:
                exists = conn.execute("SELECT 1 FROM app_releases WHERE version = ?", (version,)).fetchone()
                if not exists:
                    conn.execute("ROLLBACK")
                    return 0
                cur = conn.execute(
                    "INSERT OR IGNORE INTO release_reads (version, user_id, read_at) VALUES (?, ?, ?)",
                    (version, user_id, now),
                )
            else:
                cur = conn.execute(
                    "INSERT OR IGNORE INTO release_reads (version, user_id, read_at) SELECT version, ?, ? FROM app_releases",
                    (user_id, now),
                )
            conn.execute("COMMIT")
            return cur.rowcount or 0
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def admin_publish_release(self, admin_id: int, payload: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
        if not isinstance(payload, dict):
            return None, "Dữ liệu phiên bản không hợp lệ.", 400
        raw_ver = str(payload.get("version") or "").strip()
        if not raw_ver:
            raw_ver = self.suggest_next_release_version()["next_version"]
        if not raw_ver.startswith("v"):
            raw_ver = f"v{raw_ver}"
        canon_ver, ver_tup = self._parse_and_normalize_version(raw_ver)
        if not canon_ver or ver_tup is None:
            return None, "Số phiên bản phải có dạng v11.4 hoặc v11.4.1 (mỗi phần tối đa 6 chữ số).", 400
        raw_ver = canon_ver

        title = str(payload.get("title") or "").strip()[:140]
        if len(title) < 3:
            return None, "Vui lòng nhập tiêu đề bản cập nhật (ít nhất 3 ký tự).", 400

        raw_notes = payload.get("notes")
        notes: List[str] = []
        if isinstance(raw_notes, str):
            notes = [ln.strip()[:220] for ln in raw_notes.splitlines() if ln.strip()][:12]
        elif isinstance(raw_notes, list):
            notes = [str(ln).strip()[:220] for ln in raw_notes if str(ln).strip()][:12]

        raw_games = payload.get("new_games")
        new_games: List[Dict[str, str]] = []
        if isinstance(raw_games, list):
            for g in raw_games[:20]:
                if isinstance(g, dict) and str(g.get("name") or "").strip():
                    new_games.append({
                        "id": str(g.get("id") or "").strip()[:64],
                        "name": str(g.get("name") or "").strip()[:80],
                        "emoji": str(g.get("emoji") or "🎮").strip()[:8],
                    })
                elif isinstance(g, str) and g.strip():
                    new_games.append({"id": "", "name": g.strip()[:80], "emoji": "🎮"})

        released_at = str(payload.get("released_at") or "").strip()
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", released_at):
            released_at = utc_now_iso()[:10]

        try:
            total_games = int(payload.get("total_games") or 260)
        except Exception:
            total_games = 260
        total_games = max(1, min(9999, total_games))
        now = utc_now_iso()

        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            existing_rows = conn.execute("SELECT version FROM app_releases").fetchall()
            if any(self._version_tuple(r["version"]) == ver_tup or r["version"] == raw_ver for r in existing_rows):
                conn.execute("ROLLBACK")
                return None, f"Phiên bản {raw_ver} đã tồn tại. Hãy dùng số mới hơn nhé!", 409
            conn.execute(
                """INSERT INTO app_releases
                   (version, released_at, title, notes_json, new_games_json, total_games, created_by, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    raw_ver,
                    released_at,
                    title,
                    json.dumps(notes, ensure_ascii=False),
                    json.dumps(new_games, ensure_ascii=False),
                    total_games,
                    admin_id,
                    now,
                ),
            )
            conn.execute(
                "INSERT OR IGNORE INTO release_reads (version, user_id, read_at) VALUES (?, ?, ?)",
                (raw_ver, admin_id, now),
            )
            created = {
                "version": raw_ver,
                "released_at": released_at,
                "title": title,
                "notes": notes,
                "new_games": new_games,
                "total_games": total_games,
                "created_at": now,
                "is_read": True,
            }
            conn.execute("COMMIT")
            return created, None, 201
        except Exception:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    # ==================== v11.3: Smart Evening Study Reminders (19h, 20h, 21h) ====================

    DEFAULT_REMINDER_SLOTS = [
        {"t": "19:00", "on": True},
        {"t": "20:00", "on": True},
        {"t": "21:00", "on": True},
    ]

    @staticmethod
    def _sanitize_reminder_slots(raw_slots: Any) -> Tuple[Optional[List[Dict[str, Any]]], Optional[str]]:
        if not isinstance(raw_slots, list) or not (1 <= len(raw_slots) <= 5):
            return None, "Vui lòng chọn từ 1 đến 5 khung giờ nhắc học."
        seen = set()
        out = []
        for s in raw_slots:
            if not isinstance(s, dict):
                return None, "Khung giờ nhắc học không hợp lệ."
            t = str(s.get("t") or "").strip()
            m = re.fullmatch(r"(\d{2}):(\d{2})", t)
            if not m:
                return None, f"Giờ '{t}' không đúng định dạng HH:MM."
            hh, mm = int(m.group(1)), int(m.group(2))
            if not (0 <= hh <= 23 and 0 <= mm <= 59):
                return None, f"Giờ '{t}' ngoài phạm vi 00:00–23:59."
            if t in seen:
                continue
            seen.add(t)
            out.append({"t": t, "on": bool(s.get("on", True))})
        out.sort(key=lambda x: x["t"])
        if not out:
            return None, "Cần ít nhất 1 khung giờ hợp lệ."
        return out, None

    def get_study_reminders(
        self,
        user_id: int,
        local_date: Optional[str] = None,
        tz_offset_min: int = -420,
        child_id: Optional[int] = None,
        start_utc: Optional[str] = None,
        end_utc: Optional[str] = None,
    ) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        try:
            tz_off = max(-840, min(840, int(tz_offset_min)))
        except Exception:
            tz_off = -420

        if local_date is not None and str(local_date).strip() != "":
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(local_date).strip(), re.ASCII):
                return None, "Định dạng ngày phải là YYYY-MM-DD."
            try:
                parsed_day = datetime.datetime.strptime(str(local_date).strip(), "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)
            except ValueError:
                return None, "Ngày không hợp lệ."
            if not (2000 <= parsed_day.year <= 2100):
                return None, "Năm phải nằm trong khoảng 2000–2100."
            local_date = str(local_date).strip()
        else:
            local_dt = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=tz_off)
            local_date = local_dt.strftime("%Y-%m-%d")
            parsed_day = datetime.datetime.strptime(local_date, "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)

        # Prefer exact client-computed local-midnight UTC instants (DST-safe for 23h/25h days)
        iso_start = None
        iso_end = None
        if start_utc and end_utc:
            try:
                dt_s = datetime.datetime.fromisoformat(str(start_utc).replace("Z", "+00:00")).astimezone(datetime.timezone.utc)
                dt_e = datetime.datetime.fromisoformat(str(end_utc).replace("Z", "+00:00")).astimezone(datetime.timezone.utc)
                span_sec = (dt_e - dt_s).total_seconds()
                if 20 * 3600 <= span_sec <= 28 * 3600:
                    iso_start = dt_s.strftime("%Y-%m-%dT%H:%M:%S+00:00")
                    iso_end = dt_e.strftime("%Y-%m-%dT%H:%M:%S+00:00")
            except Exception:
                iso_start = None
                iso_end = None

        if not iso_start or not iso_end:
            iso_start = (parsed_day + datetime.timedelta(minutes=tz_off)).strftime("%Y-%m-%dT%H:%M:%S+00:00")
            iso_end = (parsed_day + datetime.timedelta(days=1, minutes=tz_off)).strftime("%Y-%m-%dT%H:%M:%S+00:00")

        conn = self.connect()
        try:
            row = conn.execute("SELECT * FROM reminder_prefs WHERE user_id = ?", (user_id,)).fetchone()
            if row:
                try:
                    slots = json.loads(row["slots_json"] or "[]")
                    if not isinstance(slots, list) or not slots:
                        slots = list(self.DEFAULT_REMINDER_SLOTS)
                except Exception:
                    slots = list(self.DEFAULT_REMINDER_SLOTS)
                prefs = {
                    "enabled": bool(row["enabled"]),
                    "slots": slots,
                    "snooze_min": int(row["snooze_min"] or 15),
                    "updated_at": row["updated_at"],
                }
            else:
                prefs = {
                    "enabled": True,
                    "slots": [dict(x) for x in self.DEFAULT_REMINDER_SLOTS],
                    "snooze_min": 15,
                    "updated_at": None,
                }

            # IDOR-safe query: only check play_history for children owned by user_id
            if child_id is not None:
                c_row = conn.execute(
                    """SELECT COUNT(*) AS cnt FROM play_history ph
                       JOIN children c ON c.id = ph.child_id
                       WHERE c.user_id = ? AND c.id = ? AND ph.played_at >= ? AND ph.played_at < ?""",
                    (user_id, child_id, iso_start, iso_end),
                ).fetchone()
            else:
                c_row = conn.execute(
                    """SELECT COUNT(*) AS cnt FROM play_history ph
                       JOIN children c ON c.id = ph.child_id
                       WHERE c.user_id = ? AND ph.played_at >= ? AND ph.played_at < ?""",
                    (user_id, iso_start, iso_end),
                ).fetchone()
            today_plays = int(c_row["cnt"]) if c_row else 0
            return {
                "prefs": prefs,
                "studied_today": today_plays > 0,
                "today_plays": today_plays,
                "local_date": local_date,
            }, None
        finally:
            conn.close()

    def save_study_reminders(self, user_id: int, payload: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        if not isinstance(payload, dict):
            return None, "Dữ liệu lịch nhắc học không hợp lệ."
        enabled = 1 if payload.get("enabled", True) else 0
        slots, serr = self._sanitize_reminder_slots(payload.get("slots", self.DEFAULT_REMINDER_SLOTS))
        if serr or not slots:
            return None, serr or "Khung giờ không hợp lệ."
        try:
            snooze = int(payload.get("snooze_min", 15))
        except Exception:
            snooze = 15
        if snooze not in (5, 10, 15, 30):
            return None, "Thời gian nhắc lại phải là 5, 10, 15 hoặc 30 phút."
        now = utc_now_iso()
        conn = self.connect(immediate=True)
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """INSERT INTO reminder_prefs (user_id, enabled, slots_json, snooze_min, updated_at)
                   VALUES (?, ?, ?, ?, ?)
                   ON CONFLICT(user_id) DO UPDATE SET
                     enabled = excluded.enabled,
                     slots_json = excluded.slots_json,
                     snooze_min = excluded.snooze_min,
                     updated_at = excluded.updated_at""",
                (user_id, enabled, json.dumps(slots, ensure_ascii=False), snooze, now),
            )
            conn.execute("COMMIT")
            return {"enabled": bool(enabled), "slots": slots, "snooze_min": snooze, "updated_at": now}, None
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()
