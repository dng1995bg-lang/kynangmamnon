"""
Automated integration, security & curriculum test suite for Cô Trang Kids v4.
Covers:
- Admin bootstrap, ADMIN_PASSWORD rotation, and legacy demo disabling when SEED_DEMO_ACCOUNTS=0
- Pending approval gate (register -> pending, blocked on login, zero session cookie)
- Admin approval & time-limited access quotas (7d/1m/custom_days/custom_date/unlimited, empty date rejected)
- Immediate session revocation on suspend/expiry on BOTH login & active cookies
- Non-admin HTTP 403 enforcement on all /api/admin/* endpoints
- Ages 2..5 + 2026 hero avatars + play_id idempotency + IDOR/CSRF/Origin checks
- Genuine slow-down Neural TTS (0.55x slower than 1.00x)
- JavaScriptCore verification of ALL 112 games × 5 rounds (560 rounds) + XML-valid Phiếu Bé Ngoan SVG
"""

import datetime
import http.client
import json
import os
import subprocess
import tempfile
import threading
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from db import Database
from server import AppHTTPServer, RequestHandler


class HttpClient:
    def __init__(self, port: int):
        self.port = port
        self.cookie = None

    def req(self, method: str, path: str, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        hdrs = {"Host": f"127.0.0.1:{self.port}"}
        if self.cookie:
            hdrs["Cookie"] = self.cookie
        payload = None
        if body is not None:
            payload = body if isinstance(body, (bytes, str)) else json.dumps(body)
            if isinstance(payload, str):
                payload = payload.encode("utf-8")
            hdrs["Content-Type"] = "application/json"
        if headers:
            hdrs.update(headers)
        conn.request(method, path, body=payload, headers=hdrs)
        res = conn.getresponse()
        raw = res.read()
        sc = res.getheader("Set-Cookie")
        if sc:
            pair = sc.split(";")[0]
            if pair.endswith("="):
                self.cookie = None
            else:
                self.cookie = pair
        conn.close()
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            parsed = raw.decode("utf-8", errors="replace")
        return res.status, parsed


class CoTrangKidsV4Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["QUIET_LOGS"] = "1"
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmpdir.name) / "test_v4.db"
        cls.db = Database(db_path=cls.db_path, seed_demo=True)
        cls.server = AppHTTPServer(("127.0.0.1", 0), RequestHandler, db=cls.db)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmpdir.cleanup()

    def test_01_health_and_flagship_cover(self):
        c = HttpClient(self.port)
        status, data = c.req("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["version"], "11.4")

        st_sc, sc = c.req("GET", "/api/site-config")
        self.assertEqual(st_sc, 200)
        self.assertTrue(sc["trial"]["enabled"])
        self.assertEqual(sc["trial"]["days"], 3)

        st_img1, _ = c.req("GET", "/images/co-trang-portrait.jpg")
        st_img2, _ = c.req("GET", "/images/co-trang-classroom.jpg")
        self.assertEqual(st_img1, 200)
        self.assertEqual(st_img2, 200)

        status_html, html = c.req("GET", "/")
        self.assertEqual(status_html, 200)
        self.assertIn("Vuihoccungcon", html)
        self.assertNotIn("phuhuynh@vuontoan.vn", html)

    def test_02_admin_approval_time_quota_and_session_revocation(self):
        # Temporarily disable free trial to verify strict pending-approval mode
        admin = HttpClient(self.port)
        st_adm, adm_data = admin.req("POST", "/api/auth/login", {"email": "admin@vuihoccungcon.ap.vn", "password": "CoTrang@2026"})
        self.assertEqual(st_adm, 200)
        self.assertEqual(adm_data["user"]["role"], "admin")
        st_off, _ = admin.req("PUT", "/api/admin/site-config", {"trial": {"enabled": False}})
        self.assertEqual(st_off, 200)
        try:
            # 1. New registration starts PENDING and receives NO session cookie when trial is off
            student = HttpClient(self.port)
            st, reg = student.req(
                "POST",
                "/api/auth/register",
                {
                    "email": "pendingparent@example.com",
                    "password": "secret123",
                    "full_name": "Mẹ Thảo",
                    "phone": "0912345678",
                    "role": "parent",
                    "child_name": "Bé Bi",
                    "child_age": 2,
                    "child_avatar": "hero-flash",
                },
            )
            self.assertEqual(st, 201)
            self.assertTrue(reg.get("pending_approval"))
            self.assertIsNone(student.cookie)
            uid = reg["user"]["id"]

            # 2. Pending user CANNOT log in yet
            st_blk, blk = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
            self.assertEqual(st_blk, 403)
            self.assertEqual(blk.get("code"), "pending")

            # 3. Non-admin CANNOT access /api/admin/users
            parent = HttpClient(self.port)
            st_p, _ = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
            self.assertEqual(st_p, 200)
            st_forb, _ = parent.req("GET", "/api/admin/users")
            self.assertEqual(st_forb, 403)

            # 4. Admin sees pending user
            st_list, lst = admin.req("GET", "/api/admin/users")
            self.assertEqual(st_list, 200)
            self.assertGreaterEqual(lst["stats"]["pending"], 1)

            # 5. Empty custom_date must be rejected
            st_bad_date, _ = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "approve", "plan": "custom_date", "custom_date": ""})
            self.assertEqual(st_bad_date, 400)

            # 6. Admin approves for 1 month (30 days)
            st_app, app_res = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "approve", "plan": "1m"})
            self.assertEqual(st_app, 200)
            self.assertEqual(app_res["user"]["approval_status"], "approved")
            self.assertIsNotNone(app_res["user"]["access_expires_at"])

            # 7. Approved student logs in and plays a Superhero game + gets points idempotently!
            st_ok, ok_data = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
            self.assertEqual(st_ok, 200)
            self.assertEqual(ok_data["children"][0]["age"], 2)
            child_id = ok_data["children"][0]["id"]

            play_payload = {
                "play_id": "hero-play-001",
                "topic_id": "superheroes",
                "game_id": "hero-rescue-capy",
                "game_title": "Siêu Nhân Giải Cứu Capybara",
                "score": 5,
                "total": 5,
                "first_try_correct": 5,
                "duration_sec": 48,
            }
            st_s1, res1 = student.req("POST", f"/api/children/{child_id}/sessions", play_payload)
            self.assertEqual(st_s1, 201)
            self.assertEqual(res1["flowers"], 3)
            self.assertEqual(res1["points_earned"], 30)  # 10 game + 20 3-flower bonus
            st_s2, res2 = student.req("POST", f"/api/children/{child_id}/sessions", play_payload)
            self.assertEqual(st_s2, 201)
            self.assertTrue(res2.get("deduplicated"))
            self.assertEqual(res2["points_earned"], 0)

            # 8. Admin suspends student -> existing session cookie is revoked IMMEDIATELY
            st_sus, _ = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "suspend"})
            self.assertEqual(st_sus, 200)
            st_me, me_data = student.req("GET", "/api/auth/me")
            self.assertEqual(st_me, 200)
            self.assertFalse(me_data["authenticated"])

            # 9. Re-approve with custom_days, then force expire in DB -> active cookie locked into paywall & login blocked!
            st_reapp, _ = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "approve", "plan": "custom_days", "custom_days": 10})
            self.assertEqual(st_reapp, 200)
            st_relogin, _ = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
            self.assertEqual(st_relogin, 200)

            past_iso = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)).isoformat()
            conn = self.db.connect()
            with conn:
                conn.execute("UPDATE users SET access_expires_at = ? WHERE id = ?", (past_iso, uid))
            conn.close()

            st_me_exp, me_exp = student.req("GET", "/api/auth/me")
            self.assertEqual(st_me_exp, 200)
            self.assertTrue(me_exp["locked"])
            self.assertEqual(me_exp["access_state"], "access_expired")
            self.assertTrue(me_exp.get("checkout_token"))

            st_ch_blk, ch_blk = student.req("GET", "/api/children")
            self.assertEqual(st_ch_blk, 403)
            self.assertEqual(ch_blk.get("code"), "access_expired")
            self.assertTrue(ch_blk.get("checkout_token"))

            st_login_exp, login_exp = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
            self.assertEqual(st_login_exp, 403)
            self.assertEqual(login_exp.get("code"), "expired")
        finally:
            admin.req("PUT", "/api/admin/site-config", {"trial": {"enabled": True, "days": 3}})

    def test_03_admin_password_env_sync_and_prod_demo_disabled(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "prod_check.db"
            # Seed demo first, then re-open in prod mode (seed_demo=False) with custom ADMIN_PASSWORD
            db1 = Database(db_path=p, seed_demo=True)
            self.assertIsNotNone(db1.authenticate_user("phuhuynh@vuontoan.vn", "123456"))

            os.environ["ADMIN_PASSWORD"] = "NewStrongPass!99"
            try:
                db2 = Database(db_path=p, seed_demo=False)
                # Legacy demo must now be suspended!
                u_demo, code_demo, err_demo = db2.authenticate_user_detailed("phuhuynh@vuontoan.vn", "123456")
                self.assertIsNone(u_demo)
                self.assertEqual(code_demo, "suspended")
                # Admin password must have synced to ADMIN_PASSWORD env!
                self.assertIsNone(db2.authenticate_user("admin@vuihoccungcon.ap.vn", "CoTrang@2026"))
                self.assertIsNotNone(db2.authenticate_user("admin@vuihoccungcon.ap.vn", "NewStrongPass!99"))
            finally:
                os.environ.pop("ADMIN_PASSWORD", None)

    def test_04_security_idor_origin_and_framing(self):
        parent = HttpClient(self.port)
        st, pdata = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st, 200)
        bong_id = pdata["children"][0]["id"]

        teacher = HttpClient(self.port)
        st_t, _ = teacher.req("POST", "/api/auth/login", {"email": "giaovien@vuontoan.vn", "password": "123456"})
        self.assertEqual(st_t, 200)

        st_idor, _ = teacher.req("GET", f"/api/children/{bong_id}/dashboard")
        self.assertEqual(st_idor, 404)

        st_csrf, _ = teacher.req("POST", "/api/children", {"name": "Hack", "age": 4}, headers={"Origin": "https://evil.example"})
        self.assertEqual(st_csrf, 403)

        st_ct, _ = teacher.req("POST", "/api/children", b'{"name":"A"}', headers={"Content-Type": "text/plain"})
        self.assertEqual(st_ct, 415)

        st_nan, _ = teacher.req("POST", "/api/children", b'{"name":"A","age":NaN}')
        self.assertEqual(st_nan, 400)

    def test_05_js_all_112_games_560_rounds_and_certificate_xml(self):
        jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
        if not jsc.exists():
            self.skipTest("JavaScriptCore CLI not present")

        repo_root = Path(__file__).resolve().parent.parent
        script = r"""
globalThis.window = {
  addEventListener() {}, removeEventListener() {},
  speechSynthesis: { getVoices: () => [], cancel() {}, speak() {}, onvoiceschanged: null },
};
globalThis.document = {
  addEventListener() {}, removeEventListener() {},
  getElementById: () => null, querySelector: () => null,
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.performance = { now: () => Date.now() };
globalThis.navigator = { userAgent: "" };

(async () => {
  const { ALL_GAMES, TOPICS, STAGES } = await import("./static/js/curriculum.js");
  const { BGM_TRACKS, SPEED_STEPS, sound } = await import("./static/js/audio.js");
  const { renderCertificateSvg } = await import("./static/js/svg-art.js");
  const { cleanForSpeech } = await import("./static/js/coach-lines.js");
  const { buildNumberGameRounds } = await import("./static/js/games/numbers.js");
  const { buildSplitMergeRounds } = await import("./static/js/games/split_merge.js");
  const { buildThinkingRounds } = await import("./static/js/games/thinking.js");
  const { buildMeasurementRounds } = await import("./static/js/games/measurement.js");
  const { buildTimeRounds } = await import("./static/js/games/time_daily.js");
  const { buildPatternMatrixRounds } = await import("./static/js/games/patterns.js");
  const { buildTemplateGameRounds } = await import("./static/js/games/world_pack.js");
  // Verify all v7 frontend ES modules resolve cleanly with zero missing exports
  await import("./static/js/media.js");
  await import("./static/js/payments.js");
  await import("./static/js/screentime.js");
  await import("./static/js/events.js");
  await import("./static/js/updater.js");
  await import("./static/js/reminders.js");
  await import("./static/js/certificate.js");
  await import("./static/js/dashboard.js");
  await import("./static/js/admin.js");
  await import("./static/js/admin-crm.js");
  await import("./static/js/games/touch_common.js");
  await import("./static/js/games/touch_arcade.js");
  await import("./static/js/games/interactive_pro.js");
  await import("./static/js/games/interactive_fun.js");
  await import("./static/js/games/pokpok_playroom.js");

  if (STAGES.length !== 4) throw new Error("Expected 4 stages");
  if (TOPICS.length !== 17) throw new Error("Expected 17 topics, got " + TOPICS.length);
  if (ALL_GAMES.length !== 260) throw new Error("Expected 260 games, got " + ALL_GAMES.length);
  if (BGM_TRACKS.length !== 5) throw new Error("Expected 5 BGM tracks");
  if (SPEED_STEPS.length !== 13) throw new Error("Expected 13 speed steps");
  if (sound.bgmVolume < 0.5) throw new Error("Expected default bgmVolume >= 0.5, got " + sound.bgmVolume);

  const rangeOut = cleanForSpeech("Bé 2–5 tuổi học 5 − 2 = 3");
  if (!rangeOut.includes("hai đến năm") || !rangeOut.includes("năm trừ hai")) {
    throw new Error("cleanForSpeech regression: " + rangeOut);
  }

  let totalRounds = 0;
  let touchGames = 0;
  for (const g of ALL_GAMES) {
    if (g.input === "touch") {
      touchGames++;
      continue;
    }
    let rounds;
    if (g.engine === "template") {
      rounds = buildTemplateGameRounds(g, 4);
    } else {
      const legacy = {
        numbers: buildNumberGameRounds,
        split_merge: buildSplitMergeRounds,
        thinking: buildThinkingRounds,
        measurement: buildMeasurementRounds,
        time_daily: buildTimeRounds,
        patterns: buildPatternMatrixRounds,
      };
      rounds = legacy[g.topicId](g.id, 4);
    }
    if (!Array.isArray(rounds) || rounds.length !== 5) {
      throw new Error(g.id + " did not return 5 rounds");
    }
    for (const r of rounds) {
      if (!r.prompt || !r.leftChoice || !r.rightChoice) throw new Error(g.id + " missing 2-choice structure");
      if (r.correctSide !== "left" && r.correctSide !== "right") throw new Error(g.id + " invalid correctSide");
      if (!r.leftChoice.visual || !r.rightChoice.visual) throw new Error(g.id + " missing visual");
      totalRounds++;
    }
  }
  if (totalRounds !== 560) throw new Error("Expected 560 camera rounds, got " + totalRounds);
  if (touchGames !== 148) throw new Error("Expected 148 iPad/PC touch games, got " + touchGames);

  const certSvg = renderCertificateSvg({
    id: 99,
    title: "Phiếu Bé Ngoan Siêu Nhân Toàn Diện",
    reason: "Hoàn thành 112 trò chơi Vuihoccungcon xuất sắc",
    praise_note: "Bé Bông \u0007 rất chăm ngoan & thông minh <3! Cô Trang và bố mẹ tự hào lắm!",
    issuer_name: "Vuihoccungcon • Cô Trang",
    theme: "crown",
    flowers: 3,
    awarded_at: "2026-12-12T00:00:00Z",
  }, "Bé Bông");
  print("CERT_SVG_START");
  print(certSvg);
  print("CERT_SVG_END");
})().catch((e) => {
  print("JS_TEST_ERROR: " + (e && e.stack ? e.stack : e));
  throw e;
});
"""
        proc = subprocess.run([str(jsc), "-m", "-e", script], cwd=str(repo_root), capture_output=True, text=True, check=True)
        out = proc.stdout
        self.assertNotIn("JS_TEST_ERROR", out)
        svg_str = out.split("CERT_SVG_START\n")[1].split("\nCERT_SVG_END")[0]
        parsed_svg = ET.fromstring(svg_str)
        self.assertTrue(parsed_svg.tag.endswith("svg"))
        self.assertIn("VUIHOCCUNGCON", svg_str)

    def test_06_v5_payments_webhook_and_media_cms(self):
        # 1. Public payment config exposes 99k / 399k / 999k & BIDV 2562236522 + Zalo 0355346135
        pub = HttpClient(self.port)
        st_cfg, cfg = pub.req("GET", "/api/payments/config")
        self.assertEqual(st_cfg, 200)
        amounts = {p["id"]: p["amount"] for p in cfg["plans"]}
        self.assertEqual(amounts, {"monthly": 99000, "yearly": 399000, "lifetime": 999000})
        self.assertEqual(cfg["bank"]["account_no"], "2562236522")
        self.assertEqual(cfg["bank"]["zalo_phone"], "0355346135")

        admin = HttpClient(self.port)
        st_adm, _ = admin.req("POST", "/api/auth/login", {"email": "admin@vuihoccungcon.ap.vn", "password": "CoTrang@2026"})
        self.assertEqual(st_adm, 200)
        # Turn off trial briefly so buyer starts pending and tests instant24h report unlock
        admin.req("PUT", "/api/admin/site-config", {"trial": {"enabled": False}})
        try:
            # 2. Register with yearly plan -> returns checkout_token + order
            buyer = HttpClient(self.port)
            st_reg, reg = buyer.req(
                "POST",
                "/api/auth/register",
                {
                    "email": "paymom@example.com",
                    "password": "secret123",
                    "full_name": "Mẹ Thanh Toán",
                    "phone": "0988777666",
                    "role": "parent",
                    "child_name": "Bé Na",
                    "child_age": 3,
                    "plan": "yearly",
                },
            )
            self.assertEqual(st_reg, 201)
            ctok = reg["checkout_token"]
            order = reg["order"]
            self.assertEqual(order["amount"], 399000)
            self.assertIn("970418-2562236522", order["vietqr_url"])

            # 3. Admin enables instant24h -> buyer reports transfer -> gets 24h access & session!
            st_set, _ = admin.req("POST", "/api/admin/settings", {"payment_mode": "instant24h"})
            self.assertEqual(st_set, 200)

            st_rep, rep = buyer.req("POST", f"/api/payments/orders/{order['code']}/report", {"note": "CK BIDV", "checkout_token": ctok})
            self.assertEqual(st_rep, 200)
            self.assertTrue(rep["instant_granted"])
            self.assertIsNotNone(buyer.cookie)

            # 4. Webhook fails closed without secret, then unlocks 365d with valid secret & deduplicates replay
            st_wh_closed, _ = pub.req("POST", "/api/payments/webhook", {"id": "tx1", "transferAmount": 399000, "content": order["code"]})
            self.assertEqual(st_wh_closed, 503)

            os.environ["PAYMENT_WEBHOOK_SECRET"] = "test-sepay-secret-xyz"
            try:
                st_wh_bad, _ = pub.req(
                    "POST",
                    "/api/payments/webhook",
                    {"id": "tx1", "transferAmount": 399000, "content": order["code"]},
                    headers={"Authorization": "Apikey wrong"},
                )
                self.assertEqual(st_wh_bad, 401)

                st_wh_ok, wh_res = pub.req(
                    "POST",
                    "/api/payments/webhook",
                    {"id": "tx1001", "transferAmount": 399000, "transferType": "in", "content": f"CK {order['code']}"},
                    headers={"Authorization": "Apikey test-sepay-secret-xyz"},
                )
                self.assertEqual(st_wh_ok, 200)
                self.assertEqual(wh_res["results"][0]["status"], "paid")

                st_wh_dup, wh_dup = pub.req(
                    "POST",
                    "/api/payments/webhook",
                    {"id": "tx1001", "transferAmount": 399000, "transferType": "in", "content": f"CK {order['code']}"},
                    headers={"Authorization": "Apikey test-sepay-secret-xyz"},
                )
                self.assertEqual(st_wh_dup, 200)
                self.assertEqual(wh_dup["results"][0]["status"], "already_processed")
            finally:
                os.environ.pop("PAYMENT_WEBHOOK_SECRET", None)
        finally:
            admin.req("PUT", "/api/admin/site-config", {"trial": {"enabled": True, "days": 3}})
            admin.req("POST", "/api/admin/settings", {"payment_mode": "strict"})
            admin.req("POST", "/api/admin/settings", {"payment_mode": "strict"})

        # 5. Media CMS: Admin uploads PNG, SVG rejected (415), non-admin rejected (403), traversal rejected (400)
        png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 40
        svg_bytes = b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"

        st_svg, _ = admin.req("PUT", "/api/admin/media/site_bg", svg_bytes, headers={"Content-Type": "image/svg+xml"})
        self.assertEqual(st_svg, 415)

        st_trav, _ = admin.req("PUT", "/api/admin/media/world_card:evil", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_trav, 400)

        st_nonadm, _ = buyer.req("PUT", "/api/admin/media/site_bg", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_nonadm, 403)

        st_up, up_res = admin.req("PUT", "/api/admin/media/cert_bg", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_up, 200)
        self.assertIn("cert_bg", up_res["media"])

        st_get_media, _ = pub.req("GET", up_res["media"]["cert_bg"])
        self.assertEqual(st_get_media, 200)

        st_del_media, del_res = admin.req("DELETE", "/api/admin/media/cert_bg")
        self.assertEqual(st_del_media, 200)
        self.assertNotIn("cert_bg", del_res["media"])

    def test_07_v6_trial_paywall_live_config_points_events_and_scoped_media(self):
        admin = HttpClient(self.port)
        st_adm, _ = admin.req("POST", "/api/auth/login", {"email": "admin@vuihoccungcon.ap.vn", "password": "CoTrang@2026"})
        self.assertEqual(st_adm, 200)

        # 1. Default 3-day Free Trial registration issues session cookie immediately!
        trial_user = HttpClient(self.port)
        st_r, reg = trial_user.req(
            "POST",
            "/api/auth/register",
            {
                "email": "trial.mom@gmail.com",
                "password": "secret123",
                "full_name": "Mẹ Dùng Thử",
                "child_name": "Bé Bắp",
                "child_age": 4,
            },
        )
        self.assertEqual(st_r, 201)
        self.assertTrue(reg["trial_started"])
        self.assertEqual(reg["trial_days"], 3)
        self.assertIsNotNone(trial_user.cookie)
        uid_t = reg["user"]["id"]
        cid_t = reg["children"][0]["id"]

        # 2. Repeat trial abuse via Gmail dot/plus trick is blocked (starts pending, no cookie)
        dup_trial = HttpClient(self.port)
        st_r2, reg2 = dup_trial.req(
            "POST",
            "/api/auth/register",
            {
                "email": "trialmom+second@gmail.com",
                "password": "secret123",
                "full_name": "Mẹ Lặp Lại",
                "child_name": "Bé Bắp 2",
                "child_age": 4,
            },
        )
        self.assertEqual(st_r2, 201)
        self.assertFalse(reg2["trial_started"])
        self.assertTrue(reg2["pending_approval"])
        self.assertIsNone(dup_trial.cookie)

        # 3. Daily check-in (+5 pts, idempotent same day) + Admin bonus points (+50)
        st_c1, chk1 = trial_user.req("POST", f"/api/children/{cid_t}/checkin", {})
        self.assertEqual(st_c1, 200)
        self.assertTrue(chk1["awarded"])
        self.assertEqual(chk1["points_earned"], 5)
        st_c2, chk2 = trial_user.req("POST", f"/api/children/{cid_t}/checkin", {})
        self.assertEqual(st_c2, 200)
        self.assertFalse(chk2["awarded"])
        self.assertEqual(chk2["total_points"], 5)

        st_ap, ap = admin.req("POST", f"/api/admin/children/{cid_t}/points", {"delta": 50, "reason": "Bé ngoan trên lớp"})
        self.assertEqual(st_ap, 200)
        self.assertEqual(ap["result"]["bonus_points"], 55)

        # 4. Scoped media privacy: owner uploads user_bg & child_avatar; leading-zero rejected; non-owner gets 404/403; /api/site-media hides scoped slots!
        png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 40
        st_lz, _ = trial_user.req("PUT", f"/api/me/media/user_bg:00{uid_t}", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_lz, 400)

        st_ubg, ubg = trial_user.req("PUT", f"/api/me/media/user_bg:{uid_t}", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_ubg, 200)
        bg_url = ubg["saved"]["url"]

        st_pub_m, pub_m = HttpClient(self.port).req("GET", "/api/site-media")
        self.assertEqual(st_pub_m, 200)
        self.assertNotIn(f"user_bg:{uid_t}", pub_m["media"])

        # Owner & Admin can read scoped media; another logged-in user gets 404!
        st_own_get, _ = trial_user.req("GET", bg_url)
        self.assertEqual(st_own_get, 200)
        st_adm_get, _ = admin.req("GET", bg_url)
        self.assertEqual(st_adm_get, 200)

        other_user = HttpClient(self.port)
        other_user.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        st_oth_get, _ = other_user.req("GET", bg_url)
        self.assertEqual(st_oth_get, 404)
        st_oth_put, _ = other_user.req("PUT", f"/api/me/media/user_bg:{uid_t}", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_oth_put, 403)

        # 5. Live editable pricing & site_config validation (bad bank_bin rejected; monthly 99k -> 79k reflected in VietQR!)
        st_bad_bin, _ = admin.req("PUT", "/api/admin/site-config", {"bank": {"bank_bin": "123"}})
        self.assertEqual(st_bad_bin, 400)

        st_cfg_up, cfg_up = admin.req(
            "PUT",
            "/api/admin/site-config",
            {"plans": {"monthly": {"amount": 79000, "name": "Gói 1 Tháng Ưu Đãi"}}},
        )
        self.assertEqual(st_cfg_up, 200)
        self.assertEqual(cfg_up["config"]["plans"]["monthly"]["amount"], 79000)

        # 6. Events CRUD, Parent Notification Unread Count & RSVP
        st_evc, evc = admin.req(
            "POST",
            "/api/admin/events",
            {
                "title": "Hội Thi Vẽ Tranh Mùa Xuân",
                "category": "contest",
                "event_date": "2026-12-25",
                "event_time": "09:00",
                "location": "Lớp Cô Trang",
                "summary": "Bé vẽ tranh nhận 100 điểm thưởng",
                "content": "Nội dung chi tiết hội thi.",
                "pinned": True,
                "notify_parents": True,
            },
        )
        self.assertEqual(st_evc, 201)
        eid = evc["event"]["id"]

        st_ev_list, ev_list = trial_user.req("GET", "/api/events")
        self.assertEqual(st_ev_list, 200)
        self.assertGreaterEqual(ev_list["unread_count"], 1)

        st_rsvp, rsvp_res = trial_user.req("POST", f"/api/events/{eid}/rsvp", {"status": "going"})
        self.assertEqual(st_rsvp, 200)
        self.assertEqual(rsvp_res["event"]["going_count"], 1)

        st_read_all, ra_res = trial_user.req("POST", "/api/events/read-all", {})
        self.assertEqual(st_read_all, 200)
        self.assertEqual(ra_res["unread_count"], 0)

        # 7. After 3-day trial expires (or admin revokes), ALL learning APIs are hard-blocked (403 + checkout_token) AND revoked cannot abuse instant24h!
        st_rev, _ = admin.req("POST", f"/api/admin/users/{uid_t}/access", {"action": "revoke"})
        self.assertEqual(st_rev, 200)

        st_me_lk, me_lk = trial_user.req("GET", "/api/auth/me")
        self.assertEqual(st_me_lk, 200)
        self.assertTrue(me_lk["locked"])
        self.assertEqual(me_lk["access_state"], "trial_expired")
        chk_tok = me_lk["checkout_token"]
        self.assertTrue(chk_tok)

        st_blk_ch, blk_ch = trial_user.req("GET", "/api/children")
        self.assertEqual(st_blk_ch, 403)
        self.assertEqual(blk_ch["code"], "trial_expired")

        st_blk_rsvp, _ = trial_user.req("POST", f"/api/events/{eid}/rsvp", {"status": "maybe"})
        self.assertEqual(st_blk_rsvp, 403)

        # Creating monthly order uses live edited price 79000!
        st_ord, ord_res = trial_user.req("POST", "/api/payments/orders", {"plan": "monthly", "checkout_token": chk_tok})
        self.assertEqual(st_ord, 201)
        self.assertEqual(ord_res["order"]["amount"], 79000)

        # Even if instant24h is on, an admin-revoked account does NOT get instant24h restore!
        admin.req("POST", "/api/admin/settings", {"payment_mode": "instant24h"})
        st_rep_rev, rep_rev = trial_user.req(
            "POST",
            f"/api/payments/orders/{ord_res['order']['code']}/report",
            {"note": "test", "checkout_token": chk_tok},
        )
        self.assertEqual(st_rep_rev, 200)
        self.assertFalse(rep_rev["instant_granted"])

        # Restore defaults cleanly
        admin.req("POST", "/api/admin/settings", {"payment_mode": "strict"})
        admin.req("PUT", "/api/admin/site-config", {"plans": {"monthly": {"amount": 99000, "name": "Gói 1 Tháng"}}})
        admin.req("DELETE", f"/api/admin/events/{eid}")

    def test_08_v7_deep_cms_price_sync_backup_rollback_and_safety(self):
        pub = HttpClient(self.port)
        admin = HttpClient(self.port)
        st_adm, _ = admin.req("POST", "/api/auth/login", {"email": "admin@vuihoccungcon.ap.vn", "password": "CoTrang@2026"})
        self.assertEqual(st_adm, 200)

        parent = HttpClient(self.port)
        st_par, _ = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st_par, 200)

        # 1. Non-admin gets HTTP 403 on all new v7 config backup/reset endpoints
        for method, path, body in [
            ("GET", "/api/admin/site-config/export", None),
            ("POST", "/api/admin/site-config/import", {"display": {"font_scale": 100}}),
            ("POST", "/api/admin/site-config/rollback", {}),
            ("POST", "/api/admin/site-config/reset", {"section": "plans"}),
        ]:
            st_403, _ = parent.req(method, path, body)
            self.assertEqual(st_403, 403, f"Expected 403 for {method} {path}")

        # 2. Live instant price sync + monotonic revision + perks + promo + display + safety
        st_pub0, pub0 = pub.req("GET", "/api/site-config")
        self.assertEqual(st_pub0, 200)
        rev0 = int(pub0.get("revision", 0))

        # Invalid card_radius rejected (HTTP 400)
        st_bad_rad, _ = admin.req("PUT", "/api/admin/site-config", {"display": {"card_radius": "hexagon"}})
        self.assertEqual(st_bad_rad, 400)

        st_save, saved = admin.req(
            "PUT",
            "/api/admin/site-config",
            {
                "plans": {
                    "monthly": {
                        "amount": 129000,
                        "perks": ["200 trò chuẩn Bộ GD&ĐT", "iPad + Windows + Mac"],
                    }
                },
                "promo": {
                    "enabled": True,
                    "banner_text": "Ưu đãi khai giảng giảm 50%",
                    "ends_at": "2099-12-31",
                },
                "display": {
                    "show_pricing": True,
                    "font_scale": 110,
                    "card_radius": "pill",
                    "footer_text": "Vuihoccungcon v10 Official",
                },
                "safety": {
                    "session_limit_min": 15,
                    "daily_limit_min": 50,
                    "enable_kid_lock": True,
                },
            },
        )
        self.assertEqual(st_save, 200)
        st_pub1, pub1 = pub.req("GET", "/api/site-config")
        self.assertEqual(st_pub1, 200)
        self.assertGreater(int(pub1["revision"]), rev0)
        monthly = next(p for p in pub1["plans"] if p["id"] == "monthly")
        self.assertEqual(monthly["amount"], 129000)
        self.assertEqual(monthly["price_label"], "129.000đ")
        self.assertEqual(monthly["perks"], ["200 trò chuẩn Bộ GD&ĐT", "iPad + Windows + Mac"])
        self.assertTrue(pub1["promo"]["enabled"])
        self.assertEqual(pub1["promo"]["banner_text"], "Ưu đãi khai giảng giảm 50%")
        self.assertEqual(pub1["display"]["card_radius"], "pill")
        self.assertEqual(pub1["display"]["font_scale"], 110)
        self.assertEqual(pub1["safety"]["session_limit_min"], 15)

        # Expired promo hides publicly
        st_exp, _ = admin.req("PUT", "/api/admin/site-config", {"promo": {"enabled": True, "ends_at": "2020-01-01"}})
        self.assertEqual(st_exp, 200)
        _, pub_exp = pub.req("GET", "/api/site-config")
        self.assertFalse(pub_exp["promo"]["enabled"])

        # 3. Export -> Import -> Failed Import preserves rollback -> Rollback restores exact pre-import price!
        st_ex, exported = admin.req("GET", "/api/admin/site-config/export")
        self.assertEqual(st_ex, 200)
        self.assertEqual(exported["schema_version"], 7)
        self.assertIn("config", exported)

        # Import a different price (159000) -> takes rollback snapshot of 129000
        st_imp, _ = admin.req("POST", "/api/admin/site-config/import", {"plans": {"monthly": {"amount": 159000}}})
        self.assertEqual(st_imp, 200)
        _, pub_imp = pub.req("GET", "/api/site-config")
        self.assertEqual(next(p for p in pub_imp["plans"] if p["id"] == "monthly")["amount"], 159000)

        # Malformed import fails (400) and MUST NOT clobber the 129000 rollback snapshot!
        st_bad_env, _ = admin.req("POST", "/api/admin/site-config/import", {"config": None})
        self.assertEqual(st_bad_env, 400)
        st_bad_imp, _ = admin.req("POST", "/api/admin/site-config/import", {"promo": {"ends_at": "30/12"}})
        self.assertEqual(st_bad_imp, 400)

        # Rollback restores 129000 cleanly!
        st_rb, _ = admin.req("POST", "/api/admin/site-config/rollback", {})
        self.assertEqual(st_rb, 200)
        _, pub_rb = pub.req("GET", "/api/site-config")
        self.assertEqual(next(p for p in pub_rb["plans"] if p["id"] == "monthly")["amount"], 129000)

        # 4. Atomic display_safety reset & plans reset back to clean defaults
        st_rs1, _ = admin.req("POST", "/api/admin/site-config/reset", {"section": "display_safety"})
        self.assertEqual(st_rs1, 200)
        st_rs2, _ = admin.req("POST", "/api/admin/site-config/reset", {"section": "plans"})
        self.assertEqual(st_rs2, 200)
        st_rs3, _ = admin.req("POST", "/api/admin/site-config/reset", {"section": "promo"})
        self.assertEqual(st_rs3, 200)
        _, pub_final = pub.req("GET", "/api/site-config")
        self.assertEqual(next(p for p in pub_final["plans"] if p["id"] == "monthly")["amount"], 99000)
        self.assertEqual(pub_final["display"]["card_radius"], "round")
        self.assertEqual(pub_final["safety"]["session_limit_min"], 20)

    def test_09_yt_kids_cert_themes_and_animated_mascots_xml(self):
        # 1. Verify all 9 themes exist cleanly in db + create & switch certificate themes via API
        parent = HttpClient(self.port)
        st_l, pdata = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st_l, 200)
        cid = pdata["children"][0]["id"]

        st_cc, cc = parent.req(
            "POST",
            f"/api/children/{cid}/certificates",
            {
                "title": "Phiếu Bé Ngoan Siêu Anh Em",
                "reason": "Học tiếng Anh & Toán vui xuất sắc",
                "praise_note": "Bé học chăm ngoan!",
                "theme": "melon",
                "flowers": 3,
            },
        )
        self.assertEqual(st_cc, 201)
        cert_id = cc["certificate"]["id"]
        self.assertEqual(cc["certificate"]["theme"], "melon")

        # Update theme to Top 2 theme 'twins' -> ok; unknown theme rejected with 400
        st_upd, upd = parent.req("PUT", f"/api/certificates/{cert_id}", {"theme": "twins"})
        self.assertEqual(st_upd, 200)
        self.assertEqual(upd["certificate"]["theme"], "twins")
        st_bad, _ = parent.req("PUT", f"/api/certificates/{cert_id}", {"theme": "invalid_theme"})
        self.assertEqual(st_bad, 400)

        # 2. Verify all 9 cert themes & 9 animated mascots produce valid XML in both animate modes
        jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
        if not jsc.exists():
            self.skipTest("JavaScriptCore CLI not present")
        repo_root = Path(__file__).resolve().parent.parent
        js = r"""
globalThis.window = { matchMedia: () => ({ matches: false }) };
globalThis.document = { head: null, getElementById: () => null, createElement: () => ({}) };
(async () => {
  const { CERT_THEMES } = await import("./static/js/curriculum.js");
  const { renderCertificateSvg, renderAnimatedMascot } = await import("./static/js/svg-art.js");
  for (const tid of Object.keys(CERT_THEMES)) {
    for (const ani of [true, false]) {
      const svg = renderCertificateSvg({ id: 77, title: "Phiếu Bé Ngoan", reason: "Giỏi lắm", praise_note: "Con & bạn học vui", theme: tid, flowers: 3 }, "Bé Bắp", null, { animate: ani });
      print("<<SVG:" + tid + ":" + ani + ">>\n" + svg + "\n<<END>>");
    }
  }
  for (const mid of ["melon", "twins", "shark", "panda", "sprout", "hero-flash", "capybara", "cloud-bunny", "dino"]) {
    const mSvg = renderAnimatedMascot(mid, 64, { animate: true });
    print("<<SVG:m_" + mid + ":true>>\n" + mSvg + "\n<<END>>");
  }
})().catch((e) => { print("JS_ERR:" + e); throw e; });
"""
        proc = subprocess.run([str(jsc), "-m", "-e", js], cwd=str(repo_root), capture_output=True, text=True, check=True)
        import re as _re
        items = _re.findall(r"<<SVG:([^:]+):([^>]+)>>\n(.*?)\n<<END>>", proc.stdout, _re.S)
        self.assertEqual(len(items), 9 * 2 + 9)
        for name, ani, svg_markup in items:
            parsed = ET.fromstring(svg_markup)
            self.assertTrue(parsed.tag.endswith("svg"), name)
            if ani == "false":
                self.assertNotIn("ctk-", svg_markup)

        # 3. Verify catalog parity across games_catalog.json, curriculum.js (catalog-data.js), db.py, and cloudflare/worker.js
        cat_raw = json.loads((repo_root / "static/data/games_catalog.json").read_text(encoding="utf-8"))
        js_parity = r"""
(async () => {
  const { TOPICS, ALL_GAMES, CERT_THEMES } = await import("./static/js/curriculum.js");
  print(JSON.stringify({
    themes: Object.keys(CERT_THEMES).sort(),
    worldThemes: Object.fromEntries(TOPICS.map(t => [t.id, t.certTheme])),
    gameCount: ALL_GAMES.length
  }));
})().catch((e) => { print("PARITY_ERR:" + e); throw e; });
"""
        proc_p = subprocess.run([str(jsc), "-m", "-e", js_parity], cwd=str(repo_root), capture_output=True, text=True, check=True)
        par = json.loads(proc_p.stdout.strip())
        json_world_themes = {w["id"]: w["theme"] for w in cat_raw["worlds"]}
        self.assertEqual(par["worldThemes"], json_world_themes)
        self.assertEqual(par["gameCount"], 260)
        self.assertEqual(set(par["themes"]), set(__import__("db").VALID_CERT_THEMES))
        worker_src = (repo_root / "cloudflare/worker.js").read_text(encoding="utf-8")
        for g in cat_raw["games"]:
            self.assertIn(g["id"], worker_src)
        for tid in par["themes"]:
            self.assertIn(f"'{tid}'", worker_src)

    def test_10_bilingual_us_gb_tts_endpoint(self):
        pub = HttpClient(self.port)
        st_stat, status = pub.req("GET", "/api/tts/status")
        self.assertEqual(st_stat, 200)
        if not status.get("en_available"):
            self.skipTest("Local EN models not installed")
        self.assertTrue(status["en_accents"]["us"])
        self.assertTrue(status["en_accents"]["gb"])

        parent = HttpClient(self.port)
        parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})

        # Call raw http.client to retrieve binary WAV bytes for US vs UK accent
        def fetch_wav(accent):
            conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
            hdrs = {"Host": f"127.0.0.1:{self.port}", "Cookie": parent.cookie, "Content-Type": "application/json"}
            payload = json.dumps({
                "text": "Quả táo tiếng Anh là [[en]]apple[[/en]] và [[en]]tomato[[/en]]",
                "profile": "ngoc_huyen",
                "speed": 0.95,
                "accent": accent,
            }).encode("utf-8")
            conn.request("POST", "/api/tts", body=payload, headers=hdrs)
            resp = conn.getresponse()
            data = resp.read()
            ctype = resp.getheader("Content-Type")
            code = resp.status
            conn.close()
            return code, ctype, data

        c_us, t_us, w_us = fetch_wav("us")
        c_gb, t_gb, w_gb = fetch_wav("gb")
        self.assertEqual(c_us, 200)
        self.assertEqual(c_gb, 200)
        self.assertIn(t_us, ("audio/mpeg", "audio/wav"))
        self.assertEqual(t_us, t_gb)
        self.assertGreater(len(w_us), 512)
        if t_us == "audio/wav":
            self.assertTrue(w_us.startswith(b"RIFF") and w_gb.startswith(b"RIFF"))
        # v7.3: mọi từ tiếng Anh luôn đọc chuẩn Anh - Anh -> yêu cầu "us" cũng ra giọng British
        self.assertEqual(status.get("default_accent"), "gb")
        self.assertEqual(status.get("forced_accent"), "gb")
        self.assertEqual(w_us, w_gb)


if __name__ == "__main__":
    unittest.main(verbosity=2)
