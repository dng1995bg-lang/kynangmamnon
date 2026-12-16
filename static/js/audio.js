/**
 * Vuihoccungcon v10 — 6-Voice Studio Neural AI Engine + Per-Voice Slow Speed + Playful Kids BGM + Applause!
 *
 * Key Features:
 * - 6 Free Studio Vietnamese Neural AI Voices (5 Female + 1 Male) via /api/tts + Browser fallback
 * - Independent Per-Voice 7-Step Speed Control (0.55x Siêu chậm -> 1.15x Hoạt bát) persisted per voice!
 * - True toddler slow-down: combines server neural speed (0.45..1.25) + pitch-preserving HTML5 playbackRate
 * - Cheerful Kids Music-Box BGM loop on dedicated Web Audio bgmBus with automatic voice ducking (ramps to 0.22x)
 * - Realistic synthesized Crowd Applause + Joyful Fanfare on every correct answer
 * - Full iOS / iPhone Safari audio unlock on first gesture
 */

import { COACH_LINES, VN_NUMBERS, cleanForSpeech, pickCoachLine } from './coach-lines.js';

const STORAGE_SFX = 'vtbn_sfx_enabled';
const STORAGE_VOICE = 'vtbn_voice_enabled';
const STORAGE_BGM = 'vtbn_bgm_enabled';
const STORAGE_BGM_TRACK = 'vtbn_bgm_track';
const STORAGE_BGM_VOL = 'vtbn_bgm_vol';
const STORAGE_VOICE_NAME = 'vtbn_voice_name';
const STORAGE_PERSONA = 'vtbn_voice_persona';
const STORAGE_RATE_PREFIX = 'vtbn_rate_v6_';
const STORAGE_RATE_V5 = 'vtbn_rate_v5_';
const STORAGE_RATE_LEGACY = 'vtbn_rate_v4_';
const STORAGE_EN_ACCENT = 'vtbn_en_accent';

/* Giọng đọc từ tiếng Anh (US / UK) — dùng cho đoạn [[en]]...[[/en]] */
// Toàn bộ từ tiếng Anh đọc chuẩn Anh - Anh (British RP)
export const EN_ACCENTS = [{ id: 'gb', flag: '🇬🇧', name: 'Anh - Anh (UK)', lang: 'en-GB' }];

const MAX_TTS_CHARS = 480;
const SILENT_WAV = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==';

async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((resolve) => { timer = setTimeout(resolve, ms); })]);
  } finally {
    clearTimeout(timer);
  }
}

/** Tách câu thành các đoạn {lang:'vi'|'en', text} theo thẻ [[en]]...[[/en]]. */
export function splitLangSegments(text) {
  const s = String(text || '');
  const out = [];
  let pos = 0;
  for (const m of s.matchAll(/\[\[en\]\]([\s\S]*?)\[\[\/en\]\]/gi)) {
    if (m.index > pos) out.push({ lang: 'vi', text: s.slice(pos, m.index) });
    out.push({ lang: 'en', text: m[1] });
    pos = m.index + m[0].length;
  }
  if (pos < s.length) out.push({ lang: 'vi', text: s.slice(pos) });
  // Dấu câu ngay sau từ tiếng Anh thuộc về đoạn tiếng Anh ('red. Bé...' -> 'red.' + 'Bé...')
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].lang === 'en' && out[i + 1].lang === 'vi') {
      const mp = out[i + 1].text.match(/^\s*([.!?,;:…]+)/);
      if (mp) {
        out[i].text = out[i].text.trimEnd() + mp[1];
        out[i + 1].text = out[i + 1].text.slice(mp[0].length);
      }
    }
  }
  return out
    .map((seg) => ({
      lang: seg.lang,
      text: seg.text.replace(/\[\[\/?en\]\]/gi, ' ').replace(/\s+/g, ' ').trim(),
    }))
    .filter((seg) => /[0-9A-Za-zÀ-ỹ]/.test(seg.text));
}

/** Chuẩn hoá từ tiếng Anh cho giọng đọc trình duyệt (APPLE -> apple, ONE (1) -> one, A for -> A, for). */
export function normalizeEnglishSpeech(text) {
  return String(text || '')
    .replace(/\s*\(\s*\d+\s*\)/g, '')
    .replace(/\bABC\b/g, 'A, B, C')
    .replace(/\b([A-Z])\s+for\b/g, '$1, for')
    .replace(/\b([A-Z]{2,})\b/g, (w) => w.toLowerCase())
    .replace(/[“”"()\[\]{}*_#@~^<>|–—…•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cắt văn bản không làm gãy thẻ [[en]]. */
function safeSliceTagged(text, max = MAX_TTS_CHARS) {
  const s = String(text || '');
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const open = cut.lastIndexOf('[[en]]');
  const close = cut.lastIndexOf('[[/en]]');
  if (open > close) cut = cut.slice(0, open);
  cut = cut.replace(/\[(\[(\/?(e(n(\])?)?)?)?)?$/i, '');
  return cut.trim();
}

const NOVELTY_VOICE_RE =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley)\b/i;

function scoreEnglishVoice(v, accent) {
  const lang = String(v.lang || '').toLowerCase().replace('_', '-');
  if (!lang.startsWith('en')) return -1;
  const name = v.name || '';
  if (NOVELTY_VOICE_RE.test(name)) return -1;
  const want = accent === 'gb' ? 'en-gb' : 'en-us';
  let score = 10;
  if (lang === want) score += 120;
  else if (accent === 'gb' && /^en-(ie|au|nz)/.test(lang)) score += 25;
  else if (accent === 'us' && /^en-ca/.test(lang)) score += 30;
  if (/premium|enhanced|natural|neural|online/i.test(name)) score += 60;
  const favRe = accent === 'gb'
    ? /\b(kate|serena|martha|stephanie|libby|sonia|maisie|google uk english female)\b/i
    : /\b(samantha|ava|allison|susan|zoe|aria|jenny|google us english)\b/i;
  if (favRe.test(name)) score += 45;
  if (/google/i.test(name)) score += 20;
  return score;
}

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

export const SPEED_STEPS = [
  { val: 0.50, short: '0.50×', label: 'Cực chậm (2 tuổi)' },
  { val: 0.55, short: '0.55×', label: 'Siêu chậm' },
  { val: 0.60, short: '0.60×', label: 'Rất chậm' },
  { val: 0.65, short: '0.65×', label: 'Chậm sâu' },
  { val: 0.70, short: '0.70×', label: 'Chậm êm' },
  { val: 0.75, short: '0.75×', label: 'Chậm dịu' },
  { val: 0.80, short: '0.80×', label: 'Nhẹ nhàng' },
  { val: 0.85, short: '0.85×', label: 'Vừa dịu' },
  { val: 0.90, short: '0.90×', label: 'Êm ái' },
  { val: 0.95, short: '0.95×', label: 'Tự nhiên' },
  { val: 1.00, short: '1.00×', label: 'Chuẩn vừa' },
  { val: 1.10, short: '1.10×', label: 'Nhanh vui' },
  { val: 1.20, short: '1.20×', label: 'Hoạt bát' },
];

export const VOICE_PERSONAS = [
  {
    id: 'ngoc_huyen',
    category: 'Giải trí',
    name: 'Cô Trang',
    subtitle: 'Nữ Miền Bắc • Tươi vui, ngọt ngào (Giọng chính)',
    icon: '🌸',
    accentColor: '#FF5DA2',
    gender: 'female',
    region: 'north',
    defaultRate: 0.95,
    localPitch: 1.06,
    sampleLine: 'Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá thế giới Vui Học Cùng Con thật vui nhé!',
  },
  {
    id: 'minh_quan',
    category: 'Bình luận',
    name: 'HN - Quang Huy',
    subtitle: 'Nam Miền Bắc • Ấm áp, rõ ràng, rành mạch',
    icon: '🎙️',
    accentColor: '#2E9BFF',
    gender: 'male',
    region: 'north',
    defaultRate: 0.95,
    localPitch: 0.84,
    sampleLine: 'Xin chào bé ngoan! Chú Quang Huy sẽ đồng hành cùng con giải những câu đố siêu nhân thật thú vị hôm nay.',
  },
  {
    id: 'tuong_vy',
    category: 'Trò chuyện',
    name: 'SG - Yến Nhi',
    subtitle: 'Nữ Miền Nam • Trò chuyện nhẹ nhàng, gần gũi',
    icon: '🎧',
    accentColor: '#8B5CF6',
    gender: 'female',
    region: 'south',
    defaultRate: 0.95,
    localPitch: 0.99,
    sampleLine: 'Chào con nha! Cô Yến Nhi trò chuyện cùng con qua trò chơi nhỏ xinh này, con nghiêng đầu chọn đáp án nhé!',
  },
  {
    id: 'minh_anh',
    category: 'Nói chuyện',
    name: 'HN - Minh Anh',
    subtitle: 'Nữ Miền Bắc • Nói chuyện tự nhiên, rõ từng chữ',
    icon: '💬',
    accentColor: '#10B981',
    gender: 'female',
    region: 'north',
    defaultRate: 0.95,
    localPitch: 1.03,
    sampleLine: 'Chào bé cưng! Cô Minh Anh sẽ đọc từng câu thật chậm rãi và rõ ràng để con chọn đúng ngay nhé!',
  },
  {
    id: 'thu_ha',
    category: 'Kể chuyện',
    name: 'HN - Thu Hà',
    subtitle: 'Nữ Miền Bắc • Dịu dàng, ân cần như cô mầm non',
    icon: '🌷',
    accentColor: '#F59E0B',
    gender: 'female',
    region: 'north',
    defaultRate: 0.95,
    localPitch: 1.02,
    sampleLine: 'Bé yêu ơi, cô Thu Hà thương con lắm! Con nhìn kỹ hai bức tranh rồi nghiêng đầu về phía đáp án đúng nha!',
  },
  {
    id: 'thao_vy',
    category: 'Kể chuyện êm',
    name: 'VN - Thảo Vy',
    subtitle: 'Nữ Miền Bắc • Kể chuyện cổ tích truyền cảm',
    icon: '📖',
    accentColor: '#EC4899',
    gender: 'female',
    region: 'north',
    defaultRate: 0.95,
    localPitch: 1.0,
    sampleLine: 'Ngày xửa ngày xưa trong khu vườn Vui Học Cùng Con xanh mát, các bạn siêu nhân đang chờ bé khám phá đấy!',
  },
];

// 5 Joyful Kid-Friendly Synthesized Background Tracks
export const BGM_TRACKS = [
  {
    id: 'garden',
    name: 'Vườn Cổ Tích',
    icon: '🌸',
    desc: 'Hộp nhạc dịu vui',
    stepMs: 280,
    wave: 'sine',
    melody: [
      523.25, 0, 659.25, 0, 783.99, 659.25, 880.0, 0,
      783.99, 0, 659.25, 587.33, 523.25, 0, 0, 0,
      587.33, 0, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
      587.33, 659.25, 523.25, 0, 392.0, 0, 523.25, 0,
    ],
    bass: [
      261.63, 0, 0, 0, 196.0, 0, 0, 0,
      220.0, 0, 0, 0, 261.63, 0, 196.0, 0,
      174.61, 0, 0, 0, 261.63, 0, 0, 0,
      196.0, 0, 0, 0, 261.63, 0, 0, 0,
    ],
  },
  {
    id: 'rainbow',
    name: 'Cầu Vồng Nhảy Múa',
    icon: '🌈',
    desc: 'Xylophone rộn ràng',
    stepMs: 235,
    wave: 'triangle',
    melody: [
      587.33, 659.25, 783.99, 0, 987.77, 880.0, 783.99, 0,
      659.25, 783.99, 880.0, 0, 783.99, 659.25, 587.33, 0,
      523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 0,
      783.99, 0, 659.25, 0, 587.33, 0, 0, 0,
    ],
    bass: [
      196.0, 0, 293.66, 0, 246.94, 0, 196.0, 0,
      261.63, 0, 220.0, 0, 196.0, 0, 293.66, 0,
      261.63, 0, 293.66, 0, 220.0, 0, 261.63, 0,
      196.0, 0, 246.94, 0, 196.0, 0, 0, 0,
    ],
  },
  {
    id: 'cars',
    name: 'Chuyến Xe Vui Vẻ',
    icon: '🚗',
    desc: 'Hành khúc nhí sôi động',
    stepMs: 225,
    wave: 'triangle',
    melody: [
      523.25, 523.25, 659.25, 783.99, 0, 783.99, 659.25, 523.25,
      587.33, 587.33, 659.25, 783.99, 659.25, 0, 0, 0,
      880.0, 0, 783.99, 659.25, 783.99, 0, 659.25, 587.33,
      523.25, 659.25, 783.99, 0, 523.25, 0, 0, 0,
    ],
    bass: [
      261.63, 0, 196.0, 0, 261.63, 0, 196.0, 0,
      293.66, 0, 196.0, 0, 261.63, 0, 196.0, 0,
      220.0, 0, 261.63, 0, 174.61, 0, 196.0, 0,
      261.63, 0, 196.0, 0, 261.63, 0, 0, 0,
    ],
  },
  {
    id: 'lullaby',
    name: 'Ngôi Sao Dịu Êm',
    icon: '🌙',
    desc: 'Êm ái giúp bé tập trung',
    stepMs: 360,
    wave: 'sine',
    melody: [
      523.25, 0, 523.25, 0, 783.99, 0, 783.99, 0,
      880.0, 0, 880.0, 0, 783.99, 0, 0, 0,
      698.46, 0, 698.46, 0, 659.25, 0, 659.25, 0,
      587.33, 0, 587.33, 0, 523.25, 0, 0, 0,
    ],
    bass: [
      261.63, 0, 0, 0, 261.63, 0, 0, 0,
      220.0, 0, 0, 0, 261.63, 0, 0, 0,
      174.61, 0, 0, 0, 261.63, 0, 0, 0,
      196.0, 0, 0, 0, 261.63, 0, 0, 0,
    ],
  },
  {
    id: 'heroes',
    name: 'Biệt Đội Siêu Nhân',
    icon: '🦸',
    desc: 'Phiêu lưu hào hứng',
    stepMs: 215,
    wave: 'triangle',
    melody: [
      523.25, 0, 659.25, 783.99, 1046.5, 0, 880.0, 783.99,
      659.25, 783.99, 880.0, 0, 783.99, 0, 0, 0,
      698.46, 0, 880.0, 783.99, 659.25, 587.33, 523.25, 0,
      587.33, 659.25, 783.99, 880.0, 1046.5, 0, 0, 0,
    ],
    bass: [
      261.63, 0, 261.63, 0, 196.0, 0, 220.0, 0,
      174.61, 0, 220.0, 0, 196.0, 0, 196.0, 0,
      174.61, 0, 220.0, 0, 261.63, 0, 196.0, 0,
      293.66, 0, 196.0, 0, 261.63, 0, 0, 0,
    ],
  },
];

function getBgmTrackById(id) {
  return BGM_TRACKS.find((t) => t.id === id) || BGM_TRACKS[0];
}

function getPersonaById(id) {
  return VOICE_PERSONAS.find((p) => p.id === id) || VOICE_PERSONAS[0];
}

function snapToValidRate(rate) {
  const num = Number(rate);
  if (!Number.isFinite(num)) return 0.85;
  let best = SPEED_STEPS[7].val;
  let minDiff = 99;
  for (const s of SPEED_STEPS) {
    const d = Math.abs(s.val - num);
    if (d < minDiff) {
      minDiff = d;
      best = s.val;
    }
  }
  return best;
}

function scoreVietnameseVoice(v, preferGender = 'female') {
  const lang = (v.lang || '').toLowerCase();
  const name = v.name || '';
  const isVi = lang.startsWith('vi') || /viet|linh|hoaimy|namminh/i.test(name);
  if (!isVi) return -1;

  const isMaleName = /namminh|nam minh|\ban\b|\bminh\b|quân|quan|hùng|hung/i.test(name) && !/hoaimy/i.test(name);

  let score = 10;
  if (/premium|enhanced|natural|neural/i.test(name)) score += 100;
  if (preferGender === 'male') {
    score += isMaleName ? 90 : 20;
  } else {
    if (/linh/i.test(name)) score += 65;
    if (/google.*(tiếng việt|vietnamese)/i.test(name)) score += 55;
    if (/hoaimy|hoai my|mai|lan|trang|vy|huyen|my/i.test(name)) score += 50;
    if (isMaleName) score -= 25;
  }
  if (v.localService === false) score -= 5;
  return score;
}

class SoundManager {
  constructor() {
    this.sfxEnabled = localStorage.getItem(STORAGE_SFX) !== '0';
    this.voiceEnabled = localStorage.getItem(STORAGE_VOICE) !== '0';
    this.bgmEnabled = localStorage.getItem(STORAGE_BGM) !== '0';
    this.bgmTrackId = getBgmTrackById(localStorage.getItem(STORAGE_BGM_TRACK) || 'garden').id;
    const rawVolStr = localStorage.getItem(STORAGE_BGM_VOL);
    const rawVol = rawVolStr !== null && rawVolStr !== '' ? Number(rawVolStr) : NaN;
    this.bgmVolume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 0.72;
    this._bgmDucked = false;
    this.preferredVoiceName = localStorage.getItem(STORAGE_VOICE_NAME) || '';
    const savedPersona = localStorage.getItem(STORAGE_PERSONA) || 'ngoc_huyen';
    this.personaId = getPersonaById(savedPersona).id;
    this.enAccent = 'gb';
    this.enVoices = { us: null, gb: null };

    // Independent per-voice rates (13 steps; upgrade untouched old 0.85 default -> crisp 0.95!)
    this.personaRates = {};
    for (const p of VOICE_PERSONAS) {
      const v6 = localStorage.getItem(`${STORAGE_RATE_PREFIX}${p.id}`);
      if (v6 !== null && v6 !== '') {
        const num = Number(v6);
        this.personaRates[p.id] = Number.isFinite(num) && num >= 0.45 && num <= 1.25 ? snapToValidRate(num) : p.defaultRate;
      } else {
        const prev = localStorage.getItem(`${STORAGE_RATE_V5}${p.id}`) ?? localStorage.getItem(`${STORAGE_RATE_LEGACY}${p.id}`);
        const num = Number(prev);
        // Preserve explicit ultra-slow toddler (<=0.75) or fast (>=1.05) overrides; lift old 0.80-0.90 defaults to crisp 0.95
        this.personaRates[p.id] =
          Number.isFinite(num) && ((num >= 0.45 && num <= 0.75) || (num >= 1.05 && num <= 1.25))
            ? snapToValidRate(num)
            : p.defaultRate;
      }
    }

    // Web Audio buses (master -> sfxBus + bgmBus + voiceBus)
    this.ctx = null;
    this.masterGain = null;
    this.sfxBus = null;
    this.bgmBus = null;
    this.voiceBus = null;
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmRunning = false;
    this._noiseBuffer = null;

    // Speech & Neural TTS state
    this.viVoices = [];
    this.viVoice = null;
    this._speechSeq = 0;
    this._timers = [];
    this._pendingResolves = new Set();
    this._activeSpeech = 0;
    this._keepAlive = null;
    this._speechStateListener = null;

    this.vbeeStatus = { connected: false, local_neural_ready: false, engine: 'browser', can_configure: false, profiles: VOICE_PERSONAS };
    this._vbeeStatusKnown = false;
    this._audioEl = null;
    this._sharedAudioEl = null;
    this._sharedAudioUnlocked = false;
    this._lastCancelAt = 0;
    this._abortCtrls = new Set();
    this._ttsInflight = new Map();
    this._blobCache = new Map();
    this._prefetchQueue = [];
    this._prefetchActive = 0;
    this._activeFetchCount = 0;
    this._lastTtsMs = 0;
    this._warmedPersonas = new Set();
    this._warmingPersonas = new Set();
    this._pendingAutoplay = null;
    this._speechUiState = 'idle';

    this._initVoices();
    this.refreshVbeeStatus();
    this._bindGlobalTouchUnlock();
  }

  isSpeakingOrLoading() {
    return this._speechUiState === 'loading' || this._speechUiState === 'playing' || this._activeFetchCount > 0;
  }

  _bindGlobalTouchUnlock() {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function' || window.__vhcAudioUnlockBound) return;
    window.__vhcAudioUnlockBound = true;
    const unlock = () => {
      this.unlockFromGesture();
      if (this._pendingAutoplay) {
        const pend = this._pendingAutoplay;
        this._pendingAutoplay = null;
        if (pend.seq === this._speechSeq) {
          this._playEntry(pend.entry, pend.seq, pend.playbackRate || 1.0)
            .catch(() => false)
            .finally(() => {
              if (pend.seq === this._speechSeq && !this._pendingAutoplay) this._emitSpeechState('idle');
            });
        }
      }
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
  }

  getPersona() {
    return getPersonaById(this.personaId);
  }

  setPersona(id) {
    this.personaId = getPersonaById(id).id;
    localStorage.setItem(STORAGE_PERSONA, this.personaId);
    this._refreshBestLocalVoice();
    this.warmCoreClips(this.personaId);
    return this.getPersona();
  }

  getEnAccent() {
    return 'gb';
  }

  setEnAccent() {
    this.enAccent = 'gb';
    try {
      localStorage.setItem(STORAGE_EN_ACCENT, 'gb');
    } catch {}
    return 'gb';
  }

  /** Giọng tiếng Anh của trình duyệt: CHỈ nhận giọng Anh - Anh (en-GB). */
  getEnVoice() {
    return this.enVoices.gb || null;
  }

  getRateForPersona(id = this.personaId) {
    const p = getPersonaById(id);
    const val = this.personaRates[p.id];
    return Number.isFinite(val) ? val : p.defaultRate;
  }

  setRateForPersona(id, rate) {
    const p = getPersonaById(id);
    const snapped = snapToValidRate(rate);
    this.personaRates[p.id] = snapped;
    localStorage.setItem(`${STORAGE_RATE_PREFIX}${p.id}`, snapped.toFixed(2));
    return snapped;
  }

  setRate(rate) {
    return this.setRateForPersona(this.personaId, rate);
  }

  getEffectiveRate(gentle = false) {
    const base = this.getRateForPersona(this.personaId);
    return gentle ? snapToValidRate(Math.max(0.50, base - 0.05)) : base;
  }

  getBgmTrack() {
    return getBgmTrackById(this.bgmTrackId);
  }

  setBgmTrack(trackId) {
    const tr = getBgmTrackById(trackId);
    this.bgmTrackId = tr.id;
    localStorage.setItem(STORAGE_BGM_TRACK, tr.id);
    this._bgmStep = 0;
    if (this.bgmEnabled) {
      this.stopBgm();
      this._ensureCtx(true);
      this._applyBgmGain();
      this.startBgm();
    }
    this._emitBgmChange();
    return tr;
  }

  setBgmVolume(vol01) {
    const num = Number(vol01);
    this.bgmVolume = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0.72;
    localStorage.setItem(STORAGE_BGM_VOL, this.bgmVolume.toFixed(2));
    this._applyBgmGain();
    this._emitBgmChange();
    return this.bgmVolume;
  }

  _baseBgmGain() {
    return this.bgmVolume * this.bgmVolume * 0.36;
  }

  _applyBgmGain() {
    if (!this.ctx || !this.bgmBus) return;
    try {
      if (!this.bgmEnabled) {
        this.bgmBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.025);
        return;
      }
      const base = this._baseBgmGain();
      const target = this._bgmDucked ? base * 0.25 : base;
      this.bgmBus.gain.setTargetAtTime(Math.max(0.0001, target), this.ctx.currentTime, 0.12);
    } catch {}
  }

  getSpeedLabel(rate = this.getRateForPersona(this.personaId)) {
    let best = SPEED_STEPS[3];
    let diff = 99;
    for (const s of SPEED_STEPS) {
      const d = Math.abs(s.val - rate);
      if (d < diff) {
        diff = d;
        best = s;
      }
    }
    return best.label;
  }

  refreshVbeeStatus() {
    if (typeof fetch !== 'function') return Promise.resolve(this.vbeeStatus);
    if (!this._statusPromise) {
      const current = this.vbeeStatus;
      this._statusPromise = withTimeout((async () => {
        const res = await fetch('/api/tts/status', { credentials: 'same-origin', cache: 'no-store' });
        return res.ok ? res.json() : null;
      })(), 3000).then((data) => {
        if (this.vbeeStatus === current && typeof data?.connected === 'boolean') {
          this.vbeeStatus = data;
          this._vbeeStatusKnown = true;
        }
      }).catch(() => {}).then(() => {
        this._statusPromise = null;
        if (this.vbeeStatus?.connected) this.warmCoreClips(this.personaId);
        return this.vbeeStatus;
      });
    }
    return this._statusPromise;
  }

  async configureVbee({ appId, token, clear = false }) {
    const res = await fetch('/api/tts/config', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clear ? { clear: true } : { app_id: appId, token }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không thể kết nối Vbee API.');
    this.vbeeStatus = data;
    this._vbeeStatusKnown = true;
    this._clearBlobCache();
    return data;
  }

  _clearBlobCache() {
    for (const entry of this._blobCache.values()) {
      try {
        const u = typeof entry === 'string' ? entry : entry?.url;
        if (u) URL.revokeObjectURL(u);
      } catch {}
    }
    this._blobCache.clear();
    this._warmedPersonas?.clear();
    try {
      if (typeof caches !== 'undefined' && caches.delete) caches.delete('vuihoccungcon-tts-v10').catch(() => {});
    } catch {}
  }

  _refreshBestLocalVoice() {
    if (!this.viVoices.length) {
      this.viVoice = null;
      return;
    }
    if (this.preferredVoiceName) {
      const chosen = this.viVoices.find((v) => v.name === this.preferredVoiceName);
      if (chosen) {
        this.viVoice = chosen;
        return;
      }
    }
    const persona = this.getPersona();
    const ranked = [...this.viVoices].sort(
      (a, b) => scoreVietnameseVoice(b, persona.gender) - scoreVietnameseVoice(a, persona.gender)
    );
    this.viVoice = ranked[0] || this.viVoices[0] || null;
  }

  _initVoices() {
    if (this._refreshVoices) {
      this._refreshVoices();
      return;
    }
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (typeof synth?.getVoices !== 'function') return;
    const refresh = () => {
      let all;
      try {
        all = synth.getVoices() || [];
      } catch {
        return;
      }
      const ranked = all
        .map((v) => ({ voice: v, score: scoreVietnameseVoice(v, 'female') }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
      this.viVoices = ranked.map((x) => x.voice);
      this._refreshBestLocalVoice();
      for (const acc of ['us', 'gb']) {
        const best = all
          .map((v) => ({ v, s: scoreEnglishVoice(v, acc) }))
          .filter((x) => x.s > 0)
          .sort((a, b) => b.s - a.s)[0];
        this.enVoices[acc] = best ? best.v : null;
      }
    };
    refresh();
    this._refreshVoices = refresh;
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refresh);
    else if ('onvoiceschanged' in synth) synth.onvoiceschanged = refresh;
    setTimeout(refresh, 500);
    setTimeout(refresh, 1500);
  }

  listVietnameseVoices() {
    this._initVoices();
    return this.viVoices;
  }

  getActiveVoiceName() {
    if (this.vbeeStatus?.connected) {
      return `AI Phòng Thu · ${this.getPersona().name}`;
    }
    return this.viVoice?.name || 'Mặc định trình duyệt (vi-VN)';
  }

  setPreferredVoice(name) {
    this.preferredVoiceName = name || '';
    if (this.preferredVoiceName) localStorage.setItem(STORAGE_VOICE_NAME, this.preferredVoiceName);
    else localStorage.removeItem(STORAGE_VOICE_NAME);
    this._refreshBestLocalVoice();
  }

  _ensureCtx(forceEvenIfSfxOff = false, resume = true) {
    if (!forceEvenIfSfxOff && !this.sfxEnabled && !this.bgmEnabled) return null;
    const AudioCtx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtx) return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = new AudioCtx();
        this.masterGain = ctx.createGain();
        this.masterGain.gain.value = 1.0;
        this.masterGain.connect(ctx.destination);

        this.sfxBus = ctx.createGain();
        this.sfxBus.gain.value = 1.0;
        this.sfxBus.connect(this.masterGain);

        this.bgmBus = ctx.createGain();
        this.bgmBus.gain.value = Math.max(0.0001, this._baseBgmGain());
        this.bgmBus.connect(this.masterGain);

        this.voiceBus = ctx.createGain();
        this.voiceBus.gain.value = 1.0;
        this.voiceBus.connect(this.masterGain);
        this.ctx = ctx;
      }
      if (resume && this.ctx.state !== 'running') {
        this.ctx.resume()?.catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  setSpeechStateListener(fn) {
    this._speechStateListener = typeof fn === 'function' ? fn : null;
  }

  _emitSpeechState(state, detail = '') {
    this._speechUiState = state;
    if (this._speechStateListener) {
      try {
        this._speechStateListener(state, detail);
      } catch {}
    }
  }

  unlockFromGesture() {
    // Create/resume the context and play the silent sample during the gesture.
    this._ensureCtx(true);
    if (typeof Audio !== 'undefined' && !this._sharedAudioUnlocked && !this._audioEl) {
      try {
        if (!this._sharedAudioEl) {
          this._sharedAudioEl = new Audio();
          this._sharedAudioEl.preload = 'auto';
        }
        const audio = this._sharedAudioEl;
        audio.muted = false;
        audio.src = SILENT_WAV;
        Promise.resolve(audio.play()).then(() => {
          this._sharedAudioUnlocked = true;
        }).catch(() => {});
      } catch {}
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      } catch {}
    }
    if (this.bgmEnabled && !this._bgmRunning) {
      this.startBgm();
    }
  }

  /* ==================== 5 Playful Kids BGM Tracks + Volume + Voice Ducking ==================== */

  _duckBgm(ducked) {
    this._bgmDucked = Boolean(ducked);
    this._applyBgmGain();
  }

  startBgm() {
    if (!this.bgmEnabled || this._bgmRunning) return;
    const ctx = this._ensureCtx(true);
    if (!ctx) return;
    this._bgmRunning = true;
    this._applyBgmGain();
    const track = this.getBgmTrack();
    const tick = () => {
      if (!this._bgmRunning || !this.bgmEnabled || !this.ctx || !this.bgmBus) return;
      if (this.bgmVolume <= 0.01) return;
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
        return;
      }
      const now = this.ctx.currentTime;
      const idx = this._bgmStep % track.melody.length;
      const mel = track.melody[idx];
      const bass = track.bass[idx];
      this._bgmStep += 1;

      if (mel > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = track.wave || 'sine';
        osc.frequency.setValueAtTime(mel, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.15, now + 0.016);
        g.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.22, track.stepMs / 1000));
        osc.connect(g);
        g.connect(this.bgmBus);
        osc.start(now);
        osc.stop(now + Math.max(0.24, track.stepMs / 1000 + 0.03));
      }
      if (bass > 0) {
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(bass, now);
        g2.gain.setValueAtTime(0.0001, now);
        g2.gain.linearRampToValueAtTime(0.09, now + 0.02);
        g2.gain.exponentialRampToValueAtTime(0.0008, now + 0.44);
        osc2.connect(g2);
        g2.connect(this.bgmBus);
        osc2.start(now);
        osc2.stop(now + 0.47);
      }
    };
    this._bgmTimer = setInterval(tick, track.stepMs || 280);
  }

  _emitBgmChange() {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new CustomEvent('vtbn-bgm-change', {
          detail: {
            enabled: this.bgmEnabled,
            volume: this.bgmVolume,
            trackId: this.bgmTrackId,
            trackName: this.getBgmTrack()?.name || '',
          },
        })
      );
    } catch {}
  }

  stopBgm() {
    this._bgmRunning = false;
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
    if (this.bgmBus && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.bgmBus.gain.cancelScheduledValues(now);
        this.bgmBus.gain.setTargetAtTime(0.0001, now, 0.025);
      } catch {}
    }
  }

  setBgm(enabled) {
    const next = Boolean(enabled);
    this.bgmEnabled = next;
    localStorage.setItem(STORAGE_BGM, this.bgmEnabled ? '1' : '0');
    if (this.bgmEnabled) {
      this._ensureCtx(true);
      this._applyBgmGain();
      this.startBgm();
    } else {
      this.stopBgm();
    }
    this._emitBgmChange();
    return this.bgmEnabled;
  }

  toggleBgm() {
    return this.setBgm(!this.bgmEnabled);
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    localStorage.setItem(STORAGE_SFX, this.sfxEnabled ? '1' : '0');
    if (this.sfxEnabled) this.playTap();
    return this.sfxEnabled;
  }

  toggleVoice() {
    this.voiceEnabled = !this.voiceEnabled;
    localStorage.setItem(STORAGE_VOICE, this.voiceEnabled ? '1' : '0');
    if (!this.voiceEnabled) this.stopSpeech();
    return this.voiceEnabled;
  }

  /* ==================== SFX & Synthesized Kids Crowd Applause ==================== */

  _tone(freq, startOffset, duration, type = 'sine', volume = 0.14, forcePlay = false) {
    if (!this.sfxEnabled && !forcePlay) return;
    const ctx = this._ensureCtx(forcePlay);
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buf;
    return buf;
  }

  /** Realistic synthesized warm kids crowd applause (28-40 layered hand-clap bursts, zero MP3 assets). */
  playApplause(durationSec = 1.45, intensity = 30) {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx || !this.sfxBus) return;
    const noiseBuf = this._getNoiseBuffer(ctx);
    const baseNow = ctx.currentTime;

    for (let i = 0; i < intensity; i++) {
      const t = baseNow + 0.04 + Math.random() * durationSec;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950 + Math.random() * 1400;
      filter.Q.value = 1.4 + Math.random() * 1.2;

      const gain = ctx.createGain();
      const envFade = 1 - Math.max(0, (t - baseNow - durationSec * 0.65) / (durationSec * 0.45));
      const amp = (0.09 + Math.random() * 0.12) * Math.max(0.2, envFade);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065 + Math.random() * 0.04);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.11);
    }
  }

  playTap() {
    this._tone(520, 0, 0.08, 'triangle', 0.11);
  }

  playTiltTick(progress01 = 0.5) {
    const f = 360 + Math.round(progress01 * 280);
    this._tone(f, 0, 0.06, 'sine', 0.06);
  }

  playLockChoice() {
    this._tone(587.33, 0, 0.1, 'triangle', 0.14);
    this._tone(783.99, 0.08, 0.14, 'sine', 0.15);
  }

  playCount(index1Based) {
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, (index1Based || 1) - 1));
    this._tone(PENTATONIC[idx], 0, 0.2, 'triangle', 0.15);
  }

  playPitchNote(high = true) {
    this._tone(high ? 880 : 220, 0, 0.45, 'triangle', 0.22, true);
    this._tone(high ? 1046.5 : 261.63, 0.18, 0.42, 'sine', 0.18, true);
  }

  playXyloNote(freq) {
    this._tone(freq, 0, 0.36, 'triangle', 0.22, true);
    this._tone(freq * 2, 0.01, 0.18, 'sine', 0.07, true);
  }

  playPop() {
    this._tone(420, 0, 0.06, 'sine', 0.16);
    this._tone(780, 0.04, 0.09, 'triangle', 0.18);
  }

  playCarHorn() {
    this._tone(440, 0, 0.11, 'triangle', 0.14);
    this._tone(554.37, 0.11, 0.15, 'triangle', 0.15);
  }

  playCorrect() {
    this._ensureCtx(true);
    // Nhạc chuông chúc mừng phấn khởi, lấp lánh 5 nốt vui tươi + tiếng vỗ tay rộn ràng!
    this._tone(523.25, 0, 0.11, 'triangle', 0.23);
    this._tone(659.25, 0.07, 0.11, 'triangle', 0.23);
    this._tone(783.99, 0.14, 0.13, 'triangle', 0.25);
    this._tone(987.77, 0.21, 0.13, 'sine', 0.22);
    this._tone(1046.5, 0.28, 0.30, 'sine', 0.26);
    this._tone(1318.5, 0.32, 0.26, 'sine', 0.16);
    this.playApplause(1.4, 34);
  }

  playRetry() {
    this._ensureCtx(true);
    // Âm báo sai thân thiện, rõ ràng (khác hẳn âm thanh đúng) ngay 0ms khi chạm
    this._tone(310, 0, 0.14, 'triangle', 0.24);
    this._tone(235, 0.11, 0.22, 'triangle', 0.24);
    this._tone(185, 0.12, 0.2, 'sine', 0.14);
  }

  playWrong() {
    this.playRetry();
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.56, 0.68];
    const durs = [0.14, 0.14, 0.16, 0.2, 0.14, 0.45];
    notes.forEach((f, i) => this._tone(f, times[i], durs[i], 'triangle', 0.19));
    this.playApplause(2.2, 46);
  }

  /* ==================== Speech Queue & Neural TTS ==================== */

  _later(fn, ms) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter((t) => t !== id);
      fn();
    }, ms);
    this._timers.push(id);
    return id;
  }

  _clearTimer(id) {
    if (id == null) return;
    clearTimeout(id);
    this._timers = this._timers.filter((t) => t !== id);
  }

  _startKeepAlive() {
    if (this._keepAlive || typeof window === 'undefined') return;
    this._keepAlive = setInterval(() => {
      try {
        const synth = window.speechSynthesis;
        if (!this._activeSpeech) this._stopKeepAlive();
        else if (synth.paused) synth.resume();
      } catch {}
    }, 4000);
  }

  _stopKeepAlive() {
    if (this._keepAlive) {
      clearInterval(this._keepAlive);
      this._keepAlive = null;
    }
  }

  stopSpeech() {
    this._speechSeq += 1;
    this._pendingAutoplay = null;
    this._onSpeechStart = null;
    this._timers.forEach((id) => clearTimeout(id));
    this._timers = [];
    const hadBrowserSpeech = this._activeSpeech > 0;
    this._activeSpeech = 0;
    this._stopKeepAlive();
    this._duckBgm(false);
    this._abortCtrls.forEach((c) => {
      try {
        c.abort();
      } catch {}
    });
    this._abortCtrls.clear();
    // Giữ lại các luồng prefetch nền đang chạy để bé chạm là dùng chung kết quả ngay (tránh tải trùng)
    for (const [k, item] of this._ttsInflight.entries()) {
      if (!item?.background) this._ttsInflight.delete(k);
    }
    const pending = this._pendingResolves;
    this._pendingResolves = new Set();
    pending.forEach((r) => r());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (hadBrowserSpeech || window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          this._lastCancelAt = Date.now();
        }
      } catch {}
    }
    this._emitSpeechState('idle');
  }

  _persistentCacheUrl(cacheKey) {
    const eng = this.vbeeStatus?.engine || 'local_neural';
    const vcode = this.vbeeStatus?.profiles?.[this.personaId]?.voice_code || '';
    return `/__tts_cache__/v10/${encodeURIComponent(eng)}/${encodeURIComponent(vcode)}/${encodeURIComponent(cacheKey)}`;
  }

  /** Đọc clip MP3 đã lưu bền vững trong CacheStorage của trình duyệt (0ms mạng sau lần tải đầu tiên!). */
  async _readPersistentTts(cacheKey) {
    try {
      if (typeof caches === 'undefined' || !caches.open) return null;
      const cache = await caches.open('vuihoccungcon-tts-v10');
      const resp = await cache.match(this._persistentCacheUrl(cacheKey));
      if (!resp) return null;
      const buf = await resp.arrayBuffer();
      if (!buf || buf.byteLength < 256) return null;
      return { buf, ctype: resp.headers.get('content-type') || 'audio/mpeg' };
    } catch {
      return null;
    }
  }

  /** Lưu bền vững clip MP3 vào CacheStorage (chạy nền, không làm trễ phát tiếng). */
  _writePersistentTts(cacheKey, buf, ctype) {
    try {
      if (typeof caches === 'undefined' || !caches.open || typeof Response === 'undefined' || !buf) return;
      const copy = buf.slice(0);
      const keyUrl = this._persistentCacheUrl(cacheKey);
      caches.open('vuihoccungcon-tts-v10').then((cache) => {
        cache.put(keyUrl, new Response(copy, { headers: { 'Content-Type': ctype || 'audio/mpeg' } })).catch(() => {});
      }).catch(() => {});
    } catch {}
  }

  /** Tải hoặc lấy âm thanh giọng cô đã chọn từ bộ nhớ đệm RAM / CacheStorage / máy chủ (100% trúng cache ở cả 13 mức tốc độ!). */
  async _fetchTtsUrl(
    fullText,
    rate,
    seq,
    { personaId = this.personaId, preview = false, background = false, mood = 'normal', cacheOnly = false } = {}
  ) {
    const accent = this.getEnAccent();
    const effMood = mood === 'excited' || mood === 'gentle' ? mood : 'normal';
    // Luôn lấy bản MP3 chuẩn (0.95× / 0.90×) để trúng 100% cache đĩa Render ở MỌI mức tốc độ 0.50×–1.20×!
    const effRate = effMood === 'gentle' ? 0.90 : 0.95;
    const cacheKey = `${personaId}|${effRate.toFixed(2)}|${effMood}|${accent}|${fullText}`;
    const cached = this._blobCache.get(cacheKey);
    if (cached) return cached;
    const pending = this._ttsInflight.get(cacheKey);
    if (pending) {
      if (background || !pending.background) return pending.request;
      // Foreground speech joining an in-flight background/cache-only request:
      // reuse it if it succeeds, otherwise fall through to a single foreground fetch!
      const bgHit = await pending.request;
      if (bgHit || seq !== this._speechSeq) return bgHit;
      const retryPending = this._ttsInflight.get(cacheKey);
      if (retryPending && !retryPending.background) return retryPending.request;
    }

    const ctrl = !background && typeof AbortController === 'function' ? new AbortController() : null;
    if (ctrl) this._abortCtrls.add(ctrl);
    if (!background) this._activeFetchCount += 1;
    let timedOut = false;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const job = (async () => {
      try {
        let buf = null;
        let blob = null;
        let ctype = 'audio/mpeg';
        // 1. Kiểm tra bộ nhớ đệm bền vững trên máy người dùng (0ms mạng!)
        const diskHit = await this._readPersistentTts(cacheKey);
        if (diskHit?.buf) {
          buf = diskHit.buf;
          ctype = diskHit.ctype;
          try {
            if (typeof Blob === 'function') blob = new Blob([buf], { type: ctype });
          } catch {}
        } else {
          const doPost = () =>
            fetch('/api/tts', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: safeSliceTagged(fullText),
                profile: personaId,
                speed: effRate,
                accent,
                mood: effMood,
                preview: Boolean(preview),
                prefetch: Boolean(background),
                cache_only: Boolean(cacheOnly),
              }),
              signal: ctrl?.signal,
            });
          let res = await doPost();
          // Máy chủ trả 204 cho prefetch khi đang bận đọc câu chính -> bỏ qua nhẹ nhàng
          if (res.status === 204) return null;
          // Thử lại 1 lần nếu gặp lỗi mạng/503 tạm thời cho lời thoại chính (tránh nhảy sang giọng trình duyệt sai giọng!)
          if (!background && (res.status === 502 || res.status === 503 || res.status === 504) && seq === this._speechSeq) {
            await new Promise((r) => setTimeout(r, 350));
            if (seq !== this._speechSeq) return null;
            res = await doPost();
          }
          if (!res.ok) return null;
          ctype = res.headers?.get?.('content-type') || 'audio/mpeg';
          if (!ctype.toLowerCase().startsWith('audio/')) return null;
          if (typeof res.arrayBuffer === 'function') {
            buf = await res.arrayBuffer();
            if ((!background && seq !== this._speechSeq) || !buf || buf.byteLength < 256) return null;
            try {
              if (typeof Blob === 'function') blob = new Blob([buf], { type: ctype });
            } catch {}
          } else {
            blob = await res.blob();
            if ((!background && seq !== this._speechSeq) || !blob || blob.size < 256) return null;
            try {
              buf = await blob.arrayBuffer?.();
            } catch {}
          }
          if (buf && buf.byteLength >= 256) this._writePersistentTts(cacheKey, buf, ctype);
        }
        if ((!background && seq !== this._speechSeq) || timedOut) return null;
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
        if (!background) this._lastTtsMs = Math.round(elapsed);
        let url = null;
        try {
          if (blob && typeof URL !== 'undefined') url = URL.createObjectURL?.(blob) || null;
        } catch {}
        if (!buf && !url) return null;
        const entry = { buf, url, decoded: null, decodedRate: 0 };
        // Giải mã sẵn AudioBuffer TRƯỚC khi đưa vào _blobCache -> hasReadySpeech() chỉ trả true khi đã sẵn phát 0ms!
        if (buf && this.ctx && this.ctx.state !== 'closed' && typeof this.ctx.decodeAudioData === 'function') {
          try {
            const c = this.ctx;
            const d = await new Promise((resolve, reject) => {
              const r = c.decodeAudioData(buf.slice(0), resolve, reject);
              r?.then(resolve, reject);
            });
            if (d && d.duration > 0.02) {
              entry.decoded = d;
              entry.decodedRate = c.sampleRate;
            }
          } catch {}
        }
        const prevEntry = this._blobCache.get(cacheKey);
        if (prevEntry?.url && prevEntry.url !== entry.url) {
          try { URL.revokeObjectURL(prevEntry.url); } catch {}
        }
        if (!prevEntry && this._blobCache.size >= 140) {
          const oldestKey = this._blobCache.keys().next().value;
          try {
            const old = this._blobCache.get(oldestKey);
            if (old?.url) URL.revokeObjectURL(old.url);
          } catch {}
          this._blobCache.delete(oldestKey);
        }
        this._blobCache.set(cacheKey, entry);
        return entry;
      } catch {
        return null;
      } finally {
        if (ctrl) this._abortCtrls.delete(ctrl);
        if (!background) {
          this._activeFetchCount = Math.max(0, this._activeFetchCount - 1);
          this._drainPrefetch();
        }
      }
    })();
    const timeout = background ? 8000 : 32000;
    const request = withTimeout(job, timeout).then((entry) => {
      if (entry === undefined) {
        timedOut = true;
        ctrl?.abort();
      }
      return entry || null;
    }).finally(() => {
      if (this._ttsInflight.get(cacheKey)?.request === request) this._ttsInflight.delete(cacheKey);
    });
    this._ttsInflight.set(cacheKey, { request, background });
    return request;
  }

  /** Tải trước 4 câu khen phấn khởi + 2 câu nhắc từ bộ nhớ đệm đĩa máy chủ vào RAM trình duyệt (0% CPU máy chủ -> phát khen chỉ 1ms!). */
  warmCoreClips(personaId = this.personaId) {
    if (!this.voiceEnabled || !this.vbeeStatus?.connected) return;
    const pid = getPersonaById(personaId).id;
    if (this._warmedPersonas.has(pid) || this._warmingPersonas.has(pid)) return;
    this._warmingPersonas.add(pid);
    const accent = this.getEnAccent();
    const clips = [
      ...COACH_LINES.praise.slice(0, 4).map((t) => ({ text: t, rate: 0.95, mood: 'excited' })),
      ...COACH_LINES.gentleRetry.slice(0, 2).map((t) => ({ text: t, rate: 0.90, mood: 'gentle' })),
    ];
    // Chạy nền tuần tự bằng cache_only=true -> chỉ lấy file WAV đã tạo sẵn trên đĩa, KHÔNG BAO GIỜ chạm CPU Render!
    (async () => {
      let okCount = 0;
      try {
        for (const c of clips) {
          const cleaned = cleanForSpeech(c.text);
          if (!cleaned) continue;
          const ck = `${pid}|${c.rate.toFixed(2)}|${c.mood}|${accent}|${cleaned}`;
          if (this._blobCache.has(ck)) {
            okCount += 1;
            continue;
          }
          const entry = await this._fetchTtsUrl(cleaned, c.rate, this._speechSeq, {
            personaId: pid,
            background: true,
            mood: c.mood,
            cacheOnly: true,
          }).catch(() => null);
          if (entry) okCount += 1;
        }
        // Chỉ đánh dấu đã warmup khi thực sự tải được clip khen (tránh khóa vĩnh viễn sau 401 trước khi đăng nhập!)
        if (okCount >= 3) this._warmedPersonas.add(pid);
      } finally {
        this._warmingPersonas.delete(pid);
      }
    })();
  }

  /** Chọn ngẫu nhiên câu khen phấn khởi ưu tiên câu ĐÃ có sẵn trong RAM trình duyệt (phát tức thì 1ms!). */
  pickReadyPraise() {
    const pid = this.personaId;
    const accent = this.getEnAccent();
    const ready = COACH_LINES.praise.filter((t) => {
      const cleaned = cleanForSpeech(t);
      return this._blobCache.has(`${pid}|0.95|excited|${accent}|${cleaned}`);
    });
    return pickCoachLine(ready.length > 0 ? ready : COACH_LINES.praise);
  }

  /** Chọn câu nhắc thử lại dịu dàng ưu tiên câu ĐÃ có sẵn trong RAM trình duyệt (phát tức thì 1ms!). */
  pickReadyRetry() {
    const pid = this.personaId;
    const accent = this.getEnAccent();
    const ready = COACH_LINES.gentleRetry.filter((t) => {
      const cleaned = cleanForSpeech(t);
      return this._blobCache.has(`${pid}|0.90|gentle|${accent}|${cleaned}`);
    });
    return pickCoachLine(ready.length > 0 ? ready : COACH_LINES.gentleRetry);
  }

  /** Chuẩn hóa nội dung và khóa cache đồng nhất giữa hasReadySpeech / prepareSpeech / prefetch / speakScript. */
  _resolveSpeechMeta(textOrParts, { gentle = false, excited = false, mood = null, personaId = null } = {}) {
    const rawList = Array.isArray(textOrParts) ? textOrParts : [textOrParts];
    const phrases = [];
    for (const item of rawList) {
      const cleaned = cleanForSpeech(item);
      if (!cleaned) continue;
      const saved = [];
      const masked = cleaned.replace(/\[\[en\]\][\s\S]*?\[\[\/en\]\]/gi, (m) => {
        saved.push(m);
        return `\uE010${saved.length - 1}\uE011`;
      });
      const segs = masked
        .replace(/([.!?…])\s+|(,)\s+(?=.{18,})/g, '$1$2\uE012')
        .split('\uE012')
        .map((s) => s.replace(/\uE010(\d+)\uE011/g, (_, i) => saved[Number(i)] || '').trim())
        .filter(Boolean);
      phrases.push(...segs);
    }
    const joined = safeSliceTagged(phrases.join(' '));
    const pid = personaId ? getPersonaById(personaId).id : this.personaId;
    const baseRate = this.getRateForPersona(pid);
    const effMood = mood || (excited ? 'excited' : gentle ? 'gentle' : 'normal');
    const userRate = effMood === 'excited'
      ? 0.95
      : effMood === 'gentle'
        ? snapToValidRate(Math.max(0.50, baseRate - 0.05))
        : baseRate;
    const serverRate = effMood === 'gentle' ? 0.90 : 0.95;
    const playbackRate = effMood === 'excited'
      ? 1.0
      : Math.max(0.52, Math.min(1.32, Number((userRate / serverRate).toFixed(3))));
    const cacheKey = `${pid}|${serverRate.toFixed(2)}|${effMood}|${this.getEnAccent()}|${joined}`;
    return { phrases, joined, pid, rate: userRate, serverRate, playbackRate, effMood, cacheKey };
  }

  /** Kiểm tra câu thoại đã có sẵn trong RAM trình duyệt hay chưa (nếu có -> hiện bảng và phát ngay 0ms!). */
  hasReadySpeech(textOrParts, opts = {}) {
    if (!this.voiceEnabled) return true;
    if (this._vbeeStatusKnown && !this.vbeeStatus?.connected) return true;
    const meta = this._resolveSpeechMeta(textOrParts, opts);
    if (!meta.joined) return true;
    return this._blobCache.has(meta.cacheKey);
  }

  /**
   * Nạp và giải mã sẵn AudioBuffer vào RAM trước khi bật bảng câu hỏi -> xuất hiện bảng là Cô Trang đọc NGAY (0ms)!
   * Giới hạn chờ ngắn (mặc định 1.8s) để bé không bao giờ phải đợi lâu ngay cả khi mạng chậm.
   */
  async prepareSpeech(textOrParts, { gentle = false, excited = false, mood = null, maxWaitMs = 1800 } = {}) {
    if (!this.voiceEnabled) return 'ready';
    const entrySeq = this._speechSeq;
    if (!this._vbeeStatusKnown && this._statusPromise) {
      await withTimeout(this._statusPromise, 1500);
    }
    if (entrySeq !== this._speechSeq || !this.voiceEnabled) return 'cancelled';
    if (!this.vbeeStatus?.connected) return 'ready';
    const meta = this._resolveSpeechMeta(textOrParts, { gentle, excited, mood });
    if (!meta.joined) return 'ready';
    const hasEn = meta.phrases.some((ph) => /\[\[en\]\]/i.test(ph));
    if (hasEn && !this.vbeeStatus?.en_available && this.getEnVoice()) return 'ready';
    if (this._blobCache.has(meta.cacheKey)) return 'ready';
    this._prefetchQueue = [];
    this.stopSpeech();
    const seq = this._speechSeq;
    this._emitSpeechState('loading');
    const fetchP = this._fetchTtsUrl(meta.joined, meta.serverRate, seq, {
      personaId: meta.pid,
      background: false,
      mood: meta.effMood,
    });
    const res = await withTimeout(fetchP, maxWaitMs);
    if (seq !== this._speechSeq) return 'cancelled';
    if (res && this._blobCache.has(meta.cacheKey)) return 'ready';
    return res === undefined ? 'timeout' : 'ready';
  }

  /** Tải trước duy nhất 1 câu kế tiếp trong lúc máy chủ rảnh (khi bé đang nghe & suy nghĩ câu hiện tại) -> câu sau đọc 1ms! */
  prefetch(textOrParts, { gentle = false, excited = false, mood = null, personaId = null, preview = false } = {}) {
    if (!this.voiceEnabled && !preview) return;
    if (!this.vbeeStatus?.connected && !preview) return;
    const meta = this._resolveSpeechMeta(textOrParts, { gentle, excited, mood, personaId });
    if (!meta.joined) return;
    if (this._blobCache.has(meta.cacheKey) || this._ttsInflight.has(meta.cacheKey)) return;
    if (this._prefetchQueue.some((q) => q.cacheKey === meta.cacheKey)) return;
    // Giữ hàng đợi cực gọn (tối đa 2 câu) để luôn ưu tiên câu kế tiếp gần nhất
    while (this._prefetchQueue.length >= 2) this._prefetchQueue.shift();
    this._prefetchQueue.push({
      cacheKey: meta.cacheKey,
      joined: meta.joined,
      rate: meta.rate,
      pid: meta.pid,
      preview,
      mood: meta.effMood,
    });
    this._drainPrefetch();
  }

  _drainPrefetch() {
    if (this._activeFetchCount > 0 || this._prefetchActive >= 1 || this._prefetchQueue.length === 0) return;
    const task = this._prefetchQueue.shift();
    if (!task || this._blobCache.has(task.cacheKey)) {
      this._drainPrefetch();
      return;
    }
    this._prefetchActive += 1;
    this._fetchTtsUrl(task.joined, task.rate, this._speechSeq, {
      personaId: task.pid,
      preview: task.preview,
      background: true,
      mood: task.mood,
    })
      .catch(() => {})
      .finally(() => {
        this._prefetchActive = Math.max(0, this._prefetchActive - 1);
        this._drainPrefetch();
      });
  }

  async _playViaWebAudio(entryOrBuf, seq, playbackRate = 1.0) {
    const isEntry = entryOrBuf && typeof entryOrBuf === 'object' && ('buf' in entryOrBuf || 'decoded' in entryOrBuf);
    const arrayBuf = isEntry ? entryOrBuf.buf : entryOrBuf;
    const preDecoded = isEntry ? entryOrBuf.decoded : null;
    if (!preDecoded && (!arrayBuf || typeof arrayBuf.slice !== 'function')) return false;
    const ctx = this._ensureCtx(true, false);
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return false;
    try {
      if (ctx.state !== 'running') {
        await withTimeout(ctx.resume(), 500);
      }
      if (seq !== this._speechSeq) return true;
      if (ctx.state !== 'running') return false;
      try {
        if (this.masterGain) this.masterGain.gain.value = 1.0;
        if (this.voiceBus) this.voiceBus.gain.value = 1.0;
      } catch {}
      let decoded = preDecoded && entryOrBuf.decodedRate === ctx.sampleRate ? preDecoded : null;
      if (!decoded) {
        decoded = await withTimeout(new Promise((resolve, reject) => {
          const result = ctx.decodeAudioData(arrayBuf.slice(0), resolve, reject);
          result?.then(resolve, reject);
        }), 3000);
        if (isEntry && decoded && decoded.duration > 0.02) {
          entryOrBuf.decoded = decoded;
          entryOrBuf.decodedRate = ctx.sampleRate;
        }
      }
      if (seq !== this._speechSeq) return true;
      if (ctx.state !== 'running' || !decoded || decoded.duration <= 0.02) return false;

      const effPlayback = Math.max(0.52, Math.min(1.32, Number(playbackRate) || 1.0));
      return await new Promise((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        if (Math.abs(effPlayback - 1.0) > 0.01 && src.playbackRate) {
          src.playbackRate.value = effPlayback;
        }
        src.connect(this.voiceBus || this.masterGain || ctx.destination);
        let settled = false;
        let guardTimer = null;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          this._clearTimer(guardTimer);
          src.onended = null;
          try { src.stop(); } catch {}
          try { src.disconnect(); } catch {}
          this._pendingResolves.delete(cancelCb);
          this._duckBgm(false);
          resolve(ok);
        };
        const cancelCb = () => done(false);
        this._pendingResolves.add(cancelCb);
        src.onended = () => done(true);
        try {
          const playDur = decoded.duration / effPlayback;
          const endTime = ctx.currentTime + playDur;
          src.start(0);
          this._duckBgm(true);
          guardTimer = this._later(() => done(ctx.currentTime >= endTime - 0.05), Math.ceil(playDur * 1000) + 1200);
          this._emitSpeechState('playing');
          try { this._onSpeechStart?.(seq); } catch {}
        } catch {
          done(false);
        }
      });
    } catch {
      return false;
    }
  }

  async _playEntry(entry, seq, playbackRate = 1.0) {
    if (!entry || seq !== this._speechSeq) return false;
    const effPlayback = Math.max(0.52, Math.min(1.32, Number(playbackRate) || 1.0));
    const needsPitchStretch = Math.abs(effPlayback - 1.0) > 0.025;
    const audioUrl = typeof entry === 'string' ? entry : entry.url;

    const tryHtmlAudio = (audio) => new Promise((resolve) => {
      audio.muted = false;
      audio.volume = 1.0;
      audio.src = audioUrl;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      audio.playbackRate = effPlayback;

      this._audioEl = audio;
      let settled = false;
      let guardTimer = null;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        this._clearTimer(guardTimer);
        audio.onended = audio.onerror = audio.onplaying = null;
        try { audio.pause(); } catch {}
        if (this._audioEl === audio) this._audioEl = null;
        this._pendingResolves.delete(cancelCb);
        this._duckBgm(false);
        resolve(ok);
      };
      const cancelCb = () => done(false);
      this._pendingResolves.add(cancelCb);
      audio.onended = () => { if (audio.ended) done(true); };
      audio.onerror = () => done(false);
      audio.onplaying = () => {
        if (audio.paused) return;
        this._clearTimer(guardTimer);
        const remaining = (audio.duration - audio.currentTime) / (audio.playbackRate || 1);
        const wait = Number.isFinite(remaining) ? Math.max(0, remaining) * 1000 + 2500 : 60000;
        guardTimer = this._later(() => done(audio.ended), wait);
        this._duckBgm(true);
        this._emitSpeechState('playing');
        try { this._onSpeechStart?.(seq); } catch {}
      };
      guardTimer = this._later(() => done(false), 3500);
      try {
        Promise.resolve(audio.play()).catch(() => done(false));
      } catch {
        done(false);
      }
    }).catch(() => false);

    // Khi phụ huynh chỉnh tốc độ chậm/nhanh khác 0.95×, ưu tiên HTML5 <audio preservesPitch=true> giữ cao độ tự nhiên 100%!
    if (needsPitchStretch && audioUrl && typeof Audio !== 'undefined') {
      if (this._sharedAudioEl) {
        const okShared = await tryHtmlAudio(this._sharedAudioEl);
        if (okShared || seq !== this._speechSeq) return okShared;
      }
      const okFresh = await tryHtmlAudio(new Audio());
      if (okFresh || seq !== this._speechSeq) return okFresh;
    }

    // Phát trực tiếp qua Web Audio (1–2ms nếu đã giải mã sẵn trong RAM).
    if (entry.decoded || entry.buf) {
      const playedWebAudio = await this._playViaWebAudio(entry, seq, effPlayback);
      if (playedWebAudio || seq !== this._speechSeq) return playedWebAudio;
    }

    if (!audioUrl || typeof Audio === 'undefined') return false;
    if (this._sharedAudioEl) {
      const okShared = await tryHtmlAudio(this._sharedAudioEl);
      if (okShared || seq !== this._speechSeq) return okShared;
    }
    return tryHtmlAudio(new Audio());
  }

  async _trySpeakViaVbee(fullText, rate, seq, preEntry = null, preview = false, mood = 'normal') {
    if (seq !== this._speechSeq) return false;
    const snapped = snapToValidRate(rate);
    const effMood = mood === 'excited' || mood === 'gentle' ? mood : 'normal';
    const serverRate = effMood === 'gentle' ? 0.90 : 0.95;
    const playbackRate = effMood === 'excited'
      ? 1.0
      : Math.max(0.52, Math.min(1.32, Number((snapped / serverRate).toFixed(3))));
    const cacheKey = `${this.personaId}|${serverRate.toFixed(2)}|${effMood}|${this.getEnAccent()}|${fullText}`;
    const instantHit = preEntry || this._blobCache.get(cacheKey);
    if (!instantHit) this._emitSpeechState('loading');
    const entry = instantHit || (await this._fetchTtsUrl(fullText, serverRate, seq, { preview, mood: effMood }));
    if (!entry || seq !== this._speechSeq) return false;

    const played = await this._playEntry(entry, seq, playbackRate);
    if (played || seq !== this._speechSeq) return played;
    // Trình duyệt tạm chặn autoplay: lưu lại để tự phát ngay khi bé chạm màn hình + giữ trạng thái blocked!
    this._pendingAutoplay = { entry, seq, playbackRate };
    this._emitSpeechState('blocked');
    return false;
  }

  speakScript(
    textOrParts,
    { force = false, gentle = false, excited = false, mood = null, interrupt = true, preview = false, browserOnly = false, onStart = null } = {}
  ) {
    if (!this.voiceEnabled && !force) return Promise.resolve();

    const meta = this._resolveSpeechMeta(textOrParts, { gentle, excited, mood });
    const phrases = meta.phrases;
    if (phrases.length === 0) return Promise.resolve();

    // Hủy hàng đợi prefetch nền để lời thoại chính chạy ngay lập tức
    this._prefetchQueue = [];
    if (interrupt) {
      this.stopSpeech();
    }
    const seq = this._speechSeq;
    const effMood = meta.effMood;
    const rate = meta.rate;
    let startFired = false;
    this._onSpeechStart = typeof onStart === 'function'
      ? (s) => {
          if (!startFired && s === seq && s === this._speechSeq) {
            startFired = true;
            onStart();
          }
        }
      : null;

    const run = async () => {
      if (browserOnly) return this._speakViaWebSpeech(phrases, rate, effMood === 'gentle', seq);
      if (!this._vbeeStatusKnown && this._statusPromise) {
        await withTimeout(this._statusPromise, 3500);
      }
      if (seq !== this._speechSeq) return false;
      const hasEn = phrases.some((ph) => /\[\[en\]\]/i.test(ph));
      const serverSpeaksEn = !!this.vbeeStatus?.en_available;
      const canPlayAudio = typeof Audio !== 'undefined'
        || (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
      // Luôn ưu tiên dùng máy chủ 6 giọng AI trừ khi đã xác nhận máy chủ offline hoàn toàn
      const tryServer = this.vbeeStatus?.connected || !this._vbeeStatusKnown;
      if (canPlayAudio && this.vbeeStatus?.connected && hasEn && !serverSpeaksEn && this.getEnVoice()) {
        return this._speakHybrid(phrases, rate, effMood === 'gentle', seq);
      }
      if (canPlayAudio && tryServer) {
        const played = await this._trySpeakViaVbee(meta.joined, rate, seq, null, preview, effMood);
        if (played || seq !== this._speechSeq) return played;
        // Máy chủ 6 giọng AI đang bật -> KHÔNG tự ý nhảy sang giọng trình duyệt sai giọng đã chọn!
        if (this.vbeeStatus?.connected) return false;
      }
      return this._speakViaWebSpeech(phrases, rate, effMood === 'gentle', seq);
    };
    return run().then((played) => seq === this._speechSeq ? played : undefined).finally(() => {
      if (seq === this._speechSeq) {
        this._onSpeechStart = null;
        if (this._pendingAutoplay?.seq !== seq) this._emitSpeechState('idle');
      }
    });
  }

  /** Khen bé thật nhiệt tình, phấn khởi, vui tươi bằng ĐÚNG giọng AI đã chọn (ưu tiên clip sẵn trong RAM -> 1ms!). */
  speakPraise(text, { interrupt = true, force = false } = {}) {
    return this.speakScript(text || this.pickReadyPraise(), { mood: 'excited', gentle: false, interrupt, force });
  }

  async _speakHybrid(phrases, rate, gentle, seq) {
    // Gộp các đoạn tiếng Việt liền nhau để ít lần gọi máy chủ; đoạn tiếng Anh giữ thẻ [[en]]
    const chunks = [];
    for (const phrase of phrases) {
      for (const seg of splitLangSegments(phrase)) {
        const last = chunks[chunks.length - 1];
        if (seg.lang === 'vi' && last && last.lang === 'vi') last.text = `${last.text} ${seg.text}`;
        else chunks.push({ lang: seg.lang, text: seg.text });
      }
    }
    // Tải trước toàn bộ phần tiếng Việt để không bị ngắt quãng giữa các từ
    const pre = chunks.map((c) => (c.lang === 'vi' ? this._fetchTtsUrl(c.text, rate, seq) : null));
    let played = false;
    for (let i = 0; i < chunks.length; i++) {
      if (seq !== this._speechSeq) return;
      const c = chunks[i];
      if (c.lang === 'en') {
        const ok = await this._speakViaWebSpeech([`[[en]]${c.text}[[/en]]`], rate, gentle, seq);
        played = played || ok;
      } else {
        const url = await pre[i];
        if (seq !== this._speechSeq) return;
        let ok = url ? await this._trySpeakViaVbee(c.text, rate, seq, url) : false;
        if (!ok && seq === this._speechSeq) ok = await this._speakViaWebSpeech([c.text], rate, gentle, seq);
        played = played || ok;
      }
    }
    return played;
  }

  _speakViaWebSpeech(phrases, rate, gentle, seq) {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (typeof synth?.speak !== 'function' || typeof SpeechSynthesisUtterance !== 'function') return Promise.resolve(false);
    this._refreshVoices?.();
    const persona = this.getPersona();
    const basePitch = persona.localPitch;
    const pitch = gentle ? Math.max(0.78, basePitch - 0.02) : basePitch;

    const accent = this.getEnAccent();
    const enLang = accent === 'gb' ? 'en-GB' : 'en-US';
    const items = [];
    for (const phrase of phrases) {
      const segs = splitLangSegments(phrase);
      segs.forEach((seg, i) => {
        const text = seg.lang === 'en' ? normalizeEnglishSpeech(seg.text) : seg.text;
        if (text) items.push({ lang: seg.lang, text, last: i === segs.length - 1, phrase });
      });
    }

    return new Promise((resolveRaw) => {
      let idx = 0;
      let done = false;
      let played = false;
      let wd = null;
      let utter = null;
      this._activeSpeech += 1;
      this._duckBgm(true);
      this._startKeepAlive();

      const resolve = () => {
        if (done) return;
        done = true;
        this._clearTimer(wd);
        if (utter) utter.onstart = utter.onend = utter.onerror = null;
        utter = null;
        this._pendingResolves.delete(resolve);
        if (seq === this._speechSeq) {
          this._activeSpeech = Math.max(0, this._activeSpeech - 1);
          if (!this._activeSpeech) {
            this._stopKeepAlive();
            this._duckBgm(false);
          }
        }
        resolveRaw(played);
      };
      this._pendingResolves.add(resolve);

      const speakNext = () => {
        if (done) return;
        if (seq !== this._speechSeq || idx >= items.length) {
          resolve();
          return;
        }
        const item = items[idx++];
        const phrase = item.phrase;
        try {
          utter = new SpeechSynthesisUtterance(item.text);
          if (item.lang === 'en') {
            utter.lang = enLang;
            // Ưu tiên giọng Anh - Anh; máy không có giọng en-GB mới dùng tạm giọng tiếng Anh khác
            const enVoice = this.enVoices.gb || this.enVoices.us;
            if (enVoice) utter.voice = enVoice;
            utter.rate = Math.max(0.50, Math.min(1.0, rate * 0.9));
            utter.pitch = 1.05;
          } else {
            utter.lang = 'vi-VN';
            if (this.viVoice) utter.voice = this.viVoice;
            utter.rate = Math.max(0.50, Math.min(1.20, rate));
            utter.pitch = pitch;
          }

          const current = utter;
          const finishPhrase = (ok, stalled = false) => {
            if (utter !== current) return;
            utter.onstart = utter.onend = utter.onerror = null;
            utter = null;
            this._clearTimer(wd);
            wd = null;
            played = played || ok;
            if (done || seq !== this._speechSeq) {
              resolve();
              return;
            }
            if (stalled) {
              try {
                synth.cancel();
                this._lastCancelAt = Date.now();
              } catch {}
            }
            const extraSlow = rate <= 0.7 ? 180 : 0;
            const pauseMs = !item.last
              ? 70
              : (/[!?]$/.test(phrase) ? 280 : /…$/.test(phrase) ? 340 : /,$/.test(phrase) ? 140 : 210) + extraSlow;
            this._later(speakNext, pauseMs);
          };

          const onTimeout = () => finishPhrase(false, true);
          utter.onend = () => finishPhrase(true);
          utter.onerror = (event) => {
            if (utter !== current) return;
            if (event.error === 'not-allowed') resolve();
            else finishPhrase(false);
          };
          utter.onstart = () => {
            if (utter !== current) return;
            this._clearTimer(wd);
            const maxWait = Math.max(5000, item.text.length * 170 / current.rate);
            wd = this._later(onTimeout, maxWait);
            this._emitSpeechState('playing');
          };
          wd = this._later(onTimeout, 3500);
          if (synth.paused) synth.resume();
          synth.speak(utter);
        } catch {
          resolve();
        }
      };

      // Avoid Chromium/Safari bug where cancel() followed immediately (0ms) by speak() drops speech silently
      this._emitSpeechState('loading');
      const sinceCancel = Date.now() - (this._lastCancelAt || 0);
      if (sinceCancel < 65) {
        this._later(speakNext, 65 - sinceCancel);
      } else {
        speakNext();
      }
    });
  }

  speak(text, force = false) {
    return this.speakScript(text, { force, gentle: false, interrupt: true });
  }
}

export const sound = new SoundManager();
export { VN_NUMBERS };

export function randomPraise() {
  return pickCoachLine(COACH_LINES.praise);
}
