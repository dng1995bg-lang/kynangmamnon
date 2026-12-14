/**
 * Lightweight Canvas Confetti Celebration Engine.
 */

const COLORS = ['#FF6B6B', '#FFB800', '#25C27A', '#2E9BFF', '#FF5DA2', '#8B68F6', '#FF8A3D'];

class ConfettiEngine {
  constructor() {
    this.particles = [];
    this.rafId = null;
    this.canvas = null;
    this.ctx = null;
  }

  _bind() {
    if (!this.canvas) {
      this.canvas = document.getElementById('confetti-canvas');
      if (this.canvas) this.ctx = this.canvas.getContext('2d');
    }
    if (!this.canvas || !this.ctx) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return true;
  }

  burst(count = 75) {
    if (!this._bind()) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      this.particles.push({
        x: fromLeft ? w * 0.25 + Math.random() * 80 : w * 0.75 - Math.random() * 80,
        y: h * 0.36 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 13,
        vy: -5 - Math.random() * 10,
        size: 7 + Math.random() * 7,
        color: COLORS[i % COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        shape: i % 3 === 0 ? 'circle' : 'rect',
        life: 1,
      });
    }
    if (!this.rafId) this._loop();
  }

  burstAt(x, y, count = 26) {
    if (!this._bind()) return;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 4 + Math.random() * 8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 3.5,
        size: 6 + Math.random() * 7,
        color: COLORS[i % COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        shape: i % 3 === 0 ? 'circle' : 'rect',
        life: 1,
      });
    }
    if (!this.rafId) this._loop();
  }

  sparkle() {
    this.burst(28);
  }

  _loop() {
    if (!this.ctx || !this.canvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.ctx.clearRect(0, 0, w, h);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.99;
      p.rot += p.vrot;
      p.life -= 0.011;

      if (p.life <= 0 || p.y > h + 30) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, p.life);
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rot);
      this.ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        this.ctx.beginPath();
        this.ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        this.ctx.fill();
      } else {
        this.ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
      }
      this.ctx.restore();
    }

    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame(() => this._loop());
    } else {
      this.ctx.clearRect(0, 0, w, h);
      this.rafId = null;
    }
  }
}

export const confetti = new ConfettiEngine();

/**
 * Hiệu ứng ĐÚNG / SAI tức thì (0ms) ngay tại thẻ bé vừa chạm!
 * - Đúng: pháo hoa bung từ điểm chạm + nhãn nổi ✅ Đúng rồi! ⭐ + ánh sáng xanh
 * - Sai : rung lắc nhẹ + viền cam đỏ + nhãn nổi ❌ Chưa đúng!
 */
export function showAnswerFx(targetEl, isCorrect, label = '') {
  if (typeof document === 'undefined') return;
  try {
    let cx = window.innerWidth * 0.5;
    let cy = window.innerHeight * 0.42;
    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const r = targetEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cx = r.left + r.width * 0.5;
        cy = r.top + Math.min(r.height * 0.38, 60);
      }
      const cls = isCorrect ? 'fx-correct-pop' : 'fx-wrong-shake';
      targetEl.classList.remove('fx-correct-pop', 'fx-wrong-shake');
      void targetEl.offsetWidth;
      targetEl.classList.add(cls);
      setTimeout(() => targetEl.classList.remove(cls), 750);
    }

    if (isCorrect) {
      confetti.burstAt(cx, cy, 26);
    }

    const badge = document.createElement('div');
    badge.className = `fx-pop-badge ${isCorrect ? 'is-ok' : 'is-no'}`;
    badge.textContent = label || (isCorrect ? '✅ Đúng rồi! ⭐' : '❌ Chưa đúng, thử lại nhé!');
    badge.style.left = `${Math.max(80, Math.min(window.innerWidth - 80, cx))}px`;
    badge.style.top = `${Math.max(64, Math.min(window.innerHeight - 64, cy))}px`;
    document.body.appendChild(badge);
    setTimeout(() => badge.remove(), 950);
  } catch {}
}
