/**
 * Client-Side Media Store, Live Site Config Store (with Instant Cross-View & Cross-Tab Sync)
 * & One-Click Image Optimizer for Vuihoccungcon v7 Self-Serve Preschool CMS.
 */

import { api } from './api.js';

export const DEFAULT_PUBLIC_CONFIG = {
  plans: [
    {
      id: 'monthly',
      name: 'Gói 1 Tháng',
      subtitle: 'Mở khóa trọn bộ 200 trò chơi chuẩn Bộ GD&ĐT (88 iPad/PC + 112 Camera) trong 30 ngày',
      amount: 99000,
      original_amount: null,
      price_label: '99.000đ',
      period_label: '/ tháng',
      days: 30,
      badge: 'Linh hoạt',
      popular: false,
      enabled: true,
      perks: [
        'Trọn bộ 200 trò chơi chuẩn 5 lĩnh vực Bộ GD&ĐT (2–5 tuổi)',
        '88 trò cảm ứng iPad/iPhone & luyện chuột/phím Windows/MacBook',
        '6 Giọng AI Cô Trang dịu dàng 13 tốc độ + Phiếu Bé Ngoan PNG',
      ],
    },
    {
      id: 'yearly',
      name: 'Gói 1 Năm',
      subtitle: 'Tiết kiệm 66% — chỉ ~33.000đ/tháng học trọn năm cùng Cô Trang',
      amount: 399000,
      original_amount: 1188000,
      original_price_label: '1.188.000đ',
      price_label: '399.000đ',
      period_label: '/ năm',
      days: 365,
      badge: 'Phổ biến nhất',
      popular: true,
      enabled: true,
      perks: [
        'Tiết kiệm siêu lớn — học xuyên suốt cả năm học 5 lĩnh vực',
        'Đầy đủ Phòng Chơi Diệu Kỳ, Xưởng Vẽ Sáng Tạo, Ghép Hình, Song Ngữ & Gõ Phím',
        'Nhiều hồ sơ bé + đổi ảnh nền riêng & nhắc nghỉ mắt 20 phút an toàn',
      ],
    },
    {
      id: 'lifetime',
      name: 'Gói Vĩnh Viễn (VIP)',
      subtitle: 'Thanh toán 1 lần — bé học trọn đời + miễn phí mọi bản cập nhật',
      amount: 999000,
      original_amount: 1990000,
      original_price_label: '1.990.000đ',
      price_label: '999.000đ',
      period_label: 'trọn đời',
      days: null,
      badge: 'VIP Trọn Đời',
      popular: false,
      enabled: true,
      perks: [
        'Thanh toán 1 lần duy nhất — bé học trọn đời VIP không gia hạn',
        'Miễn phí toàn bộ trò chơi, câu chuyện & cập nhật tương lai',
        'Ưu tiên hỗ trợ trực tiếp cùng Cô Trang qua Zalo 0355346135',
      ],
    },
  ],
  trial: {
    enabled: true,
    days: 3,
    banner_text: '🎁 Bé đang dùng thử miễn phí {days} ngày trọn bộ 200 trò chơi chuẩn Bộ GD&ĐT — nâng cấp để bé học không giới hạn!',
  },
  bank: {
    bank_bin: '970418',
    bank_short: 'BIDV',
    bank_name: 'BIDV - CN Kinh Bắc',
    account_no: '2562236522',
    account_name: 'THAN VAN DUNG',
    zalo_phone: '0355346135',
    zalo_url: 'https://zalo.me/0355346135',
    support_hotline: '0355346135',
    support_facebook: '',
    support_messenger: '',
    static_qr_url: '/images/vietqr-bidv.jpg',
  },
  brand: {
    site_title: 'Vuihoccungcon',
    hero_badge: '🌸 Vuihoccungcon • 2–5 Tuổi • Chuẩn 5 Lĩnh Vực Bộ GD&ĐT',
    hero_title: 'Hãy để bé phát triển toàn diện nhất cùng Vuihoccungcon',
    hero_subtitle:
      '230 trò chơi chuẩn Bộ GD&ĐT (118 trò cảm ứng tương tác iPad/iPhone/Windows/Mac + 112 trò Camera nghiêng đầu) cùng 6 giọng đọc AI dịu dàng — học vui không quảng cáo!',
    teacher_name: 'Cô Trang',
    teacher_title: 'Giáo viên mầm non tận tâm • Người sáng lập Vuihoccungcon',
    school_name: 'Vuihoccungcon',
    announcement_bar: '🎉 Tặng ngay 3 ngày dùng thử miễn phí toàn bộ 230 trò chơi chuẩn Bộ GD&ĐT cho bé 2–5 tuổi (iPad, iPhone, Windows & MacBook)!',
    theme_preset: 'sky_pastel',
    bg_overlay_opacity: 20,
    bg_fit: 'cover',
    show_sky_animation: true,
  },
  promo: {
    enabled: false,
    banner_text: '🎁 Ưu đãi học phí đặc biệt tháng này — Đăng ký gói 1 Năm tiết kiệm ngay 66%!',
    ends_at: '',
  },
  display: {
    show_pricing: true,
    show_smart_filter: true,
    show_roadmap: true,
    font_scale: 100,
    card_radius: 'round',
    footer_text: 'Vuihoccungcon • 200 trò chơi giáo dục sớm chuẩn 5 lĩnh vực Bộ GD&ĐT • Không quảng cáo',
  },
  safety: {
    session_limit_min: 20,
    daily_limit_min: 60,
    enable_kid_lock: true,
    break_reminder_text: 'Bé học rất ngoan rồi! Mình nghỉ mắt 20 giây, uống ngụm nước và vận động nhẹ cùng bố mẹ nhé!',
  },
  version: '',
  revision: 0,
  certificate: {
    cert_title: 'PHIẾU BÉ NGOAN',
    cert_org: 'VUIHOCCUNGCON',
    cert_signer_name: 'Cô Trang',
    cert_signer_role: 'Giáo viên chủ nhiệm',
    cert_default_note: 'Con rất ngoan, tập trung và hoàn thành xuất sắc bài học hôm nay!',
    flowers_per_cert: 3,
    show_child_photo: true,
  },
  points: {
    points_per_game: 10,
    points_bonus_3flowers: 20,
    daily_checkin_points: 5,
    allow_parent_custom_bg: true,
    allow_parent_avatar_upload: true,
  },
  ranks: [
    { id: 'mam', icon: '🌱', label: 'Mầm Non', min: 0 },
    { id: 'cham', icon: '🌼', label: 'Bé Chăm Ngoan', min: 100 },
    { id: 'sieng', icon: '🌟', label: 'Bé Siêng Năng', min: 300 },
    { id: 'gioi', icon: '🏅', label: 'Bé Giỏi Giang', min: 700 },
    { id: 'xuatsac', icon: '👑', label: 'Bé Xuất Sắc', min: 1500 },
  ],
};

export const THEME_PRESETS = [
  { id: 'sky_pastel', name: 'Bầu Trời Cổ Tích', swatch: 'linear-gradient(135deg, #38BDF8, #8CE9A9)' },
  { id: 'co_trang_rose', name: 'Hồng Đào Cô Trang', swatch: 'linear-gradient(135deg, #FF7EB6, #FFD1DC)' },
  { id: 'montessori_mint', name: 'Xanh Lá Tự Nhiên', swatch: 'linear-gradient(135deg, #25C27A, #A7F3D0)' },
  { id: 'sunshine_honey', name: 'Vàng Nắng Mật Ong', swatch: 'linear-gradient(135deg, #FFB800, #FFE082)' },
  { id: 'lavender_dream', name: 'Tím Mơ Mộng', swatch: 'linear-gradient(135deg, #8B68F6, #D8B4FE)' },
];

class SiteConfigStore {
  constructor() {
    this.data =
      typeof structuredClone === 'function'
        ? structuredClone(DEFAULT_PUBLIC_CONFIG)
        : JSON.parse(JSON.stringify(DEFAULT_PUBLIC_CONFIG));
    this._listeners = new Set();
    this._autoSyncStarted = false;
    this._bc = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this._bc = new BroadcastChannel('cotrang_site_config');
        this._bc.onmessage = (ev) => {
          if (ev?.data?.type === 'site_config_updated' && ev.data.config) {
            this.setConfig(ev.data.config, { broadcast: false });
          }
        };
      }
    } catch {}
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify() {
    this._listeners.forEach((fn) => {
      try {
        fn(this.data);
      } catch {}
    });
  }

  startAutoSync() {
    if (this._autoSyncStarted || typeof window === 'undefined') return;
    this._autoSyncStarted = true;
    const checkFresh = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const res = await api.getSiteConfig();
        if (res && typeof res === 'object') {
          const curRev = Number(this.data?.revision || 0);
          const nextRev = Number(res.revision || 0);
          if (nextRev > curRev || (nextRev === curRev && res.version && res.version !== this.data?.version)) {
            this.setConfig(res, { broadcast: false });
          }
        }
      } catch {}
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkFresh();
    });
    setInterval(checkFresh, 60000);
  }

  async load() {
    try {
      const res = await api.getSiteConfig();
      if (res && typeof res === 'object') {
        this.setConfig(res, { broadcast: false });
      }
    } catch {}
    return this.data;
  }

  setConfig(next, { broadcast = true } = {}) {
    if (!next || typeof next !== 'object') return;
    const curRev = Number(this.data?.revision || 0);
    const hasNextRev = typeof next.revision === 'number' || (typeof next.revision === 'string' && next.revision !== '');
    const nextRev = hasNextRev ? Number(next.revision) : curRev;
    if (hasNextRev && nextRev < curRev) {
      // Reject stale poll/broadcast older than our already-applied revision
      return;
    }
    this.data = {
      ...DEFAULT_PUBLIC_CONFIG,
      ...next,
      trial: { ...DEFAULT_PUBLIC_CONFIG.trial, ...(next.trial || {}) },
      bank: { ...DEFAULT_PUBLIC_CONFIG.bank, ...(next.bank || {}) },
      brand: { ...DEFAULT_PUBLIC_CONFIG.brand, ...(next.brand || {}) },
      certificate: { ...DEFAULT_PUBLIC_CONFIG.certificate, ...(next.certificate || {}) },
      points: { ...DEFAULT_PUBLIC_CONFIG.points, ...(next.points || {}) },
      promo: { ...DEFAULT_PUBLIC_CONFIG.promo, ...(next.promo || {}) },
      display: { ...DEFAULT_PUBLIC_CONFIG.display, ...(next.display || {}) },
      safety: { ...DEFAULT_PUBLIC_CONFIG.safety, ...(next.safety || {}) },
      version: next.version || this.data?.version || '',
      revision: Math.max(curRev, Number.isFinite(nextRev) ? nextRev : curRev),
    };
    this.applyTheme();
    this._notify();
    if (broadcast && this._bc) {
      try {
        this._bc.postMessage({ type: 'site_config_updated', config: this.data });
      } catch {}
    }
  }

  get brand() {
    return this.data.brand || DEFAULT_PUBLIC_CONFIG.brand;
  }
  get trial() {
    return this.data.trial || DEFAULT_PUBLIC_CONFIG.trial;
  }
  get bank() {
    return this.data.bank || DEFAULT_PUBLIC_CONFIG.bank;
  }
  get plans() {
    return this.data.plans || DEFAULT_PUBLIC_CONFIG.plans;
  }
  get certificate() {
    return this.data.certificate || DEFAULT_PUBLIC_CONFIG.certificate;
  }
  get points() {
    return this.data.points || DEFAULT_PUBLIC_CONFIG.points;
  }
  get promo() {
    return this.data.promo || DEFAULT_PUBLIC_CONFIG.promo;
  }
  get display() {
    return this.data.display || DEFAULT_PUBLIC_CONFIG.display;
  }
  get safety() {
    return this.data.safety || DEFAULT_PUBLIC_CONFIG.safety;
  }

  applyTheme() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const br = this.brand;
    const dp = this.display;
    document.documentElement.dataset.theme = br.theme_preset || 'sky_pastel';
    const scale = Math.max(90, Math.min(125, Number(dp.font_scale || 100)));
    document.documentElement.style.fontSize = `${(scale / 100) * 16}px`;
    const radiusMap = { sharp: '12px', round: '22px', pill: '30px' };
    document.documentElement.style.setProperty('--radius-card', radiusMap[dp.card_radius] || '22px');
    if (document.body) {
      const op = Math.max(0, Math.min(85, Number(br.bg_overlay_opacity ?? 20))) / 100;
      document.body.style.setProperty('--custom-bg-overlay', op.toFixed(2));
      document.body.style.setProperty('--custom-bg-fit', br.bg_fit === 'contain' ? 'contain' : 'cover');
      document.body.classList.toggle('hide-sky-anim', br.show_sky_animation === false);
    }
    if (br.site_title && br.hero_title) {
      document.title = `${br.site_title} — ${br.hero_title}`;
    }
  }
}

export const siteConfig = new SiteConfigStore();

class SiteMediaStore {
  constructor() {
    this.map = {};
    this._dataUriCache = new Map();
    this._currentUser = null;
  }

  async load() {
    try {
      const res = await api.getSiteMedia();
      this.setMap(res?.media || {});
    } catch {}
    return this.map;
  }

  setMap(nextMap) {
    this.map = nextMap && typeof nextMap === 'object' ? { ...nextMap } : {};
    this.applyBackground(this._currentUser);
  }

  get(slot) {
    return this.map[slot] || null;
  }

  getCoverHero1() {
    return this.map.cover_hero_1 || '/images/co-trang-portrait.jpg';
  }

  getCoverHero2() {
    return this.map.cover_hero_2 || '/images/co-trang-classroom.jpg';
  }

  getPromoSlide(n) {
    return this.map[`promo_slide_${n}`] || null;
  }

  getHeroSlide(n) {
    const custom = this.map[`hero_slide_${n}`];
    if (custom) return custom;
    if (n === 1) return '/images/hero-slide-1.jpg';
    if (n === 2) return '/images/hero-slide-2.jpg';
    return null;
  }

  getTeacherAvatar() {
    return this.map.teacher_avatar || '/images/co-trang-portrait.jpg';
  }

  getCoverBg() {
    return this.map.cover_bg || null;
  }

  getWorldCardImage(topicId) {
    return this.map[`world_card:${topicId}`] || null;
  }

  applyGlobalBackground() {
    this.applyBackground(this._currentUser);
  }

  applyBackground(user = null) {
    this._currentUser = user || null;
    if (typeof document === 'undefined' || !document.body) return;
    // Priority: 1. Per-account custom background (user_bg:<uid>) -> 2. Global site_bg -> 3. Animated kids sky
    const userBg = user?.user_bg_url || '';
    const globalBg = this.map.site_bg || '';
    const chosenBg = userBg || globalBg;
    if (chosenBg) {
      document.body.style.setProperty('--custom-site-bg', `url("${chosenBg}")`);
      document.body.classList.add('has-custom-bg');
    } else {
      document.body.style.removeProperty('--custom-site-bg');
      document.body.classList.remove('has-custom-bg');
    }
    siteConfig.applyTheme();
  }

  async urlToDataUri(url, strict = false) {
    if (!url) return null;
    if (this._dataUriCache.has(url)) return this._dataUriCache.get(url);
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const dataUri = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      this._dataUriCache.set(url, dataUri);
      return dataUri;
    } catch {
      if (strict) throw new Error('Không tải được ảnh tùy chỉnh để xuất PNG. Vui lòng thử lại.');
      return null;
    }
  }

  async getCertBgDataUri(strict = false) {
    return this.urlToDataUri(this.map.cert_bg, strict);
  }

  async getChildPhotoDataUri(child) {
    if (!child?.avatar_url) return null;
    return this.urlToDataUri(child.avatar_url, false);
  }
}

export const siteMedia = new SiteMediaStore();

/**
 * Resize and compress any selected image file (Mac / Windows / iPad / iPhone)
 * cleanly into a lightweight PNG/JPEG blob <= 1.2 MB before uploading.
 */
export async function compressImageFile(file, maxSide = 1400) {
  if (!file) throw new Error('Chưa chọn tệp ảnh.');
  if (!/^image\/(png|jpe?g|webp)$/i.test(file.type || '')) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP.');
  }

  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(url);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không thể đọc tệp ảnh này.'));
    };
    el.src = url;
  });

  const srcW = img.naturalWidth || img.width || 800;
  const srcH = img.naturalHeight || img.height || 600;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));

  const cv = document.createElement('canvas');
  cv.width = dstW;
  cv.height = dstH;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, dstW, dstH);

  const isPng = file.type === 'image/png';
  const targetType = isPng && dstW * dstH <= 900 * 900 ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((resolve) => cv.toBlob(resolve, targetType, 0.86));
  if (!blob) throw new Error('Không thể nén ảnh trên trình duyệt này.');
  return blob;
}
