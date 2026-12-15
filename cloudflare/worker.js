/**
 * Vuihoccungcon — Cloudflare Worker (D1 SQLite OR Workers KV automatic storage).
 * Supports ALL 30 hands-free Cô Trang games, PBKDF2-SHA256 Web Crypto + timingSafeEqual auth,
 * HttpOnly Secure sessions, play_id deduplication, Same-Origin CSRF checks, and Static Assets.
 */

const SESSION_COOKIE = 'vtbn_session';
const SESSION_TTL_SEC = 14 * 86400;
const PBKDF2_ITERATIONS = 100000;
const MAX_BODY_BYTES = 128 * 1024;
const TEACHER_SIGNATURE = 'Cô Trang • Vuihoccungcon';

const ALL_STICKER_IDS = [
  'stk-apple', 'stk-bunny', 'stk-star', 'stk-rose',
  'stk-bear', 'stk-sun', 'stk-butterfly', 'stk-rainbow',
  'stk-cat', 'stk-cupcake', 'stk-rocket', 'stk-owl',
  'stk-fox', 'stk-frog', 'stk-crown', 'stk-train',
  'stk-clock', 'stk-giraffe', 'stk-bee', 'stk-balloon',
  'stk-trophy', 'stk-unicorn', 'stk-castle', 'stk-diamond',
];

const VALID_AVATARS = new Set(['bear', 'bunny', 'cat', 'fox', 'owl', 'frog', 'duck', 'bee']);
const VALID_CERT_THEMES = new Set([
  'rose', 'star', 'crown', 'garden',
  'melon', 'twins', 'shark', 'panda', 'sprout',
]);
const VALID_GAMES_BY_TOPIC = new Map([
  ['superheroes', new Set(['hero-rescue-capy', 'hero-match-cape', 'hero-power-match', 'hero-shield-shape', 'hero-space-stars', 'hero-find-twin-bunny', 'hero-fast-slow', 'hero-energy-charge', 'hero-height-lineup', 'hero-treasure-code', 'fun-build-robot', 'fun-build-rocket', 'fun-drums-superhero'])],
  ['pok_playroom', new Set(['pok-cook-soup', 'pok-cook-pizza', 'pok-cook-smoothie', 'pok-cook-cake', 'pok-cook-noodles', 'pok-busy-lights', 'pok-busy-gears', 'pok-busy-popit', 'pok-busy-house', 'pok-busy-magnet', 'pok-town-traffic', 'pok-town-train', 'pok-town-fire', 'pok-town-carwash', 'pok-town-daynight', 'pok-music-xylo', 'pok-music-blobs', 'pok-music-hero', 'pok-music-bells', 'pok-music-ocean', 'pok-ws-snowman', 'pok-ws-xmas', 'pok-ws-rocket', 'pok-ws-station', 'pok-ws-constellation', 'pok-dn-eggs', 'pok-dn-bugs', 'pok-dn-pond', 'pok-dn-island', 'pok-dn-farm'])],
  ['touch_arcade', new Set(['touch-paint-heroes', 'touch-paint-shapes', 'touch-trace-abc', 'touch-trace-123', 'touch-trace-shapes', 'touch-drive-numbers', 'touch-drive-colors', 'touch-drive-abc', 'touch-drive-fruits', 'touch-bubble-monkey-en', 'touch-bubble-viet-abc', 'touch-bubble-numbers', 'touch-sort-vehicles', 'touch-sort-animals', 'touch-sort-colors', 'touch-xylo-studio', 'fun-catch-stars', 'fun-build-firetruck'])],
  ['touch_puzzle_memory', new Set(['pro-puz-animals-4', 'pro-puz-fruits-4', 'pro-puz-vehicles-4', 'pro-puz-heroes-4', 'pro-puz-shapes-4', 'pro-puz-nature-6', 'pro-puz-ocean-6', 'pro-puz-dino-6', 'pro-puz-space-6', 'pro-puz-castle-6', 'pro-match-animals', 'pro-match-colors', 'pro-match-numbers', 'pro-match-shapes', 'pro-match-bilingual', 'pro-match-heroes', 'pro-match-opposites', 'pro-match-math5', 'fun-drums-colors'])],
  ['mouse_typing', new Set(['pro-mouse-catch-stars', 'pro-mouse-pop-butterflies', 'pro-mouse-hover-magic', 'pro-mouse-drag-apples', 'pro-mouse-drag-garage', 'pro-mouse-path-rainbow', 'pro-mouse-double-chest', 'pro-mouse-precision-rocket', 'pro-type-home-keys', 'pro-type-abc-part1', 'pro-type-abc-part2', 'pro-type-numbers', 'pro-type-vowels', 'pro-type-animals-en', 'pro-type-colors-en', 'pro-type-vi-words', 'pro-type-hero-codes', 'pro-type-speed-rain', 'pro-drive-keyboard-abc'])],
  ['story_habits', new Set(['pro-story-morning', 'pro-story-handwash', 'pro-story-sharing', 'pro-story-polite', 'pro-story-emotions', 'pro-story-tidyroom', 'pro-story-traffic', 'pro-story-healthyfood', 'pro-story-eco', 'pro-story-safety'])],
  ['numbers', new Set(['num-toddler-1-3', 'num-recognize-1-5', 'num-count-garden', 'num-fill-jar', 'num-compare', 'num-find-group', 'num-more-less-one', 'num-before-after', 'num-missing-train', 'num-hero-fingers', 'fun-feed-bunny-count', 'fun-feed-capy-fruit', 'fun-catch-numbers'])],
  ['split_merge', new Set(['sm-share-cakes', 'sm-magic-merge', 'sm-number-house', 'sm-five-fingers', 'sm-hidden-box', 'sm-plus-one-fast', 'sm-minus-capybara', 'sm-balance-baskets', 'sm-make-ten-hero', 'fun-feed-bear-honey'])],
  ['english_babilala', new Set(['en-colors', 'en-numbers', 'en-animals', 'en-fruits', 'en-body', 'en-family', 'en-shapes', 'en-weather', 'en-actions', 'en-greetings', 'pro-ph-en-abc1', 'pro-ph-en-abc2', 'pro-ph-en-animals', 'pro-ph-en-colors', 'pro-ph-en-family', 'pro-ph-en-firstletter', 'pro-ph-en-spell3', 'fun-feed-cat-en', 'fun-catch-en-words', 'fun-grow-en-garden', 'fun-drums-en-beats'])],
  ['colors_world', new Set(['col-basic-colors', 'col-mix-magic', 'col-fruits-veggies', 'col-vehicles', 'col-home-objects', 'col-weather-sky', 'col-instruments', 'col-dream-jobs', 'col-land-water', 'pro-paint-crayola-glitter', 'pro-paint-animals-zoo', 'pro-paint-princess-castle', 'pro-paint-vehicles-city', 'pro-paint-seasons', 'pro-paint-festival', 'pro-xylo-melody-stars', 'pro-xylo-free-concert', 'fun-feed-dino-colors', 'fun-catch-colors', 'fun-build-cake', 'fun-grow-rainbow-flowers', 'fun-drums-animals'])],
  ['animals_nature', new Set(['ani-sounds', 'ani-food-match', 'ani-fly-swim', 'ani-find-mom', 'ani-count-legs', 'ani-farm-jungle', 'ani-big-small', 'ani-homes', 'ani-dino-world', 'fun-catch-fruits', 'fun-grow-sunflower', 'fun-grow-appletree', 'fun-grow-butterfly'])],
  ['vietnamese_abc', new Set(['vi-vowels-a', 'vi-vowels-o', 'vi-vowels-eu', 'vi-first-letter', 'vi-upper-lower', 'vi-easy-syllables', 'vi-tones', 'vi-word-picture', 'vi-consonants', 'pro-ph-vi-vowels', 'pro-ph-vi-consonants', 'pro-ph-vi-tones', 'pro-ph-vi-firstsound', 'pro-ph-vi-rhymes', 'pro-ph-vi-wordmatch', 'pro-ph-vi-missing', 'pro-trace-vn-full', 'pro-trace-abc-full', 'pro-trace-num-09', 'fun-catch-vn-letters'])],
  ['thinking', new Set(['think-odd-one', 'think-sort-baskets', 'think-clue-detective', 'think-shadow-match', 'think-logic-pair', 'think-missing-half', 'think-count-by-color', 'think-who-tallest', 'think-cause-effect', 'think-robot-maze', 'fun-feed-whale-shapes', 'fun-build-castle'])],
  ['measurement', new Set(['meas-compare', 'meas-order', 'meas-blocks', 'meas-heavy-light', 'meas-full-empty', 'meas-basic-shapes', 'meas-real-shapes', 'meas-roll-or-stack', 'meas-tower-tall', 'fun-grow-carrot-farm'])],
  ['time_daily', new Set(['time-day-parts', 'time-sequence', 'time-clock-week', 'time-day-night', 'time-week-seasons', 'time-traffic-safe', 'time-season-clothes', 'time-good-habits', 'time-clock-half', 'fun-build-snowman'])],
  ['patterns', new Set(['pat-train', 'pat-color-chain', 'pat-matrix-2x2', 'pat-matrix-3x3', 'pat-symmetry', 'pat-aabb-bunny', 'pat-size-wave', 'pat-sudoku-2x2', 'pat-rotate-match', 'fun-drums-numbers'])],
  ['eq_memory', new Set(['eq-emotions', 'eq-quick-memory', 'eq-polite-words', 'eq-healthy-food', 'eq-share-gift', 'eq-two-item-memory', 'eq-music-pitch', 'eq-tidy-room', 'eq-safety-home', 'fun-drums-farm'])],
]);

const THEME_MAP = {
  numbers: 'rose',
  split_merge: 'star',
  thinking: 'crown',
  measurement: 'garden',
  time_daily: 'star',
  patterns: 'crown',
  superheroes: 'twins',
  touch_arcade: 'melon',
  english_babilala: 'melon',
  animals_nature: 'shark',
  eq_memory: 'panda',
  vietnamese_abc: 'sprout',
  colors_world: 'sprout',
  mouse_typing: 'twins',
  touch_puzzle_memory: 'star',
  story_habits: 'panda',
  pok_playroom: 'star',
};

const encoder = new TextEncoder();

function utcNowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function vnDateStr(offsetDays = 0) {
  const ms = Date.now() + 7 * 3600 * 1000 + offsetDays * 86400 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

function cleanStr(val, maxLen = 200) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function parseIntStrict(val, fallback = null) {
  if (val === undefined || val === null || typeof val === 'boolean') return fallback;
  if (typeof val === 'number' && Number.isInteger(val)) return val;
  if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) {
    const n = Number(val.trim());
    if (Number.isSafeInteger(n)) return n;
  }
  return fallback;
}

function validId(raw) {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function base64UrlRandom(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  let bin = '';
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function cryptoRandomIntId() {
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  let n = 0;
  for (const b of buf) n = n * 256 + b;
  return 1000 + (n % 900000000000);
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 100000 || !salt || !expected) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    expected.byteLength * 8
  );
  const actual = new Uint8Array(bits);
  if (actual.byteLength !== expected.byteLength) return false;
  return crypto.subtle.timingSafeEqual(actual, expected);
}

function getCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function checkSameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).host.toLowerCase() === new URL(request.url).host.toLowerCase();
  } catch {
    return false;
  }
}

function jsonResponse(payload, status = 200, request = null, cookieOpts = null) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(self)',
  });
  const isHttps = request ? new URL(request.url).protocol === 'https:' : true;
  const securePart = isHttps ? '; Secure' : '';
  if (cookieOpts?.set) {
    headers.set(
      'Set-Cookie',
      `${SESSION_COOKIE}=${cookieOpts.set}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}${securePart}`
    );
  } else if (cookieOpts?.clear) {
    headers.set(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${securePart}`
    );
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readJsonBody(request) {
  if (!checkSameOrigin(request)) {
    return { error: 'Yêu cầu bị từ chối do khác nguồn (Origin mismatch).', status: 403 };
  }
  const ct = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') {
    return { error: 'Yêu cầu Content-Type: application/json.', status: 415 };
  }
  const cl = request.headers.get('Content-Length');
  if (cl && Number(cl) > MAX_BODY_BYTES) {
    return { error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.', status: 413 };
  }
  let raw = '';
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        try { await reader.cancel(); } catch {}
        return { error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.', status: 413 };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  }
  if (!raw.trim()) return { data: {} };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Payload phải là JSON object.', status: 400 };
    }
    return { data: parsed };
  } catch {
    return { error: 'Định dạng JSON không hợp lệ.', status: 400 };
  }
}

/* ==================== KV Storage Engine (when env.KV is bound) ==================== */

function makeDemoAccountsPayload(now, today, yesterday) {
  const parentAccount = {
    nextChildId: 3,
    nextCertId: 5,
    children: [
      { id: 1, user_id: 1, name: 'Bé Bông', age: 4, class_name: 'Lớp Chồi 1 (4-5 tuổi)', avatar: 'bunny', stars: 68, streak_days: 4, last_played_date: today, created_at: now },
      { id: 2, user_id: 1, name: 'Bé Bin', age: 5, class_name: 'Lớp Lá 2 (4-5 tuổi)', avatar: 'bear', stars: 112, streak_days: 6, last_played_date: yesterday, created_at: now },
    ],
    dashboards: {
      1: {
        progress: [
          { child_id: 1, topic_id: 'numbers', game_id: 'num-count-garden', best_score: 5, best_flowers: 3, plays_count: 3, total_correct: 14, total_questions: 15, last_played_at: now },
          { child_id: 1, topic_id: 'numbers', game_id: 'num-fill-jar', best_score: 4, best_flowers: 2, plays_count: 2, total_correct: 8, total_questions: 10, last_played_at: now },
          { child_id: 1, topic_id: 'split_merge', game_id: 'sm-share-cakes', best_score: 5, best_flowers: 3, plays_count: 2, total_correct: 9, total_questions: 10, last_played_at: now },
          { child_id: 1, topic_id: 'measurement', game_id: 'meas-compare', best_score: 5, best_flowers: 3, plays_count: 2, total_correct: 10, total_questions: 10, last_played_at: now },
          { child_id: 1, topic_id: 'time_daily', game_id: 'time-day-parts', best_score: 4, best_flowers: 2, plays_count: 1, total_correct: 4, total_questions: 5, last_played_at: now },
          { child_id: 1, topic_id: 'patterns', game_id: 'pat-train', best_score: 5, best_flowers: 3, plays_count: 1, total_correct: 5, total_questions: 5, last_played_at: now },
        ],
        history: [
          { id: 1, child_id: 1, topic_id: 'numbers', game_id: 'num-count-garden', game_title: 'Đếm Quả Vườn Xanh', score: 5, total: 5, flowers: 3, stars_earned: 20, duration_sec: 72, played_at: now },
          { id: 2, child_id: 1, topic_id: 'split_merge', game_id: 'sm-share-cakes', game_title: 'Chia Bánh Cho Thỏ & Mèo', score: 5, total: 5, flowers: 3, stars_earned: 20, duration_sec: 85, played_at: now },
          { id: 3, child_id: 1, topic_id: 'measurement', game_id: 'meas-compare', game_title: 'So Sánh Cao – Dài – To', score: 5, total: 5, flowers: 3, stars_earned: 20, duration_sec: 64, played_at: now },
          { id: 4, child_id: 1, topic_id: 'patterns', game_id: 'pat-train', game_title: 'Đoàn Tàu Quy Luật ABAB', score: 5, total: 5, flowers: 3, stars_earned: 20, duration_sec: 90, played_at: now },
        ],
        certificates: [
          { id: 1, child_id: 1, topic_id: 'numbers', game_id: 'num-count-garden', title: 'Phiếu Bé Ngoan Xuất Sắc', reason: 'Hoàn thành Đếm Quả Vườn Xanh (5/5 ngay lần đầu)', praise_note: 'Bé Bông đếm số trong phạm vi 10 rất rõ ràng và tự tin! Cô Trang khen con yêu nhé!', issuer_name: TEACHER_SIGNATURE, theme: 'rose', flowers: 3, awarded_at: now },
          { id: 2, child_id: 1, topic_id: 'split_merge', game_id: 'sm-share-cakes', title: 'Phiếu Bé Ngoan Thông Minh', reason: 'Hoàn thành Chia Bánh Cho Thỏ & Mèo (Tách số phạm vi 5)', praise_note: 'Bé tách nhóm đồ vật rất khéo léo và biết chia sẻ cùng bạn bè!', issuer_name: TEACHER_SIGNATURE, theme: 'star', flowers: 3, awarded_at: now },
          { id: 3, child_id: 1, topic_id: 'patterns', game_id: 'pat-train', title: 'Phiếu Bé Ngoan Siêu Tư Duy', reason: 'Hoàn thành xuất sắc Đoàn Tàu Quy Luật ABAB', praise_note: 'Bé phát hiện quy luật lặp lại cực nhanh! Cô Trang chúc bé luôn chăm ngoan học giỏi!', issuer_name: TEACHER_SIGNATURE, theme: 'garden', flowers: 3, awarded_at: now },
        ],
        stickers: ALL_STICKER_IDS.slice(0, 7),
      },
      2: {
        progress: [
          { child_id: 2, topic_id: 'numbers', game_id: 'num-count-garden', best_score: 5, best_flowers: 3, plays_count: 2, total_correct: 10, total_questions: 10, last_played_at: now },
          { child_id: 2, topic_id: 'patterns', game_id: 'pat-matrix-2x2', best_score: 5, best_flowers: 3, plays_count: 2, total_correct: 10, total_questions: 10, last_played_at: now },
        ],
        history: [
          { id: 5, child_id: 2, topic_id: 'patterns', game_id: 'pat-matrix-2x2', game_title: 'Ma Trận 2×2 Kỳ Diệu', score: 5, total: 5, flowers: 3, stars_earned: 20, duration_sec: 70, played_at: now },
        ],
        certificates: [
          { id: 4, child_id: 2, topic_id: 'patterns', game_id: 'pat-matrix-2x2', title: 'Phiếu Bé Ngoan Vương Miện Vàng', reason: 'Chinh phục Ma Trận 2×2 Kỳ Diệu với điểm tuyệt đối 5/5', praise_note: 'Bé Bin có tư duy hàng ngang - cột dọc tuyệt vời! Cô Trang tặng Vương Miện Toán Học!', issuer_name: TEACHER_SIGNATURE, theme: 'crown', flowers: 3, awarded_at: now },
        ],
        stickers: ALL_STICKER_IDS.slice(0, 10),
      },
    },
  };

  const teacherAccount = {
    nextChildId: 104,
    nextCertId: 101,
    children: [
      { id: 101, user_id: 2, name: 'Bé Na', age: 4, class_name: 'Lớp Chồi A', avatar: 'cat', stars: 45, streak_days: 3, last_played_date: today, created_at: now },
      { id: 102, user_id: 2, name: 'Bé Tôm', age: 5, class_name: 'Lớp Chồi A', avatar: 'fox', stars: 82, streak_days: 3, last_played_date: today, created_at: now },
      { id: 103, user_id: 2, name: 'Bé Sóc', age: 5, class_name: 'Lớp Chồi A', avatar: 'owl', stars: 60, streak_days: 3, last_played_date: today, created_at: now },
    ],
    dashboards: {
      101: { progress: [], history: [], certificates: [], stickers: ALL_STICKER_IDS.slice(0, 4) },
      102: { progress: [], history: [], certificates: [], stickers: ALL_STICKER_IDS.slice(0, 4) },
      103: { progress: [], history: [], certificates: [], stickers: ALL_STICKER_IDS.slice(0, 4) },
    },
  };
  return { parentAccount, teacherAccount };
}

async function kvEnsureSeeded(kv) {
  const flag = await kv.get('meta:seeded');
  if (flag) return;
  const now = utcNowIso();
  const today = vnDateStr(0);
  const yesterday = vnDateStr(-1);
  const [pHash, tHash] = await Promise.all([hashPassword('123456'), hashPassword('123456')]);
  const { parentAccount, teacherAccount } = makeDemoAccountsPayload(now, today, yesterday);

  await Promise.all([
    kv.put('user:email:phuhuynh@vuontoan.vn', JSON.stringify({ id: 1, email: 'phuhuynh@vuontoan.vn', full_name: 'Mẹ Minh Anh', role: 'parent', password_hash: pHash, created_at: now })),
    kv.put('user:email:giaovien@vuontoan.vn', JSON.stringify({ id: 2, email: 'giaovien@vuontoan.vn', full_name: 'Cô Trang', role: 'teacher', password_hash: tHash, created_at: now })),
    kv.put('acct:1', JSON.stringify(parentAccount)),
    kv.put('acct:2', JSON.stringify(teacherAccount)),
    kv.put('meta:next_user_id', '3'),
    kv.put('meta:seeded', '1'),
  ]);
}

function kvSummarizeChildren(acct) {
  return (acct?.children || []).map((c) => {
    const d = acct.dashboards?.[c.id] || { progress: [], certificates: [], stickers: [] };
    return {
      ...c,
      certificates_count: (d.certificates || []).length,
      stickers_count: (d.stickers || []).length,
      completed_games: (d.progress || []).filter((p) => (p.best_flowers || 0) >= 1).length,
    };
  });
}

async function handleApiKv(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const kv = env.KV;

  if (method === 'GET' && path === '/api/health') {
    return jsonResponse({ ok: true, app: 'Vuihoccungcon', runtime: 'cloudflare-workers-kv', version: '3.1' }, 200, request);
  }
  if (method === 'GET' && path === '/api/tts/status') {
    return jsonResponse({
      connected: Boolean(env.VBEE_APP_ID && env.VBEE_TOKEN),
      can_configure: false,
      source: env.VBEE_APP_ID && env.VBEE_TOKEN ? 'env' : 'none',
      profiles: [
        { id: 'ngoc_huyen', category: 'Giải trí', name: 'Cô Trang', subtitle: 'Nữ Miền Bắc • Tươi vui, ngọt ngào (Giọng chính)', gender: 'female', region: 'north' },
        { id: 'minh_quan', category: 'Bình luận', name: 'HN - Quang Huy', subtitle: 'Nam Miền Bắc • Ấm áp, rõ ràng, rành mạch', gender: 'male', region: 'north' },
        { id: 'tuong_vy', category: 'Trò chuyện', name: 'SG - Yến Nhi', subtitle: 'Nữ Miền Nam • Trò chuyện nhẹ nhàng, gần gũi', gender: 'female', region: 'south' },
        { id: 'minh_anh', category: 'Nói chuyện', name: 'HN - Minh Anh', subtitle: 'Nữ Miền Bắc • Nói chuyện tự nhiên, rõ từng chữ', gender: 'female', region: 'north' },
        { id: 'thu_ha', category: 'Kể chuyện', name: 'HN - Thu Hà', subtitle: 'Nữ Miền Bắc • Dịu dàng, ân cần như cô mầm non', gender: 'female', region: 'north' },
        { id: 'thao_vy', category: 'Kể chuyện êm', name: 'VN - Thảo Vy', subtitle: 'Nữ Miền Bắc • Kể chuyện truyền cảm, ấm áp', gender: 'female', region: 'north' },
      ],
    }, 200, request);
  }

  if (env.SEED_DEMO !== '0') await kvEnsureSeeded(kv);

  const getKvUser = async () => {
    const rawTok = getCookie(request, SESSION_COOKIE);
    if (!rawTok || rawTok.length > 128) return null;
    const th = await sha256Hex(rawTok);
    const sess = await kv.get(`sess:${th}`, 'json');
    if (!sess || !sess.email) return null;
    const u = await kv.get(`user:email:${sess.email}`, 'json');
    if (!u) return null;
    return { id: u.id, email: u.email, full_name: u.full_name, role: u.role, created_at: u.created_at };
  };

  const makeKvSession = async (user) => {
    const raw = base64UrlRandom(32);
    const th = await sha256Hex(raw);
    await kv.put(`sess:${th}`, JSON.stringify({ user_id: user.id, email: user.email }), { expirationTtl: SESSION_TTL_SEC });
    return raw;
  };

  if (method === 'GET' && path === '/api/auth/me') {
    const user = await getKvUser();
    if (!user) return jsonResponse({ authenticated: false, user: null, children: [] }, 200, request);
    const acct = (await kv.get(`acct:${user.id}`, 'json')) || { children: [], dashboards: {} };
    return jsonResponse({ authenticated: true, user, children: kvSummarizeChildren(acct) }, 200, request);
  }

  if (method === 'POST' && path === '/api/auth/register') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const email = cleanStr(body.email, 120).toLowerCase();
    const fullName = cleanStr(body.full_name, 80);
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role === 'teacher' ? 'teacher' : 'parent';
    const childAge = parseIntStrict(body.child_age, 4);
    const childAvatar = VALID_AVATARS.has(body.child_avatar) ? body.child_avatar : 'bear';
    const childName = cleanStr(body.child_name, 40) || 'Bé Yêu';

    if (!email || !email.includes('@') || !email.split('@').pop().includes('.')) {
      return jsonResponse({ error: 'Email không hợp lệ. Vui lòng nhập đúng định dạng email.' }, 400, request);
    }
    if (fullName.length < 2) return jsonResponse({ error: 'Họ tên cần từ 2 đến 80 ký tự.' }, 400, request);
    if (password.length < 6 || password.length > 100) return jsonResponse({ error: 'Mật khẩu cần từ 6 đến 100 ký tự.' }, 400, request);
    if (childAge !== 4 && childAge !== 5) return jsonResponse({ error: 'Độ tuổi của bé phải là 4 hoặc 5 tuổi.' }, 400, request);

    const exists = await kv.get(`user:email:${email}`);
    if (exists) return jsonResponse({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.' }, 400, request);

    const userId = cryptoRandomIntId();
    const now = utcNowIso();
    const pwHash = await hashPassword(password);
    const userObj = { id: userId, email, full_name: fullName, role, password_hash: pwHash, created_at: now };
    const firstChild = {
      id: 1, user_id: userId, name: childName, age: childAge,
      class_name: childAge === 4 ? 'Lớp Chồi (4-5 tuổi)' : 'Lớp Lá (4-5 tuổi)',
      avatar: childAvatar, stars: 0, streak_days: 1, last_played_date: vnDateStr(0), created_at: now,
    };
    const acct = {
      nextChildId: 2,
      nextCertId: 1,
      nextHistId: 1,
      children: [firstChild],
      dashboards: { 1: { progress: [], history: [], certificates: [], stickers: [ALL_STICKER_IDS[0]] } },
    };
    await Promise.all([
      kv.put(`user:email:${email}`, JSON.stringify(userObj)),
      kv.put(`acct:${userId}`, JSON.stringify(acct)),
    ]);
    const pubUser = { id: userId, email, full_name: fullName, role, created_at: now };
    const token = await makeKvSession(pubUser);
    return jsonResponse({ user: pubUser, children: kvSummarizeChildren(acct) }, 201, request, { set: token });
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const email = cleanStr(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const u = email ? await kv.get(`user:email:${email}`, 'json') : null;
    if (!u || !(await verifyPassword(password, u.password_hash))) {
      return jsonResponse({ error: 'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.' }, 401, request);
    }
    const pubUser = { id: u.id, email: u.email, full_name: u.full_name, role: u.role, created_at: u.created_at };
    const token = await makeKvSession(pubUser);
    const acct = (await kv.get(`acct:${u.id}`, 'json')) || { children: [], dashboards: {} };
    return jsonResponse({ user: pubUser, children: kvSummarizeChildren(acct) }, 200, request, { set: token });
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    if (!checkSameOrigin(request)) return jsonResponse({ error: 'Origin không hợp lệ.' }, 403, request);
    const rawTok = getCookie(request, SESSION_COOKIE);
    if (rawTok) await kv.delete(`sess:${await sha256Hex(rawTok)}`);
    return jsonResponse({ ok: true }, 200, request, { clear: true });
  }

  const user = await getKvUser();
  if (!user) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);

  const loadAcct = async () => (await kv.get(`acct:${user.id}`, 'json')) || { nextChildId: 1, nextCertId: 1, children: [], dashboards: {} };
  const saveAcct = async (acct) => kv.put(`acct:${user.id}`, JSON.stringify(acct));

  if (method === 'GET' && path === '/api/children') {
    return jsonResponse({ children: kvSummarizeChildren(await loadAcct()) }, 200, request);
  }

  if (method === 'POST' && path === '/api/children') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const name = cleanStr(body.name, 40);
    const age = parseIntStrict(body.age, 4);
    const avatar = VALID_AVATARS.has(body.avatar) ? body.avatar : 'bear';
    const className = cleanStr(body.class_name, 50) || (age === 4 ? 'Lớp Chồi (4-5 tuổi)' : 'Lớp Lá (4-5 tuổi)');
    if (!name) return jsonResponse({ error: 'Tên bé cần từ 1 đến 40 ký tự.' }, 400, request);
    if (age !== 4 && age !== 5) return jsonResponse({ error: 'Độ tuổi của bé phải là 4 hoặc 5.' }, 400, request);

    const acct = await loadAcct();
    if (acct.children.length >= 30) return jsonResponse({ error: 'Đã đạt giới hạn 30 hồ sơ bé.' }, 400, request);
    const cid = acct.nextChildId++;
    const now = utcNowIso();
    const child = { id: cid, user_id: user.id, name, age, class_name: className, avatar, stars: 0, streak_days: 1, last_played_date: vnDateStr(0), created_at: now };
    acct.children.push(child);
    acct.dashboards[cid] = { progress: [], history: [], certificates: [], stickers: [ALL_STICKER_IDS[0]] };
    await saveAcct(acct);
    return jsonResponse({ child, children: kvSummarizeChildren(acct) }, 201, request);
  }

  let m;
  if (method === 'GET' && (m = path.match(/^\/api\/children\/(\d+)\/dashboard$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const acct = await loadAcct();
    const child = acct.children.find((c) => c.id === cid);
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const d = acct.dashboards[cid] || { progress: [], history: [], certificates: [], stickers: [] };
    return jsonResponse({ child, ...d }, 200, request);
  }

  if (method === 'PUT' && (m = path.match(/^\/api\/children\/(\d+)$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const acct = await loadAcct();
    const child = acct.children.find((c) => c.id === cid);
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    if ('name' in body && body.name !== undefined) {
      const n = cleanStr(body.name, 40);
      if (!n) return jsonResponse({ error: 'Tên bé không hợp lệ.' }, 400, request);
      child.name = n;
    }
    if ('age' in body && body.age !== undefined && body.age !== null) {
      const a = parseIntStrict(body.age);
      if (a !== 4 && a !== 5) return jsonResponse({ error: 'Độ tuổi bé phải là 4 hoặc 5.' }, 400, request);
      child.age = a;
    }
    if ('class_name' in body && body.class_name !== undefined) {
      const cl = cleanStr(body.class_name, 50);
      if (cl) child.class_name = cl;
    }
    if ('avatar' in body && body.avatar !== undefined) {
      if (!VALID_AVATARS.has(body.avatar)) return jsonResponse({ error: 'Avatar không hợp lệ.' }, 400, request);
      child.avatar = body.avatar;
    }
    await saveAcct(acct);
    return jsonResponse({ child, children: kvSummarizeChildren(acct) }, 200, request);
  }

  if (method === 'DELETE' && (m = path.match(/^\/api\/children\/(\d+)$/))) {
    if (!checkSameOrigin(request)) return jsonResponse({ error: 'Origin không hợp lệ.' }, 403, request);
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const acct = await loadAcct();
    if (acct.children.length <= 1) return jsonResponse({ error: 'Cần giữ lại ít nhất 1 hồ sơ bé trong tài khoản.' }, 400, request);
    const idx = acct.children.findIndex((c) => c.id === cid);
    if (idx === -1) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    acct.children.splice(idx, 1);
    delete acct.dashboards[cid];
    await saveAcct(acct);
    return jsonResponse({ ok: true, children: kvSummarizeChildren(acct) }, 200, request);
  }

  if (method === 'POST' && (m = path.match(/^\/api\/children\/(\d+)\/sessions$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;

    const topicId = typeof body.topic_id === 'string' ? body.topic_id : '';
    const gameId = typeof body.game_id === 'string' ? body.game_id : '';
    const allowedGames = VALID_GAMES_BY_TOPIC.get(topicId);
    if (!allowedGames || !allowedGames.has(gameId)) {
      return jsonResponse({ error: 'Chủ đề hoặc mã trò chơi không hợp lệ.' }, 400, request);
    }
    const scoreRaw = parseIntStrict(body.score);
    const totalRaw = parseIntStrict(body.total, 5);
    const firstRaw = parseIntStrict(body.first_try_correct, scoreRaw);
    const durRaw = parseIntStrict(body.duration_sec, 0);
    if (scoreRaw === null || totalRaw === null || firstRaw === null || durRaw === null) {
      return jsonResponse({ error: 'Tham số điểm số không hợp lệ.' }, 400, request);
    }

    const total = Math.max(1, Math.min(20, totalRaw));
    const score = Math.max(0, Math.min(total, scoreRaw));
    const firstTry = Math.max(0, Math.min(score, firstRaw));
    const durationSec = Math.max(0, Math.min(3600, durRaw));
    const playId = typeof body.play_id === 'string' ? cleanStr(body.play_id, 64) || null : null;

    const acct = await loadAcct();
    const child = acct.children.find((c) => c.id === cid);
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const dash = (acct.dashboards[cid] ||= { progress: [], history: [], certificates: [], stickers: [] });

    if (playId) {
      const dup = dash.history.find((h) => h.play_id === playId);
      if (dup) {
        const dupCert = dash.certificates.find((c) => c.play_id === playId) || null;
        return jsonResponse({
          stars_earned: dup.stars_earned, total_stars: child.stars, flowers: dup.flowers,
          streak_days: child.streak_days, certificate: dupCert, newly_unlocked_stickers: [], deduplicated: true,
        }, 201, request);
      }
    }

    const firstRatio = firstTry / total;
    const flowers = score === total && firstRatio >= 0.8 ? 3 : score >= total * 0.8 && firstRatio >= 0.6 ? 2 : 1;
    const starsEarned = firstTry * 3 + (score - firstTry) + (flowers === 3 ? 5 : flowers === 2 ? 2 : 1);
    const now = utcNowIso();
    const today = vnDateStr(0);
    const yesterday = vnDateStr(-1);

    if (!child.last_played_date) {
      child.streak_days = 1;
      child.last_played_date = today;
    } else if (child.last_played_date < today) {
      child.streak_days = child.last_played_date === yesterday ? (child.streak_days || 1) + 1 : 1;
      child.last_played_date = today;
    }
    child.stars = (child.stars || 0) + starsEarned;

    const existingProg = dash.progress.find((p) => p.game_id === gameId);
    if (existingProg) {
      existingProg.topic_id = topicId;
      existingProg.best_score = Math.max(existingProg.best_score, firstTry);
      existingProg.best_flowers = Math.max(existingProg.best_flowers, flowers);
      existingProg.plays_count += 1;
      existingProg.total_correct += firstTry;
      existingProg.total_questions += total;
      existingProg.last_played_at = now;
    } else {
      dash.progress.push({
        child_id: cid, topic_id: topicId, game_id: gameId,
        best_score: firstTry, best_flowers: flowers, plays_count: 1,
        total_correct: firstTry, total_questions: total, last_played_at: now,
      });
    }

    const titleClean = cleanStr(body.game_title, 80) || 'Trò chơi toán vui';
    acct.nextHistId = (acct.nextHistId || 100) + 1;
    dash.history.unshift({
      id: acct.nextHistId, child_id: cid, play_id: playId, topic_id: topicId, game_id: gameId,
      game_title: titleClean, score: firstTry, total, flowers, stars_earned: starsEarned, duration_sec: durationSec, played_at: now,
    });
    dash.history = dash.history.slice(0, 30);

    let certificate = null;
    if (score >= total * 0.6) {
      acct.nextCertId = (acct.nextCertId || 100);
      const certId = acct.nextCertId++;
      const certTitle = flowers === 3 ? 'Phiếu Bé Ngoan Xuất Sắc' : flowers === 2 ? 'Phiếu Bé Ngoan Chăm Chỉ' : 'Phiếu Bé Ngoan Cố Gắng';
      const defaultPraise = flowers === 3
        ? `${child.name} hoàn thành xuất sắc trò chơi ${titleClean}! Cô Trang khen con yêu thật thông minh và tập trung!`
        : `${child.name} làm bài rất chăm chỉ ở trò chơi ${titleClean}! Cô Trang khen bé nha!`;
      certificate = {
        id: certId, child_id: cid, play_id: playId, topic_id: topicId, game_id: gameId,
        title: certTitle,
        reason: `Hoàn thành ${titleClean} (${firstTry}/${total} câu đúng ngay lần đầu)`,
        praise_note: cleanStr(body.praise_note, 240) || defaultPraise,
        issuer_name: cleanStr(body.issuer_name, 80) || TEACHER_SIGNATURE,
        theme: VALID_CERT_THEMES.has(body.cert_theme) ? body.cert_theme : THEME_MAP[topicId] || 'rose',
        flowers, awarded_at: now,
      };
      dash.certificates.unshift(certificate);
    }

    const ownedSet = new Set(dash.stickers);
    const targetStickers = Math.min(ALL_STICKER_IDS.length, 1 + Math.floor(child.stars / 12));
    const newlyUnlocked = [];
    for (const stkId of ALL_STICKER_IDS) {
      if (ownedSet.size >= targetStickers && (flowers < 3 || newlyUnlocked.length >= 1)) break;
      if (!ownedSet.has(stkId)) {
        ownedSet.add(stkId);
        dash.stickers.push(stkId);
        newlyUnlocked.push(stkId);
        if (ownedSet.size >= targetStickers && newlyUnlocked.length >= 1) break;
      }
    }

    await saveAcct(acct);
    return jsonResponse({
      stars_earned: starsEarned, total_stars: child.stars, flowers,
      streak_days: child.streak_days, certificate, newly_unlocked_stickers: newlyUnlocked,
    }, 201, request);
  }

  if (method === 'POST' && (m = path.match(/^\/api\/children\/(\d+)\/certificates$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const acct = await loadAcct();
    const child = acct.children.find((c) => c.id === cid);
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const dash = (acct.dashboards[cid] ||= { progress: [], history: [], certificates: [], stickers: [] });
    const cert = {
      id: acct.nextCertId++, child_id: cid, topic_id: 'custom', game_id: null,
      title: cleanStr(body.title, 80) || 'Phiếu Bé Ngoan Đặc Biệt',
      reason: cleanStr(body.reason, 160) || 'Bé chăm ngoan, lễ phép và ham học toán',
      praise_note: cleanStr(body.praise_note, 240) || `Khen tặng ${child.name} luôn chăm ngoan, học giỏi!`,
      issuer_name: cleanStr(body.issuer_name, 80) || user.full_name,
      theme: VALID_CERT_THEMES.has(body.theme) ? body.theme : 'rose',
      flowers: Math.max(1, Math.min(3, parseIntStrict(body.flowers, 3) ?? 3)),
      awarded_at: utcNowIso(),
    };
    dash.certificates.unshift(cert);
    child.stars = (child.stars || 0) + 10;
    await saveAcct(acct);
    return jsonResponse({ certificate: cert }, 201, request);
  }

  if (method === 'PUT' && (m = path.match(/^\/api\/certificates\/(\d+)$/))) {
    const certId = validId(m[1]);
    if (!certId) return jsonResponse({ error: 'Mã phiếu không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const hasNote = Object.prototype.hasOwnProperty.call(body, 'praise_note');
    const note = hasNote ? cleanStr(body.praise_note, 240) : null;
    if (hasNote && !note) return jsonResponse({ error: 'Lời khen không được để trống.' }, 400, request);
    const issuer = Object.prototype.hasOwnProperty.call(body, 'issuer_name') ? cleanStr(body.issuer_name, 80) : '';
    const hasTheme = Object.prototype.hasOwnProperty.call(body, 'theme') && body.theme !== null && body.theme !== undefined;
    const theme = hasTheme ? cleanStr(body.theme, 32) : null;
    if (hasTheme && !VALID_CERT_THEMES.has(theme)) return jsonResponse({ error: 'Mẫu Phiếu Bé Ngoan không hợp lệ.' }, 400, request);

    const acct = await loadAcct();
    let found = null;
    for (const d of Object.values(acct.dashboards || {})) {
      const hit = (d.certificates || []).find((c) => c.id === certId);
      if (hit) { found = hit; break; }
    }
    if (!found) return jsonResponse({ error: 'Không tìm thấy Phiếu Bé Ngoan.' }, 404, request);
    if (note !== null) found.praise_note = note;
    if (issuer) found.issuer_name = issuer;
    if (theme !== null) found.theme = theme;
    await saveAcct(acct);
    return jsonResponse({ certificate: found }, 200, request);
  }

  return jsonResponse({ error: 'API endpoint không tồn tại.' }, 404, request);
}

/* ==================== D1 Storage Engine (when env.DB is bound) ==================== */

async function getCurrentUser(request, db) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || token.length > 128) return null;
  const tokenHash = await sha256Hex(token);
  const nowIso = utcNowIso();
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (row.expires_at < nowIso) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return { id: row.id, email: row.email, full_name: row.full_name, role: row.role, created_at: row.created_at };
}

async function createSession(db, userId) {
  const rawToken = base64UrlRandom(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SEC * 1000);
  const nowIso = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const expIso = expires.toISOString().replace(/\.\d{3}Z$/, 'Z');
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(nowIso),
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(tokenHash, userId, nowIso, expIso),
  ]);
  return rawToken;
}

async function listChildren(db, userId) {
  const res = await db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM certificates cert WHERE cert.child_id = c.id) AS certificates_count,
              (SELECT COUNT(*) FROM unlocked_stickers stk WHERE stk.child_id = c.id) AS stickers_count,
              (SELECT COUNT(*) FROM game_progress gp WHERE gp.child_id = c.id AND gp.best_flowers >= 1) AS completed_games
       FROM children c
       WHERE c.user_id = ?
       ORDER BY c.id ASC`
    )
    .bind(userId)
    .all();
  return res.results || [];
}

async function ensureSeeded(db) {
  const countRow = await db.prepare('SELECT COUNT(*) AS c FROM users').first();
  if (countRow && countRow.c > 0) return;

  const now = utcNowIso();
  const today = vnDateStr(0);
  const yesterday = vnDateStr(-1);
  const [parentHash, teacherHash] = await Promise.all([hashPassword('123456'), hashPassword('123456')]);

  const pRes = await db
    .prepare('INSERT OR IGNORE INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind('phuhuynh@vuontoan.vn', 'Mẹ Minh Anh', 'parent', parentHash, now)
    .run();
  if (!pRes.meta?.changes) return;
  const parentId = pRes.meta.last_row_id;

  const c1 = (await db
    .prepare(`INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(parentId, 'Bé Bông', 4, 'Lớp Chồi 1 (4-5 tuổi)', 'bunny', 68, 4, today, now)
    .run()).meta.last_row_id;
  const c2 = (await db
    .prepare(`INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(parentId, 'Bé Bin', 5, 'Lớp Lá 2 (4-5 tuổi)', 'bear', 112, 6, yesterday, now)
    .run()).meta.last_row_id;

  const stmts = [
    db.prepare(`INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at) VALUES (?, 'numbers', 'num-count-garden', 5, 3, 3, 14, 15, ?)`).bind(c1, now),
    db.prepare(`INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at) VALUES (?, 'split_merge', 'sm-share-cakes', 5, 3, 2, 9, 10, ?)`).bind(c1, now),
    db.prepare(`INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at) VALUES (?, 'patterns', 'pat-train', 5, 3, 1, 5, 5, ?)`).bind(c1, now),
    db.prepare(`INSERT INTO certificates (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at) VALUES (?, 'numbers', 'num-count-garden', 'Phiếu Bé Ngoan Xuất Sắc', 'Hoàn thành Đếm Quả Vườn Xanh (5/5 ngay lần đầu)', 'Bé Bông đếm số trong phạm vi 10 rất rõ ràng! Cô Trang khen bé nhé!', ?, 'rose', 3, ?)`).bind(c1, TEACHER_SIGNATURE, now),
    db.prepare(`INSERT INTO certificates (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at) VALUES (?, 'patterns', 'pat-matrix-2x2', 'Phiếu Bé Ngoan Vương Miện Vàng', 'Chinh phục Ma Trận 2×2 Kỳ Diệu với điểm tuyệt đối 5/5', 'Bé Bin tư duy ma trận rất đỉnh! Cô Trang tặng Vương Miện Toán Học!', ?, 'crown', 3, ?)`).bind(c2, TEACHER_SIGNATURE, now),
    ...ALL_STICKER_IDS.slice(0, 7).map((s) => db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(c1, s, now)),
    ...ALL_STICKER_IDS.slice(0, 10).map((s) => db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(c2, s, now)),
  ];
  await db.batch(stmts);

  const tRes = await db
    .prepare('INSERT OR IGNORE INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind('giaovien@vuontoan.vn', 'Cô Trang', 'teacher', teacherHash, now)
    .run();
  if (tRes.meta?.changes) {
    const tid = tRes.meta.last_row_id;
    for (const [name, age, cls, av, stars] of [['Bé Na', 4, 'Lớp Chồi A', 'cat', 45], ['Bé Tôm', 5, 'Lớp Chồi A', 'fox', 82], ['Bé Sóc', 5, 'Lớp Chồi A', 'owl', 60]]) {
      const cid = (await db.prepare(`INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at) VALUES (?, ?, ?, ?, ?, ?, 3, ?, ?)`).bind(tid, name, age, cls, av, stars, today, now).run()).meta.last_row_id;
      await db.batch(ALL_STICKER_IDS.slice(0, 4).map((s) => db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(cid, s, now)));
    }
  }
}

async function handleApiD1(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const db = env.DB;

  if (method === 'GET' && path === '/api/health') {
    return jsonResponse({ ok: true, app: 'Vuihoccungcon', runtime: 'cloudflare-workers-d1', version: '3.1' }, 200, request);
  }
  if (method === 'GET' && path === '/api/tts/status') {
    return jsonResponse({
      connected: Boolean(env.VBEE_APP_ID && env.VBEE_TOKEN),
      can_configure: false,
      source: env.VBEE_APP_ID && env.VBEE_TOKEN ? 'env' : 'none',
      profiles: [
        { id: 'ngoc_huyen', category: 'Giải trí', name: 'Cô Trang', subtitle: 'Nữ Miền Bắc • Tươi vui, ngọt ngào (Giọng chính)', gender: 'female', region: 'north' },
        { id: 'minh_quan', category: 'Bình luận', name: 'HN - Quang Huy', subtitle: 'Nam Miền Bắc • Ấm áp, rõ ràng, rành mạch', gender: 'male', region: 'north' },
        { id: 'tuong_vy', category: 'Trò chuyện', name: 'SG - Yến Nhi', subtitle: 'Nữ Miền Nam • Trò chuyện nhẹ nhàng, gần gũi', gender: 'female', region: 'south' },
        { id: 'minh_anh', category: 'Nói chuyện', name: 'HN - Minh Anh', subtitle: 'Nữ Miền Bắc • Nói chuyện tự nhiên, rõ từng chữ', gender: 'female', region: 'north' },
        { id: 'thu_ha', category: 'Kể chuyện', name: 'HN - Thu Hà', subtitle: 'Nữ Miền Bắc • Dịu dàng, ân cần như cô mầm non', gender: 'female', region: 'north' },
        { id: 'thao_vy', category: 'Kể chuyện êm', name: 'VN - Thảo Vy', subtitle: 'Nữ Miền Bắc • Kể chuyện truyền cảm, ấm áp', gender: 'female', region: 'north' },
      ],
    }, 200, request);
  }
  if (env.SEED_DEMO !== '0') await ensureSeeded(db);

  if (method === 'GET' && path === '/api/auth/me') {
    const user = await getCurrentUser(request, db);
    if (!user) return jsonResponse({ authenticated: false, user: null, children: [] }, 200, request);
    return jsonResponse({ authenticated: true, user, children: await listChildren(db, user.id) }, 200, request);
  }

  if (method === 'POST' && path === '/api/auth/register') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const email = cleanStr(body.email, 120).toLowerCase();
    const fullName = cleanStr(body.full_name, 80);
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role === 'teacher' ? 'teacher' : 'parent';
    const childAge = parseIntStrict(body.child_age, 4);
    const childAvatar = VALID_AVATARS.has(body.child_avatar) ? body.child_avatar : 'bear';
    const childName = cleanStr(body.child_name, 40) || 'Bé Yêu';

    if (!email || !email.includes('@') || !email.split('@').pop().includes('.')) return jsonResponse({ error: 'Email không hợp lệ.' }, 400, request);
    if (fullName.length < 2) return jsonResponse({ error: 'Họ tên cần từ 2 đến 80 ký tự.' }, 400, request);
    if (password.length < 6 || password.length > 100) return jsonResponse({ error: 'Mật khẩu cần từ 6 đến 100 ký tự.' }, 400, request);
    if (childAge !== 4 && childAge !== 5) return jsonResponse({ error: 'Độ tuổi của bé phải là 4 hoặc 5 tuổi.' }, 400, request);

    const now = utcNowIso();
    const pwHash = await hashPassword(password);
    let userId;
    try {
      const r = await db.prepare('INSERT INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').bind(email, fullName, role, pwHash, now).run();
      userId = r.meta.last_row_id;
    } catch (err) {
      if (/UNIQUE/i.test(String(err))) return jsonResponse({ error: 'Email này đã được đăng ký.' }, 400, request);
      throw err;
    }
    try {
      const cr = await db.prepare(`INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)`).bind(userId, childName, childAge, childAge === 4 ? 'Lớp Chồi (4-5 tuổi)' : 'Lớp Lá (4-5 tuổi)', childAvatar, vnDateStr(0), now).run();
      await db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(cr.meta.last_row_id, ALL_STICKER_IDS[0], now).run();
    } catch (err) {
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run().catch(() => {});
      throw err;
    }
    const token = await createSession(db, userId);
    return jsonResponse({ user: { id: userId, email, full_name: fullName, role, created_at: now }, children: await listChildren(db, userId) }, 201, request, { set: token });
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const email = cleanStr(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const row = email ? await db.prepare('SELECT id, email, full_name, role, password_hash, created_at FROM users WHERE email = ?').bind(email).first() : null;
    if (!row || !(await verifyPassword(password, row.password_hash))) return jsonResponse({ error: 'Email hoặc mật khẩu chưa đúng.' }, 401, request);
    const token = await createSession(db, row.id);
    return jsonResponse({ user: { id: row.id, email: row.email, full_name: row.full_name, role: row.role, created_at: row.created_at }, children: await listChildren(db, row.id) }, 200, request, { set: token });
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    if (!checkSameOrigin(request)) return jsonResponse({ error: 'Origin không hợp lệ.' }, 403, request);
    const raw = getCookie(request, SESSION_COOKIE);
    if (raw) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(raw)).run();
    return jsonResponse({ ok: true }, 200, request, { clear: true });
  }

  const user = await getCurrentUser(request, db);
  if (!user) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);

  if (method === 'GET' && path === '/api/children') return jsonResponse({ children: await listChildren(db, user.id) }, 200, request);

  if (method === 'POST' && path === '/api/children') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const name = cleanStr(body.name, 40);
    const age = parseIntStrict(body.age, 4);
    const avatar = VALID_AVATARS.has(body.avatar) ? body.avatar : 'bear';
    const className = cleanStr(body.class_name, 50) || (age === 4 ? 'Lớp Chồi (4-5 tuổi)' : 'Lớp Lá (4-5 tuổi)');
    if (!name) return jsonResponse({ error: 'Tên bé không hợp lệ.' }, 400, request);
    if (age !== 4 && age !== 5) return jsonResponse({ error: 'Độ tuổi bé phải là 4 hoặc 5.' }, 400, request);
    const now = utcNowIso();
    const cr = await db.prepare(`INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at) SELECT ?, ?, ?, ?, ?, 0, 1, ?, ? WHERE (SELECT COUNT(*) FROM children WHERE user_id = ?) < 30`).bind(user.id, name, age, className, avatar, vnDateStr(0), now, user.id).run();
    if (!cr.meta?.changes) return jsonResponse({ error: 'Đã đạt giới hạn 30 hồ sơ bé.' }, 400, request);
    const cid = cr.meta.last_row_id;
    await db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(cid, ALL_STICKER_IDS[0], now).run();
    const child = await db.prepare('SELECT * FROM children WHERE id = ?').bind(cid).first();
    return jsonResponse({ child, children: await listChildren(db, user.id) }, 201, request);
  }

  let m;
  if (method === 'GET' && (m = path.match(/^\/api\/children\/(\d+)\/dashboard$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const [prog, hist, certs, stks] = await db.batch([
      db.prepare('SELECT * FROM game_progress WHERE child_id = ?').bind(cid),
      db.prepare('SELECT * FROM play_history WHERE child_id = ? ORDER BY played_at DESC, id DESC LIMIT 30').bind(cid),
      db.prepare('SELECT * FROM certificates WHERE child_id = ? ORDER BY awarded_at DESC, id DESC').bind(cid),
      db.prepare('SELECT sticker_id FROM unlocked_stickers WHERE child_id = ? ORDER BY unlocked_at ASC').bind(cid),
    ]);
    return jsonResponse({ child, progress: prog.results || [], history: hist.results || [], certificates: certs.results || [], stickers: (stks.results || []).map((r) => r.sticker_id) }, 200, request);
  }

  if (method === 'PUT' && (m = path.match(/^\/api\/children\/(\d+)$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const existing = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!existing) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const sets = [], vals = [];
    if ('name' in body && body.name !== undefined) { const n = cleanStr(body.name, 40); if (!n) return jsonResponse({ error: 'Tên bé không hợp lệ.' }, 400, request); sets.push('name = ?'); vals.push(n); }
    if ('age' in body && body.age !== undefined && body.age !== null) { const a = parseIntStrict(body.age); if (a !== 4 && a !== 5) return jsonResponse({ error: 'Độ tuổi bé phải là 4 hoặc 5.' }, 400, request); sets.push('age = ?'); vals.push(a); }
    if ('class_name' in body && body.class_name !== undefined) { const cl = cleanStr(body.class_name, 50); if (cl) { sets.push('class_name = ?'); vals.push(cl); } }
    if ('avatar' in body && body.avatar !== undefined) { if (!VALID_AVATARS.has(body.avatar)) return jsonResponse({ error: 'Avatar không hợp lệ.' }, 400, request); sets.push('avatar = ?'); vals.push(body.avatar); }
    if (sets.length) { vals.push(cid, user.id); await db.prepare(`UPDATE children SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).bind(...vals).run(); }
    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    return jsonResponse({ child, children: await listChildren(db, user.id) }, 200, request);
  }

  if (method === 'DELETE' && (m = path.match(/^\/api\/children\/(\d+)$/))) {
    if (!checkSameOrigin(request)) return jsonResponse({ error: 'Origin không hợp lệ.' }, 403, request);
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const r = await db.prepare(`DELETE FROM children WHERE id = ? AND user_id = ? AND (SELECT COUNT(*) FROM children WHERE user_id = ?) > 1`).bind(cid, user.id, user.id).run();
    if (!r.meta?.changes) return jsonResponse({ error: 'Không thể xóa hồ sơ bé này.' }, 400, request);
    return jsonResponse({ ok: true, children: await listChildren(db, user.id) }, 200, request);
  }

  if (method === 'POST' && (m = path.match(/^\/api\/children\/(\d+)\/sessions$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const topicId = typeof body.topic_id === 'string' ? body.topic_id : '';
    const gameId = typeof body.game_id === 'string' ? body.game_id : '';
    const allowedGames = VALID_GAMES_BY_TOPIC.get(topicId);
    if (!allowedGames || !allowedGames.has(gameId)) return jsonResponse({ error: 'Chủ đề hoặc mã trò chơi không hợp lệ.' }, 400, request);
    const scoreRaw = parseIntStrict(body.score);
    const totalRaw = parseIntStrict(body.total, 5);
    const firstRaw = parseIntStrict(body.first_try_correct, scoreRaw);
    const durRaw = parseIntStrict(body.duration_sec, 0);
    if (scoreRaw === null || totalRaw === null || firstRaw === null || durRaw === null) return jsonResponse({ error: 'Tham số điểm số không hợp lệ.' }, 400, request);

    const total = Math.max(1, Math.min(20, totalRaw));
    const score = Math.max(0, Math.min(total, scoreRaw));
    const firstTry = Math.max(0, Math.min(score, firstRaw));
    const durationSec = Math.max(0, Math.min(3600, durRaw));
    const playId = typeof body.play_id === 'string' ? cleanStr(body.play_id, 64) || null : null;

    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);

    const firstRatio = firstTry / total;
    const flowers = score === total && firstRatio >= 0.8 ? 3 : score >= total * 0.8 && firstRatio >= 0.6 ? 2 : 1;
    const starsEarned = firstTry * 3 + (score - firstTry) + (flowers === 3 ? 5 : flowers === 2 ? 2 : 1);
    const now = utcNowIso();
    const today = vnDateStr(0);
    const yesterday = vnDateStr(-1);
    const titleClean = cleanStr(body.game_title, 80) || 'Trò chơi toán vui';
    const issuerClean = cleanStr(body.issuer_name, 80) || TEACHER_SIGNATURE;
    const chosenTheme = VALID_CERT_THEMES.has(body.cert_theme) ? body.cert_theme : THEME_MAP[topicId] || 'rose';
    const certTitle = flowers === 3 ? 'Phiếu Bé Ngoan Xuất Sắc' : flowers === 2 ? 'Phiếu Bé Ngoan Chăm Chỉ' : 'Phiếu Bé Ngoan Cố Gắng';
    const finalPraise = cleanStr(body.praise_note, 240) || `${child.name} hoàn thành rất ngoan trò chơi ${titleClean}! Cô Trang khen con yêu nhé!`;

    const batchStmts = [
      db.prepare(`UPDATE children SET stars = stars + ?, streak_days = CASE WHEN last_played_date IS NULL THEN 1 WHEN last_played_date >= ? THEN MAX(1, streak_days) WHEN last_played_date = ? THEN streak_days + 1 ELSE 1 END, last_played_date = CASE WHEN last_played_date IS NULL OR last_played_date < ? THEN ? ELSE last_played_date END WHERE id = ? AND user_id = ?`).bind(starsEarned, today, yesterday, today, today, cid, user.id),
      db.prepare(`INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?) ON CONFLICT(child_id, game_id) DO UPDATE SET topic_id = excluded.topic_id, best_score = MAX(game_progress.best_score, excluded.best_score), best_flowers = MAX(game_progress.best_flowers, excluded.best_flowers), plays_count = game_progress.plays_count + 1, total_correct = game_progress.total_correct + excluded.total_correct, total_questions = game_progress.total_questions + excluded.total_questions, last_played_at = excluded.last_played_at`).bind(cid, topicId, gameId, firstTry, flowers, firstTry, total, now),
      db.prepare(`INSERT INTO play_history (child_id, play_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(cid, playId, topicId, gameId, titleClean, firstTry, total, flowers, starsEarned, durationSec, now),
    ];
    if (score >= total * 0.6) {
      batchStmts.push(db.prepare(`INSERT INTO certificates (child_id, play_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(cid, playId, topicId, gameId, certTitle, `Hoàn thành ${titleClean} (${firstTry}/${total} câu đúng ngay lần đầu)`, finalPraise, issuerClean, chosenTheme, flowers, now));
    }
    let batchResults;
    try {
      batchResults = await db.batch(batchStmts);
    } catch (err) {
      if (playId && /UNIQUE/i.test(String(err))) {
        const dup = await db.prepare('SELECT * FROM play_history WHERE child_id = ? AND play_id = ?').bind(cid, playId).first();
        if (dup) {
          const dupCert = await db.prepare('SELECT * FROM certificates WHERE child_id = ? AND play_id = ? ORDER BY id DESC LIMIT 1').bind(cid, playId).first();
          const latest = await db.prepare('SELECT stars, streak_days FROM children WHERE id = ?').bind(cid).first();
          return jsonResponse({ stars_earned: dup.stars_earned, total_stars: latest?.stars ?? child.stars, flowers: dup.flowers, streak_days: latest?.streak_days ?? child.streak_days, certificate: dupCert || null, newly_unlocked_stickers: [], deduplicated: true }, 201, request);
        }
      }
      throw err;
    }

    const updatedChild = await db.prepare('SELECT stars, streak_days FROM children WHERE id = ?').bind(cid).first();
    const newStars = updatedChild ? updatedChild.stars : child.stars + starsEarned;
    const certId = score >= total * 0.6 ? batchResults[3]?.meta?.last_row_id : null;
    const certificate = certId ? await db.prepare('SELECT * FROM certificates WHERE id = ?').bind(certId).first() : null;
    const ownedSet = new Set(((await db.prepare('SELECT sticker_id FROM unlocked_stickers WHERE child_id = ?').bind(cid).all()).results || []).map((r) => r.sticker_id));
    const targetStickers = Math.min(ALL_STICKER_IDS.length, 1 + Math.floor(newStars / 12));
    const candidateIds = [];
    for (const stkId of ALL_STICKER_IDS) {
      if (ownedSet.size >= targetStickers && (flowers < 3 || candidateIds.length >= 1)) break;
      if (!ownedSet.has(stkId)) { ownedSet.add(stkId); candidateIds.push(stkId); if (ownedSet.size >= targetStickers && candidateIds.length >= 1) break; }
    }
    const newlyUnlocked = [];
    if (candidateIds.length) {
      const stkRes = await db.batch(candidateIds.map((s) => db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(cid, s, now)));
      stkRes.forEach((r, idx) => { if ((r.meta?.changes || 0) > 0) newlyUnlocked.push(candidateIds[idx]); });
    }
    return jsonResponse({ stars_earned: starsEarned, total_stars: newStars, flowers, streak_days: updatedChild?.streak_days ?? 1, certificate, newly_unlocked_stickers: newlyUnlocked }, 201, request);
  }

  if (method === 'POST' && (m = path.match(/^\/api\/children\/(\d+)\/certificates$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const [ins] = await db.batch([
      db.prepare(`INSERT INTO certificates (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at) VALUES (?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?)`).bind(cid, cleanStr(body.title, 80) || 'Phiếu Bé Ngoan Đặc Biệt', cleanStr(body.reason, 160) || 'Bé chăm ngoan học giỏi', cleanStr(body.praise_note, 240) || `Khen tặng ${child.name}!`, cleanStr(body.issuer_name, 80) || user.full_name, VALID_CERT_THEMES.has(body.theme) ? body.theme : 'rose', Math.max(1, Math.min(3, parseIntStrict(body.flowers, 3) ?? 3)), utcNowIso()),
      db.prepare('UPDATE children SET stars = stars + 10 WHERE id = ?').bind(cid),
    ]);
    return jsonResponse({ certificate: await db.prepare('SELECT * FROM certificates WHERE id = ?').bind(ins.meta.last_row_id).first() }, 201, request);
  }

  if (method === 'PUT' && (m = path.match(/^\/api\/certificates\/(\d+)$/))) {
    const certId = validId(m[1]);
    if (!certId) return jsonResponse({ error: 'Mã phiếu không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const hasNote = Object.prototype.hasOwnProperty.call(body, 'praise_note');
    const note = hasNote ? cleanStr(body.praise_note, 240) : null;
    if (hasNote && !note) return jsonResponse({ error: 'Lời khen không được để trống.' }, 400, request);
    const issuer = Object.prototype.hasOwnProperty.call(body, 'issuer_name') ? cleanStr(body.issuer_name, 80) : '';
    const hasTheme = Object.prototype.hasOwnProperty.call(body, 'theme') && body.theme !== null && body.theme !== undefined;
    const theme = hasTheme ? cleanStr(body.theme, 32) : null;
    if (hasTheme && !VALID_CERT_THEMES.has(theme)) return jsonResponse({ error: 'Mẫu Phiếu Bé Ngoan không hợp lệ.' }, 400, request);

    const existing = await db.prepare(`SELECT cert.* FROM certificates cert JOIN children c ON c.id = cert.child_id WHERE cert.id = ? AND c.user_id = ?`).bind(certId, user.id).first();
    if (!existing) return jsonResponse({ error: 'Không tìm thấy Phiếu Bé Ngoan.' }, 404, request);
    const finalNote = note !== null ? note : existing.praise_note;
    const finalIssuer = issuer || existing.issuer_name;
    const finalTheme = theme !== null ? theme : existing.theme;
    await db.prepare('UPDATE certificates SET praise_note = ?, issuer_name = ?, theme = ? WHERE id = ?').bind(finalNote, finalIssuer, finalTheme, certId).run();
    return jsonResponse({ certificate: await db.prepare('SELECT * FROM certificates WHERE id = ?').bind(certId).first() }, 200, request);
  }

  return jsonResponse({ error: 'API endpoint không tồn tại.' }, 404, request);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) {
        console.log(JSON.stringify({ message: 'api_request', method: request.method, path: url.pathname }));
        if (env.DB) return await handleApiD1(request, env, ctx);
        if (env.KV) return await handleApiKv(request, env, ctx);
        return jsonResponse({ error: 'Chưa cấu hình DB hoặc KV cho Worker.' }, 500, request);
      }
      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }
      return new Response('Not Found', { status: 404 });
    } catch (err) {
      console.error(JSON.stringify({ message: 'worker_unhandled_error', method: request.method, path: url.pathname, error: err instanceof Error ? err.message : String(err) }));
      return jsonResponse({ error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.' }, 500, request);
    }
  },
};
