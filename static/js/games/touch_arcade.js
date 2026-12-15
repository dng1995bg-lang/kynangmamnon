/**
 * Cô Trang Kids v5 — iPad & Touch-First Preschool Arcade Engine
 * Inspired by early-childhood interactive learning apps (Cô Trang Kids).
 *
 * 6 Interactive Touch Mechanics (`kind`):
 *  - paint  : Free Drawing & Coloring Canvas with 2026 Heroes / Shapes + PNG save
 *  - trace  : Dotted Letter / Number / Shape Tracing with glowing waypoint & coverage check
 *  - drive  : Car Garage Picker + 3-Lane Smooth iPad Road Driving (tap lane / swipe / buttons)
 *  - bubble : Floating Flashcard Bubble Pop (Monkey Junior English, Bé Học Chữ, Numbers)
 *  - sort   : Smooth Pointer Drag-and-Drop + 1-Tap Basket Sorting (Khan Kids style)
 *  - xylo   : 8-Key Rainbow Xylophone with Guided Light-Up Songs & Free Play
 *
 * Lifecycle contract matches GameSessionRunner: { start(), destroy() }
 */

import { sound } from '../audio.js';
import { COACH_LINES, TEACHER_NAME, enSay, numberToWordVN, pickCoachLine, speakVietLetter, stripLangTags } from '../coach-lines.js';
import { confetti, showAnswerFx } from '../confetti.js';
import { escapeHtml } from '../curriculum.js';
import { renderIconSvg, renderTeacherSvg } from '../svg-art.js';
import { pickRandom, shuffle } from './engine.js';
import { formatChildLabel, makePlayId, setupHiDpiCanvas } from './touch_common.js';

export class TouchArcadeRunner {
  constructor(container, config) {
    this.container = container;
    this.game = config.game;
    this.topic = config.topic;
    this.child = config.child;
    this.onExit = config.onExit;
    this.onComplete = config.onComplete;

    this.playId = makePlayId();
    this.startedAt = Date.now();
    this.destroyed = false;
    this._cleanups = [];
    this._timers = [];
    this._rafId = null;
    this._finished = false;
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      if (!this.destroyed) fn();
    }, ms);
    this._timers.push(id);
    return id;
  }

  _on(el, evt, fn, opts) {
    if (!el) return;
    el.addEventListener(evt, fn, opts);
    this._cleanups.push(() => el.removeEventListener(evt, fn, opts));
  }

  destroy() {
    this.destroyed = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._timers.forEach((id) => clearTimeout(id));
    this._timers = [];
    this._cleanups.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
    this._cleanups = [];
    sound.setSpeechStateListener(null);
    sound.stopSpeech();
  }

  _finishGame(score = 5, total = 5, firstTryCorrect = 5) {
    if (this.destroyed || this._finished) return;
    this._finished = true;
    const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    sound.playVictory();
    confetti.burst(110);
    const flowersEst = firstTryCorrect / Math.max(1, total) >= 0.8 ? 3 : 2;
    sound.speakPraise(COACH_LINES.victory(this.child.name, flowersEst));
    this._later(() => {
      this.onComplete({
        playId: this.playId,
        score,
        total,
        firstTryCorrect,
        durationSec,
      });
    }, 900);
  }

  _renderShell(innerHtml, subtitle = '📱 Tối ưu cảm ứng iPad & Điện thoại') {
    this.container.innerHTML = `
      <div class="game-stage touch-arcade-stage anim-pop">
        <div class="game-top-bar game-top-mini">
          <button type="button" class="icon-btn-big" id="touch-exit-btn" title="Thoát" aria-label="Thoát">🏠</button>
          <span class="score-pill-big" id="touch-score-pill">⭐ 0/5</span>
        </div>

        <div class="game-board touch-board">
          <div class="audio-sync-veil" aria-live="polite"><span class="audio-sync-pill">🎙️ Cô Trang đang mở câu hỏi...</span></div>
          <div class="prompt-bar touch-prompt-bar">
            <div class="prompt-mascot">${renderTeacherSvg(54)}</div>
            <div class="prompt-text" id="touch-prompt-text">Chào ${escapeHtml(this.child.name)}! Mình cùng chơi nhé!</div>
            <div class="prompt-actions">
              <button type="button" class="icon-btn-big" id="touch-replay-voice" title="Nghe lại" aria-label="Nghe lại">🔊</button>
            </div>
          </div>

          <div id="touch-arena" class="touch-arena">
            ${innerHtml}
          </div>

          <div id="touch-feedback" class="feedback-banner"></div>
        </div>
      </div>
    `;

    this._on(this.container.querySelector('#touch-exit-btn'), 'click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });
    const replayBtn = this.container.querySelector('#touch-replay-voice');
    this._on(replayBtn, 'click', () => {
      sound.unlockFromGesture();
      if (this._currentSpeak) sound.speakScript(this._currentSpeak, { force: true, gentle: false });
    });
    sound.setSpeechStateListener((st) => {
      if (!replayBtn || !replayBtn.isConnected) return;
      replayBtn.classList.toggle('is-speaking', st === 'playing');
      replayBtn.classList.toggle('is-loading', st === 'loading');
      replayBtn.textContent = st === 'loading' ? '⏳' : st === 'blocked' ? '🔇' : '🔊';
    });
  }

  _setPrompt(text, speak = text) {
    this._currentSpeak = speak;
    const mySeq = (this._promptSyncSeq = (this._promptSyncSeq || 0) + 1);
    const el = this.container.querySelector('#touch-prompt-text');
    const board = this.container.querySelector('.touch-board');
    if (el) el.textContent = stripLangTags(text);
    if (!speak) {
      board?.classList.remove('is-audio-syncing');
      return;
    }
    if (sound.hasReadySpeech(speak)) {
      board?.classList.remove('is-audio-syncing');
      sound.speakScript(speak, { gentle: false, interrupt: true });
      return;
    }
    board?.classList.add('is-audio-syncing');
    sound.prepareSpeech(speak, { maxWaitMs: 1800 }).then((prepState) => {
      if (this.destroyed || mySeq !== this._promptSyncSeq) return;
      board?.classList.remove('is-audio-syncing');
      if (prepState === 'cancelled') return;
      sound.speakScript(speak, { gentle: false, interrupt: prepState !== 'timeout' });
    });
  }

  /** Khen bé thật phấn khởi, đợi đọc xong lời khen (tối đa 2.6s) rồi mới chuyển câu để KHÔNG cắt ngang câu hỏi mới! */
  _cheerAndNext(praiseLine, nextFn, minMs = 700) {
    let advanced = false;
    const go = () => {
      if (advanced || this.destroyed) return;
      advanced = true;
      nextFn();
    };
    const started = Date.now();
    const safety = this._later(go, 4500);
    Promise.resolve(sound.speakPraise(praiseLine || sound.pickReadyPraise()))
      .catch(() => {})
      .finally(() => {
        clearTimeout(safety);
        const rem = Math.max(250, minMs - (Date.now() - started));
        this._later(go, rem);
      });
  }

  _setScore(sc, total = 5) {
    const el = this.container.querySelector('#touch-score-pill');
    if (el) el.textContent = `⭐ ${sc}/${total}`;
  }

  _setFeedback(msg, kind = 'ok') {
    const el = this.container.querySelector('#touch-feedback');
    if (!el) return;
    if (!msg) {
      el.className = 'feedback-banner';
      el.textContent = '';
      return;
    }
    el.className = `feedback-banner visible ${kind}`;
    el.textContent = stripLangTags(msg);
    if (kind === 'ok' || kind === 'retry') {
      const arena = this.container.querySelector('#touch-arena') || el;
      showAnswerFx(arena, kind === 'ok', kind === 'ok' ? '✅ Đúng rồi! ⭐' : '❌ Chưa đúng, thử lại nhé!');
    }
  }

  start() {
    sound.unlockFromGesture();
    sound.warmCoreClips();
    if (sound.bgmEnabled) sound.startBgm();
    const kind = this.game.kind || 'paint';
    switch (kind) {
      case 'paint':
        this._mountPaint();
        break;
      case 'trace':
        this._mountTrace();
        break;
      case 'drive':
        this._mountDrive();
        break;
      case 'bubble':
        this._mountBubble();
        break;
      case 'sort':
        this._mountSort();
        break;
      case 'xylo':
        this._mountXylo();
        break;
      default:
        this._mountPaint();
    }
  }

  /* =====================================================================
     1. PAINT & COLORING STUDIO (Khan Kids Style — iPad Canvas)
     ===================================================================== */
  _mountPaint() {
    const pack = (this.game.params || {}).pack || 'heroes';
    const templates =
      pack === 'shapes'
        ? [
            { id: 'rainbow', label: '🌈 Cầu Vồng' },
            { id: 'star', label: '⭐ Ngôi Sao' },
            { id: 'heart', label: '💖 Trái Tim' },
            { id: 'rocket', label: '🚀 Tên Lửa' },
            { id: 'house', label: '🏡 Ngôi Nhà' },
            { id: 'blank', label: '📄 Vẽ Tự Do' },
          ]
        : [
            { id: 'capybara', label: '🍊 Capybara' },
            { id: 'hero', label: '🦸 Siêu Nhân' },
            { id: 'bunny', label: '🐰 Thỏ Mây' },
            { id: 'car', label: '🚗 Xe Đua' },
            { id: 'dino', label: '🦕 Khủng Long' },
            { id: 'blank', label: '📄 Vẽ Tự Do' },
          ];

    const colors = [
      { id: '#FF4D6D', name: 'Đỏ dâu' },
      { id: '#FF9F1C', name: 'Cam tươi' },
      { id: '#FFD43B', name: 'Vàng nắng' },
      { id: '#25C27A', name: 'Xanh lá' },
      { id: '#2E9BFF', name: 'Xanh trời' },
      { id: '#8B5CF6', name: 'Tím mộng' },
      { id: '#EC4899', name: 'Hồng phấn' },
      { id: '#8B5A2B', name: 'Nâu gấu' },
      { id: '#1E293B', name: 'Đen nét' },
      { id: 'rainbow', name: '🌈 Cầu vồng' },
      { id: 'glitter', name: '✨ Kim tuyến Crayola' },
      { id: 'eraser', name: '🧽 Tẩy' },
    ];
    const stamps = ['⭐', '🌸', '🦋', '🚗', '❤️', '🌈'];
    const paperColors = ['#FFFFFF', '#FFF9E6', '#EAF6FF', '#FFF0F6', '#ECFDF5'];
    let paperIdx = 0;

    this._renderShell(
      `
      <div class="paint-layout">
        <div class="paint-template-strip" id="paint-tpls">
          ${templates.map((t, i) => `<button type="button" class="stage-filter-pill ${i === 0 ? 'active' : ''}" data-tpl="${t.id}">${t.label}</button>`).join('')}
        </div>

        <div class="paint-canvas-wrap" id="paint-wrap">
          <canvas id="paint-draw-canvas" class="touch-canvas"></canvas>
          <canvas id="paint-guide-canvas" class="touch-canvas paint-guide-overlay"></canvas>
        </div>

        <div class="paint-palette-bar">
          <div class="paint-colors" id="paint-colors">
            ${colors
              .map(
                (c, i) => `
              <button type="button" class="paint-swatch ${i === 0 ? 'active' : ''} ${c.id === 'rainbow' || c.id === 'glitter' ? 'is-rainbow' : ''} ${c.id === 'eraser' ? 'is-eraser' : ''}"
                data-col="${c.id}" title="${c.name}"
                style="${c.id.startsWith('#') ? `background:${c.id};` : ''}">
                ${c.id === 'rainbow' ? '🌈' : c.id === 'glitter' ? '✨' : c.id === 'eraser' ? '🧽' : ''}
              </button>`
              )
              .join('')}
            ${stamps
              .map(
                (st) => `
              <button type="button" class="paint-swatch" data-stamp="${st}" title="Con dấu ${st}" style="background:#FFFBEB;font-size:1.15rem;">${st}</button>`
              )
              .join('')}
          </div>

          <div class="paint-tools-row">
            <div class="paint-sizes">
              <button type="button" class="btn btn-ghost btn-sm" data-sz="8">● Nhỏ</button>
              <button type="button" class="btn btn-primary btn-sm" data-sz="18">● Vừa</button>
              <button type="button" class="btn btn-ghost btn-sm" data-sz="34">● To</button>
              <button type="button" class="btn btn-ghost btn-sm" id="paint-paper-bg" title="Đổi màu giấy nền">🎨 Giấy nền</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-ghost btn-sm" id="paint-undo">↩️ Lùi</button>
              <button type="button" class="btn btn-ghost btn-sm" id="paint-clear">🗑️ Xóa</button>
              <button type="button" class="btn btn-sun btn-sm" id="paint-save">💾 Lưu tranh</button>
              <button type="button" class="btn btn-success btn-sm" id="paint-done">🏅 Xong tranh!</button>
            </div>
          </div>
        </div>
      </div>
      `,
      '🎨 Xưởng vẽ Crayola: Chạm ngón tay hoặc chuột để vẽ, cọ kim tuyến & đóng dấu!'
    );

    this._setScore(0, 5);
    const childLabel = formatChildLabel(this.child.name);
    this._setPrompt(
      `${childLabel} chọn màu, cọ kim tuyến hoặc con dấu để sáng tạo bức tranh rực rỡ nhé!`,
      `${childLabel} ơi, mình cùng vẽ và tô màu thật đẹp nhé! Con có thể chọn màu, cọ kim tuyến lấp lánh hoặc con dấu ngôi sao ở bên dưới nha!`
    );

    const wrap = this.container.querySelector('#paint-wrap');
    const drawCv = this.container.querySelector('#paint-draw-canvas');
    const guideCv = this.container.querySelector('#paint-guide-canvas');

    const W = Math.min(720, Math.max(310, (wrap.clientWidth || 600) - 4));
    const H = Math.min(430, Math.max(290, Math.round(W * 0.62)));
    const { ctx: dCtx } = setupHiDpiCanvas(drawCv, W, H);
    const { ctx: gCtx } = setupHiDpiCanvas(guideCv, W, H);

    drawCv.style.backgroundColor = paperColors[paperIdx];
    dCtx.clearRect(0, 0, W, H);

    let currentColor = this.game.params && this.game.params.pack === 'glitter' ? 'glitter' : '#FF4D6D';
    let activeStamp = null;
    let brushSize = 18;
    let currentTpl = templates[0].id;
    let rainbowHue = 0;
    let drawing = false;
    let lastPt = null;
    let strokeCount = 0;
    const history = [];

    if (currentColor === 'glitter') {
      this.container.querySelectorAll('[data-col]').forEach((b) => {
        b.classList.toggle('active', b.dataset.col === 'glitter');
      });
    }

    const saveHistory = () => {
      try {
        if (history.length >= 12) history.shift();
        history.push(drawCv.toDataURL('image/png'));
      } catch {}
    };

    const drawTemplateOutline = (tplId) => {
      gCtx.clearRect(0, 0, W, H);
      if (tplId === 'blank') return;
      gCtx.save();
      gCtx.strokeStyle = '#1E293B';
      gCtx.lineWidth = 4;
      gCtx.lineCap = 'round';
      gCtx.lineJoin = 'round';
      const cx = W / 2;
      const cy = H / 2;
      const s = Math.min(W, H) * 0.36;

      if (tplId === 'capybara') {
        // Adorable outline Capybara with orange on head
        gCtx.beginPath();
        gCtx.roundRect(cx - s * 0.9, cy - s * 0.5, s * 1.8, s * 1.4, s * 0.65);
        gCtx.stroke();
        // Ears
        gCtx.beginPath();
        gCtx.ellipse(cx - s * 0.72, cy - s * 0.45, s * 0.22, s * 0.28, -0.3, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.ellipse(cx + s * 0.72, cy - s * 0.45, s * 0.22, s * 0.28, 0.3, 0, Math.PI * 2);
        gCtx.stroke();
        // Snout
        gCtx.beginPath();
        gCtx.ellipse(cx, cy + s * 0.35, s * 0.56, s * 0.34, 0, 0, Math.PI * 2);
        gCtx.stroke();
        // Chill eyes & smile
        gCtx.beginPath();
        gCtx.moveTo(cx - s * 0.52, cy);
        gCtx.lineTo(cx - s * 0.24, cy);
        gCtx.moveTo(cx + s * 0.24, cy);
        gCtx.lineTo(cx + s * 0.52, cy);
        gCtx.stroke();
        // Orange on head!
        gCtx.beginPath();
        gCtx.arc(cx, cy - s * 0.78, s * 0.34, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.ellipse(cx + s * 0.24, cy - s * 1.12, s * 0.2, s * 0.1, -0.4, 0, Math.PI * 2);
        gCtx.stroke();
      } else if (tplId === 'hero') {
        // Superhero mask + cape + lightning badge
        gCtx.beginPath();
        gCtx.moveTo(cx - s * 0.95, cy + s * 1.05);
        gCtx.lineTo(cx - s * 0.55, cy + s * 0.2);
        gCtx.lineTo(cx + s * 0.55, cy + s * 0.2);
        gCtx.lineTo(cx + s * 0.95, cy + s * 1.05);
        gCtx.closePath();
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx, cy - s * 0.22, s * 0.72, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.roundRect(cx - s * 0.58, cy - s * 0.42, s * 1.16, s * 0.38, s * 0.18);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx - s * 0.25, cy - s * 0.23, s * 0.1, 0, Math.PI * 2);
        gCtx.arc(cx + s * 0.25, cy - s * 0.23, s * 0.1, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx, cy + s * 0.08, s * 0.22, 0.2, Math.PI - 0.2);
        gCtx.stroke();
        // Lightning bolt on chest
        gCtx.beginPath();
        gCtx.moveTo(cx + s * 0.08, cy + s * 0.36);
        gCtx.lineTo(cx - s * 0.18, cy + s * 0.68);
        gCtx.lineTo(cx + s * 0.02, cy + s * 0.68);
        gCtx.lineTo(cx - s * 0.08, cy + s * 0.96);
        gCtx.lineTo(cx + s * 0.2, cy + s * 0.6);
        gCtx.lineTo(cx, cy + s * 0.6);
        gCtx.closePath();
        gCtx.stroke();
      } else if (tplId === 'bunny') {
        gCtx.beginPath();
        gCtx.ellipse(cx - s * 0.38, cy - s * 0.78, s * 0.26, s * 0.62, -0.18, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.ellipse(cx + s * 0.38, cy - s * 0.78, s * 0.26, s * 0.62, 0.18, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx, cy + s * 0.18, s * 0.78, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx - s * 0.28, cy + s * 0.08, s * 0.1, 0, Math.PI * 2);
        gCtx.arc(cx + s * 0.28, cy + s * 0.08, s * 0.1, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx, cy + s * 0.34, s * 0.22, 0.15, Math.PI - 0.15);
        gCtx.stroke();
      } else if (tplId === 'car') {
        gCtx.beginPath();
        gCtx.roundRect(cx - s * 1.15, cy - s * 0.05, s * 2.3, s * 0.68, s * 0.26);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.moveTo(cx - s * 0.78, cy - s * 0.05);
        gCtx.lineTo(cx - s * 0.48, cy - s * 0.65);
        gCtx.lineTo(cx + s * 0.52, cy - s * 0.65);
        gCtx.lineTo(cx + s * 0.85, cy - s * 0.05);
        gCtx.closePath();
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx - s * 0.64, cy + s * 0.65, s * 0.32, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx + s * 0.64, cy + s * 0.65, s * 0.32, 0, Math.PI * 2);
        gCtx.stroke();
      } else if (tplId === 'dino') {
        gCtx.beginPath();
        gCtx.arc(cx + s * 0.22, cy - s * 0.45, s * 0.46, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.ellipse(cx - s * 0.15, cy + s * 0.38, s * 0.72, s * 0.55, -0.2, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.moveTo(cx - s * 0.75, cy + s * 0.65);
        gCtx.lineTo(cx - s * 1.2, cy + s * 0.42);
        gCtx.lineTo(cx - s * 0.68, cy + s * 0.2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx + s * 0.35, cy - s * 0.52, s * 0.09, 0, Math.PI * 2);
        gCtx.stroke();
      } else if (tplId === 'rainbow') {
        [1.15, 0.9, 0.65, 0.4].forEach((r) => {
          gCtx.beginPath();
          gCtx.arc(cx, cy + s * 0.55, s * r, Math.PI, 0);
          gCtx.stroke();
        });
        gCtx.beginPath();
        gCtx.arc(cx - s * 0.9, cy + s * 0.6, s * 0.28, 0, Math.PI * 2);
        gCtx.arc(cx + s * 0.9, cy + s * 0.6, s * 0.28, 0, Math.PI * 2);
        gCtx.stroke();
      } else if (tplId === 'star') {
        gCtx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? s * 1.05 : s * 0.46;
          const ang = (i * Math.PI) / 5 - Math.PI / 2;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (i === 0) gCtx.moveTo(px, py);
          else gCtx.lineTo(px, py);
        }
        gCtx.closePath();
        gCtx.stroke();
      } else if (tplId === 'heart') {
        gCtx.beginPath();
        gCtx.moveTo(cx, cy + s * 0.95);
        gCtx.bezierCurveTo(cx - s * 1.35, cy + s * 0.2, cx - s * 1.15, cy - s * 0.95, cx, cy - s * 0.3);
        gCtx.bezierCurveTo(cx + s * 1.15, cy - s * 0.95, cx + s * 1.35, cy + s * 0.2, cx, cy + s * 0.95);
        gCtx.stroke();
      } else if (tplId === 'rocket') {
        gCtx.beginPath();
        gCtx.moveTo(cx, cy - s * 1.08);
        gCtx.quadraticCurveTo(cx + s * 0.58, cy - s * 0.35, cx + s * 0.42, cy + s * 0.65);
        gCtx.lineTo(cx - s * 0.42, cy + s * 0.65);
        gCtx.quadraticCurveTo(cx - s * 0.58, cy - s * 0.35, cx, cy - s * 1.08);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.arc(cx, cy - s * 0.15, s * 0.24, 0, Math.PI * 2);
        gCtx.stroke();
        gCtx.beginPath();
        gCtx.moveTo(cx - s * 0.42, cy + s * 0.2);
        gCtx.lineTo(cx - s * 0.85, cy + s * 0.72);
        gCtx.lineTo(cx - s * 0.42, cy + s * 0.65);
        gCtx.moveTo(cx + s * 0.42, cy + s * 0.2);
        gCtx.lineTo(cx + s * 0.85, cy + s * 0.72);
        gCtx.lineTo(cx + s * 0.42, cy + s * 0.65);
        gCtx.stroke();
      } else if (tplId === 'house') {
        gCtx.strokeRect(cx - s * 0.75, cy - s * 0.1, s * 1.5, s * 1.0);
        gCtx.beginPath();
        gCtx.moveTo(cx - s * 0.95, cy - s * 0.1);
        gCtx.lineTo(cx, cy - s * 0.95);
        gCtx.lineTo(cx + s * 0.95, cy - s * 0.1);
        gCtx.closePath();
        gCtx.stroke();
        gCtx.strokeRect(cx - s * 0.22, cy + s * 0.32, s * 0.44, s * 0.58);
      }
      gCtx.restore();
    };

    drawTemplateOutline(currentTpl);
    saveHistory();

    const getPos = (e) => {
      const r = drawCv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const drawSeg = (a, b) => {
      dCtx.save();
      dCtx.lineCap = 'round';
      dCtx.lineJoin = 'round';
      dCtx.lineWidth = brushSize;
      if (currentColor === 'eraser') {
        dCtx.globalCompositeOperation = 'destination-out';
        dCtx.strokeStyle = 'rgba(0,0,0,1)';
      } else if (currentColor === 'rainbow' || currentColor === 'glitter') {
        rainbowHue = (rainbowHue + (currentColor === 'glitter' ? 9 : 5)) % 360;
        dCtx.strokeStyle = `hsl(${rainbowHue}, 92%, 58%)`;
      } else {
        dCtx.strokeStyle = currentColor;
      }
      dCtx.beginPath();
      dCtx.moveTo(a.x, a.y);
      dCtx.lineTo(b.x, b.y);
      dCtx.stroke();
      if (currentColor === 'glitter') {
        for (let i = 0; i < 4; i++) {
          const ox = (Math.random() - 0.5) * (brushSize * 1.45);
          const oy = (Math.random() - 0.5) * (brushSize * 1.45);
          const r = 1.6 + Math.random() * 2.6;
          dCtx.fillStyle = i % 2 === 0 ? '#FFFFFF' : `hsl(${(rainbowHue + i * 55) % 360}, 100%, 72%)`;
          dCtx.beginPath();
          dCtx.arc(b.x + ox, b.y + oy, r, 0, Math.PI * 2);
          dCtx.fill();
        }
      }
      dCtx.restore();
    };

    const drawStampAt = (pt, emoji) => {
      dCtx.save();
      const sz = Math.max(30, brushSize * 2.2);
      dCtx.font = `${sz}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      dCtx.textAlign = 'center';
      dCtx.textBaseline = 'middle';
      dCtx.fillText(emoji, pt.x, pt.y);
      dCtx.restore();
    };

    this._on(drawCv, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      const pt = getPos(e);
      if (activeStamp) {
        sound.playTap();
        drawStampAt(pt, activeStamp);
        saveHistory();
        strokeCount += 1;
        this._setScore(Math.min(5, Math.ceil(strokeCount / 2)), 5);
        return;
      }
      drawing = true;
      drawCv.setPointerCapture(e.pointerId);
      lastPt = pt;
      drawSeg(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
      strokeCount += 1;
      this._setScore(Math.min(5, Math.ceil(strokeCount / 2)), 5);
    });

    this._on(drawCv, 'pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
      for (const ev of events) {
        const pt = getPos(ev);
        if (lastPt) drawSeg(lastPt, pt);
        lastPt = pt;
      }
    });

    const endStroke = () => {
      if (!drawing) return;
      drawing = false;
      lastPt = null;
      saveHistory();
    };
    this._on(drawCv, 'pointerup', endStroke);
    this._on(drawCv, 'pointercancel', endStroke);
    this._on(drawCv, 'touchmove', (e) => e.preventDefault(), { passive: false });

    this.container.querySelectorAll('[data-col]').forEach((btn) => {
      this._on(btn, 'click', () => {
        sound.playTap();
        activeStamp = null;
        currentColor = btn.dataset.col;
        this.container.querySelectorAll('[data-col], [data-stamp]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    this.container.querySelectorAll('[data-stamp]').forEach((btn) => {
      this._on(btn, 'click', () => {
        sound.playTap();
        activeStamp = btn.dataset.stamp;
        this.container.querySelectorAll('[data-col], [data-stamp]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this._setFeedback(`✨ Bé chạm lên giấy vẽ để đóng dấu ${activeStamp} thật vui nhé!`, 'ok');
      });
    });

    this._on(this.container.querySelector('#paint-paper-bg'), 'click', () => {
      sound.playTap();
      paperIdx = (paperIdx + 1) % paperColors.length;
      drawCv.style.backgroundColor = paperColors[paperIdx];
      this._setFeedback('🎨 Đã đổi màu giấy vẽ xinh xắn!', 'ok');
    });

    this.container.querySelectorAll('[data-sz]').forEach((btn) => {
      this._on(btn, 'click', () => {
        sound.playTap();
        brushSize = Number(btn.dataset.sz);
        this.container.querySelectorAll('[data-sz]').forEach((b) => {
          b.classList.toggle('btn-primary', b === btn);
          b.classList.toggle('btn-ghost', b !== btn);
        });
      });
    });

    this.container.querySelectorAll('[data-tpl]').forEach((btn) => {
      this._on(btn, 'click', () => {
        sound.playTap();
        currentTpl = btn.dataset.tpl;
        this.container.querySelectorAll('[data-tpl]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        drawTemplateOutline(currentTpl);
      });
    });

    let undoSeq = 0;
    this._on(this.container.querySelector('#paint-undo'), 'click', () => {
      sound.playTap();
      if (history.length <= 1) return;
      history.pop();
      const mySeq = ++undoSeq;
      const prev = history[history.length - 1];
      const img = new Image();
      img.onload = () => {
        if (mySeq !== undoSeq || this.destroyed) return;
        dCtx.clearRect(0, 0, W, H);
        dCtx.drawImage(img, 0, 0, W, H);
      };
      img.src = prev;
    });

    this._on(this.container.querySelector('#paint-clear'), 'click', () => {
      sound.playTap();
      undoSeq += 1;
      dCtx.clearRect(0, 0, W, H);
      saveHistory();
    });

    this._on(this.container.querySelector('#paint-save'), 'click', () => {
      sound.playCorrect();
      const merged = document.createElement('canvas');
      merged.width = drawCv.width;
      merged.height = drawCv.height;
      const mCtx = merged.getContext('2d');
      mCtx.fillStyle = paperColors[paperIdx];
      mCtx.fillRect(0, 0, merged.width, merged.height);
      mCtx.drawImage(drawCv, 0, 0);
      mCtx.drawImage(guideCv, 0, 0);
      const a = document.createElement('a');
      a.download = `tranh-be-${Date.now()}.png`;
      a.href = merged.toDataURL('image/png');
      a.click();
      this._setFeedback('🎨 Đã lưu bức tranh tuyệt đẹp về máy!', 'ok');
    });

    this._on(this.container.querySelector('#paint-done'), 'click', () => {
      if (strokeCount < 3) {
        sound.playRetry();
        this._setFeedback('🖍️ Bé vẽ thêm vài nét màu xinh nữa rồi mình nhận Phiếu Bé Ngoan nhé!', 'hint');
        return;
      }
      this._setFeedback('🌟 Bức tranh siêu đẹp! Cô Trang tặng bé Phiếu Bé Ngoan họa sĩ nhí!', 'ok');
      this._finishGame(5, 5, 5);
    });
  }

  /* =====================================================================
     2. DOTTED TRACING (Bé Học Chữ — Letters, Numbers 1–10 & Shapes)
     ===================================================================== */
  _mountTrace() {
    const pack = (this.game.params || {}).pack || (this.game.params || {}).mode || 'abc';
    const items =
      pack === '123' || pack === 'numbers_09'
        ? shuffle(pack === 'numbers_09' ? ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
            .slice(0, 5)
            .map((n) => ({
              glyph: n,
              label: `Số ${n}`,
              speak: `Bé lấy ngón tay tô theo nét đứt số ${numberToWordVN(Number(n))} thật khéo nhé!`,
            }))
        : pack === 'vn_diacritics'
          ? shuffle([
              { glyph: 'Ă', label: 'Chữ Ă', speak: `Bé tập tô ${speakVietLetter('Ă')} nha!` },
              { glyph: 'Â', label: 'Chữ Â', speak: `Bé tập tô ${speakVietLetter('Â')} nha!` },
              { glyph: 'Đ', label: 'Chữ Đ', speak: `Bé tập tô ${speakVietLetter('Đ')} nhé!` },
              { glyph: 'Ê', label: 'Chữ Ê', speak: `Bé tập tô ${speakVietLetter('Ê')} thật khéo!` },
              { glyph: 'Ô', label: 'Chữ Ô', speak: 'Bé tập tô chữ Ô tròn xoe đội mũ nào!' },
              { glyph: 'Ơ', label: 'Chữ Ơ', speak: `Bé tập tô ${speakVietLetter('Ơ')} nha!` },
              { glyph: 'Ư', label: 'Chữ Ư', speak: `Bé tập tô ${speakVietLetter('Ư')} thật ngay ngắn nhé!` },
            ]).slice(0, 5)
          : pack === 'abc_extended'
            ? shuffle(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K', 'L', 'M', 'O', 'P', 'S', 'T']).slice(0, 5).map((ch) => ({
                glyph: ch,
                label: `Letter ${ch}`,
                speak: `Bé lấy ngón tay tô chữ cái tiếng Anh ${enSay(ch)} thật đẹp nhé!`,
              }))
            : pack === 'shapes'
          ? [
              { glyph: 'circle', isShape: true, label: 'Hình Tròn', speak: 'Bé tô vòng tròn thật đều theo các ngôi sao nhé!' },
              { glyph: 'square', isShape: true, label: 'Hình Vuông', speak: 'Bé tô các cạnh của hình vuông nhé!' },
              { glyph: 'triangle', isShape: true, label: 'Hình Tam Giác', speak: 'Bé tô theo ba cạnh hình tam giác nha!' },
              { glyph: 'wave', isShape: true, label: 'Đường Sóng Biển', speak: 'Bé tô đường sóng biển lượn sóng mềm mại nhé!' },
              { glyph: 'zigzag', isShape: true, label: 'Đường Zíc-Zắc', speak: 'Bé tô đường núi dích dắc lên xuống nào!' },
            ]
          : shuffle([
              { glyph: 'A', label: 'Chữ A', speak: 'Bé tập tô chữ A thật đẹp nào!' },
              { glyph: 'Ă', label: 'Chữ Ă', speak: `Bé tập tô ${speakVietLetter('Ă')} nha!` },
              { glyph: 'Â', label: 'Chữ Â', speak: `Bé tập tô ${speakVietLetter('Â')} nha!` },
              { glyph: 'B', label: 'Chữ B', speak: 'Bé tập tô chữ Bờ nhé!' },
              { glyph: 'C', label: 'Chữ C', speak: 'Bé tập tô chữ Cờ cong tròn nào!' },
              { glyph: 'O', label: 'Chữ O', speak: 'Chữ O tròn như quả trứng gà! Bé tô tròn nhé!' },
              { glyph: 'Ô', label: 'Chữ Ô', speak: 'Bé tập tô chữ Ô đội mũ nào!' },
              { glyph: 'M', label: 'Chữ M', speak: 'Bé tập tô chữ Mờ nhé!' },
            ]).slice(0, 5);

    this._renderShell(
      `
      <div class="trace-layout">
        <div class="trace-status-row">
          <span class="pill pill-pink" id="trace-label-pill">Chữ A</span>
          <div class="trace-progress-wrap">
            <div class="progress-track" style="height:14px;"><div class="progress-fill" id="trace-pct-bar" style="width:0%;background:linear-gradient(90deg,#25C27A,#2E9BFF);"></div></div>
          </div>
          <span class="pill pill-mint" id="trace-pct-text">0%</span>
        </div>

        <div class="trace-canvas-box" id="trace-wrap">
          <canvas id="trace-canvas" class="touch-canvas"></canvas>
        </div>

        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-sm" id="trace-clear-btn">🔄 Tô lại nét này</button>
          <button type="button" class="btn btn-sun btn-sm" id="trace-skip-btn">⏭️ Nét tiếp theo</button>
        </div>
      </div>
      `,
      '✍️ Dùng ngón tay tô theo đường nét đứt trên màn hình iPad!'
    );

    const wrap = this.container.querySelector('#trace-wrap');
    const cv = this.container.querySelector('#trace-canvas');
    const W = Math.min(540, Math.max(300, (wrap.clientWidth || 460) - 8));
    const H = Math.min(360, Math.max(280, Math.round(W * 0.72)));
    const { ctx } = setupHiDpiCanvas(cv, W, H);

    let roundIdx = 0;
    let checkpoints = [];
    let strokes = [];
    let currentStroke = null;
    let drawing = false;
    let roundLocked = false;

    const buildCheckpointsForItem = (item) => {
      const pts = [];
      const cx = W / 2;
      const cy = H / 2;
      const r = Math.min(W, H) * 0.34;
      if (item.isShape) {
        if (item.glyph === 'circle') {
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * Math.PI * 2 - Math.PI / 2;
            pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, hit: false });
          }
        } else if (item.glyph === 'square') {
          const segs = [
            [cx - r, cy - r, cx + r, cy - r],
            [cx + r, cy - r, cx + r, cy + r],
            [cx + r, cy + r, cx - r, cy + r],
            [cx - r, cy + r, cx - r, cy - r],
          ];
          segs.forEach(([x1, y1, x2, y2]) => {
            for (let t = 0; t < 1; t += 0.12) pts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, hit: false });
          });
        } else if (item.glyph === 'triangle') {
          const p1 = [cx, cy - r];
          const p2 = [cx + r * 1.1, cy + r * 0.85];
          const p3 = [cx - r * 1.1, cy + r * 0.85];
          [[p1, p2], [p2, p3], [p3, p1]].forEach(([a, b]) => {
            for (let t = 0; t < 1; t += 0.1) pts.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, hit: false });
          });
        } else if (item.glyph === 'wave') {
          for (let i = 0; i <= 32; i++) {
            const t = i / 32;
            pts.push({ x: 48 + t * (W - 96), y: cy + Math.sin(t * Math.PI * 3) * (r * 0.65), hit: false });
          }
        } else {
          // zigzag
          const verts = [
            [48, cy + r * 0.6],
            [W * 0.28, cy - r * 0.6],
            [W * 0.5, cy + r * 0.6],
            [W * 0.72, cy - r * 0.6],
            [W - 48, cy + r * 0.6],
          ];
          for (let s = 0; s < verts.length - 1; s++) {
            const [a, b] = [verts[s], verts[s + 1]];
            for (let t = 0; t <= 1; t += 0.15) pts.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, hit: false });
          }
        }
        return pts;
      }

      // Offscreen raster sampling of Vietnamese letter or digit for exact checkpoints!
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const octx = off.getContext('2d');
      const fontSize = Math.round(Math.min(W, H) * (item.glyph.length > 1 ? 0.62 : 0.74));
      octx.font = `800 ${fontSize}px "Baloo 2", "Nunito", sans-serif`;
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillStyle = '#000';
      octx.fillText(item.glyph, cx, cy + 8);
      const img = octx.getImageData(0, 0, W, H).data;
      const step = 18;
      for (let y = step; y < H - step; y += step) {
        for (let x = step; x < W - step; x += step) {
          if (img[(y * W + x) * 4 + 3] > 120) {
            pts.push({ x, y, hit: false });
          }
        }
      }
      return pts;
    };

    const redraw = () => {
      const item = items[roundIdx];
      if (!item) return;
      ctx.clearRect(0, 0, W, H);
      // Warm preschool notebook paper background
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#E2EEFA';
      ctx.lineWidth = 1.5;
      for (let y = 44; y < H; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // Guide glyph / dotted shape
      const cx = W / 2;
      const cy = H / 2;
      ctx.save();
      if (item.isShape) {
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 22;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        checkpoints.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        if (['circle', 'square', 'triangle'].includes(item.glyph)) ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = '#2E9BFF';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([9, 8]);
        ctx.stroke();
      } else {
        const fontSize = Math.round(Math.min(W, H) * (item.glyph.length > 1 ? 0.62 : 0.74));
        ctx.font = `800 ${fontSize}px "Baloo 2", "Nunito", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#E8F2FF';
        ctx.fillText(item.glyph, cx, cy + 8);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 7]);
        ctx.strokeText(item.glyph, cx, cy + 8);
      }
      ctx.restore();

      // Checkpoint star dots (unhit = pulsing sky dot, hit = emerald glow)
      let nextStar = null;
      checkpoints.forEach((p) => {
        if (!p.hit && !nextStar) nextStar = p;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.hit ? 5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = p.hit ? 'rgba(37, 194, 122, 0.7)' : 'rgba(46, 155, 255, 0.35)';
        ctx.fill();
      });

      // Child's rainbow strokes
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 22;
      strokes.forEach((st, sIdx) => {
        if (st.length < 2) return;
        ctx.strokeStyle = ['#FF5DA2', '#FF9F1C', '#25C27A', '#2E9BFF', '#8B5CF6'][sIdx % 5];
        ctx.beginPath();
        st.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      });
      ctx.restore();

      // Glowing guiding star on next unhit point!
      if (nextStar) {
        ctx.save();
        ctx.font = '24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⭐', nextStar.x, nextStar.y);
        ctx.restore();
      }
    };

    const updatePct = () => {
      const total = Math.max(1, checkpoints.length);
      const hitCount = checkpoints.filter((p) => p.hit).length;
      const pct = Math.min(100, Math.round((hitCount / total) * 100));
      const bar = this.container.querySelector('#trace-pct-bar');
      const txt = this.container.querySelector('#trace-pct-text');
      if (bar) bar.style.width = `${pct}%`;
      if (txt) txt.textContent = `${pct}%`;

      if (pct >= 72 && !roundLocked) {
        roundLocked = true;
        drawing = false;
        sound.playCorrect();
        confetti.burst(42);
        const item = items[roundIdx];
        const cheer = sound.pickReadyPraise();
        this._setFeedback(`🌟 ${cheer}`, 'ok');
        this._setScore(roundIdx + 1, items.length);
        this._cheerAndNext(cheer, () => {
          roundIdx += 1;
          if (roundIdx >= items.length) {
            this._finishGame(items.length, items.length, items.length);
          } else {
            loadRound();
          }
        }, 900);
      }
    };

    const loadRound = () => {
      roundLocked = false;
      strokes = [];
      const item = items[roundIdx];
      checkpoints = buildCheckpointsForItem(item);
      const lbl = this.container.querySelector('#trace-label-pill');
      if (lbl) lbl.textContent = `✍️ ${item.label} (${roundIdx + 1}/${items.length})`;
      this._setFeedback('', 'ok');
      this._setPrompt(`Bé tô theo nét đứt: ${item.label}!`, item.speak);
      updatePct();
      redraw();
    };

    const markNear = (pt) => {
      const hitRadiusSq = 32 * 32;
      let changed = false;
      for (const cp of checkpoints) {
        if (!cp.hit) {
          const dx = cp.x - pt.x;
          const dy = cp.y - pt.y;
          if (dx * dx + dy * dy <= hitRadiusSq) {
            cp.hit = true;
            changed = true;
          }
        }
      }
      if (changed) updatePct();
    };

    const getPos = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    this._on(cv, 'pointerdown', (e) => {
      if (roundLocked) return;
      e.preventDefault();
      sound.unlockFromGesture();
      drawing = true;
      cv.setPointerCapture(e.pointerId);
      const pt = getPos(e);
      currentStroke = [pt];
      strokes.push(currentStroke);
      markNear(pt);
      redraw();
    });

    this._on(cv, 'pointermove', (e) => {
      if (!drawing || roundLocked || !currentStroke) return;
      e.preventDefault();
      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
      for (const ev of events) {
        const pt = getPos(ev);
        currentStroke.push(pt);
        markNear(pt);
      }
      redraw();
    });

    const endTrace = () => {
      drawing = false;
      currentStroke = null;
    };
    this._on(cv, 'pointerup', endTrace);
    this._on(cv, 'pointercancel', endTrace);
    this._on(cv, 'touchmove', (e) => e.preventDefault(), { passive: false });

    this._on(this.container.querySelector('#trace-clear-btn'), 'click', () => {
      sound.playTap();
      loadRound();
    });

    this._on(this.container.querySelector('#trace-skip-btn'), 'click', () => {
      if (roundLocked) return;
      sound.playTap();
      roundIdx += 1;
      this._setScore(Math.min(roundIdx, items.length), items.length);
      if (roundIdx >= items.length) {
        roundLocked = true;
        drawing = false;
        this._finishGame(items.length, items.length, items.length);
      } else {
        loadRound();
      }
    });

    loadRound();
  }

  /* =====================================================================
     3. CAR PICKER + 3-LANE IPAD DRIVING GAME (Numbers / Colors / ABC / Fruits)
     ===================================================================== */
  _mountDrive() {
    const mode = (this.game.params || {}).mode || 'numbers';
    const cars = [
      { id: 'racer', emoji: '🏎️', name: 'Xe Đua Đỏ', color: '#FF4D6D' },
      { id: 'fire', emoji: '🚒', name: 'Xe Cứu Hỏa', color: '#EF4444' },
      { id: 'police', emoji: '🚓', name: 'Xe Cảnh Sát', color: '#2563EB' },
      { id: 'bus', emoji: '🚌', name: 'Xe Buýt Vàng', color: '#F59E0B' },
      { id: 'truck', emoji: '🚚', name: 'Xe Tải Xanh', color: '#10B981' },
      { id: 'rocket', emoji: '🚀', name: 'Tàu Tên Lửa', color: '#8B5CF6' },
    ];

    const targetPool =
      mode === 'colors'
        ? [
            { val: 'ĐỎ', bg: '#EF4444', speak: 'quả bóng màu đỏ' },
            { val: 'VÀNG', bg: '#EAB308', speak: 'quả bóng màu vàng' },
            { val: 'XANH LÁ', bg: '#22C55E', speak: 'quả bóng màu xanh lá' },
            { val: 'XANH BIỂN', bg: '#2E9BFF', speak: 'quả bóng màu xanh dương' },
            { val: 'TÍM', bg: '#9333EA', speak: 'quả bóng màu tím' },
          ]
        : mode === 'abc'
          ? [
              { val: 'A', bg: '#FF5DA2', speak: speakVietLetter('A') },
              { val: 'Ă', bg: '#FF9F1C', speak: speakVietLetter('Ă') },
              { val: 'B', bg: '#25C27A', speak: speakVietLetter('B') },
              { val: 'C', bg: '#2E9BFF', speak: speakVietLetter('C') },
              { val: 'O', bg: '#8B5CF6', speak: speakVietLetter('O') },
              { val: 'M', bg: '#EF4444', speak: speakVietLetter('M') },
            ]
          : mode === 'fruits'
            ? [
                { val: '🍊', label: 'Quả Cam', bg: '#FF981A', speak: 'quả cam' },
                { val: '🍎', label: 'Quả Táo', bg: '#EF4444', speak: 'quả táo đỏ' },
                { val: '🍓', label: 'Dâu Tây', bg: '#EC4899', speak: 'quả dâu tây' },
                { val: '🍌', label: 'Quả Chuối', bg: '#EAB308', speak: 'quả chuối vàng' },
                { val: '🍇', label: 'Chùm Nho', bg: '#9333EA', speak: 'chùm nho tím' },
              ]
            : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({
                val: String(n),
                bg: '#2E9BFF',
                speak: `số ${numberToWordVN(n)}`,
              }));

    const goals = shuffle(targetPool).slice(0, 5);
    let selectedCar = cars[0];

    const renderGarage = () => {
      this._renderShell(
        `
        <div class="car-garage-stage">
          <h3 style="text-align:center;margin-bottom:12px;color:var(--ink-900);">🚗 Chọn chiếc xe bé thích nhất để xuất phát nhé!</h3>
          <div class="car-picker-grid">
            ${cars
              .map(
                (c, i) => `
              <button type="button" class="car-choice-card ${i === 0 ? 'selected' : ''}" data-car="${c.id}" style="--car-col:${c.color};">
                <div class="car-choice-emoji">${c.emoji}</div>
                <strong>${c.name}</strong>
              </button>`
              )
              .join('')}
          </div>
          <div style="text-align:center;margin-top:16px;">
            <button type="button" class="btn btn-success btn-lg" id="drive-start-btn">🏁 Bắt Đầu Lái Xe Ngay!</button>
          </div>
        </div>
        `,
        '🚗 Chọn xe rồi chạm trực tiếp vào 3 làn đường trên iPad để lái!'
      );

      this._setPrompt(
        'Bé chọn chiếc xe yêu thích rồi bấm Bắt Đầu Lái Xe nhé!',
        `Chào ${this.child.name}! Bé chạm chọn chiếc xe mà con thích nhất, rồi bấm Bắt Đầu Lái Xe nhé!`
      );

      this.container.querySelectorAll('[data-car]').forEach((btn) => {
        this._on(btn, 'click', () => {
          sound.unlockFromGesture();
          sound.playCarHorn();
          selectedCar = cars.find((x) => x.id === btn.dataset.car) || cars[0];
          this.container.querySelectorAll('[data-car]').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });

      this._on(this.container.querySelector('#drive-start-btn'), 'click', () => {
        sound.unlockFromGesture();
        sound.playCarHorn();
        startDriving();
      });
    };

    const startDriving = () => {
      const arena = this.container.querySelector('#touch-arena');
      if (!arena) return;
      arena.innerHTML = `
        <div class="drive-stage">
          <div class="drive-target-banner" id="drive-target-pill">🎯 Tìm: ...</div>
          <div class="drive-canvas-wrap" id="drive-wrap">
            <canvas id="drive-canvas" class="touch-canvas"></canvas>
          </div>
          <div class="drive-controls-row">
            <button type="button" class="btn btn-primary btn-lg drive-steer-btn" id="drive-left-btn">⬅️ Làn Trái</button>
            <button type="button" class="btn btn-sun btn-lg drive-steer-btn" id="drive-mid-btn">⬆️ Làn Giữa</button>
            <button type="button" class="btn btn-coral btn-lg drive-steer-btn" id="drive-right-btn">Làn Phải ➡️</button>
          </div>
        </div>
      `;

      const wrap = this.container.querySelector('#drive-wrap');
      const cv = this.container.querySelector('#drive-canvas');
      const W = Math.min(600, Math.max(300, (wrap.clientWidth || 520) - 4));
      const H = Math.min(390, Math.max(300, Math.round(W * 0.68)));
      const { ctx } = setupHiDpiCanvas(cv, W, H);

      const roadLeft = W * 0.14;
      const roadW = W * 0.72;
      const laneW = roadW / 3;
      const laneX = (lane) => roadLeft + laneW * (lane + 0.5);

      let goalIdx = 0;
      let targetLane = 1;
      let carX = laneX(1);
      const carY = H - 64;
      let roadScroll = 0;
      let wave = [];
      let particles = [];
      let paused = false;

      const spawnWave = () => {
        const goal = goals[goalIdx];
        const wrongChoices = shuffle(targetPool.filter((t) => t.val !== goal.val)).slice(0, 2);
        const lanes = shuffle([0, 1, 2]);
        wave = [
          { lane: lanes[0], y: -44, item: goal, isCorrect: true },
          { lane: lanes[1], y: -44, item: wrongChoices[0], isCorrect: false },
          { lane: lanes[2], y: -44, item: { val: '🪨', bg: '#64748B', isRock: true }, isCorrect: false },
        ];
      };

      const announceGoal = () => {
        const g = goals[goalIdx];
        const pill = this.container.querySelector('#drive-target-pill');
        if (pill) {
          pill.innerHTML = `🎯 Lái ${selectedCar.emoji} ăn đúng: <span style="background:${g.bg};color:#FFF;padding:3px 12px;border-radius:999px;">${g.label || g.val}</span> (${goalIdx + 1}/${goals.length})`;
        }
        this._setPrompt(
          `Lái ${selectedCar.name} ăn đúng ${g.label || g.val}!`,
          `Bé chạm làn đường lái ${selectedCar.name} ăn đúng ${g.speak} nhé!`
        );
        spawnWave();
      };

      const setLane = (ln) => {
        targetLane = Math.max(0, Math.min(2, ln));
        sound.playTap();
      };

      this._on(this.container.querySelector('#drive-left-btn'), 'pointerdown', (e) => {
        e.preventDefault();
        setLane(0);
      });
      this._on(this.container.querySelector('#drive-mid-btn'), 'pointerdown', (e) => {
        e.preventDefault();
        setLane(1);
      });
      this._on(this.container.querySelector('#drive-right-btn'), 'pointerdown', (e) => {
        e.preventDefault();
        setLane(2);
      });

      // Tap directly on any lane OR swipe on road!
      let swipeStartX = null;
      this._on(cv, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        try {
          cv.setPointerCapture(e.pointerId);
        } catch {}
        const r = cv.getBoundingClientRect();
        const x = e.clientX - r.left;
        swipeStartX = x;
        const lane = Math.floor((x - roadLeft) / laneW);
        setLane(Math.max(0, Math.min(2, lane)));
      });
      this._on(cv, 'pointermove', (e) => {
        if (swipeStartX === null) return;
        e.preventDefault();
        const r = cv.getBoundingClientRect();
        const x = e.clientX - r.left;
        if (Math.abs(x - swipeStartX) > 36) {
          setLane(targetLane + (x > swipeStartX ? 1 : -1));
          swipeStartX = x;
        }
      });
      const clearSwipe = () => {
        swipeStartX = null;
      };
      this._on(cv, 'pointerup', clearSwipe);
      this._on(cv, 'pointercancel', clearSwipe);
      this._on(cv, 'touchmove', (e) => e.preventDefault(), { passive: false });

      const keyFn = (e) => {
        if (e.key === 'ArrowLeft') setLane(targetLane - 1);
        if (e.key === 'ArrowRight') setLane(targetLane + 1);
      };
      this._on(window, 'keydown', keyFn);

      announceGoal();
      let lastTs = performance.now();

      const loop = (now) => {
        if (this.destroyed) return;
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        const speed = 115; // Gentle toddler-friendly speed!
        if (!paused) {
          roadScroll = (roadScroll + speed * 1.45 * dt) % 48;
          carX += (laneX(targetLane) - carX) * Math.min(1, dt * 14);
          for (const obj of wave) {
            obj.y += speed * dt;
          }

          // Check collisions with car
          for (const obj of wave) {
            if (Math.abs(obj.y - carY) < 42 && Math.abs(laneX(obj.lane) - carX) < laneW * 0.44) {
              if (obj.isCorrect) {
                paused = true;
                sound.playCorrect();
                confetti.burst(38);
                for (let p = 0; p < 14; p++) {
                  particles.push({
                    x: carX,
                    y: carY - 12,
                    vx: (Math.random() - 0.5) * 180,
                    vy: -60 - Math.random() * 140,
                    life: 0.7,
                    color: ['#FFD43B', '#FF5DA2', '#25C27A', '#2E9BFF'][p % 4],
                  });
                }
                goalIdx += 1;
                this._setScore(goalIdx, goals.length);
                const cheer = sound.pickReadyPraise();
                this._setFeedback(`🎉 ${cheer}`, 'ok');
                this._cheerAndNext(cheer, () => {
                  if (goalIdx >= goals.length) {
                    this._finishGame(goals.length, goals.length, goals.length);
                  } else {
                    paused = false;
                    this._setFeedback('', 'ok');
                    announceGoal();
                  }
                }, 900);
              } else {
                sound.playRetry();
                this._setFeedback('🚗 Ôi đụng nhầm rồi, không sao! Bé lái sang làn có đáp án đúng nhé!', 'retry');
                sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
                spawnWave();
              }
              break;
            }
          }

          // Respawn gently if wave passed bottom
          if (!paused && wave.length && wave[0].y > H + 46) {
            spawnWave();
          }
        }

        // Draw lush kids grass + road
        ctx.fillStyle = '#52D17A';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#3B4861';
        ctx.fillRect(roadLeft, 0, roadW, H);
        // White road borders
        ctx.fillStyle = '#FFF';
        ctx.fillRect(roadLeft, 0, 5, H);
        ctx.fillRect(roadLeft + roadW - 5, 0, 5, H);
        // Dashed lane dividers
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 4;
        ctx.setLineDash([22, 26]);
        ctx.lineDashOffset = -roadScroll;
        for (let i = 1; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(roadLeft + laneW * i, 0);
          ctx.lineTo(roadLeft + laneW * i, H);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Trees along grass edges
        ctx.font = '26px sans-serif';
        ctx.textAlign = 'center';
        for (let ty = -24 + (roadScroll % 96); ty < H + 40; ty += 96) {
          ctx.fillText('🌳', roadLeft * 0.5, ty);
          ctx.fillText('🌻', roadLeft + roadW + roadLeft * 0.5, ty + 40);
        }

        // Draw wave items
        for (const obj of wave) {
          const ox = laneX(obj.lane);
          ctx.save();
          ctx.beginPath();
          ctx.arc(ox, obj.y, 31, 0, Math.PI * 2);
          ctx.fillStyle = obj.item.bg || '#2E9BFF';
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = obj.item.val.length > 3 ? '800 13px "Nunito", sans-serif' : '800 24px "Baloo 2", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(obj.item.val, ox, obj.y + 1);
          ctx.restore();
        }

        // Draw car with glowing halo
        ctx.save();
        ctx.beginPath();
        ctx.arc(carX, carY, 34, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();
        ctx.font = '46px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(selectedCar.emoji, carX, carY);
        ctx.restore();

        // Draw star particles
        particles = particles.filter((p) => {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 320 * dt;
          if (p.life <= 0) return false;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 6 * p.life, 0, Math.PI * 2);
          ctx.fill();
          return true;
        });

        this._rafId = requestAnimationFrame(loop);
      };

      this._rafId = requestAnimationFrame(loop);
    };

    renderGarage();
  }

  /* =====================================================================
     4. FLOATING BUBBLE POP (Tiếng Anh Bé Vui / Bé Học Chữ)
     ===================================================================== */
  _mountBubble() {
    const pack = (this.game.params || {}).pack || 'en_monkey';
    const pool =
      pack === 'en_monkey'
        ? [
            { id: 'apple', label: 'APPLE', sub: 'Quả Táo', emoji: '🍎', speak: `Quả táo tiếng Anh là ${enSay('apple')}! Bé chạm nổ quả bóng ${enSay('apple')} nhé!` },
            { id: 'cat', label: 'CAT', sub: 'Con Mèo', emoji: '🐱', speak: `Con mèo tiếng Anh là ${enSay('cat')}! Đập bóng ${enSay('cat')} nào!` },
            { id: 'dog', label: 'DOG', sub: 'Con Chó', emoji: '🐶', speak: `Con chó tiếng Anh là ${enSay('dog')}! Chạm bóng ${enSay('dog')} nhé!` },
            { id: 'sun', label: 'SUN', sub: 'Mặt Trời', emoji: '☀️', speak: `Mặt trời tiếng Anh là ${enSay('sun')}! Chạm bóng ${enSay('sun')} nào!` },
            { id: 'star', label: 'STAR', sub: 'Ngôi Sao', emoji: '⭐', speak: `Ngôi sao tiếng Anh là ${enSay('star')}! Bé đập bóng ${enSay('star')} nhé!` },
            { id: 'fish', label: 'FISH', sub: 'Con Cá', emoji: '🐟', speak: `Con cá tiếng Anh là ${enSay('fish')}! Chạm bóng ${enSay('fish')} nào!` },
            { id: 'car', label: 'CAR', sub: 'Xe Ô Tô', emoji: '🚗', speak: `Xe ô tô tiếng Anh là ${enSay('car')}! Bé đập bóng ${enSay('car')} nhé!` },
          ]
        : pack === 'vi_abc'
          ? ['A', 'Ă', 'Â', 'O', 'Ô', 'Ơ', 'E', 'Ê', 'B', 'C', 'M'].map((ch) => ({
              id: ch,
              label: ch,
              sub: `Chữ ${ch}`,
              emoji: '🔤',
              speak: `Bé chạm nổ quả bóng mang chữ ${ch} thật nhanh nhé!`,
            }))
          : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({
              id: String(n),
              label: String(n),
              sub: `Số ${numberToWordVN(n)}`,
              emoji: '🔢',
              speak: `Bé đập nổ quả bóng có số ${numberToWordVN(n)} nhé!`,
            }));

    const goals = shuffle(pool).slice(0, 5);
    let roundIdx = 0;
    let mistakes = 0;

    this._renderShell(
      `
      <div class="bubble-sky" id="bubble-sky"></div>
      `,
      '🫧 Chạm trực tiếp vào quả bong bóng đúng trên màn hình iPad!'
    );

    const sky = this.container.querySelector('#bubble-sky');
    const colors = [
      'linear-gradient(135deg,#FF7EB3,#FF4D6D)',
      'linear-gradient(135deg,#5BC0FF,#2E9BFF)',
      'linear-gradient(135deg,#52E5A8,#10B981)',
      'linear-gradient(135deg,#FFD43B,#F59E0B)',
      'linear-gradient(135deg,#C084FC,#8B5CF6)',
      'linear-gradient(135deg,#FB923C,#F97316)',
    ];

    const renderRound = () => {
      const target = goals[roundIdx];
      const distractors = shuffle(pool.filter((x) => x.id !== target.id)).slice(0, 5);
      const bubbles = shuffle([target, ...distractors]);
      this._setPrompt(
        `🫧 Chạm nổ bong bóng: ${target.label} (${target.sub})!`,
        target.speak
      );
      this._setFeedback('', 'ok');

      sky.innerHTML = bubbles
        .map(
          (b, i) => `
        <button type="button" class="pop-bubble-btn anim-float" data-bid="${escapeHtml(b.id)}"
          style="background:${colors[i % colors.length]};animation-delay:${(i * 0.28).toFixed(2)}s;">
          <span class="pop-bubble-emoji">${b.emoji}</span>
          <strong class="pop-bubble-label">${escapeHtml(b.label)}</strong>
        </button>`
        )
        .join('');

      let locked = false;
      sky.querySelectorAll('.pop-bubble-btn').forEach((btn) => {
        this._on(btn, 'pointerdown', (e) => {
          e.preventDefault();
          if (locked) return;
          sound.unlockFromGesture();
          if (btn.dataset.bid === target.id) {
            locked = true;
            btn.classList.add('is-popped');
            sound.playPop();
            sound.playCorrect();
            confetti.burst(40);
            roundIdx += 1;
            this._setScore(roundIdx, goals.length);
            const cheer = sound.pickReadyPraise();
            this._setFeedback(`🫧 BÙM! Đúng là ${target.label} (${target.sub})!`, 'ok');
            this._cheerAndNext(cheer, () => {
              if (roundIdx >= goals.length) {
                this._finishGame(goals.length, goals.length, Math.max(1, goals.length - mistakes));
              } else {
                renderRound();
              }
            }, 850);
          } else {
            mistakes += 1;
            sound.playRetry();
            btn.classList.add('is-wiggle');
            this._setFeedback(`🫧 Chưa phải quả bóng này! Bé tìm ${target.label} nhé!`, 'retry');
            sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
            this._later(() => btn.classList.remove('is-wiggle'), 450);
          }
        });
      });
    };

    renderRound();
  }

  /* =====================================================================
     5. DRAG-AND-DROP + 1-TAP BASKET SORTING (Khan Kids Style)
     ===================================================================== */
  _mountSort() {
    const pack = (this.game.params || {}).pack || 'vehicles';
    const cfg =
      pack === 'animals'
        ? {
            bins: [
              { id: 'land', title: '🌿 Sống Trên Cạn', bg: '#ECFDF5', border: '#34D399' },
              { id: 'water', title: '🌊 Sống Dưới Nước', bg: '#E0F2FE', border: '#38BDF8' },
            ],
            items: shuffle([
              { id: 'i1', icon: 'fish', name: 'Cá Vàng', bin: 'water' },
              { id: 'i2', icon: 'elephant', name: 'Chú Voi', bin: 'land' },
              { id: 'i3', icon: 'whale', name: 'Cá Voi', bin: 'water' },
              { id: 'i4', icon: 'lion', name: 'Sư Tử', bin: 'land' },
              { id: 'i5', icon: 'cat', name: 'Mèo Cam', bin: 'land' },
            ]),
          }
        : pack === 'colors'
          ? {
              bins: [
                { id: 'red', title: '🔴 Giỏ Đỏ', bg: '#FFF1F2', border: '#FB7185' },
                { id: 'yellow', title: '🟡 Giỏ Vàng', bg: '#FEFCE8', border: '#FACC15' },
                { id: 'green', title: '🟢 Giỏ Xanh', bg: '#ECFDF5', border: '#34D399' },
              ],
              items: shuffle([
                { id: 'i1', icon: 'apple', name: 'Táo Đỏ', bin: 'red' },
                { id: 'i2', icon: 'banana', name: 'Chuối Vàng', bin: 'yellow' },
                { id: 'i3', icon: 'broccoli', name: 'Bông Cải Xanh', bin: 'green' },
                { id: 'i4', icon: 'strawberry', name: 'Dâu Đỏ', bin: 'red' },
                { id: 'i5', icon: 'sun', name: 'Mặt Trời Vàng', bin: 'yellow' },
              ]),
            }
          : {
              bins: [
                { id: 'sky', title: '☁️ Bầu Trời', bg: '#E0F2FE', border: '#38BDF8' },
                { id: 'road', title: '🛣️ Đường Bộ', bg: '#FEF3C7', border: '#F59E0B' },
                { id: 'sea', title: '🌊 Biển Khơi', bg: '#ECFDF5', border: '#10B981' },
              ],
              items: shuffle([
                { id: 'i1', icon: 'plane', name: 'Máy Bay', bin: 'sky' },
                { id: 'i2', icon: 'car', name: 'Xe Ô Tô', bin: 'road' },
                { id: 'i3', icon: 'boat', name: 'Thuyền Buồm', bin: 'sea' },
                { id: 'i4', icon: 'fire-truck', name: 'Xe Cứu Hỏa', bin: 'road' },
                { id: 'i5', icon: 'rocket', name: 'Tên Lửa', bin: 'sky' },
              ]),
            };

    let idx = 0;
    let mistakes = 0;
    let stepLocked = false;

    this._renderShell(
      `
      <div class="sort-stage">
        <div class="sort-item-dock" id="sort-dock"></div>
        <div class="sort-bins-grid" style="grid-template-columns:repeat(${cfg.bins.length}, minmax(0,1fr));" id="sort-bins">
          ${cfg.bins
            .map(
              (b) => `
            <button type="button" class="sort-bin-card" data-bin="${b.id}" style="background:${b.bg};border-color:${b.border};">
              <div class="sort-bin-title">${b.title}</div>
              <div class="sort-bin-items" data-bin-list="${b.id}"></div>
            </button>`
            )
            .join('')}
        </div>
      </div>
      `,
      '🧩 Kéo thả hình vào giỏ hoặc chạm trực tiếp vào giỏ đúng trên iPad!'
    );

    const dock = this.container.querySelector('#sort-dock');
    const binsEl = this.container.querySelector('#sort-bins');

    const handleChoice = (binId) => {
      if (stepLocked) return;
      const cur = cfg.items[idx];
      if (!cur) return;
      if (binId === cur.bin) {
        stepLocked = true;
        sound.playCorrect();
        confetti.burst(34);
        const list = binsEl.querySelector(`[data-bin-list="${binId}"]`);
        if (list) list.innerHTML += `<span class="sort-placed-chip">${renderIconSvg(cur.icon, 36)}</span>`;
        idx += 1;
        this._setScore(idx, cfg.items.length);
        const cheer = sound.pickReadyPraise();
        this._setFeedback(`🌟 Chuẩn rồi! ${cur.name} đã về đúng chỗ!`, 'ok');
        if (idx >= cfg.items.length) {
          dock.innerHTML = '<div style="font-size:1.5rem;font-weight:900;color:#059669;">🎉 Xếp xong hết rồi!</div>';
          this._finishGame(cfg.items.length, cfg.items.length, Math.max(1, cfg.items.length - mistakes));
        } else {
          this._cheerAndNext(cheer, () => {
            stepLocked = false;
            renderCurrent();
          }, 700);
        }
      } else {
        mistakes += 1;
        sound.playRetry();
        this._setFeedback(`💡 Chưa đúng giỏ này đâu bé ơi! Mình thử giỏ khác cho ${cur.name} nhé!`, 'retry');
        sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
      }
    };

    binsEl.querySelectorAll('[data-bin]').forEach((binBtn) => {
      this._on(binBtn, 'click', () => {
        sound.unlockFromGesture();
        handleChoice(binBtn.dataset.bin);
      });
    });

    const renderCurrent = () => {
      const cur = cfg.items[idx];
      if (!cur) return;
      this._setPrompt(
        `Đưa "${cur.name}" về đúng giỏ nào nhỉ? (Kéo thả hoặc chạm giỏ)`,
        `Bé hãy kéo thả hoặc chạm vào giỏ đúng để đưa ${cur.name} về nhà nhé!`
      );
      dock.innerHTML = `
        <div class="sort-drag-card anim-pop" id="sort-active-card">
          ${renderIconSvg(cur.icon, 78)}
          <strong>${cur.name}</strong>
          <span style="font-size:0.76rem;color:var(--ink-500);">👆 Kéo vào giỏ hoặc chạm giỏ dưới</span>
        </div>
      `;

      const card = dock.querySelector('#sort-active-card');
      let dragging = false;
      let startX = 0;
      let startY = 0;

      this._on(card, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        card.setPointerCapture(e.pointerId);
        card.classList.add('is-dragging');
      });

      this._on(card, 'pointermove', (e) => {
        if (!dragging) return;
        e.preventDefault();
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        card.style.transform = `translate(${dx}px, ${dy}px) scale(1.06)`;
      });

      const dropCard = (e) => {
        if (!dragging) return;
        dragging = false;
        card.classList.remove('is-dragging');
        card.style.transform = '';
        // Hit-test pointer against bin rects
        const px = e.clientX;
        const py = e.clientY;
        let hitBin = null;
        binsEl.querySelectorAll('[data-bin]').forEach((b) => {
          const r = b.getBoundingClientRect();
          if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) {
            hitBin = b.dataset.bin;
          }
        });
        if (hitBin) handleChoice(hitBin);
      };

      this._on(card, 'pointerup', dropCard);
      this._on(card, 'pointercancel', () => {
        dragging = false;
        card.classList.remove('is-dragging');
        card.style.transform = '';
      });
    };

    renderCurrent();
  }

  /* =====================================================================
     6. RAINBOW XYLOPHONE STUDIO (Khan Kids Guided Light-Up Songs)
     ===================================================================== */
  _mountXylo() {
    const keys = [
      { idx: 0, name: 'Đồ', freq: 523.25, color: '#FF4D6D' },
      { idx: 1, name: 'Rê', freq: 587.33, color: '#FF8C42' },
      { idx: 2, name: 'Mi', freq: 659.25, color: '#FFD43B' },
      { idx: 3, name: 'Fa', freq: 698.46, color: '#25C27A' },
      { idx: 4, name: 'Sol', freq: 783.99, color: '#2E9BFF' },
      { idx: 5, name: 'La', freq: 880.0, color: '#6366F1' },
      { idx: 6, name: 'Si', freq: 987.77, color: '#A855F7' },
      { idx: 7, name: 'Đố', freq: 1046.5, color: '#EC4899' },
    ];

    const songs = [
      { id: 'sao', title: '⭐ Ngôi Sao Nhỏ (Twinkle)', notes: [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0] },
      { id: 'buom', title: '🦋 Kìa Con Bướm Vàng', notes: [0, 1, 2, 0, 0, 1, 2, 0, 2, 3, 4, 2, 3, 4] },
      { id: 'vit', title: '🦆 Một Con Vịt', notes: [0, 2, 4, 4, 5, 4, 2, 0, 1, 2, 4, 2, 0] },
      { id: 'free', title: '🎹 Tự Do Sáng Tác', notes: [] },
    ];

    const startFree = this.game.params && this.game.params.mode === 'free';
    const startClassic = this.game.params && this.game.params.songPack === 'classic';
    let activeSong = startFree ? songs[3] : startClassic ? songs[1] : songs[0];
    let step = 0;
    let freeHits = 0;

    this._renderShell(
      `
      <div class="xylo-stage">
        <div class="filter-strip" style="justify-content:center;margin-bottom:14px;">
          ${songs.map((s) => `<button type="button" class="stage-filter-pill ${s.id === activeSong.id ? 'active' : ''}" data-song="${s.id}">${s.title}</button>`).join('')}
        </div>

        <div class="xylo-keys-row" id="xylo-keys">
          ${keys
            .map(
              (k) => `
            <button type="button" class="xylo-bar" data-k="${k.idx}" style="background:${k.color};height:${196 - k.idx * 9}px;">
              <span class="xylo-screw"></span>
              <strong>${k.name}</strong>
              <span class="xylo-screw"></span>
            </button>`
            )
            .join('')}
        </div>

        <div style="text-align:center;margin-top:16px;">
          <button type="button" class="btn btn-success btn-sm" id="xylo-done-btn" style="display:none;">🏅 Nhận Phiếu Bé Ngoan Nhạc Sĩ Nhí!</button>
        </div>
      </div>
      `,
      '🎹 Chạm phím đàn đang phát sáng trên iPad để đánh nhạc siêu hay!'
    );

    const highlightNext = () => {
      this.container.querySelectorAll('.xylo-bar').forEach((b) => b.classList.remove('is-guide'));
      if (activeSong.notes.length > 0 && step < activeSong.notes.length) {
        const nextK = activeSong.notes[step];
        const bar = this.container.querySelector(`.xylo-bar[data-k="${nextK}"]`);
        if (bar) bar.classList.add('is-guide');
      }
    };

    const selectSong = (sid) => {
      activeSong = songs.find((s) => s.id === sid) || songs[0];
      step = 0;
      this.container.querySelectorAll('[data-song]').forEach((b) => b.classList.toggle('active', b.dataset.song === activeSong.id));
      const doneBtn = this.container.querySelector('#xylo-done-btn');
      if (doneBtn) doneBtn.style.display = activeSong.id === 'free' ? 'inline-flex' : 'none';
      if (activeSong.notes.length) {
        this._setScore(0, activeSong.notes.length);
        this._setPrompt(
          `Chạm phím đàn đang phát sáng để chơi bài "${activeSong.title}"!`,
          `Bé chạm vào phím đàn cầu vồng đang tỏa sáng để đánh bài hát thật hay nhé!`
        );
      } else {
        this._setPrompt('Chế độ Tự Do: Bé thỏa sức sáng tác bản nhạc cầu vồng nhé!', 'Bé chạm bất kỳ phím đàn nào để tự sáng tác bản nhạc thật vui nhé!');
      }
      highlightNext();
    };

    this.container.querySelectorAll('[data-song]').forEach((btn) => {
      this._on(btn, 'click', () => {
        sound.unlockFromGesture();
        sound.playTap();
        selectSong(btn.dataset.song);
      });
    });

    this.container.querySelectorAll('.xylo-bar').forEach((bar) => {
      this._on(bar, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        const kIdx = Number(bar.dataset.k);
        const keyObj = keys[kIdx];
        sound.playXyloNote(keyObj.freq);
        bar.classList.add('is-hit');
        this._later(() => bar.classList.remove('is-hit'), 180);

        if (activeSong.notes.length > 0) {
          if (kIdx === activeSong.notes[step]) {
            step += 1;
            this._setScore(step, activeSong.notes.length);
            highlightNext();
            if (step >= activeSong.notes.length) {
              this._setFeedback('🎶 Bản nhạc tuyệt đỉnh! Cả lớp vỗ tay khen nhạc sĩ nhí!', 'ok');
              this._finishGame(5, 5, 5);
            }
          }
        } else {
          freeHits += 1;
          this._setScore(Math.min(5, Math.ceil(freeHits / 2)), 5);
        }
      });
    });

    this._on(this.container.querySelector('#xylo-done-btn'), 'click', () => {
      if (freeHits < 5) {
        sound.playRetry();
        this._setFeedback('🎹 Bé chạm đàn thêm vài nốt nhạc cầu vồng thật hay nữa rồi nhận Phiếu Bé Ngoan nhé!', 'hint');
        return;
      }
      this._finishGame(5, 5, 5);
    });

    selectSong(songs[0].id);
  }
}
