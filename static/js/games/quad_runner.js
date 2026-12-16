/**
 * Vuihoccungcon v7.3 — Màn chơi 4 đáp án (bé 4–5 tuổi, không dùng camera).
 *
 * - Dùng lại toàn bộ câu hỏi của GameSessionRunner (prompt, hình minh hoạ, gợi ý, lời khen)
 * - Mỗi câu có 4 thẻ đáp án lớn A/B/C/D: đáp án đúng + đáp án sai gốc + 2 đáp án sai bổ sung (extraChoices)
 * - Chạm / bấm chuột / phím 1–4 (hoặc A–D) để chọn; sai 2 lần cô Trang chỉ đáp án đúng
 * - Bé 2–3 tuổi vẫn chơi GameSessionRunner (camera nghiêng đầu 2 đáp án)
 */

import { GameSessionRunner, shuffle } from './engine.js';
import { sound, randomPraise } from '../audio.js';
import { COACH_LINES, TEACHER_NAME, pickCoachLine, stripLangTags } from '../coach-lines.js';
import { confetti, showAnswerFx } from '../confetti.js';
import { renderTeacherSvg } from '../svg-art.js';
import { bindSafeTapDelegated } from './touch_common.js';

const OPTION_BADGES = ['A', 'B', 'C', 'D'];
const OPTION_COLORS = ['#2E9BFF', '#FF5DA2', '#22B573', '#F59E0B'];
const QUAD_UNLOCK_MS = 180;
const QUAD_IDLE_FIRST_MS = 18000;
const QUAD_IDLE_SECOND_MS = 32000;

const QUAD_LINES = {
  idleFirst: 'Bé yêu ơi, cô Trang vẫn đang đợi con nè. Con chạm vào một đáp án để chọn nhé!',
  retry: [
    'Chưa đúng rồi con yêu. Mình nhìn kỹ lại, rồi chọn đáp án khác nhé!',
    'Gần đúng rồi bé ơi. Con nghe cô gợi ý, rồi chọn lại nha.',
    'Không sao hết con ạ. Mình thử một đáp án khác xem nào!',
  ],
  modelAnswer: (label) =>
    `Để cô Trang chỉ cho con nhé. Đáp án đúng là ${label} đó con. Lần sau con sẽ làm thật giỏi nha!`,
};

/** Đổi lời dặn "nghiêng đầu" thành "chạm" cho chế độ 4 đáp án. */
export function toTapWording(text) {
  return String(text || '')
    .replace(/nghiêng đầu sang trái,?\s*hoặc sang phải/gi, 'chạm vào đáp án đúng')
    .replace(/nghiêng đầu chọn/gi, 'chạm chọn')
    .replace(/nghiêng đầu/gi, 'chạm')
    .replace(/hai hình bên trái và bên phải/gi, 'các đáp án bên dưới')
    .replace(/(^|\s)(trong )?hai (giỏ|bạn|tòa tháp|tháp|hình|thẻ|đáp án|chiếc|quả|con|bức tranh|ô|đồ vật)(?=[\s,.!?…]|$)/gi, (m, sp, pre, noun) => `${sp}${pre || ''}các ${noun}`)
    .replace(/bên trái hay (giỏ |bạn |thẻ |hình )?bên phải/gi, 'nào')
    .replace(/(^|\s)(trong) 2 (hình|bạn|thẻ|giỏ)(?=\s)/gi, (m, sp, tr, noun) => `${sp}${tr} các ${noun}`);
}

// Nhãn thẻ chỉ vị trí trái/phải (dành cho camera) -> bỏ vị trí khi xếp 4 thẻ
const SIDE_WORD_RE = /\s*(\((trái|phải)\)|bên\s+(trái|phải)|(trái|phải)\s*$)/gi;
function hasSideWords(text) {
  SIDE_WORD_RE.lastIndex = 0;
  return SIDE_WORD_RE.test(String(text || ''));
}
function stripSideWords(text) {
  return String(text || '').replace(SIDE_WORD_RE, ' ').replace(/\s+/g, ' ').trim();
}

/** Ghép đáp án đúng + sai + đáp án bổ sung thành danh sách 4 lựa chọn đã trộn. */
export function buildQuadOptions(round) {
  const left = round.leftChoice || {};
  const right = round.rightChoice || {};
  const correct = round.correctSide === 'left' ? left : right;
  const wrong = round.correctSide === 'left' ? right : left;
  const keyOf = (o) => `${stripLangTags(o.label || '').toLowerCase()}|${o.visual || ''}`;
  const seen = new Set([keyOf(correct)]);
  const wrongs = [];
  for (const w of [wrong, ...(round.extraChoices || [])]) {
    if (!w || !w.visual) continue;
    // Không cho 2 thẻ giống hệt nhau
    const key = keyOf(w);
    if (seen.has(key)) continue;
    seen.add(key);
    wrongs.push({ ...w, isCorrect: false });
    if (wrongs.length >= 3) break;
  }
  const options = shuffle([{ ...correct, isCorrect: true }, ...wrongs]);

  // Chuẩn hoá nhãn: bỏ "bên trái/phải", nhãn trùng nhau thì thêm chữ cái A/B/C/D
  const sided = options.map((o) => hasSideWords(o.label));
  const base = options.map((o, i) => (sided[i] ? stripSideWords(stripLangTags(o.label)) : o.label || ''));
  const counts = {};
  base.forEach((b) => {
    const k = stripLangTags(b).toLowerCase();
    if (k) counts[k] = (counts[k] || 0) + 1;
  });
  options.forEach((o, i) => {
    const k = stripLangTags(base[i]).toLowerCase();
    o.label = k && counts[k] > 1 ? `${base[i]} ${OPTION_BADGES[i]}` : base[i];
    if (o.speak && hasSideWords(o.speak)) o.speak = stripLangTags(o.label);
  });
  return { options, correctIndex: options.findIndex((o) => o.isCorrect) };
}

export class QuadChoiceRunner extends GameSessionRunner {
  constructor(container, config) {
    super(container, config);
    this.mode = 'quad';
    this.cameraDesired = false;
    this.quad = this.rounds.map((r) => buildQuadOptions(r));
  }

  start() {
    this.keyHandler = (e) => {
      if (this.destroyed || this.phase !== 'listening') return;
      const k = String(e.key || '').toLowerCase();
      const idx = ['1', '2', '3', '4'].indexOf(k) >= 0 ? Number(k) - 1 : ['a', 'b', 'c', 'd'].indexOf(k);
      if (idx >= 0 && idx < (this.quad[this.currentIdx]?.options.length || 0)) {
        e.preventDefault();
        this._submitChoice(idx);
      }
    };
    window.addEventListener('keydown', this.keyHandler);
    this.startedAt = Date.now();
    sound.warmCoreClips();
    this._mountQuadScaffold();
    this._startRound();
  }

  _mountQuadScaffold() {
    this.container.innerHTML = `
      <div class="tilt-shell quad-shell anim-pop">
        <div class="game-topbar game-top-mini">
          <button type="button" class="icon-btn-big" id="game-back-btn" title="Thoát" aria-label="Thoát">🏠</button>
          <div class="game-progress-dots" id="tilt-round-dots"></div>
          <span class="score-pill-big" id="tilt-score-pill">⭐ 0/${this.rounds.length}</span>
        </div>

        <div class="game-board quad-board" id="quad-board">
          <div class="audio-sync-veil" aria-live="polite"><span class="audio-sync-pill">🎙️ Cô Trang đang mở câu hỏi...</span></div>
          <div class="teacher-bubble">
            <div class="teacher-avatar">${renderTeacherSvg(54)}</div>
            <div style="flex:1;">
              <div class="prompt-text" id="game-prompt-text" style="font-size:clamp(1.2rem,2.2vw,1.5rem);"></div>
            </div>
            <button type="button" class="icon-btn-big" id="btn-speak-prompt" title="Nghe lại" aria-label="Nghe lại">🔊</button>
          </div>

          <div class="tilt-question-stage" id="tilt-question-stage"></div>

          <div class="quad-choices-grid" id="quad-grid" role="group" aria-label="Chọn 1 trong 4 đáp án"></div>

          <div id="game-feedback" class="feedback-banner" aria-live="polite"></div>

          <div class="game-icon-bar">
            <button type="button" class="icon-btn-big icon-btn-hint" id="btn-hint-prompt" title="Gợi ý" aria-label="Gợi ý">💡</button>
            <button type="button" class="icon-btn-big ${sound.bgmEnabled ? 'is-on' : ''}" id="btn-toggle-bgm" data-bgm-toggle="icon" title="${sound.bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}" aria-label="Bật tắt nhạc nền">${sound.bgmEnabled ? '🎶' : '🔕'}</button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelector('#game-back-btn').addEventListener('click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });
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
    this.container.querySelector('#btn-hint-prompt').addEventListener('click', () => {
      sound.playTap();
      const round = this.rounds[this.currentIdx];
      if (!round) return;
      const hintMsg = toTapWording(round.hint || 'Bé nhìn thật kỹ các đáp án bên dưới cùng cô Trang nhé!');
      this._setFeedback(`💡 ${hintMsg}`, 'hint');
      sound.speakScript(hintMsg, { force: true, gentle: true });
      if (typeof round.onHint === 'function') round.onHint(this.container.querySelector('#tilt-question-stage'));
    });
    const bgmBtn = this.container.querySelector('#btn-toggle-bgm');
    if (bgmBtn) {
      const syncBgm = () => {
        bgmBtn.classList.toggle('is-on', sound.bgmEnabled);
        bgmBtn.textContent = sound.bgmEnabled ? '🎶' : '🔕';
        bgmBtn.title = sound.bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền';
      };
      bgmBtn.addEventListener('click', () => {
        sound.unlockFromGesture();
        sound.playTap();
        sound.toggleBgm();
        syncBgm();
      });
      window.addEventListener('vtbn-bgm-change', syncBgm);
      this._tapDisposers.push(() => window.removeEventListener('vtbn-bgm-change', syncBgm));
    }
    const quadGrid = this.container.querySelector('#quad-grid');
    this._tapDisposers.push(
      bindSafeTapDelegated(quadGrid, '.quad-card-say, .quad-card', (e, target) => {
        if (target.classList.contains('quad-card-say')) {
          e.stopPropagation();
          sound.unlockFromGesture();
          sound.playTap();
          const opt = this.quad[this.currentIdx]?.options[Number(target.dataset.sayOpt)];
          const sayText = opt?.speak || stripLangTags(opt?.label || '');
          if (sayText) sound.speakScript(sayText, { force: true, gentle: false, interrupt: true });
          return;
        }
        if (target.disabled || this.phase !== 'listening') return;
        sound.unlockFromGesture();
        this._submitChoice(Number(target.dataset.opt));
      })
    );
  }

  async _startRound() {
    if (this.destroyed) return;
    this._clearIdleTimers();

    if (this.currentIdx >= this.rounds.length) {
      this.phase = 'done';
      const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
      sound.playVictory();
      confetti.burst(115);
      const flowersEst = this.firstTryCorrect / this.rounds.length >= 0.8 ? 3 : 2;
      sound.speakPraise(COACH_LINES.victory(this.child.name, flowersEst));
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
    const { options } = this.quad[this.currentIdx];
    this.hadMistakeThisRound = false;
    this.missesThisRound = 0;
    this.phase = 'intro';
    this._updateHeaderProgress();
    this._setFeedback('', 'ok');

    const myIntro = ++this.introSeq;
    const speakText = toTapWording(round.quadSpeakPrompt || round.speakPrompt || round.prompt);
    const boardEl = this.container.querySelector('#quad-board');
    let prepState = 'ready';
    if (speakText && !sound.hasReadySpeech([speakText])) {
      boardEl?.classList.add('is-audio-syncing');
      prepState = await sound.prepareSpeech([speakText], { maxWaitMs: 1800 });
      if (this.destroyed || myIntro !== this.introSeq) {
        boardEl?.classList.remove('is-audio-syncing');
        return;
      }
    }

    const promptEl = this.container.querySelector('#game-prompt-text');
    const stageEl = this.container.querySelector('#tilt-question-stage');
    if (promptEl) promptEl.textContent = stripLangTags(toTapWording(round.quadPrompt || round.prompt));
    if (stageEl) {
      stageEl.dataset.roundToken = String(myIntro);
      stageEl.innerHTML = '';
      if (typeof round.renderQuestion === 'function') {
        stageEl.style.display = 'flex';
        round.renderQuestion(stageEl, myIntro);
      } else if (round.questionHtml) {
        stageEl.style.display = 'flex';
        // Câu so sánh 4 đáp án: "CAO HƠN" -> "CAO NHẤT"
        stageEl.innerHTML =
          round.quadQuestionHtml || (round.quadSuperlative ? round.questionHtml.replace(/HƠN/g, 'NHẤT') : round.questionHtml);
      } else {
        stageEl.style.display = 'none';
      }
    }

    const grid = this.container.querySelector('#quad-grid');
    grid.dataset.count = String(options.length);
    grid.innerHTML = options
      .map(
        (opt, i) => `
        <button type="button" class="quad-card" data-opt="${i}" style="--opt-color:${OPTION_COLORS[i]};" aria-label="Đáp án ${OPTION_BADGES[i]}" disabled>
          <span class="quad-badge">${OPTION_BADGES[i]}</span>
          ${opt.speak || opt.label ? `<span class="quad-card-say" data-say-opt="${i}" role="button" title="Nghe đáp án này" aria-label="Nghe đáp án">🔊</span>` : ''}
          <div class="quad-card-visual">${opt.visual || ''}</div>
          ${opt.label ? `<div class="quad-card-label"></div>` : ''}
        </button>`
      )
      .join('');
    grid.querySelectorAll('.quad-card').forEach((card, i) => {
      const lbl = card.querySelector('.quad-card-label');
      if (lbl) lbl.textContent = stripLangTags(options[i].label || '');
    });

    // Bật bảng câu hỏi và cất giọng Cô Trang TRONG CÙNG 1 KHUNG HÌNH (0ms độ trễ!)
    boardEl?.classList.remove('is-audio-syncing');
    const nextRound = this.rounds[this.currentIdx + 1];
    const nextText = nextRound ? toTapWording(nextRound.quadSpeakPrompt || nextRound.speakPrompt || nextRound.prompt) : '';
    let prefetchedNext = false;
    const triggerNextPrefetch = () => {
      if (prefetchedNext || !nextText || this.destroyed || myIntro !== this.introSeq) return;
      prefetchedNext = true;
      sound.prefetch(nextText, { gentle: false });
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

    const unlockDelay = Number(round.unlockDelayMs) > QUAD_UNLOCK_MS ? Number(round.unlockDelayMs) : QUAD_UNLOCK_MS;
    this._later(() => {
      if (this.destroyed || myIntro !== this.introSeq || this.phase !== 'intro') return;
      grid.querySelectorAll('.quad-card').forEach((c) => {
        c.disabled = false;
      });
      this.phase = 'listening';
      this._armIdleReminders(round);
    }, unlockDelay);
  }

  _speakRoundPrompt(round, force = false, { interrupt = true, onStart = null } = {}) {
    const text = toTapWording(round.quadSpeakPrompt || round.speakPrompt || round.prompt);
    return sound.speakScript([text], { force, gentle: false, interrupt, onStart });
  }

  _armIdleReminders(round) {
    this._clearIdleTimers();
    const t1 = setTimeout(() => {
      if (this.destroyed || this.phase !== 'listening' || sound.isSpeakingOrLoading()) return;
      this._setFeedback(`🌸 ${QUAD_LINES.idleFirst}`, 'hint');
      sound.speakScript(QUAD_LINES.idleFirst, { gentle: true });
    }, QUAD_IDLE_FIRST_MS);
    const t2 = setTimeout(() => {
      if (this.destroyed || this.phase !== 'listening' || sound.isSpeakingOrLoading()) return;
      const hintMsg = toTapWording(round.hint || COACH_LINES.idleSecond);
      this._setFeedback(`💡 ${hintMsg}`, 'hint');
      sound.speakScript([COACH_LINES.idleSecond, hintMsg], { gentle: true });
      if (typeof round.onHint === 'function') round.onHint(this.container.querySelector('#tilt-question-stage'));
    }, QUAD_IDLE_SECOND_MS);
    this.idleTimers.push(t1, t2);
  }

  async _submitChoice(idx) {
    if (this.phase !== 'listening' || this.destroyed) return;
    const round = this.rounds[this.currentIdx];
    const { options, correctIndex } = this.quad[this.currentIdx];
    const grid = this.container.querySelector('#quad-grid');
    const cards = grid ? [...grid.querySelectorAll('.quad-card')] : [];
    const card = cards[idx];
    if (!card || card.disabled) return;
    this._clearIdleTimers();

    if (idx === correctIndex) {
      this.phase = 'cooldown';
      this.score += 1;
      if (!this.hadMistakeThisRound) this.firstTryCorrect += 1;
      this._updateHeaderProgress();
      cards.forEach((c) => {
        c.disabled = true;
      });
      card.classList.add('is-correct');
      sound.playCorrect();
      showAnswerFx(card, true, '✅ Đúng rồi! ⭐');
      const explain = round.correctExplain || '';
      const instantCheer = sound.pickReadyPraise();
      this._setFeedback(`🌟 ${explain || instantCheer}`, 'ok');
      // Phát ngay câu khen phấn khởi đã nạp sẵn trong RAM trình duyệt (<5ms — không bao giờ bị trễ!)
      await sound.speakPraise(instantCheer);
      if (this.destroyed) return;
      this._later(() => {
        this.currentIdx += 1;
        this._startRound();
      }, 320);
      return;
    }

    this.hadMistakeThisRound = true;
    this.missesThisRound += 1;
    card.classList.add('is-wrong');
    card.disabled = true;
    sound.playRetry();
    showAnswerFx(card, false, '❌ Chưa đúng, thử lại nhé!');

    if (this.missesThisRound >= 2) {
      this.phase = 'cooldown';
      cards.forEach((c) => {
        c.disabled = true;
      });
      const right = cards[correctIndex];
      if (right) right.classList.add('is-correct');
      const ans = options[correctIndex];
      const ansName = ans?.speak || stripLangTags(ans?.label || '') || `đáp án ${OPTION_BADGES[correctIndex]}`;
      const msg = QUAD_LINES.modelAnswer(ansName);
      this._setFeedback(`🌸 ${QUAD_LINES.modelAnswer(stripLangTags(ans?.label || '') || OPTION_BADGES[correctIndex])}`, 'hint');
      await sound.speakScript(msg, { gentle: true });
      if (this.destroyed) return;
      this.score += 1;
      this._later(() => {
        this.currentIdx += 1;
        this._startRound();
      }, 750);
      return;
    }

    const retryLine = sound.pickReadyRetry();
    const hintLine = toTapWording(round.hint || '');
    this._setFeedback(`💛 ${retryLine} ${hintLine}`, 'retry');
    if (typeof round.onHint === 'function') round.onHint(this.container.querySelector('#tilt-question-stage'));
    // Phát ngay câu nhắc đã nạp sẵn trong RAM (1ms), hiện gợi ý trên màn hình (bấm 💡 để nghe gợi ý dài)
    sound.speakScript(retryLine, { gentle: true });
    this._armIdleReminders(round);
  }
}
