import { lazy } from 'react';

export const SKILL_GROUPS = [
  { id: 'all', label: '✨ Tất cả' },
  { id: 'math', label: '🔢 Toán & Số' },
  { id: 'logic', label: '🧩 Tư duy & Hình' },
  { id: 'language', label: '🇬🇧 Ngôn ngữ' },
  { id: 'montessori', label: '🧸 Montessori Pok Pok' },
];

/**
 * DANH MỤC TOÀN BỘ TRÒ CHƠI (Single Source of Truth)
 * Trang chủ tự động render toàn bộ thẻ trò chơi từ mảng này.
 * Để thêm trò chơi mới, chỉ cần thêm 1 object vào cuối mảng GAMES_CONFIG!
 */
export const GAMES_CONFIG = [
  {
    id: 'count-fruits',
    title: 'Đếm Quả Vườn Xanh',
    icon: '🍎',
    color: 'from-rose-400 to-pink-500',
    badgeBg: 'bg-rose-100 text-rose-700',
    skillGroup: 'math',
    skillLabel: 'Số & Lượng 1–10',
    ageRange: '2–5 tuổi',
    desc: 'Chạm từng quả đếm thành tiếng và chọn số tương ứng.',
    component: lazy(() => import('../games/CountFruitsGame.jsx')),
  },
  {
    id: 'split-merge-5',
    title: 'Tách Gộp Phạm Vi 5',
    icon: '🧁',
    color: 'from-amber-400 to-orange-500',
    badgeBg: 'bg-amber-100 text-amber-800',
    skillGroup: 'math',
    skillLabel: 'Tách Gộp ≤ 5',
    ageRange: '3–5 tuổi',
    desc: 'Gộp hai đĩa bánh xinh xắn để tìm tổng số lượng.',
    component: lazy(() => import('../games/SplitMergeGame.jsx')),
  },
  {
    id: 'color-match',
    title: 'Hộp Màu Cầu Vồng',
    icon: '🎨',
    color: 'from-pink-400 to-fuchsia-500',
    badgeBg: 'bg-pink-100 text-pink-700',
    skillGroup: 'logic',
    skillLabel: 'Màu sắc cơ bản',
    ageRange: '2–4 tuổi',
    desc: 'Nhận biết 5 màu sắc cơ bản qua đồ vật thân quen.',
    component: lazy(() => import('../games/ColorMatchGame.jsx')),
  },
  {
    id: 'shape-detective',
    title: 'Thám Tử Hình Khối',
    icon: '🔷',
    color: 'from-indigo-400 to-blue-600',
    badgeBg: 'bg-indigo-100 text-indigo-700',
    skillGroup: 'logic',
    skillLabel: 'Hình học & Kích thước',
    ageRange: '2–5 tuổi',
    desc: 'Nhận diện hình tròn, vuông, tam giác, ngôi sao và to–nhỏ.',
    component: lazy(() => import('../games/ShapeDetectiveGame.jsx')),
  },
  {
    id: 'pattern-train',
    title: 'Đoàn Tàu Quy Luật',
    icon: '🚂',
    color: 'from-violet-400 to-purple-600',
    badgeBg: 'bg-violet-100 text-violet-700',
    skillGroup: 'logic',
    skillLabel: 'Tư duy Quy luật',
    ageRange: '4–5 tuổi',
    desc: 'Quan sát quy luật ABAB / AABB / ABC để tìm toa tàu còn thiếu.',
    component: lazy(() => import('../games/PatternTrainGame.jsx')),
  },
  {
    id: 'english-words',
    title: 'Tiếng Anh Đầu Đời',
    icon: '🇬🇧',
    color: 'from-sky-400 to-cyan-600',
    badgeBg: 'bg-sky-100 text-sky-700',
    skillGroup: 'language',
    skillLabel: 'Tiếng Anh 2–5t',
    ageRange: '2–5 tuổi',
    desc: 'Nghe phát âm tiếng Anh và chạm đúng hình minh họa.',
    component: lazy(() => import('../games/EnglishWordsGame.jsx')),
  },
  {
    id: 'pok-kitchen',
    title: 'Bếp Nấu Súp Montessori',
    icon: '🍲',
    color: 'from-emerald-400 to-teal-500',
    badgeBg: 'bg-emerald-100 text-emerald-700',
    skillGroup: 'montessori',
    skillLabel: 'Tương tác Pok Pok',
    ageRange: '2–5 tuổi',
    desc: 'Nấu nồi súp cầu vồng 5 bước mời bạn Thỏ Trắng, không áp lực sai.',
    component: lazy(() => import('../games/PokKitchenGame.jsx')),
  },
  {
    id: 'pok-musicbox',
    title: 'Đàn Gỗ Cầu Vồng Pentatonic',
    icon: '🎹',
    color: 'from-purple-400 to-pink-500',
    badgeBg: 'bg-purple-100 text-purple-700',
    skillGroup: 'montessori',
    skillLabel: 'Âm nhạc Montessori',
    ageRange: '2–5 tuổi',
    desc: 'Gõ 6 thanh gỗ cầu vồng tự do — chạm phím nào cũng ra giai điệu hay!',
    component: lazy(() => import('../games/PokMusicBoxGame.jsx')),
  },
];

// Kiểm tra tự động tính hợp lệ của danh mục khi phát triển
if (import.meta.env.DEV) {
  const seen = new Set();
  const allowedGroups = new Set(SKILL_GROUPS.map((g) => g.id));
  for (const g of GAMES_CONFIG) {
    if (!g.id || seen.has(g.id)) {
      console.error(`[gamesConfig] Trùng hoặc thiếu id trò chơi: ${g.id}`);
    }
    seen.add(g.id);
    if (!allowedGroups.has(g.skillGroup)) {
      console.error(`[gamesConfig] skillGroup không hợp lệ cho ${g.id}: ${g.skillGroup}`);
    }
  }
}
