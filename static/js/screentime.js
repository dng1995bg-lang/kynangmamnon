/**
 * Safe Screen-Time Tracker (15–20 min/session, 60 min/day) & Kid Focus Lock + Guided Access Guide
 * for Vuihoccungcon v7.
 *
 * Honest soft healthy-habit guard inside the browser alongside OS Guided Access / Screen Time.
 */

import { sound } from './audio.js';
import { escapeHtml } from './curriculum.js';
import { siteConfig } from './media.js';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function storageKey(childId) {
  return `cotrang_st_${childId || 'guest'}_${todayKey()}`;
}

class ScreenTimeManager {
  constructor() {
    this.childId = null;
    this.userDailyOverrideMin = null;
    this.sessionSec = 0;
    this.dailySec = 0;
    this.extraSessionSec = 0;
    this.extraDailySec = 0;
    this.isPlaying = false;
    this.breakOpen = false;
    this.kidLockActive = false;
    this._tickId = null;
    this._breakIv = null;
    this._listeners = new Set();
  }

  _getBreakRoot() {
    if (typeof document === 'undefined' || !document.body) return null;
    let el = document.getElementById('break-modal-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'break-modal-root';
      el.style.position = 'relative';
      el.style.zIndex = '10020';
      document.body.appendChild(el);
    }
    return el;
  }

  _clearBreakOverlay() {
    if (this._breakIv) {
      clearInterval(this._breakIv);
      this._breakIv = null;
    }
    this.breakOpen = false;
    const br = document.getElementById('break-modal-root');
    if (br) br.innerHTML = '';
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    const snap = this.getSnapshot();
    this._listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {}
    });
  }

  setChild(childId) {
    if (this.childId === childId) return;
    this.childId = childId || null;
    this.sessionSec = 0;
    this.extraSessionSec = 0;
    this.extraDailySec = 0;
    this.dailySec = this._readDaily();
    this._emit();
  }

  _readDaily() {
    try {
      const raw = localStorage.getItem(storageKey(this.childId));
      return Math.max(0, Number(raw) || 0);
    } catch {
      return 0;
    }
  }

  _saveDaily() {
    try {
      localStorage.setItem(storageKey(this.childId), String(this.dailySec));
    } catch {}
  }

  setUserOverride(minutes) {
    const n = Number(minutes);
    this.userDailyOverrideMin = Number.isFinite(n) && n >= 5 && n <= 300 ? Math.round(n) : null;
    this._emit();
  }

  getLimits() {
    const s = siteConfig.safety || {};
    const dailyBase = this.userDailyOverrideMin ?? (Number(s.daily_limit_min) || 60);
    return {
      sessionMin: Math.max(5, Math.min(60, Number(s.session_limit_min) || 20)),
      dailyMin: Math.max(5, Math.min(300, dailyBase)),
      enableKidLock: s.enable_kid_lock !== false,
      breakText:
        s.break_reminder_text ||
        'Bé học rất ngoan rồi! Mình nghỉ mắt 20 giây, uống ngụm nước và vận động nhẹ cùng bố mẹ nhé!',
    };
  }

  getSnapshot() {
    const lim = this.getLimits();
    return {
      sessionSec: this.sessionSec,
      dailySec: this.dailySec,
      sessionMin: Math.floor(this.sessionSec / 60),
      dailyMin: Math.floor(this.dailySec / 60),
      sessionLimitMin: lim.sessionMin,
      dailyLimitMin: lim.dailyMin,
      kidLockActive: this.kidLockActive,
      isPlaying: this.isPlaying,
    };
  }

  startPlaying() {
    this.isPlaying = true;
    if (!this._tickId) {
      this._tickId = setInterval(() => this._tick(), 1000);
    }
    this._emit();
  }

  stopPlaying() {
    this.isPlaying = false;
    if (this._tickId) {
      clearInterval(this._tickId);
      this._tickId = null;
    }
    this._clearBreakOverlay();
    this._saveDaily();
    this._emit();
  }

  _tick() {
    if (!this.isPlaying || this.breakOpen) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    this.sessionSec += 1;
    this.dailySec += 1;
    if (this.dailySec % 15 === 0) this._saveDaily();
    if (this.sessionSec % 10 === 0) this._emit();

    const lim = this.getLimits();
    const hitSession = this.sessionSec >= lim.sessionMin * 60 + this.extraSessionSec;
    const hitDaily = this.dailySec >= lim.dailyMin * 60 + this.extraDailySec;
    if (hitSession || hitDaily) {
      this._saveDaily();
      this.openBreakOverlay(hitDaily ? 'daily' : 'session');
    }
  }

  setKidLock(active) {
    this.kidLockActive = Boolean(active);
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('kid-focus-lock', this.kidLockActive);
    }
    this._emit();
  }

  openMathGate({ title = '🔐 Xác Nhận Phụ Huynh', subtitle = 'Giải phép tính nhỏ để tiếp tục:', onSuccess, onCancel = null, rootEl = null }) {
    const root = rootEl || document.getElementById('modal-root');
    if (!root) return;
    const a = 3 + Math.floor(Math.random() * 6);
    const b = 3 + Math.floor(Math.random() * 6);
    const ans = a * b;
    root.innerHTML = `
      <div class="modal-backdrop" id="math-gate-bg">
        <div class="modal-box" role="dialog" aria-modal="true" style="max-width:410px;text-align:center;">
          <button type="button" class="modal-close" id="math-gate-close" aria-label="Đóng">×</button>
          <h3 style="margin-bottom:6px;">${escapeHtml(title)}</h3>
          <p style="font-size:0.88rem;color:var(--ink-500);margin-bottom:14px;">${escapeHtml(subtitle)}</p>
          <div style="font-family:var(--font-display);font-size:2rem;font-weight:900;color:var(--sky-600);margin-bottom:12px;">
            ${a} × ${b} = ?
          </div>
          <form id="math-gate-form" style="display:flex;gap:8px;justify-content:center;">
            <input type="number" id="math-gate-input" class="input" inputmode="numeric" style="max-width:140px;text-align:center;font-size:1.25rem;font-weight:900;" placeholder="Nhập số" required autofocus />
            <button type="submit" class="btn btn-primary">✓ Xác nhận</button>
          </form>
          <div id="math-gate-err" style="color:#E11D48;font-size:0.82rem;font-weight:800;margin-top:8px;"></div>
        </div>
      </div>
    `;
    const cancel = () => {
      root.innerHTML = '';
      if (typeof onCancel === 'function') onCancel();
    };
    root.querySelector('#math-gate-close')?.addEventListener('click', cancel);
    root.querySelector('#math-gate-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'math-gate-bg') cancel();
    });
    root.querySelector('#math-gate-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number(root.querySelector('#math-gate-input')?.value);
      if (val === ans) {
        sound.playCorrect();
        root.innerHTML = '';
        if (typeof onSuccess === 'function') onSuccess();
      } else {
        sound.playRetry();
        const err = root.querySelector('#math-gate-err');
        if (err) err.textContent = 'Chưa đúng rồi! Ba mẹ nhập lại kết quả nhé.';
      }
    });
  }

  openBreakOverlay(reason = 'session') {
    if (this.breakOpen) return;
    this.breakOpen = true;
    const lim = this.getLimits();
    const root = this._getBreakRoot();
    if (!root) {
      this.breakOpen = false;
      return;
    }
    const isDaily = reason === 'daily';
    let restSec = 20;
    sound.speakScript(lim.breakText, { gentle: true, interrupt: true });

    const renderBreakDom = () => {
      root.innerHTML = `
        <div class="modal-backdrop" id="break-overlay-bg">
          <div class="modal-box" role="dialog" aria-modal="true" style="max-width:480px;text-align:center;">
            <div style="font-size:3.2rem;line-height:1.1;">👀🌿💧</div>
            <span class="pill pill-mint" style="margin-top:8px;">
              ${isDaily ? `⏰ Đã đủ ${lim.dailyMin} phút học hôm nay` : `⏱️ Đã học đủ ${lim.sessionMin} phút phiên này`}
            </span>
            <h2 style="margin-top:10px;font-size:1.4rem;">Giờ Nghỉ Mắt Bảo Vệ Thị Lực!</h2>
            <p style="color:var(--ink-600);font-weight:700;margin:10px 0 16px;">${escapeHtml(lim.breakText)}</p>
            <div class="break-timer-ring" id="break-countdown">${restSec > 0 ? `${restSec}s` : '✨'}</div>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px;">
              ${
                isDaily
                  ? `<button type="button" class="btn btn-coral" id="break-parent-extend">🔐 Phụ huynh xác nhận gia hạn +15 phút</button>`
                  : `<button type="button" class="btn btn-success" id="break-resume-btn" ${restSec > 0 ? 'disabled' : ''}>${restSec > 0 ? `⏳ Đang nghỉ mắt (${restSec}s)` : '🌟 Nghỉ mắt xong — Tiếp tục học!'}</button>
                     <button type="button" class="btn btn-ghost btn-sm" id="break-parent-extend">🔐 Phụ huynh bỏ qua &amp; +15p</button>`
              }
            </div>
          </div>
        </div>
      `;

      const cdEl = root.querySelector('#break-countdown');
      const resumeBtn = root.querySelector('#break-resume-btn');
      if (this._breakIv) clearInterval(this._breakIv);
      if (restSec > 0) {
        this._breakIv = setInterval(() => {
          restSec -= 1;
          if (cdEl) cdEl.textContent = restSec > 0 ? `${restSec}s` : '✨';
          if (restSec <= 0) {
            clearInterval(this._breakIv);
            this._breakIv = null;
            if (resumeBtn) {
              resumeBtn.disabled = false;
              resumeBtn.textContent = '🌟 Nghỉ mắt xong — Tiếp tục học!';
            }
          }
        }, 1000);
      }

      const finishBreak = (addMin = 15) => {
        if (isDaily) this.extraDailySec += addMin * 60;
        else this.extraSessionSec += addMin * 60;
        this._clearBreakOverlay();
        this._emit();
      };

      resumeBtn?.addEventListener('click', () => finishBreak(15));
      root.querySelector('#break-parent-extend')?.addEventListener('click', () => {
        if (this._breakIv) {
          clearInterval(this._breakIv);
          this._breakIv = null;
        }
        // Keep breakOpen = true while parent solves the math gate so ticks never replace it!
        this.openMathGate({
          title: '🔐 Gia Hạn Thêm 15 Phút',
          subtitle: 'Ba mẹ giải phép tính để xác nhận cho bé học thêm 15 phút:',
          rootEl: root,
          onSuccess: () => finishBreak(15),
          onCancel: () => {
            if (this.breakOpen) renderBreakDom();
          },
        });
      });
    };

    renderBreakDom();
  }

  openSafetyGuideModal(child, showToast) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const snap = this.getSnapshot();
    const lim = this.getLimits();
    const fsSupported = Boolean(document.documentElement?.requestFullscreen);
    const isFs = Boolean(document.fullscreenElement);

    root.innerHTML = `
      <div class="modal-backdrop" id="safety-modal-bg">
        <div class="modal-box" role="dialog" aria-modal="true" style="max-width:600px;">
          <button type="button" class="modal-close" id="safety-modal-close" aria-label="Đóng">×</button>
          <span class="pill pill-mint">🛡️ Học Tập An Toàn Cho Bé 2–5 Tuổi</span>
          <h2 style="margin-top:8px;font-size:1.38rem;">Thời Gian Học &amp; Chế Độ Bé Tập Trung</h2>
          <p style="font-size:0.86rem;color:var(--ink-500);margin-bottom:14px;">
            Khuyến nghị nhi khoa &amp; giáo dục sớm: chia nhỏ <strong>15–20 phút/lần</strong>, tổng <strong>dưới 1 giờ/ngày</strong> và ba mẹ đồng hành cùng bé.
          </p>

          <div class="safety-stats-grid">
            <div class="safety-stat-box">
              <span>Phiên hiện tại (${escapeHtml(child?.name || 'Bé')})</span>
              <strong>${snap.sessionMin} / ${lim.sessionMin} phút</strong>
            </div>
            <div class="safety-stat-box">
              <span>Tổng hôm nay</span>
              <strong>${snap.dailyMin} / ${lim.dailyMin} phút</strong>
            </div>
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0;">
            ${
              lim.enableKidLock
                ? `<button type="button" class="btn ${snap.kidLockActive ? 'btn-coral' : 'btn-primary'}" id="toggle-kid-lock-btn">
                    ${snap.kidLockActive ? '🔓 Mở khóa Tập Trung (Cần phép tính)' : '🔒 Bật Chế Độ Bé Tập Trung'}
                  </button>`
                : ''
            }
            ${
              fsSupported
                ? `<button type="button" class="btn btn-sky" id="toggle-fs-btn">
                    ${isFs ? '🗗 Thoát toàn màn hình' : '🖥️ Mở toàn màn hình'}
                  </button>`
                : ''
            }
            <button type="button" class="btn btn-ghost btn-sm" id="test-break-btn">👀 Thử màn hình nghỉ mắt</button>
          </div>

          <div class="guided-access-box">
            <strong>📌 Mẹo khóa phím bấm trên thiết bị (chống bé chạm nhầm ra ngoài):</strong>
            <ul>
              <li><strong>📱 iPad / iPhone (Guided Access):</strong> Cài đặt → Trợ năng → <em>Truy cập được hướng dẫn</em> → Bật. Khi vào Vuihoccungcon, bấm <strong>3 lần nút Nguồn/Home</strong> để khóa cố định trong trang học!</li>
              <li><strong>🤖 Android (App Pinning):</strong> Cài đặt → Bảo mật → <em>Ghim màn hình (Screen Pinning)</em> để giữ bé luôn ở đúng màn hình học.</li>
              <li><strong>💻 Windows / MacBook:</strong> Bật toàn màn hình (<strong>F11</strong> trên Windows hoặc <strong>⌃⌘F</strong> trên Mac) + bật <em>Chế Độ Bé Tập Trung</em> ở trên để ẩn nút Quản trị, Đăng xuất và Nâng cấp.</li>
            </ul>
          </div>
        </div>
      </div>
    `;

    const close = () => {
      root.innerHTML = '';
    };
    root.querySelector('#safety-modal-close')?.addEventListener('click', close);
    root.querySelector('#safety-modal-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'safety-modal-bg') close();
    });

    root.querySelector('#toggle-kid-lock-btn')?.addEventListener('click', () => {
      if (this.kidLockActive) {
        this.openMathGate({
          title: '🔓 Tắt Chế Độ Bé Tập Trung',
          subtitle: 'Ba mẹ giải phép tính nhỏ để hiện lại thanh điều hướng đầy đủ:',
          onSuccess: () => {
            this.setKidLock(false);
            if (showToast) showToast('🔓 Đã mở khóa chế độ phụ huynh!', 'success');
          },
        });
      } else {
        this.setKidLock(true);
        close();
        if (showToast) showToast('🔒 Đã bật Chế Độ Bé Tập Trung! Bấm nút khóa góc trên để mở lại.', 'success');
      }
    });

    root.querySelector('#toggle-fs-btn')?.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
        close();
      } catch {
        if (showToast) showToast('Trình duyệt này không hỗ trợ toàn màn hình tự động — dùng F11 hoặc ⌃⌘F nhé!', 'info');
      }
    });

    root.querySelector('#test-break-btn')?.addEventListener('click', () => {
      close();
      this.openBreakOverlay('session');
    });
  }
}

export const screenTime = new ScreenTimeManager();
