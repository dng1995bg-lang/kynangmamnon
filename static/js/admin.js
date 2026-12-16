/**
 * Self-Serve Pro Admin Studio — Vuihoccungcon v7 (7 Tabs):
 *  1. 👥 Học Viên, Điểm & Ảnh Riêng
 *  2. 💳 Đơn Hàng, Bảng Giá Live (Đồng Bộ Trong/Ngoài), Quyền Lợi & Khuyến Mãi
 *  3. 🏦 Ngân Hàng, Zalo & Tự Động
 *  4. 🎨 Trang Bìa, Màu Sắc & Giao Diện
 *  5. 🏅 Phiếu Bé Ngoan & Điểm Thưởng
 *  6. 📅 Sự Kiện, Thông Báo & Ảnh 16 Thế Giới
 *  7. ⚙️ Hiển Thị, Thời Gian Học An Toàn & Sao Lưu / Hoàn Tác JSON
 */

import { api } from './api.js';
import {
  buildRenewalReminderText,
  buildZaloLink,
  openCreateCustomerModal,
  openCustomerCrmModal,
} from './admin-crm.js';
import { sound } from './audio.js';
import { ALL_GAMES, TOPICS, escapeHtml, formatDateVN } from './curriculum.js';
import { EVENT_CATEGORIES, renderChildAvatarHtml } from './events.js';
import { THEME_PRESETS, compressImageFile, siteConfig, siteMedia } from './media.js';
import { formatVndClient, renderPricingSectionHtml } from './payments.js';
import { renderCertificateSvg, renderIconSvg } from './svg-art.js';
import { mountAdminClassroomTab } from './classroom.js';

const BANK_PRESETS = [
  { bin: '970418', short: 'BIDV', name: 'BIDV' },
  { bin: '970436', short: 'VCB', name: 'Vietcombank' },
  { bin: '970422', short: 'MB', name: 'MB Bank' },
  { bin: '970407', short: 'TCB', name: 'Techcombank' },
  { bin: '970415', short: 'CTG', name: 'VietinBank' },
  { bin: '970416', short: 'ACB', name: 'ACB' },
  { bin: '970432', short: 'VPB', name: 'VPBank' },
  { bin: '970405', short: 'AGR', name: 'Agribank' },
  { bin: '970423', short: 'TPB', name: 'TPBank' },
];

function getDaysRemaining(isoStr) {
  if (!isoStr) return null;
  const ms = new Date(isoStr).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

function renderStatusBadge(u) {
  if (u.role === 'admin') return '<span class="pill pill-plum">👑 Quản trị viên</span>';
  if (u.role === 'teacher') {
    if (u.approval_status === 'suspended' || u.approval_status === 'rejected') {
      return '<span class="pill" style="background:#FFE4E6;color:#BE123C;border:1.5px solid #FDA4AF;">🔒 Giáo viên (Khóa)</span>';
    }
    return '<span class="pill pill-sky">👩‍🏫 Giáo viên</span>';
  }
  if (u.access_state === 'pending' || u.approval_status === 'pending') {
    return '<span class="pill" style="background:#FFF3CD;color:#9A5B00;border:1.5px solid #F7C948;">⏳ Chờ duyệt</span>';
  }
  if (u.access_state === 'suspended' || u.approval_status === 'suspended' || u.approval_status === 'rejected') {
    return '<span class="pill" style="background:#FFE4E6;color:#BE123C;border:1.5px solid #FDA4AF;">🔒 Tạm khóa</span>';
  }
  if (u.access_state === 'trial_expired') {
    return '<span class="pill" style="background:#FFEDD5;color:#C2410C;border:1.5px solid #FDBA74;">⌛ Hết dùng thử</span>';
  }
  if (u.is_expired || u.access_state === 'access_expired') {
    return '<span class="pill" style="background:#FFEDD5;color:#C2410C;border:1.5px solid #FDBA74;">⌛ Hết hạn</span>';
  }
  if (u.is_trial) {
    return '<span class="pill" style="background:#FEF3C7;color:#92400E;border:1.5px solid #F59E0B;">🎁 Dùng thử</span>';
  }
  return '<span class="pill pill-mint">✅ Đang học</span>';
}

function renderOrderBadge(st) {
  if (st === 'reported') return '<span class="pill" style="background:#FFF3CD;color:#9A5B00;border:1.5px solid #F7C948;">🔔 Khách báo đã CK</span>';
  if (st === 'paid') return '<span class="pill pill-mint">✅ Đã thanh toán</span>';
  if (st === 'rejected') return '<span class="pill" style="background:#FFE4E6;color:#BE123C;">❌ Đã từ chối</span>';
  return '<span class="pill pill-sky">⏳ Chờ chuyển khoản</span>';
}

function renderExpiryInfo(u) {
  if (u.role === 'admin') return 'Không giới hạn';
  if (u.role === 'teacher') return '<strong style="color:#0284C7;">Tài khoản Giáo viên</strong>';
  if (u.approval_status === 'pending') return 'Chưa kích hoạt';
  if (u.approval_status === 'suspended' || u.approval_status === 'rejected') return 'Đã thu hồi phiên';
  if (!u.access_expires_at) return '<strong style="color:#047857;">∞ Vĩnh viễn</strong>';
  const days = getDaysRemaining(u.access_expires_at);
  const dateTxt = formatDateVN(u.access_expires_at);
  if (days <= 0) return `<strong style="color:#C2410C;">Hết hạn ngày ${dateTxt}</strong>`;
  return `<strong style="color:#0369A1;">Đến ${dateTxt}</strong> <span style="font-size:0.78rem;color:var(--ink-500);">(còn ${days} ngày${u.is_trial ? ' dùng thử' : ''})</span>`;
}

export async function renderAdminPortal(container, callbacks) {
  let activeTab = 'users'; // users | messages | promos | pricing | bank | design | cert | events | system
  let filter = 'all';
  let msgFilter = 'all';
  let query = '';
  let editingEventId = null;
  let userData = { stats: { total: 0, pending: 0, trial: 0, active: 0, expired: 0, suspended: 0 }, users: [] };
  let payData = { stats: { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 }, orders: [], payment_mode: 'strict', webhook_configured: false };
  let msgData = { messages: [], stats: { total: 0, new: 0, read: 0, replied: 0, resolved: 0 }, unread: 0 };
  let promosList = [];
  let fullConfig = siteConfig.data;
  let eventsList = [];

  const syncAdminBadge = () => {
    if (callbacks.onStatsUpdated) {
      callbacks.onStatsUpdated({
        ...userData.stats,
        pending: (userData.stats?.pending || 0) + (payData.stats?.reported || 0) + (msgData.unread || 0),
      });
    }
  };

  const loadAll = async () => {
    container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:38px;">⏳ Đang mở Studio Quản Trị Chuyên Sâu Vuihoccungcon...</div></div>`;
    try {
      const [uRes, pRes, cfgRes, evRes, mRes, prRes] = await Promise.all([
        api.adminListUsers(),
        api.adminListPayments(),
        api.adminGetSiteConfig(),
        api.adminListEvents(),
        api.adminListMessages().catch(() => ({ messages: [], stats: { total: 0, new: 0 }, unread: 0 })),
        api.adminListPromos().catch(() => ({ promos: [] })),
        siteMedia.load(),
      ]);
      userData = uRes;
      payData = pRes;
      msgData = mRes || { messages: [], stats: { total: 0, new: 0 }, unread: 0 };
      promosList = prRes?.promos || [];
      fullConfig = cfgRes.config || fullConfig;
      if (cfgRes.public_config) siteConfig.setConfig(cfgRes.public_config, { broadcast: false });
      eventsList = evRes.events || [];
      syncAdminBadge();
      if (callbacks.onSiteUpdated) callbacks.onSiteUpdated();
      paint();
    } catch (err) {
      container.innerHTML = `<div class="container"><div class="panel-card"><div class="form-error">⚠️ ${escapeHtml(err.message)}</div></div></div>`;
    }
  };

  const saveConfigPatch = async (patch, successMsg) => {
    try {
      const res = await api.adminSaveSiteConfig(patch);
      fullConfig = res.config || fullConfig;
      if (res.public_config) siteConfig.setConfig(res.public_config, { broadcast: true });
      siteMedia.applyGlobalBackground();
      if (callbacks.onSiteUpdated) callbacks.onSiteUpdated();
      sound.playCorrect();
      callbacks.showToast(successMsg || '✨ Đã lưu & đồng bộ ngay ra Trang Bìa Ngoài!', 'success');
      paint();
    } catch (err) {
      callbacks.showToast(err.message, 'error');
    }
  };

  const openCoverPreviewModal = () => {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const br = siteConfig.brand;
    const trial = siteConfig.trial;
    root.innerHTML = `
      <div class="modal-backdrop" id="cover-preview-bg">
        <div class="modal-box" role="dialog" aria-modal="true" style="max-width:960px;max-height:90vh;overflow:auto;">
          <button type="button" class="modal-close" id="cover-preview-close" aria-label="Đóng">×</button>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
            <span class="pill pill-mint">👁️ Xem Trước Trang Bìa Ngoài Thực Tế (Đồng Bộ Trực Tiếp)</span>
            <span style="font-size:0.8rem;font-weight:800;color:var(--ink-500);">Khách truy cập bên ngoài sẽ thấy đúng bảng giá &amp; nội dung này ngay lập tức!</span>
          </div>
          ${br.announcement_bar ? `<div class="announcement-bar" style="border-radius:12px;margin-bottom:12px;">${escapeHtml(br.announcement_bar)}</div>` : ''}
          <div style="padding:16px;border-radius:20px;background:linear-gradient(135deg,#FFF1F2,#E0F2FE);border:2px solid #FBCFE8;margin-bottom:14px;">
            <span class="pill pill-sun">${escapeHtml(br.hero_badge || '')}</span>
            <h2 style="margin-top:8px;font-size:1.45rem;">${escapeHtml(br.hero_title || '')}</h2>
            <p style="font-size:0.9rem;color:var(--ink-700);margin-top:4px;">${escapeHtml(br.hero_subtitle || '')}</p>
            <div style="margin-top:8px;font-size:0.82rem;font-weight:800;color:#9D174D;">
              ${trial.enabled && trial.days > 0 ? `🎁 Dùng thử miễn phí ${trial.days} ngày` : '🛡️ Đăng ký kích hoạt qua VietQR'} • ${ALL_GAMES.length} trò chơi • ${TOPICS.length} thế giới
            </div>
          </div>
          ${renderPricingSectionHtml(siteConfig.data, { previewMode: true, forceShow: true })}
        </div>
      </div>
    `;
    const close = () => {
      root.innerHTML = '';
    };
    root.querySelector('#cover-preview-close')?.addEventListener('click', close);
    root.querySelector('#cover-preview-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'cover-preview-bg') close();
    });
  };

  const uploadAdminSlot = async (slot, file, maxSide = 1400, onDone = null) => {
    try {
      callbacks.showToast('⏳ Đang nén và tải ảnh lên máy chủ...', 'info');
      const blob = await compressImageFile(file, maxSide);
      const res = await api.adminUploadMedia(slot, blob);
      if (res?.media) siteMedia.setMap(res.media);
      sound.playCorrect();
      callbacks.showToast('✨ Đã cập nhật ảnh thành công!', 'success');
      if (onDone) await onDone(res);
      else await loadAll();
    } catch (err) {
      callbacks.showToast(err.message, 'error');
    }
  };

  const deleteAdminSlot = async (slot, onDone = null) => {
    try {
      const res = await api.adminDeleteMedia(slot);
      if (res?.media) siteMedia.setMap(res.media);
      callbacks.showToast('↩️ Đã khôi phục ảnh mặc định!', 'info');
      if (onDone) await onDone(res);
      else await loadAll();
    } catch (err) {
      callbacks.showToast(err.message, 'error');
    }
  };

  const paint = () => {
    const uStats = userData.stats || { total: 0, pending: 0, trial: 0, active: 0, expired: 0, suspended: 0 };
    const pStats = payData.stats || { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 };

    container.innerHTML = `
      <div class="container anim-pop">
        <div class="section-head">
          <div>
            <span class="pill pill-plum" style="margin-bottom:8px;">🛡️ Studio Quản Trị Chuyên Sâu • Tự Sửa Mọi Thứ Trên Web</span>
            <h1>Trung Tâm Quản Trị ${escapeHtml(siteConfig.brand.site_title || 'Vuihoccungcon')}</h1>
            <p style="color:var(--ink-500);margin-top:4px;">
              Sửa giá gói, bật/tắt dùng thử 3 ngày, đổi ảnh bìa Cô Trang, up ảnh nền riêng cho từng tài khoản, cộng điểm bé, sửa Phiếu Bé Ngoan và đăng Sự Kiện gửi thông báo phụ huynh ngay tại đây!
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sun btn-sm" id="admin-preview-cover-btn">👁️ Xem Trang Bìa Ngoài</button>
            <button type="button" class="btn btn-primary btn-sm" id="admin-refresh-btn">🔄 Làm mới</button>
            <button type="button" class="btn btn-ghost btn-sm" id="admin-back-hub-btn">🎮 Về góc học</button>
          </div>
        </div>

        <!-- 10 Pro Self-Serve Admin Studio Tabs -->
        <div class="admin-main-tabs">
          <button type="button" class="btn btn-sm ${activeTab === 'users' ? 'btn-primary' : 'btn-ghost'}" data-atab="users">
            👥 Học Viên (${uStats.total}) ${uStats.pending > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${uStats.pending}</span>` : ''}
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'classroom' ? 'btn-primary' : 'btn-ghost'}" data-atab="classroom">
            🎥 Lớp Online &amp; Giáo Viên
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'messages' ? 'btn-coral' : 'btn-ghost'}" data-atab="messages">
            📩 Tin Nhắn Khách (${msgData.stats?.total || 0}) ${(msgData.unread || 0) > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${msgData.unread}</span>` : ''}
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'promos' ? 'btn-sun' : 'btn-ghost'}" data-atab="promos">
            🎟️ Mã Giảm Giá (${promosList.length})
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'pricing' ? 'btn-coral' : 'btn-ghost'}" data-atab="pricing">
            💳 Đơn &amp; Bảng Giá ${pStats.reported > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${pStats.reported}</span>` : ''}
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'bank' ? 'btn-success' : 'btn-ghost'}" data-atab="bank">
            🏦 Ngân Hàng &amp; Zalo
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'design' ? 'btn-sun' : 'btn-ghost'}" data-atab="design">
            🎨 Giao Diện &amp; Trang Bìa
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'cert' ? 'btn-primary' : 'btn-ghost'}" data-atab="cert">
            🏅 Phiếu Bé Ngoan &amp; Điểm
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'events' ? 'btn-coral' : 'btn-ghost'}" data-atab="events">
            📅 Sự Kiện (${eventsList.length}) &amp; Ảnh Thẻ
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'system' ? 'btn-success' : 'btn-ghost'}" data-atab="system">
            ⚙️ Hiển Thị, An Toàn &amp; Sao Lưu
          </button>
        </div>

        <div id="admin-tab-body"></div>
      </div>
    `;

    container.querySelector('#admin-preview-cover-btn')?.addEventListener('click', () => {
      sound.playTap();
      openCoverPreviewModal();
    });
    container.querySelector('#admin-refresh-btn')?.addEventListener('click', () => {
      sound.playTap();
      loadAll();
    });
    container.querySelector('#admin-back-hub-btn')?.addEventListener('click', () => {
      sound.playTap();
      callbacks.navigate('hub');
    });
    container.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        activeTab = btn.dataset.atab;
        paint();
      });
    });

    const body = container.querySelector('#admin-tab-body');
    if (activeTab === 'users') paintUsersTab(body);
    else if (activeTab === 'classroom') mountAdminClassroomTab(body, { showToast: callbacks.showToast });
    else if (activeTab === 'messages') paintMessagesTab(body);
    else if (activeTab === 'promos') paintPromosTab(body);
    else if (activeTab === 'pricing') paintPricingAndOrdersTab(body);
    else if (activeTab === 'bank') paintBankTab(body);
    else if (activeTab === 'design') paintDesignAndCoverTab(body);
    else if (activeTab === 'cert') paintCertAndPointsTab(body);
    else if (activeTab === 'system') paintSystemSafetyTab(body);
    else paintEventsAndWorldsTab(body);
  };

  /* -------------------- TAB: CUSTOMER MESSAGES INBOX (THÔNG BÁO YÊU CẦU KHÁCH) -------------------- */
  const paintMessagesTab = (body) => {
    const TOPIC_LABELS = {
      question: '❓ Hỏi chương trình',
      payment: '💳 Thanh toán / Gói học',
      support: '🛠️ Hỗ trợ kỹ thuật',
      suggest: '💡 Góp ý trò chơi',
      other: '💬 Tin nhắn khác',
    };
    const STATUS_BADGE = {
      new: '<span class="pill" style="background:#FFE4E6;color:#BE123C;border:1.5px solid #FDA4AF;">🔵 Tin mới</span>',
      read: '<span class="pill pill-sky">👀 Đã xem</span>',
      replied: '<span class="pill pill-mint">💬 Đã trả lời</span>',
      resolved: '<span class="pill" style="background:#F1F5F9;color:#475569;">✅ Hoàn tất</span>',
    };
    const all = msgData.messages || [];
    const stats = msgData.stats || { total: 0, new: 0, read: 0, replied: 0, resolved: 0 };
    const shown = msgFilter === 'all' ? all : all.filter((m) => m.status === msgFilter);

    body.innerHTML = `
      <div class="panel-card" style="margin-bottom:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h2 style="font-size:1.25rem;">📩 Hộp Thư Thông Báo Tin Nhắn Từ Khách Hàng</h2>
            <p style="font-size:0.86rem;color:var(--ink-500);margin-top:2px;">
              Mọi câu hỏi, yêu cầu hỗ trợ hoặc góp ý phụ huynh gửi từ Trang Bìa &amp; bên trong ứng dụng đều báo ngay tại đây!
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${msgFilter === 'all' ? 'btn-primary' : 'btn-ghost'}" data-mfilter="all">Tất cả (${stats.total || all.length})</button>
            <button type="button" class="btn btn-sm ${msgFilter === 'new' ? 'btn-coral' : 'btn-ghost'}" data-mfilter="new">🔵 Mới (${stats.new || 0})</button>
            <button type="button" class="btn btn-sm ${msgFilter === 'replied' ? 'btn-success' : 'btn-ghost'}" data-mfilter="replied">💬 Đã trả lời (${stats.replied || 0})</button>
            <button type="button" class="btn btn-sm ${msgFilter === 'resolved' ? 'btn-sun' : 'btn-ghost'}" data-mfilter="resolved">✅ Xong (${stats.resolved || 0})</button>
          </div>
        </div>

        ${
          shown.length === 0
            ? `<div style="padding:36px;text-align:center;color:var(--ink-500);font-weight:800;">📭 Chưa có tin nhắn nào trong mục này.</div>`
            : `<div style="display:flex;flex-direction:column;gap:12px;">
                ${shown
                  .map((m) => {
                    const digits = String(m.sender_contact || '').replace(/\D+/g, '');
                    const zaloLink = digits.length >= 9 && digits.length <= 12 ? `https://zalo.me/${digits}` : '';
                    return `
                  <article class="panel-card" style="padding:14px 16px;border:2px solid ${m.status === 'new' ? '#FB7185' : 'var(--border-soft)'};background:${m.status === 'new' ? '#FFF1F2' : '#FFFFFF'};">
                    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          ${STATUS_BADGE[m.status] || ''}
                          <span class="pill pill-sky" style="font-size:0.75rem;">${TOPIC_LABELS[m.topic] || '💬 Tin nhắn'}</span>
                          <strong style="font-size:1.02rem;color:var(--ink-900);">${escapeHtml(m.sender_name)}</strong>
                          <span style="font-size:0.8rem;color:var(--ink-500);font-weight:700;">🕒 ${formatDateVN(m.created_at)}</span>
                        </div>
                        <div style="margin-top:4px;font-size:0.85rem;color:var(--ink-700);font-weight:700;">
                          📞 Liên hệ: <strong>${escapeHtml(m.sender_contact || m.user_email || 'Chưa cung cấp')}</strong>
                          ${m.user_email && m.user_email !== m.sender_contact ? ` • 📧 ${escapeHtml(m.user_email)}` : ''}
                          ${zaloLink ? ` <a href="${zaloLink}" target="_blank" rel="noopener" class="btn btn-sky btn-sm" style="padding:2px 8px;font-size:0.74rem;margin-left:6px;text-decoration:none;">💬 Mở Zalo</a>` : ''}
                        </div>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${m.status === 'new' ? `<button type="button" class="btn btn-ghost btn-sm" data-msg-act="read" data-mid="${m.id}">👀 Đã đọc</button>` : ''}
                        ${m.status !== 'resolved' ? `<button type="button" class="btn btn-success btn-sm" data-msg-act="resolve" data-mid="${m.id}">✅ Xong</button>` : ''}
                        <button type="button" class="btn btn-ghost btn-sm" data-msg-del="${m.id}" style="color:#BE123C;">🗑️ Xóa</button>
                      </div>
                    </div>

                    <div style="margin-top:10px;padding:12px 14px;border-radius:12px;background:#FFFFFF;border:1.5px solid #E2E8F0;font-size:0.94rem;color:var(--ink-900);white-space:pre-wrap;line-height:1.5;">${escapeHtml(m.message)}</div>

                    ${
                      m.admin_reply
                        ? `<div style="margin-top:8px;padding:10px 12px;border-radius:12px;background:#ECFDF5;border:1.5px solid #86EFAC;font-size:0.88rem;color:#065F46;">
                            <strong>🌸 Cô Trang đã trả lời (${formatDateVN(m.replied_at)}):</strong> ${escapeHtml(m.admin_reply)}
                          </div>`
                        : ''
                    }

                    <form class="admin-msg-reply-form" data-mid="${m.id}" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
                      <input type="text" class="form-control" name="reply" maxlength="1000" placeholder="Nhập câu trả lời lưu lại (phụ huynh đăng nhập cũng sẽ đọc được)..." value="${escapeHtml(m.admin_reply || '')}" style="flex:1;min-width:220px;" />
                      <button type="submit" class="btn btn-primary btn-sm">💬 Gửi Trả Lời</button>
                    </form>
                  </article>`;
                  })
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelectorAll('[data-mfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        msgFilter = btn.dataset.mfilter;
        paintMessagesTab(body);
      });
    });

    body.querySelectorAll('[data-msg-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          msgData = await api.adminUpdateMessage(Number(btn.dataset.mid), btn.dataset.msgAct);
          syncAdminBadge();
          sound.playTap();
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });

    body.querySelectorAll('[data-msg-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Xóa tin nhắn này khỏi hộp thư?')) return;
        try {
          msgData = await api.adminDeleteMessage(Number(btn.dataset.msgDel));
          syncAdminBadge();
          callbacks.showToast('🗑️ Đã xóa tin nhắn.', 'info');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });

    body.querySelectorAll('.admin-msg-reply-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const mid = Number(form.dataset.mid);
        const replyTxt = form.querySelector('[name="reply"]')?.value.trim() || '';
        if (replyTxt.length < 2) {
          callbacks.showToast('Vui lòng nhập nội dung trả lời.', 'error');
          return;
        }
        try {
          msgData = await api.adminUpdateMessage(mid, 'reply', replyTxt);
          syncAdminBadge();
          sound.playCorrect();
          callbacks.showToast('💬 Đã lưu câu trả lời cho khách hàng!', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB: PROMO / VOUCHER CODES (MÃ GIẢM GIÁ & MIỄN PHÍ THEO THỜI GIAN) -------------------- */
  const paintPromosTab = (body) => {
    const DURATION_PRESETS = [
      { label: '3 ngày', days: 3 },
      { label: '7 ngày', days: 7 },
      { label: '14 ngày', days: 14 },
      { label: '1 tháng (30n)', days: 30 },
      { label: '3 tháng (90n)', days: 90 },
      { label: '6 tháng (180n)', days: 180 },
      { label: '1 năm (365n)', days: 365 },
      { label: '∞ Vĩnh viễn', days: 0 },
    ];

    body.innerHTML = `
      <div class="panel-card" style="margin-bottom:16px;background:linear-gradient(135deg,#FFFBEB,#F0F9FF);border:2px solid #FDE68A;">
        <h2 style="font-size:1.25rem;margin-bottom:4px;">🎟️ Tạo Mã Giảm Giá &amp; Mã Học Miễn Phí Tùy Thời Gian</h2>
        <p style="font-size:0.86rem;color:var(--ink-600);margin-bottom:14px;">
          Tạo mã gửi cho phụ huynh / học sinh nhập vào mục <strong>Đăng ký</strong>, <strong>Thanh toán</strong> hoặc <strong>Cài đặt → Nhập mã</strong>. Có thể tặng <strong>miễn phí 3 ngày, 7 ngày, 1 tháng, 3 tháng, 1 năm, số ngày bất kỳ hoặc vĩnh viễn</strong>, hoặc giảm % / giảm tiền VNĐ!
        </p>

        <form id="admin-create-promo-form">
          <div class="form-row-2">
            <div class="form-group">
              <label for="promo-type">Loại mã ưu đãi</label>
              <select id="promo-type" class="form-control">
                <option value="free_access">🎁 Miễn phí học theo thời gian (vào học ngay)</option>
                <option value="percent">💸 Giảm theo phần trăm (%) khi mua gói</option>
                <option value="amount">💰 Giảm số tiền (VNĐ) khi mua gói</option>
              </select>
            </div>
            <div class="form-group">
              <label for="promo-code">Tên mã (để trống = tự tạo ngẫu nhiên)</label>
              <input id="promo-code" class="form-control" type="text" maxlength="24" placeholder="VD: TANG1THANG, COTRANG2026..." style="text-transform:uppercase;font-weight:800;" />
            </div>
          </div>

          <div id="promo-free-wrap" class="form-group" style="padding:12px;border-radius:14px;background:#FFFFFF;border:1.5px solid #BFDBFE;">
            <label style="margin-bottom:8px;display:block;">⏱️ Chọn thời gian miễn phí:</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
              ${DURATION_PRESETS.map(
                (d, idx) =>
                  `<button type="button" class="btn btn-sm ${idx === 3 ? 'btn-primary' : 'btn-ghost'} promo-dur-chip" data-days="${d.days}">${d.label}</button>`
              ).join('')}
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <label for="promo-free-days" style="margin:0;font-size:0.86rem;">Hoặc nhập số ngày tùy chọn (0 = Vĩnh viễn):</label>
              <input id="promo-free-days" class="form-control" type="number" min="0" max="3650" value="30" style="width:130px;" />
              <span id="promo-days-hint" style="font-size:0.82rem;font-weight:800;color:#0369A1;">✨ Miễn phí 1 tháng (30 ngày)</span>
            </div>
          </div>

          <div id="promo-pct-wrap" class="form-group" style="display:none;padding:12px;border-radius:14px;background:#FFFFFF;border:1.5px solid #FBCFE8;">
            <label for="promo-pct">Giảm bao nhiêu phần trăm? (1% – 99%)</label>
            <input id="promo-pct" class="form-control" type="number" min="1" max="99" value="30" style="max-width:180px;" />
          </div>

          <div id="promo-amt-wrap" class="form-group" style="display:none;padding:12px;border-radius:14px;background:#FFFFFF;border:1.5px solid #BBF7D0;">
            <label for="promo-amt">Giảm bao nhiêu tiền (VNĐ)?</label>
            <input id="promo-amt" class="form-control" type="number" min="1000" step="1000" value="50000" style="max-width:220px;" />
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label for="promo-max-uses">Số lượt dùng tối đa (0 = Không giới hạn)</label>
              <input id="promo-max-uses" class="form-control" type="number" min="0" max="100000" value="10" />
            </div>
            <div class="form-group">
              <label for="promo-expires">Ngày hết hạn mã (để trống = không hết hạn)</label>
              <input id="promo-expires" class="form-control" type="date" />
            </div>
          </div>

          <div class="form-group">
            <label for="promo-note">Ghi chú (VD: Tặng phụ huynh lớp Chồi A, Khai giảng...)</label>
            <input id="promo-note" class="form-control" type="text" maxlength="160" placeholder="Ghi chú nội bộ để Cô Trang dễ nhớ..." />
          </div>

          <button type="submit" class="btn btn-coral">✨ Tạo Mã Ngay</button>
        </form>
      </div>

      <div class="panel-card">
        <h3 style="font-size:1.1rem;margin-bottom:12px;">📋 Danh Sách Mã Đã Tạo (${promosList.length})</h3>
        ${
          promosList.length === 0
            ? `<div style="padding:28px;text-align:center;color:var(--ink-500);font-weight:800;">Chưa có mã nào. Hãy tạo mã đầu tiên ở khung phía trên!</div>`
            : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;">
                ${promosList
                  .map((p) => {
                    const active = Boolean(p.is_active) && !p.is_expired && !p.is_exhausted;
                    const usageTxt = p.max_uses > 0 ? `${p.used_count}/${p.max_uses} lượt` : `${p.used_count} lượt (∞)`;
                    return `
                  <article style="padding:14px;border-radius:16px;border:2px solid ${active ? '#86EFAC' : '#E2E8F0'};background:${active ? '#F0FDF4' : '#F8FAFC'};display:flex;flex-direction:column;gap:8px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <strong style="font-family:monospace;font-size:1.22rem;color:#7C3AED;letter-spacing:0.05em;">${escapeHtml(p.code)}</strong>
                      <button type="button" class="btn btn-ghost btn-sm" data-copy-promo="${escapeHtml(p.code)}" style="padding:4px 10px;">📋 Copy</button>
                    </div>
                    <div style="font-weight:900;color:#047857;font-size:0.95rem;">🎁 ${escapeHtml(p.description)}</div>
                    <div style="font-size:0.82rem;color:var(--ink-600);font-weight:700;">
                      📊 Đã dùng: <strong>${usageTxt}</strong>
                      ${p.expires_at ? ` • ⏳ Hết hạn: ${formatDateVN(p.expires_at)}` : ' • ∞ Không giới hạn ngày'}
                    </div>
                    ${p.note ? `<div style="font-size:0.8rem;color:var(--ink-500);">📝 ${escapeHtml(p.note)}</div>` : ''}
                    ${
                      p.recent_redemptions?.length
                        ? `<div style="font-size:0.76rem;color:var(--ink-500);background:#FFFFFF;padding:6px 8px;border-radius:10px;border:1px solid #E2E8F0;">
                            <strong>Gần đây:</strong> ${p.recent_redemptions
                              .slice(0, 3)
                              .map((r) => `${escapeHtml(r.email || 'Khách')} (${formatDateVN(r.redeemed_at)})`)
                              .join(', ')}
                          </div>`
                        : ''
                    }
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto;padding-top:4px;">
                      <span class="pill ${active ? 'pill-mint' : ''}" style="${active ? '' : 'background:#E2E8F0;color:#475569;'}font-size:0.74rem;">
                        ${!p.is_active ? '⏸️ Đang tắt' : p.is_expired ? '⌛ Hết hạn' : p.is_exhausted ? '🔒 Hết lượt' : '✅ Đang hoạt động'}
                      </span>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-ghost btn-sm" data-toggle-promo="${p.id}" data-next="${p.is_active ? '0' : '1'}">${p.is_active ? '⏸️ Tắt' : '▶️ Bật'}</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-del-promo="${p.id}" style="color:#BE123C;">🗑️</button>
                      </div>
                    </div>
                  </article>`;
                  })
                  .join('')}
              </div>`
        }
      </div>
    `;

    const typeSel = body.querySelector('#promo-type');
    const freeWrap = body.querySelector('#promo-free-wrap');
    const pctWrap = body.querySelector('#promo-pct-wrap');
    const amtWrap = body.querySelector('#promo-amt-wrap');
    const daysInput = body.querySelector('#promo-free-days');
    const daysHint = body.querySelector('#promo-days-hint');

    const syncType = () => {
      const t = typeSel.value;
      freeWrap.style.display = t === 'free_access' ? '' : 'none';
      pctWrap.style.display = t === 'percent' ? '' : 'none';
      amtWrap.style.display = t === 'amount' ? '' : 'none';
    };
    const syncDaysHint = () => {
      const d = Number(daysInput.value || 0);
      if (d <= 0) daysHint.textContent = '👑 Miễn phí VĨNH VIỄN!';
      else if (d % 365 === 0) daysHint.textContent = `✨ Miễn phí ${d / 365} năm (${d} ngày)`;
      else if (d % 30 === 0) daysHint.textContent = `✨ Miễn phí ${d / 30} tháng (${d} ngày)`;
      else daysHint.textContent = `✨ Miễn phí ${d} ngày`;
    };
    typeSel.addEventListener('change', syncType);
    daysInput.addEventListener('input', () => {
      syncDaysHint();
      body.querySelectorAll('.promo-dur-chip').forEach((b) => {
        b.classList.toggle('btn-primary', Number(b.dataset.days) === Number(daysInput.value));
        b.classList.toggle('btn-ghost', Number(b.dataset.days) !== Number(daysInput.value));
      });
    });
    body.querySelectorAll('.promo-dur-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        daysInput.value = btn.dataset.days;
        syncDaysHint();
        body.querySelectorAll('.promo-dur-chip').forEach((b) => {
          b.classList.toggle('btn-primary', b === btn);
          b.classList.toggle('btn-ghost', b !== btn);
        });
      });
    });

    body.querySelector('#admin-create-promo-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const codeType = typeSel.value;
      const daysVal = Number(daysInput.value || 0);
      const payload = {
        code_type: codeType,
        code: body.querySelector('#promo-code').value.trim().toUpperCase(),
        free_days: codeType === 'free_access' && daysVal > 0 ? daysVal : undefined,
        lifetime: codeType === 'free_access' && daysVal === 0,
        discount_percent: codeType === 'percent' ? Number(body.querySelector('#promo-pct').value || 0) : 0,
        discount_amount: codeType === 'amount' ? Number(body.querySelector('#promo-amt').value || 0) : 0,
        max_uses: Number(body.querySelector('#promo-max-uses').value || 0),
        expires_at: body.querySelector('#promo-expires').value || '',
        note: body.querySelector('#promo-note').value.trim(),
      };
      try {
        const res = await api.adminCreatePromo(payload);
        promosList = res.promos || promosList;
        sound.playCorrect();
        callbacks.showToast(`🎉 Đã tạo mã ${res.promo.code} (${res.promo.description})!`, 'success');
        paint();
      } catch (err) {
        sound.playRetry();
        callbacks.showToast(err.message, 'error');
      }
    });

    body.querySelectorAll('[data-copy-promo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.copyPromo;
        try {
          await navigator.clipboard?.writeText(code);
          callbacks.showToast(`📋 Đã copy mã ${code} để gửi cho phụ huynh!`, 'success');
        } catch {
          callbacks.showToast(`Mã: ${code}`, 'info');
        }
      });
    });

    body.querySelectorAll('[data-toggle-promo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api.adminTogglePromo(Number(btn.dataset.togglePromo), btn.dataset.next === '1');
          promosList = res.promos || promosList;
          sound.playTap();
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });

    body.querySelectorAll('[data-del-promo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Xóa vĩnh viễn mã giảm giá này?')) return;
        try {
          const res = await api.adminDeletePromo(Number(btn.dataset.delPromo));
          promosList = res.promos || promosList;
          callbacks.showToast('🗑️ Đã xóa mã giảm giá.', 'info');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB 1: USERS, PRO CRM, PASSWORD RESET, TRIALS, MEDIA & POINTS -------------------- */
  const paintUsersTab = (body) => {
    const stats = userData.stats || { total: 0, pending: 0, trial: 0, active: 0, expired: 0, suspended: 0, expiring_soon: 0, lifetime: 0 };
    const allUsers = userData.users || [];
    const q = query.trim().toLowerCase();
    const filtered = allUsers.filter((u) => {
      if (filter === 'pending' && u.access_state !== 'pending') return false;
      if (filter === 'trial' && (!u.is_trial || u.is_expired)) return false;
      if (filter === 'expiring' && !u.expiring_soon) return false;
      if (filter === 'lifetime' && !u.is_lifetime) return false;
      if (filter === 'active' && (u.access_state !== 'ok' || u.role === 'admin')) return false;
      if (filter === 'expired' && !u.is_expired) return false;
      if (filter === 'suspended' && u.access_state !== 'suspended') return false;
      if (q && !`${u.full_name} ${u.email} ${u.phone || ''} ${u.plan_label || ''} ${u.admin_note || ''} ${u.children_summary || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const defaultDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const trialDaysCfg = fullConfig?.trial?.days ?? 3;

    body.innerHTML = `
      <div class="dash-grid">
        <div class="kpi-card" style="border-color:#86EFAC;background:#F4FFF8;">
          <div class="kpi-label">✅ Đang Hoạt Động</div>
          <div class="kpi-value" style="color:#047857;">${stats.active}</div>
        </div>
        <div class="kpi-card" style="border-color:#F59E0B;background:#FFFBEB;">
          <div class="kpi-label">⚠️ Sắp Hết Hạn (≤7ng)</div>
          <div class="kpi-value" style="color:#B45309;">${stats.expiring_soon || 0}</div>
        </div>
        <div class="kpi-card" style="border-color:#FDBA74;">
          <div class="kpi-label">⌛ Hết Hạn / Hết Thử</div>
          <div class="kpi-value" style="color:#C2410C;">${stats.expired}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">👥 Tổng Học Viên (${stats.lifetime || 0} VIP)</div>
          <div class="kpi-value" style="color:#1D4ED8;">${stats.total}</div>
        </div>
      </div>

      <div class="panel-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h2 style="font-size:1.18rem;">👥 Quản Trị Tài Khoản &amp; Chăm Sóc Khách Hàng (CRM)</h2>
            <p style="font-size:0.83rem;color:var(--ink-500);margin-top:2px;">
              Tạo hộ tài khoản, cấp lại mật khẩu khi khách quên (tự soạn tin Zalo), sửa hồ sơ/gói/giới hạn phút học, xem lịch sử chơi &amp; xuất Excel CSV.
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-success btn-sm" id="admin-crm-create-btn">➕ Tạo Tài Khoản Khách</button>
            <a href="/api/admin/users/export.csv" download="vuihoccungcon-khach-hang.csv" class="btn btn-sky btn-sm" style="text-decoration:none;">📥 Xuất Excel (CSV)</a>
          </div>
        </div>

        <div class="admin-toolbar">
          <div class="admin-filter-tabs">
            <button type="button" class="stage-filter-pill ${filter === 'all' ? 'active' : ''}" data-af="all">Tất cả (${allUsers.length})</button>
            <button type="button" class="stage-filter-pill ${filter === 'expiring' ? 'active' : ''}" data-af="expiring">⚠️ Sắp hết hạn (${stats.expiring_soon || 0})</button>
            <button type="button" class="stage-filter-pill ${filter === 'trial' ? 'active' : ''}" data-af="trial">🎁 Dùng thử (${stats.trial || 0})</button>
            <button type="button" class="stage-filter-pill ${filter === 'pending' ? 'active' : ''}" data-af="pending">⏳ Chờ duyệt (${stats.pending})</button>
            <button type="button" class="stage-filter-pill ${filter === 'active' ? 'active' : ''}" data-af="active">✅ Đang học (${stats.active})</button>
            <button type="button" class="stage-filter-pill ${filter === 'lifetime' ? 'active' : ''}" data-af="lifetime">♾️ Vĩnh viễn (${stats.lifetime || 0})</button>
            <button type="button" class="stage-filter-pill ${filter === 'expired' ? 'active' : ''}" data-af="expired">⌛ Hết hạn (${stats.expired})</button>
            <button type="button" class="stage-filter-pill ${filter === 'suspended' ? 'active' : ''}" data-af="suspended">🔒 Khóa (${stats.suspended})</button>
          </div>
          <input type="search" id="admin-search-input" class="form-control admin-search-input" placeholder="🔍 Tìm tên phụ huynh, tên bé, email, SĐT, gói, ghi chú..." value="${escapeHtml(query)}" />
        </div>

        ${
          filtered.length === 0
            ? `<div style="text-align:center;padding:30px;color:var(--ink-500);font-weight:700;">Không có tài khoản nào trong mục này.</div>`
            : `<div class="admin-user-list">
                ${filtered
                  .map(
                    (u) => `
                  <article class="admin-user-card ${u.access_state === 'pending' ? 'is-pending' : ''}">
                    <div class="admin-user-head" style="align-items:flex-start;gap:12px;">
                      <div style="display:flex;gap:12px;align-items:flex-start;flex:1;">
                        <div style="width:52px;height:52px;border-radius:50%;overflow:hidden;border:2.5px solid var(--sky-500);background:#F0F9FF;display:grid;place-items:center;flex-shrink:0;font-size:1.3rem;">
                          ${u.user_avatar_url ? `<img src="${escapeHtml(u.user_avatar_url)}" class="avatar-photo-img" alt="Avatar" />` : u.role === 'admin' ? '👑' : '👤'}
                        </div>
                        <div style="flex:1;">
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:1.08rem;color:var(--ink-900);">${escapeHtml(u.full_name)}</strong>
                            ${renderStatusBadge(u)}
                            <span class="pill pill-sky" style="font-size:0.74rem;padding:3px 9px;">${u.role === 'admin' ? 'Quản trị' : u.role === 'teacher' ? '👩‍🏫 Giáo viên' : '👨‍👩‍👧 Phụ huynh'} • ${u.children_count || 0} bé</span>
                            ${u.user_bg_url ? '<span class="pill pill-mint" style="font-size:0.72rem;padding:3px 8px;">🌄 Có ảnh nền riêng</span>' : ''}
                          </div>
                          <div class="admin-user-meta">
                            <span>📧 ${escapeHtml(u.email)}</span>
                            ${u.phone ? `<span>📞 ${escapeHtml(u.phone)}</span>` : ''}
                            ${u.plan_label ? `<span>📦 <strong>${escapeHtml(u.plan_label)}</strong></span>` : ''}
                            ${u.screen_time_override_min ? `<span>⏰ ${u.screen_time_override_min}p/ngày</span>` : ''}
                            <span>🎮 ${u.total_plays || 0} ván • ⭐ ${u.total_stars || 0} sao</span>
                            ${u.paid_total_vnd > 0 ? `<span>💰 ${formatVndClient(u.paid_total_vnd)}</span>` : ''}
                            <span>📅 Đăng ký: ${formatDateVN(u.created_at)}</span>
                            ${u.last_login_at ? `<span>🕒 Vào gần nhất: ${formatDateVN(u.last_login_at)}</span>` : ''}
                          </div>
                          <div class="admin-user-expiry">
                            ⏱️ Hạn mức học: ${renderExpiryInfo(u)}
                            ${u.expiring_soon ? '<span class="pill" style="background:#FEF3C7;color:#B45309;font-size:0.72rem;padding:2px 8px;margin-left:6px;">⚠️ Sắp hết hạn</span>' : ''}
                          </div>
                          ${u.admin_note ? `<div style="margin-top:4px;font-size:0.8rem;color:#475569;background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px;padding:4px 8px;">📝 <strong>Ghi chú:</strong> ${escapeHtml(u.admin_note)}</div>` : ''}
                        </div>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                        <button type="button" class="btn btn-primary btn-sm" data-crm-open="${u.id}" data-crm-tab="profile" style="font-size:0.76rem;padding:5px 9px;">✏️ Sửa Hồ Sơ &amp; Gói</button>
                        ${u.role !== 'admin' ? `<button type="button" class="btn btn-coral btn-sm" data-crm-open="${u.id}" data-crm-tab="password" style="font-size:0.76rem;padding:5px 9px;">🔑 Đổi / Cấp MK</button>` : ''}
                        <button type="button" class="btn btn-ghost btn-sm" data-crm-open="${u.id}" data-crm-tab="history" style="font-size:0.76rem;padding:5px 9px;">📋 Lịch sử</button>
                        ${u.role !== 'admin' ? `<button type="button" class="btn btn-sun btn-sm" data-crm-zalo="${u.id}" style="font-size:0.76rem;padding:5px 9px;" title="Sao chép tin nhắc gia hạn / chăm sóc & mở Zalo">💬 Zalo</button>` : ''}
                        <label class="btn btn-ghost btn-sm" style="cursor:pointer;font-size:0.76rem;padding:5px 9px;" title="Up ảnh nền riêng cho tài khoản này">
                          🌄 Nền riêng
                          <input type="file" accept="image/png,image/jpeg,image/webp" data-acct-upload="user_bg:${u.id}" style="display:none;" />
                        </label>
                        ${u.user_bg_url ? `<button type="button" class="btn btn-ghost btn-sm" data-acct-del="user_bg:${u.id}" style="font-size:0.74rem;padding:5px 7px;" title="Xóa ảnh nền riêng">✖ Nền</button>` : ''}
                        <label class="btn btn-ghost btn-sm" style="cursor:pointer;font-size:0.76rem;padding:5px 9px;" title="Up ảnh đại diện tài khoản">
                          👤 Ảnh ĐD
                          <input type="file" accept="image/png,image/jpeg,image/webp" data-acct-upload="user_avatar:${u.id}" style="display:none;" />
                        </label>
                        ${u.user_avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" data-acct-del="user_avatar:${u.id}" style="font-size:0.74rem;padding:5px 7px;" title="Xóa ảnh đại diện">✖ ĐD</button>` : ''}
                      </div>
                    </div>

                    ${
                      u.role !== 'admin'
                        ? `<div class="admin-action-bar">
                            <select class="form-control admin-plan-select" data-plan-for="${u.id}">
                              <option value="1m">1 tháng (30 ngày)</option>
                              <option value="1y">1 năm (365 ngày)</option>
                              <option value="unlimited">∞ Vĩnh viễn</option>
                              <option value="3d">3 ngày dùng thử</option>
                              <option value="7d">7 ngày</option>
                              <option value="3m">3 tháng (90 ngày)</option>
                              <option value="6m">6 tháng (180 ngày)</option>
                              <option value="custom_days">🔢 Nhập số ngày...</option>
                              <option value="custom_date">📅 Chọn ngày hết hạn...</option>
                            </select>
                            <input type="number" min="1" max="3650" value="45" class="form-control admin-custom-input" data-days-for="${u.id}" placeholder="Số ngày" style="display:none;" />
                            <input type="date" value="${defaultDate}" class="form-control admin-custom-input" data-date-for="${u.id}" style="display:none;" />

                            <div class="admin-btn-group">
                              <button type="button" class="btn btn-success btn-sm" data-admin-act="approve" data-uid="${u.id}">
                                ${u.access_state === 'ok' && !u.is_trial ? '⏱️ Cấp lại hạn' : '✅ Duyệt trả phí'}
                              </button>
                              ${u.access_state === 'ok' && !u.is_trial ? `<button type="button" class="btn btn-sun btn-sm" data-admin-act="extend" data-uid="${u.id}">➕ Cộng hạn</button>` : ''}
                              <button type="button" class="btn btn-ghost btn-sm" data-admin-act="grant_trial" data-uid="${u.id}" title="Tặng ${trialDaysCfg} ngày dùng thử">🎁 Thử ${trialDaysCfg}ng</button>
                              <button type="button" class="btn btn-ghost btn-sm" data-admin-act="revoke" data-uid="${u.id}" title="Cho hết hạn ngay để hiện bảng đóng phí">⛔ Hết hạn</button>
                              ${u.approval_status !== 'suspended' ? `<button type="button" class="btn btn-ghost btn-sm" data-admin-act="suspend" data-uid="${u.id}">🔒 Khóa</button>` : ''}
                              <button type="button" class="btn btn-ghost btn-sm" data-admin-del="${u.id}" title="Xóa tài khoản">🗑️</button>
                            </div>
                          </div>`
                        : ''
                    }

                    <!-- Children Points & Photo Avatars -->
                    ${
                      (u.children || []).length > 0
                        ? `<div style="margin-top:8px;">
                            ${(u.children || [])
                              .map(
                                (c) => `
                              <div class="admin-child-points-row">
                                <div style="display:flex;align-items:center;gap:10px;">
                                  <div style="width:40px;height:40px;border-radius:50%;overflow:hidden;border:2px solid #F59E0B;background:#FFF;display:grid;place-items:center;flex-shrink:0;">
                                    ${renderChildAvatarHtml(c, 36)}
                                  </div>
                                  <div>
                                    <strong style="font-size:0.92rem;">${escapeHtml(c.name)}</strong>
                                    <span style="font-size:0.78rem;color:var(--ink-500);font-weight:700;"> (${c.age} tuổi)</span>
                                    <div style="font-size:0.8rem;font-weight:800;color:#B45309;">
                                      ${c.rank?.icon || '🌱'} ${escapeHtml(c.rank?.label || 'Mầm Non')} • <strong>${c.bonus_points || 0} điểm</strong> • ⭐ ${c.stars || 0} sao
                                    </div>
                                  </div>
                                  <label class="btn btn-ghost btn-sm" style="cursor:pointer;font-size:0.74rem;padding:4px 8px;" title="Up ảnh đại diện thật cho bé">
                                    📸 Ảnh bé
                                    <input type="file" accept="image/png,image/jpeg,image/webp" data-acct-upload="child_avatar:${c.id}" style="display:none;" />
                                  </label>
                                  ${c.avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" data-acct-del="child_avatar:${c.id}" style="font-size:0.72rem;padding:4px 6px;">↩️</button>` : ''}
                                </div>
                                <div class="points-quick-chips">
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="10">+10đ</button>
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="20">+20đ</button>
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="50">+50đ</button>
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="100">+100đ</button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-custom-pts="${c.id}" data-cname="${escapeHtml(c.name)}" style="font-size:0.76rem;padding:4px 9px;">✏️ Cộng/Trừ tùy chọn</button>
                                </div>
                              </div>`
                              )
                              .join('')}
                           </div>`
                        : ''
                    }
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelector('#admin-crm-create-btn')?.addEventListener('click', () => {
      sound.playTap();
      openCreateCustomerModal({
        showToast: callbacks.showToast,
        onCreated: (res) => {
          if (res?.stats && res?.users) {
            userData = { stats: res.stats, users: res.users };
            syncAdminBadge();
            paint();
          }
        },
      });
    });

    body.querySelectorAll('[data-crm-open]').forEach((btn) =>
      btn.addEventListener('click', () => {
        sound.playTap();
        openCustomerCrmModal(Number(btn.dataset.crmOpen), btn.dataset.crmTab || 'profile', {
          showToast: callbacks.showToast,
          onUpdated: (res) => {
            if (res?.stats && res?.users) {
              userData = { stats: res.stats, users: res.users };
              syncAdminBadge();
              paint();
            }
          },
        });
      })
    );

    body.querySelectorAll('[data-crm-zalo]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const u = allUsers.find((x) => x.id === Number(btn.dataset.crmZalo));
        if (!u) return;
        const msg = buildRenewalReminderText(u);
        try {
          await navigator.clipboard?.writeText(msg);
          callbacks.showToast('📋 Đã copy mẫu tin nhắn chăm sóc / gia hạn sẵn sàng dán vào Zalo!', 'success');
        } catch {
          window.prompt('Copy tin nhắn gửi Zalo:', msg);
        }
        const zUrl = buildZaloLink(u.phone);
        if (zUrl) window.open(zUrl, '_blank', 'noopener');
      })
    );

    body.querySelectorAll('[data-af]').forEach((btn) =>
      btn.addEventListener('click', () => {
        filter = btn.dataset.af;
        paintUsersTab(body);
      })
    );

    const searchEl = body.querySelector('#admin-search-input');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        query = searchEl.value;
        paintUsersTab(body);
        const next = body.querySelector('#admin-search-input');
        if (next) {
          next.focus();
          next.setSelectionRange(query.length, query.length);
        }
      });
    }

    body.querySelectorAll('[data-plan-for]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const uid = sel.dataset.planFor;
        const dIn = body.querySelector(`[data-days-for="${uid}"]`);
        const dtIn = body.querySelector(`[data-date-for="${uid}"]`);
        if (dIn) dIn.style.display = sel.value === 'custom_days' ? '' : 'none';
        if (dtIn) dtIn.style.display = sel.value === 'custom_date' ? '' : 'none';
      });
    });

    body.querySelectorAll('[data-admin-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.uid);
        const action = btn.dataset.adminAct;
        const sel = body.querySelector(`[data-plan-for="${uid}"]`);
        const plan = sel ? sel.value : '1m';
        const payload = { action };
        if (action === 'approve' || action === 'extend') {
          payload.plan = plan;
          if (plan === 'custom_days') payload.custom_days = Number(body.querySelector(`[data-days-for="${uid}"]`)?.value || 30);
          if (plan === 'custom_date') payload.custom_date = body.querySelector(`[data-date-for="${uid}"]`)?.value || '';
        }
        btn.disabled = true;
        try {
          const res = await api.adminUpdateAccess(uid, payload);
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast('✅ Đã cập nhật quyền truy cập tài khoản!', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-admin-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.adminDel);
        if (!window.confirm('Xóa vĩnh viễn tài khoản này cùng hồ sơ bé và ảnh riêng?')) return;
        try {
          const res = await api.adminDeleteUser(uid);
          userData = { stats: res.stats, users: res.users };
          callbacks.showToast('🗑️ Đã xóa tài khoản.', 'info');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });

    body.querySelectorAll('[data-acct-upload]').forEach((input) => {
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        const slot = input.dataset.acctUpload;
        const maxSide = slot.startsWith('user_bg:') ? 1400 : 600;
        await uploadAdminSlot(slot, file, maxSide);
      });
    });

    body.querySelectorAll('[data-acct-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteAdminSlot(btn.dataset.acctDel));
    });

    body.querySelectorAll('[data-quick-pts]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.quickPts);
        const delta = Number(btn.dataset.delta);
        btn.disabled = true;
        try {
          const res = await api.adminAdjustPoints(cid, delta, `Cô Trang thưởng +${delta} điểm chăm ngoan!`);
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast(`🏆 Đã cộng +${delta} điểm cho ${res.result.child_name}!`, 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-custom-pts]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.customPts);
        const cname = btn.dataset.cname || 'bé';
        const rawDelta = window.prompt(`Nhập số điểm muốn cộng (+) hoặc trừ (-) cho ${cname} (VD: 30 hoặc -10):`, '30');
        if (rawDelta === null) return;
        const delta = Number(rawDelta.trim());
        if (!Number.isInteger(delta) || delta === 0) {
          callbacks.showToast('Số điểm phải là số nguyên khác 0.', 'error');
          return;
        }
        const reason = window.prompt(`Nhập lời khen / lý do cho ${cname}:`, delta > 0 ? 'Bé ngoan, hoàn thành xuất sắc bài học trên lớp!' : 'Điều chỉnh điểm thưởng');
        if (reason === null) return;
        try {
          const res = await api.adminAdjustPoints(cid, delta, reason);
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast(`✨ Đã cập nhật ${delta > 0 ? '+' : ''}${delta} điểm cho ${cname}!`, 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB 2: LIVE EDITABLE PRICING (INSTANT OUTER-COVER SYNC), PERKS, PROMO & ORDERS -------------------- */
  const paintPricingAndOrdersTab = (body) => {
    const plans = fullConfig.plans || siteConfig.data.all_plans || {};
    const trial = fullConfig.trial || { enabled: true, days: 3, banner_text: '' };
    const promo = fullConfig.promo || siteConfig.promo || { enabled: false, banner_text: '', ends_at: '' };
    const pStats = payData.stats || { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 };
    const orders = payData.orders || [];

    const readDraftPublicCfg = () => {
      const periodMap = { monthly: '/ tháng', yearly: '/ năm', lifetime: 'trọn đời' };
      const draftPlans = ['monthly', 'yearly', 'lifetime'].map((pid) => {
        const getVal = (f) => body.querySelector(`[data-pfield="${pid}:${f}"]`);
        const amt = Math.max(1000, Number(getVal('amount')?.value || plans[pid]?.amount || 99000));
        const origRaw = getVal('original_amount')?.value?.trim();
        const origAmt = origRaw ? Number(origRaw) : null;
        const perksRaw = getVal('perks')?.value || '';
        const perks = perksRaw
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 6);
        return {
          id: pid,
          enabled: Boolean(getVal('enabled')?.checked),
          popular: Boolean(getVal('popular')?.checked),
          name: getVal('name')?.value?.trim() || plans[pid]?.name || pid,
          amount: amt,
          price_label: formatVndClient(amt),
          original_amount: origAmt && origAmt > amt ? origAmt : null,
          original_price_label: origAmt && origAmt > amt ? formatVndClient(origAmt) : '',
          period_label: plans[pid]?.period_label || periodMap[pid],
          badge: getVal('badge')?.value?.trim() || '',
          subtitle: getVal('subtitle')?.value?.trim() || '',
          perks,
        };
      });
      return {
        ...siteConfig.data,
        plans: draftPlans,
        trial: {
          enabled: Boolean(body.querySelector('#cfg-trial-enabled')?.checked),
          days: Number(body.querySelector('#cfg-trial-days')?.value || 0),
          banner_text: body.querySelector('#cfg-trial-banner')?.value?.trim() || '',
        },
        promo: {
          enabled: Boolean(body.querySelector('#cfg-promo-enabled')?.checked),
          banner_text: body.querySelector('#cfg-promo-text')?.value?.trim() || '',
          ends_at: body.querySelector('#cfg-promo-ends')?.value?.trim() || '',
        },
      };
    };

    body.innerHTML = `
      <!-- Live Editable Pricing, Promo & Trial Panel (Instantly Syncs to Outer Cover Page!) -->
      <form id="admin-pricing-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-coral">💰 Sửa Tiền Trong Trang → Tự Động Đổi Ngay Ra Trang Bìa Ngoài</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Bảng Giá Gói Học, Dải Khuyến Mãi &amp; Dùng Thử Miễn Phí</h2>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-reset-plans">🔄 Giá mặc định</button>
            <button type="submit" class="btn btn-success btn-sm">💾 Lưu &amp; Đồng Bộ Ra Bìa Ngay</button>
          </div>
        </div>

        <!-- 3-Day Free Trial Box -->
        <div style="padding:14px 16px;border-radius:18px;background:#FFFBEB;border:2px solid #F59E0B;margin-bottom:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
            <label style="display:flex;align-items:center;gap:8px;font-weight:900;color:#78350F;cursor:pointer;">
              <input type="checkbox" id="cfg-trial-enabled" ${trial.enabled ? 'checked' : ''} style="width:20px;height:20px;" />
              🎁 Bật Dùng Thử Miễn Phí (hết hạn tự động khóa toàn bộ tính năng &amp; mở bảng thu phí)
            </label>
            <div style="display:flex;align-items:center;gap:8px;">
              <label for="cfg-trial-days" style="font-weight:800;font-size:0.86rem;color:#78350F;">Số ngày dùng thử:</label>
              <input id="cfg-trial-days" type="number" min="0" max="60" value="${Number(trial.days ?? 3)}" class="form-control" style="width:90px;padding:7px 10px;" />
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label for="cfg-trial-banner" style="font-size:0.82rem;">Lời nhắc trên thanh đếm ngược dùng thử (dùng <code>{days}</code> để tự điền số ngày)</label>
            <input id="cfg-trial-banner" type="text" maxlength="200" value="${escapeHtml(trial.banner_text || '')}" class="form-control" />
          </div>
        </div>

        <!-- Promo Ribbon Box -->
        <div style="padding:14px 16px;border-radius:18px;background:#FFF1F2;border:2px solid #FB7185;margin-bottom:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
            <label style="display:flex;align-items:center;gap:8px;font-weight:900;color:#9F1239;cursor:pointer;">
              <input type="checkbox" id="cfg-promo-enabled" ${promo.enabled ? 'checked' : ''} style="width:20px;height:20px;" />
              🔥 Bật Dải Thông Báo Khuyến Mãi Ngay Phía Trên Bảng Giá Ngoài Trang Bìa
            </label>
            <div style="display:flex;align-items:center;gap:8px;">
              <label for="cfg-promo-ends" style="font-weight:800;font-size:0.84rem;color:#9F1239;">Hạn ưu đãi (tùy chọn):</label>
              <input id="cfg-promo-ends" type="date" value="${escapeHtml(promo.ends_at || '')}" class="form-control" style="width:155px;padding:6px 10px;" />
            </div>
          </div>
          <input id="cfg-promo-text" type="text" maxlength="200" value="${escapeHtml(promo.banner_text || promo.text || '')}" class="form-control" placeholder="VD: 🎁 Giảm đặc biệt học phí đầu năm học mới cho 50 phụ huynh đầu tiên!" />
        </div>

        <!-- 3 Editable Plan Cards with Perks -->
        <div class="admin-plan-editor-grid">
          ${['monthly', 'yearly', 'lifetime']
            .map((pid) => {
              const p = plans[pid] || {};
              const perksText = Array.isArray(p.perks) ? p.perks.join('\n') : '';
              return `
                <div style="border:2px solid ${p.popular ? '#EC4899' : 'var(--border-soft)'};border-radius:20px;padding:14px;background:${p.popular ? '#FFF5F8' : '#FAFBFD'};">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:6px;flex-wrap:wrap;">
                    <strong style="color:var(--ink-900);">${pid === 'monthly' ? '🗓️ Gói Tháng' : pid === 'yearly' ? '🔥 Gói Năm' : '👑 Gói Vĩnh Viễn'}</strong>
                    <div style="display:flex;gap:10px;">
                      <label style="display:flex;align-items:center;gap:4px;font-size:0.78rem;font-weight:800;">
                        <input type="checkbox" data-pfield="${pid}:popular" ${p.popular ? 'checked' : ''} /> Nổi bật
                      </label>
                      <label style="display:flex;align-items:center;gap:4px;font-size:0.78rem;font-weight:800;">
                        <input type="checkbox" data-pfield="${pid}:enabled" ${p.enabled !== false ? 'checked' : ''} /> Hiện
                      </label>
                    </div>
                  </div>
                  <div class="form-group">
                    <label>Tên hiển thị</label>
                    <input type="text" class="form-control" data-pfield="${pid}:name" value="${escapeHtml(p.name || '')}" maxlength="60" required />
                  </div>
                  <div class="form-group">
                    <label>Giá bán (VNĐ) — đổi số tiền tại đây</label>
                    <input type="number" min="1000" max="100000000" step="1000" class="form-control" data-pfield="${pid}:amount" value="${Number(p.amount || 99000)}" required />
                  </div>
                  <div class="form-group">
                    <label>Giá gốc gạch ngang (bỏ trống nếu không giảm)</label>
                    <input type="number" min="0" max="200000000" step="1000" class="form-control" data-pfield="${pid}:original_amount" value="${p.original_amount ? Number(p.original_amount) : ''}" placeholder="VD: 199000" />
                  </div>
                  ${
                    pid !== 'lifetime'
                      ? `<div class="form-group">
                          <label>Thời hạn (số ngày)</label>
                          <input type="number" min="1" max="3650" class="form-control" data-pfield="${pid}:days" value="${Number(p.days || (pid === 'yearly' ? 365 : 30))}" required />
                        </div>`
                      : `<div class="form-group"><label>Thời hạn</label><input type="text" class="form-control" value="∞ Vĩnh viễn (trọn đời)" disabled /></div>`
                  }
                  <div class="form-group">
                    <label>Nhãn nổi bật</label>
                    <input type="text" class="form-control" data-pfield="${pid}:badge" value="${escapeHtml(p.badge || '')}" maxlength="40" />
                  </div>
                  <div class="form-group">
                    <label>Mô tả ngắn</label>
                    <input type="text" class="form-control" data-pfield="${pid}:subtitle" value="${escapeHtml(p.subtitle || '')}" maxlength="160" />
                  </div>
                  <div class="form-group" style="margin-bottom:0;">
                    <label>Quyền lợi hiển thị ngoài bìa (mỗi dòng 1 mục, tối đa 6 dòng)</label>
                    <textarea rows="3" class="form-control" data-pfield="${pid}:perks" placeholder="Mỗi dòng là 1 dấu ✓ trên thẻ giá ngoài trang bìa...">${escapeHtml(perksText)}</textarea>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <!-- LIVE Real-Time Outer-Cover Pricing Preview -->
        <div class="admin-live-preview-box">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="color:#0369A1;font-size:0.95rem;">👁️ Xem Trước Trực Tiếp Thẻ Giá Bên Ngoài Trang Bìa (Cập Nhật Ngay Khi Gõ!)</strong>
            <span class="pill pill-mint" style="font-size:0.74rem;">✓ Tự đồng bộ vào mã VietQR &amp; Trang Bìa Ngoài khi bấm Lưu</span>
          </div>
          <div id="admin-pricing-live-preview"></div>
        </div>
      </form>

      <!-- Payment Orders KPI & List -->
      <div class="dash-grid">
        <div class="kpi-card" style="border-color:#F7C948;background:#FFFDF4;">
          <div class="kpi-label">🔔 Khách Báo Đã CK</div>
          <div class="kpi-value" style="color:#B45309;">${pStats.reported}</div>
        </div>
        <div class="kpi-card" style="border-color:#86EFAC;background:#F4FFF8;">
          <div class="kpi-label">✅ Đơn Đã Thu Tiền</div>
          <div class="kpi-value" style="color:#047857;">${pStats.paid}</div>
        </div>
        <div class="kpi-card" style="border-color:#FDA4AF;background:#FFF1F2;">
          <div class="kpi-label">💰 Tổng Doanh Thu</div>
          <div class="kpi-value" style="color:#BE123C;font-size:1.4rem;">${(pStats.revenue || 0).toLocaleString('vi-VN')}đ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">📄 Tổng Đơn VietQR</div>
          <div class="kpi-value" style="color:#1D4ED8;">${pStats.total}</div>
        </div>
      </div>

      <div class="panel-card">
        <h3 style="margin-bottom:12px;">📋 Danh Sách Đơn Thanh Toán VietQR</h3>
        ${
          orders.length === 0
            ? `<div style="text-align:center;padding:28px;color:var(--ink-500);font-weight:700;">Chưa có đơn thanh toán nào.</div>`
            : `<div class="admin-user-list">
                ${orders
                  .map(
                    (o) => `
                  <article class="admin-user-card ${o.status === 'reported' ? 'is-pending' : ''}">
                    <div class="admin-user-head">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <strong style="font-size:1.06rem;color:#7C3AED;">${escapeHtml(o.code)}</strong>
                          ${renderOrderBadge(o.status)}
                          <span class="pill pill-coral">${escapeHtml(o.plan_name)} • ${escapeHtml(o.price_label)}</span>
                        </div>
                        <div class="admin-user-meta">
                          <span>👤 ${escapeHtml(o.user_name)} (${escapeHtml(o.user_email)})</span>
                          ${o.user_phone ? `<span>📞 ${escapeHtml(o.user_phone)}</span>` : ''}
                          <span>📅 Tạo: ${formatDateVN(o.created_at)}</span>
                        </div>
                      </div>
                      <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        ${
                          o.status !== 'paid'
                            ? `<button type="button" class="btn btn-success btn-sm" data-pay-act="approve" data-oid="${o.id}">✅ Xác Nhận Đã Thu ${escapeHtml(o.price_label)} &amp; Mở Khóa</button>
                               <button type="button" class="btn btn-ghost btn-sm" data-pay-act="reject" data-oid="${o.id}">❌ Từ chối</button>`
                            : `<span style="color:#047857;font-weight:900;font-size:0.86rem;">✓ Đã kích hoạt ${formatDateVN(o.paid_at)}</span>`
                        }
                      </div>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    const refreshLivePreview = () => {
      const box = body.querySelector('#admin-pricing-live-preview');
      if (box) box.innerHTML = renderPricingSectionHtml(readDraftPublicCfg(), { previewMode: true, forceShow: true });
    };
    refreshLivePreview();

    body.querySelector('#admin-pricing-form')?.addEventListener('input', refreshLivePreview);
    body.querySelector('#admin-pricing-form')?.addEventListener('change', refreshLivePreview);

    body.querySelector('#btn-reset-plans')?.addEventListener('click', async () => {
      if (!window.confirm('Khôi phục bảng giá về mặc định (99.000đ / 399.000đ / 999.000đ)?')) return;
      try {
        const res = await api.adminResetSiteConfigSection('plans');
        fullConfig = res.config || fullConfig;
        if (res.public_config) siteConfig.setConfig(res.public_config, { broadcast: true });
        sound.playCorrect();
        callbacks.showToast('🔄 Đã khôi phục bảng giá mặc định & đồng bộ ra trang bìa!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });

    body.querySelector('#admin-pricing-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nextPlans = {};
      for (const pid of ['monthly', 'yearly', 'lifetime']) {
        const getVal = (f) => body.querySelector(`[data-pfield="${pid}:${f}"]`);
        const origRaw = getVal('original_amount')?.value?.trim();
        const perks = (getVal('perks')?.value || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 6);
        nextPlans[pid] = {
          enabled: Boolean(getVal('enabled')?.checked),
          popular: Boolean(getVal('popular')?.checked),
          name: getVal('name')?.value?.trim() || pid,
          amount: Number(getVal('amount')?.value || 99000),
          original_amount: origRaw ? Number(origRaw) : null,
          badge: getVal('badge')?.value?.trim() || '',
          subtitle: getVal('subtitle')?.value?.trim() || '',
          perks,
        };
        if (pid !== 'lifetime') {
          nextPlans[pid].days = Number(getVal('days')?.value || 30);
        }
      }
      await saveConfigPatch(
        {
          plans: nextPlans,
          trial: {
            enabled: Boolean(body.querySelector('#cfg-trial-enabled')?.checked),
            days: Number(body.querySelector('#cfg-trial-days')?.value || 0),
            banner_text: body.querySelector('#cfg-trial-banner')?.value?.trim() || '',
          },
          promo: {
            enabled: Boolean(body.querySelector('#cfg-promo-enabled')?.checked),
            banner_text: body.querySelector('#cfg-promo-text')?.value?.trim() || '',
            ends_at: body.querySelector('#cfg-promo-ends')?.value?.trim() || '',
          },
        },
        '💰 Đã lưu bảng giá mới & đồng bộ NGAY LẬP TỨC ra Trang Bìa Ngoài và VietQR!'
      );
    });

    body.querySelectorAll('[data-pay-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const oid = Number(btn.dataset.oid);
        const action = btn.dataset.payAct;
        btn.disabled = true;
        try {
          const res = await api.adminResolvePayment(oid, { action });
          payData = { stats: res.stats, orders: res.orders, payment_mode: res.payment_mode, webhook_configured: res.webhook_configured };
          userData = await api.adminListUsers();
          sound.playCorrect();
          callbacks.showToast(action === 'approve' ? '✅ Đã xác nhận thanh toán & mở khóa tài khoản!' : 'Đã từ chối đơn thanh toán.', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });
  };

  /* -------------------- TAB 3: BANK, VIETQR, ZALO & AUTO MODE -------------------- */
  const paintBankTab = (body) => {
    const bank = fullConfig.bank || siteConfig.bank;
    const sampleQr = `https://img.vietqr.io/image/${encodeURIComponent(bank.bank_bin)}-${encodeURIComponent(bank.account_no)}-compact2.png?amount=${encodeURIComponent(fullConfig.plans?.monthly?.amount || 99000)}&addInfo=VHCDEMO1&accountName=${encodeURIComponent(bank.account_name)}`;
    const customQr = siteMedia.get('payment_qr');

    body.innerHTML = `
      <form id="admin-bank-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-mint">🏦 Cấu Hình VietQR Ngân Hàng &amp; Zalo</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Thông Tin Nhận Tiền &amp; Liên Hệ Hỗ Trợ</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Ngân Hàng &amp; Zalo</button>
        </div>

        <div class="pay-checkout-grid">
          <div class="admin-config-grid" style="grid-template-columns:1fr;">
            <div class="form-group">
              <label for="cfg-bank-preset">Chọn nhanh ngân hàng phổ biến (tự điền mã BIN VietQR)</label>
              <select id="cfg-bank-preset" class="form-control">
                <option value="">-- Giữ nguyên hiện tại (${escapeHtml(bank.bank_short)} · ${escapeHtml(bank.bank_bin)}) --</option>
                ${BANK_PRESETS.map((b) => `<option value="${b.bin}|${b.short}|${b.name}">${b.name} (${b.short} • BIN ${b.bin})</option>`).join('')}
              </select>
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-bank-bin">Mã BIN VietQR (6 số)</label>
                <input id="cfg-bank-bin" type="text" class="form-control" value="${escapeHtml(bank.bank_bin || '970418')}" required />
              </div>
              <div class="form-group">
                <label for="cfg-bank-short">Tên viết tắt</label>
                <input id="cfg-bank-short" type="text" class="form-control" value="${escapeHtml(bank.bank_short || 'BIDV')}" required />
              </div>
            </div>
            <div class="form-group">
              <label for="cfg-bank-name">Tên ngân hàng &amp; chi nhánh hiển thị</label>
              <input id="cfg-bank-name" type="text" class="form-control" value="${escapeHtml(bank.bank_name || '')}" required />
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-account-no">Số tài khoản</label>
                <input id="cfg-account-no" type="text" class="form-control" value="${escapeHtml(bank.account_no || '')}" required />
              </div>
              <div class="form-group">
                <label for="cfg-account-name">Chủ tài khoản (IN HOA không dấu)</label>
                <input id="cfg-account-name" type="text" class="form-control" value="${escapeHtml(bank.account_name || '')}" required />
              </div>
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-zalo-phone">Số Zalo nhận thông báo CK</label>
                <input id="cfg-zalo-phone" type="text" class="form-control" value="${escapeHtml(bank.zalo_phone || '0355346135')}" required />
              </div>
              <div class="form-group">
                <label for="cfg-hotline">Hotline hỗ trợ phụ huynh</label>
                <input id="cfg-hotline" type="text" class="form-control" value="${escapeHtml(bank.support_hotline || '')}" />
              </div>
            </div>
            <div class="admin-config-grid" style="margin-bottom:0;">
              <div class="form-group" style="margin-bottom:0;">
                <label for="cfg-facebook">Link trang Facebook (nút nổi góc phải)</label>
                <input id="cfg-facebook" type="url" class="form-control" value="${escapeHtml(bank.support_facebook || '')}" placeholder="https://facebook.com/..." />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label for="cfg-messenger">Link Messenger (nút nổi góc phải)</label>
                <input id="cfg-messenger" type="url" class="form-control" value="${escapeHtml(bank.support_messenger || '')}" placeholder="https://m.me/..." />
              </div>
            </div>
          </div>

          <div class="pay-qr-col">
            <strong style="font-size:0.9rem;color:var(--ink-700);margin-bottom:6px;display:block;">👁️ Xem trước mã VietQR tự động</strong>
            <div class="pay-qr-frame">
              <img src="${escapeHtml(sampleQr)}" alt="Xem trước VietQR" />
            </div>
            <div style="margin-top:12px;width:100%;border-top:1.5px dashed var(--border-soft);padding-top:10px;">
              <strong style="font-size:0.86rem;">📱 Hoặc up ảnh QR dự phòng từ máy tính:</strong>
              <div style="display:flex;gap:8px;margin-top:8px;justify-content:center;">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  📤 Up ảnh QR
                  <input type="file" accept="image/png,image/jpeg,image/webp" id="upload-qr-slot" style="display:none;" />
                </label>
                ${customQr ? `<button type="button" class="btn btn-ghost btn-sm" id="del-qr-slot">↩️ Mặc định</button>` : ''}
              </div>
            </div>
          </div>
        </div>
      </form>

      <!-- Approval Mode & SePay/Casso Webhook -->
      <div class="panel-card">
        <h3 style="margin-bottom:8px;">⚙️ Chế Độ Kích Hoạt Tài Khoản Khi Phụ Huynh Chuyển Khoản</h3>
        <div class="payment-mode-grid">
          <button type="button" class="payment-mode-card ${payData.payment_mode === 'strict' ? 'active' : ''}" data-set-pmode="strict">
            <strong>🛡️ Duyệt Qua Quản Trị Viên / Tự Động Webhook</strong>
            <p>Phụ huynh quét VietQR + nhắn Zalo ${escapeHtml(bank.zalo_phone)}. Bạn bấm 1 nút duyệt (hoặc tự động duyệt qua SePay/Casso trong 3 giây).</p>
          </button>
          <button type="button" class="payment-mode-card ${payData.payment_mode === 'instant24h' ? 'active' : ''}" data-set-pmode="instant24h">
            <strong>⚡ Cho Bé Vào Học LUÔN 24h Sau Khi Báo CK</strong>
            <p>Phụ huynh bấm “Tôi đã chuyển khoản” là bé vào học NGAY trong 24h trong lúc bạn đối soát giao dịch ngân hàng.</p>
          </button>
        </div>
        <div style="margin-top:12px;padding:10px 14px;border-radius:14px;background:#F8FAFC;border:1.5px dashed #CBD5E1;font-size:0.82rem;color:var(--ink-700);">
          <strong>🤖 Tự động duyệt 24/7 qua SePay / Casso:</strong> Trỏ Webhook về <code>${escapeHtml(window.location.origin)}/api/payments/webhook</code>
          (Trạng thái: ${payData.webhook_configured ? '<strong style="color:#047857;">✅ Đã cấu hình Secret</strong>' : '<strong style="color:#B45309;">⚙️ Chưa đặt biến PAYMENT_WEBHOOK_SECRET</strong>'}).
        </div>
      </div>
    `;

    body.querySelector('#cfg-bank-preset')?.addEventListener('change', (e) => {
      if (!e.target.value) return;
      const [bin, short, name] = e.target.value.split('|');
      body.querySelector('#cfg-bank-bin').value = bin;
      body.querySelector('#cfg-bank-short').value = short;
      body.querySelector('#cfg-bank-name').value = name;
    });

    body.querySelector('#admin-bank-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          bank: {
            bank_bin: body.querySelector('#cfg-bank-bin').value.trim(),
            bank_short: body.querySelector('#cfg-bank-short').value.trim(),
            bank_name: body.querySelector('#cfg-bank-name').value.trim(),
            account_no: body.querySelector('#cfg-account-no').value.trim(),
            account_name: body.querySelector('#cfg-account-name').value.trim(),
            zalo_phone: body.querySelector('#cfg-zalo-phone').value.trim(),
            support_hotline: body.querySelector('#cfg-hotline').value.trim(),
            support_facebook: body.querySelector('#cfg-facebook').value.trim(),
            support_messenger: body.querySelector('#cfg-messenger').value.trim(),
          },
        },
        '🏦 Đã lưu thông tin ngân hàng VietQR & Liên hệ (Facebook, Messenger, Zalo, Hotline)!'
      );
    });

    body.querySelector('#upload-qr-slot')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) uploadAdminSlot('payment_qr', f, 1000);
    });
    body.querySelector('#del-qr-slot')?.addEventListener('click', () => deleteAdminSlot('payment_qr'));

    body.querySelectorAll('[data-set-pmode]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api.adminUpdateSettings({ payment_mode: btn.dataset.setPmode });
          payData.payment_mode = res.payment_mode;
          sound.playCorrect();
          callbacks.showToast('⚙️ Đã đổi chế độ kích hoạt thanh toán!', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB 4: COVER SHOWCASE, THEME PALETTES & SITE BACKDROP -------------------- */
  const paintDesignAndCoverTab = (body) => {
    const br = fullConfig.brand || siteConfig.brand;
    const sliderSlots = [
      { slot: 'promo_slide_1', title: '🎞️ Thanh Chuyển Đổi Trên — Ảnh 1', hint: 'Banner ngang đầu trang (tỷ lệ ngang rộng ~16:3, mặc định Thỏ Mây 3D)', fallback: '/images/promo-banner-1.jpg', max: 1600 },
      { slot: 'promo_slide_2', title: '🎞️ Thanh Chuyển Đổi Trên — Ảnh 2', hint: 'Banner ngang đầu trang thứ 2 (tự chuyển mỗi 4.5 giây)', fallback: null, max: 1600 },
      { slot: 'promo_slide_3', title: '🎞️ Thanh Chuyển Đổi Trên — Ảnh 3', hint: 'Banner ngang đầu trang thứ 3 (tùy chọn up ảnh sự kiện/ưu đãi)', fallback: null, max: 1600 },
      { slot: 'hero_slide_1', title: '🖼️ Ảnh Bìa Lớn (Slider) — Ảnh 1', hint: 'Banner toàn chiều rộng đầu tiên (16:9, mặc định Bé học iPad)', fallback: '/images/hero-slide-1.jpg', max: 1600 },
      { slot: 'hero_slide_2', title: '🖼️ Ảnh Bìa Lớn (Slider) — Ảnh 2', hint: 'Banner toàn chiều rộng thứ 2 (16:9, mặc định Công viên 3D Cô & Bé)', fallback: '/images/hero-slide-2.jpg', max: 1600 },
      { slot: 'hero_slide_3', title: '🖼️ Ảnh Bìa Lớn (Slider) — Ảnh 3', hint: 'Banner toàn chiều rộng thứ 3 (mặc định ghép ảnh thực tế Cô Trang)', fallback: '/images/co-trang-portrait.jpg', max: 1600 },
    ];
    const coverSlots = [
      { slot: 'cover_hero_1', title: '👩‍🏫 Ảnh Chính Cô Trang (Trang Bìa)', hint: 'Khung đứng bên phải trang bìa — mặc định ảnh Cô Trang áo dài hồng', fallback: '/images/co-trang-portrait.jpg', max: 1200 },
      { slot: 'cover_hero_2', title: '🏫 Ảnh Lớp Học Thực Tế (Trang Bìa)', hint: 'Khung tròn/bo góc lồng ghép — mặc định ảnh Cô Trang dạy chữ cái', fallback: '/images/co-trang-classroom.jpg', max: 1200 },
      { slot: 'cover_bg', title: '🌈 Ảnh Nền Khu Vực Trang Bìa', hint: 'Nền riêng sau khung bìa chào mừng (tùy chọn)', fallback: null, max: 1400 },
      { slot: 'teacher_avatar', title: '🌸 Ảnh Đại Diện Cô Trang', hint: 'Hiển thị ở lời chào cô giáo trong các màn hình', fallback: '/images/co-trang-portrait.jpg', max: 600 },
      { slot: 'site_bg', title: '🖼️ Ảnh Nền Chung Toàn Trang Web', hint: 'Hiển thị cho mọi tài khoản chưa đặt ảnh nền riêng', fallback: null, max: 1400 },
    ];

    body.innerHTML = `
      <form id="admin-design-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-sun">🎨 Tùy Chỉnh Trang Bìa, Tông Màu &amp; Nội Dung Thương Hiệu</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Sửa Chữ Trang Bìa, Đổi Bảng Màu &amp; Độ Mờ Ảnh Nền</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Giao Diện</button>
        </div>

        <label style="font-weight:900;font-size:0.9rem;display:block;margin-bottom:8px;">🌈 Chọn bảng màu chủ đạo toàn trang (xem thay đổi ngay lập tức):</label>
        <div class="theme-swatch-grid" style="margin-bottom:16px;">
          ${THEME_PRESETS.map(
            (tp) => `
            <button type="button" class="theme-swatch-btn ${br.theme_preset === tp.id ? 'active' : ''}" data-pick-theme="${tp.id}">
              <span class="theme-swatch-dot" style="background:${tp.swatch};"></span>
              <span>${escapeHtml(tp.name)}</span>
            </button>`
          ).join('')}
        </div>
        <input type="hidden" id="cfg-theme-preset" value="${escapeHtml(br.theme_preset || 'sky_pastel')}" />

        <div class="admin-config-grid">
          <div class="form-group">
            <label for="cfg-site-title">Tên thương hiệu (trên thanh menu)</label>
            <input id="cfg-site-title" type="text" maxlength="50" class="form-control" value="${escapeHtml(br.site_title || '')}" required />
          </div>
          <div class="form-group">
            <label for="cfg-school-name">Tên lớp học / Trường mầm non</label>
            <input id="cfg-school-name" type="text" maxlength="100" class="form-control" value="${escapeHtml(br.school_name || '')}" />
          </div>
          <div class="form-group">
            <label for="cfg-teacher-name">Tên cô giáo hiển thị</label>
            <input id="cfg-teacher-name" type="text" maxlength="60" class="form-control" value="${escapeHtml(br.teacher_name || '')}" required />
          </div>
          <div class="form-group">
            <label for="cfg-teacher-title">Chức danh / Giới thiệu ngắn về cô giáo</label>
            <input id="cfg-teacher-title" type="text" maxlength="120" class="form-control" value="${escapeHtml(br.teacher_title || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label for="cfg-announce-bar">📢 Dải thông báo nổi bật trên đầu trang bìa (bỏ trống để ẩn)</label>
          <input id="cfg-announce-bar" type="text" maxlength="220" class="form-control" value="${escapeHtml(br.announcement_bar || '')}" />
        </div>
        <div class="form-group">
          <label for="cfg-hero-badge">Nhãn nhỏ phía trên tiêu đề trang bìa</label>
          <input id="cfg-hero-badge" type="text" maxlength="100" class="form-control" value="${escapeHtml(br.hero_badge || '')}" />
        </div>
        <div class="form-group">
          <label for="cfg-hero-title">Tiêu đề chính trang bìa</label>
          <input id="cfg-hero-title" type="text" maxlength="140" class="form-control" value="${escapeHtml(br.hero_title || '')}" required />
        </div>
        <div class="form-group">
          <label for="cfg-hero-sub">Đoạn mô tả giới thiệu trang bìa</label>
          <textarea id="cfg-hero-sub" rows="2" maxlength="320" class="form-control">${escapeHtml(br.hero_subtitle || '')}</textarea>
        </div>

        <div class="admin-config-grid" style="background:#F8FAFC;padding:12px 14px;border-radius:16px;border:1.5px solid var(--border-soft);">
          <div class="form-group" style="margin-bottom:0;">
            <label for="cfg-bg-opacity">Độ sáng phủ trắng lên ảnh nền: <strong id="cfg-bg-op-lbl">${Number(br.bg_overlay_opacity ?? 20)}%</strong></label>
            <input id="cfg-bg-opacity" type="range" min="0" max="85" step="5" value="${Number(br.bg_overlay_opacity ?? 20)}" style="width:100%;margin-top:6px;" />
          </div>
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
            <div class="form-group" style="margin-bottom:0;flex:1;">
              <label for="cfg-bg-fit">Kiểu căn ảnh nền</label>
              <select id="cfg-bg-fit" class="form-control">
                <option value="cover" ${br.bg_fit !== 'contain' ? 'selected' : ''}>Phủ kín màn hình (Cover)</option>
                <option value="contain" ${br.bg_fit === 'contain' ? 'selected' : ''}>Hiển thị trọn ảnh (Contain)</option>
              </select>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.86rem;cursor:pointer;margin-top:18px;">
              <input type="checkbox" id="cfg-sky-anim" ${br.show_sky_animation !== false ? 'checked' : ''} /> ☀️ Hoạt ảnh bầu trời mây nắng
            </label>
          </div>
        </div>
      </form>

      <!-- Upload Top Promo Slider & Main Hero Slider Images -->
      <div class="panel-card" style="margin-bottom:18px;">
        <h3 style="margin-bottom:4px;">🎞️ Quản Lý 6 Ảnh Thanh Chuyển Đổi Trên Trang Bìa (Slider)</h3>
        <p style="font-size:0.86rem;color:var(--ink-500);margin-bottom:14px;">
          Tải ảnh trực tiếp từ máy tính hoặc iPad để thay <strong>3 thanh ảnh ưu đãi trên cùng</strong> và <strong>3 ảnh bìa lớn chuyển cảnh</strong> — bấm Lưu/Up là đổi ngay lập tức ngoài trang chủ!
        </p>
        <div class="media-cms-grid">
          ${sliderSlots
            .map((s) => {
              const uploaded = siteMedia.get(s.slot);
              const preview = uploaded || s.fallback;
              return `
                <div class="media-slot-card">
                  <div class="media-slot-preview" style="height:125px;">
                    ${preview ? `<img src="${escapeHtml(preview)}" alt="${escapeHtml(s.title)}" style="object-position:center center;" />` : `<div class="media-slot-default"><span style="font-size:1.8rem;">🎞️</span><span>Dùng nền mặc định rực rỡ</span></div>`}
                  </div>
                  <strong style="font-size:0.88rem;">${escapeHtml(s.title)}</strong>
                  <div style="font-size:0.75rem;color:var(--ink-500);font-weight:700;">${escapeHtml(s.hint)}</div>
                  <div style="display:flex;gap:6px;margin-top:auto;">
                    <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;">
                      📤 Thay ảnh
                      <input type="file" accept="image/png,image/jpeg,image/webp" data-design-upload="${s.slot}" data-max="${s.max}" style="display:none;" />
                    </label>
                    ${uploaded ? `<button type="button" class="btn btn-ghost btn-sm" data-design-del="${s.slot}">↩️ Mặc định</button>` : ''}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>

      <!-- Upload Cover Photos & Global Site Background from Computer -->
      <div class="panel-card">
        <h3 style="margin-bottom:4px;">📤 Upload Ảnh Trang Bìa Cô Trang &amp; Ảnh Nền Từ Máy Tính</h3>
        <p style="font-size:0.86rem;color:var(--ink-500);margin-bottom:14px;">
          Chọn ảnh PNG/JPG/WebP từ máy tính hoặc iPad — hệ thống tự nén nhẹ và thay ngay trên trang bìa!
        </p>
        <div class="media-cms-grid">
          ${coverSlots
            .map((s) => {
              const uploaded = siteMedia.get(s.slot);
              const preview = uploaded || s.fallback;
              return `
                <div class="media-slot-card">
                  <div class="media-slot-preview" style="height:145px;">
                    ${preview ? `<img src="${escapeHtml(preview)}" alt="${escapeHtml(s.title)}" style="object-position:center top;" />` : `<div class="media-slot-default"><span style="font-size:1.8rem;">🖼️</span><span>Chưa up ảnh</span></div>`}
                  </div>
                  <strong style="font-size:0.9rem;">${escapeHtml(s.title)}</strong>
                  <div style="font-size:0.76rem;color:var(--ink-500);font-weight:700;">${escapeHtml(s.hint)}</div>
                  <div style="display:flex;gap:6px;margin-top:auto;">
                    <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;">
                      📤 Up từ máy
                      <input type="file" accept="image/png,image/jpeg,image/webp" data-design-upload="${s.slot}" data-max="${s.max}" style="display:none;" />
                    </label>
                    ${uploaded ? `<button type="button" class="btn btn-ghost btn-sm" data-design-del="${s.slot}">↩️ Mặc định</button>` : ''}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-pick-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tp = btn.dataset.pickTheme;
        body.querySelector('#cfg-theme-preset').value = tp;
        document.documentElement.dataset.theme = tp;
        body.querySelectorAll('[data-pick-theme]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const opSlider = body.querySelector('#cfg-bg-opacity');
    const opLbl = body.querySelector('#cfg-bg-op-lbl');
    opSlider?.addEventListener('input', () => {
      if (opLbl) opLbl.textContent = `${opSlider.value}%`;
      document.body.style.setProperty('--custom-bg-overlay', (Number(opSlider.value) / 100).toFixed(2));
    });

    body.querySelector('#admin-design-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          brand: {
            theme_preset: body.querySelector('#cfg-theme-preset').value,
            site_title: body.querySelector('#cfg-site-title').value.trim(),
            school_name: body.querySelector('#cfg-school-name').value.trim(),
            teacher_name: body.querySelector('#cfg-teacher-name').value.trim(),
            teacher_title: body.querySelector('#cfg-teacher-title').value.trim(),
            announcement_bar: body.querySelector('#cfg-announce-bar').value.trim(),
            hero_badge: body.querySelector('#cfg-hero-badge').value.trim(),
            hero_title: body.querySelector('#cfg-hero-title').value.trim(),
            hero_subtitle: body.querySelector('#cfg-hero-sub').value.trim(),
            bg_overlay_opacity: Number(body.querySelector('#cfg-bg-opacity').value || 20),
            bg_fit: body.querySelector('#cfg-bg-fit').value,
            show_sky_animation: Boolean(body.querySelector('#cfg-sky-anim').checked),
          },
        },
        '🎨 Đã lưu giao diện & nội dung trang bìa thành công!'
      );
    });

    body.querySelectorAll('[data-design-upload]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAdminSlot(inp.dataset.designUpload, f, Number(inp.dataset.max || 1400));
      });
    });
    body.querySelectorAll('[data-design-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteAdminSlot(btn.dataset.designDel));
    });
  };

  /* -------------------- TAB 5: CERTIFICATE STUDIO & BONUS POINTS RULES -------------------- */
  const paintCertAndPointsTab = (body) => {
    const cc = fullConfig.certificate || siteConfig.certificate;
    const pts = fullConfig.points || siteConfig.points;
    const certBg = siteMedia.get('cert_bg');
    const previewCert = {
      id: 'preview',
      title: cc.cert_title || 'PHIẾU BÉ NGOAN',
      reason: 'Hoàn thành xuất sắc thử thách học tập cùng Vuihoccungcon',
      praise_note: cc.cert_default_note || 'Con rất ngoan, tập trung và hoàn thành xuất sắc bài học hôm nay!',
      issuer_name: cc.cert_signer_role ? `${cc.cert_signer_name || 'Cô Trang'} • ${cc.cert_signer_role}` : cc.cert_signer_name || 'Cô Trang',
      theme: 'rose',
      flowers: 3,
      awarded_at: new Date().toISOString(),
    };

    body.innerHTML = `
      <form id="admin-cert-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-pink">🏅 Studio Thiết Kế Phiếu Bé Ngoan &amp; Luật Điểm Thưởng</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Tùy Chỉnh Mẫu Phiếu Bé Ngoan, Up Khung Từ Máy &amp; Cài Điểm</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Cài Đặt Phiếu &amp; Điểm</button>
        </div>

        <div class="pay-checkout-grid">
          <div>
            <div class="form-group">
              <label for="cfg-cert-org">Dòng chữ trên dải ruy-băng đầu phiếu</label>
              <input id="cfg-cert-org" type="text" maxlength="90" class="form-control" value="${escapeHtml(cc.cert_org || '')}" />
            </div>
            <div class="form-group">
              <label for="cfg-cert-title">Tiêu đề chính Phiếu Bé Ngoan</label>
              <input id="cfg-cert-title" type="text" maxlength="60" class="form-control" value="${escapeHtml(cc.cert_title || '')}" />
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-cert-signer">Tên cô giáo / người ký</label>
                <input id="cfg-cert-signer" type="text" maxlength="60" class="form-control" value="${escapeHtml(cc.cert_signer_name || '')}" />
              </div>
              <div class="form-group">
                <label for="cfg-cert-role">Chức danh</label>
                <input id="cfg-cert-role" type="text" maxlength="80" class="form-control" value="${escapeHtml(cc.cert_signer_role || '')}" />
              </div>
            </div>
            <div class="form-group">
              <label for="cfg-cert-note">Lời khen mặc định</label>
              <textarea id="cfg-cert-note" rows="2" maxlength="240" class="form-control">${escapeHtml(cc.cert_default_note || '')}</textarea>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.88rem;cursor:pointer;margin-bottom:10px;">
              <input type="checkbox" id="cfg-cert-photo" ${cc.show_child_photo !== false ? 'checked' : ''} /> 📸 Tự động in ảnh đại diện thật của bé lên góc Phiếu Bé Ngoan
            </label>

            <div style="padding:12px;border-radius:16px;background:#FFFBEB;border:2px solid #FDE68A;">
              <strong style="font-size:0.9rem;color:#92400E;">🖼️ Thay Ảnh Nền / Khung Phiếu Bé Ngoan Từ Máy Tính</strong>
              <p style="font-size:0.78rem;color:#78350F;margin:4px 0 8px;">Up ảnh khung hoa, ảnh trường lớp hoặc thiết kế Canva PNG/JPG từ máy tính — tự áp dụng vào cả bản tải về in!</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <label class="btn btn-coral btn-sm" style="cursor:pointer;">
                  📤 Up Ảnh Phiếu Bé Ngoan Từ Máy
                  <input type="file" accept="image/png,image/jpeg,image/webp" id="upload-cert-bg" style="display:none;" />
                </label>
                ${certBg ? `<button type="button" class="btn btn-ghost btn-sm" id="del-cert-bg">↩️ Khôi phục khung mặc định</button>` : ''}
              </div>
            </div>
          </div>

          <div>
            <strong style="font-size:0.9rem;color:var(--ink-700);display:block;margin-bottom:8px;">👁️ Xem trước trực tiếp Phiếu Bé Ngoan</strong>
            <div class="cert-svg-wrap" style="border-radius:18px;overflow:hidden;border:2px solid var(--border-soft);">
              ${renderCertificateSvg(previewCert, 'Bé Bông', certBg, {
                certOrg: cc.cert_org,
                certTitle: cc.cert_title,
                signerName: cc.cert_signer_name,
                signerRole: cc.cert_signer_role,
                childPhotoUrl: cc.show_child_photo !== false ? siteMedia.getTeacherAvatar() : null,
                animate: false,
              })}
            </div>
          </div>
        </div>

        <hr style="border:none;border-top:2px dashed var(--border-soft);margin:18px 0;" />

        <h3 style="margin-bottom:10px;">🏆 Luật Cộng Điểm Thưởng Tự Động &amp; Quyền Tự Đổi Ảnh Của Phụ Huynh</h3>
        <div class="admin-plan-editor-grid">
          <div class="form-group">
            <label for="cfg-pts-game">Điểm mỗi khi bé chơi xong 1 trò</label>
            <input id="cfg-pts-game" type="number" min="0" max="200" class="form-control" value="${Number(pts.points_per_game ?? 10)}" />
          </div>
          <div class="form-group">
            <label for="cfg-pts-bonus3">Thưởng thêm khi đạt 3 Hoa Bé Ngoan</label>
            <input id="cfg-pts-bonus3" type="number" min="0" max="500" class="form-control" value="${Number(pts.points_bonus_3flowers ?? 20)}" />
          </div>
          <div class="form-group">
            <label for="cfg-pts-checkin">Điểm khi bé điểm danh mỗi ngày</label>
            <input id="cfg-pts-checkin" type="number" min="0" max="200" class="form-control" value="${Number(pts.daily_checkin_points ?? 5)}" />
          </div>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:6px;">
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.88rem;cursor:pointer;">
            <input type="checkbox" id="cfg-allow-pbg" ${pts.allow_parent_custom_bg !== false ? 'checked' : ''} /> 🌄 Cho phép phụ huynh tự up ảnh nền riêng cho tài khoản của mình
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.88rem;cursor:pointer;">
            <input type="checkbox" id="cfg-allow-pav" ${pts.allow_parent_avatar_upload !== false ? 'checked' : ''} /> 📸 Cho phép phụ huynh tự up ảnh đại diện tài khoản &amp; ảnh bé
          </label>
        </div>
      </form>
    `;

    body.querySelector('#upload-cert-bg')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) uploadAdminSlot('cert_bg', f, 1400);
    });
    body.querySelector('#del-cert-bg')?.addEventListener('click', () => deleteAdminSlot('cert_bg'));

    body.querySelector('#admin-cert-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          certificate: {
            cert_org: body.querySelector('#cfg-cert-org').value.trim(),
            cert_title: body.querySelector('#cfg-cert-title').value.trim(),
            cert_signer_name: body.querySelector('#cfg-cert-signer').value.trim(),
            cert_signer_role: body.querySelector('#cfg-cert-role').value.trim(),
            cert_default_note: body.querySelector('#cfg-cert-note').value.trim(),
            show_child_photo: Boolean(body.querySelector('#cfg-cert-photo').checked),
          },
          points: {
            points_per_game: Number(body.querySelector('#cfg-pts-game').value || 0),
            points_bonus_3flowers: Number(body.querySelector('#cfg-pts-bonus3').value || 0),
            daily_checkin_points: Number(body.querySelector('#cfg-pts-checkin').value || 0),
            allow_parent_custom_bg: Boolean(body.querySelector('#cfg-allow-pbg').checked),
            allow_parent_avatar_upload: Boolean(body.querySelector('#cfg-allow-pav').checked),
          },
        },
        '🏅 Đã lưu mẫu Phiếu Bé Ngoan & luật điểm thưởng!'
      );
    });
  };

  /* -------------------- TAB 6: SCHOOL EVENTS CALENDAR + 13 WORLD CARDS MEDIA -------------------- */
  const paintEventsAndWorldsTab = (body) => {
    const editingEv = editingEventId ? eventsList.find((x) => x.id === editingEventId) : null;
    const todayIso = new Date().toISOString().slice(0, 10);

    body.innerHTML = `
      <!-- v11.3: Publish Numbered Release & New Games Notification to All Parents -->
      <form id="admin-release-form" class="panel-card" style="margin-bottom:18px;border:2.5px solid #93C5FD;background:linear-gradient(135deg,#EFF6FF 0%,#FFFFFF 65%,#ECFDF5 100%);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h2 style="font-size:1.22rem;margin:0;">🚀 Phát Hành Phiên Bản Mới &amp; Báo Trò Chơi Mới Cho Khách Hàng</h2>
            <p style="font-size:0.84rem;color:var(--ink-500);margin:2px 0 0;">
              Mỗi phiên bản được đánh số rõ ràng (VD: <code>v11.4</code>) → Chuông thông báo của toàn bộ phụ huynh sẽ bật đỏ kèm nút <strong>🔄 Cập nhật ngay</strong>!
            </p>
          </div>
          <span class="pill pill-sky" id="admin-rel-current-pill">Đang kiểm tra phiên bản...</span>
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label for="rel-version">Số phiên bản *</label>
            <input id="rel-version" class="form-control" type="text" required placeholder="v11.4" maxlength="20" />
          </div>
          <div class="form-group">
            <label for="rel-total-games">Tổng số trò chơi sau cập nhật</label>
            <input id="rel-total-games" class="form-control" type="number" min="1" max="9999" value="${ALL_GAMES.length}" />
          </div>
        </div>
        <div class="form-group">
          <label for="rel-title">Tiêu đề phiên bản cập nhật *</label>
          <input id="rel-title" class="form-control" type="text" required maxlength="140" placeholder="VD: Thêm 10 trò chơi mới & nâng cấp giọng Cô Trang!" />
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label for="rel-notes">Nội dung mới (mỗi dòng 1 mục)</label>
            <textarea id="rel-notes" class="form-control" rows="3" placeholder="Thêm trò chơi Đếm Sao Vũ Trụ&#10;Tối ưu âm thanh mượt hơn cho iPad"></textarea>
          </div>
          <div class="form-group">
            <label for="rel-games">Danh sách trò chơi mới (mỗi dòng 1 tên trò, tuỳ chọn)</label>
            <textarea id="rel-games" class="form-control" rows="3" placeholder="🚀 Đếm Sao Vũ Trụ&#10;🎨 Tô Màu Khủng Long"></textarea>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div id="admin-rel-list-mini" style="font-size:0.8rem;color:var(--ink-600);font-weight:700;"></div>
          <button type="submit" class="btn btn-coral btn-sm" id="rel-publish-btn">🚀 Đăng Phiên Bản Mới &amp; Gửi Thông Báo</button>
        </div>
      </form>

      <!-- Create / Edit School Event Form -->
      <form id="admin-event-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <span class="pill pill-coral">📅 Đăng Sự Kiện Theo Ngày Tháng &amp; Gửi Thông Báo Phụ Huynh</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">${editingEv ? `✏️ Đang sửa sự kiện: ${escapeHtml(editingEv.title)}` : '➕ Tạo Sự Kiện / Thông Báo Mới'}</h2>
          </div>
          <div style="display:flex;gap:8px;">
            ${editingEv ? `<button type="button" class="btn btn-ghost btn-sm" id="cancel-edit-ev">Hủy sửa</button>` : ''}
            <button type="submit" class="btn btn-success btn-sm">${editingEv ? '💾 Cập nhật sự kiện' : '🚀 Đăng Sự Kiện & Gửi Thông Báo'}</button>
          </div>
        </div>

        <div class="admin-config-grid">
          <div class="form-group">
            <label for="ev-title">Tiêu đề sự kiện / thông báo *</label>
            <input id="ev-title" type="text" maxlength="120" class="form-control" required placeholder="VD: 🎉 Lễ Hội Trung Thu & Thi Vẽ Tranh Cho Bé" value="${escapeHtml(editingEv?.title || '')}" />
          </div>
          <div class="admin-config-grid">
            <div class="form-group">
              <label for="ev-category">Phân loại</label>
              <select id="ev-category" class="form-control">
                ${Object.entries(EVENT_CATEGORIES)
                  .map(([k, v]) => `<option value="${k}" ${(editingEv?.category || 'festival') === k ? 'selected' : ''}>${v.label}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label for="ev-date">Ngày diễn ra *</label>
              <input id="ev-date" type="date" class="form-control" required value="${escapeHtml(editingEv?.event_date || todayIso)}" />
            </div>
          </div>
          <div class="form-group">
            <label for="ev-time">Khung giờ (tùy chọn)</label>
            <input id="ev-time" type="text" maxlength="40" class="form-control" placeholder="VD: 08:30 - 11:00" value="${escapeHtml(editingEv?.event_time || '')}" />
          </div>
          <div class="form-group">
            <label for="ev-location">Địa điểm</label>
            <input id="ev-location" type="text" maxlength="140" class="form-control" placeholder="VD: Vuihoccungcon" value="${escapeHtml(editingEv?.location || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label for="ev-summary">Tóm tắt ngắn (hiện trên chuông thông báo &amp; thẻ sự kiện)</label>
          <input id="ev-summary" type="text" maxlength="240" class="form-control" placeholder="1-2 câu ngắn gọn để phụ huynh nắm ngay nội dung..." value="${escapeHtml(editingEv?.summary || '')}" />
        </div>
        <div class="form-group">
          <label for="ev-content">Nội dung chi tiết sự kiện</label>
          <textarea id="ev-content" rows="3" maxlength="2500" class="form-control" placeholder="Viết lịch trình chi tiết, đồ dùng bé cần chuẩn bị, phần thưởng...">${escapeHtml(editingEv?.content || '')}</textarea>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div style="display:flex;gap:16px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;cursor:pointer;">
              <input type="checkbox" id="ev-pinned" ${editingEv?.pinned ? 'checked' : ''} /> 📌 Ghim nổi bật lên đầu trang chủ phụ huynh
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;cursor:pointer;">
              <input type="checkbox" id="ev-notify" ${editingEv ? (editingEv.notify_parents ? 'checked' : '') : 'checked'} /> 🔔 Bật thông báo chuông đỏ cho phụ huynh
            </label>
          </div>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
            🖼️ Đính kèm ảnh minh họa (tùy chọn)
            <input type="file" accept="image/png,image/jpeg,image/webp" id="ev-img-file" style="display:none;" />
          </label>
        </div>
      </form>

      <!-- Existing Events List -->
      <div class="panel-card" style="margin-bottom:18px;">
        <h3 style="margin-bottom:12px;">📋 Danh Sách Sự Kiện Đã Đăng (${eventsList.length})</h3>
        ${
          eventsList.length === 0
            ? `<div style="text-align:center;padding:26px;color:var(--ink-500);font-weight:700;">Chưa có sự kiện nào. Tạo sự kiện đầu tiên ở khung trên để gửi thông báo tới phụ huynh nhé!</div>`
            : `<div class="admin-user-list">
                ${eventsList
                  .map((ev) => {
                    const cat = EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.notice;
                    return `
                      <article class="admin-user-card ${ev.pinned ? 'is-pending' : ''}">
                        <div class="admin-user-head" style="gap:12px;">
                          <div style="display:flex;gap:12px;align-items:center;flex:1;">
                            ${ev.image_url ? `<img src="${escapeHtml(ev.image_url)}" alt="" style="width:76px;height:60px;object-fit:cover;border-radius:12px;border:1.5px solid var(--border-soft);flex-shrink:0;" />` : ''}
                            <div>
                              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span class="pill" style="background:${cat.bg};color:${cat.color};font-size:0.74rem;padding:2px 8px;">${cat.label}</span>
                                ${ev.pinned ? '<span class="pill pill-sun" style="font-size:0.72rem;padding:2px 8px;">📌 Ghim</span>' : ''}
                                <strong style="font-size:1rem;">${escapeHtml(ev.title)}</strong>
                              </div>
                              <div class="admin-user-meta">
                                <span>📅 ${formatDateVN(ev.event_date)} ${ev.event_time ? `(${escapeHtml(ev.event_time)})` : ''}</span>
                                <span>👁️ ${ev.read_count || 0} phụ huynh đã đọc</span>
                                <span style="color:#047857;font-weight:900;">✅ ${ev.going_count || 0} bé đăng ký tham gia</span>
                              </div>
                            </div>
                          </div>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                              🖼️ Ảnh
                              <input type="file" accept="image/png,image/jpeg,image/webp" data-ev-upload="${ev.id}" style="display:none;" />
                            </label>
                            <button type="button" class="btn btn-primary btn-sm" data-ev-edit="${ev.id}">✏️ Sửa</button>
                            <button type="button" class="btn btn-ghost btn-sm" data-ev-del="${ev.id}">🗑️</button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>

      <!-- 16 World Card Covers -->
      <div class="panel-card">
        <h3 style="margin-bottom:4px;">🗺️ Tùy Chỉnh Ảnh Bìa Cho ${TOPICS.length} Thế Giới Trò Chơi (${ALL_GAMES.length} Trò)</h3>
        <p style="font-size:0.84rem;color:var(--ink-500);margin-bottom:12px;">Bấm chọn ảnh trên bất kỳ thế giới nào để thay hình minh họa cho thẻ chủ đề.</p>
        <div class="media-cms-grid">
          ${TOPICS.map((t) => {
            const slot = `world_card:${t.id}`;
            const cur = siteMedia.get(slot);
            return `
              <div class="media-slot-card">
                <div class="media-slot-preview" style="height:98px;">
                  ${cur ? `<img src="${escapeHtml(cur)}" alt="${escapeHtml(t.title)}" />` : `<div class="media-slot-default">${renderIconSvg(t.icon, 42)}<span>Mặc định</span></div>`}
                </div>
                <strong style="font-size:0.86rem;">${escapeHtml(t.title)}</strong>
                <div style="display:flex;gap:6px;margin-top:auto;">
                  <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;font-size:0.78rem;">
                    📤 Đổi ảnh
                    <input type="file" accept="image/png,image/jpeg,image/webp" data-world-upload="${slot}" style="display:none;" />
                  </label>
                  ${cur ? `<button type="button" class="btn btn-ghost btn-sm" data-world-del="${slot}">↩️</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    // Populate next version suggestion & recent numbered releases
    api.adminNextRelease().then((info) => {
      const verInp = body.querySelector('#rel-version');
      const pill = body.querySelector('#admin-rel-current-pill');
      if (verInp && !verInp.value) verInp.value = info.next_version || 'v11.4';
      if (pill) pill.textContent = `Hiện tại: ${info.current || 'v11.3'} • Đề xuất: ${info.next_version || 'v11.4'}`;
    }).catch(() => {});

    api.getAppReleases().then((rinfo) => {
      const mini = body.querySelector('#admin-rel-list-mini');
      if (mini && Array.isArray(rinfo.releases)) {
        mini.textContent = `Đã phát hành (${rinfo.releases.length}): ${rinfo.releases.slice(0, 5).map((r) => r.version).join(' • ')}`;
      }
    }).catch(() => {});

    body.querySelector('#admin-release-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#rel-publish-btn');
      const version = (body.querySelector('#rel-version')?.value || '').trim();
      const title = (body.querySelector('#rel-title')?.value || '').trim();
      const notes = (body.querySelector('#rel-notes')?.value || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const new_games = (body.querySelector('#rel-games')?.value || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((line) => ({ id: '', name: line, emoji: '🎮' }));
      const total_games = Number(body.querySelector('#rel-total-games')?.value || ALL_GAMES.length);
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Đang phát hành...';
      }
      try {
        const res = await api.adminPublishRelease({ version, title, notes, new_games, total_games });
        sound.playCorrect();
        showToast(`🚀 Đã phát hành ${res.release?.version || version}! Tất cả phụ huynh sẽ nhận thông báo cập nhật ngay!`, 'success');
        paintEventsAndWorldsTab(body);
      } catch (err) {
        sound.playRetry();
        showToast(err.message || 'Không phát hành được phiên bản.', 'error');
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🚀 Đăng Phiên Bản Mới & Gửi Thông Báo';
        }
      }
    });

    body.querySelector('#cancel-edit-ev')?.addEventListener('click', () => {
      editingEventId = null;
      paintEventsAndWorldsTab(body);
    });

    body.querySelector('#admin-event-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: body.querySelector('#ev-title').value.trim(),
        category: body.querySelector('#ev-category').value,
        event_date: body.querySelector('#ev-date').value,
        event_time: body.querySelector('#ev-time').value.trim(),
        location: body.querySelector('#ev-location').value.trim(),
        summary: body.querySelector('#ev-summary').value.trim(),
        content: body.querySelector('#ev-content').value.trim(),
        pinned: Boolean(body.querySelector('#ev-pinned').checked),
        notify_parents: Boolean(body.querySelector('#ev-notify').checked),
      };
      const imgFile = body.querySelector('#ev-img-file')?.files?.[0] || null;
      try {
        const res = editingEventId
          ? await api.adminUpdateEvent(editingEventId, payload)
          : await api.adminCreateEvent(payload);
        const savedId = res.event?.id || editingEventId;
        if (savedId) editingEventId = savedId;
        if (imgFile && savedId) {
          const blob = await compressImageFile(imgFile, 1200);
          await api.adminUploadMedia(`event_img:${savedId}`, blob);
        }
        editingEventId = null;
        const fresh = await api.adminListEvents();
        eventsList = fresh.events || [];
        if (callbacks.onEventsRefresh) await callbacks.onEventsRefresh();
        sound.playCorrect();
        callbacks.showToast('📅 Đã đăng sự kiện & gửi thông báo tới phụ huynh!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });

    body.querySelectorAll('[data-ev-edit]').forEach((btn) =>
      btn.addEventListener('click', () => {
        editingEventId = Number(btn.dataset.evEdit);
        paintEventsAndWorldsTab(body);
        body.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );

    body.querySelectorAll('[data-ev-del]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const eid = Number(btn.dataset.evDel);
        if (!window.confirm('Xóa sự kiện này?')) return;
        try {
          const res = await api.adminDeleteEvent(eid);
          eventsList = res.events || [];
          if (editingEventId === eid) editingEventId = null;
          if (callbacks.onEventsRefresh) await callbacks.onEventsRefresh();
          callbacks.showToast('🗑️ Đã xóa sự kiện.', 'info');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      })
    );

    body.querySelectorAll('[data-ev-upload]').forEach((inp) =>
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAdminSlot(`event_img:${inp.dataset.evUpload}`, f, 1200);
      })
    );

    body.querySelectorAll('[data-world-upload]').forEach((inp) =>
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAdminSlot(inp.dataset.worldUpload, f, 1000);
      })
    );
    body.querySelectorAll('[data-world-del]').forEach((btn) =>
      btn.addEventListener('click', () => deleteAdminSlot(btn.dataset.worldDel))
    );
  };

  /* -------------------- TAB 7: DISPLAY CONTROLS, SAFE SCREEN-TIME & JSON BACKUP / ROLLBACK -------------------- */
  const paintSystemSafetyTab = (body) => {
    const dp = fullConfig.display || siteConfig.display;
    const sf = fullConfig.safety || siteConfig.safety;

    body.innerHTML = `
      <form id="admin-system-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-mint">⚙️ Cài Đặt Chuyên Sâu: Hiển Thị Trang Bìa &amp; Thời Gian Học An Toàn</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Bật/Tắt Mục Trang Bìa, Cỡ Chữ, Giới Hạn 15–20 Phút &amp; Khóa Bé Tập Trung</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Cài Đặt Chuyên Sâu</button>
        </div>

        <h3 style="margin-bottom:10px;">🖥️ 1. Kiểm Soát Hiển Thị Trang Bìa Ngoài &amp; Kiểu Giao Diện</h3>
        <div style="display:grid;gap:8px;margin-bottom:14px;">
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.9rem;cursor:pointer;">
            <input type="checkbox" id="cfg-disp-pricing" ${dp.show_pricing !== false ? 'checked' : ''} /> 💳 Hiển thị Khu Vực Bảng Giá Gói Học trên Trang Bìa Ngoài
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.9rem;cursor:pointer;">
            <input type="checkbox" id="cfg-disp-filter" ${dp.show_smart_filter !== false ? 'checked' : ''} /> 🧭 Hiển thị Bộ Lọc Gợi Ý Thông Minh (Thiết bị / Mục tiêu / Ngân sách) trên Trang Bìa Ngoài
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.9rem;cursor:pointer;">
            <input type="checkbox" id="cfg-disp-roadmap" ${dp.show_roadmap !== false ? 'checked' : ''} /> 🗺️ Hiển thị Lộ Trình 4 Chặng × 5 Lĩnh Vực Bộ GD&amp;ĐT trên Trang Bìa Ngoài
          </label>
        </div>

        <div class="admin-config-grid" style="margin-bottom:14px;">
          <div class="form-group">
            <label for="cfg-disp-scale">Cỡ chữ toàn ứng dụng: <strong id="cfg-disp-scale-lbl">${Number(dp.font_scale || 100)}%</strong></label>
            <input id="cfg-disp-scale" type="range" min="90" max="125" step="5" value="${Number(dp.font_scale || 100)}" style="width:100%;margin-top:8px;" />
          </div>
          <div class="form-group">
            <label for="cfg-disp-radius">Độ bo tròn thẻ giao diện</label>
            <select id="cfg-disp-radius" class="form-control">
              <option value="sharp" ${dp.card_radius === 'sharp' ? 'selected' : ''}>Gọn gàng (12px)</option>
              <option value="round" ${dp.card_radius !== 'sharp' && dp.card_radius !== 'pill' ? 'selected' : ''}>Mềm mại mầm non (22px • Khuyên dùng)</option>
              <option value="pill" ${dp.card_radius === 'pill' ? 'selected' : ''}>Siêu tròn dễ thương (30px)</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="cfg-disp-footer">Chữ chân trang (Footer) hiển thị cuối Trang Bìa Ngoài</label>
          <input id="cfg-disp-footer" type="text" maxlength="220" class="form-control" value="${escapeHtml(dp.footer_text || '')}" />
        </div>

        <hr style="border:none;border-top:2px dashed var(--border-soft);margin:18px 0;" />

        <h3 style="margin-bottom:10px;">🛡️ 2. Thời Gian Học An Toàn Cho Mắt Bé (15–20 Phút/Lần) &amp; Khóa Bé Tập Trung</h3>
        <div class="admin-config-grid">
          <div class="form-group">
            <label for="cfg-safe-session">Nhắc nghỉ mắt sau mỗi phiên (phút — khuyên dùng 15–20p)</label>
            <input id="cfg-safe-session" type="number" min="5" max="60" class="form-control" value="${Number(sf.session_limit_min ?? 20)}" />
          </div>
          <div class="form-group">
            <label for="cfg-safe-daily">Tổng thời lượng tối đa mỗi ngày (phút — khuyên dùng 60p)</label>
            <input id="cfg-safe-daily" type="number" min="10" max="240" class="form-control" value="${Number(sf.daily_limit_min ?? 60)}" />
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.9rem;cursor:pointer;margin-bottom:12px;">
          <input type="checkbox" id="cfg-safe-kidlock" ${sf.enable_kid_lock !== false ? 'checked' : ''} /> 🔒 Bật nút “Chế Độ Bé Tập Trung” &amp; Hướng dẫn Guided Access iPad/iPhone/Windows/Mac trên thanh đầu trang
        </label>
        <div class="form-group" style="margin-bottom:0;">
          <label for="cfg-safe-break">Lời Cô Trang nhắc bé khi đến giờ nghỉ mắt</label>
          <textarea id="cfg-safe-break" rows="2" maxlength="240" class="form-control">${escapeHtml(sf.break_reminder_text || '')}</textarea>
        </div>
      </form>

      <!-- JSON Backup, Restore & 1-Click Rollback -->
      <div class="panel-card">
        <span class="pill pill-sun">💾 Sao Lưu, Nhập Cấu Hình &amp; Hoàn Tác An Toàn</span>
        <h3 style="margin-top:8px;margin-bottom:6px;">Không Bao Giờ Lo Sửa Nhầm — Xuất/Nhập JSON &amp; Hoàn Tác 1 Bấm</h3>
        <p style="font-size:0.86rem;color:var(--ink-500);margin-bottom:14px;">
          Tải toàn bộ cấu hình (Bảng giá, Ngân hàng, Giao diện, Phiếu Bé Ngoan, Thời gian học) về máy tính dạng tệp JSON để dự phòng, hoặc khôi phục lại ngay bản trước khi chỉnh sửa!
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-export-cfg">📥 Xuất Sao Lưu JSON</button>
          <label class="btn btn-sun btn-sm" style="cursor:pointer;">
            📤 Nhập Tệp Sao Lưu JSON
            <input type="file" accept="application/json,.json" id="inp-import-cfg" style="display:none;" />
          </label>
          <button type="button" class="btn btn-coral btn-sm" id="btn-rollback-cfg">↩️ Hoàn Tác Về Bản Trước (Rollback)</button>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-reset-sys-cfg">🔄 Mặc Định Hiển Thị &amp; An Toàn</button>
        </div>
      </div>
    `;

    const scaleSlider = body.querySelector('#cfg-disp-scale');
    const scaleLbl = body.querySelector('#cfg-disp-scale-lbl');
    scaleSlider?.addEventListener('input', () => {
      if (scaleLbl) scaleLbl.textContent = `${scaleSlider.value}%`;
      document.documentElement.style.fontSize = `${(Number(scaleSlider.value) / 100) * 16}px`;
    });

    body.querySelector('#admin-system-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          display: {
            show_pricing: Boolean(body.querySelector('#cfg-disp-pricing').checked),
            show_smart_filter: Boolean(body.querySelector('#cfg-disp-filter').checked),
            show_roadmap: Boolean(body.querySelector('#cfg-disp-roadmap').checked),
            font_scale: Number(body.querySelector('#cfg-disp-scale').value || 100),
            card_radius: body.querySelector('#cfg-disp-radius').value,
            footer_text: body.querySelector('#cfg-disp-footer').value.trim(),
          },
          safety: {
            session_limit_min: Number(body.querySelector('#cfg-safe-session').value || 20),
            daily_limit_min: Number(body.querySelector('#cfg-safe-daily').value || 60),
            enable_kid_lock: Boolean(body.querySelector('#cfg-safe-kidlock').checked),
            break_reminder_text: body.querySelector('#cfg-safe-break').value.trim(),
          },
        },
        '⚙️ Đã lưu cài đặt Hiển Thị & Thời Gian Học An Toàn trên toàn trang!'
      );
    });

    body.querySelector('#btn-export-cfg')?.addEventListener('click', async () => {
      try {
        const res = await api.adminExportSiteConfig();
        const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cotrang-kids-config-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        callbacks.showToast('📥 Đã tải tệp sao lưu cấu hình JSON về máy!', 'success');
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });

    body.querySelector('#inp-import-cfg')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const parsed = JSON.parse(txt);
        const res = await api.adminImportSiteConfig(parsed);
        fullConfig = res.config || fullConfig;
        if (res.public_config) siteConfig.setConfig(res.public_config, { broadcast: true });
        sound.playCorrect();
        callbacks.showToast('📤 Đã nhập cấu hình JSON thành công & đồng bộ ra trang bìa!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(`Lỗi đọc tệp JSON: ${err.message}`, 'error');
      }
    });

    body.querySelector('#btn-rollback-cfg')?.addEventListener('click', async () => {
      if (!window.confirm('Hoàn tác cấu hình về bản ngay trước lần nhập/đặt lại gần nhất?')) return;
      try {
        const res = await api.adminRollbackSiteConfig();
        fullConfig = res.config || fullConfig;
        if (res.public_config) siteConfig.setConfig(res.public_config, { broadcast: true });
        sound.playCorrect();
        callbacks.showToast('↩️ Đã hoàn tác cấu hình thành công!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });

    body.querySelector('#btn-reset-sys-cfg')?.addEventListener('click', async () => {
      if (!window.confirm('Đặt lại mục Hiển Thị và Thời Gian Học An Toàn về mặc định?')) return;
      try {
        const res = await api.adminResetSiteConfigSection('display_safety');
        fullConfig = res.config || fullConfig;
        if (res.public_config) siteConfig.setConfig(res.public_config, { broadcast: true });
        sound.playCorrect();
        callbacks.showToast('🔄 Đã khôi phục mặc định Hiển Thị & An Toàn!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });
  };

  loadAll();
}
