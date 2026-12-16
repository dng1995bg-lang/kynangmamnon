/**
 * Vuihoccungcon v13.0 — Online Live Classroom (Zoom-style), Weekly Per-Account Schedules
 * & Scoped Teacher Workspace (RBAC: Admin vs Teacher vs Parent/Student).
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { escapeHtml, formatDateVN } from './curriculum.js';

const WEEKDAYS = [
  { id: 1, label: 'Thứ 2', short: 'T2' },
  { id: 2, label: 'Thứ 3', short: 'T3' },
  { id: 3, label: 'Thứ 4', short: 'T4' },
  { id: 4, label: 'Thứ 5', short: 'T5' },
  { id: 5, label: 'Thứ 6', short: 'T6' },
  { id: 6, label: 'Thứ 7', short: 'T7' },
  { id: 7, label: 'Chủ Nhật', short: 'CN' },
];

const PROVIDER_OPTIONS = [
  { id: 'vdo_room', label: '🎥 Phòng Zoom Tương Tác 2 Chiều (Trực tiếp trên web, không cần tải app)' },
  { id: 'vdo_stream', label: '📺 Phòng Giảng Bài 1 Chiều (Cô giảng & chia sẻ màn hình, nhiều bé xem)' },
  { id: 'zoom', label: '🔵 Phòng Học Zoom (Dán link mời Zoom + Mã phòng)' },
  { id: 'meet', label: '🟢 Phòng Học Google Meet (Dán link Meet)' },
  { id: 'jitsi', label: '🟣 Phòng Video Jitsi (Tự tạo phòng)' },
  { id: 'link', label: '🔗 Đường dẫn phòng học trực tuyến khác (https://)' },
];

const PROVIDER_SHORT = {
  vdo_room: '🎥 Phòng Tương Tác 2 Chiều',
  vdo_stream: '📺 Phòng Giảng Bài Trực Tuyến',
  zoom: '🔵 Zoom',
  meet: '🟢 Google Meet',
  jitsi: '🟣 Jitsi Video',
  link: '🔗 Phòng Trực Tuyến',
};

const ATT_LABELS = {
  present: { icon: '✅', text: 'Có mặt', cls: 'att-present' },
  late: { icon: '⏰', text: 'Vào trễ', cls: 'att-late' },
  absent: { icon: '❌', text: 'Vắng', cls: 'att-absent' },
  excused: { icon: '📝', text: 'Có phép', cls: 'att-excused' },
};

let _activeTimers = [];
let _mountGen = 0;

export function destroyClassroomTimers() {
  _mountGen += 1;
  _activeTimers.forEach((id) => clearInterval(id));
  _activeTimers = [];
}

function registerInterval(fn, ms, expectedGen) {
  const id = window.setInterval(() => {
    if (expectedGen !== undefined && expectedGen !== _mountGen) {
      clearInterval(id);
      return;
    }
    fn();
  }, ms);
  _activeTimers.push(id);
  return id;
}

function safeHttpsUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function formatCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  if (s === 0) return 'Đang trong khung giờ học!';
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (d > 0) return `Còn ${d} ngày ${h} giờ ${m} phút`;
  if (h > 0) return `Còn ${h} giờ ${m} phút ${r} giây`;
  return `Còn ${m} phút ${String(r).padStart(2, '0')} giây`;
}

function copyText(text, showToast, label = 'mã phòng') {
  const val = String(text || '');
  if (!val) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(val).then(
      () => showToast(`📋 Đã sao chép ${label}: ${val}`, 'success'),
      () => showToast(`📋 ${label}: ${val}`, 'info')
    );
  } else {
    showToast(`📋 ${label}: ${val}`, 'info');
  }
}

function renderSlotsChips(slots) {
  if (!Array.isArray(slots) || slots.length === 0) {
    return '<span class="cls-slot-empty">Chưa xếp khung giờ cố định</span>';
  }
  return slots
    .map(
      (s) =>
        `<span class="cls-slot-chip">📅 <strong>${escapeHtml(s.weekday_label || '')}</strong> • ${escapeHtml(s.start_time)}–${escapeHtml(s.end_time)}</span>`
    )
    .join('');
}

/* ==================== Shared Interactive Weekly Schedule Editor Modal ==================== */

function openSlotEditorModal({ title, subtitle, initialSlots = [], allowEmpty = false, customNote = null, onSave, showToast }) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  let slots = (initialSlots || []).map((s) => ({
    weekday: Number(s.weekday),
    start_time: s.start_time || '19:30',
    duration_min: Number(s.duration_min || 45),
  }));

  const close = () => { modalRoot.innerHTML = ''; };

  const paint = () => {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="slot-ed-bg">
        <div class="modal-box cls-slot-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <button type="button" class="modal-close" id="slot-ed-close">×</button>
          <span class="pill pill-sky" style="margin-bottom:6px;">📅 Xếp Thứ &amp; Khung Giờ Học Hàng Tuần (Giờ VN)</span>
          <h2 style="font-size:1.25rem;margin:0 0 4px;">${escapeHtml(title)}</h2>
          ${subtitle ? `<p style="font-size:0.84rem;color:var(--ink-500);margin:0 0 12px;">${escapeHtml(subtitle)}</p>` : ''}

          <div class="cls-slot-adder">
            <label>
              <span>Thứ trong tuần</span>
              <select id="se-wd" class="input">
                ${WEEKDAYS.map((w) => `<option value="${w.id}">${w.label}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>Giờ bắt đầu</span>
              <input id="se-time" type="time" class="input" value="19:30" />
            </label>
            <label>
              <span>Thời lượng</span>
              <select id="se-dur" class="input">
                <option value="30">30 phút</option>
                <option value="45" selected>45 phút</option>
                <option value="60">60 phút</option>
                <option value="90">90 phút</option>
                <option value="120">120 phút</option>
              </select>
            </label>
            <button type="button" class="btn btn-primary btn-sm" id="se-add-btn" style="align-self:end;min-height:42px;">➕ Thêm buổi</button>
          </div>

          <div class="cls-slot-list" id="se-list">
            ${
              slots.length === 0
                ? `<div class="cls-empty-mini">${allowEmpty ? 'Đang dùng lịch chung mặc định của lớp (thêm buổi ở trên để xếp lịch riêng cho tài khoản này).' : 'Chưa có buổi học nào. Hãy chọn Thứ + Giờ ở trên rồi bấm “➕ Thêm buổi”.'}</div>`
                : slots
                    .map((s, idx) => {
                      const wdObj = WEEKDAYS.find((w) => w.id === Number(s.weekday)) || WEEKDAYS[0];
                      return `
                        <div class="cls-slot-row">
                          <span>📅 <strong>${wdObj.label}</strong> • Bắt đầu <strong>${escapeHtml(s.start_time)}</strong> (${s.duration_min} phút)</span>
                          <button type="button" class="btn btn-ghost btn-sm" data-rm-slot="${idx}" style="color:#BE123C;padding:4px 10px;">✕ Xóa</button>
                        </div>`;
                    })
                    .join('')
            }
          </div>

          ${
            customNote !== null
              ? `<label class="cls-note-field">
                   <span>Ghi chú lịch riêng cho tài khoản (tùy chọn)</span>
                   <input id="se-note" type="text" class="input" maxlength="220" value="${escapeHtml(customNote || '')}" placeholder="VD: Học riêng nhóm thứ 2 & thứ 3 cùng Cô Lan" />
                 </label>`
              : ''
          }

          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap;">
            ${allowEmpty ? '<button type="button" class="btn btn-ghost btn-sm" id="se-reset-default">↩️ Dùng lịch chung của lớp</button>' : ''}
            <button type="button" class="btn btn-ghost btn-sm" id="se-cancel">Hủy</button>
            <button type="button" class="btn btn-success btn-sm" id="se-save">💾 Lưu lịch học</button>
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#slot-ed-close')?.addEventListener('click', close);
    modalRoot.querySelector('#se-cancel')?.addEventListener('click', close);
    modalRoot.querySelector('#slot-ed-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'slot-ed-bg') close();
    });

    modalRoot.querySelector('#se-add-btn')?.addEventListener('click', () => {
      const wd = Number(modalRoot.querySelector('#se-wd')?.value || 1);
      const st = String(modalRoot.querySelector('#se-time')?.value || '19:30').trim();
      const dur = Number(modalRoot.querySelector('#se-dur')?.value || 45);
      if (!st) return;
      slots.push({ weekday: wd, start_time: st, duration_min: dur });
      slots.sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
      paint();
    });

    modalRoot.querySelectorAll('[data-rm-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.rmSlot);
        slots.splice(idx, 1);
        paint();
      });
    });

    modalRoot.querySelector('#se-reset-default')?.addEventListener('click', async () => {
      try {
        await onSave([], customNote !== null ? '' : undefined);
        close();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    modalRoot.querySelector('#se-save')?.addEventListener('click', async () => {
      const noteVal = customNote !== null ? (modalRoot.querySelector('#se-note')?.value || '').trim() : undefined;
      try {
        await onSave(slots, noteVal);
        close();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  };

  paint();
}

/* ==================== Live Zoom-Style Classroom Stage Modal ==================== */

function openLiveStageModal(joinData, showToast) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const cls = joinData.classroom || {};
  const room = joinData.room || {};
  const embedUrl = safeHttpsUrl(room.embed_url);
  const launchUrl = safeHttpsUrl(room.launch_url);
  const canEmbed = Boolean(room.can_embed && embedUrl);

  let fallbackTimer = null;
  const close = () => {
    if (fallbackTimer) clearTimeout(fallbackTimer);
    modalRoot.innerHTML = '';
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="live-stage-bg">
      <div class="modal-box cls-stage-modal" role="dialog" aria-modal="true" aria-label="Phòng học trực tuyến ${escapeHtml(cls.name)}">
        <div class="cls-stage-topbar">
          <div class="cls-stage-meta">
            <span class="cls-live-dot-pill"><i class="cls-pulse-dot"></i> ĐANG DẠY TRỰC TIẾP</span>
            <strong>${escapeHtml(cls.name || 'Lớp Học Online')}</strong>
            <span class="cls-stage-teacher">👩‍🏫 ${escapeHtml(cls.teacher_name || 'Cô giáo')}</span>
          </div>
          <div class="cls-stage-actions">
            ${
              room.passcode
                ? `<button type="button" class="btn btn-ghost btn-sm" id="stage-copy-pass">🔑 Mã: ${escapeHtml(room.passcode)}</button>`
                : ''
            }
            ${
              launchUrl
                ? `<a href="${escapeHtml(launchUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">↗️ Mở toàn màn hình</a>`
                : ''
            }
            <button type="button" class="btn btn-coral btn-sm" id="stage-leave-btn">✕ Rời lớp</button>
          </div>
        </div>

        <div class="cls-stage-body">
          ${
            canEmbed
              ? `<div class="cls-iframe-wrap" id="cls-iframe-wrap">
                   <div class="cls-iframe-loading" id="cls-iframe-loading">⏳ Đang kết nối phòng học trực tuyến cùng ${escapeHtml(cls.teacher_name || 'Cô giáo')}...</div>
                   <iframe
                     id="cls-room-iframe"
                     src="${escapeHtml(embedUrl)}"
                     allow="camera; microphone; autoplay; fullscreen; display-capture"
                     allowfullscreen
                     sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                     title="Phòng học trực tuyến ${escapeHtml(cls.name)}"
                   ></iframe>
                 </div>`
              : `<div class="cls-external-launch">
                   <div class="cls-ext-ico">🎥</div>
                   <h3>${escapeHtml(room.provider_label || 'Phòng Học Trực Tuyến')}</h3>
                   <p>Bấm nút bên dưới để mở ngay ứng dụng học trực tuyến cùng <strong>${escapeHtml(cls.teacher_name || 'Cô giáo')}</strong>!</p>
                   ${
                     room.passcode
                       ? `<div class="cls-ext-pass">🔑 Mã phòng (Passcode): <strong>${escapeHtml(room.passcode)}</strong> <button type="button" class="btn btn-ghost btn-sm" id="stage-copy-pass-2">📋 Sao chép</button></div>`
                       : ''
                   }
                   ${
                     launchUrl
                       ? `<a href="${escapeHtml(launchUrl)}" target="_blank" rel="noopener noreferrer" class="app-dl-pill" style="min-height:48px;padding:12px 26px;font-size:1rem;">🚀 Mở Phòng Học Ngay</a>`
                       : '<p style="color:#BE123C;font-weight:800;">Cô giáo chưa gắn link phòng học. Vui lòng báo cô cập nhật nhé!</p>'
                   }
                 </div>`
          }
        </div>

        <div class="cls-stage-foot">
          <span>👤 Học viên: <strong>${escapeHtml(joinData.display_name || '')}</strong> • ✅ Đã tự động điểm danh buổi hôm nay</span>
          ${
            canEmbed && launchUrl
              ? `<span>Không nghe thấy tiếng hoặc muốn mở rộng? <a href="${escapeHtml(launchUrl)}" target="_blank" rel="noopener noreferrer" style="font-weight:900;color:#0284C7;">Mở phòng ở tab mới →</a></span>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  modalRoot.querySelector('#stage-leave-btn')?.addEventListener('click', close);
  modalRoot.querySelector('#live-stage-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'live-stage-bg') close();
  });
  modalRoot.querySelector('#stage-copy-pass')?.addEventListener('click', () => copyText(room.passcode, showToast, 'mã phòng'));
  modalRoot.querySelector('#stage-copy-pass-2')?.addEventListener('click', () => copyText(room.passcode, showToast, 'mã phòng'));

  const iframe = modalRoot.querySelector('#cls-room-iframe');
  const loading = modalRoot.querySelector('#cls-iframe-loading');
  if (iframe && loading) {
    let loaded = false;
    iframe.addEventListener('load', () => {
      loaded = true;
      loading.style.display = 'none';
    });
    fallbackTimer = window.setTimeout(() => {
      if (!loaded && loading) {
        loading.innerHTML = `
          <div style="text-align:center;padding:16px;">
            <p style="margin:0 0 10px;font-weight:800;">Trình duyệt đang giữ màn hình phòng học hơi lâu?</p>
            ${launchUrl ? `<a href="${escapeHtml(launchUrl)}" target="_blank" rel="noopener noreferrer" class="app-dl-pill">🚀 Mở Phòng Học Ở Tab Mới Ngay</a>` : ''}
          </div>`;
      }
    }, 8000);
  }
}

/* ==================== 1. STUDENT / PARENT VIEW: "🎥 Lớp Học Online" ==================== */

export async function mountStudentClassroomView(container, { user, showToast, onBack, onLiveCount }) {
  destroyClassroomTimers();
  const myGen = _mountGen;
  let data = null;
  let serverOffsetMs = 0;

  const load = async (silent = false) => {
    if (myGen !== _mountGen || !container.isConnected) return;
    if (!silent) {
      container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:36px;">⏳ Đang tải lịch học trực tuyến của bé...</div></div>`;
    }
    try {
      const res = await api.getMyClassrooms();
      if (myGen !== _mountGen || !container.isConnected) return;
      data = res;
      if (res.server_now) {
        serverOffsetMs = new Date(res.server_now).getTime() - Date.now();
      }
      if (onLiveCount) onLiveCount(res.live_count || 0);
      paint();
    } catch (err) {
      if (myGen !== _mountGen || !container.isConnected) return;
      if (!silent) {
        container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:32px;color:#BE123C;font-weight:800;">${escapeHtml(err.message)}</div></div>`;
      }
    }
  };

  const paint = () => {
    if (!data) return;
    const classes = data.classes || [];
    const notes = data.notes || [];
    const todayWd = Number(data.today_weekday || 1);

    // Build 7-day weekly timetable grid (Thứ 2 .. Chủ Nhật)
    const byDay = {};
    WEEKDAYS.forEach((w) => { byDay[w.id] = []; });
    classes.forEach((c) => {
      (c.slots || []).forEach((s) => {
        if (byDay[s.weekday]) {
          byDay[s.weekday].push({ ...s, className: c.name, teacherName: c.teacher_name, isLive: c.is_live, classId: c.id });
        }
      });
    });

    container.innerHTML = `
      <div class="container anim-pop cls-student-wrap">
        <div class="cls-hero-banner">
          <div>
            <span class="pill" style="background:rgba(255,255,255,0.22);color:#FFF;border:1.5px solid rgba(255,255,255,0.45);margin-bottom:8px;">
              🎥 PHÒNG HỌC TRỰC TUYẾN KIỂU ZOOM
            </span>
            <h1>Lớp Học Online Của Bé</h1>
            <p>Vào lớp nghe cô giảng trực tiếp đúng lịch hàng tuần, xem điểm danh &amp; lời nhận xét của cô giáo!</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-ghost btn-sm" id="stu-cls-refresh" style="background:rgba(255,255,255,0.92);">🔄 Kiểm tra lớp mở</button>
            ${onBack ? '<button type="button" class="btn btn-sun btn-sm" id="stu-cls-back">🎮 Về trò chơi</button>' : ''}
          </div>
        </div>

        ${
          classes.length === 0
            ? `<div class="panel-card" style="text-align:center;padding:38px 20px;">
                 <div style="font-size:3rem;margin-bottom:8px;">🎒</div>
                 <h2 style="margin:0 0 8px;">Tài khoản chưa được xếp vào lớp học Online nào</h2>
                 <p style="color:var(--ink-500);max-width:520px;margin:0 auto 14px;">
                   Phụ huynh nhắn cho Cô Trang để được xếp lớp &amp; khung giờ học (Thứ 2 – Chủ Nhật) phù hợp nhất với độ tuổi của bé nhé!
                 </p>
               </div>`
            : `<div class="cls-cards-grid">
                 ${classes
                   .map((c) => {
                     const ns = c.next_session;
                     return `
                       <article class="cls-card ${c.is_live ? 'is-live' : ''}">
                         <div class="cls-card-head">
                           <div style="min-width:0;">
                             <span class="cls-status-badge ${c.is_live ? 'live' : 'wait'}">
                               ${c.is_live ? '<i class="cls-pulse-dot"></i> CÔ ĐANG MỞ LỚP' : '⏰ Chờ đến giờ học'}
                             </span>
                             <h3>${escapeHtml(c.name)}</h3>
                             <div class="cls-meta-line">
                               <span>👩‍🏫 <strong>${escapeHtml(c.teacher_name)}</strong></span>
                               <span>📚 ${escapeHtml(c.subject)}</span>
                               <span>👶 ${escapeHtml(c.age_group)}</span>
                             </div>
                           </div>
                           <span class="cls-provider-tag">${PROVIDER_SHORT[c.provider] || '🎥 Trực tuyến'}</span>
                         </div>

                         ${c.description ? `<p class="cls-desc">${escapeHtml(c.description)}</p>` : ''}

                         <div class="cls-slots-box">
                           <div class="cls-slots-head">
                             <span>${c.has_custom_schedule ? '✨ Lịch học riêng của tài khoản này:' : '📅 Lịch học hàng tuần:'}</span>
                             ${
                               ns
                                 ? `<span class="cls-countdown" data-start-iso="${escapeHtml(ns.start_iso)}" data-is-now="${ns.is_now ? '1' : '0'}">${ns.is_now ? '🟢 Đang trong giờ học!' : formatCountdown(ns.starts_in_sec)}</span>`
                                 : ''
                             }
                           </div>
                           <div class="cls-slots-wrap">${renderSlotsChips(c.slots)}</div>
                           ${c.custom_note ? `<div class="cls-custom-note">📌 ${escapeHtml(c.custom_note)}</div>` : ''}
                         </div>

                         <div class="cls-card-foot">
                           ${
                             c.is_live
                               ? `<button type="button" class="cls-join-live-btn" data-join-class="${c.id}">
                                    🔴 Cô đang mở lớp — Vào học ngay!
                                  </button>`
                               : `<button type="button" class="btn btn-ghost" disabled style="width:100%;opacity:0.75;">
                                    ⏳ Chờ ${escapeHtml(c.teacher_name)} mở lớp (${ns ? `${ns.weekday_label} ${ns.start_time}` : 'xem lịch ở trên'})
                                  </button>`
                           }
                         </div>

                         ${
                           c.attendance && c.attendance.length > 0
                             ? `<div class="cls-att-strip">
                                  <span>Điểm danh gần đây:</span>
                                  ${c.attendance
                                    .slice(0, 4)
                                    .map((a) => {
                                      const info = ATT_LABELS[a.status] || ATT_LABELS.present;
                                      return `<span class="cls-att-pill ${info.cls}">${info.icon} ${formatDateVN(a.session_date)} (${info.text})</span>`;
                                    })
                                    .join('')}
                                </div>`
                             : ''
                         }
                       </article>`;
                   })
                   .join('')}
               </div>

               <!-- Weekly Timetable Grid (Thứ 2 .. Chủ Nhật) -->
               <section class="panel-card" style="margin-top:20px;">
                 <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                   <h3 style="margin:0;">🗓️ Thời Khóa Biểu Tuần Của Bé</h3>
                   <span style="font-size:0.8rem;font-weight:800;color:var(--ink-500);">Tự động cập nhật theo giờ Việt Nam (UTC+7)</span>
                 </div>
                 <div class="cls-timetable">
                   ${WEEKDAYS.map((w) => {
                     const items = byDay[w.id] || [];
                     return `
                       <div class="cls-tt-col ${w.id === todayWd ? 'is-today' : ''}">
                         <div class="cls-tt-day">${w.label}${w.id === todayWd ? ' <em>Hôm nay</em>' : ''}</div>
                         <div class="cls-tt-items">
                           ${
                             items.length === 0
                               ? '<span class="cls-tt-off">—</span>'
                               : items
                                   .map(
                                     (it) => `
                                     <div class="cls-tt-item ${it.isLive ? 'is-live' : ''}">
                                       <strong>${escapeHtml(it.start_time)}–${escapeHtml(it.end_time)}</strong>
                                       <span>${escapeHtml(it.className)}</span>
                                       <small>👩‍🏫 ${escapeHtml(it.teacherName)}</small>
                                     </div>`
                                   )
                                   .join('')
                           }
                         </div>
                       </div>`;
                   }).join('')}
                 </div>
               </section>`
        }

        ${
          notes.length > 0
            ? `<section class="panel-card" style="margin-top:20px;">
                 <h3 style="margin:0 0 12px;">💌 Lời Nhận Xét Từ Cô Giáo</h3>
                 <div class="cls-notes-list">
                   ${notes
                     .map(
                       (n) => `
                       <div class="cls-note-item">
                         <div class="cls-note-meta">
                           <strong>👩‍🏫 ${escapeHtml(n.author_name || 'Cô giáo')}</strong>
                           <span>• ${escapeHtml(n.class_name || '')} • ${formatDateVN(n.created_at)}</span>
                         </div>
                         <p>${escapeHtml(n.note)}</p>
                       </div>`
                     )
                     .join('')}
                 </div>
               </section>`
            : ''
        }
      </div>
    `;

    container.querySelector('#stu-cls-refresh')?.addEventListener('click', () => {
      sound.playTap();
      load(false);
    });
    container.querySelector('#stu-cls-back')?.addEventListener('click', () => {
      sound.playTap();
      destroyClassroomTimers();
      onBack();
    });

    container.querySelectorAll('[data-join-class]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.joinClass);
        sound.playTap();
        btn.disabled = true;
        const orig = btn.textContent;
        btn.textContent = '⏳ Đang mở phòng học...';
        try {
          const joinRes = await api.joinClassroom(cid);
          openLiveStageModal(joinRes, showToast);
          load(true);
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = orig;
        }
      });
    });
  };

  await load(false);
  if (myGen !== _mountGen || !container.isConnected) return;

  // Live countdown ticker (uses server clock offset so wrong device clocks never break it)
  registerInterval(() => {
    if (!container.isConnected) return;
    const nowMs = Date.now() + serverOffsetMs;
    container.querySelectorAll('.cls-countdown').forEach((el) => {
      if (el.dataset.isNow === '1') return;
      const iso = el.dataset.startIso;
      if (!iso) return;
      const sec = Math.max(0, Math.floor((new Date(iso).getTime() - nowMs) / 1000));
      el.textContent = formatCountdown(sec);
    });
  }, 1000, myGen);

  // Auto-poll live class status every 15s (stops when modal open or tab hidden)
  registerInterval(() => {
    if (!container.isConnected || document.hidden) return;
    if (document.getElementById('live-stage-bg')) return;
    load(true);
  }, 15000, myGen);
}

/* ==================== 2. TEACHER WORKSPACE: "👩‍🏫 Phòng Quản Lý Giáo Viên" ==================== */

export async function mountTeacherWorkspaceView(container, { user, showToast }) {
  destroyClassroomTimers();
  const myGen = _mountGen;
  let listData = { classes: [] };
  let selectedClassId = null;
  let detailData = null;

  const loadList = async () => {
    if (myGen !== _mountGen || !container.isConnected) return;
    container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:36px;">⏳ Đang mở Phòng Quản Lý Lớp Học...</div></div>`;
    try {
      listData = await api.teacherListClasses();
      if (myGen !== _mountGen || !container.isConnected) return;
      const classes = listData.classes || [];
      if (!selectedClassId || !classes.some((c) => c.id === selectedClassId)) {
        selectedClassId = classes[0]?.id || null;
      }
      if (selectedClassId) {
        detailData = await api.teacherGetClass(selectedClassId);
        if (myGen !== _mountGen || !container.isConnected) return;
      } else {
        detailData = null;
      }
      paint();
    } catch (err) {
      if (myGen !== _mountGen || !container.isConnected) return;
      container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:32px;color:#BE123C;font-weight:800;">${escapeHtml(err.message)}</div></div>`;
    }
  };

  const loadDetail = async (cid) => {
    selectedClassId = cid;
    try {
      detailData = await api.teacherGetClass(cid);
      paint();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const paint = () => {
    const classes = listData.classes || [];
    const cls = detailData?.classroom || null;
    const hostRoom = detailData?.host_room || null;
    const roster = detailData?.roster || [];
    const isAdmin = user?.role === 'admin';

    container.innerHTML = `
      <div class="container anim-pop cls-teacher-wrap">
        <div class="cls-teacher-hero">
          <div>
            <span class="pill" style="background:rgba(255,255,255,0.22);color:#FFF;border:1.5px solid rgba(255,255,255,0.45);margin-bottom:6px;">
              ${isAdmin ? '👑 QUẢN TRỊ CHÍNH • CHẾ ĐỘ GIẢNG DẠY' : '👩‍🏫 PHÒNG GIÁO VIÊN • PHÂN QUYỀN LỚP HỌC RIÊNG'}
            </span>
            <h1>Xin chào ${escapeHtml(user?.full_name || 'Cô giáo')}!</h1>
            <p>${isAdmin ? 'Mở lớp dạy trực tuyến, điểm danh & nhận xét học viên ngay tại đây.' : 'Quản lý các lớp học được phân công, mở/đóng phòng giảng dạy trực tuyến, xếp lịch & điểm danh học viên của bạn.'}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="tch-refresh-btn" style="background:rgba(255,255,255,0.92);">🔄 Làm mới</button>
        </div>

        ${
          classes.length === 0
            ? `<div class="panel-card" style="text-align:center;padding:38px 20px;">
                 <div style="font-size:3rem;margin-bottom:8px;">👩‍🏫</div>
                 <h3>Chưa có lớp học nào được phân công cho bạn</h3>
                 <p style="color:var(--ink-500);">Vui lòng liên hệ Quản trị viên chính để tạo lớp và gán học viên cho tài khoản giáo viên của bạn.</p>
               </div>`
            : `<div class="cls-teacher-tabs">
                 ${classes
                   .map(
                     (c) => `
                     <button type="button" class="cls-tch-tab ${c.id === selectedClassId ? 'is-active' : ''}" data-select-cls="${c.id}">
                       ${c.is_live ? '<i class="cls-pulse-dot"></i>' : '📚'}
                       <span>${escapeHtml(c.name)}</span>
                       <em class="cls-tch-cnt">${c.students_count} bé</em>
                     </button>`
                   )
                   .join('')}
               </div>

               ${
                 cls
                   ? `<div class="cls-teacher-grid">
                        <!-- Left: Live Broadcast Control + Room Config -->
                        <div class="panel-card cls-live-control-card ${cls.is_live ? 'is-live' : ''}">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                            <div>
                              <span class="cls-status-badge ${cls.is_live ? 'live' : 'wait'}">
                                ${cls.is_live ? '<i class="cls-pulse-dot"></i> PHÒNG ĐANG MỞ — HỌC VIÊN VÀO ĐƯỢC' : '⚪ Phòng đang đóng'}
                              </span>
                              <h2 style="margin:6px 0 2px;font-size:1.3rem;">${escapeHtml(cls.name)}</h2>
                              <div class="cls-meta-line"><span>📚 ${escapeHtml(cls.subject)}</span><span>👶 ${escapeHtml(cls.age_group)}</span></div>
                            </div>
                          </div>

                          <div class="cls-slots-wrap" style="margin:10px 0 14px;">${renderSlotsChips(cls.slots)}</div>

                          <div class="cls-live-actions">
                            ${
                              cls.is_live
                                ? `<a href="${escapeHtml(safeHttpsUrl(hostRoom?.launch_url) || '#')}" target="_blank" rel="noopener noreferrer" class="app-dl-pill" style="flex:1;min-height:46px;font-size:0.96rem;">
                                     🎥 Mở Phòng Giảng Dạy (Cô Giáo)
                                   </a>
                                   <button type="button" class="btn btn-coral" id="tch-close-live-btn" style="min-height:46px;">⏹️ Kết Thúc Buổi Học</button>`
                                : `<button type="button" class="cls-open-live-btn" id="tch-open-live-btn">
                                     🔴 Bắt Đầu Dạy Trực Tiếp (Mở Phòng Ngay)
                                   </button>`
                            }
                          </div>

                          ${
                            cls.is_live && hostRoom?.passcode
                              ? `<div class="cls-live-info-strip">
                                   <span>🔑 Mã phòng phiên này: <strong>${escapeHtml(hostRoom.passcode)}</strong></span>
                                   <button type="button" class="btn btn-ghost btn-sm" id="tch-copy-pass">📋 Sao chép</button>
                                 </div>`
                              : ''
                          }

                          <details class="cls-room-config" ${!cls.is_live ? 'open' : ''}>
                            <summary>⚙️ Cấu hình phòng Video (Zoom / Google Meet / Phòng Tương Tác Trực Tiếp)</summary>
                            <form id="tch-room-form" class="cls-room-form">
                              <label>
                                <span>Hình thức phòng học</span>
                                <select name="provider" class="input" id="tch-prov-sel">
                                  ${PROVIDER_OPTIONS.map((po) => `<option value="${po.id}" ${cls.provider === po.id ? 'selected' : ''}>${po.label}</option>`).join('')}
                                </select>
                              </label>
                              <label id="tch-ext-url-wrap" style="display:${['zoom', 'meet', 'link', 'jitsi'].includes(cls.provider) ? 'block' : 'none'};">
                                <span>Đường dẫn phòng học (https://...)</span>
                                <input name="external_url" type="url" class="input" value="${escapeHtml(cls.external_url || '')}" placeholder="https://zoom.us/j/... hoặc https://meet.google.com/..." />
                              </label>
                              <label>
                                <span>Mã phòng / Passcode (tùy chọn)</span>
                                <input name="passcode" type="text" class="input" maxlength="24" value="${escapeHtml(cls.passcode || '')}" placeholder="VD: 123456" />
                              </label>
                              <button type="submit" class="btn btn-primary btn-sm">💾 Lưu cấu hình phòng</button>
                            </form>
                          </details>
                        </div>

                        <!-- Right: Student Roster (Scoped & Privacy-Safe — No Email/Phone) -->
                        <div class="panel-card">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                            <h3 style="margin:0;">👧 Danh Sách Học Viên Lớp Này (${roster.length})</h3>
                            <span style="font-size:0.78rem;font-weight:800;color:var(--ink-500);">📅 Hôm nay: ${formatDateVN(detailData?.today_vn)}</span>
                          </div>

                          ${
                            roster.length === 0
                              ? '<div class="cls-empty-mini">Lớp chưa có học viên. Quản trị viên chính sẽ xếp học viên vào lớp này.</div>'
                              : `<div class="cls-roster-list">
                                   ${roster
                                     .map((st) => {
                                       const att = st.today_attendance?.status || '';
                                       return `
                                         <div class="cls-roster-card">
                                           <div class="cls-roster-top">
                                             <div>
                                               <strong>${escapeHtml(st.full_name)}</strong>
                                               <span class="cls-child-sub">👶 ${escapeHtml(st.children_summary)}</span>
                                             </div>
                                             <button type="button" class="btn btn-ghost btn-sm" data-edit-stu-slot="${st.user_id}">
                                               📅 ${st.has_override ? 'Sửa lịch riêng ✨' : 'Đổi lịch riêng'}
                                             </button>
                                           </div>

                                           <div class="cls-slots-wrap" style="margin:6px 0;">${renderSlotsChips(st.slots)}</div>
                                           ${st.custom_note ? `<div class="cls-custom-note">📌 ${escapeHtml(st.custom_note)}</div>` : ''}

                                           <div class="cls-att-row">
                                             <span style="font-size:0.75rem;font-weight:800;color:var(--ink-500);">Điểm danh:</span>
                                             ${Object.entries(ATT_LABELS)
                                               .map(
                                                 ([code, meta]) => `
                                                 <button type="button" class="cls-att-btn ${att === code ? 'is-active ' + meta.cls : ''}" data-att-uid="${st.user_id}" data-att-st="${code}">
                                                   ${meta.icon} ${meta.text}
                                                 </button>`
                                               )
                                               .join('')}
                                           </div>

                                           <form class="cls-note-form" data-note-uid="${st.user_id}">
                                             <input type="text" name="note" class="input" maxlength="500" placeholder="Gửi nhận xét buổi học cho phụ huynh bé..." required />
                                             <button type="submit" class="btn btn-primary btn-sm">💌 Gửi</button>
                                           </form>

                                           ${
                                             st.recent_notes && st.recent_notes.length > 0
                                               ? `<div class="cls-mini-notes">
                                                    ${st.recent_notes
                                                      .slice(0, 2)
                                                      .map((n) => `<div>💬 <span>${escapeHtml(n.note)}</span> <small>(${formatDateVN(n.created_at)})</small></div>`)
                                                      .join('')}
                                                  </div>`
                                               : ''
                                           }
                                         </div>`;
                                     })
                                     .join('')}
                                 </div>`
                          }
                        </div>
                      </div>`
                   : ''
               }`
        }
      </div>
    `;

    container.querySelector('#tch-refresh-btn')?.addEventListener('click', () => {
      sound.playTap();
      loadList();
    });
    container.querySelectorAll('[data-select-cls]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        loadDetail(Number(btn.dataset.selectCls));
      });
    });

    container.querySelector('#tch-open-live-btn')?.addEventListener('click', async () => {
      sound.playTap();
      try {
        detailData = await api.teacherSetLive(cls.id, 'open');
        listData = await api.teacherListClasses();
        paint();
        showToast('🔴 Đã mở lớp học trực tuyến! Học viên trong lớp đã thấy nút vào học ngay!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelector('#tch-close-live-btn')?.addEventListener('click', async () => {
      sound.playTap();
      try {
        detailData = await api.teacherSetLive(cls.id, 'close');
        listData = await api.teacherListClasses();
        paint();
        showToast('⏹️ Đã kết thúc buổi học trực tuyến.', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelector('#tch-copy-pass')?.addEventListener('click', () =>
      copyText(hostRoom?.passcode, showToast, 'mã phòng')
    );

    const provSel = container.querySelector('#tch-prov-sel');
    const urlWrap = container.querySelector('#tch-ext-url-wrap');
    provSel?.addEventListener('change', () => {
      if (urlWrap) {
        urlWrap.style.display = ['zoom', 'meet', 'link', 'jitsi'].includes(provSel.value) ? 'block' : 'none';
      }
    });

    container.querySelector('#tch-room-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        detailData = await api.teacherUpdateRoom(cls.id, {
          provider: String(fd.get('provider') || 'vdo_room'),
          external_url: String(fd.get('external_url') || '').trim(),
          passcode: String(fd.get('passcode') || '').trim(),
        });
        listData = await api.teacherListClasses();
        paint();
        showToast('💾 Đã lưu cấu hình phòng học!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-att-uid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        sound.playTap();
        const uid = Number(btn.dataset.attUid);
        const st = btn.dataset.attSt;
        try {
          await api.teacherMarkAttendance(cls.id, { user_id: uid, status: st });
          detailData = await api.teacherGetClass(cls.id);
          paint();
          showToast('✅ Đã lưu điểm danh!', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-note-uid]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const uid = Number(form.dataset.noteUid);
        const noteText = String(new FormData(form).get('note') || '').trim();
        if (!noteText) return;
        try {
          await api.teacherAddNote(cls.id, { user_id: uid, note: noteText, visible_to_parent: true });
          detailData = await api.teacherGetClass(cls.id);
          paint();
          showToast('💌 Đã gửi nhận xét tới phụ huynh!', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-edit-stu-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = Number(btn.dataset.editStuSlot);
        const st = roster.find((r) => r.user_id === uid);
        if (!st) return;
        openSlotEditorModal({
          title: `Xếp lịch riêng: ${st.full_name}`,
          subtitle: `Lớp: ${cls.name} • Chọn Thứ & Khung giờ riêng cho tài khoản này (hoặc đặt lại dùng lịch chung của lớp).`,
          initialSlots: st.has_override ? st.slots : [],
          allowEmpty: true,
          customNote: st.custom_note || '',
          showToast,
          onSave: async (newSlots, customNote) => {
            await api.setStudentSchedule(cls.id, uid, { slots: newSlots, custom_note: customNote });
            detailData = await api.teacherGetClass(cls.id);
            paint();
            showToast('📅 Đã lưu lịch học riêng cho học viên!', 'success');
          },
        });
      });
    });
  };

  await loadList();
  if (myGen !== _mountGen || !container.isConnected) return;

  // Heartbeat every 30s while teacher's selected class is live
  registerInterval(() => {
    if (!container.isConnected) return;
    if (detailData?.classroom?.is_live) {
      api.teacherHeartbeat(detailData.classroom.id).catch(() => {});
    }
  }, 30000, myGen);
}

/* ==================== 3. SUPER ADMIN STUDIO TAB: "🎥 Lớp Online & Giáo Viên" ==================== */

export async function mountAdminClassroomTab(container, { showToast }) {
  let data = null;
  let newClassSlots = [
    { weekday: 1, start_time: '19:30', duration_min: 45 },
    { weekday: 3, start_time: '19:30', duration_min: 45 },
  ];
  let createdTeacherCreds = null;

  const load = async () => {
    container.innerHTML = `<div class="panel-card" style="text-align:center;padding:28px;">⏳ Đang tải hệ thống Lớp Học Online &amp; Giáo Viên...</div>`;
    try {
      data = await api.adminListClasses();
      paint();
    } catch (err) {
      container.innerHTML = `<div class="panel-card" style="color:#BE123C;font-weight:800;">${escapeHtml(err.message)}</div>`;
    }
  };

  const paint = () => {
    if (!data) return;
    const teachers = data.teachers || [];
    const activeTeachers = teachers.filter((t) => !t.is_locked);
    const classes = data.classes || [];
    const candidates = data.student_candidates || [];

    container.innerHTML = `
      <div class="cls-admin-wrap">
        <!-- SECTION A: Teacher Account & RBAC Management -->
        <section class="panel-card" style="margin-bottom:18px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
            <div>
              <span class="pill pill-plum" style="margin-bottom:4px;">👩‍🏫 PHÂN QUYỀN GIÁO VIÊN ĐỘC LẬP</span>
              <h3 style="margin:0;">Quản Lý Tài Khoản Giáo Viên (${teachers.filter((t) => !t.is_super_admin).length} cô/thầy)</h3>
              <p style="font-size:0.84rem;color:var(--ink-500);margin:4px 0 0;">
                Giáo viên đăng nhập bằng tài khoản riêng chỉ được quản lý <strong>lớp học &amp; học sinh do mình dạy</strong> — tuyệt đối không xem hay chỉnh sửa được giá gói, ảnh bìa, tiền hay cài đặt hệ thống của Quản trị chính!
              </p>
            </div>
          </div>

          ${
            createdTeacherCreds
              ? `<div class="cls-cred-alert">
                   <div>
                     <strong>🎉 Đã tạo tài khoản Giáo viên mới!</strong>
                     <div>Email: <code>${escapeHtml(createdTeacherCreds.email)}</code> • Mật khẩu: <code>${escapeHtml(createdTeacherCreds.password)}</code></div>
                   </div>
                   <button type="button" class="btn btn-primary btn-sm" id="adm-copy-tcred">📋 Sao chép tài khoản</button>
                 </div>`
              : ''
          }

          <form id="adm-create-teacher-form" class="cls-form-grid">
            <input name="full_name" class="input" placeholder="Họ tên giáo viên (VD: Cô Lan Anh)" required maxlength="100" />
            <input name="email" type="email" class="input" placeholder="Email đăng nhập (VD: colan@vuihoccungcon.ap.vn)" required maxlength="120" />
            <input name="phone" class="input" placeholder="Số điện thoại / Zalo" maxlength="32" />
            <input name="specialty" class="input" placeholder="Chuyên môn (VD: Tiếng Anh, Toán mầm non)" maxlength="200" />
            <input name="password" type="text" class="input" placeholder="Mật khẩu (bỏ trống để tự tạo)" maxlength="100" />
            <button type="submit" class="btn btn-success btn-sm" style="min-height:42px;">➕ Tạo tài khoản Giáo Viên</button>
          </form>

          <div class="cls-teacher-list">
            ${teachers
              .map(
                (t) => `
                <div class="cls-teacher-row ${t.is_locked ? 'is-locked' : ''}">
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong>${escapeHtml(t.full_name)}</strong>
                      ${
                        t.is_super_admin
                          ? '<span class="pill pill-plum">👑 Quản trị chính (Toàn quyền)</span>'
                          : t.is_locked
                          ? '<span class="pill" style="background:#FFE4E6;color:#BE123C;">🔒 Đang khóa</span>'
                          : '<span class="pill pill-mint">👩‍🏫 Giáo viên (Chỉ quản lý lớp mình)</span>'
                      }
                    </div>
                    <div class="cls-meta-line" style="margin-top:4px;">
                      <span>📧 ${escapeHtml(t.email)}</span>
                      ${t.phone ? `<span>📞 ${escapeHtml(t.phone)}</span>` : ''}
                      ${t.admin_note ? `<span>🏷️ ${escapeHtml(t.admin_note)}</span>` : ''}
                      <span>📚 ${t.classes_count || 0} lớp • 👧 ${t.students_count || 0} học viên</span>
                    </div>
                  </div>
                  ${
                    !t.is_super_admin
                      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
                           <button type="button" class="btn btn-ghost btn-sm" data-reset-tpw="${t.id}" data-tname="${escapeHtml(t.full_name)}">🔑 Đổi MK</button>
                           <button type="button" class="btn ${t.is_locked ? 'btn-success' : 'btn-coral'} btn-sm" data-toggle-tlock="${t.id}" data-locked="${t.is_locked ? '1' : '0'}">
                             ${t.is_locked ? '🔓 Mở quyền' : '🔒 Khóa'}
                           </button>
                         </div>`
                      : ''
                  }
                </div>`
              )
              .join('')}
          </div>
        </section>

        <!-- SECTION B: Create Online Class + Assign Teacher & Weekly Slots -->
        <section class="panel-card" style="margin-bottom:18px;">
          <h3 style="margin:0 0 10px;">🎥 Tạo Lớp Học Online Mới &amp; Phân Công Giáo Viên</h3>
          <form id="adm-create-class-form" class="cls-form-grid">
            <input name="name" class="input" placeholder="Tên lớp (VD: Lớp Toán Tư Duy Nhóm T2-T4)" required maxlength="120" />
            <select name="teacher_id" class="input" required>
              ${activeTeachers
                .map(
                  (t) =>
                    `<option value="${t.id}">${escapeHtml(t.full_name)} (${t.is_super_admin ? 'Quản trị chính' : 'Giáo viên'})</option>`
                )
                .join('')}
            </select>
            <input name="subject" class="input" placeholder="Môn học (VD: Toán tư duy / Tiếng Anh)" value="Toán tư duy &amp; Ngôn ngữ" maxlength="80" />
            <input name="age_group" class="input" placeholder="Độ tuổi (VD: 4–5 tuổi)" value="3–5 tuổi" maxlength="40" />
            <select name="provider" class="input" id="adm-new-prov">
              ${PROVIDER_OPTIONS.map((po) => `<option value="${po.id}">${po.label}</option>`).join('')}
            </select>
            <input name="passcode" class="input" placeholder="Mã phòng (bỏ trống để tự tạo 6 số)" maxlength="24" />
            <input name="external_url" id="adm-new-ext-url" type="url" class="input" style="grid-column:1 / -1;display:none;" placeholder="Dán đường dẫn phòng Zoom / Google Meet (https://...)" />
            <div style="grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:14px;background:#F8FAFC;border:1.5px solid #E2E8F0;">
              <div>
                <div style="font-size:0.8rem;font-weight:900;color:#334155;margin-bottom:4px;">📅 Lịch học mặc định của lớp:</div>
                <div class="cls-slots-wrap" id="adm-new-slots-preview">${renderSlotsChips(
                  newClassSlots.map((s) => ({
                    ...s,
                    weekday_label: (WEEKDAYS.find((w) => w.id === s.weekday) || WEEKDAYS[0]).label,
                    end_time: (() => {
                      const [hh, mm] = s.start_time.split(':').map(Number);
                      const tot = hh * 60 + mm + s.duration_min;
                      return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
                    })(),
                  }))
                )}</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-ghost btn-sm" id="adm-edit-new-slots">✏️ Chỉnh Thứ &amp; Giờ</button>
                <button type="submit" class="btn btn-primary btn-sm">✨ Tạo Lớp Online</button>
              </div>
            </div>
          </form>
        </section>

        <!-- SECTION C: All Classes, Live Toggle, Student Enrollment & Per-Account Schedule -->
        <section class="panel-card">
          <h3 style="margin:0 0 12px;">📋 Danh Sách Lớp Học &amp; Xếp Lịch Theo Từng Tài Khoản Học Viên (${classes.length})</h3>
          <div class="cls-admin-list">
            ${classes
              .map(
                (c) => `
                <article class="cls-admin-card ${c.status === 'archived' ? 'is-archived' : ''} ${c.is_live ? 'is-live' : ''}">
                  <div class="cls-admin-card-head">
                    <div>
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span class="cls-status-badge ${c.is_live ? 'live' : 'wait'}">
                          ${c.is_live ? '<i class="cls-pulse-dot"></i> ĐANG DẠY TRỰC TIẾP' : c.status === 'archived' ? '📦 Đã lưu trữ' : '⚪ Đang hoạt động'}
                        </span>
                        <span class="cls-provider-tag">${PROVIDER_SHORT[c.provider] || '🎥 Trực tuyến'}</span>
                      </div>
                      <h4 style="margin:6px 0 2px;font-size:1.12rem;">${escapeHtml(c.name)}</h4>
                      <div class="cls-meta-line">
                        <span>👩‍🏫 Phụ trách: <strong>${escapeHtml(c.teacher_name)}</strong></span>
                        <span>📚 ${escapeHtml(c.subject)}</span>
                        <span>👧 ${c.students_count} học viên</span>
                        ${c.passcode ? `<span>🔑 Mã phòng: <strong>${escapeHtml(c.passcode)}</strong></span>` : ''}
                      </div>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${
                        c.status === 'active'
                          ? `<button type="button" class="btn ${c.is_live ? 'btn-coral' : 'btn-success'} btn-sm" data-adm-live="${c.id}" data-live-act="${c.is_live ? 'close' : 'open'}">
                               ${c.is_live ? '⏹️ Đóng lớp' : '🔴 Mở lớp'}
                             </button>
                             <button type="button" class="btn btn-ghost btn-sm" data-adm-cls-slots="${c.id}">📅 Lịch lớp</button>
                             <button type="button" class="btn btn-ghost btn-sm" data-adm-reassign="${c.id}">👩‍🏫 Đổi cô</button>
                             <button type="button" class="btn btn-ghost btn-sm" data-adm-archive="${c.id}" style="color:#BE123C;">🗑️ Lưu trữ</button>`
                          : ''
                      }
                    </div>
                  </div>

                  <div class="cls-slots-wrap" style="margin:8px 0 12px;">${renderSlotsChips(c.slots)}</div>

                  ${
                    c.status === 'active'
                      ? `<form class="cls-enroll-bar" data-enroll-cls="${c.id}">
                           <select name="user_id" class="input" required>
                             <option value="">— Chọn tài khoản học viên để xếp vào lớp này —</option>
                             ${candidates
                               .map(
                                 (u) =>
                                   `<option value="${u.id}">${escapeHtml(u.full_name)} (${escapeHtml(u.email)})${u.children_summary ? ' • Bé: ' + escapeHtml(u.children_summary) : ''}</option>`
                               )
                               .join('')}
                           </select>
                           <button type="submit" class="btn btn-primary btn-sm" style="white-space:nowrap;">➕ Xếp vào lớp</button>
                         </form>`
                      : ''
                  }

                  <div class="cls-enr-list">
                    ${
                      (c.roster || []).length === 0
                        ? '<div class="cls-empty-mini">Chưa có học viên nào được xếp vào lớp này.</div>'
                        : c.roster
                            .map(
                              (st) => `
                              <div class="cls-enr-row">
                                <div style="min-width:0;">
                                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                    <strong>${escapeHtml(st.full_name)}</strong>
                                    <span style="font-size:0.76rem;color:var(--ink-500);">${escapeHtml(st.email)}</span>
                                    ${st.children_summary ? `<span class="cls-child-sub">👶 ${escapeHtml(st.children_summary)}</span>` : ''}
                                    ${st.has_override ? '<span class="pill pill-sun" style="font-size:0.7rem;padding:2px 8px;">✨ Lịch riêng</span>' : ''}
                                  </div>
                                  <div class="cls-slots-wrap" style="margin-top:5px;">${renderSlotsChips(st.slots)}</div>
                                </div>
                                <div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;">
                                  <button type="button" class="btn btn-ghost btn-sm" data-adm-stu-slot="${c.id}:${st.user_id}">📅 Xếp Thứ/Giờ riêng</button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-adm-rm-stu="${c.id}:${st.user_id}" style="color:#BE123C;">✕ Gỡ</button>
                                </div>
                              </div>`
                            )
                            .join('')
                    }
                  </div>
                </article>`
              )
              .join('')}
          </div>
        </section>
      </div>
    `;

    // Bind Admin actions
    container.querySelector('#adm-copy-tcred')?.addEventListener('click', () => {
      if (!createdTeacherCreds) return;
      copyText(
        `Tài khoản Giáo viên Vuihoccungcon\nLink: ${window.location.origin}\nEmail: ${createdTeacherCreds.email}\nMật khẩu: ${createdTeacherCreds.password}`,
        showToast,
        'thông tin đăng nhập giáo viên'
      );
    });

    container.querySelector('#adm-create-teacher-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        const res = await api.adminCreateTeacher({
          full_name: String(fd.get('full_name') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          specialty: String(fd.get('specialty') || '').trim(),
          password: String(fd.get('password') || '').trim(),
        });
        createdTeacherCreds = { email: res.teacher?.email, password: res.temp_password };
        showToast(`🎉 Đã tạo tài khoản Giáo viên ${res.teacher?.full_name}!`, 'success');
        await load();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-toggle-tlock]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = Number(btn.dataset.toggleTlock);
        const locked = btn.dataset.locked === '1';
        try {
          await api.adminUpdateTeacher(tid, { action: locked ? 'unlock' : 'lock' });
          showToast(locked ? '🔓 Đã mở lại quyền giáo viên!' : '🔒 Đã khóa tài khoản & đóng phòng dạy của giáo viên!', 'info');
          await load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-reset-tpw]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = Number(btn.dataset.resetTpw);
        const tname = btn.dataset.tname || 'Giáo viên';
        const npw = window.prompt(`Nhập mật khẩu mới (tối thiểu 6 ký tự) cho ${tname}:`);
        if (!npw) return;
        try {
          await api.adminUpdateTeacher(tid, { new_password: npw.trim() });
          showToast(`🔑 Đã đổi mật khẩu cho ${tname}!`, 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    const newProvSel = container.querySelector('#adm-new-prov');
    const newExtUrl = container.querySelector('#adm-new-ext-url');
    newProvSel?.addEventListener('change', () => {
      if (newExtUrl) {
        newExtUrl.style.display = ['zoom', 'meet', 'link', 'jitsi'].includes(newProvSel.value) ? 'block' : 'none';
      }
    });

    container.querySelector('#adm-edit-new-slots')?.addEventListener('click', () => {
      openSlotEditorModal({
        title: 'Chọn Thứ & Khung Giờ Cho Lớp Mới',
        subtitle: 'Thêm các buổi học cố định hàng tuần của lớp (VD: Thứ 2 & Thứ 4 lúc 19:30).',
        initialSlots: newClassSlots,
        allowEmpty: false,
        showToast,
        onSave: async (slots) => {
          newClassSlots = slots;
          paint();
        },
      });
    });

    container.querySelector('#adm-create-class-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        await api.adminCreateClass({
          name: String(fd.get('name') || '').trim(),
          teacher_id: Number(fd.get('teacher_id')),
          subject: String(fd.get('subject') || '').trim(),
          age_group: String(fd.get('age_group') || '').trim(),
          provider: String(fd.get('provider') || 'vdo_room'),
          external_url: String(fd.get('external_url') || '').trim(),
          passcode: String(fd.get('passcode') || '').trim(),
          slots: newClassSlots,
        });
        showToast('✨ Đã tạo Lớp Học Online mới!', 'success');
        await load();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-adm-live]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.admLive);
        const act = btn.dataset.liveAct;
        try {
          const detail = await api.teacherSetLive(cid, act);
          showToast(act === 'open' ? '🔴 Đã mở phòng học trực tuyến!' : '⏹️ Đã đóng phòng học!', 'success');
          if (act === 'open' && detail?.host_room?.launch_url) {
            const url = safeHttpsUrl(detail.host_room.launch_url);
            if (url) window.open(url, '_blank', 'noopener,noreferrer');
          }
          await load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-adm-cls-slots]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = Number(btn.dataset.admClsSlots);
        const cls = classes.find((x) => x.id === cid);
        if (!cls) return;
        openSlotEditorModal({
          title: `Chỉnh lịch chung: ${cls.name}`,
          subtitle: 'Áp dụng cho tất cả học viên trong lớp không có lịch riêng.',
          initialSlots: cls.slots,
          allowEmpty: false,
          showToast,
          onSave: async (slots) => {
            await api.adminUpdateClass(cid, { slots });
            showToast('📅 Đã cập nhật lịch học chung của lớp!', 'success');
            await load();
          },
        });
      });
    });

    container.querySelectorAll('[data-adm-reassign]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.admReassign);
        const cls = classes.find((x) => x.id === cid);
        if (!cls || activeTeachers.length === 0) return;
        const listStr = activeTeachers.map((t, i) => `${i + 1}. ${t.full_name} (${t.email})`).join('\n');
        const choice = window.prompt(`Chọn số thứ tự giáo viên mới cho lớp "${cls.name}":\n${listStr}`);
        const idx = Number(choice) - 1;
        if (Number.isNaN(idx) || idx < 0 || idx >= activeTeachers.length) return;
        try {
          await api.adminUpdateClass(cid, { teacher_id: activeTeachers[idx].id });
          showToast(`👩‍🏫 Đã chuyển lớp sang ${activeTeachers[idx].full_name}!`, 'success');
          await load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-adm-archive]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.admArchive);
        if (!window.confirm('Lưu trữ lớp học này? (Phòng đang live sẽ tự đóng)')) return;
        try {
          await api.adminArchiveClass(cid);
          showToast('📦 Đã lưu trữ lớp học.', 'info');
          await load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-enroll-cls]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cid = Number(form.dataset.enrollCls);
        const uid = Number(new FormData(form).get('user_id'));
        if (!uid) return;
        try {
          await api.adminEnrollStudent(cid, { user_id: uid });
          showToast('✅ Đã xếp học viên vào lớp!', 'success');
          await load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-adm-stu-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [cidStr, uidStr] = String(btn.dataset.admStuSlot).split(':');
        const cid = Number(cidStr);
        const uid = Number(uidStr);
        const cls = classes.find((x) => x.id === cid);
        const st = cls?.roster?.find((r) => r.user_id === uid);
        if (!cls || !st) return;
        openSlotEditorModal({
          title: `Xếp Thứ & Khung Giờ Riêng: ${st.full_name}`,
          subtitle: `Lớp: ${cls.name} • VD: xếp riêng tài khoản này học Thứ 2 & Thứ 3 lúc 19:00–19:45.`,
          initialSlots: st.has_override ? st.slots : [],
          allowEmpty: true,
          customNote: st.custom_note || '',
          showToast,
          onSave: async (slots, customNote) => {
            await api.setStudentSchedule(cid, uid, { slots, custom_note: customNote });
            showToast('📅 Đã lưu lịch học riêng cho tài khoản học viên!', 'success');
            await load();
          },
        });
      });
    });

    container.querySelectorAll('[data-adm-rm-stu]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [cidStr, uidStr] = String(btn.dataset.admRmStu).split(':');
        if (!window.confirm('Gỡ tài khoản học viên này khỏi lớp?')) return;
        try {
          await api.adminRemoveStudent(Number(cidStr), Number(uidStr));
          showToast('Đã gỡ học viên khỏi lớp.', 'info');
          await load();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  };

  await load();
}
