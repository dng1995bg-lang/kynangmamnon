# 🌸 Vuihoccungcon — Bản Thuần Frontend (Cloudflare Pages 0 Đồng)

Ứng dụng web tĩnh (React + Vite + Tailwind CSS), không cần backend, lưu hồ sơ bé, số sao và Phiếu Bé Ngoan vào `localStorage`, mở tức thì và **không bao giờ ngủ đông** trên Cloudflare Pages.

## ✨ Hướng dẫn ĐÚNG 3 BƯỚC để dùng AI thêm trò chơi mới

### Bước 1: Copy mẫu yêu cầu này gửi cho Claude / Gemini / ChatGPT
> Hãy viết giúp tôi 1 component React (Tailwind CSS) cho trò chơi mầm non chủ đề **[TÊN TRÒ CHƠI]** lưu tại `src/games/TenTroMoiGame.jsx`.
> Yêu cầu bắt buộc:
> - Nhận đúng props: `{ onComplete, onBack, childName }`
> - Dùng âm thanh và giọng đọc chung từ `../utils` (`playCorrect`, `playWrong`, `playApplause`, `playTap`, `speakVi`, `stopSpeak`)
> - Khi bé hoàn thành trò chơi, gọi `onComplete(stars)` với `stars` từ `1` đến `3`; khi bấm quay lại gọi `onBack()`.

### Bước 2: Lưu file trò chơi mới vào thư mục `src/games/`
Đặt tên file ví dụ: `src/games/GhepHinhConVatGame.jsx`.

### Bước 3: Đăng ký 1 dòng vào `src/data/gamesConfig.js`
Mở `src/data/gamesConfig.js` và thêm 1 mục vào cuối mảng `GAMES_CONFIG`:
```js
{
  id: 'ghep-hinh-con-vat',
  title: 'Ghép Hình Con Vật',
  icon: '🦒',
  color: 'from-lime-400 to-emerald-500',
  badgeBg: 'bg-lime-100 text-lime-800',
  skillGroup: 'logic', // math | logic | language | montessori
  skillLabel: 'Ghép hình',
  ageRange: '2–5 tuổi',
  desc: 'Bé tìm mảnh ghép đúng cho các bạn động vật đáng yêu.',
  component: lazy(() => import('../games/GhepHinhConVatGame.jsx')),
},
```
Xong! Trang chủ sẽ tự động hiển thị thẻ trò chơi mới và tự lưu số sao + Phiếu Bé Ngoan.

## 🚀 Triển khai miễn phí lên Cloudflare Pages (0 đồng, không ngủ đông)
1. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Chọn kho GitHub `dng1995bg-lang/kynangmamnon` và điền đúng 3 thông số:
   - **Root directory:** `vuihoccungcon-pages`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Bấm **Save and Deploy** — bạn sẽ có link `*.pages.dev` miễn phí vĩnh viễn (hoặc gắn thêm tên miền phụ như `hoc.vuihoccungcon.ap.vn` để chạy song song không đụng bản chính).
