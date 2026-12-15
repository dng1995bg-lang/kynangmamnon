# Đóng gói file .APK (Android CH Play) & .IPA (iPhone/iPad App Store) cho Vuihoccungcon

Trang web **Vuihoccungcon** (https://vuihoccungcon.ap.vn) đã tích hợp sẵn **PWA App + File cài đặt trực tiếp**:
- **Android:** Mở https://vuihoccungcon.ap.vn bằng Chrome → bấm nút **📲 Cài App** ngay trên trang (cài thành WebAPK như app thật trong 3 giây, không bị cảnh báo nguồn lạ).
- **iPhone / iPad:** Tải file `Vuihoccungcon-iPhone-iPad.mobileconfig` (hoặc bấm Chia sẻ → Thêm vào MH chính trong Safari).
- **MacBook:** Giải nén `Vuihoccungcon-Mac.zip` và kéo `Vuihoccungcon.app` vào thư mục Applications.
- **Windows:** Giải nén `Vuihoccungcon-Windows.zip` và nhấp đúp `Cai-Dat-Vuihoccungcon.bat`.

## Khi bạn muốn đưa lên Google Play (.AAB/.APK) hoặc Apple App Store (.IPA)
1. **Android (.APK / .AAB) bằng Bubblewrap (miễn phí, cần cài Node.js + Java JDK + Android SDK):**
   ```bash
   npx @bubblewrap/cli init --manifest https://vuihoccungcon.ap.vn/manifest.webmanifest
   npx @bubblewrap/cli build
   ```
2. **iPhone/iPad (.IPA) bằng Capacitor + Xcode (cần tài khoản Apple Developer 99 USD/năm để ký số lên App Store):**
   ```bash
   npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
   npx cap add ios && npx cap add android && npx cap open ios
   ```
