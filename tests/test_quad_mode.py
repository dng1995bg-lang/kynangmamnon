"""v7.3 — Bé 4–5 tuổi: mọi trò camera đổi sang 4 đáp án hợp lệ (1 đáp án đúng, không trùng nhãn)."""

import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
JS_RUNNER = shutil.which("node") or (str(JSC) if JSC.exists() else None)


@unittest.skipUnless(JS_RUNNER, "node/jsc chưa cài")
class QuadModeTests(unittest.TestCase):
    def test_all_camera_games_have_four_valid_options(self):
        cmd = [JS_RUNNER, "-m", str(ROOT / "tests" / "quad_mode_check.mjs")] if "jsc" in str(JS_RUNNER) else [JS_RUNNER, str(ROOT / "tests" / "quad_mode_check.mjs")]
        out = subprocess.run(
            cmd,
            cwd=str(ROOT / "tests"),
            capture_output=True,
            text=True,
            timeout=120,
        )
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
        self.assertIn("problems: 0", out.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
