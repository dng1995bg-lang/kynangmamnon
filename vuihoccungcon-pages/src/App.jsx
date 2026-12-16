import React, { Component, Suspense, useEffect, useMemo, useState } from 'react';
import { GAMES_CONFIG, SKILL_GROUPS } from './data/gamesConfig.js';
import {
  AVATARS,
  loadProgress,
  playTap,
  recordGameResult,
  speakVi,
  stopSpeak,
  unlockAudio,
  updateProfile,
} from './utils';

class GameErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 text-center shadow-lg border-2 border-rose-200">
          <div className="text-4xl mb-2">🧸</div>
          <h2 className="text-xl font-black text-slate-800">Trò chơi đang nghỉ giải lao một chút!</h2>
          <p className="text-sm text-slate-500 mt-1 mb-4">Bé quay lại trang chủ chọn trò khác nhé.</p>
          <button
            type="button"
            onClick={this.props.onBack}
            className="px-5 py-2.5 rounded-2xl bg-sky-500 text-white font-extrabold"
          >
            ← Về Trang Chủ
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const PAGES_VERSION = 'v1.5';
const PAGES_CONTACT = {
  facebook: 'https://vuihoccungcon.ap.vn/',
  messenger: 'https://vuihoccungcon.ap.vn/',
  zalo: 'https://zalo.me/0355346135',
  phone: '0355346135',
  phoneDisplay: '0355.346.135',
};
const PAGES_RELEASES = [
  {
    version: 'v1.5',
    date: '16/12/2026',
    title: 'Bìa Đẳng Cấp Kiểu Monkey, 2 Thanh Ảnh Chuyển Đổi & Dải 5 Chỉ Số Nổi Bật',
    notes: [
      'Nâng cấp thanh đầu trang trắng thanh lịch kèm thanh ưu đãi tự chạy trên cùng',
      'Thêm banner ảnh lớn chuyển cảnh với 2 hình minh họa phòng thu siêu nét',
      'Thêm dải 5 chỉ số nổi bật & tối ưu hoàn hảo khi cầm dọc điện thoại',
    ],
  },
  {
    version: 'v1.4',
    date: '16/12/2026',
    title: 'Logo Động Mẹ Dạy Con Vui Vẻ & Bìa Nhiều Hình Ngộ Nghĩnh Ít Chữ',
    notes: [
      'Logo hoạt hình động "Mẹ dạy con vui vẻ" mở màn 2.4 giây (bấm vào Logo để xem lại)',
      'Đầu trang ít chữ, nhiều hình minh họa & thẻ trò chơi rực rỡ cho bé 2–5 tuổi',
      'Giữ trọn nút Cập nhật, Lịch nhắc học 7h–8h–9h tối & 4 nút Facebook/Messenger/Zalo/Hotline',
    ],
  },
  {
    version: 'v1.3',
    date: '16/12/2026',
    title: 'Nâng cấp Logo rực rỡ lớn nổi bật, Nhân vật hoạt hình động & Nút Facebook/Messenger/Zalo/Hotline',
    notes: [
      'Logo & chữ Vuihoccungcon to, rực rỡ cầu vồng nổi bật ngay đầu trang',
      'Thêm dàn nhân vật hoạt hình động sinh động (Thỏ Mây, Capybara, Khủng Long Nhí)',
      'Thêm cụm nút liên hệ nhanh góc phải: Facebook, Messenger, Zalo & Gọi Hotline 0355.346.135',
    ],
  },
  {
    version: 'v1.2',
    date: '16/12/2026',
    title: 'Thêm nút Cập nhật 1 chạm & Lịch nhắc học 7h–8h–9h tối cùng Cô Trang',
    notes: [
      'Nút Cập nhật giúp làm mới & tải trò chơi mới chỉ bằng 1 chạm',
      'Lịch nhắc học buổi tối 19h, 20h, 21h kèm giọng Cô Trang năn nỉ khi bé chưa vào học',
      'Hỗ trợ tải file lịch nhắc (.ics) tự reo trên iPhone, Android, Mac & Windows',
    ],
  },
  {
    version: 'v1.1',
    date: '16/12/2026',
    title: 'Ra mắt Phòng Chơi Diệu Kỳ (Bếp Nấu Súp & Đàn Gỗ Cầu Vồng)',
    notes: [
      'Đổi tên sạch bản quyền sang Phòng Chơi Diệu Kỳ',
      'Tối ưu tốc độ tải < 300ms trên Cloudflare Pages',
    ],
  },
];

function localDateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function icsEscape(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out = [];
  let cur = '';
  for (const ch of line) {
    const next = cur + ch;
    if (encoder.encode(next).length > (out.length === 0 ? 75 : 74)) {
      out.push(cur);
      cur = ch;
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  return out.join('\r\n ');
}

function downloadPagesIcs(childName) {
  const today = new Date();
  const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const slots = [
    { t: '1900', label: '7h tối', msg: `Bé ${childName} ơi, Cô Trang đây! Mình chơi một chút cho vui nhé!` },
    { t: '2000', label: '8h tối', msg: `Bé ${childName} ơi, Cô Trang nhớ bé quá à! Vào chơi 5 phút với Cô nha!` },
    { t: '2100', label: '9h tối', msg: `Bé ${childName} yêu ơi, sắp ngủ rồi! Chơi 1 trò ngắn nhận Phiếu Bé Ngoan nhé!` },
  ];
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vuihoccungcon//Pages Reminder//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  slots.forEach((s, i) => {
    lines.push(
      'BEGIN:VEVENT',
      `UID:vuihoccungcon-pages-${i + 1}-${s.t}@vuihoccungcon.ap.vn`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${ymd}T${s.t}00`,
      'DURATION:PT15M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${icsEscape(`Nhắc bé học Vuihoccungcon (${s.label})`)}`,
      `DESCRIPTION:${icsEscape(`${s.msg}\nhttps://vuihoccungcon-pages.pages.dev/`)}`,
      'URL:https://vuihoccungcon-pages.pages.dev/',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(s.msg)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  const folded = lines.map(foldIcsLine).join('\r\n') + '\r\n';
  const blob = new Blob([folded], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lich-nhac-hoc-vuihoccungcon.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function MomChildSvg({ mini = false, idPrefix = 'pmc' }) {
  return (
    <svg viewBox="0 0 320 320" className="w-full h-full block" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${idPrefix}-sky`} cx="50%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#FFFDF5" />
          <stop offset="56%" stopColor="#FFF0F8" />
          <stop offset="100%" stopColor="#E0F2FE" />
        </radialGradient>
        <linearGradient id={`${idPrefix}-rb`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="30%" stopColor="#FBBF24" />
          <stop offset="62%" stopColor="#34D399" />
          <stop offset="85%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <clipPath id={`${idPrefix}-cl`}>
          <circle cx="160" cy="160" r="142" />
        </clipPath>
      </defs>
      <circle cx="160" cy="160" r="151" fill="none" stroke={`url(#${idPrefix}-rb)`} strokeWidth={mini ? 12 : 9} strokeDasharray="30 9" className="mc-ring-spin" />
      <circle cx="160" cy="160" r="142" fill={`url(#${idPrefix}-sky)`} stroke="#FFFFFF" strokeWidth="6" />
      <g clipPath={`url(#${idPrefix}-cl)`}>
        <ellipse cx="160" cy="288" rx="164" ry="64" fill="#BBF7D0" opacity="0.65" />
        {!mini && (
          <>
            <circle cx="80" cy="86" r="16" fill="#FEF08A" stroke="#F59E0B" strokeWidth="2.5" />
            <text x="80" y="92" textAnchor="middle" fontWeight="900" fontSize="17" fill="#B45309">1</text>
            <circle cx="160" cy="54" r="17" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="2.5" />
            <text x="160" y="61" textAnchor="middle" fontWeight="900" fontSize="16" fill="#F59E0B">★</text>
            <circle cx="240" cy="86" r="16" fill="#FCE7F3" stroke="#EC4899" strokeWidth="2.5" />
            <text x="240" y="92" textAnchor="middle" fontWeight="900" fontSize="16" fill="#BE185D">A</text>
          </>
        )}
        <g>
          <path d="M62 276 C64 218, 78 192, 108 192 C136 192, 150 218, 152 276 Z" fill="#FF7EB3" />
          <g className="mc-mom-head">
            <circle cx="96" cy="100" r="22" fill="#3B2424" />
            <circle cx="108" cy="142" r="44" fill="#3B2424" />
            <circle cx="112" cy="98" r="7.5" fill="#FF6B9D" />
            <path d="M72 128 Q108 102 145 128" fill="none" stroke="#FBBF24" strokeWidth="6.5" strokeLinecap="round" />
            <circle cx="110" cy="148" r="35" fill="#FFD9B8" />
            <circle cx="98" cy="148" r="4.5" fill="#1E293B" />
            <circle cx="124" cy="148" r="4.5" fill="#1E293B" />
            <ellipse cx="89" cy="158" rx="6" ry="3.8" fill="#FDA4AF" opacity="0.65" />
            <ellipse cx="133" cy="158" rx="6" ry="3.8" fill="#FDA4AF" opacity="0.65" />
            <path d="M100 161 Q111 173 123 161" fill="none" stroke="#9F1239" strokeWidth="3.6" strokeLinecap="round" />
          </g>
        </g>
        <g className="mc-kid">
          <path d="M174 276 C176 228, 190 208, 212 208 C234 208, 248 228, 250 276 Z" fill="#38BDF8" />
          <circle cx="212" cy="168" r="34" fill="#FFE0C2" />
          <circle cx="183" cy="144" r="10" fill="#3B2424" />
          <circle cx="241" cy="144" r="10" fill="#3B2424" />
          <circle cx="200" cy="168" r="4.4" fill="#1E293B" />
          <circle cx="224" cy="168" r="4.4" fill="#1E293B" />
          <ellipse cx="190" cy="177" rx="6" ry="4" fill="#FDA4AF" opacity="0.72" />
          <ellipse cx="234" cy="177" rx="6" ry="4" fill="#FDA4AF" opacity="0.72" />
          <path d="M202 178 Q212 192 222 178 Z" fill="#FB7185" stroke="#9F1239" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
        <path d="M104 244 Q134 232 160 246 L160 282 Q134 268 104 278 Z" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="3.5" />
        <path d="M216 244 Q186 232 160 246 L160 282 Q186 268 216 278 Z" fill="#F0F9FF" stroke="#0EA5E9" strokeWidth="3.5" />
      </g>
    </svg>
  );
}

export default function App() {
  const [progress, setProgress] = useState(() => loadProgress());
  const [skillFilter, setSkillFilter] = useState('all');
  const [activeGameId, setActiveGameId] = useState(null);
  const [rewardBanner, setRewardBanner] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCertsModal, setShowCertsModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [pleadLevel, setPleadLevel] = useState(null);
  const [promoIdx, setPromoIdx] = useState(0);
  const [heroIdx, setHeroIdx] = useState(0);
  const [slidersPaused, setSlidersPaused] = useState(false);
  const [showIntro, setShowIntro] = useState(() => {
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return false;
      if (sessionStorage.getItem('vhcc_pages_intro_v14') === '1') return false;
      sessionStorage.setItem('vhcc_pages_intro_v14', '1');
      return true;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!showIntro) return;
    const t = setTimeout(() => setShowIntro(false), 2400);
    const onKey = (e) => { if (e.key === 'Escape') setShowIntro(false); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [showIntro]);

  // Auto-advance top promo & hero sliders (pauses on hover, active game, intro or reduced motion)
  useEffect(() => {
    if (activeGameId || showIntro || slidersPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    const pIv = setInterval(() => setPromoIdx((v) => (v + 1) % 3), 4500);
    const hIv = setInterval(() => setHeroIdx((v) => (v + 1) % 2), 5500);
    return () => { clearInterval(pIv); clearInterval(hIv); };
  }, [activeGameId, showIntro, slidersPaused]);
  const [remEnabled, setRemEnabled] = useState(() => {
    try { return localStorage.getItem('vp_rem_enabled') !== '0'; } catch { return true; }
  });
  const [studiedToday, setStudiedToday] = useState(() => {
    try { return localStorage.getItem(`vp_studied_${localDateKey()}`) === '1'; } catch { return false; }
  });

  const activeGame = useMemo(() => GAMES_CONFIG.find((g) => g.id === activeGameId) || null, [activeGameId]);
  const visibleGames = useMemo(
    () => (skillFilter === 'all' ? GAMES_CONFIG : GAMES_CONFIG.filter((g) => g.skillGroup === skillFilter)),
    [skillFilter]
  );

  const handleOpenGame = (game) => {
    unlockAudio();
    playTap();
    setRewardBanner(null);
    setActiveGameId(game.id);
  };

  const handleBack = () => {
    stopSpeak();
    setActiveGameId(null);
  };

  const handleComplete = (stars) => {
    if (!activeGame) return;
    try { localStorage.setItem(`vp_studied_${localDateKey()}`, '1'); } catch {}
    setStudiedToday(true);
    const { state, starsEarned, newCert } = recordGameResult(activeGame, stars);
    setProgress(state);
    setActiveGameId(null);
    setRewardBanner({
      gameTitle: activeGame.title,
      childName: state.profile.name,
      starsEarned,
      newCert,
    });
  };

  // Evening study reminder watcher (19:00, 20:00, 21:00) with midnight rollover reset
  useEffect(() => {
    if (!remEnabled || activeGameId) return;
    const check = () => {
      const now = new Date();
      const day = localDateKey(now);
      let isStudied = false;
      try { isStudied = localStorage.getItem(`vp_studied_${day}`) === '1'; } catch {}
      setStudiedToday((prev) => (prev === isStudied ? prev : isStudied));
      if (isStudied) return;
      const hh = now.getHours();
      if (hh < 19 || hh > 23) return;
      try {
        if (localStorage.getItem(`vp_skip_${day}`) === '1') return;
        const lvl = hh >= 21 ? 3 : hh >= 20 ? 2 : 1;
        const firedKey = `vp_fired_${day}_${lvl}`;
        if (localStorage.getItem(firedKey) === '1') return;
        localStorage.setItem(firedKey, '1');
        setPleadLevel(lvl);
      } catch {}
    };
    const t = setTimeout(check, 2000);
    const iv = setInterval(check, 60000);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [remEnabled, activeGameId]);

  // Trigger congratulatory speech AFTER the outgoing game has unmounted & run its stopSpeak() cleanup
  useEffect(() => {
    if (!activeGameId && rewardBanner) {
      const id = setTimeout(() => {
        speakVi(`Hoan hô ${rewardBanner.childName}! Con đạt ${rewardBanner.starsEarned} ngôi sao ở trò ${rewardBanner.gameTitle}!`);
      }, 120);
      return () => clearTimeout(id);
    }
  }, [activeGameId, rewardBanner]);

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const next = updateProfile({
      name: String(fd.get('name') || 'Bé Bông').trim(),
      age: Number(fd.get('age') || 4),
      avatar: String(fd.get('avatar') || progress.profile.avatar),
    });
    setProgress(next);
    setShowProfileModal(false);
    playTap();
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50 pb-14">
      {/* Animated Mom & Child Intro Logo Splash */}
      {showIntro && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vui Học Cùng Con"
          onClick={() => setShowIntro(false)}
          className="fixed inset-0 z-50 bg-gradient-to-br from-rose-50 via-sky-50 to-amber-50 grid place-items-center p-5"
        >
          <div className="flex flex-col items-center text-center gap-4 anim-pop">
            <div className="w-56 h-56 sm:w-64 sm:h-64 drop-shadow-2xl">
              <MomChildSvg idPrefix="splash-pmc" />
            </div>
            <div className="text-3xl sm:text-5xl font-black bg-gradient-to-r from-rose-500 via-amber-500 via-emerald-500 to-sky-500 bg-clip-text text-transparent">
              Vui Học Cùng Con
            </div>
            <div className="px-4 py-1.5 rounded-full bg-white border-2 border-amber-300 text-amber-800 font-black text-sm shadow">
              ✨ Mẹ dạy con vui mỗi ngày • Bé 2–5 Tuổi ✨
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIntro(false)}
            className="fixed right-5 bottom-5 px-4 py-2 rounded-full bg-white border-2 border-sky-200 text-sky-700 font-black text-sm shadow-md"
          >
            Bỏ qua →
          </button>
        </div>
      )}

      {/* Header — Clean Monkey-Style Pure White Flagship Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-100 shadow-sm">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 py-2 flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (activeGame) { handleBack(); return; }
              playTap();
              setShowIntro(true);
            }}
            title="Bấm xem lại Logo hoạt hình Mẹ dạy con"
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <span className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white shadow flex-shrink-0 p-0.5">
              <MomChildSvg mini idPrefix="hdr-pmc" />
              <span className="absolute -top-1 -right-1 text-xs" aria-hidden="true">✨</span>
            </span>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-black leading-none tracking-tight bg-gradient-to-r from-rose-500 via-amber-500 to-sky-500 bg-clip-text text-transparent truncate max-w-[44vw] sm:max-w-none">
                Vuihoccungcon
              </div>
              <div className="hidden sm:block text-[11px] font-extrabold text-slate-500 mt-0.5">
                🌸 Cô Trang • Bé 2–5 Tuổi
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => { playTap(); setShowUpdateModal(true); }}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-extrabold text-xs sm:text-sm text-emerald-800"
              title="Kiểm tra & cập nhật trò chơi mới"
            >
              🔄 <span className="hidden sm:inline">Cập nhật</span> ({PAGES_VERSION})
            </button>
            <button
              type="button"
              onClick={() => { playTap(); setShowReminderModal(true); }}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 font-extrabold text-xs sm:text-sm text-rose-700"
              title="Lịch nhắc học 7h–8h–9h tối cùng Cô Trang"
            >
              ⏰ <span className="hidden sm:inline">Nhắc học</span>
            </button>
            <button
              type="button"
              onClick={() => { playTap(); setShowProfileModal(true); }}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 font-extrabold text-xs sm:text-sm text-sky-900 flex items-center gap-1"
            >
              <span>{progress.profile.avatar}</span>
              <span className="max-w-[78px] sm:max-w-none truncate">{progress.profile.name}</span>
            </button>
            <button
              type="button"
              onClick={() => { playTap(); setShowCertsModal(true); }}
              className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-rose-500 text-white font-black text-xs sm:text-sm shadow-sm hover:bg-rose-600"
            >
              ⭐ {progress.totalStars} • 🏅 {progress.certificates.length}
            </button>
          </div>
        </div>
      </header>

      {/* Top Promo Auto-Sliding Banner + Editorial Hero Carousel + 5-Column Trust Bar */}
      {!activeGame && (
        <div onMouseEnter={() => setSlidersPaused(true)} onMouseLeave={() => setSlidersPaused(false)}>
          {/* Top Promo Strip */}
          <section className="relative w-full h-[72px] sm:h-[94px] overflow-hidden">
            {[
              { bg: 'from-rose-400 via-amber-400 to-cyan-400', img: '/images/promo-banner-1.jpg', tag: 'VUIHOCCUNGCON 2026', txt: 'HỌC QUA CHƠI MIỄN PHÍ — TỰ LƯU SAO & PHIẾU BÉ NGOAN!', cta: 'CHƠI NGAY' },
              { bg: 'from-blue-600 via-sky-500 to-emerald-400', img: null, tag: 'LỊCH NHẮC HỌC 19H–20H–21H', txt: 'CÔ TRANG TỰ ĐỘNG NHẮC & NĂN NỈ BÉ VÀO HỌC MỖI TỐI!', cta: 'CÀI LỊCH' },
              { bg: 'from-purple-600 via-pink-500 to-amber-400', img: null, tag: 'PHÒNG CHƠI DIỆU KỲ', txt: 'MỞ TỨC THÌ TRÊN IPHONE, IPAD, ANDROID, MACBOOK & WINDOWS!', cta: 'KHÁM PHÁ' },
            ].map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => { playTap(); if (i === 1) setShowReminderModal(true); else document.getElementById('pages-games-grid')?.scrollIntoView({ behavior: 'smooth' }); }}
                className={`absolute inset-0 w-full h-full bg-gradient-to-r ${s.bg} transition-opacity duration-500 flex items-center justify-center px-3 sm:px-10 text-left ${promoIdx === i ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'}`}
              >
                {s.img && <img src={s.img} alt="" className="absolute inset-0 w-full h-full object-cover object-center opacity-85" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                <div className="relative z-10 max-w-5xl w-full flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-white/95 text-rose-700 font-black text-[10px] sm:text-xs">{s.tag}</span>
                    <div className="text-white font-black text-xs sm:text-lg drop-shadow truncate">{s.txt}</div>
                  </div>
                  <span className="flex-shrink-0 px-3 sm:px-4 py-1.5 rounded-full bg-amber-300 text-amber-950 font-black text-[11px] sm:text-xs shadow">{s.cta}</span>
                </div>
              </button>
            ))}
          </section>

          {/* Editorial Hero Image Carousel */}
          <section className="relative w-full h-[300px] sm:h-[380px] bg-slate-900 overflow-hidden">
            {[
              { img: '/images/hero-slide-1.jpg', scrim: 'from-stone-950/75 via-stone-900/45 to-transparent', title: 'Vuihoccungcon', sub: `Chào ${progress.profile.name}! Học vui toàn diện cho bé 2–5 tuổi cùng Cô Trang` },
              { img: '/images/hero-slide-2.jpg', scrim: 'from-indigo-950/80 via-blue-900/45 to-transparent', title: 'Học Mà Chơi', sub: 'Phòng Chơi Diệu Kỳ, Toán Tư Duy, Tiếng Anh & Phiếu Bé Ngoan siêu vui!' },
            ].map((hs, i) => (
              <div
                key={i}
                className={`absolute inset-0 transition-opacity duration-700 flex items-center ${heroIdx === i ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'}`}
              >
                <img src={hs.img} alt={hs.title} className="absolute inset-0 w-full h-full object-cover object-center" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                <div className={`absolute inset-0 bg-gradient-to-r ${hs.scrim}`} />
                <div className="relative z-10 max-w-6xl w-full mx-auto px-5 sm:px-10 pr-16 sm:pr-10">
                  <div className="max-w-xl text-white">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span className="px-2.5 py-1 rounded-lg bg-white/20 backdrop-blur border border-white/40 text-[11px] font-extrabold">🏆 Chuẩn Bộ GD&amp;ĐT</span>
                      <span className="px-2.5 py-1 rounded-lg bg-white/20 backdrop-blur border border-white/40 text-[11px] font-extrabold">🧸 Phòng Chơi Diệu Kỳ</span>
                      <span className="px-2.5 py-1 rounded-lg bg-white/20 backdrop-blur border border-white/40 text-[11px] font-extrabold">🏅 Phiếu Bé Ngoan</span>
                    </div>
                    <h1 className="text-3xl sm:text-5xl font-black leading-tight drop-shadow">{hs.title}</h1>
                    <p className="text-sm sm:text-lg font-bold text-white/95 mt-1.5 drop-shadow">{hs.sub}</p>
                    <div className="text-amber-300 text-lg tracking-widest mt-1 mb-3">★★★★★</div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => { playTap(); document.getElementById('pages-games-grid')?.scrollIntoView({ behavior: 'smooth' }); }}
                        className="px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-black text-sm sm:text-base shadow-lg"
                      >
                        🎮 Vào chơi ngay!
                      </button>
                      <a
                        href="https://vuihoccungcon.ap.vn/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur border-2 border-white/75 text-white font-black text-sm sm:text-base"
                      >
                        🚀 Bản đầy đủ 260 trò
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex gap-2">
              {[0, 1].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setHeroIdx(d)}
                  aria-label={`Ảnh bìa ${d + 1}`}
                  className={`h-2.5 rounded-full transition-all ${heroIdx === d ? 'w-7 bg-white' : 'w-2.5 bg-white/55'}`}
                />
              ))}
            </div>
          </section>

          {/* 5-Column Trust & Impact Stats Strip */}
          <section className="bg-white border-b border-slate-100 shadow-sm">
            <div className="max-w-6xl mx-auto px-3 py-3 grid grid-cols-2 sm:grid-cols-5 gap-2 sm:divide-x sm:divide-rose-100 text-center">
              {[
                { ico: '🏆', num: `${GAMES_CONFIG.length} Trò`, txt: 'Mở tức thì 0.3s' },
                { ico: '⭐', num: `${progress.totalStars} Sao`, txt: 'Bé đã sưu tầm' },
                { ico: '🏅', num: `${progress.certificates.length} Phiếu`, txt: 'Phiếu Bé Ngoan' },
                { ico: '🔒', num: '100%', txt: 'Không quảng cáo' },
                { ico: '📱', num: 'Đa Thiết Bị', txt: 'iOS · Android · PC' },
              ].map((st, idx) => (
                <div key={idx} className={`px-2 py-1 ${idx === 4 ? 'col-span-2 sm:col-span-1' : ''}`}>
                  <div className="text-lg leading-none">{st.ico}</div>
                  <div className="text-base sm:text-lg font-black text-rose-600 leading-tight mt-0.5">{st.num}</div>
                  <div className="text-[11px] font-bold text-slate-600">{st.txt}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 pt-6" id="pages-games-grid">
        {rewardBanner && !activeGame && (
          <div className="anim-pop mb-6 rounded-3xl bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 p-5 text-white shadow-lg flex items-center justify-between gap-4 flex-wrap">
            <div>
              <div className="text-sm font-black uppercase tracking-wide opacity-90">🎉 Chúc mừng {progress.profile.name}!</div>
              <div className="text-xl sm:text-2xl font-black mt-0.5">
                Bé nhận {'⭐'.repeat(Math.max(1, rewardBanner.starsEarned))} tại trò “{rewardBanner.gameTitle}”
                {rewardBanner.newCert ? ' + 1 Phiếu Bé Ngoan!' : '!'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRewardBanner(null)}
              className="px-4 py-2 rounded-2xl bg-white/25 hover:bg-white/35 font-black text-sm"
            >
              Đóng
            </button>
          </div>
        )}

        {activeGame ? (
          <GameErrorBoundary onBack={handleBack}>
            <Suspense
              fallback={
                <div className="max-w-xl mx-auto bg-white rounded-3xl p-10 text-center font-extrabold text-slate-500 shadow">
                  ⏳ Đang mở trò chơi {activeGame.title}...
                </div>
              }
            >
              <activeGame.component
                childName={progress.profile.name}
                onComplete={handleComplete}
                onBack={handleBack}
              />
            </Suspense>
          </GameErrorBoundary>
        ) : (
          <>
            {/* Whimsical Low-Text Picture-Rich Hero Banner */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-white via-rose-50/70 to-sky-50/80 border-4 border-pink-200/80 shadow-md p-4 sm:p-6 mb-5 flex items-center justify-between gap-4 flex-wrap">
              <div className="relative z-10 flex flex-col gap-3">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                  Chào {progress.profile.name}! Chơi gì nào? 🎉
                </h2>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { id: 'math', icon: '🔢', label: 'Đếm Số', cls: 'bg-amber-100 border-amber-300' },
                    { id: 'logic', icon: '🧩', label: 'Tư Duy', cls: 'bg-pink-100 border-pink-300' },
                    { id: 'language', icon: '🇬🇧', label: 'ABC', cls: 'bg-sky-100 border-sky-300' },
                    { id: 'playroom', icon: '🍲', label: 'Bếp & Nhạc', cls: 'bg-emerald-100 border-emerald-300' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => { playTap(); setSkillFilter(st.id); }}
                      className={`px-3 py-1.5 rounded-2xl border-2 font-black text-sm text-slate-800 flex items-center gap-1.5 hover:-translate-y-0.5 transition-transform shadow-sm ${st.cls}`}
                    >
                      <span className="text-xl">{st.icon}</span>
                      <span>{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative z-10 flex items-center gap-3 flex-wrap">
                <div className="flex items-end gap-2 mr-1" aria-hidden="true">
                  <div className="anim-mascot w-14 h-14 rounded-2xl bg-white/95 border-2 border-sky-200 shadow-sm grid place-items-center">
                    <svg viewBox="0 0 64 64" width="46" height="46"><ellipse cx="23" cy="14" rx="6" ry="12" fill="#FFF" stroke="#93C5FD" strokeWidth="2.5"/><ellipse cx="41" cy="14" rx="6" ry="12" fill="#FFF" stroke="#93C5FD" strokeWidth="2.5"/><circle cx="32" cy="36" r="19" fill="#FFF" stroke="#93C5FD" strokeWidth="2.5"/><circle cx="25" cy="34" r="3" fill="#1E293B"/><circle cx="39" cy="34" r="3" fill="#1E293B"/><circle cx="20" cy="40" r="3.5" fill="#FDA4AF" opacity="0.7"/><circle cx="44" cy="40" r="3.5" fill="#FDA4AF" opacity="0.7"/><path d="M27 42 Q32 47 37 42" fill="none" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round"/></svg>
                  </div>
                  <div className="anim-mascot-delay w-16 h-16 rounded-2xl bg-white/95 border-2 border-amber-200 shadow-sm grid place-items-center">
                    <svg viewBox="0 0 64 64" width="52" height="52"><circle cx="19" cy="21" r="6" fill="#C68642"/><circle cx="45" cy="21" r="6" fill="#C68642"/><ellipse cx="32" cy="38" rx="22" ry="18" fill="#D99B58" stroke="#9A5B25" strokeWidth="2.4"/><ellipse cx="32" cy="42" rx="11" ry="7" fill="#F3C998"/><circle cx="23" cy="34" r="2.8" fill="#1E293B"/><circle cx="41" cy="34" r="2.8" fill="#1E293B"/><circle cx="32" cy="18" r="7" fill="#FB923C" stroke="#EA580C" strokeWidth="1.8"/><path d="M32 10 L35 6" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round"/></svg>
                  </div>
                  <div className="anim-mascot-slow w-14 h-14 rounded-2xl bg-white/95 border-2 border-emerald-200 shadow-sm grid place-items-center">
                    <svg viewBox="0 0 64 64" width="46" height="46"><circle cx="32" cy="36" r="19" fill="#4ADE80" stroke="#16A34A" strokeWidth="2.5"/><path d="M24 17 L28 11 L32 17 L36 11 L40 17" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.8"/><circle cx="25" cy="34" r="3" fill="#1E293B"/><circle cx="39" cy="34" r="3" fill="#1E293B"/><path d="M26 43 Q32 48 38 43" fill="none" stroke="#14532D" strokeWidth="2.5" strokeLinecap="round"/></svg>
                  </div>
                </div>
                <div className="flex gap-2 text-center">
                  <div className="px-3.5 py-2 rounded-2xl bg-amber-50 border-2 border-amber-200 font-black text-amber-700 text-lg">
                    ⭐ {progress.totalStars}
                  </div>
                  <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border-2 border-emerald-200 font-black text-emerald-700 text-lg">
                    🎮 {progress.playsCount}
                  </div>
                </div>
              </div>
            </section>

            {/* Skill Filters */}
            <div className="flex gap-2 flex-wrap mb-5">
              {SKILL_GROUPS.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => { playTap(); setSkillFilter(grp.id); }}
                  className={`px-4 py-2 rounded-2xl font-extrabold text-sm border-2 transition-colors ${
                    skillFilter === grp.id
                      ? 'bg-sky-500 text-white border-sky-500 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-sky-300'
                  }`}
                >
                  {grp.label}
                </button>
              ))}
            </div>

            {/* Dynamic Game Cards Grid from gamesConfig.js */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {visibleGames.map((game) => {
                const best = Number(progress.bestStarsByGame[game.id] || 0);
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => handleOpenGame(game)}
                    className="group text-left bg-white rounded-3xl border-3 border-white shadow-md hover:shadow-xl hover:-translate-y-1 transition-all overflow-hidden flex flex-col"
                  >
                    <div className={`h-28 bg-gradient-to-br ${game.color} flex items-center justify-center relative`}>
                      <span className="text-6xl group-hover:scale-110 transition-transform">{game.icon}</span>
                      <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-white/90 text-slate-800 font-black text-xs">
                        {game.ageRange}
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <span className={`inline-block px-2.5 py-0.5 rounded-full font-extrabold text-xs mb-1.5 ${game.badgeBg}`}>
                          {game.skillLabel}
                        </span>
                        <h3 className="text-lg font-black text-slate-900 leading-snug">{game.title}</h3>
                        <p className="text-xs font-bold text-slate-500 mt-1 line-clamp-2">{game.desc}</p>
                      </div>
                      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-sm font-black">
                        <span className="text-amber-500">
                          {[1, 2, 3].map((n) => (n <= best ? '★' : '☆')).join('')}
                        </span>
                        <span className="text-sky-600 group-hover:translate-x-0.5 transition-transform">Chơi ngay →</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>
          </>
        )}
      </main>

      {/* Edit Child Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-4" onClick={() => setShowProfileModal(false)}>
          <form
            onSubmit={handleSaveProfile}
            onClick={(e) => e.stopPropagation()}
            className="anim-pop bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <h2 className="text-xl font-black text-slate-900">👶 Hồ Sơ Của Bé (lưu trên thiết bị)</h2>
            <label className="block">
              <span className="text-sm font-extrabold text-slate-700">Tên của bé</span>
              <input
                name="name"
                defaultValue={progress.profile.name}
                maxLength={40}
                required
                className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 font-bold"
              />
            </label>
            <label className="block">
              <span className="text-sm font-extrabold text-slate-700">Độ tuổi</span>
              <select
                name="age"
                defaultValue={progress.profile.age}
                className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 font-bold"
              >
                {[2, 3, 4, 5, 6].map((a) => (
                  <option key={a} value={a}>{a} tuổi</option>
                ))}
              </select>
            </label>
            <div>
              <span className="text-sm font-extrabold text-slate-700 block mb-1.5">Chọn linh vật của bé</span>
              <div className="grid grid-cols-4 gap-2">
                {AVATARS.map((av) => (
                  <label key={av} className="cursor-pointer">
                    <input type="radio" name="avatar" value={av} defaultChecked={progress.profile.avatar === av} className="peer sr-only" />
                    <span className="grid place-items-center h-12 rounded-2xl border-2 border-slate-200 text-2xl peer-checked:border-sky-500 peer-checked:bg-sky-50">
                      {av}
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowProfileModal(false)} className="px-4 py-2 rounded-2xl bg-slate-100 font-extrabold">
                Hủy
              </button>
              <button type="submit" className="px-5 py-2 rounded-2xl bg-sky-500 text-white font-black">
                💾 Lưu Hồ Sơ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Phiếu Bé Ngoan Modal */}
      {showCertsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-4" onClick={() => setShowCertsModal(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="anim-pop bg-white rounded-3xl max-w-lg w-full max-h-[82vh] overflow-auto p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black text-amber-700">🏅 Bộ Sưu Tập Phiếu Bé Ngoan</h2>
              <button type="button" onClick={() => setShowCertsModal(false)} className="w-9 h-9 rounded-full bg-slate-100 font-black">
                ×
              </button>
            </div>
            {progress.certificates.length === 0 ? (
              <div className="text-center py-8 text-slate-500 font-bold">
                Bé hoàn thành bất kỳ trò chơi nào đạt từ 2⭐ trở lên để nhận Phiếu Bé Ngoan nhé!
              </div>
            ) : (
              <div className="space-y-3">
                {progress.certificates.map((cert) => (
                  <div key={cert.id} className="rounded-2xl bg-gradient-to-r from-amber-50 to-rose-50 border-2 border-amber-200 p-4 flex items-center gap-3">
                    <span className="text-4xl">{cert.icon}</span>
                    <div className="flex-1">
                      <div className="text-xs font-black text-rose-600 uppercase">Phiếu Bé Ngoan • Vuihoccungcon</div>
                      <div className="font-black text-slate-900">Tặng {cert.childName} — {cert.gameTitle}</div>
                      <div className="text-xs font-bold text-slate-500">
                        {'⭐'.repeat(cert.stars)} • Ngày {cert.awardedAt}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Update & Version History Modal */}
      {showUpdateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-4" onClick={() => setShowUpdateModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="anim-pop bg-white rounded-3xl max-w-lg w-full max-h-[84vh] overflow-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-sky-700">🔄 Cập Nhật Trò Chơi Mới ({PAGES_VERSION})</h2>
              <button type="button" onClick={() => setShowUpdateModal(false)} className="w-9 h-9 rounded-full bg-slate-100 font-black">×</button>
            </div>
            <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-200 p-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-sm font-bold text-emerald-900">
                Hiện có <strong>{GAMES_CONFIG.length} trò chơi</strong> ({PAGES_VERSION}). Bấm nút bên phải để tải bản mới nhất!
              </div>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  const u = new URL(window.location.href);
                  u.searchParams.set('_upd', String(Date.now()));
                  window.location.replace(u.toString());
                }}
                className="px-4 py-2 rounded-2xl bg-emerald-500 text-white font-black text-sm"
              >
                🔄 Cập nhật ngay
              </button>
            </div>
            <div className="space-y-3">
              {PAGES_RELEASES.map((rel) => (
                <div key={rel.version} className="rounded-2xl border-2 border-slate-100 p-4 bg-slate-50/70">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-xs font-black">🚀 {rel.version}</span>
                    <span className="text-xs font-bold text-slate-500">📅 {rel.date}</span>
                  </div>
                  <div className="font-black text-slate-900 text-sm mb-1.5">{rel.title}</div>
                  <ul className="list-disc pl-5 text-xs font-bold text-slate-600 space-y-1">
                    {rel.notes.map((n, i) => <li key={i}>{n}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Study Reminder Settings Modal */}
      {showReminderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-4" onClick={() => setShowReminderModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="anim-pop bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-rose-600">⏰ Lịch Nhắc Học 7h–8h–9h Tối</h2>
              <button type="button" onClick={() => setShowReminderModal(false)} className="w-9 h-9 rounded-full bg-slate-100 font-black">×</button>
            </div>
            <div className={`rounded-2xl p-3 text-sm font-bold ${studiedToday ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`}>
              {studiedToday ? `✅ Hôm nay ${progress.profile.name} đã vào học rồi!` : `🥺 Hôm nay ${progress.profile.name} chưa học — Cô Trang sẽ nhắc lúc 19:00, 20:00, 21:00!`}
            </div>
            <label className="flex items-center gap-2.5 text-sm font-extrabold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={remEnabled}
                onChange={(e) => {
                  const v = e.target.checked;
                  setRemEnabled(v);
                  try { localStorage.setItem('vp_rem_enabled', v ? '1' : '0'); } catch {}
                }}
              />
              Bật nhắc học tự động (19:00 • 20:00 • 21:00)
            </label>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  playTap();
                  setShowReminderModal(false);
                  setPleadLevel(2);
                  speakVi(`${progress.profile.name} ơi, hôm nay mình chưa chơi cùng nhau đó. Cô Trang nhớ bé lắm luôn! Bé vào chơi với Cô một xíu thôi nha!`);
                }}
                className="w-full py-2.5 rounded-2xl bg-amber-400 text-amber-950 font-black text-sm"
              >
                🥺 Nghe thử Cô Trang năn nỉ
              </button>
              <button
                type="button"
                onClick={() => { playTap(); downloadPagesIcs(progress.profile.name); }}
                className="w-full py-2.5 rounded-2xl bg-sky-500 text-white font-black text-sm"
              >
                📅 Tải lịch nhắc 19h–20h–21h vào máy (.ics)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cute Evening Pleading Popup */}
      {pleadLevel && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-4" onClick={() => setPleadLevel(null)}>
          <div onClick={(e) => e.stopPropagation()} className="anim-pop bg-gradient-to-b from-rose-50 to-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border-2 border-rose-200 space-y-3">
            <div className="text-5xl">{pleadLevel === 1 ? '🌟' : pleadLevel === 2 ? '🥺' : '🌙'}</div>
            <h2 className="text-xl font-black text-rose-600">
              {pleadLevel === 1 ? 'Đến giờ học vui rồi nè!' : pleadLevel === 2 ? 'Cô Trang nhớ bé quá à 🥺' : 'Một chút xíu thôi nha bé 🌙'}
            </h2>
            <p className="text-sm font-bold text-slate-700 leading-relaxed">
              {pleadLevel === 1
                ? `${progress.profile.name} ơi, Cô Trang đây! Mình cùng chơi một chút cho vui nhé. Chỉ 10 phút thôi nha!`
                : pleadLevel === 2
                  ? `${progress.profile.name} ơi, hôm nay mình chưa chơi cùng nhau đó. Cô Trang nhớ bé lắm luôn! Bé vào chơi với Cô một xíu thôi nha, được không nào? 💕`
                  : `${progress.profile.name} ơi, sắp tới giờ đi ngủ rồi. Cô Trang đợi bé cả tối nay đó! Mình chơi 1 trò ngắn 5 phút nhận Phiếu Bé Ngoan rồi ngủ thật ngon nhé! 🏅`}
            </p>
            <button
              type="button"
              onClick={() => { playTap(); setPleadLevel(null); }}
              className="w-full py-3 rounded-2xl bg-emerald-500 text-white font-black"
            >
              🎮 Vào học ngay!
            </button>
            <button
              type="button"
              onClick={() => {
                try { localStorage.setItem(`vp_skip_${localDateKey()}`, '1'); } catch {}
                setPleadLevel(null);
              }}
              className="w-full py-2 rounded-2xl bg-slate-100 text-slate-600 font-extrabold text-sm"
            >
              🌙 Hôm nay bé nghỉ
            </button>
          </div>
        </div>
      )}
      {/* Floating Quick-Contact Dock (Facebook, Messenger, Zalo, Hotline — hidden while playing games or intro splash) */}
      {!showIntro && !activeGame && !showProfileModal && !showCertsModal && !showUpdateModal && !showReminderModal && !pleadLevel && (
        <nav
          aria-label="Liên hệ nhanh Facebook, Messenger, Zalo, Hotline"
          className="fixed right-3 bottom-4 z-40 flex flex-col items-end gap-2.5"
        >
          <div className={`${dockCollapsed ? 'hidden sm:flex' : 'flex'} flex-col items-end gap-2.5`}>
              <a
                href={PAGES_CONTACT.facebook}
                target="_blank"
                rel="noopener noreferrer"
                title="Facebook Vuihoccungcon"
                aria-label="Mở Facebook Vuihoccungcon"
                className="w-12 h-12 rounded-full bg-white shadow-lg ring-2 ring-white grid place-items-center hover:scale-105 transition-transform"
              >
                <svg viewBox="0 0 36 36" width="38" height="38" aria-hidden="true">
                  <circle cx="18" cy="18" r="17" fill="#1877F2" />
                  <path d="M23.5 19.3l.7-4.5h-4.3v-2.9c0-1.2.6-2.4 2.5-2.4h2V5.7s-1.8-.3-3.5-.3c-3.6 0-5.9 2.2-5.9 6.1v3.3h-4v4.5h4v10.9c.8.1 1.6.2 2.5.2s1.7-.1 2.5-.2V19.3h3.5z" fill="#FFF" />
                </svg>
              </a>
              <a
                href={PAGES_CONTACT.messenger}
                target="_blank"
                rel="noopener noreferrer"
                title="Messenger Cô Trang"
                aria-label="Nhắn Messenger cho Cô Trang"
                className="w-12 h-12 rounded-full bg-white shadow-lg ring-2 ring-white grid place-items-center hover:scale-105 transition-transform"
              >
                <svg viewBox="0 0 36 36" width="38" height="38" aria-hidden="true">
                  <defs>
                    <linearGradient id="pg-ms-grad" x1="15%" y1="95%" x2="85%" y2="5%">
                      <stop offset="0%" stopColor="#0099FF" />
                      <stop offset="58%" stopColor="#006AFF" />
                      <stop offset="100%" stopColor="#A033FF" />
                    </linearGradient>
                  </defs>
                  <path d="M18 3C9.6 3 3 9.2 3 17.2c0 4.4 2.1 8.4 5.5 11v5.1l4.9-2.7c1.4.4 3 .6 4.6.6 8.4 0 15-6.2 15-14S26.4 3 18 3z" fill="url(#pg-ms-grad)" />
                  <path d="M19.5 21.6l-3.8-4.1-7.4 4.1 8.1-8.6 3.9 4.1 7.3-4.1-8.1 8.6z" fill="#FFF" />
                </svg>
              </a>
              <a
                href={PAGES_CONTACT.zalo}
                target="_blank"
                rel="noopener noreferrer"
                title={`Zalo ${PAGES_CONTACT.phoneDisplay}`}
                aria-label={`Nhắn Zalo Cô Trang ${PAGES_CONTACT.phoneDisplay}`}
                className="w-12 h-12 rounded-full bg-white shadow-lg ring-2 ring-white grid place-items-center hover:scale-105 transition-transform"
              >
                <svg viewBox="0 0 36 36" width="38" height="38" aria-hidden="true">
                  <rect x="2" y="2" width="32" height="32" rx="11" fill="#0068FF" />
                  <path d="M18 6.5c-6.8 0-12.2 4.7-12.2 10.6 0 3.2 1.6 6.1 4.2 8.1l-.9 3.6 3.9-1.8c1.5.5 3.2.7 5 .7 6.8 0 12.2-4.7 12.2-10.6S24.8 6.5 18 6.5z" fill="#FFF" />
                  <text x="18" y="20.4" textAnchor="middle" fontFamily="Nunito,Arial,sans-serif" fontWeight="900" fontSize="9.4" fill="#0068FF">Zalo</text>
                </svg>
              </a>
              <a
                href={`tel:${PAGES_CONTACT.phone}`}
                title={`Gọi ${PAGES_CONTACT.phoneDisplay}`}
                aria-label={`Gọi Hotline ${PAGES_CONTACT.phoneDisplay}`}
                className="relative w-12 h-12 rounded-full bg-white shadow-lg ring-2 ring-white grid place-items-center hover:scale-105 transition-transform"
              >
                <span className="anim-ring-pulse absolute inset-0 rounded-full border-2 border-emerald-500 pointer-events-none" aria-hidden="true" />
                <svg viewBox="0 0 36 36" width="38" height="38" aria-hidden="true">
                  <circle cx="18" cy="18" r="17" fill="#10B981" />
                  <path d="M13.2 9.8c-.5-.8-1.4-1.2-2.3-.9l-2.3.7c-1 .3-1.6 1.3-1.5 2.4.7 5.7 5.2 12.1 11.4 15.1 2.2 1.1 4.3 1.4 5.9 1.2 1.1-.1 1.9-.9 2.2-1.9l.5-2.3c.2-.9-.2-1.9-1.1-2.3l-3.4-1.6c-.8-.4-1.7-.2-2.3.4l-1.2 1.2c-.3.3-.7.4-1.1.2-2.1-1-4.1-3-5.1-5.1-.2-.4-.1-.8.2-1.1l1.2-1.2c.6-.6.8-1.5.4-2.3l-1.5-2.5z" fill="#FFF" />
                </svg>
              </a>
            </div>
          <button
            type="button"
            onClick={() => { playTap(); setDockCollapsed((v) => !v); }}
            aria-expanded={!dockCollapsed}
            aria-label={dockCollapsed ? 'Mở nút liên hệ' : 'Thu gọn nút liên hệ'}
            className="sm:hidden w-9 h-9 rounded-full bg-sky-500 text-white font-black shadow-md border-2 border-white grid place-items-center"
          >
            {dockCollapsed ? '💬' : '×'}
          </button>
        </nav>
      )}
    </div>
  );
}
