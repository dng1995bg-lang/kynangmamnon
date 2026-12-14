#!/usr/bin/env python3
"""
Vườn Toán Bé Ngoan — Zero-Dependency Hugging Face Spaces (Docker) 24/7 Deployer.

Deploys the complete Python backend + ALL 6 FREE Vietnamese Neural AI Voices +
30 hands-free Cô Trang camera games to Hugging Face Spaces (FREE 2 vCPU / 16GB RAM)
so the website runs 24/7 even when the user's Mac is powered off!

Usage:
  HF_TOKEN="hf_..." python3 huggingface/deploy_hf.py
"""

from __future__ import annotations

import getpass
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent
HF_DIR = BASE_DIR / "huggingface"
SPACE_NAME = os.environ.get("HF_SPACE_NAME", "vuon-toan-be-ngoan")
HF_API = "https://huggingface.co/api"


def hf_request(
    method: str,
    path: str,
    token: str,
    json_body: Optional[Dict[str, Any]] = None,
    allow_statuses: Tuple[int, ...] = (),
) -> Tuple[int, Dict[str, Any]]:
    url = f"{HF_API}{path}"
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    data = None
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.getcode(), json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"error": raw[:300]}
        if e.code in allow_statuses:
            return e.code, parsed
        raise RuntimeError(f"Hugging Face API {method} {path} -> HTTP {e.code}: {parsed}")


def get_username(token: str) -> str:
    _, info = hf_request("GET", "/whoami-v2", token)
    name = info.get("name")
    if not name:
        raise RuntimeError("Token không hợp lệ hoặc không đọc được tên tài khoản Hugging Face.")
    print(f"✅ Tài khoản Hugging Face: {name}")
    return str(name)


def ensure_space(token: str, username: str) -> str:
    st, data = hf_request(
        "POST",
        "/repos/create",
        token,
        json_body={
            "type": "space",
            "name": SPACE_NAME,
            "sdk": "docker",
            "private": False,
        },
        allow_statuses=(409,),
    )
    repo_id = f"{username}/{SPACE_NAME}"
    if st == 409:
        print(f"✅ Dùng lại Space đã có: https://huggingface.co/spaces/{repo_id}")
    else:
        print(f"✅ Đã tạo Space 24/7 mới (miễn phí 16GB RAM): https://huggingface.co/spaces/{repo_id}")
    return repo_id


def push_space_repo(token: str, username: str, repo_id: str) -> None:
    tmp_dir = Path(tempfile.mkdtemp(prefix="vtbn_hf_stage_"))
    askpass_path = tmp_dir / "_askpass.sh"
    stage_dir = tmp_dir / "repo"
    stage_dir.mkdir(parents=True, exist_ok=True)
    try:
        # Copy strictly deployable application files (models download inside HF cloud at 10 Gbps!)
        shutil.copy2(HF_DIR / "Dockerfile", stage_dir / "Dockerfile")
        shutil.copy2(HF_DIR / "SPACE_README.md", stage_dir / "README.md")
        (stage_dir / "huggingface").mkdir(exist_ok=True)
        shutil.copy2(HF_DIR / "prepare_models.py", stage_dir / "huggingface" / "prepare_models.py")
        for fname in ("db.py", "support_store.py", "vbee_tts.py", "server.py", "prewarm_tts.py"):
            shutil.copy2(BASE_DIR / fname, stage_dir / fname)
        shutil.copytree(BASE_DIR / "static", stage_dir / "static")

        # Create secure temporary GIT_ASKPASS helper (never writes token to git config or logs)
        askpass_path.write_text(
            "#!/bin/sh\n"
            'case "$1" in\n'
            '  *Username*) printf "%s\\n" "$VTBN_HF_USER" ;;\n'
            '  *) printf "%s\\n" "$VTBN_HF_TOK" ;;\n'
            "esac\n",
            encoding="utf-8",
        )
        os.chmod(askpass_path, stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)

        env = os.environ.copy()
        env["GIT_ASKPASS"] = str(askpass_path)
        env["GIT_TERMINAL_PROMPT"] = "0"
        env["VTBN_HF_USER"] = username
        env["VTBN_HF_TOK"] = token

        def run_git(*args: str) -> None:
            proc = subprocess.run(
                ["git", *args],
                cwd=str(stage_dir),
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                timeout=90,
            )
            if proc.returncode != 0:
                err_txt = (proc.stderr or proc.stdout).replace(token, "***")
                raise RuntimeError(f"git {' '.join(args)} failed: {err_txt[:400]}")

        print("📦 Đang đóng gói mã nguồn (30 trò chơi Cô Trang + bộ cấu hình 6 giọng AI)...")
        run_git("init", "-b", "main")
        run_git("config", "user.name", "Vuon Toan Deployer")
        run_git("config", "user.email", "deploy@vuontoan.local")
        run_git("add", ".")
        run_git("commit", "-m", "Deploy Vuon Toan Be Ngoan (30 games + 6 free Vietnamese AI voices)")
        remote_url = f"https://huggingface.co/spaces/{repo_id}"
        run_git("remote", "add", "origin", remote_url)
        print("🚀 Đang đẩy lên máy chủ Hugging Face Spaces...")
        run_git("push", "--force", "origin", "main")
        print("✅ Đã đẩy mã nguồn thành công! Hugging Face đang tự động dựng máy chủ & tải 6 giọng AI...")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def wait_for_running(token: str, repo_id: str, timeout_sec: int = 240) -> str:
    deadline = time.monotonic() + timeout_sec
    last_stage = ""
    while time.monotonic() < deadline:
        st, data = hf_request("GET", f"/spaces/{repo_id}", token, allow_statuses=(404, 500, 502, 503))
        if st == 200:
            stage = str((data.get("runtime") or {}).get("stage") or "UNKNOWN")
            if stage != last_stage:
                print(f"   • Trạng thái máy chủ Hugging Face: {stage}", flush=True)
                last_stage = stage
            if stage == "RUNNING":
                return stage
            if stage in ("BUILD_ERROR", "RUNTIME_ERROR", "CONFIG_ERROR"):
                err_msg = (data.get("runtime") or {}).get("errorMessage") or ""
                raise RuntimeError(f"Hugging Face build/runtime lỗi ({stage}): {err_msg}")
        time.sleep(6)
    return last_stage or "BUILDING"


def main() -> int:
    token = os.environ.get("HF_TOKEN", "").strip()
    if not token:
        print("🌸 TRIỂN KHAI VƯỜN TOÁN BÉ NGOAN + 6 GIỌNG AI LÊN HUGGING FACE SPACES 24/7 (MIỄN PHÍ)")
        print("   Lấy Access Token quyền Write tại: https://huggingface.co/settings/tokens/new?tokenType=write\n")
        token = getpass.getpass("🔑 Dán Hugging Face Write Token (ẩn khi nhập) rồi nhấn Enter: ").strip()
    if not token or not token.startswith("hf_"):
        print("❌ Token chưa đúng định dạng (Hugging Face Token bắt đầu bằng 'hf_...').")
        return 1

    try:
        username = get_username(token)
        repo_id = ensure_space(token, username)
        push_space_repo(token, username, repo_id)

        slug_user = username.lower().replace("_", "-")
        slug_space = SPACE_NAME.lower().replace("_", "-")
        direct_url = f"https://{slug_user}-{slug_space}.hf.space"
        space_url = f"https://huggingface.co/spaces/{repo_id}"

        print("\n⏳ Đang chờ Hugging Face dựng Docker & tải 6 giọng AI tiếng Việt (~1–2 phút)...")
        stage = wait_for_running(token, repo_id, timeout_sec=240)

        print("\n🎉 ====================================================")
        print(f"🌍 TRANG WEB 24/7 (ĐỦ 6 GIỌNG AI + CAMERA, TẮT MAC VẪN CHẠY):")
        print(f"👉 Link trực tiếp toàn màn hình (KHUYÊN DÙNG): {direct_url}")
        print(f"👉 Trang quản lý Space: {space_url}")
        print(f"📊 Trạng thái hiện tại: {stage}")
        print("🔐 Phụ huynh mẫu: phuhuynh@vuontoan.vn / 123456")
        print("🔐 Giáo viên mẫu: giaovien@vuontoan.vn / 123456")
        print("==================================================== 🎉\n")
        return 0
    except Exception as err:
        print(f"\n❌ Lỗi triển khai Hugging Face: {err}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
