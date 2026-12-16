"""
Idempotent v7 Catalog Builder for Cô Trang Kids:
Expands 13 worlds / 128 games -> 16 worlds / 200 games aligned to Vietnam's MOET
Preschool Curriculum (5 Lĩnh Vực Bộ GD&ĐT), adding +72 iPad/iPhone/Windows/Mac
interactive touch, mouse & keyboard games inspired by Vuihoccungcon, Vuihoccungcon, Vuihoccungcon,
Vuihoccungcon, Vuihoccungcon, Vuihoccungcon, Vuihoccungcon, Vuihoccungcon, Vuihoccungcon, Tập Rê Chuột,
Ngón Tay Gõ Phím, and Xưởng Vẽ Sáng Tạo.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JSON_PATH = ROOT / "static" / "data" / "games_catalog.json"
JS_PATH = ROOT / "static" / "js" / "catalog-data.js"

WORLD_DOMAIN_MAP = {
    "numbers": "moet_cognitive",
    "split_merge": "moet_cognitive",
    "thinking": "moet_cognitive",
    "measurement": "moet_cognitive",
    "time_daily": "moet_cognitive",
    "patterns": "moet_cognitive",
    "animals_nature": "moet_cognitive",
    "touch_puzzle_memory": "moet_cognitive",
    "english_babilala": "moet_language",
    "vietnamese_abc": "moet_language",
    "colors_world": "moet_aesthetic",
    "superheroes": "moet_physical",
    "touch_arcade": "moet_physical",
    "mouse_typing": "moet_physical",
    "eq_memory": "moet_social",
    "story_habits": "moet_social",
}

WORLD_GOAL_DEFAULT = {
    "numbers": "math",
    "split_merge": "math",
    "thinking": "math",
    "measurement": "math",
    "time_daily": "skill",
    "patterns": "math",
    "animals_nature": "skill",
    "touch_puzzle_memory": "math",
    "english_babilala": "en",
    "vietnamese_abc": "vi",
    "colors_world": "art",
    "superheroes": "skill",
    "touch_arcade": "art",
    "mouse_typing": "mouse",
    "eq_memory": "skill",
    "story_habits": "skill",
}

NEW_WORLDS = [
    {
        "id": "touch_puzzle_memory",
        "title": "Ghép Hình, Lật Thẻ & Trí Nhớ ",
        "subtitle": "18 trò ghép hình 4–6 mảnh kéo thả & lật thẻ trí nhớ song ngữ mượt trên iPad/PC",
        "ageTag": "2–5 tuổi",
        "color": "#0EA5E9",
        "bg": "#E8F6FF",
        "icon": "🧩",
        "theme": "star",
        "featured": True,
        "touchWorld": True,
        "domain": "moet_cognitive",
        "desc": "18 trò chơi cảm ứng & kéo thả vui nhộn & dễ hiểu: Ghép tranh nam châm 4–6 mảnh và Lật thẻ ghép cặp song ngữ Anh–Việt, số lượng, hình học & động vật!",
    },
    {
        "id": "mouse_typing",
        "title": "Luyện Chuột, Bàn Phím & Lái Xe (PC / Mac / iPad)",
        "subtitle": "19 trò Tập Rê Chuột, Ngón Tay Gõ Phím & Đua xe bàn phím cho bé 3–5 tuổi",
        "ageTag": "3–5 tuổi",
        "color": "#7C3AED",
        "bg": "#F3EEFF",
        "icon": "🖱️",
        "theme": "crown",
        "featured": True,
        "touchWorld": True,
        "domain": "moet_physical",
        "desc": "19 trò luyện thao tác tinh chuẩn trên Windows, MacBook & iPad : Di chuột bắt sao, kéo thả chính xác, gõ phím A–Z / 0–9 phát sáng và lái siêu xe!",
    },
    {
        "id": "story_habits",
        "title": "Kể Chuyện Tương Tác & Thói Quen Tốt ",
        "subtitle": "10 câu chuyện 3 bước tương tác rèn EQ, lễ phép, tự lập & an toàn cho bé",
        "ageTag": "2–5 tuổi",
        "color": "#EC4899",
        "bg": "#FFF0F7",
        "icon": "📖",
        "theme": "rose",
        "featured": True,
        "touchWorld": True,
        "domain": "moet_social",
        "desc": "10 câu chuyện tương tác cảm ứng chuẩn lĩnh vực Tình cảm – Kỹ năng xã hội Bộ GD&ĐT : Bé tự sắp xếp trình tự, chọn hành vi ngoan và giúp bạn bè!",
    },
]


def _g(
    gid: str,
    topic_id: str,
    title: str,
    short_desc: str,
    skill_tag: str,
    stage: int,
    min_age: int,
    max_age: int,
    difficulty: str,
    hero: str,
    kind: str,
    params: dict,
    domain: str,
    goal: str,
    devices: list[str] | None = None,
    app_ref: str = "",
) -> dict:
    return {
        "id": gid,
        "topicId": topic_id,
        "title": title,
        "shortDesc": short_desc,
        "skillTag": skill_tag,
        "stage": stage,
        "minAge": min_age,
        "maxAge": max_age,
        "difficulty": difficulty,
        "hero": hero,
        "engine": "touch",
        "input": "touch",
        "kind": kind,
        "params": params,
        "domain": domain,
        "goal": goal,
        "devices": devices or ["tablet", "phone", "pc"],
        "appRef": app_ref,
    }


def build_72_new_games() -> list[dict]:
    games: list[dict] = []

    # ==================== 1. PUZZLE (10 games — touch_puzzle_memory, moet_cognitive) ====================
    puzzles = [
        ("pro-puz-animals-4", "Ghép Hình Bạn Động Vật (4 mảnh)", "Kéo thả 4 mảnh ghép tạo bức tranh Capybara, Thỏ, Cún & Sư Tử vui nhộn!", "Ghép hình 2×2", 1, 2, 4, "easy", "capybara", {"pack": "animals", "grid": 2}, "Vuihoccungcon"),
        ("pro-puz-fruits-4", "Ghép Hình Hoa Quả Ngọt Ngào", "Ghép hoàn chỉnh quả táo, dâu tây, cam chín mọng giúp bé nhận biết hình khối!", "Ghép hình hoa quả", 1, 2, 4, "easy", "apple", {"pack": "fruits", "grid": 2}, "Vuihoccungcon"),
        ("pro-puz-vehicles-4", "Ghép Hình Xe Cứu Hỏa & Ô Tô", "Lắp ghép các mảnh xe ô tô, xe buýt, tên lửa, tàu hỏa siêu vui trên iPad!", "Ghép hình xe cộ", 1, 2, 4, "easy", "car", {"pack": "vehicles", "grid": 2}, "Vuihoccungcon"),
        ("pro-puz-heroes-4", "Ghép Hình Biệt Đội Siêu Nhân", "Ghép bức tranh Siêu Nhân Chớp, Siêu Nhân Băng & Mèo Vũ Trụ 2026!", "Ghép hình siêu nhân", 2, 3, 5, "easy", "hero-flash", {"pack": "heroes", "grid": 2}, "Vuihoccungcon"),
        ("pro-puz-shapes-4", "Ghép Hình Khối Cầu Vồng", "Khớp 4 góc màu sắc để hoàn thiện hình tròn, vuông, tam giác, ngôi sao!", "Hình học trực quan", 2, 3, 4, "medium", "star_gold", {"pack": "shapes", "grid": 2}, "Vuihoccungcon"),
        ("pro-puz-nature-6", "Ghép Tranh Thiên Nhiên 6 Mảnh", "Thử thách ghép 6 mảnh bức tranh Mặt Trời, Cầu Vồng & Khu Rừng Xanh!", "Ghép hình 3×2", 3, 4, 5, "medium", "rainbow", {"pack": "nature", "grid": 3}, "Vuihoccungcon"),
        ("pro-puz-ocean-6", "Ghép Tranh Đại Dương Cá Voi", "Kéo thả 6 mảnh ghép khám phá cá voi xanh, bạch tuộc và rặng san hô!", "Ghép tranh đại dương", 3, 4, 5, "medium", "whale", {"pack": "ocean", "grid": 3}, "Vuihoccungcon"),
        ("pro-puz-dino-6", "Ghép Tranh Công Viên Khủng Long", "Ghép hoàn thiện bức tranh Khủng Long Nhí vui đùa cùng bạn bè!", "Tư duy không gian", 3, 4, 5, "medium", "dino", {"pack": "dino", "grid": 3}, "Vuihoccungcon"),
        ("pro-puz-space-6", "Ghép Tranh Tên Lửa Vũ Trụ", "Thử thách ghép tranh 6 mảnh Mèo Vũ Trụ du hành các hành tinh!", "Ghép hình nâng cao", 4, 4, 5, "hard", "astro-cat", {"pack": "space", "grid": 3}, "Vuihoccungcon"),
        ("pro-puz-castle-6", "Ghép Tranh Lâu Đài Kỳ Lân", "Chinh phục bức tranh ghép 6 mảnh Lâu Đài Cổ Tích & Kỳ Lân Cầu Vồng!", "Hoàn thiện bức tranh", 4, 5, 5, "hard", "unicorn", {"pack": "castle", "grid": 3}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in puzzles:
        games.append(_g(gid, "touch_puzzle_memory", title, desc, skill, st, mn, mx, diff, hero, "puzzle", params, "moet_cognitive", "math", ["tablet", "phone", "pc"], ref))

    # ==================== 2. MEMORY MATCH (8 games — touch_puzzle_memory, moet_cognitive) ====================
    matches = [
        ("pro-match-animals", "Lật Thẻ Tìm Đôi Con Vật", "Ghi nhớ vị trí và lật mở các cặp đôi Gấu, Thỏ, Mèo, Vịt dễ thương!", "Trí nhớ hình ảnh", 1, 2, 4, "easy", "bunny", {"pack": "animals", "pairs": 4}, "Vuihoccungcon"),
        ("pro-match-colors", "Lật Thẻ Ghép Cặp Màu Sắc", "Luyện phản xạ mắt nhanh ghép đúng đôi màu đỏ, vàng, xanh, tím rực rỡ!", "Nhận biết màu sắc", 1, 2, 4, "easy", "rainbow", {"pack": "colors", "pairs": 4}, "Vuihoccungcon"),
        ("pro-match-numbers", "Ghép Cặp Số & Số Lượng 1–6", "Ghép thẻ chữ số 1–6 với thẻ hình đúng số quả táo/ngôi sao vui nhộn!", "Số & Lượng", 2, 3, 5, "medium", "apple", {"pack": "num_qty", "pairs": 4}, "Vuihoccungcon"),
        ("pro-match-shapes", "Ghép Đôi Hình Học Quanh Bé", "Tìm cặp hình vuông, tròn, tam giác, trái tim với đồ vật cùng hình dạng!", "Hình học tư duy", 2, 3, 5, "medium", "star_gold", {"pack": "shapes", "pairs": 4}, "Vuihoccungcon"),
        ("pro-match-bilingual", "Lật Thẻ Song Ngữ Anh – Việt", "Ghép thẻ hình động vật với từ tiếng Anh (Cat, Dog, Sun, Star) vui nhộn!", "Từ vựng song ngữ", 3, 3, 5, "medium", "astro-cat", {"pack": "bilingual", "pairs": 6}, "Vuihoccungcon"),
        ("pro-match-heroes", "Trí Nhớ Siêu Nhân 2026 (12 Thẻ)", "Lật mở tìm đủ 6 cặp Siêu Nhân, Capybara & Robot Thông Minh!", "Trí nhớ siêu tốc", 3, 4, 5, "medium", "hero-astro", {"pack": "heroes", "pairs": 6}, "Vuihoccungcon"),
        ("pro-match-opposites", "Ghép Cặp Từ Trái Nghĩa Vui", "Ghép cặp Ngày–Đêm, Nóng–Lạnh, To–Nhỏ, Vui–Buồn phát triển tư duy phản biện!", "Tư duy đối lập", 4, 4, 5, "hard", "owl", {"pack": "opposites", "pairs": 6}, "Vuihoccungcon"),
        ("pro-match-math5", "Ghép Phép Cộng Phạm Vi 5", "Nối thẻ phép tính (2+1, 3+2, 1+4...) với thẻ kết quả đúng siêu thông minh!", "Cộng nhanh phạm vi 5", 4, 4, 5, "hard", "robot", {"pack": "math5", "pairs": 6}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in matches:
        games.append(_g(gid, "touch_puzzle_memory", title, desc, skill, st, mn, mx, diff, hero, "match", params, "moet_cognitive", "en" if "bilingual" in gid else "math", ["tablet", "phone", "pc"], ref))

    # ==================== 3. PHONICS (14 games: 7 English + 7 Vietnamese — moet_language) ====================
    en_phonics = [
        ("pro-ph-en-abc1", "Nghe & Chọn Chữ ABC (A–M)", "Chạm nghe phát âm chuẩn và chọn đúng chữ cái A–M vui nhộn!", "ABC Phonics A–M", 1, 2, 4, "easy", "unicorn", {"lang": "en", "pack": "abc_am"}, "Vuihoccungcon"),
        ("pro-ph-en-abc2", "Nghe & Chọn Chữ ABC (N–Z)", "Tiếp tục chinh phục các chữ cái N–Z kèm hình minh họa sinh động!", "ABC Phonics N–Z", 2, 3, 5, "easy", "astro-cat", {"lang": "en", "pack": "abc_nz"}, "ABC Kids"),
        ("pro-ph-en-animals", "Từ Vựng Tiếng Anh: Động Vật", "Nghe Vuihoccungcon & chọn đúng bạn Cat, Dog, Duck, Frog, Lion, Bear!", "English Animals", 2, 3, 5, "easy", "lion", {"lang": "en", "pack": "animals"}, "Vuihoccungcon"),
        ("pro-ph-en-colors", "Từ Vựng Tiếng Anh: Màu & Quả", "Học phát âm Red, Blue, Yellow, Apple, Banana qua trò chạm tương tác!", "English Colors & Fruit", 2, 3, 5, "medium", "apple", {"lang": "en", "pack": "colors_fruit"}, "Vuihoccungcon"),
        ("pro-ph-en-family", "Song Ngữ Gia Đình & Cảm Xúc", "Làm quen từ Mom, Dad, Happy, Love, Friend gần gũi cho bé!", "English Family", 3, 3, 5, "medium", "heart", {"lang": "en", "pack": "family"}, "Vuihoccungcon"),
        ("pro-ph-en-firstletter", "Tìm Chữ Cái Đầu Từ (A for Apple)", "Nghe từ tiếng Anh và chạm đúng chữ cái bắt đầu (A–Apple, B–Bear, C–Cat)!", "Beginning Sounds", 3, 4, 5, "medium", "bee", {"lang": "en", "pack": "first_letter"}, "Vuihoccungcon"),
        ("pro-ph-en-spell3", "Ghép Từ Tiếng Anh 3 Chữ (CAT / DOG)", "Chạm xếp 3 chữ cái để tạo từ tiếng Anh đơn giản vui nhộn!", "Early Spelling EN", 4, 4, 5, "hard", "dog", {"lang": "en", "pack": "spell3"}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in en_phonics:
        games.append(_g(gid, "english_babilala", title, desc, skill, st, mn, mx, diff, hero, "phonics", params, "moet_language", "en", ["tablet", "phone", "pc"], ref))

    vi_phonics = [
        ("pro-ph-vi-vowels", "Làm Quen Nguyên Âm (A Ă Â E Ê O Ô Ơ)", "Nghe Cô Trang phát âm rõ ràng và chạm đúng chữ cái có dấu tiếng Việt!", "Nguyên âm Tiếng Việt", 1, 3, 5, "easy", "book", {"lang": "vi", "pack": "vowels"}, "Bé Học Chữ"),
        ("pro-ph-vi-consonants", "Khám Phá Phụ Âm (B C D Đ G H K L M)", "Chạm thẻ nghe giọng đọc dịu dàng và nhận diện nhanh mặt chữ cái!", "Phụ âm cơ bản", 2, 3, 5, "easy", "owl", {"lang": "vi", "pack": "consonants"}, "Vuihoccungcon"),
        ("pro-ph-vi-tones", "Phân Biệt 5 Dấu Thanh Diệu Kỳ", "Nghe và phân biệt dấu Sắc, Huyền, Hỏi, Ngã, Nặng qua từ quen thuộc (cá, cà, cỏ)!", "Dấu thanh Tiếng Việt", 3, 4, 5, "medium", "bird", {"lang": "vi", "pack": "tones"}, "Vuihoccungcon"),
        ("pro-ph-vi-firstsound", "Tìm Tiếng Bắt Đầu Bằng Chữ...", "Chọn hình ảnh có tên bắt đầu bằng âm B (bóng), C (cá), G (gà), M (mèo)!", "Âm đầu Tiếng Việt", 2, 3, 5, "medium", "cat", {"lang": "vi", "pack": "first_sound"}, "Vuihoccungcon"),
        ("pro-ph-vi-rhymes", "Đánh Vần Tiếng Đơn (BA, CÁ, MẸ, BÉ)", "Ghép âm đầu với nguyên âm tạo tiếng có nghĩa — chuẩn tiền tiểu học lớp Lá!", "Đánh vần sớm", 3, 4, 5, "medium", "rose", {"lang": "vi", "pack": "syllables"}, "Bé Học Chữ"),
        ("pro-ph-vi-wordmatch", "Đọc Từ & Chọn Tranh Đúng", "Tập đọc nhanh từ ngắn (con mèo, bông hoa, mặt trời, quả táo) vui nhộn!", "Đọc hiểu sớm", 4, 4, 5, "hard", "sun", {"lang": "vi", "pack": "word_picture"}, "Vuihoccungcon"),
        ("pro-ph-vi-missing", "Điền Chữ Cái Còn Thiếu Trong Từ", "Hoàn thiện từ bị khuyết 1 chữ cái (QUẢ T_O, CON G_U, BÔNG H_A)!", "Ghép từ hoàn chỉnh", 4, 5, 5, "hard", "trophy", {"lang": "vi", "pack": "missing_letter"}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in vi_phonics:
        games.append(_g(gid, "vietnamese_abc", title, desc, skill, st, mn, mx, diff, hero, "phonics", params, "moet_language", "vi", ["tablet", "phone", "pc"], ref))

    # ==================== 4. EXTRA TRACE (3 games — vietnamese_abc, moet_language) ====================
    extra_traces = [
        ("pro-trace-vn-full", "Tập Tô Chữ Có Dấu (Ă Â Đ Ê Ô Ơ Ư)", "Tập tô nét đứt phát sáng các chữ cái đặc trưng của Tiếng Việt trên iPad!", "Tô chữ Tiếng Việt", 3, 4, 5, "medium", "book", {"mode": "vn_diacritics"}, "Bé Học Chữ"),
        ("pro-trace-abc-full", "Tập Tô Bảng Chữ Cái ABC (A–Z)", "Tô theo ngôi sao dẫn đường luyện viết đẹp bảng chữ cái tiếng Anh ABC Kids!", "Tô chữ ABC", 2, 3, 5, "easy", "unicorn", {"mode": "abc_extended"}, "ABC Kids"),
        ("pro-trace-num-09", "Tập Tô Chữ Số Chuẩn (0 đến 9)", "Viết chuẩn nét chữ số từ 0 đến 9 sẵn sàng vào lớp 1!", "Tô số 0–9", 3, 4, 5, "medium", "star_gold", {"mode": "numbers_09"}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in extra_traces:
        games.append(_g(gid, "vietnamese_abc", title, desc, skill, st, mn, mx, diff, hero, "trace", params, "moet_language", "vi" if "vn" in gid else ("en" if "abc" in gid else "math"), ["tablet", "phone", "pc"], ref))

    # ==================== 5. BASIC MOUSE SKILLS (8 games — mouse_typing, moet_physical) ====================
    mouse_games = [
        ("pro-mouse-catch-stars", "Rê Chuột / Chạm Bắt Sao Băng", "Chạm hoặc click thật nhanh các ngôi sao lấp lánh giúp bé làm quen chuột & màn hình!", "Click chính xác", 1, 2, 4, "easy", "star_gold", {"mode": "click_targets", "theme": "stars"}, "Tập Rê Chuột"),
        ("pro-mouse-pop-butterflies", "Bắt Bướm Xinh Trong Vườn Hoa", "Di chuột / chạm nhẹ theo cánh bướm bay lượn rèn phản xạ mắt – tay!", "Di chuyển theo mục tiêu", 1, 2, 4, "easy", "butterfly", {"mode": "click_targets", "theme": "butterflies"}, "Tập Rê Chuột"),
        ("pro-mouse-hover-magic", "Đũa Thần Di Chuột Xóa Sương Mù", "Rê chuột hoặc lướt ngón tay qua các đám mây để làm hiện ra bạn Capybara & Siêu Nhân!", "Rê chuột mượt (Hover)", 2, 3, 5, "easy", "capybara", {"mode": "hover_reveal", "theme": "magic"}, "Tập Rê Chuột"),
        ("pro-mouse-drag-apples", "Kéo Thả Quả Táo Vào Giỏ", "Giữ chuột hoặc ngón tay kéo từng quả táo chín thả chuẩn vào giỏ mây!", "Kéo & Thả (Drag-Drop)", 2, 3, 5, "medium", "apple", {"mode": "drag_drop", "theme": "apples"}, "Tập Rê Chuột"),
        ("pro-mouse-drag-garage", "Đưa Xe Vào Đúng Gara Màu", "Kéo thả xe cứu hỏa, xe cảnh sát, xe buýt đỗ đúng gara cùng màu sắc!", "Kéo thả phân loại", 3, 3, 5, "medium", "car", {"mode": "drag_drop", "theme": "cars"}, "Vuihoccungcon"),
        ("pro-mouse-path-rainbow", "Lái Ong Vàng Theo Đường Cầu Vồng", "Giữ và kéo bạn Ong Vàng bay dọc theo đường cong cầu vồng không chạm viền!", "Điểu khiển đường cong", 3, 4, 5, "medium", "bee", {"mode": "follow_path", "theme": "rainbow"}, "Tập Rê Chuột"),
        ("pro-mouse-double-chest", "Click Đúp Mở Rương Kho Báu", "Nhấn 2 lần liên tiếp (Double-Click / Chạm đúp) để mở khóa rương kim cương!", "Click đúp chuẩn xác", 4, 4, 5, "hard", "diamond", {"mode": "double_click", "theme": "treasure"}, "Tập Rê Chuột"),
        ("pro-mouse-precision-rocket", "Sửa Tàu Vũ Trụ Siêu Chính Xác", "Kéo lắp đúng 5 linh kiện tên lửa vào vị trí phát sáng để phóng lên mặt trăng!", "Thao tác tinh nâng cao", 4, 5, 5, "hard", "rocket", {"mode": "drag_drop", "theme": "rocket"}, "Tập Rê Chuột"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in mouse_games:
        games.append(_g(gid, "mouse_typing", title, desc, skill, st, mn, mx, diff, hero, "mouse", params, "moet_physical", "mouse", ["pc", "tablet", "phone"], ref))

    # ==================== 6. TYPING FINGERS (10 games — mouse_typing, moet_physical) ====================
    typing_games = [
        ("pro-type-home-keys", "Làm Quen Phím Chữ A S D F", "Gõ phím thật trên PC/Mac hoặc chạm phím phát sáng trên iPad kiểu Ngón Tay Gõ Phím!", "Gõ phím cơ bản", 2, 3, 5, "easy", "robot", {"mode": "keys", "keys": ["A", "S", "D", "F", "J", "K", "L"]}, "Ngón Tay Gõ Phím"),
        ("pro-type-abc-part1", "Gõ Phím Chữ Cái A đến M", "Tìm và gõ nhanh chữ cái phát sáng từ A đến M giúp tên lửa bay lên!", "Bàn phím A–M", 2, 3, 5, "easy", "rocket", {"mode": "keys", "keys": list("ABCDEFGHIJKLM")}, "Ngón Tay Gõ Phím"),
        ("pro-type-abc-part2", "Gõ Phím Chữ Cái N đến Z", "Chinh phục nửa sau bàn phím N–Z với âm thanh phím đàn cực vui!", "Bàn phím N–Z", 3, 4, 5, "medium", "astro-cat", {"mode": "keys", "keys": list("NOPQRSTUVWXYZ")}, "Ngón Tay Gõ Phím"),
        ("pro-type-numbers", "Gõ Phím Hàng Số 1 đến 9", "Gõ đúng chữ số đang rơi xuống để bảo vệ hành tinh Siêu Nhân!", "Hàng phím số 0–9", 2, 3, 5, "easy", "hero-ice", {"mode": "keys", "keys": list("1234567890")}, "Ngón Tay Gõ Phím"),
        ("pro-type-vowels", "Gõ Nhanh Các Nguyên Âm A E I O U", "Phản xạ nhanh gõ đúng 5 phím nguyên âm phát sáng rực rỡ!", "Nguyên âm trên bàn phím", 2, 3, 5, "easy", "star_gold", {"mode": "keys", "keys": ["A", "E", "I", "O", "U"]}, "Ngón Tay Gõ Phím"),
        ("pro-type-animals-en", "Gõ Từ Ngắn Con Vật (CAT, DOG, BEE)", "Gõ từng chữ cái theo đèn dẫn hướng để gọi các bạn động vật xuất hiện!", "Gõ từ tiếng Anh", 3, 4, 5, "medium", "cat", {"mode": "words", "words": ["CAT", "DOG", "BEE", "FOX", "OWL"]}, "Ngón Tay Gõ Phím"),
        ("pro-type-colors-en", "Gõ Từ Màu Sắc (RED, BLUE, PINK)", "Tập đánh máy các từ màu sắc ngắn kèm hiệu ứng pháo hoa rực rỡ!", "Đánh máy song ngữ", 3, 4, 5, "medium", "rainbow", {"mode": "words", "words": ["RED", "SUN", "SKY", "PINK", "BLUE"]}, "Ngón Tay Gõ Phím"),
        ("pro-type-vi-words", "Gõ Từ Tiếng Việt Không Dấu (BA, ME, BE, CA)", "Làm quen đánh máy từ ngắn quen thuộc (BA, ME, BE, CA, HOA) cho bé lớp Lá!", "Gõ từ Tiếng Việt", 3, 4, 5, "medium", "heart", {"mode": "words", "words": ["BA", "ME", "BE", "CA", "HOA"]}, "Ngón Tay Gõ Phím"),
        ("pro-type-hero-codes", "Giải Mật Mã Siêu Nhân (2–3 Ký Tự)", "Gõ đúng chuỗi chữ-số mật mã (A1, B2, S5, HI, GO) mở cánh cổng vũ trụ!", "Mật mã phím nhanh", 4, 5, 5, "hard", "hero-flash", {"mode": "words", "words": ["A1", "B2", "C3", "GO", "WIN"]}, "Ngón Tay Gõ Phím"),
        ("pro-type-speed-rain", "Cơn Mưa Chữ Cái Siêu Tốc", "Gõ thật nhanh các chữ cái & số hỗn hợp để trở thành Kiện Tướng Bàn Phím Nhí!", "Tốc độ gõ phím", 4, 5, 5, "hard", "trophy", {"mode": "keys", "keys": list("ABCDEFGHIKLMNOPRSTUV12345")}, "Ngón Tay Gõ Phím"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in typing_games:
        games.append(_g(gid, "mouse_typing", title, desc, skill, st, mn, mx, diff, hero, "typing", params, "moet_physical", "mouse", ["pc", "tablet", "phone"], ref))

    # ==================== 7. EXTRA KEYBOARD/TOUCH DRIVE (1 game — mouse_typing, moet_physical) ====================
    games.append(
        _g(
            "pro-drive-keyboard-abc",
            "mouse_typing",
            "Đua Xe Phím Mũi Tên & Cảm Ứng Săn ABC",
            "Dùng phím mũi tên Trái/Phải trên PC/Mac hoặc chạm làn trên iPad để lái siêu xe thu thập chữ cái ABC!",
            "Lái xe PC & iPad",
            3, 3, 5, "medium", "car", "drive",
            {"mode": "abc", "allowKeyboard": True},
            "moet_physical", "mouse", ["pc", "tablet", "phone"], "Vuihoccungcon",
        )
    )

    # ==================== 8. INTERACTIVE STORIES & GOOD HABITS (10 games — story_habits, moet_social) ====================
    stories = [
        ("pro-story-morning", "Buổi Sáng Tự Lập Của Bé Bông", "Cùng Bé Bông thực hiện 3 bước buổi sáng: thức dậy, đánh răng sạch, mặc quần áo gọn gàng!", "Tự phục vụ buổi sáng", 1, 2, 4, "easy", "sun", {"storyId": "morning"}, "Vuihoccungcon"),
        ("pro-story-handwash", "6 Bước Rửa Tay Diệt Vi Khuẩn", "Giúp bạn Thỏ Mây rửa tay bằng xà phòng sạch bóng trước khi ăn cơm!", "Vệ sinh cá nhân", 1, 2, 4, "easy", "water", {"storyId": "handwash"}, "Vuihoccungcon"),
        ("pro-story-sharing", "Chia Sẻ Đồ Chơi Với Bạn Thân", "Câu chuyện ấm áp giúp bé học cách chia sẻ, chờ đến lượt và nói cảm ơn!", "Chia sẻ & Hòa đồng", 1, 2, 5, "easy", "heart", {"storyId": "sharing"}, "Vuihoccungcon"),
        ("pro-story-polite", "Lời Nói Kỳ Diệu: Xin Chào & Cảm Ơn", "Chọn câu chào lễ phép khi gặp ông bà, cô giáo và khi nhận quà từ bạn bè!", "Lễ phép ứng xử", 2, 3, 5, "easy", "rose", {"storyId": "polite"}, "Vuihoccungcon"),
        ("pro-story-emotions", "Nhận Biết & Làm Dịu Cảm Xúc", "Khi bạn buồn hay giận, bé sẽ làm gì để an ủi và giúp bạn vui trở lại?", "Trí tuệ cảm xúc EQ", 2, 3, 5, "medium", "cloud-bunny", {"storyId": "emotions"}, "Vuihoccungcon"),
        ("pro-story-tidyroom", "Dọn Góc Đồ Chơi Gọn Gàng", "Cùng Robot Thông Minh cất sách lên kệ, xếp gấu bông và bỏ rác đúng thùng!", "Ngăn nắp tự lập", 2, 3, 5, "medium", "robot", {"storyId": "tidy"}, "Vuihoccungcon"),
        ("pro-story-traffic", "Bé Đi Qua Đường An Toàn", "Học đèn xanh – đèn đỏ – đèn vàng và đội mũ bảo hiểm khi ngồi xe cùng bố mẹ!", "An toàn giao thông", 3, 3, 5, "medium", "car", {"storyId": "traffic"}, "Vuihoccungcon"),
        ("pro-story-healthyfood", "Bữa Ăn Đủ Chất Siêu Khỏe Mạnh", "Chọn rau xanh, trái cây, sữa tươi và uống đủ nước để bé cao lớn mỗi ngày!", "Dinh dưỡng lành mạnh", 3, 3, 5, "medium", "apple", {"storyId": "healthy"}, "Vuihoccungcon"),
        ("pro-story-eco", "Siêu Nhân Xanh Bảo Vệ Trái Đất", "Tắt điện khi ra khỏi phòng, tiết kiệm nước và phân loại rác tái chế bảo vệ thiên nhiên!", "Yêu thiên nhiên", 4, 4, 5, "hard", "leaf", {"storyId": "eco"}, "Vuihoccungcon"),
        ("pro-story-safety", "Kỹ Năng An Toàn Khi Ở Nhà & Đi Chơi", "Nhận biết đồ nguy hiểm (ổ điện, dao kéo), không đi theo người lạ và nhớ số bố mẹ!", "Phòng tránh nguy hiểm", 4, 4, 5, "hard", "hero-eco", {"storyId": "safety"}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in stories:
        games.append(_g(gid, "story_habits", title, desc, skill, st, mn, mx, diff, hero, "story", params, "moet_social", "skill", ["tablet", "phone", "pc"], ref))

    # ==================== 9. CRAYOLA ART STUDIO PAINT + XYLO (8 games: 6 paint + 2 xylo — colors_world, moet_aesthetic) ====================
    paints = [
        ("pro-paint-crayola-glitter", "Xưởng Vẽ Kim Tuyến & Con Dấu Xưởng Vẽ Sáng Tạo", "Tô màu cọ kim tuyến lấp lánh, đóng dấu ngôi sao/hoa/bướm & đổi màu nền thần kỳ!", "Vẽ sáng tạo Xưởng Vẽ Sáng Tạo", 1, 2, 5, "easy", "rainbow", {"pack": "glitter", "glitter": True, "stamps": True}, "Xưởng Vẽ Sáng Tạo"),
        ("pro-paint-animals-zoo", "Tô Màu Vườn Thú Kỳ Diệu", "Tô màu bạn Voi, Sư Tử, Hươu Cao Cổ, Cá Voi cùng con dấu sticker ngộ nghĩnh!", "Tô màu động vật", 1, 2, 5, "easy", "elephant", {"pack": "animals", "glitter": True, "stamps": True}, "Xưởng Vẽ Sáng Tạo"),
        ("pro-paint-princess-castle", "Vẽ Lâu Đài Cổ Tích & Kỳ Lân", "Sáng tạo bức tranh lâu đài cầu vồng lung linh với cọ màu pastel & kim tuyến!", "Sáng tạo thẩm mỹ", 2, 3, 5, "easy", "unicorn", {"pack": "castle", "glitter": True, "stamps": True}, "Xưởng Vẽ Sáng Tạo"),
        ("pro-paint-vehicles-city", "Tô Màu Thành Phố Xe Cộ", "Tô màu xe cứu hỏa, tàu hỏa, máy bay, tên lửa và đóng dấu mặt trời đám mây!", "Tô màu phương tiện", 2, 3, 5, "easy", "train", {"pack": "vehicles", "glitter": True, "stamps": True}, "Xưởng Vẽ Sáng Tạo"),
        ("pro-paint-seasons", "Vẽ Bức Tranh 4 Mùa Xuân Hạ Thu Đông", "Sáng tạo cảnh hoa đào mùa xuân, nắng biển mùa hè, lá vàng mùa thu & người tuyết!", "Cảm thụ thiên nhiên", 3, 4, 5, "medium", "sun", {"pack": "seasons", "glitter": True, "stamps": True}, "Vuihoccungcon"),
        ("pro-paint-festival", "Tô Màu Đèn Lồng Trung Thu & Lễ Hội", "Vẽ và trang trí đèn ông sao, cây thông Noel, bánh sinh nhật gửi tặng Cô Trang!", "Nghệ thuật lễ hội", 3, 3, 5, "medium", "gift", {"pack": "festival", "glitter": True, "stamps": True}, "Xưởng Vẽ Sáng Tạo"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in paints:
        games.append(_g(gid, "colors_world", title, desc, skill, st, mn, mx, diff, hero, "paint", params, "moet_aesthetic", "art", ["tablet", "phone", "pc"], ref))

    xylos = [
        ("pro-xylo-melody-stars", "Gõ Đàn Cầu Vồng: Bé Học Nhịp Điệu", "Chạm 8 phím đàn cầu vồng phát sáng chơi trọn bài Kìa Con Bướm Vàng & Chúc Mừng Sinh Nhật!", "Cảm thụ âm nhạc", 2, 2, 5, "easy", "butterfly", {"mode": "guided", "songPack": "classic"}, "Vuihoccungcon"),
        ("pro-xylo-free-concert", "Sân Khấu Nhạc Công Nhí Sáng Tác", "Tự do sáng tác giai điệu trên đàn cầu vồng phát sáng kèm hiệu ứng nốt nhạc bay!", "Sáng tác âm nhạc", 3, 3, 5, "medium", "unicorn", {"mode": "free", "songPack": "concert"}, "Vuihoccungcon"),
    ]
    for gid, title, desc, skill, st, mn, mx, diff, hero, params, ref in xylos:
        games.append(_g(gid, "colors_world", title, desc, skill, st, mn, mx, diff, hero, "xylo", params, "moet_aesthetic", "art", ["tablet", "phone", "pc"], ref))

    assert len(games) == 72, f"Expected exactly 72 new games, got {len(games)}"
    return games


def infer_existing_goal(g: dict) -> str:
    tid = g.get("topicId", "")
    kind = g.get("kind", "")
    if kind in ("paint", "xylo"):
        return "art"
    if kind == "trace":
        return "vi" if "vn" in g["id"] else ("en" if "abc" in g["id"] else "math")
    if kind == "bubble":
        return "en" if "en" in g["id"] else ("vi" if "vn" in g["id"] else "math")
    return WORLD_GOAL_DEFAULT.get(tid, "math")


def infer_existing_domain(g: dict) -> str:
    kind = g.get("kind", "")
    if kind in ("paint", "xylo"):
        return "moet_aesthetic"
    if kind == "trace" and ("vn" in g["id"] or "abc" in g["id"]):
        return "moet_language"
    if kind == "bubble" and ("en" in g["id"] or "vn" in g["id"]):
        return "moet_language"
    if kind == "sort":
        return "moet_cognitive"
    return WORLD_DOMAIN_MAP.get(g.get("topicId", ""), "moet_cognitive")


def main() -> None:
    data = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    # Strip any prior v7 additions to stay 100% idempotent
    new_world_ids = {w["id"] for w in NEW_WORLDS}
    new_games = build_72_new_games()
    new_game_ids = {g["id"] for g in new_games}

    base_worlds = [w for w in data["worlds"] if w["id"] not in new_world_ids]
    base_games = [g for g in data["games"] if g["id"] not in new_game_ids]

    for w in base_worlds:
        w["domain"] = WORLD_DOMAIN_MAP.get(w["id"], "moet_cognitive")
    for g in base_games:
        g["domain"] = infer_existing_domain(g)
        g["goal"] = infer_existing_goal(g)
        if g.get("input") == "touch":
            g["devices"] = ["tablet", "phone", "pc"]
        else:
            g["devices"] = ["tablet", "pc"]

    # Insert new worlds right near the top after touch_arcade so parents see them immediately
    final_worlds = []
    inserted = False
    for w in base_worlds:
        final_worlds.append(w)
        if w["id"] == "touch_arcade" and not inserted:
            final_worlds.extend(NEW_WORLDS)
            inserted = True
    if not inserted:
        final_worlds.extend(NEW_WORLDS)

    final_games = base_games + new_games

    assert len(final_worlds) == 16, f"Expected 16 worlds, got {len(final_worlds)}"
    assert len(final_games) == 200, f"Expected 200 games, got {len(final_games)}"
    ids = [g["id"] for g in final_games]
    assert len(ids) == len(set(ids)), "Duplicate game IDs detected!"

    data["worlds"] = final_worlds
    data["games"] = final_games

    JSON_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    JS_PATH.write_text(
        "// Auto-generated from static/data/games_catalog.json (Cô Trang Kids v7 — 16 Worlds • 200 Games)\n"
        "export const GAMES_CATALOG = "
        + json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )

    by_domain = {}
    touch_total = 0
    for g in final_games:
        by_domain[g["domain"]] = by_domain.get(g["domain"], 0) + 1
        if g.get("input") == "touch":
            touch_total += 1
    print(f"OK: {len(final_worlds)} worlds, {len(final_games)} total games ({touch_total} touch/PC + {len(final_games)-touch_total} camera)")
    print("MOET Domain breakdown:", by_domain)


if __name__ == "__main__":
    main()
