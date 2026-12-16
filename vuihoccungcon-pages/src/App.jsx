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

const PAGES_VERSION = 'v1.2';
const PAGES_RELEASES = [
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

export default function App() {
  const [progress, setProgress] = useState(() => loadProgress());
  const [skillFilter, setSkillFilter] = useState('all');
  const [activeGameId, setActiveGameId] = useState(null);
  const [rewardBanner, setRewardBanner] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCertsModal, setShowCertsModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [pleadLevel, setPleadLevel] = useState(null);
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
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b-2 border-sky-100">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleBack}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-pink-400 to-amber-400 grid place-items-center text-2xl shadow-sm">
              🌸
            </span>
            <div>
              <div className="text-lg font-black text-slate-900 leading-tight">Vuihoccungcon</div>
              <div className="text-xs font-bold text-slate-500">Bản Thuần Tĩnh Siêu Nhanh • 2–5 Tuổi</div>
            </div>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => { playTap(); setShowUpdateModal(true); }}
              className="px-3 py-2 rounded-2xl bg-emerald-50 border-2 border-emerald-200 font-extrabold text-sm text-emerald-800"
              title="Kiểm tra & cập nhật trò chơi mới"
            >
              🔄 Cập nhật ({PAGES_VERSION})
            </button>
            <button
              type="button"
              onClick={() => { playTap(); setShowReminderModal(true); }}
              className="px-3 py-2 rounded-2xl bg-rose-50 border-2 border-rose-200 font-extrabold text-sm text-rose-700"
              title="Lịch nhắc học 7h–8h–9h tối cùng Cô Trang"
            >
              ⏰ Nhắc học
            </button>
            <button
              type="button"
              onClick={() => { playTap(); setShowProfileModal(true); }}
              className="px-3.5 py-2 rounded-2xl bg-sky-50 border-2 border-sky-200 font-extrabold text-sm text-sky-900 flex items-center gap-1.5"
            >
              <span className="text-lg">{progress.profile.avatar}</span>
              <span>{progress.profile.name} ({progress.profile.age}t)</span>
            </button>
            <button
              type="button"
              onClick={() => { playTap(); setShowCertsModal(true); }}
              className="px-3.5 py-2 rounded-2xl bg-amber-100 border-2 border-amber-300 font-black text-sm text-amber-900"
            >
              ⭐ {progress.totalStars} • 🏅 {progress.certificates.length} Phiếu
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6">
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
            {/* Hero Banner */}
            <section className="rounded-3xl bg-white border-4 border-pink-100 shadow-sm p-5 sm:p-7 mb-6 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <span className="inline-block px-3 py-1 rounded-full bg-pink-100 text-pink-700 font-black text-xs mb-2">
                  🧸 Học qua chơi • Lưu tiến trình tự động ngay trên máy
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
                  Chào {progress.profile.name}! Hôm nay mình chơi gì nào?
                </h1>
                <p className="text-sm sm:text-base font-bold text-slate-500 mt-1">
                  Toàn bộ {GAMES_CONFIG.length} trò chơi mở tức thì, thân thiện cho iPad, iPhone, Android và máy tính.
                </p>
              </div>
              <div className="flex gap-3 text-center">
                <div className="px-4 py-3 rounded-2xl bg-amber-50 border-2 border-amber-200 min-w-[92px]">
                  <div className="text-2xl font-black text-amber-600">{progress.totalStars}</div>
                  <div className="text-xs font-extrabold text-amber-800">Ngôi sao</div>
                </div>
                <div className="px-4 py-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 min-w-[92px]">
                  <div className="text-2xl font-black text-emerald-600">{progress.playsCount}</div>
                  <div className="text-xs font-extrabold text-emerald-800">Lượt chơi</div>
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
    </div>
  );
}
