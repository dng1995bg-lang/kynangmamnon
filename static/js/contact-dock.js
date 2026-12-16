/**
 * Vuihoccungcon v11.4 — Floating Quick-Contact Dock (Facebook, Messenger, Zalo, Hotline Phone).
 *
 * Mounted once onto document.body so SPA re-renders never duplicate it or drop hover/toggle state.
 * Automatically hidden in active games (`play`), child hub/topic/rewards, Admin, Kid Focus Lock,
 * and whenever any modal is open (`body:has(#modal-root > *)` + explicit sync).
 */

import { sound } from './audio.js';
import { escapeHtml } from './curriculum.js';

const DOCK_ID = 'floating-contact-dock';
const SESSION_COLLAPSED_KEY = 'vtbn_contact_dock_collapsed';

const DISALLOWED_FB_SLUGS = new Set([
  'groups',
  'profile.php',
  'share',
  'sharer',
  'events',
  'watch',
  'reel',
  'reels',
  'stories',
  'marketplace',
  'pages',
  'p',
  'photo',
  'photos',
  'posts',
  'login',
  'help',
]);

export function formatPhoneDisplay(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
  }
  return digits || '0355.346.135';
}

export function sanitizeHttpsUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function deriveMessengerFromFacebook(fbUrl) {
  const safe = sanitizeHttpsUrl(fbUrl);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase();
    if (!/(^|\.)(facebook\.com|fb\.com)$/.test(host)) return null;
    const segs = u.pathname.split('/').filter(Boolean);
    if (segs.length !== 1) return null;
    const slug = segs[0];
    if (!/^[A-Za-z0-9._-]{3,80}$/.test(slug) || DISALLOWED_FB_SLUGS.has(slug.toLowerCase())) {
      return null;
    }
    return `https://m.me/${encodeURIComponent(slug)}`;
  } catch {
    return null;
  }
}

export function getContactLinks(bank = {}) {
  const zaloDigits = String(bank.zalo_phone || '0355346135').replace(/\D+/g, '') || '0355346135';
  const hotlineDigits = String(bank.support_hotline || zaloDigits).replace(/\D+/g, '') || zaloDigits;
  const phoneLabel = formatPhoneDisplay(hotlineDigits);
  const zaloLabel = formatPhoneDisplay(zaloDigits);

  const fbHref = sanitizeHttpsUrl(bank.support_facebook);
  const msHref = sanitizeHttpsUrl(bank.support_messenger) || deriveMessengerFromFacebook(fbHref);
  const zaloHref = sanitizeHttpsUrl(bank.zalo_url) || `https://zalo.me/${zaloDigits}`;
  const phoneHref = hotlineDigits ? `tel:${hotlineDigits}` : null;

  return [
    {
      id: 'facebook',
      cls: 'dock-fb',
      label: 'Facebook',
      aria: 'Mở trang Facebook Vuihoccungcon',
      href: fbHref,
      external: true,
    },
    {
      id: 'messenger',
      cls: 'dock-ms',
      label: 'Messenger',
      aria: 'Nhắn Messenger cho Cô Trang',
      href: msHref,
      external: true,
    },
    {
      id: 'zalo',
      cls: 'dock-zl',
      label: `Zalo ${zaloLabel}`,
      aria: `Nhắn Zalo Cô Trang (${zaloLabel})`,
      href: zaloHref,
      external: true,
    },
    {
      id: 'phone',
      cls: 'dock-ph',
      label: phoneLabel,
      aria: `Gọi điện hỗ trợ ${phoneLabel}`,
      href: phoneHref,
      external: false,
    },
  ];
}

const ICONS_SVG = {
  facebook: `
    <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
      <circle cx="18" cy="18" r="17" fill="#1877F2"/>
      <path d="M23.5 19.3l.7-4.5h-4.3v-2.9c0-1.2.6-2.4 2.5-2.4h2V5.7s-1.8-.3-3.5-.3c-3.6 0-5.9 2.2-5.9 6.1v3.3h-4v4.5h4v10.9c.8.1 1.6.2 2.5.2s1.7-.1 2.5-.2V19.3h3.5z" fill="#FFFFFF"/>
    </svg>`,
  messenger: `
    <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="dock-ms-grad" x1="15%" y1="95%" x2="85%" y2="5%">
          <stop offset="0%" stop-color="#0099FF"/>
          <stop offset="58%" stop-color="#006AFF"/>
          <stop offset="100%" stop-color="#A033FF"/>
        </linearGradient>
      </defs>
      <path d="M18 3C9.6 3 3 9.2 3 17.2c0 4.4 2.1 8.4 5.5 11v5.1l4.9-2.7c1.4.4 3 .6 4.6.6 8.4 0 15-6.2 15-14S26.4 3 18 3z" fill="url(#dock-ms-grad)"/>
      <path d="M19.5 21.6l-3.8-4.1-7.4 4.1 8.1-8.6 3.9 4.1 7.3-4.1-8.1 8.6z" fill="#FFFFFF"/>
    </svg>`,
  zalo: `
    <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="32" height="32" rx="11" fill="#0068FF"/>
      <path d="M18 6.5c-6.8 0-12.2 4.7-12.2 10.6 0 3.2 1.6 6.1 4.2 8.1l-.9 3.6 3.9-1.8c1.5.5 3.2.7 5 .7 6.8 0 12.2-4.7 12.2-10.6S24.8 6.5 18 6.5z" fill="#FFFFFF"/>
      <text x="18" y="20.4" text-anchor="middle" font-family="Nunito,Arial,sans-serif" font-weight="900" font-size="9.4" letter-spacing="-0.2" fill="#0068FF">Zalo</text>
    </svg>`,
  phone: `
    <svg class="dock-phone-svg" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
      <circle cx="18" cy="18" r="17" fill="#10B981"/>
      <path d="M13.2 9.8c-.5-.8-1.4-1.2-2.3-.9l-2.3.7c-1 .3-1.6 1.3-1.5 2.4.7 5.7 5.2 12.1 11.4 15.1 2.2 1.1 4.3 1.4 5.9 1.2 1.1-.1 1.9-.9 2.2-1.9l.5-2.3c.2-.9-.2-1.9-1.1-2.3l-3.4-1.6c-.8-.4-1.7-.2-2.3.4l-1.2 1.2c-.3.3-.7.4-1.1.2-2.1-1-4.1-3-5.1-5.1-.2-.4-.1-.8.2-1.1l1.2-1.2c.6-.6.8-1.5.4-2.3l-1.5-2.5z" fill="#FFFFFF"/>
    </svg>`,
};

let _fallbackHandler = null;
let _boundDock = false;

function isDockCollapsed() {
  try {
    return sessionStorage.getItem(SESSION_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function setDockCollapsed(val) {
  try {
    sessionStorage.setItem(SESSION_COLLAPSED_KEY, val ? '1' : '0');
  } catch {}
}

function ensureDockElement() {
  let nav = document.getElementById(DOCK_ID);
  if (nav) return nav;
  nav = document.createElement('nav');
  nav.id = DOCK_ID;
  nav.className = 'contact-dock hide-in-kid-lock';
  nav.setAttribute('aria-label', 'Liên hệ nhanh Facebook, Messenger, Zalo, Hotline');
  nav.innerHTML = `
    <div class="contact-dock-items" id="contact-dock-items"></div>
    <button type="button" class="dock-toggle-btn" id="contact-dock-toggle" aria-expanded="true" aria-label="Thu gọn nút liên hệ">
      <span class="dock-toggle-ico">×</span>
    </button>
  `;
  document.body.appendChild(nav);

  if (!_boundDock) {
    _boundDock = true;
    nav.addEventListener('click', (e) => {
      const toggle = e.target.closest('#contact-dock-toggle');
      if (toggle) {
        sound.playTap();
        const nextCollapsed = !nav.classList.contains('is-collapsed');
        setDockCollapsed(nextCollapsed);
        applyCollapsedState(nav, nextCollapsed);
        return;
      }
      const link = e.target.closest('a.dock-btn');
      if (!link) return;
      sound.playTap();
      if (link.dataset.fallback === '1') {
        e.preventDefault();
        if (typeof _fallbackHandler === 'function') _fallbackHandler();
      }
    });
  }
  return nav;
}

function applyCollapsedState(nav, collapsed) {
  nav.classList.toggle('is-collapsed', collapsed);
  const btn = nav.querySelector('#contact-dock-toggle');
  if (btn) {
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.setAttribute('aria-label', collapsed ? 'Mở liên hệ Facebook, Zalo, Hotline' : 'Thu gọn nút liên hệ');
    const ico = btn.querySelector('.dock-toggle-ico');
    if (ico) ico.textContent = collapsed ? '💬' : '×';
  }
}

export function syncContactDock({
  user = null,
  view = 'landing',
  kidLockActive = false,
  bank = {},
  onFallbackContact = null,
} = {}) {
  if (typeof document === 'undefined' || !document.body) return;
  _fallbackHandler = onFallbackContact;

  // Show only on parent-facing views (landing, dashboard, events, profiles).
  // ALWAYS hide in play, hub, topic, rewards, admin, or Kid Focus Lock so toddlers never tap out!
  const allowedViews = new Set(['landing', 'dashboard', 'events', 'profiles']);
  const visible = !kidLockActive && (!user || allowedViews.has(view));

  const nav = ensureDockElement();
  nav.hidden = !visible;
  nav.inert = !visible;
  nav.style.display = visible ? '' : 'none';
  if (!visible) return;

  applyCollapsedState(nav, isDockCollapsed());

  const itemsWrap = nav.querySelector('#contact-dock-items');
  if (!itemsWrap) return;

  const links = getContactLinks(bank);
  const sig = links.map((l) => `${l.id}|${l.href || ''}|${l.label}`).join(';;');
  if (itemsWrap.dataset.sig === sig) return;
  itemsWrap.dataset.sig = sig;

  itemsWrap.innerHTML = links
    .map((item) => {
      const hasHref = Boolean(item.href);
      const hrefAttr = hasHref ? `href="${escapeHtml(item.href)}"` : 'href="#lien-he"';
      const targetAttr = hasHref && item.external ? 'target="_blank" rel="noopener noreferrer"' : '';
      const fbAttr = hasHref ? '' : 'data-fallback="1"';
      return `
        <a class="dock-btn ${item.cls}" ${hrefAttr} ${targetAttr} ${fbAttr} data-contact="${item.id}" aria-label="${escapeHtml(item.aria)}" title="${escapeHtml(item.label)}">
          <span class="dock-lbl">${escapeHtml(item.label)}</span>
          <span class="dock-ico">${ICONS_SVG[item.id] || ''}</span>
        </a>
      `;
    })
    .join('');
}
