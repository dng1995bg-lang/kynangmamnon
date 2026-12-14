"""
v7.3 — Kiểm tra phát âm song ngữ Việt–Anh:
- Đoạn [[en]]...[[/en]] được tách đúng, chuẩn hoá đúng (APPLE -> apple, ONE (1) -> one, 'A for' -> 'A, for')
- Không tự đổi từ tiếng Việt không dấu sang tiếng Anh
- Dấu câu sau từ tiếng Anh thuộc về đoạn tiếng Anh
- Frontend cleanForSpeech không làm mất từ tiếng Anh (lỗi chỗ giữ chỗ có chữ số -> 'không')
- Trò Babilala English & bong bóng Monkey dùng thẻ [[en]] cho từ tiếng Anh
"""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

import vbee_tts as v

ROOT = Path(__file__).resolve().parent.parent


class BilingualSegmentTests(unittest.TestCase):
    def test_tagged_english_segments(self):
        segs = v.parse_bilingual_segments("Màu đỏ tiếng Anh là [[en]]RED[[/en]]. Bé chọn [[en]]red[[/en]] nhé!")
        self.assertEqual(
            segs,
            [("vi", "Màu đỏ tiếng Anh là"), ("en", "red."), ("vi", "Bé chọn"), ("en", "red"), ("vi", "nhé!")],
        )

    def test_number_and_letter_normalization(self):
        self.assertEqual(v.parse_bilingual_segments("[[en]]ONE (1)[[/en]]"), [("en", "one")])
        segs = v.parse_bilingual_segments("Chữ [[en]]A for Apple[[/en]] quả táo")
        self.assertIn(("en", "A, for Apple"), segs)

    def test_vietnamese_without_accents_never_switches(self):
        for txt in ["ban tay", "con ca", "ba me", "cam on"]:
            segs = v.parse_bilingual_segments(txt)
            self.assertTrue(all(lang == "vi" for lang, _ in segs), (txt, segs))

    def test_no_english_model_falls_back_to_vietnamese(self):
        segs = v.parse_bilingual_segments("Táo là [[en]]apple[[/en]]", en_available=False)
        self.assertTrue(all(lang == "vi" for lang, _ in segs))
        self.assertNotIn("[[", " ".join(t for _, t in segs))

    def test_british_accent_is_forced(self):
        self.assertEqual(v.DEFAULT_EN_ACCENT, "gb")
        self.assertEqual(v.FORCE_EN_ACCENT, "gb")
        # 'A for Apple' -> chữ cái được nhấn (đọc tên chữ cái), 'Mum' giữ nguyên
        self.assertIn(("en", "A, for Apple"), v.parse_bilingual_segments("[[en]]A for Apple[[/en]]"))

    def test_strip_lang_tags(self):
        self.assertEqual(v.strip_lang_tags("[[en]]Very good![[/en]] [[en]]red[[/en]] là màu đỏ"), "Very good! red là màu đỏ")

    def test_malformed_huge_unclosed_tags_no_stall(self):
        import time as _t
        t0 = _t.perf_counter()
        evil = "[[en]]" * 4000 + " xin chào"
        segs = v.parse_bilingual_segments(evil)
        dt = _t.perf_counter() - t0
        self.assertLess(dt, 0.25)
        self.assertFalse(any("[[" in txt for _, txt in segs))

    def test_cache_resolves_effective_en_model(self):
        svc = v.VbeeTTSService(ROOT / "data")
        if svc.local_engine.is_available("en_us_amy"):
            self.assertEqual(svc.local_engine.resolve_en_model("us"), "en_us_amy")
        if svc.local_engine.is_available("en_gb_jenny"):
            self.assertEqual(svc.local_engine.resolve_en_model("gb"), "en_gb_jenny")


JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
JS_RUNNER = shutil.which("node") or (str(JSC) if JSC.exists() else None)


@unittest.skipUnless(JS_RUNNER, "node/jsc chưa cài")
class FrontendSpeechTests(unittest.TestCase):
    def _node(self, script: str) -> str:
        if "jsc" in str(JS_RUNNER):
            wrapped = (
                "globalThis.console = { log: print, error: print };\n"
                "(async () => {\n"
                + script.replace("import { cleanForSpeech, enSay } from './coach-lines.js';", "const { cleanForSpeech, enSay } = await import('./static/js/coach-lines.js');")
                + "\n})().catch((e) => { print('ERR:' + e); throw e; });"
            )
            cmd = [JS_RUNNER, "-m", "-e", wrapped]
            cwd = str(ROOT)
        else:
            cmd = [JS_RUNNER, "--input-type=module", "-e", script]
            cwd = str(ROOT / "static" / "js")
        out = subprocess.run(
            cmd,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        return out.stdout.strip()

    def test_clean_for_speech_keeps_english(self):
        res = self._node(
            "import { cleanForSpeech, enSay } from './coach-lines.js';"
            "console.log(JSON.stringify(cleanForSpeech(`Số 1 tiếng Anh là ${enSay('ONE (1)')}, ${enSay('red')} và ${enSay('blue')}`)));"
        )
        text = json.loads(res)
        self.assertIn("[[en]]ONE (1)[[/en]]", text)
        self.assertIn("[[en]]red[[/en]]", text)
        self.assertIn("[[en]]blue[[/en]]", text)
        self.assertNotIn("không", text)

    def test_babilala_and_bubble_use_english_tags(self):
        wp = (ROOT / "static/js/games/world_pack.js").read_text(encoding="utf-8")
        self.assertIn("tiếng Anh là ${enSay(word)}", wp)
        self.assertNotIn("Babilala English", wp)
        ta = (ROOT / "static/js/games/touch_arcade.js").read_text(encoding="utf-8")
        self.assertIn("enSay('apple')", ta)
        self.assertNotIn("tiếng Anh là Apple", ta)

    def test_no_visible_babilala_trademark_in_catalog(self):
        cat = json.loads((ROOT / "static/data/games_catalog.json").read_text(encoding="utf-8"))
        found = []
        def walk(obj, path=""):
            if isinstance(obj, str):
                if "babilala" in obj.lower() or "balilala" in obj.lower():
                    found.append((path, obj))
            elif isinstance(obj, list):
                for i, item in enumerate(obj):
                    walk(item, f"{path}[{i}]")
            elif isinstance(obj, dict):
                for k, v in obj.items():
                    if k in ("id", "topicId", "template"):
                        continue
                    walk(v, f"{path}.{k}")
        walk(cat)
        self.assertEqual(found, [], f"Visible Babilala strings remain: {found}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
