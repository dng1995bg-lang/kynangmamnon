#!/usr/bin/env python3
"""Pre-warm core WAV cache for all 6 AI voices so Render Free serves previews,
enthusiastic praise, gentle retries, and world taps instantaneously (~50ms)
with zero runtime CPU synthesis delay."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

from vbee_tts import VOICE_PROFILES, VbeeTTSService  # noqa: E402

SAMPLE_BY_VOICE = {
    "ngoc_huyen": "Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá thế giới Cô Trang Kids thật vui nhé!",
    "minh_quan": "Xin chào bé ngoan! Chú Quang Huy sẽ đồng hành cùng con giải những câu đố siêu nhân thật thú vị hôm nay.",
    "tuong_vy": "Chào con nha! Cô Yến Nhi trò chuyện cùng con qua trò chơi nhỏ xinh này, con nghiêng đầu chọn đáp án nhé!",
    "minh_anh": "Chào bé cưng! Cô Minh Anh sẽ đọc từng câu thật chậm rãi và rõ ràng để con chọn đúng ngay nhé!",
    "thu_ha": "Bé yêu ơi, cô Thu Hà thương con lắm! Con nhìn kỹ hai bức tranh rồi nghiêng đầu về phía đáp án đúng nha!",
    "thao_vy": "Ngày xửa ngày xưa trong khu vườn Cô Trang Kids xanh mát, các bạn siêu nhân đang chờ bé khám phá đấy!",
}

PRAISE_LINES = [
    "Hoan hô! Đúng rồi bé ơi! Quá tuyệt vời luôn!",
    "Woa! Siêu quá đi mất! Bé của cô giỏi xuất sắc nè!",
    "Chính xác rồi! Cả lớp vỗ tay thật to khen con nào!",
    "Tuyệt vời ông mặt trời! Con làm đúng rồi, cô vui quá!",
    "Ôi giỏi ghê cơ! Siêu nhân nhí trả lời chuẩn quá đi!",
    "Đỉnh quá bé yêu ơi! Tặng con ngàn ngôi sao lấp lánh nè!",
    "Hoan hô, hoan hô! Con thông minh nhất nhà luôn đó!",
    "Chuẩn luôn con ơi! Cô Trang khen con thật to, xuất sắc quá!",
]

RETRY_LINES = [
    "Chưa đúng rồi con yêu. Mình nhìn kỹ lại, rồi chọn đáp án khác nhé!",
    "Gần đúng rồi bé ơi. Con nghe cô gợi ý, rồi chọn lại nha.",
    "Không sao hết con ạ. Mình thử một đáp án khác xem nào!",
    "Chưa đúng rồi, bé thử lại nhé!",
]

WORLD_NAMES = [
    "Siêu Nhân", "Vẽ & Lái Xe", "Ghép Hình", "Chuột & Phím",
    "Truyện Hay", "Đếm Số", "Cộng Trừ", "Tiếng Anh",
    "Màu & Nhạc", "Con Vật", "Chữ Cái", "Tư Duy",
    "To – Nhỏ", "Giờ & Mùa", "Quy Luật", "Cảm Xúc",
]


def main() -> None:
    data_dir = Path(os.environ.get("DATA_DIR") or (BASE_DIR / "data"))
    svc = VbeeTTSService(data_dir)
    if not svc.local_engine.is_available():
        print("TTS models unavailable; skipping prewarm.", flush=True)
        return
    t0 = time.monotonic()
    count = 0
    for pid in VOICE_PROFILES:
        # 1. Voice studio sample at default 0.95x and legacy 0.85x
        sample = SAMPLE_BY_VOICE.get(pid)
        if sample:
            for sp in (0.95, 0.85):
                svc.synthesize(sample, profile_id=pid, speed_rate=sp, mood="normal")
                count += 1
        # 2. Enthusiastic praise lines at default 0.95x
        for line in PRAISE_LINES:
            svc.synthesize(line, profile_id=pid, speed_rate=0.95, mood="excited")
            count += 1
        # 3. Core gentle retry lines at 0.90x (gentle = 0.95 - 0.05)
        for line in RETRY_LINES:
            svc.synthesize(line, profile_id=pid, speed_rate=0.90, mood="gentle")
            count += 1
        # 4. All 16 simple world names at 0.90x
        for w in WORLD_NAMES:
            svc.synthesize(w, profile_id=pid, speed_rate=0.90, mood="gentle")
            count += 1
    print(f"Pre-warmed {count} WAV cache entries for {len(VOICE_PROFILES)} voices in {time.monotonic() - t0:.1f}s.", flush=True)


if __name__ == "__main__":
    main()
