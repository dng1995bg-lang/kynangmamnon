/**
 * Phiếu Bé Ngoan Celebration Modal, Custom Praise Editor, Print & Retina PNG Downloader.
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { confetti } from './confetti.js';
import { CERT_THEMES, escapeHtml, getStickerById } from './curriculum.js';
import { siteConfig, siteMedia } from './media.js';
import { renderCertificateSvg, renderFlowerBadge, renderIconSvg } from './svg-art.js';

export function buildCertRenderOptions(child = null, photoOverride = null) {
  const cc = siteConfig.certificate || {};
  return {
    certOrg: cc.cert_org || '🌸 CÔ TRANG KIDS 🌸',
    certTitle: cc.cert_title || 'PHIẾU BÉ NGOAN',
    signerName: cc.cert_signer_name || 'Cô Trang',
    signerRole: cc.cert_signer_role || 'Giáo viên chủ nhiệm',
    defaultNote: cc.cert_default_note || '',
    childPhotoUrl: cc.show_child_photo !== false ? photoOverride || child?.avatar_url || null : null,
  };
}

export async function downloadCertificatePng(cert, childName, child = null) {
  const [customBgDataUri, childPhotoDataUri] = await Promise.all([
    siteMedia.getCertBgDataUri(true),
    siteConfig.certificate?.show_child_photo !== false ? siteMedia.getChildPhotoDataUri(child) : Promise.resolve(null),
  ]);
  return new Promise((resolve, reject) => {
    const svgString = renderCertificateSvg(cert, childName, customBgDataUri, {
      ...buildCertRenderOptions(child, childPhotoDataUri),
      animate: false,
    });
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 1080;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        const safeName = String(childName || 'be-ngoan')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .toLowerCase();
        link.download = `phieu-be-ngoan-${safeName || 'be'}-${cert.id || Date.now()}.png`;
        link.href = pngUrl;
        document.body.appendChild(link);
        link.click();
        link.remove();
        resolve(true);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export function openCertificateModal({
  cert,
  childName,
  child = null,
  celebration = false,
  rewardSummary = null,
  onUpdated = null,
  onPlayAgain = null,
  onBackToTopic = null,
  onPlayNext = null,
  nextGameTitle = '',
  autoNextSec = 0,
  showToast = () => {},
}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let currentCert = { ...cert };
  let editing = false;
  let saving = false;
  let closed = false;

  // Đếm ngược tự chuyển sang trò tiếp theo (dừng ngay khi phụ huynh bấm bất kỳ nút nào trong phiếu)
  let autoLeft = celebration && onPlayNext && autoNextSec > 0 ? Math.round(autoNextSec) : 0;
  let autoTimer = null;
  const stopAutoNext = () => {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    autoLeft = 0;
    const strip = modalRoot.querySelector('#cert-autonext-strip');
    if (strip) strip.remove();
  };

  const close = () => {
    closed = true;
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    modalRoot.innerHTML = '';
  };

  const render = () => {
    if (closed) return;
    const flowersHtml = [0, 1, 2]
      .map((i) => renderFlowerBadge(i < (rewardSummary?.flowers ?? currentCert.flowers ?? 3), 38))
      .join('');

    const stickersHtml =
      rewardSummary?.newly_unlocked_stickers?.length > 0
        ? `
          <div style="margin:12px 0;padding:12px;background:#FFF9E5;border:2px solid #F9D97A;border-radius:18px;text-align:center;">
            <div style="font-weight:900;color:#8A5200;margin-bottom:8px;font-size:1.1rem;">🎁 Sticker mới!</div>
            <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;">
              ${rewardSummary.newly_unlocked_stickers
                .map((sid) => {
                  const s = getStickerById(sid);
                  return `<div title="${escapeHtml(s.name)}" style="display:grid;place-items:center;background:#FFF;width:64px;height:64px;border-radius:50%;border:2px solid #F7CE5B;">
                    ${renderIconSvg(s.art, 46)}
                  </div>`;
                })
                .join('')}
            </div>
          </div>`
        : '';

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="cert-backdrop">
        <div class="modal-box" role="dialog" aria-modal="true" aria-label="Phiếu Bé Ngoan">
          <button type="button" class="modal-close" id="cert-close-btn" aria-label="Đóng">×</button>

          <div class="cert-modal-header">
            <div class="flowers-row" style="justify-content:center;margin-bottom:6px;">${flowersHtml}</div>
            <h2 style="font-size:1.75rem;color:var(--ink-900);">
              ${celebration ? `🎉 Hoan hô ${escapeHtml(childName)}!` : `🏅 ${escapeHtml(childName)}`}
            </h2>
            ${
              rewardSummary
                ? `<div class="reward-summary-pills reward-icons">
                    <span class="pill pill-sun" title="Sao thưởng">⭐ +${rewardSummary.stars_earned}</span>
                    ${rewardSummary.points_earned ? `<span class="pill" title="Điểm thưởng" style="background:#FEF3C7;color:#92400E;border:1.5px solid #F59E0B;">🏆 +${rewardSummary.points_earned}</span>` : ''}
                    <span class="pill pill-mint" title="Số ngày học liên tục">🔥 ${rewardSummary.streak_days}</span>
                  </div>`
                : ''
            }
          </div>

          ${stickersHtml}

          <div class="cert-svg-wrap print-cert-area" id="cert-svg-wrap">
            ${renderCertificateSvg(currentCert, childName, siteMedia.get('cert_bg'), buildCertRenderOptions(child))}
          </div>

          ${
            editing
              ? `<form id="cert-edit-form" style="background:var(--surface-soft);padding:16px;border-radius:18px;border:2px solid var(--border-soft);margin-top:12px;">
                  <div class="form-group">
                    <label for="edit-praise-note">Lời khen dành cho bé</label>
                    <textarea id="edit-praise-note" class="form-control" rows="2" maxlength="240" required>${escapeHtml(currentCert.praise_note || '')}</textarea>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                    <div class="form-group" style="margin-bottom:0;">
                      <label for="edit-issuer-name">Người trao phiếu (Bố Mẹ / Cô Giáo)</label>
                      <input id="edit-issuer-name" class="form-control" type="text" maxlength="80" value="${escapeHtml(currentCert.issuer_name || '')}" />
                    </div>
                    <div class="form-group" style="margin-bottom:0;">
                      <label for="edit-cert-theme">Mẫu Phiếu Bé Ngoan (Top YT Kids)</label>
                      <select id="edit-cert-theme" class="form-control">
                        ${Object.values(CERT_THEMES)
                          .map(
                            (th) => `<option value="${th.id}" ${(currentCert.theme || 'rose') === th.id ? 'selected' : ''}>${th.badgeEmoji} ${escapeHtml(th.name)}</option>`
                          )
                          .join('')}
                      </select>
                    </div>
                  </div>
                  <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:12px;">
                    <button type="button" class="btn btn-ghost btn-sm" id="cancel-edit-cert">Hủy</button>
                    <button type="submit" class="btn btn-success btn-sm">💾 Lưu lời khen &amp; mẫu</button>
                  </div>
                </form>`
              : currentCert.id
                ? `<div style="margin-top:10px;display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;" aria-label="Đổi nhanh chủ đề Phiếu Bé Ngoan">
                    ${Object.values(CERT_THEMES)
                      .map(
                        (th) => `<button type="button" class="stage-filter-pill cert-theme-dot ${(currentCert.theme || 'rose') === th.id ? 'active' : ''}" data-switch-theme="${th.id}" title="${escapeHtml(th.name)}" aria-label="${escapeHtml(th.name)}">${th.badgeEmoji}</button>`
                      )
                      .join('')}
                  </div>`
                : ''
          }

          ${
            autoLeft > 0
              ? `<div class="cert-autonext-strip" id="cert-autonext-strip">
                  <span>⏭️ <strong>${escapeHtml(nextGameTitle || 'Trò mới')}</strong> <span class="cert-autonext-count" id="cert-autonext-sec">${autoLeft}</span></span>
                  <button type="button" class="btn btn-ghost btn-sm" id="btn-autonext-stay" title="Ở lại xem phiếu">✋ Ở lại</button>
                </div>`
              : ''
          }
          <div class="cert-actions-bar cert-actions-big">
            ${
              celebration && onPlayNext
                ? `<button type="button" class="btn btn-success cert-big-btn" id="btn-play-next">▶ Trò tiếp</button>`
                : ''
            }
            ${
              celebration && onPlayAgain
                ? `<button type="button" class="btn btn-sun cert-big-btn" id="btn-play-again">🔁 Chơi lại</button>`
                : ''
            }
            ${
              celebration && onBackToTopic
                ? `<button type="button" class="btn btn-ghost cert-big-btn" id="btn-back-topic" title="Chọn trò khác">🏠</button>`
                : `<button type="button" class="btn btn-success cert-big-btn" id="btn-cert-done">✓ Xong</button>`
            }
          </div>
          <div class="cert-actions-bar cert-tools-row">
            <button type="button" class="icon-btn-big" id="btn-download-cert" title="Tải ảnh phiếu" aria-label="Tải ảnh phiếu">📥</button>
            <button type="button" class="icon-btn-big" id="btn-print-cert" title="In phiếu" aria-label="In phiếu">🖨️</button>
            ${
              currentCert.id && !editing
                ? `<button type="button" class="icon-btn-big" id="btn-edit-cert" title="Sửa lời khen" aria-label="Sửa lời khen">✏️</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    modalRoot.querySelector('#cert-close-btn').addEventListener('click', close);
    modalRoot.querySelector('#cert-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'cert-backdrop') close();
    });

    const doneBtn = modalRoot.querySelector('#btn-cert-done');
    if (doneBtn) doneBtn.addEventListener('click', close);

    modalRoot.querySelector('#btn-download-cert').addEventListener('click', async () => {
      sound.playTap();
      try {
        await downloadCertificatePng(currentCert, childName, child);
        showToast('📥 Đã tải ảnh Phiếu Bé Ngoan về máy!', 'success');
      } catch {
        showToast('Không thể tạo ảnh PNG trên trình duyệt này.', 'error');
      }
    });

    modalRoot.querySelector('#btn-print-cert').addEventListener('click', () => {
      sound.playTap();
      window.print();
    });

    const editBtn = modalRoot.querySelector('#btn-edit-cert');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        editing = true;
        render();
      });
    }

    const cancelEdit = modalRoot.querySelector('#cancel-edit-cert');
    if (cancelEdit) {
      cancelEdit.addEventListener('click', () => {
        editing = false;
        render();
      });
    }

    const editForm = modalRoot.querySelector('#cert-edit-form');
    if (editForm) {
      editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (saving) return;
        saving = true;
        const submitBtn = editForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        const note = modalRoot.querySelector('#edit-praise-note').value.trim();
        const issuer = modalRoot.querySelector('#edit-issuer-name').value.trim();
        const pickedTheme = modalRoot.querySelector('#edit-cert-theme')?.value || currentCert.theme || 'rose';
        try {
          const res = await api.updateCertificate(currentCert.id, {
            praise_note: note,
            issuer_name: issuer,
            theme: pickedTheme,
          });
          currentCert = res.certificate;
          editing = false;
          if (onUpdated) onUpdated(currentCert);
          showToast('✨ Đã cập nhật lời khen trên Phiếu Bé Ngoan!', 'success');
          if (!closed) render();
        } catch (err) {
          showToast(err.message, 'error');
          if (submitBtn && !closed) submitBtn.disabled = false;
        } finally {
          saving = false;
        }
      });
    }

    modalRoot.querySelectorAll('[data-switch-theme]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (saving) return;
        const nextTheme = btn.dataset.switchTheme;
        if (!nextTheme || nextTheme === currentCert.theme) return;
        stopAutoNext();
        sound.playTap();
        saving = true;
        try {
          const res = await api.updateCertificate(currentCert.id, { theme: nextTheme });
          currentCert = res.certificate;
          if (onUpdated) onUpdated(currentCert);
          showToast(`🎨 Đã đổi sang mẫu ${CERT_THEMES[nextTheme]?.name || nextTheme}!`, 'success');
          if (!closed) render();
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          saving = false;
        }
      });
    });

    const playAgainBtn = modalRoot.querySelector('#btn-play-again');
    if (playAgainBtn) {
      playAgainBtn.addEventListener('click', () => {
        close();
        onPlayAgain();
      });
    }

    const backTopicBtn = modalRoot.querySelector('#btn-back-topic');
    if (backTopicBtn) {
      backTopicBtn.addEventListener('click', () => {
        close();
        onBackToTopic();
      });
    }

    const playNextBtn = modalRoot.querySelector('#btn-play-next');
    if (playNextBtn) {
      playNextBtn.addEventListener('click', () => {
        close();
        onPlayNext();
      });
    }

    modalRoot.querySelector('#btn-autonext-stay')?.addEventListener('click', (e) => {
      e.stopPropagation();
      stopAutoNext();
    });

    // Bấm bất kỳ nút nào khác trong phiếu (tải ảnh, in, sửa lời khen...) cũng dừng tự chuyển
    modalRoot.querySelectorAll('.cert-actions-bar button, #cert-close-btn, [data-switch-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.id !== 'btn-play-next') stopAutoNext();
      }, { capture: true });
    });
  };

  if (celebration) {
    confetti.burst(100);
  }
  render();

  if (autoLeft > 0) {
    autoTimer = setInterval(() => {
      if (closed) {
        clearInterval(autoTimer);
        autoTimer = null;
        return;
      }
      autoLeft -= 1;
      const secEl = modalRoot.querySelector('#cert-autonext-sec');
      if (secEl) secEl.textContent = String(Math.max(0, autoLeft));
      if (autoLeft <= 0) {
        clearInterval(autoTimer);
        autoTimer = null;
        close();
        onPlayNext();
      }
    }, 1000);
  }
}
