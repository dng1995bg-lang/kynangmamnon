"""Comprehensive RBAC, scheduling, privacy, and live classroom integration tests for v13.0."""

from __future__ import annotations

import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from db import Database
from server import AppHTTPServer, RequestHandler


class ClassroomRBACTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "test_classroom.db"
        self.db = Database(db_path=self.db_path)
        self.server = AppHTTPServer(("127.0.0.1", 0), RequestHandler, db=self.db)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def _req(
        self,
        method: str,
        path: str,
        body: dict | None = None,
        cookie: str = "",
    ) -> tuple[int, dict, str]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        headers = {
            "Origin": f"http://127.0.0.1:{self.port}",
            "Host": f"127.0.0.1:{self.port}",
        }
        if cookie:
            headers["Cookie"] = cookie
        raw = None
        if body is not None:
            raw = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
            headers["Content-Length"] = str(len(raw))
        conn.request(method, path, body=raw, headers=headers)
        resp = conn.getresponse()
        data = resp.read().decode("utf-8")
        new_cookie = ""
        for k, v in resp.getheaders():
            if k.lower() == "set-cookie" and "vtbn_session=" in v:
                new_cookie = v.split(";", 1)[0]
        conn.close()
        try:
            parsed = json.loads(data) if data else {}
        except Exception:
            parsed = {"raw": data}
        return resp.status, parsed, new_cookie

    def _login(self, email: str, password: str) -> tuple[int, dict, str]:
        return self._req("POST", "/api/auth/login", {"email": email, "password": password})

    def test_full_classroom_rbac_schedule_and_lockout(self) -> None:
        # 1. Login Super Admin
        st, _, admin_cookie = self._login("admin@vuihoccungcon.ap.vn", "CoTrang@2026")
        self.assertEqual(st, 200)
        self.assertTrue(admin_cookie)

        # 2. Public signup cannot self-escalate to teacher!
        st, reg_data, stu1_cookie = self._req(
            "POST",
            "/api/auth/register",
            {
                "email": "phuhuynh1@example.com",
                "password": "Password123",
                "full_name": "Mẹ Bé Bơ",
                "role": "teacher",
                "child_name": "Bé Bơ",
                "child_age": 4,
            },
        )
        self.assertEqual(st, 201)
        self.assertEqual(reg_data["user"]["role"], "parent")
        stu1_id = reg_data["user"]["id"]

        # Register unenrolled Student 2
        st, reg2, stu2_cookie = self._req(
            "POST",
            "/api/auth/register",
            {
                "email": "phuhuynh2@example.com",
                "password": "Password123",
                "full_name": "Bố Bé Sóc",
                "child_name": "Bé Sóc",
                "child_age": 5,
            },
        )
        self.assertEqual(st, 201)
        stu2_id = reg2["user"]["id"]

        # 3. Admin creates Teacher A (Cô Lan) and Teacher B (Cô Hương)
        st, t1_res, _ = self._req(
            "POST",
            "/api/admin/teachers",
            {
                "full_name": "Cô Lan Anh",
                "email": "colan@vuihoccungcon.ap.vn",
                "phone": "0901111222",
                "specialty": "Toán tư duy",
                "password": "TeacherA@123",
            },
            cookie=admin_cookie,
        )
        self.assertEqual(st, 201)
        t1_id = t1_res["teacher"]["id"]

        st, t2_res, _ = self._req(
            "POST",
            "/api/admin/teachers",
            {
                "full_name": "Cô Hương Giang",
                "email": "cohuong@vuihoccungcon.ap.vn",
                "password": "TeacherB@123",
            },
            cookie=admin_cookie,
        )
        self.assertEqual(st, 201)
        t2_id = t2_res["teacher"]["id"]

        # Teachers log in cleanly and bypass customer paywall
        st, t1_login, t1_cookie = self._login("colan@vuihoccungcon.ap.vn", "TeacherA@123")
        self.assertEqual(st, 200)
        self.assertEqual(t1_login["user"]["role"], "teacher")
        st, _, t2_cookie = self._login("cohuong@vuihoccungcon.ap.vn", "TeacherB@123")
        self.assertEqual(st, 200)

        # 4. Strict Admin Isolation: Teacher A gets 403 on ALL admin endpoints!
        for method, path, payload in [
            ("GET", "/api/admin/users", None),
            ("GET", "/api/admin/teachers", None),
            ("GET", "/api/admin/classes", None),
            ("GET", "/api/admin/site-config", None),
            ("GET", "/api/admin/payments", None),
            ("GET", "/api/admin/promos", None),
            ("GET", "/api/admin/messages", None),
            ("POST", "/api/admin/teachers", {"full_name": "Fake", "email": "fake@test.vn", "password": "Password1"}),
            ("POST", "/api/admin/classes", {"name": "Hack Class", "teacher_id": t1_id}),
        ]:
            code, _, _ = self._req(method, path, payload, cookie=t1_cookie)
            self.assertEqual(code, 403, f"Teacher must get 403 on {method} {path}, got {code}")

        # 5. Admin creates Class 1 (Teacher A) & Class 2 (Teacher B)
        st, c1_res, _ = self._req(
            "POST",
            "/api/admin/classes",
            {
                "name": "Lớp Toán Tư Duy T2-T4",
                "teacher_id": t1_id,
                "subject": "Toán mầm non",
                "age_group": "4–5 tuổi",
                "provider": "vdo_room",
                "slots": [
                    {"weekday": 1, "start_time": "19:30", "duration_min": 45},
                    {"weekday": 3, "start_time": "19:30", "duration_min": 45},
                ],
            },
            cookie=admin_cookie,
        )
        self.assertEqual(st, 201)
        c1_id = c1_res["classroom"]["id"]

        # Teacher schedule conflict rejected (overlapping Monday 19:45 for Teacher A)
        st_conf, _, _ = self._req(
            "POST",
            "/api/admin/classes",
            {
                "name": "Lớp Trùng Giờ",
                "teacher_id": t1_id,
                "slots": [{"weekday": 1, "start_time": "19:45", "duration_min": 45}],
            },
            cookie=admin_cookie,
        )
        self.assertEqual(st_conf, 400)

        st, c2_res, _ = self._req(
            "POST",
            "/api/admin/classes",
            {
                "name": "Lớp Tiếng Anh Cô Hương",
                "teacher_id": t2_id,
                "provider": "zoom",
                "external_url": "https://zoom.us/j/123456789",
                "passcode": "888999",
                "slots": [{"weekday": 2, "start_time": "20:00", "duration_min": 45}],
            },
            cookie=admin_cookie,
        )
        self.assertEqual(st, 201)
        c2_id = c2_res["classroom"]["id"]

        # 6. Cross-Teacher Isolation (IDOR -> 404!)
        st, t1_list, _ = self._req("GET", "/api/teacher/classes", cookie=t1_cookie)
        self.assertEqual(st, 200)
        self.assertEqual([c["id"] for c in t1_list["classes"]], [c1_id])

        st, _, _ = self._req("GET", f"/api/teacher/classes/{c2_id}", cookie=t1_cookie)
        self.assertEqual(st, 404)
        st, _, _ = self._req("POST", f"/api/teacher/classes/{c2_id}/live", {"action": "open"}, cookie=t1_cookie)
        self.assertEqual(st, 404)
        st, _, _ = self._req("PUT", f"/api/teacher/classes/{c2_id}/room", {"provider": "vdo_room"}, cookie=t1_cookie)
        self.assertEqual(st, 404)

        # Reject unsafe javascript: URL
        st, _, _ = self._req(
            "PUT",
            f"/api/teacher/classes/{c1_id}/room",
            {"provider": "link", "external_url": "javascript:alert(1)"},
            cookie=t1_cookie,
        )
        self.assertEqual(st, 400)

        # 7. Admin enrolls Student 1 into Class 1 & sets per-account custom Mon + Tue 19:00–19:45 schedule
        st, _, _ = self._req("POST", f"/api/admin/classes/{c1_id}/students", {"user_id": stu1_id}, cookie=admin_cookie)
        self.assertEqual(st, 201)

        st, ov_res, _ = self._req(
            "PUT",
            f"/api/teacher/classes/{c1_id}/students/{stu1_id}/slots",
            {
                "slots": [
                    {"weekday": 1, "start_time": "19:00", "duration_min": 45},
                    {"weekday": 2, "start_time": "19:00", "duration_min": 45},
                ],
                "custom_note": "Bé Bơ học riêng tối Thứ 2 & Thứ 3",
            },
            cookie=t1_cookie,
        )
        self.assertEqual(st, 200)
        self.assertTrue(ov_res["has_override"])
        self.assertEqual([s["weekday"] for s in ov_res["slots"]], [1, 2])

        # Teacher cannot touch unenrolled Student 2
        st, _, _ = self._req(
            "POST",
            f"/api/teacher/classes/{c1_id}/attendance",
            {"user_id": stu2_id, "status": "present"},
            cookie=t1_cookie,
        )
        self.assertEqual(st, 404)

        # Privacy: Teacher roster must NOT expose student email or phone
        st, t1_det, _ = self._req("GET", f"/api/teacher/classes/{c1_id}", cookie=t1_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(len(t1_det["roster"]), 1)
        self.assertNotIn("email", t1_det["roster"][0])
        self.assertNotIn("phone", t1_det["roster"][0])
        self.assertEqual(t1_det["roster"][0]["full_name"], "Mẹ Bé Bơ")

        # 8. Student mine endpoint hides room secrets & join blocks when not live (409)
        st, mine, _ = self._req("GET", "/api/classroom/mine", cookie=stu1_cookie)
        self.assertEqual(st, 200)
        self.assertEqual(len(mine["classes"]), 1)
        self.assertFalse(mine["classes"][0]["is_live"])
        self.assertNotIn("passcode", mine["classes"][0])
        self.assertNotIn("external_url", mine["classes"][0])
        self.assertNotIn("room_slug", mine["classes"][0])
        self.assertEqual([s["weekday"] for s in mine["classes"][0]["slots"]], [1, 2])

        st, _, _ = self._req("GET", f"/api/classroom/{c1_id}/join", cookie=stu1_cookie)
        self.assertEqual(st, 409)
        # Unenrolled student 2 gets 403
        st, _, _ = self._req("GET", f"/api/classroom/{c1_id}/join", cookie=stu2_cookie)
        self.assertEqual(st, 403)

        # 9. Teacher opens live class -> Student 1 joins -> attendance auto-marked; teacher override persists
        st, open_res, _ = self._req("POST", f"/api/teacher/classes/{c1_id}/live", {"action": "open"}, cookie=t1_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(open_res["classroom"]["is_live"])

        st, join_res, _ = self._req("GET", f"/api/classroom/{c1_id}/join", cookie=stu1_cookie)
        self.assertEqual(st, 200)
        self.assertTrue(join_res["room"]["launch_url"].startswith("https://vdo.ninja/?room="))

        # Teacher manually marks 'late' & sends parent note
        st, _, _ = self._req(
            "POST",
            f"/api/teacher/classes/{c1_id}/attendance",
            {"user_id": stu1_id, "status": "late"},
            cookie=t1_cookie,
        )
        self.assertEqual(st, 200)
        # Re-joining must NOT overwrite teacher's manual mark
        st, _, _ = self._req("GET", f"/api/classroom/{c1_id}/join", cookie=stu1_cookie)
        self.assertEqual(st, 200)
        st, t1_det2, _ = self._req("GET", f"/api/teacher/classes/{c1_id}", cookie=t1_cookie)
        self.assertEqual(t1_det2["roster"][0]["today_attendance"]["status"], "late")

        st, _, _ = self._req(
            "POST",
            f"/api/teacher/classes/{c1_id}/notes",
            {"user_id": stu1_id, "note": "Bé Bơ hôm nay tập trung giơ tay rất ngoan!"},
            cookie=t1_cookie,
        )
        self.assertEqual(st, 201)
        st, mine2, _ = self._req("GET", "/api/classroom/mine", cookie=stu1_cookie)
        self.assertTrue(any("Bé Bơ hôm nay" in n["note"] for n in mine2["notes"]))

        # 10. Suspending Teacher A immediately closes live rooms AND invalidates session!
        st, _, _ = self._req(
            "PUT",
            f"/api/admin/teachers/{t1_id}",
            {"action": "lock"},
            cookie=admin_cookie,
        )
        self.assertEqual(st, 200)

        # Teacher A's existing session is immediately revoked (401)
        st, _, _ = self._req("GET", "/api/teacher/classes", cookie=t1_cookie)
        self.assertEqual(st, 401)
        # Live room was auto-closed so Student 1 cannot join (409)
        st, _, _ = self._req("GET", f"/api/classroom/{c1_id}/join", cookie=stu1_cookie)
        self.assertEqual(st, 409)


if __name__ == "__main__":
    unittest.main()
