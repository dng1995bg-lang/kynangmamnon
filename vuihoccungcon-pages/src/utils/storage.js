/**
 * Lưu trữ hồ sơ bé, số sao, tiến trình trò chơi và Phiếu Bé Ngoan vào localStorage
 * với namespace có phiên bản (vhcc:v1:) và fallback RAM an toàn khi trình duyệt chặn ghi.
 */

const STORAGE_KEY = 'vhcc:v1:state';
let memoryFallback = null;
let storageWriteFailed = false;

export const AVATARS = ['🐰', '🐻', '🦫', '🦄', '🦖', '🐱', '🦊', '🐼'];

const DEFAULT_STATE = {
  schemaVersion: 1,
  profile: {
    name: 'Bé Bông',
    age: 4,
    avatar: '🐰',
  },
  totalStars: 0,
  playsCount: 0,
  bestStarsByGame: {},
  certificates: [],
};

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function migrateState(raw) {
  if (!raw || typeof raw !== 'object') return cloneDefault();
  const base = cloneDefault();
  const prof = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
  return {
    schemaVersion: 1,
    profile: {
      name: String(prof.name || base.profile.name).trim().slice(0, 40) || base.profile.name,
      age: Math.max(2, Math.min(6, Number(prof.age) || 4)),
      avatar: AVATARS.includes(prof.avatar) ? prof.avatar : base.profile.avatar,
    },
    totalStars: Math.max(0, Math.floor(Number(raw.totalStars) || 0)),
    playsCount: Math.max(0, Math.floor(Number(raw.playsCount) || 0)),
    bestStarsByGame: raw.bestStarsByGame && typeof raw.bestStarsByGame === 'object' ? raw.bestStarsByGame : {},
    certificates: Array.isArray(raw.certificates) ? raw.certificates.slice(0, 40) : [],
  };
}

export function loadProgress() {
  if (storageWriteFailed && memoryFallback) {
    return migrateState(memoryFallback);
  }
  try {
    const str = window.localStorage.getItem(STORAGE_KEY);
    if (!str) return memoryFallback ? migrateState(memoryFallback) : cloneDefault();
    return migrateState(JSON.parse(str));
  } catch {
    return memoryFallback ? migrateState(memoryFallback) : cloneDefault();
  }
}

export function saveProgress(nextState) {
  const clean = migrateState(nextState);
  memoryFallback = clean;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    storageWriteFailed = false;
  } catch {
    storageWriteFailed = true;
  }
  return clean;
}

export function updateProfile(patch) {
  const cur = loadProgress();
  return saveProgress({
    ...cur,
    profile: { ...cur.profile, ...patch },
  });
}

export function recordGameResult(gameMeta, rawStars) {
  const stars = Math.max(0, Math.min(3, Math.round(Number(rawStars) || 0)));
  const cur = loadProgress();
  const prevBest = Number(cur.bestStarsByGame[gameMeta.id] || 0);
  const nextCerts = [...cur.certificates];
  let newCert = null;

  if (stars >= 2) {
    newCert = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      gameId: gameMeta.id,
      gameTitle: gameMeta.title,
      childName: cur.profile.name,
      stars,
      icon: gameMeta.icon || '🏅',
      awardedAt: new Date().toLocaleDateString('vi-VN'),
    };
    nextCerts.unshift(newCert);
  }

  const saved = saveProgress({
    ...cur,
    totalStars: cur.totalStars + stars,
    playsCount: cur.playsCount + 1,
    bestStarsByGame: {
      ...cur.bestStarsByGame,
      [gameMeta.id]: Math.max(prevBest, stars),
    },
    certificates: nextCerts.slice(0, 40),
  });
  return { state: saved, starsEarned: stars, newCert };
}
