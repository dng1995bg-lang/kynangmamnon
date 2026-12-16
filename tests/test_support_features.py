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

    def test_12_v11_admin_crm_voice_pokpok_and_healthz(self):
        import json
        import http.client
        import vbee_tts

        root = Path(__file__).resolve().parent.parent

        # 1. All 6 voices copyright-safe (keep ONLY Cô Trang + 5 original storybook names; zero legacy names!)
        expected_voices = {
            "ngoc_huyen": "Cô Trang",
            "minh_quan": "Chú Bình Minh",
            "tuong_vy": "Cô Hoa Mai",
            "minh_anh": "Cô Sao Mai",
            "thu_ha": "Cô Hạt Sen",
            "thao_vy": "Cô Mây Hồng",
        }
        for vid, vname in expected_voices.items():
            self.assertEqual(vbee_tts.VOICE_PROFILES[vid]["name"], vname)
        aud_src = (root / "static/js/audio.js").read_text(encoding="utf-8")
        srv_src = (root / "server.py").read_text(encoding="utf-8")
        vbee_src = (root / "vbee_tts.py").read_text(encoding="utf-8")
        worker_src = (root / "cloudflare/worker.js").read_text(encoding="utf-8")
        for vname in expected_voices.values():
            self.assertIn(vname, aud_src)
            self.assertIn(vname, worker_src)
        for banned_voice in ("HN - Ngọc Lan", "HN - Quang Huy", "SG - Yến Nhi", "HN - Minh Anh", "HN - Thu Hà", "VN - Thảo Vy", "HN - Ngọc Huyền", "HN - Minh Quân", "SG - Tường Vy"):
            self.assertNotIn(banned_voice, aud_src)
            self.assertNotIn(banned_voice, srv_src)
            self.assertNotIn(banned_voice, vbee_src)
            self.assertNotIn(banned_voice, worker_src)

        # 2. /healthz fast endpoint returns 200 OK version 11.5
        anon = HttpClient(self.port)
        st_hz, hz = anon.req("GET", "/healthz")
        self.assertEqual(st_hz, 200)
        self.assertTrue(hz["ok"])
        self.assertEqual(hz["version"], "13.0")

        # 3. Admin creates a customer directly with custom plan & formula-injection test name
        admin = self._admin()
        st_c, created = admin.req("POST", "/api/admin/users", {
            "full_name": "=CMD|'/C calc'!A0 Mẹ Bông",
            "email": "crm_parent@example.com",
            "phone": "0988123456",
            "plan": "1y",
            "plan_label": "Gói 1 Năm VIP",
            "screen_time_override_min": 45,
            "child_name": "Bé Bông",
            "child_age": 4,
            "admin_note": "Đã CK BIDV qua Zalo",
        })
        self.assertEqual(st_c, 201, created)
        uid = created["user"]["id"]
        temp_pw = created["temp_password"]
        self.assertTrue(temp_pw and len(temp_pw) >= 8)
        self.assertEqual(created["user"]["plan_label"], "Gói 1 Năm VIP")
        self.assertEqual(created["user"]["screen_time_override_min"], 45)

        # Customer logs in with one-time generated password
        cust = HttpClient(self.port)
        st_l, _ = cust.req("POST", "/api/auth/login", {"email": "crm_parent@example.com", "password": temp_pw})
        self.assertEqual(st_l, 200)
        st_me, me = cust.req("GET", "/api/auth/me")
        self.assertEqual(st_me, 200)
        self.assertEqual(me["user"]["screen_time_override_min"], 45)

        # Non-admin customer gets 403 on ALL admin CRM endpoints
        for mth, pth, body in (
            ("POST", "/api/admin/users", {"full_name": "X", "email": "x@x.com"}),
            ("GET", f"/api/admin/users/{uid}", None),
            ("PATCH", f"/api/admin/users/{uid}", {"full_name": "Hack"}),
            ("POST", f"/api/admin/users/{uid}/reset-password", {}),
            ("GET", "/api/admin/users/export.csv", None),
        ):
            st_f, _ = cust.req(mth, pth, body)
            self.assertEqual(st_f, 403, f"Expected 403 for non-admin {mth} {pth}")

        # 4. Admin resets customer password -> revokes old session & checkout_tokens, enforces <=100 chars, never logs plaintext pw
        st_long, _ = admin.req("POST", f"/api/admin/users/{uid}/reset-password", {"password": "A" * 101})
        self.assertEqual(st_long, 400)
        old_chk_tok = self.server.db.create_checkout_token(uid)
        self.assertIsNotNone(self.server.db.get_user_by_checkout_token(old_chk_tok))

        st_r, res_r = admin.req("POST", f"/api/admin/users/{uid}/reset-password", {"password": ""})
        self.assertEqual(st_r, 200, res_r)
        new_pw = res_r["temp_password"]
        self.assertNotEqual(new_pw, temp_pw)

        # Old customer session AND checkout_token are immediately revoked!
        self.assertIsNone(self.server.db.get_user_by_checkout_token(old_chk_tok))
        st_old, old_me = cust.req("GET", "/api/auth/me")
        self.assertEqual(st_old, 200)
        self.assertFalse(old_me["authenticated"])

        # Customer can log in with the new password
        cust2 = HttpClient(self.port)
        st_l2, _ = cust2.req("POST", "/api/auth/login", {"email": "crm_parent@example.com", "password": new_pw})
        self.assertEqual(st_l2, 200)

        # Admin CANNOT reset an admin account via customer reset endpoint
        st_me_a, me_a = admin.req("GET", "/api/auth/me")
        self.assertEqual(st_me_a, 200)
        st_adm_pw, _ = admin.req("POST", f"/api/admin/users/{me_a['user']['id']}/reset-password", {})
        self.assertEqual(st_adm_pw, 400)

        # 5. Admin edits profile, plan -> lifetime, and adds/updates/deletes child
        st_p, res_p = admin.req("PATCH", f"/api/admin/users/{uid}", {
            "phone": "0911222333",
            "plan_label": "Gói Vĩnh Viễn Tri Ân",
            "plan_action": "lifetime",
            "screen_time_override_min": 60,
            "admin_note": "Nâng cấp VIP",
        })
        self.assertEqual(st_p, 200, res_p)
        self.assertIsNone(res_p["user"]["access_expires_at"])
        self.assertEqual(res_p["user"]["phone"], "0911222333")

        st_ac, res_ac = admin.req("POST", f"/api/admin/users/{uid}/children", {"name": "Bé Mít", "age": 3})
        self.assertEqual(st_ac, 201, res_ac)
        cid2 = res_ac["child"]["id"]
        st_uc, _ = admin.req("PATCH", f"/api/admin/users/{uid}/children/{cid2}", {"name": "Bé Mít Yêu", "age": 4})
        self.assertEqual(st_uc, 200)
        st_dc, _ = admin.req("DELETE", f"/api/admin/users/{uid}/children/{cid2}")
        self.assertEqual(st_dc, 200)

        # Detail endpoint includes audit logs and NEVER leaks plaintext password
        st_dt, dt = admin.req("GET", f"/api/admin/users/{uid}")
        self.assertEqual(st_dt, 200)
        audit_blob = json.dumps(dt["audit_logs"], ensure_ascii=False)
        self.assertIn("reset_password", audit_blob)
        self.assertNotIn(new_pw, audit_blob)
        self.assertNotIn(temp_pw, audit_blob)

        # 6. CSV export has UTF-8 BOM, no-store header, and formula-injection sanitization
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.request("GET", "/api/admin/users/export.csv", headers={"Cookie": admin.cookie})
        rcsv = conn.getresponse()
        csv_raw = rcsv.read()
        self.assertEqual(rcsv.status, 200)
        self.assertIn("no-store", rcsv.getheader("Cache-Control") or "")
        self.assertTrue(csv_raw.startswith(b"\xef\xbb\xbf"))
        csv_txt = csv_raw.decode("utf-8-sig")
        self.assertIn("\"'=CMD|", csv_txt)
        conn.close()

        # 7. Pok Pok Playroom catalog & engine integrity (260 games, 17 worlds, 30 Pok Pok packs)
        cat = json.loads((root / "static/data/games_catalog.json").read_text(encoding="utf-8"))
        self.assertEqual(len(cat["worlds"]), 17)
        self.assertEqual(len(cat["games"]), 260)
        self.assertEqual(len({g["id"] for g in cat["games"]}), 260)
        pok_games = [g for g in cat["games"] if g["topicId"] == "pok_playroom"]
        self.assertEqual(len(pok_games), 30)
        pok_js = (root / "static/js/games/pokpok_playroom.js").read_text(encoding="utf-8")
        for g in pok_games:
            self.assertIn(f"{g['params']['pack']}:", pok_js)

    def test_13_v113_versioned_releases_and_evening_reminders(self):
        # 1. Idempotent seeding: calling _seed_app_releases twice produces zero duplicates
        self.server.db._seed_app_releases()
        self.server.db._seed_app_releases()
        anon = HttpClient(self.port)
        st_r, rels = anon.req("GET", "/api/app/releases")
        self.assertEqual(st_r, 200)
        self.assertEqual(rels["current"], "v13.0")
        vers = [r["version"] for r in rels["releases"]]
        self.assertEqual(vers[:7], ["v13.0", "v12.0", "v11.5", "v11.4", "v11.3", "v11.2", "v11.0"])

        # 2. Create parent customer + child
        admin = self._admin()
        st_u, created_u = admin.req("POST", "/api/admin/users", {
            "full_name": "Mẹ Bé An",
            "email": "rem_parent@example.com",
            "plan": "1y",
            "child_name": "Bé An",
            "child_age": 4,
        })
        self.assertEqual(st_u, 201, created_u)
        parent = HttpClient(self.port)
        st_l, _ = parent.req("POST", "/api/auth/login", {"email": "rem_parent@example.com", "password": created_u["temp_password"]})
        self.assertEqual(st_l, 200)
        st_ch, ch_data = parent.req("GET", "/api/children")
        self.assertEqual(st_ch, 200)
        cid = ch_data["children"][0]["id"]

        # 3. Non-admin cannot publish release (403); admin next-version suggests v12.1
        st_forb, _ = parent.req("POST", "/api/admin/releases", {"version": "v13.1", "title": "Hack"})
        self.assertEqual(st_forb, 403)
        st_nxt, nxt = admin.req("GET", "/api/admin/releases/next")
        self.assertEqual(st_nxt, 200)
        self.assertEqual(nxt["next_version"], "v13.1")

        # Duplicate version -> 409 (including canonical variants v11.03 & v11.3.0); bad/huge/unicode -> 400
        st_dup, _ = admin.req("POST", "/api/admin/releases", {"version": "v11.3", "title": "Trùng bản cũ"})
        self.assertEqual(st_dup, 409)
        st_dup2, _ = admin.req("POST", "/api/admin/releases", {"version": "v11.03", "title": "Trùng kiểu 03"})
        self.assertEqual(st_dup2, 409)
        st_dup3, _ = admin.req("POST", "/api/admin/releases", {"version": "v11.3.0", "title": "Trùng kiểu .0"})
        self.assertEqual(st_dup3, 409)
        st_bad, _ = admin.req("POST", "/api/admin/releases", {"version": "badver", "title": "Sai số"})
        self.assertEqual(st_bad, 400)
        st_huge, _ = admin.req("POST", "/api/admin/releases", {"version": "v" + "9" * 20 + ".1", "title": "Số quá lớn"})
        self.assertEqual(st_huge, 400)
        st_uni, _ = admin.req("POST", "/api/admin/releases", {"version": "v١١.5", "title": "Số Unicode"})
        self.assertEqual(st_uni, 400)
        # GET on POST-only endpoints must never mutate state (404)
        st_get_pub, _ = admin.req("GET", "/api/admin/releases")
        self.assertEqual(st_get_pub, 404)
        st_get_rd, _ = parent.req("GET", "/api/app/releases/read")
        self.assertEqual(st_get_rd, 404)

        # Cross-scheme Origin mismatch must be blocked with 403
        import http.client as _hc
        c_ori = _hc.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c_ori.request(
            "POST",
            "/api/app/releases/read",
            body=b"{}",
            headers={
                "Content-Type": "application/json",
                "Cookie": parent.cookie,
                "Origin": f"https://127.0.0.1:{self.port}",
            },
        )
        r_ori = c_ori.getresponse()
        r_ori.read()
        c_ori.close()
        self.assertEqual(r_ori.status, 403)

        # Admin publishes v13.1 -> parent sees unread release inside /api/events!
        st_pub, pub = admin.req("POST", "/api/admin/releases", {
            "version": "v13.1",
            "title": "Thêm 5 trò chơi mới cho bé 2–5 tuổi",
            "notes": ["Thêm Đếm Sao Vũ Trụ", "Nhanh hơn trên iPhone"],
            "new_games": [{"id": "new-1", "name": "Đếm Sao Vũ Trụ", "emoji": "🚀"}],
            "total_games": 265,
        })
        self.assertEqual(st_pub, 201, pub)
        self.assertEqual(pub["current"], "v13.1")

        st_ev, ev_data = parent.req("GET", "/api/events")
        self.assertEqual(st_ev, 200)
        self.assertEqual(ev_data["current_version"], "v13.1")
        self.assertGreaterEqual(ev_data["unread_releases"], 1)
        self.assertGreaterEqual(ev_data["unread_count"], 1)

        # Parent marks all releases read -> unread_releases drops to 0
        st_rd, ev_after = parent.req("POST", "/api/app/releases/read", {})
        self.assertEqual(st_rd, 200)
        self.assertEqual(ev_after["unread_releases"], 0)

        # 4. Study Reminders API: default 19:00, 20:00, 21:00 & studied_today = False
        from datetime import datetime, timezone, timedelta
        vn_today = (datetime.now(timezone.utc) + timedelta(hours=7)).strftime("%Y-%m-%d")
        st_rem, rem0 = parent.req("GET", f"/api/reminders?date={vn_today}&tz_offset=-420&child_id={cid}")
        self.assertEqual(st_rem, 200)
        self.assertTrue(rem0["prefs"]["enabled"])
        self.assertEqual([s["t"] for s in rem0["prefs"]["slots"]], ["19:00", "20:00", "21:00"])
        self.assertFalse(rem0["studied_today"])

        # Validation rejects invalid HH:MM and invalid snooze_min
        st_b1, _ = parent.req("PUT", "/api/reminders", {"enabled": True, "slots": [{"t": "25:99", "on": True}], "snooze_min": 15})
        self.assertEqual(st_b1, 400)
        st_b2, _ = parent.req("PUT", "/api/reminders", {"enabled": True, "slots": [{"t": "19:00", "on": True}], "snooze_min": 99})
        self.assertEqual(st_b2, 400)

        # Save custom reminder slots
        st_sv, sv = parent.req("PUT", "/api/reminders", {
            "enabled": True,
            "slots": [{"t": "19:00", "on": True}, {"t": "20:15", "on": True}, {"t": "21:00", "on": False}],
            "snooze_min": 10,
        })
        self.assertEqual(st_sv, 200, sv)
        self.assertEqual(sv["prefs"]["snooze_min"], 10)
        self.assertEqual(sv["prefs"]["slots"][1]["t"], "20:15")

        # After recording a child play session today -> studied_today becomes True!
        st_s, _ = parent.req("POST", f"/api/children/{cid}/sessions", {
            "play_id": "rem-study-check-1",
            "topic_id": "pok_playroom",
            "game_id": "pok-cook-soup",
            "game_title": "Bếp Nấu Súp",
            "score": 5,
            "total": 5,
            "first_try_correct": 5,
            "duration_sec": 30,
        })
        self.assertEqual(st_s, 201)
        st_rem2, rem2 = parent.req("GET", f"/api/reminders?date={vn_today}&tz_offset=-420&child_id={cid}")
        self.assertEqual(st_rem2, 200)
        self.assertTrue(rem2["studied_today"])
        self.assertGreaterEqual(rem2["today_plays"], 1)

        # IDOR check: Admin's own child query with parent's child_id must NOT leak parent's plays!
        st_idor, rem_idor = admin.req("GET", f"/api/reminders?date={vn_today}&tz_offset=-420&child_id={cid}")
        self.assertEqual(st_idor, 200)
        self.assertFalse(rem_idor["studied_today"])

        # Strict validation: invalid child_id -> 400, overflowing date 9999-12-31 -> 400, DST-safe bounds -> 200
        st_bad_cid, _ = parent.req("GET", f"/api/reminders?date={vn_today}&tz_offset=-420&child_id=abc")
        self.assertEqual(st_bad_cid, 400)
        st_bad_dt, _ = parent.req("GET", "/api/reminders?date=9999-12-31&tz_offset=0")
        self.assertEqual(st_bad_dt, 400)
        now_utc = datetime.now(timezone.utc)
        s_utc = (now_utc - timedelta(hours=12)).strftime("%Y-%m-%dT%H:%M:%SZ")
        e_utc = (now_utc + timedelta(hours=12)).strftime("%Y-%m-%dT%H:%M:%SZ")
        st_dst, rem_dst = parent.req("GET", f"/api/reminders?date={vn_today}&child_id={cid}&start_utc={s_utc}&end_utc={e_utc}")
        self.assertEqual(st_dst, 200)
        self.assertTrue(rem_dst["studied_today"])

        # 5. v11.4 Contact Dock config validation (Facebook & Messenger HTTPS-only + malformed/port checks) + Montessori cleanup migration
        st_fb_bad, _ = admin.req("PUT", "/api/admin/site-config", {"bank": {"support_facebook": "http://insecure.example"}})
        self.assertEqual(st_fb_bad, 400)
        st_fb_mal, _ = admin.req("PUT", "/api/admin/site-config", {"bank": {"support_facebook": "https://[invalid"}})
        self.assertEqual(st_fb_mal, 400)
        st_ms_bad, _ = admin.req("PUT", "/api/admin/site-config", {"bank": {"support_messenger": "javascript:alert(1)"}})
        self.assertEqual(st_ms_bad, 400)
        st_ms_port, _ = admin.req("PUT", "/api/admin/site-config", {"bank": {"support_messenger": "https://m.me:99999/page"}})
        self.assertEqual(st_ms_port, 400)
        st_ms_ok, ms_ok = admin.req("PUT", "/api/admin/site-config", {
            "bank": {
                "support_facebook": "https://facebook.com/vuihoccungcon",
                "support_messenger": "https://m.me/vuihoccungcon",
            }
        })
        self.assertEqual(st_ms_ok, 200, ms_ok)
        self.assertEqual(ms_ok["config"]["bank"]["support_messenger"], "https://m.me/vuihoccungcon")

        # Verify _migrate_trademarks_v114 cleans leftover "Chuẩn Montessori" in stored brand config
        self.server.db.save_site_config({"brand": {"hero_badge": "🌸 Vuihoccungcon • 2–5 Tuổi • Chuẩn Montessori"}})
        self.server.db.set_setting("trademark_cleanup_v114", "0")
        self.server.db._migrate_trademarks_v114()
        cleaned_cfg = self.server.db.get_site_config()
        self.assertNotIn("Montessori", cleaned_cfg["brand"]["hero_badge"])
        self.assertIn("Bộ GD&ĐT", cleaned_cfg["brand"]["hero_badge"])

        # 6. v12.0 Admin Slider Slots (promo_slide_1..3, hero_slide_1..3) accepted & invalid slot rejected
        for sl in ("promo_slide_1", "promo_slide_2", "promo_slide_3", "hero_slide_1", "hero_slide_2", "hero_slide_3"):
            parsed_sl = self.server.db.parse_media_slot(sl)
            self.assertEqual(parsed_sl, ("public", sl, None))
        self.assertIsNone(self.server.db.parse_media_slot("promo_slide_99"))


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
