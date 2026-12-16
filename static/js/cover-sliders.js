/**
 * Vuihoccungcon v12.0 — Accessible, Leak-Free Cover Carousel Engine.
 *
 * Powers both the Top Promo Sliding Banner and the Main Editorial Hero Slider:
 * - Auto-slides smoothly with hover, focus, hidden-tab, open-modal, and offscreen pause.
 * - Supports pointer/touch horizontal swipe (with `touch-action: pan-y` so vertical scroll never jams).
 * - Respects `prefers-reduced-motion: reduce` (disables autoplay, keeps arrows & dots clickable).
 * - Cleans up all timers, AbortController listeners & IntersectionObservers on re-render or navigation.
 */

const _activeDestructors = new Set();

export function destroyAllSliders() {
  _activeDestructors.forEach((fn) => {
    try { fn(); } catch {}
  });
  _activeDestructors.clear();
}

export function mountSlider(root, { interval = 4500 } = {}) {
  if (!root) return () => {};
  const track = root.querySelector('.sl-track');
  if (!track) return () => {};
  const slides = Array.from(track.children);
  const count = slides.length;
  if (count === 0) return () => {};

  const reduceMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const ac = new AbortController();
  const { signal } = ac;
  let index = 0;
  let timer = 0;
  let paused = false;
  let inView = true;
  let destroyed = false;

  const dots = Array.from(root.querySelectorAll('[data-sl-dot]'));

  const go = (nextIdx) => {
    index = ((nextIdx % count) + count) % count;
    track.style.transform = `translate3d(${-100 * index}%, 0, 0)`;
    slides.forEach((sl, j) => {
      sl.setAttribute('aria-hidden', String(j !== index));
    });
    dots.forEach((dot, j) => {
      dot.classList.toggle('is-active', j === index);
      dot.setAttribute('aria-current', j === index ? 'true' : 'false');
    });
  };

  const hasBlockingDialog = () =>
    Boolean(document.querySelector('.modal-backdrop, #vhcc-intro-splash'));

  const arm = () => {
    clearTimeout(timer);
    if (destroyed || reduceMotion || count < 2) return;
    timer = setTimeout(() => {
      if (destroyed || !root.isConnected) {
        destroy();
        return;
      }
      if (!paused && inView && !document.hidden && !hasBlockingDialog()) {
        go(index + 1);
      }
      arm();
    }, interval);
  };

  root.querySelector('[data-sl-prev]')?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      go(index - 1);
      arm();
    },
    { signal }
  );

  root.querySelector('[data-sl-next]')?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      go(index + 1);
      arm();
    },
    { signal }
  );

  dots.forEach((dot) => {
    dot.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        const target = Number(dot.dataset.slDot);
        if (Number.isFinite(target)) {
          go(target);
          arm();
        }
      },
      { signal }
    );
  });

  // Pointer/Touch horizontal swipe (ignores vertical scroll & small jitter)
  let ptrStartX = 0;
  let ptrStartY = 0;
  let ptrActive = false;

  root.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button && e.button !== 0) return;
      ptrStartX = e.clientX;
      ptrStartY = e.clientY;
      ptrActive = true;
    },
    { signal }
  );
  root.addEventListener(
    'pointerup',
    (e) => {
      if (!ptrActive) return;
      ptrActive = false;
      const dx = e.clientX - ptrStartX;
      const dy = e.clientY - ptrStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        go(dx < 0 ? index + 1 : index - 1);
        arm();
      }
    },
    { signal }
  );
  root.addEventListener('pointercancel', () => { ptrActive = false; }, { signal });

  root.addEventListener('mouseenter', () => { paused = true; }, { signal });
  root.addEventListener('mouseleave', () => { paused = false; }, { signal });
  root.addEventListener('focusin', () => { paused = true; }, { signal });
  root.addEventListener('focusout', () => { paused = false; }, { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!document.hidden) arm();
    },
    { signal }
  );

  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting !== false;
      },
      { threshold: 0.1 }
    );
    io.observe(root);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(timer);
    ac.abort();
    if (io) io.disconnect();
    _activeDestructors.delete(destroy);
  }

  _activeDestructors.add(destroy);
  go(0);
  arm();
  return destroy;
}
