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

export default function App() {
  const [progress, setProgress] = useState(() => loadProgress());
  const [skillFilter, setSkillFilter] = useState('all');
  const [activeGameId, setActiveGameId] = useState(null);
  const [rewardBanner, setRewardBanner] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCertsModal, setShowCertsModal] = useState(false);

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
    </div>
  );
}
