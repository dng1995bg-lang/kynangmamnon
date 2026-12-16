/**
 * Vuihoccungcon v6:
 *  - School Events Calendar & Parent Announcements Page + Detail Modal + RSVP
 *  - Bonus Points & Rank Ladder Modal + Daily Check-In
 *  - Per-Account Background & Photo Avatar Customizer Modal (Parent & Child)
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { confetti } from './confetti.js';
import { escapeHtml, formatDateVN } from './curriculum.js';
import { compressImageFile, siteConfig, siteMedia } from './media.js';
import { renderIconSvg } from './svg-art.js';
import { appUpdater, renderReleaseCardHtml } from './updater.js';
import { studyReminder } from './reminders.js';

export const EVENT_CATEGORIES = {
  festival: { label: '🎉 Lễ hội', color: '#DB2777', bg: '#FCE7F3' },
  contest: { label: '🏆 Cuộc thi', color: '#D97706', bg: '#FEF3C7' },
  study: { label: '📚 Học tập', color: '#0284C7', bg: '#E0F2FE' },
  notice: { label: '📢 Thông báo', color: '#4F46E5', bg: '#EEF2FF' },
  holiday: { label: '🏖️ Lịch nghỉ', color: '#059669', bg: '#D1FAE5' },
  promo: { label: '🎁 Ưu đãi', color: '#E11D48', bg: '#FFE4E6' },
};

export function renderChildAvatarHtml(child, size = 44) {
  if (child?.avatar_url) {
    return `<img src="${escapeHtml(child.avatar_url)}" alt="${escapeHtml(child.name || 'Bé')}" class="avatar-photo-img" style="width:${size}px;height:${size}px;" />`;
  }
  return renderIconSvg(child?.avatar || 'capybara', size);
}

export function renderEventsPage(container, state, callbacks) {
  let timeTab = 'all'; // all | upcoming | past
  let catFilter = 'all';
  let evData = state.eventsData || { events: [], unread_count: 0, pinned_event: null };

  const reload = async () => {
    try {
      evData = await api.listEvents();
      if (callbacks.onEventsUpdated) callbacks.onEventsUpdated(evData);
      paint();
    } catch (err) {
      if (callbacks.handlePaywallError && callbacks.handlePaywallError(err)) return;
      container.innerHTML = `<div class="container"><div class="panel-card"><div class="form-error">⚠️ ${escapeHtml(err.message)}</div></div></div>`;
    }
  };

  const openDetailModal = async (ev) => {
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) return;
    if (!ev.is_read) {
      try {
        evData = await api.markEventRead(ev.id);
        if (callbacks.onEventsUpdated) callbacks.onEventsUpdated(evData);
        const fresh = (evData.events || []).find((x) => x.id === ev.id);
        if (fresh) ev = fresh;
      } catch {}
    }

    const cat = EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.notice;
    const close = () => {
      modalRoot.innerHTML = '';
      paint();
    };

    const renderModal = () => {
      modalRoot.innerHTML = `
        <div class="modal-backdrop" id="ev-detail-bg">
          <div class="modal-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(ev.title)}" style="max-width:680px;">
            <button type="button" class="modal-close" id="ev-detail-close" aria-label="Đóng">×</button>
            ${
              ev.image_url
                ? `<div style="border-radius:20px;overflow:hidden;margin-bottom:14px;max-height:280px;">
                    <img src="${escapeHtml(ev.image_url)}" alt="${escapeHtml(ev.title)}" style="width:100%;height:260px;object-fit:cover;display:block;" />
                   </div>`
                : ''
            }
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="pill" style="background:${cat.bg};color:${cat.color};">${cat.label}</span>
              ${ev.pinned ? '<span class="pill pill-sun">📌 Ghim nổi bật</span>' : ''}
              <span class="event-date-chip">📅 ${escapeHtml(formatDateVN(ev.event_date))} ${ev.event_time ? `• ⏰ ${escapeHtml(ev.event_time)}` : ''}</span>
            </div>
            <h2 style="font-size:1.55rem;color:var(--ink-900);margin-bottom:8px;">${escapeHtml(ev.title)}</h2>
            ${ev.location ? `<div style="font-weight:800;color:var(--ink-700);font-size:0.9rem;margin-bottom:10px;">📍 Địa điểm: ${escapeHtml(ev.location)}</div>` : ''}
            ${ev.summary ? `<div style="padding:12px 14px;border-radius:14px;background:var(--surface-warm);border:1.5px solid var(--border-warm);font-weight:800;color:var(--ink-900);margin-bottom:12px;">${escapeHtml(ev.summary)}</div>` : ''}
            <div style="white-space:pre-line;line-height:1.65;color:var(--ink-700);font-size:0.96rem;margin-bottom:16px;">${escapeHtml(ev.content || ev.summary || '')}</div>

            <div style="padding:14px;border-radius:18px;background:var(--surface-soft);border:1.5px solid var(--border-soft);">
              <div style="font-weight:900;font-size:0.9rem;color:var(--ink-900);margin-bottom:10px;">
                🙋 Ba mẹ xác nhận bé tham gia sự kiện này:
                <span style="font-size:0.8rem;color:var(--ink-500);font-weight:700;margin-left:6px;">(${ev.going_count || 0} gia đình tham gia • ${ev.read_count || 0} đã xem)</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn ${ev.rsvp_status === 'going' ? 'btn-success' : 'btn-ghost'} btn-sm" data-rsvp="going">✅ Bé sẽ tham gia</button>
                <button type="button" class="btn ${ev.rsvp_status === 'maybe' ? 'btn-sun' : 'btn-ghost'} btn-sm" data-rsvp="maybe">🤔 Đang cân nhắc</button>
                <button type="button" class="btn ${ev.rsvp_status === 'no' ? 'btn-coral' : 'btn-ghost'} btn-sm" data-rsvp="no">❌ Chưa sắp xếp được</button>
              </div>
            </div>
          </div>
        </div>
      `;

      modalRoot.querySelector('#ev-detail-close')?.addEventListener('click', close);
      modalRoot.querySelector('#ev-detail-bg')?.addEventListener('click', (e) => {
        if (e.target.id === 'ev-detail-bg') close();
      });
      modalRoot.querySelectorAll('[data-rsvp]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          sound.playTap();
          try {
            const res = await api.setEventRsvp(ev.id, btn.dataset.rsvp);
            ev = res.event;
            evData = { events: res.events, unread_count: res.unread_count, pinned_event: res.pinned_event };
            if (callbacks.onEventsUpdated) callbacks.onEventsUpdated(evData);
            if (btn.dataset.rsvp === 'going') {
              sound.playCorrect();
              confetti.burst(35);
            }
            callbacks.showToast('✨ Đã gửi xác nhận tham gia tới Cô Trang!', 'success');
            renderModal();
          } catch (err) {
            if (callbacks.handlePaywallError && callbacks.handlePaywallError(err)) return;
            callbacks.showToast(err.message, 'error');
          }
        });
      });
    };
    renderModal();
  };

  const paint = () => {
    const all = evData.events || [];
    const releases = evData.releases || appUpdater.releases || [];
    const remSnap = studyReminder.getSnapshot();
    const filtered = all.filter((ev) => {
      if (timeTab === 'upcoming' && !ev.is_upcoming) return false;
      if (timeTab === 'past' && ev.is_upcoming) return false;
      if (catFilter !== 'all' && ev.category !== catFilter) return false;
      return true;
    });

    container.innerHTML = `
      <div class="container anim-pop">
        <div class="section-head">
          <div>
            <span class="pill pill-pink" style="margin-bottom:8px;">🔔 Thông Báo, Phiên Bản Mới &amp; Sự Kiện</span>
            <h1>Thông Báo, Cập Nhật Trò Chơi &amp; Sự Kiện</h1>
            <p style="color:var(--ink-500);margin-top:4px;">
              Theo dõi các phiên bản cập nhật có đánh số, trò chơi mới, lịch nhắc học buổi tối và hoạt động từ Cô Trang.
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-coral btn-sm" id="ev-apply-update-top-btn">🔄 Cập nhật ngay (${escapeHtml(appUpdater.latestVersion)})</button>
            <button type="button" class="btn btn-sun btn-sm" id="ev-open-reminders-btn">⏰ Lịch nhắc học (${remSnap.prefs.enabled ? '19h–21h' : 'Đang tắt'})</button>
            ${
              (evData.unread_count || 0) > 0
                ? `<button type="button" class="btn btn-success btn-sm" id="ev-read-all-btn">✓ Đọc hết (${evData.unread_count})</button>`
                : ''
            }
            <button type="button" class="btn btn-ghost btn-sm" id="ev-back-hub-btn">🎮 Về góc học</button>
          </div>
        </div>

        <!-- Versioned App & New Games Releases Section -->
        ${
          releases.length > 0
            ? `<section class="panel-card" style="margin-bottom:18px;border:2.5px solid #BAE6FD;background:linear-gradient(135deg,#F0F9FF 0%,#FFFFFF 60%,#ECFDF5 100%);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                  <div>
                    <h2 style="font-size:1.22rem;margin:0;color:var(--ink-900);">🚀 Cập Nhật Ứng Dụng &amp; Trò Chơi Mới (Đánh Số Phiên Bản)</h2>
                    <p style="font-size:0.84rem;color:var(--ink-500);margin:2px 0 0;">
                      Phiên bản trên máy: <strong>${escapeHtml(appUpdater.installedVersion)}</strong> • Mới nhất: <strong style="color:#059669;">${escapeHtml(appUpdater.latestVersion)}</strong>. Bấm <strong>Cập nhật</strong> để nhận ngay trò chơi mới!
                    </p>
                  </div>
                </div>
                ${renderReleaseCardHtml(releases[0], { isCurrent: true, showUpdateBtn: true })}
                ${
                  releases.length > 1
                    ? `<details style="margin-top:10px;">
                        <summary style="cursor:pointer;font-weight:900;font-size:0.88rem;color:var(--ink-700);padding:6px 2px;">
                          📜 Xem các phiên bản trước (${releases.length - 1} phiên bản)
                        </summary>
                        <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px;">
                          ${releases.slice(1).map((r) => renderReleaseCardHtml(r, { isCurrent: false, showUpdateBtn: false })).join('')}
                        </div>
                       </details>`
                    : ''
                }
              </section>`
            : ''
        }

        <div class="panel-card" style="margin-bottom:18px;padding:14px 18px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="stage-filter-pill ${timeTab === 'all' ? 'active' : ''}" data-etab="all">📋 Tất cả (${all.length})</button>
              <button type="button" class="stage-filter-pill ${timeTab === 'upcoming' ? 'active' : ''}" data-etab="upcoming">🗓️ Sắp diễn ra (${all.filter((e) => e.is_upcoming).length})</button>
              <button type="button" class="stage-filter-pill ${timeTab === 'past' ? 'active' : ''}" data-etab="past">⏳ Đã diễn ra (${all.filter((e) => !e.is_upcoming).length})</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn ${catFilter === 'all' ? 'btn-primary' : 'btn-ghost'} btn-sm" data-ecat="all">Mọi chủ đề</button>
              ${Object.entries(EVENT_CATEGORIES)
                .map(
                  ([k, v]) =>
                    `<button type="button" class="btn ${catFilter === k ? 'btn-primary' : 'btn-ghost'} btn-sm" data-ecat="${k}">${v.label}</button>`
                )
                .join('')}
            </div>
          </div>
        </div>

        ${
          filtered.length === 0
            ? `<div class="panel-card" style="text-align:center;padding:42px;">
                <div style="font-size:2.4rem;margin-bottom:8px;">📅</div>
                <h3>Chưa có sự kiện nào trong mục này</h3>
                <p style="color:var(--ink-500);margin-top:6px;">Cô Trang sẽ cập nhật lịch hoạt động &amp; thông báo mới nhất tại đây!</p>
              </div>`
            : `<div class="events-grid">
                ${filtered
                  .map((ev) => {
                    const cat = EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.notice;
                    const rsvpLabel =
                      ev.rsvp_status === 'going'
                        ? '<span class="pill pill-mint" style="font-size:0.74rem;">✅ Đã đăng ký tham gia</span>'
                        : ev.rsvp_status === 'maybe'
                          ? '<span class="pill pill-sun" style="font-size:0.74rem;">🤔 Đang cân nhắc</span>'
                          : '';
                    return `
                      <article class="event-card ${ev.pinned ? 'is-pinned' : ''} ${!ev.is_read && ev.notify_parents ? 'is-unread' : ''}">
                        ${ev.image_url ? `<img class="event-card-img" src="${escapeHtml(ev.image_url)}" alt="${escapeHtml(ev.title)}" loading="lazy" />` : ''}
                        <div class="event-card-body">
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span class="pill" style="background:${cat.bg};color:${cat.color};font-size:0.75rem;padding:3px 9px;">${cat.label}</span>
                            ${ev.pinned ? '<span class="pill pill-sun" style="font-size:0.74rem;padding:3px 9px;">📌 Ghim</span>' : ''}
                            ${!ev.is_read && ev.notify_parents ? '<span class="pill" style="background:#DBEAFE;color:#1D4ED8;font-size:0.74rem;padding:3px 9px;">🔵 Mới</span>' : ''}
                            <span class="event-date-chip">📅 ${escapeHtml(formatDateVN(ev.event_date))}</span>
                          </div>
                          <h3 style="font-size:1.18rem;color:var(--ink-900);line-height:1.3;">${escapeHtml(ev.title)}</h3>
                          ${ev.location ? `<div style="font-size:0.82rem;font-weight:800;color:var(--ink-500);">📍 ${escapeHtml(ev.location)} ${ev.event_time ? `• ⏰ ${escapeHtml(ev.event_time)}` : ''}</div>` : ''}
                          <p style="font-size:0.88rem;color:var(--ink-700);flex:1;">${escapeHtml(ev.summary || (ev.content || '').slice(0, 150))}</p>
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:8px;border-top:1.5px solid #F1F5F9;">
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                              ${rsvpLabel || `<span style="font-size:0.78rem;font-weight:800;color:var(--ink-500);">👨‍👩‍👧 ${ev.going_count || 0} gia đình tham gia</span>`}
                            </div>
                            <button type="button" class="btn btn-primary btn-sm" data-open-ev="${ev.id}">📖 Xem chi tiết &amp; Tham gia</button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>
    `;

    container.querySelector('#ev-back-hub-btn')?.addEventListener('click', () => {
      sound.playTap();
      callbacks.navigate('hub');
    });
    const triggerUpd = async () => {
      sound.playTap();
      await appUpdater.applyUpdate({ showToast: callbacks.showToast, force: true, markLoggedInRead: true });
      await reload();
    };
    container.querySelector('#ev-apply-update-top-btn')?.addEventListener('click', triggerUpd);
    container.querySelectorAll('[data-apply-update-btn]').forEach((b) => b.addEventListener('click', triggerUpd));
    container.querySelector('#ev-open-reminders-btn')?.addEventListener('click', () => {
      sound.playTap();
      if (callbacks.onOpenReminders) callbacks.onOpenReminders();
    });
    container.querySelector('#ev-read-all-btn')?.addEventListener('click', async () => {
      sound.playTap();
      try {
        evData = await api.markAllEventsRead();
        if (callbacks.onEventsUpdated) callbacks.onEventsUpdated(evData);
        callbacks.showToast('✓ Đã đánh dấu đọc toàn bộ thông báo!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });
    container.querySelectorAll('[data-etab]').forEach((b) =>
      b.addEventListener('click', () => {
        timeTab = b.dataset.etab;
        paint();
      })
    );
    container.querySelectorAll('[data-ecat]').forEach((b) =>
      b.addEventListener('click', () => {
        catFilter = b.dataset.ecat;
        paint();
      })
    );
    container.querySelectorAll('[data-open-ev]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = Number(b.dataset.openEv);
        const found = (evData.events || []).find((x) => x.id === id);
        if (found) openDetailModal(found);
      })
    );
  };

  paint();
  reload();
}

export async function openPointsSheetModal({ child, onUpdated, showToast, handlePaywallError }) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot || !child) return;

  modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal-box" style="text-align:center;padding:32px;">⏳ Đang mở Bảng Điểm Thưởng của ${escapeHtml(child.name)}...</div></div>`;
  let data;
  try {
    data = await api.getChildPoints(child.id);
  } catch (err) {
    modalRoot.innerHTML = '';
    if (handlePaywallError && handlePaywallError(err)) return;
    if (showToast) showToast(err.message, 'error');
    return;
  }

  const close = () => {
    modalRoot.innerHTML = '';
  };

  const render = () => {
    const rank = data.rank || { icon: '🌱', label: 'Mầm Non', points: 0, progress_pct: 0, next_rank: null };
    const dailyPts = Number(siteConfig.points?.daily_checkin_points ?? 5);
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="pts-modal-bg">
        <div class="modal-box" role="dialog" aria-modal="true" aria-label="Bảng Điểm Thưởng" style="max-width:640px;">
          <button type="button" class="modal-close" id="pts-modal-close" aria-label="Đóng">×</button>
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
            <div style="width:68px;height:68px;border-radius:50%;overflow:hidden;border:3px solid #F59E0B;background:#FFFBEB;display:grid;place-items:center;flex-shrink:0;">
              ${renderChildAvatarHtml(child, 64)}
            </div>
            <div style="flex:1;">
              <span class="pill pill-sun">🏆 Bảng Điểm Thưởng &amp; Cấp Bậc Bé Ngoan</span>
              <h2 style="font-size:1.5rem;margin-top:4px;">${escapeHtml(child.name)} — ${rank.icon} ${escapeHtml(rank.label)}</h2>
              <div style="font-size:1.15rem;font-weight:900;color:#D97706;">⭐ ${data.bonus_points || 0} điểm thưởng</div>
            </div>
          </div>

          <div style="background:var(--surface-warm);border:2px solid var(--border-warm);border-radius:18px;padding:12px 14px;margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;font-weight:800;font-size:0.84rem;color:#78350F;margin-bottom:6px;">
              <span>${rank.icon} ${escapeHtml(rank.label)}</span>
              <span>${rank.next_rank ? `Còn ${Math.max(0, rank.next_rank.min - (data.bonus_points || 0))} điểm nữa lên ${rank.next_rank.icon} ${escapeHtml(rank.next_rank.label)}` : '👑 Đã đạt cấp bậc cao nhất!'}</span>
            </div>
            <div style="height:12px;border-radius:999px;background:#FDE68A;overflow:hidden;">
              <div style="height:100%;width:${rank.progress_pct || 0}%;background:linear-gradient(90deg,#F59E0B,#EC4899);border-radius:999px;transition:width 0.3s ease;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;gap:6px;margin-top:10px;flex-wrap:wrap;">
              ${(data.ranks || [])
                .map(
                  (r) =>
                    `<span class="pill" style="font-size:0.74rem;padding:4px 8px;background:${(data.bonus_points || 0) >= r.min ? '#FEF3C7' : '#F1F5F9'};color:${(data.bonus_points || 0) >= r.min ? '#92400E' : '#64748B'};border:1.5px solid ${(data.bonus_points || 0) >= r.min ? '#F59E0B' : '#E2E8F0'};">${r.icon} ${escapeHtml(r.label)} (${r.min}đ)</span>`
                )
                .join('')}
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:16px;background:#ECFDF5;border:2px solid #86EFAC;margin-bottom:14px;">
            <div>
              <strong style="color:#065F46;">📅 Điểm danh mỗi ngày nhận thưởng!</strong>
              <div style="font-size:0.82rem;color:#047857;font-weight:700;">Mỗi ngày vào học bé được cộng ngay +${dailyPts} điểm chăm ngoan.</div>
            </div>
            <button type="button" class="btn btn-success btn-sm" id="btn-daily-checkin" ${data.checked_in_today ? 'disabled' : ''}>
              ${data.checked_in_today ? '✓ Hôm nay đã điểm danh' : `🎁 Điểm danh +${dailyPts} điểm`}
            </button>
          </div>

          <h3 style="font-size:1.02rem;margin-bottom:8px;">📜 Lịch sử cộng điểm gần đây</h3>
          <div style="max-height:250px;overflow-y:auto;display:flex;flex-direction:column;gap:7px;">
            ${
              (data.ledger || []).length === 0
                ? `<div style="text-align:center;padding:18px;color:var(--ink-500);font-weight:700;">Chơi 1 trò chơi hoặc bấm Điểm danh để nhận điểm thưởng đầu tiên nhé!</div>`
                : (data.ledger || [])
                    .map(
                      (row) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:12px;background:#F8FAFC;border:1.5px solid var(--border-soft);">
                    <div>
                      <div style="font-weight:800;font-size:0.88rem;color:var(--ink-900);">${escapeHtml(row.reason || 'Thưởng điểm')}</div>
                      <div style="font-size:0.74rem;color:var(--ink-500);font-weight:700;">${formatDateVN(row.created_at)} • ${row.source === 'admin' ? '👩‍🏫 Cô Trang thưởng' : row.source === 'checkin' ? '📅 Điểm danh' : '🎮 Trò chơi'}</div>
                    </div>
                    <span class="pill" style="background:${row.delta >= 0 ? '#DCFCE7' : '#FFE4E6'};color:${row.delta >= 0 ? '#166534' : '#BE123C'};font-weight:900;">
                      ${row.delta >= 0 ? `+${row.delta}` : row.delta}đ
                    </span>
                  </div>`
                    )
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#pts-modal-close')?.addEventListener('click', close);
    modalRoot.querySelector('#pts-modal-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'pts-modal-bg') close();
    });
    modalRoot.querySelector('#btn-daily-checkin')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await api.dailyCheckin(child.id);
        sound.playCorrect();
        if (res.awarded) confetti.burst(45);
        data = await api.getChildPoints(child.id);
        if (onUpdated) await onUpdated();
        if (showToast) {
          showToast(
            res.awarded ? `🎉 Điểm danh thành công! Bé nhận +${res.points_earned} điểm thưởng!` : 'Bé đã điểm danh hôm nay rồi nhé!',
            'success'
          );
        }
        render();
      } catch (err) {
        if (handlePaywallError && handlePaywallError(err)) return;
        if (showToast) showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  };
  render();
}

export function openProfileMediaModal({ user, children, onChanged, showToast, handlePaywallError }) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot || !user) return;
  const allowBg = user.role === 'admin' || siteConfig.points?.allow_parent_custom_bg !== false;
  const allowAv = user.role === 'admin' || siteConfig.points?.allow_parent_avatar_upload !== false;

  let curUser = user;
  let curChildren = children || [];
  let closed = false;

  const close = () => {
    closed = true;
    modalRoot.innerHTML = '';
  };

  const render = () => {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="prof-media-bg">
        <div class="modal-box" role="dialog" aria-modal="true" aria-label="Tùy chỉnh Ảnh Nền & Ảnh Đại Diện" style="max-width:700px;">
          <button type="button" class="modal-close" id="prof-media-close" aria-label="Đóng">×</button>
          <span class="pill pill-sky">🎨 Cá Nhân Hóa Tài Khoản Của Gia Đình</span>
          <h2 style="font-size:1.45rem;margin-top:6px;">Ảnh Nền Riêng &amp; Ảnh Đại Diện Thật</h2>
          <p style="font-size:0.86rem;color:var(--ink-500);margin:4px 0 14px;">
            Tải ảnh trực tiếp từ máy tính, iPad hoặc điện thoại. Ảnh đại diện của bé sẽ hiển thị trên thanh học và cả trên <strong>Phiếu Bé Ngoan</strong>!
          </p>

          <div class="media-cms-grid" style="grid-template-columns:repeat(2,1fr);margin-bottom:14px;">
            ${
              allowBg
                ? `<div class="media-slot-card">
                    <div class="media-slot-preview">
                      ${curUser.user_bg_url ? `<img src="${escapeHtml(curUser.user_bg_url)}" alt="Ảnh nền riêng" />` : `<div class="media-slot-default"><span style="font-size:1.8rem;">🌄</span><span>Đang dùng nền chung</span></div>`}
                    </div>
                    <strong style="font-size:0.9rem;">🖼️ Ảnh Nền Riêng Tài Khoản</strong>
                    <div style="display:flex;gap:6px;">
                      <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;">
                        📤 Chọn ảnh nền
                        <input type="file" accept="image/png,image/jpeg,image/webp" data-my-upload="user_bg:${curUser.id}" style="display:none;" />
                      </label>
                      ${curUser.user_bg_url ? `<button type="button" class="btn btn-ghost btn-sm" data-my-del="user_bg:${curUser.id}">↩️</button>` : ''}
                    </div>
                  </div>`
                : ''
            }
            ${
              allowAv
                ? `<div class="media-slot-card">
                    <div class="media-slot-preview">
                      ${curUser.user_avatar_url ? `<img src="${escapeHtml(curUser.user_avatar_url)}" alt="Ảnh đại diện tài khoản" />` : `<div class="media-slot-default"><span style="font-size:1.8rem;">👤</span><span>Chưa đặt ảnh đại diện</span></div>`}
                    </div>
                    <strong style="font-size:0.9rem;">👤 Ảnh Đại Diện Phụ Huynh</strong>
                    <div style="display:flex;gap:6px;">
                      <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;">
                        📤 Up ảnh đại diện
                        <input type="file" accept="image/png,image/jpeg,image/webp" data-my-upload="user_avatar:${curUser.id}" style="display:none;" />
                      </label>
                      ${curUser.user_avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" data-my-del="user_avatar:${curUser.id}">↩️</button>` : ''}
                    </div>
                  </div>`
                : ''
            }
          </div>

          ${
            allowAv && curChildren.length > 0
              ? `<h3 style="font-size:1.05rem;margin-bottom:10px;">👶 Ảnh Đại Diện Cho Các Bé (Hiển thị cả trên Phiếu Bé Ngoan)</h3>
                 <div class="media-cms-grid" style="grid-template-columns:repeat(2,1fr);">
                   ${curChildren
                     .map(
                       (c) => `
                     <div class="media-slot-card">
                       <div style="display:flex;align-items:center;gap:10px;">
                         <div style="width:54px;height:54px;border-radius:50%;overflow:hidden;border:2.5px solid #F59E0B;background:#FFF;display:grid;place-items:center;flex-shrink:0;">
                           ${renderChildAvatarHtml(c, 50)}
                         </div>
                         <div>
                           <strong style="font-size:0.95rem;">${escapeHtml(c.name)}</strong>
                           <div style="font-size:0.78rem;color:var(--ink-500);font-weight:700;">${c.age} tuổi • ${escapeHtml(c.class_name || '')}</div>
                         </div>
                       </div>
                       <div style="display:flex;gap:6px;">
                         <label class="btn btn-sun btn-sm" style="flex:1;text-align:center;cursor:pointer;">
                           📸 Up ảnh bé
                           <input type="file" accept="image/png,image/jpeg,image/webp" data-my-upload="child_avatar:${c.id}" style="display:none;" />
                         </label>
                         ${c.avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" data-my-del="child_avatar:${c.id}">↩️</button>` : ''}
                       </div>
                     </div>`
                     )
                     .join('')}
                 </div>`
              : ''
          }
        </div>
      </div>
    `;

    modalRoot.querySelector('#prof-media-close')?.addEventListener('click', close);
    modalRoot.querySelector('#prof-media-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'prof-media-bg') close();
    });

    modalRoot.querySelectorAll('[data-my-upload]').forEach((input) => {
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        const slot = input.dataset.myUpload;
        const maxSide = slot.startsWith('user_bg:') ? 1400 : 600;
        try {
          if (showToast) showToast('⏳ Đang nén và lưu ảnh của bạn...', 'info');
          const blob = await compressImageFile(file, maxSide);
          const res = await api.uploadMyMedia(slot, blob);
          if (closed) return;
          curUser = res.user || curUser;
          curChildren = res.children || curChildren;
          if (onChanged) onChanged(curUser, curChildren);
          sound.playCorrect();
          if (showToast) showToast('✨ Đã cập nhật ảnh thành công!', 'success');
          render();
        } catch (err) {
          if (closed) return;
          if (handlePaywallError && handlePaywallError(err)) return;
          if (showToast) showToast(err.message, 'error');
        }
      });
    });

    modalRoot.querySelectorAll('[data-my-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slot = btn.dataset.myDel;
        try {
          const res = await api.deleteMyMedia(slot);
          if (closed) return;
          curUser = res.user || curUser;
          curChildren = res.children || curChildren;
          if (onChanged) onChanged(curUser, curChildren);
          if (showToast) showToast('↩️ Đã khôi phục ảnh mặc định!', 'info');
          render();
        } catch (err) {
          if (closed) return;
          if (handlePaywallError && handlePaywallError(err)) return;
          if (showToast) showToast(err.message, 'error');
        }
      });
    });
  };
  render();
}
