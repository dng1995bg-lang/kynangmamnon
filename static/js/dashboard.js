/**
 * Parent & Teacher Dashboard:
 * - 6-topic mastery breakdown & pedagogical suggestions
 * - Recent play history
 * - Custom Phiếu Bé Ngoan issuer
 * - Child profiles CRUD (Add / Edit / Delete)
 */

import { api } from './api.js';
import { sound } from './audio.js';
import {
  ALL_GAMES,
  AVATARS,
  CERT_THEMES,
  TOPICS,
  escapeHtml,
  formatDateVN,
} from './curriculum.js';
import { renderFlowerBadge, renderIconSvg } from './svg-art.js';
import { openCertificateModal } from './certificate.js';
import { renderChildAvatarHtml } from './events.js';

export function renderParentDashboard(container, state, callbacks) {
  const { user, children, activeChild, dashboard } = state;
  const progressMap = new Map((dashboard?.progress || []).map((p) => [p.game_id, p]));
  const history = dashboard?.history || [];
  const certs = dashboard?.certificates || [];

  // Calculate per-topic metrics
  const topicStats = TOPICS.map((topic) => {
    let completed = 0;
    let totalCorrect = 0;
    let totalQuestions = 0;
    let flowers = 0;
    topic.games.forEach((g) => {
      const p = progressMap.get(g.id);
      if (p) {
        if (p.best_flowers >= 1) completed += 1;
        totalCorrect += p.total_correct || 0;
        totalQuestions += p.total_questions || 0;
        flowers += p.best_flowers || 0;
      }
    });
    const pct = Math.round((completed / topic.games.length) * 100);
    const acc = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    return { topic, completed, total: topic.games.length, pct, acc, flowers };
  });

  const totalCompletedGames = topicStats.reduce((sum, s) => sum + s.completed, 0);
  const strongest = [...topicStats].sort((a, b) => b.flowers - a.flowers || b.acc - a.acc)[0];
  const needPractice = [...topicStats].sort((a, b) => a.completed - b.completed || a.flowers - b.flowers)[0];
  const recommendedGame =
    needPractice.topic.games.find((g) => !progressMap.has(g.id)) || needPractice.topic.games[0];

  container.innerHTML = `
    <div class="container anim-pop">
      <div class="section-head">
        <div>
          <span class="pill pill-plum" style="margin-bottom:8px;">
            ${user.role === 'admin' ? '👑 Quản Trị Viên • Vuihoccungcon' : user.role === 'teacher' ? '👩‍🏫 Tài khoản Giáo Viên Mầm Non' : '👨‍👩‍👧 Tài khoản Phụ Huynh'}
          </span>
          <h1>Góc Phụ Huynh &amp; Giáo Viên</h1>
          <p style="color:var(--ink-500);margin-top:4px;">
            Theo dõi lộ trình toàn diện 2–5 tuổi (${ALL_GAMES.length} trò chơi • ${TOPICS.length} thế giới), điểm thưởng, trao Phiếu Bé Ngoan &amp; quản lý hồ sơ các bé.
            ${user.access_expires_at ? ` • <strong>Hạn sử dụng đến ${formatDateVN(user.access_expires_at)}${user.is_trial ? ' (Dùng thử)' : ''}</strong>` : ''}
          </p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="dash-add-child-btn">➕ Thêm hồ sơ bé</button>
          <button type="button" class="btn btn-ghost btn-sm" id="dash-back-kid-btn">🎮 Về góc học của bé</button>
        </div>
      </div>

      <!-- Child Switcher Strip -->
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;">
        ${children
          .map(
            (c) => `
          <button type="button" class="btn btn-sm ${c.id === activeChild.id ? 'btn-sun' : 'btn-ghost'}" data-switch-child="${c.id}">
            <span style="width:24px;height:24px;border-radius:50%;overflow:hidden;display:inline-grid;place-items:center;">${renderChildAvatarHtml(c, 24)}</span>
            <span>${escapeHtml(c.name)} (${c.age} tuổi)</span>
          </button>`
          )
          .join('')}
      </div>

      <!-- KPI Row -->
      <div class="dash-grid">
        <div class="kpi-card" style="border-color:#F59E0B;background:#FFFBEB;">
          <div class="kpi-label">${activeChild.rank?.icon || '🌱'} Điểm Thưởng (${escapeHtml(activeChild.rank?.label || 'Mầm Non')})</div>
          <div class="kpi-value" style="color:#B45309;">${activeChild.bonus_points || 0}đ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">⭐ Tổng Sao Tích Lũy</div>
          <div class="kpi-value" style="color:#D97706;">${activeChild.stars}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">🏅 Phiếu Bé Ngoan</div>
          <div class="kpi-value" style="color:#E11D48;">${certs.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">🎯 Trò Chơi Đã Hoàn Thành</div>
          <div class="kpi-value" style="color:#059669;">${totalCompletedGames}/${ALL_GAMES.length}</div>
        </div>
      </div>

      <div class="dash-two-col">
        <!-- 13-World Mastery Analytics -->
        <div class="panel-card">
          <h3>📊 Năng Lực ${TOPICS.length} Thế Giới Học Tập — ${escapeHtml(activeChild.name)}</h3>
          ${topicStats
            .map(
              (st) => `
            <div class="skill-bar-item">
              <div class="skill-bar-top">
                <span>${escapeHtml(st.topic.title)}</span>
                <span style="color:var(--ink-500);">${st.completed}/${st.total} trò • ${st.flowers}/${st.total * 3} 🌸 ${st.acc ? `• Đúng ${st.acc}%` : ''}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${Math.max(st.pct, st.flowers > 0 ? 15 : 0)}%;background:${st.topic.color};"></div>
              </div>
            </div>`
            )
            .join('')}

          <div style="margin-top:18px;padding:16px;border-radius:18px;background:var(--surface-warm);border:2px solid #F7DCA0;">
            <div style="font-weight:900;color:#7C4A00;margin-bottom:6px;">💡 Nhận xét sư phạm cho bé ${activeChild.age} tuổi:</div>
            <p style="font-size:0.93rem;color:var(--ink-700);margin-bottom:10px;">
              ${
                strongest.flowers > 0
                  ? `Bé nổi bật ở chủ đề <strong>${escapeHtml(strongest.topic.shortTitle)}</strong> (${strongest.flowers} Hoa Bé Ngoan). `
                  : 'Bé vừa bắt đầu hành trình khám phá toán mầm non. '
              }
              Gợi ý hôm nay bố mẹ cùng bé trải nghiệm trò chơi <strong>${escapeHtml(recommendedGame.title)}</strong> (${escapeHtml(needPractice.topic.shortTitle)}) nhé!
            </p>
            <button type="button" class="btn btn-success btn-sm" id="dash-launch-rec-btn">▶ Cho bé chơi "${escapeHtml(recommendedGame.title)}"</button>
          </div>
        </div>

        <!-- Custom Phiếu Bé Ngoan Issuer -->
        <div class="panel-card">
          <h3>🌸 Tặng Phiếu Bé Ngoan Cho ${escapeHtml(activeChild.name)}</h3>
          <p style="font-size:0.9rem;color:var(--ink-500);margin-bottom:14px;">
            Phụ huynh / Giáo viên có thể tạo phiếu khen thưởng khi bé ngoan ở nhà hoặc trên lớp (+10 sao).
          </p>
          <form id="custom-cert-form">
            <div class="form-group">
              <label for="cc-title">Tiêu đề phiếu</label>
              <input id="cc-title" class="form-control" type="text" required value="Phiếu Bé Ngoan Tuần Này" maxlength="80" />
            </div>
            <div class="form-group">
              <label for="cc-reason">Thành tích của bé</label>
              <input id="cc-reason" class="form-control" type="text" required value="Bé chăm ngoan, tự giác học toán và nghe lời bố mẹ" maxlength="150" />
            </div>
            <div class="form-group">
              <label for="cc-note">Lời khen gửi bé</label>
              <textarea id="cc-note" class="form-control" rows="2" required maxlength="220">Chúc ${escapeHtml(activeChild.name)} luôn vui vẻ, thông minh và yêu thích toán học mỗi ngày!</textarea>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label for="cc-theme">Mẫu phiếu</label>
                <select id="cc-theme" class="form-control">
                  ${Object.values(CERT_THEMES)
                    .map((t) => `<option value="${t.id}">${t.badgeEmoji} ${t.name.split(' ').slice(0, 2).join(' ')}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="form-group">
                <label for="cc-issuer">Người ký tặng</label>
                <input id="cc-issuer" class="form-control" type="text" value="${escapeHtml(user.full_name)}" maxlength="80" />
              </div>
            </div>
            <button type="submit" class="btn btn-coral" style="width:100%;">🎁 Trao Phiếu Bé Ngoan Ngay</button>
          </form>
        </div>
      </div>

      <div class="dash-two-col">
        <!-- Recent History -->
        <div class="panel-card">
          <h3>🕒 Lịch Sử Chơi Gần Đây</h3>
          ${
            history.length === 0
              ? `<p style="color:var(--ink-500);">Bé chưa hoàn thành lượt chơi nào. Hãy bắt đầu trò chơi đầu tiên nhé!</p>`
              : `<div class="history-list">
                  ${history
                    .slice(0, 8)
                    .map(
                      (h) => `
                    <div class="history-item">
                      <div>
                        <div style="font-weight:800;">${escapeHtml(h.game_title)}</div>
                        <div style="font-size:0.82rem;color:var(--ink-500);">
                          ${formatDateVN(h.played_at)} • Điểm ${h.score}/${h.total} • +${h.stars_earned} ⭐
                        </div>
                      </div>
                      <div class="flowers-row">
                        ${[0, 1, 2].map((i) => renderFlowerBadge(i < h.flowers, 22)).join('')}
                      </div>
                    </div>`
                    )
                    .join('')}
                </div>`
          }
        </div>

        <!-- Manage Children -->
        <div class="panel-card">
          <h3>👶 Quản Lý Hồ Sơ Các Bé (${children.length})</h3>
          <div class="history-list">
            ${children
              .map(
                (c) => `
              <div class="history-item">
                <div style="display:flex;align-items:center;gap:10px;">
                  ${renderIconSvg(c.avatar, 40)}
                  <div>
                    <div style="font-weight:800;">${escapeHtml(c.name)} (${c.age} tuổi)</div>
                    <div style="font-size:0.82rem;color:var(--ink-500);">${escapeHtml(c.class_name)} • ⭐ ${c.stars} sao</div>
                  </div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-child="${c.id}">✏️</button>
                  ${
                    children.length > 1
                      ? `<button type="button" class="btn btn-ghost btn-sm" data-del-child="${c.id}" title="Xóa hồ sơ">🗑️</button>`
                      : ''
                  }
                </div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#dash-back-kid-btn').addEventListener('click', () => {
    sound.playTap();
    callbacks.navigate('hub');
  });

  container.querySelector('#dash-launch-rec-btn').addEventListener('click', () => {
    sound.playTap();
    callbacks.startGame(recommendedGame.id);
  });

  container.querySelectorAll('[data-switch-child]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      callbacks.selectChild(Number(btn.dataset.switchChild), 'dashboard');
    });
  });

  container.querySelector('#dash-add-child-btn').addEventListener('click', () => {
    sound.playTap();
    openChildFormModal(null, callbacks);
  });

  container.querySelectorAll('[data-edit-child]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = children.find((c) => c.id === Number(btn.dataset.editChild));
      if (target) openChildFormModal(target, callbacks);
    });
  });

  container.querySelectorAll('[data-del-child]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cid = Number(btn.dataset.delChild);
      const target = children.find((c) => c.id === cid);
      if (!target) return;
      if (!window.confirm(`Bạn có chắc muốn xóa hồ sơ "${target.name}"?`)) return;
      try {
        await api.deleteChild(cid);
        callbacks.showToast(`Đã xóa hồ sơ ${target.name}.`, 'success');
        await callbacks.refreshAccount(true);
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });
  });

  let issuingCert = false;
  container.querySelector('#custom-cert-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (issuingCert) return;
    issuingCert = true;
    const submitBtn = container.querySelector('#custom-cert-form button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Đang trao phiếu...';
    }
    try {
      const res = await api.createCertificate(activeChild.id, {
        title: container.querySelector('#cc-title').value.trim(),
        reason: container.querySelector('#cc-reason').value.trim(),
        praise_note: container.querySelector('#cc-note').value.trim(),
        theme: container.querySelector('#cc-theme').value,
        issuer_name: container.querySelector('#cc-issuer').value.trim(),
        flowers: 3,
      });
      sound.playVictory();
      await callbacks.reloadDashboard();
      openCertificateModal({
        cert: res.certificate,
        childName: activeChild.name,
        celebration: true,
        showToast: callbacks.showToast,
        onUpdated: () => callbacks.reloadDashboard(),
      });
    } catch (err) {
      callbacks.showToast(err.message, 'error');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '🎁 Trao Phiếu Bé Ngoan Ngay';
      }
    } finally {
      issuingCert = false;
    }
  });
}

export function openChildFormModal(existingChild, callbacks) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  let selectedAvatar = existingChild?.avatar || 'hero-flash';

  const close = () => {
    modalRoot.innerHTML = '';
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="child-modal-bg">
      <div class="modal-box" style="max-width:520px;" role="dialog" aria-modal="true">
        <button type="button" class="modal-close" id="child-modal-close">×</button>
        <h2 style="margin-bottom:16px;">${existingChild ? '✏️ Chỉnh sửa hồ sơ bé' : '👶 Thêm hồ sơ bé mới'}</h2>
        <form id="child-crud-form">
          <div class="form-group">
            <label for="cf-name">Tên gọi của bé</label>
            <input id="cf-name" class="form-control" type="text" required maxlength="40" placeholder="Ví dụ: Bé Bông, Bé Min..." value="${escapeHtml(existingChild?.name || '')}" />
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label for="cf-age">Độ tuổi của bé (2–5 tuổi)</label>
              <select id="cf-age" class="form-control">
                <option value="2" ${existingChild?.age === 2 ? 'selected' : ''}>2 tuổi (Nhà Trẻ • Dễ)</option>
                <option value="3" ${existingChild?.age === 3 ? 'selected' : ''}>3 tuổi (Lớp Mầm)</option>
                <option value="4" ${(!existingChild || existingChild.age === 4) ? 'selected' : ''}>4 tuổi (Lớp Chồi)</option>
                <option value="5" ${existingChild?.age === 5 ? 'selected' : ''}>5 tuổi (Lớp Lá • Tiền Tiểu Học)</option>
              </select>
            </div>
            <div class="form-group">
              <label for="cf-class">Tên lớp / Nhóm</label>
              <input id="cf-class" class="form-control" type="text" maxlength="50" value="${escapeHtml(existingChild?.class_name || 'Lớp Chồi (4 tuổi)')}" />
            </div>
          </div>
          <div class="form-group">
            <label>Chọn Siêu Nhân / Bạn Thú 2026 đồng hành (Avatar)</label>
            <div class="avatar-picker">
              ${AVATARS.map(
                (av) => `
                <button type="button" class="avatar-option ${av.id === selectedAvatar ? 'selected' : ''}" data-av="${av.id}">
                  ${renderIconSvg(av.id, 42)}
                  <span>${av.name}</span>
                </button>`
              ).join('')}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
            <button type="button" class="btn btn-ghost btn-sm" id="child-modal-cancel">Hủy</button>
            <button type="submit" class="btn btn-success btn-sm">💾 ${existingChild ? 'Lưu thay đổi' : 'Tạo hồ sơ bé'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  modalRoot.querySelector('#child-modal-close').addEventListener('click', close);
  modalRoot.querySelector('#child-modal-cancel').addEventListener('click', close);
  modalRoot.querySelector('#child-modal-bg').addEventListener('click', (e) => {
    if (e.target.id === 'child-modal-bg') close();
  });

  modalRoot.querySelectorAll('[data-av]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAvatar = btn.dataset.av;
      modalRoot.querySelectorAll('[data-av]').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      sound.playTap();
    });
  });

  let savingChild = false;
  modalRoot.querySelector('#child-crud-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (savingChild) return;
    savingChild = true;
    const submitBtn = modalRoot.querySelector('#child-crud-form button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    const payload = {
      name: modalRoot.querySelector('#cf-name').value.trim(),
      age: Number(modalRoot.querySelector('#cf-age').value),
      class_name: modalRoot.querySelector('#cf-class').value.trim(),
      avatar: selectedAvatar,
    };
    try {
      if (existingChild) {
        await api.updateChild(existingChild.id, payload);
        callbacks.showToast(`Đã cập nhật hồ sơ ${payload.name}!`, 'success');
      } else {
        const res = await api.createChild(payload);
        callbacks.showToast(`Chào mừng ${payload.name} đến với Vuihoccungcon!`, 'success');
        if (res.child) callbacks.setActiveChildId(res.child.id);
      }
      close();
      await callbacks.refreshAccount(false);
    } catch (err) {
      callbacks.showToast(err.message, 'error');
      if (submitBtn) submitBtn.disabled = false;
    } finally {
      savingChild = false;
    }
  });
}

export function openParentGateModal(onPass) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const a = 3 + Math.floor(Math.random() * 5);
  const b = 2 + Math.floor(Math.random() * 5);
  const ans = a + b;
  const close = () => {
    modalRoot.innerHTML = '';
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="gate-bg">
      <div class="modal-box" style="max-width:420px;text-align:center;" role="dialog" aria-modal="true">
        <button type="button" class="modal-close" id="gate-close">×</button>
        <div style="font-size:2.6rem;margin-bottom:6px;">🔐</div>
        <h2 style="margin-bottom:8px;">Cổng Phụ Huynh &amp; Giáo Viên</h2>
        <p style="color:var(--ink-500);font-size:0.93rem;margin-bottom:16px;">
          Xác nhận nhanh dành cho người lớn để vào bảng báo cáo &amp; quản lý hồ sơ:
        </p>
        <div style="font-family:var(--font-display);font-size:2.1rem;font-weight:800;color:var(--sky-600);margin-bottom:14px;">
          ${a} + ${b} = ?
        </div>
        <form id="gate-form" style="display:flex;gap:10px;justify-content:center;">
          <input id="gate-input" class="form-control" type="number" inputmode="numeric" required placeholder="Đáp án..." style="max-width:190px;text-align:center;font-size:1.25rem;" autofocus />
          <button type="submit" class="btn btn-primary">Mở khóa</button>
        </form>
        <div id="gate-err" style="color:var(--coral-600);font-weight:800;margin-top:10px;min-height:22px;"></div>
      </div>
    </div>
  `;

  modalRoot.querySelector('#gate-close').addEventListener('click', close);
  modalRoot.querySelector('#gate-bg').addEventListener('click', (e) => {
    if (e.target.id === 'gate-bg') close();
  });
  modalRoot.querySelector('#gate-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = Number(modalRoot.querySelector('#gate-input').value);
    if (val === ans) {
      sound.playCorrect();
      close();
      onPass();
    } else {
      sound.playRetry();
      modalRoot.querySelector('#gate-err').textContent = 'Chưa chính xác, vui lòng nhập lại kết quả phép cộng nhé!';
    }
  });
}
