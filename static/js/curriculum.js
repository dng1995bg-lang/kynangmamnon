/**
 * Master Curriculum Definition — Vuihoccungcon (Toàn diện cho bé 2–5 tuổi)
 * 4 Chặng lộ trình (2–3t, 3–4t, 4–5t, 5t+) × 12 Thế giới học tập = 112 Trò chơi nghiêng đầu 2 đáp án!
 * Single source of truth generated from static/data/games_catalog.json.
 */

import { GAMES_CATALOG } from './catalog-data.js';

export const AVATARS = [
  // 2026 Hot Superheroes & Kid Favorites
  { id: 'hero-flash', name: 'Siêu Nhân Chớp', bg: '#FFE4E8', hot: true },
  { id: 'hero-ice', name: 'Siêu Nhân Băng', bg: '#E0F5FF', hot: true },
  { id: 'hero-astro', name: 'Siêu Nhân Sao', bg: '#EFE9FF', hot: true },
  { id: 'hero-eco', name: 'Siêu Nhân Rừng', bg: '#E1FCEF', hot: true },
  { id: 'capybara', name: 'Capybara Cam', bg: '#FFF0DC', hot: true },
  { id: 'cloud-bunny', name: 'Thỏ Mây Bông', bg: '#FFE8F5', hot: true },
  { id: 'astro-cat', name: 'Mèo Vũ Trụ', bg: '#E3F4FF', hot: true },
  { id: 'dino', name: 'Khủng Long Nhí', bg: '#E0FAEC', hot: true },
  { id: 'unicorn', name: 'Kỳ Lân Cầu Vồng', bg: '#F4E8FF', hot: true },
  { id: 'robot', name: 'Robot Thông Minh', bg: '#E4EEFF', hot: true },
  // Classic Preschool Friends
  { id: 'bear', name: 'Gấu Nâu', bg: '#FFE8C2' },
  { id: 'bunny', name: 'Thỏ Ngọc', bg: '#FFE4F0' },
  { id: 'cat', name: 'Mèo Cam', bg: '#FFF0D6' },
  { id: 'fox', name: 'Cáo Nhỏ', bg: '#FFE5D9' },
  { id: 'owl', name: 'Cú Mèo', bg: '#E9E5FF' },
  { id: 'frog', name: 'Ếch Xanh', bg: '#DCFCE7' },
  { id: 'duck', name: 'Vịt Vàng', bg: '#FEF9C3' },
  { id: 'bee', name: 'Ong Vàng', bg: '#FFF4C7' },
];

export const CERT_THEMES = {
  rose: {
    id: 'rose',
    name: 'Hoa Hồng Chăm Ngoan',
    tag: 'Vuihoccungcon',
    border: '#FF5DA2',
    accent: '#E11D48',
    bg1: '#FFF5F8',
    bg2: '#FFE4EE',
    seal: '#FF4D8D',
    badgeEmoji: '🌹',
  },
  star: {
    id: 'star',
    name: 'Ngôi Sao Thông Minh',
    tag: 'Tỏa Sáng',
    border: '#FFB800',
    accent: '#D97706',
    bg1: '#FFFDF0',
    bg2: '#FEF0BD',
    seal: '#F59E0B',
    badgeEmoji: '⭐',
  },
  crown: {
    id: 'crown',
    name: 'Vương Miện Siêu Nhân',
    tag: 'Siêu Nhí',
    border: '#8B68F6',
    accent: '#6D28D9',
    bg1: '#FAF7FF',
    bg2: '#EDE9FE',
    seal: '#7C3AED',
    badgeEmoji: '👑',
  },
  garden: {
    id: 'garden',
    name: 'Khu Vườn Thần Tiên',
    tag: 'Thiên Nhiên',
    border: '#25C27A',
    accent: '#059669',
    bg1: '#F2FFF8',
    bg2: '#D1FAE5',
    seal: '#10B981',
    badgeEmoji: '🌻',
  },
  melon: {
    id: 'melon',
    name: 'Dưa Hấu Giai Điệu',
    tag: 'Giai Điệu Vui',
    border: '#22C55E',
    accent: '#DC2626',
    bg1: '#F0FDF4',
    bg2: '#DCFCE7',
    seal: '#EF4444',
    badgeEmoji: '🍉',
  },
  twins: {
    id: 'twins',
    name: 'Siêu Anh Em Vui Nhộn',
    tag: 'Phiêu Lưu',
    border: '#2563EB',
    accent: '#EA580C',
    bg1: '#EFF6FF',
    bg2: '#DBEAFE',
    seal: '#F97316',
    badgeEmoji: '🚀',
  },
  shark: {
    id: 'shark',
    name: 'Cá Mập Đại Dương',
    tag: 'Đại Dương',
    border: '#0284C7',
    accent: '#0369A1',
    bg1: '#ECFEFF',
    bg2: '#BAE6FD',
    seal: '#0EA5E9',
    badgeEmoji: '🦈',
  },
  panda: {
    id: 'panda',
    name: 'Gấu Trúc Thông Thái',
    tag: 'Thông Thái',
    border: '#10B981',
    accent: '#1E293B',
    bg1: '#ECFDF5',
    bg2: '#D1FAE5',
    seal: '#059669',
    badgeEmoji: '🐼',
  },
  sprout: {
    id: 'sprout',
    name: 'Mầm Chồi Lá Hát Ca',
    tag: 'Thiếu Nhi',
    border: '#EC4899',
    accent: '#15803D',
    bg1: '#FDF2F8',
    bg2: '#FCE7F3',
    seal: '#16A34A',
    badgeEmoji: '🌱',
  },
};

export const STICKERS = [
  { id: 'stk-flash', name: 'Siêu Nhân Tia Chớp', art: 'hero-flash', color: '#FFE4E8' },
  { id: 'stk-capy', name: 'Capybara Cam Chill', art: 'capybara', color: '#FFF0DC' },
  { id: 'stk-cloud', name: 'Thỏ Mây Bông 2026', art: 'cloud-bunny', color: '#FFE8F5' },
  { id: 'stk-ice', name: 'Siêu Nhân Băng Giá', art: 'hero-ice', color: '#E0F5FF' },
  { id: 'stk-astro', name: 'Siêu Nhân Vũ Trụ', art: 'hero-astro', color: '#EFE9FF' },
  { id: 'stk-eco', name: 'Siêu Nhân Rừng Xanh', art: 'hero-eco', color: '#E1FCEF' },
  { id: 'stk-astrocat', name: 'Mèo Vũ Trụ Bay Cao', art: 'astro-cat', color: '#E3F4FF' },
  { id: 'stk-dino', name: 'Khủng Long Siêu Đáng Yêu', art: 'dino', color: '#E0FAEC' },
  { id: 'stk-robot', name: 'Robot Tư Duy Nhí', art: 'robot', color: '#E4EEFF' },
  { id: 'stk-apple', name: 'Táo Đỏ Chăm Chỉ', art: 'apple', color: '#FFE4E6' },
  { id: 'stk-bunny', name: 'Thỏ Ngọc Nhanh Nhẹn', art: 'bunny', color: '#FCE7F3' },
  { id: 'stk-star', name: 'Ngôi Sao Tỏa Sáng', art: 'star_gold', color: '#FEF9C3' },
  { id: 'stk-rose', name: 'Hoa Hồng Bé Ngoan', art: 'rose', color: '#FFE4EE' },
  { id: 'stk-bear', name: 'Gấu Nâu Mạnh Mẽ', art: 'bear', color: '#FFEDD5' },
  { id: 'stk-sun', name: 'Mặt Trời Bé Con', art: 'sun', color: '#FEF3C7' },
  { id: 'stk-butterfly', name: 'Bướm Xanh Bay Cao', art: 'butterfly', color: '#E0F2FE' },
  { id: 'stk-rainbow', name: 'Cầu Vồng Rực Rỡ', art: 'rainbow', color: '#F3E8FF' },
  { id: 'stk-cat', name: 'Mèo Cam Tinh Mắt', art: 'cat', color: '#FFEDD5' },
  { id: 'stk-cupcake', name: 'Bánh Ngọt Chia Sẻ', art: 'cupcake', color: '#FCE7F3' },
  { id: 'stk-rocket', name: 'Tên Lửa Khám Phá', art: 'rocket', color: '#DBEAFE' },
  { id: 'stk-owl', name: 'Cú Mèo Thông Thái', art: 'owl', color: '#EDE9FE' },
  { id: 'stk-fox', name: 'Cáo Nhỏ Lanh Lợi', art: 'fox', color: '#FFEDD5' },
  { id: 'stk-frog', name: 'Ếch Xanh Nhảy Xa', art: 'frog', color: '#DCFCE7' },
  { id: 'stk-crown', name: 'Vương Miện Nhí', art: 'crown', color: '#FEF3C7' },
  { id: 'stk-train', name: 'Đoàn Tàu Quy Luật', art: 'train', color: '#DBEAFE' },
  { id: 'stk-clock', name: 'Đồng Hồ Đúng Giờ', art: 'clock_mini', color: '#E0F2FE' },
  { id: 'stk-giraffe', name: 'Hươu Cao Cổ Dễ Thương', art: 'giraffe_mini', color: '#FEF3C7' },
  { id: 'stk-trophy', name: 'Cúp Vàng Siêu Nhí', art: 'trophy', color: '#FEF08A' },
  { id: 'stk-unicorn', name: 'Kỳ Lân Mộng Mơ', art: 'unicorn', color: '#F3E8FF' },
  { id: 'stk-diamond', name: 'Kim Cương Trí Tuệ', art: 'diamond', color: '#CFFAFE' },
];

const WORLD_VISUAL_META = {
  superheroes: { svgIcon: 'hero-flash', mascot: 'capybara', border: '#FFB3C2', shortTitle: 'Siêu Nhân 2026' },
  pok_playroom: { svgIcon: 'star_gold', mascot: 'cloud-bunny', border: '#6EE7B7', shortTitle: 'Phòng Chơi Diệu Kỳ' },
  touch_arcade: { svgIcon: 'car', mascot: 'cloud-bunny', border: '#FFC19E', shortTitle: 'Vẽ, Lái Xe & iPad' },
  touch_puzzle_memory: { svgIcon: 'diamond', mascot: 'capybara', border: '#7DD3FC', shortTitle: 'Ghép Hình & Trí Nhớ' },
  mouse_typing: { svgIcon: 'rocket', mascot: 'robot', border: '#C4B5FD', shortTitle: 'Chuột & Bàn Phím' },
  story_habits: { svgIcon: 'heart', mascot: 'cloud-bunny', border: '#F9A8D4', shortTitle: 'Truyện & Thói Quen' },
  numbers: { svgIcon: 'apple', mascot: 'bear', border: '#FFC4C4', shortTitle: 'Số & Lượng 1–10' },
  split_merge: { svgIcon: 'cupcake', mascot: 'bunny', border: '#FFD89B', shortTitle: 'Tách Gộp & Cộng Trừ' },
  english_babilala: { svgIcon: 'unicorn', mascot: 'astro-cat', border: '#99DDFF', shortTitle: 'Tiếng Anh Song Ngữ' },
  colors_world: { svgIcon: 'rainbow', mascot: 'cloud-bunny', border: '#FCD98A', shortTitle: 'Xưởng Vẽ & Âm Nhạc' },
  animals_nature: { svgIcon: 'dino', mascot: 'duck', border: '#9BE5C4', shortTitle: 'Động Vật & Thiên Nhiên' },
  vietnamese_abc: { svgIcon: 'book', mascot: 'owl', border: '#F9B4D4', shortTitle: 'Chữ Cái Tiếng Việt' },
  thinking: { svgIcon: 'owl', mascot: 'robot', border: '#D5C6FF', shortTitle: 'Toán Tư Duy & Logic' },
  measurement: { svgIcon: 'giraffe_mini', mascot: 'frog', border: '#A7EBC8', shortTitle: 'Kích Thước & Hình Khối' },
  time_daily: { svgIcon: 'clock_mini', mascot: 'sun', border: '#B3DBFF', shortTitle: 'Thời Gian & Kỹ Năng' },
  patterns: { svgIcon: 'train', mascot: 'fox', border: '#FFC0DC', shortTitle: 'Quy Luật & Ma Trận' },
  eq_memory: { svgIcon: 'heart', mascot: 'cloud-bunny', border: '#C7D2FE', shortTitle: 'Cảm Xúc EQ & Trí Nhớ' },
};

export const MOET_DOMAINS = [
  {
    id: 'moet_cognitive',
    icon: '🧮',
    short: 'Nhận Thức & Toán',
    shortLabel: 'Nhận Thức & Toán',
    moetCode: 'Lĩnh vực 1 • Bộ GD&ĐT',
    label: '1. Phát triển Nhận thức (Toán, Ghép hình, Tư duy)',
    color: '#0284C7',
    bg: '#E0F2FE',
    desc: 'Số lượng 1–10, tách gộp, ghép hình nam châm & quy luật ma trận tư duy.',
  },
  {
    id: 'moet_language',
    icon: '📚',
    short: 'Ngôn Ngữ Việt–Anh',
    shortLabel: 'Ngôn Ngữ Việt–Anh',
    moetCode: 'Lĩnh vực 2 • Bộ GD&ĐT',
    label: '2. Phát triển Ngôn ngữ (Tiếng Việt & Song ngữ Anh–Việt)',
    color: '#DB2777',
    bg: '#FCE7F3',
    desc: 'Chữ cái Tiếng Việt, đánh vần, phát âm chuẩn & từ vựng song ngữ Anh–Việt.',
  },
  {
    id: 'moet_aesthetic',
    icon: '🎨',
    short: 'Thẩm Mỹ & Vẽ',
    shortLabel: 'Thẩm Mỹ & Vẽ',
    moetCode: 'Lĩnh vực 3 • Bộ GD&ĐT',
    label: '3. Phát triển Thẩm mỹ (Xưởng Vẽ & Âm nhạc)',
    color: '#D97706',
    bg: '#FEF3C7',
    desc: 'Phòng Chơi Diệu Kỳ, xưởng vẽ cọ kim tuyến, màu sắc & đàn cầu vồng sáng tạo.',
  },
  {
    id: 'moet_physical',
    icon: '🖱️',
    short: 'Vận Động & Chuột/Phím',
    shortLabel: 'Vận Động & Chuột/Phím',
    moetCode: 'Lĩnh vực 4 • Bộ GD&ĐT',
    label: '4. Phát triển Thể chất & Thao tác (iPad, Chuột PC/Mac, Phím)',
    color: '#7C3AED',
    bg: '#EDE9FE',
    desc: 'Vận động tinh iPad, Lái xe, Tập Rê Chuột, Ngón Tay Gõ Phím & Siêu Nhân Camera.',
  },
  {
    id: 'moet_social',
    icon: '❤️',
    short: 'Tình Cảm & Kỹ Năng',
    shortLabel: 'Tình Cảm & Kỹ Năng',
    moetCode: 'Lĩnh vực 5 • Bộ GD&ĐT',
    label: '5. Phát triển Tình cảm & Kỹ năng xã hội (EQ & Thói quen tốt)',
    color: '#059669',
    bg: '#D1FAE5',
    desc: 'Truyện tương tác thói quen tốt, lễ phép, tự lập, cảm xúc & an toàn cho bé.',
  },
];

export const GOAL_FILTERS = [
  { id: 'all', label: '🌟 Mọi mục tiêu' },
  { id: 'vi', label: '🗣️ Tiếng Việt' },
  { id: 'en', label: '🌍 Tiếng Anh' },
  { id: 'math', label: '🧮 Toán tư duy' },
  { id: 'art', label: '🎨 Vẽ & Nhạc' },
  { id: 'mouse', label: '🖱️ Chuột & Phím' },
  { id: 'skill', label: '❤️ Kỹ năng sống' },
];

export function detectDeviceProfile() {
  if (typeof navigator === 'undefined') return 'all';
  const ua = navigator.userAgent || '';
  const touchPts = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;
  if (/iPhone|iPod|Android.*Mobile/i.test(ua)) return 'phone';
  if (/iPad|Android|Tablet/i.test(ua) || (/Macintosh/i.test(ua) && touchPts > 1)) return 'tablet';
  return 'pc';
}

const GAME_BG_PALETTE = [
  '#FFEBEB', '#FFF4DE', '#E8F7FF', '#F2EEFF', '#E9FBF2', '#FFF0F7',
  '#FFF8E0', '#E5F2FF', '#ECFDF5', '#FDF2F8', '#EEF2FF', '#FEF3C7',
];

export const DIFFICULTY_META = {
  easy: { label: 'Dễ', badge: '🍼 Dễ', color: '#0E7A4B', bg: '#E6FBF0', border: '#9BE5C4' },
  medium: { label: 'Trung bình', badge: '🌟 Vừa', color: '#1362B2', bg: '#E8F4FF', border: '#A3D2FF' },
  hard: { label: 'Nâng cao', badge: '👑 Khó', color: '#BE185D', bg: '#FFEAF3', border: '#FBB6CE' },
};

export const STAGES = GAMES_CATALOG.stages;

const _gamesByTopic = new Map();
export const ALL_GAMES = GAMES_CATALOG.games.map((g, idx) => {
  const diffMeta = DIFFICULTY_META[g.difficulty] || DIFFICULTY_META.easy;
  const ageText = g.minAge === g.maxAge ? `${g.minAge} tuổi` : `${g.minAge}–${g.maxAge} tuổi`;
  const enriched = {
    ...g,
    art: g.hero || 'star_gold',
    bg: GAME_BG_PALETTE[idx % GAME_BG_PALETTE.length],
    difficultyKey: g.difficulty || 'easy',
    difficulty: `${diffMeta.label} • ${ageText}`,
    difficultyBadge: diffMeta.badge,
    difficultyColor: diffMeta.color,
    difficultyBg: diffMeta.bg,
    ageLabel: ageText,
  };
  if (!_gamesByTopic.has(enriched.topicId)) {
    _gamesByTopic.set(enriched.topicId, []);
  }
  _gamesByTopic.get(enriched.topicId).push(enriched);
  return enriched;
});

export const TOPICS = GAMES_CATALOG.worlds.map((w) => {
  const meta = WORLD_VISUAL_META[w.id] || {
    svgIcon: 'star_gold',
    mascot: 'bear',
    border: '#D5E4FA',
    shortTitle: w.title,
  };
  return {
    ...w,
    shortTitle: meta.shortTitle,
    softBg: w.bg,
    border: meta.border,
    emoji: w.icon,
    icon: meta.svgIcon,
    mascot: meta.mascot,
    certTheme: w.theme || 'rose',
    games: _gamesByTopic.get(w.id) || [],
  };
});

export function getTopicById(topicId) {
  return TOPICS.find((t) => t.id === topicId) || TOPICS[0];
}

export function getGameById(gameId) {
  return ALL_GAMES.find((g) => g.id === gameId) || null;
}

export function getStageById(stageId) {
  return STAGES.find((s) => s.id === Number(stageId)) || null;
}

export function getMoetDomainById(domainId) {
  return MOET_DOMAINS.find((d) => d.id === domainId) || MOET_DOMAINS[0];
}

export function filterGames(opts = {}, games = ALL_GAMES) {
  const {
    domain = 'all',
    device = 'all',
    goal = 'all',
    age = 'all',
    stage = 'all',
    difficulty = 'all',
  } = opts;
  return games.filter((g) => {
    if (domain !== 'all' && g.domain !== domain) return false;
    if (device === 'touch' && g.input !== 'touch') return false;
    if (device === 'phone' && !(g.devices || []).includes('phone')) return false;
    if (device === 'tablet' && !(g.devices || []).includes('tablet')) return false;
    if (device === 'pc' && !(g.devices || []).includes('pc')) return false;
    if (goal !== 'all' && g.goal !== goal) return false;
    if (age !== 'all') {
      const a = Number(age);
      if (a < (g.minAge || 2) || a > (g.maxAge || 5)) return false;
    }
    if (stage === 'touch' && g.input !== 'touch') return false;
    if (stage !== 'all' && stage !== 'touch' && g.stage !== Number(stage)) return false;
    if (difficulty !== 'all' && g.difficultyKey !== difficulty) return false;
    return true;
  });
}

export function pickRecommendedTodayGames(childAge = 4, progressOrDevice = new Map(), maybeDeviceOrLimit = 4, maybeLimit = 4) {
  const a = Math.max(2, Math.min(5, Number(childAge || 4)));
  let progressMap = new Map();
  let device = 'all';
  let limit = 4;

  if (progressOrDevice && typeof progressOrDevice.has === 'function') {
    progressMap = progressOrDevice;
    if (typeof maybeDeviceOrLimit === 'string') {
      device = maybeDeviceOrLimit;
      limit = Number(maybeLimit) || 4;
    } else {
      limit = Number(maybeDeviceOrLimit) || 4;
    }
  } else if (typeof progressOrDevice === 'string') {
    device = progressOrDevice;
    limit = Number(maybeDeviceOrLimit) || 4;
  }

  const daySeed = Math.floor(Date.now() / 86400000);
  const picks = [];
  for (let i = 0; i < MOET_DOMAINS.length && picks.length < limit; i++) {
    const dom = MOET_DOMAINS[(daySeed + i) % MOET_DOMAINS.length];
    const pool = ALL_GAMES.filter((g) => {
      if (g.domain !== dom.id || g.input !== 'touch') return false;
      if (a < (g.minAge || 2) || a > (g.maxAge || 5)) return false;
      if (device !== 'all' && !(g.devices || []).includes(device)) return false;
      return true;
    });
    const fallbackPool = pool.length
      ? pool
      : ALL_GAMES.filter((g) => g.domain === dom.id && a >= (g.minAge || 2) && a <= (g.maxAge || 5));
    if (!fallbackPool.length) continue;
    const unplayed = fallbackPool.filter((g) => !progressMap.has(g.id));
    const list = unplayed.length ? unplayed : fallbackPool;
    picks.push(list[(daySeed + i * 3) % list.length]);
  }
  return picks;
}

export function getStickerById(stickerId) {
  return STICKERS.find((s) => s.id === stickerId) || STICKERS[0];
}

export function getAvatarById(avatarId) {
  return AVATARS.find((a) => a.id === avatarId) || AVATARS[0];
}

export function formatDateVN(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10);
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return String(isoStr).slice(0, 10);
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
