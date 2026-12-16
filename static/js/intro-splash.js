/**
 * Vuihoccungcon v11.5 — Joyful Animated "Mẹ Dạy Con" Logo Intro Splash + Live Mini Header Emblem.
 *
 * - Pure 60fps SVG+CSS cartoon animation (0ms load, crisp on Retina/4K, works offline/PWA).
 * - Plays once per browser session on landing arrival (~2.6s -> smooth transition to cover),
 *   skippable via "Bỏ qua →" or Escape, automatically skipped on `prefers-reduced-motion: reduce`,
 *   and replayable anytime by clicking the animated Mom & Child logo in the header!
 */

import { escapeHtml } from './curriculum.js';

const SPLASH_ID = 'vhcc-intro-splash';
const SESSION_SEEN_KEY = 'vhcc_intro_seen_v115';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

/**
 * Renders the adorable animated "Mẹ dạy con thật vui vẻ" storybook emblem SVG.
 * @param {{ mini?: boolean, idPrefix?: string }} opts
 */
export function renderMomChildLogoSvg({ mini = false, idPrefix = 'mc' } = {}) {
  const p = escapeHtml(idPrefix);
  const cls = mini ? 'mc-logo-svg is-mini' : 'mc-logo-svg is-splash';
  return `
    <svg class="${cls}" viewBox="0 0 320 320" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="${p}-sky" cx="50%" cy="38%" r="58%">
          <stop offset="0%" stop-color="#FFFDF5"/>
          <stop offset="56%" stop-color="#FFF0F8"/>
          <stop offset="100%" stop-color="#E0F2FE"/>
        </radialGradient>
        <linearGradient id="${p}-aodai" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FF7EB3"/>
          <stop offset="100%" stop-color="#F43F5E"/>
        </linearGradient>
        <linearGradient id="${p}-kidshirt" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38BDF8"/>
          <stop offset="100%" stop-color="#34D399"/>
        </linearGradient>
        <linearGradient id="${p}-rainbow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#FB7185"/>
          <stop offset="28%" stop-color="#FBBF24"/>
          <stop offset="58%" stop-color="#34D399"/>
          <stop offset="82%" stop-color="#38BDF8"/>
          <stop offset="100%" stop-color="#A855F7"/>
        </linearGradient>
        <clipPath id="${p}-clip">
          <circle cx="160" cy="160" r="142"/>
        </clipPath>
      </defs>

      <!-- Spinning Rainbow Aura Ring -->
      <circle cx="160" cy="160" r="151" fill="none" stroke="url(#${p}-rainbow)" stroke-width="${mini ? 12 : 9}" stroke-dasharray="${mini ? '34 10' : '26 8'}" class="mc-ring-spin"/>
      <!-- Medallion Sky Circle -->
      <circle cx="160" cy="160" r="142" fill="url(#${p}-sky)" stroke="#FFFFFF" stroke-width="6"/>

      <g clip-path="url(#${p}-clip)">
        <!-- Soft Rainbow Arch & Fluffy Pastel Meadow -->
        <path d="M 38 192 A 122 122 0 0 1 282 192" fill="none" stroke="url(#${p}-rainbow)" stroke-width="14" stroke-linecap="round" opacity="0.22"/>
        <ellipse cx="160" cy="288" rx="164" ry="64" fill="#BBF7D0" opacity="0.65"/>
        <ellipse cx="160" cy="296" rx="150" ry="50" fill="#86EFAC" opacity="0.52"/>

        ${
          mini
            ? ''
            : `
        <!-- Floating Joyful Learning Bubbles (1, 2, 3, A, B, Star, Heart, Music) -->
        <g class="mc-bubbles">
          <g class="mc-bub b1">
            <circle cx="72" cy="96" r="17" fill="#FEF08A" stroke="#F59E0B" stroke-width="2.5"/>
            <text x="72" y="102" text-anchor="middle" font-family="Baloo 2,Nunito,sans-serif" font-weight="900" font-size="18" fill="#B45309">1</text>
          </g>
          <g class="mc-bub b2">
            <circle cx="114" cy="64" r="16" fill="#FCE7F3" stroke="#EC4899" stroke-width="2.5"/>
            <text x="114" y="70" text-anchor="middle" font-family="Baloo 2,Nunito,sans-serif" font-weight="900" font-size="16" fill="#BE185D">A</text>
          </g>
          <g class="mc-bub b3">
            <circle cx="164" cy="52" r="18" fill="#E0F2FE" stroke="#0EA5E9" stroke-width="2.5"/>
            <path d="M164 41 L167.2 47.6 L174.5 48.6 L169.2 53.7 L170.5 61 L164 57.5 L157.5 61 L158.8 53.7 L153.5 48.6 L160.8 47.6 Z" fill="#F59E0B"/>
          </g>
          <g class="mc-bub b4">
            <circle cx="216" cy="66" r="16" fill="#DCFCE7" stroke="#10B981" stroke-width="2.5"/>
            <text x="216" y="72" text-anchor="middle" font-family="Baloo 2,Nunito,sans-serif" font-weight="900" font-size="17" fill="#047857">2</text>
          </g>
          <g class="mc-bub b5">
            <circle cx="252" cy="100" r="15" fill="#F3E8FF" stroke="#A855F7" stroke-width="2.5"/>
            <text x="252" y="106" text-anchor="middle" font-family="Baloo 2,Nunito,sans-serif" font-weight="900" font-size="15" fill="#7E22CE">B</text>
          </g>
          <g class="mc-bub b6">
            <path d="M160 112 C160 106,151 103,148 109 C145 115,154 121,160 126 C166 121,175 115,172 109 C169 103,160 106,160 112 Z" fill="#FB7185"/>
          </g>
        </g>`
        }

        <!-- MOM CHARACTER (Left — Warm smiling Vietnamese mom teaching happily) -->
        <g class="mc-mom">
          <!-- Mom Body / Pastel Pink Áo Dài -->
          <path d="M62 276 C64 218, 78 192, 108 192 C136 192, 150 218, 152 276 Z" fill="url(#${p}-aodai)"/>
          <!-- Collar & cute flower brooch -->
          <rect x="97" y="186" width="22" height="12" rx="6" fill="#F43F5E"/>
          <circle cx="118" cy="212" r="5" fill="#FDE047"/>
          <circle cx="118" cy="212" r="2.2" fill="#FFFFFF"/>

          <!-- Mom Pointing/Waving Arm -->
          <g class="mc-mom-arm">
            <path d="M136 212 Q160 190 156 164" fill="none" stroke="#FF7EB3" stroke-width="15" stroke-linecap="round"/>
            <circle cx="156" cy="161" r="8.5" fill="#FFD9B8"/>
          </g>

          <!-- Mom Head Group (gentle warm nod) -->
          <g class="mc-mom-head">
            <!-- Hair Back + High Bun -->
            <circle cx="96" cy="100" r="22" fill="#3B2424"/>
            <circle cx="108" cy="142" r="44" fill="#3B2424"/>
            <!-- Cute Pink Flower Hairpin on Bun -->
            <circle cx="112" cy="98" r="7.5" fill="#FF6B9D"/>
            <circle cx="112" cy="98" r="3.2" fill="#FDE047"/>
            <!-- Yellow Headband -->
            <path d="M72 128 Q108 102 145 128" fill="none" stroke="#FBBF24" stroke-width="6.5" stroke-linecap="round"/>
            <!-- Face -->
            <circle cx="110" cy="148" r="35" fill="#FFD9B8"/>
            <!-- Soft Side Bangs -->
            <path d="M76 142 Q90 112 122 118 Q138 122 145 138 Q132 124 114 126 Q94 128 76 142 Z" fill="#3B2424"/>
            <!-- Blinking Smiling Eyes -->
            <g class="mc-eyes">
              <ellipse cx="98" cy="148" rx="4.2" ry="5.2" fill="#1E293B"/>
              <circle cx="99.5" cy="146.2" r="1.6" fill="#FFFFFF"/>
              <ellipse cx="124" cy="148" rx="4.2" ry="5.2" fill="#1E293B"/>
              <circle cx="125.5" cy="146.2" r="1.6" fill="#FFFFFF"/>
            </g>
            <!-- Rosy Cheeks -->
            <ellipse cx="89" cy="158" rx="6.5" ry="4" fill="#FDA4AF" opacity="0.65"/>
            <ellipse cx="133" cy="158" rx="6.5" ry="4" fill="#FDA4AF" opacity="0.65"/>
            <!-- Warm Happy Smile -->
            <path d="M100 161 Q111 173 123 161" fill="none" stroke="#9F1239" stroke-width="3.6" stroke-linecap="round"/>
          </g>
        </g>

        <!-- GIGGLING TODDLER CHARACTER (Right — Bouncing & clapping with pure joy!) -->
        <g class="mc-kid">
          <!-- Toddler Body -->
          <path d="M174 276 C176 228, 190 208, 212 208 C234 208, 248 228, 250 276 Z" fill="url(#${p}-kidshirt)"/>
          <circle cx="212" cy="236" r="7" fill="#FEF08A"/>

          <!-- Toddler Waving Arms -->
          <g class="mc-kid-arm-l">
            <path d="M184 224 Q166 206 172 192" fill="none" stroke="#38BDF8" stroke-width="13" stroke-linecap="round"/>
            <circle cx="173" cy="189" r="7.5" fill="#FFE0C2"/>
          </g>
          <g class="mc-kid-arm-r">
            <path d="M240 222 Q262 202 256 184" fill="none" stroke="#34D399" stroke-width="13" stroke-linecap="round"/>
            <circle cx="255" cy="181" r="7.5" fill="#FFE0C2"/>
          </g>

          <!-- Toddler Cute Big Head -->
          <circle cx="212" cy="168" r="34" fill="#FFE0C2"/>
          <!-- Adorable Two Hair Tufts & Top Curl -->
          <path d="M178 164 C180 132, 244 132, 246 164 C236 146, 224 146, 212 146 C198 146, 186 148, 178 164 Z" fill="#3B2424"/>
          <circle cx="183" cy="144" r="10" fill="#3B2424"/>
          <circle cx="241" cy="144" r="10" fill="#3B2424"/>
          <circle cx="183" cy="144" r="4" fill="#FB7185"/>
          <circle cx="241" cy="144" r="4" fill="#FBBF24"/>
          <!-- Sparkling Joyful Kid Eyes -->
          <g class="mc-eyes-kid">
            <ellipse cx="200" cy="168" rx="4.2" ry="5" fill="#1E293B"/>
            <circle cx="201.4" cy="166.4" r="1.6" fill="#FFFFFF"/>
            <ellipse cx="224" cy="168" rx="4.2" ry="5" fill="#1E293B"/>
            <circle cx="225.4" cy="166.4" r="1.6" fill="#FFFFFF"/>
          </g>
          <!-- Rosy Kid Cheeks -->
          <ellipse cx="190" cy="177" rx="6.5" ry="4.2" fill="#FDA4AF" opacity="0.72"/>
          <ellipse cx="234" cy="177" rx="6.5" ry="4.2" fill="#FDA4AF" opacity="0.72"/>
          <!-- Open Giggle Mouth -->
          <path d="M202 178 Q212 192 222 178 Z" fill="#FB7185" stroke="#9F1239" stroke-width="2.4" stroke-linejoin="round"/>
        </g>

        <!-- COLORFUL OPEN PICTURE STORYBOOK (Front Center) -->
        <g class="mc-book">
          <path d="M104 244 Q134 232 160 246 L160 282 Q134 268 104 278 Z" fill="#FFFBEB" stroke="#F59E0B" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M216 244 Q186 232 160 246 L160 282 Q186 268 216 278 Z" fill="#F0F9FF" stroke="#0EA5E9" stroke-width="3.5" stroke-linejoin="round"/>
          <line x1="160" y1="246" x2="160" y2="282" stroke="#94A3B8" stroke-width="3"/>
          <circle cx="132" cy="258" r="6" fill="#FB7185"/>
          <rect x="176" y="252" width="22" height="5" rx="2.5" fill="#38BDF8"/>
          <rect x="176" y="261" width="16" height="5" rx="2.5" fill="#34D399"/>
        </g>
      </g>
    </svg>
  `;
}

function renderRainbowLetters(text) {
  const palette = ['#F43F5E', '#F97316', '#F59E0B', '#10B981', '#0EA5E9', '#6366F1', '#EC4899'];
  let idx = 0;
  return Array.from(String(text || 'Vui Học Cùng Con'))
    .map((ch) => {
      if (ch === ' ') return '<span class="intro-space">&nbsp;</span>';
      const color = palette[idx % palette.length];
      const delay = (0.45 + idx * 0.036).toFixed(3);
      idx += 1;
      return `<span class="intro-char" style="color:${color};animation-delay:${delay}s;">${escapeHtml(ch)}</span>`;
    })
    .join('');
}

let _activeCleanup = null;
let _seenInMemory = false;

/**
 * Plays the ~2.6s animated Mom & Child logo splash before revealing the cover.
 * Safe in Safari Private Mode; skips auto-play on `prefers-reduced-motion: reduce`.
 */
export function playIntroSplash({ force = false, brandTitle = 'Vui Học Cùng Con' } = {}) {
  if (typeof document === 'undefined' || !document.body) return false;
  if (!force && prefersReducedMotion()) return false;

  if (!force) {
    if (_seenInMemory) return false;
    _seenInMemory = true;
    try {
      if (sessionStorage.getItem(SESSION_SEEN_KEY) === '1') return false;
      sessionStorage.setItem(SESSION_SEEN_KEY, '1');
    } catch {}
  }

  if (typeof _activeCleanup === 'function') {
    _activeCleanup();
  }

  const overlay = document.createElement('div');
  overlay.id = SPLASH_ID;
  overlay.className = 'intro-splash-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', brandTitle);
  overlay.innerHTML = `
    <div class="intro-splash-stage">
      <div class="intro-splash-medallion">
        ${renderMomChildLogoSvg({ mini: false, idPrefix: 'splash-mc' })}
      </div>
      <div class="intro-splash-title" aria-label="${escapeHtml(brandTitle)}">
        ${renderRainbowLetters(brandTitle)}
      </div>
      <div class="intro-splash-sub">✨ Mẹ dạy con vui mỗi ngày • Bé 2–5 Tuổi ✨</div>
    </div>
    <button type="button" class="intro-skip-btn" id="intro-skip-btn">Bỏ qua →</button>
  `;
  document.body.appendChild(overlay);

  let finished = false;
  let exitTimer = null;
  let removeTimer = null;

  const removeNow = () => {
    if (finished) return;
    finished = true;
    clearTimeout(exitTimer);
    clearTimeout(removeTimer);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (_activeCleanup === removeNow) _activeCleanup = null;
  };

  const beginExit = () => {
    if (finished || overlay.classList.contains('is-exiting')) return;
    overlay.classList.add('is-exiting');
    overlay.addEventListener('transitionend', removeNow, { once: true });
    removeTimer = setTimeout(removeNow, 480);
  };

  const onKey = (e) => {
    if (e.key === 'Escape') beginExit();
  };

  _activeCleanup = removeNow;
  document.addEventListener('keydown', onKey);
  overlay.querySelector('#intro-skip-btn')?.addEventListener('click', beginExit);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) beginExit();
  });

  // Focus skip button for keyboard accessibility, then auto-transition smoothly at 2.55s
  requestAnimationFrame(() => {
    overlay.classList.add('is-active');
    overlay.querySelector('#intro-skip-btn')?.focus?.({ preventScroll: true });
  });
  exitTimer = setTimeout(beginExit, 2550);
  return true;
}
