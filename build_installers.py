#!/usr/bin/env python3
"""Build genuine cross-platform installers & app icons for Vuihoccungcon (vuihoccungcon.ap.vn):
  - High-res PNG icons (512, 192, 180, 256, 64, 32) -> static/icons/
  - MacBook native WKWebView app (Vuihoccungcon.app)-> static/downloads/Vuihoccungcon-Mac.zip & installers/
  - Windows 10/11 1-click installer + .ico          -> static/downloads/Vuihoccungcon-Windows.zip & installers/
  - iPhone & iPad Apple WebClip profile             -> static/downloads/Vuihoccungcon-iPhone-iPad.mobileconfig & installers/
  - Android / iOS Capacitor & TWA build templates   -> mobile_project/
"""

from __future__ import annotations

import base64
import json
import os
import plistlib
import shutil
import struct
import subprocess
import tempfile
import uuid
import zipfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
ICONS_DIR = STATIC_DIR / "icons"
DOWNLOADS_DIR = STATIC_DIR / "downloads"
INSTALLERS_DIR = BASE_DIR / "installers"
MOBILE_DIR = BASE_DIR / "mobile_project"
APP_URL = os.environ.get("APP_PUBLIC_URL", "https://vuihoccungcon.ap.vn").rstrip("/")


ICON_SWIFT = r"""
import AppKit
import CoreGraphics
import Foundation

func drawIcon(size: Int, outPath: String) throws {
    let s = CGFloat(size)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
        space: colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        throw NSError(domain: "Icon", code: 1)
    }

    // Flip to top-left origin
    ctx.translateBy(x: 0, y: s)
    ctx.scaleBy(x: 1, y: -1)

    // Rounded sky-to-pink cheerful gradient background
    let radius = s * 0.22
    let bgRect = CGRect(x: 0, y: 0, width: s, height: s)
    let bgPath = CGPath(roundedRect: bgRect, cornerWidth: radius, cornerHeight: radius, transform: nil)
    ctx.saveGState()
    ctx.addPath(bgPath)
    ctx.clip()
    let colors = [
        CGColor(red: 0.22, green: 0.74, blue: 0.97, alpha: 1.0),
        CGColor(red: 0.45, green: 0.85, blue: 0.99, alpha: 1.0),
        CGColor(red: 1.00, green: 0.88, blue: 0.94, alpha: 1.0),
    ] as CFArray
    let grad = CGGradient(colorsSpace: colorSpace, colors: colors, locations: [0.0, 0.58, 1.0])!
    ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: 0), end: CGPoint(x: s, y: s), options: [])

    // Soft glowing sun circle at top-right
    ctx.setFillColor(CGColor(red: 1.0, green: 0.85, blue: 0.24, alpha: 0.95))
    ctx.fillEllipse(in: CGRect(x: s * 0.70, y: s * 0.08, width: s * 0.20, height: s * 0.20))

    // White center badge circle
    ctx.setFillColor(CGColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 0.96))
    ctx.fillEllipse(in: CGRect(x: s * 0.14, y: s * 0.14, width: s * 0.72, height: s * 0.72))
    ctx.setStrokeColor(CGColor(red: 1.0, green: 0.42, blue: 0.62, alpha: 1.0))
    ctx.setLineWidth(s * 0.032)
    ctx.strokeEllipse(in: CGRect(x: s * 0.14, y: s * 0.14, width: s * 0.72, height: s * 0.72))

    // Cute Teacher Cô Trang character inside badge
    // Hair bun + hair
    ctx.setFillColor(CGColor(red: 0.20, green: 0.16, blue: 0.22, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.41, y: s * 0.19, width: s * 0.18, height: s * 0.13))
    ctx.fillEllipse(in: CGRect(x: s * 0.29, y: s * 0.25, width: s * 0.42, height: s * 0.34))

    // Pink flower ribbon on hair
    ctx.setFillColor(CGColor(red: 0.96, green: 0.28, blue: 0.56, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.56, y: s * 0.23, width: s * 0.11, height: s * 0.11))
    ctx.setFillColor(CGColor(red: 1.0, green: 0.84, blue: 0.24, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.595, y: s * 0.265, width: s * 0.04, height: s * 0.04))

    // Pink Ao Dai shoulders
    ctx.setFillColor(CGColor(red: 0.98, green: 0.44, blue: 0.66, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.27, y: s * 0.59, width: s * 0.46, height: s * 0.30))

    // Warm smiling face
    ctx.setFillColor(CGColor(red: 1.0, green: 0.88, blue: 0.78, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.33, y: s * 0.31, width: s * 0.34, height: s * 0.32))

    // Bangs
    ctx.setFillColor(CGColor(red: 0.20, green: 0.16, blue: 0.22, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.33, y: s * 0.27, width: s * 0.22, height: s * 0.12))
    ctx.fillEllipse(in: CGRect(x: s * 0.46, y: s * 0.28, width: s * 0.21, height: s * 0.11))

    // Happy eyes
    ctx.setFillColor(CGColor(red: 0.14, green: 0.13, blue: 0.18, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.40, y: s * 0.44, width: s * 0.045, height: s * 0.045))
    ctx.fillEllipse(in: CGRect(x: s * 0.555, y: s * 0.44, width: s * 0.045, height: s * 0.045))

    // Rosy cheeks
    ctx.setFillColor(CGColor(red: 1.0, green: 0.56, blue: 0.68, alpha: 0.65))
    ctx.fillEllipse(in: CGRect(x: s * 0.355, y: s * 0.49, width: s * 0.065, height: s * 0.04))
    ctx.fillEllipse(in: CGRect(x: s * 0.58, y: s * 0.49, width: s * 0.065, height: s * 0.04))

    // Warm smile arc
    ctx.setStrokeColor(CGColor(red: 0.85, green: 0.22, blue: 0.40, alpha: 1.0))
    ctx.setLineWidth(s * 0.025)
    ctx.setLineCap(.round)
    ctx.move(to: CGPoint(x: s * 0.44, y: s * 0.53))
    ctx.addQuadCurve(to: CGPoint(x: s * 0.56, y: s * 0.53), control: CGPoint(x: s * 0.50, y: s * 0.595))
    ctx.strokePath()

    // Golden star at bottom-left
    ctx.setFillColor(CGColor(red: 1.0, green: 0.78, blue: 0.14, alpha: 1.0))
    ctx.fillEllipse(in: CGRect(x: s * 0.12, y: s * 0.74, width: s * 0.13, height: s * 0.13))
    ctx.restoreGState()

    guard let cgImg = ctx.makeImage() else { throw NSError(domain: "Icon", code: 2) }
    let rep = NSBitmapImageRep(cgImage: cgImg)
    guard let png = rep.representation(using: .png, properties: [:]) else { throw NSError(domain: "Icon", code: 3) }
    try png.write(to: URL(fileURLWithPath: outPath))
}

let args = CommandLine.arguments
let outDir = args[1]
for sz in [1024, 512, 256, 192, 180, 128, 64, 32, 16] {
    try drawIcon(size: sz, outPath: "\(outDir)/icon-\(sz).png")
}
"""


MAC_APP_SWIFT = r"""
import Cocoa
import WebKit

let targetURLString = "__APP_URL__"

class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let cfg = WKWebViewConfiguration()
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.allowsAirPlayForMediaPlayback = true
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true

        let rect = NSRect(x: 0, y: 0, width: 1240, height: 820)
        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Vuihoccungcon — Vui Học Cùng Con (2–5 Tuổi)"
        window.minSize = NSSize(width: 820, height: 600)
        window.center()

        webView = WKWebView(frame: rect, configuration: cfg)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 VuihoccungconMac/10.0"
        window.contentView = webView

        setupMenus()
        if let url = URL(string: targetURLString) {
            webView.load(URLRequest(url: url))
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func setupMenus() {
        let mainMenu = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Tải lại trang", action: #selector(reloadPage), keyEquivalent: "r")
        appMenu.addItem(withTitle: "Về trang chủ Vuihoccungcon", action: #selector(goHome), keyEquivalent: "h")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Thoát Vuihoccungcon", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)
        NSApp.mainMenu = mainMenu
    }

    @objc func reloadPage() { webView?.reload() }
    @objc func goHome() {
        if let url = URL(string: targetURLString) { webView?.load(URLRequest(url: url)) }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    @available(macOS 12.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        if origin.protocol == "https" && (origin.host == "vuihoccungcon.ap.vn" || origin.host == "www.vuihoccungcon.ap.vn") {
            decisionHandler(.grant)
        } else {
            decisionHandler(.prompt)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
"""


def build_ico(png_paths: list[tuple[int, Path]], out_ico: Path) -> None:
    """Create a valid multi-size Windows .ico embedding PNG frames (supported on Windows Vista/7/10/11)."""
    entries = []
    blobs = []
    offset = 6 + 16 * len(png_paths)
    for sz, path in png_paths:
        raw = path.read_bytes()
        w = 0 if sz >= 256 else sz
        h = 0 if sz >= 256 else sz
        entries.append(struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(raw), offset))
        blobs.append(raw)
        offset += len(raw)
    header = struct.pack("<HHH", 0, 1, len(png_paths))
    out_ico.write_bytes(header + b"".join(entries) + b"".join(blobs))


def build_icons(tmp_dir: Path) -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    swift_src = tmp_dir / "gen_icons.swift"
    swift_bin = tmp_dir / "gen_icons"
    swift_src.write_text(ICON_SWIFT, encoding="utf-8")
    subprocess.run(["swiftc", "-O", str(swift_src), "-o", str(swift_bin)], check=True)
    icon_out = tmp_dir / "pngs"
    icon_out.mkdir(exist_ok=True)
    subprocess.run([str(swift_bin), str(icon_out)], check=True)

    for name, src_sz in [
        ("icon-512.png", 512),
        ("icon-192.png", 192),
        ("apple-touch-icon-180.png", 180),
        ("favicon-64.png", 64),
    ]:
        shutil.copy2(icon_out / f"icon-{src_sz}.png", ICONS_DIR / name)
    print("✓ Generated crisp Retina PNG icons in static/icons/")


def build_mac_app(tmp_dir: Path) -> Path:
    icon_out = tmp_dir / "pngs"
    iconset = tmp_dir / "AppIcon.iconset"
    iconset.mkdir(exist_ok=True)
    mapping = [
        ("icon_16x16.png", 16), ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32), ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128), ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256), ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512), ("icon_512x512@2x.png", 1024),
    ]
    for fname, sz in mapping:
        shutil.copy2(icon_out / f"icon-{sz}.png", iconset / fname)
    icns_path = tmp_dir / "AppIcon.icns"
    subprocess.run(["iconutil", "-c", "icns", str(iconset), "-o", str(icns_path)], check=True)

    app_bundle = tmp_dir / "Vuihoccungcon.app"
    contents = app_bundle / "Contents"
    macos_dir = contents / "MacOS"
    res_dir = contents / "Resources"
    macos_dir.mkdir(parents=True, exist_ok=True)
    res_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(icns_path, res_dir / "AppIcon.icns")

    swift_src = tmp_dir / "mac_app.swift"
    swift_src.write_text(MAC_APP_SWIFT.replace("__APP_URL__", APP_URL), encoding="utf-8")
    bin_path = macos_dir / "Vuihoccungcon"
    subprocess.run(
        ["swiftc", "-O", "-framework", "Cocoa", "-framework", "WebKit", str(swift_src), "-o", str(bin_path)],
        check=True,
    )

    info_plist = {
        "CFBundleDevelopmentRegion": "vi",
        "CFBundleDisplayName": "Vuihoccungcon",
        "CFBundleExecutable": "Vuihoccungcon",
        "CFBundleIconFile": "AppIcon",
        "CFBundleIdentifier": "vn.vuihoccungcon.mac",
        "CFBundleInfoDictionaryVersion": "6.0",
        "CFBundleName": "Vuihoccungcon",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": "10.0",
        "CFBundleVersion": "10.0.0",
        "LSMinimumSystemVersion": "12.0",
        "NSHighResolutionCapable": True,
        "NSCameraUsageDescription": "Vuihoccungcon dùng camera để bé nghiêng đầu chọn đáp án.",
        "NSMicrophoneUsageDescription": "Vuihoccungcon dùng âm thanh để hỗ trợ học tập cho bé.",
    }
    with open(contents / "Info.plist", "wb") as f:
        plistlib.dump(info_plist, f)

    subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(app_bundle)], check=True)

    out_zip = DOWNLOADS_DIR / "Vuihoccungcon-Mac.zip"
    if out_zip.exists():
        out_zip.unlink()
    subprocess.run(
        ["ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", str(app_bundle), str(out_zip)],
        check=True,
    )
    shutil.copy2(out_zip, INSTALLERS_DIR / out_zip.name)
    print(f"✓ Built native macOS WKWebView App: {out_zip.name} ({out_zip.stat().st_size // 1024} KB)")
    return out_zip


def build_windows_installer(tmp_dir: Path) -> Path:
    icon_out = tmp_dir / "pngs"
    ico_path = tmp_dir / "Vuihoccungcon.ico"
    build_ico(
        [(256, icon_out / "icon-256.png"), (64, icon_out / "icon-64.png"), (32, icon_out / "icon-32.png")],
        ico_path,
    )

    bat_install = (
        "@echo off\r\n"
        "chcp 65001 >nul\r\n"
        "title Cai Dat Vuihoccungcon cho Windows\r\n"
        "echo ======================================================\r\n"
        "echo    CAI DAT UNG DUNG VUIHOCCUNGCON CHO WINDOWS 10 / 11\r\n"
        "echo ======================================================\r\n"
        "set \"APPDIR=%LOCALAPPDATA%\\Vuihoccungcon\"\r\n"
        "if not exist \"%APPDIR%\" mkdir \"%APPDIR%\"\r\n"
        "copy /Y \"%~dp0Vuihoccungcon.ico\" \"%APPDIR%\\Vuihoccungcon.ico\" >nul\r\n"
        "copy /Y \"%~dp0Go-Bo-Vuihoccungcon.bat\" \"%APPDIR%\\Go-Bo-Vuihoccungcon.bat\" >nul\r\n"
        f"set \"APPURL={APP_URL}\"\r\n"
        "set \"BROWSER=\"\r\n"
        "if exist \"%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe\" set \"BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe\"\r\n"
        "if \"%BROWSER%\"==\"\" if exist \"%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe\" set \"BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe\"\r\n"
        "if \"%BROWSER%\"==\"\" if exist \"%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe\" set \"BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe\"\r\n"
        "if \"%BROWSER%\"==\"\" if exist \"%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe\" set \"BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe\"\r\n"
        "if \"%BROWSER%\"==\"\" (\r\n"
        "  echo Khong tim thay Edge/Chrome, dang mo truc tiep tren trinh duyet mac dinh...\r\n"
        "  start \"\" \"%APPURL%\"\r\n"
        "  pause\r\n"
        "  exit /b 0\r\n"
        ")\r\n"
        "powershell -NoProfile -ExecutionPolicy Bypass -Command ^\r\n"
        "  \"$ws = New-Object -ComObject WScript.Shell; \" ^\r\n"
        "  \"$desk = [Environment]::GetFolderPath('Desktop'); \" ^\r\n"
        "  \"$start = [Environment]::GetFolderPath('Programs'); \" ^\r\n"
        "  \"foreach ($dir in @($desk, $start)) { \" ^\r\n"
        "  \"  $sc = $ws.CreateShortcut((Join-Path $dir 'Vuihoccungcon.lnk')); \" ^\r\n"
        "  \"  $sc.TargetPath = '%BROWSER%'; \" ^\r\n"
        f"  \"  $sc.Arguments = '--app={APP_URL} --window-size=1240,820'; \" ^\r\n"
        "  \"  $sc.IconLocation = '%APPDIR%\\Vuihoccungcon.ico,0'; \" ^\r\n"
        "  \"  $sc.Description = 'Vuihoccungcon - Vui Hoc Cung Con 2-5 Tuoi'; \" ^\r\n"
        "  \"  $sc.Save(); \" ^\r\n"
        "  \"}\"\r\n"
        "echo.\r\n"
        "echo [OK] Da cai dat xong bieu tuong Vuihoccungcon len Desktop va Start Menu!\r\n"
        "echo Dang mo ung dung Vuihoccungcon...\r\n"
        f"start \"\" \"%BROWSER%\" --app={APP_URL} --window-size=1240,820\r\n"
        "timeout /t 3 >nul\r\n"
    )

    bat_uninstall = (
        "@echo off\r\n"
        "chcp 65001 >nul\r\n"
        "powershell -NoProfile -Command \"Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vuihoccungcon.lnk'), (Join-Path ([Environment]::GetFolderPath('Programs')) 'Vuihoccungcon.lnk')\"\r\n"
        "echo Da go bo bieu tuong Vuihoccungcon!\r\n"
        "pause\r\n"
    )

    readme = (
        "HƯỚNG DẪN CÀI ĐẶT VUIHOCCUNGCON TRÊN WINDOWS 10 / 11\r\n"
        "=====================================================\r\n"
        "1. Giải nén file Vuihoccungcon-Windows.zip\r\n"
        "2. Nhấp đúp file: Cai-Dat-Vuihoccungcon.bat\r\n"
        "3. Ứng dụng Vuihoccungcon (có icon riêng, mở toàn màn hình không thanh trình duyệt)\r\n"
        "   sẽ tự xuất hiện trên màn hình Desktop và Start Menu!\r\n"
        "4. Muốn gỡ bỏ: nhấp đúp file Go-Bo-Vuihoccungcon.bat.\r\n"
    )

    out_zip = DOWNLOADS_DIR / "Vuihoccungcon-Windows.zip"
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("Vuihoccungcon-Windows/Cai-Dat-Vuihoccungcon.bat", bat_install.encode("utf-8"))
        zf.writestr("Vuihoccungcon-Windows/Go-Bo-Vuihoccungcon.bat", bat_uninstall.encode("utf-8"))
        zf.writestr("Vuihoccungcon-Windows/Huong-Dan-Cai-Dat.txt", readme.encode("utf-8-sig"))
        zf.write(ico_path, "Vuihoccungcon-Windows/Vuihoccungcon.ico")
    shutil.copy2(out_zip, INSTALLERS_DIR / out_zip.name)
    print(f"✓ Built Windows 1-Click Installer: {out_zip.name} ({out_zip.stat().st_size // 1024} KB)")
    return out_zip


def build_ios_mobileconfig(tmp_dir: Path) -> Path:
    icon_bytes = (ICONS_DIR / "apple-touch-icon-180.png").read_bytes()
    profile = {
        "PayloadContent": [
            {
                "FullScreen": True,
                "Icon": icon_bytes,
                "IgnoreManifestScope": False,
                "IsRemovable": True,
                "Label": "Vuihoccungcon",
                "PayloadDescription": "Cài ứng dụng Vuihoccungcon toàn màn hình lên iPhone và iPad.",
                "PayloadDisplayName": "Vuihoccungcon",
                "PayloadIdentifier": "vn.vuihoccungcon.webclip.v10",
                "PayloadType": "com.apple.webClip.managed",
                "PayloadUUID": "7E3C12A1-4429-4A88-9F10-112233445599",
                "PayloadVersion": 1,
                "Precomposed": True,
                "URL": f"{APP_URL}/",
            }
        ],
        "PayloadDescription": "Hồ sơ cài biểu tượng ứng dụng Vuihoccungcon (230 trò chơi, 6 giọng AI) lên màn hình chính iPhone / iPad.",
        "PayloadDisplayName": "Vuihoccungcon App (iPhone & iPad)",
        "PayloadIdentifier": "vn.vuihoccungcon.profile.v10",
        "PayloadOrganization": "Vuihoccungcon",
        "PayloadRemovalDisallowed": False,
        "PayloadType": "Configuration",
        "PayloadUUID": "A1B2C3D4-5566-4777-8899-AABBCCDDEE99",
        "PayloadVersion": 1,
    }
    out_cfg = DOWNLOADS_DIR / "Vuihoccungcon-iPhone-iPad.mobileconfig"
    with open(out_cfg, "wb") as f:
        plistlib.dump(profile, f)
    shutil.copy2(out_cfg, INSTALLERS_DIR / out_cfg.name)
    print(f"✓ Built Apple iPhone/iPad WebClip profile: {out_cfg.name} ({out_cfg.stat().st_size // 1024} KB)")
    return out_cfg


def build_mobile_project_templates() -> None:
    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    cap_cfg = {
        "appId": "vn.vuihoccungcon.app",
        "appName": "Vuihoccungcon",
        "webDir": "../static",
        "server": {"url": APP_URL, "cleartext": False},
        "ios": {"contentInset": "automatic"},
        "android": {"allowMixedContent": False},
    }
    (MOBILE_DIR / "capacitor.config.json").write_text(
        json.dumps(cap_cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    twa_cfg = {
        "packageId": "vn.vuihoccungcon.twa",
        "host": APP_URL.replace("https://", "").replace("http://", ""),
        "name": "Vuihoccungcon",
        "launcherName": "Vuihoccungcon",
        "display": "standalone",
        "themeColor": "#38BDF8",
        "backgroundColor": "#F0F9FF",
        "startUrl": "/",
        "iconUrl": f"{APP_URL}/icons/icon-512.png",
        "maskableIconUrl": f"{APP_URL}/icons/icon-512.png",
    }
    (MOBILE_DIR / "twa-manifest.json").write_text(
        json.dumps(twa_cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    guide = f"""# Đóng gói file .APK (Android CH Play) & .IPA (iPhone/iPad App Store) cho Vuihoccungcon

Trang web **Vuihoccungcon** ({APP_URL}) đã tích hợp sẵn **PWA App + File cài đặt trực tiếp**:
- **Android:** Mở {APP_URL} bằng Chrome → bấm nút **📲 Cài App** ngay trên trang (cài thành WebAPK như app thật trong 3 giây, không bị cảnh báo nguồn lạ).
- **iPhone / iPad:** Tải file `Vuihoccungcon-iPhone-iPad.mobileconfig` (hoặc bấm Chia sẻ → Thêm vào MH chính trong Safari).
- **MacBook:** Giải nén `Vuihoccungcon-Mac.zip` và kéo `Vuihoccungcon.app` vào thư mục Applications.
- **Windows:** Giải nén `Vuihoccungcon-Windows.zip` và nhấp đúp `Cai-Dat-Vuihoccungcon.bat`.

## Khi bạn muốn đưa lên Google Play (.AAB/.APK) hoặc Apple App Store (.IPA)
1. **Android (.APK / .AAB) bằng Bubblewrap (miễn phí, cần cài Node.js + Java JDK + Android SDK):**
   ```bash
   npx @bubblewrap/cli init --manifest {APP_URL}/manifest.webmanifest
   npx @bubblewrap/cli build
   ```
2. **iPhone/iPad (.IPA) bằng Capacitor + Xcode (cần tài khoản Apple Developer 99 USD/năm để ký số lên App Store):**
   ```bash
   npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
   npx cap add ios && npx cap add android && npx cap open ios
   ```
"""
    (MOBILE_DIR / "README_BUILD_APK_IPA.md").write_text(guide, encoding="utf-8")
    print("✓ Generated Capacitor/TWA store build templates in mobile_project/")


def main() -> None:
    DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
    INSTALLERS_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="ctk_build_") as td:
        tmp_dir = Path(td)
        build_icons(tmp_dir)
        build_mac_app(tmp_dir)
        build_windows_installer(tmp_dir)
        build_ios_mobileconfig(tmp_dir)
        build_mobile_project_templates()


if __name__ == "__main__":
    main()
