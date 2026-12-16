/**
 * Giọng đọc tiếng Việt & tiếng Anh dùng chung (Web Speech API).
 * Tự lắng nghe sự kiện voiceschanged, hủy câu cũ khi đọc câu mới và không bao giờ ném lỗi
 * nếu thiết bị không có giọng tiếng Việt.
 */

let cachedVoices = [];

function refreshVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    cachedVoices = window.speechSynthesis.getVoices() || [];
  } catch {
    cachedVoices = [];
  }
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  try {
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
  } catch {
    /* older Safari */
  }
}

function pickVoice(langPrefix) {
  if (!cachedVoices.length) refreshVoices();
  const low = langPrefix.toLowerCase();
  return (
    cachedVoices.find((v) => v.lang && v.lang.toLowerCase().startsWith(low) && /linh|an|my|hoai|female|samantha|daniel|google/i.test(v.name || '')) ||
    cachedVoices.find((v) => v.lang && v.lang.toLowerCase().startsWith(low)) ||
    null
  );
}

export function stopSpeak() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export function speakVi(text, rate = 0.9) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'vi-VN';
    u.rate = Math.max(0.65, Math.min(1.2, rate));
    u.pitch = 1.05;
    const v = pickVoice('vi');
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch {
    /* graceful silent fallback */
  }
}

export function speakEn(text, rate = 0.85) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.lang = 'en-GB';
    u.rate = Math.max(0.65, Math.min(1.15, rate));
    const v = pickVoice('en-gb') || pickVoice('en-us') || pickVoice('en');
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch {
    /* graceful silent fallback */
  }
}
