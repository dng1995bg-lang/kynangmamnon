/**
 * Vuihoccungcon v11.3 — 1-Click App & Games Updater + Numbered Release Notifications.
 *
 * - Polls /api/app/releases (no-store) on boot, visibilitychange, and every 30 minutes.
 * - Compares server version tuple against localStorage.vtbn_app_version (and CLIENT_BUILD).
 * - applyUpdate() tells Service Worker to SKIP_WAITING + PURGE_STATIC_CACHES (never wiping
 *   the 2,525 MP3 TTS cache!), refreshes siteConfig/siteMedia, and performs a single guarded reload.
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { escapeHtml, formatDateVN } from './curriculum.js';
import { siteConfig, siteMedia } from './media.js';

export const CLIENT_BUILD_VERSION = 'v11.3';
const STORAGE_INSTALLED_VER = 'vtbn_app_version';
const SESSION_RELOAD_TS = 'vtbn_upd_reload_ts';

export function parseVersionTuple(ver) {
  const m = String(ver || '').trim().match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

export function compareVersions(a, b) {
  const ta = parseVersionTuple(a);
  const tb = parseVersionTuple(b);
  for (let i = 0; i < 3; i++) {
    if (ta[i] !== tb[i]) return ta[i] - tb[i];
  }
  return 0;
}

class AppUpdater {
  constructor() {
    this.installedVersion = localStorage.getItem(STORAGE_INSTALLED_VER) || CLIENT_BUILD_VERSION;
    if (compareVersions(CLIENT_BUILD_VERSION, this.installedVersion) > 0) {
      this.installedVersion = CLIENT_BUILD_VERSION;
      try { localStorage.setItem(STORAGE_INSTALLED_VER, CLIENT_BUILD_VERSION); } catch {}
    }
    this.latestVersion = this.installedVersion;
    this.totalGames = 260;
    this.releases = [];
    this.latestRelease = null;
    this.hasUpdate = false;
    this.checking = false;
    this.updating = false;
    this._listeners = new Set();
    this._pollTimer = null;
    this._visBound = false;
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

  getSnapshot() {
    return {
      installedVersion: this.installedVersion,
      latestVersion: this.latestVersion,
      totalGames: this.totalGames,
      latestRelease: this.latestRelease,
      releases: this.releases,
      hasUpdate: this.hasUpdate,
      checking: this.checking,
      updating: this.updating,
    };
  }

  startAutoCheck() {
    if (this._pollTimer) return;
    this.checkForUpdate({ silent: true });
    this._pollTimer = setInterval(() => {
      if (!document.hidden) this.checkForUpdate({ silent: true });
    }, 30 * 60 * 1000);
    if (!this._visBound && typeof document !== 'undefined') {
      this._visBound = true;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.checkForUpdate({ silent: true });
      });
    }
  }

  async checkForUpdate({ silent = false } = {}) {
    if (this.checking) return this.getSnapshot();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return this.getSnapshot();
    }
    this.checking = true;
    this._emit();
    try {
      const data = await api.getAppReleases();
      this.releases = Array.isArray(data.releases) ? data.releases : [];
      this.latestRelease = data.latest_release || this.releases[0] || null;
      this.latestVersion = data.current || this.latestRelease?.version || this.installedVersion;
      this.totalGames = Number(data.total_games || this.latestRelease?.total_games || 260);
      this.hasUpdate = compareVersions(this.latestVersion, this.installedVersion) > 0;

      // Also ask SW to check for a new script revision in background
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update().catch(() => {});
            if (reg.waiting) this.hasUpdate = true;
          }
        } catch {}
      }
    } catch {
      if (!silent) throw new Error('Không kết nối được máy chủ để kiểm tra bản cập nhật.');
    } finally {
      this.checking = false;
      this._emit();
    }
    return this.getSnapshot();
  }

  async applyUpdate({ showToast = () => {}, force = false, markLoggedInRead = false } = {}) {
    if (this.updating) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('📡 Cần có mạng Internet để cập nhật trò chơi mới nhé!', 'info');
      return false;
    }

    // Anti-infinite-reload loop guard (30 seconds window)
    const lastReloadAt = Number(sessionStorage.getItem(SESSION_RELOAD_TS) || '0');
    const recentlyReloaded = Date.now() - lastReloadAt < 30000;

    this.updating = true;
    this._emit();
    try {
      showToast('🔄 Đang kiểm tra & tải ứng dụng, trò chơi mới cho bé...', 'info');
      await this.checkForUpdate({ silent: true });

      const hadNewVersion = this.hasUpdate;

      // Mark latest release read on backend if logged in
      if (markLoggedInRead && this.latestVersion) {
        await api.markReleaseRead(this.latestVersion).catch(() => {});
      }

      // Always refresh live siteConfig & siteMedia immediately
      await Promise.all([siteConfig.load().catch(() => {}), siteMedia.load().catch(() => {})]);

      // Purge stale static caches via SW (never touches TTS MP3 cache!)
      let swReloadPending = false;
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update().catch(() => {});
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              swReloadPending = true;
            }
            const targetSw = reg.active || reg.waiting || navigator.serviceWorker.controller;
            if (targetSw) {
              await new Promise((resolve) => {
                const timer = setTimeout(resolve, 1800);
                const onMsg = (ev) => {
                  if (ev.data && ev.data.type === 'PURGED') {
                    clearTimeout(timer);
                    navigator.serviceWorker.removeEventListener('message', onMsg);
                    resolve();
                  }
                };
                navigator.serviceWorker.addEventListener('message', onMsg);
                targetSw.postMessage({ type: 'PURGE_STATIC_CACHES' });
              });
            }
          }
        } catch {}
      }

      // Direct fallback cache purge on window.caches (keeping TTS cache intact!)
      if (typeof caches !== 'undefined') {
        try {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((k) => k.startsWith('vuihoccungcon-static') || k.startsWith('cotrang-static'))
              .map((k) => caches.delete(k))
          );
        } catch {}
      }

      this.installedVersion = this.latestVersion;
      this.hasUpdate = false;
      try { localStorage.setItem(STORAGE_INSTALLED_VER, this.latestVersion); } catch {}
      this._emit();

      if (!hadNewVersion && !swReloadPending && !force) {
        sound.playCorrect();
        showToast(`✨ Bé đang dùng bản mới nhất ${this.latestVersion} (${this.totalGames} trò chơi)!`, 'success');
        return false;
      }

      if (recentlyReloaded && !hadNewVersion && !swReloadPending) {
        sound.playCorrect();
        showToast(`✨ Đã đồng bộ bản mới nhất ${this.latestVersion} (${this.totalGames} trò chơi)!`, 'success');
        return false;
      }

      sessionStorage.setItem(SESSION_RELOAD_TS, String(Date.now()));
      sound.playCorrect();
      showToast(`🎉 Đã cập nhật lên ${this.latestVersion}! Đang mở phiên bản mới...`, 'success');
      setTimeout(() => {
        window.location.reload();
      }, 450);
      return true;
    } finally {
      this.updating = false;
      this._emit();
    }
  }
}

export const appUpdater = new AppUpdater();

export function renderReleaseCardHtml(rel, { isCurrent = false, compact = false, showUpdateBtn = true } = {}) {
  if (!rel) return '';
  const notes = Array.isArray(rel.notes) ? rel.notes : [];
  const games = Array.isArray(rel.new_games) ? rel.new_games : [];
  const isUnread = rel.is_read === false;
  return `
    <article class="release-card ${isCurrent ? 'is-latest' : ''} ${isUnread ? 'is-unread' : ''}">
      <div class="release-card-head">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="release-ver-badge">🚀 ${escapeHtml(rel.version)}</span>
          ${isCurrent ? '<span class="pill pill-mint" style="font-size:0.74rem;padding:3px 9px;">Mới nhất</span>' : ''}
          ${isUnread ? '<span class="pill pill-coral" style="font-size:0.74rem;padding:3px 9px;">🔵 Mới</span>' : ''}
          <span style="font-size:0.78rem;color:var(--ink-500);font-weight:800;">📅 ${escapeHtml(formatDateVN(rel.released_at))}</span>
        </div>
        <span style="font-size:0.78rem;font-weight:900;color:var(--sky-600);">🎮 ${Number(rel.total_games || 260)} trò chơi</span>
      </div>

      <h3 class="release-card-title">${escapeHtml(rel.title)}</h3>

      ${
        notes.length > 0
          ? `<ul class="release-notes-list">
              ${notes.slice(0, compact ? 3 : 12).map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
             </ul>`
          : ''
      }

      ${
        games.length > 0
          ? `<div class="release-games-chips">
              <span class="release-games-kicker">🎮 Trò chơi mới:</span>
              ${games
                .map(
                  (g) =>
                    `<span class="release-game-chip">${escapeHtml(g.emoji || '🎮')} ${escapeHtml(g.name || '')}</span>`
                )
                .join('')}
             </div>`
          : ''
      }

      ${
        showUpdateBtn
          ? `<div style="margin-top:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn ${appUpdater.hasUpdate && isCurrent ? 'btn-coral' : 'btn-primary'} btn-sm" data-apply-update-btn="1">
                ${appUpdater.hasUpdate && isCurrent ? `🔄 Cập nhật ngay (${escapeHtml(rel.version)})` : '🔄 Kiểm tra & đồng bộ trò chơi mới'}
              </button>
             </div>`
          : ''
      }
    </article>
  `;
}

export async function openUpdateCenterModal({ showToast = () => {}, isLoggedIn = false, onAfterRead = null } = {}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  const close = () => {
    modalRoot.innerHTML = '';
  };

  const paint = () => {
    const snap = appUpdater.getSnapshot();
    const latest = snap.latestRelease;
    const older = (snap.releases || []).slice(1);
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="upd-modal-bg">
        <div class="modal-box" style="max-width:640px;" role="dialog" aria-modal="true" aria-label="Cập nhật ứng dụng & trò chơi mới">
          <button type="button" class="modal-close" id="upd-modal-close" aria-label="Đóng">×</button>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            <div style="width:48px;height:48px;border-radius:16px;background:linear-gradient(135deg,#38BDF8,#2563EB);color:#FFF;display:grid;place-items:center;font-size:1.55rem;flex-shrink:0;">🔄</div>
            <div>
              <h2 style="font-size:1.3rem;margin:0;color:var(--ink-900);">Cập Nhật Ứng Dụng &amp; Trò Chơi Mới</h2>
              <p style="font-size:0.84rem;color:var(--ink-500);margin:2px 0 0;font-weight:700;">
                Phiên bản trên máy: <strong>${escapeHtml(snap.installedVersion)}</strong> • Mới nhất: <strong style="color:#059669;">${escapeHtml(snap.latestVersion)}</strong> (${snap.totalGames} trò chơi)
              </p>
            </div>
          </div>

          <div class="upd-action-hero ${snap.hasUpdate ? 'has-new' : ''}">
            <div>
              <strong>${snap.hasUpdate ? `🎉 Có phiên bản mới ${escapeHtml(snap.latestVersion)}!` : `✅ Đang dùng phiên bản mới nhất (${escapeHtml(snap.latestVersion)})`}</strong>
              <div style="font-size:0.82rem;color:var(--ink-600);margin-top:2px;">
                ${snap.hasUpdate ? 'Bấm nút bên dưới để nhận ngay trò chơi mới & tính năng mới nhất (không mất dữ liệu của bé).' : 'Bấm nút bên dưới bất cứ lúc nào để làm mới & nhận thêm trò chơi mới ngay lập tức!'}
              </div>
            </div>
            <button type="button" class="btn ${snap.hasUpdate ? 'btn-coral' : 'btn-success'}" id="upd-apply-now-btn" ${snap.updating ? 'disabled' : ''}>
              ${snap.updating ? '⏳ Đang cập nhật...' : snap.hasUpdate ? `🔄 Cập nhật lên ${escapeHtml(snap.latestVersion)}` : '🔄 Cập nhật & Làm mới ngay'}
            </button>
          </div>

          ${
            latest
              ? `<div style="margin-top:12px;">
                  ${renderReleaseCardHtml(latest, { isCurrent: true, showUpdateBtn: false })}
                 </div>`
              : ''
          }

          ${
            older.length > 0
              ? `<details style="margin-top:10px;">
                  <summary style="cursor:pointer;font-weight:900;font-size:0.88rem;color:var(--ink-700);padding:6px 2px;">
                    📜 Lịch sử các phiên bản trước (${older.length} bản)
                  </summary>
                  <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px;">
                    ${older.map((r) => renderReleaseCardHtml(r, { isCurrent: false, showUpdateBtn: false })).join('')}
                  </div>
                 </details>`
              : ''
          }
        </div>
      </div>
    `;

    modalRoot.querySelector('#upd-modal-close')?.addEventListener('click', close);
    modalRoot.querySelector('#upd-modal-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'upd-modal-bg') close();
    });
    modalRoot.querySelector('#upd-apply-now-btn')?.addEventListener('click', async () => {
      sound.playTap();
      await appUpdater.applyUpdate({ showToast, force: true, markLoggedInRead: isLoggedIn });
      if (onAfterRead) onAfterRead();
    });
  };

  paint();
  await appUpdater.checkForUpdate({ silent: true });
  if (isLoggedIn && appUpdater.latestVersion) {
    api.markReleaseRead(appUpdater.latestVersion).then((evData) => {
      if (onAfterRead) onAfterRead(evData);
    }).catch(() => {});
  }
  if (modalRoot.querySelector('#upd-modal-bg')) paint();
}
