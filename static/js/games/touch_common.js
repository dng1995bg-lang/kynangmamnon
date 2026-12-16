/**
 * Shared helpers for Vuihoccungcon Touch & Interactive Pro Game Engines.
 */

export const PRO_KINDS = new Set(['puzzle', 'match', 'phonics', 'mouse', 'typing', 'story']);
export const FUN_KINDS = new Set(['feed_pet', 'catch_basket', 'dress_build', 'garden_grow', 'rhythm_drums']);
export const POK_KINDS = new Set([
  'pok_cooking',
  'pok_busyboard',
  'pok_town',
  'pok_musicbox',
  'pok_winter_space',
  'pok_dino_nature',
]);

export function makePlayId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `touch-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function setupHiDpiCanvas(canvas, cssW, cssH) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, dpr, w: cssW, h: cssH };
}

export function formatChildLabel(name) {
  const clean = String(name || 'ngoan').trim();
  return /^b[eé](?:\s|$)/i.test(clean) ? clean : `Bé ${clean}`;
}

/* ==================== iOS / Android Anti-Accidental-Tap-While-Scrolling Guard ==================== */

let _scrollTrackerInstalled = false;
let _lastScrollAt = 0;

function _ensureScrollTracker() {
  if (_scrollTrackerInstalled || typeof window === 'undefined') return;
  _scrollTrackerInstalled = true;
  const markScroll = () => {
    _lastScrollAt = performance.now();
  };
  window.addEventListener('scroll', markScroll, { passive: true, capture: true });
}

function _getScrollPos() {
  if (typeof window === 'undefined') return { x: 0, y: 0 };
  return {
    x: window.scrollX || document.documentElement.scrollLeft || 0,
    y: window.scrollY || document.documentElement.scrollTop || 0,
  };
}

/**
 * Bind a tap handler that:
 * - Fires instantaneously (0ms) on desktop mouse left-button down (unchanged fast feel).
 * - On touch / pen (iPhone, iPad, Android): NEVER fires on pointerdown! Instead waits for
 *   pointerup and verifies finger moved <= slop (10px), page did not scroll, no pointercancel
 *   fired (Safari cancels pointer when scroll starts), and no scroll occurred within cooldown ms.
 * - Preserves keyboard accessibility (`click` with `e.detail === 0`).
 * Returns a disposer function to remove all listeners cleanly.
 */
export function bindSafeTap(el, handler, opts = {}) {
  if (!el || typeof handler !== 'function') return () => {};
  _ensureScrollTracker();
  const slop = opts.slop ?? 10;
  const cooldown = opts.cooldown ?? 280;
  const maxMs = opts.maxMs ?? 750;
  const keyboard = opts.keyboard !== false;
  let state = null;
  let lastTouchFireAt = 0;

  try {
    if (!el.style.touchAction || el.style.touchAction === 'none') {
      el.style.touchAction = 'manipulation';
    }
  } catch {}

  const onDown = (e) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      if (opts.preventDefaultMouse !== false) e.preventDefault();
      handler(e);
      return;
    }
    // Touch / pen: DO NOT call preventDefault so native iOS/Android vertical scrolling works freely!
    const sp = _getScrollPos();
    state = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      sx: sp.x,
      sy: sp.y,
      t: performance.now(),
    };
  };

  const onMove = (e) => {
    if (!state || e.pointerId !== state.id) return;
    if (Math.hypot(e.clientX - state.x, e.clientY - state.y) > slop) {
      state = null;
    }
  };

  const onUp = (e) => {
    if (!state || e.pointerId !== state.id) return;
    const s = state;
    state = null;
    const now = performance.now();
    const sp = _getScrollPos();
    const moved = Math.hypot(e.clientX - s.x, e.clientY - s.y);
    const scrolled = Math.abs(sp.y - s.sy) > 3 || Math.abs(sp.x - s.sx) > 3;
    const recentlyScrolled = now - _lastScrollAt < cooldown;
    if (moved <= slop && !scrolled && !recentlyScrolled && now - s.t <= maxMs) {
      lastTouchFireAt = now;
      handler(e);
    }
  };

  const onCancel = () => {
    state = null;
  };

  const onClick = (e) => {
    if (!keyboard) return;
    // Only handle keyboard activation (detail === 0), ignoring synthetic clicks after pointer events
    if (e.detail === 0 && performance.now() - lastTouchFireAt > 400) {
      handler(e);
    }
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove, { passive: true });
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onCancel);
  if (keyboard) el.addEventListener('click', onClick);

  return () => {
    state = null;
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove, { passive: true });
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    if (keyboard) el.removeEventListener('click', onClick);
  };
}

/**
 * Delegated version of bindSafeTap for grids/lists (e.g. #quad-grid).
 * Ensures the element matched by `selector` is identical on pointerdown and pointerup.
 */
export function bindSafeTapDelegated(container, selector, handler, opts = {}) {
  if (!container || !selector || typeof handler !== 'function') return () => {};
  _ensureScrollTracker();
  const slop = opts.slop ?? 10;
  const cooldown = opts.cooldown ?? 280;
  const maxMs = opts.maxMs ?? 750;
  const keyboard = opts.keyboard !== false;
  let state = null;
  let lastTouchFireAt = 0;

  const onDown = (e) => {
    if (!e.isPrimary) return;
    const target = e.target?.closest?.(selector);
    if (!target || !container.contains(target)) return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      if (opts.preventDefaultMouse !== false) e.preventDefault();
      handler(e, target);
      return;
    }
    const sp = _getScrollPos();
    state = {
      id: e.pointerId,
      target,
      x: e.clientX,
      y: e.clientY,
      sx: sp.x,
      sy: sp.y,
      t: performance.now(),
    };
  };

  const onMove = (e) => {
    if (!state || e.pointerId !== state.id) return;
    if (Math.hypot(e.clientX - state.x, e.clientY - state.y) > slop) {
      state = null;
    }
  };

  const onUp = (e) => {
    if (!state || e.pointerId !== state.id) return;
    const s = state;
    state = null;
    const now = performance.now();
    const sp = _getScrollPos();
    const moved = Math.hypot(e.clientX - s.x, e.clientY - s.y);
    const scrolled = Math.abs(sp.y - s.sy) > 3 || Math.abs(sp.x - s.sx) > 3;
    const recentlyScrolled = now - _lastScrollAt < cooldown;
    const endTarget = e.target?.closest?.(selector);
    if (
      moved <= slop &&
      !scrolled &&
      !recentlyScrolled &&
      now - s.t <= maxMs &&
      s.target.isConnected &&
      (!endTarget || endTarget === s.target)
    ) {
      lastTouchFireAt = now;
      handler(e, s.target);
    }
  };

  const onCancel = () => {
    state = null;
  };

  const onClick = (e) => {
    if (!keyboard) return;
    if (e.detail === 0 && performance.now() - lastTouchFireAt > 400) {
      const target = e.target?.closest?.(selector);
      if (target && container.contains(target)) handler(e, target);
    }
  };

  container.addEventListener('pointerdown', onDown);
  container.addEventListener('pointermove', onMove, { passive: true });
  container.addEventListener('pointerup', onUp);
  container.addEventListener('pointercancel', onCancel);
  if (keyboard) container.addEventListener('click', onClick);

  return () => {
    state = null;
    container.removeEventListener('pointerdown', onDown);
    container.removeEventListener('pointermove', onMove, { passive: true });
    container.removeEventListener('pointerup', onUp);
    container.removeEventListener('pointercancel', onCancel);
    if (keyboard) container.removeEventListener('click', onClick);
  };
}
