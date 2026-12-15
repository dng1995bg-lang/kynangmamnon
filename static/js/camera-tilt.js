/**
 * Hands-Free Webcam Head-Tilt Controller for Preschoolers (2-5yo) — Vuihoccungcon v4.
 *
 * Ergonomics upgrades (per Claude Pro + Codex architecture):
 * - Native 4:3 wide camera stage mapping (264x198 desktop / 220x165 mobile — no cramped circle crop!)
 * - Anti-false-turn protection ("Nghiêng đầu chuẩn" default mode):
 *     * Primary signal: clean ear-to-shoulder head roll (atan2 of outer eye corners)
 *     * Soft deliberate sideways head shift (weight 0.45)
 *     * Heavily damped yaw with ±0.10 deadzone + fast-yaw spike suppression so glancing at
 *       mom/dad or turning slightly NEVER accidentally triggers an answer!
 * - Optional "Nghiêng + Xoay" mode & 3 sensitivity presets ('stable' | 'normal' | 'high')
 * - Automatic MediaPipe GPU -> CPU WASM fallback + moving-window offline fallback tracker
 * - 100% local in-browser processing (never uploads camera frames).
 */

const MEDIAPIPE_BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MEDIAPIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MEDIAPIPE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const STORAGE_FLIP = 'vtbn_cam_flip_lr';
const STORAGE_SENS = 'vtbn_cam_sensitivity'; // 'stable' | 'normal' | 'high'
const STORAGE_AIM_MODE = 'vtbn_cam_aim_mode'; // 'tilt' | 'all'

const PRESETS = {
  stable: { enter: 13.5, exit: 6.5, rollWeight: 1.0, yawWeight: 0.15, shiftWeight: 0.35, label: 'Ổn định (Chống nhầm)' },
  normal: { enter: 10.8, exit: 5.2, rollWeight: 1.0, yawWeight: 0.22, shiftWeight: 0.48, label: 'Chuẩn cho bé' },
  high: { enter: 7.8, exit: 3.8, rollWeight: 1.12, yawWeight: 0.35, shiftWeight: 0.72, label: 'Nhạy nhẹ' },
};

const MAX_VISUAL_SCORE = 24;
const EMA_ALPHA = 0.36;
const YAW_DEADZONE = 0.10;
const OVERLAY_ASPECT = 4 / 3;

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class CameraTiltController {
  constructor() {
    this.stream = null;
    this.videoEl = null;
    this.workCanvas = null;
    this.workCtx = null;
    this.running = false;
    this.rafId = null;
    this.mode = 'off'; // 'off' | 'mediapipe' | 'centroid' | 'denied'
    this.status = 'idle'; // 'idle' | 'starting' | 'ready' | 'noface' | 'fallback' | 'denied'

    this.landmarker = null;
    this.landmarkerDelegate = null;
    this.landmarkerLoading = false;
    this.mpFailStreak = 0;
    this.lastMpTs = 0;
    this.lastFrameTs = 0;
    this.startSeq = 0;
    this.calTimerId = null;
    this.calResolve = null;

    // User preferences
    this.flipLR = localStorage.getItem(STORAGE_FLIP) === '1';
    const savedSens = localStorage.getItem(STORAGE_SENS);
    this.sensitivity = PRESETS[savedSens] ? savedSens : 'normal';
    const savedAim = localStorage.getItem(STORAGE_AIM_MODE);
    this.aimMode = savedAim === 'all' ? 'all' : 'tilt';

    // Session neutral baselines
    this.baseRollDeg = 0;
    this.baseYawRatio = 0;
    this.baseHeadX = 0.5;
    this.baseCentroidX = 0.5;
    this.mpBaselineReady = false;
    this.centroidBaselineReady = false;
    this.autoSeedSamples = [];
    this.lastYawDelta = 0;

    // Fallback tracker state
    this.prevGray = null;
    this.trackedCx = 0.5;
    this.trackedCy = 0.44;

    // Filtering state
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
    this.lastFaceAt = 0;
    this.calibrating = false;
    this.calSamples = [];

    this.listeners = { lean: new Set(), status: new Set() };
  }

  getThresholds() {
    const base = PRESETS[this.sensitivity] || PRESETS.normal;
    if (this.aimMode === 'all') {
      return { ...base, yawWeight: Math.max(0.75, base.yawWeight), shiftWeight: Math.max(0.85, base.shiftWeight) };
    }
    return base;
  }

  getSensitivityLabel() {
    return (PRESETS[this.sensitivity] || PRESETS.normal).label;
  }

  setFlipLR(flipped) {
    this.flipLR = Boolean(flipped);
    localStorage.setItem(STORAGE_FLIP, this.flipLR ? '1' : '0');
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
    return this.flipLR;
  }

  toggleFlipLR() {
    return this.setFlipLR(!this.flipLR);
  }

  setSensitivity(level) {
    this.sensitivity = PRESETS[level] ? level : 'normal';
    localStorage.setItem(STORAGE_SENS, this.sensitivity);
    this.recentScores = [];
    return this.sensitivity;
  }

  cycleSensitivity() {
    const order = ['stable', 'normal', 'high'];
    const idx = order.indexOf(this.sensitivity);
    return this.setSensitivity(order[(idx + 1) % order.length]);
  }

  toggleSensitivity() {
    return this.cycleSensitivity();
  }

  setAimMode(mode) {
    this.aimMode = mode === 'all' ? 'all' : 'tilt';
    localStorage.setItem(STORAGE_AIM_MODE, this.aimMode);
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
    return this.aimMode;
  }

  toggleAimMode() {
    return this.setAimMode(this.aimMode === 'tilt' ? 'all' : 'tilt');
  }

  on(event, fn) {
    if (this.listeners[event]) this.listeners[event].add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    if (this.listeners[event]) this.listeners[event].delete(fn);
  }

  _emit(event, payload) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach((fn) => {
      try {
        fn(payload);
      } catch {}
    });
  }

  _setStatus(next) {
    if (this.status === next) return;
    this.status = next;
    this._emit('status', { status: next, mode: this.mode });
  }

  _resetSessionBaselines() {
    this.baseRollDeg = 0;
    this.baseYawRatio = 0;
    this.baseHeadX = 0.5;
    this.baseCentroidX = 0.5;
    this.mpBaselineReady = false;
    this.centroidBaselineReady = false;
    this.autoSeedSamples = [];
    this.lastYawDelta = 0;
    this.prevGray = null;
    this.trackedCx = 0.5;
    this.trackedCy = 0.44;
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
  }

  async start(videoEl) {
    this.videoEl = videoEl;
    if (this.stream && this.running) {
      if (this.videoEl && this.videoEl.srcObject !== this.stream) {
        this.videoEl.srcObject = this.stream;
        await this.videoEl.play().catch(() => {});
      }
      this._emit('status', { status: this.status, mode: this.mode });
      return true;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.mode = 'denied';
      this._setStatus('denied');
      return false;
    }

    const mySeq = ++this.startSeq;
    this._setStatus('starting');
    let nextStream;
    try {
      nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
    } catch {
      if (mySeq === this.startSeq) {
        this.mode = 'denied';
        this._setStatus('denied');
      }
      return false;
    }

    if (mySeq !== this.startSeq) {
      nextStream.getTracks().forEach((t) => t.stop());
      return false;
    }

    this.stream = nextStream;
    if (this.videoEl) {
      this.videoEl.srcObject = this.stream;
      this.videoEl.muted = true;
      this.videoEl.playsInline = true;
      this.videoEl.setAttribute('playsinline', '');
      await this.videoEl.play().catch(() => {});
    }
    if (mySeq !== this.startSeq) {
      nextStream.getTracks().forEach((t) => t.stop());
      if (this.stream === nextStream) this.stream = null;
      return false;
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.workCanvas = document.createElement('canvas');
    this.workCanvas.width = 120;
    this.workCanvas.height = 90;
    this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });

    this._resetSessionBaselines();
    this.running = true;
    this.mpFailStreak = 0;
    this.lastFaceAt = performance.now();
    this.mode = this.landmarker ? 'mediapipe' : 'centroid';
    this._setStatus(this.landmarker ? 'ready' : 'fallback');

    this._loadMediaPipeAsync(false);
    this._loop();
    return true;
  }

  attachVideo(videoEl) {
    this.videoEl = videoEl;
    if (this.stream && this.videoEl) {
      this.videoEl.srcObject = this.stream;
      this.videoEl.muted = true;
      this.videoEl.playsInline = true;
      this.videoEl.setAttribute('playsinline', '');
      this.videoEl.play().catch(() => {});
    }
  }

  _finishCalibration(ok = false) {
    if (this.calTimerId) {
      clearTimeout(this.calTimerId);
      this.calTimerId = null;
    }
    this.calibrating = false;
    this.calSamples = [];
    const res = this.calResolve;
    this.calResolve = null;
    if (typeof res === 'function') res(ok);
  }

  stop() {
    this.startSeq += 1;
    this.running = false;
    this._finishCalibration(false);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this._resetSessionBaselines();
    this.mode = 'off';
    this._setStatus('idle');
  }

  calibrate(durationMs = 600) {
    this._finishCalibration(false);
    return new Promise((resolve) => {
      if (!this.running) {
        this._resetSessionBaselines();
        resolve(false);
        return;
      }
      const seq = this.startSeq;
      this.calibrating = true;
      this.calSamples = [];
      this.calResolve = resolve;
      this.calTimerId = setTimeout(() => {
        this.calTimerId = null;
        const samples = this.calSamples;
        this.calibrating = false;
        this.calSamples = [];
        let applied = false;
        if (seq === this.startSeq && this.running && samples.length >= 2) {
          this._applyBaselineSamples(samples);
          applied = true;
        } else if (seq === this.startSeq && this.running) {
          this.mpBaselineReady = false;
          this.centroidBaselineReady = false;
          this.autoSeedSamples = [];
        }
        this.recentScores = [];
        this.emaScore = 0;
        this.currentSide = 'center';
        const res = this.calResolve;
        this.calResolve = null;
        if (typeof res === 'function') res(applied);
      }, durationMs);
    });
  }

  _applyBaselineSamples(samples) {
    const mpSamples = samples.filter((s) => s.kind === 'mediapipe');
    if (mpSamples.length >= 2) {
      this.baseRollDeg = clamp(median(mpSamples.map((s) => s.rollRawDeg)), -24, 24);
      this.baseYawRatio = clamp(median(mpSamples.map((s) => s.yawRatio)), -0.35, 0.35);
      this.baseHeadX = clamp(median(mpSamples.map((s) => s.headX)), 0.12, 0.88);
      this.mpBaselineReady = true;
      return;
    }
    const cSamples = samples.filter((s) => s.kind === 'centroid');
    if (cSamples.length >= 2) {
      this.baseCentroidX = clamp(median(cSamples.map((s) => s.cxNorm)), 0.12, 0.88);
      this.centroidBaselineReady = true;
    }
  }

  async _loadMediaPipeAsync(forceCpu = false) {
    if (this.landmarkerLoading) return;
    if (this.landmarker && !forceCpu) return;
    this.landmarkerLoading = true;
    try {
      const vision = await import(/* @vite-ignore */ MEDIAPIPE_BUNDLE);
      const { FaceLandmarker, FilesetResolver } = vision;
      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      const delegates = forceCpu ? ['CPU'] : ['GPU', 'CPU'];
      let created = null;
      let usedDelegate = null;
      for (const del of delegates) {
        try {
          created = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MEDIAPIPE_MODEL, delegate: del },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.45,
            minFacePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
          usedDelegate = del;
          break;
        } catch {}
      }
      if (!created) throw new Error('FaceLandmarker unavailable');
      if (this.landmarker && typeof this.landmarker.close === 'function') {
        try {
          this.landmarker.close();
        } catch {}
      }
      this.landmarker = created;
      this.landmarkerDelegate = usedDelegate;
      this.mpFailStreak = 0;

      if (this.running) {
        this.mode = 'mediapipe';
        this.mpBaselineReady = false;
        this.autoSeedSamples = [];
        this.recentScores = [];
        this.emaScore = 0;
        this.currentSide = 'center';
        this._setStatus('ready');
      }
    } catch {
      if (this.running) {
        this.mode = 'centroid';
        this._setStatus('fallback');
      }
    } finally {
      this.landmarkerLoading = false;
    }
  }

  _mapTo43Overlay(rx, ry, vw, vh) {
    const srcAspect = vw / Math.max(1, vh);
    const targetAspect =
      this.videoEl && this.videoEl.clientWidth > 10 && this.videoEl.clientHeight > 10
        ? this.videoEl.clientWidth / this.videoEl.clientHeight
        : OVERLAY_ASPECT;
    const mx = this.flipLR ? rx : 1 - rx;
    // Match object-fit: cover inside actual rendered inner video box cleanly (desktop & iPhone)
    if (srcAspect > targetAspect + 0.02) {
      const scaleX = srcAspect / targetAspect;
      return { x: (mx - 0.5) * scaleX + 0.5, y: ry };
    }
    if (srcAspect < targetAspect - 0.02) {
      const scaleY = targetAspect / srcAspect;
      return { x: mx, y: (ry - 0.5) * scaleY + 0.5 };
    }
    return { x: mx, y: ry };
  }

  _detectMediaPipe(nowMs) {
    if (!this.landmarker || !this.videoEl || this.videoEl.readyState < 2) return null;
    const vw = this.videoEl.videoWidth || 0;
    const vh = this.videoEl.videoHeight || 0;
    if (vw < 32 || vh < 32) return null;

    const ts = Math.max(this.lastMpTs + 1, Math.round(nowMs));
    this.lastMpTs = ts;

    let res;
    try {
      res = this.landmarker.detectForVideo(this.videoEl, ts);
      this.mpFailStreak = 0;
    } catch {
      this.mpFailStreak += 1;
      if (this.mpFailStreak >= 3) {
        const wasGpu = this.landmarkerDelegate === 'GPU';
        if (this.landmarker && typeof this.landmarker.close === 'function') {
          try {
            this.landmarker.close();
          } catch {}
        }
        this.landmarker = null;
        this.landmarkerDelegate = null;
        this.mode = 'centroid';
        this._setStatus('fallback');
        if (wasGpu && !this.landmarkerLoading) {
          this._loadMediaPipeAsync(true);
        }
      }
      return null;
    }

    const lm = res?.faceLandmarks?.[0];
    if (!lm || lm.length < 264) return { score: 0, faceFound: false };

    const pR = lm[33];
    const pL = lm[263];
    const nose = lm[1] || { x: (pR.x + pL.x) / 2, y: (pR.y + pL.y) / 2 };

    const dx = (pL.x - pR.x) * vw;
    const dy = (pL.y - pR.y) * vh;
    const eyeSpanPx = Math.hypot(dx, dy);
    if (eyeSpanPx < 14) return { score: 0, faceFound: false };

    const rollRawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const eyeMidX = (pL.x + pR.x) / 2;
    const yawRatio = ((nose.x - eyeMidX) * vw) / eyeSpanPx;
    const headX = (pL.x + pR.x + nose.x) / 3;

    const rawPose = { kind: 'mediapipe', rollRawDeg, yawRatio, headX };
    if (this.calibrating) {
      this.calSamples.push(rawPose);
    } else if (!this.mpBaselineReady) {
      this.autoSeedSamples.push(rawPose);
      if (this.autoSeedSamples.length >= 5) {
        this._applyBaselineSamples(this.autoSeedSamples);
        this.autoSeedSamples = [];
      }
    }

    const seeding = this.calibrating || !this.mpBaselineReady;
    const rollDeg = -(rollRawDeg - this.baseRollDeg);
    const rawYawDelta = yawRatio - this.baseYawRatio;
    // Apply yaw deadzone so casual slight glancing produces zero drift
    const yawEff = Math.abs(rawYawDelta) <= YAW_DEADZONE ? 0 : rawYawDelta - Math.sign(rawYawDelta) * YAW_DEADZONE;
    const yawDeg = -yawEff * 48;
    const shiftDeg = -(headX - this.baseHeadX) * 125;

    const p = this.getThresholds();
    let combined = 0;
    let yawSpike = false;
    if (!seeding) {
      const yawVel = Math.abs(rawYawDelta - this.lastYawDelta);
      this.lastYawDelta = rawYawDelta;

      // In default anti-false-turn 'tilt' mode: turning head sharply without tilting ears is suppressed!
      if (this.aimMode === 'tilt' && (Math.abs(rawYawDelta) > 0.22 || yawVel > 0.14) && Math.abs(rollDeg) < 6.5) {
        yawSpike = true;
        combined = rollDeg * 0.5;
      } else {
        combined = rollDeg * p.rollWeight + yawDeg * p.yawWeight + shiftDeg * p.shiftWeight;
      }
      if (this.flipLR) combined = -combined;

      if (Math.abs(combined) < 3.2 && !yawSpike) {
        this.baseHeadX = this.baseHeadX * 0.992 + headX * 0.008;
        this.baseRollDeg = this.baseRollDeg * 0.995 + rollRawDeg * 0.005;
      }
    }

    const mNose = this._mapTo43Overlay(nose.x, nose.y, vw, vh);
    const mEyeL = this._mapTo43Overlay(pL.x, pL.y, vw, vh);
    const mEyeR = this._mapTo43Overlay(pR.x, pR.y, vw, vh);
    const mCenter = this._mapTo43Overlay(seeding ? headX : this.baseHeadX, 0.5, vw, vh);

    const overlay = {
      noseX: mNose.x,
      noseY: mNose.y,
      eyeLx: mEyeL.x,
      eyeLy: mEyeL.y,
      eyeRx: mEyeR.x,
      eyeRy: mEyeR.y,
      centerX: mCenter.x,
      rollDeg,
      yawDeg,
      shiftDeg,
    };

    return { score: combined, faceFound: true, seeding, yawSpike, rollDeg, overlay };
  }

  _detectCentroidFallback() {
    if (!this.workCtx || !this.videoEl || this.videoEl.readyState < 2) return null;
    const w = this.workCanvas.width;
    const h = this.workCanvas.height;
    this.workCtx.drawImage(this.videoEl, 0, 0, w, h);
    const data = this.workCtx.getImageData(0, 0, w, h).data;

    const colWeights = new Float32Array(w);
    const colY = new Float32Array(w);
    const curGray = new Uint8Array(w * h);

    const minY = Math.floor(h * 0.08);
    const maxY = Math.floor(h * 0.80);
    let totalSkin = 0;

    for (let y = minY; y < maxY; y += 2) {
      for (let x = 6; x < w - 6; x += 2) {
        const idx = y * w + x;
        const i = idx * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const gray = (r * 77 + g * 150 + b * 29) >> 8;
        curGray[idx] = gray;

        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin = r > 58 && g > 36 && b > 20 && r > g && cr >= 132 && cr <= 176 && cb >= 76 && cb <= 129;
        if (!isSkin) continue;

        const nx = x / w;
        const distFromTracked = Math.abs(nx - this.trackedCx);
        const proxWeight = 0.35 + 0.65 * Math.exp(-(distFromTracked * distFromTracked) / 0.16);
        const motionBoost = this.prevGray && Math.abs(gray - this.prevGray[idx]) > 14 ? 2.8 : 1.0;
        const wt = proxWeight * motionBoost;
        colWeights[x] += wt;
        colY[x] += y * wt;
        totalSkin += 1;
      }
    }
    this.prevGray = curGray;

    if (totalSkin < 22) return { score: 0, faceFound: false };

    const winHalf = Math.floor(w * 0.11);
    let bestScore = -1;
    let bestCenter = Math.floor(w * 0.5);
    let bestY = h * 0.44;

    for (let cx = winHalf + 6; cx < w - winHalf - 6; cx += 2) {
      let sumW = 0;
      let sumX = 0;
      let sumYw = 0;
      for (let k = cx - winHalf; k <= cx + winHalf; k += 2) {
        const wt = colWeights[k];
        if (wt > 0) {
          sumW += wt;
          sumX += k * wt;
          sumYw += colY[k];
        }
      }
      if (sumW > bestScore) {
        bestScore = sumW;
        bestCenter = sumW > 0 ? sumX / sumW : cx;
        bestY = sumW > 0 ? sumYw / sumW : h * 0.44;
      }
    }

    if (bestScore < 6) return { score: 0, faceFound: false };

    const cxNorm = clamp(bestCenter / w, 0.08, 0.92);
    const cyNorm = clamp(bestY / h, 0.12, 0.78);
    this.trackedCx = this.trackedCx * 0.65 + cxNorm * 0.35;
    this.trackedCy = this.trackedCy * 0.65 + cyNorm * 0.35;

    const rawPose = { kind: 'centroid', cxNorm };
    if (this.calibrating) {
      this.calSamples.push(rawPose);
    } else if (!this.centroidBaselineReady) {
      this.autoSeedSamples.push(rawPose);
      if (this.autoSeedSamples.length >= 5) {
        this._applyBaselineSamples(this.autoSeedSamples);
        this.autoSeedSamples = [];
      }
    }

    const seeding = this.calibrating || !this.centroidBaselineReady;
    // In tilt-only mode while MediaPipe loads/fallback, damp centroid shift to avoid accidental turns
    const fallbackGain = this.aimMode === 'tilt' ? 98 : 140;
    let score = seeding ? 0 : (this.baseCentroidX - cxNorm) * fallbackGain;
    if (this.flipLR) score = -score;

    const vw = this.videoEl.videoWidth || w;
    const vh = this.videoEl.videoHeight || h;
    const mNose = this._mapTo43Overlay(cxNorm, cyNorm, vw, vh);
    const mCenter = this._mapTo43Overlay(seeding ? cxNorm : this.baseCentroidX, 0.5, vw, vh);
    const overlay = { noseX: mNose.x, noseY: mNose.y, centerX: mCenter.x };

    return { score, faceFound: true, seeding, yawSpike: false, overlay };
  }

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame((now) => {
      if (now - this.lastFrameTs >= 44) {
        this.lastFrameTs = now;
        const sample =
          this.mode === 'mediapipe'
            ? this._detectMediaPipe(now) || { score: 0, faceFound: false }
            : this._detectCentroidFallback() || { score: 0, faceFound: false };

        const { enter, exit } = this.getThresholds();
        if (sample.faceFound) {
          this.lastFaceAt = now;
          if (this.status === 'noface') {
            this._setStatus(this.mode === 'mediapipe' ? 'ready' : 'fallback');
          }
          const isCalibrating = Boolean(sample.seeding || this.calibrating);
          if (isCalibrating) {
            this.recentScores = [];
            this.emaScore = 0;
            this.currentSide = 'center';
          } else {
            this.recentScores.push(sample.score);
            if (this.recentScores.length > 5) this.recentScores.shift();
            const med = median(this.recentScores);
            this.emaScore = EMA_ALPHA * med + (1 - EMA_ALPHA) * this.emaScore;

            if (sample.yawSpike) {
              this.currentSide = 'center';
            } else if (this.currentSide === 'center') {
              if (this.emaScore <= -enter) this.currentSide = 'left';
              else if (this.emaScore >= enter) this.currentSide = 'right';
            } else if (this.currentSide === 'left') {
              if (this.emaScore >= enter) this.currentSide = 'right';
              else if (this.emaScore > -exit) this.currentSide = 'center';
            } else if (this.currentSide === 'right') {
              if (this.emaScore <= -enter) this.currentSide = 'left';
              else if (this.emaScore < exit) this.currentSide = 'center';
            }
          }

          this._emit('lean', {
            deg: this.emaScore,
            normalized: clamp(this.emaScore / MAX_VISUAL_SCORE, -1, 1),
            thresholdNorm: clamp(enter / MAX_VISUAL_SCORE, 0.15, 0.85),
            side: this.currentSide,
            faceFound: true,
            mode: this.mode,
            calibrating: isCalibrating,
            yawSpike: Boolean(sample.yawSpike),
            overlay: sample.overlay || null,
          });
        } else {
          if (now - this.lastFaceAt > 2000) {
            this._setStatus('noface');
          }
          this.currentSide = 'center';
          this._emit('lean', {
            deg: 0,
            normalized: 0,
            thresholdNorm: clamp(enter / MAX_VISUAL_SCORE, 0.15, 0.85),
            side: 'center',
            faceFound: false,
            mode: this.mode,
            calibrating: this.calibrating,
            yawSpike: false,
            overlay: null,
          });
        }
      }
      this._loop();
    });
  }
}

export const cameraTilt = new CameraTiltController();
