/**
 * Live VietQR & Zalo Payment Flow + Hard Paywall Lock Modal for Vuihoccungcon v7.
 * Reads live Admin-editable plans, prices, perks, promo banner, trial days, bank & Zalo.
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { confetti } from './confetti.js';
import { escapeHtml } from './curriculum.js';
import { DEFAULT_PUBLIC_CONFIG, siteConfig } from './media.js';

export const DEFAULT_PLANS = DEFAULT_PUBLIC_CONFIG.plans;

export function formatVndClient(amount) {
  const n = Math.max(0, Math.round(Number(amount) || 0));
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

const PLAN_PERKS = {
  monthly: [
    'Trọn bộ 200 trò chơi chuẩn 5 lĩnh vực Bộ GD&ĐT (2–5 tuổi)',
    '88 trò cảm ứng iPad/iPhone & luyện chuột/phím Windows/MacBook',
    '6 Giọng AI Cô Trang dịu dàng 13 tốc độ + Phiếu Bé Ngoan PNG',
  ],
  yearly: [
    'Tiết kiệm siêu lớn — học xuyên suốt cả năm học 5 lĩnh vực',
    'Đầy đủ Phòng Chơi Diệu Kỳ, Xưởng Vẽ Sáng Tạo, Ghép Hình, Song Ngữ & Gõ Phím',
    'Nhiều hồ sơ bé + đổi ảnh nền riêng & nhắc nghỉ mắt 20 phút an toàn',
  ],
  lifetime: [
    'Thanh toán 1 lần duy nhất — bé học trọn đời VIP không gia hạn',
    'Miễn phí toàn bộ trò chơi, câu chuyện & cập nhật tương lai',
    'Ưu tiên hỗ trợ trực tiếp cùng Cô Trang qua Zalo',
  ],
};

export function renderPricingSectionHtml(cfgOverride = null, opts = {}) {
  const cfg = cfgOverride || siteConfig.data || DEFAULT_PUBLIC_CONFIG;
  const display = cfg.display || DEFAULT_PUBLIC_CONFIG.display;
  if (display.show_pricing === false && !opts.forceShow) {
    return '';
  }
  const plans = (cfg.plans && cfg.plans.length ? cfg.plans : DEFAULT_PLANS).filter((p) => p.enabled !== false);
  const bank = cfg.bank || DEFAULT_PUBLIC_CONFIG.bank;
  const trial = cfg.trial || DEFAULT_PUBLIC_CONFIG.trial;
  const promo = cfg.promo || DEFAULT_PUBLIC_CONFIG.promo;
  const promoText = promo?.banner_text || promo?.text || '';
  const todayIso = new Date().toISOString().slice(0, 10);
  const promoExpired = Boolean(promo?.ends_at && String(promo.ends_at).slice(0, 10) < todayIso);
  const showPromo = Boolean(promo && promo.enabled && promoText && (isPreview || !promoExpired));
  const recPlanId = opts.recommendedPlanId || '';
  const isPreview = Boolean(opts.previewMode);
  const compact = Boolean(opts.compact) && !isPreview;

  return `
    <section class="pricing-showcase anim-pop ${isPreview ? 'is-live-preview' : ''}" id="${isPreview ? 'pricing-preview-section' : 'pricing-section'}">
      ${
        display.show_pricing === false && isPreview
          ? `<div class="promo-ribbon" style="background:#FEF3C7;color:#92400E;border-color:#F59E0B;">⚠️ Mục Bảng Giá hiện đang được TẮT trên Trang Bìa Ngoài (bật lại trong Tab 7: Hiển Thị & An Toàn).</div>`
          : ''
      }
      ${
        showPromo
          ? `<div class="promo-ribbon">
              <span>🔥 ${escapeHtml(promoText)}</span>
              ${promo.ends_at ? `<span class="promo-end-chip">⏳ Đến ${escapeHtml(promo.ends_at)}${promoExpired && isPreview ? ' (đã hết hạn)' : ''}</span>` : ''}
            </div>`
          : ''
      }
      ${compact ? `<div class="pricing-head pricing-head-compact"><h2>💳 Bảng giá</h2></div>` : `<div class="pricing-head">
        <span class="pill pill-sun">
          ${trial.enabled && trial.days > 0 ? `🎁 Miễn phí dùng thử ${Number(trial.days)} ngày • ` : ''}💳 Gói Học Toàn Diện • VietQR Kích Hoạt Nhanh
        </span>
        <h2>Chọn Gói Học Phù Hợp Cho Bé Yêu</h2>
        <p>
          Thanh toán trực tiếp qua mã <strong>VietQR ${escapeHtml(bank.bank_short || 'BIDV')} (${escapeHtml(bank.account_name)} · ${escapeHtml(bank.account_no)})</strong>
          &amp; xác nhận siêu tốc qua <strong>Zalo ${escapeHtml(bank.zalo_phone)}</strong>.
        </p>
      </div>`}
      <div class="pricing-grid">
        ${plans
          .map((p) => {
            const perks =
              Array.isArray(p.perks) && p.perks.length
                ? p.perks
                : PLAN_PERKS[p.id] || [p.subtitle || 'Mở khóa trọn bộ 200 trò chơi Vuihoccungcon'];
            const isHighlighted = recPlanId ? p.id === recPlanId : Boolean(p.popular);
            return `
          <article class="pricing-card ${isHighlighted ? 'is-popular' : ''}">
            <div class="pricing-badge">${escapeHtml(recPlanId && p.id === recPlanId ? '⭐ Gợi ý cho bé' : p.badge || 'Gói học')}</div>
            <h3>${escapeHtml(p.name)}</h3>
            <div class="pricing-price">
              ${p.original_price_label ? `<span class="pay-price-strike">${escapeHtml(p.original_price_label)}</span>` : ''}
              <strong>${escapeHtml(p.price_label || formatVndClient(p.amount))}</strong>
              <span>${escapeHtml(p.period_label || '')}</span>
            </div>
            ${!compact && p.subtitle ? `<p style="font-size:0.84rem;color:var(--ink-500);font-weight:700;margin-bottom:8px;">${escapeHtml(p.subtitle)}</p>` : ''}
            ${compact ? '' : `<ul class="pricing-perks">
              ${perks.map((x) => `<li>✓ ${escapeHtml(x)}</li>`).join('')}
            </ul>`}
            <button type="button" class="btn ${isHighlighted ? 'btn-coral' : 'btn-primary'}" ${isPreview ? 'disabled' : `data-select-plan="${escapeHtml(p.id)}"`} style="width:100%;">
              ${compact ? '✓ Chọn' : `🚀 Chọn ${escapeHtml(p.name)}`}
            </button>
          </article>`;
          })
          .join('')}
      </div>
    </section>
  `;
}

export async function openPaymentCheckoutModal({
  initialPlan = 'yearly',
  initialOrder = null,
  checkoutToken = '',
  userEmail = '',
  userName = '',
  locked = false,
  lockReason = '',
  onLogout = null,
  showToast,
  onInstantGranted = null,
}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let cfg;
  try {
    cfg = await api.getPaymentConfig();
  } catch {
    cfg = {
      plans: siteConfig.plans || DEFAULT_PLANS,
      bank: siteConfig.bank || DEFAULT_PUBLIC_CONFIG.bank,
      payment_mode: 'strict',
    };
  }

  const enabledPlans = (cfg.plans && cfg.plans.length ? cfg.plans : DEFAULT_PLANS).filter((p) => p.enabled !== false);
  let selectedPlan = initialOrder?.plan || initialPlan || enabledPlans[0]?.id || 'yearly';
  if (!enabledPlans.some((p) => p.id === selectedPlan)) {
    selectedPlan = enabledPlans[0]?.id || 'monthly';
  }
  let order = initialOrder || null;
  let appliedPromo = initialOrder?.promo_code ? { code: initialOrder.promo_code, description: `Đã áp dụng mã ${initialOrder.promo_code}` } : null;
  let promoMsg = '';
  let promoErr = '';

  let orderReqSeq = 0;
  let closed = false;

  const ensureOrder = async (planId, promoCode = appliedPromo?.code || '') => {
    const mySeq = ++orderReqSeq;
    const res = await api.createPaymentOrder(planId, checkoutToken, promoCode);
    if (mySeq !== orderReqSeq || closed) return null;
    selectedPlan = planId;
    order = res.order;
    if (res.config) cfg = res.config;
    return order;
  };

  const onKeyDown = (e) => {
    if (!locked && (e.key === 'Escape' || e.key === 'Esc')) close();
  };

  function close() {
    if (closed) return;
    closed = true;
    orderReqSeq++;
    document.removeEventListener('keydown', onKeyDown);
    modalRoot.innerHTML = '';
  }

  const execCopy = (txt) => {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;font-size:16px;';
    document.body.appendChild(ta);
    let ok = false;
    try {
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, txt.length);
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  };

  const copyText = async (txt, msg) => {
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(txt);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) ok = execCopy(txt);
    if (showToast) {
      if (ok) showToast(msg, 'success');
      else showToast(`Hãy giữ chạm để sao chép: ${txt}`, 'info');
    }
    return ok;
  };

  const saveQr = async (src) => {
    try {
      const resp = await fetch(src);
      const blob = await resp.blob();
      const ext = blob.type.includes('jpeg') ? 'jpg' : 'png';
      const file = new File([blob], `vietqr-cotrang-kids.${ext}`, { type: blob.type || 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Mã VietQR Vuihoccungcon' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vietqr-cotrang-kids.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (showToast) showToast('💾 Đã lưu ảnh mã QR vào máy!', 'success');
    } catch {
      window.open(src, '_blank', 'noopener');
      if (showToast) showToast('📱 Giữ chạm vào ảnh mã QR để lưu vào thư viện ảnh!', 'info');
    }
  };

  document.addEventListener('keydown', onKeyDown);

  const render = () => {
    const bank = cfg.bank || siteConfig.bank || DEFAULT_PUBLIC_CONFIG.bank;
    const plansList = (cfg.plans && cfg.plans.length ? cfg.plans : enabledPlans).filter((p) => p.enabled !== false);
    const planMeta = plansList.find((p) => p.id === selectedPlan) || plansList[0] || DEFAULT_PLANS[1];
    const qrSrc = order?.vietqr_url || bank.static_qr_url || '/images/vietqr-bidv.jpg';
    const amountFmt = order?.price_label || planMeta.price_label;
    const code = order?.code || 'VHC...';
    const zaloPhone = bank.zalo_phone || '0355346135';
    const zaloUrl = bank.zalo_url || `https://zalo.me/${zaloPhone}`;
    const zaloText = `Chào Cô Trang! Mình vừa chuyển khoản ${amountFmt} (${planMeta.name}) cho tài khoản ${userEmail || userName}. Mã đơn: ${code}. Nhờ cô kích hoạt giúp bé nhé!`;

    const lockBannerHtml = locked
      ? `<div class="paywall-lock-banner">
          ${
            lockReason === 'trial_expired'
              ? '⏳ <strong>Đã hết thời gian dùng thử miễn phí!</strong> Toàn bộ trò chơi & tính năng đã tạm khóa. Ba mẹ vui lòng chọn gói học &amp; quét mã VietQR bên dưới để mở khóa tiếp cho bé nhé!'
              : '🔒 <strong>Thời hạn học của tài khoản đã kết thúc!</strong> Vui lòng gia hạn gói học qua VietQR bên dưới để bé tiếp tục học tập và lưu giữ Phiếu Bé Ngoan.'
          }
        </div>`
      : '';

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="pay-modal-bg">
        <div class="modal-box pay-modal-box" role="dialog" aria-modal="true" aria-label="Thanh toán VietQR Vuihoccungcon">
          ${locked ? '' : `<button type="button" class="modal-close" id="pay-modal-close" aria-label="Đóng">×</button>`}

          ${lockBannerHtml}

          <div style="text-align:center;margin-bottom:14px;">
            <span class="pill pill-sun">💳 Thanh Toán VietQR Siêu Nhanh • ${escapeHtml(bank.bank_short || 'BIDV')}</span>
            <h2 style="font-size:1.48rem;margin-top:6px;">
              ${locked ? 'Nâng Cấp Gói Học Để Tiếp Tục' : 'Kích Hoạt Tài Khoản Vuihoccungcon'}
            </h2>
            ${userEmail ? `<p style="font-size:0.86rem;color:var(--ink-500);font-weight:700;">Tài khoản: <strong>${escapeHtml(userEmail)}</strong> ${userName ? `(${escapeHtml(userName)})` : ''}</p>` : ''}
          </div>

          <div class="pay-plan-tabs" style="grid-template-columns:repeat(${Math.max(1, plansList.length)}, 1fr);">
            ${plansList
              .map(
                (p) => `
              <button type="button" class="pay-plan-tab ${p.id === selectedPlan ? 'active' : ''}" data-pay-plan="${escapeHtml(p.id)}">
                <strong>${escapeHtml(p.name)}</strong>
                <span>${p.original_price_label ? `<s style="opacity:0.6;font-size:0.74rem;margin-right:4px;">${escapeHtml(p.original_price_label)}</s>` : ''}${escapeHtml(p.price_label)}</span>
              </button>`
              )
              .join('')}
          </div>

          <div class="promo-apply-box" style="margin:10px 0 12px;padding:10px 12px;border-radius:14px;background:#F8FAFC;border:1.5px dashed #93C5FD;">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <span style="font-size:0.86rem;font-weight:800;color:var(--ink-700);">🎟️ Có mã giảm giá / mã học miễn phí?</span>
              <input id="pay-promo-input" class="form-control" type="text" maxlength="24" placeholder="Nhập mã (VD: TANG30, FREE...)" value="${escapeHtml(appliedPromo?.code || '')}" style="flex:1;min-width:150px;text-transform:uppercase;padding:8px 12px;font-weight:800;" />
              <button type="button" class="btn btn-primary btn-sm" id="btn-apply-pay-promo">✨ Áp dụng</button>
              ${appliedPromo ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-clear-pay-promo" title="Bỏ mã">✕</button>` : ''}
            </div>
            ${promoMsg ? `<div style="margin-top:6px;font-size:0.82rem;font-weight:800;color:#15803D;">✅ ${escapeHtml(promoMsg)}</div>` : ''}
            ${promoErr ? `<div style="margin-top:6px;font-size:0.82rem;font-weight:800;color:#BE123C;">⚠️ ${escapeHtml(promoErr)}</div>` : ''}
          </div>

          <div class="pay-checkout-grid">
            <div class="pay-qr-col">
              <div class="pay-qr-frame">
                <img id="pay-qr-img" src="${escapeHtml(qrSrc)}" alt="Mã VietQR ${escapeHtml(bank.bank_short || 'BIDV')} ${escapeHtml(bank.account_no)}" />
              </div>
              <div style="font-size:0.78rem;color:var(--ink-500);font-weight:700;margin-top:6px;">
                Quét bằng App Ngân hàng bất kỳ (tự điền sẵn số tiền &amp; mã đơn)
              </div>
              <a href="${escapeHtml(qrSrc)}" id="pay-qr-save" download="vietqr-cotrang-kids.png" class="btn btn-ghost btn-sm" style="margin-top:8px;display:inline-block;text-decoration:none;">💾 Lưu / Tải mã QR</a>
            </div>

            <div class="pay-info-col">
              <div class="pay-info-row">
                <span>Ngân hàng</span>
                <strong>${escapeHtml(bank.bank_name)}</strong>
              </div>
              <div class="pay-info-row">
                <span>Chủ tài khoản</span>
                <strong>${escapeHtml(bank.account_name)}</strong>
              </div>
              <div class="pay-info-row">
                <span>Số tài khoản</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <strong style="color:var(--sky-600);font-size:1.08rem;">${escapeHtml(bank.account_no)}</strong>
                  <button type="button" class="btn btn-ghost btn-sm" id="copy-stk-btn" style="padding:4px 8px;font-size:0.74rem;">📋 Copy</button>
                </div>
              </div>
              <div class="pay-info-row">
                <span>Số tiền</span>
                <div>
                  ${order?.original_price_label ? `<s style="opacity:0.55;font-size:0.88rem;margin-right:6px;">${escapeHtml(order.original_price_label)}</s>` : ''}
                  <strong style="color:#E11D48;font-size:1.18rem;">${escapeHtml(amountFmt)}</strong>
                  ${order?.promo_code ? `<span class="pill pill-mint" style="font-size:0.72rem;padding:2px 8px;margin-left:6px;">🎟️ ${escapeHtml(order.promo_code)}</span>` : ''}
                </div>
              </div>
              <div class="pay-info-row is-highlight">
                <span>Nội dung CK (Bắt buộc)</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <strong style="color:#7C3AED;font-size:1.12rem;">${escapeHtml(code)}</strong>
                  <button type="button" class="btn btn-ghost btn-sm" id="copy-code-btn" style="padding:4px 8px;font-size:0.74rem;">📋 Copy</button>
                </div>
              </div>

              <div class="pay-mode-tip">
                ${
                  cfg.payment_mode === 'instant24h'
                    ? '⚡ <strong>Chế độ vào học ngay đang BẬT:</strong> Chuyển khoản xong bấm nút xanh bên dưới là bé được <strong>vào học ngay lập tức</strong> trong khi Cô Trang đối soát!'
                    : `🛡️ <strong>Duyệt siêu tốc:</strong> Bấm “Tôi đã chuyển khoản” và nhắn Zalo <strong>${escapeHtml(zaloPhone)}</strong> để Cô Trang mở khóa ngay (hoặc tự động duyệt trong 3 giây qua SePay)!`
                }
              </div>

              <div id="pay-status-box">
                ${
                  order?.status === 'reported'
                    ? `<div class="pending-success-box" style="margin-top:8px;padding:10px;">
                        <strong style="color:#047857;">📩 Đã ghi nhận báo chuyển khoản (${escapeHtml(code)}). Cô Trang đang kiểm tra và mở khóa ngay!</strong>
                      </div>`
                    : ''
                }
              </div>

              <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
                <button type="button" class="btn btn-success" id="btn-report-paid" style="width:100%;" ${order?.status === 'reported' ? 'disabled' : ''}>
                  ${order?.status === 'reported' ? '✓ Đã báo chuyển khoản' : '✅ Tôi Đã Chuyển Khoản Xong'}
                </button>
                <button type="button" class="btn btn-sky" id="btn-open-zalo" style="width:100%;">
                  💬 Copy Nội Dung &amp; Nhắn Zalo ${escapeHtml(zaloPhone)}
                </button>
                ${
                  locked && typeof onLogout === 'function'
                    ? `<button type="button" class="btn btn-ghost btn-sm" id="btn-paywall-logout" style="width:100%;margin-top:4px;">🚪 Đăng xuất / Đổi tài khoản khác</button>`
                    : ''
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const qrImg = modalRoot.querySelector('#pay-qr-img');
    if (qrImg) {
      qrImg.addEventListener('error', () => {
        if (!qrImg.dataset.fallback && bank.static_qr_url && qrImg.src !== bank.static_qr_url) {
          qrImg.dataset.fallback = '1';
          qrImg.src = bank.static_qr_url;
        } else {
          const frame = qrImg.closest('.pay-qr-frame');
          if (frame) {
            frame.innerHTML = `<div style="padding:18px;text-align:center;font-weight:800;font-size:0.84rem;color:var(--ink-700);">
              📱 Không tải được ảnh QR tự động.<br/>Vui lòng chuyển khoản thủ công theo <strong>STK ${escapeHtml(bank.account_no)}</strong> (${escapeHtml(bank.bank_name)}) &amp; nội dung <strong>${escapeHtml(code)}</strong>!
            </div>`;
          }
        }
      });
    }

    if (!locked) {
      modalRoot.querySelector('#pay-modal-close')?.addEventListener('click', close);
      modalRoot.querySelector('#pay-modal-bg')?.addEventListener('click', (e) => {
        if (e.target.id === 'pay-modal-bg') close();
      });
    }

    modalRoot.querySelector('#btn-paywall-logout')?.addEventListener('click', async () => {
      close();
      if (typeof onLogout === 'function') await onLogout();
    });

    modalRoot.querySelector('#btn-clear-pay-promo')?.addEventListener('click', async () => {
      sound.playTap();
      appliedPromo = null;
      promoMsg = '';
      promoErr = '';
      try {
        await ensureOrder(selectedPlan, '');
        if (!closed) render();
      } catch (err) {
        if (showToast) showToast(err.message, 'error');
      }
    });

    const applyPromoNow = async () => {
      const inp = modalRoot.querySelector('#pay-promo-input');
      const btn = modalRoot.querySelector('#btn-apply-pay-promo');
      const rawCode = (inp?.value || '').trim().toUpperCase();
      if (!rawCode) {
        promoErr = 'Vui lòng nhập mã giảm giá hoặc mã miễn phí.';
        promoMsg = '';
        render();
        return;
      }
      sound.playTap();
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Đang kiểm tra...';
      }
      try {
        const val = await api.validatePromo(rawCode, checkoutToken);
        const promo = val.promo;
        if (promo.code_type === 'free_access') {
          const redeemed = await api.redeemPromo(promo.code, checkoutToken);
          sound.playVictory();
          confetti.burst(110);
          if (showToast) showToast(`🎉 Kích hoạt thành công: ${redeemed.result.description}!`, 'success');
          close();
          if (typeof onInstantGranted === 'function') onInstantGranted();
          return;
        }
        appliedPromo = promo;
        promoErr = '';
        promoMsg = `Đã áp dụng mã ${promo.code}: ${promo.description}`;
        await ensureOrder(selectedPlan, promo.code);
        sound.playCorrect();
        if (!closed) render();
      } catch (err) {
        sound.playRetry();
        promoErr = err.message || 'Mã không hợp lệ.';
        promoMsg = '';
        if (!closed) render();
      }
    };
    modalRoot.querySelector('#btn-apply-pay-promo')?.addEventListener('click', applyPromoNow);
    modalRoot.querySelector('#pay-promo-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyPromoNow();
      }
    });

    modalRoot.querySelectorAll('[data-pay-plan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextPlan = btn.dataset.payPlan;
        if (nextPlan === selectedPlan) return;
        sound.playTap();
        btn.disabled = true;
        try {
          let o;
          try {
            o = await ensureOrder(nextPlan, appliedPromo?.code || '');
          } catch {
            appliedPromo = null;
            promoMsg = '';
            o = await ensureOrder(nextPlan, '');
          }
          if (o && !closed) render();
        } catch (err) {
          if (closed) return;
          if (showToast) showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    modalRoot.querySelector('#pay-qr-save')?.addEventListener('click', (e) => {
      e.preventDefault();
      saveQr(modalRoot.querySelector('#pay-qr-img')?.src || qrSrc);
    });

    modalRoot.querySelector('#copy-stk-btn')?.addEventListener('click', () => {
      copyText(bank.account_no, `📋 Đã copy số TK ${bank.bank_short || 'BIDV'}: ${bank.account_no}`);
    });
    modalRoot.querySelector('#copy-code-btn')?.addEventListener('click', () => {
      copyText(code, `📋 Đã copy nội dung chuyển khoản: ${code}`);
    });

    modalRoot.querySelector('#btn-open-zalo')?.addEventListener('click', () => {
      window.open(zaloUrl, '_blank', 'noopener');
      copyText(zaloText, `📋 Đã copy mẫu tin nhắn! Dán vào Zalo ${zaloPhone} và gửi kèm ảnh chuyển khoản nhé!`);
    });

    modalRoot.querySelector('#btn-report-paid')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '⏳ Đang gửi thông báo tới Cô Trang...';
      try {
        const res = await api.reportPaymentOrder(code, `Đã CK ${amountFmt} gói ${planMeta.name}`, checkoutToken);
        sound.playCorrect();
        order = res.order || { ...order, status: 'reported' };
        const box = modalRoot.querySelector('#pay-status-box');
        if (box) {
          box.innerHTML = `<div class="pending-success-box" style="margin-top:8px;padding:12px;">
            <strong style="color:#047857;">${escapeHtml(res.message)}</strong>
          </div>`;
        }
        btn.textContent = '✓ Đã báo chuyển khoản';
        if (res.instant_granted && typeof onInstantGranted === 'function') {
          if (showToast) showToast('🎉 Đã kích hoạt cho bé vào học ngay!', 'success');
          setTimeout(() => {
            close();
            onInstantGranted();
          }, 1100);
        } else if (showToast) {
          showToast(`📩 Đã báo chuyển khoản! Bấm nút Zalo ${zaloPhone} để Cô Trang duyệt trong 1 phút nhé!`, 'success');
        }
      } catch (err) {
        sound.playRetry();
        if (showToast) showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = '✅ Tôi Đã Chuyển Khoản Xong';
      }
    });
  };

  try {
    const activePlanMeta = enabledPlans.find((p) => p.id === selectedPlan) || enabledPlans[0];
    const orderIsReported = order && order.status === 'reported';
    const orderPlanMismatch = order && order.plan !== selectedPlan;
    const orderPriceMismatch =
      order && activePlanMeta && Number(order.amount || 0) !== Number(activePlanMeta.amount || 0);
    if (!order || (!orderIsReported && (orderPlanMismatch || orderPriceMismatch))) {
      await ensureOrder(selectedPlan);
    }
    if (!closed) render();
  } catch (err) {
    close();
    if (showToast) showToast(err.message, 'error');
  }
}
