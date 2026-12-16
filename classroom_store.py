"""Online Live Classroom (Zoom-style), weekly per-account schedules, attendance,
teacher notes, and strict Teacher RBAC for Vuihoccungcon (v13.0).

All functions accept the main `Database` instance (`db.py`) so they share the exact
same SQLite connection configuration. Tables are created lazily and idempotently.
"""

from __future__ import annotations

import datetime
import re
import secrets
import sqlite3
import threading
import urllib.parse
from typing import Any, Dict, List, Optional, Tuple

_INIT_LOCK = threading.Lock()
_INITIALIZED: set = set()

VN_TZ = datetime.timezone(datetime.timedelta(hours=7))
MAX_LIVE_MINUTES = 180
LATE_THRESHOLD_MINUTES = 10

VALID_PROVIDERS = ("vdo_room", "vdo_stream", "zoom", "meet", "jitsi", "link")
VALID_ATTENDANCE = ("present", "late", "absent", "excused")
EMBED_ALLOWED_HOSTS = {"vdo.ninja", "meet.ffmuc.net", "jitsi.riot.im"}

WEEKDAY_LABELS = {
    1: "Thứ 2",
    2: "Thứ 3",
    3: "Thứ 4",
    4: "Thứ 5",
    5: "Thứ 6",
    6: "Thứ 7",
    7: "Chủ Nhật",
}

WEEKDAY_SHORT = {
    1: "T2",
    2: "T3",
    3: "T4",
    4: "T5",
    5: "T6",
    6: "T7",
    7: "CN",
}

TIME_RE = re.compile(r"^([01]?\d|2[0-3]):([0-5]\d)$")


def _now_utc() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)


def _now_vn() -> datetime.datetime:
    return _now_utc().astimezone(VN_TZ)


def _now_iso() -> str:
    return _now_utc().isoformat()


def _today_vn_str() -> str:
    return _now_vn().date().isoformat()


def _parse_iso(val: Optional[str]) -> Optional[datetime.datetime]:
    if not val:
        return None
    try:
        dt = datetime.datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt.astimezone(datetime.timezone.utc)
    except Exception:
        return None


def _clean(val: Any, max_len: int) -> str:
    if val is None:
        return ""
    s = str(val).replace("\x00", "").strip()
    s = re.sub(r"[\r\t]+", " ", s)
    return s[:max_len]


def _key(db: Any) -> str:
    return str(getattr(db, "db_path", id(db)))


def _new_room_slug() -> str:
    return "vhc" + secrets.token_urlsafe(12).replace("-", "").replace("_", "")[:16]


def _new_passcode() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def format_minutes(total_min: int) -> str:
    m = max(0, min(1440, int(total_min)))
    hh, mm = divmod(m, 60)
    return f"{hh:02d}:{mm:02d}"


def parse_start_minutes(slot: Dict[str, Any]) -> Optional[int]:
    if "start_min" in slot and slot["start_min"] not in (None, ""):
        try:
            v = int(slot["start_min"])
            return v if 0 <= v <= 1425 else None
        except Exception:
            return None
    raw_t = _clean(slot.get("start_time"), 8)
    m = TIME_RE.match(raw_t)
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def validate_https_url(url: str) -> Tuple[str, Optional[str]]:
    u = _clean(url, 500)
    if not u:
        return "", None
    low = u.lower()
    if low.startswith(("javascript:", "data:", "vbscript:", "file:")):
        return "", "Đường dẫn phòng học không an toàn."
    if any(ord(ch) < 32 for ch in u):
        return "", "Đường dẫn chứa ký tự không hợp lệ."
    parsed = urllib.parse.urlsplit(u)
    if parsed.scheme != "https" or not parsed.hostname:
        return "", "Đường dẫn phòng học bắt buộc phải bắt đầu bằng https:// hợp lệ."
    if parsed.username or parsed.password:
        return "", "Đường dẫn không được chứa thông tin đăng nhập."
    return u, None


def validate_slots_list(raw_slots: Any) -> Tuple[Optional[List[Dict[str, int]]], Optional[str]]:
    if raw_slots is None:
        return [], None
    if not isinstance(raw_slots, list):
        return None, "Danh sách khung giờ phải là mảng."
    if len(raw_slots) > 21:
        return None, "Tối đa 21 khung giờ mỗi tuần."
    parsed: List[Dict[str, int]] = []
    for idx, item in enumerate(raw_slots):
        if not isinstance(item, dict):
            return None, f"Khung giờ #{idx + 1} không hợp lệ."
        try:
            wd = int(item.get("weekday"))
        except Exception:
            return None, f"Thứ học ở khung giờ #{idx + 1} không hợp lệ (1=Thứ 2 .. 7=Chủ Nhật)."
        if not (1 <= wd <= 7):
            return None, f"Thứ học ở khung giờ #{idx + 1} phải từ Thứ 2 (1) đến Chủ Nhật (7)."
        start_min = parse_start_minutes(item)
        if start_min is None:
            return None, f"Giờ bắt đầu ở khung giờ #{idx + 1} không hợp lệ (định dạng HH:MM)."
        dur_raw = item.get("duration_min")
        if dur_raw in (None, "") and item.get("end_time"):
            end_m = parse_start_minutes({"start_time": item.get("end_time")})
            if end_m is None or end_m <= start_min:
                return None, f"Giờ kết thúc ở khung giờ #{idx + 1} phải lớn hơn giờ bắt đầu."
            duration_min = end_m - start_min
        else:
            try:
                duration_min = int(dur_raw if dur_raw not in (None, "") else 45)
            except Exception:
                return None, f"Thời lượng ở khung giờ #{idx + 1} không hợp lệ."
        if not (15 <= duration_min <= 180):
            return None, f"Thời lượng mỗi buổi phải từ 15 đến 180 phút (khung giờ #{idx + 1})."
        if start_min + duration_min > 1440:
            return None, f"Khung giờ #{idx + 1} không được vượt quá 24:00 trong ngày."
        parsed.append({"weekday": wd, "start_min": start_min, "duration_min": duration_min})

    parsed.sort(key=lambda s: (s["weekday"], s["start_min"]))
    for i in range(1, len(parsed)):
        prev = parsed[i - 1]
        cur = parsed[i]
        if prev["weekday"] == cur["weekday"] and cur["start_min"] < prev["start_min"] + prev["duration_min"]:
            return (
                None,
                f"Khung giờ {WEEKDAY_LABELS[cur['weekday']]} ({format_minutes(cur['start_min'])}) bị trùng với buổi trước đó.",
            )
    return parsed, None


def _slots_overlap(a: List[Dict[str, int]], b: List[Dict[str, int]]) -> Optional[str]:
    for sa in a:
        a_end = sa["start_min"] + sa["duration_min"]
        for sb in b:
            if sa["weekday"] != sb["weekday"]:
                continue
            b_end = sb["start_min"] + sb["duration_min"]
            if sa["start_min"] < b_end and sb["start_min"] < a_end:
                return (
                    f"{WEEKDAY_LABELS[sa['weekday']]} "
                    f"{format_minutes(sa['start_min'])}–{format_minutes(a_end)}"
                )
    return None


def serialize_slot(row: Any) -> Dict[str, Any]:
    wd = int(row["weekday"])
    sm = int(row["start_min"])
    dm = int(row["duration_min"])
    return {
        "weekday": wd,
        "weekday_label": WEEKDAY_LABELS.get(wd, f"Thứ {wd + 1}"),
        "weekday_short": WEEKDAY_SHORT.get(wd, ""),
        "start_min": sm,
        "duration_min": dm,
        "start_time": format_minutes(sm),
        "end_time": format_minutes(sm + dm),
    }


def compute_next_session(slots: List[Dict[str, Any]], now_vn: Optional[datetime.datetime] = None) -> Optional[Dict[str, Any]]:
    if not slots:
        return None
    now = now_vn or _now_vn()
    today = now.date()
    now_wd = today.isoweekday()
    now_min = now.hour * 60 + now.minute

    best: Optional[Tuple[int, Dict[str, Any]]] = None
    for sl in slots:
        wd = int(sl["weekday"])
        sm = int(sl["start_min"])
        dm = int(sl["duration_min"])
        end_m = sm + dm
        day_diff = (wd - now_wd) % 7
        is_now = False
        if day_diff == 0:
            if sm <= now_min < end_m:
                is_now = True
            elif now_min >= end_m:
                day_diff = 7
        target_date = today + datetime.timedelta(days=day_diff)
        start_dt = datetime.datetime(
            target_date.year, target_date.month, target_date.day,
            sm // 60, sm % 60, tzinfo=VN_TZ,
        )
        end_dt = start_dt + datetime.timedelta(minutes=dm)
        starts_in_sec = 0 if is_now else max(0, int((start_dt - now).total_seconds()))
        info = {
            **serialize_slot(sl),
            "date": target_date.isoformat(),
            "start_iso": start_dt.isoformat(),
            "end_iso": end_dt.isoformat(),
            "starts_in_sec": starts_in_sec,
            "is_today": day_diff == 0,
            "is_now": is_now,
        }
        rank = -1 if is_now else starts_in_sec
        if best is None or rank < best[0]:
            best = (rank, info)
    return best[1] if best else None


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
                CREATE TABLE IF NOT EXISTS classrooms (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    teacher_id INTEGER NOT NULL,
                    subject TEXT NOT NULL DEFAULT 'Tổng hợp mầm non',
                    age_group TEXT NOT NULL DEFAULT '2–5 tuổi',
                    description TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
                    provider TEXT NOT NULL DEFAULT 'vdo_room'
                        CHECK (provider IN ('vdo_room', 'vdo_stream', 'zoom', 'meet', 'jitsi', 'link')),
                    room_slug TEXT NOT NULL,
                    external_url TEXT NOT NULL DEFAULT '',
                    passcode TEXT NOT NULL DEFAULT '',
                    is_live INTEGER NOT NULL DEFAULT 0,
                    live_started_at TEXT,
                    live_heartbeat_at TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_classrooms_teacher ON classrooms(teacher_id, status);

                CREATE TABLE IF NOT EXISTS class_slots (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    classroom_id INTEGER NOT NULL,
                    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
                    start_min INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1425),
                    duration_min INTEGER NOT NULL DEFAULT 45 CHECK (duration_min BETWEEN 15 AND 180),
                    UNIQUE(classroom_id, weekday, start_min),
                    CHECK(start_min + duration_min <= 1440)
                );
                CREATE INDEX IF NOT EXISTS idx_class_slots_cid ON class_slots(classroom_id, weekday, start_min);

                CREATE TABLE IF NOT EXISTS enrollments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    classroom_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    child_id INTEGER,
                    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
                    custom_note TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    UNIQUE(classroom_id, user_id)
                );
                CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id, status);
                CREATE INDEX IF NOT EXISTS idx_enrollments_cid ON enrollments(classroom_id, status);

                CREATE TABLE IF NOT EXISTS enrollment_slots (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    enrollment_id INTEGER NOT NULL,
                    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
                    start_min INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1425),
                    duration_min INTEGER NOT NULL DEFAULT 45 CHECK (duration_min BETWEEN 15 AND 180),
                    UNIQUE(enrollment_id, weekday, start_min),
                    CHECK(start_min + duration_min <= 1440)
                );
                CREATE INDEX IF NOT EXISTS idx_enr_slots_eid ON enrollment_slots(enrollment_id, weekday, start_min);

                CREATE TABLE IF NOT EXISTS class_live_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    classroom_id INTEGER NOT NULL,
                    opened_by INTEGER NOT NULL,
                    opened_at TEXT NOT NULL,
                    closed_at TEXT,
                    close_reason TEXT NOT NULL DEFAULT ''
                );
                CREATE INDEX IF NOT EXISTS idx_live_log_cid ON class_live_log(classroom_id, id DESC);

                CREATE TABLE IF NOT EXISTS class_attendance (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    classroom_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    session_date TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'present'
                        CHECK (status IN ('present', 'late', 'absent', 'excused')),
                    joined_at TEXT,
                    marked_by INTEGER,
                    UNIQUE(classroom_id, user_id, session_date)
                );
                CREATE INDEX IF NOT EXISTS idx_att_cid_date ON class_attendance(classroom_id, session_date DESC);

                CREATE TABLE IF NOT EXISTS class_notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    classroom_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    author_id INTEGER NOT NULL,
                    note TEXT NOT NULL,
                    visible_to_parent INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_notes_cid_user ON class_notes(classroom_id, user_id, id DESC);
                """
            )
            conn.commit()
            _seed_default_class(conn)
            _INITIALIZED.add(k)
        finally:
            conn.close()


def _seed_default_class(conn: sqlite3.Connection) -> None:
    cnt = conn.execute("SELECT COUNT(*) FROM classrooms").fetchone()[0]
    if cnt > 0:
        return
    admin_row = conn.execute(
        "SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1"
    ).fetchone()
    if not admin_row:
        return
    now = _now_iso()
    cur = conn.execute(
        """INSERT INTO classrooms (
               name, teacher_id, subject, age_group, description, status,
               provider, room_slug, external_url, passcode, is_live, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, 'active', 'vdo_room', ?, '', ?, 0, ?, ?)""",
        (
            "Lớp Toán Tư Duy & Đọc Truyện Cùng Cô Trang",
            admin_row["id"],
            "Toán tư duy & Ngôn ngữ",
            "3–5 tuổi",
            "Lớp học trực tuyến tương tác trực tiếp với Cô Trang (nghe cô giảng, giơ tay trả lời câu hỏi cùng các bạn).",
            _new_room_slug(),
            _new_passcode(),
            now,
            now,
        ),
    )
    cid = cur.lastrowid
    # Default schedule: Thứ 2 (1) & Thứ 5 (4) 19:30–20:15
    for wd in (1, 4):
        conn.execute(
            "INSERT OR IGNORE INTO class_slots (classroom_id, weekday, start_min, duration_min) VALUES (?, ?, ?, ?)",
            (cid, wd, 19 * 60 + 30, 45),
        )
    conn.commit()


def _heal_stale_live(conn: sqlite3.Connection, class_row: sqlite3.Row) -> bool:
    """Auto-close a room that has been live longer than MAX_LIVE_MINUTES (3 hours).
    Returns True if still live, False otherwise."""
    if not class_row or not class_row["is_live"]:
        return False
    started = _parse_iso(class_row["live_started_at"])
    now = _now_utc()
    if started is None or (now - started).total_seconds() > MAX_LIVE_MINUTES * 60:
        now_iso = now.isoformat()
        conn.execute(
            "UPDATE classrooms SET is_live = 0, updated_at = ? WHERE id = ?",
            (now_iso, class_row["id"]),
        )
        conn.execute(
            """UPDATE class_live_log SET closed_at = ?, close_reason = 'stale'
               WHERE classroom_id = ? AND closed_at IS NULL""",
            (now_iso, class_row["id"]),
        )
        conn.commit()
        return False
    return True


def _get_effective_slots_conn(
    conn: sqlite3.Connection, classroom_id: int, enrollment_id: Optional[int] = None
) -> Tuple[List[Dict[str, Any]], bool]:
    if enrollment_id is not None:
        ov = conn.execute(
            "SELECT weekday, start_min, duration_min FROM enrollment_slots WHERE enrollment_id = ? ORDER BY weekday, start_min",
            (enrollment_id,),
        ).fetchall()
        if ov:
            return [serialize_slot(r) for r in ov], True
    base = conn.execute(
        "SELECT weekday, start_min, duration_min FROM class_slots WHERE classroom_id = ? ORDER BY weekday, start_min",
        (classroom_id,),
    ).fetchall()
    return [serialize_slot(r) for r in base], False


def _check_teacher_slot_conflict(
    conn: sqlite3.Connection,
    teacher_id: int,
    new_slots: List[Dict[str, int]],
    exclude_class_id: Optional[int] = None,
) -> Optional[str]:
    if not new_slots:
        return None
    if exclude_class_id is not None:
        other_rows = conn.execute(
            """SELECT c.name, cs.weekday, cs.start_min, cs.duration_min
               FROM classrooms c
               JOIN class_slots cs ON cs.classroom_id = c.id
               WHERE c.teacher_id = ? AND c.status = 'active' AND c.id != ?""",
            (teacher_id, exclude_class_id),
        ).fetchall()
    else:
        other_rows = conn.execute(
            """SELECT c.name, cs.weekday, cs.start_min, cs.duration_min
               FROM classrooms c
               JOIN class_slots cs ON cs.classroom_id = c.id
               WHERE c.teacher_id = ? AND c.status = 'active'""",
            (teacher_id,),
        ).fetchall()
    by_class: Dict[str, List[Dict[str, int]]] = {}
    for r in other_rows:
        by_class.setdefault(r["name"], []).append(
            {"weekday": int(r["weekday"]), "start_min": int(r["start_min"]), "duration_min": int(r["duration_min"])}
        )
    for cname, oslots in by_class.items():
        hit = _slots_overlap(new_slots, oslots)
        if hit:
            return f"Giáo viên đã có lịch lớp \"{cname}\" trùng vào {hit}."
    return None


def _check_student_slot_conflict(
    conn: sqlite3.Connection,
    user_id: int,
    new_slots: List[Dict[str, int]],
    exclude_enrollment_id: Optional[int] = None,
) -> Optional[str]:
    if not new_slots:
        return None
    rows = conn.execute(
        """SELECT e.id AS enrollment_id, c.id AS classroom_id, c.name
           FROM enrollments e
           JOIN classrooms c ON c.id = e.classroom_id
           WHERE e.user_id = ? AND e.status = 'active' AND c.status = 'active'""",
        (user_id,),
    ).fetchall()
    for r in rows:
        if exclude_enrollment_id is not None and r["enrollment_id"] == exclude_enrollment_id:
            continue
        eslots, _ = _get_effective_slots_conn(conn, r["classroom_id"], r["enrollment_id"])
        raw_eslots = [
            {"weekday": s["weekday"], "start_min": s["start_min"], "duration_min": s["duration_min"]}
            for s in eslots
        ]
        hit = _slots_overlap(new_slots, raw_eslots)
        if hit:
            return f"Tài khoản học viên đã có lịch lớp \"{r['name']}\" trùng vào {hit}."
    return None


def build_room_urls(
    class_row: sqlite3.Row,
    display_name: str,
    is_host: bool = False,
) -> Dict[str, Any]:
    provider = class_row["provider"] or "vdo_room"
    slug = urllib.parse.quote(str(class_row["room_slug"] or ""), safe="")
    passcode = str(class_row["passcode"] or "")
    pass_q = urllib.parse.quote(passcode, safe="")
    label_q = urllib.parse.quote(_clean(display_name, 48) or ("Cô giáo" if is_host else "Học sinh"), safe="")
    ext_url = str(class_row["external_url"] or "").strip()

    if provider == "vdo_room":
        # Two-way interactive Zoom-style classroom on VDO.Ninja (zero account required!)
        if is_host:
            launch = f"https://vdo.ninja/?room={slug}&password={pass_q}&label={label_q}&quality=1"
            embed = launch
        else:
            launch = f"https://vdo.ninja/?room={slug}&password={pass_q}&label={label_q}"
            embed = f"{launch}&autostart"
        return {
            "provider": provider,
            "provider_label": "Phòng Tương Tác Trực Tiếp (2 Chiều)",
            "can_embed": True,
            "embed_url": embed,
            "launch_url": launch,
            "passcode": passcode,
            "is_host": is_host,
        }

    if provider == "vdo_stream":
        # One-way broadcast (teacher shares cam + screen; many students watch cleanly)
        if is_host:
            launch = f"https://vdo.ninja/?push={slug}&password={pass_q}&label={label_q}&quality=1"
            embed = ""
            can_embed = False
        else:
            launch = f"https://vdo.ninja/?view={slug}&password={pass_q}&cleanoutput&autostart"
            embed = launch
            can_embed = True
        return {
            "provider": provider,
            "provider_label": "Phòng Giảng Bài Trực Tuyến (Cô Giảng — Bé Xem)",
            "can_embed": can_embed,
            "embed_url": embed,
            "launch_url": launch,
            "passcode": passcode,
            "is_host": is_host,
        }

    if provider == "jitsi":
        base_url = "https://meet.ffmuc.net"
        if ext_url:
            parsed = urllib.parse.urlsplit(ext_url)
            if parsed.scheme == "https" and parsed.hostname in EMBED_ALLOWED_HOSTS:
                base_url = f"https://{parsed.hostname}"
        full = f"{base_url}/{slug}#userInfo.displayName=%22{label_q}%22"
        return {
            "provider": provider,
            "provider_label": "Phòng Video Jitsi",
            "can_embed": True,
            "embed_url": full,
            "launch_url": full,
            "passcode": passcode,
            "is_host": is_host,
        }

    # zoom / meet / link
    valid_url, _ = validate_https_url(ext_url)
    host = urllib.parse.urlsplit(valid_url).hostname if valid_url else ""
    can_embed = bool(valid_url and host in EMBED_ALLOWED_HOSTS)
    labels = {
        "zoom": "Phòng Học Zoom",
        "meet": "Phòng Học Google Meet",
        "link": "Phòng Học Trực Tuyến",
    }
    return {
        "provider": provider,
        "provider_label": labels.get(provider, "Phòng Học Trực Tuyến"),
        "can_embed": can_embed,
        "embed_url": valid_url if can_embed else "",
        "launch_url": valid_url,
        "passcode": passcode,
        "is_host": is_host,
    }


def close_teacher_live_rooms(db: Any, teacher_id: int, reason: str = "locked") -> int:
    ensure_tables(db)
    conn = db.connect()
    try:
        now_iso = _now_iso()
        rows = conn.execute(
            "SELECT id FROM classrooms WHERE teacher_id = ? AND is_live = 1",
            (teacher_id,),
        ).fetchall()
        if not rows:
            return 0
        conn.execute(
            "UPDATE classrooms SET is_live = 0, updated_at = ? WHERE teacher_id = ? AND is_live = 1",
            (now_iso, teacher_id),
        )
        for r in rows:
            conn.execute(
                "UPDATE class_live_log SET closed_at = ?, close_reason = ? WHERE classroom_id = ? AND closed_at IS NULL",
                (now_iso, reason, r["id"]),
            )
        conn.commit()
        return len(rows)
    finally:
        conn.close()


def _serialize_class_summary(
    conn: sqlite3.Connection,
    row: sqlite3.Row,
    include_room_secrets: bool = False,
    now_vn: Optional[datetime.datetime] = None,
) -> Dict[str, Any]:
    is_live = _heal_stale_live(conn, row)
    teacher = conn.execute(
        "SELECT id, full_name, email, role, approval_status FROM users WHERE id = ?",
        (row["teacher_id"],),
    ).fetchone()
    slots, _ = _get_effective_slots_conn(conn, row["id"], None)
    enr_count = conn.execute(
        "SELECT COUNT(*) FROM enrollments WHERE classroom_id = ? AND status = 'active'",
        (row["id"],),
    ).fetchone()[0]
    data: Dict[str, Any] = {
        "id": row["id"],
        "name": row["name"],
        "teacher_id": row["teacher_id"],
        "teacher_name": teacher["full_name"] if teacher else "Cô giáo",
        "teacher_role": teacher["role"] if teacher else "teacher",
        "teacher_active": bool(teacher and teacher["approval_status"] == "approved"),
        "subject": row["subject"],
        "age_group": row["age_group"],
        "description": row["description"],
        "status": row["status"],
        "provider": row["provider"],
        "is_live": is_live,
        "live_started_at": row["live_started_at"] if is_live else None,
        "slots": slots,
        "next_session": compute_next_session(slots, now_vn),
        "students_count": int(enr_count),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
    if include_room_secrets:
        data["external_url"] = row["external_url"] or ""
        data["passcode"] = row["passcode"] or ""
        data["has_external_url"] = bool(row["external_url"])
    return data


# ==================== ADMIN-ONLY: TEACHERS & CLASSES ====================


def admin_list_teachers(db: Any) -> List[Dict[str, Any]]:
    ensure_tables(db)
    conn = db.connect()
    try:
        rows = conn.execute(
            """SELECT u.id, u.email, u.full_name, u.phone, u.role, u.approval_status,
                      u.admin_note, u.created_at, u.last_login_at,
                      (SELECT COUNT(*) FROM classrooms c WHERE c.teacher_id = u.id AND c.status = 'active') AS classes_count,
                      (SELECT COUNT(*) FROM classrooms c WHERE c.teacher_id = u.id AND c.is_live = 1) AS live_classes_count,
                      (SELECT COUNT(DISTINCT e.user_id)
                         FROM enrollments e JOIN classrooms c2 ON c2.id = e.classroom_id
                         WHERE c2.teacher_id = u.id AND c2.status = 'active' AND e.status = 'active') AS students_count
               FROM users u
               WHERE u.role IN ('teacher', 'admin')
               ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END ASC, u.created_at DESC"""
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["is_super_admin"] = d["role"] == "admin"
            d["is_locked"] = d["approval_status"] in ("suspended", "rejected")
            out.append(d)
        return out
    finally:
        conn.close()


def admin_create_teacher(
    db: Any, admin_id: int, payload: Dict[str, Any], ip: str = ""
) -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
    ensure_tables(db)
    full_name = _clean(payload.get("full_name"), 100)
    email = _clean(payload.get("email"), 120).lower()
    phone = _clean(payload.get("phone"), 32)
    specialty = _clean(payload.get("specialty") or payload.get("admin_note"), 220)
    password = payload.get("password")

    create_payload = {
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "role": "teacher",
        "password": password,
        "plan": "lifetime",
        "plan_label": "Tài khoản Giáo viên",
        "admin_note": specialty,
        "child_name": "",
    }
    user_dict, plain_pw, err = db.admin_create_user(admin_id, create_payload, ip=ip)
    if err or not user_dict:
        return None, None, err or "Không thể tạo tài khoản giáo viên."
    # Remove any placeholder child that admin_create_user may create if empty? admin_create_user only creates child if child_name non-empty!
    return user_dict, plain_pw, None


def admin_update_teacher(
    db: Any, admin_id: int, teacher_id: int, payload: Dict[str, Any], ip: str = ""
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    conn = db.connect()
    try:
        row = conn.execute(
            "SELECT id, role, email, full_name, phone, approval_status, admin_note FROM users WHERE id = ?",
            (teacher_id,),
        ).fetchone()
        if not row:
            return None, "Không tìm thấy tài khoản giáo viên."
        if row["role"] != "teacher":
            return None, "Chỉ chỉnh sửa được tài khoản có vai trò Giáo viên tại mục này."
    finally:
        conn.close()

    action = _clean(payload.get("action"), 30).lower()
    if action in ("lock", "suspend"):
        res, err = db.admin_update_user_access(admin_id, teacher_id, "suspend", note="Khóa quyền giáo viên")
        if err:
            return None, err
        close_teacher_live_rooms(db, teacher_id, reason="locked")
        return res, None
    if action in ("unlock", "approve"):
        res, err = db.admin_update_user_access(admin_id, teacher_id, "approve", note="Mở lại quyền giáo viên")
        if err:
            return None, err
        return res, None

    # Profile update (name, phone, specialty/admin_note, optional new_password)
    upd_payload: Dict[str, Any] = {}
    if "full_name" in payload:
        upd_payload["full_name"] = _clean(payload.get("full_name"), 100)
    if "phone" in payload:
        upd_payload["phone"] = _clean(payload.get("phone"), 32)
    if "specialty" in payload or "admin_note" in payload:
        upd_payload["admin_note"] = _clean(payload.get("specialty") if "specialty" in payload else payload.get("admin_note"), 220)
    if upd_payload:
        _, err = db.admin_update_user_profile(admin_id, teacher_id, upd_payload, ip=ip)
        if err:
            return None, err

    new_pw = payload.get("new_password")
    if isinstance(new_pw, str) and new_pw.strip():
        _, _, pw_err = db.admin_reset_user_password(admin_id, teacher_id, new_pw.strip(), ip=ip)
        if pw_err:
            return None, pw_err

    return {"id": teacher_id, "updated": True}, None


def admin_list_classes(db: Any) -> Dict[str, Any]:
    ensure_tables(db)
    now_vn = _now_vn()
    conn = db.connect()
    try:
        rows = conn.execute(
            """SELECT * FROM classrooms
               ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END ASC,
                        is_live DESC, id DESC"""
        ).fetchall()
        classes = []
        for r in rows:
            item = _serialize_class_summary(conn, r, include_room_secrets=True, now_vn=now_vn)
            # Attach enrolled students with effective slots
            enrs = conn.execute(
                """SELECT e.id AS enrollment_id, e.user_id, e.child_id, e.status, e.custom_note, e.created_at,
                          u.full_name, u.email, u.approval_status,
                          (SELECT GROUP_CONCAT(c.name || ' (' || c.age || 't)', ', ') FROM children c WHERE c.user_id = u.id) AS children_summary
                   FROM enrollments e
                   JOIN users u ON u.id = e.user_id
                   WHERE e.classroom_id = ?
                   ORDER BY e.id DESC""",
                (r["id"],),
            ).fetchall()
            roster = []
            for er in enrs:
                eslots, has_ov = _get_effective_slots_conn(conn, r["id"], er["enrollment_id"])
                roster.append(
                    {
                        "enrollment_id": er["enrollment_id"],
                        "user_id": er["user_id"],
                        "child_id": er["child_id"],
                        "full_name": er["full_name"],
                        "email": er["email"],
                        "children_summary": er["children_summary"] or "",
                        "status": er["status"],
                        "custom_note": er["custom_note"] or "",
                        "has_override": has_ov,
                        "slots": eslots,
                        "next_session": compute_next_session(eslots, now_vn),
                    }
                )
            item["roster"] = roster
            classes.append(item)

        # Eligible student accounts (parents) for easy assignment dropdown
        students = conn.execute(
            """SELECT u.id, u.full_name, u.email, u.approval_status,
                      (SELECT GROUP_CONCAT(c.name || ' (' || c.age || 't)', ', ') FROM children c WHERE c.user_id = u.id) AS children_summary
               FROM users u
               WHERE u.role = 'parent' AND u.approval_status != 'suspended' AND u.approval_status != 'rejected'
               ORDER BY u.created_at DESC"""
        ).fetchall()

        return {
            "server_now": now_vn.isoformat(),
            "classes": classes,
            "teachers": admin_list_teachers(db),
            "student_candidates": [dict(s) for s in students],
        }
    finally:
        conn.close()


def admin_create_class(
    db: Any, admin_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    name = _clean(payload.get("name"), 120)
    if len(name) < 2:
        return None, "Vui lòng nhập tên lớp học (tối thiểu 2 ký tự)."
    subject = _clean(payload.get("subject") or "Tổng hợp mầm non", 80)
    age_group = _clean(payload.get("age_group") or "2–5 tuổi", 40)
    description = _clean(payload.get("description"), 500)
    provider = _clean(payload.get("provider") or "vdo_room", 24).lower()
    if provider not in VALID_PROVIDERS:
        return None, "Loại phòng học không hợp lệ."
    ext_url, url_err = validate_https_url(payload.get("external_url") or "")
    if url_err:
        return None, url_err
    if provider in ("zoom", "meet", "link") and not ext_url:
        return None, "Với Zoom / Google Meet / Link riêng, vui lòng dán đường dẫn https:// của phòng học."
    passcode = _clean(payload.get("passcode"), 24)
    if not passcode and provider in ("vdo_room", "vdo_stream"):
        passcode = _new_passcode()

    try:
        teacher_id = int(payload.get("teacher_id") or admin_id)
    except Exception:
        return None, "Vui lòng chọn giáo viên phụ trách lớp."

    slots, serr = validate_slots_list(payload.get("slots"))
    if serr or slots is None:
        return None, serr or "Khung giờ không hợp lệ."

    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        trow = conn.execute(
            "SELECT id, role, approval_status FROM users WHERE id = ?", (teacher_id,)
        ).fetchone()
        if not trow or trow["role"] not in ("teacher", "admin"):
            conn.execute("ROLLBACK")
            return None, "Tài khoản được chọn không phải Giáo viên hoặc Quản trị viên."
        if trow["approval_status"] in ("suspended", "rejected"):
            conn.execute("ROLLBACK")
            return None, "Tài khoản giáo viên này đang bị khóa."

        conflict = _check_teacher_slot_conflict(conn, teacher_id, slots)
        if conflict:
            conn.execute("ROLLBACK")
            return None, conflict

        now = _now_iso()
        cur = conn.execute(
            """INSERT INTO classrooms (
                   name, teacher_id, subject, age_group, description, status,
                   provider, room_slug, external_url, passcode, is_live, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, 0, ?, ?)""",
            (
                name, teacher_id, subject, age_group, description,
                provider, _new_room_slug(), ext_url, passcode, now, now,
            ),
        )
        cid = cur.lastrowid
        for sl in slots:
            conn.execute(
                "INSERT INTO class_slots (classroom_id, weekday, start_min, duration_min) VALUES (?, ?, ?, ?)",
                (cid, sl["weekday"], sl["start_min"], sl["duration_min"]),
            )
        conn.execute("COMMIT")
        row = conn.execute("SELECT * FROM classrooms WHERE id = ?", (cid,)).fetchone()
        return _serialize_class_summary(conn, row, include_room_secrets=True), None
    except Exception:
        try:
            conn.execute("ROLLBACK")
        except Exception:
            pass
        raise
    finally:
        conn.close()


def admin_update_class(
    db: Any, class_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM classrooms WHERE id = ?", (class_id,)).fetchone()
        if not row:
            conn.execute("ROLLBACK")
            return None, "Không tìm thấy lớp học."

        name = _clean(payload.get("name") if "name" in payload else row["name"], 120)
        if len(name) < 2:
            conn.execute("ROLLBACK")
            return None, "Tên lớp học cần ít nhất 2 ký tự."
        subject = _clean(payload.get("subject") if "subject" in payload else row["subject"], 80)
        age_group = _clean(payload.get("age_group") if "age_group" in payload else row["age_group"], 40)
        description = _clean(payload.get("description") if "description" in payload else row["description"], 500)
        status = _clean(payload.get("status") if "status" in payload else row["status"], 16).lower()
        if status not in ("active", "archived"):
            status = row["status"]

        provider = _clean(payload.get("provider") if "provider" in payload else row["provider"], 24).lower()
        if provider not in VALID_PROVIDERS:
            conn.execute("ROLLBACK")
            return None, "Loại phòng học không hợp lệ."
        raw_url = payload.get("external_url") if "external_url" in payload else row["external_url"]
        ext_url, url_err = validate_https_url(raw_url or "")
        if url_err:
            conn.execute("ROLLBACK")
            return None, url_err
        if provider in ("zoom", "meet", "link") and not ext_url:
            conn.execute("ROLLBACK")
            return None, "Với Zoom / Google Meet / Link riêng, vui lòng dán đường dẫn https:// hợp lệ."
        passcode = _clean(payload.get("passcode") if "passcode" in payload else row["passcode"], 24)
        if not passcode and provider in ("vdo_room", "vdo_stream"):
            passcode = _new_passcode()

        teacher_id = row["teacher_id"]
        if "teacher_id" in payload and payload.get("teacher_id") not in (None, ""):
            try:
                teacher_id = int(payload["teacher_id"])
            except Exception:
                conn.execute("ROLLBACK")
                return None, "Giáo viên phụ trách không hợp lệ."
            trow = conn.execute(
                "SELECT id, role, approval_status FROM users WHERE id = ?", (teacher_id,)
            ).fetchone()
            if not trow or trow["role"] not in ("teacher", "admin"):
                conn.execute("ROLLBACK")
                return None, "Tài khoản giáo viên không hợp lệ."
            if trow["approval_status"] in ("suspended", "rejected"):
                conn.execute("ROLLBACK")
                return None, "Giáo viên này đang bị khóa."

        # Check teacher AND inheriting students' schedule conflicts atomically
        slots_to_set: Optional[List[Dict[str, int]]] = None
        if "slots" in payload:
            s_parsed, serr = validate_slots_list(payload.get("slots"))
            if serr or s_parsed is None:
                conn.execute("ROLLBACK")
                return None, serr or "Khung giờ không hợp lệ."
            slots_to_set = s_parsed
        if status == "active":
            check_slots = slots_to_set
            if check_slots is None:
                existing = conn.execute(
                    "SELECT weekday, start_min, duration_min FROM class_slots WHERE classroom_id = ?",
                    (class_id,),
                ).fetchall()
                check_slots = [dict(x) for x in existing]
            conflict = _check_teacher_slot_conflict(conn, teacher_id, check_slots, exclude_class_id=class_id)
            if conflict:
                conn.execute("ROLLBACK")
                return None, conflict
            if slots_to_set is not None and check_slots:
                inheriting_enrs = conn.execute(
                    """SELECT e.id, e.user_id FROM enrollments e
                       WHERE e.classroom_id = ? AND e.status = 'active'
                         AND NOT EXISTS (SELECT 1 FROM enrollment_slots es WHERE es.enrollment_id = e.id)""",
                    (class_id,),
                ).fetchall()
                for ie in inheriting_enrs:
                    s_conf = _check_student_slot_conflict(conn, ie["user_id"], check_slots, exclude_enrollment_id=ie["id"])
                    if s_conf:
                        conn.execute("ROLLBACK")
                        return None, s_conf

        now = _now_iso()
        force_close = (teacher_id != row["teacher_id"] or status == "archived") and bool(row["is_live"])
        new_live = 0 if force_close else int(row["is_live"])
        conn.execute(
            """UPDATE classrooms
               SET name = ?, teacher_id = ?, subject = ?, age_group = ?, description = ?,
                   status = ?, provider = ?, external_url = ?, passcode = ?, is_live = ?, updated_at = ?
               WHERE id = ?""",
            (
                name, teacher_id, subject, age_group, description,
                status, provider, ext_url, passcode, new_live, now, class_id,
            ),
        )
        if force_close:
            conn.execute(
                "UPDATE class_live_log SET closed_at = ?, close_reason = 'admin' WHERE classroom_id = ? AND closed_at IS NULL",
                (now, class_id),
            )
        if slots_to_set is not None:
            conn.execute("DELETE FROM class_slots WHERE classroom_id = ?", (class_id,))
            for sl in slots_to_set:
                conn.execute(
                    "INSERT INTO class_slots (classroom_id, weekday, start_min, duration_min) VALUES (?, ?, ?, ?)",
                    (class_id, sl["weekday"], sl["start_min"], sl["duration_min"]),
                )
        conn.execute("COMMIT")
        updated = conn.execute("SELECT * FROM classrooms WHERE id = ?", (class_id,)).fetchone()
        return _serialize_class_summary(conn, updated, include_room_secrets=True), None
    except Exception:
        try:
            conn.execute("ROLLBACK")
        except Exception:
            pass
        raise
    finally:
        conn.close()


def admin_archive_class(db: Any, class_id: int) -> Tuple[bool, Optional[str]]:
    res, err = admin_update_class(db, class_id, {"status": "archived"})
    if err or not res:
        return False, err or "Không thể lưu trữ lớp học."
    return True, None


def admin_enroll_student(
    db: Any, class_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    ensure_tables(db)
    try:
        user_id = int(payload.get("user_id"))
    except Exception:
        return None, "Vui lòng chọn tài khoản học viên."
    child_id: Optional[int] = None
    if payload.get("child_id") not in (None, ""):
        try:
            child_id = int(payload["child_id"])
        except Exception:
            child_id = None
    custom_note = _clean(payload.get("custom_note"), 220)
    slots_override: Optional[List[Dict[str, int]]] = None
    if "slots" in payload and payload.get("slots") is not None:
        sp, serr = validate_slots_list(payload.get("slots"))
        if serr or sp is None:
            return None, serr or "Khung giờ riêng không hợp lệ."
        slots_override = sp

    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        crow = conn.execute("SELECT * FROM classrooms WHERE id = ? AND status = 'active'", (class_id,)).fetchone()
        if not crow:
            conn.execute("ROLLBACK")
            return None, "Không tìm thấy lớp học đang hoạt động."
        urow = conn.execute("SELECT id, role, full_name FROM users WHERE id = ?", (user_id,)).fetchone()
        if not urow or urow["role"] != "parent":
            conn.execute("ROLLBACK")
            return None, "Chỉ thêm được tài khoản học viên / phụ huynh vào lớp."

        if slots_override is not None and len(slots_override) > 0:
            effective = slots_override
        else:
            existing_base = conn.execute(
                "SELECT weekday, start_min, duration_min FROM class_slots WHERE classroom_id = ?",
                (class_id,),
            ).fetchall()
            effective = [dict(x) for x in existing_base]

        existing_enr = conn.execute(
            "SELECT id FROM enrollments WHERE classroom_id = ? AND user_id = ?",
            (class_id, user_id),
        ).fetchone()
        conflict = _check_student_slot_conflict(
            conn, user_id, effective, exclude_enrollment_id=existing_enr["id"] if existing_enr else None
        )
        if conflict:
            conn.execute("ROLLBACK")
            return None, conflict

        now = _now_iso()
        if existing_enr:
            enr_id = existing_enr["id"]
            conn.execute(
                "UPDATE enrollments SET status = 'active', child_id = ?, custom_note = ? WHERE id = ?",
                (child_id, custom_note, enr_id),
            )
        else:
            cur = conn.execute(
                """INSERT INTO enrollments (classroom_id, user_id, child_id, status, custom_note, created_at)
                   VALUES (?, ?, ?, 'active', ?, ?)""",
                (class_id, user_id, child_id, custom_note, now),
            )
            enr_id = cur.lastrowid

        if slots_override is not None:
            conn.execute("DELETE FROM enrollment_slots WHERE enrollment_id = ?", (enr_id,))
            for sl in slots_override:
                conn.execute(
                    "INSERT INTO enrollment_slots (enrollment_id, weekday, start_min, duration_min) VALUES (?, ?, ?, ?)",
                    (enr_id, sl["weekday"], sl["start_min"], sl["duration_min"]),
                )
        conn.execute("COMMIT")
        eslots, has_ov = _get_effective_slots_conn(conn, class_id, enr_id)
        return {
            "enrollment_id": enr_id,
            "classroom_id": class_id,
            "user_id": user_id,
            "full_name": urow["full_name"],
            "has_override": has_ov,
            "slots": eslots,
        }, None
    except Exception:
        try:
            conn.execute("ROLLBACK")
        except Exception:
            pass
        raise
    finally:
        conn.close()


def admin_remove_student(db: Any, class_id: int, user_id: int) -> bool:
    ensure_tables(db)
    conn = db.connect()
    try:
        row = conn.execute(
            "SELECT id FROM enrollments WHERE classroom_id = ? AND user_id = ?",
            (class_id, user_id),
        ).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM enrollment_slots WHERE enrollment_id = ?", (row["id"],))
        conn.execute("DELETE FROM enrollments WHERE id = ?", (row["id"],))
        conn.commit()
        return True
    finally:
        conn.close()


# ==================== SHARED OWNERSHIP + TEACHER WORKSPACE ====================


def _get_class_owned(conn: sqlite3.Connection, actor: Dict[str, Any], class_id: int) -> Optional[sqlite3.Row]:
    row = conn.execute("SELECT * FROM classrooms WHERE id = ?", (class_id,)).fetchone()
    if not row:
        return None
    if actor.get("role") == "admin":
        return row
    if actor.get("role") == "teacher" and int(row["teacher_id"]) == int(actor["id"]):
        return row
    return None


def teacher_list_classes(db: Any, actor: Dict[str, Any]) -> Dict[str, Any]:
    ensure_tables(db)
    now_vn = _now_vn()
    conn = db.connect()
    try:
        if actor.get("role") == "admin":
            rows = conn.execute(
                "SELECT * FROM classrooms WHERE status = 'active' ORDER BY is_live DESC, id DESC"
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM classrooms WHERE teacher_id = ? AND status = 'active' ORDER BY is_live DESC, id DESC",
                (actor["id"],),
            ).fetchall()
        items = [_serialize_class_summary(conn, r, include_room_secrets=True, now_vn=now_vn) for r in rows]
        return {
            "server_now": now_vn.isoformat(),
            "today_vn": now_vn.date().isoformat(),
            "classes": items,
        }
    finally:
        conn.close()


def teacher_get_class_detail(
    db: Any, actor: Dict[str, Any], class_id: int
) -> Optional[Dict[str, Any]]:
    ensure_tables(db)
    now_vn = _now_vn()
    today_str = now_vn.date().isoformat()
    conn = db.connect()
    try:
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            return None
        summary = _serialize_class_summary(conn, crow, include_room_secrets=True, now_vn=now_vn)
        host_room = build_room_urls(crow, actor.get("full_name") or summary["teacher_name"], is_host=True)

        # Privacy: Teachers see ONLY display name + children names (no email/phone/billing!)
        enrs = conn.execute(
            """SELECT e.id AS enrollment_id, e.user_id, e.child_id, e.status, e.custom_note,
                      u.full_name,
                      (SELECT GROUP_CONCAT(c.name || ' (' || c.age || 't)', ', ') FROM children c WHERE c.user_id = u.id) AS children_summary
               FROM enrollments e
               JOIN users u ON u.id = e.user_id
               WHERE e.classroom_id = ? AND e.status = 'active'
               ORDER BY u.full_name COLLATE NOCASE ASC""",
            (class_id,),
        ).fetchall()

        att_rows = conn.execute(
            "SELECT user_id, status, joined_at, marked_by FROM class_attendance WHERE classroom_id = ? AND session_date = ?",
            (class_id, today_str),
        ).fetchall()
        att_map = {r["user_id"]: dict(r) for r in att_rows}

        note_rows = conn.execute(
            """SELECT n.id, n.user_id, n.note, n.visible_to_parent, n.created_at, u.full_name AS author_name
               FROM class_notes n
               LEFT JOIN users u ON u.id = n.author_id
               WHERE n.classroom_id = ?
               ORDER BY n.id DESC LIMIT 60""",
            (class_id,),
        ).fetchall()
        notes_by_user: Dict[int, List[Dict[str, Any]]] = {}
        for nr in note_rows:
            notes_by_user.setdefault(nr["user_id"], []).append(dict(nr))

        roster = []
        for er in enrs:
            eslots, has_ov = _get_effective_slots_conn(conn, class_id, er["enrollment_id"])
            roster.append(
                {
                    "enrollment_id": er["enrollment_id"],
                    "user_id": er["user_id"],
                    "full_name": er["full_name"],
                    "children_summary": er["children_summary"] or "Bé học viên",
                    "custom_note": er["custom_note"] or "",
                    "has_override": has_ov,
                    "slots": eslots,
                    "next_session": compute_next_session(eslots, now_vn),
                    "today_attendance": att_map.get(er["user_id"]),
                    "recent_notes": notes_by_user.get(er["user_id"], [])[:5],
                }
            )

        return {
            "server_now": now_vn.isoformat(),
            "today_vn": today_str,
            "classroom": summary,
            "host_room": host_room,
            "roster": roster,
        }
    finally:
        conn.close()


def teacher_set_live(
    db: Any, actor: Dict[str, Any], class_id: int, action: str
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    ensure_tables(db)
    act = _clean(action, 16).lower()
    if act not in ("open", "close"):
        return None, "Hành động phải là 'open' hoặc 'close'.", 400
    conn = db.connect()
    try:
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            return None, "Không tìm thấy lớp học.", 404
        if crow["status"] != "active" and act == "open":
            return None, "Lớp học đã lưu trữ, không thể mở phòng trực tuyến.", 400
        if act == "open" and crow["provider"] in ("zoom", "meet", "link") and not (crow["external_url"] or "").strip():
            return None, "Vui lòng nhập đường dẫn phòng Zoom / Google Meet trước khi mở lớp.", 400

        now = _now_iso()
        if act == "open":
            # Rotate room_slug on every fresh open so stale shared URLs stop working
            new_slug = _new_room_slug()
            passcode = crow["passcode"] or (_new_passcode() if crow["provider"] in ("vdo_room", "vdo_stream") else "")
            conn.execute(
                """UPDATE classrooms
                   SET is_live = 1, room_slug = ?, passcode = ?, live_started_at = ?,
                       live_heartbeat_at = ?, updated_at = ?
                   WHERE id = ?""",
                (new_slug, passcode, now, now, now, class_id),
            )
            conn.execute(
                "UPDATE class_live_log SET closed_at = ?, close_reason = 'reopened' WHERE classroom_id = ? AND closed_at IS NULL",
                (now, class_id),
            )
            conn.execute(
                "INSERT INTO class_live_log (classroom_id, opened_by, opened_at) VALUES (?, ?, ?)",
                (class_id, actor["id"], now),
            )
        else:
            reason = "admin" if actor.get("role") == "admin" else "teacher"
            conn.execute(
                "UPDATE classrooms SET is_live = 0, updated_at = ? WHERE id = ?",
                (now, class_id),
            )
            conn.execute(
                "UPDATE class_live_log SET closed_at = ?, close_reason = ? WHERE classroom_id = ? AND closed_at IS NULL",
                (now, reason, class_id),
            )
        conn.commit()
    finally:
        conn.close()
    detail = teacher_get_class_detail(db, actor, class_id)
    return detail, None, 200


def teacher_heartbeat(db: Any, actor: Dict[str, Any], class_id: int) -> Tuple[bool, int]:
    ensure_tables(db)
    conn = db.connect()
    try:
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            return False, 404
        if not crow["is_live"]:
            return False, 200
        conn.execute(
            "UPDATE classrooms SET live_heartbeat_at = ? WHERE id = ?",
            (_now_iso(), class_id),
        )
        conn.commit()
        return True, 200
    finally:
        conn.close()


def teacher_update_room(
    db: Any, actor: Dict[str, Any], class_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    ensure_tables(db)
    conn = db.connect()
    try:
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            return None, "Không tìm thấy lớp học.", 404
        provider = _clean(payload.get("provider") or crow["provider"], 24).lower()
        if provider not in VALID_PROVIDERS:
            return None, "Loại phòng học không hợp lệ.", 400
        ext_url, uerr = validate_https_url(
            payload.get("external_url") if "external_url" in payload else crow["external_url"]
        )
        if uerr:
            return None, uerr, 400
        if provider in ("zoom", "meet", "link") and not ext_url:
            return None, "Vui lòng nhập đường dẫn https:// của Zoom / Google Meet.", 400
        passcode = _clean(
            payload.get("passcode") if "passcode" in payload else crow["passcode"], 24
        )
        if not passcode and provider in ("vdo_room", "vdo_stream"):
            passcode = _new_passcode()
        conn.execute(
            "UPDATE classrooms SET provider = ?, external_url = ?, passcode = ?, updated_at = ? WHERE id = ?",
            (provider, ext_url, passcode, _now_iso(), class_id),
        )
        conn.commit()
    finally:
        conn.close()
    return teacher_get_class_detail(db, actor, class_id), None, 200


def set_student_schedule_override(
    db: Any, actor: Dict[str, Any], class_id: int, student_user_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    ensure_tables(db)
    slots, serr = validate_slots_list(payload.get("slots"))
    if serr or slots is None:
        return None, serr or "Khung giờ không hợp lệ.", 400
    custom_note = _clean(payload.get("custom_note"), 220) if "custom_note" in payload else None

    conn = db.connect(immediate=True)
    try:
        conn.execute("BEGIN IMMEDIATE")
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            conn.execute("ROLLBACK")
            return None, "Không tìm thấy lớp học.", 404
        enr = conn.execute(
            "SELECT id, user_id, custom_note FROM enrollments WHERE classroom_id = ? AND user_id = ? AND status = 'active'",
            (class_id, student_user_id),
        ).fetchone()
        if not enr:
            conn.execute("ROLLBACK")
            return None, "Học viên này không thuộc lớp học của bạn.", 404

        check_slots = slots
        if not check_slots:
            base = conn.execute(
                "SELECT weekday, start_min, duration_min FROM class_slots WHERE classroom_id = ?",
                (class_id,),
            ).fetchall()
            check_slots = [dict(x) for x in base]
        conflict = _check_student_slot_conflict(conn, student_user_id, check_slots, exclude_enrollment_id=enr["id"])
        if conflict:
            conn.execute("ROLLBACK")
            return None, conflict, 400

        conn.execute("DELETE FROM enrollment_slots WHERE enrollment_id = ?", (enr["id"],))
        for sl in slots:
            conn.execute(
                "INSERT INTO enrollment_slots (enrollment_id, weekday, start_min, duration_min) VALUES (?, ?, ?, ?)",
                (enr["id"], sl["weekday"], sl["start_min"], sl["duration_min"]),
            )
        if custom_note is not None:
            conn.execute(
                "UPDATE enrollments SET custom_note = ? WHERE id = ?",
                (custom_note, enr["id"]),
            )
        conn.execute("COMMIT")
        eslots, has_ov = _get_effective_slots_conn(conn, class_id, enr["id"])
        return {
            "enrollment_id": enr["id"],
            "user_id": student_user_id,
            "has_override": has_ov,
            "slots": eslots,
        }, None, 200
    except Exception:
        try:
            conn.execute("ROLLBACK")
        except Exception:
            pass
        raise
    finally:
        conn.close()


def teacher_mark_attendance(
    db: Any, actor: Dict[str, Any], class_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    ensure_tables(db)
    try:
        student_uid = int(payload.get("user_id"))
    except Exception:
        return None, "Mã học viên không hợp lệ.", 400
    status = _clean(payload.get("status") or "present", 16).lower()
    if status not in VALID_ATTENDANCE:
        return None, "Trạng thái điểm danh không hợp lệ.", 400
    sdate = _clean(payload.get("session_date") or _today_vn_str(), 12)
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", sdate):
        return None, "Ngày điểm danh không hợp lệ (YYYY-MM-DD).", 400

    conn = db.connect()
    try:
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            return None, "Không tìm thấy lớp học.", 404
        enr = conn.execute(
            "SELECT id FROM enrollments WHERE classroom_id = ? AND user_id = ? AND status = 'active'",
            (class_id, student_uid),
        ).fetchone()
        if not enr:
            return None, "Học viên này không thuộc lớp học của bạn.", 404
        now = _now_iso()
        conn.execute(
            """INSERT INTO class_attendance (classroom_id, user_id, session_date, status, joined_at, marked_by)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(classroom_id, user_id, session_date)
               DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by""",
            (class_id, student_uid, sdate, status, now if status in ("present", "late") else None, actor["id"]),
        )
        conn.commit()
        return {"ok": True, "user_id": student_uid, "session_date": sdate, "status": status}, None, 200
    finally:
        conn.close()


def teacher_add_note(
    db: Any, actor: Dict[str, Any], class_id: int, payload: Dict[str, Any]
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    ensure_tables(db)
    try:
        student_uid = int(payload.get("user_id"))
    except Exception:
        return None, "Mã học viên không hợp lệ.", 400
    note = _clean(payload.get("note"), 500)
    if len(note) < 2:
        return None, "Vui lòng nhập nội dung nhận xét cho phụ huynh (ít nhất 2 ký tự).", 400
    visible = 1 if payload.get("visible_to_parent", True) else 0

    conn = db.connect()
    try:
        crow = _get_class_owned(conn, actor, class_id)
        if not crow:
            return None, "Không tìm thấy lớp học.", 404
        enr = conn.execute(
            "SELECT id FROM enrollments WHERE classroom_id = ? AND user_id = ? AND status = 'active'",
            (class_id, student_uid),
        ).fetchone()
        if not enr:
            return None, "Học viên này không thuộc lớp học của bạn.", 404
        now = _now_iso()
        cur = conn.execute(
            """INSERT INTO class_notes (classroom_id, user_id, author_id, note, visible_to_parent, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (class_id, student_uid, actor["id"], note, visible, now),
        )
        conn.commit()
        return {
            "id": cur.lastrowid,
            "classroom_id": class_id,
            "user_id": student_uid,
            "note": note,
            "visible_to_parent": bool(visible),
            "author_name": actor.get("full_name") or "Cô giáo",
            "created_at": now,
        }, None, 200
    finally:
        conn.close()


# ==================== PARENT / STUDENT CLASSROOM ====================


def student_list_my_classes(db: Any, user: Dict[str, Any]) -> Dict[str, Any]:
    """Return enrolled classes + weekly timetable + visible teacher notes.
    NEVER returns room_slug, external_url, or passcode!"""
    ensure_tables(db)
    now_vn = _now_vn()
    conn = db.connect()
    try:
        rows = conn.execute(
            """SELECT c.*, e.id AS enrollment_id, e.custom_note,
                      u.full_name AS teacher_name
               FROM enrollments e
               JOIN classrooms c ON c.id = e.classroom_id
               LEFT JOIN users u ON u.id = c.teacher_id
               WHERE e.user_id = ? AND e.status = 'active' AND c.status = 'active'
               ORDER BY c.is_live DESC, c.id ASC""",
            (user["id"],),
        ).fetchall()
        classes = []
        live_count = 0
        for r in rows:
            is_live = _heal_stale_live(conn, r)
            if is_live:
                live_count += 1
            slots, has_ov = _get_effective_slots_conn(conn, r["id"], r["enrollment_id"])
            att = conn.execute(
                """SELECT session_date, status, joined_at FROM class_attendance
                   WHERE classroom_id = ? AND user_id = ?
                   ORDER BY session_date DESC LIMIT 8""",
                (r["id"], user["id"]),
            ).fetchall()
            classes.append(
                {
                    "id": r["id"],
                    "name": r["name"],
                    "teacher_name": r["teacher_name"] or "Cô giáo",
                    "subject": r["subject"],
                    "age_group": r["age_group"],
                    "description": r["description"],
                    "provider": r["provider"],
                    "is_live": is_live,
                    "live_started_at": r["live_started_at"] if is_live else None,
                    "has_custom_schedule": has_ov,
                    "custom_note": r["custom_note"] or "",
                    "slots": slots,
                    "next_session": compute_next_session(slots, now_vn),
                    "attendance": [dict(a) for a in att],
                }
            )

        notes = conn.execute(
            """SELECT n.id, n.classroom_id, c.name AS class_name, n.note, n.created_at,
                      u.full_name AS author_name
               FROM class_notes n
               JOIN classrooms c ON c.id = n.classroom_id
               LEFT JOIN users u ON u.id = n.author_id
               WHERE n.user_id = ? AND n.visible_to_parent = 1
               ORDER BY n.id DESC LIMIT 20""",
            (user["id"],),
        ).fetchall()

        return {
            "server_now": now_vn.isoformat(),
            "today_vn": now_vn.date().isoformat(),
            "today_weekday": now_vn.date().isoweekday(),
            "live_count": live_count,
            "classes": classes,
            "notes": [dict(n) for n in notes],
        }
    finally:
        conn.close()


def student_join_class(
    db: Any, user: Dict[str, Any], class_id: int
) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    ensure_tables(db)
    now_vn = _now_vn()
    today_str = now_vn.date().isoformat()
    conn = db.connect()
    try:
        crow = conn.execute("SELECT * FROM classrooms WHERE id = ? AND status = 'active'", (class_id,)).fetchone()
        if not crow:
            return None, "Không tìm thấy lớp học.", 404

        is_admin = user.get("role") == "admin"
        is_owner_teacher = user.get("role") == "teacher" and int(crow["teacher_id"]) == int(user["id"])
        enr = conn.execute(
            "SELECT id, child_id FROM enrollments WHERE classroom_id = ? AND user_id = ? AND status = 'active'",
            (class_id, user["id"]),
        ).fetchone()
        if not (is_admin or is_owner_teacher or enr):
            return None, "Tài khoản chưa được xếp vào lớp học này.", 403

        is_live = _heal_stale_live(conn, crow)
        if not is_live:
            return None, "Cô giáo chưa mở lớp học lúc này. Bé quay lại đúng giờ học nhé!", 409

        # Resolve friendly display name (child name if available)
        display_name = user.get("full_name") or "Học viên"
        if enr:
            child_row = None
            if enr["child_id"]:
                child_row = conn.execute("SELECT name FROM children WHERE id = ?", (enr["child_id"],)).fetchone()
            if not child_row:
                child_row = conn.execute(
                    "SELECT name FROM children WHERE user_id = ? ORDER BY id ASC LIMIT 1", (user["id"],)
                ).fetchone()
            if child_row and child_row["name"]:
                display_name = f"{child_row['name']} ({display_name})"

            # Idempotent auto-attendance (never overwrites a manual teacher mark!)
            slots, _ = _get_effective_slots_conn(conn, class_id, enr["id"])
            today_wd = now_vn.date().isoweekday()
            now_min = now_vn.hour * 60 + now_vn.minute
            att_status = "present"
            for sl in slots:
                if sl["weekday"] == today_wd and sl["start_min"] <= now_min <= sl["start_min"] + sl["duration_min"]:
                    if now_min - sl["start_min"] > LATE_THRESHOLD_MINUTES:
                        att_status = "late"
                    break
            existing_att = conn.execute(
                "SELECT id, marked_by FROM class_attendance WHERE classroom_id = ? AND user_id = ? AND session_date = ?",
                (class_id, user["id"], today_str),
            ).fetchone()
            now_iso = _now_iso()
            if not existing_att:
                conn.execute(
                    """INSERT INTO class_attendance (classroom_id, user_id, session_date, status, joined_at, marked_by)
                       VALUES (?, ?, ?, ?, ?, NULL)""",
                    (class_id, user["id"], today_str, att_status, now_iso),
                )
            elif existing_att["marked_by"] is None:
                conn.execute(
                    "UPDATE class_attendance SET joined_at = COALESCE(joined_at, ?) WHERE id = ?",
                    (now_iso, existing_att["id"]),
                )
            conn.commit()

        teacher_row = conn.execute("SELECT full_name FROM users WHERE id = ?", (crow["teacher_id"],)).fetchone()
        room_cfg = build_room_urls(crow, display_name, is_host=(is_admin or is_owner_teacher))
        return {
            "classroom": {
                "id": crow["id"],
                "name": crow["name"],
                "subject": crow["subject"],
                "teacher_name": teacher_row["full_name"] if teacher_row else "Cô giáo",
                "is_live": True,
                "live_started_at": crow["live_started_at"],
            },
            "display_name": display_name,
            "room": room_cfg,
        }, None, 200
    finally:
        conn.close()
