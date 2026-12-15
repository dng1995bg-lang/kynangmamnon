/**
 * Pro Customer CRM Modals & Helpers for Vuihoccungcon v11.0:
 *  - Create Customer Modal (with chosen plan + optional child + copyable Zalo handover message)
 *  - Customer Detail & Editor Modal (5 tabs: Profile & Plan, Reset Password & Send Zalo, Children, Orders & Plays, Audit Log)
 *  - Personalized Zalo Handover & Renewal Reminder Message Builders
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { escapeHtml, formatDateVN } from './curriculum.js';
import { formatVndClient } from './payments.js';

const PUBLIC_URL = 'https://vuihoccungcon.ap.vn';

function digitsPhone(phone) {
  return String(phone || '').replace(/\D+/g, '');
}

export function buildZaloLink(phone) {
  const d = digitsPhone(phone);
  return d.length >= 9 && d.length <= 12 ? `https://zalo.me/${d}` : '';
}

export function buildCredentialHandoverText(user, password, isReset = false) {
  const expText =
    user.access_expires_at
      ? formatDateVN(user.access_expires_at)
      : user.approval_status === 'approved'
        ? 'Vĩnh viễn (không giới hạn)'
        : 'Chờ kích hoạt';
  const planText = user.plan_label || (user.is_trial ? 'Dùng thử 3 ngày' : user.access_expires_at ? 'Gói học chính thức' : 'Gói Vĩnh Viễn');
  const header = isReset
    ? `🌸 Chào anh/chị ${user.full_name || ''}, Cô Trang (Vuihoccungcon) đã cập nhật lại mật khẩu mới cho tài khoản của mình:`
    : `🌸 Chào mừng anh/chị ${user.full_name || ''} đến với Vuihoccungcon (Cô Trang)! Dưới đây là thông tin tài khoản học cho bé:`;
  return [
    header,
    `🌐 Trang học: ${PUBLIC_URL}`,
    `📧 Email đăng nhập: ${user.email}`,
    `🔑 Mật khẩu ${isReset ? 'mới' : ''}: ${password}`,
    `📦 Gói học: ${planText}`,
    `📅 Hạn sử dụng: ${expText}`,
    `💡 Anh/chị đăng nhập trên iPhone, iPad, Android, MacBook hoặc Windows đều được (có thể bấm nút "Cài App" trên web). Chúc bé học thật vui nhé! 💖`,
  ].join('\n');
}

export function buildRenewalReminderText(user) {
  const expText = user.access_expires_at ? formatDateVN(user.access_expires_at) : '';
  const statusLine = user.is_expired
    ? `tài khoản học của bé (${user.email}) tại Vuihoccungcon đã hết hạn vào ngày ${expText}.`
    : `tài khoản học của bé (${user.email}) tại Vuihoccungcon sắp hết hạn vào ngày ${expText} (còn ${Math.max(1, user.days_remaining || 1)} ngày).`;
  return [
    `🌸 Chào anh/chị ${user.full_name || ''}, Cô Trang (Vuihoccungcon) nhắn nhẹ là ${statusLine}`,
    `🌐 Anh/chị vào ${PUBLIC_URL} để tiếp tục gia hạn gói tháng / năm / vĩnh viễn cho bé học liền mạch 260 trò chơi & 6 giọng đọc AI nhé!`,
    `Nếu cần Cô Trang hỗ trợ gia hạn nhanh hoặc tặng mã ưu đãi, anh/chị cứ nhắn lại tại đây ạ 💖`,
  ].join('\n');
}

async function copyText(text, showToast, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(okMsg || '📋 Đã sao chép tin nhắn sẵn sàng dán vào Zalo!', 'success');
  } catch {
    window.prompt('Sao chép nội dung bên dưới (Ctrl/Cmd+C):', text);
  }
}

export function openCreateCustomerModal({ onCreated, showToast }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const defaultDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  root.innerHTML = `
    <div class="modal-backdrop" id="crm-create-bg">
      <div class="modal-box" role="dialog" aria-modal="true" style="max-width:640px;max-height:92vh;overflow:auto;">
        <button type="button" class="modal-close" id="crm-create-close" aria-label="Đóng">×</button>
        <span class="pill pill-mint" style="margin-bottom:6px;">➕ Quản Trị Tạo Tài Khoản Khách Hàng</span>
        <h2 style="font-size:1.3rem;">Tạo Tài Khoản Mới &amp; Cấp Gói Ngay</h2>
        <p style="font-size:0.84rem;color:var(--ink-500);margin-top:2px;">
          Tạo hộ phụ huynh qua Zalo, tự sinh mật khẩu an toàn và nhận ngay mẫu tin nhắn bàn giao 1 chạm.
        </p>

        <form id="crm-create-form" style="display:grid;gap:12px;margin-top:14px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
            <label class="form-group">
              <span>Họ tên phụ huynh / học viên *</span>
              <input type="text" class="form-control" name="full_name" required maxlength="100" placeholder="VD: Chị Lan (Mẹ bé Bông)" />
            </label>
            <label class="form-group">
              <span>Email đăng nhập *</span>
              <input type="email" class="form-control" name="email" required maxlength="120" placeholder="khachhang@gmail.com" />
            </label>
            <label class="form-group">
              <span>Số điện thoại / Zalo</span>
              <input type="text" class="form-control" name="phone" maxlength="32" placeholder="09xx xxx xxx" />
            </label>
            <label class="form-group">
              <span>Mật khẩu (để trống = tự sinh ngẫu nhiên)</span>
              <input type="text" class="form-control" name="password" maxlength="128" placeholder="Để trống để tự tạo MK đẹp..." />
            </label>
          </div>

          <div style="padding:12px;border-radius:14px;background:#F0F9FF;border:1.5px solid #BAE6FD;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
            <label class="form-group">
              <span>Gói học kích hoạt</span>
              <select class="form-control" name="plan" id="crm-c-plan">
                <option value="1m">1 Tháng (30 ngày)</option>
                <option value="1y">1 Năm (365 ngày)</option>
                <option value="lifetime">∞ Vĩnh Viễn</option>
                <option value="3d">🎁 Dùng thử 3 ngày</option>
                <option value="7d">7 ngày</option>
                <option value="3m">3 Tháng (90 ngày)</option>
                <option value="6m">6 Tháng (180 ngày)</option>
                <option value="custom_days">🔢 Nhập số ngày riêng...</option>
                <option value="custom_date">📅 Chọn ngày hết hạn...</option>
                <option value="pending">⏳ Chờ duyệt (chưa mở)</option>
              </select>
            </label>
            <label class="form-group" id="crm-c-days-wrap" style="display:none;">
              <span>Số ngày học</span>
              <input type="number" class="form-control" name="custom_days" min="1" max="3650" value="45" />
            </label>
            <label class="form-group" id="crm-c-date-wrap" style="display:none;">
              <span>Hết hạn ngày</span>
              <input type="date" class="form-control" name="custom_date" value="${defaultDate}" />
            </label>
            <label class="form-group">
              <span>Tên gói hiển thị (tùy chọn)</span>
              <input type="text" class="form-control" name="plan_label" maxlength="80" placeholder="VD: Gói VIP 1 Năm + Ưu đãi" />
            </label>
            <label class="form-group">
              <span>Giới hạn phút/ngày riêng</span>
              <input type="number" class="form-control" name="screen_time_override_min" min="5" max="300" placeholder="Để trống = mặc định" />
            </label>
          </div>

          <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;">
            <label class="form-group">
              <span>Tên bé đầu tiên (tùy chọn)</span>
              <input type="text" class="form-control" name="child_name" maxlength="60" placeholder="VD: Bé Bông" />
            </label>
            <label class="form-group">
              <span>Tuổi của bé</span>
              <select class="form-control" name="child_age">
                <option value="2">2 tuổi</option>
                <option value="3">3 tuổi</option>
                <option value="4" selected>4 tuổi</option>
                <option value="5">5 tuổi</option>
                <option value="6">6 tuổi</option>
              </select>
            </label>
          </div>

          <label class="form-group">
            <span>Ghi chú nội bộ của Quản trị viên</span>
            <input type="text" class="form-control" name="admin_note" maxlength="300" placeholder="VD: Đã CK BIDV 399k qua Zalo ngày hôm nay..." />
          </label>

          <div id="crm-create-result"></div>

          <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-ghost btn-sm" id="crm-create-cancel">Hủy</button>
            <button type="submit" class="btn btn-success" id="crm-create-submit">✅ Tạo Tài Khoản &amp; Lấy Thông Tin Gửi Zalo</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => {
    root.innerHTML = '';
  };
  root.querySelector('#crm-create-close')?.addEventListener('click', close);
  root.querySelector('#crm-create-cancel')?.addEventListener('click', close);
  root.querySelector('#crm-create-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'crm-create-bg') close();
  });

  const planSel = root.querySelector('#crm-c-plan');
  const daysWrap = root.querySelector('#crm-c-days-wrap');
  const dateWrap = root.querySelector('#crm-c-date-wrap');
  planSel?.addEventListener('change', () => {
    daysWrap.style.display = planSel.value === 'custom_days' ? '' : 'none';
    dateWrap.style.display = planSel.value === 'custom_date' ? '' : 'none';
  });

  root.querySelector('#crm-create-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const submitBtn = root.querySelector('#crm-create-submit');
    submitBtn.disabled = true;
    try {
      const payload = {
        full_name: fd.get('full_name'),
        email: fd.get('email'),
        phone: fd.get('phone'),
        password: fd.get('password'),
        plan: fd.get('plan'),
        custom_days: fd.get('custom_days') ? Number(fd.get('custom_days')) : undefined,
        custom_date: fd.get('custom_date') || undefined,
        plan_label: fd.get('plan_label'),
        screen_time_override_min: fd.get('screen_time_override_min') ? Number(fd.get('screen_time_override_min')) : null,
        child_name: fd.get('child_name'),
        child_age: Number(fd.get('child_age') || 4),
        admin_note: fd.get('admin_note'),
      };
      const res = await api.adminCreateUser(payload);
      sound.playCorrect();
      onCreated(res);
      const msg = buildCredentialHandoverText(res.user, res.temp_password, false);
      const zaloUrl = buildZaloLink(res.user.phone);
      const box = root.querySelector('#crm-create-result');
      box.innerHTML = `
        <div style="padding:14px;border-radius:14px;background:#ECFDF5;border:2px solid #34D399;">
          <strong style="color:#065F46;">🎉 Đã tạo tài khoản thành công! (Mật khẩu chỉ hiển thị 1 lần này)</strong>
          <pre style="margin:8px 0;padding:10px;border-radius:10px;background:#FFF;border:1px solid #A7F3D0;white-space:pre-wrap;font-family:inherit;font-size:0.84rem;line-height:1.45;">${escapeHtml(msg)}</pre>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="crm-copy-new-msg">📋 Sao Chép Tin Nhắn Gửi Khách</button>
            ${zaloUrl ? `<a href="${zaloUrl}" target="_blank" rel="noopener" class="btn btn-sky btn-sm" style="text-decoration:none;">💬 Mở Zalo Khách</a>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" id="crm-done-close">Đóng</button>
          </div>
        </div>
      `;
      box.querySelector('#crm-copy-new-msg')?.addEventListener('click', () => copyText(msg, showToast));
      box.querySelector('#crm-done-close')?.addEventListener('click', close);
      submitBtn.style.display = 'none';
    } catch (err) {
      sound.playRetry();
      showToast(err.message, 'error');
      submitBtn.disabled = false;
    }
  });
}

export async function openCustomerCrmModal(userId, initialTab, { onUpdated, showToast }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  let activeSubTab = initialTab || 'profile'; // profile | password | children | history | audit
  let detail = null;
  let latestTempPassword = '';

  const close = () => {
    root.innerHTML = '';
  };

  root.innerHTML = `
    <div class="modal-backdrop" id="crm-modal-bg">
      <div class="modal-box" role="dialog" aria-modal="true" style="max-width:780px;max-height:92vh;overflow:auto;">
        <button type="button" class="modal-close" id="crm-modal-close" aria-label="Đóng">×</button>
        <div style="text-align:center;padding:34px;font-weight:800;color:var(--ink-500);">⏳ Đang tải hồ sơ chi tiết khách hàng...</div>
      </div>
    </div>
  `;
  root.querySelector('#crm-modal-close')?.addEventListener('click', close);
  root.querySelector('#crm-modal-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'crm-modal-bg') close();
  });

  try {
    detail = await api.adminGetUserDetail(userId);
  } catch (err) {
    showToast(err.message, 'error');
    close();
    return;
  }

  const renderModal = () => {
    const u = detail.user;
    const isAdm = u.role === 'admin';
    const zaloUrl = buildZaloLink(u.phone);
    const defaultDate = u.access_expires_at
      ? String(u.access_expires_at).slice(0, 10)
      : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    const AUDIT_LABELS = {
      create_user: '➕ Tạo tài khoản',
      update_profile: '✏️ Cập nhật hồ sơ & gói',
      reset_password: '🔑 Đổi / Cấp lại mật khẩu',
      access_approve: '✅ Duyệt / Cấp hạn học',
      access_extend: '➕ Cộng thêm thời hạn',
      access_grant_trial: '🎁 Tặng dùng thử',
      access_revoke: '⛔ Thu hồi thời hạn',
      access_suspend: '🔒 Tạm khóa tài khoản',
      admin_create_child: '👶 Thêm hồ sơ bé',
      admin_update_child: '✏️ Sửa hồ sơ bé',
      admin_delete_child: '🗑️ Xóa hồ sơ bé',
    };

    let tabBody = '';
    if (activeSubTab === 'profile') {
      tabBody = `
        <form id="crm-profile-form" style="display:grid;gap:12px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
            <label class="form-group">
              <span>Họ tên phụ huynh / học viên</span>
              <input type="text" class="form-control" name="full_name" required maxlength="100" value="${escapeHtml(u.full_name || '')}" />
            </label>
            <label class="form-group">
              <span>Email đăng nhập</span>
              <input type="email" class="form-control" name="email" required maxlength="120" value="${escapeHtml(u.email || '')}" />
            </label>
            <label class="form-group">
              <span>Số điện thoại / Zalo</span>
              <input type="text" class="form-control" name="phone" maxlength="32" value="${escapeHtml(u.phone || '')}" placeholder="09xx xxx xxx" />
            </label>
            ${
              !isAdm
                ? `<label class="form-group">
                    <span>Vai trò tài khoản</span>
                    <select class="form-control" name="role">
                      <option value="parent" ${u.role === 'parent' ? 'selected' : ''}>👨‍👩‍👧 Phụ huynh</option>
                      <option value="teacher" ${u.role === 'teacher' ? 'selected' : ''}>👩‍🏫 Giáo viên</option>
                    </select>
                  </label>`
                : ''
            }
          </div>

          ${
            !isAdm
              ? `<div style="padding:12px;border-radius:14px;background:#F8FAFC;border:1.5px solid #E2E8F0;display:grid;gap:10px;">
                  <strong style="font-size:0.92rem;color:#0F172A;">📦 Thông Tin Gói Học &amp; Thời Hạn</strong>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
                    <label class="form-group">
                      <span>Tên gói hiển thị</span>
                      <input type="text" class="form-control" name="plan_label" maxlength="80" value="${escapeHtml(u.plan_label || '')}" placeholder="VD: Gói 1 Năm VIP, Gói Tháng..." />
                    </label>
                    <label class="form-group">
                      <span>Mã gói</span>
                      <input type="text" class="form-control" name="plan_code" maxlength="32" value="${escapeHtml(u.plan_code || '')}" placeholder="monthly / yearly / lifetime" />
                    </label>
                    <label class="form-group">
                      <span>Giới hạn phút/ngày riêng</span>
                      <input type="number" class="form-control" name="screen_time_override_min" min="0" max="300" value="${u.screen_time_override_min ?? ''}" placeholder="Để trống = theo chung" />
                    </label>
                    <label class="form-group">
                      <span>Thay đổi thời hạn / trạng thái</span>
                      <select class="form-control" name="plan_action" id="crm-p-action">
                        <option value="keep">Giữ nguyên hạn hiện tại</option>
                        <option value="extend_days">➕ Cộng thêm số ngày...</option>
                        <option value="set_date">📅 Đặt chính xác ngày hết hạn...</option>
                        <option value="lifetime">♾️ Nâng cấp Vĩnh Viễn</option>
                        <option value="activate">✅ Mở lại trạng thái Đang học</option>
                        <option value="suspend">🔒 Tạm khóa &amp; đăng xuất</option>
                      </select>
                    </label>
                    <label class="form-group" id="crm-p-days-wrap" style="display:none;">
                      <span>Số ngày cộng thêm</span>
                      <input type="number" class="form-control" name="extend_days" min="1" max="3650" value="30" />
                    </label>
                    <label class="form-group" id="crm-p-date-wrap" style="display:none;">
                      <span>Ngày hết hạn mới</span>
                      <input type="date" class="form-control" name="custom_date" value="${defaultDate}" />
                    </label>
                  </div>
                </div>`
              : ''
          }

          <label class="form-group">
            <span>📝 Ghi chú chăm sóc khách hàng (chỉ Quản trị viên nhìn thấy)</span>
            <textarea class="form-control" name="admin_note" rows="2" maxlength="300" placeholder="VD: Mẹ bé Bông học rất chăm, cần nhắc gia hạn trước 5 ngày...">${escapeHtml(u.admin_note || '')}</textarea>
          </label>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${!isAdm ? `<button type="button" class="btn btn-sun btn-sm" id="crm-copy-renewal">💬 Copy Tin Nhắn Nhắc Gia Hạn</button>` : ''}
              ${zaloUrl ? `<a href="${zaloUrl}" target="_blank" rel="noopener" class="btn btn-sky btn-sm" style="text-decoration:none;">📱 Mở Zalo (${escapeHtml(u.phone)})</a>` : ''}
            </div>
            <button type="submit" class="btn btn-primary">💾 Lưu Thay Đổi Hồ Sơ &amp; Gói</button>
          </div>
        </form>
      `;
    } else if (activeSubTab === 'password') {
      const handoverMsg = latestTempPassword ? buildCredentialHandoverText(u, latestTempPassword, true) : '';
      tabBody = isAdm
        ? `<div class="panel-card" style="background:#FFFBEB;border-color:#F59E0B;">🔒 Tài khoản Quản trị viên được bảo vệ riêng, không đổi mật khẩu qua mục khách hàng.</div>`
        : `
          <div style="display:grid;gap:12px;">
            <div style="padding:12px 14px;border-radius:14px;background:#FFF7ED;border:1.5px solid #FDBA74;font-size:0.86rem;color:#9A3412;">
              <strong>🔐 Hỗ trợ khách hàng quên mật khẩu:</strong> Khi đặt mật khẩu mới, hệ thống tự động mã hóa an toàn (PBKDF2) và đăng xuất toàn bộ phiên cũ trên các thiết bị khác để bảo vệ tài khoản khách.
            </div>
            <form id="crm-pw-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;">
              <label class="form-group" style="flex:1;min-width:220px;">
                <span>Nhập mật khẩu mới cho khách (hoặc để trống để tự sinh 10 ký tự đẹp)</span>
                <input type="text" class="form-control" name="password" id="crm-pw-input" maxlength="128" placeholder="VD: BeBong@2026 hoặc để trống tự sinh..." />
              </label>
              <button type="submit" class="btn btn-coral">🔑 Cập Nhật Mật Khẩu Mới</button>
              <button type="button" class="btn btn-primary" id="crm-pw-auto-btn">⚡ Tự Sinh MK &amp; Cấp Ngay</button>
            </form>
            ${
              latestTempPassword
                ? `<div style="padding:14px;border-radius:14px;background:#ECFDF5;border:2px solid #34D399;">
                    <strong style="color:#065F46;">✅ Đã đổi mật khẩu thành công! Copy mẫu tin bên dưới gửi cho khách qua Zalo:</strong>
                    <pre style="margin:8px 0;padding:10px;border-radius:10px;background:#FFF;border:1px solid #A7F3D0;white-space:pre-wrap;font-family:inherit;font-size:0.84rem;line-height:1.45;">${escapeHtml(handoverMsg)}</pre>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-success btn-sm" id="crm-copy-reset-msg">📋 Sao Chép Tin Nhắn Gửi Khách</button>
                      ${zaloUrl ? `<a href="${zaloUrl}" target="_blank" rel="noopener" class="btn btn-sky btn-sm" style="text-decoration:none;">💬 Mở Zalo Khách</a>` : ''}
                    </div>
                  </div>`
                : ''
            }
          </div>
        `;
    } else if (activeSubTab === 'children') {
      tabBody = `
        <div style="display:grid;gap:12px;">
          <form id="crm-add-child-form" style="display:flex;gap:8px;flex-wrap:wrap;padding:12px;border-radius:14px;background:#F0FDF4;border:1.5px solid #86EFAC;align-items:flex-end;">
            <label class="form-group" style="flex:2;min-width:160px;">
              <span>Thêm hồ sơ bé mới cho phụ huynh</span>
              <input type="text" class="form-control" name="name" required maxlength="60" placeholder="VD: Bé Mít" />
            </label>
            <label class="form-group" style="width:110px;">
              <span>Tuổi</span>
              <select class="form-control" name="age">
                <option value="2">2 tuổi</option><option value="3">3 tuổi</option>
                <option value="4" selected>4 tuổi</option><option value="5">5 tuổi</option><option value="6">6 tuổi</option>
              </select>
            </label>
            <button type="submit" class="btn btn-success btn-sm">➕ Thêm Bé</button>
          </form>

          ${
            (detail.children || []).length === 0
              ? `<div style="text-align:center;padding:24px;color:var(--ink-500);font-weight:700;">Chưa có hồ sơ bé nào.</div>`
              : (detail.children || [])
                  .map(
                    (c) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px;border-radius:14px;background:#FFF;border:1.5px solid #E2E8F0;">
                    <div>
                      <strong>👶 ${escapeHtml(c.name)}</strong> (${c.age} tuổi • ${escapeHtml(c.class_name || '')})
                      <div style="font-size:0.82rem;color:var(--ink-600);margin-top:2px;">
                        ⭐ ${c.stars || 0} sao • 🏆 ${c.bonus_points || 0} điểm (${escapeHtml(c.rank?.label || '')}) • 🎮 ${c.plays_count || 0} lượt chơi • 🏅 ${c.certs_count || 0} phiếu
                      </div>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-ghost btn-sm" data-crm-edit-child="${c.id}" data-cname="${escapeHtml(c.name)}" data-cage="${c.age}">✏️ Sửa</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-crm-del-child="${c.id}" style="color:#BE123C;">🗑️ Xóa</button>
                    </div>
                  </div>`
                  )
                  .join('')
          }
        </div>
      `;
    } else if (activeSubTab === 'history') {
      tabBody = `
        <div style="display:grid;gap:14px;">
          <div>
            <h3 style="font-size:1rem;margin-bottom:8px;">💳 Lịch Sử Đơn Thanh Toán (${(detail.orders || []).length})</h3>
            ${
              (detail.orders || []).length === 0
                ? `<div style="padding:14px;border-radius:12px;background:#F8FAFC;color:var(--ink-500);font-size:0.86rem;">Chưa có đơn hàng VietQR nào.</div>`
                : `<div style="display:grid;gap:6px;">
                    ${detail.orders
                      .map(
                        (o) => `
                      <div style="padding:10px 12px;border-radius:12px;background:#F8FAFC;border:1px solid #E2E8F0;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:0.84rem;">
                        <div><strong>${escapeHtml(o.code)}</strong> • ${escapeHtml(o.plan_name || o.plan)} • <strong>${formatVndClient(o.amount)}</strong></div>
                        <div><span class="pill ${o.status === 'paid' ? 'pill-mint' : 'pill-sky'}" style="font-size:0.74rem;padding:2px 8px;">${escapeHtml(o.status)}</span> • ${formatDateVN(o.paid_at || o.created_at)}</div>
                      </div>`
                      )
                      .join('')}
                   </div>`
            }
          </div>
          <div>
            <h3 style="font-size:1rem;margin-bottom:8px;">🎮 25 Lượt Chơi Gần Nhất Của Bé (${(detail.plays || []).length})</h3>
            ${
              (detail.plays || []).length === 0
                ? `<div style="padding:14px;border-radius:12px;background:#F8FAFC;color:var(--ink-500);font-size:0.86rem;">Bé chưa chơi ván nào.</div>`
                : `<div style="display:grid;gap:6px;max-height:240px;overflow:auto;">
                    ${detail.plays
                      .map(
                        (p) => `
                      <div style="padding:8px 12px;border-radius:10px;background:#FFF;border:1px solid #E2E8F0;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:0.82rem;">
                        <div><strong>${escapeHtml(p.child_name)}</strong> — ${escapeHtml(p.game_title)}</div>
                        <div>⭐ ${p.score}/${p.total} (${p.flowers} hoa) • ${formatDateVN(p.played_at || p.created_at)}</div>
                      </div>`
                      )
                      .join('')}
                   </div>`
            }
          </div>
        </div>
      `;
    } else {
      tabBody = `
        <div>
          <h3 style="font-size:1rem;margin-bottom:8px;">🛡️ Nhật Ký Thao Tác Quản Trị (${(detail.audit_logs || []).length})</h3>
          ${
            (detail.audit_logs || []).length === 0
              ? `<div style="padding:18px;border-radius:12px;background:#F8FAFC;color:var(--ink-500);font-size:0.86rem;">Chưa có lịch sử thao tác quản trị trên tài khoản này.</div>`
              : `<div style="display:grid;gap:6px;max-height:320px;overflow:auto;">
                  ${detail.audit_logs
                    .map(
                      (a) => `
                    <div style="padding:9px 12px;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:0.82rem;">
                      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                        <strong>${escapeHtml(AUDIT_LABELS[a.action] || a.action)}</strong>
                        <span style="color:var(--ink-500);">${escapeHtml(a.admin_name || 'Admin')} • ${formatDateVN(a.created_at)}</span>
                      </div>
                      <div style="color:var(--ink-600);margin-top:3px;word-break:break-word;">${escapeHtml(a.detail_json || '{}')}</div>
                    </div>`
                    )
                    .join('')}
                 </div>`
          }
        </div>
      `;
    }

    root.innerHTML = `
      <div class="modal-backdrop" id="crm-modal-bg">
        <div class="modal-box" role="dialog" aria-modal="true" style="max-width:780px;max-height:92vh;overflow:auto;">
          <button type="button" class="modal-close" id="crm-modal-close" aria-label="Đóng">×</button>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <span class="pill pill-plum" style="font-size:0.75rem;">👤 Hồ Sơ Khách Hàng #${u.id}</span>
              <h2 style="font-size:1.28rem;margin-top:4px;">${escapeHtml(u.full_name)}</h2>
              <div style="font-size:0.82rem;color:var(--ink-500);">
                📧 ${escapeHtml(u.email)} ${u.phone ? `• 📞 ${escapeHtml(u.phone)}` : ''} ${u.last_login_at ? `• 🕒 Đăng nhập cuối: ${formatDateVN(u.last_login_at)}` : ''}
              </div>
            </div>
          </div>

          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;border-bottom:2px solid #F1F5F9;padding-bottom:10px;">
            <button type="button" class="btn btn-sm ${activeSubTab === 'profile' ? 'btn-primary' : 'btn-ghost'}" data-crm-tab="profile">✏️ Hồ Sơ &amp; Gói</button>
            <button type="button" class="btn btn-sm ${activeSubTab === 'password' ? 'btn-coral' : 'btn-ghost'}" data-crm-tab="password">🔑 Đổi Mật Khẩu</button>
            <button type="button" class="btn btn-sm ${activeSubTab === 'children' ? 'btn-success' : 'btn-ghost'}" data-crm-tab="children">👶 Hồ Sơ Bé (${(detail.children || []).length})</button>
            <button type="button" class="btn btn-sm ${activeSubTab === 'history' ? 'btn-sun' : 'btn-ghost'}" data-crm-tab="history">💳 Đơn &amp; Lịch Sử</button>
            <button type="button" class="btn btn-sm ${activeSubTab === 'audit' ? 'btn-primary' : 'btn-ghost'}" data-crm-tab="audit">🛡️ Nhật Ký (${(detail.audit_logs || []).length})</button>
          </div>

          <div id="crm-modal-tab-body">${tabBody}</div>
        </div>
      </div>
    `;

    root.querySelector('#crm-modal-close')?.addEventListener('click', close);
    root.querySelector('#crm-modal-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'crm-modal-bg') close();
    });
    root.querySelectorAll('[data-crm-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        activeSubTab = b.dataset.crmTab;
        renderModal();
      })
    );

    // Tab 1: Profile & Plan bindings
    const pAct = root.querySelector('#crm-p-action');
    pAct?.addEventListener('change', () => {
      const dw = root.querySelector('#crm-p-days-wrap');
      const dtw = root.querySelector('#crm-p-date-wrap');
      if (dw) dw.style.display = pAct.value === 'extend_days' ? '' : 'none';
      if (dtw) dtw.style.display = pAct.value === 'set_date' ? '' : 'none';
    });
    root.querySelector('#crm-copy-renewal')?.addEventListener('click', () => {
      copyText(buildRenewalReminderText(u), showToast);
    });
    root.querySelector('#crm-profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        const payload = {
          full_name: fd.get('full_name'),
          email: fd.get('email'),
          phone: fd.get('phone'),
          admin_note: fd.get('admin_note'),
        };
        if (!isAdm) {
          payload.role = fd.get('role');
          payload.plan_label = fd.get('plan_label');
          payload.plan_code = fd.get('plan_code');
          payload.screen_time_override_min = fd.get('screen_time_override_min') ? Number(fd.get('screen_time_override_min')) : null;
          payload.plan_action = fd.get('plan_action');
          if (payload.plan_action === 'extend_days') payload.extend_days = Number(fd.get('extend_days') || 30);
          if (payload.plan_action === 'set_date') payload.custom_date = fd.get('custom_date') || '';
        }
        const res = await api.adminUpdateUserProfile(userId, payload);
        detail = res.detail || detail;
        onUpdated(res);
        sound.playCorrect();
        showToast('✅ Đã lưu thông tin hồ sơ & gói học của khách!', 'success');
        renderModal();
      } catch (err) {
        sound.playRetry();
        showToast(err.message, 'error');
      }
    });

    // Tab 2: Reset Password bindings
    const doResetPw = async (pw) => {
      try {
        const res = await api.adminResetUserPassword(userId, pw);
        latestTempPassword = res.temp_password;
        detail = await api.adminGetUserDetail(userId);
        onUpdated(res);
        sound.playCorrect();
        showToast('🔑 Đã đặt mật khẩu mới và đăng xuất thiết bị cũ của khách!', 'success');
        renderModal();
      } catch (err) {
        sound.playRetry();
        showToast(err.message, 'error');
      }
    };
    root.querySelector('#crm-pw-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      doResetPw(root.querySelector('#crm-pw-input')?.value?.trim() || '');
    });
    root.querySelector('#crm-pw-auto-btn')?.addEventListener('click', () => doResetPw(''));
    root.querySelector('#crm-copy-reset-msg')?.addEventListener('click', () => {
      copyText(buildCredentialHandoverText(u, latestTempPassword, true), showToast);
    });

    // Tab 3: Children bindings
    root.querySelector('#crm-add-child-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      try {
        const res = await api.adminCreateChildForUser(userId, {
          name: fd.get('name'),
          age: Number(fd.get('age') || 4),
        });
        detail = res.detail || detail;
        onUpdated(res);
        sound.playCorrect();
        showToast('👶 Đã thêm hồ sơ bé mới!', 'success');
        renderModal();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    root.querySelectorAll('[data-crm-edit-child]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.crmEditChild);
        const newName = window.prompt('Tên mới của bé:', btn.dataset.cname || '');
        if (newName === null) return;
        const newAgeRaw = window.prompt('Tuổi của bé (2–6):', btn.dataset.cage || '4');
        if (newAgeRaw === null) return;
        try {
          const res = await api.adminUpdateChildForUser(userId, cid, { name: newName.trim(), age: Number(newAgeRaw) });
          detail = res.detail || detail;
          onUpdated(res);
          showToast('✅ Đã cập nhật hồ sơ bé!', 'success');
          renderModal();
        } catch (err) {
          showToast(err.message, 'error');
        }
      })
    );
    root.querySelectorAll('[data-crm-del-child]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.crmDelChild);
        if (!window.confirm('Xóa hồ sơ bé này cùng lịch sử chơi của bé?')) return;
        try {
          const res = await api.adminDeleteChildForUser(userId, cid);
          detail = res.detail || detail;
          onUpdated(res);
          showToast('🗑️ Đã xóa hồ sơ bé.', 'info');
          renderModal();
        } catch (err) {
          showToast(err.message, 'error');
        }
      })
    );
  };

  renderModal();
}
