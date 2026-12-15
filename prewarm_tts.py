#!/usr/bin/env python3
"""Pre-warm core WAV cache for all 6 AI voices + game questions so Render Free serves
voice previews, enthusiastic praise, gentle retries, world taps, and game questions
instantaneously from disk cache with zero runtime CPU synthesis delay."""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))

from vbee_tts import VOICE_PROFILES, VbeeTTSService  # noqa: E402

SAMPLE_BY_VOICE = {
    "ngoc_huyen": "Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá thế giới Vui Học Cùng Con thật vui nhé!",
    "minh_quan": "Xin chào bé ngoan! Chú Quang Huy sẽ đồng hành cùng con giải những câu đố siêu nhân thật thú vị hôm nay.",
    "tuong_vy": "Chào con nha! Cô Yến Nhi trò chuyện cùng con qua trò chơi nhỏ xinh này, con nghiêng đầu chọn đáp án nhé!",
    "minh_anh": "Chào bé cưng! Cô Minh Anh sẽ đọc từng câu thật chậm rãi và rõ ràng để con chọn đúng ngay nhé!",
    "thu_ha": "Bé yêu ơi, cô Thu Hà thương con lắm! Con nhìn kỹ hai bức tranh rồi nghiêng đầu về phía đáp án đúng nha!",
    "thao_vy": "Ngày xửa ngày xưa trong khu vườn Vui Học Cùng Con xanh mát, các bạn siêu nhân đang chờ bé khám phá đấy!",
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
    "Siêu Nhân", "Phòng Chơi Montessori", "Vẽ & Lái Xe", "Ghép Hình", "Chuột & Phím",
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

    manifest_path = BASE_DIR / "static" / "data" / "prewarm_prompts.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"Missing required prewarm manifest: {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    all_quad = manifest.get("all_quad_questions") or []
    english_all = manifest.get("english_bilingual_questions") or []
    cam_extra = manifest.get("camera_extra_questions") or []
    top_r1 = manifest.get("top_round1_questions") or []
    touch_prompts = manifest.get("touch_prompts") or []

    t0 = time.monotonic()
    count = 0
    failed = 0
    seen = set()

    def warm(text: str, pid: str, speed: float, mood: str) -> None:
        nonlocal count, failed
        k = (pid, round(speed, 2), mood, text)
        if not text or k in seen:
            return
        seen.add(k)
        data, _, err = svc.synthesize(text, profile_id=pid, speed_rate=speed, mood=mood, audio_format="mp3")
        if err or not data:
            failed += 1
        else:
            count += 1

    for pid in VOICE_PROFILES:
        sample = SAMPLE_BY_VOICE.get(pid)
        if sample:
            warm(sample, pid, 0.95, "normal")
        for line in PRAISE_LINES:
            warm(line, pid, 0.95, "excited")
        for line in RETRY_LINES:
            warm(line, pid, 0.90, "gentle")
        for w in WORLD_NAMES:
            warm(w, pid, 0.90, "gentle")
        if pid == "ngoc_huyen":
            q_list = list(all_quad) + list(cam_extra) + list(touch_prompts)
        else:
            # Pre-bake ALL 61 bilingual English prompts + top 20 Round-1 questions for every voice
            q_list = list(english_all) + list(top_r1[:20])
        for q in q_list:
            warm(q, pid, 0.95, "normal")

    print(
        f"Pre-warmed {count} MP3 audio cache entries (failed={failed}) for {len(VOICE_PROFILES)} voices in {time.monotonic() - t0:.1f}s.",
        flush=True,
    )


if __name__ == "__main__":
    main()
