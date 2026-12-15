"""Tests: customer messages -> admin inbox, promo/voucher codes, static no-store caching, 6 AI voices."""

import io
import os
import struct
import sys
import tempfile
import threading
import unittest
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from db import Database  # noqa: E402
from server import AppHTTPServer, RequestHandler  # noqa: E402
from test_backend import HttpClient  # noqa: E402

ADMIN = {"email": "admin@vuihoccungcon.ap.vn", "password": "CoTrang@2026"}


class SupportFeaturesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["QUIET_LOGS"] = "1"
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db = Database(db_path=Path(cls.tmpdir.name) / "support.db", seed_demo=True)
        cls.server = AppHTTPServer(("127.0.0.1", 0), RequestHandler, db=cls.db)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmpdir.cleanup()

    def _admin(self):
        c = HttpClient(self.port)
        st, _ = c.req("POST", "/api/auth/login", ADMIN)
        self.assertEqual(st, 200)
        return c

    def _parent(self, email):
        c = HttpClient(self.port)
        st, data = c.req(
            "POST",
            "/api/auth/register",
            {"full_name": "Mẹ Test", "email": email, "password": "Matkhau123", "child_name": "Bé Na", "child_age": 4},
        )
        self.assertIn(st, (200, 201), data)
        return c

    def test_01_static_js_never_cached(self):
        c = HttpClient(self.port)
        import http.client

        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.request("GET", "/js/audio.js")
        res = conn.getresponse()
        res.read()
        self.assertEqual(res.status, 200)
        self.assertIn("no-store", res.getheader("Cache-Control") or "")
        conn.close()
        del c

    def test_02_guest_message_reaches_admin_inbox_and_reply(self):
        guest = HttpClient(self.port)
        st, err = guest.req("POST", "/api/messages", {"name": "Chị Hoa", "contact": "", "message": "Cho em hỏi giá gói năm?"})
        self.assertEqual(st, 400)  # guest must leave contact
        st, data = guest.req(
            "POST", "/api/messages", {"name": "Chị Hoa", "contact": "0912345678", "topic": "payment", "message": "Cho em hỏi giá gói năm?"}
        )
        self.assertEqual(st, 201, data)
        st, _ = guest.req("GET", "/api/admin/messages")
        self.assertEqual(st, 401)

        admin = self._admin()
        st, inbox = admin.req("GET", "/api/admin/messages")
        self.assertEqual(st, 200)
        self.assertGreaterEqual(inbox["unread"], 1)
        msg = next(m for m in inbox["messages"] if m["sender_contact"] == "0912345678")
        self.assertEqual(msg["status"], "new")
        self.assertNotIn("client_ip", msg)
        st, cnt = admin.req("GET", "/api/admin/inbox-count")
        self.assertGreaterEqual(cnt["unread_messages"], 1)

        st, after = admin.req("POST", f"/api/admin/messages/{msg['id']}", {"action": "reply", "reply": "Gói năm 399k ạ!"})
        self.assertEqual(st, 200)
        m2 = next(m for m in after["messages"] if m["id"] == msg["id"])
        self.assertEqual(m2["status"], "replied")
        self.assertEqual(m2["admin_reply"], "Gói năm 399k ạ!")
        st, _ = admin.req("DELETE", f"/api/admin/messages/{msg['id']}")
        self.assertEqual(st, 200)

    def test_03_parent_sees_own_replies(self):
        p = self._parent("msg_parent@test.local")
        st, _ = p.req("POST", "/api/messages", {"message": "Bé không nghe được giọng đọc"})
        self.assertEqual(st, 201)
        st, mine = p.req("GET", "/api/messages/mine")
        self.assertEqual(st, 200)
        self.assertEqual(len(mine["messages"]), 1)

    def test_04_free_access_voucher_grants_days_once(self):
        admin = self._admin()
        st, res = admin.req("POST", "/api/admin/promos", {"code_type": "free_access", "free_days": 30, "max_uses": 2, "code": "TANG30"})
        self.assertEqual(st, 201, res)
        self.assertEqual(res["promo"]["description"], "Miễn phí 1 tháng")
        st, dup = admin.req("POST", "/api/admin/promos", {"code_type": "free_access", "free_days": 7, "code": "TANG30"})
        self.assertEqual(st, 400)

        p = self._parent("voucher1@test.local")
        st, v = p.req("POST", "/api/promos/validate", {"code": "tang30"})
        self.assertEqual(st, 200, v)
        st, r = p.req("POST", "/api/promos/redeem", {"code": "TANG30"})
        self.assertEqual(st, 200, r)
        self.assertFalse(r["result"]["lifetime"])
        st, again = p.req("POST", "/api/promos/redeem", {"code": "TANG30"})
        self.assertEqual(st, 400)
        st, me = p.req("GET", "/api/auth/me")
        self.assertFalse(me["user"].get("is_trial"))

        # Max uses = 2: second user ok, third user rejected
        st, _ = self._parent("voucher2@test.local").req("POST", "/api/promos/redeem", {"code": "TANG30"})
        self.assertEqual(st, 200)
        st, ex = self._parent("voucher3@test.local").req("POST", "/api/promos/redeem", {"code": "TANG30"})
        self.assertEqual(st, 400)
        self.assertIn("hết lượt", ex["error"])

    def test_05_lifetime_voucher_and_toggle(self):
        admin = self._admin()
        st, res = admin.req("POST", "/api/admin/promos", {"code_type": "free_access", "lifetime": True})
        self.assertEqual(st, 201)
        code = res["promo"]["code"]
        self.assertTrue(code.startswith("FREE"))
        pid = res["promo"]["id"]
        st, _ = admin.req("POST", f"/api/admin/promos/{pid}/toggle", {"active": False})
        self.assertEqual(st, 200)
        p = self._parent("voucher_life@test.local")
        st, off = p.req("POST", "/api/promos/redeem", {"code": code})
        self.assertEqual(st, 400)
        admin.req("POST", f"/api/admin/promos/{pid}/toggle", {"active": True})
        st, ok = p.req("POST", "/api/promos/redeem", {"code": code})
        self.assertEqual(st, 200, ok)
        self.assertTrue(ok["result"]["lifetime"])

    def test_06_discount_code_changes_vietqr_amount(self):
        admin = self._admin()
        st, res = admin.req("POST", "/api/admin/promos", {"code_type": "percent", "discount_percent": 50, "code": "GIAM50"})
        self.assertEqual(st, 201, res)
        p = self._parent("discount@test.local")
        st, v = p.req("POST", "/api/promos/validate", {"code": "GIAM50"})
        self.assertEqual(st, 200)
        full = v["promo"]["prices"]["yearly"]["original"]
        st, o = p.req("POST", "/api/payments/orders", {"plan": "yearly", "promo_code": "GIAM50"})
        self.assertEqual(st, 201, o)
        self.assertEqual(o["order"]["amount"], v["promo"]["prices"]["yearly"]["final"])
        self.assertLess(o["order"]["amount"], full)
        self.assertIn(str(o["order"]["amount"]), o["order"]["vietqr_url"])
        st, wrong = p.req("POST", "/api/promos/redeem", {"code": "GIAM50"})
        self.assertEqual(st, 400)  # discount codes are not free-access
        st, bad = p.req("POST", "/api/payments/orders", {"plan": "yearly", "promo_code": "KHONGCO"})
        self.assertEqual(st, 400)
        st, inv = admin.req("POST", "/api/admin/promos", {"code_type": "percent", "discount_percent": 100})
        self.assertEqual(st, 400)

    def test_07_non_admin_cannot_manage(self):
        p = self._parent("hacker@test.local")
        st, _ = p.req("POST", "/api/admin/promos", {"code_type": "free_access", "lifetime": True})
        self.assertEqual(st, 403)
        st, _ = p.req("GET", "/api/admin/promos")
        self.assertEqual(st, 403)

    def test_08_security_preview_allowlist_exact_discount_and_revoked_block(self):
        guest = HttpClient(self.port)
        # Arbitrary anonymous text MUST be rejected even with preview=True
        st, _ = guest.req("POST", "/api/tts", {"text": "Arbitrary spam text", "profile": "ngoc_huyen", "preview": True})
        self.assertEqual(st, 401)
        # Fixed voice-studio sample line allowed for guest preview
        st_ok, _ = guest.req(
            "POST",
            "/api/tts",
            {
                "text": "Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá thế giới Vui Học Cùng Con thật vui nhé!",
                "profile": "ngoc_huyen",
                "preview": True,
            },
        )
        self.assertEqual(st_ok, 200)

        # 50% off 99,000đ == exact 49,500đ, and abandoned QR does NOT burn max_uses=1 until paid
        admin = self._admin()
        st, res = admin.req("POST", "/api/admin/promos", {"code_type": "percent", "discount_percent": 50, "max_uses": 1, "code": "HALF99"})
        self.assertEqual(st, 201, res)
        p1 = self._parent("half1@test.local")
        st, o1 = p1.req("POST", "/api/payments/orders", {"plan": "monthly", "promo_code": "HALF99"})
        self.assertEqual(st, 201, o1)
        self.assertEqual(o1["order"]["amount"], 49500)
        # p2 can still create a QR while p1's order is unpaid; once p1 is approved, used_count hits 1 and p2 is blocked
        p2 = self._parent("half2@test.local")
        st, o2 = p2.req("POST", "/api/payments/orders", {"plan": "monthly", "promo_code": "HALF99"})
        self.assertEqual(st, 201, o2)
        st, _ = admin.req("POST", f"/api/admin/payments/{o1['order']['id']}/resolve", {"action": "approve"})
        self.assertEqual(st, 200)
        st, blocked = p2.req("POST", "/api/payments/orders", {"plan": "yearly", "promo_code": "HALF99"})
        self.assertEqual(st, 400)

        # Revoked user cannot self-unlock via free voucher
        st, vfree = admin.req("POST", "/api/admin/promos", {"code_type": "free_access", "free_days": 7, "code": "NOUNLOCK7"})
        self.assertEqual(st, 201, vfree)
        rev = self._parent("revoked_v@test.local")
        st, me_rev = rev.req("GET", "/api/auth/me")
        uid_rev = me_rev["user"]["id"]
        st, _ = admin.req("POST", f"/api/admin/users/{uid_rev}/access", {"action": "suspend"})
        self.assertEqual(st, 200)
        # Try redeeming via support_store directly with user_id
        import support_store
        out_r, err_r = support_store.redeem_free_access(self.db, "NOUNLOCK7", uid_rev)
        self.assertIsNone(out_r)
        self.assertIsNotNone(err_r)

    def test_09_tts_cache_only_returns_204_on_miss_and_200_on_hit(self):
        import secrets
        admin = self._admin()
        unique_text = f"Kiểm tra cache only ngẫu nhiên {secrets.token_hex(4)}."
        # Uncached phrase with cache_only=True MUST return 204 immediately (zero synthesis CPU)
        st_miss, _ = admin.req(
            "POST",
            "/api/tts",
            {"text": unique_text, "profile": "ngoc_huyen", "speed": 0.95, "mood": "normal", "cache_only": True},
        )
        self.assertEqual(st_miss, 204)
        # Real foreground call synthesizes and caches it -> 200
        st_gen, raw_wav = admin.req(
            "POST",
            "/api/tts",
            {"text": unique_text, "profile": "ngoc_huyen", "speed": 0.95, "mood": "normal", "cache_only": False},
        )
        self.assertEqual(st_gen, 200)
        # Subsequent cache_only=True MUST return 200 from disk cache immediately
        st_hit, _ = admin.req(
            "POST",
            "/api/tts",
            {"text": unique_text, "profile": "ngoc_huyen", "speed": 0.95, "mood": "normal", "cache_only": True},
        )
        self.assertEqual(st_hit, 200)
        # Background cache_only bursts use tts_bg_limiter and do NOT burn foreground tts_limiter
        for _ in range(5):
            st_bg, _ = admin.req(
                "POST",
                "/api/tts",
                {"text": unique_text, "profile": "ngoc_huyen", "speed": 0.95, "cache_only": True},
            )
            self.assertEqual(st_bg, 200)

    def test_10_gzip_mp3_pwa_installers_and_230_games(self):
        import gzip
        import http.client
        import json
        import plistlib
        import zipfile

        # 1. Gzip compression on large static JS shrinks payload > 3x while preserving no-store
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.request("GET", "/js/app.js", headers={"Accept-Encoding": "gzip"})
        res = conn.getresponse()
        gz_body = res.read()
        self.assertEqual(res.status, 200)
        self.assertEqual(res.getheader("Content-Encoding"), "gzip")
        self.assertIn("no-store", res.getheader("Cache-Control") or "")
        raw_body = gzip.decompress(gz_body)
        self.assertLess(len(gz_body), len(raw_body) * 0.40)

        # Explicitly rejecting gzip (q=0) must NOT receive gzipped bytes
        conn.request("GET", "/js/app.js", headers={"Accept-Encoding": "gzip;q=0, identity"})
        res_nogz = conn.getresponse()
        nogz_body = res_nogz.read()
        self.assertEqual(res_nogz.status, 200)
        self.assertIsNone(res_nogz.getheader("Content-Encoding"))
        self.assertEqual(len(nogz_body), len(raw_body))

        # 2. PWA manifest & Service Worker
        conn.request("GET", "/manifest.webmanifest")
        r_m = conn.getresponse()
        man = json.loads(r_m.read().decode("utf-8"))
        self.assertEqual(r_m.status, 200)
        self.assertEqual(man["display"], "standalone")
        self.assertGreaterEqual(len(man["icons"]), 2)

        conn.request("GET", "/sw.js")
        r_sw = conn.getresponse()
        sw_body = r_sw.read().decode("utf-8")
        self.assertEqual(r_sw.status, 200)
        self.assertIn("no-store", r_sw.getheader("Cache-Control") or "")
        self.assertIn("vuihoccungcon-static-", sw_body)

        # 3. Genuine downloadable installers for Mac, Windows, iPhone/iPad
        for path in ("/downloads/Vuihoccungcon-Mac.zip", "/downloads/Vuihoccungcon-Windows.zip"):
            conn.request("GET", path)
            rz = conn.getresponse()
            zbytes = rz.read()
            self.assertEqual(rz.status, 200, path)
            with zipfile.ZipFile(io.BytesIO(zbytes), "r") as zf:
                self.assertGreater(len(zf.namelist()), 0)

        conn.request("GET", "/downloads/Vuihoccungcon-iPhone-iPad.mobileconfig")
        ri = conn.getresponse()
        ibytes = ri.read()
        self.assertEqual(ri.status, 200)
        plist = plistlib.loads(ibytes)
        self.assertEqual(plist["PayloadContent"][0]["PayloadType"], "com.apple.webClip.managed")
        self.assertTrue(plist["PayloadContent"][0]["FullScreen"])
        self.assertEqual(plist["PayloadContent"][0]["Label"], "Vuihoccungcon")
        self.assertIn("vuihoccungcon.ap.vn", plist["PayloadContent"][0]["URL"])
        conn.close()

        # 4. MP3 TTS response is compact (< 45 KB for a short sentence) when lameenc is available
        admin = self._admin()
        conn2 = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        payload = json.dumps({"text": "Hoan hô! Đúng rồi bé ơi!", "profile": "ngoc_huyen", "speed": 0.95, "mood": "excited"}).encode()
        conn2.request(
            "POST",
            "/api/tts",
            body=payload,
            headers={"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", "Cookie": admin.cookie},
        )
        rt = conn2.getresponse()
        tbody = rt.read()
        self.assertEqual(rt.status, 200)
        self.assertIn(rt.getheader("Content-Type"), ("audio/mpeg", "audio/wav"))
        if rt.getheader("Content-Type") == "audio/mpeg":
            self.assertLess(len(tbody), 45_000)
        conn2.close()

        # 5. Catalog now has >= 230 games covering all 5 new interactive fun kinds
        cat = json.loads((Path(__file__).resolve().parent.parent / "static/data/games_catalog.json").read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(cat["games"]), 230)
        kinds = {g.get("kind") for g in cat["games"] if g.get("kind")}
        for k in ("feed_pet", "catch_basket", "dress_build", "garden_grow", "rhythm_drums"):
            self.assertIn(k, kinds)

    def test_11_vuihoccungcon_brand_parity_and_db_migration(self):
        import json
        import tempfile
        import prewarm_tts
        from db import Database, ORDER_CODE_RE

        root = Path(__file__).resolve().parent.parent
        srv_src = (root / "server.py").read_text(encoding="utf-8")
        aud_src = (root / "static/js/audio.js").read_text(encoding="utf-8")
        # 3-way sample parity: prewarm_tts == server.py _PREVIEW_SAMPLES == audio.js sampleLine
        for pid, line in prewarm_tts.SAMPLE_BY_VOICE.items():
            self.assertIn(line, srv_src, f"Missing preview sample in server.py for {pid}")
            self.assertIn(line, aud_src, f"Missing preview sample in audio.js for {pid}")
        # Payment regex supports both new VHC and legacy CTK orders
        self.assertIsNotNone(ORDER_CODE_RE.search("Thanh toan VHC234567"))
        self.assertIsNotNone(ORDER_CODE_RE.search("Thanh toan CTK234567"))
        # Legacy DB migration upgrades stored 'Cô Trang Kids' brand while preserving custom prices
        with tempfile.TemporaryDirectory() as td:
            db_path = Path(td) / "legacy.db"
            d1 = Database(db_path)
            d1.save_site_config({
                "plans": {"monthly": {"amount": 123000}},
                "brand": {"site_title": "Cô Trang Kids", "hero_title": "Học cùng Cô Trang Kids"},
                "certificate": {"cert_org": "LỚP HỌC MẦM NON CÔ TRANG KIDS"},
            })
            # Reset migration flag to simulate upgrading an existing Render DB
            c = d1.connect(immediate=True)
            with c:
                c.execute("DELETE FROM site_settings WHERE key = 'brand_migration_v10'")
            c.close()
            d2 = Database(db_path)
            cfg = d2.get_site_config()
            self.assertEqual(cfg["brand"]["site_title"], "Vuihoccungcon")
            self.assertIn("Vuihoccungcon", cfg["brand"]["hero_title"])
            self.assertEqual(cfg["certificate"]["cert_org"], "VUIHOCCUNGCON")
            self.assertEqual(cfg["plans"]["monthly"]["amount"], 123000)


class SixVoicesTests(unittest.TestCase):
    def test_all_six_voices_distinct_and_audible(self):
        import vbee_tts

        svc = vbee_tts.VbeeTTSService(Path(__file__).resolve().parent.parent / "data")
        if not svc.get_status().get("local_neural_ready"):
            self.skipTest("Local neural models not installed")
        self.assertEqual(len(vbee_tts.VOICE_PROFILES), 6)
        digests = set()
        for vid in vbee_tts.VOICE_PROFILES:
            data, ctype, err = svc.synthesize("Xin chào bé yêu.", profile_id=vid, speed_rate=0.85, en_accent="gb")
            self.assertIsNone(err, vid)
            with wave.open(io.BytesIO(data), "rb") as wf:
                frames = wf.readframes(wf.getnframes())
                self.assertGreater(wf.getnframes() / wf.getframerate(), 0.5)
            samples = struct.unpack(f"<{len(frames) // 2}h", frames)
            rms = (sum(s * s for s in samples) / len(samples)) ** 0.5 / 32768.0
            self.assertGreater(rms, 0.03, vid)
            digests.add(hash(frames))
        self.assertEqual(len(digests), 6)

    def test_excited_praise_mood_is_livelier_and_keeps_distinct_voices(self):
        import vbee_tts

        svc = vbee_tts.VbeeTTSService(Path(__file__).resolve().parent.parent / "data")
        if not svc.get_status().get("local_neural_ready"):
            self.skipTest("Local neural models not installed")
        line = "Hoan hô! Đúng rồi bé ơi! Quá tuyệt vời luôn!"
        excited_digests = set()
        for vid in vbee_tts.VOICE_PROFILES:
            d_norm, _, e1 = svc.synthesize(line, profile_id=vid, speed_rate=0.95, mood="normal")
            d_exc, _, e2 = svc.synthesize(line, profile_id=vid, speed_rate=0.95, mood="excited")
            self.assertIsNone(e1, vid)
            self.assertIsNone(e2, vid)
            with wave.open(io.BytesIO(d_norm), "rb") as w1, wave.open(io.BytesIO(d_exc), "rb") as w2:
                dur_norm = w1.getnframes() / w1.getframerate()
                dur_exc = w2.getnframes() / w2.getframerate()
                self.assertLess(dur_exc, dur_norm, f"{vid}: excited mood should be livelier/faster than normal")
                f_exc = w2.readframes(w2.getnframes())
                excited_digests.add(hash(f_exc))
        # All 6 voices keep 6 distinct speakers even in excited praise mood
        self.assertEqual(len(excited_digests), 6)
        # Excited praise uses canonical speed regardless of slow question slider -> 100% cache hit
        d_slow, _, e_slow = svc.synthesize(line, profile_id="ngoc_huyen", speed_rate=0.60, mood="excited", cache_only=True)
        d_fast, _, e_fast = svc.synthesize(line, profile_id="ngoc_huyen", speed_rate=0.95, mood="excited", cache_only=True)
        self.assertIsNone(e_slow)
        self.assertIsNone(e_fast)
        self.assertEqual(d_slow, d_fast)
        # cache_only=True on uncached phrase returns cache_miss immediately
        d_miss, _, e_miss = svc.synthesize("Câu chưa bao giờ tạo 1122334455.", profile_id="ngoc_huyen", speed_rate=0.95, cache_only=True)
        self.assertIsNone(d_miss)
        self.assertEqual(e_miss, "cache_miss")


if __name__ == "__main__":
    unittest.main()
