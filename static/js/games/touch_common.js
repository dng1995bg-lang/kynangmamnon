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
let _lastWindowScrollAt = -Infinity;
const _scrollTimeByTarget = typeof WeakMap === 'function' ? new WeakMap() : null;

function _ensureScrollTracker() {
  if (_scrollTrackerInstalled || typeof window === 'undefined') return;
  _scrollTrackerInstalled = true;
  const markScroll = (ev) => {
    const now = performance.now();
    const t = ev?.target;
    if (!t || t === window || t === document || t === document.documentElement || t === document.body) {
      _lastWindowScrollAt = now;
    } else if (_scrollTimeByTarget) {
      _scrollTimeByTarget.set(t, now);
    }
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

function _captureScrollAncestors(el) {
  const list = [];
  let cur = el ? el.parentElement : null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (cur.scrollHeight > cur.clientHeight + 2 || cur.scrollWidth > cur.clientWidth + 2) {
      list.push({ el: cur, top: cur.scrollTop, left: cur.scrollLeft });
    }
    cur = cur.parentElement;
  }
  return list;
}

function _didAncestorsScroll(ancestors, now, cooldown) {
  if (now - _lastWindowScrollAt < cooldown) return true;
  for (const a of ancestors) {
    if (!a.el || !a.el.isConnected) continue;
    if (Math.abs(a.el.scrollTop - a.top) > 3 || Math.abs(a.el.scrollLeft - a.left) > 3) return true;
    const t = _scrollTimeByTarget ? _scrollTimeByTarget.get(a.el) : undefined;
    if (typeof t === 'number' && now - t < cooldown) return true;
  }
  return false;
}

function _hitPointEl(e) {
  if (typeof document !== 'undefined' && typeof document.elementFromPoint === 'function') {
    return document.elementFromPoint(e.clientX, e.clientY);
  }
  return e.target || null;
}

/**
 * Bind a tap handler that:
 * - Fires instantaneously (0ms) on desktop mouse left-button down (unchanged fast feel).
 * - On touch / pen (iPhone, iPad, Android): NEVER fires on pointerdown! Instead waits for
 *   pointerup and verifies finger moved <= slop (10px), neither viewport nor scrollable ancestors
 *   moved, release point is still over `el`, no pointercancel fired, and cooldown elapsed.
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
  let lastTouchFireAt = -Infinity;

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
      ancestors: _captureScrollAncestors(el),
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
    const scrolled =
      Math.abs(sp.y - s.sy) > 3 ||
      Math.abs(sp.x - s.sx) > 3 ||
      _didAncestorsScroll(s.ancestors, now, cooldown);
    const hit = _hitPointEl(e);
    const stillInside = Boolean(hit && (hit === el || el.contains(hit)));
    if (moved <= slop && !scrolled && stillInside && now - s.t <= maxMs) {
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
 * Ensures the exact element matched by `selector` is identical on pointerdown and pointerup
 * via elementFromPoint hit-testing.
 */
export function bindSafeTapDelegated(container, selector, handler, opts = {}) {
  if (!container || !selector || typeof handler !== 'function') return () => {};
  _ensureScrollTracker();
  const slop = opts.slop ?? 10;
  const cooldown = opts.cooldown ?? 280;
  const maxMs = opts.maxMs ?? 750;
  const keyboard = opts.keyboard !== false;
  let state = null;
  let lastTouchFireAt = -Infinity;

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
      ancestors: _captureScrollAncestors(target),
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
    const scrolled =
      Math.abs(sp.y - s.sy) > 3 ||
      Math.abs(sp.x - s.sx) > 3 ||
      _didAncestorsScroll(s.ancestors, now, cooldown);
    const hit = _hitPointEl(e);
    const endTarget = hit?.closest?.(selector) || null;
    if (
      moved <= slop &&
      !scrolled &&
      now - s.t <= maxMs &&
      s.target.isConnected &&
      endTarget === s.target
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
