/**
 * Main SPA Application Controller — Vuihoccungcon v7
 * - Flagship Cover Page + Smart Device/Goal/Budget Recommender + Instant Live Price Sync
 * - 5 MOET Domains (Bộ GD&ĐT) × 16 Learning Worlds = 200 Games (88 iPad/PC Interactive + 112 Camera 2-Choice)
 * - Safe Screen-Time (15–20 min/session, 60 min/day) & Kid Focus Lock + Guided Access Guide
 * - 6 Studio AI Voices × 13 Per-Voice Speed Steps + 5 Kids BGM Tracks + 7-Tab Self-Serve Admin Studio
 */

import { api } from './api.js';
import { BGM_TRACKS, EN_ACCENTS, sound, SPEED_STEPS, VOICE_PERSONAS } from './audio.js';
import {
  destroyClassroomTimers,
  mountStudentClassroomView,
  mountTeacherWorkspaceView,
} from './classroom.js';
import {
  ALL_GAMES,
  AVATARS,
  DIFFICULTY_META,
  GOAL_FILTERS,
  MOET_DOMAINS,
  STAGES,
  STICKERS,
  TOPICS,
  detectDeviceProfile,
  escapeHtml,
  filterGames,
  formatDateVN,
  getGameById,
  getMoetDomainById,
  getStageById,
  getTopicById,
  pickRecommendedTodayGames,
} from './curriculum.js';
import {
  renderAnimatedMascot,
  renderCertificateSvg,
  renderFlowerBadge,
  renderIconSvg,
  renderTeacherSvg,
} from './svg-art.js';
import { TEACHER_NAME, TEACHER_SIGNATURE, enSay } from './coach-lines.js';
import { GameSessionRunner } from './games/engine.js';
import { QuadChoiceRunner } from './games/quad_runner.js';
import { TouchArcadeRunner } from './games/touch_arcade.js';
import { PRO_KINDS, FUN_KINDS, POK_KINDS } from './games/touch_common.js';
import { buildNumberGameRounds } from './games/numbers.js';
import { buildSplitMergeRounds } from './games/split_merge.js';
import { buildThinkingRounds } from './games/thinking.js';
import { buildMeasurementRounds } from './games/measurement.js';
import { buildTimeRounds } from './games/time_daily.js';
import { buildPatternMatrixRounds } from './games/patterns.js';
import { buildTemplateGameRounds } from './games/world_pack.js';
import { buildCertRenderOptions, openCertificateModal } from './certificate.js';
import {
  openChildFormModal,
  openParentGateModal,
  renderParentDashboard,
} from './dashboard.js';
import { renderAdminPortal } from './admin.js';
import {
  EVENT_CATEGORIES,
  openPointsSheetModal,
  openProfileMediaModal,
  renderChildAvatarHtml,
  renderEventsPage,
} from './events.js';
import { appUpdater, openUpdateCenterModal } from './updater.js';
import { openReminderSettingsModal, studyReminder } from './reminders.js';
import { syncContactDock } from './contact-dock.js';
import { playIntroSplash, renderMomChildLogoSvg } from './intro-splash.js';
import { destroyAllSliders, mountSlider } from './cover-sliders.js';
import { siteConfig, siteMedia } from './media.js';
import { openPaymentCheckoutModal, renderPricingSectionHtml } from './payments.js';
import { screenTime } from './screentime.js';
import { confetti } from './confetti.js';

const ACTIVE_CHILD_KEY = 'vtbn_active_child_id';

const state = {
  user: null,
  children: [],
  activeChildId: Number(localStorage.getItem(ACTIVE_CHILD_KEY)) || null,
  dashboard: null,
  view: 'landing', // landing | profiles | hub | topic | play | rewards | events | dashboard | admin
  selectedTopicId: TOPICS[0].id,
  activeGameId: null,
  rewardsTab: 'certs',
  authTab: 'login',
  selectedRegPlan: '',
  pendingRegisterMsg: '',
  pendingCheckout: null, // { checkoutToken, order, userEmail, userName }
  lockedState: null, // { reason, checkoutToken }
  eventsData: { events: [], unread_count: 0, pinned_event: null },
  dismissedPinnedEventId: null,
  bellOpen: false,
  selectedStage: 'all', // 'all' | 1 | 2 | 3 | 4 | 'touch'
  selectedDomain: 'all', // 'all' | 'moet_cognitive' | ...
  selectedDevice: 'all', // 'all' | 'tablet' | 'phone' | 'pc'
  selectedGoal: 'all', // 'all' | 'vi' | 'en' | 'math' | 'art' | 'mouse' | 'skill'
  selectedDifficulty: 'all',
  simpleGroup: 'all', // 'all' | 'math' | 'lang' | 'play' | 'think'
  topicDiffFilter: 'all',
  coverDevice: detectDeviceProfile(),
  coverGoal: 'all',
  coverBudget: 'trial', // 'trial' | 'monthly' | 'yearly' | 'lifetime'
  parentUnlocked: false,
  adminPendingCount: 0,
  runner: null,
  playMountSeq: 0,
  dashboardLoadSeq: 0,
  eventsPollTimer: null,
};

function getActiveChild() {
  return state.children.find((c) => c.id === state.activeChildId) || state.children[0] || null;
}

function showToast(message, kind = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind === 'success' ? 'toast-success' : kind === 'error' ? 'toast-error' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function stopRunner() {
  state.playMountSeq += 1;
  screenTime.stopPlaying();
  if (state.runner) {
    state.runner.destroy();
    state.runner = null;
  }
}

async function refreshAdminPendingCount() {
  if (!state.user || state.user.role !== 'admin') {
    state.adminPendingCount = 0;
    return;
  }
  try {
    const [uRes, pRes, mRes] = await Promise.all([
      api.adminListUsers(),
      api.adminListPayments(),
      api.adminInboxCount().catch(() => ({ unread_messages: 0 })),
    ]);
    state.adminPendingCount =
      (uRes?.stats?.pending || 0) + (pRes?.stats?.reported || 0) + (mRes?.unread_messages || 0);
    const badge = document.querySelector('#admin-pending-badge');
    if (badge) {
      badge.textContent = state.adminPendingCount > 0 ? String(state.adminPendingCount) : '';
      badge.style.display = state.adminPendingCount > 0 ? 'inline-flex' : 'none';
    }
  } catch {}
}

async function refreshEventsData() {
  if (!state.user) {
    state.eventsData = { events: [], unread_count: 0, pinned_event: null };
    return;
  }
  try {
    state.eventsData = await api.listEvents();
    const badge = document.querySelector('#bell-unread-badge');
    if (badge) {
      const n = state.eventsData?.unread_count || 0;
      badge.textContent = n > 9 ? '9+' : n > 0 ? String(n) : '';
      badge.style.display = n > 0 ? 'grid' : 'none';
    }
  } catch {}
}

function isLocalAccessExpired() {
  const u = state.user;
  if (!u || u.role === 'admin') return false;
  if (u.access_state && u.access_state !== 'ok') return true;
  if (u.access_expires_at) {
    const expMs = new Date(u.access_expires_at).getTime();
    if (!Number.isNaN(expMs) && expMs <= Date.now()) return true;
  }
  return false;
}

async function verifyAccessOrLock() {
  if (!isLocalAccessExpired()) return true;
  stopRunner();
  try {
    const me = await api.me();
    if (me?.locked) {
      openLockedPaywall(me.access_state || 'trial_expired', me.checkout_token || '', me.user || state.user);
      return false;
    }
    if (me?.authenticated && me.user) {
      state.user = me.user;
      return true;
    }
  } catch {}
  return false;
}

function startEventsPolling() {
  if (state.eventsPollTimer) clearInterval(state.eventsPollTimer);
  state.eventsPollTimer = setInterval(async () => {
    if (!state.user || document.hidden) return;
    if (!(await verifyAccessOrLock())) return;
    refreshEventsData();
    if (state.user?.role === 'admin') refreshAdminPendingCount();
  }, 60000);
}

async function performLogout() {
  sound.stopSpeech();
  if (sound.bgmEnabled) sound.setBgm(false);
  else sound.stopBgm();
  studyReminder.stopScheduler();
  studyReminder.resetForAccount(null, null);
  stopRunner();
  screenTime.setKidLock(false);
  if (state.eventsPollTimer) {
    clearInterval(state.eventsPollTimer);
    state.eventsPollTimer = null;
  }
  await api.logout().catch(() => {});
  state.user = null;
  state.children = [];
  state.dashboard = null;
  state.lockedState = null;
  state.bellOpen = false;
  state.parentUnlocked = false;
  state.adminPendingCount = 0;
  state.eventsData = { events: [], unread_count: 0, pinned_event: null };
  await siteConfig.load();
  siteMedia.applyBackground(null);
  state.view = 'landing';
  showToast('Đã đăng xuất an toàn.', 'success');
  renderApp();
}

function openLockedPaywall(reason, checkoutToken, userObj = null) {
  stopRunner();
  const u = userObj || state.user || {};
  state.lockedState = { reason, checkoutToken };
  openPaymentCheckoutModal({
    initialPlan: 'yearly',
    checkoutToken,
    userEmail: u.email || '',
    userName: u.full_name || '',
    locked: true,
    lockReason: reason,
    onLogout: performLogout,
    showToast,
    onInstantGranted: () => boot(),
  });
}

function handlePaywallError(err) {
  if (err && (err.code === 'trial_expired' || err.code === 'access_expired' || err.code === 'pending') && err.data?.checkout_token) {
    openLockedPaywall(err.code, err.data.checkout_token, err.data.user || state.user);
    return true;
  }
  return false;
}

function renderTrialBannerHtml() {
  const u = state.user;
  if (!u || u.role === 'admin' || !u.is_trial || !u.access_expires_at) return '';
  const diffMs = new Date(u.access_expires_at).getTime() - Date.now();
  if (diffMs <= 0) return '';
  const daysLeft = Math.floor(diffMs / 86400000);
  const hoursLeft = Math.max(1, Math.ceil((diffMs % 86400000) / 3600000));
  const urgent = diffMs < 36 * 3600000;
  const tpl = siteConfig.trial?.banner_text || `🎁 Bé đang dùng thử miễn phí {days} ngày trọn bộ ${ALL_GAMES.length} trò chơi!`;
  const text = tpl.replace(/\{days\}/g, String(siteConfig.trial?.days || 3));
  const remText = daysLeft > 0 ? `Còn ${daysLeft} ngày ${hoursLeft} giờ` : `Chỉ còn ${hoursLeft} giờ`;
  return `
    <div style="padding:0 16px;">
      <div class="trial-countdown-bar ${urgent ? 'is-urgent' : ''}">
        <div>
          <span>🎁 Học thử miễn phí</span>
          <span class="pill" style="margin-left:8px;background:#FFF;color:${urgent ? '#B91C1C' : '#92400E'};font-size:0.82rem;padding:3px 10px;" title="${escapeHtml(text)}">⏱️ ${remText}</span>
        </div>
        <button type="button" class="btn btn-coral btn-sm" id="trial-bar-upgrade-btn">💎 Nâng cấp</button>
      </div>
    </div>
  `;
}

async function loadChildDashboard(childId) {
  if (!childId) return null;
  const seq = ++state.dashboardLoadSeq;
  try {
    const data = await api.getChildDashboard(childId);
    if (seq !== state.dashboardLoadSeq || state.activeChildId !== childId) {
      return null;
    }
    state.dashboard = data;
    if (state.dashboard?.child) {
      const idx = state.children.findIndex((c) => c.id === childId);
      if (idx >= 0) {
        state.children[idx] = { ...state.children[idx], ...state.dashboard.child };
      }
    }
    return state.dashboard;
  } catch (err) {
    handlePaywallError(err);
    return null;
  }
}

async function selectChild(childId, targetView = 'hub') {
  state.activeChildId = childId;
  localStorage.setItem(ACTIVE_CHILD_KEY, String(childId));
  studyReminder.syncFromServer(childId, state.user?.id);
  const data = await loadChildDashboard(childId);
  if (!data || state.activeChildId !== childId) return;
  navigate(targetView);
}

function navigate(nextView, extra = {}) {
  stopRunner();
  closeUpNextOverlay();
  destroyClassroomTimers();
  if (extra.topicId) {
    state.selectedTopicId = extra.topicId;
    state.topicDiffFilter = 'all';
  }
  if (extra.gameId) state.activeGameId = extra.gameId;
  if (extra.rewardsTab) state.rewardsTab = extra.rewardsTab;
  state.view = nextView;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderApp();
}

function buildRoundsForGame(gameId, childAge) {
  const game = getGameById(gameId);
  if (!game) return [];
  if (game.engine === 'template') {
    return buildTemplateGameRounds(game, childAge);
  }
  switch (game.topicId) {
    case 'numbers':
      return buildNumberGameRounds(gameId, childAge);
    case 'split_merge':
      return buildSplitMergeRounds(gameId, childAge);
    case 'thinking':
      return buildThinkingRounds(gameId, childAge);
    case 'measurement':
      return buildMeasurementRounds(gameId, childAge);
    case 'time_daily':
      return buildTimeRounds(gameId, childAge);
    case 'patterns':
      return buildPatternMatrixRounds(gameId, childAge);
    default:
      return buildTemplateGameRounds(game, childAge);
  }
}

/* ==================== Đang chơi & Tự chuyển sang trò tiếp theo ==================== */

const STORAGE_AUTO_NEXT = 'ctk_auto_next';
const STORAGE_NOW_PLAYING = 'ctk_now_playing_v1';
const AUTO_NEXT_SEC = 6;
const AUTO_NEXT_CERT_SEC = 10;

function isAutoNextOn() {
  try {
    return localStorage.getItem(STORAGE_AUTO_NEXT) !== '0';
  } catch {
    return true;
  }
}

function setAutoNext(on) {
  try {
    localStorage.setItem(STORAGE_AUTO_NEXT, on ? '1' : '0');
  } catch {}
  return !!on;
}

function sortTopicGames(topic) {
  return [...(topic?.games || [])].sort((a, b) => a.stage - b.stage);
}

/** Danh sách phát = thứ tự trò trong thế giới (theo bộ lọc mức độ đang chọn); hết thế giới thì sang thế giới kế tiếp. */
function getPlaylistInfo(gameId) {
  const game = getGameById(gameId);
  if (!game) return null;
  const topic = getTopicById(game.topicId);
  const sorted = sortTopicGames(topic);
  let list =
    state.topicDiffFilter === 'all' ? sorted : sorted.filter((g) => g.difficultyKey === state.topicDiffFilter);
  let index = list.findIndex((g) => g.id === game.id);
  if (index < 0) {
    list = sorted;
    index = list.findIndex((g) => g.id === game.id);
  }
  let next = list[index + 1] || null;
  let nextTopic = next ? topic : null;
  if (!next) {
    const tIdx = TOPICS.findIndex((t) => t.id === topic.id);
    for (let k = 1; k < TOPICS.length; k++) {
      const t = TOPICS[(tIdx + k) % TOPICS.length];
      const first = sortTopicGames(t)[0];
      if (first && first.id !== game.id) {
        next = first;
        nextTopic = t;
        break;
      }
    }
  }
  return { game, topic, index: Math.max(0, index), total: list.length, next, nextTopic };
}

function readNowPlayingStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_NOW_PLAYING) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function getNowPlaying(childId) {
  if (childId == null) return null;
  const entry = readNowPlayingStore()[String(childId)];
  if (!entry || !getGameById(entry.gameId)) return null;
  return entry;
}

function setNowPlaying(childId, gameId, status = 'playing') {
  if (childId == null || !getGameById(gameId)) return;
  const store = readNowPlayingStore();
  store[String(childId)] = { gameId, status, ts: Date.now() };
  try {
    localStorage.setItem(STORAGE_NOW_PLAYING, JSON.stringify(store));
  } catch {}
}

let upNextTimer = null;
let pendingAutoStart = false;

/** Mở trò tiếp theo và vào thẳng chế độ chơi bé đã chọn lần trước. */
function startNextGame(gameId) {
  pendingAutoStart = true;
  startGame(gameId);
}

function closeUpNextOverlay() {
  if (upNextTimer) {
    clearInterval(upNextTimer);
    upNextTimer = null;
  }
  const el = document.getElementById('up-next-overlay');
  if (el) el.remove();
}

/** Bảng "Trò tiếp theo" sau khi bé chơi xong: đếm ngược rồi tự mở trò mới (bấm "Ở lại" để dừng). */
function openUpNextOverlay({ doneGame, next, nextTopic, seconds = AUTO_NEXT_SEC, summary = '', onGo, onStay }) {
  closeUpNextOverlay();
  if (!next) return;
  const wrap = document.createElement('div');
  wrap.id = 'up-next-overlay';
  wrap.className = 'up-next-overlay';
  const sameWorld = nextTopic && doneGame && nextTopic.id === doneGame.topicId;
  wrap.innerHTML = `
    <div class="up-next-card up-next-simple anim-pop" role="dialog" aria-modal="true" aria-label="Trò chơi tiếp theo">
      <div class="up-next-cheer">🎉</div>
      ${summary ? `<div class="up-next-summary">${escapeHtml(summary)}</div>` : ''}
      <div class="up-next-next">
        <div class="up-next-art" style="background:${next.bg || '#F0F9FF'};">${renderIconSvg(next.art, 72)}</div>
        <div class="up-next-title">${escapeHtml(next.title)}</div>
      </div>
      ${
        seconds > 0
          ? `<div class="up-next-countdown"><div class="up-next-bar"><span id="up-next-fill" style="animation-duration:${seconds}s;"></span></div>
              <span class="up-next-sec" id="up-next-sec">${seconds}</span></div>`
          : ''
      }
      <div class="up-next-actions">
        <button type="button" class="btn btn-success up-next-go" id="up-next-go" aria-label="Chơi ngay">▶</button>
        <button type="button" class="btn btn-ghost up-next-stay" id="up-next-stay" aria-label="Về trang trò chơi">🏠</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  const go = () => {
    closeUpNextOverlay();
    onGo?.();
  };
  wrap.querySelector('#up-next-go').addEventListener('click', () => {
    sound.playTap();
    go();
  });
  wrap.querySelector('#up-next-stay').addEventListener('click', () => {
    sound.playTap();
    closeUpNextOverlay();
    onStay?.();
  });

  if (seconds > 0) {
    let left = seconds;
    upNextTimer = setInterval(() => {
      // Đang giờ nghỉ mắt thì tạm dừng đếm ngược
      if (screenTime.breakOpen) return;
      left -= 1;
      const secEl = document.getElementById('up-next-sec');
      if (secEl) secEl.textContent = String(Math.max(0, left));
      if (left <= 0) go();
    }, 1000);
  }
}

function renderNowPlayingBar(info) {
  if (!info) return '';
  const on = isAutoNextOn();
  return `
    <div class="container now-playing-wrap">
      <div class="now-playing-bar np-mini" style="--np-color:${info.topic.color || '#0EA5E9'};" data-auto-next="${on ? 'on' : 'off'}">
        <span class="np-art" style="background:${info.game.bg || info.topic.softBg || '#F0F9FF'};">${renderIconSvg(info.game.art, 40)}</span>
        <strong class="np-title">${escapeHtml(info.game.title)}</strong>
        ${
          info.next
            ? `<button type="button" class="np-next-btn" id="np-skip-next" title="Trò tiếp: ${escapeHtml(info.next.title)}" aria-label="Trò tiếp theo">
                <span class="np-next-art" style="background:${info.next.bg || '#F0F9FF'};">${renderIconSvg(info.next.art, 30)}</span>⏭️
              </button>`
            : ''
        }
      </div>
    </div>
  `;
}

function renderHubNowPlayingHtml(child) {
  const np = getNowPlaying(child?.id);
  if (!np) return '';
  const info = getPlaylistInfo(np.gameId);
  if (!info) return '';
  const isNext = np.status === 'next';
  return `
    <section class="hub-now-playing anim-pop" style="--np-color:${info.topic.color || '#0EA5E9'};">
      <div class="hub-np-art" style="background:${info.game.bg || '#F0F9FF'};">${renderIconSvg(info.game.art, 58)}</div>
      <div class="hub-np-body">
        <span class="np-live"><span class="np-dot"></span>${isNext ? 'Chơi tiếp' : 'Đang chơi'}</span>
        <h3>${escapeHtml(info.game.title)}</h3>
        <div class="np-meta">${escapeHtml(info.topic.title)} • Trò ${info.index + 1}/${info.total}${
          info.next ? ` • Sau đó: ${escapeHtml(info.next.title)}` : ''
        }</div>
      </div>
      <div class="hub-np-actions">
        <button type="button" class="btn btn-success" data-play-game="${info.game.id}" id="hub-np-continue">▶ ${isNext ? 'Chơi trò này' : 'Chơi tiếp'}</button>
        <button type="button" class="audio-toggle ${isAutoNextOn() ? 'is-on' : ''}" id="hub-np-auto">🔁 Tự chuyển: ${isAutoNextOn() ? 'BẬT' : 'TẮT'}</button>
      </div>
    </section>
  `;
}

async function startGame(gameId) {
  sound.unlockFromGesture();
  const game = getGameById(gameId);
  if (!game) {
    pendingAutoStart = false;
    return;
  }
  if (!(await verifyAccessOrLock())) {
    pendingAutoStart = false;
    return;
  }
  closeUpNextOverlay();
  state.selectedTopicId = game.topicId;
  state.activeGameId = game.id;
  state.view = 'play';
  setNowPlaying(getActiveChild()?.id, game.id, 'playing');
  renderApp();
}

/* ==================== Topbar Renderer ==================== */

function syncAllBgmButtons() {
  const on = sound.bgmEnabled;
  document.querySelectorAll('[data-bgm-toggle]').forEach((btn) => {
    const mode = btn.dataset.bgmToggle;
    btn.classList.toggle('is-on', on);
    btn.title = on ? 'Tắt toàn bộ nhạc nền' : 'Bật nhạc nền';
    btn.setAttribute('aria-pressed', String(on));
    if (mode === 'pill') {
      btn.innerHTML = on
        ? `<span class="bgm-ico">🎶</span><span class="bgm-lbl">Nhạc: Bật</span>`
        : `<span class="bgm-ico">🔇</span><span class="bgm-lbl">Tắt nhạc</span>`;
    } else if (mode === 'menu') {
      btn.innerHTML = on ? '<span>🎶</span>Nhạc nền: Bật' : '<span>🔇</span>Nhạc nền: Tắt';
    } else if (mode === 'modal') {
      btn.textContent = on ? '🎶 Nhạc nền: BẬT' : '🔇 Nhạc nền: TẮT';
    } else {
      btn.textContent = on ? '🎶' : '🔇';
    }
  });
}

function bindBgmToggleButtons(container) {
  if (!window.__vtbnBgmListenerBound) {
    window.__vtbnBgmListenerBound = true;
    window.addEventListener('vtbn-bgm-change', syncAllBgmButtons);
  }
  (container || document).querySelectorAll('[data-bgm-toggle]').forEach((btn) => {
    if (btn.dataset.bgmBound) return;
    btn.dataset.bgmBound = '1';
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      const on = sound.toggleBgm();
      syncAllBgmButtons();
      showToast(on ? `🎶 Đang phát nhạc nền: ${sound.getBgmTrack().name}` : '🔇 Đã tắt hết nhạc nền');
    });
  });
  syncAllBgmButtons();
}

function renderDownloadAppIconSvg(size = 16) {
  return `<svg class="app-dl-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="5" y="2.2" width="14" height="19.6" rx="3.4" stroke="currentColor" stroke-width="2.1"/>
    <path d="M12 7.2v6.6m0 0l-2.7-2.6m2.7 2.6l2.7-2.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M9.6 17.6h4.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
  </svg>`;
}

function isMobileAppBarDismissed() {
  try {
    return sessionStorage.getItem('vhcc_hide_mapp_bar') === '1';
  } catch {
    return false;
  }
}

function renderTopbar() {
  const child = getActiveChild();
  const isAdmin = state.user?.role === 'admin';
  const isTeacher = state.user?.role === 'teacher';
  const brandTitle = siteConfig.brand?.site_title || 'Vuihoccungcon';
  const unread = state.eventsData?.unread_count || 0;
  const recentEvs = (state.eventsData?.events || []).slice(0, 4);
  const recentRels = (state.eventsData?.releases || appUpdater.releases || []).slice(0, 2);
  const updSnap = appUpdater.getSnapshot();
  const remSnap = studyReminder.getSnapshot();
  const canCustomMedia = isAdmin || siteConfig.points?.allow_parent_custom_bg !== false || siteConfig.points?.allow_parent_avatar_upload !== false;

  return `
    <header class="topbar">
      <div class="topbar-inner">
        <button type="button" class="brand brand-topbar-lockup" id="nav-brand-home">
          <span class="brand-mark brand-emblem-sm" style="overflow:hidden;padding:0;">
            <img src="${escapeHtml(siteMedia.getTeacherAvatar())}" alt="${escapeHtml(brandTitle)}" style="width:100%;height:100%;object-fit:cover;object-position:center top;" />
          </span>
          <span class="brand-text-col">
            <span class="brand-title brand-title-rainbow">${escapeHtml(brandTitle)}</span>
            <span class="brand-sub-mini">Cô Trang • Bé 2–5 Tuổi</span>
          </span>
        </button>

        ${
          (child && state.view !== 'profiles') || isAdmin || isTeacher
            ? `<nav class="nav-links" aria-label="Điều hướng chính">
                ${
                  isTeacher
                    ? `<button type="button" class="nav-tab nav-big ${state.view === 'teacher' ? 'active' : ''}" data-nav="teacher"><span class="nav-ico">👩‍🏫</span><span>Lớp Của Tôi</span></button>`
                    : `${
                        child
                          ? `<button type="button" class="nav-tab nav-big ${state.view === 'hub' || state.view === 'topic' || state.view === 'play' ? 'active' : ''}" data-nav="hub"><span class="nav-ico">🏠</span><span>Học</span></button>
                             <button type="button" class="nav-tab nav-big ${state.view === 'classroom' || (isAdmin && state.view === 'teacher') ? 'active' : ''}" data-nav="${isAdmin ? 'teacher' : 'classroom'}"><span class="nav-ico">🎥</span><span>${isAdmin ? 'Dạy Online' : 'Lớp Online'}</span></button>
                             <button type="button" class="nav-tab nav-big ${state.view === 'rewards' ? 'active' : ''}" data-nav="rewards"><span class="nav-ico">🏅</span><span>Phiếu</span></button>
                             <button type="button" class="nav-tab nav-big hide-in-kid-lock ${state.view === 'dashboard' || state.view === 'events' ? 'active' : ''}" data-nav="dashboard"><span class="nav-ico">👨‍👩‍👧</span><span>Bố mẹ</span></button>`
                          : ''
                      }
                      ${
                        isAdmin
                          ? `${!child ? `<button type="button" class="nav-tab nav-big ${state.view === 'teacher' ? 'active' : ''}" data-nav="teacher"><span class="nav-ico">🎥</span><span>Dạy Online</span></button>` : ''}
                             <button type="button" class="nav-tab nav-tab-admin hide-in-kid-lock ${state.view === 'admin' ? 'active' : ''}" data-nav="admin">
                              🛡️ Quản Trị
                              <span id="admin-pending-badge" class="pending-count-badge" style="display:${state.adminPendingCount > 0 ? 'inline-flex' : 'none'};">${state.adminPendingCount || ''}</span>
                            </button>`
                          : ''
                      }`
                }
              </nav>`
            : ''
        }

        <div class="topbar-controls">
          <button type="button" class="btn btn-ghost btn-sm hide-in-kid-lock topbar-update-btn ${updSnap.hasUpdate ? 'has-update' : ''}" id="topbar-update-btn" title="Kiểm tra & cập nhật ứng dụng, trò chơi mới (${escapeHtml(updSnap.latestVersion)})">
            🔄 <span>${updSnap.hasUpdate ? `Cập nhật ${escapeHtml(updSnap.latestVersion)}` : 'Cập nhật'}</span>
            ${updSnap.hasUpdate ? '<span class="upd-dot" aria-hidden="true"></span>' : ''}
          </button>
          ${
            child
              ? `<button type="button" class="btn btn-ghost btn-sm hide-in-kid-lock topbar-reminder-btn" id="topbar-reminder-btn" title="Lịch nhắc học buổi tối 19h–20h–21h cùng Cô Trang">
                  ⏰ <span>Nhắc học</span>
                </button>`
              : ''
          }
          <button type="button" class="app-dl-pill app-dl-pill-topbar hide-in-kid-lock" id="topbar-install-app-btn" title="Tải & Cài App cho iPhone, iPad, Android, MacBook, Windows">
            ${renderDownloadAppIconSvg(16)}<span>Tải App</span>
          </button>
          <button type="button" class="icon-btn-big ${sound.voiceEnabled ? 'is-on' : ''}" id="toggle-voice-btn" title="Bật/tắt giọng đọc Cô Trang" aria-label="Bật/tắt giọng đọc">
            ${sound.voiceEnabled ? '🔊' : '🔇'}
          </button>
          <button type="button" class="icon-btn-big bgm-outside-btn ${sound.bgmEnabled ? 'is-on' : ''}" id="topbar-bgm-btn" data-bgm-toggle="icon" title="${sound.bgmEnabled ? 'Tắt toàn bộ nhạc nền' : 'Bật nhạc nền'}" aria-label="Bật/tắt toàn bộ nhạc nền">
            ${sound.bgmEnabled ? '🎶' : '🔇'}
          </button>
          <div class="bell-wrap hide-in-kid-lock">
            <button type="button" class="bell-btn" id="toggle-bell-btn" title="Thông báo sự kiện từ Cô Trang" aria-label="Thông báo sự kiện">
              🔔
              <span id="bell-unread-badge" class="bell-badge" style="display:${unread > 0 ? 'grid' : 'none'};">${unread > 9 ? '9+' : unread || ''}</span>
            </button>
            <div class="bell-popover" id="bell-popover" style="display:${state.bellOpen ? 'block' : 'none'};">
              <div class="bell-popover-head">
                <strong style="font-size:0.9rem;">🔔 Thông Báo &amp; Phiên Bản Mới</strong>
                ${unread > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="bell-read-all" style="font-size:0.74rem;padding:4px 8px;">✓ Đọc hết</button>` : ''}
              </div>
              <div class="bell-update-bar ${updSnap.hasUpdate ? 'has-new' : ''}" id="bell-update-bar">
                <div style="min-width:0;">
                  <strong id="bell-update-label" style="font-size:0.8rem;color:${updSnap.hasUpdate ? '#BE123C' : '#065F46'};">
                    ${updSnap.hasUpdate ? `🚀 Có bản mới ${escapeHtml(updSnap.latestVersion)}!` : `✅ Bản ${escapeHtml(updSnap.latestVersion)} (${updSnap.totalGames} trò)`}
                  </strong>
                </div>
                <button type="button" class="btn ${updSnap.hasUpdate ? 'btn-coral' : 'btn-primary'} btn-sm" id="bell-update-now-btn" style="padding:4px 10px;font-size:0.74rem;">
                  🔄 Cập nhật
                </button>
              </div>
              ${
                child
                  ? `<button type="button" class="bell-reminder-strip ${remSnap.studiedToday ? 'is-ok' : 'is-wait'}" id="bell-open-reminder-btn">
                      <span>${remSnap.studiedToday ? '✅' : '🥺'}</span>
                      <span>${remSnap.studiedToday ? `Hôm nay ${escapeHtml(child.name)} đã vào học!` : `${escapeHtml(child.name)} chưa học hôm nay • Nhắc ${escapeHtml(remSnap.nextSlot)}`}</span>
                    </button>`
                  : ''
              }
              <div id="bell-releases-list">
                ${recentRels
                  .map(
                    (rel) => `
                    <button type="button" class="bell-popover-item ${rel.is_read === false ? 'unread' : ''}" data-bell-open-update="1">
                      <span style="font-size:1.25rem;flex-shrink:0;">🚀</span>
                      <div style="flex:1;min-width:0;">
                        <div style="font-weight:800;font-size:0.84rem;color:var(--ink-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          <span class="bell-ver-pill">${escapeHtml(rel.version)}</span> ${escapeHtml(rel.title)}
                        </div>
                        <div style="font-size:0.74rem;color:var(--ink-500);font-weight:700;">
                          📅 ${formatDateVN(rel.released_at)} • 🎮 ${Number(rel.total_games || 260)} trò ${rel.is_read === false ? '• 🔵 Mới' : ''}
                        </div>
                      </div>
                    </button>`
                  )
                  .join('')}
              </div>
              <div>
                ${
                  recentEvs.length === 0 && recentRels.length === 0
                    ? `<div style="padding:18px;text-align:center;font-size:0.84rem;color:var(--ink-500);font-weight:700;">Chưa có thông báo mới nào.</div>`
                    : recentEvs
                        .map((ev) => {
                          const cat = EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.notice;
                          return `
                            <button type="button" class="bell-popover-item ${!ev.is_read && ev.notify_parents ? 'unread' : ''}" data-bell-open="1">
                              <span style="font-size:1.25rem;flex-shrink:0;">${cat.label.split(' ')[0]}</span>
                              <div style="flex:1;min-width:0;">
                                <div style="font-weight:800;font-size:0.85rem;color:var(--ink-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(ev.title)}</div>
                                <div style="font-size:0.75rem;color:var(--ink-500);font-weight:700;">📅 ${formatDateVN(ev.event_date)} ${!ev.is_read && ev.notify_parents ? '• 🔵 Mới' : ''}</div>
                              </div>
                            </button>`;
                        })
                        .join('')
                }
              </div>
              <div style="padding:8px 12px;text-align:center;border-top:1.5px solid var(--border-soft);display:flex;flex-direction:column;gap:6px;">
                <button type="button" class="btn btn-primary btn-sm" id="bell-view-all-btn" style="width:100%;">📅 Xem Tất Cả Thông Báo &amp; Phiên Bản</button>
                <button type="button" class="btn btn-ghost btn-sm" id="bell-send-msg-btn" style="width:100%;">💬 Nhắn Tin Cho Cô Trang</button>
              </div>
            </div>
          </div>

          ${
            child
              ? `<button type="button" class="child-chip child-chip-big hide-in-kid-lock" id="switch-profile-btn" title="Đổi bé">
                  <span class="child-chip-avatar">${renderChildAvatarHtml(child, 34)}</span>
                  <span class="child-chip-name">${escapeHtml(child.name)}</span>
                </button>`
              : ''
          }
          <div class="settings-wrap">
            <button type="button" class="icon-btn-big" id="open-settings-menu" aria-haspopup="true" aria-expanded="false" title="Cài đặt">⚙️</button>
            <div class="settings-menu" id="settings-menu" hidden>
              <button type="button" class="settings-item ${updSnap.hasUpdate ? 'is-on' : ''}" id="open-update-center-btn"><span>🔄</span>${updSnap.hasUpdate ? `Cập nhật mới (${escapeHtml(updSnap.latestVersion)})` : `Cập nhật (${escapeHtml(updSnap.installedVersion)})`}</button>
              ${child ? `<button type="button" class="settings-item ${remSnap.prefs.enabled ? 'is-on' : ''}" id="open-reminder-settings-btn"><span>⏰</span>Lịch nhắc học (19h–21h)</button>` : ''}
              <button type="button" class="settings-item hide-in-kid-lock" id="menu-install-app-btn"><span>📲</span>Cài App lên máy</button>
              <button type="button" class="settings-item" id="open-voice-settings-btn"><span>🎙️</span>6 Giọng đọc AI</button>
              <button type="button" class="settings-item ${sound.voiceEnabled ? 'is-on' : ''}" id="menu-toggle-voice-btn"><span>${sound.voiceEnabled ? '🔊' : '🔇'}</span>${sound.voiceEnabled ? 'Giọng đọc: Bật' : 'Giọng đọc: Tắt'}</button>
              <button type="button" class="settings-item ${sound.bgmEnabled ? 'is-on' : ''}" id="toggle-bgm-btn" data-bgm-toggle="menu"><span>${sound.bgmEnabled ? '🎶' : '🔇'}</span>${sound.bgmEnabled ? 'Nhạc nền: Bật' : 'Nhạc nền: Tắt'}</button>
              ${child ? `<button type="button" class="settings-item ${isAutoNextOn() ? 'is-on' : ''}" id="toggle-auto-next-btn"><span>🔁</span>${isAutoNextOn() ? 'Tự chuyển trò: Bật' : 'Tự chuyển trò: Tắt'}</button>` : ''}
              ${
                child && siteConfig.safety?.enable_kid_lock !== false
                  ? `<button type="button" class="settings-item ${screenTime.kidLockActive ? 'is-on' : ''}" id="open-safety-btn"><span>${screenTime.kidLockActive ? '🔒' : '⏱️'}</span>${screenTime.kidLockActive ? 'Đang khóa' : `Thời gian ${screenTime.getSnapshot().sessionMin}/${screenTime.getLimits().sessionMin}p`}</button>`
                  : ''
              }
              ${canCustomMedia && state.user ? `<button type="button" class="settings-item hide-in-kid-lock" id="open-profile-media-btn"><span>🎨</span>Đổi ảnh</button>` : ''}
              ${!isAdmin && !isTeacher && state.user ? `<button type="button" class="settings-item hide-in-kid-lock" id="open-redeem-promo-btn"><span>🎟️</span>Nhập mã miễn phí</button>` : ''}
              ${!isAdmin && !isTeacher && state.user ? `<button type="button" class="settings-item hide-in-kid-lock" id="open-upgrade-btn"><span>💎</span>Gói học</button>` : ''}
              ${state.user ? `<button type="button" class="settings-item hide-in-kid-lock" id="open-customer-msg-btn"><span>💬</span>Nhắn Cô Trang</button>` : ''}
              <button type="button" class="settings-item hide-in-kid-lock" id="logout-btn"><span>🚪</span>Thoát</button>
            </div>
          </div>
        </div>
      </div>
    </header>
    ${
      updSnap.hasUpdate
        ? `<div class="update-avail-strip hide-in-kid-lock" id="global-update-strip">
            <span>🚀 <strong>Có bản mới ${escapeHtml(updSnap.latestVersion)}</strong> — ${escapeHtml(updSnap.latestRelease?.title || 'Có trò chơi & tính năng mới cho bé!')}</span>
            <button type="button" class="btn btn-coral btn-sm" id="strip-apply-update-btn">🔄 Cập nhật ngay</button>
           </div>`
        : ''
    }
    ${renderTrialBannerHtml()}
  `;
}

function bindTopbarEvents(root) {
  const settingsBtn = root.querySelector('#open-settings-menu');
  const settingsMenu = root.querySelector('#settings-menu');
  if (settingsBtn && settingsMenu) {
    const closeMenu = () => {
      settingsMenu.hidden = true;
      settingsBtn.setAttribute('aria-expanded', 'false');
    };
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.playTap();
      const open = settingsMenu.hidden;
      settingsMenu.hidden = !open;
      settingsBtn.setAttribute('aria-expanded', String(open));
    });
    settingsMenu.addEventListener('click', (e) => {
      if (e.target.closest('.settings-item') && !e.target.closest('#toggle-bgm-btn, #toggle-auto-next-btn, #menu-toggle-voice-btn')) closeMenu();
    });
    root.querySelector('#toggle-auto-next-btn')?.addEventListener('click', (e) => {
      sound.playTap();
      const on = setAutoNext(!isAutoNextOn());
      e.currentTarget.classList.toggle('is-on', on);
      e.currentTarget.innerHTML = `<span>🔁</span>${on ? 'Tự chuyển trò: Bật' : 'Tự chuyển trò: Tắt'}`;
    });
    if (!window.__ctkSettingsDocBound) {
      window.__ctkSettingsDocBound = true;
      document.addEventListener('click', (e) => {
        if (e.target.closest('.settings-wrap')) return;
        document.querySelectorAll('.settings-menu').forEach((m) => {
          m.hidden = true;
        });
      });
    }
  }

  root.querySelector('#nav-brand-home')?.addEventListener('click', () => {
    sound.playTap();
    state.bellOpen = false;
    if (state.user?.role === 'teacher') {
      navigate('teacher');
      return;
    }
    navigate(getActiveChild() ? 'hub' : state.user?.role === 'admin' ? 'admin' : 'profiles');
  });

  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      state.bellOpen = false;
      const target = btn.dataset.nav;
      if (target === 'dashboard' && !state.parentUnlocked && state.user?.role !== 'admin') {
        openParentGateModal(() => {
          state.parentUnlocked = true;
          navigate('dashboard');
        });
      } else {
        navigate(target);
      }
    });
  });

  root.querySelector('#open-safety-btn')?.addEventListener('click', () => {
    sound.playTap();
    state.bellOpen = false;
    screenTime.openSafetyGuideModal(getActiveChild(), showToast);
  });

  root.querySelector('#toggle-bell-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    sound.playTap();
    state.bellOpen = !state.bellOpen;
    const pop = root.querySelector('#bell-popover');
    if (pop) pop.style.display = state.bellOpen ? 'block' : 'none';
  });

  root.querySelector('#bell-read-all')?.addEventListener('click', async () => {
    try {
      state.eventsData = await api.markAllEventsRead();
      const badge = root.querySelector('#bell-unread-badge');
      if (badge) {
        badge.textContent = '';
        badge.style.display = 'none';
      }
      root.querySelectorAll('.bell-popover-item.unread').forEach((el) => el.classList.remove('unread'));
      const readAllBtn = root.querySelector('#bell-read-all');
      if (readAllBtn) readAllBtn.remove();
      showToast('✓ Đã đánh dấu đã đọc tất cả thông báo!', 'success');
    } catch {}
  });

  root.querySelector('#bell-view-all-btn')?.addEventListener('click', () => {
    state.bellOpen = false;
    navigate('events');
  });

  root.querySelectorAll('[data-bell-open]').forEach((b) =>
    b.addEventListener('click', () => {
      state.bellOpen = false;
      navigate('events');
    })
  );

  root.querySelector('#open-profile-media-btn')?.addEventListener('click', () => {
    sound.playTap();
    state.bellOpen = false;
    const pop = root.querySelector('#bell-popover');
    if (pop) pop.style.display = 'none';
    const sessionUserId = state.user?.id;
    openProfileMediaModal({
      user: state.user,
      children: state.children,
      showToast,
      handlePaywallError,
      onChanged: (nextUser, nextChildren) => {
        if (!state.user || state.user.id !== sessionUserId || !nextUser || nextUser.id !== sessionUserId) return;
        state.user = nextUser;
        state.children = nextChildren;
        siteMedia.applyBackground(state.user);
        renderApp();
      },
    });
  });

  root.querySelector('#trial-bar-upgrade-btn')?.addEventListener('click', () => {
    sound.playTap();
    openPaymentCheckoutModal({
      initialPlan: 'yearly',
      userEmail: state.user?.email || '',
      userName: state.user?.full_name || '',
      showToast,
      onInstantGranted: () => boot(),
    });
  });

  root.querySelector('#topbar-install-app-btn')?.addEventListener('click', () => {
    sound.playTap();
    state.bellOpen = false;
    openInstallAppModal();
  });
  root.querySelector('#menu-install-app-btn')?.addEventListener('click', () => {
    sound.playTap();
    openInstallAppModal();
  });
  root.querySelector('#menu-toggle-voice-btn')?.addEventListener('click', (e) => {
    const on = sound.toggleVoice();
    e.currentTarget.classList.toggle('is-on', on);
    e.currentTarget.innerHTML = `<span>${on ? '🔊' : '🔇'}</span>${on ? 'Giọng đọc: Bật' : 'Giọng đọc: Tắt'}`;
    const tbVoice = root.querySelector('#toggle-voice-btn');
    if (tbVoice) {
      tbVoice.classList.toggle('is-on', on);
      tbVoice.textContent = on ? '🔊' : '🔇';
    }
    showToast(on ? '🔊 Đã bật giọng đọc Cô Trang' : '🔇 Đã tắt giọng đọc');
  });

  const openUpdModal = () => {
    sound.playTap();
    state.bellOpen = false;
    const pop = root.querySelector('#bell-popover');
    if (pop) pop.style.display = 'none';
    openUpdateCenterModal({
      showToast,
      isLoggedIn: Boolean(state.user),
      onAfterRead: (evData) => {
        if (evData) state.eventsData = evData;
        const badge = document.getElementById('bell-unread-badge');
        const unread = state.eventsData?.unread_count || 0;
        if (badge) {
          badge.textContent = unread > 9 ? '9+' : unread > 0 ? String(unread) : '';
          badge.style.display = unread > 0 ? 'grid' : 'none';
        }
      },
    });
  };
  root.querySelector('#topbar-update-btn')?.addEventListener('click', openUpdModal);
  root.querySelector('#open-update-center-btn')?.addEventListener('click', openUpdModal);
  root.querySelector('#bell-update-now-btn')?.addEventListener('click', openUpdModal);
  root.querySelectorAll('[data-bell-open-update]').forEach((b) => b.addEventListener('click', openUpdModal));
  root.querySelector('#strip-apply-update-btn')?.addEventListener('click', () => {
    sound.playTap();
    appUpdater.applyUpdate({ showToast, force: true, markLoggedInRead: Boolean(state.user) });
  });

  const openRemModal = () => {
    sound.playTap();
    state.bellOpen = false;
    const pop = root.querySelector('#bell-popover');
    if (pop) pop.style.display = 'none';
    openReminderSettingsModal({
      child: getActiveChild(),
      userId: state.user?.id ?? null,
      showToast,
      onStartStudy: () => navigate(getActiveChild() ? 'hub' : 'profiles'),
    });
  };
  root.querySelector('#topbar-reminder-btn')?.addEventListener('click', openRemModal);
  root.querySelector('#open-reminder-settings-btn')?.addEventListener('click', openRemModal);
  root.querySelector('#bell-open-reminder-btn')?.addEventListener('click', openRemModal);

  const voiceBtn = root.querySelector('#toggle-voice-btn');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      sound.unlockFromGesture();
      const on = sound.toggleVoice();
      voiceBtn.classList.toggle('is-on', on);
      voiceBtn.textContent = on ? '🔊' : '🔇';
      const mv = root.querySelector('#menu-toggle-voice-btn');
      if (mv) {
        mv.classList.toggle('is-on', on);
        mv.innerHTML = `<span>${on ? '🔊' : '🔇'}</span>${on ? 'Giọng đọc: Bật' : 'Giọng đọc: Tắt'}`;
      }
      showToast(on ? `🔊 Đã bật giọng đọc dịu dàng của ${siteConfig.brand?.teacher_name || TEACHER_NAME}` : '🔇 Đã tắt giọng đọc');
    });
  }

  root.querySelector('#open-voice-settings-btn')?.addEventListener('click', () => {
    sound.unlockFromGesture();
    sound.playTap();
    state.bellOpen = false;
    openVoiceSettingsModal();
  });

  bindBgmToggleButtons(root);

  root.querySelector('#open-upgrade-btn')?.addEventListener('click', () => {
    sound.playTap();
    openPaymentCheckoutModal({
      initialPlan: 'yearly',
      userEmail: state.user?.email || '',
      userName: state.user?.full_name || '',
      showToast,
      onInstantGranted: () => boot(),
    });
  });

  root.querySelector('#open-redeem-promo-btn')?.addEventListener('click', () => {
    sound.playTap();
    openRedeemPromoModal();
  });

  const openMsg = () => {
    sound.playTap();
    state.bellOpen = false;
    openCustomerMessageModal();
  };
  root.querySelector('#open-customer-msg-btn')?.addEventListener('click', openMsg);
  root.querySelector('#bell-send-msg-btn')?.addEventListener('click', openMsg);

  root.querySelector('#switch-profile-btn')?.addEventListener('click', () => {
    sound.playTap();
    state.bellOpen = false;
    navigate('profiles');
  });

  root.querySelector('#logout-btn')?.addEventListener('click', async () => {
    sound.playTap();
    await performLogout();
  });
}

/* ==================== View 1: Zero-Scroll 1-Screen Cover (iPhone, Android, macOS & Windows) ==================== */

function getLowestPlanPriceLabel(plans) {
  const active = (plans || []).filter((p) => p && p.enabled !== false && Number(p.amount) > 0);
  if (!active.length) return '99k';
  const minPlan = active.reduce((best, p) => (Number(p.amount) < Number(best.amount) ? p : best), active[0]);
  return minPlan.price_label || `${Math.round(Number(minPlan.amount) / 1000)}k`;
}

function renderLandingAuthCardInner() {
  const isRegister = state.authTab === 'register';
  const trial = siteConfig.trial;
  const bank = siteConfig.bank;
  const livePlans = (siteConfig.plans || []).filter((p) => p.enabled !== false);
  const trialEnabled = Boolean(trial.enabled && Number(trial.days) > 0);
  const trialDays = Number(trial.days || 3);

  return `
    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab ${!isRegister ? 'active' : ''}" data-auth-tab="login">🔑 Đăng nhập</button>
      <button type="button" class="auth-tab ${isRegister ? 'active' : ''}" data-auth-tab="register">${trialEnabled ? `🎁 Dùng thử ${trialDays} ngày` : '✨ Đăng ký'}</button>
    </div>

    <div id="auth-error-box"></div>

    ${
      state.pendingRegisterMsg
        ? `<div class="pending-success-box">
            <div style="font-size:1.9rem;margin-bottom:4px;">🎉</div>
            <h3 style="color:#0E6B3E;margin-bottom:4px;font-size:1.05rem;">Đăng ký thành công!</h3>
            <p style="font-size:0.84rem;color:#1F2A44;margin-bottom:10px;">${escapeHtml(state.pendingRegisterMsg)}</p>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${
                state.pendingCheckout
                  ? `<button type="button" class="btn btn-coral btn-sm" id="open-pending-qr-btn">💳 Mở Mã VietQR Ngay</button>`
                  : ''
              }
              <button type="button" class="btn btn-primary btn-sm" id="back-to-login-after-reg">Quay lại Đăng nhập</button>
            </div>
          </div>`
        : !isRegister
          ? `<form id="login-form" autocomplete="on">
              <div class="form-group">
                <label for="login-email">Email tài khoản</label>
                <input id="login-email" class="form-control" type="email" required placeholder="Nhập email của bạn..." autocomplete="username" />
              </div>
              <div class="form-group">
                <label for="login-password">Mật khẩu</label>
                <input id="login-password" class="form-control" type="password" required placeholder="Nhập mật khẩu..." autocomplete="current-password" />
              </div>
              <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:4px;">▶ Vào học ngay</button>
            </form>
            <div class="auth-security-note">
              ${
                trialEnabled
                  ? `🎁 Chưa có tài khoản? Bấm <strong>“Dùng thử ${trialDays} ngày”</strong> miễn phí!`
                  : `📞 Hỗ trợ Zalo: <strong>${escapeHtml(bank.zalo_phone)}</strong>`
              }
            </div>`
          : `<form id="register-form" class="compact-reg-form">
              <div class="form-row-2">
                <div class="form-group">
                  <label for="reg-name">Tên phụ huynh *</label>
                  <input id="reg-name" class="form-control" type="text" required placeholder="Mẹ Lan..." />
                </div>
                <div class="form-group">
                  <label for="reg-role">Vai trò</label>
                  <select id="reg-role" class="form-control">
                    <option value="parent">Phụ huynh</option>
                    <option value="teacher">Giáo viên</option>
                  </select>
                </div>
              </div>
              <div class="form-row-2">
                <div class="form-group">
                  <label for="reg-email">Email *</label>
                  <input id="reg-email" class="form-control" type="email" required placeholder="ten@email.com" />
                </div>
                <div class="form-group">
                  <label for="reg-phone">SĐT / Zalo</label>
                  <input id="reg-phone" class="form-control" type="tel" placeholder="09xx..." />
                </div>
              </div>
              <div class="form-row-2">
                <div class="form-group">
                  <label for="reg-password">Mật khẩu *</label>
                  <input id="reg-password" class="form-control" type="password" required minlength="6" placeholder="Ít nhất 6 ký tự" />
                </div>
                <div class="form-group">
                  <label for="reg-child-name">Tên bé yêu *</label>
                  <input id="reg-child-name" class="form-control" type="text" required placeholder="Bé Bông..." />
                </div>
              </div>
              <div class="form-row-2">
                <div class="form-group">
                  <label for="reg-child-age">Tuổi bé</label>
                  <select id="reg-child-age" class="form-control">
                    <option value="2">2 tuổi</option>
                    <option value="3">3 tuổi</option>
                    <option value="4" selected>4 tuổi</option>
                    <option value="5">5 tuổi</option>
                  </select>
                </div>
                <div class="form-group">
                  <label for="reg-promo">🎟️ Mã tặng (nếu có)</label>
                  <input id="reg-promo" class="form-control" type="text" maxlength="24" placeholder="Mã miễn phí..." style="text-transform:uppercase;font-weight:800;" />
                </div>
              </div>
              <div class="form-group" style="margin-bottom:8px;">
                <label for="reg-plan">Gói bắt đầu</label>
                <select id="reg-plan" class="form-control">
                  ${trialEnabled ? `<option value="" ${!state.selectedRegPlan ? 'selected' : ''}>🎁 Dùng thử miễn phí ${trialDays} ngày</option>` : `<option value="" ${!state.selectedRegPlan ? 'selected' : ''}>⏳ Chờ Cô Trang duyệt</option>`}
                  ${livePlans
                    .map(
                      (p) =>
                        `<option value="${escapeHtml(p.id)}" ${state.selectedRegPlan === p.id ? 'selected' : ''}>💳 ${escapeHtml(p.name)} — ${escapeHtml(p.price_label)} ${escapeHtml(p.period_label)}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <button type="submit" class="btn btn-success btn-lg" style="width:100%;">
                ${trialEnabled && !state.selectedRegPlan ? `🎁 Học thử miễn phí ${trialDays} ngày` : '✨ Đăng ký & Mở VietQR'}
              </button>
            </form>`
    }
  `;
}

function bindLandingAuthEvents(scope, { onAfterAuthTabSwitch = null, closeModal = null } = {}) {
  scope.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authTab = btn.dataset.authTab;
      state.pendingRegisterMsg = '';
      if (onAfterAuthTabSwitch) onAfterAuthTabSwitch();
      else renderApp();
    });
  });

  scope.querySelector('#back-to-login-after-reg')?.addEventListener('click', () => {
    state.authTab = 'login';
    state.pendingRegisterMsg = '';
    if (onAfterAuthTabSwitch) onAfterAuthTabSwitch();
    else renderApp();
  });

  const openPendingCheckout = () => {
    if (!state.pendingCheckout) return;
    if (closeModal) closeModal();
    openPaymentCheckoutModal({
      initialPlan: state.pendingCheckout.order?.plan || state.selectedRegPlan || 'yearly',
      initialOrder: state.pendingCheckout.order || null,
      checkoutToken: state.pendingCheckout.checkoutToken,
      userEmail: state.pendingCheckout.userEmail,
      userName: state.pendingCheckout.userName,
      showToast,
      onInstantGranted: () => boot(),
    });
  };

  scope.querySelector('#open-pending-qr-btn')?.addEventListener('click', openPendingCheckout);

  const showAuthErr = (msg, extraHtml = '') => {
    const box = scope.querySelector('#auth-error-box');
    if (box) box.innerHTML = `<div class="form-error">⚠️ ${escapeHtml(msg)}${extraHtml}</div>`;
  };

  const handleAuthSuccess = async (res, welcomeMsg) => {
    sound.unlockFromGesture();
    if (closeModal) closeModal();
    state.user = res.user;
    state.children = res.children || [];
    state.pendingCheckout = null;
    state.lockedState = null;
    siteMedia.applyBackground(state.user);
    sound.playCorrect();
    showToast(welcomeMsg, 'success');
    await Promise.all([refreshAdminPendingCount(), refreshEventsData()]);
    startEventsPolling();
    startReminderWatcher();
    if (state.user.role === 'teacher') {
      navigate('teacher');
    } else if (state.children.length === 1) {
      await selectChild(state.children[0].id, 'hub');
    } else if (state.children.length > 1) {
      navigate('profiles');
    } else if (state.user.role === 'admin') {
      navigate('admin');
    } else {
      navigate('profiles');
    }
  };

  const loginForm = scope.querySelector('#login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      const email = scope.querySelector('#login-email').value.trim();
      const password = scope.querySelector('#login-password').value;
      try {
        const res = await api.login(email, password);
        await handleAuthSuccess(res, `Chào mừng ${res.user.full_name} đến với ${siteConfig.brand.site_title || 'Vuihoccungcon'}!`);
      } catch (err) {
        sound.playRetry();
        if (err.data?.checkout_token) {
          state.pendingCheckout = {
            checkoutToken: err.data.checkout_token,
            order: null,
            userEmail: err.data.user?.email || email,
            userName: err.data.user?.full_name || '',
          };
          showAuthErr(
            err.message,
            `<div style="margin-top:10px;"><button type="button" class="btn btn-coral btn-sm" id="login-pay-now-btn" style="width:100%;">💳 Quét Mã VietQR Kích Hoạt / Gia Hạn Ngay</button></div>`
          );
          scope.querySelector('#login-pay-now-btn')?.addEventListener('click', openPendingCheckout);
        } else {
          showAuthErr(err.message);
        }
      }
    });
  }

  const regForm = scope.querySelector('#register-form');
  if (regForm) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      const chosenPlan = scope.querySelector('#reg-plan')?.value || '';
      const regPromo = (scope.querySelector('#reg-promo')?.value || '').trim().toUpperCase();
      try {
        const res = await api.register({
          full_name: scope.querySelector('#reg-name').value.trim(),
          role: scope.querySelector('#reg-role').value,
          email: scope.querySelector('#reg-email').value.trim(),
          phone: scope.querySelector('#reg-phone')?.value.trim() || '',
          password: scope.querySelector('#reg-password').value,
          child_name: scope.querySelector('#reg-child-name').value.trim(),
          child_age: Number(scope.querySelector('#reg-child-age').value),
          child_avatar: AVATARS[Math.floor(Math.random() * 8)].id,
          plan: chosenPlan || undefined,
        });
        if (regPromo) {
          try {
            const val = await api.validatePromo(regPromo, res.checkout_token || '');
            if (val?.promo?.code_type === 'free_access') {
              const red = await api.redeemPromo(val.promo.code, res.checkout_token || '');
              if (closeModal) closeModal();
              confetti.burst(90);
              showToast(`🎟️ Đã áp dụng mã ${val.promo.code}: ${red.result.description}!`, 'success');
              await boot();
              return;
            }
          } catch (perr) {
            showToast(`⚠️ Mã ${regPromo}: ${perr.message}`, 'info');
          }
        }
        if (res.trial_started && res.user) {
          await handleAuthSuccess(res, res.message || `🎁 Chào mừng! Bé được dùng thử miễn phí ${res.trial_days || 3} ngày!`);
          if (chosenPlan && res.order) {
            openPaymentCheckoutModal({
              initialPlan: chosenPlan,
              initialOrder: res.order,
              checkoutToken: res.checkout_token || '',
              userEmail: res.user.email,
              userName: res.user.full_name,
              showToast,
              onInstantGranted: () => boot(),
            });
          }
        } else if (res.pending_approval) {
          sound.playCorrect();
          state.pendingRegisterMsg = res.message;
          state.pendingCheckout = res.checkout_token
            ? {
                checkoutToken: res.checkout_token,
                order: res.order || null,
                userEmail: res.user?.email || '',
                userName: res.user?.full_name || '',
              }
            : null;
          if (onAfterAuthTabSwitch) onAfterAuthTabSwitch();
          else renderApp();
          if (chosenPlan && state.pendingCheckout) {
            openPendingCheckout();
          }
        } else {
          await handleAuthSuccess(res, `Tạo tài khoản thành công! Chào mừng ${res.user.full_name}!`);
        }
      } catch (err) {
        sound.playRetry();
        showAuthErr(err.message);
      }
    });
  }
}

function openLandingAuthModal(initialTab = 'login') {
  state.authTab = initialTab;
  state.pendingRegisterMsg = '';
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const desktopPanel = document.getElementById('auth-card-panel');
  if (desktopPanel) desktopPanel.innerHTML = ''; // Avoid duplicate form IDs while modal is open
  const close = () => {
    modalRoot.innerHTML = '';
    const dp = document.getElementById('auth-card-panel');
    if (dp) {
      dp.innerHTML = renderLandingAuthCardInner();
      bindLandingAuthEvents(dp);
    }
  };
  const paint = () => {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="landing-auth-backdrop">
        <div class="modal-box landing-auth-modal" role="dialog" aria-modal="true" aria-label="Đăng nhập / Dùng thử">
          <button type="button" class="modal-close" id="landing-auth-close" aria-label="Đóng">×</button>
          <div class="landing-auth-modal-inner">${renderLandingAuthCardInner()}</div>
        </div>
      </div>
    `;
    modalRoot.querySelector('#landing-auth-close')?.addEventListener('click', close);
    modalRoot.querySelector('#landing-auth-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'landing-auth-backdrop') close();
    });
    bindLandingAuthEvents(modalRoot, { onAfterAuthTabSwitch: paint, closeModal: close });
  };
  paint();
}

function openLandingPricingModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="landing-pricing-backdrop">
      <div class="modal-box landing-pricing-modal" role="dialog" aria-modal="true" aria-label="Bảng giá gói học">
        <button type="button" class="modal-close" id="landing-pricing-close" aria-label="Đóng">×</button>
        <div class="landing-pricing-wrap" id="modal-landing-pricing-wrap">${renderPricingSectionHtml(siteConfig.data, { compact: true })}</div>
      </div>
    </div>
  `;
  modalRoot.querySelector('#landing-pricing-close')?.addEventListener('click', close);
  modalRoot.querySelector('#landing-pricing-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'landing-pricing-backdrop') close();
  });
  // Delegated plan selection survives live pricing re-renders inside #modal-landing-pricing-wrap!
  modalRoot.querySelector('#modal-landing-pricing-wrap')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-select-plan]');
    if (!btn) return;
    sound.playTap();
    state.selectedRegPlan = btn.dataset.selectPlan;
    state.authTab = 'register';
    state.pendingRegisterMsg = '';
    close();
    if (window.innerWidth < 900) {
      openLandingAuthModal('register');
    } else {
      renderApp();
    }
  });
}

function openLandingContactModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const bank = siteConfig.bank;
  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="landing-contact-backdrop">
      <div class="modal-box" style="max-width:560px;" role="dialog" aria-modal="true" aria-label="Nhắn tin cho Cô Trang">
        <button type="button" class="modal-close" id="landing-contact-close" aria-label="Đóng">×</button>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div style="width:46px;height:46px;border-radius:50%;overflow:hidden;border:2.5px solid #FBCFE8;flex-shrink:0;">
            <img src="${escapeHtml(siteMedia.getTeacherAvatar())}" alt="Cô Trang" style="width:100%;height:100%;object-fit:cover;object-position:center top;" />
          </div>
          <div>
            <h2 style="font-size:1.2rem;margin:0;">💬 Nhắn Tin Cho Cô Trang</h2>
            <p style="font-size:0.82rem;color:var(--ink-500);margin:2px 0 0;">Cô nhận thông báo và phản hồi sớm nhất!</p>
          </div>
        </div>
        <div id="guest-msg-feedback"></div>
        <form id="guest-contact-form">
          <input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0;height:0;width:0;" aria-hidden="true" />
          <div class="form-row-2">
            <div class="form-group">
              <label for="guest-msg-name">Tên phụ huynh *</label>
              <input id="guest-msg-name" class="form-control" type="text" required minlength="2" maxlength="80" placeholder="Mẹ Bé Bông..." />
            </div>
            <div class="form-group">
              <label for="guest-msg-contact">SĐT / Zalo hoặc Email *</label>
              <input id="guest-msg-contact" class="form-control" type="text" required minlength="6" maxlength="120" placeholder="09xx..." />
            </div>
          </div>
          <div class="form-group">
            <label for="guest-msg-topic">Chủ đề</label>
            <select id="guest-msg-topic" class="form-control">
              <option value="question">❓ Hỏi về chương trình học 2–5 tuổi</option>
              <option value="payment">💳 Hỏi về gói học / Mã giảm giá</option>
              <option value="support">🛠️ Hỗ trợ âm thanh, camera hoặc tài khoản</option>
              <option value="suggest">💡 Góp ý thêm trò chơi</option>
              <option value="other">💬 Yêu cầu khác</option>
            </select>
          </div>
          <div class="form-group">
            <label for="guest-msg-text">Nội dung tin nhắn *</label>
            <textarea id="guest-msg-text" class="form-control" rows="3" required minlength="5" maxlength="1500" placeholder="Nhập lời nhắn cho Cô Trang..."></textarea>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-coral" id="guest-msg-submit">📩 Gửi Cô Trang</button>
            ${bank.zalo_phone ? `<a href="${escapeHtml(bank.zalo_url || `https://zalo.me/${bank.zalo_phone}`)}" target="_blank" rel="noopener" class="btn btn-sky btn-sm" style="text-decoration:none;">💬 Zalo ${escapeHtml(bank.zalo_phone)}</a>` : ''}
          </div>
        </form>
      </div>
    </div>
  `;
  modalRoot.querySelector('#landing-contact-close')?.addEventListener('click', close);
  modalRoot.querySelector('#landing-contact-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'landing-contact-backdrop') close();
  });
  const guestForm = modalRoot.querySelector('#guest-contact-form');
  guestForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = modalRoot.querySelector('#guest-msg-submit');
    const fb = modalRoot.querySelector('#guest-msg-feedback');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Đang gửi...';
    }
    try {
      await api.sendMessage({
        name: modalRoot.querySelector('#guest-msg-name').value.trim(),
        contact: modalRoot.querySelector('#guest-msg-contact').value.trim(),
        topic: modalRoot.querySelector('#guest-msg-topic').value,
        message: modalRoot.querySelector('#guest-msg-text').value.trim(),
        website: guestForm.querySelector('[name="website"]')?.value || '',
      });
      sound.playCorrect();
      guestForm.reset();
      if (fb) {
        fb.innerHTML = `<div class="pending-success-box" style="margin-bottom:10px;padding:10px;"><strong style="color:#047857;">✅ Đã gửi tới Cô Trang!</strong></div>`;
      }
      showToast('📩 Đã gửi tin nhắn tới Cô Trang!', 'success');
    } catch (err) {
      sound.playRetry();
      if (fb) fb.innerHTML = `<div class="form-error" style="margin-bottom:8px;">⚠️ ${escapeHtml(err.message)}</div>`;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '📩 Gửi Cô Trang';
      }
    }
  });
}

function renderLanding(root) {
  destroyAllSliders();
  const br = siteConfig.brand;
  const trial = siteConfig.trial;
  const portraitSrc = siteMedia.getCoverHero1();
  const classroomSrc = siteMedia.getCoverHero2();
  const trialEnabled = Boolean(trial.enabled && Number(trial.days) > 0);
  const trialDays = Number(trial.days || 3);
  const lowestPrice = getLowestPlanPriceLabel(siteConfig.plans);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const brandTitle = br.site_title || 'Vuihoccungcon';
  const teacherName = br.teacher_name || 'Cô Trang';
  const heroSubtitle = 'Học vui toàn diện cho bé 2–5 tuổi cùng ' + teacherName;

  // Play the ~2.6s animated "Mẹ dạy con vui vẻ" logo intro ONCE per browser session
  playIntroSplash({ brandTitle });

  // 3 Top Promo Slides (Admin can replace any via promo_slide_1..3 in Admin -> Giao Diện)
  const promoCustom1 = siteMedia.getPromoSlide(1);
  const promoCustom2 = siteMedia.getPromoSlide(2);
  const promoCustom3 = siteMedia.getPromoSlide(3);

  const promoSlides = [
    {
      idx: 1,
      customImg: promoCustom1,
      defaultImg: '/images/promo-banner-1.jpg',
      grad: 'linear-gradient(95deg, #FF7B9C 0%, #FFB74D 52%, #4DD0E1 100%)',
      kicker: 'VUIHOCCUNGCON 2026',
      headline: trialEnabled ? `TẶNG ${trialDays} NGÀY HỌC THỬ MIỄN PHÍ — 260 TRÒ CHƠI MẦM NON` : 'KHÁM PHÁ 260 TRÒ CHƠI GIÁO DỤC SỚM CHO BÉ 2–5 TUỔI',
      cta: 'THAM GIA NGAY',
      action: 'register',
    },
    {
      idx: 2,
      customImg: promoCustom2,
      defaultImg: null,
      grad: 'linear-gradient(95deg, #2563EB 0%, #38BDF8 55%, #34D399 100%)',
      kicker: '6 GIỌNG ĐỌC AI ĐỘC QUYỀN',
      headline: 'CÔ TRANG, CHÚ BÌNH MINH & CÁC BẠN KỂ CHUYỆN 13 MỨC TỐC ĐỘ',
      cta: 'NGHE THỬ NGAY',
      action: 'voice',
    },
    {
      idx: 3,
      customImg: promoCustom3,
      defaultImg: null,
      grad: 'linear-gradient(95deg, #7C3AED 0%, #EC4899 55%, #F59E0B 100%)',
      kicker: 'PHÒNG CHƠI DIỆU KỲ & PHIẾU BÉ NGOAN',
      headline: 'CÀI ĐẶT NHƯ APP TRÊN IPHONE, IPAD, ANDROID, MACBOOK & WINDOWS',
      cta: 'TẢI APP NGAY',
      action: 'install',
    },
  ];

  // 3 Full-Width Editorial Hero Slides (Admin can replace any via hero_slide_1..3)
  const heroImg1 = siteMedia.getHeroSlide(1);
  const heroImg2 = siteMedia.getHeroSlide(2);
  const heroImg3 = siteMedia.getHeroSlide(3);

  const worldCards = [
    { cls: 'mw-sun', mascot: 'cloud-bunny', emoji: '🔢', title: 'Số & Lượng 1–10', tag: 'Toán Tư Duy' },
    { cls: 'mw-pink', mascot: 'capybara', emoji: '🧩', title: 'Quy Luật & Hình Khối', tag: 'Logic 2–5 Tuổi' },
    { cls: 'mw-sky', mascot: 'shark', emoji: '🇬🇧', title: 'Tiếng Anh Chuẩn UK', tag: 'Song Ngữ Vui' },
    { cls: 'mw-peach', mascot: 'dino', emoji: '🎨', title: 'Xưởng Vẽ & Đua Xe', tag: 'Cảm Ứng iPad' },
    { cls: 'mw-mint', mascot: 'panda', emoji: '🧸', title: 'Phòng Chơi Diệu Kỳ', tag: '30 Trò Sáng Tạo' },
    { cls: 'mw-lav', mascot: 'sprout', emoji: '🏅', title: 'Phiếu Bé Ngoan & Nhắc Học', tag: 'Tặng Sao 19h–21h' },
  ];

  root.innerHTML = `
    <div class="landing-shell mk-landing">
      <!-- LAYER 1: Crisp White Monkey-Style Flagship Navigation Header -->
      <header class="mk-header">
        ${
          !(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true || isMobileAppBarDismissed())
            ? `<div class="mk-mobile-app-bar" id="mk-mobile-app-bar">
                <div class="mk-mab-left">
                  <img src="/icons/icon-192.png" alt="${escapeHtml(brandTitle)}" class="mk-mab-ico" />
                  <div class="mk-mab-txt">
                    <strong>App ${escapeHtml(brandTitle)}</strong>
                    <span>iPhone · iPad · Android · Mở 0.3s</span>
                  </div>
                </div>
                <div class="mk-mab-right">
                  <button type="button" class="app-dl-pill app-dl-pill-sm" id="landing-mobile-install-btn">
                    ${renderDownloadAppIconSvg(14)}<span>Tải App</span>
                  </button>
                  <button type="button" class="mk-mab-close" id="landing-mobile-app-bar-close" aria-label="Ẩn thanh tải app">×</button>
                </div>
              </div>`
            : ''
        }
        <div class="mk-header-inner">
          <button type="button" class="brand brand-lockup brand-lockup-btn mk-brand" id="replay-intro-logo-btn" title="Bấm xem lại Logo hoạt hình Mẹ dạy con">
            <div class="brand-emblem brand-emblem-anim mk-emblem">
              ${renderMomChildLogoSvg({ mini: true, idPrefix: 'hdr-mc' })}
              <span class="brand-emblem-spark" aria-hidden="true">✨</span>
            </div>
            <div class="brand-text-col">
              <div class="brand-title brand-title-rainbow mk-brand-title">${escapeHtml(brandTitle)}</div>
              <div class="mk-brand-sub">🌸 ${escapeHtml(teacherName)} • Bé 2–5 Tuổi</div>
            </div>
          </button>

          <nav class="mk-nav" aria-label="Điều hướng trang chủ">
            <a href="#landing-worlds-section" class="mk-nav-link">Trò chơi</a>
            <a href="#landing-auth-section" class="mk-nav-link">Về ${escapeHtml(teacherName)}</a>
            <button type="button" class="mk-nav-link" id="mk-nav-voice-btn">6 Giọng AI</button>
            <button type="button" class="mk-nav-link" id="hero-open-update-btn">🔄 ${escapeHtml(appUpdater.latestVersion)}</button>
          </nav>

          <div class="mk-head-actions">
            <button type="button" class="btn btn-ghost btn-sm bgm-outside-pill ${sound.bgmEnabled ? 'is-on' : ''}" id="landing-bgm-btn" data-bgm-toggle="pill" title="${sound.bgmEnabled ? 'Tắt toàn bộ nhạc nền' : 'Bật nhạc nền'}" aria-label="Bật tắt nhạc nền">
              <span class="bgm-ico">${sound.bgmEnabled ? '🎶' : '🔇'}</span><span class="bgm-lbl">${sound.bgmEnabled ? 'Nhạc' : 'Tắt'}</span>
            </button>
            <button type="button" class="app-dl-pill mk-install-cta" id="landing-install-app-btn" title="Tải App Vuihoccungcon cho iPhone, iPad, Android, MacBook & Windows">
              ${renderDownloadAppIconSvg(16)}<span>Tải App</span>
            </button>
            <button type="button" class="mk-login-btn" id="landing-top-login-btn">🔑 <span>Đăng nhập</span></button>
            <button type="button" class="mk-price-cta" id="landing-top-price-btn">Bảng Giá</button>
          </div>
        </div>
      </header>

      <!-- LAYER 2: Full-Width Auto-Sliding Top Promo Carousel (Admin-Editable promo_slide_1..3) -->
      <section class="mk-promo-slider sl" id="promo-slider" aria-label="Ưu đãi & sự kiện nổi bật">
        <div class="sl-viewport">
          <div class="sl-track">
            ${promoSlides
              .map((ps) => {
                if (ps.customImg) {
                  return `
                    <button type="button" class="sl-slide mk-promo-slide has-custom-img" data-promo-action="${ps.action}" style="background:${ps.grad};">
                      <img src="${escapeHtml(ps.customImg)}" alt="${escapeHtml(ps.headline)}" class="mk-promo-custom-img" onerror="this.remove()" />
                      <span class="sr-only">${escapeHtml(ps.headline)}</span>
                    </button>`;
                }
                return `
                  <button type="button" class="sl-slide mk-promo-slide" data-promo-action="${ps.action}" style="background:${ps.grad};">
                    ${ps.defaultImg ? `<img src="${escapeHtml(ps.defaultImg)}" alt="" class="mk-promo-bg-img" aria-hidden="true" onerror="this.remove()" />` : ''}
                    <div class="mk-promo-inner">
                      <div class="mk-promo-copy">
                        <span class="mk-promo-kicker">${escapeHtml(ps.kicker)}</span>
                        <strong class="mk-promo-headline">${escapeHtml(ps.headline)}</strong>
                      </div>
                      <span class="mk-promo-pill">${escapeHtml(ps.cta)}</span>
                    </div>
                  </button>`;
              })
              .join('')}
          </div>
        </div>
        <button type="button" class="sl-arrow sl-prev mk-promo-arrow" data-sl-prev aria-label="Ảnh ưu đãi trước">‹</button>
        <button type="button" class="sl-arrow sl-next mk-promo-arrow" data-sl-next aria-label="Ảnh ưu đãi tiếp">›</button>
      </section>

      <!-- LAYER 3: Full-Width Monkey-Style Editorial Hero Image Carousel (Admin-Editable hero_slide_1..3) -->
      <section class="mk-hero-slider sl" id="hero-slider" aria-label="Giới thiệu Vuihoccungcon">
        <div class="sl-viewport">
          <div class="sl-track">
            <!-- Hero Slide 1: Sunlit Editorial Photo (Vietnamese girl learning on iPad) -->
            <div class="sl-slide mk-hero-slide mk-hero-s1">
              ${heroImg1 ? `<img src="${escapeHtml(heroImg1)}" alt="Bé vui học cùng Vuihoccungcon" class="mk-hero-bg" onerror="this.remove()" />` : ''}
              <div class="mk-hero-scrim"></div>
              <div class="mk-hero-content">
                <div class="mk-hero-copy">
                  <div class="mk-laurels" aria-label="Chứng nhận nổi bật">
                    <span class="mk-laurel">🏆 Chuẩn 5 Lĩnh Vực<br/>Bộ GD&amp;ĐT</span>
                    <span class="mk-laurel">🎮 260 Trò Chơi<br/>Tương Tác</span>
                    <span class="mk-laurel">🎙️ 6 Giọng AI<br/>${escapeHtml(teacherName)}</span>
                  </div>
                  <h1 class="mk-hero-brand">${escapeHtml(brandTitle)}</h1>
                  <p class="mk-hero-sub">${escapeHtml(heroSubtitle)}</p>
                  <div class="mk-stars" aria-label="Đánh giá 5 sao">★★★★★</div>
                  <div class="mk-hero-ctas">
                    <button type="button" class="mk-btn-coral" id="hero-start-trial-btn">
                      ${trialEnabled ? `🎁 Học thử ${trialDays} ngày miễn phí` : '🚀 Đăng ký học ngay'}
                    </button>
                    <button type="button" class="mk-btn-glass" id="hero-login-btn">🔑 Đăng nhập</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Hero Slide 2: Pixar 3D Storybook Park Scene -->
            <div class="sl-slide mk-hero-slide mk-hero-s2">
              ${heroImg2 ? `<img src="${escapeHtml(heroImg2)}" alt="Thế giới trò chơi mầm non sinh động" class="mk-hero-bg" onerror="this.remove()" />` : ''}
              <div class="mk-hero-scrim mk-scrim-blue"></div>
              <div class="mk-hero-content">
                <div class="mk-hero-copy">
                  <div class="mk-laurels">
                    <span class="mk-laurel">🧸 Phòng Chơi<br/>Diệu Kỳ</span>
                    <span class="mk-laurel">🇬🇧 Tiếng Anh<br/>Chuẩn UK</span>
                    <span class="mk-laurel">🏅 Phiếu Bé Ngoan<br/>Tự Động</span>
                  </div>
                  <h2 class="mk-hero-brand">Học Mà Chơi</h2>
                  <p class="mk-hero-sub">Cười khúc khích mỗi ngày cùng 6 giọng đọc AI siêu dễ thương!</p>
                  <div class="mk-stars">★★★★★</div>
                  <div class="mk-hero-ctas">
                    <button type="button" class="mk-btn-coral" data-hero-action="voice">🎙️ Nghe thử 6 Giọng AI</button>
                    <button type="button" class="mk-btn-glass" data-hero-action="register">🎁 Dùng thử ngay</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Hero Slide 3: Authentic Cô Trang & Classroom Photo Showcase (or Admin hero_slide_3) -->
            <div class="sl-slide mk-hero-slide mk-hero-s3">
              ${heroImg3 ? `<img src="${escapeHtml(heroImg3)}" alt="Cô Trang và lớp học mầm non" class="mk-hero-bg" onerror="this.remove()" />` : ''}
              <div class="mk-hero-scrim mk-scrim-rose"></div>
              <div class="mk-hero-content mk-hero-content-split">
                <div class="mk-hero-copy">
                  <div class="mk-laurels">
                    <span class="mk-laurel">🌸 Đồng Hành<br/>Cùng ${escapeHtml(teacherName)}</span>
                    <span class="mk-laurel">⏰ Nhắc Học<br/>19h–20h–21h</span>
                    <span class="mk-laurel">🔒 An Toàn<br/>Không Quảng Cáo</span>
                  </div>
                  <h2 class="mk-hero-brand">Lớp Học ${escapeHtml(teacherName)}</h2>
                  <p class="mk-hero-sub">Gần gũi như cô mầm non — Chơi bằng Camera nghiêng đầu hoặc chạm iPad!</p>
                  <div class="mk-hero-ctas">
                    <button type="button" class="mk-btn-coral" data-hero-action="register">🎁 Học thử ${trialDays} ngày</button>
                    <button type="button" class="mk-btn-glass" id="hero-open-contact-btn">💬 Nhắn ${escapeHtml(teacherName)}</button>
                  </div>
                </div>
                ${
                  !heroImg3
                    ? `<div class="mk-teacher-collage" aria-hidden="true">
                        <div class="mk-collage-main"><img src="${escapeHtml(portraitSrc)}" alt="${escapeHtml(teacherName)}" /></div>
                        <div class="mk-collage-sub"><img src="${escapeHtml(classroomSrc)}" alt="Lớp học" /></div>
                      </div>`
                    : ''
                }
              </div>
            </div>
          </div>
        </div>
        <button type="button" class="sl-arrow sl-prev mk-hero-arrow" data-sl-prev aria-label="Slide trước">‹</button>
        <button type="button" class="sl-arrow sl-next mk-hero-arrow" data-sl-next aria-label="Slide tiếp">›</button>
        <div class="mk-hero-dots" role="tablist" aria-label="Chọn ảnh bìa">
          <button type="button" class="sl-dot is-active" data-sl-dot="0" aria-label="Ảnh bìa 1"></button>
          <button type="button" class="sl-dot" data-sl-dot="1" aria-label="Ảnh bìa 2"></button>
          <button type="button" class="sl-dot" data-sl-dot="2" aria-label="Ảnh bìa 3"></button>
        </div>
      </section>

      <!-- LAYER 4: Crisp White 5-Column Trust & Impact Stats Strip (Monkey-Style) -->
      <section class="mk-stats-bar" aria-label="Điểm nổi bật Vuihoccungcon">
        <div class="mk-stats-inner">
          <div class="mk-stat-item">
            <span class="mk-stat-ico">🏆</span>
            <strong class="mk-stat-num">${ALL_GAMES.length}+</strong>
            <span class="mk-stat-txt">Trò chơi mầm non<br/>từ 2 đến 5 tuổi</span>
          </div>
          <div class="mk-stat-item">
            <span class="mk-stat-ico">🎙️</span>
            <strong class="mk-stat-num">6 Giọng AI</strong>
            <span class="mk-stat-txt">${escapeHtml(teacherName)} &amp; bạn<br/>13 mức tốc độ chậm</span>
          </div>
          <div class="mk-stat-item">
            <span class="mk-stat-ico">🌟</span>
            <strong class="mk-stat-num">5 Lĩnh Vực</strong>
            <span class="mk-stat-txt">Chuẩn giáo dục sớm<br/>của Bộ GD&amp;ĐT</span>
          </div>
          <div class="mk-stat-item">
            <span class="mk-stat-ico">⭐</span>
            <strong class="mk-stat-num">100%</strong>
            <span class="mk-stat-txt">An toàn tuyệt đối<br/>không quảng cáo</span>
          </div>
          <div class="mk-stat-item">
            <span class="mk-stat-ico">📱</span>
            <strong class="mk-stat-num">Đa Thiết Bị</strong>
            <span class="mk-stat-txt">iPhone, iPad, Android<br/>MacBook &amp; Windows</span>
          </div>
        </div>
      </section>

      <!-- LAYER 5A: Duolingo & Babilala-Inspired Playful Visual Learning Worlds -->
      <section class="mk-section mk-worlds-section" id="landing-worlds-section">
        <div class="mk-container">
          <div class="mk-sec-head">
            <span class="mk-sec-pill">🧸 HỌC MÀ CHƠI • CHƠI MÀ HỌC</span>
            <h2>Bé Khám Phá Gì Trong ${escapeHtml(brandTitle)}?</h2>
          </div>
          <div class="mk-worlds-grid">
            ${worldCards
              .map(
                (w) => `
                <button type="button" class="mk-world-card ${w.cls}" data-cover-sticker="${escapeHtml(w.title)}">
                  <div class="mk-world-visual">
                    <span class="mk-world-emoji" aria-hidden="true">${w.emoji}</span>
                    <span class="mk-world-mascot" aria-hidden="true">${renderAnimatedMascot(w.mascot, 68, { animate: !reduceMotion })}</span>
                  </div>
                  <span class="mk-world-tag">${escapeHtml(w.tag)}</span>
                  <strong class="mk-world-title">${escapeHtml(w.title)}</strong>
                </button>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- LAYER 5B: Babilala-Style Split Quick Registration & Login Section -->
      <section class="mk-section mk-auth-section" id="landing-auth-section">
        <div class="mk-container mk-auth-split">
          <div class="mk-auth-showcase">
            <span class="mk-sec-pill">🌸 ĐỒNG HÀNH CÙNG ${escapeHtml(teacherName.toUpperCase())}</span>
            <h2>${trialEnabled ? `Đăng Ký Dùng Thử Miễn Phí ${trialDays} Ngày Cho Bé!` : `Vào Lớp Học Vui Nhộn Cùng ${escapeHtml(teacherName)}!`}</h2>
            <div class="mk-showcase-photos">
              <div class="mk-sp-main"><img src="${escapeHtml(portraitSrc)}" alt="${escapeHtml(teacherName)}" loading="lazy" /></div>
              <div class="mk-sp-side">
                <img src="${escapeHtml(classroomSrc)}" alt="Lớp học mầm non" loading="lazy" />
                <div class="mk-sp-perks">
                  <span>✅ Học 15 phút/ngày không mỏi mắt</span>
                  <span>✅ Lịch nhắc học 7h–8h–9h tối năn nỉ bé</span>
                  <span>✅ Tặng Phiếu Bé Ngoan &amp; Sticker mỗi bài</span>
                </div>
              </div>
            </div>
            <div class="mk-showcase-actions">
              <button type="button" class="btn btn-sky btn-sm" id="hero-open-voice-preview-btn">🎙️ Nghe thử 6 Giọng AI</button>
              <button type="button" class="btn btn-sun btn-sm" id="hero-open-pricing-btn">💳 Chỉ từ ${escapeHtml(lowestPrice)}</button>
            </div>
          </div>

          <div class="auth-card mk-auth-card" id="auth-card-panel">
            ${renderLandingAuthCardInner()}
          </div>
        </div>
      </section>

      <!-- LAYER 5C: Live Admin-Synced Pricing Section -->
      <section class="mk-section mk-pricing-section" id="landing-pricing-section">
        <div class="mk-container">
          <div id="landing-inline-pricing-wrap">${renderPricingSectionHtml(siteConfig.data, { compact: false })}</div>
        </div>
      </section>

      <!-- Compact Flagship Footer -->
      <footer class="mk-footer">
        <div class="mk-container mk-footer-inner">
          <div>
            <strong>🌸 ${escapeHtml(brandTitle)}</strong> — ${escapeHtml(siteConfig.display?.footer_text || '260 trò chơi mầm non chuẩn Bộ GD&ĐT cho bé 2–5 tuổi')}
          </div>
          <div class="mk-footer-links">
            <button type="button" class="mk-foot-btn" id="mk-foot-update">🔄 Cập nhật (${escapeHtml(appUpdater.latestVersion)})</button>
            <button type="button" class="app-dl-pill app-dl-pill-foot" id="mk-foot-install">${renderDownloadAppIconSvg(15)}<span>Tải App</span></button>
            <button type="button" class="mk-foot-btn" id="mk-foot-contact">💬 Liên hệ ${escapeHtml(teacherName)}</button>
          </div>
        </div>
      </footer>
    </div>
  `;

  bindBgmToggleButtons(root);

  // Mount both leak-free auto-sliding carousels (Top Promo + Main Editorial Hero)
  mountSlider(root.querySelector('#promo-slider'), { interval: 4500 });
  mountSlider(root.querySelector('#hero-slider'), { interval: 5500 });

  const openAuth = (tab) => {
    sound.playTap();
    openLandingAuthModal(tab);
  };

  root.querySelector('#replay-intro-logo-btn')?.addEventListener('click', () => {
    sound.playTap();
    playIntroSplash({ force: true, brandTitle });
  });

  root.querySelectorAll('[data-promo-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.promoAction;
      if (act === 'voice') {
        sound.unlockFromGesture();
        sound.playTap();
        openVoiceSettingsModal();
      } else if (act === 'install') {
        sound.playTap();
        openInstallAppModal();
      } else {
        state.selectedRegPlan = '';
        openAuth('register');
      }
    });
  });

  root.querySelectorAll('[data-hero-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.heroAction;
      if (act === 'voice') {
        sound.unlockFromGesture();
        sound.playTap();
        openVoiceSettingsModal();
      } else {
        state.selectedRegPlan = '';
        openAuth('register');
      }
    });
  });

  root.querySelectorAll('[data-cover-sticker]').forEach((stBtn) => {
    stBtn.addEventListener('click', () => {
      state.selectedRegPlan = '';
      openAuth('register');
    });
  });

  root.querySelector('#hero-start-trial-btn')?.addEventListener('click', () => {
    state.selectedRegPlan = '';
    openAuth('register');
  });
  root.querySelector('#hero-login-btn')?.addEventListener('click', () => openAuth('login'));
  root.querySelector('#landing-top-login-btn')?.addEventListener('click', () => openAuth('login'));

  root.querySelector('#landing-top-price-btn')?.addEventListener('click', () => {
    sound.playTap();
    const sec = document.getElementById('landing-pricing-section');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else openLandingPricingModal();
  });
  root.querySelector('#hero-open-pricing-btn')?.addEventListener('click', () => {
    sound.playTap();
    openLandingPricingModal();
  });

  const handleVoice = () => {
    sound.unlockFromGesture();
    sound.playTap();
    openVoiceSettingsModal();
  };
  root.querySelector('#mk-nav-voice-btn')?.addEventListener('click', handleVoice);
  root.querySelector('#hero-open-voice-preview-btn')?.addEventListener('click', handleVoice);

  const handleContact = () => {
    sound.playTap();
    openLandingContactModal();
  };
  root.querySelector('#hero-open-contact-btn')?.addEventListener('click', handleContact);
  root.querySelector('#mk-foot-contact')?.addEventListener('click', handleContact);

  const handleUpdate = () => {
    sound.playTap();
    openUpdateCenterModal({ showToast, isLoggedIn: false });
  };
  root.querySelector('#hero-open-update-btn')?.addEventListener('click', handleUpdate);
  root.querySelector('#mk-foot-update')?.addEventListener('click', handleUpdate);

  const handleInstall = () => {
    sound.playTap();
    openInstallAppModal();
  };
  root.querySelector('#landing-install-app-btn')?.addEventListener('click', handleInstall);
  root.querySelector('#landing-mobile-install-btn')?.addEventListener('click', handleInstall);
  root.querySelector('#mk-foot-install')?.addEventListener('click', handleInstall);
  root.querySelector('#landing-mobile-app-bar-close')?.addEventListener('click', () => {
    try { sessionStorage.setItem('vhcc_hide_mapp_bar', '1'); } catch {}
    root.querySelector('#mk-mobile-app-bar')?.remove();
  });

  // Embedded Babilala-style Auth card events
  const embeddedAuthPanel = root.querySelector('#auth-card-panel');
  if (embeddedAuthPanel) {
    bindLandingAuthEvents(embeddedAuthPanel);
  }

  // Inline Pricing plan buttons -> open register modal pre-selected to that plan
  root.querySelector('#landing-inline-pricing-wrap')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-select-plan]');
    if (!btn) return;
    sound.playTap();
    state.selectedRegPlan = btn.dataset.selectPlan;
    openAuth('register');
  });
}

/* ==================== View 2: Child Profile Picker ==================== */

function renderProfilesView(root) {
  root.innerHTML = `
    ${renderTopbar()}
    <main class="container">
      <div class="profile-stage anim-pop">
        <h1 style="font-size:2.1rem;margin-top:6px;">👋 Bé nào học hôm nay?</h1>

        <div class="profile-grid">
          ${state.children
            .map(
              (c) => `
            <button type="button" class="profile-card" data-pick-child="${c.id}">
              <div class="profile-avatar-lg" style="overflow:hidden;">${renderChildAvatarHtml(c, 68)}</div>
              <h3 style="font-size:1.5rem;">${escapeHtml(c.name)}</h3>
              <span class="pill pill-sky" style="font-size:1rem;">${c.age} tuổi</span>
              <span class="btn btn-success profile-go-btn" aria-hidden="true">▶</span>
            </button>`
            )
            .join('')}

          <button type="button" class="profile-card profile-card-add" id="profiles-add-btn">
            <div style="font-size:3rem;">➕</div>
            <h3>Thêm bé</h3>
          </button>
        </div>
      </div>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelectorAll('[data-pick-child]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      selectChild(Number(btn.dataset.pickChild), 'hub');
    });
  });

  root.querySelector('#profiles-add-btn').addEventListener('click', () => {
    sound.playTap();
    openChildFormModal(null, getDashboardCallbacks());
  });
}

/* ==================== View 3: Kid Hub (5 MOET Domains × 16 Worlds • 200 Games) ==================== */

/* ==================== Giao diện đơn giản: hình to, ít chữ (trẻ nhỏ & ông bà đều dùng được) ==================== */

const SIMPLE_WORLD_NAMES = {
  superheroes: 'Siêu Nhân',
  pok_playroom: 'Phòng Chơi Diệu Kỳ',
  touch_arcade: 'Vẽ & Lái Xe',
  touch_puzzle_memory: 'Ghép Hình',
  mouse_typing: 'Chuột & Phím',
  story_habits: 'Truyện Hay',
  numbers: 'Đếm Số',
  split_merge: 'Cộng Trừ',
  english_babilala: 'Tiếng Anh',
  colors_world: 'Màu & Nhạc',
  animals_nature: 'Con Vật',
  vietnamese_abc: 'Chữ Cái',
  thinking: 'Tư Duy',
  measurement: 'To – Nhỏ',
  time_daily: 'Giờ & Mùa',
  patterns: 'Quy Luật',
  eq_memory: 'Cảm Xúc',
};

function simpleWorldName(t) {
  return SIMPLE_WORLD_NAMES[t?.id] || t?.shortTitle || t?.title || '';
}

function topicMinAge(t) {
  const m = String(t?.ageTag || '').match(/(\d)/);
  return m ? Number(m[1]) : 2;
}

function starRow(done, total) {
  const n = total > 0 ? Math.min(3, Math.ceil((done / total) * 3)) : 0;
  return `${'★'.repeat(n)}${'☆'.repeat(3 - n)}`;
}

const SIMPLE_GROUPS = [
  { id: 'all', icon: '🌈', label: 'Tất cả', color: '#38BDF8', ids: null },
  { id: 'math', icon: '🔢', label: 'Số & Toán', color: '#F59E0B', ids: ['numbers', 'split_merge', 'measurement', 'time_daily'] },
  { id: 'lang', icon: '🔤', label: 'Chữ & Anh', color: '#EC4899', ids: ['vietnamese_abc', 'english_babilala', 'story_habits'] },
  { id: 'play', icon: '🎨', label: 'Vẽ & Xe', color: '#10B981', ids: ['touch_arcade', 'superheroes', 'colors_world', 'animals_nature'] },
  { id: 'think', icon: '🧩', label: 'Tư Duy', color: '#8B5CF6', ids: ['touch_puzzle_memory', 'thinking', 'patterns', 'eq_memory', 'mouse_typing'] },
];

function renderSimpleHub(root) {
  const child = getActiveChild();
  screenTime.setUserOverride(state.user?.screen_time_override_min);
  screenTime.setChild(child?.id);
  sound.warmCoreClips();
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const certs = state.dashboard?.certificates || [];
  const np = getNowPlaying(child?.id);
  const npInfo = np ? getPlaylistInfo(np.gameId) : null;
  const age = Number(child?.age) || 4;
  const activeGrp = SIMPLE_GROUPS.find((g) => g.id === state.simpleGroup) || SIMPLE_GROUPS[0];
  // Thế giới hợp tuổi bé lên trước, lọc gọn theo 5 nhóm biểu tượng lớn
  const worlds = TOPICS.map((t, i) => ({ t, i }))
    .filter(({ t }) => !activeGrp.ids || activeGrp.ids.includes(t.id))
    .sort((a, b) => Number(topicMinAge(a.t) > age) - Number(topicMinAge(b.t) > age) || a.i - b.i);

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container simple-home anim-pop">
      <section class="sh-hello">
        <div class="sh-avatar">${renderChildAvatarHtml(child, 76)}</div>
        <div class="sh-hello-text">
          <h1>Chào ${escapeHtml(child.name)}! 👋</h1>
          <div class="sh-stats">
            <span class="sh-stat" title="Sao">⭐ ${child.stars || 0}</span>
            <button type="button" class="sh-stat" id="sh-open-rewards" title="Phiếu bé ngoan">🏅 ${certs.length}</button>
            <button type="button" class="sh-stat sh-stat-voice" id="sh-open-voice" title="Đổi 6 giọng đọc Cô Trang">🎙️ Giọng cô</button>
          </div>
        </div>
        <div class="sh-mascot-buddy anim-float" aria-hidden="true">${renderAnimatedMascot(age <= 2 ? 'melon' : age === 3 ? 'shark' : age === 4 ? 'twins' : 'panda', 64)}</div>
      </section>

      ${
        npInfo
          ? `<button type="button" class="sh-continue" data-play-game="${npInfo.game.id}" style="--w-color:${npInfo.topic.color || '#22C55E'};">
              <span class="sh-continue-art" style="background:${npInfo.game.bg || npInfo.topic.softBg || '#F0F9FF'};">${renderIconSvg(npInfo.game.art, 86)}</span>
              <span class="sh-continue-body">
                <span class="sh-continue-kicker">Chơi tiếp</span>
                <span class="sh-continue-title">${escapeHtml(npInfo.game.title)}</span>
              </span>
              <span class="sh-play-circle" aria-hidden="true">▶</span>
            </button>`
          : ''
      }

      <div class="sh-groups" role="tablist" aria-label="Nhóm trò chơi">
        ${SIMPLE_GROUPS.map(
          (g) => `
          <button type="button" class="sh-group-btn ${activeGrp.id === g.id ? 'active' : ''}" data-sgroup="${g.id}" style="--g-color:${g.color};">
            <span class="sh-group-ico">${g.icon}</span>
            <span>${escapeHtml(g.label)}</span>
          </button>`
        ).join('')}
      </div>

      <section class="sh-worlds" aria-label="Chọn trò chơi">
        ${worlds
          .map(({ t }) => {
            const done = t.games.filter((g) => (progressMap.get(g.id)?.best_flowers || 0) >= 1).length;
            const img = siteMedia.getWorldCardImage(t.id);
            const name = simpleWorldName(t);
            return `
            <button type="button" class="sh-world" data-open-topic="${t.id}" data-say="${escapeHtml(name)}" style="--w-color:${t.color};--w-bg:${t.softBg || '#F8FAFC'};" aria-label="${escapeHtml(name)}">
              <span class="sh-world-art">${img ? `<img src="${escapeHtml(img)}" alt="" />` : renderIconSvg(t.icon, 96)}</span>
              <span class="sh-world-name">${escapeHtml(name)}</span>
              <span class="sh-world-stars" aria-label="Đã chơi ${done}/${t.games.length} trò">${starRow(done, t.games.length)}</span>
            </button>`;
          })
          .join('')}
      </section>

    </main>
  `;

  bindTopbarEvents(root);

  root.querySelectorAll('[data-sgroup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      state.simpleGroup = btn.dataset.sgroup;
      renderSimpleHub(root);
    });
  });

  root.querySelector('#sh-open-voice')?.addEventListener('click', () => {
    sound.unlockFromGesture();
    sound.playTap();
    openVoiceSettingsModal();
  });

  root.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('pointerenter', () => {
      if (btn.dataset.say) sound.prefetch(btn.dataset.say, { gentle: true });
    });
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      // Bé chưa biết đọc: cô đọc ngay tên thế giới (đã tải trước -> 0ms!)
      if (btn.dataset.say) sound.speakScript(btn.dataset.say, { gentle: true });
      navigate('topic', { topicId: btn.dataset.openTopic });
    });
  });
  root.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      startGame(btn.dataset.playGame);
    });
  });
  root.querySelector('#sh-open-rewards')?.addEventListener('click', () => {
    sound.playTap();
    navigate('rewards');
  });
  root.querySelector('#sh-open-advanced')?.addEventListener('click', () => {
    sound.playTap();
    state.hubAdvanced = true;
    renderApp();
  });
}

function renderSimpleTopic(root) {
  const topic = getTopicById(state.selectedTopicId);
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const games = [...topic.games].sort((a, b) => a.stage - b.stage);
  const name = simpleWorldName(topic);

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container simple-topic anim-pop">
      <div class="st-head" style="--w-color:${topic.color};--w-bg:${topic.softBg || '#F8FAFC'};">
        <button type="button" class="st-back" id="topic-back-hub" aria-label="Về trang chủ">⬅</button>
        <span class="st-head-art">${renderIconSvg(topic.icon, 64)}</span>
        <h1>${escapeHtml(name)}</h1>
        <button type="button" class="icon-btn-big" id="st-say-name" aria-label="Nghe tên">🔊</button>
      </div>

      <section class="st-games" aria-label="Trò chơi">
        ${games
          .map((g) => {
            const fl = progressMap.get(g.id)?.best_flowers || 0;
            const isTouch = g.input === 'touch';
            return `
            <button type="button" class="st-game" data-play-game="${g.id}" data-say="${escapeHtml(g.title)}" style="--g-bg:${g.bg || topic.softBg || '#F8FAFC'};--w-color:${topic.color};">
              ${isTouch ? '<span class="st-badge" title="Chạm màn hình">👆</span>' : ''}
              <span class="st-game-art">${renderIconSvg(g.art, 92)}</span>
              <span class="st-game-name">${escapeHtml(g.title)}</span>
              <span class="st-game-flowers" aria-label="${fl}/3 hoa">${'🌸'.repeat(fl)}${'<span class="st-flower-empty">🌸</span>'.repeat(3 - fl)}</span>
            </button>`;
          })
          .join('')}
      </section>
    </main>
  `;

  bindTopbarEvents(root);
  root.querySelector('#topic-back-hub')?.addEventListener('click', () => {
    sound.playTap();
    navigate('hub');
  });
  root.querySelector('#st-say-name')?.addEventListener('click', () => {
    sound.unlockFromGesture();
    sound.speakScript(name, { force: true });
  });
  root.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      startGame(btn.dataset.playGame);
    });
  });
}

function renderHubView(root) {
  if (!state.hubAdvanced) {
    renderSimpleHub(root);
    return;
  }
  const child = getActiveChild();
  screenTime.setUserOverride(state.user?.screen_time_override_min);
  screenTime.setChild(child?.id);
  sound.warmCoreClips();
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const certs = state.dashboard?.certificates || [];
  const totalDone = ALL_GAMES.filter((g) => (progressMap.get(g.id)?.best_flowers || 0) >= 1).length;
  const touchCount = ALL_GAMES.filter((g) => g.input === 'touch').length;
  const detectedDev = detectDeviceProfile();
  const todayPicks = pickRecommendedTodayGames(child.age, progressMap, state.selectedDevice === 'all' ? detectedDev : state.selectedDevice, 4);

  const isFiltered =
    state.selectedStage !== 'all' ||
    state.selectedDomain !== 'all' ||
    state.selectedDevice !== 'all' ||
    state.selectedGoal !== 'all' ||
    state.selectedDifficulty !== 'all';

  const filteredGames = filterGames({
    domain: state.selectedDomain,
    stage: state.selectedStage,
    device: state.selectedDevice,
    goal: state.selectedGoal,
    difficulty: state.selectedDifficulty,
  });

  const visibleTopics =
    state.selectedDomain === 'all' ? TOPICS : TOPICS.filter((t) => t.domain === state.selectedDomain);

  const recommendedStage = child.age <= 2 ? 1 : child.age === 3 ? 2 : child.age === 4 ? 3 : 4;
  const pinnedEv = state.eventsData?.pinned_event;
  const showPinnedEv = pinnedEv && pinnedEv.id !== state.dismissedPinnedEventId;
  const childRank = child.rank || { icon: '🌱', label: 'Mầm Non', points: child.bonus_points || 0, progress_pct: 0 };
  const tName = siteConfig.brand?.teacher_name || TEACHER_NAME;
  const stSnap = screenTime.getSnapshot();
  const stLim = screenTime.getLimits();

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <div style="margin:10px 0 4px;">
        <button type="button" class="btn btn-primary" id="hub-back-simple">⬅ Về giao diện đơn giản</button>
      </div>
      ${
        showPinnedEv
          ? `<div class="pinned-event-banner">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <span class="pill pill-sun" style="flex-shrink:0;">📌 Sự kiện mới</span>
                <strong style="font-size:0.9rem;color:var(--ink-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(pinnedEv.title)} (${formatDateVN(pinnedEv.event_date)})</strong>
              </div>
              <div style="display:flex;gap:6px;flex-shrink:0;">
                <button type="button" class="btn btn-primary btn-sm" id="hub-open-pinned-ev">📖 Xem</button>
                <button type="button" class="btn btn-ghost btn-sm" id="hub-dismiss-pinned-ev" aria-label="Ẩn thông báo">×</button>
              </div>
            </div>`
          : ''
      }

      <section class="kid-banner">
        <div class="kid-mascot-wrap anim-float" style="overflow:hidden;border:3px solid #FFF;box-shadow:0 6px 18px rgba(0,0,0,0.14);">
          <img src="${escapeHtml(siteMedia.getTeacherAvatar())}" alt="${escapeHtml(tName)}" style="width:100%;height:100%;object-fit:cover;object-position:center top;" />
        </div>
        <div>
          <h1>${escapeHtml(tName)} chào ${escapeHtml(child.name)} (${child.age} tuổi)! Khám phá ${ALL_GAMES.length} trò chơi chuẩn Bộ GD&amp;ĐT! 🌸</h1>
          <p style="opacity:0.95;font-weight:700;">
            ${escapeHtml(child.class_name)} • ${touchCount} trò cảm ứng iPad/iPhone &amp; Chuột/Phím PC/Mac + ${ALL_GAMES.length - touchCount} trò ${Number(child.age) >= 4 ? 'chọn 4 đáp án' : 'Camera nghiêng đầu'} • Học an toàn ${stLim.sessionMin} phút/lần!
          </p>
          <div class="kid-stats-row">
            <button type="button" class="points-rank-pill" id="hub-open-points-btn" title="Xem bảng điểm thưởng & điểm danh hàng ngày">
              ${childRank.icon} ${escapeHtml(childRank.label)} · ${child.bonus_points || 0}đ
            </button>
            <span class="kid-stat-badge">⭐ ${child.stars} Sao</span>
            <span class="kid-stat-badge">🎯 ${totalDone}/${ALL_GAMES.length} Trò</span>
            <span class="kid-stat-badge">🏅 ${certs.length} Phiếu</span>
            <button type="button" class="kid-stat-badge" id="hub-open-safety-btn" style="cursor:pointer;border:1.5px solid rgba(255,255,255,0.45);">⏱️ ${stSnap.dailyMin}/${stLim.dailyMin}p hôm nay</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;z-index:1;align-items:flex-end;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span title="Bạn đồng hành hoạt hình của bé" style="display:inline-flex;background:rgba(255,255,255,0.88);border-radius:50%;padding:4px;box-shadow:0 4px 12px rgba(0,0,0,0.12);">${renderAnimatedMascot(recommendedStage <= 1 ? 'melon' : recommendedStage === 2 ? 'shark' : recommendedStage === 3 ? 'twins' : 'panda', 48)}</span>
            <button type="button" class="btn btn-sun btn-sm" id="hub-open-rewards">🏅 Phiếu Bé Ngoan</button>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="hub-match-age-btn" style="background:rgba(255,255,255,0.92);">✨ Đúng tuổi bé (${child.age}t)</button>
        </div>
      </section>

      ${renderHubNowPlayingHtml(child)}

      <!-- 5 MOET Curriculum Domain Tabs (Chuẩn Bộ GD&ĐT) -->
      <section class="moet-domain-section">
        <div class="moet-domain-tabs" role="tablist" aria-label="5 Lĩnh Vực Chuẩn Bộ Giáo Dục & Đào Tạo">
          <button type="button" class="moet-tab ${state.selectedDomain === 'all' ? 'active' : ''}" data-pick-domain="all">
            <span>🌈</span>
            <div><strong>Tất cả 5 Lĩnh Vực</strong><small>${ALL_GAMES.length} trò chơi • ${TOPICS.length} thế giới</small></div>
          </button>
          ${MOET_DOMAINS.map((dom) => {
            const cnt = ALL_GAMES.filter((g) => g.domain === dom.id).length;
            const active = state.selectedDomain === dom.id;
            return `
              <button type="button" class="moet-tab ${active ? 'active' : ''}" data-pick-domain="${dom.id}" style="--dom-color:${dom.color};--dom-bg:${dom.bg};">
                <span>${dom.icon}</span>
                <div><strong>${escapeHtml(dom.short)}</strong><small>${cnt} trò • ${escapeHtml(dom.moetCode)}</small></div>
              </button>`;
          }).join('')}
        </div>
      </section>

      <!-- Today's 4 Recommended Daily Picks -->
      ${
        !isFiltered
          ? `<section class="today-picks-section">
              <div class="section-head" style="margin-bottom:10px;">
                <div>
                  <h2 style="font-size:1.25rem;">⭐ Gợi Ý Hôm Nay Cho ${escapeHtml(child.name)} (${child.age} tuổi)</h2>
                  <p style="color:var(--ink-500);font-size:0.86rem;">4 hoạt động xoay vòng mỗi ngày cân bằng các lĩnh vực — chia ngắn 15–20 phút/lần cho bé học thật vui!</p>
                </div>
              </div>
              <div class="today-picks-grid">
                ${todayPicks
                  .map((g) => {
                    const dom = getMoetDomainById(g.domain);
                    return `
                    <button type="button" class="today-pick-card" data-play-game="${g.id}">
                      <div class="today-pick-icon" style="background:${g.bg};">${renderIconSvg(g.art, 46)}</div>
                      <div style="flex:1;min-width:0;text-align:left;">
                        <span style="font-size:0.7rem;font-weight:900;color:${dom.color};">${dom.icon} ${escapeHtml(dom.short)}${g.appRef ? ` • ${escapeHtml(g.appRef)}` : ''}</span>
                        <strong style="display:block;font-size:0.94rem;color:var(--ink-900);margin-top:2px;">${escapeHtml(g.title)}</strong>
                        <small style="color:var(--ink-500);font-weight:700;">${g.input === 'touch' ? '📱💻 Cảm ứng / Chuột' : '📷 Camera 2 đáp án'} • ${escapeHtml(g.ageLabel)}</small>
                      </div>
                      <span class="btn btn-success btn-sm" style="flex-shrink:0;">▶ Chơi</span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </section>`
          : ''
      }

      <!-- 4-Stage Comprehensive 2–5yo Learning Roadmap + Smart Device/Goal Filter -->
      <section class="roadmap-section">
        <div class="section-head" style="margin-bottom:10px;">
          <div>
            <h2>🗺️ Lộ Trình 4 Chặng (2–5 Tuổi) &amp; Bộ Lọc Thông Minh</h2>
            <p style="color:var(--ink-500);">Lọc nhanh theo thiết bị (iPad/iPhone, Windows/Mac), mục tiêu học hoặc mức độ từ Dễ đến Khó!</p>
          </div>
        </div>

        <div class="roadmap-cards">
          ${STAGES.map((st) => {
            const stGames = ALL_GAMES.filter((g) => g.stage === st.id);
            const stDone = stGames.filter((g) => (progressMap.get(g.id)?.best_flowers || 0) >= 1).length;
            const active = Number(state.selectedStage) === st.id;
            return `
              <button type="button" class="roadmap-stage-card ${active ? 'active' : ''}" data-pick-stage="${st.id}" style="--st-color:${st.color};--st-bg:${st.bg};">
                <div class="roadmap-stage-top">
                  <span class="pill" style="background:${st.bg};color:${st.color};border:1.5px solid ${st.color}55;font-size:0.76rem;padding:4px 10px;">${escapeHtml(st.badge)}</span>
                  <span style="font-weight:900;font-size:0.82rem;color:${st.color};">${escapeHtml(st.ageLabel)}</span>
                </div>
                <h3>${escapeHtml(st.title)}</h3>
                <p>${escapeHtml(st.desc)}</p>
                <div class="roadmap-stage-foot">
                  <span>🎮 ${stGames.length} trò chơi</span>
                  <span>✅ ${stDone}/${stGames.length}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="smart-filter-bar">
          <div class="filter-strip">
            <button type="button" class="stage-filter-pill ${!isFiltered ? 'active' : ''}" data-reset-filters="1">🌈 Tất cả (${ALL_GAMES.length})</button>
            <button type="button" class="stage-filter-pill ${state.selectedStage === 'touch' ? 'active' : ''}" data-pick-stage="touch">📱💻 Cảm Ứng iPad &amp; PC (${touchCount})</button>
            <button type="button" class="stage-filter-pill ${state.selectedDevice === 'tablet' ? 'active' : ''}" data-pick-device="tablet">📱 iPad / iPhone</button>
            <button type="button" class="stage-filter-pill ${state.selectedDevice === 'pc' ? 'active' : ''}" data-pick-device="pc">💻 PC / MacBook</button>
            <button type="button" class="stage-filter-pill ${state.selectedDifficulty === 'easy' ? 'active' : ''}" data-pick-diff="easy">🍼 Dễ</button>
            <button type="button" class="stage-filter-pill ${state.selectedDifficulty === 'medium' ? 'active' : ''}" data-pick-diff="medium">🌟 Trung Bình</button>
            <button type="button" class="stage-filter-pill ${state.selectedDifficulty === 'hard' ? 'active' : ''}" data-pick-diff="hard">👑 Nâng Cao</button>
          </div>
          <div class="filter-strip" style="margin-top:8px;">
            ${GOAL_FILTERS.filter((gf) => gf.id !== 'all')
              .map(
                (gf) =>
                  `<button type="button" class="stage-filter-pill ${state.selectedGoal === gf.id ? 'active' : ''}" data-pick-goal="${gf.id}">${escapeHtml(gf.label)}</button>`
              )
              .join('')}
          </div>
        </div>
      </section>

      ${
        isFiltered
          ? `<section style="margin-top:20px;">
              <div class="section-head">
                <div>
                  <h2>
                    ${state.selectedDomain !== 'all' ? `${getMoetDomainById(state.selectedDomain).icon} ${escapeHtml(getMoetDomainById(state.selectedDomain).label)}` : state.selectedStage === 'touch' ? '📱💻 Trò Chơi Cảm Ứng iPad & PC' : state.selectedStage !== 'all' ? escapeHtml(getStageById(state.selectedStage)?.title || '') : 'Bộ Lọc Trò Chơi'}
                    ${state.selectedDifficulty !== 'all' ? ` • ${escapeHtml(DIFFICULTY_META[state.selectedDifficulty]?.label || '')}` : ''}
                    (${filteredGames.length} trò)
                  </h2>
                  <p style="color:var(--ink-500);">Chạm vào bất kỳ trò chơi nào để bắt đầu học ngay cùng Cô Trang!</p>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-reset-filters="1">← Xem đủ ${TOPICS.length} Thế Giới</button>
              </div>
              <div class="games-grid">
                ${
                  filteredGames.length
                    ? filteredGames.map((g, idx) => renderGameCardHtml(g, idx, progressMap)).join('')
                    : `<div class="panel-card" style="grid-column:1/-1;text-align:center;color:var(--ink-500);font-weight:800;">Chưa có trò chơi khớp đúng tổ hợp lọc này. Bấm "Tất cả" để xem đủ ${ALL_GAMES.length} trò nhé!</div>`
                }
              </div>
            </section>`
          : `<section style="margin-top:24px;">
              <div class="section-head">
                <div>
                  <h2>🌍 ${visibleTopics.length} Thế Giới Học Tập Chuẩn Bộ GD&amp;ĐT (${ALL_GAMES.length} Trò Chơi)</h2>
                  <p style="color:var(--ink-500);">Gồm <strong>Phòng Chơi Diệu Kỳ</strong>, <strong>Ghép Hình &amp; Lật Thẻ</strong>, <strong>Tập Rê Chuột &amp; Gõ Phím (PC/Mac)</strong>, <strong>Kể Chuyện EQ</strong>, <strong>Xưởng Vẽ Sáng Tạo</strong> &amp; <strong>Song Ngữ Anh–Việt</strong>!</p>
                </div>
              </div>

              <div class="topics-grid">
                ${visibleTopics.map((topic) => {
                  let done = 0;
                  let flowers = 0;
                  topic.games.forEach((g) => {
                    const p = progressMap.get(g.id);
                    if (p) {
                      if (p.best_flowers >= 1) done += 1;
                      flowers += p.best_flowers || 0;
                    }
                  });
                  const pct = topic.games.length ? Math.round((done / topic.games.length) * 100) : 0;
                  const maxFl = topic.games.length * 3;
                  const customCardImg = siteMedia.getWorldCardImage(topic.id);
                  const dom = getMoetDomainById(topic.domain);

                  return `
                    <button type="button" class="topic-card ${topic.featured ? 'topic-featured' : ''} ${customCardImg ? 'has-custom-cover' : ''}" data-open-topic="${topic.id}" style="border-color:${topic.border};">
                      ${topic.touchWorld ? '<span class="featured-ribbon" style="background:linear-gradient(135deg,#FF6B35,#FF9F1C);">📱💻 IPAD & PC</span>' : topic.featured ? '<span class="featured-ribbon">🔥 HOT 2026</span>' : ''}
                      ${customCardImg ? `<div class="topic-custom-banner"><img src="${escapeHtml(customCardImg)}" alt="${escapeHtml(topic.title)}" /></div>` : ''}
                      <div class="topic-top">
                        <div class="topic-icon-box" style="background:${topic.softBg};border:2px solid ${topic.border};">
                          ${renderIconSvg(topic.icon, 48)}
                        </div>
                        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
                          <span class="pill" style="background:${dom.bg};color:${dom.color};border:1.5px solid ${dom.color}44;font-size:0.7rem;padding:3px 8px;">
                            ${dom.icon} ${escapeHtml(dom.short)}
                          </span>
                          <span style="font-size:0.75rem;font-weight:800;color:var(--ink-500);">${escapeHtml(topic.ageTag)} • ${topic.games.length} trò • 🌸 ${flowers}/${maxFl}</span>
                        </div>
                      </div>
                      <h3>${escapeHtml(topic.title)}</h3>
                      <p class="topic-desc">${escapeHtml(topic.subtitle)}</p>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${pct}%;background:${topic.color};"></div>
                      </div>
                      <div class="topic-meta-row">
                        <span>${done}/${topic.games.length} trò hoàn thành</span>
                        <span style="color:${topic.color};">Khám phá →</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            </section>`
      }
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelector('#hub-open-safety-btn')?.addEventListener('click', () => {
    sound.playTap();
    screenTime.openSafetyGuideModal(child, showToast);
  });

  root.querySelector('#hub-back-simple')?.addEventListener('click', () => {
    sound.playTap();
    state.hubAdvanced = false;
    renderApp();
  });

  root.querySelector('#hub-np-auto')?.addEventListener('click', (e) => {
    sound.playTap();
    const on = setAutoNext(!isAutoNextOn());
    e.currentTarget.classList.toggle('is-on', on);
    e.currentTarget.textContent = `🔁 Tự chuyển: ${on ? 'BẬT' : 'TẮT'}`;
  });

  root.querySelector('#hub-open-rewards')?.addEventListener('click', () => {
    sound.playTap();
    navigate('rewards', { rewardsTab: 'certs' });
  });

  root.querySelector('#hub-open-points-btn')?.addEventListener('click', () => {
    sound.playTap();
    openPointsSheetModal({
      child,
      showToast,
      handlePaywallError,
      onUpdated: async () => {
        await loadChildDashboard(child.id);
        renderApp();
      },
    });
  });

  root.querySelector('#hub-open-pinned-ev')?.addEventListener('click', () => {
    sound.playTap();
    navigate('events');
  });

  root.querySelector('#hub-dismiss-pinned-ev')?.addEventListener('click', () => {
    if (pinnedEv) state.dismissedPinnedEventId = pinnedEv.id;
    renderApp();
  });

  root.querySelector('#hub-match-age-btn')?.addEventListener('click', () => {
    sound.playTap();
    state.selectedStage = recommendedStage;
    state.selectedDomain = 'all';
    state.selectedDevice = 'all';
    state.selectedGoal = 'all';
    state.selectedDifficulty = 'all';
    renderApp();
  });

  root.querySelectorAll('[data-pick-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const val = btn.dataset.pickDomain;
      state.selectedDomain = val;
      renderApp();
    });
  });

  root.querySelectorAll('[data-pick-device]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const d = btn.dataset.pickDevice;
      state.selectedDevice = state.selectedDevice === d ? 'all' : d;
      renderApp();
    });
  });

  root.querySelectorAll('[data-pick-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const g = btn.dataset.pickGoal;
      state.selectedGoal = state.selectedGoal === g ? 'all' : g;
      renderApp();
    });
  });

  root.querySelectorAll('[data-pick-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const val = btn.dataset.pickStage === 'touch' ? 'touch' : Number(btn.dataset.pickStage);
      state.selectedStage = state.selectedStage === val ? 'all' : val;
      renderApp();
    });
  });

  root.querySelectorAll('[data-pick-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const d = btn.dataset.pickDiff;
      state.selectedDifficulty = state.selectedDifficulty === d ? 'all' : d;
      renderApp();
    });
  });

  root.querySelectorAll('[data-reset-filters]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      state.selectedStage = 'all';
      state.selectedDomain = 'all';
      state.selectedDevice = 'all';
      state.selectedGoal = 'all';
      state.selectedDifficulty = 'all';
      renderApp();
    });
  });

  root.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      navigate('topic', { topicId: btn.dataset.openTopic });
    });
  });

  root.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      startGame(btn.dataset.playGame);
    });
  });
}

function renderGameCardHtml(g, idx, progressMap) {
  const p = progressMap.get(g.id);
  const bestFl = p?.best_flowers || 0;
  const plays = p?.plays_count || 0;
  const isTouch = g.input === 'touch';
  return `
    <article class="game-select-card">
      <div class="game-art-preview" style="background:${g.bg};position:relative;">
        ${isTouch ? `<span class="pill pill-sun" style="position:absolute;top:8px;left:8px;font-size:0.7rem;padding:3px 8px;">${g.kind === 'mouse' || g.kind === 'typing' ? '🖱️💻 PC & iPad' : '📱 Cảm ứng iPad'}</span>` : ''}
        ${g.appRef ? `<span class="pill" style="position:absolute;top:8px;right:8px;background:rgba(255,255,255,0.9);color:var(--ink-700);font-size:0.68rem;padding:2px 7px;">${escapeHtml(g.appRef)}</span>` : ''}
        ${renderIconSvg(g.art, 84)}
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <span class="pill" style="background:${g.difficultyBg};color:${g.difficultyColor};font-size:0.76rem;padding:4px 10px;">
          ${escapeHtml(g.difficultyBadge)} • ${escapeHtml(g.ageLabel)}
        </span>
        <div class="flowers-row" title="Thành tích cao nhất: ${bestFl}/3 Hoa Bé Ngoan">
          ${[0, 1, 2].map((i) => renderFlowerBadge(i < bestFl, 22)).join('')}
        </div>
      </div>
      <h3 style="font-size:1.2rem;">${escapeHtml(g.title)}</h3>
      <p style="font-size:0.89rem;color:var(--ink-500);flex:1;">${escapeHtml(g.shortDesc)}</p>
      <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.81rem;font-weight:800;color:var(--ink-500);">
        <span>${plays > 0 ? `Đã chơi ${plays} lượt • ${p.best_score}/5` : `Chặng ${g.stage} • ${escapeHtml(g.skillTag || '')}`}</span>
      </div>
      <button type="button" class="btn btn-success" data-play-game="${g.id}" style="width:100%;">
        ${isTouch ? '👆 Chơi Cảm Ứng' : '▶ Chơi Ngay'}
      </button>
    </article>
  `;
}

/* ==================== View 4: Topic Detail ==================== */

function renderTopicView(root) {
  if (!state.hubAdvanced) {
    renderSimpleTopic(root);
    return;
  }
  const topic = getTopicById(state.selectedTopicId);
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const sortedGames = [...topic.games].sort((a, b) => a.stage - b.stage);
  const shownGames =
    state.topicDiffFilter === 'all'
      ? sortedGames
      : sortedGames.filter((g) => g.difficultyKey === state.topicDiffFilter);

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <div style="margin-bottom:14px;">
        <button type="button" class="btn btn-ghost btn-sm" id="topic-back-hub">← Quay lại ${TOPICS.length} Thế Giới Học Tập</button>
      </div>

      <section class="topic-hero" style="background:${topic.softBg};border-color:${topic.border};">
        <div style="display:flex;align-items:center;gap:18px;">
          <div class="topic-icon-box" style="width:82px;height:82px;background:#FFF;border:3px solid ${topic.border};">
            ${renderIconSvg(topic.icon, 56)}
          </div>
          <div>
            <span class="pill" style="background:#FFF;color:${topic.color};border:1.5px solid ${topic.border};margin-bottom:6px;">
              ${escapeHtml(topic.ageTag)} • ${topic.games.length} trò chơi từ Dễ đến Khó
            </span>
            <h1 style="font-size:1.78rem;color:var(--ink-900);">${escapeHtml(topic.title)}</h1>
            <p style="color:var(--ink-700);margin-top:4px;">${escapeHtml(topic.desc || topic.subtitle)}</p>
          </div>
        </div>
        <div class="anim-float">${renderIconSvg(topic.mascot, 72)}</div>
      </section>

      <div class="filter-strip" style="margin-bottom:18px;">
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'all' ? 'active' : ''}" data-tdiff="all">Tất cả (${sortedGames.length})</button>
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'easy' ? 'active' : ''}" data-tdiff="easy">🍼 Dễ</button>
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'medium' ? 'active' : ''}" data-tdiff="medium">🌟 Trung Bình</button>
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'hard' ? 'active' : ''}" data-tdiff="hard">👑 Nâng Cao</button>
      </div>

      <section class="games-grid">
        ${
          shownGames.length
            ? shownGames.map((g, idx) => renderGameCardHtml(g, idx, progressMap)).join('')
            : `<div class="panel-card" style="grid-column:1/-1;text-align:center;color:var(--ink-500);font-weight:700;">Chưa có trò chơi ở mức độ này. Hãy chọn "Tất cả" nhé!</div>`
        }
      </section>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelector('#topic-back-hub').addEventListener('click', () => {
    sound.playTap();
    navigate('hub');
  });

  root.querySelectorAll('[data-tdiff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      state.topicDiffFilter = btn.dataset.tdiff;
      renderApp();
    });
  });

  root.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      startGame(btn.dataset.playGame);
    });
  });
}

/* ==================== View 5: Live Interactive Game Stage (Camera 2-Choice OR iPad Touch Arcade) ==================== */

function renderPlayView(root) {
  stopRunner();
  const child = getActiveChild();
  const game = getGameById(state.activeGameId);
  const topic = getTopicById(game.topicId);

  root.innerHTML = `
    ${renderTopbar()}
    <main id="game-mount-point"></main>
  `;
  bindTopbarEvents(root);

  const mount = root.querySelector('#game-mount-point');
  const playInfo = getPlaylistInfo(game.id);
  mount.insertAdjacentHTML('beforebegin', renderNowPlayingBar(playInfo));

  root.querySelector('#np-auto-toggle')?.addEventListener('click', (e) => {
    sound.playTap();
    const on = setAutoNext(!isAutoNextOn());
    e.currentTarget.classList.toggle('is-on', on);
    e.currentTarget.setAttribute('aria-pressed', String(on));
    e.currentTarget.textContent = `🔁 Tự chuyển: ${on ? 'BẬT' : 'TẮT'}`;
    showToast(on ? '🔁 Chơi xong sẽ tự chuyển sang trò tiếp theo' : '✋ Đã tắt tự chuyển trò', 'info');
  });
  root.querySelector('#np-skip-next')?.addEventListener('click', () => {
    sound.playTap();
    if (playInfo?.next) startNextGame(playInfo.next.id);
  });

  const goNextGame = () => {
    if (playInfo?.next) startNextGame(playInfo.next.id);
    else navigate('topic', { topicId: topic.id });
  };
  const autoStart = pendingAutoStart;
  pendingAutoStart = false;

  const handleComplete = async ({ playId, score, total, firstTryCorrect, durationSec }) => {
    try {
      const cc = siteConfig.certificate || {};
      const signerLabel = cc.cert_signer_name
        ? cc.cert_signer_role
          ? `${cc.cert_signer_name} • ${cc.cert_signer_role}`
          : cc.cert_signer_name
        : TEACHER_SIGNATURE;
      const res = await api.recordSession(child.id, {
        play_id: playId,
        topic_id: topic.id,
        game_id: game.id,
        game_title: game.title,
        score,
        total,
        first_try_correct: firstTryCorrect,
        duration_sec: durationSec,
        issuer_name: signerLabel,
        cert_theme: topic.certTheme,
      });
      studyReminder.markStudiedToday(child.id, state.user?.id);
      if (state.view !== 'play' || state.runner !== runner || state.activeChildId !== child.id) {
        return;
      }
      await loadChildDashboard(child.id);
      if (state.view !== 'play' || state.runner !== runner) return;
      const latestChild = getActiveChild() || child;
      const autoNext = isAutoNextOn() && !!playInfo?.next;
      if (playInfo?.next) setNowPlaying(latestChild.id, playInfo.next.id, 'next');

      if (res.certificate) {
        openCertificateModal({
          cert: res.certificate,
          childName: latestChild.name,
          child: latestChild,
          celebration: true,
          rewardSummary: res,
          showToast,
          onUpdated: () => loadChildDashboard(latestChild.id),
          onPlayAgain: () => startGame(game.id),
          onBackToTopic: () => navigate('topic', { topicId: topic.id }),
          nextGameTitle: playInfo?.next?.title || '',
          onPlayNext: playInfo?.next ? () => startNextGame(playInfo.next.id) : null,
          autoNextSec: autoNext ? AUTO_NEXT_CERT_SEC : 0,
        });
      } else if (playInfo?.next) {
        sound.playTap();
        openUpNextOverlay({
          doneGame: game,
          next: playInfo.next,
          nextTopic: playInfo.nextTopic,
          seconds: autoNext ? AUTO_NEXT_SEC : 0,
          summary: `⭐ +${res.stars_earned}${res.points_earned ? `   🏆 +${res.points_earned}` : ''}`,
          onGo: goNextGame,
          onStay: () => navigate('topic', { topicId: topic.id }),
        });
      } else {
        showToast(
          `🎉 Bé hoàn thành trò chơi và nhận +${res.stars_earned} sao${res.points_earned ? ` & +${res.points_earned} điểm thưởng` : ''}!`,
          'success'
        );
        navigate('topic', { topicId: topic.id });
      }
    } catch (err) {
      if (handlePaywallError(err)) return;
      showToast(err.message, 'error');
      navigate('topic', { topicId: topic.id });
    }
  };

  const mountSeq = ++state.playMountSeq;
  screenTime.setUserOverride(state.user?.screen_time_override_min);
  screenTime.setChild(child?.id);

  let runner = null;
  const startLoadedRunner = (r) => {
    if (mountSeq !== state.playMountSeq || state.view !== 'play') {
      r.destroy();
      return;
    }
    runner = r;
    state.runner = r;
    screenTime.startPlaying();
    r.start();
  };

  if (game.input === 'touch' && POK_KINDS.has(game.kind)) {
    mount.innerHTML = `<div class="container" style="text-align:center;padding:48px 16px;font-weight:800;color:var(--ink-500);">🧸 Đang mở Phòng Chơi Diệu Kỳ...</div>`;
    import('./games/pokpok_playroom.js')
      .then(({ PokPokPlayroomRunner }) => {
        startLoadedRunner(
          new PokPokPlayroomRunner(mount, {
            game,
            topic,
            child,
            onExit: () => navigate('topic', { topicId: topic.id }),
            onComplete: handleComplete,
          })
        );
      })
      .catch(() => {
        showToast('Không tải được trò chơi. Vui lòng thử lại!', 'error');
        navigate('topic', { topicId: topic.id });
      });
  } else if (game.input === 'touch' && FUN_KINDS.has(game.kind)) {
    mount.innerHTML = `<div class="container" style="text-align:center;padding:48px 16px;font-weight:800;color:var(--ink-500);">⏳ Đang mở trò chơi tương tác...</div>`;
    import('./games/interactive_fun.js')
      .then(({ InteractiveFunRunner }) => {
        startLoadedRunner(
          new InteractiveFunRunner(mount, {
            game,
            topic,
            child,
            onExit: () => navigate('topic', { topicId: topic.id }),
            onComplete: handleComplete,
          })
        );
      })
      .catch(() => {
        showToast('Không tải được trò chơi tương tác. Vui lòng thử lại!', 'error');
        navigate('topic', { topicId: topic.id });
      });
  } else if (game.input === 'touch' && PRO_KINDS.has(game.kind)) {
    mount.innerHTML = `<div class="container" style="text-align:center;padding:48px 16px;font-weight:800;color:var(--ink-500);">⏳ Đang mở trò chơi tương tác...</div>`;
    import('./games/interactive_pro.js')
      .then(({ InteractiveProRunner }) => {
        startLoadedRunner(
          new InteractiveProRunner(mount, {
            game,
            topic,
            child,
            onExit: () => navigate('topic', { topicId: topic.id }),
            onComplete: handleComplete,
          })
        );
      })
      .catch(() => {
        showToast('Không tải được trò chơi tương tác. Vui lòng thử lại!', 'error');
        navigate('topic', { topicId: topic.id });
      });
  } else if (game.input === 'touch') {
    startLoadedRunner(
      new TouchArcadeRunner(mount, {
        game,
        topic,
        child,
        onExit: () => navigate('topic', { topicId: topic.id }),
        onComplete: handleComplete,
      })
    );
  } else {
    const rounds = buildRoundsForGame(game.id, child.age);
    // Bé 2–3 tuổi: camera nghiêng đầu 2 đáp án • Bé 4–5 tuổi: bỏ camera, chạm chọn 1 trong 4 đáp án
    const RunnerClass = Number(child.age) >= 4 ? QuadChoiceRunner : GameSessionRunner;
    startLoadedRunner(
      new RunnerClass(mount, {
        game,
        topic,
        child,
        rounds,
        autoStart,
        onExit: () => navigate('topic', { topicId: topic.id }),
        onComplete: handleComplete,
      })
    );
  }
}

/* ==================== View 6: Phiếu Bé Ngoan & Sticker Book ==================== */

function renderRewardsView(root) {
  const child = getActiveChild();
  const certs = state.dashboard?.certificates || [];
  const ownedStickers = new Set(state.dashboard?.stickers || []);
  const isStickers = state.rewardsTab === 'stickers';
  const customCertBg = siteMedia.get('cert_bg');

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <div class="rewards-tabs rewards-tabs-big">
        <button type="button" class="btn ${!isStickers ? 'btn-coral' : 'btn-ghost'}" data-rtab="certs">
          🏅 Phiếu <span class="rt-count">${certs.length}</span>
        </button>
        <button type="button" class="btn ${isStickers ? 'btn-sun' : 'btn-ghost'}" data-rtab="stickers">
          🎁 Sticker <span class="rt-count">${ownedStickers.size}/${STICKERS.length}</span>
        </button>
      </div>

      ${
        !isStickers
          ? certs.length === 0
            ? `<div class="panel-card" style="text-align:center;padding:42px 20px;">
                <div style="font-size:3rem;margin-bottom:10px;">🌸</div>
                <button type="button" class="btn btn-success" id="rewards-go-play" style="min-height:64px;font-size:1.4rem;padding:12px 30px;border-radius:22px;">▶ Chơi</button>
              </div>`
            : `<div class="cert-grid">
                ${certs
                  .map(
                    (c) => `
                  <article class="cert-thumb-card">
                    <div class="cert-svg-wrap" style="margin:0;cursor:pointer;" data-open-cert="${c.id}">
                      ${renderCertificateSvg(c, child.name, customCertBg, { ...buildCertRenderOptions(child), animate: false })}
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <div style="font-size:0.9rem;color:var(--ink-500);font-weight:800;">📅 ${formatDateVN(c.awarded_at)}</div>
                      <button type="button" class="icon-btn-big" data-open-cert="${c.id}" title="Xem / tải" aria-label="Xem phiếu">🔍</button>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
          : `<div class="sticker-grid">
              ${STICKERS.map((s, idx) => {
                const unlocked = ownedStickers.has(s.id);
                return `
                  <div class="sticker-tile ${unlocked ? 'unlocked' : 'locked'}">
                    <div style="width:74px;height:74px;border-radius:50%;background:${s.color};display:grid;place-items:center;">
                      ${renderIconSvg(s.art, 52)}
                    </div>
                    <div style="font-size:1rem;font-weight:900;color:${unlocked ? '#138750' : 'var(--ink-500)'};" title="${escapeHtml(s.name)}">
                      ${unlocked ? '✓' : '🔒'}
                    </div>
                  </div>`;
              }).join('')}
            </div>`
      }
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelectorAll('[data-rtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      state.rewardsTab = btn.dataset.rtab;
      renderApp();
    });
  });

  root.querySelector('#rewards-go-play')?.addEventListener('click', () => navigate('hub'));

  root.querySelectorAll('[data-open-cert]').forEach((el) => {
    el.addEventListener('click', () => {
      sound.playTap();
      const cert = certs.find((c) => c.id === Number(el.dataset.openCert));
      if (!cert) return;
      openCertificateModal({
        cert,
        childName: child.name,
        child,
        celebration: false,
        showToast,
        onUpdated: async () => {
          await loadChildDashboard(child.id);
          renderApp();
        },
      });
    });
  });
}

/* ==================== View 7 & 8: Parent Dashboard & Admin Portal ==================== */

function getDashboardCallbacks() {
  return {
    navigate,
    selectChild,
    startGame,
    showToast,
    setActiveChildId: (id) => {
      state.activeChildId = id;
      localStorage.setItem(ACTIVE_CHILD_KEY, String(id));
      studyReminder.syncFromServer(id, state.user?.id);
    },
    reloadDashboard: async () => {
      const c = getActiveChild();
      if (c) await loadChildDashboard(c.id);
      renderApp();
    },
    refreshAccount: async (stayOnDashboard = false) => {
      const me = await api.me();
      state.children = me.children || [];
      const active = getActiveChild();
      if (active) {
        state.activeChildId = active.id;
        localStorage.setItem(ACTIVE_CHILD_KEY, String(active.id));
        studyReminder.syncFromServer(active.id, state.user?.id);
        await loadChildDashboard(active.id);
      } else {
        studyReminder.syncFromServer(null, state.user?.id);
      }
      if (stayOnDashboard) state.view = 'dashboard';
      renderApp();
    },
  };
}

function renderDashboardView(root) {
  root.innerHTML = `${renderTopbar()}<main id="dashboard-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#dashboard-mount');
  renderParentDashboard(
    mount,
    {
      user: state.user,
      children: state.children,
      activeChild: getActiveChild(),
      dashboard: state.dashboard,
    },
    getDashboardCallbacks()
  );
}

function renderEventsView(root) {
  root.innerHTML = `${renderTopbar()}<main id="events-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#events-mount');
  renderEventsPage(mount, state, {
    navigate,
    showToast,
    handlePaywallError,
    onEventsUpdated: (nextEvData) => {
      state.eventsData = nextEvData;
      const badge = root.querySelector('#bell-unread-badge');
      if (badge) {
        const n = nextEvData?.unread_count || 0;
        badge.textContent = n > 9 ? '9+' : n > 0 ? String(n) : '';
        badge.style.display = n > 0 ? 'grid' : 'none';
      }
    },
    onOpenReminders: () =>
      openReminderSettingsModal({
        child: getActiveChild(),
        showToast,
        onStartStudy: () => navigate(getActiveChild() ? 'hub' : 'profiles'),
      }),
  });
}

function renderClassroomView(root) {
  root.innerHTML = `${renderTopbar()}<main id="classroom-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#classroom-mount');
  mountStudentClassroomView(mount, {
    user: state.user,
    showToast,
    onBack: () => navigate(getActiveChild() ? 'hub' : 'profiles'),
  });
}

function renderTeacherView(root) {
  if (state.user?.role !== 'teacher' && state.user?.role !== 'admin') {
    navigate('classroom');
    return;
  }
  root.innerHTML = `${renderTopbar()}<main id="teacher-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#teacher-mount');
  mountTeacherWorkspaceView(mount, {
    user: state.user,
    showToast,
  });
}

function renderAdminView(root) {
  if (state.user?.role !== 'admin') {
    navigate('hub');
    return;
  }
  root.innerHTML = `${renderTopbar()}<main id="admin-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#admin-mount');
  renderAdminPortal(mount, {
    navigate,
    showToast,
    onSiteUpdated: () => {
      siteConfig.applyTheme();
      siteMedia.applyBackground(state.user);
    },
    onEventsRefresh: () => refreshEventsData(),
    onStatsUpdated: (stats) => {
      state.adminPendingCount = stats?.pending || 0;
      const badge = root.querySelector('#admin-pending-badge');
      if (badge) {
        badge.textContent = state.adminPendingCount > 0 ? String(state.adminPendingCount) : '';
        badge.style.display = state.adminPendingCount > 0 ? 'inline-flex' : 'none';
      }
    },
  });
}

/* ==================== 6-Voice Studio (13 Speeds) + 5 BGM Tracks + Volume Slider Modal ==================== */

function openVoiceSettingsModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  sound.refreshVbeeStatus();
  const voices = sound.listVietnameseVoices();
  const activeName = sound.preferredVoiceName || '';
  const activePersona = sound.getPersona();
  const currentRate = sound.getRateForPersona(activePersona.id);
  const volPct = Math.round(sound.bgmVolume * 100);

  const close = () => {
    sound.setSpeechStateListener(null);
    sound.stopSpeech();
    modalRoot.innerHTML = '';
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="voice-modal-bg">
      <div class="modal-box" style="max-width:760px;" role="dialog" aria-modal="true" aria-label="Cài đặt 6 giọng đọc AI 13 mức tốc độ & 5 nhạc nền">
        <button type="button" class="modal-close" id="voice-modal-close">×</button>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div class="teacher-avatar">${renderTeacherSvg(52)}</div>
          <div style="flex:1;min-width:0;">
            <h2 style="font-size:1.35rem;">🎙️ 6 Giọng AI (13 Mức Tốc Độ) &amp; 5 Nhạc Nền Trẻ Em</h2>
            <p style="font-size:0.84rem;color:var(--ink-500);">
              Mỗi giọng lưu tốc độ chậm riêng từ <strong>0.50× (cực chậm)</strong> đến <strong>1.20×</strong>, kèm 5 bản nhạc nền &amp; thanh chỉnh âm lượng riêng!
            </p>
          </div>
          <span id="voice-live-status" role="status" class="pill" style="background:#EFF6FF;color:#0369A1;font-size:0.78rem;padding:4px 10px;display:none;"></span>
        </div>

        ${
          !sound.voiceEnabled
            ? `<div id="voice-muted-banner" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:14px;background:#FEF3C7;border:2px solid #F59E0B;margin-bottom:12px;flex-wrap:wrap;">
                <strong style="font-size:0.86rem;color:#92400E;">🔇 Giọng đọc Cô Trang đang tắt. Bé vẫn có thể nghe thử.</strong>
                <button type="button" class="btn btn-sun btn-sm" id="btn-unmute-voice-modal">🔊 Bật lại giọng Cô Trang</button>
              </div>`
            : ''
        }

        <div class="voice-persona-grid" id="voice-persona-grid">
          ${VOICE_PERSONAS.map((p) => {
            const pRate = sound.getRateForPersona(p.id);
            return `
              <div class="voice-persona-card ${sound.personaId === p.id ? 'selected' : ''}" data-persona="${p.id}" style="--persona-accent:${p.accentColor};">
                <div class="voice-persona-top">
                  <span class="voice-persona-icon">${p.icon}</span>
                  <div style="min-width:0;flex:1;">
                    <div class="voice-persona-cat">${escapeHtml(p.category)}</div>
                    <div class="voice-persona-name">${escapeHtml(p.name)}</div>
                  </div>
                </div>
                <div class="voice-persona-sub">${escapeHtml(p.subtitle)}</div>
                <div class="voice-card-speed-row">
                  <span class="voice-rate-chip" data-rate-badge="${p.id}">${pRate <= 0.75 ? '🐢' : '✨'} ${pRate.toFixed(2)}×</span>
                  <button type="button" class="btn btn-ghost btn-sm voice-preview-btn" data-preview="${p.id}">▶ Nghe thử</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- 13-Step Per-Voice Speed Control -->
        <div class="per-voice-speed-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <label for="voice-rate" style="font-weight:900;font-size:0.94rem;color:var(--ink-900);margin:0;">
              🐢 13 Mức tốc độ riêng cho <span id="speed-persona-name" style="color:var(--sky-600);">${escapeHtml(activePersona.name)}</span>:
              <strong id="voice-rate-val" style="color:#E11D48;">${currentRate.toFixed(2)}×</strong>
              <span id="voice-rate-desc" style="font-size:0.82rem;color:var(--ink-500);">(${escapeHtml(sound.getSpeedLabel(currentRate))})</span>
            </label>
          </div>

          <div class="speed-steps-bar speed-steps-13" id="speed-steps-bar">
            ${SPEED_STEPS.map(
              (s) => `
              <button type="button" class="speed-step-btn ${Math.abs(currentRate - s.val) < 0.02 ? 'active' : ''}" data-step-val="${s.val}" title="${escapeHtml(s.label)}">
                <strong>${s.short}</strong>
              </button>`
            ).join('')}
          </div>

          <input id="voice-rate" type="range" min="0.50" max="1.20" step="0.05" value="${currentRate.toFixed(2)}" style="width:100%;margin-top:8px;" />
          <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--ink-500);font-weight:700;">
            <span>🐢 0.50× Cực chậm (2t)</span>
            <span>✨ 0.95× Tự nhiên</span>
            <span>⚡ 1.20× Hoạt bát</span>
          </div>
        </div>

        <!-- Giọng đọc từ tiếng Anh: Anh-Mỹ / Anh-Anh -->
        <div class="en-accent-panel" style="margin:14px 0;padding:12px 14px;border-radius:16px;background:#F0F9FF;border:2px solid #BAE6FD;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="min-width:0;">
              <strong style="font-size:0.95rem;color:var(--ink-900);">🗣️ Giọng đọc từ tiếng Anh: chuẩn Anh - Anh 🇬🇧</strong>
              <div style="font-size:0.8rem;color:var(--ink-500);font-weight:700;">Phần tiếng Việt đọc bằng giọng cô đã chọn; mọi từ tiếng Anh (apple, four, hello…) đọc giọng Anh - Anh chuẩn (British).</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${EN_ACCENTS.map(
                (a) => `
                <button type="button" class="audio-toggle is-on" data-en-accent="${a.id}">▶ Nghe thử ${a.flag} ${escapeHtml(a.name)}</button>`
              ).join('')}
            </div>
          </div>
        </div>

        <!-- 5 Kids BGM Tracks + Continuous Volume Slider -->
        <div class="bgm-studio-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <strong style="font-size:0.95rem;color:var(--ink-900);">🎶 Chọn 1 Trong 5 Nhạc Nền Trẻ Em &amp; Mức Âm Lượng</strong>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="audio-toggle ${sound.bgmEnabled ? 'is-on' : ''}" id="modal-toggle-bgm" data-bgm-toggle="modal">
                ${sound.bgmEnabled ? '🎶 Nhạc nền: BẬT' : '🔇 Nhạc nền: TẮT'}
              </button>
              <button type="button" class="audio-toggle ${sound.sfxEnabled ? 'is-on' : ''}" id="modal-toggle-sfx">
                ${sound.sfxEnabled ? '👏 Vỗ tay: BẬT' : '🔇 Vỗ tay: TẮT'}
              </button>
            </div>
          </div>

          <div class="bgm-tracks-grid" id="bgm-tracks-grid">
            ${BGM_TRACKS.map(
              (tr) => `
              <button type="button" class="bgm-track-card ${sound.bgmTrackId === tr.id ? 'selected' : ''}" data-bgm-track="${tr.id}">
                <span style="font-size:1.35rem;">${tr.icon}</span>
                <div>
                  <strong>${escapeHtml(tr.name)}</strong>
                  <span>${escapeHtml(tr.desc)}</span>
                </div>
              </button>`
            ).join('')}
          </div>

          <div class="bgm-volume-row">
            <label for="bgm-volume-slider" style="font-weight:800;font-size:0.86rem;color:var(--ink-700);white-space:nowrap;">
              🔊 Âm lượng nhạc nền: <strong id="bgm-vol-val" style="color:var(--sky-600);">${volPct}%</strong>
            </label>
            <input id="bgm-volume-slider" type="range" min="0" max="100" step="1" value="${volPct}" style="flex:1;" />
          </div>
        </div>

        <details style="margin-top:10px;margin-bottom:14px;font-size:0.82rem;">
          <summary style="cursor:pointer;font-weight:800;color:var(--ink-700);">⚙️ Giọng trình duyệt dự phòng (${voices.length} giọng tiếng Việt)</summary>
          <div class="form-group" style="margin-top:8px;margin-bottom:0;">
            <select id="voice-select" class="form-control">
              <option value="">✨ Tự động chọn giọng khớp nhân vật (${escapeHtml(sound.viVoice?.name || 'Mặc định')})</option>
              ${voices
                .map(
                  (v) => `<option value="${escapeHtml(v.name)}" ${v.name === activeName ? 'selected' : ''}>
                    ${escapeHtml(v.name)} (${escapeHtml(v.lang)})
                  </option>`
                )
                .join('')}
            </select>
          </div>
        </details>

        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sun btn-sm" id="btn-test-voice">🔊 Nghe thử giọng này</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-test-all-6">🎧 Nghe thử cả 6 giọng</button>
            <button type="button" class="btn btn-sun btn-sm" id="btn-retry-browser-voice" style="display:none;">▶ Thử giọng trình duyệt</button>
          </div>
          <button type="button" class="btn btn-success btn-sm" id="btn-save-voice">✅ Lưu &amp; Đóng</button>
        </div>
      </div>
    </div>
  `;

  const rateInput = modalRoot.querySelector('#voice-rate');
  const rateVal = modalRoot.querySelector('#voice-rate-val');
  const rateDesc = modalRoot.querySelector('#voice-rate-desc');
  const personaNameEl = modalRoot.querySelector('#speed-persona-name');
  const voiceSelect = modalRoot.querySelector('#voice-select');
  const bgmVolSlider = modalRoot.querySelector('#bgm-volume-slider');
  const bgmVolVal = modalRoot.querySelector('#bgm-vol-val');
  const liveStatusEl = modalRoot.querySelector('#voice-live-status');
  const retryBrowserBtn = modalRoot.querySelector('#btn-retry-browser-voice');
  let activePreviewId = null;
  let lastPreviewText = '';
  let previewRequest = 0;

  const updatePreviewButtons = (st) => {
    if (liveStatusEl) {
      if (st === 'loading') {
        liveStatusEl.style.display = 'inline-flex';
        liveStatusEl.style.background = '#FEF3C7';
        liveStatusEl.style.color = '#92400E';
        liveStatusEl.textContent = '⏳ Đang tải giọng mẫu…';
      } else if (st === 'playing') {
        liveStatusEl.style.display = 'inline-flex';
        liveStatusEl.style.background = '#DCFCE7';
        liveStatusEl.style.color = '#15803D';
        liveStatusEl.textContent = '🔊 Đang đọc mẫu…';
      } else if (st === 'error') {
        liveStatusEl.style.display = 'inline-flex';
        liveStatusEl.style.background = '#FEE2E2';
        liveStatusEl.style.color = '#991B1B';
        liveStatusEl.textContent = 'Không phát được giọng mẫu.';
      } else {
        liveStatusEl.style.display = 'none';
      }
    }
    modalRoot.querySelectorAll('.voice-preview-btn').forEach((b) => {
      const isActive = activePreviewId && b.dataset.preview === activePreviewId && (st === 'loading' || st === 'playing');
      b.textContent = isActive ? (st === 'loading' ? '⏳ Đang tải…' : '🔊 Đang đọc') : '▶ Nghe thử';
    });
    if (st === 'idle') activePreviewId = null;
  };
  sound.setSpeechStateListener(updatePreviewButtons);

  const playPreview = (text, personaId = null, browserOnly = false) => {
    const request = ++previewRequest;
    // Khi phụ huynh bấm Nghe thử mà nút loa tổng đang tắt -> tự bật lại loa để vào trò chơi bé nghe được luôn!
    if (!sound.voiceEnabled) {
      sound.toggleVoice();
      modalRoot.querySelector('#voice-muted-banner')?.remove();
      const topBtn = document.querySelector('#toggle-voice-btn');
      if (topBtn) {
        topBtn.classList.add('is-on');
        topBtn.textContent = '🔊';
      }
    }
    sound.stopSpeech();
    sound.unlockFromGesture();
    activePreviewId = personaId;
    lastPreviewText = text;
    retryBrowserBtn.style.display = 'none';
    const showError = () => {
      if (request !== previewRequest || !liveStatusEl.isConnected) return;
      updatePreviewButtons('error');
      if (!browserOnly && typeof window.speechSynthesis?.speak === 'function'
        && typeof SpeechSynthesisUtterance === 'function') retryBrowserBtn.style.display = '';
    };
    return sound
      .speakScript(text, { force: true, interrupt: false, preview: true, browserOnly })
      .then((played) => {
        if (played === false) showError();
        return played;
      }, () => {
        showError();
        return false;
      });
  };

  // Tải trước (prefetch) giọng đang chọn & 5 giọng còn lại trong nền để bấm Nghe thử phát ngay 0ms!
  sound.prefetch(activePersona.sampleLine, { personaId: activePersona.id, preview: true });
  modalRoot.querySelectorAll('.voice-persona-card').forEach((card) => {
    const pObj = VOICE_PERSONAS.find((x) => x.id === card.dataset.persona);
    if (!pObj) return;
    card.addEventListener('pointerenter', () => {
      sound.prefetch(pObj.sampleLine, { personaId: pObj.id, preview: true });
    });
  });

  retryBrowserBtn.addEventListener('click', () => playPreview(lastPreviewText, null, true));

  modalRoot.querySelector('#btn-unmute-voice-modal')?.addEventListener('click', () => {
    if (!sound.voiceEnabled) sound.toggleVoice();
    modalRoot.querySelector('#voice-muted-banner')?.remove();
    const topBtn = document.querySelector('#toggle-voice-btn');
    if (topBtn) {
      topBtn.classList.add('is-on');
      topBtn.textContent = '🔊';
    }
    const p = sound.getPersona();
    playPreview(p.sampleLine, p.id);
  });

  const syncSpeedUi = (pid) => {
    const p = VOICE_PERSONAS.find((x) => x.id === pid) || sound.getPersona();
    const r = sound.getRateForPersona(p.id);
    if (personaNameEl) personaNameEl.textContent = p.name;
    if (rateInput) rateInput.value = r.toFixed(2);
    if (rateVal) rateVal.textContent = `${r.toFixed(2)}×`;
    if (rateDesc) rateDesc.textContent = `(${sound.getSpeedLabel(r)})`;
    modalRoot.querySelectorAll('.speed-step-btn').forEach((btn) => {
      const v = Number(btn.dataset.stepVal);
      btn.classList.toggle('active', Math.abs(v - r) < 0.02);
    });
    const badge = modalRoot.querySelector(`[data-rate-badge="${p.id}"]`);
    if (badge) badge.textContent = `${r <= 0.75 ? '🐢' : '✨'} ${r.toFixed(2)}×`;
  };

  const selectPersonaCard = (pid) => {
    const p = sound.setPersona(pid);
    modalRoot.querySelectorAll('.voice-persona-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.persona === p.id);
    });
    syncSpeedUi(p.id);
    return p;
  };

  modalRoot.querySelectorAll('.voice-persona-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.voice-preview-btn')) return;
      sound.playTap();
      selectPersonaCard(card.dataset.persona);
    });
  });

  modalRoot.querySelectorAll('.voice-preview-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const p = selectPersonaCard(btn.dataset.preview);
      playPreview(p.sampleLine, p.id);
    });
  });

  modalRoot.querySelectorAll('.speed-step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = Number(btn.dataset.stepVal);
      sound.setRateForPersona(sound.personaId, v);
      syncSpeedUi(sound.personaId);
      const p = sound.getPersona();
      playPreview(p.sampleLine, p.id);
      sound.playTap();
    });
  });

  rateInput.addEventListener('input', () => {
    const r = Number(rateInput.value);
    sound.setRateForPersona(sound.personaId, r);
    syncSpeedUi(sound.personaId);
  });

  rateInput.addEventListener('change', () => {
    const r = Number(rateInput.value);
    sound.setRateForPersona(sound.personaId, r);
    syncSpeedUi(sound.personaId);
    const p = sound.getPersona();
    playPreview(p.sampleLine, p.id);
  });

  modalRoot.querySelectorAll('[data-en-accent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const acc = sound.setEnAccent(btn.dataset.enAccent);
      modalRoot.querySelectorAll('[data-en-accent]').forEach((b) => b.classList.toggle('is-on', b.dataset.enAccent === acc));
      playPreview(`Quả táo tiếng Anh là ${enSay('apple')}. Cầu vồng là ${enSay('rainbow')}. ${enSay('Hello! Thank you!')}`);
    });
  });

  modalRoot.querySelectorAll('[data-bgm-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      if (!sound.bgmEnabled) sound.setBgm(true);
      const tr = sound.setBgmTrack(btn.dataset.bgmTrack);
      modalRoot.querySelectorAll('[data-bgm-track]').forEach((b) => b.classList.toggle('selected', b.dataset.bgmTrack === tr.id));
      syncAllBgmButtons();
      showToast(`🎶 Đang phát nhạc nền: ${tr.name}`, 'info');
    });
  });

  bgmVolSlider?.addEventListener('input', () => {
    sound.unlockFromGesture();
    const pct = Number(bgmVolSlider.value);
    if (bgmVolVal) bgmVolVal.textContent = `${pct}%`;
    sound.setBgmVolume(pct / 100);
    if (pct > 0 && !sound.bgmEnabled) {
      sound.setBgm(true);
    }
  });

  bindBgmToggleButtons(modalRoot);

  modalRoot.querySelector('#modal-toggle-sfx')?.addEventListener('click', (e) => {
    sound.unlockFromGesture();
    const on = sound.toggleSfx();
    e.currentTarget.classList.toggle('is-on', on);
    e.currentTarget.textContent = on ? '👏 Vỗ tay: BẬT' : '🔇 Vỗ tay: TẮT';
    if (on) sound.playApplause(false);
  });

  voiceSelect?.addEventListener('change', () => {
    sound.setPreferredVoice(voiceSelect.value);
  });

  modalRoot.querySelector('#btn-test-voice').addEventListener('click', () => {
    if (voiceSelect) sound.setPreferredVoice(voiceSelect.value);
    sound.setRateForPersona(sound.personaId, Number(rateInput.value));
    const p = sound.getPersona();
    playPreview(p.sampleLine, p.id);
  });

  modalRoot.querySelector('#btn-test-all-6')?.addEventListener('click', async () => {
    const originalId = sound.personaId;
    const runToken = ++previewRequest;
    sound.unlockFromGesture();
    for (const p of VOICE_PERSONAS) {
      if (!liveStatusEl.isConnected || previewRequest > runToken + 6) break;
      selectPersonaCard(p.id);
      const shortDemo = `Xin chào bé yêu! Đây là giọng ${p.name}.`;
      const ok = await playPreview(shortDemo, p.id);
      if (!liveStatusEl.isConnected || ok === undefined) return;
    }
    if (liveStatusEl.isConnected) selectPersonaCard(originalId);
  });

  modalRoot.querySelector('#btn-save-voice').addEventListener('click', () => {
    if (voiceSelect) sound.setPreferredVoice(voiceSelect.value);
    const saved = sound.setRateForPersona(sound.personaId, Number(rateInput.value));
    const p = sound.getPersona();
    showToast(`✨ Đã lưu ${p.name} (${saved.toFixed(2)}×) & nhạc ${sound.getBgmTrack().name}!`, 'success');
    close();
  });

  modalRoot.querySelector('#voice-modal-close').addEventListener('click', close);
  const bgEl = modalRoot.querySelector('#voice-modal-bg');
  let downOnBackdrop = false;
  bgEl.addEventListener('mousedown', (e) => {
    downOnBackdrop = e.target === bgEl;
  });
  bgEl.addEventListener('click', (e) => {
    if (e.target === bgEl && downOnBackdrop) close();
    downOnBackdrop = false;
  });
}

/* ==================== Modal: Nhập Mã Miễn Phí / Mã Giảm Giá ==================== */

function openRedeemPromoModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const close = () => {
    modalRoot.innerHTML = '';
  };
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="redeem-promo-bg">
      <div class="modal-box" style="max-width:480px;" role="dialog" aria-modal="true" aria-label="Nhập mã miễn phí hoặc mã giảm giá">
        <button type="button" class="modal-close" id="redeem-promo-close">×</button>
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:2.4rem;">🎟️</div>
          <h2 style="font-size:1.35rem;margin-top:4px;">Nhập Mã Quà Tặng / Giảm Giá</h2>
          <p style="font-size:0.86rem;color:var(--ink-500);margin-top:4px;">
            Nhập mã Cô Trang tặng để nhận miễn phí ngày học (7 ngày, 1 tháng, 1 năm hoặc vĩnh viễn) hoặc áp dụng giảm giá gói học!
          </p>
        </div>
        <div id="redeem-promo-msg"></div>
        <form id="redeem-promo-form">
          <div class="form-group">
            <label for="redeem-promo-input">Mã của bạn</label>
            <input id="redeem-promo-input" class="form-control" type="text" required maxlength="24" placeholder="VD: TANG30, FREE..., GIAM50" style="text-transform:uppercase;font-size:1.15rem;font-weight:900;text-align:center;letter-spacing:0.08em;" />
          </div>
          <button type="submit" class="btn btn-coral btn-lg" id="redeem-promo-submit" style="width:100%;">✨ Kích Hoạt Mã Ngay</button>
        </form>
      </div>
    </div>
  `;
  modalRoot.querySelector('#redeem-promo-close')?.addEventListener('click', close);
  modalRoot.querySelector('#redeem-promo-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'redeem-promo-bg') close();
  });
  modalRoot.querySelector('#redeem-promo-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = (modalRoot.querySelector('#redeem-promo-input')?.value || '').trim().toUpperCase();
    const box = modalRoot.querySelector('#redeem-promo-msg');
    const btn = modalRoot.querySelector('#redeem-promo-submit');
    if (!code) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Đang kiểm tra...';
    }
    try {
      const val = await api.validatePromo(code);
      if (val.promo.code_type === 'free_access') {
        const res = await api.redeemPromo(val.promo.code);
        sound.playVictory();
        confetti.burst(110);
        showToast(`🎉 Kích hoạt thành công: ${res.result.description}!`, 'success');
        close();
        await boot();
        return;
      }
      // Discount code -> open payment checkout with that code ready
      sound.playCorrect();
      close();
      openPaymentCheckoutModal({
        initialPlan: 'yearly',
        userEmail: state.user?.email || '',
        userName: state.user?.full_name || '',
        showToast,
        onInstantGranted: () => boot(),
      });
      showToast(`🎟️ Mã ${val.promo.code} (${val.promo.description}) sẵn sàng — hãy nhập vào ô mã giảm giá ở màn hình VietQR!`, 'success');
    } catch (err) {
      sound.playRetry();
      if (box) box.innerHTML = `<div class="form-error" style="margin-bottom:10px;">⚠️ ${escapeHtml(err.message)}</div>`;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '✨ Kích Hoạt Mã Ngay';
      }
    }
  });
}

/* ==================== Modal: Nhắn Tin Cho Cô Trang & Xem Phản Hồi ==================== */

async function openCustomerMessageModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const close = () => {
    modalRoot.innerHTML = '';
  };
  let myMsgs = [];
  if (state.user) {
    try {
      const res = await api.myMessages();
      myMsgs = res.messages || [];
    } catch {}
  }
  const paintModal = () => {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="cmsg-modal-bg">
        <div class="modal-box" style="max-width:600px;max-height:90vh;overflow:auto;" role="dialog" aria-modal="true" aria-label="Nhắn tin cho Cô Trang">
          <button type="button" class="modal-close" id="cmsg-modal-close">×</button>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            <div style="width:48px;height:48px;border-radius:50%;overflow:hidden;border:2px solid #FBCFE8;flex-shrink:0;">
              <img src="${escapeHtml(siteMedia.getTeacherAvatar())}" alt="Cô Trang" style="width:100%;height:100%;object-fit:cover;object-position:center top;" />
            </div>
            <div>
              <h2 style="font-size:1.25rem;">💬 Gửi Tin Nhắn / Yêu Cầu Cho Cô Trang</h2>
              <p style="font-size:0.84rem;color:var(--ink-500);">Tin nhắn của phụ huynh sẽ báo ngay vào mục Quản trị của Cô Trang.</p>
            </div>
          </div>
          <div id="cmsg-feedback"></div>
          <form id="cmsg-modal-form">
            <div class="form-row-2">
              <div class="form-group">
                <label for="cmsg-name">Tên của bạn</label>
                <input id="cmsg-name" class="form-control" type="text" required value="${escapeHtml(state.user?.full_name || '')}" />
              </div>
              <div class="form-group">
                <label for="cmsg-contact">SĐT / Zalo hoặc Email</label>
                <input id="cmsg-contact" class="form-control" type="text" value="${escapeHtml(state.user?.phone || state.user?.email || '')}" />
              </div>
            </div>
            <div class="form-group">
              <label for="cmsg-topic">Chủ đề</label>
              <select id="cmsg-topic" class="form-control">
                <option value="question">❓ Hỏi về chương trình học</option>
                <option value="payment">💳 Gói học / Mã giảm giá</option>
                <option value="support">🛠️ Hỗ trợ kỹ thuật / Âm thanh</option>
                <option value="suggest">💡 Góp ý thêm trò chơi</option>
                <option value="other">💬 Yêu cầu khác</option>
              </select>
            </div>
            <div class="form-group">
              <label for="cmsg-body">Nội dung tin nhắn</label>
              <textarea id="cmsg-body" class="form-control" rows="3" required minlength="5" maxlength="1500" placeholder="Nhập yêu cầu hoặc câu hỏi gửi Cô Trang..."></textarea>
            </div>
            <button type="submit" class="btn btn-coral" id="cmsg-submit-btn" style="width:100%;">📩 Gửi Cho Cô Trang</button>
          </form>

          ${
            myMsgs.length
              ? `<div style="margin-top:16px;padding-top:12px;border-top:1.5px solid var(--border-soft);">
                  <h3 style="font-size:0.98rem;margin-bottom:8px;">📬 Tin nhắn bạn đã gửi (${myMsgs.length})</h3>
                  <div style="display:flex;flex-direction:column;gap:8px;">
                    ${myMsgs
                      .slice(0, 6)
                      .map(
                        (m) => `
                      <div style="padding:10px 12px;border-radius:12px;background:#F8FAFC;border:1.5px solid #E2E8F0;font-size:0.86rem;">
                        <div style="color:var(--ink-500);font-size:0.76rem;font-weight:700;">🕒 ${formatDateVN(m.created_at)}</div>
                        <div style="color:var(--ink-900);margin-top:3px;">${escapeHtml(m.message)}</div>
                        ${
                          m.admin_reply
                            ? `<div style="margin-top:6px;padding:8px 10px;border-radius:10px;background:#ECFDF5;color:#065F46;font-weight:700;">🌸 Cô Trang trả lời: ${escapeHtml(m.admin_reply)}</div>`
                            : `<div style="margin-top:4px;font-size:0.78rem;color:#0369A1;font-weight:700;">⏳ Đã chuyển tới Cô Trang</div>`
                        }
                      </div>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>
    `;
    modalRoot.querySelector('#cmsg-modal-close')?.addEventListener('click', close);
    modalRoot.querySelector('#cmsg-modal-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'cmsg-modal-bg') close();
    });
    modalRoot.querySelector('#cmsg-modal-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = modalRoot.querySelector('#cmsg-submit-btn');
      const fb = modalRoot.querySelector('#cmsg-feedback');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Đang gửi...';
      }
      try {
        await api.sendMessage({
          name: modalRoot.querySelector('#cmsg-name').value.trim(),
          contact: modalRoot.querySelector('#cmsg-contact').value.trim(),
          topic: modalRoot.querySelector('#cmsg-topic').value,
          message: modalRoot.querySelector('#cmsg-body').value.trim(),
        });
        sound.playCorrect();
        showToast('📩 Đã gửi tin nhắn tới Cô Trang!', 'success');
        if (state.user) {
          const res = await api.myMessages().catch(() => ({ messages: myMsgs }));
          myMsgs = res.messages || myMsgs;
        }
        paintModal();
        const fb2 = modalRoot.querySelector('#cmsg-feedback');
        if (fb2) {
          fb2.innerHTML = `<div class="pending-success-box" style="margin-bottom:10px;padding:10px;"><strong style="color:#047857;">✅ Cô Trang đã nhận được tin nhắn của bạn rồi nhé!</strong></div>`;
        }
      } catch (err) {
        sound.playRetry();
        if (fb) fb.innerHTML = `<div class="form-error" style="margin-bottom:10px;">⚠️ ${escapeHtml(err.message)}</div>`;
        if (btn) {
          btn.disabled = false;
          btn.textContent = '📩 Gửi Cho Cô Trang';
        }
      }
    });
  };
  paintModal();
}

/* ==================== Main Render & Boot ==================== */

function getEffectiveView() {
  if (!state.user) return 'landing';
  if (state.view === 'admin' && state.user.role === 'admin') return 'admin';
  if (state.user.role === 'teacher') return 'teacher';
  if (state.view === 'teacher' && state.user.role === 'admin') return 'teacher';
  if (state.view === 'classroom') return 'classroom';
  if (!getActiveChild() || state.view === 'profiles') return 'profiles';
  return state.view;
}

function refreshFloatingDock() {
  syncContactDock({
    user: state.user,
    view: getEffectiveView(),
    kidLockActive: screenTime.kidLockActive,
    bank: siteConfig.bank,
    onFallbackContact: openLandingContactModal,
  });
}

function renderApp() {
  const root = document.getElementById('app');
  if (!root) return;

  const isLanding = !state.user;
  document.documentElement.classList.toggle('is-landing', isLanding);
  document.body.classList.toggle('is-landing', isLanding);

  if (!state.user) {
    renderLanding(root);
    refreshFloatingDock();
    return;
  }
  destroyAllSliders();
  destroyClassroomTimers();
  if (state.view === 'admin' && state.user.role === 'admin') {
    renderAdminView(root);
    refreshFloatingDock();
    return;
  }
  if (state.user.role === 'teacher' || (state.view === 'teacher' && state.user.role === 'admin')) {
    renderTeacherView(root);
    refreshFloatingDock();
    return;
  }
  if (state.view === 'classroom') {
    renderClassroomView(root);
    refreshFloatingDock();
    return;
  }
  if (!getActiveChild() || state.view === 'profiles') {
    renderProfilesView(root);
    refreshFloatingDock();
    return;
  }
  switch (state.view) {
    case 'hub':
      renderHubView(root);
      break;
    case 'topic':
      renderTopicView(root);
      break;
    case 'play':
      renderPlayView(root);
      break;
    case 'rewards':
      renderRewardsView(root);
      break;
    case 'events':
      renderEventsView(root);
      break;
    case 'dashboard':
      renderDashboardView(root);
      break;
    default:
      renderHubView(root);
  }
  refreshFloatingDock();
}

let _globalSubscriptionsBound = false;

function startReminderWatcher() {
  const child = getActiveChild();
  studyReminder.syncFromServer(child?.id, state.user?.id);
  studyReminder.startScheduler(() => ({
    user: state.user,
    view: state.view,
    child: getActiveChild(),
    showToast,
    onStartStudy: () => navigate(getActiveChild() ? 'hub' : 'profiles'),
  }));
}

async function boot() {
  if (!_globalSubscriptionsBound) {
    _globalSubscriptionsBound = true;
    siteConfig.startAutoSync();
    siteConfig.subscribe(() => {
      // Live instant sync onto 1-screen Cover & open Modals without erasing in-progress inputs!
      if (!state.user || state.view === 'landing') {
        const modalRoot = document.getElementById('modal-root');
        const hasOpenModal = Boolean(modalRoot && modalRoot.firstElementChild);
        const authPanel = document.getElementById('auth-card-panel');
        const inputScopes = [authPanel, modalRoot].filter(Boolean);
        const hasDirtyInput = inputScopes.some((sc) =>
          Array.from(sc.querySelectorAll('input, textarea')).some(
            (el) => el === document.activeElement || (el.type !== 'checkbox' && String(el.value || '').trim().length > 0)
          )
        );

        // Always live-update outside price pills & any open Pricing Modal or plan dropdown
        const lowestPrice = getLowestPlanPriceLabel(siteConfig.plans);
        const heroPriceBtn = document.getElementById('hero-open-pricing-btn');
        if (heroPriceBtn) heroPriceBtn.textContent = `💳 Chỉ từ ${lowestPrice}`;

        const inlinePricingWrap = document.getElementById('landing-inline-pricing-wrap');
        if (inlinePricingWrap) {
          inlinePricingWrap.innerHTML = renderPricingSectionHtml(siteConfig.data, { compact: false });
        }
        const modalPricingWrap = document.getElementById('modal-landing-pricing-wrap');
        if (modalPricingWrap) {
          modalPricingWrap.innerHTML = renderPricingSectionHtml(siteConfig.data, { compact: true });
        }

        const livePlans = (siteConfig.plans || []).filter((p) => p.enabled !== false);
        document.querySelectorAll('#reg-plan').forEach((regSel) => {
          const curVal = regSel.value;
          const trial = siteConfig.trial || {};
          const trialEnabled = Boolean(trial.enabled && Number(trial.days) > 0);
          const trialDays = Number(trial.days || 3);
          regSel.innerHTML = `
            ${trialEnabled ? `<option value="">🎁 Dùng thử miễn phí ${trialDays} ngày</option>` : `<option value="">⏳ Chờ Cô Trang duyệt</option>`}
            ${livePlans
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}">💳 ${escapeHtml(p.name)} — ${escapeHtml(p.price_label)} ${escapeHtml(p.period_label)}</option>`
              )
              .join('')}
          `;
          if (curVal && Array.from(regSel.options).some((o) => o.value === curVal)) {
            regSel.value = curVal;
          }
        });

        if (!hasDirtyInput && !hasOpenModal) {
          renderApp();
        }
      }
      refreshFloatingDock();
    });
    screenTime.subscribe((snap) => {
      const btn = document.getElementById('open-safety-btn');
      if (btn) {
        btn.classList.toggle('is-on', snap.kidLockActive);
        btn.textContent = snap.kidLockActive ? '🔒 Đang khóa' : `⏱️ ${snap.sessionMin}/${snap.sessionLimitMin}p`;
      }
      refreshFloatingDock();
    });
    appUpdater.startAutoCheck();
    appUpdater.subscribe((snap) => {
      // Reconcile cached event releases with fresh updater releases
      if (Array.isArray(snap.releases) && snap.releases.length > 0 && state.eventsData) {
        const readMap = new Map(
          (state.eventsData.releases || []).map((r) => [r.version, r.is_read])
        );
        state.eventsData.releases = snap.releases.map((r) => ({
          ...r,
          is_read: readMap.has(r.version) ? readMap.get(r.version) : r.is_read,
        }));
      }

      const btn = document.getElementById('topbar-update-btn');
      if (btn) {
        btn.classList.toggle('has-update', snap.hasUpdate);
        btn.innerHTML = `🔄 <span>${snap.hasUpdate ? `Cập nhật ${escapeHtml(snap.latestVersion)}` : 'Cập nhật'}</span>${snap.hasUpdate ? '<span class="upd-dot" aria-hidden="true"></span>' : ''}`;
      }
      const heroUpd = document.getElementById('hero-open-update-btn');
      if (heroUpd) {
        heroUpd.textContent = snap.hasUpdate ? `🚀 ${snap.latestVersion}` : `🔄 ${snap.latestVersion}`;
      }
      const settingsUpd = document.getElementById('open-update-center-btn');
      if (settingsUpd) {
        settingsUpd.classList.toggle('is-on', snap.hasUpdate);
        settingsUpd.innerHTML = `<span>🔄</span>${snap.hasUpdate ? `Cập nhật mới (${escapeHtml(snap.latestVersion)})` : `Cập nhật (${escapeHtml(snap.installedVersion)})`}`;
      }
      const bellBar = document.getElementById('bell-update-bar');
      if (bellBar) {
        bellBar.classList.toggle('has-new', snap.hasUpdate);
        const bellLbl = document.getElementById('bell-update-label');
        if (bellLbl) {
          bellLbl.style.color = snap.hasUpdate ? '#BE123C' : '#065F46';
          bellLbl.textContent = snap.hasUpdate
            ? `🚀 Có bản mới ${snap.latestVersion}!`
            : `✅ Bản ${snap.latestVersion} (${snap.totalGames} trò)`;
        }
        const bellBtn = document.getElementById('bell-update-now-btn');
        if (bellBtn) {
          bellBtn.classList.toggle('btn-coral', snap.hasUpdate);
          bellBtn.classList.toggle('btn-primary', !snap.hasUpdate);
        }
      }
      const bellRelList = document.getElementById('bell-releases-list');
      if (bellRelList && Array.isArray(snap.releases) && snap.releases.length > 0) {
        const recent = (state.eventsData?.releases || snap.releases).slice(0, 2);
        bellRelList.innerHTML = recent
          .map(
            (rel) => `
              <button type="button" class="bell-popover-item ${rel.is_read === false ? 'unread' : ''}" data-bell-open-update="1">
                <span style="font-size:1.25rem;flex-shrink:0;">🚀</span>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;font-size:0.84rem;color:var(--ink-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    <span class="bell-ver-pill">${escapeHtml(rel.version)}</span> ${escapeHtml(rel.title)}
                  </div>
                  <div style="font-size:0.74rem;color:var(--ink-500);font-weight:700;">
                    📅 ${formatDateVN(rel.released_at)} • 🎮 ${Number(rel.total_games || 260)} trò ${rel.is_read === false ? '• 🔵 Mới' : ''}
                  </div>
                </div>
              </button>`
          )
          .join('');
        bellRelList.querySelectorAll('[data-bell-open-update]').forEach((b) => {
          b.addEventListener('click', () => {
            sound.playTap();
            state.bellOpen = false;
            const pop = document.getElementById('bell-popover');
            if (pop) pop.style.display = 'none';
            openUpdateCenterModal({
              showToast,
              isLoggedIn: Boolean(state.user),
              onAfterRead: (evData) => {
                if (evData) state.eventsData = evData;
                const badge = document.getElementById('bell-unread-badge');
                const unread = state.eventsData?.unread_count || 0;
                if (badge) {
                  badge.textContent = unread > 9 ? '9+' : unread > 0 ? String(unread) : '';
                  badge.style.display = unread > 0 ? 'grid' : 'none';
                }
              },
            });
          });
        });
      }
      // Keep global update strip synchronized when a new version is discovered live
      const existingStrip = document.getElementById('global-update-strip');
      if (state.user && snap.hasUpdate) {
        const stripHtml = `<span>🚀 <strong>Có bản mới ${escapeHtml(snap.latestVersion)}</strong> — ${escapeHtml(snap.latestRelease?.title || 'Có trò chơi & tính năng mới cho bé!')}</span><button type="button" class="btn btn-coral btn-sm" id="strip-apply-update-btn">🔄 Cập nhật ngay</button>`;
        if (existingStrip) {
          existingStrip.innerHTML = stripHtml;
        } else {
          const topbar = document.querySelector('header.topbar');
          if (topbar) {
            const div = document.createElement('div');
            div.className = 'update-avail-strip hide-in-kid-lock';
            div.id = 'global-update-strip';
            div.innerHTML = stripHtml;
            topbar.insertAdjacentElement('afterend', div);
          }
        }
        document.getElementById('strip-apply-update-btn')?.addEventListener('click', () => {
          sound.playTap();
          appUpdater.applyUpdate({ showToast, force: true, markLoggedInRead: Boolean(state.user) });
        });
      } else if (existingStrip && !snap.hasUpdate) {
        existingStrip.remove();
      }
    });
  }
  await Promise.all([siteConfig.load(), siteMedia.load()]);
  try {
    const me = await api.me();
    if (me.authenticated && me.user) {
      state.user = me.user;
      siteMedia.applyBackground(state.user);
      if (me.locked) {
        state.children = [];
        state.view = 'landing';
        renderApp();
        openLockedPaywall(me.access_state || 'trial_expired', me.checkout_token || '', state.user);
        return;
      }
      state.lockedState = null;
      state.children = me.children || [];
      await Promise.all([refreshAdminPendingCount(), refreshEventsData()]);
      startEventsPolling();
      const active = getActiveChild();
      if (state.user.role === 'teacher') {
        state.view = 'teacher';
      } else if (active) {
        state.activeChildId = active.id;
        await loadChildDashboard(active.id);
        state.view = 'hub';
      } else if (state.user.role === 'admin') {
        state.view = 'admin';
      } else {
        state.view = 'profiles';
      }
      startReminderWatcher();
    } else {
      siteMedia.applyBackground(null);
      state.view = 'landing';
    }
  } catch {
    siteMedia.applyBackground(null);
    state.view = 'landing';
  }
  renderApp();
}

let deferredInstallPrompt = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

function detectInstallPlatform() {
  const ua = (navigator.userAgent || '').toLowerCase();
  const isTouchMac = /macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  if (/iphone|ipod/.test(ua)) return 'ios';
  if (/ipad/.test(ua) || isTouchMac) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/win/.test(ua)) return 'windows';
  if (/mac/.test(ua)) return 'mac';
  return 'other';
}

function openInstallAppModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const plat = detectInstallPlatform();
  const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true;
  const brandTitle = siteConfig.brand?.site_title || 'Vuihoccungcon';
  const teacherName = siteConfig.brand?.teacher_name || 'Cô Trang';
  const platLabel = {
    ios: 'iPhone / iPad',
    android: 'Điện thoại / Máy tính bảng Android',
    mac: 'Máy tính MacBook (macOS)',
    windows: 'Máy tính Windows 10 / 11',
    other: 'Thiết bị của bạn',
  }[plat];

  const PLATFORMS = [
    {
      id: 'ios',
      ico: '🍎',
      short: 'iPhone / iPad',
      title: 'iPhone & iPad (iOS / iPadOS)',
      badge: 'File cài Apple • Safari',
      accent: 'ih-accent-sky',
      steps: [
        { ico: '🧭', title: 'Mở bằng Safari', desc: 'Bấm nút tải hồ sơ Apple bên dưới (hoặc nút Chia sẻ ⬆️ trên Safari).' },
        { ico: '✅', title: 'Chọn “Cho phép”', desc: 'Xác nhận tải hồ sơ chính chủ Vuihoccungcon về máy trong 2 giây.' },
        { ico: '📱', title: 'Cài vào màn hình chính', desc: 'Mở Cài đặt → Đã tải về hồ sơ → Cài đặt để hiện biểu tượng App.' },
      ],
      ctaType: 'link',
      href: '/downloads/Vuihoccungcon-iPhone-iPad.mobileconfig',
      download: 'Vuihoccungcon-iPhone-iPad.mobileconfig',
      ctaText: 'Tải File Cài iPhone / iPad (.mobileconfig)',
      tip: '💡 Mẹo siêu nhanh 2 chạm trên Safari: bấm Chia sẻ (⬆️) → Thêm vào MH chính.',
    },
    {
      id: 'android',
      ico: '🤖',
      short: 'Android',
      title: 'Điện Thoại & Máy Tính Bảng Android',
      badge: 'WebAPK chính chủ • Chrome',
      accent: 'ih-accent-emerald',
      steps: [
        { ico: '🌐', title: 'Mở Google Chrome', desc: 'Truy cập vuihoccungcon.ap.vn trên trình duyệt Chrome.' },
        { ico: '⚡', title: 'Bấm Cài App Ngay', desc: 'Nhấn nút xanh bên dưới (hoặc dấu ⋮ góc phải → Cài đặt ứng dụng).' },
        { ico: '🚀', title: 'Học toàn màn hình', desc: 'Biểu tượng hiện ngay màn hình chính, chạy siêu mượt không thanh địa chỉ.' },
      ],
      ctaType: 'android',
      ctaText: 'Cài App Android Ngay (1 Chạm)',
      tip: '🛡️ Cài WebAPK chính chủ qua Chrome — không cần bật nguồn không xác định!',
    },
    {
      id: 'mac',
      ico: '💻',
      short: 'MacBook',
      title: 'Máy Tính MacBook / iMac (macOS)',
      badge: 'Ứng dụng Mac gốc • ~1MB',
      accent: 'ih-accent-indigo',
      steps: [
        { ico: '📦', title: 'Tải bộ cài Mac (.zip)', desc: 'Nhấn nút bên dưới để tải gói Vuihoccungcon-Mac.zip (~1MB).' },
        { ico: '📂', title: 'Kéo vào Applications', desc: 'Mở file giải nén và kéo biểu tượng Vuihoccungcon.app vào Applications.' },
        { ico: '🎥', title: 'Mở App độc lập', desc: 'Lần đầu chuột phải → Mở (Open), hỗ trợ sẵn Camera nghiêng đầu & 6 giọng AI.' },
      ],
      ctaType: 'link',
      href: '/downloads/Vuihoccungcon-Mac.zip',
      download: 'Vuihoccungcon-Mac.zip',
      ctaText: 'Tải App MacBook (.zip • ~1MB)',
      tip: '✨ Có icon riêng trên thanh Dock, mở cửa sổ học độc lập cực mượt.',
    },
    {
      id: 'windows',
      ico: '🪟',
      short: 'Windows',
      title: 'Máy Tính Windows 10 / 11',
      badge: 'Bộ cài 1 chạm • 61KB',
      accent: 'ih-accent-blue',
      steps: [
        { ico: '⬇️', title: 'Tải gói Windows (.zip)', desc: 'Tải file siêu nhẹ 61KB, sạch 100% không dính cảnh báo virus.' },
        { ico: '🖱️', title: 'Nhấp đúp file cài đặt', desc: 'Giải nén rồi chạy file Cai-Dat-Vuihoccungcon.bat trong thư mục.' },
        { ico: '🖥️', title: 'Xong trong 3 giây', desc: 'Tự động tạo biểu tượng Vuihoccungcon trên Desktop & Start Menu!' },
      ],
      ctaType: 'link',
      href: '/downloads/Vuihoccungcon-Windows.zip',
      download: 'Vuihoccungcon-Windows.zip',
      ctaText: 'Tải Bộ Cài Windows (.zip • 61KB)',
      tip: '🎯 Hỗ trợ sẵn chuột, bàn phím và Camera laptop nghiêng đầu cho bé.',
    },
  ];

  let activeTab = PLATFORMS.some((p) => p.id === plat) ? plat : 'ios';

  if (typeof window.__vhccInstallEscCleanup === 'function') {
    window.__vhccInstallEscCleanup();
  }
  const onKeyDown = (e) => {
    if (!document.getElementById('install-app-bg')) {
      document.removeEventListener('keydown', onKeyDown);
      window.__vhccInstallEscCleanup = null;
      return;
    }
    if (e.key === 'Escape') close();
  };
  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    window.__vhccInstallEscCleanup = null;
    modalRoot.innerHTML = '';
  };
  window.__vhccInstallEscCleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
    window.__vhccInstallEscCleanup = null;
  };
  document.addEventListener('keydown', onKeyDown);

  const triggerPwaInstall = async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice?.outcome === 'accepted') {
          showToast(`🎉 Đang cài đặt biểu tượng ${brandTitle} lên thiết bị của bạn!`, 'success');
          close();
          return;
        }
      } catch {}
    }
    showToast('📱 Trên Chrome Android: bấm dấu ⋮ góc phải → chọn "Cài đặt ứng dụng" (hoặc "Thêm vào màn hình chính")!', 'info');
  };

  const renderStage = (id) => {
    const p = PLATFORMS.find((item) => item.id === id) || PLATFORMS[0];
    return `
      <div class="ih-stage ${p.accent}">
        <div class="ih-stage-head">
          <div class="ih-stage-title">
            <span class="ih-stage-ico" aria-hidden="true">${p.ico}</span>
            <div>
              <h3>${escapeHtml(p.title)}</h3>
              <span class="ih-stage-badge">${escapeHtml(p.badge)}</span>
            </div>
          </div>
          ${p.id === plat ? '<span class="ih-yours-pill">✨ Phù hợp máy của bạn</span>' : ''}
        </div>
        <div class="ih-steps">
          ${p.steps
            .map(
              (s, i) => `
              <div class="ih-step-card">
                <div class="ih-step-top">
                  <span class="ih-step-num">${i + 1}</span>
                  <span class="ih-step-ico" aria-hidden="true">${s.ico}</span>
                </div>
                <strong>${escapeHtml(s.title)}</strong>
                <p>${escapeHtml(s.desc)}</p>
              </div>`
            )
            .join('')}
        </div>
        <div class="ih-stage-foot">
          ${
            p.ctaType === 'link'
              ? `<a class="app-dl-pill ih-primary-cta" href="${escapeHtml(p.href)}" download="${escapeHtml(p.download)}">
                  ${renderDownloadAppIconSvg(19)}<span>${escapeHtml(p.ctaText)}</span>
                 </a>`
              : `<button type="button" class="app-dl-pill ih-primary-cta" id="btn-android-install">
                  ${renderDownloadAppIconSvg(19)}<span>${escapeHtml(p.ctaText)}</span>
                 </button>`
          }
          <p class="ih-tip">${escapeHtml(p.tip)}</p>
        </div>
      </div>
    `;
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="install-app-bg">
      <div class="modal-box ih-modal" role="dialog" aria-modal="true" aria-label="Tải và cài đặt ứng dụng ${escapeHtml(brandTitle)}">
        <button type="button" class="modal-close" id="install-app-close" aria-label="Đóng">×</button>

        <div class="ih-hero">
          <div class="ih-app-icon-wrap">
            <img src="/icons/icon-192.png" alt="${escapeHtml(brandTitle)}" class="ih-app-icon" />
            <span class="ih-verified" title="Ứng dụng chính chủ" aria-hidden="true">✓</span>
          </div>
          <div class="ih-hero-info">
            <span class="ih-kicker">✨ ỨNG DỤNG HỌC TẬP CHÍNH CHỦ</span>
            <h2>Tải App ${escapeHtml(brandTitle)}</h2>
            <p class="ih-hero-sub">Học cùng ${escapeHtml(teacherName)} • 260 Trò Chơi • 6 Giọng AI dịu dàng</p>
            <div class="ih-trust-chips">
              <span>⭐ 5.0</span>
              <span>🆓 Miễn phí tải</span>
              <span>🛡️ Không quảng cáo</span>
              <span>⚡ Mở 0.3 giây</span>
            </div>
          </div>
        </div>

        <div class="ih-device-bar">
          <span>📍 Đang mở trên: <strong>${escapeHtml(platLabel)}</strong></span>
          <span class="ih-device-status ${isStandalone ? 'is-ok' : ''}">${isStandalone ? '✅ Đã cài sẵn App!' : '✅ Hỗ trợ đủ 5 nền tảng'}</span>
        </div>

        ${
          deferredInstallPrompt
            ? `<div class="ih-oneclick-banner">
                <div>
                  <strong>⚡ Cài trực tiếp 1 chạm cho ${escapeHtml(platLabel)}</strong>
                  <span>Đặt biểu tượng ${escapeHtml(brandTitle)} ngay màn hình chính, chạy mượt như App gốc!</span>
                </div>
                <button type="button" class="app-dl-pill ih-oneclick-btn" id="btn-pwa-install-now">
                  ${renderDownloadAppIconSvg(17)}<span>Cài App Ngay</span>
                </button>
              </div>`
            : ''
        }

        <div class="ih-tabs" role="tablist" aria-label="Chọn nền tảng cài đặt">
          ${PLATFORMS.map(
            (p) => `
            <button type="button" role="tab" class="ih-tab ${p.id === activeTab ? 'is-active' : ''}" data-ih-tab="${p.id}" aria-selected="${p.id === activeTab ? 'true' : 'false'}">
              <span class="ih-tab-ico" aria-hidden="true">${p.ico}</span>
              <span>${escapeHtml(p.short)}</span>
              ${p.id === plat ? '<em class="ih-tab-dot" title="Thiết bị của bạn"></em>' : ''}
            </button>`
          ).join('')}
        </div>

        <div id="ih-stage-slot">${renderStage(activeTab)}</div>

        <div class="ih-quick-all">
          <span class="ih-qa-label">Tải nhanh:</span>
          <a href="/downloads/Vuihoccungcon-iPhone-iPad.mobileconfig" download="Vuihoccungcon-iPhone-iPad.mobileconfig" class="ih-qa-chip">🍎 iOS</a>
          <a href="/downloads/Vuihoccungcon-Mac.zip" download="Vuihoccungcon-Mac.zip" class="ih-qa-chip">💻 Mac</a>
          <a href="/downloads/Vuihoccungcon-Windows.zip" download="Vuihoccungcon-Windows.zip" class="ih-qa-chip">🪟 Windows</a>
          <button type="button" class="ih-qa-chip" id="ih-qa-android">🤖 Android</button>
        </div>
      </div>
    </div>
  `;

  const bindStageEvents = () => {
    modalRoot.querySelector('#btn-android-install')?.addEventListener('click', () => {
      sound.playTap();
      triggerPwaInstall();
    });
  };
  bindStageEvents();

  modalRoot.querySelectorAll('[data-ih-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const next = tabBtn.dataset.ihTab;
      if (!next || next === activeTab) return;
      sound.playTap();
      activeTab = next;
      modalRoot.querySelectorAll('[data-ih-tab]').forEach((b) => {
        const on = b.dataset.ihTab === activeTab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      const slot = modalRoot.querySelector('#ih-stage-slot');
      if (slot) {
        slot.innerHTML = renderStage(activeTab);
        bindStageEvents();
      }
    });
  });

  modalRoot.querySelector('#install-app-close')?.addEventListener('click', close);
  modalRoot.querySelector('#install-app-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'install-app-bg') close();
  });
  modalRoot.querySelector('#btn-pwa-install-now')?.addEventListener('click', () => {
    sound.playTap();
    triggerPwaInstall();
  });
  modalRoot.querySelector('#ih-qa-android')?.addEventListener('click', () => {
    sound.playTap();
    triggerPwaInstall();
  });
}

boot();
