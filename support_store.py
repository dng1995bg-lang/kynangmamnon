"""Customer messages (guestbook -> Admin inbox) and promo / voucher codes for Vuihoccungcon.

All functions take the main `Database` object (db.py) so they reuse its SQLite connection
settings. Tables are created lazily and idempotently.
"""

from __future__ import annotations

import datetime
import re
import secrets
import sqlite3
import threading
from typing import Any, Dict, List, Optional, Tuple

_INIT_LOCK = threading.Lock()
_INITIALIZED: set = set()

CODE_ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_RE = re.compile(r"^[A-Z0-9][A-Z0-9_-]{2,23}$")
PROMO_TYPES = ("free_access", "percent", "amount")
MESSAGE_STATUSES = ("new", "read", "replied", "resolved")
MAX_FREE_DAYS = 3650


def _now_dt() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)


def _now_iso() -> str:
    return _now_dt().isoformat()


def _clean(val: Any, max_len: int) -> str:
    if val is None:
        return ""
    s = str(val).replace("\x00", "").strip()
    s = re.sub(r"[\r\t]+", " ", s)
    return s[:max_len]


def _parse_iso(val: Optional[str]) -> Optional[datetime.datetime]:
    if not val:
        return None
    try:
        dt = datetime.datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt
    except Exception:
        return None


def _key(db: Any) -> str:
    return str(getattr(db, "db_path", id(db)))


def ensure_tables(db: Any) -> None:
    k = _key(db)
    if k in _INITIALIZED:
        return
    with _INIT_LOCK:
        if k in _INITIALIZED:
            return
        conn = db.connect()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS customer_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    sender_name TEXT NOT NULL,
                    sender_contact TEXT NOT NULL DEFAULT '',
                    topic TEXT NOT NULL DEFAULT 'question',
                    message TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'new',
                    admin_reply TEXT NOT NULL DEFAULT '',
                    client_ip TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    replied_at TEXT
                );
                CREATE INDEX IF NOT EXISTS idx_cmsg_status ON customer_messages(status, created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_cmsg_user ON customer_messages(user_id, created_at DESC);

                CREATE TABLE IF NOT EXISTS promo_codes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    code TEXT UNIQUE NOT NULL,
                    code_type TEXT NOT NULL,
                    free_days INTEGER,
                    discount_percent INTEGER NOT NULL DEFAULT 0,
                    discount_amount INTEGER NOT NULL DEFAULT 0,
                    plans TEXT NOT NULL DEFAULT '',
                    max_uses INTEGER NOT NULL DEFAULT 0,
                    used_count INTEGER NOT NULL DEFAULT 0,
                    expires_at TEXT,
                    is_active INTEGER NOT NULL DEFAULT 1,
                    note TEXT NOT NULL DEFAULT '',
                    created_by INTEGER,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS promo_redemptions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    promo_id INTEGER NOT NULL REFERENCES promo_codes(id) ON DELETE CASCADE,
                    user_id INTEGER NOT NULL,
                    detail TEXT NOT NULL DEFAULT '',
                    redeemed_at TEXT NOT NULL,
                    UNIQUE(promo_id, user_id)
                );
                """
            )
            cols = {r[1] for r in conn.execute("PRAGMA table_info(payment_orders)").fetchall()}
            if cols and "promo_code" not in cols:
                conn.execute("ALTER TABLE payment_orders ADD COLUMN promo_code TEXT")
            if cols and "original_amount" not in cols:
                conn.execute("ALTER TABLE payment_orders ADD COLUMN original_amount INTEGER")
            conn.commit()
        finally:
            conn.close()
        _INITIALIZED.add(k)


def _row(r: Any) -> Dict[str, Any]:
    return dict(r) if r is not None else {}


# ======================= Customer messages =======================


def create_message(
    db: Any, user: Optional[Dict[str, Any]], payload: Dict[str, Any], client_ip: str = ""
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    name = _clean(payload.get("name") or (user or {}).get("full_name"), 80)
    contact = _clean(payload.get("contact") or (user or {}).get("phone") or (user or {}).get("email"), 120)
    topic = _clean(payload.get("topic") or "question", 24)
    if topic not in ("question", "payment", "support", "suggest", "other"):
        topic = "other"
    message = _clean(payload.get("message"), 2000)
    if len(name) < 2:
        return None, "Vui lòng nhập tên (ít nhất 2 ký tự)."
    if not user and len(contact) < 6:
        return None, "Vui lòng để lại số điện thoại / Zalo hoặc email để Cô Trang liên hệ lại."
    if len(message) < 5:
        return None, "Nội dung tin nhắn cần ít nhất 5 ký tự."
    now = _now_iso()
    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        # Simple anti-spam: max 5 messages per IP per hour
        if client_ip:
            since = (_now_dt() - datetime.timedelta(hours=1)).isoformat()
            cnt = conn.execute(
                "SELECT COUNT(*) FROM customer_messages WHERE client_ip = ? AND created_at > ?",
                (client_ip[:64], since),
            ).fetchone()[0]
            if cnt >= 5:
                conn.execute("ROLLBACK")
                return None, "Bạn đã gửi nhiều tin nhắn trong 1 giờ qua. Vui lòng thử lại sau hoặc nhắn Zalo."
        cur = conn.execute(
            """INSERT INTO customer_messages (user_id, sender_name, sender_contact, topic, message, status, client_ip, created_at)
               VALUES (?, ?, ?, ?, ?, 'new', ?, ?)""",
            ((user or {}).get("id"), name, contact, topic, message, client_ip[:64], now),
        )
        row = conn.execute("SELECT * FROM customer_messages WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.execute("COMMIT")
        out = _row(row)
        out.pop("client_ip", None)
        return out, None
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def list_my_messages(db: Any, user_id: int) -> List[Dict[str, Any]]:
    ensure_tables(db)
    conn = db.connect()
    try:
        rows = conn.execute(
            """SELECT id, sender_name, topic, message, status, admin_reply, created_at, replied_at
               FROM customer_messages WHERE user_id = ? ORDER BY id DESC LIMIT 30""",
            (user_id,),
        ).fetchall()
        return [_row(r) for r in rows]
    finally:
        conn.close()


def admin_list_messages(db: Any) -> Dict[str, Any]:
    ensure_tables(db)
    conn = db.connect()
    try:
        rows = conn.execute(
            """SELECT m.*, u.email AS user_email FROM customer_messages m
               LEFT JOIN users u ON u.id = m.user_id
               ORDER BY CASE m.status WHEN 'new' THEN 0 ELSE 1 END, m.id DESC LIMIT 300"""
        ).fetchall()
        msgs = []
        for r in rows:
            d = _row(r)
            d.pop("client_ip", None)
            msgs.append(d)
        stats = {s: 0 for s in MESSAGE_STATUSES}
        for r in conn.execute("SELECT status, COUNT(*) AS c FROM customer_messages GROUP BY status").fetchall():
            stats[r["status"]] = r["c"]
        stats["total"] = sum(stats[s] for s in MESSAGE_STATUSES)
        return {"messages": msgs, "stats": stats, "unread": stats.get("new", 0)}
    finally:
        conn.close()


def count_unread_messages(db: Any) -> int:
    ensure_tables(db)
    conn = db.connect()
    try:
        return int(conn.execute("SELECT COUNT(*) FROM customer_messages WHERE status = 'new'").fetchone()[0])
    finally:
        conn.close()


def admin_update_message(db: Any, msg_id: int, action: str, reply: Any = "") -> Tuple[bool, Optional[str]]:
    ensure_tables(db)
    if action not in ("read", "unread", "resolve", "reply"):
        return False, "Thao tác không hợp lệ."
    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT id FROM customer_messages WHERE id = ?", (msg_id,)).fetchone()
        if not row:
            conn.execute("ROLLBACK")
            return False, "Không tìm thấy tin nhắn."
        if action == "reply":
            text = _clean(reply, 2000)
            if len(text) < 2:
                conn.execute("ROLLBACK")
                return False, "Nội dung trả lời quá ngắn."
            conn.execute(
                "UPDATE customer_messages SET status = 'replied', admin_reply = ?, replied_at = ? WHERE id = ?",
                (text, _now_iso(), msg_id),
            )
        else:
            new_status = {"read": "read", "unread": "new", "resolve": "resolved"}[action]
            conn.execute("UPDATE customer_messages SET status = ? WHERE id = ?", (new_status, msg_id))
        conn.execute("COMMIT")
        return True, None
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def admin_delete_message(db: Any, msg_id: int) -> bool:
    ensure_tables(db)
    conn = db.connect(immediate=True)
    try:
        cur = conn.execute("DELETE FROM customer_messages WHERE id = ?", (msg_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ======================= Promo / voucher codes =======================


def _fmt_vnd(n: int) -> str:
    return f"{int(n):,}".replace(",", ".") + "đ"


def describe_promo(p: Dict[str, Any]) -> str:
    t = p.get("code_type")
    if t == "free_access":
        days = p.get("free_days")
        if not days:
            return "Miễn phí học VĨNH VIỄN"
        if days % 365 == 0:
            return f"Miễn phí {days // 365} năm"
        if days % 30 == 0:
            return f"Miễn phí {days // 30} tháng"
        return f"Miễn phí {days} ngày"
    if t == "percent":
        return f"Giảm {int(p.get('discount_percent') or 0)}% khi mua gói"
    return f"Giảm {_fmt_vnd(int(p.get('discount_amount') or 0))} khi mua gói"


def _enrich_promo(p: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(p)
    out["description"] = describe_promo(out)
    out["plans_list"] = [x for x in str(out.get("plans") or "").split(",") if x]
    exp = _parse_iso(out.get("expires_at"))
    out["is_expired"] = bool(exp and exp <= _now_dt())
    out["is_exhausted"] = bool(out.get("max_uses") and out.get("used_count", 0) >= out["max_uses"])
    return out


def admin_create_promo(db: Any, admin_id: int, payload: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    code_type = _clean(payload.get("code_type"), 20)
    if code_type not in PROMO_TYPES:
        return None, "Loại mã không hợp lệ."
    raw_code = re.sub(r"\s+", "", _clean(payload.get("code"), 24)).upper()
    if raw_code and not CODE_RE.match(raw_code):
        return None, "Mã chỉ gồm chữ in hoa, số, '-' hoặc '_' (3–24 ký tự)."

    free_days: Optional[int] = None
    pct = 0
    amt = 0
    if code_type == "free_access":
        if payload.get("lifetime") or str(payload.get("free_days")) in ("0", "lifetime"):
            free_days = None
        else:
            try:
                free_days = int(payload.get("free_days"))
            except Exception:
                return None, "Số ngày miễn phí không hợp lệ."
            if not 1 <= free_days <= MAX_FREE_DAYS:
                return None, f"Số ngày miễn phí phải từ 1 đến {MAX_FREE_DAYS}."
    elif code_type == "percent":
        try:
            pct = int(payload.get("discount_percent"))
        except Exception:
            return None, "Phần trăm giảm không hợp lệ."
        if not 1 <= pct <= 99:
            return None, "Phần trăm giảm phải từ 1% đến 99% (muốn miễn phí hãy chọn loại 'Miễn phí thời gian')."
    else:
        try:
            amt = int(payload.get("discount_amount"))
        except Exception:
            return None, "Số tiền giảm không hợp lệ."
        if not 1000 <= amt <= 50_000_000:
            return None, "Số tiền giảm phải từ 1.000đ."

    try:
        max_uses = max(0, min(1_000_000, int(payload.get("max_uses") or 0)))
    except Exception:
        return None, "Số lượt dùng không hợp lệ."
    expires_at = None
    exp_raw = _clean(payload.get("expires_at"), 20)
    if exp_raw:
        try:
            d = datetime.date.fromisoformat(exp_raw[:10])
        except Exception:
            return None, "Ngày hết hạn không hợp lệ (YYYY-MM-DD)."
        # Valid until end of that day (Vietnam time, UTC+7)
        expires_at = datetime.datetime(d.year, d.month, d.day, 16, 59, 59, tzinfo=datetime.timezone.utc).isoformat()
    plans_in = payload.get("plans") if isinstance(payload.get("plans"), list) else []
    plans = ",".join(sorted({p for p in plans_in if p in ("monthly", "yearly", "lifetime")}))
    note = _clean(payload.get("note"), 160)

    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        code = raw_code
        if not code:
            prefix = "FREE" if code_type == "free_access" else "GIAM"
            for _ in range(20):
                cand = prefix + "".join(secrets.choice(CODE_ALPHA) for _ in range(6))
                if not conn.execute("SELECT 1 FROM promo_codes WHERE code = ?", (cand,)).fetchone():
                    code = cand
                    break
        elif conn.execute("SELECT 1 FROM promo_codes WHERE code = ?", (code,)).fetchone():
            conn.execute("ROLLBACK")
            return None, f"Mã {code} đã tồn tại, hãy chọn mã khác."
        cur = conn.execute(
            """INSERT INTO promo_codes (code, code_type, free_days, discount_percent, discount_amount, plans,
                                        max_uses, used_count, expires_at, is_active, note, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?, ?, ?)""",
            (code, code_type, free_days, pct, amt, plans, max_uses, expires_at, note, admin_id, _now_iso()),
        )
        row = conn.execute("SELECT * FROM promo_codes WHERE id = ?", (cur.lastrowid,)).fetchone()
        conn.execute("COMMIT")
        return _enrich_promo(_row(row)), None
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def admin_list_promos(db: Any) -> List[Dict[str, Any]]:
    ensure_tables(db)
    conn = db.connect()
    try:
        rows = conn.execute("SELECT * FROM promo_codes ORDER BY id DESC LIMIT 500").fetchall()
        out = []
        for r in rows:
            p = _enrich_promo(_row(r))
            reds = conn.execute(
                """SELECT r.redeemed_at, r.detail, u.email FROM promo_redemptions r
                   LEFT JOIN users u ON u.id = r.user_id WHERE r.promo_id = ? ORDER BY r.id DESC LIMIT 20""",
                (p["id"],),
            ).fetchall()
            p["recent_redemptions"] = [_row(x) for x in reds]
            out.append(p)
        return out
    finally:
        conn.close()


def admin_toggle_promo(db: Any, promo_id: int, active: bool) -> bool:
    ensure_tables(db)
    conn = db.connect(immediate=True)
    try:
        cur = conn.execute("UPDATE promo_codes SET is_active = ? WHERE id = ?", (1 if active else 0, promo_id))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def admin_delete_promo(db: Any, promo_id: int) -> bool:
    ensure_tables(db)
    conn = db.connect(immediate=True)
    try:
        conn.execute("DELETE FROM promo_redemptions WHERE promo_id = ?", (promo_id,))
        cur = conn.execute("DELETE FROM promo_codes WHERE id = ?", (promo_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def _load_usable_promo(
    conn: sqlite3.Connection, code: str, user_id: Optional[int]
) -> Tuple[Optional[Dict[str, Any]], Optional[str], bool]:
    """Returns (promo, error, already_redeemed_by_user)."""
    code_clean = re.sub(r"\s+", "", _clean(code, 24)).upper()
    if not code_clean or not CODE_RE.match(code_clean):
        return None, "Mã không hợp lệ.", False
    row = conn.execute("SELECT * FROM promo_codes WHERE code = ?", (code_clean,)).fetchone()
    if not row:
        return None, "Mã giảm giá không tồn tại. Vui lòng kiểm tra lại.", False
    p = _enrich_promo(_row(row))
    if not p["is_active"]:
        return None, "Mã này đã bị tạm ngưng.", False
    if p["is_expired"]:
        return None, "Mã này đã hết hạn sử dụng.", False
    already = False
    if user_id:
        already = bool(
            conn.execute(
                "SELECT 1 FROM promo_redemptions WHERE promo_id = ? AND user_id = ?", (p["id"], user_id)
            ).fetchone()
        )
    if p["is_exhausted"] and not already:
        return None, "Mã này đã hết lượt sử dụng.", False
    return p, None, already


def discounted_amount(p: Dict[str, Any], amount: int) -> int:
    if p["code_type"] == "percent":
        out = int(round(amount * (100 - int(p["discount_percent"])) / 100.0))
    elif p["code_type"] == "amount":
        out = amount - int(p["discount_amount"])
    else:
        return amount
    return max(1000, min(amount, out))


def validate_promo(db: Any, code: str, user_id: Optional[int], plans_cfg: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    conn = db.connect()
    try:
        p, err, already = _load_usable_promo(conn, code, user_id)
    finally:
        conn.close()
    if err or not p:
        return None, err
    if p["code_type"] == "free_access" and already:
        return None, "Tài khoản này đã dùng mã miễn phí này rồi."
    res: Dict[str, Any] = {
        "code": p["code"],
        "code_type": p["code_type"],
        "description": p["description"],
        "free_days": p["free_days"],
        "plans": p["plans_list"],
    }
    if p["code_type"] != "free_access":
        prices = {}
        for key, meta in (plans_cfg or {}).items():
            if p["plans_list"] and key not in p["plans_list"]:
                continue
            amount = int(meta.get("amount") or 0)
            if amount > 0:
                prices[key] = {"original": amount, "final": discounted_amount(p, amount)}
        res["prices"] = prices
    return res, None


def apply_discount_in_tx(
    conn: sqlite3.Connection, code: str, user_id: int, plan_key: str, amount: int
) -> Tuple[Optional[int], Optional[str], Optional[str]]:
    """Validate & compute discounted order price without burning a limited promo on abandoned QR orders."""
    ensure_tables_conn(conn)
    p, err, already = _load_usable_promo(conn, code, user_id)
    if err or not p:
        return None, None, err
    if p["code_type"] == "free_access":
        return None, None, "Đây là mã MIỄN PHÍ thời gian học — hãy bấm nút “Áp dụng mã” để mở khóa ngay."
    if already:
        return None, None, "Tài khoản này đã sử dụng mã giảm giá này cho một đơn đã thanh toán trước đó."
    if p["plans_list"] and plan_key not in p["plans_list"]:
        return None, None, "Mã này không áp dụng cho gói học đã chọn."
    final = discounted_amount(p, amount)
    return final, p["code"], None


def finalize_order_promo_in_tx(conn: sqlite3.Connection, order: Any) -> None:
    """Record promo redemption once an order actually transitions to paid."""
    try:
        code = (order["promo_code"] or "").strip().upper()
    except Exception:
        return
    if not code:
        return
    row = conn.execute("SELECT id, code FROM promo_codes WHERE code = ?", (code,)).fetchone()
    if not row:
        return
    uid = order["user_id"]
    cur = conn.execute(
        "INSERT OR IGNORE INTO promo_redemptions (promo_id, user_id, detail, redeemed_at) VALUES (?, ?, ?, ?)",
        (row["id"], uid, f"Thanh toán đơn {order['code']} ({_fmt_vnd(order['amount'])})", _now_iso()),
    )
    if cur.rowcount > 0:
        conn.execute("UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ?", (row["id"],))


def ensure_tables_conn(conn: sqlite3.Connection) -> None:
    # Tables already exist once ensure_tables(db) ran; this is a cheap guard for direct callers.
    return None


def redeem_free_access(db: Any, code: str, user_id: int) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """Atomically redeem a free-access voucher and extend/unlock the user's learning access."""
    ensure_tables(db)
    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        p, err, already = _load_usable_promo(conn, code, user_id)
        if err or not p:
            conn.execute("ROLLBACK")
            return None, err
        if p["code_type"] != "free_access":
            conn.execute("ROLLBACK")
            return None, f"Mã {p['code']} là mã GIẢM GIÁ ({p['description']}). Hãy nhập mã ở bước chọn gói & quét VietQR."
        if already:
            conn.execute("ROLLBACK")
            return None, "Tài khoản này đã dùng mã miễn phí này rồi."
        u = conn.execute(
            "SELECT id, role, approval_status, is_trial, access_revoked, access_expires_at FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if not u:
            conn.execute("ROLLBACK")
            return None, "Không tìm thấy tài khoản."
        if u["role"] == "admin":
            conn.execute("ROLLBACK")
            return None, "Tài khoản quản trị đã có quyền vĩnh viễn."
        if u["approval_status"] in ("suspended", "rejected") or u["access_revoked"]:
            conn.execute("ROLLBACK")
            return None, "Tài khoản đang bị tạm khóa. Vui lòng nhắn Cô Trang."
        now = _now_dt()
        days = p["free_days"]
        is_paid_lifetime = u["approval_status"] == "approved" and not u["is_trial"] and u["access_expires_at"] is None
        if days is None or is_paid_lifetime:
            new_exp = None
        else:
            base = now
            cur_exp = _parse_iso(u["access_expires_at"])
            if u["approval_status"] == "approved" and cur_exp and cur_exp > now:
                base = cur_exp  # stack on top of remaining access (trial or paid)
            new_exp = (base + datetime.timedelta(days=int(days))).isoformat()
        conn.execute(
            """UPDATE users SET approval_status = 'approved', is_trial = 0, access_revoked = 0,
                   access_expires_at = ?, admin_note = ? WHERE id = ?""",
            (new_exp, f"Mã {p['code']}: {p['description']}", user_id),
        )
        conn.execute(
            "INSERT INTO promo_redemptions (promo_id, user_id, detail, redeemed_at) VALUES (?, ?, ?, ?)",
            (p["id"], user_id, p["description"], _now_iso()),
        )
        conn.execute("UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ?", (p["id"],))
        conn.execute("COMMIT")
        return {
            "code": p["code"],
            "description": p["description"],
            "access_expires_at": new_exp,
            "lifetime": new_exp is None,
        }, None
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()
