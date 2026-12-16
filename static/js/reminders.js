/**
 * Vuihoccungcon v11.3 — Smart Evening Study Reminder (19h, 20h, 21h) with Cute Pleading!
 *
 * - Default slots: 19:00 (7h tối - nhẹ nhàng), 20:00 (8h tối - năn nỉ dễ thương), 21:00 (9h tối - tha thiết).
 * - Automatically stays silent if the child already played today (backend play_history + local stamp).
 * - Delivers via OS Notification (when permitted), animated in-app pleading modal with Cô Trang AI voice,
 *   and 1-click RFC-5545 `.ics` recurring calendar alarm download for iPhone/Android/Mac/Windows!
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { escapeHtml } from './curriculum.js';
import { renderAnimatedMascot, renderTeacherSvg } from './svg-art.js';

const LS_PREFS = 'vtbn_reminder_prefs';
const LS_SNOOZE_UNTIL = 'vtbn_rem_snooze_until';
const DEFAULT_SLOTS = [
  { t: '19:00', on: true },
  { t: '20:00', on: true },
  { t: '21:00', on: true },
];

export function getLocalDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLocalHHMM(d = new Date()) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function cleanChildFirstName(childName) {
  const raw = String(childName || 'ngoan').trim();
  return raw.replace(/^b[eé]\s+/i, '').trim() || 'ngoan';
}

export function buildPleadingCopy(levelIdx, childName, streakDays = 0) {
  const ten = cleanChildFirstName(childName);
  const streakHint = streakDays >= 2 ? ` Bé đang giữ chuỗi ${streakDays} ngày ngoan liên tiếp đó!` : '';
  if (levelIdx <= 0) {
    return {
      level: 1,
      badge: '🌟 Nhắc nhẹ 7h tối',
      mascot: 'cloud-bunny',
      wiggle: false,
      title: 'Đến giờ học vui rồi nè! 🌟',
      body: `Bé ${ten} ơi, Cô Trang đây! Mình cùng chơi một chút cho vui nhé. Chỉ mười phút thôi, rồi bé lại đi chơi tiếp nha!${streakHint}`,
      speak: `Bé ${ten} ơi, Cô Trang đây! Mình cùng chơi một chút cho vui nhé. Chỉ mười phút thôi, rồi bé lại đi chơi tiếp nha!`,
    };
  }
  if (levelIdx === 1) {
    return {
      level: 2,
      badge: '🥺 Cô Trang năn nỉ 8h tối',
      mascot: 'capybara',
      wiggle: true,
      title: 'Cô Trang nhớ bé quá à 🥺',
      body: `Bé ${ten} ơi, hôm nay mình chưa chơi cùng nhau đó. Cô Trang và các bạn thú cưng nhớ bé lắm luôn! Bé vào chơi với Cô một xíu thôi nha, được không nào? Cô cảm ơn bé nhiều nhiều! 💕${streakHint}`,
      speak: `Bé ${ten} ơi, hôm nay mình chưa chơi cùng nhau đó. Cô Trang nhớ bé lắm luôn! Bé vào chơi với Cô một xíu thôi nha, được không nào? Cô cảm ơn bé nhiều nhiều!`,
    };
  }
  return {
    level: 3,
    badge: '🌙 Năn nỉ trước giờ ngủ 9h tối',
    mascot: 'dino',
    wiggle: true,
    title: 'Một chút xíu thôi nha bé 🌙',
    body: `Bé ${ten} ơi, sắp tới giờ đi ngủ rồi. Cô Trang đợi bé cả buổi tối nay đó 🥺 Mình chơi một trò thật ngắn thôi, năm phút thôi nha để nhận Phiếu Bé Ngoan rồi đi ngủ thật ngon. Cô thương bé nhiều lắm! 🏅${streakHint}`,
    speak: `Bé ${ten} ơi, sắp tới giờ đi ngủ rồi. Cô Trang đợi bé cả buổi tối nay đó. Mình học một trò thật ngắn thôi, năm phút thôi nha, rồi mình cùng đi ngủ ngoan. Cô thương bé nhiều lắm!`,
  };
}

function icsEscape(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '';
  for (const ch of line) {
    const next = cur + ch;
    if (new TextEncoder().encode(next).length > (out.length === 0 ? 75 : 74)) {
      out.push(cur);
      cur = ch;
    } else {
      cur = next;
    }
  }
  if (cur) out.push(cur);
  return out.join('\r\n ');
}

export function buildStudyReminderIcs(prefs, childName = 'Bé') {
  const slots = (prefs?.slots || DEFAULT_SLOTS).filter((s) => s && s.on !== false);
  const activeSlots = slots.length ? slots : DEFAULT_SLOTS;
  const today = new Date();
  const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const appUrl = 'https://vuihoccungcon.ap.vn/';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vuihoccungcon//Lich Nhac Hoc Co Trang//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape('Lịch Học Vuihoccungcon (Cô Trang)')}`,
  ];

  activeSlots.forEach((slot, idx) => {
    const [hh, mm] = String(slot.t || '19:00').split(':');
    const copy = buildPleadingCopy(idx, childName);
    const uid = `vuihoccungcon-study-${idx + 1}-${hh}${mm}@vuihoccungcon.ap.vn`;
    const desc = `${copy.body}\n\nMở ngay Vuihoccungcon cho bé: ${appUrl}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${ymd}T${hh}${mm}00`,
      'DURATION:PT15M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${icsEscape(`${copy.title} (${slot.t})`)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      `URL:${appUrl}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(copy.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadReminderIcs(prefs, childName = 'Bé') {
  const ics = buildStudyReminderIcs(prefs, childName);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lich-nhac-hoc-vuihoccungcon.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

class StudyReminderManager {
  constructor() {
    this.prefs = this._loadLocalPrefs();
    this.studiedToday = false;
    this.todayPlays = 0;
    this._childId = null;
    this._timer = null;
    this._contextProvider = null;
    this._visBound = false;
    this._modalOpen = false;
    this._listeners = new Set();
  }

  _loadLocalPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_PREFS) || 'null');
      if (raw && Array.isArray(raw.slots) && raw.slots.length) {
        return {
          enabled: raw.enabled !== false,
          slots: raw.slots,
          snooze_min: [5, 10, 15, 30].includes(Number(raw.snooze_min)) ? Number(raw.snooze_min) : 15,
        };
      }
    } catch {}
    return {
      enabled: true,
      slots: DEFAULT_SLOTS.map((s) => ({ ...s })),
      snooze_min: 15,
    };
  }

  _saveLocalPrefs(prefs) {
    this.prefs = {
      enabled: prefs.enabled !== false,
      slots: (prefs.slots || DEFAULT_SLOTS).map((s) => ({ t: s.t, on: s.on !== false })),
      snooze_min: [5, 10, 15, 30].includes(Number(prefs.snooze_min)) ? Number(prefs.snooze_min) : 15,
    };
    try { localStorage.setItem(LS_PREFS, JSON.stringify(this.prefs)); } catch {}
    this._emit();
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    const snap = this.getSnapshot();
    this._listeners.forEach((fn) => {
      try { fn(snap); } catch {}
    });
  }

  _studiedKey(childId, dateStr = getLocalDateStr()) {
    return `vtbn_rem_studied_${childId || 'any'}_${dateStr}`;
  }

  _skipKey(dateStr = getLocalDateStr()) {
    return `vtbn_rem_skip_${dateStr}`;
  }

  _firedKey(slotTime, dateStr = getLocalDateStr()) {
    return `vtbn_rem_fired_${dateStr}_${slotTime}`;
  }

  isStudiedToday(childId = this._childId) {
    const dateStr = getLocalDateStr();
    if (this.studiedToday && (!childId || childId === this._childId)) return true;
    try {
      if (localStorage.getItem(this._studiedKey(childId, dateStr)) === '1') return true;
      if (localStorage.getItem(this._studiedKey('any', dateStr)) === '1') return true;
    } catch {}
    return false;
  }

  markStudiedToday(childId = this._childId) {
    const dateStr = getLocalDateStr();
    this.studiedToday = true;
    this.todayPlays = Math.max(1, this.todayPlays + 1);
    try {
      localStorage.setItem(this._studiedKey(childId, dateStr), '1');
      localStorage.setItem(this._studiedKey('any', dateStr), '1');
      localStorage.removeItem(LS_SNOOZE_UNTIL);
    } catch {}
    this._emit();
  }

  isSkippedToday() {
    try {
      return localStorage.getItem(this._skipKey()) === '1';
    } catch {
      return false;
    }
  }

  skipToday() {
    try {
      localStorage.setItem(this._skipKey(), '1');
      localStorage.removeItem(LS_SNOOZE_UNTIL);
    } catch {}
    this._emit();
  }

  snooze(minutes = this.prefs.snooze_min || 15) {
    const until = Date.now() + Math.max(1, Number(minutes)) * 60 * 1000;
    try {
      localStorage.setItem(LS_SNOOZE_UNTIL, String(until));
    } catch {}
    this._emit();
  }

  getNextSlotLabel() {
    if (!this.prefs.enabled) return 'Đang tắt';
    const enabledSlots = (this.prefs.slots || []).filter((s) => s.on !== false).map((s) => s.t).sort();
    if (!enabledSlots.length) return 'Chưa bật khung giờ';
    const nowHHMM = getLocalHHMM();
    const upcoming = enabledSlots.find((t) => t > nowHHMM);
    return upcoming || `${enabledSlots[0]} (ngày mai)`;
  }

  getSnapshot() {
    return {
      prefs: this.prefs,
      studiedToday: this.isStudiedToday(),
      todayPlays: this.todayPlays,
      skippedToday: this.isSkippedToday(),
      nextSlot: this.getNextSlotLabel(),
    };
  }

  async syncFromServer(childId = null) {
    this._childId = childId || this._childId;
    try {
      const dateStr = getLocalDateStr();
      const tzOffset = new Date().getTimezoneOffset();
      const res = await api.getReminders({ date: dateStr, tzOffset, childId: this._childId });
      if (res?.prefs) this._saveLocalPrefs(res.prefs);
      if (typeof res?.studied_today === 'boolean') {
        this.studiedToday = res.studied_today;
        this.todayPlays = Number(res.today_plays || 0);
        if (this.studiedToday) {
          try {
            localStorage.setItem(this._studiedKey(this._childId, dateStr), '1');
          } catch {}
        }
      }
      this._emit();
    } catch {}
    return this.getSnapshot();
  }

  async savePrefs(nextPrefs) {
    this._saveLocalPrefs(nextPrefs);
    try {
      const res = await api.saveReminders(this.prefs);
      if (res?.prefs) this._saveLocalPrefs(res.prefs);
      return { ok: true, prefs: this.prefs };
    } catch (err) {
      return { ok: false, error: err?.message || 'Đã lưu trên máy này.' };
    }
  }

  startScheduler(contextProvider) {
    this._contextProvider = contextProvider;
    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => this.evaluateNow(), 30000);
    if (!this._visBound && typeof document !== 'undefined') {
      this._visBound = true;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.evaluateNow();
      });
    }
    setTimeout(() => this.evaluateNow(), 2500);
  }

  stopScheduler() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  evaluateNow(nowDate = new Date()) {
    if (!this.prefs.enabled || this._modalOpen) return false;
    const ctx = typeof this._contextProvider === 'function' ? this._contextProvider() : null;
    if (!ctx || !ctx.user) return false;
    // Never interrupt while playing a game, in admin panel, or when another modal is open
    if (ctx.view === 'play' || ctx.view === 'admin') return false;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && modalRoot.firstElementChild) return false;

    const child = ctx.child || null;
    if (this.isStudiedToday(child?.id) || this.isSkippedToday()) return false;

    const hh = nowDate.getHours();
    const mm = nowDate.getMinutes();
    if (hh > 22 || (hh === 22 && mm > 15)) return false;

    // Respect snooze timer first
    const snoozeUntil = Number(localStorage.getItem(LS_SNOOZE_UNTIL) || '0');
    if (snoozeUntil > 0) {
      if (nowDate.getTime() < snoozeUntil) return false;
      // Snooze expired -> fire pleading reminder now!
      try { localStorage.removeItem(LS_SNOOZE_UNTIL); } catch {}
      const enabledSlots = (this.prefs.slots || []).filter((s) => s.on !== false).sort((a, b) => a.t.localeCompare(b.t));
      const nowHHMM = getLocalHHMM(nowDate);
      let dueIdx = 0;
      enabledSlots.forEach((s, i) => {
        if (s.t <= nowHHMM) dueIdx = i;
      });
      const slot = enabledSlots[dueIdx] || { t: nowHHMM };
      this._triggerReminder(dueIdx, slot.t, ctx);
      return true;
    }

    const enabledSlots = (this.prefs.slots || []).filter((s) => s.on !== false).sort((a, b) => a.t.localeCompare(b.t));
    if (!enabledSlots.length) return false;
    const nowHHMM = getLocalHHMM(nowDate);
    const todayStr = getLocalDateStr(nowDate);

    // Find the latest enabled slot <= nowHHMM
    let dueIdx = -1;
    for (let i = 0; i < enabledSlots.length; i++) {
      if (enabledSlots[i].t <= nowHHMM) dueIdx = i;
    }
    if (dueIdx < 0) return false;

    const dueSlot = enabledSlots[dueIdx];
    const fKey = this._firedKey(dueSlot.t, todayStr);
    try {
      if (localStorage.getItem(fKey) === '1') return false;
      // Mark this and any earlier missed slots as fired today so we never stack 3 popups in a row
      for (let i = 0; i <= dueIdx; i++) {
        localStorage.setItem(this._firedKey(enabledSlots[i].t, todayStr), '1');
      }
    } catch {}

    this._triggerReminder(dueIdx, dueSlot.t, ctx);
    return true;
  }

  async _tryOsNotification(copy, slotTime) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const opts = {
      body: copy.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `vtbn-study-${getLocalDateStr()}-${slotTime}`,
      renotify: false,
      data: { url: '/' },
    };
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(copy.title, opts);
          return;
        }
      }
      new Notification(copy.title, opts);
    } catch {}
  }

  _triggerReminder(levelIdx, slotTime, ctx) {
    const childName = ctx?.child?.name || 'Bé';
    const streakDays = Number(ctx?.child?.streak_days || 0);
    const copy = buildPleadingCopy(levelIdx, childName, streakDays);
    this._tryOsNotification(copy, slotTime);
    this.showPleadingModal({
      levelIdx,
      slotTime,
      childName,
      streakDays,
      onStartStudy: ctx?.onStartStudy,
      showToast: ctx?.showToast || (() => {}),
    });
  }

  showPleadingModal({ levelIdx = 1, slotTime = '20:00', childName = 'Bé', streakDays = 0, onStartStudy = null, showToast = () => {}, preview = false } = {}) {
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) return;
    const copy = buildPleadingCopy(levelIdx, childName, streakDays);
    const snoozeMin = this.prefs.snooze_min || 15;
    this._modalOpen = true;

    const close = () => {
      this._modalOpen = false;
      sound.stopSpeech();
      modalRoot.innerHTML = '';
    };

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="rem-plead-bg">
        <div class="modal-box rem-plead-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(copy.title)}">
          <button type="button" class="modal-close" id="rem-plead-close" aria-label="Đóng">×</button>

          <div class="rem-plead-badge">${escapeHtml(copy.badge)} • ⏰ ${escapeHtml(slotTime)}</div>

          <div class="rem-plead-stage">
            <div class="rem-plead-mascot ${copy.wiggle ? 'is-pleading' : ''}">
              ${renderAnimatedMascot(copy.mascot, 96)}
              ${copy.wiggle ? '<span class="rem-plead-hands" aria-hidden="true">🥺🙏</span>' : '<span class="rem-plead-hands" aria-hidden="true">✨</span>'}
            </div>
            <div class="rem-teacher-mini">${renderTeacherSvg(52)}</div>
          </div>

          <h2 class="rem-plead-title">${escapeHtml(copy.title)}</h2>
          <p class="rem-plead-body">${escapeHtml(copy.body)}</p>

          <button type="button" class="btn btn-ghost btn-sm" id="rem-plead-speak-btn" style="margin:0 auto 12px;display:inline-flex;">
            🔊 Nghe Cô Trang nói lại
          </button>

          <div class="rem-plead-actions">
            <button type="button" class="btn btn-success btn-lg" id="rem-go-study-btn" style="width:100%;">
              🎮 Vào học ngay!
            </button>
            <div class="rem-plead-sub-actions">
              <button type="button" class="btn btn-sun btn-sm" id="rem-snooze-btn">⏰ Nhắc lại ${snoozeMin} phút</button>
              <button type="button" class="btn btn-ghost btn-sm" id="rem-skip-btn">🌙 Hôm nay bé nghỉ</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const speakNow = () => {
      sound.unlockFromGesture();
      sound.speakScript(copy.speak, { force: true, gentle: true });
    };
    // Try speaking gently (if gesture already unlocked, plays immediately; user can also tap 🔊)
    if (preview) {
      speakNow();
    } else {
      try { sound.speakScript(copy.speak, { force: false, gentle: true }); } catch {}
    }

    modalRoot.querySelector('#rem-plead-close')?.addEventListener('click', close);
    modalRoot.querySelector('#rem-plead-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'rem-plead-bg') close();
    });
    modalRoot.querySelector('#rem-plead-speak-btn')?.addEventListener('click', () => {
      sound.playTap();
      speakNow();
    });
    modalRoot.querySelector('#rem-go-study-btn')?.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playCorrect();
      close();
      if (typeof onStartStudy === 'function') onStartStudy();
    });
    modalRoot.querySelector('#rem-snooze-btn')?.addEventListener('click', () => {
      sound.playTap();
      if (!preview) this.snooze(snoozeMin);
      close();
      showToast(`💕 Cô Trang sẽ gọi bé lại sau ${snoozeMin} phút nha!`, 'info');
    });
    modalRoot.querySelector('#rem-skip-btn')?.addEventListener('click', () => {
      sound.playTap();
      if (!preview) this.skipToday();
      close();
      showToast('🌙 Ngủ ngon nha bé yêu, ngày mai mình chơi tiếp nhé!', 'info');
    });
  }
}

export const studyReminder = new StudyReminderManager();

export async function openReminderSettingsModal({ child = null, showToast = () => {}, onStartStudy = null } = {}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const childName = child?.name || 'Bé';

  let draft = {
    enabled: studyReminder.prefs.enabled !== false,
    slots: (studyReminder.prefs.slots || DEFAULT_SLOTS).map((s) => ({ t: s.t, on: s.on !== false })),
    snooze_min: studyReminder.prefs.snooze_min || 15,
  };
  let saving = false;

  const close = () => {
    modalRoot.innerHTML = '';
  };

  const levelLabels = ['🌟 Nhắc nhẹ nhàng', '🥺 Năn nỉ dễ thương', '🌙 Năn nỉ tha thiết', '💕 Nhắc thêm', '🔔 Nhắc cuối'];

  const paint = () => {
    const studied = studyReminder.isStudiedToday(child?.id);
    const notifState =
      typeof Notification === 'undefined'
        ? 'unsupported'
        : Notification.permission;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="rem-set-bg">
        <div class="modal-box" style="max-width:580px;" role="dialog" aria-modal="true" aria-label="Lịch nhắc học cho bé">
          <button type="button" class="modal-close" id="rem-set-close" aria-label="Đóng">×</button>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            <div style="width:48px;height:48px;border-radius:16px;background:linear-gradient(135deg,#F472B6,#EC4899);color:#FFF;display:grid;place-items:center;font-size:1.55rem;flex-shrink:0;">⏰</div>
            <div>
              <h2 style="font-size:1.28rem;margin:0;color:var(--ink-900);">Lịch Nhắc Học Buổi Tối Cùng Cô Trang</h2>
              <p style="font-size:0.83rem;color:var(--ink-500);margin:2px 0 0;font-weight:700;">
                Tự động nhắc &amp; năn nỉ bé lúc <strong>7h tối, 8h tối, 9h tối</strong> nếu hôm nay bé chưa vào chơi!
              </p>
            </div>
          </div>

          <div class="rem-status-banner ${studied ? 'is-done' : 'is-waiting'}">
            ${
              studied
                ? `✅ Tuyệt vời! Hôm nay <strong>${escapeHtml(childName)}</strong> đã vào học — tối nay Cô Trang sẽ không làm phiền nhé!`
                : `🥺 Hôm nay <strong>${escapeHtml(childName)}</strong> chưa vào học! Cô Trang sẽ nhắc lúc <strong>${escapeHtml(studyReminder.getNextSlotLabel())}</strong>.`
            }
          </div>

          <label class="rem-master-row">
            <input type="checkbox" id="rem-master-toggle" ${draft.enabled ? 'checked' : ''} />
            <span><strong>Bật lịch nhắc học thông minh hàng ngày</strong> (tự tắt khi bé đã vào game trong ngày)</span>
          </label>

          <div class="rem-slots-box">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <strong style="font-size:0.9rem;color:var(--ink-900);">🕒 Các khung giờ nhắc (mặc định 19:00, 20:00, 21:00):</strong>
              ${draft.slots.length < 5 ? '<button type="button" class="btn btn-ghost btn-sm" id="rem-add-slot" style="padding:4px 10px;font-size:0.78rem;">+ Thêm giờ</button>' : ''}
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${draft.slots
                .map(
                  (s, idx) => `
                  <div class="rem-slot-row">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                      <input type="checkbox" data-slot-on="${idx}" ${s.on ? 'checked' : ''} />
                      <input type="time" class="form-control rem-time-input" data-slot-time="${idx}" value="${escapeHtml(s.t)}" />
                    </label>
                    <span class="rem-slot-tone">${levelLabels[idx] || '🔔 Nhắc bé'}</span>
                    ${draft.slots.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-slot-del="${idx}" title="Xóa giờ này" style="padding:4px 8px;">🗑️</button>` : ''}
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:10px 0;">
            <label style="font-weight:800;font-size:0.86rem;color:var(--ink-700);display:flex;align-items:center;gap:8px;">
              <span>⏳ Nếu bé bấm "Nhắc lại":</span>
              <select id="rem-snooze-select" class="form-control" style="width:auto;padding:5px 10px;">
                ${[5, 10, 15, 30]
                  .map((m) => `<option value="${m}" ${draft.snooze_min === m ? 'selected' : ''}>${m} phút</option>`)
                  .join('')}
              </select>
            </label>
            <button type="button" class="btn btn-sun btn-sm" id="rem-preview-btn">🥺 Nghe thử Cô Trang năn nỉ</button>
          </div>

          <div class="rem-device-box">
            <div style="font-weight:900;font-size:0.86rem;color:var(--ink-900);margin-bottom:6px;">
              📱 Muốn điện thoại tự reo 19h–20h–21h kể cả khi đã tắt App?
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sky btn-sm" id="rem-ics-btn">📅 Tải lịch nhắc vào máy (.ics)</button>
              ${
                notifState !== 'unsupported'
                  ? `<button type="button" class="btn btn-ghost btn-sm" id="rem-notif-perm-btn" ${notifState === 'granted' ? 'disabled' : ''}>
                      ${notifState === 'granted' ? '✅ Đã bật thông báo trình duyệt' : '🔔 Bật thông báo trình duyệt'}
                     </button>`
                  : ''
              }
            </div>
            <div style="font-size:0.76rem;color:var(--ink-500);margin-top:5px;">
              Bấm <strong>Tải lịch nhắc (.ics)</strong> để thêm báo thức hàng ngày vào Lịch iPhone, Android, MacBook hoặc Windows kèm đường dẫn mở thẳng Vuihoccungcon!
            </div>
          </div>

          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
            <button type="button" class="btn btn-ghost btn-sm" id="rem-reset-default">↺ Mặc định 7h–8h–9h tối</button>
            <button type="button" class="btn btn-success" id="rem-save-btn" ${saving ? 'disabled' : ''}>
              ${saving ? '⏳ Đang lưu...' : '💾 Lưu lịch nhắc học'}
            </button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#rem-set-close')?.addEventListener('click', close);
    modalRoot.querySelector('#rem-set-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'rem-set-bg') close();
    });

    modalRoot.querySelector('#rem-master-toggle')?.addEventListener('change', (e) => {
      draft.enabled = e.target.checked;
    });
    modalRoot.querySelectorAll('[data-slot-on]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const i = Number(cb.dataset.slotOn);
        if (draft.slots[i]) draft.slots[i].on = cb.checked;
      });
    });
    modalRoot.querySelectorAll('[data-slot-time]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = Number(inp.dataset.slotTime);
        if (draft.slots[i] && /^\d{2}:\d{2}$/.test(inp.value)) draft.slots[i].t = inp.value;
      });
    });
    modalRoot.querySelectorAll('[data-slot-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.slotDel);
        if (draft.slots.length > 1) {
          draft.slots.splice(i, 1);
          paint();
        }
      });
    });
    modalRoot.querySelector('#rem-add-slot')?.addEventListener('click', () => {
      if (draft.slots.length < 5) {
        draft.slots.push({ t: '19:30', on: true });
        paint();
      }
    });
    modalRoot.querySelector('#rem-snooze-select')?.addEventListener('change', (e) => {
      draft.snooze_min = Number(e.target.value) || 15;
    });
    modalRoot.querySelector('#rem-reset-default')?.addEventListener('click', () => {
      sound.playTap();
      draft = { enabled: true, slots: DEFAULT_SLOTS.map((s) => ({ ...s })), snooze_min: 15 };
      paint();
    });
    modalRoot.querySelector('#rem-preview-btn')?.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      studyReminder.showPleadingModal({
        levelIdx: 1,
        slotTime: draft.slots[1]?.t || '20:00',
        childName,
        streakDays: Number(child?.streak_days || 0),
        onStartStudy,
        showToast,
        preview: true,
      });
    });
    modalRoot.querySelector('#rem-ics-btn')?.addEventListener('click', () => {
      sound.playTap();
      downloadReminderIcs(draft, childName);
      showToast('📅 Đã tải file lịch nhắc 19h–20h–21h (.ics)! Mở file để thêm vào Lịch máy nhé!', 'success');
    });
    modalRoot.querySelector('#rem-notif-perm-btn')?.addEventListener('click', async () => {
      sound.playTap();
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          showToast('🔔 Đã bật thông báo nhắc học trên trình duyệt!', 'success');
        } else {
          showToast('Bạn có thể tải file lịch (.ics) để máy tự nhắc nhé!', 'info');
        }
      } catch {}
      paint();
    });
    modalRoot.querySelector('#rem-save-btn')?.addEventListener('click', async () => {
      sound.playTap();
      saving = true;
      paint();
      const sorted = [...draft.slots].sort((a, b) => a.t.localeCompare(b.t));
      const res = await studyReminder.savePrefs({ ...draft, slots: sorted });
      saving = false;
      if (res.ok) {
        sound.playCorrect();
        showToast('✅ Đã lưu lịch nhắc học 7h–8h–9h tối cho bé!', 'success');
        close();
      } else {
        showToast(res.error || 'Đã lưu trên máy này.', 'info');
        close();
      }
    });
  };

  paint();
  await studyReminder.syncFromServer(child?.id);
  draft = {
    enabled: studyReminder.prefs.enabled !== false,
    slots: (studyReminder.prefs.slots || DEFAULT_SLOTS).map((s) => ({ t: s.t, on: s.on !== false })),
    snooze_min: studyReminder.prefs.snooze_min || 15,
  };
  if (modalRoot.querySelector('#rem-set-bg')) paint();
}
