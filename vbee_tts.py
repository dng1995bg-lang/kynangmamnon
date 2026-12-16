#!/usr/bin/env python3
"""
Free Local Multi-Speaker Vietnamese Neural AI TTS + Optional Vbee API Proxy.

Default engine (100% FREE forever, ZERO VIP / API key, runs locally on CPU/Apple Silicon):
  - Model: CakeByVPBank Piper v3 Multi-Speaker Vietnamese VITS ONNX (MIT License, 257h studio data)
  - Runtime: sherpa-onnx (22,050 Hz, ~0.2s per utterance, disk WAV cache)
  - 6 Original Vietnamese Studio Voice Personas:
      1. ngoc_huyen -> Speaker 0: Cô Trang       (Giải trí • Nữ Miền Bắc tươi vui — Giọng chính)
      2. minh_quan  -> Speaker 2: Chú Bình Minh  (Bình luận • Nam Miền Bắc ấm áp, vui tính)
      3. tuong_vy   -> Speaker 4: Cô Hoa Mai     (Trò chuyện • Nữ Miền Nam dịu dàng, gần gũi)
      4. minh_anh   -> Speaker 1: Cô Sao Mai     (Nói chuyện • Nữ Miền Bắc đọc chậm, rõ từng chữ)
      5. thu_ha     -> Speaker 3: Cô Hạt Sen     (Kể chuyện • Nữ Miền Bắc ân cần như cô mầm non)
      6. thao_vy    -> VAIS1000:  Cô Mây Hồng    (Kể chuyện êm • Nữ Miền Bắc kể chuyện cổ tích)

Optional upgrade: If the user configures an official Vbee AIVoice VIP token,
Vbee cloud API can also be used seamlessly with the exact same 3 profile IDs.
"""

from __future__ import annotations

import array
import gc
import hashlib
import io
import json
import math
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

VBEE_API_BASE = "https://vbee.vn/api"
MAX_TEXT_CHARS = 500
MAX_EN_SEGMENTS = 12
MAX_TOTAL_SEGMENTS = 28
MAX_AUDIO_BYTES = 3 * 1024 * 1024
MAX_CACHE_FILES = 4500
VALID_MOODS = ("normal", "excited", "gentle")
ALLOWED_AUDIO_HOST_SUFFIXES = (".vbee.vn", ".vbee.ai", ".amazonaws.com", ".googleapis.com")

VALID_EN_ACCENTS = ("us", "gb")
DEFAULT_EN_ACCENT = "gb"
# Toàn bộ từ tiếng Anh trong ứng dụng đọc chuẩn Anh - Anh (British RP). Đặt FORCE_EN_ACCENT="" để cho phép chọn giọng.
FORCE_EN_ACCENT = os.environ.get("FORCE_EN_ACCENT", "gb").strip().lower()
EN_ACCENTS: Dict[str, Dict[str, Any]] = {
    "us": {
        "id": "us",
        "name": "Anh - Mỹ (US)",
        "short": "US",
        "flag": "🇺🇸",
        "voice": "Amy Neural (en-US)",
        "model_key": "en_us_amy",
    },
    "gb": {
        "id": "gb",
        "name": "Anh - Anh (UK)",
        "short": "UK",
        "flag": "🇬🇧",
        "voice": "Jenny British RP (en-GB)",
        "model_key": "en_gb_jenny",
    },
}

VOICE_PROFILES: Dict[str, Dict[str, Any]] = {
    "ngoc_huyen": {
        "id": "ngoc_huyen",
        "category": "Giải trí",
        "name": "Cô Trang",
        "vbee_name": "Cô Trang",
        "subtitle": "Nữ Miền Bắc • Tươi vui, ngọt ngào (Giọng chính)",
        "gender": "female",
        "region": "north",
        "local_model": "multi5",
        "local_sid": 0,
        "local_speed_mult": 1.0,
        "default_code": "hn_female_ngochuyen_full_48k-fhg",
        "match_keywords": ("ngochuyen", "ngọc huyền", "ngoc huyen"),
    },
    "minh_quan": {
        "id": "minh_quan",
        "category": "Bình luận",
        "name": "Chú Bình Minh",
        "vbee_name": "Chú Bình Minh",
        "subtitle": "Nam Miền Bắc • Ấm áp, vui tính, rõ ràng",
        "gender": "male",
        "region": "north",
        "local_model": "multi5",
        "local_sid": 2,
        "local_speed_mult": 0.96,
        "default_code": "hn_male_minhquan_news_48k-fhg",
        "match_keywords": ("minhquan", "minh quân", "minh quan"),
    },
    "tuong_vy": {
        "id": "tuong_vy",
        "category": "Trò chuyện",
        "name": "Cô Hoa Mai",
        "vbee_name": "Cô Hoa Mai",
        "subtitle": "Nữ Miền Nam • Gần gũi, nhẹ nhàng như mẹ hiền",
        "gender": "female",
        "region": "south",
        "local_model": "multi5",
        "local_sid": 4,
        "local_speed_mult": 1.0,
        "default_code": "sg_female_tuongvy_call_44k-fhg",
        "match_keywords": ("tuongvy", "tường vy", "tuong vy"),
    },
    "minh_anh": {
        "id": "minh_anh",
        "category": "Nói chuyện",
        "name": "Cô Sao Mai",
        "vbee_name": "Cô Sao Mai",
        "subtitle": "Nữ Miền Bắc • Đọc chậm, rõ từng chữ",
        "gender": "female",
        "region": "north",
        "local_model": "multi5",
        "local_sid": 1,
        "local_speed_mult": 0.96,
        "default_code": "hn_female_ngochuyen_full_48k-fhg",
        "match_keywords": ("minhanh", "minh anh", "thuylinh", "thùy linh"),
    },
    "thu_ha": {
        "id": "thu_ha",
        "category": "Kể chuyện",
        "name": "Cô Hạt Sen",
        "vbee_name": "Cô Hạt Sen",
        "subtitle": "Nữ Miền Bắc • Dịu dàng, ân cần như cô mầm non",
        "gender": "female",
        "region": "north",
        "local_model": "multi5",
        "local_sid": 3,
        "local_speed_mult": 0.96,
        "default_code": "hn_female_ngochuyen_full_48k-fhg",
        "match_keywords": ("thuha", "thu hà", "kimphuong", "kim phượng"),
    },
    "thao_vy": {
        "id": "thao_vy",
        "category": "Kể chuyện êm",
        "name": "Cô Mây Hồng",
        "vbee_name": "Cô Mây Hồng",
        "subtitle": "Nữ Miền Bắc • Kể chuyện cổ tích êm ái, chậm rãi",
        "gender": "female",
        "region": "north",
        "local_model": "vais1000",
        "local_sid": 0,
        "local_speed_mult": 0.98,
        "default_code": "hn_female_ngochuyen_full_48k-fhg",
        "match_keywords": ("thaovy", "thảo vy"),
    },
}

_VN_DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"]


def _int_to_vn(n: int) -> str:
    if n < 0:
        return "âm " + _int_to_vn(-n)
    if n < 10:
        return _VN_DIGITS[n]
    if n < 20:
        u = n % 10
        if u == 0:
            return "mười"
        if u == 5:
            return "mười lăm"
        return f"mười {_VN_DIGITS[u]}"
    if n < 100:
        t, u = divmod(n, 10)
        if u == 0:
            return f"{_VN_DIGITS[t]} mươi"
        if u == 1:
            return f"{_VN_DIGITS[t]} mươi mốt"
        if u == 4:
            return f"{_VN_DIGITS[t]} mươi tư"
        if u == 5:
            return f"{_VN_DIGITS[t]} mươi lăm"
        return f"{_VN_DIGITS[t]} mươi {_VN_DIGITS[u]}"
    if n < 1000:
        h, rem = divmod(n, 100)
        if rem == 0:
            return f"{_VN_DIGITS[h]} trăm"
        if rem < 10:
            return f"{_VN_DIGITS[h]} trăm linh {_VN_DIGITS[rem]}"
        return f"{_VN_DIGITS[h]} trăm {_int_to_vn(rem)}"
    return str(n)


_EN_NUM_WORDS = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
]

# Unaccented Vietnamese syllables & lookalike words that MUST NEVER auto-switch to English outside [[en]] tags
_VI_STOPLIST = {
    "a", "ai", "am", "an", "anh", "ao", "ba", "ban", "bat", "be", "bi", "bo", "bu",
    "ca", "cam", "can", "cao", "cat", "cha", "che", "chi", "cho", "chu", "co", "con", "cu",
    "da", "dam", "dan", "de", "dem", "di", "do", "du", "em", "ga", "gi", "go",
    "ha", "hai", "han", "hay", "he", "hi", "ho", "hoa", "hong", "hue", "hung",
    "i", "in", "la", "lam", "lan", "le", "len", "lo", "lon",
    "ma", "mai", "man", "mat", "me", "mi", "mo", "moi", "mon", "mu", "mua",
    "na", "nam", "ne", "ni", "no", "nu", "o", "on", "ong",
    "ra", "ru", "sa", "san", "so", "son", "su",
    "ta", "tai", "tam", "tan", "tao", "te", "ten", "tham", "thi", "tho", "thu", "ti", "tim", "tin", "to", "toi", "tom", "ton", "tra", "tu",
    "u", "va", "van", "ve", "vi", "vo", "vu", "xa", "xe", "xin", "xu", "yen",
}

# Strict curated preschool English vocabulary allowlist (all >=3 ASCII letters, excluded from _VI_STOPLIST)
_EN_ALLOW = {
    "abc", "action", "actions", "airplane", "animal", "animals", "angry", "apple", "apples", "arm", "arms",
    "baby", "bag", "ball", "balloon", "balloons", "banana", "bananas", "bear", "bears", "bee", "bees", "bicycle", "bike", "bird", "birds",
    "black", "blue", "boat", "book", "books", "bread", "brother", "brown", "bunny", "bus", "butterfly",
    "cake", "cakes", "capybara", "car", "carrot", "cars", "cat", "cats", "chair", "cheese", "cherry", "chicken", "circle", "clap", "cloud",
    "coconut", "color", "colors", "colour", "colours", "cookie", "cookies", "count", "cow", "cows", "cream", "crocodile",
    "daddy", "dance", "day", "diamond", "dino", "dinosaur", "dog", "dogs", "doll", "dolphin", "draw", "drink", "duck", "ducks",
    "ear", "ears", "eat", "egg", "eggs", "eight", "eighteen", "elephant", "eleven", "english", "excited", "eye", "eyes",
    "family", "father", "feet", "fifteen", "fish", "five", "flower", "flowers", "fly", "foot", "four", "fourteen", "fox", "friend", "friends", "frog", "fruit", "fruits",
    "giraffe", "gold", "good", "goodbye", "grandma", "grandpa", "grape", "grapes", "gray", "green", "grey",
    "hand", "hands", "happy", "hat", "head", "heart", "hello", "hippo", "horse", "house", "hundred", "hungry",
    "ice", "juice", "jump", "kids", "kite", "laugh", "leaf", "leg", "legs", "lemon", "letter", "letters", "lion",
    "mama", "mango", "milk", "monkey", "moon", "morning", "mother", "mouth", "mouse", "music",
    "night", "nine", "nineteen", "noodle", "noodles", "nose", "number", "numbers",
    "one", "orange", "oranges", "oval", "owl",
    "paint", "panda", "papa", "peach", "pear", "pen", "pencil", "penguin", "phonics", "pig", "pineapple", "pink", "pizza", "plane", "play", "please", "puppy", "purple",
    "rabbit", "rain", "rainbow", "read", "rectangle", "red", "rice", "robot", "rocket", "run",
    "sad", "seven", "seventeen", "shape", "shapes", "shark", "sheep", "ship", "silver", "sing", "sister", "six", "sixteen", "sleep", "sleepy", "smile", "sorry", "soup", "square", "star", "stars", "sticker", "stickers", "strawberry", "sun", "swim",
    "table", "thank", "thanks", "thirsty", "thirteen", "three", "tiger", "tomato", "train", "tree", "triangle", "truck", "turtle", "twelve", "twenty", "two",
    "umbrella", "unicorn", "walk", "water", "watermelon", "whale", "white", "word", "words", "yellow", "zebra", "zero",
} - _VI_STOPLIST

_EN_TAG_RE = re.compile(r"\[\[en\]\](.*?)\[\[/en\]\]", re.DOTALL | re.IGNORECASE)
_EN_FOR_PATTERN = re.compile(r"\b([A-Z])\s+for\s+([A-Za-z]{3,})\b")


def strip_lang_tags(text: str) -> str:
    """Remove [[en]] / [[/en]] speech tags before UI display or non-segmented output."""
    s = re.sub(r"\[\[/?en\]\]", "", str(text or ""), flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", s).strip()


def normalize_vietnamese_for_tts(text: str) -> str:
    """Normalize Vietnamese math prompts, numbers, units, and symbols for natural VITS phonemization."""
    s = str(text or "")
    s = re.sub(r"\[\[/?en\]\]", " ", s, flags=re.IGNORECASE)
    # Remove emoji / pictograph ranges and decorative arrows
    s = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f]", " ", s)
    s = s.replace("…", ", ").replace("—", ", ").replace("•", ", ").replace("&", " và ")
    s = re.sub(r"(\d+)\s*–\s*(\d+)", r"\1 đến \2", s)
    s = s.replace("–", ", ")
    # Domain & measurement terms that VITS stumbles on
    s = re.sub(r"\bz[ií]c[\s-]*z[aăắ]c\b", "dích dắc", s, flags=re.IGNORECASE)
    s = re.sub(r"\bsudoku\b", "su đô ku", s, flags=re.IGNORECASE)
    s = re.sub(r"\b(\d+)\s*cm\b", lambda m: f"{_int_to_vn(int(m.group(1)))} xăng ti mét", s, flags=re.IGNORECASE)
    s = re.sub(r"\b(\d+)\s*kg\b", lambda m: f"{_int_to_vn(int(m.group(1)))} ki lô gam", s, flags=re.IGNORECASE)
    s = re.sub(r"\bcm\b", "xăng ti mét", s, flags=re.IGNORECASE)
    # Math expressions common in preschool games (keep spaced `-` as subtraction, compact `1-10` as range)
    s = re.sub(r"(\d+)\s*[×xX]\s*(\d+)", lambda m: f"{_int_to_vn(int(m.group(1)))} nhân {_int_to_vn(int(m.group(2)))}", s)
    s = re.sub(r"(\d+)\s*[÷/]\s*(\d+)", lambda m: f"{_int_to_vn(int(m.group(1)))} chia {_int_to_vn(int(m.group(2)))}", s)
    s = re.sub(r"(\d+)\s*−\s*(\d+)", lambda m: f"{_int_to_vn(int(m.group(1)))} trừ {_int_to_vn(int(m.group(2)))}", s)
    s = re.sub(r"(\d+)\s+-\s+(\d+)", lambda m: f"{_int_to_vn(int(m.group(1)))} trừ {_int_to_vn(int(m.group(2)))}", s)
    s = re.sub(r"(\d+)-(\d+)", lambda m: f"{_int_to_vn(int(m.group(1)))} đến {_int_to_vn(int(m.group(2)))}", s)
    s = re.sub(r"(\d+)\s*\+\s*(\d+)", lambda m: f"{_int_to_vn(int(m.group(1)))} cộng {_int_to_vn(int(m.group(2)))}", s)
    s = s.replace("=", " bằng ").replace("+", " cộng ").replace("−", " trừ ").replace("×", " nhân ").replace("÷", " chia ")
    s = re.sub(r"\b(\d{1,3})\b", lambda m: _int_to_vn(int(m.group(1))), s)
    s = re.sub(r"[“”\"'()\[\]{}*_#@~^<>|]", " ", s)
    s = re.sub(r"\s*([,;:.!?])\s*", r"\1 ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:MAX_TEXT_CHARS]


def normalize_english_for_tts(text: str) -> str:
    """Normalize English words, letters, and parenthetical numbers for US/UK Piper synthesis."""
    s = str(text or "")
    s = re.sub(r"\[\[/?en\]\]", " ", s, flags=re.IGNORECASE)
    s = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f]", " ", s)
    # Strip redundant '(1)' after English number word: 'ONE (1)' -> 'one'
    s = re.sub(
        r"\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s*\(\s*\d+\s*\)",
        r"\1",
        s,
        flags=re.IGNORECASE,
    )
    s = re.sub(r"\b(\d+)\b", lambda m: _EN_NUM_WORDS[int(m.group(1))] if int(m.group(1)) < len(_EN_NUM_WORDS) else m.group(1), s)
    s = re.sub(r"\bABC\b", "A, B, C", s)
    # 'A for Apple' -> 'A, for Apple': chữ cái đứng riêng được nhấn -> đọc tên chữ cái /eɪ/ thay vì mạo từ 'a'
    s = re.sub(r"\b([A-Z])\s+for\b", r"\1, for", s)
    # Lowercase ALL-CAPS multi-letter English words ('APPLE' -> 'apple') while keeping single uppercase letters ('A' -> 'A')
    s = re.sub(r"\b([A-Z]{2,})\b", lambda m: m.group(1).lower(), s)
    s = re.sub(r"[“”\"'()\[\]{}*_#@~^<>|–—…•]", " ", s)
    s = re.sub(r"\s*([,;:.!?])\s*", r"\1 ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:220]


def _has_speakable_word(s: str) -> bool:
    return bool(re.search(r"[0-9A-Za-zÀ-ỹ]", s))


def _split_auto_en_segments(vi_chunk: str) -> List[Tuple[str, str]]:
    """Conservatively split unambiguous English phrases from raw Vietnamese text without touching ambiguous VI words."""
    if not vi_chunk:
        return []
    out: List[Tuple[str, str]] = []
    pos = 0
    # First promote explicit '[A-Z] for <AllowWord>' patterns (e.g. 'A for Apple')
    for m in _EN_FOR_PATTERN.finditer(vi_chunk):
        word = m.group(2).lower()
        if word not in _EN_ALLOW:
            continue
        if m.start() > pos:
            out.append(("vi", vi_chunk[pos:m.start()]))
        out.append(("en", m.group(0)))
        pos = m.end()
    tail = vi_chunk[pos:]
    if not tail:
        return out

    # Second pass: promote >=2 consecutive ASCII allowlist words (never single words, never VI stoplist)
    pieces: List[Tuple[str, str]] = list(out)
    token_re = re.compile(r"[A-Za-zÀ-ỹ0-9'-]+")
    tokens = list(token_re.finditer(tail))
    cursor = 0
    idx = 0
    while idx < len(tokens):
        t = tokens[idx]
        low = t.group(0).lower()
        if low.isascii() and low.isalpha() and len(low) >= 3 and low in _EN_ALLOW:
            j = idx + 1
            while j < len(tokens):
                gap = tail[tokens[j - 1].end():tokens[j].start()]
                if not re.fullmatch(r"[\s,/-]+", gap):
                    break
                nxt = tokens[j].group(0).lower()
                if nxt.isascii() and nxt.isalpha() and len(nxt) >= 3 and nxt in _EN_ALLOW:
                    j += 1
                else:
                    break
            if j - idx >= 2:
                span_start = tokens[idx].start()
                span_end = tokens[j - 1].end()
                if span_start > cursor:
                    pieces.append(("vi", tail[cursor:span_start]))
                pieces.append(("en", tail[span_start:span_end]))
                cursor = span_end
                idx = j
                continue
        idx += 1
    if cursor < len(tail):
        pieces.append(("vi", tail[cursor:]))
    return pieces


def _extract_en_spans_linear(text: str) -> List[Tuple[bool, str]]:
    """O(N) single-pass splitter for balanced [[en]]...[[/en]] spans (immune to ReDoS on unclosed tags)."""
    s = str(text or "")
    low = s.lower()
    out: List[Tuple[bool, str]] = []
    pos = 0
    n = len(s)
    while pos < n:
        open_idx = low.find("[[en]]", pos)
        if open_idx < 0:
            out.append((False, s[pos:]))
            break
        close_idx = low.find("[[/en]]", open_idx + 6)
        if close_idx < 0:
            # Unclosed [[en]] — treat remainder as plain text (strip tag literal safely)
            out.append((False, s[pos:open_idx] + s[open_idx + 6 :]))
            break
        if open_idx > pos:
            out.append((False, s[pos:open_idx]))
        # Guard against nested [[en]] inside span
        nested = low.find("[[en]]", open_idx + 6, close_idx)
        if nested >= 0:
            out.append((False, s[open_idx + 6 : nested]))
            pos = nested
            continue
        out.append((True, s[open_idx + 6 : close_idx]))
        pos = close_idx + 7
    return out


def parse_bilingual_segments(text: str, en_available: bool = True) -> List[Tuple[str, str]]:
    """Parse mixed VI/EN text into normalized (lang, text) segments without losing tags or leaking syntax."""
    raw = str(text or "")[: MAX_TEXT_CHARS * 2].strip()
    if not raw:
        return []
    # Clamp input safely outside [[en]] tags
    if len(raw) > MAX_TEXT_CHARS:
        cut = raw[:MAX_TEXT_CHARS]
        cut_low = cut.lower()
        last_open = cut_low.rfind("[[en]]")
        last_close = cut_low.rfind("[[/en]]")
        if last_open > last_close:
            cut = cut[:last_open]
        raw = cut.strip()

    raw_segments: List[Tuple[str, str]] = []
    for is_en, chunk in _extract_en_spans_linear(raw):
        if is_en:
            inner = chunk.strip()
            if inner:
                raw_segments.append(("en", inner))
        elif chunk:
            raw_segments.extend(_split_auto_en_segments(chunk))

    # Dấu câu ngay sau từ tiếng Anh ('red. Bé...') thuộc về đoạn tiếng Anh -> ngữ điệu xuống giọng tự nhiên
    for i in range(len(raw_segments) - 1):
        lang_a, text_a = raw_segments[i]
        lang_b, text_b = raw_segments[i + 1]
        if lang_a == "en" and lang_b == "vi":
            m_p = re.match(r"\s*([.!?,;:…]+)", text_b)
            if m_p:
                raw_segments[i] = ("en", text_a.rstrip() + m_p.group(1))
                raw_segments[i + 1] = ("vi", text_b[m_p.end():])

    normalized: List[Tuple[str, str]] = []
    en_count = 0
    for lang, seg in raw_segments:
        if lang == "en" and en_available and en_count < MAX_EN_SEGMENTS:
            norm = normalize_english_for_tts(seg)
            target_lang = "en"
            en_count += 1
        else:
            norm = normalize_vietnamese_for_tts(seg)
            target_lang = "vi"
        if not norm or not _has_speakable_word(norm):
            continue
        if normalized and normalized[-1][0] == target_lang and len(normalized[-1][1]) + len(norm) + 2 <= MAX_TEXT_CHARS:
            prev_text = normalized[-1][1]
            sep = ", " if not prev_text.endswith((",", ".", "!", "?")) else " "
            normalized[-1] = (target_lang, f"{prev_text}{sep}{norm}")
        else:
            normalized.append((target_lang, norm))
        if len(normalized) >= MAX_TOTAL_SEGMENTS:
            break
    return normalized


def _resample_linear(samples: List[float], src_sr: int, dst_sr: int) -> List[float]:
    if not samples or src_sr <= 0 or dst_sr <= 0 or src_sr == dst_sr:
        return samples
    out_len = max(1, int(round(len(samples) * dst_sr / src_sr)))
    if out_len == 1 or len(samples) == 1:
        return [samples[0]] * out_len
    ratio = (len(samples) - 1) / (out_len - 1)
    out = [0.0] * out_len
    last = len(samples) - 1
    for i in range(out_len):
        pos = i * ratio
        lo = int(pos)
        hi = lo + 1 if lo < last else last
        frac = pos - lo
        out[i] = samples[lo] * (1.0 - frac) + samples[hi] * frac
    return out


def _rms_of(samples: List[float]) -> float:
    if not samples:
        return 0.0
    total = 0.0
    for x in samples:
        total += x * x
    return math.sqrt(total / len(samples))


def _taper_edges(samples: List[float], fade_samples: int = 88) -> List[float]:
    n = len(samples)
    if n <= fade_samples * 2:
        return samples
    out = list(samples)
    for i in range(fade_samples):
        g = i / fade_samples
        out[i] *= g
        out[n - 1 - i] *= g
    return out


def _samples_to_pcm16_bytes(samples: List[float], peak_target: float = 0.88) -> bytes:
    """Peak-normalize float PCM samples to clean broadcast loudness and encode 16-bit signed LE PCM."""
    if not samples:
        return b""
    peak = max(abs(x) for x in samples)
    gain = (peak_target / peak) if peak > 0.01 else 1.0
    gain = min(gain, 4.0)
    pcm = array.array("h")
    for s in samples:
        val = s * gain
        if val > 0.99:
            val = 0.99
        elif val < -0.99:
            val = -0.99
        pcm.append(int(val * 32767.0))
    return pcm.tobytes()


def _samples_to_wav_bytes(samples: List[float], sample_rate: int, peak_target: float = 0.88) -> bytes:
    """Peak-normalize float PCM samples to clean broadcast loudness and encode 16-bit mono WAV."""
    pcm_bytes = _samples_to_pcm16_bytes(samples, peak_target=peak_target)
    if not pcm_bytes:
        return b""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


def _wav_bytes_to_mp3_bytes(wav_bytes: bytes, bitrate_kbps: int = 48) -> Optional[bytes]:
    """Encode 16-bit mono WAV bytes to compact 48kbps MP3 (~7x smaller -> 7x faster over internet!)."""
    try:
        import lameenc
    except Exception:
        return None
    try:
        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            ch = wf.getnchannels()
            sw = wf.getsampwidth()
            sr = wf.getframerate()
            pcm = wf.readframes(wf.getnframes())
        if sw != 2 or not pcm:
            return None
        enc = lameenc.Encoder()
        enc.set_bit_rate(bitrate_kbps)
        enc.set_in_sample_rate(sr)
        enc.set_channels(ch)
        enc.set_quality(5)
        mp3 = bytes(enc.encode(pcm) + enc.flush())
        return mp3 if len(mp3) > 256 else None
    except Exception:
        return None


def _is_safe_audio_url(url: str) -> bool:
    try:
        parsed = urllib.parse.urlsplit(url)
    except Exception:
        return False
    if parsed.scheme != "https":
        return False
    host = (parsed.hostname or "").lower()
    if not host:
        return False
    return any(host == s.lstrip(".") or host.endswith(s) for s in ALLOWED_AUDIO_HOST_SUFFIXES)


class LocalNeuralVietnameseTTS:
    """Runs MIT 5-speaker Vietnamese VITS ONNX + rhasspy vais1000 storytelling model via sherpa-onnx."""

    def __init__(self, models_dir: Path):
        self.models_dir = Path(models_dir)
        self.model_specs = {
            "multi5": (self.models_dir / "vi_vn_5speakers_sherpa.onnx", self.models_dir / "tokens.txt"),
            "vais1000": (self.models_dir / "vi_vn_vais1000_sherpa.onnx", self.models_dir / "tokens_vais1000.txt"),
            "en_us_amy": (self.models_dir / "en_us_amy_sherpa.onnx", self.models_dir / "tokens_en_us.txt"),
            "en_gb_jenny": (self.models_dir / "en_gb_jenny_sherpa.onnx", self.models_dir / "tokens_en_gb.txt"),
        }
        self.espeak_dir = self.models_dir / "espeak-ng-data"
        self._lock = threading.RLock()
        self._engines: Dict[str, Any] = {}
        self._en_seg_cache: Dict[Tuple[str, float, str], Tuple[List[float], int]] = {}
        self._busy_count = 0
        self._init_error: Optional[str] = None
        self.low_mem = os.environ.get("LOW_MEM_TTS", "0") == "1"
        try:
            self.num_threads = max(1, min(8, int(os.environ.get("TTS_THREADS", "2" if self.low_mem else "4"))))
        except Exception:
            self.num_threads = 2 if self.low_mem else 4

    def is_available(self, model_key: str = "multi5") -> bool:
        mpath, tpath = self.model_specs.get(model_key, self.model_specs["multi5"])
        if not (mpath.exists() and tpath.exists() and self.espeak_dir.exists()):
            return False
        try:
            import sherpa_onnx  # noqa: F401
            return True
        except Exception:
            return False

    def is_busy(self) -> bool:
        return self._busy_count > 0

    def _ensure_loaded(self, model_key: str = "multi5"):
        key = model_key if model_key in self.model_specs and self.is_available(model_key) else "multi5"
        if key in self._engines:
            # Refresh LRU recency
            eng = self._engines.pop(key)
            self._engines[key] = eng
            return eng
        with self._lock:
            if key in self._engines:
                eng = self._engines.pop(key)
                self._engines[key] = eng
                return eng
            # On 512MB containers (Render), keep up to 2 models (e.g. multi5 + en_gb) to avoid bilingual reload thrashing
            max_keep = 2 if self.low_mem else 4
            while len(self._engines) >= max_keep:
                oldest = next(iter(self._engines))
                del self._engines[oldest]
                gc.collect()
            import sherpa_onnx

            mpath, tpath = self.model_specs[key]
            cfg = sherpa_onnx.OfflineTtsConfig(
                model=sherpa_onnx.OfflineTtsModelConfig(
                    vits=sherpa_onnx.OfflineTtsVitsModelConfig(
                        model=str(mpath),
                        tokens=str(tpath),
                        data_dir=str(self.espeak_dir),
                        noise_scale=0.667,
                        noise_scale_w=0.8,
                        length_scale=1.0,
                    ),
                    num_threads=self.num_threads,
                    debug=False,
                )
            )
            self._engines[key] = sherpa_onnx.OfflineTts(cfg)
            return self._engines[key]

    def resolve_en_model(self, en_accent: str = DEFAULT_EN_ACCENT) -> str:
        accent = en_accent if en_accent in EN_ACCENTS else DEFAULT_EN_ACCENT
        primary = EN_ACCENTS[accent]["model_key"]
        if self.is_available(primary):
            return primary
        fallback = EN_ACCENTS["gb" if accent == "us" else "us"]["model_key"]
        return fallback if self.is_available(fallback) else ""

    def synthesize_samples(
        self, text: str, sid: int = 0, speed: float = 1.0, model_key: str = "multi5", prenormalized: bool = False
    ) -> Tuple[Optional[List[float]], int, Optional[str]]:
        norm = (text or "").strip() if prenormalized else normalize_vietnamese_for_tts(text)
        if not norm:
            return None, 22050, "Văn bản trống."
        try:
            with self._lock:
                tts = self._ensure_loaded(model_key)
                max_sid = max(0, getattr(tts, "num_speakers", 1) - 1)
                clamped_sid = max(0, min(max_sid, int(sid)))
                clamped_speed = max(0.38, min(1.35, float(speed)))
                # Only insert extra double-comma pauses at ultra-slow toddler setting (<= 0.65)
                spoken_text = norm
                if clamped_speed <= 0.65:
                    spoken_text = re.sub(r",\s*", ", , ", spoken_text)
                self._busy_count += 1
                try:
                    audio = tts.generate(spoken_text, sid=clamped_sid, speed=clamped_speed)
                finally:
                    self._busy_count = max(0, self._busy_count - 1)
                del tts
            if not audio.samples:
                return None, 22050, "Không tạo được sóng âm."
            return list(audio.samples), int(audio.sample_rate or 22050), None
        except Exception as e:
            self._init_error = str(e)
            return None, 22050, f"Lỗi tạo giọng AI cục bộ: {e}"

    def synthesize_wav(
        self, text: str, sid: int = 0, speed: float = 1.0, model_key: str = "multi5", mood: str = "normal"
    ) -> Tuple[Optional[bytes], Optional[str]]:
        samples, sr, err = self.synthesize_samples(text, sid=sid, speed=speed, model_key=model_key)
        if err or not samples:
            return None, err or "Không tạo được sóng âm."
        if mood == "excited":
            # Subtle +3.5% lively brightness & energetic lift keeping 100% the exact chosen speaker timbre
            samples = _resample_linear(samples, int(round(sr * 1.035)), sr)
            return _samples_to_wav_bytes(samples, sr, peak_target=0.94), None
        return _samples_to_wav_bytes(samples, sr), None

    def synthesize_bilingual_wav(
        self,
        segments: List[Tuple[str, str]],
        vi_model: str = "multi5",
        vi_sid: int = 0,
        vi_speed: float = 1.0,
        en_accent: str = DEFAULT_EN_ACCENT,
        en_speed: float = 0.96,
        mood: str = "normal",
    ) -> Tuple[Optional[bytes], Optional[str]]:
        """Batch-synthesize VI and EN segments atomically under lock (<=1 model swap for LOW_MEM_TTS), match RMS, and stitch."""
        if not segments:
            return None, "Văn bản trống."
        en_model = self.resolve_en_model(en_accent)

        # Fast path: single Vietnamese segment
        if len(segments) == 1 and segments[0][0] == "vi":
            return self.synthesize_wav(segments[0][1], sid=vi_sid, speed=vi_speed, model_key=vi_model, mood=mood)

        rendered: Dict[int, Tuple[str, List[float], int]] = {}
        local_vi_cache: Dict[str, Tuple[List[float], int]] = {}
        # Hold _lock across BOTH VI and EN segment batches so concurrent requests never thrash LOW_MEM_TTS
        with self._lock:
            for idx, (lang, seg_text) in enumerate(segments):
                if lang == "vi" or not en_model:
                    cached_vi = local_vi_cache.get(seg_text)
                    if cached_vi is not None:
                        samples, sr = cached_vi
                    else:
                        samples, sr, err = self.synthesize_samples(
                            seg_text, sid=vi_sid, speed=vi_speed, model_key=vi_model, prenormalized=True
                        )
                        if err or not samples:
                            return None, err or "Không tạo được sóng âm tiếng Việt."
                        local_vi_cache[seg_text] = (samples, sr)
                    rendered[idx] = ("vi", list(samples), sr)

            if en_model:
                en_speed_key = round(float(en_speed), 2)
                for idx, (lang, seg_text) in enumerate(segments):
                    if lang == "en":
                        en_ck = (en_model, en_speed_key, seg_text)
                        cached_en = self._en_seg_cache.get(en_ck)
                        if cached_en is not None:
                            # Refresh LRU order
                            self._en_seg_cache.pop(en_ck, None)
                            self._en_seg_cache[en_ck] = cached_en
                            samples, sr = cached_en
                        else:
                            samples, sr, err = self.synthesize_samples(
                                seg_text, sid=0, speed=en_speed, model_key=en_model, prenormalized=True
                            )
                            if err or not samples:
                                return None, err or "Không tạo được sóng âm tiếng Anh."
                            if len(seg_text) <= 48:
                                while len(self._en_seg_cache) >= 128:
                                    self._en_seg_cache.pop(next(iter(self._en_seg_cache)), None)
                                self._en_seg_cache[en_ck] = (samples, sr)
                        rendered[idx] = ("en", list(samples), sr)

        target_sr = 22050
        vi_rms_list: List[float] = []
        for idx in range(len(segments)):
            lang, sam, sr = rendered[idx]
            rs = _resample_linear(sam, sr, target_sr)
            rendered[idx] = (lang, _taper_edges(rs), target_sr)
            if lang == "vi":
                r = _rms_of(rs)
                if r > 0.005:
                    vi_rms_list.append(r)

        target_rms = sum(vi_rms_list) / len(vi_rms_list) if vi_rms_list else 0.0
        stitched: List[float] = []
        gap_switch = [0.0] * int(target_sr * 0.14)
        gap_same = [0.0] * int(target_sr * 0.05)

        prev_lang: Optional[str] = None
        for idx in range(len(segments)):
            lang, sam, _ = rendered[idx]
            if lang == "en" and target_rms > 0.005:
                en_rms = _rms_of(sam)
                if en_rms > 0.005:
                    scale = max(0.45, min(2.2, target_rms / en_rms))
                    sam = [x * scale for x in sam]
            if prev_lang is not None:
                stitched.extend(gap_switch if lang != prev_lang else gap_same)
            stitched.extend(sam)
            prev_lang = lang

        if mood == "excited":
            stitched = _resample_linear(stitched, int(round(target_sr * 1.035)), target_sr)
            return _samples_to_wav_bytes(stitched, target_sr, peak_target=0.94), None
        return _samples_to_wav_bytes(stitched, target_sr), None


class VbeeTTSService:
    def __init__(self, data_dir: Path):
        self.data_dir = Path(data_dir)
        self.config_path = self.data_dir / "vbee_config.json"
        self.cache_dir = self.data_dir / "tts_cache"
        self._lock = threading.Lock()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.local_engine = LocalNeuralVietnameseTTS(self.data_dir / "tts_models")

    def _load_config(self) -> Dict[str, Any]:
        env_app = os.environ.get("VBEE_APP_ID", "").strip()
        env_tok = os.environ.get("VBEE_TOKEN", "").strip()
        cfg: Dict[str, Any] = {}
        if self.config_path.exists():
            try:
                cfg = json.loads(self.config_path.read_text(encoding="utf-8"))
                if not isinstance(cfg, dict):
                    cfg = {}
            except Exception:
                cfg = {}
        app_id = env_app or str(cfg.get("app_id") or "").strip()
        token = env_tok or str(cfg.get("token") or "").strip()
        voice_codes = dict(cfg.get("voice_codes") or {})
        return {
            "app_id": app_id,
            "token": token,
            "voice_codes": voice_codes,
            "source": "env" if (env_app and env_tok) else ("file" if (app_id and token) else "none"),
        }

    def _save_config(self, app_id: str, token: str, voice_codes: Dict[str, str]) -> None:
        payload = {
            "app_id": app_id,
            "token": token,
            "voice_codes": voice_codes,
            "updated_at": int(time.time()),
        }
        tmp = self.config_path.with_suffix(".tmp")
        fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
        except Exception:
            try:
                tmp.unlink(missing_ok=True)
            except Exception:
                pass
            raise
        os.replace(tmp, self.config_path)
        try:
            os.chmod(self.config_path, 0o600)
        except Exception:
            pass

    def clear_config(self) -> None:
        with self._lock:
            try:
                self.config_path.unlink(missing_ok=True)
            except Exception:
                pass

    def get_status(self) -> Dict[str, Any]:
        cfg = self._load_config()
        vbee_connected = bool(cfg["app_id"] and cfg["token"])
        local_ready = self.local_engine.is_available()
        en_accents = {
            acc: self.local_engine.is_available(meta["model_key"])
            for acc, meta in EN_ACCENTS.items()
        }
        en_available = any(en_accents.values())
        engine = "vbee" if vbee_connected else ("local_neural" if local_ready else "browser")
        profiles = []
        for pid, meta in VOICE_PROFILES.items():
            resolved = cfg["voice_codes"].get(pid) or meta["default_code"]
            profiles.append({
                "id": pid,
                "category": meta["category"],
                "name": meta["vbee_name"] if vbee_connected else meta["name"],
                "subtitle": meta["subtitle"],
                "gender": meta["gender"],
                "region": meta["region"],
                "voice_code": resolved,
            })
        return {
            "connected": vbee_connected or local_ready,
            "vbee_connected": vbee_connected,
            "local_neural_ready": local_ready,
            "en_available": en_available,
            "en_accents": en_accents,
            "default_accent": FORCE_EN_ACCENT if FORCE_EN_ACCENT in VALID_EN_ACCENTS else DEFAULT_EN_ACCENT,
            "forced_accent": FORCE_EN_ACCENT if FORCE_EN_ACCENT in VALID_EN_ACCENTS else "",
            "engine": engine,
            "source": cfg["source"] if vbee_connected else ("local_mit" if local_ready else "none"),
            "app_id_masked": (cfg["app_id"][:6] + "…" + cfg["app_id"][-4:]) if len(cfg["app_id"]) > 12 else ("***" if cfg["app_id"] else ""),
            "profiles": profiles,
        }

    def _vbee_json_req(self, method: str, path: str, token: str, body: Optional[Dict[str, Any]] = None, timeout: float = 12.0) -> Dict[str, Any]:
        url = f"{VBEE_API_BASE}{path}"
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
        }
        data = None
        if body is not None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read(512 * 1024).decode("utf-8", errors="replace")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            raw = e.read(16 * 1024).decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw)
                msg = parsed.get("error_message") or parsed.get("message") or raw[:200]
            except Exception:
                msg = raw[:200]
            raise RuntimeError(f"Vbee API HTTP {e.code}: {msg}")
        except Exception as e:
            raise RuntimeError(f"Không kết nối được Vbee API: {e}")

    def discover_and_configure(self, app_id: str, token: str, custom_codes: Optional[Dict[str, str]] = None) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        app_id = app_id.strip()
        token = token.strip()
        if not app_id or len(app_id) > 120:
            return None, "App ID Vbee không hợp lệ."
        if not token or len(token) < 20 or len(token) > 2000:
            return None, "Access Token Vbee không hợp lệ."

        try:
            voices_res = self._vbee_json_req("GET", "/public/v1/voices?language_code=vi-VN&limit=200", token, timeout=10.0)
        except RuntimeError as e:
            return None, f"Xác thực Vbee thất bại: {e}"

        raw_list = []
        if isinstance(voices_res.get("result"), dict):
            raw_list = voices_res["result"].get("voices") or voices_res["result"].get("items") or []
        elif isinstance(voices_res.get("result"), list):
            raw_list = voices_res["result"]
        elif isinstance(voices_res.get("voices"), list):
            raw_list = voices_res["voices"]

        resolved: Dict[str, str] = {}
        for pid, meta in VOICE_PROFILES.items():
            if custom_codes and isinstance(custom_codes.get(pid), str) and custom_codes[pid].strip():
                resolved[pid] = custom_codes[pid].strip()[:120]
                continue
            matched_code = None
            for v in raw_list:
                if not isinstance(v, dict):
                    continue
                code = str(v.get("code") or v.get("voice_code") or "").strip()
                name = str(v.get("name") or "").strip().lower()
                hay = f"{code.lower()} {name}"
                if code and any(kw in hay for kw in meta["match_keywords"]):
                    matched_code = code
                    if "48k" in code.lower() or "full" in code.lower():
                        break
            resolved[pid] = matched_code or meta["default_code"]

        with self._lock:
            self._save_config(app_id, token, resolved)
        return self.get_status(), None

    def _prune_cache_if_needed(self) -> None:
        try:
            files = sorted(
                [p for p in self.cache_dir.iterdir() if p.suffix in (".mp3", ".wav")],
                key=lambda p: p.stat().st_mtime,
            )
            if len(files) > MAX_CACHE_FILES:
                for old in files[: len(files) - MAX_CACHE_FILES + 50]:
                    old.unlink(missing_ok=True)
        except Exception:
            pass

    def is_busy(self) -> bool:
        return self.local_engine.is_busy()

    def synthesize(
        self,
        text: str,
        profile_id: str = "ngoc_huyen",
        speed_rate: float = 0.95,
        en_accent: str = DEFAULT_EN_ACCENT,
        mood: str = "normal",
        cache_only: bool = False,
        audio_format: str = "wav",
    ) -> Tuple[Optional[bytes], str, Optional[str]]:
        """Returns (audio_bytes, content_type, error_message)."""
        cfg = self._load_config()
        pid = profile_id if profile_id in VOICE_PROFILES else "ngoc_huyen"
        meta = VOICE_PROFILES[pid]
        speed = max(0.45, min(1.25, round(float(speed_rate), 2)))
        eff_mood = mood if mood in VALID_MOODS else "normal"
        accent = FORCE_EN_ACCENT if FORCE_EN_ACCENT in VALID_EN_ACCENTS else (en_accent if en_accent in VALID_EN_ACCENTS else DEFAULT_EN_ACCENT)

        # 1. Optional Vbee cloud API if configured.
        #    Vbee chỉ có giọng tiếng Việt: câu có thẻ [[en]] sẽ dùng giọng song ngữ cục bộ (US/UK) nếu sẵn sàng.
        bounded_text = str(text or "")[: MAX_TEXT_CHARS * 2]
        low_bounded = bounded_text.lower()
        has_en_tags = "[[en]]" in low_bounded and "[[/en]]" in low_bounded
        effective_en_model = self.local_engine.resolve_en_model(accent)
        local_en_ready = bool(effective_en_model)
        if cfg["app_id"] and cfg["token"] and not (has_en_tags and local_en_ready):
            if cache_only:
                clean_v = " ".join(strip_lang_tags(bounded_text).strip().split())[:MAX_TEXT_CHARS]
                vcode = cfg["voice_codes"].get(pid) or VOICE_PROFILES[pid]["default_code"]
                vkey = hashlib.sha256(f"vbee|{vcode}|{speed:.2f}|{clean_v}".encode("utf-8")).hexdigest()
                vfile = self.cache_dir / f"{vkey}.mp3"
                try:
                    if vfile.stat().st_size > 256:
                        return vfile.read_bytes(), "audio/mpeg", None
                except FileNotFoundError:
                    pass
                return None, "audio/mpeg", "cache_miss"
            mp3_bytes, err = self._synthesize_vbee(strip_lang_tags(bounded_text), pid, speed, cfg)
            if mp3_bytes:
                return mp3_bytes, "audio/mpeg", None
            # Fall through gracefully to local neural TTS if Vbee quota ran out
            if not self.local_engine.is_available():
                return None, "audio/mpeg", err

        # 2. Free Local Bilingual Neural AI TTS (Vietnamese + native US/UK English @ 22.05kHz WAV, cached)
        requested_model = meta.get("local_model", "multi5")
        if self.local_engine.is_available(requested_model) or self.local_engine.is_available("multi5"):
            effective_model = requested_model if self.local_engine.is_available(requested_model) else "multi5"
            segments = parse_bilingual_segments(bounded_text, en_available=local_en_ready)
            if not segments:
                return None, "audio/wav", "Văn bản đọc không được để trống."
            base_eff = speed * meta["local_speed_mult"]
            if eff_mood == "excited":
                # Praise/cheer ALWAYS uses a canonical joyful, lively tempo independent of the slow-question slider
                # so 100% of users at any slider speed hit the pre-baked praise cache instantaneously!
                eff_speed = round(max(1.12, min(1.26, 1.18 * meta["local_speed_mult"])), 2)
            elif eff_mood == "gentle":
                eff_speed = round(max(0.42, min(1.18, base_eff * 0.96)), 2)
            else:
                eff_speed = round(max(0.42, min(1.30, base_eff)), 2)
            en_speed = round(max(0.60, min(1.08, (0.95 if eff_mood == "excited" else speed) * 0.92)), 2)
            has_en = any(lang == "en" for lang, _ in segments)
            seg_sig = "|".join(f"{lg}:{txt}" for lg, txt in segments)
            resolved_en_key = effective_en_model if (has_en and effective_en_model) else "vi"
            cache_key = hashlib.sha256(
                f"local_v82|{effective_model}|{meta['local_sid']}|{eff_speed:.2f}|{eff_mood}|{resolved_en_key}|{en_speed:.2f}|{seg_sig}".encode("utf-8")
            ).hexdigest()
            want_mp3 = audio_format == "mp3"
            mp3_file = self.cache_dir / f"{cache_key}.mp3"
            wav_file = self.cache_dir / f"{cache_key}.wav"
            if want_mp3:
                try:
                    if mp3_file.stat().st_size > 256:
                        return mp3_file.read_bytes(), "audio/mpeg", None
                except FileNotFoundError:
                    pass
                # Fast transcode if WAV already exists on disk (2ms, 0% ONNX CPU!)
                try:
                    if wav_file.stat().st_size > 256:
                        mp3_bytes = _wav_bytes_to_mp3_bytes(wav_file.read_bytes())
                        if mp3_bytes:
                            try:
                                tmp_m = self.cache_dir / f".{cache_key}.{os.getpid()}.{threading.get_ident()}.mp3.tmp"
                                tmp_m.write_bytes(mp3_bytes)
                                os.replace(tmp_m, mp3_file)
                            except Exception:
                                pass
                            return mp3_bytes, "audio/mpeg", None
                        return wav_file.read_bytes(), "audio/wav", None
                except FileNotFoundError:
                    pass
            else:
                try:
                    if wav_file.stat().st_size > 256:
                        return wav_file.read_bytes(), "audio/wav", None
                except FileNotFoundError:
                    pass
            if cache_only:
                return None, "audio/mpeg" if want_mp3 else "audio/wav", "cache_miss"

            wav_bytes, err = self.local_engine.synthesize_bilingual_wav(
                segments,
                vi_model=effective_model,
                vi_sid=meta["local_sid"],
                vi_speed=eff_speed,
                en_accent=accent,
                en_speed=en_speed,
                mood=eff_mood,
            )
            if err or not wav_bytes:
                return None, "audio/wav", err or "Không tạo được âm thanh AI."
            if want_mp3:
                mp3_bytes = _wav_bytes_to_mp3_bytes(wav_bytes)
                if mp3_bytes:
                    try:
                        tmp_m = self.cache_dir / f".{cache_key}.{os.getpid()}.{threading.get_ident()}.mp3.tmp"
                        tmp_m.write_bytes(mp3_bytes)
                        os.replace(tmp_m, mp3_file)
                        self._prune_cache_if_needed()
                    except Exception:
                        pass
                    return mp3_bytes, "audio/mpeg", None
            try:
                tmp = self.cache_dir / f".{cache_key}.{os.getpid()}.{threading.get_ident()}.tmp"
                tmp.write_bytes(wav_bytes)
                os.replace(tmp, wav_file)
                self._prune_cache_if_needed()
            except Exception:
                pass
            return wav_bytes, "audio/wav", None

        return None, "audio/wav", "Chưa có bộ tổng hợp giọng nói AI."

    def _synthesize_vbee(self, text: str, pid: str, speed: float, cfg: Dict[str, Any]) -> Tuple[Optional[bytes], Optional[str]]:
        clean = " ".join(text.strip().split())[:MAX_TEXT_CHARS]
        if not clean:
            return None, "Văn bản đọc không được để trống."

        voice_code = cfg["voice_codes"].get(pid) or VOICE_PROFILES[pid]["default_code"]
        cache_key = hashlib.sha256(f"vbee|{voice_code}|{speed:.2f}|{clean}".encode("utf-8")).hexdigest()
        cache_file = self.cache_dir / f"{cache_key}.mp3"
        if cache_file.exists() and cache_file.stat().st_size > 256:
            return cache_file.read_bytes(), None

        payload = {
            "app_id": cfg["app_id"],
            "input_text": clean,
            "voice_code": voice_code,
            "audio_type": "mp3",
            "bitrate": 128,
            "speed_rate": speed,
            "response_type": "indirect",
            "callback_url": "https://vbee.vn/callback",
        }
        try:
            res = self._vbee_json_req("POST", "/v1/tts", cfg["token"], body=payload, timeout=10.0)
        except RuntimeError as e:
            return None, str(e)

        result = res.get("result") if isinstance(res.get("result"), dict) else {}
        audio_link = result.get("audio_link")
        req_id = result.get("request_id")

        deadline = time.monotonic() + 7.5
        while not audio_link and req_id and time.monotonic() < deadline:
            time.sleep(0.35)
            try:
                poll = self._vbee_json_req("GET", f"/v1/tts/{urllib.parse.quote(str(req_id))}", cfg["token"], timeout=6.0)
            except RuntimeError as e:
                return None, str(e)
            p_res = poll.get("result") if isinstance(poll.get("result"), dict) else {}
            status = str(p_res.get("status") or "").upper()
            audio_link = p_res.get("audio_link")
            if status in ("FAILURE", "FAILED", "ERROR"):
                return None, "Vbee không thể tạo âm thanh cho câu này."
            if audio_link:
                break

        if not audio_link or not isinstance(audio_link, str) or not _is_safe_audio_url(audio_link):
            return None, "Hết thời gian chờ file âm thanh từ Vbee."

        try:
            req = urllib.request.Request(audio_link, headers={"User-Agent": "Vuihoccungcon/10.0"})
            with urllib.request.urlopen(req, timeout=10.0) as resp:
                mp3_bytes = resp.read(MAX_AUDIO_BYTES + 1)
                if len(mp3_bytes) > MAX_AUDIO_BYTES or len(mp3_bytes) < 256:
                    return None, "File âm thanh trả về không hợp lệ."
        except Exception as e:
            return None, f"Không tải được audio từ Vbee CDN: {e}"

        try:
            tmp = cache_file.with_suffix(".tmp")
            tmp.write_bytes(mp3_bytes)
            os.replace(tmp, cache_file)
            self._prune_cache_if_needed()
        except Exception:
            pass

        return mp3_bytes, None
