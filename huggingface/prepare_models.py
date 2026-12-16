#!/usr/bin/env python3
"""
Build-time model downloader & ONNX metadata preparer for Hugging Face Spaces Docker build.
Downloads:
  1. CakeByVPBank MIT 5-speaker Vietnamese neural TTS (Cô Trang, Cô Sao Mai, Chú Bình Minh, Cô Hạt Sen, Cô Hoa Mai)
  2. Rhasspy Piper vais1000 Vietnamese storytelling female neural TTS (Cô Mây Hồng)
  3. espeak-ng-data (phoneme backend for sherpa-onnx 1.12.40)
"""

from __future__ import annotations

import json
import os
import pathlib
import tarfile
import urllib.request

_DEFAULT_MODELS_DIR = (
    pathlib.Path("/app/data/tts_models")
    if pathlib.Path("/app").exists()
    else pathlib.Path(__file__).resolve().parent.parent / "data" / "tts_models"
)
MODELS_DIR = pathlib.Path(os.environ.get("TTS_MODELS_DIR") or _DEFAULT_MODELS_DIR)
MODELS_DIR.mkdir(parents=True, exist_ok=True)

URLS = {
    "multi5_onnx": "https://huggingface.co/CakeByVPBank/piper-pgl-v4-vi_VN-version39_epoch39/resolve/main/vi_VN-csa-voice-piper-v3-medium.onnx",
    "multi5_json": "https://huggingface.co/CakeByVPBank/piper-pgl-v4-vi_VN-version39_epoch39/resolve/main/vi_VN-csa-voice-piper-v3-medium.onnx.json",
    "vais_onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx",
    "vais_json": "https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx.json",
    "en_us_onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium/en_US-amy-medium.onnx",
    "en_us_json": "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/amy/medium/en_US-amy-medium.onnx.json",
    "en_gb_onnx": "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/jenny_dioco/medium/en_GB-jenny_dioco-medium.onnx",
    "en_gb_json": "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/jenny_dioco/medium/en_GB-jenny_dioco-medium.onnx.json",
    "espeak": "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/espeak-ng-data.tar.bz2",
}


def download(url: str, dest: pathlib.Path) -> None:
    print(f"Downloading {dest.name} ...", flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "VuonToanBeNgoan-Builder/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, dest.open("wb") as out:
        while True:
            chunk = resp.read(256 * 1024)
            if not chunk:
                break
            out.write(chunk)
    print(f"  -> {dest.stat().st_size // 1024} KB", flush=True)


def encode_varint(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        out.append((b | 0x80) if n else b)
        if not n:
            break
    return bytes(out)


def encode_meta_prop(key: str, val: str) -> bytes:
    kb = key.encode("utf-8")
    vb = str(val).encode("utf-8")
    inner = (
        encode_varint((1 << 3) | 2) + encode_varint(len(kb)) + kb
        + encode_varint((2 << 3) | 2) + encode_varint(len(vb)) + vb
    )
    return encode_varint((14 << 3) | 2) + encode_varint(len(inner)) + inner


def patch_onnx(
    src: pathlib.Path,
    dst: pathlib.Path,
    meta: dict,
    lang_name: str = "Vietnamese",
    default_voice: str = "vi",
) -> None:
    voice_tag = (meta.get("espeak") or {}).get("voice") or default_voice
    props = {
        "model_type": "vits",
        "comment": "piper",
        "language": lang_name,
        "voice": voice_tag,
        "has_espeak": "1",
        "n_speakers": str(meta.get("num_speakers", 1)),
        "sample_rate": str(meta["audio"]["sample_rate"]),
        "noise_scale": "0.667",
        "noise_scale_w": "0.8",
        "length_scale": "1.0",
    }
    suffix = b"".join(encode_meta_prop(k, v) for k, v in props.items())
    dst.write_bytes(src.read_bytes() + suffix)
    src.unlink(missing_ok=True)


def write_tokens(meta: dict, dest: pathlib.Path) -> None:
    with dest.open("w", encoding="utf-8") as f:
        for sym, ids in meta["phoneme_id_map"].items():
            if len(sym) != 1 or sym in ("\n", "\r"):
                continue
            f.write(f"{sym} {ids[0]}\n")


def main() -> None:
    # 1. espeak-ng-data (includes vi + en-US + en-GB dictionaries)
    if not (MODELS_DIR / "espeak-ng-data").exists():
        espeak_tar = MODELS_DIR / "espeak-ng-data.tar.bz2"
        download(URLS["espeak"], espeak_tar)
        with tarfile.open(espeak_tar, "r:bz2") as tf:
            tf.extractall(MODELS_DIR)
        espeak_tar.unlink(missing_ok=True)

    # 2. Multi-speaker 5 Vietnamese voices (MIT)
    if not (MODELS_DIR / "vi_vn_5speakers_sherpa.onnx").exists():
        m5_raw = MODELS_DIR / "multi5_raw.onnx"
        m5_json = MODELS_DIR / "vi_vn_5speakers.onnx.json"
        download(URLS["multi5_onnx"], m5_raw)
        download(URLS["multi5_json"], m5_json)
        m5_meta = json.loads(m5_json.read_text(encoding="utf-8"))
        write_tokens(m5_meta, MODELS_DIR / "tokens.txt")
        patch_onnx(m5_raw, MODELS_DIR / "vi_vn_5speakers_sherpa.onnx", m5_meta, "Vietnamese", "vi")

    # 3. Storytelling Vietnamese female voice (vais1000)
    if not (MODELS_DIR / "vi_vn_vais1000_sherpa.onnx").exists():
        v_raw = MODELS_DIR / "vais_raw.onnx"
        v_json = MODELS_DIR / "vi_vn_vais1000.onnx.json"
        download(URLS["vais_onnx"], v_raw)
        download(URLS["vais_json"], v_json)
        v_meta = json.loads(v_json.read_text(encoding="utf-8"))
        write_tokens(v_meta, MODELS_DIR / "tokens_vais1000.txt")
        patch_onnx(v_raw, MODELS_DIR / "vi_vn_vais1000_sherpa.onnx", v_meta, "Vietnamese", "vi")

    # 4. Native American English neural voice (en_US-amy-medium)
    if not (MODELS_DIR / "en_us_amy_sherpa.onnx").exists():
        us_raw = MODELS_DIR / "en_us_amy_raw.onnx"
        us_json = MODELS_DIR / "en_US_amy.onnx.json"
        download(URLS["en_us_onnx"], us_raw)
        download(URLS["en_us_json"], us_json)
        us_meta = json.loads(us_json.read_text(encoding="utf-8"))
        write_tokens(us_meta, MODELS_DIR / "tokens_en_us.txt")
        patch_onnx(us_raw, MODELS_DIR / "en_us_amy_sherpa.onnx", us_meta, "English", "en-us")

    # 5. Native British English neural voice (en_GB-jenny_dioco-medium)
    if not (MODELS_DIR / "en_gb_jenny_sherpa.onnx").exists():
        gb_raw = MODELS_DIR / "en_gb_jenny_raw.onnx"
        gb_json = MODELS_DIR / "en_GB_jenny.onnx.json"
        download(URLS["en_gb_onnx"], gb_raw)
        download(URLS["en_gb_json"], gb_json)
        gb_meta = json.loads(gb_json.read_text(encoding="utf-8"))
        write_tokens(gb_meta, MODELS_DIR / "tokens_en_gb.txt")
        patch_onnx(gb_raw, MODELS_DIR / "en_gb_jenny_sherpa.onnx", gb_meta, "English", "en-gb-x-rp")

    # 6. Build-time verification of sherpa-onnx loading all 4 models
    import sherpa_onnx
    for label, model_name, tok_name, sample_text in (
        ("multi5", "vi_vn_5speakers_sherpa.onnx", "tokens.txt", "Xin chào bé yêu!"),
        ("vais1000", "vi_vn_vais1000_sherpa.onnx", "tokens_vais1000.txt", "Xin chào bé yêu!"),
        ("en_us_amy", "en_us_amy_sherpa.onnx", "tokens_en_us.txt", "Hello! Apple."),
        ("en_gb_jenny", "en_gb_jenny_sherpa.onnx", "tokens_en_gb.txt", "Hello! Tomato."),
    ):
        cfg = sherpa_onnx.OfflineTtsConfig(
            model=sherpa_onnx.OfflineTtsModelConfig(
                vits=sherpa_onnx.OfflineTtsVitsModelConfig(
                    model=str(MODELS_DIR / model_name),
                    tokens=str(MODELS_DIR / tok_name),
                    data_dir=str(MODELS_DIR / "espeak-ng-data"),
                ),
                num_threads=2,
            )
        )
        tts = sherpa_onnx.OfflineTts(cfg)
        sample = tts.generate(sample_text, sid=0, speed=1.0)
        assert len(sample.samples) > 1000, f"Empty synthesis for {label}"
        print(f"Verified {label}: num_speakers={tts.num_speakers}, sr={tts.sample_rate}", flush=True)


if __name__ == "__main__":
    main()
