# 🚀 Hướng Dẫn Chạy Vuihoccungcon 24/7 Không Ngủ Đông Trên iNET

## 1. Bảng Kiểm Tra Tương Thích Công Nghệ
Vuihoccungcon sử dụng **Frontend HTML/CSS/JS + PWA** kết hợp **Backend Python 3.11 + SQLite + 6 Giọng Đọc AI `sherpa-onnx` + `lameenc` MP3 đóng gói Docker**.

| Nền tảng lưu trữ | Chạy được Full App + 6 Giọng AI? | Ngủ đông sau 15 phút? | Lưu dữ liệu SQLite vĩnh viễn? | Kết luận |
| :--- | :---: | :---: | :---: | :--- |
| **iNET Web Hosting (cPanel/DirectAdmin)** | ❌ Không tối ưu *(ưu tiên PHP/WordPress, hạn chế Docker & binary AI ONNX)* | Không | Có | Chỉ chạy được web tĩnh; không nên mua cho bản full AI |
| **iNET Cloud Server (VPS Ubuntu + Docker)** | ✅ **100% nguyên bản** | ❌ **Không bao giờ ngủ đông** | ✅ **Ổ cứng SSD riêng + tự backup mỗi đêm** | 🏆 **Tốt nhất tại Việt Nam** (ping ~15ms, mở < 0.5 giây) |
| **Cloudflare Pages / Vercel** | ❌ Chỉ web tĩnh *(mất SQLite + 6 giọng AI server)* | Không | Không | Không phù hợp nếu giữ nguyên AI TTS & Admin CRM |
| **Render Free (hiện tại)** | ✅ Có | ⚠️ Có *(ngủ sau 15p không khách)* | ⚠️ Reset khi redeploy | Miễn phí, có thể gắn UptimeRobot ping `/healthz` tạm thời |
| **Render Starter (~$7/tháng + Disk)** | ✅ Có | ❌ Không | ✅ Có | Phương án dự phòng tiện lợi không cần quản trị VPS |

## 2. Chuyển Lên iNET Cloud Server Chỉ Với 1 Lệnh (5 Phút)
1. Trong **iNET OnePortal → Cloud Server**, kích hoạt 1 máy chủ **Ubuntu 22.04 / 24.04** (khuyến nghị tối thiểu **2 vCPU / 2 GB RAM**).
2. SSH vào máy chủ vừa tạo và chạy đúng 1 lệnh:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/dng1995bg-lang/kynangmamnon/main/deploy/inet-cloud/setup-inet-vps.sh -o setup.sh
   sudo bash setup.sh --admin-pass "<MAT_KHAU_MANH_CUA_BAN>"
   ```
3. Mở **iNET OneShield → Bản ghi DNS `vuihoccungcon.ap.vn`**, đổi bản ghi `@ A` và `www A` sang **IP của iNET Cloud Server** (vẫn tắt Proxy để Caddy cấp SSL xanh tự động, **giữ nguyên 5 dòng email `oxmail.vn`**).
4. Truy cập **https://vuihoccungcon.ap.vn** — mở ngay tức thì (< 1 giây) 24/7 suốt 365 ngày!

## 3. Mẹo Chống Ngủ Đông 0 Đồng Tạm Thời Cho Render Hiện Tại
Trong lúc chưa mua iNET Cloud Server, bạn có thể tạo 1 monitor miễn phí trên **UptimeRobot** (`https://uptimerobot.com`) hoặc **cron-job.org** theo dõi đường dẫn:
- **URL giám sát:** `https://vuihoccungcon.ap.vn/healthz`
- **Chu kỳ:** Mỗi **10 phút** (method `GET` hoặc `HEAD`)
Máy chủ sẽ luôn được giữ ấm liên tục (lưu ý gói Render Free tặng **750 giờ/tháng** đủ cho 1 dịch vụ chạy 24/7, tuy nhiên vẫn nên chuyển sang **iNET Cloud Server** hoặc **Render Starter + Persistent Disk** khi có đông phụ huynh trả phí để dữ liệu SQLite lưu bền vững vĩnh viễn).
