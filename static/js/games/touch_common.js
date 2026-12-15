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
