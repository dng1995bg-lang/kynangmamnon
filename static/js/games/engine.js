/**
 * Hands-Free 2-Choice Head-Tilt Game Runner ("Cô Trang" Edition).
 *
 * Designed specifically for 4-5yo preschoolers who MUST NOT touch the laptop:
 * - Strictly 2 giant answer cards: LEFT (Nghiêng Trái ⬅️) vs RIGHT (Nghiêng Phải ➡️)
 * - Live mirrored webcam oval right between the 2 cards + real-time tilt meter
 * - 900 ms dwell-to-confirm bar/ring with smooth decay
 * - Mandatory 600 ms center-return cooldown between rounds
 * - Auto-narration by Cô Trang (question + left/right options + gentle hints + idle reminders)
 * - Full keyboard (← / →) and tap/click fallback when webcam is off or unavailable
 */

import { sound, randomPraise } from '../audio.js';
import { COACH_LINES, TEACHER_NAME, pickCoachLine, stripLangTags } from '../coach-lines.js';
import { cameraTilt } from '../camera-tilt.js';
import { confetti, showAnswerFx } from '../confetti.js';
import { renderTeacherSvg } from '../svg-art.js';
import { escapeHtml } from '../curriculum.js';
import { bindSafeTap } from './touch_common.js';

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function buildNumberChoices(correct, min = 1, max = 10, count = 2) {
  const set = new Set([correct]);
  const pool = [];
  for (let n = min; n <= max; n++) {
    if (n !== correct) pool.push(n);
  }
  const shuffled = shuffle(pool);
  while (set.size < count && shuffled.length > 0) {
    set.add(shuffled.pop());
  }
  return shuffle(Array.from(set));
}

/**
 * Helper to create a randomized Left/Right 2-choice pair.
 * @param {{visual: string, label?: string, speak?: string}} correctItem
 * @param {{visual: string, label?: string, speak?: string}} wrongItem
 */
export function buildTwoChoice(correctItem, wrongItem, extraWrongs = []) {
  const putLeft = Math.random() < 0.5;
  return {
    leftChoice: putLeft ? correctItem : wrongItem,
    rightChoice: putLeft ? wrongItem : correctItem,
    correctSide: putLeft ? 'left' : 'right',
    // Bé 4–5 tuổi chơi chế độ 4 đáp án: thêm 2 đáp án sai (bé 2–3 tuổi vẫn chỉ thấy 2 thẻ trái/phải)
    extraChoices: (extraWrongs || []).filter(Boolean).slice(0, 2),
  };
}

/** Lấy n số khác nhau trong [min, max], khác các số trong `exclude`, ưu tiên số gần `near`. */
export function pickDistinctNumbers(exclude, n = 2, min = 0, max = 10, near = null) {
  const ex = new Set((Array.isArray(exclude) ? exclude : [exclude]).map(Number));
  const pool = [];
  for (let v = min; v <= max; v++) if (!ex.has(v)) pool.push(v);
  const ordered = near == null ? shuffle(pool) : shuffle(pool).sort((a, b) => Math.abs(a - near) - Math.abs(b - near));
  const top = ordered.slice(0, Math.max(n + 2, n));
  return shuffle(top).slice(0, n);
}

/** Lấy n phần tử khác nhau từ pool, bỏ qua phần tử mà keyFn trùng với các khoá trong exclude. */
export function pickDistinctItems(pool, exclude, n = 2, keyFn = (x) => x) {
  const ex = new Set(
    (Array.isArray(exclude) ? exclude : [exclude]).map((x) => String(x !== null && typeof x === 'object' ? keyFn(x) : x))
  );
  const out = [];
  for (const it of shuffle(pool)) {
    const k = String(keyFn(it));
    if (ex.has(k)) continue;
    ex.add(k);
    out.push(it);
    if (out.length >= n) break;
  }
  return out;
}

const DWELL_MS = 850;
const CENTER_COOLDOWN_MS = 480;
const ROUND_UNLOCK_MS = 650;
const IDLE_FIRST_MS = 16000;
const IDLE_SECOND_MS = 30000;

export class GameSessionRunner {
  constructor(container, config) {
    this.container = container;
    this.game = config.game;
    this.topic = config.topic;
    this.child = config.child;
    this.rounds = config.rounds;
    this.onExit = config.onExit;
    this.onComplete = config.onComplete;
    // Tự chuyển từ trò trước: vào thẳng chế độ (camera / chạm) bé đã chọn lần trước
    this.autoStart = !!config.autoStart;

    this.currentIdx = 0;
    this.score = 0;
    this.firstTryCorrect = 0;
    this.hadMistakeThisRound = false;
    this.missesThisRound = 0;
    this.phase = 'gate'; // gate | intro | listening | cooldown | done
    this.cameraDesired = localStorage.getItem('vtbn_camera_pref') !== '0';

    this.startedAt = Date.now();
    this.playId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `play-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    // Dwell & cooldown trackers
    this.leanSide = 'center';
    this.dwellSide = null;
    this.dwellMs = 0;
    this.lastLeanTick = performance.now();
    this.centerHeldMs = 0;
    this.waitingCenterThen = null;
    this.requireCenterBeforeListen = false;
    this.lastNoFaceSpeakAt = 0;

    this.timers = [];
    this.idleTimers = [];
    this.centerFallbackTimer = null;
    this.introSeq = 0;
    this.destroyed = false;
    this.unsubLean = null;
    this.unsubStatus = null;
    this.keyHandler = null;
    this._tapDisposers = [];
  }

  destroy() {
    this.destroyed = true;
    this._clearAllTimers();
    if (this._tapDisposers) {
      this._tapDisposers.forEach((fn) => {
        try { fn(); } catch {}
      });
      this._tapDisposers = [];
    }
    if (this.unsubLean) this.unsubLean();
    if (this.unsubStatus) this.unsubStatus();
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler);
    sound.setSpeechStateListener(null);
    sound.stopSpeech();
    // Keep camera stream paused cleanly when leaving game stage
    cameraTilt.stop();
  }

  _clearAllTimers() {
    this.timers.forEach((id) => clearTimeout(id));
    this.timers = [];
    if (this.centerFallbackTimer) {
      clearTimeout(this.centerFallbackTimer);
      this.centerFallbackTimer = null;
    }
    this._clearIdleTimers();
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      this.timers = this.timers.filter((t) => t !== id);
      if (!this.destroyed) fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  _clearIdleTimers() {
    this.idleTimers.forEach((id) => clearTimeout(id));
    this.idleTimers = [];
  }

  start() {
    this._bindGlobalControls();
    this._renderStartGate();
  }

  _bindGlobalControls() {
    this.keyHandler = (e) => {
      if (this.destroyed || this.phase !== 'listening') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this._submitSide('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this._submitSide('right');
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    this.unsubLean = cameraTilt.on('lean', (ev) => this._onCameraLean(ev));
    this.unsubStatus = cameraTilt.on('status', (ev) => this._onCameraStatus(ev));
  }

  _renderStartGate() {
    this.phase = 'gate';
    this.container.innerHTML = `
      <div class="tilt-shell anim-pop">
        <div class="game-topbar game-top-mini">
          <button type="button" class="icon-btn-big" id="gate-back-btn" title="Thoát" aria-label="Thoát">🏠</button>
        </div>

        <div class="tilt-start-gate">
          <div style="display:flex;justify-content:center;margin-bottom:12px;">
            <div class="teacher-avatar" style="width:94px;height:94px;">${renderTeacherSvg(82)}</div>
          </div>
          <h1 style="font-size:1.95rem;margin:10px 0 18px;">${escapeHtml(this.game.title)}</h1>

          <div class="gate-big-choices">
            <button type="button" class="gate-choice gate-choice-cam" id="btn-start-with-cam" title="Nghiêng đầu trái / phải để chọn (camera chỉ xử lý trên máy, không gửi đi)">
              <span class="gate-choice-ico">📷</span>
              <span class="gate-choice-txt">Nghiêng đầu</span>
            </button>
            <button type="button" class="gate-choice gate-choice-tap" id="btn-start-no-cam" title="Chạm vào thẻ hoặc bấm phím ← →">
              <span class="gate-choice-ico">👆</span>
              <span class="gate-choice-txt">Chạm tay</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#gate-back-btn').addEventListener('click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });

    this.container.querySelector('#btn-start-with-cam').addEventListener('click', async () => {
      sound.unlockFromGesture();
      sound.playTap();
      this.cameraDesired = true;
      localStorage.setItem('vtbn_camera_pref', '1');
      this.startedAt = Date.now();
      this._mountPlayScaffold();
      const videoEl = this.container.querySelector('#tilt-video');
      const ok = await cameraTilt.start(videoEl);
      if (this.destroyed) return;
      if (ok) {
        this._setFeedback('📷 Giữ đầu thẳng 1 giây để tự căn giữa nhé!', 'hint');
        sound.speakScript(COACH_LINES.calibrateStart, { gentle: true });
        await cameraTilt.calibrate(700);
        if (this.destroyed) return;
        this._setFeedback('✅ Đã căn giữa đầu! Nghiêng, xoay hoặc đưa đầu Trái/Phải để chọn đáp án nhé!', 'ok');
      } else {
        this._setFeedback(`💛 ${COACH_LINES.cameraFallback}`, 'retry');
        await sound.speakScript(COACH_LINES.cameraFallback, { gentle: true });
        if (this.destroyed) return;
      }
      this._startRound();
    });

    this.container.querySelector('#btn-start-no-cam').addEventListener('click', async () => {
      sound.unlockFromGesture();
      sound.playTap();
      this.cameraDesired = false;
      localStorage.setItem('vtbn_camera_pref', '0');
      cameraTilt.stop();
      this.startedAt = Date.now();
      this._mountPlayScaffold();
      this._startRound();
    });

    if (this.autoStart) {
      const pref = localStorage.getItem('vtbn_camera_pref');
      if (pref === '0' || pref === '1') {
        const btn = this.container.querySelector(pref === '1' ? '#btn-start-with-cam' : '#btn-start-no-cam');
        setTimeout(() => {
          if (!this.destroyed && btn?.isConnected) btn.click();
        }, 700);
      }
    }
  }

  _mountPlayScaffold() {
    this.container.innerHTML = `
      <div class="tilt-shell anim-pop">
        <div class="game-topbar game-top-mini">
          <button type="button" class="icon-btn-big" id="game-back-btn" title="Thoát" aria-label="Thoát">🏠</button>
          <div class="game-progress-dots" id="tilt-round-dots"></div>
          <span class="score-pill-big" id="tilt-score-pill">⭐ 0/${this.rounds.length}</span>
        </div>

        <div class="game-board" style="padding:20px 22px;">
          <div class="audio-sync-veil" aria-live="polite"><span class="audio-sync-pill">🎙️ Cô Trang đang mở câu hỏi...</span></div>
          <div class="teacher-bubble">
            <div class="teacher-avatar">${renderTeacherSvg(54)}</div>
            <div style="flex:1;">
              <div class="prompt-text" id="game-prompt-text" style="font-size:clamp(1.2rem,2.2vw,1.5rem);"></div>
            </div>
            <button type="button" class="icon-btn-big" id="btn-speak-prompt" title="Nghe lại" aria-label="Nghe lại">🔊</button>
          </div>

          <div class="tilt-question-stage" id="tilt-question-stage"></div>

          <div class="tilt-choices-arena">
            <button type="button" class="tilt-card left-side" id="tilt-card-left" aria-label="Đáp án bên trái">
              <div class="tilt-direction-pill" aria-label="Nghiêng trái">⬅️</div>
              <div class="tilt-card-visual" id="tilt-left-visual"></div>
              <div class="tilt-card-label" id="tilt-left-label"></div>
              <div class="tilt-dwell-bar" id="tilt-left-bar"></div>
            </button>

            <div class="tilt-camera-hub">
              <div class="camera-oval-frame" id="camera-oval">
                <video id="tilt-video" class="camera-video-mirror ${cameraTilt.flipLR ? 'is-unflipped' : ''}" autoplay muted playsinline></video>
                <canvas id="camera-overlay" class="camera-overlay-canvas" width="264" height="198" aria-hidden="true"></canvas>
                <svg class="camera-guide-ring" viewBox="0 0 264 198" preserveAspectRatio="none" aria-hidden="true">
                  <rect x="4" y="4" width="256" height="190" rx="28" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="6"/>
                  <rect id="camera-dwell-circle" x="4" y="4" width="256" height="190" rx="28" fill="none" stroke="#25C27A" stroke-width="7"
                    stroke-linecap="round" stroke-dasharray="860" stroke-dashoffset="860"/>
                </svg>
              </div>
              <div class="tilt-meter-track" id="tilt-meter-track" title="Thước đo góc nghiêng đầu (Trái - Vùng an toàn Giữa - Phải)">
                <div class="tilt-meter-zone left" id="tilt-zone-left"></div>
                <div class="tilt-meter-zone right" id="tilt-zone-right"></div>
                <div class="tilt-meter-center"></div>
                <div class="tilt-meter-dot" id="tilt-meter-dot"></div>
              </div>
              <div class="camera-status-pill" id="camera-status-pill">
                ${this.cameraDesired ? '📷 ⏳' : '👆'}
              </div>
            </div>

            <button type="button" class="tilt-card right-side" id="tilt-card-right" aria-label="Đáp án bên phải">
              <div class="tilt-direction-pill" aria-label="Nghiêng phải">➡️</div>
              <div class="tilt-card-visual" id="tilt-right-visual"></div>
              <div class="tilt-card-label" id="tilt-right-label"></div>
              <div class="tilt-dwell-bar" id="tilt-right-bar"></div>
            </button>
          </div>

          <div id="game-feedback" class="feedback-banner" aria-live="polite"></div>

          <div class="game-icon-bar">
            <button type="button" class="icon-btn-big icon-btn-hint" id="btn-hint-prompt" title="Gợi ý" aria-label="Gợi ý">💡</button>
            <button type="button" class="icon-btn-big" id="btn-toggle-bgm" title="Nhạc" aria-label="Bật tắt nhạc">${sound.bgmEnabled ? '🎵' : '🔇'}</button>
            <button type="button" class="icon-btn-big" id="btn-cam-tools" title="Chỉnh camera (cho bố mẹ)" aria-label="Chỉnh camera" aria-expanded="false">⚙️</button>
          </div>
          <div class="cam-tools-row" id="cam-tools-row" hidden>
            <button type="button" class="btn btn-primary btn-sm" id="btn-recalibrate" title="Giữ đầu thẳng rồi bấm để đặt lại tâm giữa ngay">⚖️ Căn giữa</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-aim-mode" title="Chọn chế độ chống nhầm xoay mặt">🎯 ${cameraTilt.aimMode === 'tilt' ? 'Nghiêng chuẩn' : 'Nghiêng+Xoay'}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-sensitivity" title="Đổi độ nhạy nghiêng đầu">🎚️ ${cameraTilt.getSensitivityLabel()}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-flip-cam" title="Đảo chiều Trái/Phải nếu camera bị ngược">🔄 Đảo</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-toggle-cam">📷 Camera</button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#game-back-btn').addEventListener('click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });

    this.container.querySelector('#btn-cam-tools')?.addEventListener('click', (e) => {
      sound.playTap();
      const row = this.container.querySelector('#cam-tools-row');
      if (!row) return;
      row.hidden = !row.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!row.hidden));
    });

    this._tapDisposers.push(
      bindSafeTap(this.container.querySelector('#tilt-card-left'), () => {
        sound.unlockFromGesture();
        if (this.phase === 'listening') this._submitSide('left');
      }),
      bindSafeTap(this.container.querySelector('#tilt-card-right'), () => {
        sound.unlockFromGesture();
        if (this.phase === 'listening') this._submitSide('right');
      })
    );

    this.container.querySelector('#btn-speak-prompt').addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      const round = this.rounds[this.currentIdx];
      if (round) this._speakRoundPrompt(round, true);
    });
    const speakBtn = this.container.querySelector('#btn-speak-prompt');
    sound.setSpeechStateListener((st) => {
      if (!speakBtn || !speakBtn.isConnected) return;
      speakBtn.classList.toggle('is-speaking', st === 'playing');
      speakBtn.classList.toggle('is-loading', st === 'loading');
      speakBtn.textContent = st === 'loading' ? '⏳' : st === 'blocked' ? '🔇' : '🔊';
    });
    sound.warmCoreClips();

    this.container.querySelector('#btn-hint-prompt').addEventListener('click', () => {
      sound.playTap();
      const round = this.rounds[this.currentIdx];
      if (!round) return;
      const hintMsg = round.hint || 'Bé nhìn thật kỹ hai hình bên trái và bên phải cùng cô Trang nhé!';
      this._setFeedback(`💡 ${hintMsg}`, 'hint');
      sound.speakScript(hintMsg, { force: true, gentle: true });
      if (typeof round.onHint === 'function') {
        round.onHint(this.container.querySelector('#tilt-question-stage'));
      }
    });

    this.container.querySelector('#btn-recalibrate').addEventListener('click', async () => {
      sound.playTap();
      if (!cameraTilt.running || this.phase === 'done' || cameraTilt.calibrating) return;
      const prevPhase = this.phase;
      const lockDuringCal = prevPhase === 'listening' || prevPhase === 'intro';
      if (lockDuringCal) this.phase = 'cooldown';
      this._resetDwellVisuals();
      this._updateCameraPill('🎯 ⏳', 'warn');
      this._setFeedback('🎯 Ngồi thẳng nhé!', 'hint');
      await cameraTilt.calibrate(600);
      if (!this.destroyed) {
        if (cameraTilt.running) {
          sound.playLockChoice();
          this._updateCameraPill('🟢 ⬅️ ➡️', 'ok');
          this._setFeedback(`✅ ${COACH_LINES.calibrateDone}`, 'ok');
        }
        if (lockDuringCal && this.phase === 'cooldown') {
          this.phase = 'listening';
          this.lastLeanTick = performance.now();
          const round = this.rounds[this.currentIdx];
          if (round) this._armIdleReminders(round);
        }
      }
    });

    this.container.querySelector('#btn-aim-mode').addEventListener('click', (e) => {
      sound.playTap();
      const mode = cameraTilt.toggleAimMode();
      e.currentTarget.textContent = `🎯 ${mode === 'tilt' ? 'Nghiêng chuẩn' : 'Nghiêng+Xoay'}`;
      this._setFeedback(
        mode === 'tilt'
          ? '🎯 Đã bật Nghiêng đầu chuẩn — bé ngoái nhìn bố mẹ sẽ KHÔNG bị chọn nhầm!'
          : '🎯 Đã bật Nghiêng + Xoay đầu tự do — xoay mặt hay nghiêng đầu đều chọn được!',
        'hint'
      );
    });

    this.container.querySelector('#btn-sensitivity').addEventListener('click', (e) => {
      sound.playTap();
      cameraTilt.cycleSensitivity();
      const label = cameraTilt.getSensitivityLabel();
      e.currentTarget.textContent = `🎚️ ${label}`;
      this._setFeedback(`🎚️ Độ nhạy camera: ${label}`, 'hint');
    });

    this.container.querySelector('#btn-toggle-bgm').addEventListener('click', (e) => {
      sound.playTap();
      const on = sound.toggleBgm();
      e.currentTarget.textContent = on ? '🎵' : '🔇';
    });

    this.container.querySelector('#btn-flip-cam').addEventListener('click', () => {
      sound.playTap();
      const flipped = cameraTilt.toggleFlipLR();
      const videoEl = this.container.querySelector('#tilt-video');
      if (videoEl) videoEl.classList.toggle('is-unflipped', flipped);
      this._resetDwellVisuals();
      this._setFeedback(
        flipped ? '🔄 Đã đảo chiều Trái ↔ Phải của camera!' : '🔄 Đã khôi phục chiều gương chuẩn của camera!',
        'hint'
      );
    });

    this.container.querySelector('#btn-toggle-cam').addEventListener('click', async () => {
      sound.playTap();
      if (this.phase === 'done') return;
      if (cameraTilt.running || cameraTilt.status === 'starting') {
        cameraTilt.stop();
        this.cameraDesired = false;
        localStorage.setItem('vtbn_camera_pref', '0');
        this.requireCenterBeforeListen = false;
        this._resetDwellVisuals();
        this._clearOverlayCanvas();
        const dot = this.container.querySelector('#tilt-meter-dot');
        if (dot) dot.style.left = '50%';
        this._updateCameraPill('👆', '');
      } else {
        this.cameraDesired = true;
        localStorage.setItem('vtbn_camera_pref', '1');
        const videoEl = this.container.querySelector('#tilt-video');
        const ok = await cameraTilt.start(videoEl);
        if (ok && !this.destroyed && cameraTilt.running) {
          this._updateCameraPill('🎯 ⏳', 'warn');
          await cameraTilt.calibrate(650);
          if (!this.destroyed && cameraTilt.running) this._updateCameraPill('🟢 ⬅️ ➡️', 'ok');
        } else if (!ok && !this.destroyed) {
          this._updateCameraPill('⚠️ Không mở được camera', 'warn');
        }
      }
    });
  }

  _updateHeaderProgress() {
    const dots = this.container.querySelector('#tilt-round-dots');
    const pill = this.container.querySelector('#tilt-score-pill');
    if (dots) {
      dots.innerHTML = this.rounds
        .map((_, i) => {
          const cls = i < this.currentIdx ? 'done' : i === this.currentIdx ? 'current' : '';
          return `<div class="round-dot ${cls}">${i < this.currentIdx ? '✓' : i + 1}</div>`;
        })
        .join('');
    }
    if (pill) {
      pill.textContent = `⭐ ${this.score}/${this.rounds.length}`;
    }
  }

  _setFeedback(msg, kind = 'ok') {
    const el = this.container.querySelector('#game-feedback');
    if (!el) return;
    if (!msg) {
      el.className = 'feedback-banner';
      el.textContent = '';
      return;
    }
    el.className = `feedback-banner visible ${kind}`;
    el.textContent = stripLangTags(msg);
  }

  _updateCameraPill(text, tone = '') {
    const pill = this.container.querySelector('#camera-status-pill');
    if (!pill) return;
    pill.className = `camera-status-pill ${tone}`;
    pill.textContent = text;
  }

  _clearOverlayCanvas() {
    const cv = this.container.querySelector('#camera-overlay');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
  }

  _drawOverlay(overlay, side, faceFound, calibrating) {
    const cv = this.container.querySelector('#camera-overlay');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const W = cv.width;
    const H = cv.height;
    ctx.clearRect(0, 0, W, H);

    // Draw subtle vertical center guide line at exact calibrated neutral X
    const cxRaw = overlay && Number.isFinite(overlay.centerX) ? overlay.centerX : 0.5;
    const cx = Math.max(0.08, Math.min(0.92, cxRaw)) * W;
    ctx.save();
    ctx.strokeStyle = calibrating ? 'rgba(255, 209, 102, 0.9)' : 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(cx, 16);
    ctx.lineTo(cx, H - 16);
    ctx.stroke();
    ctx.setLineDash([]);

    if (faceFound && overlay) {
      // Optional eye-tilt line when MediaPipe landmarks are active
      if (Number.isFinite(overlay.eyeLx) && Number.isFinite(overlay.eyeRx)) {
        ctx.strokeStyle = side === 'left' ? '#5BC0FF' : side === 'right' ? '#FF7DB6' : '#4ADE80';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(overlay.eyeLx * W, overlay.eyeLy * H);
        ctx.lineTo(overlay.eyeRx * W, overlay.eyeRy * H);
        ctx.stroke();
      }

      // Live tracking bead on nose / head center (only when inside visible circle bounds)
      if (overlay.noseX >= -0.05 && overlay.noseX <= 1.05 && overlay.noseY >= -0.05 && overlay.noseY <= 1.05) {
        const nx = overlay.noseX * W;
        const ny = overlay.noseY * H;
        ctx.fillStyle = side === 'left' ? '#2E9BFF' : side === 'right' ? '#FF5DA2' : '#25C27A';
        ctx.beginPath();
        ctx.arc(nx, ny, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _resetDwellVisuals() {
    this.dwellSide = null;
    this.dwellMs = 0;
    const lCard = this.container.querySelector('#tilt-card-left');
    const rCard = this.container.querySelector('#tilt-card-right');
    const lBar = this.container.querySelector('#tilt-left-bar');
    const rBar = this.container.querySelector('#tilt-right-bar');
    const ring = this.container.querySelector('#camera-dwell-circle');
    if (lCard) lCard.classList.remove('is-leaning', 'is-aiming');
    if (rCard) rCard.classList.remove('is-leaning', 'is-aiming');
    if (lBar) lBar.style.width = '0%';
    if (rBar) rBar.style.width = '0%';
    if (ring) ring.style.strokeDashoffset = '860';
  }

  async _startRound() {
    if (this.destroyed) return;
    this._clearIdleTimers();
    this._resetDwellVisuals();

    if (this.currentIdx >= this.rounds.length) {
      this.phase = 'done';
      const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
      sound.playVictory();
      confetti.burst(115);
      const flowersEst = this.firstTryCorrect / this.rounds.length >= 0.8 ? 3 : 2;
      sound.speakPraise(COACH_LINES.victory(this.child.name, flowersEst));
      cameraTilt.stop();
      this.onComplete({
        playId: this.playId,
        score: this.score,
        total: this.rounds.length,
        firstTryCorrect: this.firstTryCorrect,
        durationSec,
      });
      return;
    }

    const round = this.rounds[this.currentIdx];
    this.hadMistakeThisRound = false;
    this.missesThisRound = 0;
    this.phase = 'intro';
    this._updateHeaderProgress();
    this._setFeedback('', 'ok');

    const myIntro = ++this.introSeq;
    const speakText = round.speakPrompt || round.prompt;
    const boardEl = this.container.querySelector('.game-board');
    let prepState = 'ready';
    if (speakText && !sound.hasReadySpeech([speakText])) {
      boardEl?.classList.add('is-audio-syncing');
      prepState = await sound.prepareSpeech([speakText], { maxWaitMs: 1800 });
      if (this.destroyed || myIntro !== this.introSeq) {
        boardEl?.classList.remove('is-audio-syncing');
        return;
      }
    }

    // Render prompt & central visual stage
    const promptEl = this.container.querySelector('#game-prompt-text');
    const stageEl = this.container.querySelector('#tilt-question-stage');
    if (promptEl) promptEl.textContent = stripLangTags(round.prompt);
    if (stageEl) {
      stageEl.dataset.roundToken = String(myIntro);
      stageEl.innerHTML = '';
      if (typeof round.renderQuestion === 'function') {
        stageEl.style.display = 'flex';
        round.renderQuestion(stageEl, myIntro);
      } else if (round.questionHtml) {
        stageEl.style.display = 'flex';
        stageEl.innerHTML = round.questionHtml;
      } else {
        stageEl.style.display = 'none';
      }
    }

    // Render strictly 2 big choices (LEFT vs RIGHT)
    const lCard = this.container.querySelector('#tilt-card-left');
    const rCard = this.container.querySelector('#tilt-card-right');
    lCard.className = 'tilt-card left-side';
    rCard.className = 'tilt-card right-side';
    const unlockDelay = Number(round.unlockDelayMs) > ROUND_UNLOCK_MS ? Number(round.unlockDelayMs) : ROUND_UNLOCK_MS;
    const deferLock = unlockDelay > ROUND_UNLOCK_MS;
    lCard.disabled = deferLock;
    rCard.disabled = deferLock;

    this.container.querySelector('#tilt-left-visual').innerHTML = round.leftChoice.visual || '';
    this.container.querySelector('#tilt-left-label').textContent = stripLangTags(round.leftChoice.label || '');
    this.container.querySelector('#tilt-right-visual').innerHTML = round.rightChoice.visual || '';
    this.container.querySelector('#tilt-right-label').textContent = stripLangTags(round.rightChoice.label || '');

    // Bật bảng câu hỏi và đọc câu hỏi Cô Trang cùng lúc (0ms) + nạp trước câu kế tiếp ngay khi bắt đầu phát
    boardEl?.classList.remove('is-audio-syncing');
    const nextRound = this.rounds[this.currentIdx + 1];
    const nextText = nextRound ? nextRound.speakPrompt || nextRound.prompt : '';
    let prefetchedNext = false;
    const triggerNextPrefetch = () => {
      if (prefetchedNext || !nextText || this.destroyed || myIntro !== this.introSeq) return;
      prefetchedNext = true;
      sound.prefetch([nextText], { gentle: false });
    };
    if (sound.voiceEnabled && prepState !== 'cancelled') {
      const roundPromptPromise = this._speakRoundPrompt(round, false, {
        interrupt: prepState !== 'timeout',
        onStart: triggerNextPrefetch,
      });
      Promise.resolve(roundPromptPromise).then((played) => {
        if (played && this.phase === 'listening') triggerNextPrefetch();
      });
    }

    this._later(() => {
      if (this.destroyed || myIntro !== this.introSeq || this.phase !== 'intro') return;
      lCard.disabled = false;
      rCard.disabled = false;
      this.phase = 'listening';
      this.lastLeanTick = performance.now();
      this._armIdleReminders(round);
    }, unlockDelay);
  }

  _speakRoundPrompt(round, force = false, { interrupt = true, onStart = null } = {}) {
    const parts = [round.speakPrompt || round.prompt];
    if (force && round.leftChoice?.speak && round.rightChoice?.speak) {
      parts.push(`Bên trái là ${round.leftChoice.speak}. Bên phải là ${round.rightChoice.speak}.`);
    }
    return sound.speakScript(parts, { force, gentle: false, interrupt, onStart });
  }

  _armIdleReminders(round) {
    this._clearIdleTimers();
    const t1 = setTimeout(() => {
      if (this.destroyed || this.phase !== 'listening' || sound.isSpeakingOrLoading()) return;
      this._setFeedback(`🌸 ${COACH_LINES.idleFirst}`, 'hint');
      sound.speakScript(COACH_LINES.idleFirst, { gentle: true });
    }, IDLE_FIRST_MS);

    const t2 = setTimeout(() => {
      if (this.destroyed || this.phase !== 'listening' || sound.isSpeakingOrLoading()) return;
      const hintMsg = round.hint || COACH_LINES.idleSecond;
      this._setFeedback(`💡 ${hintMsg}`, 'hint');
      sound.speakScript([COACH_LINES.idleSecond, hintMsg], { gentle: true });
      if (typeof round.onHint === 'function') {
        round.onHint(this.container.querySelector('#tilt-question-stage'));
      }
    }, IDLE_SECOND_MS);

    this.idleTimers.push(t1, t2);
  }

  _onCameraStatus({ status, mode }) {
    if (this.destroyed) return;
    const oval = this.container.querySelector('#camera-oval');
    if (status === 'ready') {
      this._updateCameraPill('✨ 📷', 'ok');
      if (oval) oval.className = 'camera-oval-frame face-ok';
    } else if (status === 'fallback') {
      this._updateCameraPill('📷 ✓', 'ok');
      if (oval) oval.className = 'camera-oval-frame face-ok';
    } else if (status === 'noface') {
      this._updateCameraPill('👀 Ngồi giữa nhé!', 'warn');
      if (oval) oval.className = 'camera-oval-frame no-face';
      this._resetDwellVisuals();
      const now = Date.now();
      if (this.phase === 'listening' && !sound.isSpeakingOrLoading() && now - this.lastNoFaceSpeakAt > 8000) {
        this.lastNoFaceSpeakAt = now;
        this._setFeedback(`🌸 ${COACH_LINES.noFaceReminder}`, 'hint');
        sound.speakScript(COACH_LINES.noFaceReminder, { gentle: true });
      }
    } else if (status === 'denied') {
      this._updateCameraPill('👆', 'warn');
    }
  }

  _onCameraLean({ normalized, thresholdNorm = 0.45, side, faceFound, calibrating = false, yawSpike = false, overlay = null }) {
    if (this.destroyed) return;
    const now = performance.now();
    const dt = Math.min(120, Math.max(0, now - this.lastLeanTick));
    this.lastLeanTick = now;

    // Draw live face crosshair & nose tracking dot on the circular camera mirror
    this._drawOverlay(overlay, side, faceFound, calibrating);

    // Update threshold shading + live meter dot + camera oval glow
    const dot = this.container.querySelector('#tilt-meter-dot');
    const oval = this.container.querySelector('#camera-oval');
    const zLeft = this.container.querySelector('#tilt-zone-left');
    const zRight = this.container.querySelector('#tilt-zone-right');
    const zoneWidthPct = Math.max(8, Math.min(44, 50 - thresholdNorm * 45));
    if (zLeft) zLeft.style.width = `${zoneWidthPct.toFixed(1)}%`;
    if (zRight) zRight.style.width = `${zoneWidthPct.toFixed(1)}%`;

    if (dot) {
      const pct = 50 + normalized * 45;
      dot.style.left = `${pct.toFixed(1)}%`;
      dot.style.background = side === 'left' ? '#2E9BFF' : side === 'right' ? '#FF5DA2' : '#25C27A';
    }
    if (oval && faceFound) {
      oval.className =
        side === 'left'
          ? 'camera-oval-frame leaning-left'
          : side === 'right'
            ? 'camera-oval-frame leaning-right'
            : 'camera-oval-frame face-ok';
    }
    if (calibrating) {
      this._resetDwellVisuals();
      this._updateCameraPill('🎯 ⏳', 'warn');
      return;
    }

    if (faceFound) {
      if (yawSpike) this._updateCameraPill('👀 Nhìn thẳng nhé!', 'warn');
      else if (side === 'left') this._updateCameraPill('⬅️⬅️', 'left');
      else if (side === 'right') this._updateCameraPill('➡️➡️', 'right');
      else if (this.phase === 'cooldown' && this.waitingCenterThen) this._updateCameraPill('🟢 ⏳', 'ok');
      else this._updateCameraPill('🟢 ⬅️ ➡️', 'ok');
    }

    // Center-return cooldown after an answer before advancing (requires real visible face in center!)
    if (this.phase === 'cooldown' && this.waitingCenterThen) {
      if (faceFound && side === 'center') {
        this.centerHeldMs += dt;
        if (this.centerHeldMs >= CENTER_COOLDOWN_MS) {
          const nextFn = this.waitingCenterThen;
          this.waitingCenterThen = null;
          this.centerHeldMs = 0;
          this.requireCenterBeforeListen = false;
          if (this.centerFallbackTimer) {
            clearTimeout(this.centerFallbackTimer);
            this.centerFallbackTimer = null;
          }
          nextFn();
        }
      } else {
        this.centerHeldMs = 0;
      }
      return;
    }

    const lCard = this.container.querySelector('#tilt-card-left');
    const rCard = this.container.querySelector('#tilt-card-right');

    if (this.phase !== 'listening') {
      // Still show gentle live aiming cue on cards while waiting to unlock so user sees camera responds immediately!
      if (lCard && rCard && faceFound && this.phase === 'intro') {
        lCard.classList.toggle('is-aiming', normalized <= -0.2);
        rCard.classList.toggle('is-aiming', normalized >= 0.2);
      }
      return;
    }

    if (!faceFound) {
      if (this.dwellMs > 0) this._resetDwellVisuals();
      return;
    }

    // If previous round advanced via 4s timeout while child kept leaning, require one neutral frame before locking again
    if (this.requireCenterBeforeListen) {
      if (side === 'center') {
        this.requireCenterBeforeListen = false;
      } else {
        this._updateCameraPill('⬆️ Ngồi thẳng nhé!', 'warn');
        return;
      }
    }

    const effectiveSide = side;

    if (effectiveSide === 'left' || effectiveSide === 'right') {
      if (this.dwellSide !== effectiveSide) {
        this.dwellSide = effectiveSide;
        this.dwellMs = 0;
      }
      this.dwellMs = Math.min(DWELL_MS, this.dwellMs + dt);
    } else if (this.dwellMs > 0) {
      // Smooth 2x decay when child straightens head back
      this.dwellMs = Math.max(0, this.dwellMs - dt * 2);
      if (this.dwellMs === 0) this.dwellSide = null;
    }

    const ratio = this.dwellMs / DWELL_MS;
    const lBar = this.container.querySelector('#tilt-left-bar');
    const rBar = this.container.querySelector('#tilt-right-bar');
    const ring = this.container.querySelector('#camera-dwell-circle');

    if (lCard && rCard) {
      lCard.classList.toggle('is-aiming', normalized <= -0.18 && this.dwellSide !== 'left');
      rCard.classList.toggle('is-aiming', normalized >= 0.18 && this.dwellSide !== 'right');
      lCard.classList.toggle('is-leaning', this.dwellSide === 'left' && ratio > 0.03);
      rCard.classList.toggle('is-leaning', this.dwellSide === 'right' && ratio > 0.03);
    }
    if (lBar) lBar.style.width = this.dwellSide === 'left' ? `${(ratio * 100).toFixed(1)}%` : '0%';
    if (rBar) rBar.style.width = this.dwellSide === 'right' ? `${(ratio * 100).toFixed(1)}%` : '0%';
    if (ring) {
      ring.style.stroke = this.dwellSide === 'right' ? '#FF5DA2' : '#2E9BFF';
      ring.style.strokeDashoffset = String(Math.round(860 * (1 - ratio)));
    }

    if (this.dwellMs >= DWELL_MS && this.dwellSide) {
      const chosen = this.dwellSide;
      this._resetDwellVisuals();
      sound.playLockChoice();
      this._submitSide(chosen);
    }
  }

  _waitCenterThen(fn) {
    this.phase = 'cooldown';
    this.centerHeldMs = 0;
    if (this.centerFallbackTimer) {
      clearTimeout(this.centerFallbackTimer);
      this.centerFallbackTimer = null;
    }
    if (!cameraTilt.running) {
      this._later(fn, 1150);
      return;
    }
    this.waitingCenterThen = fn;
    // Safety fallback if face drifts away during celebration so session never stalls permanently
    this.centerFallbackTimer = setTimeout(() => {
      this.centerFallbackTimer = null;
      if (!this.destroyed && this.waitingCenterThen === fn) {
        this.waitingCenterThen = null;
        this.requireCenterBeforeListen = true;
        fn();
      }
    }, 4000);
  }

  async _submitSide(side) {
    if (this.phase !== 'listening' || this.destroyed) return;
    const round = this.rounds[this.currentIdx];
    const card = this.container.querySelector(side === 'left' ? '#tilt-card-left' : '#tilt-card-right');
    if (!card) return;

    this._clearIdleTimers();
    this._resetDwellVisuals();

    if (side === round.correctSide) {
      this.phase = 'cooldown';
      this.score += 1;
      if (!this.hadMistakeThisRound) this.firstTryCorrect += 1;
      this._updateHeaderProgress();

      card.classList.add('is-correct');
      sound.playCorrect();
      showAnswerFx(card, true, '✅ Đúng rồi! ⭐');

      const explain = round.correctExplain || '';
      const instantCheer = sound.pickReadyPraise();
      this._setFeedback(`🌟 ${explain || instantCheer}`, 'ok');
      await sound.speakPraise(instantCheer);
      if (this.destroyed) return;

      this._waitCenterThen(() => {
        this.currentIdx += 1;
        this._startRound();
      });
    } else {
      this.hadMistakeThisRound = true;
      this.missesThisRound += 1;
      this.phase = 'cooldown';

      card.classList.add('is-wrong');
      sound.playRetry();
      showAnswerFx(card, false, '❌ Chưa đúng, thử lại nhé!');

      if (this.missesThisRound >= 2) {
        // Model answer gently so a 4yo child NEVER gets stuck if they lean the same wrong side twice
        const rightSide = round.correctSide;
        const rightCard = this.container.querySelector(rightSide === 'left' ? '#tilt-card-left' : '#tilt-card-right');
        if (rightCard) rightCard.classList.add('is-correct');
        const sideLabel = rightSide === 'left' ? 'bên trái' : 'bên phải';
        const msg = COACH_LINES.modelAnswer(sideLabel);
        this._setFeedback(`🌸 ${msg}`, 'hint');
        await sound.speakScript(msg, { gentle: true });
        if (this.destroyed) return;
        this.score += 1;
        this._waitCenterThen(() => {
          this.currentIdx += 1;
          this._startRound();
        });
        return;
      }

      const retryLine = pickCoachLine(COACH_LINES.gentleRetry);
      const hintLine = round.hint || '';
      this._setFeedback(`💛 ${retryLine} ${hintLine}`, 'retry');
      if (typeof round.onHint === 'function') {
        round.onHint(this.container.querySelector('#tilt-question-stage'));
      }
      await sound.speakScript(hintLine ? [retryLine, hintLine] : retryLine, { gentle: true });
      if (this.destroyed) return;

      this._waitCenterThen(() => {
        this.phase = 'listening';
        this.lastLeanTick = performance.now();
        this._armIdleReminders(round);
      });
    }
  }
}
