/**
 * Cô Trang Kids — 10-Template Preschool Game Pack (82 New Games for Ages 2–5).
 * Every single round follows the strict hands-free 2-choice contract:
 * { prompt, speakPrompt, hint, correctExplain, questionHtml | renderQuestion, leftChoice, rightChoice, correctSide }
 */

import { sound } from '../audio.js';
import { enSay, numberToWordVN } from '../coach-lines.js';
import {
  renderAnalogClock,
  renderHandFingersSvg,
  renderIconSvg,
  renderShapeSvg,
  renderSizedProp,
  SHAPE_COLORS,
} from '../svg-art.js';
import { buildTwoChoice, pickRandom, randomInt, shuffle, pickDistinctNumbers, pickDistinctItems } from './engine.js';

/* ---- Đáp án phụ cho chế độ 4 đáp án (bé 4–5 tuổi) ---- */
const EXTRA_BADGE_STYLES = [
  ['#0EA5E9', '#F0F9FF', '#7DD3FC'],
  ['#16A34A', '#F0FDF4', '#86EFAC'],
  ['#9333EA', '#FAF5FF', '#D8B4FE'],
  ['#EA580C', '#FFF7ED', '#FDBA74'],
];
function extraBadge(text, i, size = '3.6rem') {
  const [c, bg, b] = EXTRA_BADGE_STYLES[i % EXTRA_BADGE_STYLES.length];
  return bigBadge(String(text), c, bg, b, size);
}
function extraNumbers(exclude, lo, hi, near, mk) {
  return pickDistinctNumbers(exclude, 2, lo, hi, near).map((n, i) => mk(n, i));
}
const EMOTION_LABELS = { happy: 'Vui vẻ', sad: 'Buồn bã', surprised: 'Ngạc nhiên', angry: 'Tức giận' };

const ITEM_NAMES = {
  capybara: 'bạn Capybara Cam',
  'cloud-bunny': 'bạn Thỏ Mây Bông',
  'astro-cat': 'bạn Mèo Vũ Trụ',
  'hero-flash': 'Siêu Nhân Tia Chớp',
  'hero-ice': 'Siêu Nhân Băng Giá',
  'hero-astro': 'Siêu Nhân Vũ Trụ',
  'hero-eco': 'Siêu Nhân Rừng Xanh',
  dino: 'bạn Khủng Long',
  unicorn: 'bạn Kỳ Lân',
  robot: 'bạn Robot',
  duck: 'chú Vịt Vàng',
  apple: 'quả Táo Đỏ',
  star: 'Ngôi Sao Vàng',
  star_gold: 'Ngôi Sao Vàng',
  orange: 'quả Cam',
  shield: 'Chiếc Khiên Siêu Nhân',
  rocket: 'Tên Lửa',
  bear: 'bạn Gấu Nâu',
  bunny: 'bạn Thỏ Ngọc',
  cat: 'bạn Mèo Cam',
  bee: 'chú Ong Vàng',
  fish: 'chú Cá Vàng',
};

function bigBadge(text, color = '#1D4ED8', bg = '#EFF6FF', border = '#93C5FD', size = '3.6rem') {
  return `<div style="min-width:96px;min-height:96px;padding:10px 18px;border-radius:24px;background:${bg};border:3px solid ${border};display:inline-flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:${size};font-weight:800;color:${color};line-height:1.05;box-shadow:0 5px 0 rgba(15,23,42,0.06);">${text}</div>`;
}

function emojiBadge(emoji, bg = '#FFF7ED', border = '#FDBA74') {
  return `<div style="width:94px;height:94px;border-radius:26px;background:${bg};border:3px solid ${border};display:inline-grid;place-items:center;font-size:3.1rem;line-height:1;">${emoji}</div>`;
}

function colorSwatch(hex, strokeHex = '#334155', size = 86) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 88 88" aria-hidden="true">
    <circle cx="44" cy="44" r="36" fill="${hex}" stroke="${strokeHex}" stroke-width="4.5"/>
    <circle cx="31" cy="30" r="8" fill="#FFF" opacity="0.45"/>
  </svg>`;
}

function renderVisualToken(v, size = 78) {
  if (!v) return renderIconSvg('star_gold', size);
  if (typeof v === 'string') return renderIconSvg(v, size);
  if (v.icon) return renderIconSvg(v.icon, v.size || size);
  if (v.shape) return renderShapeSvg(v.shape, v.color || 'blue', v.size || size, { cute: v.cute !== false });
  if (v.swatch) return colorSwatch(v.swatch, v.stroke || '#334155', v.size || size);
  if (v.emoji) return emojiBadge(v.emoji, v.bg || '#FFF7ED', v.border || '#FED7AA');
  if (v.text) return bigBadge(v.text, v.color || '#1D4ED8', v.bg || '#EFF6FF', v.border || '#93C5FD', v.fontSize || '2.8rem');
  if (v.clock !== undefined) return renderAnalogClock(v.clock, v.size || 110);
  if (v.html) return v.html;
  return renderIconSvg('star_gold', size);
}

function renderCluster(iconKey, count, iconSize = 48) {
  return `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:340px;">
    ${Array.from({ length: count }).map(() => renderIconSvg(iconKey, iconSize)).join('')}
  </div>`;
}

function pickWrongNumber(target, min, max) {
  const near = [];
  for (let d = -2; d <= 2; d++) {
    const n = target + d;
    if (d !== 0 && n >= min && n <= max) near.push(n);
  }
  if (near.length) return pickRandom(near);
  return target === min ? max : min;
}

function numberDots(n, color = '#2E9BFF') {
  const dots = Array.from({ length: Math.min(n, 10) })
    .map(() => `<span style="width:10px;height:10px;border-radius:50%;background:${color};display:inline-block;"></span>`)
    .join('');
  return `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px;max-width:90px;margin-top:6px;">${dots}</div>`;
}

function renderTwoHands(count) {
  if (count <= 5) {
    return `<div style="display:flex;gap:10px;align-items:center;justify-content:center;">${renderHandFingersSvg(count, 96)}</div>`;
  }
  return `<div style="display:flex;gap:12px;align-items:center;justify-content:center;">
    ${renderHandFingersSvg(5, 88)}
    <span style="font-size:2rem;font-weight:900;color:#FF9F1C;">+</span>
    ${renderHandFingersSvg(count - 5, 88)}
  </div>`;
}

/* =========================================================================
   1. TEMPLATE: hero_count (5 games)
   ========================================================================= */
function buildHeroCount(game) {
  const p = game.params || {};
  const min = p.min || 1;
  const max = p.max || 5;
  const pool = p.pool || ['capybara', 'cloud-bunny', 'hero-flash', 'star', 'apple'];
  const allTargets = [];
  for (let i = min; i <= max; i++) allTargets.push(i);
  const picked = [];
  while (picked.length < 5) {
    picked.push(...shuffle(allTargets));
  }
  const targets = picked.slice(0, 5);

  return targets.map((target, idx) => {
    const icon = pool[idx % pool.length];
    const itemName = ITEM_NAMES[icon] || 'bạn nhỏ';
    const wrong = pickWrongNumber(target, min, max);
    const pair = buildTwoChoice(
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="font-family:var(--font-display);font-size:4.1rem;font-weight:800;color:#0284C7;line-height:1;">${target}</div>
          ${max <= 5 ? numberDots(target, '#0284C7') : ''}
        </div>`,
        label: `Số ${target} (${numberToWordVN(target)})`,
        speak: `số ${numberToWordVN(target)}`,
      },
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="font-family:var(--font-display);font-size:4.1rem;font-weight:800;color:#DB2777;line-height:1;">${wrong}</div>
          ${max <= 5 ? numberDots(wrong, '#DB2777') : ''}
        </div>`,
        label: `Số ${wrong} (${numberToWordVN(wrong)})`,
        speak: `số ${numberToWordVN(wrong)}`,
      },
      extraNumbers([target, wrong], 1, Math.max(max, 5), target, (n, i) => ({
        visual: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="font-family:var(--font-display);font-size:4.1rem;font-weight:800;color:${EXTRA_BADGE_STYLES[i + 1][0]};line-height:1;">${n}</div>
          ${max <= 5 ? numberDots(n, EXTRA_BADGE_STYLES[i + 1][0]) : ''}
        </div>`,
        label: `Số ${n} (${numberToWordVN(n)})`,
        speak: `số ${numberToWordVN(n)}`,
      }))
    );

    if (p.useFingers) {
      return {
        prompt: `Bé đếm xem bàn tay đang giơ lên mấy ngón tay nhé?`,
        speakPrompt: `Bé đếm thật chậm xem có mấy ngón tay đang giơ lên nào!`,
        hint: `Bé xòe ngón tay đếm từ một đến ${numberToWordVN(target)} cùng cô Trang nhé!`,
        correctExplain: `Tuyệt vời! Có đúng ${numberToWordVN(target)} ngón tay đó con!`,
        questionHtml: `<div class="garden-arena" style="width:100%;min-height:108px;padding:12px;">${renderTwoHands(target)}</div>`,
        ...pair,
      };
    }

    return {
      prompt: `Bé đếm cùng Cô Trang xem có mấy ${itemName} nhé?`,
      speakPrompt: `Bé yêu nhìn lên màn hình và đếm thật kỹ xem có mấy ${itemName} nhé!`,
      hint: `Mình đếm từ từ từng bạn một, tất cả có ${numberToWordVN(target)} đó con!`,
      correctExplain: `Hoan hô! Có đúng ${numberToWordVN(target)} ${itemName}! Bé giỏi quá!`,
      questionHtml: `<div class="garden-arena" style="width:100%;min-height:108px;padding:12px;">${renderCluster(icon, target, target <= 3 ? 64 : 48)}</div>`,
      ...pair,
    };
  });
}

/* =========================================================================
   2. TEMPLATE: number_seq (3 games)
   ========================================================================= */
function buildNumberSeq(game) {
  const p = game.params || {};
  const mode = p.mode || 'recognize';
  const min = p.min || 1;
  const max = p.max || 5;
  const nums = [];
  for (let i = min; i <= max; i++) nums.push(i);
  const picks = shuffle(nums).slice(0, 5);

  return picks.map((n) => {
    if (mode === 'recognize') {
      const wrong = pickWrongNumber(n, min, max);
      const pair = buildTwoChoice(
        {
          visual: `<div style="display:flex;flex-direction:column;align-items:center;">${bigBadge(String(n), '#0284C7', '#E0F2FE', '#7DD3FC', '3.9rem')}${numberDots(n, '#0284C7')}</div>`,
          label: `Số ${n}`,
          speak: `số ${numberToWordVN(n)}`,
        },
        {
          visual: `<div style="display:flex;flex-direction:column;align-items:center;">${bigBadge(String(wrong), '#E11D48', '#FFE4E6', '#FDA4AF', '3.9rem')}${numberDots(wrong, '#E11D48')}</div>`,
          label: `Số ${wrong}`,
          speak: `số ${numberToWordVN(wrong)}`,
        },
        extraNumbers([n, wrong], min, Math.max(max, min + 4), n, (v, i) => ({
          visual: `<div style="display:flex;flex-direction:column;align-items:center;">${extraBadge(v, i, '3.9rem')}${numberDots(v, EXTRA_BADGE_STYLES[i][0])}</div>`,
          label: `Số ${v}`,
          speak: `số ${numberToWordVN(v)}`,
        }))
      );
      return {
        prompt: `Bé nghiêng đầu chọn đúng Số ${n} (${numberToWordVN(n)}) giúp Capybara nhé!`,
        speakPrompt: `Capybara Cam đang tìm số ${numberToWordVN(n)}! Bé nghiêng đầu chọn thẻ số ${numberToWordVN(n)} nhé!`,
        hint: `Bé đếm chấm tròn bên dưới thẻ số để tìm đúng số ${numberToWordVN(n)} nha!`,
        correctExplain: `Chính xác! Đây là số ${numberToWordVN(n)} đó bé yêu!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;">${renderIconSvg('capybara', 68)}<div style="font-family:var(--font-display);font-size:1.55rem;font-weight:800;color:#7C2D12;">Tìm giúp tớ số <span style="color:#E11D48;font-size:2rem;">${numberToWordVN(n).toUpperCase()}</span>!</div></div>`,
        ...pair,
      };
    }

    if (mode === 'neighbor') {
      const askAfter = Math.random() < 0.5;
      const ans = askAfter ? n + 1 : n - 1;
      const wrong = askAfter ? n - 1 : n + 1;
      const boxes = askAfter
        ? `${bigBadge(String(n), '#1E293B', '#FFF', '#CBD5E1', '2.8rem')}<span style="font-size:1.8rem;font-weight:900;color:#64748B;">➔</span>${bigBadge('?', '#E11D48', '#FFF1F2', '#FDA4AF', '2.8rem')}`
        : `${bigBadge('?', '#E11D48', '#FFF1F2', '#FDA4AF', '2.8rem')}<span style="font-size:1.8rem;font-weight:900;color:#64748B;">➔</span>${bigBadge(String(n), '#1E293B', '#FFF', '#CBD5E1', '2.8rem')}`;
      const pair = buildTwoChoice(
        { visual: bigBadge(String(ans), '#059669', '#ECFDF5', '#6EE7B7', '3.6rem'), label: `Số ${ans}`, speak: `số ${numberToWordVN(ans)}` },
        { visual: bigBadge(String(wrong), '#7C3AED', '#F5F3FF', '#C4B5FD', '3.6rem'), label: `Số ${wrong}`, speak: `số ${numberToWordVN(wrong)}` },
        extraNumbers([ans, wrong], Math.max(0, n - 3), n + 3, ans, (v, i) => ({ visual: extraBadge(v, i), label: `Số ${v}`, speak: `số ${numberToWordVN(v)}` }))
      );
      return {
        prompt: askAfter ? `Số nào đứng LIỀN SAU số ${n}?` : `Số nào đứng LIỀN TRƯỚC số ${n}?`,
        speakPrompt: askAfter
          ? `Siêu Nhân Tia Chớp đố bé: số nào đứng ngay liền sau số ${numberToWordVN(n)} nhỉ?`
          : `Siêu Nhân Tia Chớp đố bé: số nào đứng ngay liền trước số ${numberToWordVN(n)} nhỉ?`,
        hint: askAfter ? `Đếm xuôi: ${numberToWordVN(n)} rồi đến ${numberToWordVN(ans)} đó con!` : `Số đứng trước số ${numberToWordVN(n)} là số ${numberToWordVN(ans)} nha!`,
        correctExplain: `Đúng rồi! Số liền ${askAfter ? 'sau' : 'trước'} số ${numberToWordVN(n)} là số ${numberToWordVN(ans)}!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;">${renderIconSvg('hero-flash', 62)}${boxes}</div>`,
        ...pair,
      };
    }

    // missing train car: a -> ? -> c
    const mid = Math.max(2, Math.min(9, n));
    const wrong = pickWrongNumber(mid, 1, 10);
    const pair = buildTwoChoice(
      { visual: bigBadge(String(mid), '#2563EB', '#EFF6FF', '#93C5FD', '3.6rem'), label: `Toa số ${mid}`, speak: `toa số ${numberToWordVN(mid)}` },
      { visual: bigBadge(String(wrong), '#DB2777', '#FDF2F8', '#F9A8D4', '3.6rem'), label: `Toa số ${wrong}`, speak: `toa số ${numberToWordVN(wrong)}` },
      extraNumbers([mid, wrong], 1, 10, mid, (v, i) => ({ visual: extraBadge(v, i), label: `Toa số ${v}`, speak: `toa số ${numberToWordVN(v)}` }))
    );
    return {
      prompt: `Toa tàu bị thiếu số nào giữa ${mid - 1} và ${mid + 1}?`,
      speakPrompt: `Đoàn tàu Siêu Nhân có toa số ${numberToWordVN(mid - 1)}, rồi đến dấu hỏi, rồi đến số ${numberToWordVN(mid + 1)}. Toa ở giữa là số mấy nhỉ?`,
      hint: `Bé đếm tiếp theo nhé: ${numberToWordVN(mid - 1)}... rồi đến ${numberToWordVN(mid)}... rồi ${numberToWordVN(mid + 1)}!`,
      correctExplain: `Chuẩn luôn! Đoàn tàu đủ số ${mid - 1}, ${mid}, ${mid + 1} rồi!`,
      questionHtml: `<div class="garden-arena" style="gap:10px;flex-wrap:wrap;">
        ${renderIconSvg('hero-astro', 56)}
        ${bigBadge(String(mid - 1), '#0F172A', '#E0F2FE', '#38BDF8', '2.5rem')}
        <span style="font-size:1.5rem;">➖</span>
        ${bigBadge('?', '#E11D48', '#FFE4E6', '#FB7185', '2.5rem')}
        <span style="font-size:1.5rem;">➖</span>
        ${bigBadge(String(mid + 1), '#0F172A', '#E0F2FE', '#38BDF8', '2.5rem')}
      </div>`,
      ...pair,
    };
  });
}

/* =========================================================================
   3. TEMPLATE: math_op (5 games)
   ========================================================================= */
function buildMathOp(game) {
  const p = game.params || {};
  const op = p.op || 'add_small';
  const rounds = [];

  for (let i = 0; i < 5; i++) {
    if (op === 'make_ten') {
      const have = [5, 6, 7, 8, 9][i];
      const need = 10 - have;
      const wrong = pickWrongNumber(need, 1, 6);
      const slots = Array.from({ length: 10 })
        .map((_, idx) =>
          idx < have
            ? `<div style="width:36px;height:36px;border-radius:10px;background:#FEF08A;border:2px solid #EAB308;display:grid;place-items:center;">${renderIconSvg('lightning', 26)}</div>`
            : `<div style="width:36px;height:36px;border-radius:10px;background:#F1F5F9;border:2px dashed #94A3B8;display:grid;place-items:center;font-weight:900;color:#94A3B8;">?</div>`
        )
        .join('');
      const pair = buildTwoChoice(
        { visual: bigBadge(`+${need}`, '#059669', '#ECFDF5', '#6EE7B7', '3.5rem'), label: `Thêm ${need} năng lượng`, speak: `thêm ${numberToWordVN(need)}` },
        { visual: bigBadge(`+${wrong}`, '#E11D48', '#FFF1F2', '#FDA4AF', '3.5rem'), label: `Thêm ${wrong} năng lượng`, speak: `thêm ${numberToWordVN(wrong)}` },
        extraNumbers([need, wrong], 1, 6, need, (v, i) => ({ visual: extraBadge(`+${v}`, i, '3.5rem'), label: `Thêm ${v} năng lượng`, speak: `thêm ${numberToWordVN(v)}` }))
      );
      rounds.push({
        prompt: `Pin Siêu Nhân có ${have} tia sét. Cần nạp thêm mấy tia để đủ 10?`,
        speakPrompt: `Pin Siêu Nhân Vũ Trụ đang có ${numberToWordVN(have)} tia sét. Cần thêm mấy tia nữa để đầy mười ô nhỉ?`,
        hint: `Bé đếm số ô dấu hỏi còn trống trên bảng nhé, có ${numberToWordVN(need)} ô đó!`,
        correctExplain: `Tuyệt đỉnh! ${numberToWordVN(have)} cộng ${numberToWordVN(need)} bằng mười! Pin Siêu Nhân đầy rồi!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;flex-wrap:wrap;">${renderIconSvg('hero-astro', 60)}<div style="display:grid;grid-template-columns:repeat(5,36px);gap:6px;">${slots}</div></div>`,
        ...pair,
      });
    } else if (op === 'sub_small') {
      const start = randomInt(4, p.maxStart || 8);
      const eat = randomInt(1, Math.min(3, start - 1));
      const left = start - eat;
      const wrong = pickWrongNumber(left, 1, 8);
      const oranges = Array.from({ length: start })
        .map((_, idx) =>
          idx < left
            ? renderIconSvg('orange', 44)
            : `<span style="opacity:0.28;position:relative;display:inline-flex;">${renderIconSvg('orange', 44)}<span style="position:absolute;inset:0;display:grid;place-items:center;font-size:1.8rem;font-weight:900;color:#DC2626;">✕</span></span>`
        )
        .join('');
      const pair = buildTwoChoice(
        { visual: bigBadge(String(left), '#EA580C', '#FFF7ED', '#FDBA74', '3.6rem'), label: `Còn ${left} quả cam`, speak: `còn ${numberToWordVN(left)} quả` },
        { visual: bigBadge(String(wrong), '#6366F1', '#EEF2FF', '#A5B4FC', '3.6rem'), label: `Còn ${wrong} quả cam`, speak: `còn ${numberToWordVN(wrong)} quả` },
        extraNumbers([left, wrong], 1, 9, left, (v, i) => ({ visual: extraBadge(v, i), label: `Còn ${v} quả cam`, speak: `còn ${numberToWordVN(v)} quả` }))
      );
      rounds.push({
        prompt: `Capybara có ${start} quả cam, ăn mất ${eat} quả. Còn lại mấy quả?`,
        speakPrompt: `Bạn Capybara có ${numberToWordVN(start)} quả cam, bạn ăn mất ${numberToWordVN(eat)} quả rồi. Đếm xem còn lại mấy quả cam tươi nhé!`,
        hint: `Bé đếm những quả cam không bị gạch chéo nha, còn ${numberToWordVN(left)} quả đó!`,
        correctExplain: `Chính xác! ${numberToWordVN(start)} bớt ${numberToWordVN(eat)} còn ${numberToWordVN(left)} quả cam!`,
        questionHtml: `<div class="garden-arena" style="gap:10px;flex-wrap:wrap;">${renderIconSvg('capybara', 58)}<div style="display:flex;flex-wrap:wrap;gap:6px;max-width:260px;justify-content:center;">${oranges}</div></div>`,
        ...pair,
      });
    } else if (op === 'balance') {
      const target = randomInt(4, p.maxVal || 8);
      const less = randomInt(Math.max(1, target - 3), target - 1);
      const diff = target - less;
      const wrong = pickWrongNumber(diff, 1, 5);
      const pair = buildTwoChoice(
        { visual: bigBadge(`+${diff}`, '#7C3AED', '#F5F3FF', '#C4B5FD', '3.5rem'), label: `Thêm ${diff} ngôi sao`, speak: `thêm ${numberToWordVN(diff)}` },
        { visual: bigBadge(`+${wrong}`, '#0284C7', '#E0F2FE', '#7DD3FC', '3.5rem'), label: `Thêm ${wrong} ngôi sao`, speak: `thêm ${numberToWordVN(wrong)}` },
        extraNumbers([diff, wrong], 1, 6, diff, (v, i) => ({ visual: extraBadge(`+${v}`, i + 1, '3.5rem'), label: `Thêm ${v} ngôi sao`, speak: `thêm ${numberToWordVN(v)}` }))
      );
      rounds.push({
        prompt: `Giỏ Trái có ${target} sao, Giỏ Phải có ${less} sao. Thêm mấy sao để 2 giỏ bằng nhau?`,
        speakPrompt: `Giỏ bên trái có ${numberToWordVN(target)} ngôi sao, giỏ bên phải mới có ${numberToWordVN(less)} ngôi sao. Cần thêm mấy ngôi sao vào giỏ phải để hai giỏ bằng nhau nhỉ?`,
        hint: `Từ ${numberToWordVN(less)} đếm thêm lên ${numberToWordVN(target)} là thêm ${numberToWordVN(diff)} ngôi sao đó con!`,
        correctExplain: `Giỏi quá! ${numberToWordVN(less)} thêm ${numberToWordVN(diff)} bằng ${numberToWordVN(target)}, hai giỏ bằng nhau rồi!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;flex-wrap:wrap;">
          <div style="background:#FFF;padding:8px 12px;border-radius:16px;border:2px solid #C4B5FD;">${renderCluster('star_gold', target, 32)}<div style="font-weight:900;text-align:center;color:#6D28D9;">${target} sao</div></div>
          <span style="font-size:1.7rem;font-weight:900;color:#FF5DA2;">=</span>
          <div style="background:#FFF;padding:8px 12px;border-radius:16px;border:2px dashed #FB7185;">${renderCluster('star_gold', less, 32)}<div style="font-weight:900;text-align:center;color:#E11D48;">${less} + ?</div></div>
        </div>`,
        ...pair,
      });
    } else {
      // add_small or hero_energy
      const maxSum = p.maxSum || 8;
      const a = randomInt(2, Math.min(5, maxSum - 1));
      const b = op === 'add_small' ? randomInt(1, Math.min(2, maxSum - a)) : randomInt(1, Math.min(4, maxSum - a));
      const sum = a + b;
      const wrong = pickWrongNumber(sum, 2, maxSum + 1);
      const icon = op === 'hero_energy' ? 'diamond' : 'lightning';
      const hero = op === 'hero_energy' ? 'hero-ice' : 'hero-flash';
      const pair = buildTwoChoice(
        { visual: bigBadge(String(sum), '#059669', '#ECFDF5', '#6EE7B7', '3.6rem'), label: `Tất cả ${sum}`, speak: `${numberToWordVN(sum)}` },
        { visual: bigBadge(String(wrong), '#DB2777', '#FDF2F8', '#F9A8D4', '3.6rem'), label: `Tất cả ${wrong}`, speak: `${numberToWordVN(wrong)}` },
        extraNumbers([sum, wrong], 2, maxSum + 2, sum, (v, i) => ({ visual: extraBadge(v, i), label: `Tất cả ${v}`, speak: `${numberToWordVN(v)}` }))
      );
      rounds.push({
        prompt: `${a} cộng thêm ${b} bằng mấy năng lượng Siêu Nhân nhỉ?`,
        speakPrompt: `Siêu Nhân có ${numberToWordVN(a)} viên năng lượng, cộng thêm ${numberToWordVN(b)} viên nữa thì tất cả là mấy viên nhỉ?`,
        hint: `Bé đếm gộp cả hai bên lại nhé: ${numberToWordVN(a)} thêm ${numberToWordVN(b)} là ${numberToWordVN(sum)}!`,
        correctExplain: `Siêu giỏi! ${numberToWordVN(a)} cộng ${numberToWordVN(b)} bằng ${numberToWordVN(sum)}!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;flex-wrap:wrap;">
          ${renderIconSvg(hero, 54)}
          <div style="background:#FFF;padding:8px 10px;border-radius:14px;border:2px solid #93C5FD;">${renderCluster(icon, a, 34)}</div>
          <span style="font-size:2rem;font-weight:900;color:#FF9F1C;">+</span>
          <div style="background:#FFF;padding:8px 10px;border-radius:14px;border:2px solid #F9A8D4;">${renderCluster(icon, b, 34)}</div>
          <span style="font-size:2rem;font-weight:900;color:#2563EB;">= ?</span>
        </div>`,
        ...pair,
      });
    }
  }
  return rounds;
}

/* =========================================================================
   4. TEMPLATE: compare_scale (3 games)
   ========================================================================= */
function buildCompareScale(game) {
  const mode = (game.params || {}).mode || 'hero_height';
  const rounds = [];
  const heroes = [
    { id: 'hero-flash', name: 'Siêu Nhân Tia Chớp' },
    { id: 'hero-ice', name: 'Siêu Nhân Băng Giá' },
    { id: 'hero-astro', name: 'Siêu Nhân Vũ Trụ' },
    { id: 'hero-eco', name: 'Siêu Nhân Rừng Xanh' },
    { id: 'dino', name: 'Khủng Long' },
    { id: 'capybara', name: 'Capybara Cam' },
    { id: 'cloud-bunny', name: 'Thỏ Mây Bông' },
    { id: 'robot', name: 'Robot' },
  ];

  for (let i = 0; i < 5; i++) {
    if (mode === 'block_tower') {
      const a = randomInt(3, 6);
      const b = a >= 5 ? a - 2 : a + 2;
      const askTall = i % 2 === 0;
      const renderTower = (count, color) => {
        const blocks = Array.from({ length: count })
          .map(() => `<div style="width:44px;height:14px;border-radius:5px;background:${color};border:2px solid rgba(15,23,42,0.22);"></div>`)
          .join('');
        return `<div style="display:flex;flex-direction:column;gap:3px;align-items:center;justify-content:flex-end;height:110px;">${blocks}</div>`;
      };
      const tallCount = Math.max(a, b);
      const shortCount = Math.min(a, b);
      const pair = buildTwoChoice(
        {
          visual: renderTower(askTall ? tallCount : shortCount, '#25C27A'),
          label: `Tháp ${askTall ? tallCount : shortCount} khối`,
          speak: `tháp ${numberToWordVN(askTall ? tallCount : shortCount)} khối`,
        },
        {
          visual: renderTower(askTall ? shortCount : tallCount, '#FF9F1C'),
          label: `Tháp ${askTall ? shortCount : tallCount} khối`,
          speak: `tháp ${numberToWordVN(askTall ? shortCount : tallCount)} khối`,
        },
        (askTall
          ? pickDistinctNumbers([tallCount, shortCount], 2, 1, tallCount - 1)
          : pickDistinctNumbers([tallCount, shortCount], 2, shortCount + 1, 8)
        ).map((n, k) => ({ visual: renderTower(n, k ? '#A78BFA' : '#38BDF8'), label: `Tháp ${n} khối`, speak: `tháp ${numberToWordVN(n)} khối` }))
      );
      rounds.push({
        quadPrompt: askTall ? 'Tháp khối nào CAO NHẤT cho Siêu Nhân đứng gác?' : 'Tháp khối nào THẤP NHẤT nhỉ?',
        quadSpeakPrompt: askTall ? 'Bé nhìn các tòa tháp khối và chạm chọn tháp CAO nhất nhé!' : 'Bé nhìn các tòa tháp khối và chạm chọn tháp THẤP nhất nhé!',
        quadSuperlative: true,
        prompt: askTall ? 'Tháp khối nào CAO HƠN cho Siêu Nhân đứng gác?' : 'Tháp khối nào THẤP HƠN nhỉ?',
        speakPrompt: askTall ? 'Bé nhìn hai tòa tháp khối và nghiêng đầu chọn tháp CAO hơn nhé!' : 'Bé nhìn hai tòa tháp khối và nghiêng đầu chọn tháp THẤP hơn nhé!',
        hint: `Bé so chiều cao đỉnh hai tháp là thấy ngay tháp nào ${askTall ? 'cao hơn' : 'thấp hơn'} nha!`,
        correctExplain: `Đúng rồi! Tháp ${askTall ? tallCount : shortCount} khối ${askTall ? 'cao' : 'thấp'} hơn đó con!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;">${renderIconSvg('hero-eco', 64)}<div style="font-family:var(--font-display);font-size:1.35rem;font-weight:800;color:#065F46;">Chọn tháp ${askTall ? 'CAO HƠN ⬆️' : 'THẤP HƠN ⬇️'}</div></div>`,
        ...pair,
      });
    } else if (mode === 'transitive') {
      const trio = shuffle(heroes).slice(0, 3);
      const [tall, mid, small] = trio;
      const askTallest = i % 2 === 0;
      const pair = buildTwoChoice(
        { visual: renderIconSvg(askTallest ? tall.id : small.id, 78), label: askTallest ? tall.name : small.name, speak: askTallest ? tall.name : small.name },
        { visual: renderIconSvg(askTallest ? small.id : tall.id, 78), label: askTallest ? small.name : tall.name, speak: askTallest ? small.name : tall.name },
        [mid, ...pickDistinctItems(heroes, trio.map((h) => h.id), 1, (h) => h.id)].map((h) => ({ visual: renderIconSvg(h.id, 78), label: h.name, speak: h.name }))
      );
      rounds.push({
        prompt: `${tall.name} cao hơn ${mid.name}, ${mid.name} cao hơn ${small.name}. Ai ${askTallest ? 'CAO NHẤT' : 'THẤP NHẤT'}?`,
        speakPrompt: `Câu đố suy luận nè! ${tall.name} cao hơn ${mid.name}. ${mid.name} lại cao hơn ${small.name}. Vậy ai là bạn ${askTallest ? 'cao nhất' : 'thấp nhất'} nhỉ?`,
        hint: `Nhìn bậc thang chiều cao trên màn hình: ${tall.name} cao nhất, còn ${small.name} thấp nhất đó!`,
        correctExplain: `Thông minh quá! ${askTallest ? tall.name : small.name} là bạn ${askTallest ? 'cao nhất' : 'thấp nhất'}!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;align-items:flex-end;min-height:110px;">
          <div style="text-align:center;">${renderIconSvg(tall.id, 76)}<div style="font-size:0.78rem;font-weight:800;">${tall.name}</div></div>
          <span style="font-size:1.4rem;font-weight:900;color:#0284C7;margin-bottom:24px;">&gt;</span>
          <div style="text-align:center;">${renderIconSvg(mid.id, 56)}<div style="font-size:0.78rem;font-weight:800;">${mid.name}</div></div>
          <span style="font-size:1.4rem;font-weight:900;color:#0284C7;margin-bottom:24px;">&gt;</span>
          <div style="text-align:center;">${renderIconSvg(small.id, 40)}<div style="font-size:0.78rem;font-weight:800;">${small.name}</div></div>
        </div>`,
        ...pair,
      });
    } else {
      // hero_height
      const [h1, h2] = shuffle(heroes).slice(0, 2);
      const askTall = i % 2 === 0;
      const pair = buildTwoChoice(
        { visual: `<div style="height:106px;display:flex;align-items:flex-end;justify-content:center;">${renderIconSvg(h1.id, askTall ? 98 : 50)}</div>`, label: h1.name, speak: h1.name },
        { visual: `<div style="height:106px;display:flex;align-items:flex-end;justify-content:center;">${renderIconSvg(h2.id, askTall ? 50 : 98)}</div>`, label: h2.name, speak: h2.name },
        pickDistinctItems(heroes, [h1.id, h2.id], 2, (h) => h.id).map((h, k) => ({
          visual: `<div style="height:106px;display:flex;align-items:flex-end;justify-content:center;">${renderIconSvg(h.id, askTall ? [64, 78][k] : [70, 84][k])}</div>`,
          label: h.name,
          speak: h.name,
        }))
      );
      rounds.push({
        quadPrompt: askTall ? 'Bạn nào đang đứng CAO TO NHẤT nhỉ?' : 'Bạn nào đang NHỎ XINH NHẤT nhỉ?',
        quadSpeakPrompt: askTall ? 'Bé nhìn các bạn bên dưới và chạm chọn bạn CAO TO nhất nhé!' : 'Bé nhìn các bạn bên dưới và chạm chọn bạn NHỎ XINH nhất nhé!',
        quadSuperlative: true,
        prompt: askTall ? 'Bạn nào đang đứng CAO TO HƠN nhỉ?' : 'Bạn nào đang NHỎ XINH HƠN nhỉ?',
        speakPrompt: askTall ? 'Bé nhìn hai bạn bên dưới và nghiêng đầu chọn bạn CAO TO hơn nhé!' : 'Bé nhìn hai bạn bên dưới và nghiêng đầu chọn bạn NHỎ XINH hơn nhé!',
        hint: `Bé nhìn kích thước hai hình, ${h1.name} là bạn ${askTall ? 'to cao hơn' : 'nhỏ hơn'} đó!`,
        correctExplain: `Tuyệt vời! ${h1.name} ${askTall ? 'cao to hơn' : 'nhỏ xinh hơn'} đó bé!`,
        questionHtml: `<div class="garden-arena">${renderSizedProp('tree', 0.45)}<div style="font-family:var(--font-display);font-size:1.4rem;font-weight:800;color:#1E293B;margin-left:10px;">Chọn bạn ${askTall ? 'TO CAO HƠN' : 'NHỎ XINH HƠN'}!</div></div>`,
        ...pair,
      });
    }
  }
  return rounds;
}

/* =========================================================================
   5. TEMPLATE: shape_logic (6 games)
   ========================================================================= */
const SHAPE_DEFS = [
  { key: 'circle', name: 'Hình Tròn' },
  { key: 'square', name: 'Hình Vuông' },
  { key: 'triangle', name: 'Hình Tam Giác' },
  { key: 'star', name: 'Hình Ngôi Sao' },
  { key: 'heart', name: 'Hình Trái Tim' },
  { key: 'diamond', name: 'Hình Thoi' },
];
const COLOR_KEYS = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];

function buildShapeLogic(game) {
  const mode = (game.params || {}).mode || 'identify_shape';
  const shapes = shuffle(SHAPE_DEFS);
  const rounds = [];

  for (let i = 0; i < 5; i++) {
    const target = shapes[i % shapes.length];
    const other = shapes[(i + 1) % shapes.length];
    const colA = COLOR_KEYS[i % COLOR_KEYS.length];
    const colB = COLOR_KEYS[(i + 2) % COLOR_KEYS.length];

    if (mode === 'identify_shape') {
      const pair = buildTwoChoice(
        { visual: renderShapeSvg(target.key, colA, 86, { cute: true }), label: target.name, speak: target.name },
        { visual: renderShapeSvg(other.key, colB, 86, { cute: true }), label: other.name, speak: other.name },
        pickDistinctItems(SHAPE_DEFS, [target.key, other.key], 2, (x) => x.key).map((x, k) => ({
          visual: renderShapeSvg(x.key, COLOR_KEYS[(i + 3 + k) % COLOR_KEYS.length], 86, { cute: true }),
          label: x.name,
          speak: x.name,
        }))
      );
      rounds.push({
        prompt: `Bé nghiêng đầu chọn ${target.name.toUpperCase()} giúp Thỏ Mây Bông nhé!`,
        speakPrompt: `Thỏ Mây Bông đang tìm ${target.name}. Bé nghiêng đầu chọn đúng ${target.name} nhé!`,
        hint: `Bé nhìn kỹ đường viền của ${target.name} nha!`,
        correctExplain: `Chính xác! Đây là ${target.name} thật xinh xắn!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;">${renderIconSvg('cloud-bunny', 64)}<div style="font-family:var(--font-display);font-size:1.5rem;font-weight:800;color:#BE185D;">Tìm giúp tớ ${target.name}!</div></div>`,
        ...pair,
      });
    } else if (mode === 'hero_shield') {
      const pair = buildTwoChoice(
        { visual: renderShapeSvg(target.key, colA, 82, { cute: true }), label: `Khiên ${target.name}`, speak: `khiên ${target.name}` },
        { visual: renderShapeSvg(other.key, colA, 82, { cute: true }), label: `Khiên ${other.name}`, speak: `khiên ${other.name}` },
        pickDistinctItems(SHAPE_DEFS, [target.key, other.key], 2, (x) => x.key).map((x) => ({
          visual: renderShapeSvg(x.key, colA, 82, { cute: true }),
          label: `Khiên ${x.name}`,
          speak: `khiên ${x.name}`,
        }))
      );
      rounds.push({
        prompt: `Khung khiên của Siêu Nhân khớp với hình nào nhỉ?`,
        speakPrompt: `Siêu Nhân Rừng Xanh cần lắp đúng chiếc khiên vừa khít vào khung màu tối trên màn hình. Bé chọn hình nào nhỉ?`,
        hint: `Khung khiên có dáng ${target.name} đó con!`,
        correctExplain: `Khít rịt luôn! Siêu Nhân có chiếc khiên ${target.name} siêu ngầu!`,
        questionHtml: `<div class="garden-arena" style="gap:16px;">${renderIconSvg('hero-eco', 68)}<div style="padding:10px;border-radius:20px;background:#F1F5F9;border:3px dashed #64748B;">${renderShapeSvg(target.key, colA, 76, { silhouette: true })}</div></div>`,
        ...pair,
      });
    } else if (mode === 'half_match') {
      const leftHalf = `<div style="width:42px;height:84px;overflow:hidden;border-right:3px dashed #F43F5E;display:inline-flex;align-items:center;">${renderShapeSvg(target.key, colA, 84, { cute: false })}</div>`;
      const makeRightHalf = (sh, col) =>
        `<div style="width:42px;height:84px;overflow:hidden;border-left:3px dashed #38BDF8;display:inline-flex;align-items:center;"><div style="margin-left:-42px;">${renderShapeSvg(sh, col, 84, { cute: false })}</div></div>`;
      const pair = buildTwoChoice(
        { visual: makeRightHalf(target.key, colA), label: 'Nửa này khớp!', speak: 'nửa khớp' },
        { visual: makeRightHalf(other.key, colB), label: 'Nửa này', speak: 'nửa còn lại' },
        [
          { visual: makeRightHalf(pickDistinctItems(SHAPE_DEFS, [target.key, other.key], 1, (x) => x.key)[0].key, colA), label: 'Nửa', speak: '' },
          { visual: makeRightHalf(target.key, colB === colA ? COLOR_KEYS[(i + 4) % COLOR_KEYS.length] : colB), label: 'Nửa', speak: '' },
        ]
      );
      pair.leftChoice.label = 'Nửa bên Trái';
      pair.rightChoice.label = 'Nửa bên Phải';
      pair.leftChoice.speak = 'nửa bên trái';
      pair.rightChoice.speak = 'nửa bên phải';
      rounds.push({
        prompt: `Bé ghép nửa hình nào để tạo thành ${target.name} hoàn chỉnh?`,
        speakPrompt: `Bức tranh bị cắt làm đôi rồi! Bé tìm nửa bên phải khớp với nửa hình ở trên nhé!`,
        hint: `Tìm mảnh có cùng màu ${SHAPE_COLORS[colA].name} và cùng đường cong với hình mẫu nha!`,
        correctExplain: `Ghép chuẩn không cần chỉnh! Thành ${target.name} nguyên vẹn rồi!`,
        questionHtml: `<div class="garden-arena" style="gap:8px;">${leftHalf}<div style="width:42px;height:84px;border-radius:0 14px 14px 0;background:#FFF1F2;border:3px dashed #FB7185;display:grid;place-items:center;font-weight:900;font-size:1.6rem;color:#E11D48;">?</div></div>`,
        ...pair,
      });
    } else if (mode === 'count_color') {
      const targetCount = randomInt(2, 5);
      const otherCount = randomInt(2, 4);
      const wrong = pickWrongNumber(targetCount, 1, 6);
      const mixed = shuffle([
        ...Array.from({ length: targetCount }, () => renderShapeSvg(target.key, colA, 42)),
        ...Array.from({ length: otherCount }, () => renderShapeSvg(target.key, colB, 42)),
      ]);
      const pair = buildTwoChoice(
        { visual: bigBadge(String(targetCount), SHAPE_COLORS[colA].stroke, '#FFF', SHAPE_COLORS[colA].fill, '3.6rem'), label: `${targetCount} hình ${SHAPE_COLORS[colA].name}`, speak: `${numberToWordVN(targetCount)} hình` },
        { visual: bigBadge(String(wrong), '#475569', '#F8FAFC', '#CBD5E1', '3.6rem'), label: `${wrong} hình`, speak: `${numberToWordVN(wrong)} hình` },
        extraNumbers([targetCount, wrong], 1, 9, targetCount, (v, k) => ({ visual: extraBadge(v, k), label: `${v} hình`, speak: `${numberToWordVN(v)} hình` }))
      );
      rounds.push({
        prompt: `Chỉ đếm các hình MÀU ${SHAPE_COLORS[colA].name.toUpperCase()} thôi nhé! Có mấy hình?`,
        speakPrompt: `Thử thách tinh mắt nè! Bé chỉ đếm những hình màu ${SHAPE_COLORS[colA].name} thôi nhé, có mấy hình nhỉ?`,
        hint: `Bé bỏ qua màu ${SHAPE_COLORS[colB].name}, chỉ đếm màu ${SHAPE_COLORS[colA].name} có đúng ${numberToWordVN(targetCount)} hình đó!`,
        correctExplain: `Quá tinh mắt! Có đúng ${numberToWordVN(targetCount)} hình màu ${SHAPE_COLORS[colA].name}!`,
        questionHtml: `<div class="garden-arena" style="flex-wrap:wrap;gap:8px;max-width:360px;">${mixed.join('')}</div>`,
        ...pair,
      });
    } else if (mode === 'rotation') {
      const rotShapes = ['triangle', 'heart', 'star', 'diamond'];
      const sh = rotShapes[i % rotShapes.length];
      const shWrong = rotShapes[(i + 1) % rotShapes.length];
      const deg = [90, 180, 270][i % 3];
      const pair = buildTwoChoice(
        { visual: `<div style="transform:rotate(${deg}deg);display:inline-flex;">${renderShapeSvg(sh, colA, 82, { cute: false })}</div>`, label: 'Giống hệt (đã xoay)', speak: 'hình giống hệt' },
        { visual: `<div style="transform:rotate(${deg}deg);display:inline-flex;">${renderShapeSvg(shWrong, colA, 82, { cute: false })}</div>`, label: 'Hình khác', speak: 'hình còn lại' },
        rotShapes.filter((x) => x !== sh && x !== shWrong).map((x) => ({
          visual: `<div style="transform:rotate(${deg}deg);display:inline-flex;">${renderShapeSvg(x, colA, 82, { cute: false })}</div>`,
          label: 'Hình',
          speak: '',
        }))
      );
      pair.leftChoice.label = 'Hình bên Trái';
      pair.rightChoice.label = 'Hình bên Phải';
      pair.leftChoice.speak = 'bên trái';
      pair.rightChoice.speak = 'bên phải';
      rounds.push({
        prompt: `Khi xoay hình mẫu đi một vòng, hình nào vẫn là chính nó?`,
        speakPrompt: `Siêu Nhân Vũ Trụ xoay hình mẫu trong không gian! Bé tinh mắt chọn xem hình nào bên dưới giống hệt hình mẫu nhé!`,
        hint: `Dù xoay nghiêng hay lộn ngược, số góc của hình vẫn giữ nguyên đó con!`,
        correctExplain: `Siêu trí tuệ không gian! Bé nhận ra hình xoay cực chuẩn!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;">${renderIconSvg('hero-astro', 60)}${renderShapeSvg(sh, colA, 78, { cute: false })}</div>`,
        ...pair,
      });
    } else {
      // twin_buddy
      const buddies = ['cloud-bunny', 'capybara', 'astro-cat', 'hero-flash', 'dino'];
      const b = buddies[i % buddies.length];
      const badgeGood = ['star_gold', 'heart', 'orange', 'crown', 'diamond'][i % 5];
      const badgeBad = ['apple', 'leaf', 'fish', 'carrot', 'rain'][i % 5];
      const makeBuddy = (buddyKey, badgeKey, ringColor) => `
        <div style="position:relative;display:inline-flex;padding:8px;border-radius:22px;background:#FFF;border:3.5px solid ${ringColor};">
          ${renderIconSvg(buddyKey, 76)}
          <span style="position:absolute;right:-6px;bottom:-6px;background:#FFF;border-radius:50%;padding:2px;box-shadow:0 2px 6px rgba(0,0,0,0.15);">${renderIconSvg(badgeKey, 28)}</span>
        </div>`;
      const pair = buildTwoChoice(
        { visual: makeBuddy(b, badgeGood, '#FF5DA2'), label: 'Bạn song sinh giống hệt', speak: 'bạn giống hệt' },
        { visual: makeBuddy(b, badgeBad, '#FF5DA2'), label: 'Bạn khác huy hiệu', speak: 'bạn còn lại' },
        pickDistinctItems(['apple', 'leaf', 'fish', 'carrot', 'heart', 'orange', 'crown', 'moon', 'sun'], [badgeGood, badgeBad], 2).map((bk) => ({
          visual: makeBuddy(b, bk, '#FF5DA2'),
          label: 'Bạn',
          speak: '',
        }))
      );
      pair.leftChoice.label = 'Bạn bên Trái';
      pair.rightChoice.label = 'Bạn bên Phải';
      pair.leftChoice.speak = 'bạn bên trái';
      pair.rightChoice.speak = 'bạn bên phải';
      rounds.push({
        prompt: `Tìm bạn GIỐNG HỆT bạn mẫu (cả huy hiệu nhỏ ở góc nhé)!`,
        speakPrompt: `Bé nhìn kỹ chiếc huy hiệu nhỏ bên góc bạn mẫu, rồi chọn bạn song sinh giống hệt bên dưới nhé!`,
        hint: `So thật kỹ chiếc huy hiệu xinh xinh ở góc dưới bên phải nha con!`,
        correctExplain: `Mắt bé tinh như chim ưng! Tìm đúng bạn song sinh giống hệt rồi!`,
        questionHtml: `<div class="garden-arena">${makeBuddy(b, badgeGood, '#FF5DA2')}</div>`,
        ...pair,
      });
    }
  }
  return rounds;
}

/* =========================================================================
   6. TEMPLATE: pattern_sudoku (5 games)
   ========================================================================= */
function buildPatternSudoku(game) {
  const mode = (game.params || {}).mode || 'aabb';
  const heroPool = ['hero-flash', 'hero-ice', 'hero-astro', 'hero-eco', 'capybara', 'cloud-bunny', 'dino', 'unicorn'];
  const rounds = [];

  for (let i = 0; i < 5; i++) {
    const a = heroPool[(i * 2) % heroPool.length];
    const b = heroPool[(i * 2 + 1) % heroPool.length];

    if (mode === 'aabb') {
      // A, A, B, B, A, ? -> A (or A, A, B, B, ? -> A)
      const askSecondA = i % 2 === 0;
      const seq = askSecondA ? [a, a, b, b, a] : [a, a, b, b, a, a];
      const ans = askSecondA ? a : b;
      const wrong = askSecondA ? b : a;
      const pair = buildTwoChoice(
        { visual: renderIconSvg(ans, 78), label: ITEM_NAMES[ans] || 'Bạn này', speak: ITEM_NAMES[ans] || 'bạn này' },
        { visual: renderIconSvg(wrong, 78), label: ITEM_NAMES[wrong] || 'Bạn kia', speak: ITEM_NAMES[wrong] || 'bạn kia' },
        pickDistinctItems(heroPool, [a, b], 2).map((k) => ({ visual: renderIconSvg(k, 78), label: ITEM_NAMES[k] || 'Bạn nhỏ', speak: ITEM_NAMES[k] || 'bạn nhỏ' }))
      );
      rounds.push({
        prompt: `Vòng cổ quy luật A-A-B-B! Ô dấu hỏi tiếp theo là bạn nào nhỉ?`,
        speakPrompt: `Thỏ Mây Bông đang xâu vòng cổ hai bạn giống nhau rồi đổi hai bạn kia. Ô dấu hỏi cuối cùng là bạn nào nhỉ?`,
        hint: `Mỗi bạn đứng thành một đôi hai bạn liền nhau đó con!`,
        correctExplain: `Chính xác! Chiếc vòng cổ quy luật A A B B đẹp lung linh rồi!`,
        questionHtml: `<div class="garden-arena" style="gap:8px;flex-wrap:wrap;">
          ${seq.map((k) => `<div style="background:#FFF;padding:6px;border-radius:14px;border:2px solid #F9A8D4;">${renderIconSvg(k, 42)}</div>`).join('')}
          <div style="width:54px;height:54px;border-radius:14px;background:#FFF1F2;border:3px dashed #E11D48;display:grid;place-items:center;font-weight:900;font-size:1.7rem;color:#E11D48;">?</div>
        </div>`,
        ...pair,
      });
    } else if (mode === 'size_wave') {
      const nextBig = i % 2 === 0;
      const sizes = nextBig ? [56, 30, 56, 30] : [30, 56, 30, 56];
      const pair = buildTwoChoice(
        { visual: `<div style="height:92px;display:grid;place-items:center;">${renderIconSvg(a, nextBig ? 86 : 42)}</div>`, label: nextBig ? 'Bạn TO' : 'Bạn NHỎ', speak: nextBig ? 'bạn to' : 'bạn nhỏ' },
        { visual: `<div style="height:92px;display:grid;place-items:center;">${renderIconSvg(a, nextBig ? 42 : 86)}</div>`, label: nextBig ? 'Bạn NHỎ' : 'Bạn TO', speak: nextBig ? 'bạn nhỏ' : 'bạn to' },
        pickDistinctItems(heroPool, [a], 2).map((k, j) => {
          const big = j === 0 ? nextBig : !nextBig;
          return { visual: `<div style="height:92px;display:grid;place-items:center;">${renderIconSvg(k, big ? 86 : 42)}</div>`, label: big ? 'Bạn TO' : 'Bạn NHỎ', speak: big ? 'bạn to' : 'bạn nhỏ' };
        })
      );
      rounds.push({
        prompt: `Sóng kích thước TO – NHỎ xen kẽ! Tiếp theo là bạn TO hay NHỎ?`,
        quadPrompt: `Sóng kích thước TO – NHỎ xen kẽ! Bạn nào đứng tiếp theo? (đúng bạn, đúng kích thước)`,
        quadSpeakPrompt: `Nhìn hàng bạn xếp xen kẽ to, nhỏ, to, nhỏ kìa! Bạn nào đứng ở ô dấu hỏi tiếp theo nhỉ? Nhớ chọn đúng bạn và đúng kích thước nhé!`,
        speakPrompt: `Nhìn hàng bạn xếp xen kẽ to, nhỏ, to, nhỏ kìa! Ô dấu hỏi tiếp theo là bạn to hay bạn nhỏ nhỉ?`,
        hint: `Nhớ đọc nhịp: ${nextBig ? 'To, nhỏ, to, nhỏ... rồi đến TO!' : 'Nhỏ, to, nhỏ, to... rồi đến NHỎ!'}`,
        correctExplain: `Chuẩn nhịp luôn! Tiếp theo đúng là bạn ${nextBig ? 'TO' : 'NHỎ'}!`,
        questionHtml: `<div class="garden-arena" style="gap:10px;align-items:flex-end;min-height:92px;">
          ${sizes.map((sz) => `<div style="background:#FFF;padding:6px;border-radius:14px;border:2px solid #86EFAC;display:grid;place-items:center;">${renderIconSvg(a, sz)}</div>`).join('')}
          <div style="width:54px;height:54px;border-radius:14px;background:#FEF9C3;border:3px dashed #CA8A04;display:grid;place-items:center;font-weight:900;font-size:1.7rem;color:#CA8A04;">?</div>
        </div>`,
        ...pair,
      });
    } else if (mode === 'sudoku_2x2') {
      // 2x2 Latin square: [a, b] / [b, ?] -> a
      const pair = buildTwoChoice(
        { visual: renderIconSvg(a, 78), label: ITEM_NAMES[a] || 'Siêu nhân này', speak: ITEM_NAMES[a] || 'bạn này' },
        { visual: renderIconSvg(b, 78), label: ITEM_NAMES[b] || 'Siêu nhân kia', speak: ITEM_NAMES[b] || 'bạn kia' },
        pickDistinctItems(heroPool, [a, b], 2).map((k) => ({ visual: renderIconSvg(k, 78), label: ITEM_NAMES[k] || 'Bạn nhỏ', speak: ITEM_NAMES[k] || 'bạn nhỏ' }))
      );
      rounds.push({
        prompt: `Sudoku 2×2 Siêu Nhân: mỗi hàng & mỗi cột phải có đủ 2 bạn khác nhau!`,
        speakPrompt: `Bảng Sudoku hai nhân hai! Mỗi hàng ngang và mỗi cột dọc đều cần có đủ hai siêu nhân khác nhau. Ô dấu hỏi thiếu bạn nào nhỉ?`,
        hint: `Hàng dưới đã có ${ITEM_NAMES[b]} rồi, vậy ô dấu hỏi cần ${ITEM_NAMES[a]} nha!`,
        correctExplain: `Xuất sắc! Bảng Sudoku Siêu Nhân hoàn chỉnh rồi!`,
        questionHtml: `<div class="garden-arena">
          <div style="display:grid;grid-template-columns:repeat(2,68px);gap:8px;padding:10px;background:#FFF;border-radius:20px;border:3px solid #A78BFA;">
            <div style="width:68px;height:68px;background:#F5F3FF;border-radius:14px;display:grid;place-items:center;">${renderIconSvg(a, 52)}</div>
            <div style="width:68px;height:68px;background:#F5F3FF;border-radius:14px;display:grid;place-items:center;">${renderIconSvg(b, 52)}</div>
            <div style="width:68px;height:68px;background:#F5F3FF;border-radius:14px;display:grid;place-items:center;">${renderIconSvg(b, 52)}</div>
            <div style="width:68px;height:68px;background:#FFF1F2;border:3px dashed #E11D48;border-radius:14px;display:grid;place-items:center;font-weight:900;font-size:1.9rem;color:#E11D48;">?</div>
          </div>
        </div>`,
        ...pair,
      });
    } else if (mode === 'hero_code') {
      const nA = randomInt(1, 5);
      const nB = nA === 5 ? 2 : nA + 2;
      const askA = i % 2 === 0;
      const targetIcon = askA ? a : b;
      const ans = askA ? nA : nB;
      const wrong = askA ? nB : nA;
      const pair = buildTwoChoice(
        { visual: bigBadge(String(ans), '#7C3AED', '#F5F3FF', '#C4B5FD', '3.5rem'), label: `Mật mã ${ans}`, speak: `mật mã số ${numberToWordVN(ans)}` },
        { visual: bigBadge(String(wrong), '#EA580C', '#FFF7ED', '#FDBA74', '3.5rem'), label: `Mật mã ${wrong}`, speak: `mật mã số ${numberToWordVN(wrong)}` },
        extraNumbers([nA, nB], 1, 9, ans, (v, k) => ({ visual: extraBadge(v, k, '3.5rem'), label: `Mật mã ${v}`, speak: `mật mã số ${numberToWordVN(v)}` }))
      );
      rounds.push({
        prompt: `Giải mật mã mở rương kho báu! Hình bên dưới ứng với số mấy?`,
        speakPrompt: `Nhìn bảng mật mã kho báu nha con! ${ITEM_NAMES[targetIcon]} tương ứng với con số mấy nhỉ?`,
        hint: `Bé đối chiếu ${ITEM_NAMES[targetIcon]} trên bảng mật mã sẽ thấy số ${numberToWordVN(ans)} ngay!`,
        correctExplain: `Cạch! Rương kho báu đã mở! Mật mã đúng là số ${numberToWordVN(ans)}!`,
        questionHtml: `<div class="garden-arena" style="gap:16px;flex-wrap:wrap;">
          <div style="display:flex;gap:12px;background:#FFF;padding:8px 14px;border-radius:16px;border:2px solid #FCD34D;">
            <span style="display:inline-flex;align-items:center;gap:6px;font-weight:900;font-size:1.4rem;">${renderIconSvg(a, 40)} = ${nA}</span>
            <span style="color:#CBD5E1;">|</span>
            <span style="display:inline-flex;align-items:center;gap:6px;font-weight:900;font-size:1.4rem;">${renderIconSvg(b, 40)} = ${nB}</span>
          </div>
          <div style="display:inline-flex;align-items:center;gap:8px;background:#FEF3C7;padding:8px 16px;border-radius:16px;border:3px solid #F59E0B;font-weight:900;font-size:1.5rem;color:#B45309;">
            ${renderIconSvg(targetIcon, 46)} ➔ ?
          </div>
        </div>`,
        ...pair,
      });
    } else {
      // mini_maze: Robot chooses clear green path vs blocked red-rock path
      const leftClear = Math.random() < 0.5;
      const drawMaze = () => `
        <svg width="280" height="114" viewBox="0 0 280 114" aria-hidden="true">
          <rect width="280" height="114" rx="18" fill="#F0F9FF" stroke="#BAE6FD" stroke-width="2.5"/>
          <path d="M140 28 Q80 28 52 84" fill="none" stroke="${leftClear ? '#22C55E' : '#F43F5E'}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${leftClear ? '' : '10 6'}"/>
          <path d="M140 28 Q200 28 228 84" fill="none" stroke="${leftClear ? '#F43F5E' : '#22C55E'}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${leftClear ? '10 6' : ''}"/>
          ${leftClear
            ? `<text x="52" y="104" text-anchor="middle" font-size="22">⭐</text><text x="228" y="104" text-anchor="middle" font-size="22">🪨</text>`
            : `<text x="52" y="104" text-anchor="middle" font-size="22">🪨</text><text x="228" y="104" text-anchor="middle" font-size="22">⭐</text>`}
          <circle cx="140" cy="24" r="16" fill="#3B82F6"/>
          <text x="140" y="31" text-anchor="middle" font-size="18">🤖</text>
        </svg>`;
      const leftChoice = {
        visual: emojiBadge('⬅️', '#EFF6FF', '#60A5FA'),
        label: 'Đường bên Trái',
        speak: 'đường bên trái',
      };
      const rightChoice = {
        visual: emojiBadge('➡️', '#FDF2F8', '#F472B6'),
        label: 'Đường bên Phải',
        speak: 'đường bên phải',
      };
      rounds.push({
        prompt: `Robot đi đường nào để tới Ngôi Sao ⭐ (tránh tảng đá 🪨)?`,
        speakPrompt: `Bạn Robot muốn đi tìm ngôi sao vàng mà không đụng tảng đá. Bé chỉ cho Robot đi đường bên trái hay bên phải nhé!`,
        hint: `Bé lần theo đường màu xanh lá cây xem dẫn về bên Trái hay bên Phải nha!`,
        correctExplain: `Hoan hô! Robot đi đúng đường xanh và chạm tới Ngôi Sao rồi!`,
        questionHtml: `<div class="garden-arena">${drawMaze()}</div>`,
        leftChoice,
        rightChoice,
        correctSide: leftClear ? 'left' : 'right',
      });
    }
  }
  return rounds;
}

/* =========================================================================
   7. TEMPLATE: viet_abc (9 games)
   ========================================================================= */
const VI_GROUPS = {
  a: [
    { ch: 'A', speak: 'chữ a', word: 'quả na', icon: 'apple' },
    { ch: 'Ă', speak: 'chữ á', word: 'mặt trăng', icon: 'moon' },
    { ch: 'Â', speak: 'chữ ớ', word: 'con gấu', icon: 'bear' },
    { ch: 'A', speak: 'chữ a', word: 'con cá', icon: 'fish' },
    { ch: 'Ă', speak: 'chữ á', word: 'bánh ăn', icon: 'cupcake' },
  ],
  o: [
    { ch: 'O', speak: 'chữ o', word: 'con ong', icon: 'bee' },
    { ch: 'Ô', speak: 'chữ ô', word: 'cái ô', icon: 'umbrella' },
    { ch: 'Ơ', speak: 'chữ ơ', word: 'cái nơ', icon: 'gift' },
    { ch: 'O', speak: 'chữ o', word: 'con bò', icon: 'cow' },
    { ch: 'Ô', speak: 'chữ ô', word: 'ô tô', icon: 'car' },
  ],
  eu: [
    { ch: 'E', speak: 'chữ e', word: 'em bé', icon: 'happy' },
    { ch: 'Ê', speak: 'chữ ê', word: 'con ếch', icon: 'frog' },
    { ch: 'U', speak: 'chữ u', word: 'con cú', icon: 'owl' },
    { ch: 'Ư', speak: 'chữ ư', word: 'sư tử', icon: 'lion' },
    { ch: 'Ê', speak: 'chữ ê', word: 'cái ghế', icon: 'bed' },
  ],
  cons: [
    { ch: 'B', speak: 'chữ bờ', word: 'bạn bò', icon: 'cow' },
    { ch: 'C', speak: 'chữ cờ', word: 'con cá', icon: 'fish' },
    { ch: 'D', speak: 'chữ dờ', word: 'quả dâu', icon: 'strawberry' },
    { ch: 'M', speak: 'chữ mờ', word: 'con mèo', icon: 'cat' },
    { ch: 'N', speak: 'chữ nờ', word: 'ngôi sao', icon: 'star_gold' },
  ],
};

function buildVietAbc(game) {
  const p = game.params || {};
  const mode = p.mode || 'group';

  if (mode === 'group') {
    const list = VI_GROUPS[p.group || 'a'] || VI_GROUPS.a;
    const allChars = [...new Set(list.map((x) => x.ch))];
    return shuffle(list).slice(0, 5).map((item) => {
      const wrongCh = pickRandom(allChars.filter((c) => c !== item.ch));
      const pair = buildTwoChoice(
        { visual: bigBadge(item.ch, '#DB2777', '#FDF2F8', '#F9A8D4', '3.8rem'), label: `Chữ ${item.ch}`, speak: item.speak },
        { visual: bigBadge(wrongCh, '#2563EB', '#EFF6FF', '#93C5FD', '3.8rem'), label: `Chữ ${wrongCh}`, speak: `chữ ${wrongCh}` },
        (() => {
          const sameGroup = pickDistinctItems(allChars, [item.ch, wrongCh], 1);
          const allVi = [...new Set(Object.values(VI_GROUPS).flat().map((x) => x.ch))];
          const others = pickDistinctItems(allVi, [item.ch, wrongCh, ...sameGroup], 2 - sameGroup.length);
          return [...sameGroup, ...others].map((ch, k) => ({ visual: extraBadge(ch, k, '3.8rem'), label: `Chữ ${ch}`, speak: `chữ ${ch}` }));
        })()
      );
      return {
        prompt: `Bé nghiêng đầu chọn đúng chữ ${item.ch} (${item.word}) nhé!`,
        speakPrompt: `Bé nghe cô Trang đọc nhé: ${item.speak}! Bé nghiêng đầu chọn đúng ${item.speak} nào!`,
        hint: `Nhìn kỹ chiếc mũ hoặc dấu râu của ${item.speak} nha con!`,
        correctExplain: `Giỏi quá! Đây đúng là ${item.speak} trong từ ${item.word}!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;">${renderIconSvg(item.icon, 68)}<div style="font-family:var(--font-display);font-size:1.45rem;font-weight:800;color:#9D174D;">Tìm ${item.speak.toUpperCase()}!</div></div>`,
        ...pair,
      };
    });
  }

  if (mode === 'first_letter') {
    const items = shuffle([
      { icon: 'fish', word: 'CÁ', first: 'C', wrong: 'M', name: 'con cá' },
      { icon: 'cat', word: 'MÈO', first: 'M', wrong: 'B', name: 'con mèo' },
      { icon: 'duck', word: 'VỊT', first: 'V', wrong: 'C', name: 'con vịt' },
      { icon: 'cow', word: 'BÒ', first: 'B', wrong: 'G', name: 'con bò' },
      { icon: 'bear', word: 'GẤU', first: 'G', wrong: 'T', name: 'con gấu' },
      { icon: 'bunny', word: 'THỎ', first: 'T', wrong: 'M', name: 'con thỏ' },
    ]).slice(0, 5);
    return items.map((it) => {
      const pair = buildTwoChoice(
        { visual: bigBadge(it.first, '#059669', '#ECFDF5', '#6EE7B7', '3.7rem'), label: `Chữ ${it.first}`, speak: `chữ ${it.first}` },
        { visual: bigBadge(it.wrong, '#EA580C', '#FFF7ED', '#FDBA74', '3.7rem'), label: `Chữ ${it.wrong}`, speak: `chữ ${it.wrong}` },
        pickDistinctItems(['B', 'C', 'D', 'G', 'H', 'L', 'M', 'N', 'T', 'V', 'X'], [it.first, it.wrong], 2).map((ch, k) => ({ visual: extraBadge(ch, k, '3.7rem'), label: `Chữ ${ch}`, speak: `chữ ${ch}` }))
      );
      return {
        prompt: `Tên của ${it.name} (${it.word}) bắt đầu bằng chữ cái nào?`,
        speakPrompt: `Nhìn bạn ${it.name} kìa! Chữ ${it.word} bắt đầu bằng chữ cái nào nhỉ?`,
        hint: `Chữ đầu tiên của "${it.word}" là chữ ${it.first} đó bé!`,
        correctExplain: `Đúng rồi! "${it.word}" bắt đầu bằng chữ ${it.first}!`,
        questionHtml: `<div class="garden-arena" style="gap:14px;">${renderIconSvg(it.icon, 74)}<div style="font-family:var(--font-display);font-size:2rem;font-weight:800;color:#1E293B;"><span style="color:#E11D48;text-decoration:underline;">?</span>${it.word.slice(1)}</div></div>`,
        ...pair,
      };
    });
  }

  if (mode === 'upper_lower') {
    const pairs = shuffle([
      { u: 'A', l: 'a', w: 'e' },
      { u: 'B', l: 'b', w: 'd' },
      { u: 'E', l: 'e', w: 'o' },
      { u: 'M', l: 'm', w: 'n' },
      { u: 'O', l: 'o', w: 'u' },
      { u: 'Ư', l: 'ư', w: 'ơ' },
    ]).slice(0, 5);
    return pairs.map((it) => {
      const pair = buildTwoChoice(
        { visual: bigBadge(it.l, '#7C3AED', '#F5F3FF', '#C4B5FD', '3.8rem'), label: `Chữ thường ${it.l}`, speak: `chữ ${it.l}` },
        { visual: bigBadge(it.w, '#0284C7', '#E0F2FE', '#7DD3FC', '3.8rem'), label: `Chữ thường ${it.w}`, speak: `chữ ${it.w}` },
        pickDistinctItems(['a', 'b', 'd', 'e', 'o', 'u', 'm', 'n', 'ơ', 'ư', 'c', 'h'], [it.l, it.w], 2).map((ch, k) => ({ visual: extraBadge(ch, k + 1, '3.8rem'), label: `Chữ thường ${ch}`, speak: `chữ ${ch}` }))
      );
      return {
        prompt: `Tìm chữ in thường cùng cặp với chữ in hoa "${it.u}"!`,
        speakPrompt: `Chữ in hoa ${it.u} đang đi tìm em bé chữ thường của mình. Bé nghiêng đầu chọn chữ thường ${it.l} nhé!`,
        hint: `Chữ in hoa ${it.u} đi cùng chữ in thường ${it.l} nha con!`,
        correctExplain: `Tuyệt vời! ${it.u} và ${it.l} là một cặp đôi hoàn hảo!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;">${bigBadge(it.u, '#BE185D', '#FDF2F8', '#F472B6', '3.4rem')}<span style="font-size:1.7rem;font-weight:900;color:#64748B;">➔</span>${bigBadge('?', '#475569', '#F8FAFC', '#CBD5E1', '2.8rem')}</div>`,
        ...pair,
      };
    });
  }

  if (mode === 'syllables') {
    const items = shuffle([
      { a: 'B', b: 'A', res: 'BA', wrong: 'CA', speak: 'ba' },
      { a: 'C', b: 'A', res: 'CA', wrong: 'MA', speak: 'ca' },
      { a: 'M', b: 'Ẹ', res: 'MẸ', wrong: 'BÉ', speak: 'mẹ' },
      { a: 'B', b: 'É', res: 'BÉ', wrong: 'MẸ', speak: 'bé' },
      { a: 'C', b: 'Ô', res: 'CÔ', wrong: 'BỐ', speak: 'cô' },
      { a: 'B', b: 'Ố', res: 'BỐ', wrong: 'CÔ', speak: 'bố' },
    ]).slice(0, 5);
    return items.map((it) => {
      const pair = buildTwoChoice(
        { visual: bigBadge(it.res, '#059669', '#ECFDF5', '#6EE7B7', '3rem'), label: it.res, speak: it.speak },
        { visual: bigBadge(it.wrong, '#DB2777', '#FDF2F8', '#F9A8D4', '3rem'), label: it.wrong, speak: it.wrong.toLowerCase() },
        pickDistinctItems(['BA', 'CA', 'MA', 'MẸ', 'BÉ', 'CÔ', 'BỐ', 'BÀ', 'CÁ'], [it.res, it.wrong], 2).map((w, k) => ({ visual: extraBadge(w, k, '3rem'), label: w, speak: w.toLowerCase() }))
      );
      return {
        prompt: `Ghép "${it.a}" với "${it.b}" ta đọc thành tiếng gì nhỉ?`,
        speakPrompt: `Đánh vần cùng cô Trang nhé! ${it.a} ghép với ${it.b} thành tiếng ${it.speak}! Bé chọn thẻ chữ ${it.res} nhé!`,
        hint: `${it.a} đứng trước, ${it.b} đứng sau tạo thành chữ ${it.res} đó con!`,
        correctExplain: `Đọc giỏi quá! ${it.a} ghép ${it.b} thành tiếng "${it.res}"!`,
        questionHtml: `<div class="garden-arena" style="gap:10px;">${bigBadge(it.a, '#2563EB', '#EFF6FF', '#93C5FD', '2.7rem')}<span style="font-size:1.8rem;font-weight:900;color:#FF9F1C;">+</span>${bigBadge(it.b, '#E11D48', '#FFF1F2', '#FDA4AF', '2.7rem')}<span style="font-size:1.8rem;font-weight:900;color:#059669;">= ?</span></div>`,
        ...pair,
      };
    });
  }

  if (mode === 'tones') {
    const TONE_VARIANTS = {
      'CÁ': ['CA', 'CẢ', 'CẠ', 'CÃ'],
      'GÀ': ['GA', 'GẢ', 'GẠ', 'GÃ'],
      'THỎ': ['THO', 'THÒ', 'THỌ', 'THÕ'],
      'BÒ': ['BO', 'BỎ', 'BỌ', 'BÕ'],
      'BÉ': ['BE', 'BẺ', 'BẸ', 'BẼ'],
    };
    const items = shuffle([
      { ask: 'CÁ (dấu sắc)', right: 'CÁ', wrong: 'CÀ', icon: 'fish', speak: 'con cá, có dấu sắc' },
      { ask: 'GÀ (dấu huyền)', right: 'GÀ', wrong: 'GÁ', icon: 'chick', speak: 'con gà, có dấu huyền' },
      { ask: 'THỎ (dấu hỏi)', right: 'THỎ', wrong: 'THÓ', icon: 'bunny', speak: 'con thỏ, có dấu hỏi' },
      { ask: 'BÒ (dấu huyền)', right: 'BÒ', wrong: 'BÓ', icon: 'cow', speak: 'con bò, có dấu huyền' },
      { ask: 'BÉ (dấu sắc)', right: 'BÉ', wrong: 'BÈ', icon: 'happy', speak: 'em bé, có dấu sắc' },
    ]).slice(0, 5);
    return items.map((it) => {
      const pair = buildTwoChoice(
        { visual: bigBadge(it.right, '#0284C7', '#E0F2FE', '#7DD3FC', '3rem'), label: it.right, speak: it.right.toLowerCase() },
        { visual: bigBadge(it.wrong, '#EA580C', '#FFF7ED', '#FDBA74', '3rem'), label: it.wrong, speak: it.wrong.toLowerCase() },
        pickDistinctItems(TONE_VARIANTS[it.right] || [], [it.right, it.wrong], 2).map((w, k) => ({ visual: extraBadge(w, k + 1, '3rem'), label: w, speak: w.toLowerCase() }))
      );
      return {
        prompt: `Chọn đúng từ có dấu thanh: ${it.ask}!`,
        speakPrompt: `Bé nghe kỹ dấu thanh nhé: ${it.speak}! Bé nghiêng đầu chọn đúng thẻ chữ nào!`,
        hint: `Nhìn kỹ dấu trên đầu chữ cái để chọn đúng từ ${it.right} nhé!`,
        correctExplain: `Chuẩn dấu thanh luôn! Đó là chữ "${it.right}"!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;">${renderIconSvg(it.icon, 68)}<div style="font-family:var(--font-display);font-size:1.45rem;font-weight:800;color:#0369A1;">Tìm từ: ${it.ask}</div></div>`,
        ...pair,
      };
    });
  }

  // word_pic
  const items = shuffle([
    { icon: 'fish', right: 'CÁ', wrong: 'CAM', speak: 'cá' },
    { icon: 'orange', right: 'CAM', wrong: 'CÁ', speak: 'cam' },
    { icon: 'cat', right: 'MÈO', wrong: 'VỊT', speak: 'mèo' },
    { icon: 'duck', right: 'VỊT', wrong: 'BÒ', speak: 'vịt' },
    { icon: 'rose', right: 'HOA', wrong: 'SAO', speak: 'hoa' },
    { icon: 'star_gold', right: 'SAO', wrong: 'HOA', speak: 'sao' },
  ]).slice(0, 5);
  return items.map((it) => {
    const pair = buildTwoChoice(
      { visual: bigBadge(it.right, '#7C3AED', '#F5F3FF', '#C4B5FD', '2.8rem'), label: it.right, speak: it.right.toLowerCase() },
      { visual: bigBadge(it.wrong, '#059669', '#ECFDF5', '#6EE7B7', '2.8rem'), label: it.wrong, speak: it.wrong.toLowerCase() },
      pickDistinctItems(['CÁ', 'CAM', 'MÈO', 'VỊT', 'HOA', 'SAO', 'BÒ', 'GÀ'], [it.right, it.wrong], 2).map((w, k) => ({ visual: extraBadge(w, k + 2, '2.8rem'), label: w, speak: w.toLowerCase() }))
    );
    return {
      prompt: `Bức tranh trên là gì? Bé chọn đúng thẻ từ nhé!`,
      speakPrompt: `Nhìn bức tranh xinh xắn ở trên xem đó là gì, rồi nghiêng đầu chọn đúng thẻ từ "${it.speak}" nhé!`,
      hint: `Đây là "${it.right}", bé chọn thẻ chữ ${it.right} nha!`,
      correctExplain: `Đọc giỏi lắm! Bức tranh này là "${it.right}"!`,
      questionHtml: `<div class="garden-arena">${renderIconSvg(it.icon, 86)}</div>`,
      ...pair,
    };
  });
}

/* =========================================================================
   8. TEMPLATE: babilala_en (10 English F.E.S games!)
   ========================================================================= */
const EN_PACKS = {
  colors: [
    { en: 'RED', vi: 'Màu Đỏ', v: { swatch: '#EF4444', stroke: '#B91C1C' } },
    { en: 'BLUE', vi: 'Màu Xanh Dương', v: { swatch: '#3B82F6', stroke: '#1D4ED8' } },
    { en: 'YELLOW', vi: 'Màu Vàng', v: { swatch: '#FACC15', stroke: '#CA8A04' } },
    { en: 'GREEN', vi: 'Màu Xanh Lá', v: { swatch: '#22C55E', stroke: '#15803D' } },
    { en: 'PURPLE', vi: 'Màu Tím', v: { swatch: '#A855F7', stroke: '#7E22CE' } },
    { en: 'ORANGE', vi: 'Màu Cam', v: { swatch: '#FB923C', stroke: '#C2410C' } },
  ],
  numbers: [
    { en: 'ONE (1)', vi: 'Số Một', v: { text: '1', color: '#E11D48', bg: '#FFF1F2', border: '#FDA4AF' } },
    { en: 'TWO (2)', vi: 'Số Hai', v: { text: '2', color: '#2563EB', bg: '#EFF6FF', border: '#93C5FD' } },
    { en: 'THREE (3)', vi: 'Số Ba', v: { text: '3', color: '#059669', bg: '#ECFDF5', border: '#6EE7B7' } },
    { en: 'FOUR (4)', vi: 'Số Bốn', v: { text: '4', color: '#D97706', bg: '#FFFBEB', border: '#FCD34D' } },
    { en: 'FIVE (5)', vi: 'Số Năm', v: { text: '5', color: '#7C3AED', bg: '#F5F3FF', border: '#C4B5FD' } },
    { en: 'TEN (10)', vi: 'Số Mười', v: { text: '10', color: '#0284C7', bg: '#E0F2FE', border: '#7DD3FC' } },
  ],
  animals: [
    { en: 'CAT', vi: 'Con Mèo', v: { icon: 'cat' } },
    { en: 'DOG', vi: 'Con Chó', v: { icon: 'dog' } },
    { en: 'DUCK', vi: 'Con Vịt', v: { icon: 'duck' } },
    { en: 'FROG', vi: 'Con Ếch', v: { icon: 'frog' } },
    { en: 'BEAR', vi: 'Con Gấu', v: { icon: 'bear' } },
    { en: 'LION', vi: 'Sư Tử', v: { icon: 'lion' } },
    { en: 'FISH', vi: 'Con Cá', v: { icon: 'fish' } },
  ],
  fruits: [
    { en: 'APPLE', vi: 'Quả Táo', v: { icon: 'apple' } },
    { en: 'BANANA', vi: 'Quả Chuối', v: { icon: 'banana' } },
    { en: 'ORANGE', vi: 'Quả Cam', v: { icon: 'orange' } },
    { en: 'STRAWBERRY', vi: 'Quả Dâu Tây', v: { icon: 'strawberry' } },
    { en: 'GRAPE', vi: 'Quả Nho', v: { icon: 'grape' } },
    { en: 'WATERMELON', vi: 'Quả Dưa Hấu', v: { icon: 'watermelon' } },
  ],
  body: [
    { en: 'EYES', vi: 'Đôi Mắt', v: { emoji: '👀', bg: '#EFF6FF', border: '#93C5FD' } },
    { en: 'NOSE', vi: 'Cái Mũi', v: { emoji: '👃', bg: '#FFF7ED', border: '#FDBA74' } },
    { en: 'MOUTH', vi: 'Cái Miệng', v: { emoji: '👄', bg: '#FFF1F2', border: '#FDA4AF' } },
    { en: 'EARS', vi: 'Đôi Tai', v: { emoji: '👂', bg: '#FEFCE8', border: '#FDE047' } },
    { en: 'HANDS', vi: 'Đôi Bàn Tay', v: { emoji: '🙌', bg: '#ECFDF5', border: '#6EE7B7' } },
    { en: 'FEET', vi: 'Đôi Bàn Chân', v: { emoji: '🦶', bg: '#F5F3FF', border: '#C4B5FD' } },
  ],
  family: [
    { en: 'MUMMY', vi: 'Mẹ Yêu', v: { emoji: '👩', bg: '#FDF2F8', border: '#F9A8D4' } },
    { en: 'DADDY', vi: 'Bố Yêu', v: { emoji: '👨', bg: '#EFF6FF', border: '#93C5FD' } },
    { en: 'BABY', vi: 'Em Bé', v: { emoji: '👶', bg: '#FEFCE8', border: '#FDE047' } },
    { en: 'GRANDMA', vi: 'Bà Nội / Ngoại', v: { emoji: '👵', bg: '#F5F3FF', border: '#C4B5FD' } },
    { en: 'GRANDPA', vi: 'Ông Nội / Ngoại', v: { emoji: '👴', bg: '#ECFDF5', border: '#6EE7B7' } },
    { en: 'SISTER', vi: 'Chị Gái', v: { emoji: '👧', bg: '#FFF7ED', border: '#FDBA74' } },
  ],
  shapes: [
    { en: 'CIRCLE', vi: 'Hình Tròn', v: { shape: 'circle', color: 'red' } },
    { en: 'SQUARE', vi: 'Hình Vuông', v: { shape: 'square', color: 'blue' } },
    { en: 'TRIANGLE', vi: 'Hình Tam Giác', v: { shape: 'triangle', color: 'green' } },
    { en: 'STAR', vi: 'Hình Ngôi Sao', v: { shape: 'star', color: 'yellow' } },
    { en: 'HEART', vi: 'Hình Trái Tim', v: { shape: 'heart', color: 'red' } },
    { en: 'DIAMOND', vi: 'Hình Thoi', v: { shape: 'diamond', color: 'purple' } },
  ],
  weather: [
    { en: 'SUN', vi: 'Mặt Trời Nắng', v: { icon: 'sun' } },
    { en: 'RAIN', vi: 'Trời Mưa', v: { icon: 'rain' } },
    { en: 'CLOUD', vi: 'Đám Mây', v: { icon: 'cloud' } },
    { en: 'RAINBOW', vi: 'Cầu Vồng', v: { icon: 'rainbow' } },
    { en: 'SNOW', vi: 'Tuyết Rơi', v: { icon: 'snow' } },
    { en: 'MOON', vi: 'Mặt Trăng', v: { icon: 'moon' } },
  ],
  actions: [
    { en: 'JUMP', vi: 'Nhảy Lên', v: { emoji: '🦘', bg: '#FEFCE8', border: '#FDE047' } },
    { en: 'EAT', vi: 'Ăn Ngon', v: { emoji: '🍽️', bg: '#FFF7ED', border: '#FDBA74' } },
    { en: 'SLEEP', vi: 'Đi Ngủ', v: { emoji: '😴', bg: '#EFF6FF', border: '#93C5FD' } },
    { en: 'CLAP', vi: 'Vỗ Tay', v: { emoji: '👏', bg: '#FDF2F8', border: '#F9A8D4' } },
    { en: 'SING', vi: 'Ca Hát', v: { emoji: '🎤', bg: '#F5F3FF', border: '#C4B5FD' } },
    { en: 'RUN', vi: 'Chạy Nhanh', v: { emoji: '🏃', bg: '#ECFDF5', border: '#6EE7B7' } },
  ],
  greetings: [
    { en: 'HELLO!', vi: 'Xin Chào', v: { emoji: '👋', bg: '#EFF6FF', border: '#93C5FD' } },
    { en: 'HAPPY', vi: 'Vui Vẻ', v: { icon: 'happy' } },
    { en: 'SAD', vi: 'Buồn Bã', v: { icon: 'sad' } },
    { en: 'THANK YOU', vi: 'Cảm Ơn', v: { emoji: '🙏', bg: '#FDF2F8', border: '#F9A8D4' } },
    { en: 'GOOD NIGHT', vi: 'Chúc Ngủ Ngon', v: { icon: 'moon' } },
    { en: 'LOVE', vi: 'Yêu Thương', v: { icon: 'heart' } },
  ],
};

// Từ tiếng Anh để đọc: bỏ "(1)", bỏ dấu "!" thừa, viết thường (ONE (1) -> one)
function enWord(raw) {
  return String(raw || '')
    .replace(/\s*\(\s*\d+\s*\)/g, '')
    .replace(/[!?.]+$/g, '')
    .trim()
    .toLowerCase();
}

function viWord(raw) {
  return String(raw || '').toLowerCase();
}

// Chữ hiển thị: bỏ "(4)" -> "FOUR"
function enLabel(raw) {
  return String(raw || '').replace(/\s*\(\s*\d+\s*\)/g, '').trim();
}

function buildBabilalaEn(game) {
  const pack = EN_PACKS[(game.params || {}).pack] || EN_PACKS.colors;
  const items = shuffle(pack).slice(0, 5);
  return items.map((it) => {
    const wrong = pickRandom(pack.filter((x) => x.en !== it.en));
    const word = enWord(it.en);
    const pair = buildTwoChoice(
      { visual: renderVisualToken(it.v, 82), label: `${enLabel(it.en)} (${it.vi})`, speak: `${enSay(word)}, ${viWord(it.vi)}` },
      { visual: renderVisualToken(wrong.v, 82), label: `${enLabel(wrong.en)} (${wrong.vi})`, speak: `${enSay(enWord(wrong.en))}, ${viWord(wrong.vi)}` },
      pickDistinctItems(pack, [it.en, wrong.en], 2, (x) => x.en).map((x) => ({
        visual: renderVisualToken(x.v, 82),
        label: `${enLabel(x.en)} (${x.vi})`,
        speak: `${enSay(enWord(x.en))}, ${viWord(x.vi)}`,
      }))
    );
    return {
      prompt: `🇬🇧 Babilala English: Chọn "${enLabel(it.en)}" (${it.vi}) nhé!`,
      speakPrompt: `Học tiếng Anh cùng cô Trang nhé! ${it.vi} tiếng Anh là ${enSay(word)}. Bé nói theo cô nào: ${enSay(word)}! Bé nghiêng đầu chọn đúng ${enSay(word)} nhé!`,
      hint: `${enSay(word)} nghĩa là ${viWord(it.vi)} đó bé yêu!`,
      correctExplain: `${enSay('Very good!')} ${enSay(word)} là ${viWord(it.vi)}! Bé học tiếng Anh siêu quá!`,
      questionHtml: `<div class="garden-arena" style="gap:12px;">
        <span style="font-size:2rem;">🇬🇧</span>
        <div style="font-family:var(--font-display);font-size:2rem;font-weight:800;color:#0284C7;background:#FFF;padding:6px 18px;border-radius:18px;border:3px solid #7DD3FC;">${enLabel(it.en)}</div>
      </div>`,
      ...pair,
    };
  });
}

/* =========================================================================
   9. TEMPLATE: memory_eq (4 games)
   ========================================================================= */
function buildMemoryEq(game) {
  const mode = (game.params || {}).mode || 'emotions';

  if (mode === 'emotions') {
    const scenarios = shuffle([
      { q: 'Bé được nhận quà sinh nhật đẹp quá! Bé cảm thấy thế nào?', right: 'happy', rightLbl: 'Vui vẻ', wrong: 'sad', wrongLbl: 'Buồn bã', prop: 'gift' },
      { q: 'Quả bóng bay xinh bị bay mất lên trời rồi. Bạn nhỏ cảm thấy sao?', right: 'sad', rightLbl: 'Buồn bã', wrong: 'happy', wrongLbl: 'Vui vẻ', prop: 'balloon' },
      { q: 'Hộp quà bất ngờ bật ra chú Thỏ Mây Bông! Bé thấy thế nào?', right: 'surprised', rightLbl: 'Ngạc nhiên', wrong: 'angry', wrongLbl: 'Tức giận', prop: 'cloud-bunny' },
      { q: 'Có bạn giật đồ chơi không xin phép. Bạn nhỏ lúc đó hơi thấy sao?', right: 'angry', rightLbl: 'Bực mình', wrong: 'happy', wrongLbl: 'Vui vẻ', prop: 'robot' },
      { q: 'Cô Trang tặng bé Phiếu Bé Ngoan 3 bông hoa! Bé cười thế nào?', right: 'happy', rightLbl: 'Hạnh phúc', wrong: 'angry', wrongLbl: 'Bực mình', prop: 'crown' },
    ]);
    return scenarios.map((sc) => {
      const pair = buildTwoChoice(
        { visual: renderIconSvg(sc.right, 84), label: sc.rightLbl, speak: sc.rightLbl },
        { visual: renderIconSvg(sc.wrong, 84), label: sc.wrongLbl, speak: sc.wrongLbl },
        pickDistinctItems(Object.keys(EMOTION_LABELS), [sc.right, sc.wrong], 2).map((k) => ({ visual: renderIconSvg(k, 84), label: EMOTION_LABELS[k], speak: EMOTION_LABELS[k] }))
      );
      return {
        prompt: sc.q,
        speakPrompt: sc.q,
        hint: `Bé nghĩ xem gương mặt ${sc.rightLbl} trông như thế nào nhé!`,
        correctExplain: `Đúng rồi! Đó là cảm xúc ${sc.rightLbl}. Bé thật biết quan tâm cảm xúc!`,
        questionHtml: `<div class="garden-arena" style="gap:12px;">${renderIconSvg(sc.prop, 66)}<div style="font-weight:800;font-size:1.05rem;color:#334155;max-width:300px;text-align:left;">${sc.q}</div></div>`,
        ...pair,
      };
    });
  }

  if (mode === 'music_pitch') {
    const rounds = [];
    for (let i = 0; i < 5; i++) {
      const isHigh = i % 2 === 0 ? Math.random() < 0.65 : Math.random() < 0.35;
      const pair = buildTwoChoice(
        {
          visual: renderIconSvg(isHigh ? 'bird' : 'drum', 82),
          label: isHigh ? 'Nốt CAO (Chim hót)' : 'Nốt TRẦM (Trống gấu)',
          speak: isHigh ? 'nốt cao chim hót' : 'nốt trầm trống gấu',
        },
        {
          visual: renderIconSvg(isHigh ? 'drum' : 'bird', 82),
          label: isHigh ? 'Nốt TRẦM (Trống gấu)' : 'Nốt CAO (Chim hót)',
          speak: isHigh ? 'nốt trầm trống gấu' : 'nốt cao chim hót',
        }
      );
      rounds.push({
        prompt: `Lắng nghe âm thanh! Đây là Nốt CAO thanh hay Nốt TRẦM ấm?`,
        speakPrompt: `Bé lắng tai nghe Robot đánh nốt nhạc rồi chọn nốt cao như chim hót hay nốt trầm như tiếng trống nhé!`,
        hint: `Bấm nút "Nghe lại nốt nhạc" nhé — âm thanh này là ${isHigh ? 'nốt cao lảnh lót' : 'nốt trầm ồm ấm'} đó!`,
        correctExplain: `Tai bé thính quá! Đây đúng là ${isHigh ? 'nốt CAO thanh thoát' : 'nốt TRẦM ấm áp'}!`,
        renderQuestion: (stageEl, roundToken) => {
          const tokenStr = String(roundToken ?? '');
          stageEl.innerHTML = `<div class="garden-arena" style="gap:14px;">
            ${renderIconSvg('robot', 62)}
            <button type="button" class="btn btn-sun btn-sm" id="replay-pitch-btn">🎵 Nghe lại nốt nhạc</button>
          </div>`;
          const playNow = () => {
            if (typeof sound.playPitchNote === 'function') sound.playPitchNote(isHigh);
          };
          setTimeout(() => {
            if (stageEl.isConnected && (!tokenStr || stageEl.dataset.roundToken === tokenStr)) playNow();
          }, 650);
          const btn = stageEl.querySelector('#replay-pitch-btn');
          if (btn) btn.addEventListener('click', playNow);
        },
        ...pair,
      });
    }
    return rounds;
  }

  // flash_memory OR pair_memory
  const mascots = ['hero-flash', 'hero-ice', 'hero-astro', 'hero-eco', 'capybara', 'cloud-bunny', 'astro-cat', 'dino', 'unicorn', 'robot'];
  const rounds = [];
  for (let i = 0; i < 5; i++) {
    if (mode === 'pair_memory') {
      const [m1, m2, m3, m4] = shuffle(mascots).slice(0, 4);
      const pairHtml = (a, b) => `<div style="display:flex;gap:8px;align-items:center;justify-content:center;">${renderIconSvg(a, 58)}${renderIconSvg(b, 58)}</div>`;
      const pair = buildTwoChoice(
        { visual: pairHtml(m1, m2), label: `${ITEM_NAMES[m1]} & ${ITEM_NAMES[m2]}`, speak: 'cặp bạn giống vừa rồi' },
        { visual: pairHtml(m1, m3), label: `${ITEM_NAMES[m1]} & ${ITEM_NAMES[m3]}`, speak: 'cặp bạn kia' },
        [
          { visual: pairHtml(m2, m3), label: `${ITEM_NAMES[m2]} & ${ITEM_NAMES[m3]}`, speak: 'cặp bạn khác' },
          { visual: pairHtml(m3, m4), label: `${ITEM_NAMES[m3]} & ${ITEM_NAMES[m4]}`, speak: 'cặp bạn khác' },
        ]
      );
      rounds.push({
        prompt: `Ghi nhớ 2 siêu nhân vừa xuất hiện trong 3 giây nhé!`,
        speakPrompt: `Bé nhìn thật nhanh hai bạn vừa xuất hiện rồi nhớ xem đó là cặp đôi nào nhé!`,
        hint: `Bé có thể bấm nút Xem Lại một chút để nhớ hai bạn nha!`,
        correctExplain: `Trí nhớ siêu phàm! Đúng là cặp đôi ${ITEM_NAMES[m1]} và ${ITEM_NAMES[m2]}!`,
        unlockDelayMs: 3450,
        renderQuestion: (stageEl, roundToken) => {
          const tokenStr = String(roundToken ?? '');
          let hideTimer = null;
          const isAlive = () => stageEl.isConnected && (!tokenStr || stageEl.dataset.roundToken === tokenStr);
          const showOpen = () => {
            if (!isAlive()) return;
            if (hideTimer) clearTimeout(hideTimer);
            stageEl.innerHTML = `<div class="garden-arena" style="gap:12px;">
              ${renderIconSvg(m1, 68)}${renderIconSvg(m2, 68)}
              <span class="pill pill-sun">👀 Nhớ trong 3 giây...</span>
            </div>`;
            hideTimer = setTimeout(() => {
              if (!isAlive()) return;
              stageEl.innerHTML = `<div class="garden-arena" style="gap:12px;">
                ${emojiBadge('🎩', '#F5F3FF', '#C4B5FD')}
                <div>
                  <div style="font-weight:900;color:#6D28D9;">Hai bạn nào vừa trốn vào mũ ảo thuật?</div>
                  <button type="button" class="btn btn-ghost btn-sm" id="peek-mem-btn" style="margin-top:6px;">👀 Xem lại nhanh</button>
                </div>
              </div>`;
              stageEl.querySelector('#peek-mem-btn')?.addEventListener('click', showOpen);
            }, 3400);
          };
          showOpen();
        },
        ...pair,
      });
    } else {
      const [target, wrong] = shuffle(mascots).slice(0, 2);
      const pair = buildTwoChoice(
        { visual: renderIconSvg(target, 80), label: ITEM_NAMES[target] || 'Bạn này', speak: ITEM_NAMES[target] || 'bạn này' },
        { visual: renderIconSvg(wrong, 80), label: ITEM_NAMES[wrong] || 'Bạn kia', speak: ITEM_NAMES[wrong] || 'bạn kia' },
        pickDistinctItems(mascots, [target, wrong], 2).map((k) => ({ visual: renderIconSvg(k, 80), label: ITEM_NAMES[k] || 'Bạn nhỏ', speak: ITEM_NAMES[k] || 'bạn nhỏ' }))
      );
      rounds.push({
        prompt: `Trí nhớ siêu tốc! Bạn nào vừa trốn sau tấm rèm phép thuật nhỉ?`,
        speakPrompt: `Ú òa! Bé nhìn thật kỹ bạn nhỏ đang xuất hiện rồi nhớ xem ai vừa trốn sau rèm nhé!`,
        hint: `Bé vừa thấy ${ITEM_NAMES[target]} đó, nghiêng đầu chọn bạn ấy nhé!`,
        correctExplain: `Ú òa! Chính xác là ${ITEM_NAMES[target]}! Bé nhớ siêu quá!`,
        unlockDelayMs: 3250,
        renderQuestion: (stageEl, roundToken) => {
          const tokenStr = String(roundToken ?? '');
          let hideTimer = null;
          const isAlive = () => stageEl.isConnected && (!tokenStr || stageEl.dataset.roundToken === tokenStr);
          const showOpen = () => {
            if (!isAlive()) return;
            if (hideTimer) clearTimeout(hideTimer);
            stageEl.innerHTML = `<div class="garden-arena" style="gap:12px;">
              ${renderIconSvg(target, 78)}
              <span class="pill pill-pink">👀 Nhìn nhanh 3 giây!</span>
            </div>`;
            hideTimer = setTimeout(() => {
              if (!isAlive()) return;
              stageEl.innerHTML = `<div class="garden-arena" style="gap:12px;">
                ${emojiBadge('✨', '#FFF1F2', '#FDA4AF')}
                <div>
                  <div style="font-weight:900;color:#BE185D;">Ai vừa trốn mất tiêu rồi nhỉ?</div>
                  <button type="button" class="btn btn-ghost btn-sm" id="peek-mem-btn" style="margin-top:6px;">👀 Xem lại 3 giây</button>
                </div>
              </div>`;
              stageEl.querySelector('#peek-mem-btn')?.addEventListener('click', showOpen);
            }, 3200);
          };
          showOpen();
        },
        ...pair,
      });
    }
  }
  return rounds;
}

/* =========================================================================
   10. TEMPLATE: visual_quiz (32 curated preschool worlds — 5+ fresh items each!)
   ========================================================================= */
const QUIZ_PACKS = {
  hero_capes: [
    { q: 'Siêu Nhân Tia Chớp Đỏ chọn áo choàng màu gì cho hợp bộ?', show: { icon: 'hero-flash' }, r: { v: { swatch: '#EF4444' }, l: 'Áo choàng Đỏ' }, w: { v: { swatch: '#22C55E' }, l: 'Áo choàng Xanh Lá' } },
    { q: 'Siêu Nhân Băng Giá Xanh chọn áo choàng màu nào nhỉ?', show: { icon: 'hero-ice' }, r: { v: { swatch: '#38BDF8' }, l: 'Áo choàng Xanh Băng' }, w: { v: { swatch: '#F59E0B' }, l: 'Áo choàng Cam' } },
    { q: 'Siêu Nhân Vũ Trụ Tím chọn áo choàng màu gì?', show: { icon: 'hero-astro' }, r: { v: { swatch: '#8B5CF6' }, l: 'Áo choàng Tím Sao' }, w: { v: { swatch: '#EF4444' }, l: 'Áo choàng Đỏ' } },
    { q: 'Siêu Nhân Rừng Xanh mặc áo choàng màu gì cho hợp lá cây?', show: { icon: 'hero-eco' }, r: { v: { swatch: '#10B981' }, l: 'Áo choàng Xanh Lá' }, w: { v: { swatch: '#EC4899' }, l: 'Áo choàng Hồng' } },
    { q: 'Capybara Cam thích đội quả gì màu cam trên đầu nhất?', show: { icon: 'capybara' }, r: { v: { icon: 'orange' }, l: 'Quả Cam xinh' }, w: { v: { icon: 'broccoli' }, l: 'Bông cải xanh' } },
  ],
  hero_powers: [
    { q: 'Siêu Nhân Tia Chớp có sức mạnh gì nổi tiếng nhất?', show: { icon: 'hero-flash' }, r: { v: { icon: 'lightning' }, l: 'Tia Chớp Sáng' }, w: { v: { icon: 'snow' }, l: 'Bông Tuyết' } },
    { q: 'Siêu Nhân Băng Giá điều khiển phép thuật gì?', show: { icon: 'hero-ice' }, r: { v: { icon: 'snow' }, l: 'Băng Tuyết Lạnh' }, w: { v: { icon: 'leaf' }, l: 'Chiếc Lá Xanh' } },
    { q: 'Siêu Nhân Rừng Xanh bảo vệ điều gì trên Trái Đất?', show: { icon: 'hero-eco' }, r: { v: { icon: 'leaf' }, l: 'Cây Xanh & Rừng' }, w: { v: { icon: 'rocket' }, l: 'Tên Lửa Vũ Trụ' } },
    { q: 'Siêu Nhân Vũ Trụ bay lên bầu trời bằng phương tiện gì?', show: { icon: 'hero-astro' }, r: { v: { icon: 'rocket' }, l: 'Tên Lửa Bay Cao' }, w: { v: { icon: 'boat' }, l: 'Thuyền Buồm' } },
    { q: 'Bác sĩ Siêu Nhân mang dụng cụ nào giúp mọi người khỏe mạnh?', show: { icon: 'doctor' }, r: { v: { icon: 'heart' }, l: 'Trái Tim Sức Khỏe' }, w: { v: { icon: 'drum' }, l: 'Cái Trống' } },
  ],
  fast_slow: [
    { q: 'Giữa Tên Lửa và Thuyền Buồm, phương tiện nào bay NHANH HƠN?', show: { icon: 'hero-flash' }, r: { v: { icon: 'rocket' }, l: 'Tên Lửa (Siêu nhanh)' }, w: { v: { icon: 'boat' }, l: 'Thuyền Buồm' } },
    { q: 'Giữa Máy Bay và Xe Đạp, phương tiện nào đi NHANH HƠN?', show: { icon: 'hero-flash' }, r: { v: { icon: 'plane' }, l: 'Máy Bay' }, w: { v: { emoji: '🚲' }, l: 'Xe Đạp' } },
    { q: 'Giữa Thỏ và Rùa, bạn nào chạy NHANH HƠN?', show: { icon: 'cloud-bunny' }, r: { v: { icon: 'bunny' }, l: 'Bạn Thỏ' }, w: { v: { emoji: '🐢' }, l: 'Bạn Rùa' } },
    { q: 'Giữa Ốc Sên và Ô Tô, ai đi CHẬM HƠN nhỉ?', show: { icon: 'capybara' }, r: { v: { emoji: '🐌' }, l: 'Bạn Ốc Sên (Chậm)' }, w: { v: { icon: 'car' }, l: 'Xe Ô Tô' } },
    { q: 'Siêu Nhân Tia Chớp chạy nhanh như gió, còn bạn nào đi thong thả chậm rãi?', show: { icon: 'hero-flash' }, r: { v: { emoji: '🐢' }, l: 'Rùa đi chậm' }, w: { v: { icon: 'rocket' }, l: 'Tên lửa bay vút' } },
  ],
  basic_colors: [
    { q: 'Bé 2 tuổi tìm giúp Cô Trang MÀU ĐỎ rực rỡ nhé!', show: { icon: 'apple' }, r: { v: { swatch: '#EF4444' }, l: 'Màu Đỏ' }, w: { v: { swatch: '#3B82F6' }, l: 'Màu Xanh Dương' } },
    { q: 'Mặt Trời tỏa nắng có MÀU VÀNG tươi! Đâu là Màu Vàng?', show: { icon: 'sun' }, r: { v: { swatch: '#FACC15' }, l: 'Màu Vàng' }, w: { v: { swatch: '#A855F7' }, l: 'Màu Tím' } },
    { q: 'Chiếc lá cây có MÀU XANH LÁ! Bé chọn Màu Xanh Lá nhé!', show: { icon: 'leaf' }, r: { v: { swatch: '#22C55E' }, l: 'Màu Xanh Lá' }, w: { v: { swatch: '#EF4444' }, l: 'Màu Đỏ' } },
    { q: 'Bầu trời và giọt nước có MÀU XANH DƯƠNG! Đâu là Xanh Dương?', show: { icon: 'water' }, r: { v: { swatch: '#2E9BFF' }, l: 'Màu Xanh Dương' }, w: { v: { swatch: '#FACC15' }, l: 'Màu Vàng' } },
    { q: 'Chùm nho chín mọng có MÀU TÍM! Bé chọn Màu Tím nào!', show: { icon: 'grape' }, r: { v: { swatch: '#9333EA' }, l: 'Màu Tím' }, w: { v: { swatch: '#22C55E' }, l: 'Màu Xanh Lá' } },
  ],
  color_mixing: [
    { q: 'Pha Màu ĐỎ + Màu VÀNG tạo thành màu gì diệu kỳ?', show: { html: `${colorSwatch('#EF4444', '#B91C1C', 52)}<span style="font-size:1.8rem;font-weight:900;">+</span>${colorSwatch('#FACC15', '#CA8A04', 52)}` }, r: { v: { swatch: '#FB923C' }, l: 'Màu Cam' }, w: { v: { swatch: '#3B82F6' }, l: 'Màu Xanh Dương' } },
    { q: 'Pha Màu XANH DƯƠNG + Màu VÀNG ra màu gì nhỉ?', show: { html: `${colorSwatch('#3B82F6', '#1D4ED8', 52)}<span style="font-size:1.8rem;font-weight:900;">+</span>${colorSwatch('#FACC15', '#CA8A04', 52)}` }, r: { v: { swatch: '#22C55E' }, l: 'Màu Xanh Lá' }, w: { v: { swatch: '#EF4444' }, l: 'Màu Đỏ' } },
    { q: 'Pha Màu ĐỎ + Màu XANH DƯƠNG biến thành màu nào?', show: { html: `${colorSwatch('#EF4444', '#B91C1C', 52)}<span style="font-size:1.8rem;font-weight:900;">+</span>${colorSwatch('#3B82F6', '#1D4ED8', 52)}` }, r: { v: { swatch: '#9333EA' }, l: 'Màu Tím' }, w: { v: { swatch: '#FACC15' }, l: 'Màu Vàng' } },
    { q: 'Pha Màu ĐỎ + Màu TRẮNG tạo thành màu gì ngọt ngào?', show: { html: `${colorSwatch('#EF4444', '#B91C1C', 52)}<span style="font-size:1.8rem;font-weight:900;">+</span>${colorSwatch('#FFFFFF', '#94A3B8', 52)}` }, r: { v: { swatch: '#F472B6' }, l: 'Màu Hồng' }, w: { v: { swatch: '#22C55E' }, l: 'Màu Xanh Lá' } },
    { q: 'Cầu vồng có rất nhiều màu sắc tươi đẹp, bé chọn Cầu Vồng nhé!', show: { icon: 'unicorn' }, r: { v: { icon: 'rainbow' }, l: 'Cầu Vồng Rực Rỡ' }, w: { v: { icon: 'cloud' }, l: 'Mây Trắng' } },
  ],
  fruits_veggies: [
    { q: 'Trong hai hình dưới đây, đâu là HOA QUẢ ngọt ngon?', show: { icon: 'capybara' }, r: { v: { icon: 'watermelon' }, l: 'Quả Dưa Hấu' }, w: { v: { icon: 'broccoli' }, l: 'Rau Bông Cải' } },
    { q: 'Đâu là RAU CỦ giàu vitamin cho mắt sáng?', show: { icon: 'bunny' }, r: { v: { icon: 'carrot' }, l: 'Củ Cà Rốt' }, w: { v: { icon: 'banana' }, l: 'Quả Chuối' } },
    { q: 'Chọn giúp Cô Trang QUẢ DÂU TÂY đỏ mọng nhé!', show: { icon: 'cloud-bunny' }, r: { v: { icon: 'strawberry' }, l: 'Quả Dâu Tây' }, w: { v: { icon: 'broccoli' }, l: 'Bông Cải Xanh' } },
    { q: 'Quả nào có vỏ vàng cong cong, bạn Khỉ rất thích ăn?', show: { icon: 'bear' }, r: { v: { icon: 'banana' }, l: 'Quả Chuối' }, w: { v: { icon: 'carrot' }, l: 'Củ Cà Rốt' } },
    { q: 'Chọn loại RAU XANH giúp bé cao lớn khỏe mạnh nhé!', show: { icon: 'hero-eco' }, r: { v: { icon: 'broccoli' }, l: 'Bông Cải Xanh' }, w: { v: { icon: 'candy' }, l: 'Viên Kẹo' } },
  ],
  vehicles: [
    { q: 'Phương tiện nào bay cao trên BẦU TRỜI?', show: { icon: 'cloud' }, r: { v: { icon: 'plane' }, l: 'Máy Bay' }, w: { v: { icon: 'car' }, l: 'Xe Ô Tô' } },
    { q: 'Phương tiện nào chạy trên MẶT NƯỚC biển khơi?', show: { icon: 'water' }, r: { v: { icon: 'boat' }, l: 'Thuyền Buồm' }, w: { v: { icon: 'train' }, l: 'Tàu Hỏa' } },
    { q: 'Phương tiện nào có bánh chạy trên ĐƯỜNG BỘ?', show: { icon: 'hero-flash' }, r: { v: { icon: 'car' }, l: 'Xe Ô Tô' }, w: { v: { icon: 'plane' }, l: 'Máy Bay' } },
    { q: 'Xe nào đến giúp dập tắt đám cháy thật nhanh?', show: { icon: 'firefighter' }, r: { v: { icon: 'fire-truck' }, l: 'Xe Cứu Hỏa' }, w: { v: { icon: 'boat' }, l: 'Thuyền Buồm' } },
    { q: 'Tàu gì chạy xình xịch trên đường ray sắt?', show: { icon: 'bear' }, r: { v: { icon: 'train' }, l: 'Tàu Hỏa' }, w: { v: { icon: 'rocket' }, l: 'Tên Lửa' } },
  ],
  home_objects: [
    { q: 'Buổi tối bé nằm lên đồ vật nào để ngủ ngon giấc?', show: { icon: 'moon' }, r: { v: { icon: 'bed' }, l: 'Chiếc Giường Êm' }, w: { v: { icon: 'car' }, l: 'Xe Ô Tô' } },
    { q: 'Đồ vật nào giúp bé chải răng trắng sạch mỗi sáng tối?', show: { icon: 'happy' }, r: { v: { icon: 'toothbrush' }, l: 'Bàn Chải Đánh Răng' }, w: { v: { icon: 'broom' }, l: 'Cái Chổi' } },
    { q: 'Bé mở đồ vật nào để đọc truyện tranh cùng bố mẹ?', show: { icon: 'owl' }, r: { v: { icon: 'book' }, l: 'Quyển Sách Truyện' }, w: { v: { icon: 'drum' }, l: 'Cái Trống' } },
    { q: 'Khi sàn nhà có rác vụn, bé dùng gì để quét sạch?', show: { icon: 'bear' }, r: { v: { icon: 'broom' }, l: 'Cái Chổi Quét Nhà' }, w: { v: { icon: 'toothbrush' }, l: 'Bàn Chải Răng' } },
    { q: 'Trời mưa rơi tí tách, ra ngoài bé nhớ mang theo gì?', show: { icon: 'rain' }, r: { v: { icon: 'umbrella' }, l: 'Chiếc Ô Che Mưa' }, w: { v: { icon: 'bed' }, l: 'Chiếc Giường' } },
  ],
  weather: [
    { q: 'Trời nắng ấm rực rỡ có bạn nào tỏa sáng trên bầu trời?', show: { icon: 'hero-ice' }, r: { v: { icon: 'sun' }, l: 'Ông Mặt Trời' }, w: { v: { icon: 'snow' }, l: 'Bông Tuyết' } },
    { q: 'Khi trời có giọt nước rơi tí tách là thời tiết gì?', show: { icon: 'umbrella' }, r: { v: { icon: 'rain' }, l: 'Trời Mưa' }, w: { v: { icon: 'sun' }, l: 'Trời Nắng' } },
    { q: 'Sau cơn mưa trời lại sáng, dải 7 màu cong cong xuất hiện là gì?', show: { icon: 'unicorn' }, r: { v: { icon: 'rainbow' }, l: 'Cầu Vồng 7 Sắc' }, w: { v: { icon: 'moon' }, l: 'Mặt Trăng' } },
    { q: 'Mùa đông rất lạnh, những bông trắng muốt rơi xuống là gì?', show: { icon: 'coat' }, r: { v: { icon: 'snow' }, l: 'Tuyết Rơi' }, w: { v: { icon: 'sun' }, l: 'Nắng Nóng' } },
    { q: 'Ban đêm tối trời, ai tỏa sáng dịu êm cùng các ngôi sao?', show: { icon: 'star_gold' }, r: { v: { icon: 'moon' }, l: 'Chị Mặt Trăng' }, w: { v: { icon: 'sun' }, l: 'Ông Mặt Trời' } },
  ],
  instruments: [
    { q: 'Nhạc cụ nào có phím trắng đen, bé bấm tay kêu tinh tang?', show: { icon: 'astro-cat' }, r: { v: { icon: 'piano' }, l: 'Đàn Piano' }, w: { v: { icon: 'drum' }, l: 'Cái Trống' } },
    { q: 'Nhạc cụ nào bé gõ dùi kêu TÙNG TÙNG TÙNG thật vui?', show: { icon: 'bear' }, r: { v: { icon: 'drum' }, l: 'Cái Trống' }, w: { v: { icon: 'guitar' }, l: 'Đàn Guitar' } },
    { q: 'Nhạc cụ nào có dây để gảy kêu bập bùng du dương?', show: { icon: 'cloud-bunny' }, r: { v: { icon: 'guitar' }, l: 'Đàn Guitar' }, w: { v: { icon: 'piano' }, l: 'Đàn Piano' } },
    { q: 'Cô Trang chơi bản nhạc êm ái bằng phím đàn trắng đen nào?', show: { icon: 'unicorn' }, r: { v: { icon: 'piano' }, l: 'Đàn Piano' }, w: { v: { icon: 'drum' }, l: 'Trống Lắc' } },
    { q: 'Đoàn múa lân Trung Thu luôn vang lên tiếng nhạc cụ nào?', show: { icon: 'lion' }, r: { v: { icon: 'drum' }, l: 'Trống Hội Tùng Tùng' }, w: { v: { icon: 'guitar' }, l: 'Đàn Guitar' } },
  ],
  jobs: [
    { q: 'Khi bé bị ốm hoặc sốt, ai sẽ khám bệnh giúp bé mau khỏe?', show: { icon: 'heart' }, r: { v: { icon: 'doctor' }, l: 'Bác Sĩ' }, w: { v: { icon: 'firefighter' }, l: 'Lính Cứu Hỏa' } },
    { q: 'Ai dũng cảm lái xe đỏ đi dập tắt đám cháy bảo vệ mọi người?', show: { icon: 'fire-truck' }, r: { v: { icon: 'firefighter' }, l: 'Chú Lính Cứu Hỏa' }, w: { v: { icon: 'doctor' }, l: 'Bác Sĩ' } },
    { q: 'Ai bay lên vũ trụ khám phá các ngôi sao lấp lánh?', show: { icon: 'rocket' }, r: { v: { icon: 'hero-astro' }, l: 'Phi Hành Gia' }, w: { v: { icon: 'doctor' }, l: 'Bác Sĩ' } },
    { q: 'Ai trồng cây xanh và bảo vệ khu rừng thiên nhiên tươi đẹp?', show: { icon: 'leaf' }, r: { v: { icon: 'hero-eco' }, l: 'Người Bảo Vệ Rừng' }, w: { v: { icon: 'firefighter' }, l: 'Lính Cứu Hỏa' } },
    { q: 'Chú Lính Cứu Hỏa lái chiếc xe nào đi làm nhiệm vụ?', show: { icon: 'firefighter' }, r: { v: { icon: 'fire-truck' }, l: 'Xe Cứu Hỏa' }, w: { v: { icon: 'boat' }, l: 'Thuyền Buồm' } },
  ],
  land_water: [
    { q: 'Bạn nào sống dưới NƯỚC biển và bơi lội cực giỏi?', show: { icon: 'water' }, r: { v: { icon: 'whale' }, l: 'Cá Voi Xanh' }, w: { v: { icon: 'lion' }, l: 'Sư Tử' } },
    { q: 'Bạn nào sống trên CẠN và chạy nhảy trên đồng cỏ?', show: { icon: 'leaf' }, r: { v: { icon: 'elephant' }, l: 'Chú Voi' }, w: { v: { icon: 'fish' }, l: 'Chú Cá Vàng' } },
    { q: 'Trong hai bạn sau, bạn nào thở và bơi dưới NƯỚC?', show: { icon: 'water' }, r: { v: { icon: 'fish' }, l: 'Chú Cá Vàng' }, w: { v: { icon: 'cow' }, l: 'Bò Sữa' } },
    { q: 'Bạn nào đi bằng 4 chân trên CẠN trong rừng xanh?', show: { icon: 'leaf' }, r: { v: { icon: 'bear' }, l: 'Bạn Gấu Nâu' }, w: { v: { icon: 'whale' }, l: 'Cá Voi' } },
    { q: 'Bạn nào thích ngâm mình bơi lội dưới nước mát?', show: { icon: 'water' }, r: { v: { icon: 'duck' }, l: 'Chú Vịt Vàng' }, w: { v: { icon: 'cat' }, l: 'Mèo Cam' } },
  ],
  animal_sounds: [
    { q: 'Bạn nào kêu "MEO MEO" thật dễ thương nhỉ?', show: { emoji: '💬' }, r: { v: { icon: 'cat' }, l: 'Bạn Mèo (Meo meo)' }, w: { v: { icon: 'dog' }, l: 'Bạn Chó' } },
    { q: 'Bạn nào sủa "GÂU GÂU" canh nhà giúp bé?', show: { emoji: '💬' }, r: { v: { icon: 'dog' }, l: 'Bạn Chó (Gâu gâu)' }, w: { v: { icon: 'duck' }, l: 'Bạn Vịt' } },
    { q: 'Bạn nào kêu "CẠP CẠP" khi bơi dưới ao?', show: { emoji: '💬' }, r: { v: { icon: 'duck' }, l: 'Bạn Vịt (Cạp cạp)' }, w: { v: { icon: 'cow' }, l: 'Bạn Bò' } },
    { q: 'Bạn nào kêu "ÙM BÒ" trên đồng cỏ xanh?', show: { emoji: '💬' }, r: { v: { icon: 'cow' }, l: 'Bạn Bò (Ùm bò)' }, w: { v: { icon: 'frog' }, l: 'Bạn Ếch' } },
    { q: 'Bạn nào kêu "ỘP ỘP" sau cơn mưa rào?', show: { emoji: '💬' }, r: { v: { icon: 'frog' }, l: 'Bạn Ếch (Ộp ộp)' }, w: { v: { icon: 'cat' }, l: 'Bạn Mèo' } },
  ],
  animal_food: [
    { q: 'Bạn Thỏ Ngọc thích ăn món gì nhất nhỉ?', show: { icon: 'bunny' }, r: { v: { icon: 'carrot' }, l: 'Củ Cà Rốt giòn' }, w: { v: { icon: 'fish' }, l: 'Con Cá' } },
    { q: 'Bạn Mèo Cam rất mê món ăn nào dưới đây?', show: { icon: 'cat' }, r: { v: { icon: 'fish' }, l: 'Chú Cá tươi' }, w: { v: { icon: 'carrot' }, l: 'Củ Cà Rốt' } },
    { q: 'Chú Ong Vàng bay đi tìm gì để làm mật ngọt?', show: { icon: 'bee' }, r: { v: { icon: 'rose' }, l: 'Bông Hoa thơm' }, w: { v: { icon: 'milk' }, l: 'Hộp Sữa' } },
    { q: 'Bạn Bò Sữa ăn gì trên cánh đồng xanh rì?', show: { icon: 'cow' }, r: { v: { icon: 'leaf' }, l: 'Cỏ & Lá xanh' }, w: { v: { icon: 'candy' }, l: 'Kẹo Ngọt' } },
    { q: 'Bạn Capybara Cam thích ăn hoa quả nào lắm đó?', show: { icon: 'capybara' }, r: { v: { icon: 'orange' }, l: 'Quả Cam mọng' }, w: { v: { icon: 'plug' }, l: 'Ổ Cắm Điện' } },
  ],
  fly_swim: [
    { q: 'Bạn nào có đôi cánh BIẾT BAY trên bầu trời?', show: { icon: 'cloud' }, r: { v: { icon: 'bird' }, l: 'Chú Chim Xanh' }, w: { v: { icon: 'fish' }, l: 'Chú Cá Vàng' } },
    { q: 'Bạn nào có vây BIẾT BƠI dưới làn nước trong?', show: { icon: 'water' }, r: { v: { icon: 'fish' }, l: 'Chú Cá Vàng' }, w: { v: { icon: 'butterfly' }, l: 'Bướm Xanh' } },
    { q: 'Bạn côn trùng nào có cánh bay lượn quanh vườn hoa?', show: { icon: 'rose' }, r: { v: { icon: 'butterfly' }, l: 'Bướm Xanh' }, w: { v: { icon: 'whale' }, l: 'Cá Voi' } },
    { q: 'Ai bơi vẫy đuôi cực giỏi giữa đại dương bao la?', show: { icon: 'water' }, r: { v: { icon: 'whale' }, l: 'Cá Voi Xanh' }, w: { v: { icon: 'bee' }, l: 'Ong Vàng' } },
    { q: 'Ai vỗ cánh bay đi hút mật hoa mỗi sáng?', show: { icon: 'sun' }, r: { v: { icon: 'bee' }, l: 'Ong Vàng' }, w: { v: { icon: 'elephant' }, l: 'Chú Voi' } },
  ],
  animal_families: [
    { q: 'Quả trứng nở ra bé con nào xinh xắn vàng ươm?', show: { icon: 'egg' }, r: { v: { icon: 'chick' }, l: 'Gà Con vàng' }, w: { v: { icon: 'cat' }, l: 'Mèo Con' } },
    { q: 'Bé Bê Con cần tìm mẹ nào trên nông trại?', show: { icon: 'milk' }, r: { v: { icon: 'cow' }, l: 'Mẹ Bò Sữa' }, w: { v: { icon: 'duck' }, l: 'Mẹ Vịt' } },
    { q: 'Chú Mèo Con kêu meo meo đi tìm ai?', show: { icon: 'astro-cat' }, r: { v: { icon: 'cat' }, l: 'Mẹ Mèo Cam' }, w: { v: { icon: 'dog' }, l: 'Chú Chó' } },
    { q: 'Chú Chim Non nằm trong tổ chờ mẹ nào mang mồi về?', show: { icon: 'nest' }, r: { v: { icon: 'bird' }, l: 'Mẹ Chim Xanh' }, w: { v: { icon: 'fish' }, l: 'Chú Cá' } },
    { q: 'Bạn Cún Con vẫy đuôi chạy về phía mẹ nào nhỉ?', show: { icon: 'heart' }, r: { v: { icon: 'dog' }, l: 'Mẹ Chó' }, w: { v: { icon: 'lion' }, l: 'Sư Tử' } },
  ],
  animal_legs: [
    { q: 'Chú Vịt Vàng có mấy cái chân để đi lạch bạch?', show: { icon: 'duck' }, r: { v: { text: '2', color: '#D97706', bg: '#FEF3C7', border: '#FCD34D' }, l: '2 chân' }, w: { v: { text: '4', color: '#2563EB', bg: '#EFF6FF', border: '#93C5FD' }, l: '4 chân' } },
    { q: 'Bạn Mèo Cam chạy bằng mấy cái chân?', show: { icon: 'cat' }, r: { v: { text: '4', color: '#EA580C', bg: '#FFF7ED', border: '#FDBA74' }, l: '4 chân' }, w: { v: { text: '2', color: '#7C3AED', bg: '#F5F3FF', border: '#C4B5FD' }, l: '2 chân' } },
    { q: 'Chú Cá Vàng bơi dưới nước có chân không nhỉ?', show: { icon: 'fish' }, r: { v: { text: '0', color: '#0284C7', bg: '#E0F2FE', border: '#7DD3FC' }, l: '0 chân (bơi bằng vây)' }, w: { v: { text: '4', color: '#E11D48', bg: '#FFF1F2', border: '#FDA4AF' }, l: '4 chân' } },
    { q: 'Chú Chim Xanh đậu trên cành cây bằng mấy chân?', show: { icon: 'bird' }, r: { v: { text: '2', color: '#059669', bg: '#ECFDF5', border: '#6EE7B7' }, l: '2 chân' }, w: { v: { text: '0', color: '#64748B', bg: '#F1F5F9', border: '#CBD5E1' }, l: '0 chân' } },
    { q: 'Bạn Voi to lớn bước đi bằng mấy cái chân vững chắc?', show: { icon: 'elephant' }, r: { v: { text: '4', color: '#475569', bg: '#F1F5F9', border: '#94A3B8' }, l: '4 chân' }, w: { v: { text: '2', color: '#DB2777', bg: '#FDF2F8', border: '#F9A8D4' }, l: '2 chân' } },
  ],
  farm_jungle: [
    { q: 'Bạn nào sống trong NÔNG TRẠI gần gũi với nhà bé?', show: { emoji: '🏡' }, r: { v: { icon: 'cow' }, l: 'Bạn Bò Sữa' }, w: { v: { icon: 'lion' }, l: 'Sư Tử rừng xanh' } },
    { q: 'Bạn nào là chúa tể sống ở RỪNG XANH hoang dã?', show: { emoji: '🌴' }, r: { v: { icon: 'lion' }, l: 'Sư Tử' }, w: { v: { icon: 'duck' }, l: 'Vịt Nông Trại' } },
    { q: 'Bạn nào sống ở NÔNG TRẠI đẻ trứng mỗi ngày?', show: { icon: 'egg' }, r: { v: { icon: 'chick' }, l: 'Gà Nông Trại' }, w: { v: { icon: 'elephant' }, l: 'Voi Rừng' } },
    { q: 'Bạn nào có chiếc vòi dài sống ở RỪNG RẬM?', show: { emoji: '🌴' }, r: { v: { icon: 'elephant' }, l: 'Chú Voi Rừng' }, w: { v: { icon: 'dog' }, l: 'Chú Chó Nhà' } },
    { q: 'Bạn nào thời tiền sử sống trong công viên RỪNG CỔ ĐẠI?', show: { icon: 'leaf' }, r: { v: { icon: 'dino' }, l: 'Khủng Long' }, w: { v: { icon: 'cat' }, l: 'Mèo Nhà' } },
  ],
  animal_size: [
    { q: 'Giữa Chú Voi và Chuột Nhắt, bạn nào TO KHỔNG LỒ hơn?', show: { icon: 'capybara' }, r: { v: { icon: 'elephant' }, l: 'Chú Voi (Khổng lồ)' }, w: { v: { icon: 'mouse' }, l: 'Chuột Nhắt' } },
    { q: 'Giữa Cá Voi và Cá Vàng, bạn nào NHỎ TÍ HON hơn?', show: { icon: 'water' }, r: { v: { icon: 'fish' }, l: 'Cá Vàng (Nhỏ xinh)' }, w: { v: { icon: 'whale' }, l: 'Cá Voi' } },
    { q: 'Giữa Chuột Nhắt và Gấu Nâu, bạn nào TÍ HON hơn?', show: { icon: 'cloud-bunny' }, r: { v: { icon: 'mouse' }, l: 'Chuột Nhắt (Tí hon)' }, w: { v: { icon: 'bear' }, l: 'Gấu Nâu' } },
    { q: 'Giữa Khủng Long và Ong Vàng, bạn nào TO LỚN hơn nhiều?', show: { icon: 'dino' }, r: { v: { icon: 'dino' }, l: 'Khủng Long' }, w: { v: { icon: 'bee' }, l: 'Ong Vàng' } },
    { q: 'Giữa Sư Tử và Gà Con, bạn nào BÉ XÍU hơn?', show: { icon: 'sun' }, r: { v: { icon: 'chick' }, l: 'Gà Con bé xíu' }, w: { v: { icon: 'lion' }, l: 'Sư Tử' } },
  ],
  animal_homes: [
    { q: 'Chú Chim Xanh xây ngôi nhà ấm áp của mình ở đâu?', show: { icon: 'bird' }, r: { v: { icon: 'nest' }, l: 'Tổ Chim trên cây' }, w: { v: { icon: 'water' }, l: 'Dưới đáy biển' } },
    { q: 'Chú Cá Vàng sống trong ngôi nhà nào?', show: { icon: 'fish' }, r: { v: { icon: 'water' }, l: 'Làn Nước Mát' }, w: { v: { icon: 'nest' }, l: 'Tổ Chim' } },
    { q: 'Bạn Ong Vàng làm tổ ngọt ngào gần vườn nào nhất?', show: { icon: 'bee' }, r: { v: { icon: 'rose' }, l: 'Vườn Hoa Thơm' }, w: { v: { icon: 'snow' }, l: 'Băng Tuyết Lạnh' } },
    { q: 'Cá Voi khổng lồ sống ở đâu nhỉ?', show: { icon: 'whale' }, r: { v: { icon: 'water' }, l: 'Đại Dương Xanh' }, w: { v: { icon: 'bed' }, l: 'Trong Phòng Ngủ' } },
    { q: 'Bé yêu và gia đình sống cùng nhau ở đâu?', show: { icon: 'happy' }, r: { v: { icon: 'castle' }, l: 'Ngôi Nhà Ấm Áp' }, w: { v: { icon: 'nest' }, l: 'Tổ Chim' } },
  ],
  cause_effect: [
    { q: 'Trời đổ mưa rào tí tách! Bé cần làm gì để không bị ướt?', show: { icon: 'rain' }, r: { v: { icon: 'umbrella' }, l: 'Che Ô đi mưa' }, w: { v: { icon: 'tshirt' }, l: 'Mặc áo cộc chạy mưa' } },
    { q: 'Trời mùa đông tuyết rơi lạnh cóng! Bé nên mặc gì?', show: { icon: 'snow' }, r: { v: { icon: 'coat' }, l: 'Mặc Áo Khoác Ấm' }, w: { v: { icon: 'tshirt' }, l: 'Mặc Áo Cộc Tay' } },
    { q: 'Bé vừa ăn bánh ngọt xong, làm gì để sâu răng không tới?', show: { icon: 'cupcake' }, r: { v: { icon: 'toothbrush' }, l: 'Đánh Răng Sạch' }, w: { v: { icon: 'candy' }, l: 'Ăn thêm kẹo' } },
    { q: 'Bầu trời tối đen, Mặt Trăng lên cao rồi! Bé nên làm gì?', show: { icon: 'moon' }, r: { v: { icon: 'bed' }, l: 'Lên Giường Đi Ngủ' }, w: { v: { icon: 'sun' }, l: 'Đi tắm biển' } },
    { q: 'Phòng có bụi bẩn, bé dùng vật gì để phòng sạch bóng?', show: { icon: 'bear' }, r: { v: { icon: 'broom' }, l: 'Quét Nhà Sạch' }, w: { v: { icon: 'balloon' }, l: 'Thả bóng bay' } },
  ],
  real_shapes: [
    { q: 'Mặt chiếc đồng hồ treo tường giống hình gì nhất?', show: { icon: 'clock_mini' }, r: { v: { shape: 'circle', color: 'blue' }, l: 'Hình Tròn' }, w: { v: { shape: 'triangle', color: 'green' }, l: 'Hình Tam Giác' } },
    { q: 'Quả cam tròn xoe giống hình gì nhất nhỉ?', show: { icon: 'orange' }, r: { v: { shape: 'circle', color: 'orange' }, l: 'Hình Tròn' }, w: { v: { shape: 'square', color: 'purple' }, l: 'Hình Vuông' } },
    { q: 'Quyển sách vở mở ra có dáng giống hình gì?', show: { icon: 'book' }, r: { v: { shape: 'rect', color: 'blue' }, l: 'Hình Chữ Nhật' }, w: { v: { shape: 'circle', color: 'red' }, l: 'Hình Tròn' } },
    { q: 'Mái nhọn tháp lâu đài giống hình gì nhỉ?', show: { icon: 'castle' }, r: { v: { shape: 'triangle', color: 'red' }, l: 'Hình Tam Giác' }, w: { v: { shape: 'circle', color: 'yellow' }, l: 'Hình Tròn' } },
    { q: 'Hộp quà vuông vắn có mặt giống hình gì?', show: { icon: 'gift' }, r: { v: { shape: 'square', color: 'red' }, l: 'Hình Vuông' }, w: { v: { shape: 'star', color: 'yellow' }, l: 'Hình Ngôi Sao' } },
  ],
  roll_stack: [
    { q: 'Vật nào có mặt tròn trơn nên LĂN ĐƯỢC rất nhanh?', show: { icon: 'robot' }, r: { v: { icon: 'orange' }, l: 'Quả Cam (Lăn được)' }, w: { v: { icon: 'gift' }, l: 'Hộp Quà Vuông' } },
    { q: 'Vật nào có mặt phẳng nên XẾP CHỒNG LÊN NHAU vững chắc?', show: { icon: 'robot' }, r: { v: { icon: 'book' }, l: 'Quyển Sách Phẳng' }, w: { v: { icon: 'orange' }, l: 'Quả Cam Tròn' } },
    { q: 'Giữa Hình Tròn và Hình Vuông, hình nào lăn lông lốc được?', show: { icon: 'hero-flash' }, r: { v: { shape: 'circle', color: 'blue' }, l: 'Hình Tròn (Lăn)' }, w: { v: { shape: 'square', color: 'green' }, l: 'Hình Vuông' } },
    { q: 'Hộp sữa hình khối chữ nhật đặt lên bàn có bị lăn đi không?', show: { icon: 'milk' }, r: { v: { emoji: '🧱' }, l: 'Đứng vững / Xếp chồng' }, w: { v: { emoji: '⚽' }, l: 'Lăn lông lốc' } },
    { q: 'Quả trứng và quả bóng tròn giống nhau ở điểm nào?', show: { icon: 'egg' }, r: { v: { emoji: '🔄' }, l: 'Đều lăn được' }, w: { v: { emoji: '🧱' }, l: 'Xếp tháp thẳng đứng' } },
  ],
  traffic_safety: [
    { q: 'Gặp ĐÈN ĐỎ ở ngã tư, xe cộ và bé phải làm gì?', show: { icon: 'traffic-red' }, r: { v: { emoji: '🛑' }, l: 'Dừng Lại An Toàn' }, w: { v: { emoji: '🏃' }, l: 'Chạy Vụt Qua' } },
    { q: 'Khi ĐÈN XANH bật sáng, phương tiện được làm gì?', show: { icon: 'traffic-green' }, r: { v: { emoji: '✅' }, l: 'Được Phép Đi' }, w: { v: { emoji: '🛑' }, l: 'Dừng Lại' } },
    { q: 'Đi xe máy cùng bố mẹ, bé nhớ đội gì để bảo vệ đầu?', show: { icon: 'hero-flash' }, r: { v: { emoji: '🪖' }, l: 'Đội Mũ Bảo Hiểm' }, w: { v: { icon: 'balloon' }, l: 'Chỉ cầm bóng bay' } },
    { q: 'Qua đường ở vạch kẻ trắng, bé nên làm gì?', show: { icon: 'car' }, r: { v: { emoji: '🤝' }, l: 'Nắm Tay Người Lớn' }, w: { v: { emoji: '🏃' }, l: 'Tự chạy ra đường' } },
    { q: 'Ngồi trên xe ô tô, bé ngoan nhớ làm gì để an toàn?', show: { icon: 'car' }, r: { v: { emoji: '🔒' }, l: 'Thắt Dây An Toàn' }, w: { v: { emoji: '🪟' }, l: 'Thò đầu ra cửa sổ' } },
  ],
  season_clothes: [
    { q: 'Mùa Đông gió lạnh có tuyết rơi, bé chọn mặc trang phục nào?', show: { icon: 'snow' }, r: { v: { icon: 'coat' }, l: 'Áo Khoác Ấm' }, w: { v: { icon: 'tshirt' }, l: 'Áo Cộc Tay' } },
    { q: 'Mùa Hè nắng chói chang, bé mặc gì cho mát mẻ?', show: { icon: 'sun' }, r: { v: { icon: 'tshirt' }, l: 'Áo Phông Mát' }, w: { v: { icon: 'coat' }, l: 'Áo Phao Dày' } },
    { q: 'Trời mưa tầm tã, bé mang gì khi đi học cùng mẹ?', show: { icon: 'rain' }, r: { v: { icon: 'umbrella' }, l: 'Chiếc Ô / Áo Mưa' }, w: { v: { icon: 'tshirt' }, l: 'Chỉ mặc áo mỏng' } },
    { q: 'Mùa Xuân ấm áp đi chơi vườn hoa, bé mặc đồ nào thoải mái?', show: { icon: 'rose' }, r: { v: { icon: 'tshirt' }, l: 'Đồ Xuân Thoải Mái' }, w: { v: { icon: 'snow' }, l: 'Đồ Trượt Tuyết' } },
    { q: 'Trời rét buốt ra ngoài, bé mặc áo nào để giữ ấm ngực?', show: { icon: 'hero-ice' }, r: { v: { icon: 'coat' }, l: 'Áo Khoác Ấm Áp' }, w: { v: { icon: 'tshirt' }, l: 'Áo Cộc Tay' } },
  ],
  good_habits: [
    { q: 'Sáng ngủ dậy, bé ngoan làm gì cho răng miệng thơm tho?', show: { icon: 'sun' }, r: { v: { icon: 'toothbrush' }, l: 'Đánh Răng Rửa Mặt' }, w: { v: { icon: 'candy' }, l: 'Ăn Kẹo Ngay' } },
    { q: 'Trước khi ăn cơm, bé ngoan cần làm gì với đôi bàn tay?', show: { icon: 'apple' }, r: { v: { icon: 'water' }, l: 'Rửa Tay Xà Phòng' }, w: { v: { icon: 'drum' }, l: 'Để tay bẩn ăn' } },
    { q: 'Chơi đồ chơi xong, bé ngoan làm gì để nhà gọn gàng?', show: { icon: 'robot' }, r: { v: { icon: 'broom' }, l: 'Cất Đồ Chơi Gọn' }, w: { v: { emoji: '💥' }, l: 'Vứt bừa bãi' } },
    { q: 'Buổi tối đến giờ đi ngủ sớm, bé ngoan chọn việc nào?', show: { icon: 'moon' }, r: { v: { icon: 'bed' }, l: 'Đi Ngủ Đúng Giờ' }, w: { v: { emoji: '📺' }, l: 'Thức khuya xem tivi' } },
    { q: 'Khi thấy rác trên sàn, bé ngoan sẽ làm gì?', show: { icon: 'capybara' }, r: { v: { emoji: '🗑️' }, l: 'Bỏ Rác Đúng Nơi' }, w: { v: { emoji: '👟' }, l: 'Đá rác đi chỗ khác' } },
  ],
  daily_clock: [
    { q: 'Đồng hồ chỉ 7 giờ sáng — đến giờ bé chuẩn bị làm gì?', show: { clock: 7 }, r: { v: { icon: 'book' }, l: 'Đi Học Mầm Non (7 giờ)' }, w: { v: { icon: 'moon' }, l: 'Ngủ Nửa Đêm' } },
    { q: 'Đồng hồ chỉ 12 giờ trưa — bé và các bạn làm gì ở lớp?', show: { clock: 12 }, r: { v: { emoji: '🍱' }, l: 'Ăn Trưa & Ngủ Trưa' }, w: { v: { icon: 'sun' }, l: 'Thức dậy sáng sớm' } },
    { q: 'Đồng hồ chỉ 9 giờ tối — bầu trời có trăng sao, bé làm gì?', show: { clock: 9 }, r: { v: { icon: 'bed' }, l: 'Đi Ngủ Ngon Giấc' }, w: { v: { icon: 'sun' }, l: 'Ra sân tắm nắng' } },
    { q: 'Nhìn kim đỏ đồng hồ chỉ đúng mấy giờ đây bé?', show: { clock: 3 }, r: { v: { text: '3:00', color: '#0284C7', bg: '#E0F2FE', border: '#7DD3FC', fontSize: '2.4rem' }, l: '3 giờ đúng' }, w: { v: { text: '6:00', color: '#DB2777', bg: '#FDF2F8', border: '#F9A8D4', fontSize: '2.4rem' }, l: '6 giờ đúng' } },
    { q: 'Nhìn kim ngắn màu đỏ trên đồng hồ — mấy giờ rồi nhỉ?', show: { clock: 10 }, r: { v: { text: '10:00', color: '#059669', bg: '#ECFDF5', border: '#6EE7B7', fontSize: '2.4rem' }, l: '10 giờ đúng' }, w: { v: { text: '4:00', color: '#EA580C', bg: '#FFF7ED', border: '#FDBA74', fontSize: '2.4rem' }, l: '4 giờ đúng' } },
  ],
  polite_words: [
    { q: 'Khi được Cô Trang tặng quà hoặc Phiếu Bé Ngoan, bé nói gì?', show: { icon: 'gift' }, r: { v: { emoji: '🙏' }, l: 'Con Cảm Ơn Cô ạ!' }, w: { v: { emoji: '😤' }, l: 'Im lặng giật lấy' } },
    { q: 'Lỡ tay làm đổ tháp khối của bạn, bé ngoan nói câu gì?', show: { icon: 'capybara' }, r: { v: { emoji: '💐' }, l: 'Tớ Xin Lỗi bạn nhé!' }, w: { v: { emoji: '😝' }, l: 'Cười rồi bỏ chạy' } },
    { q: 'Buổi sáng đến lớp gặp Cô Trang và các bạn, bé làm gì?', show: { icon: 'sun' }, r: { v: { emoji: '👋' }, l: 'Khoanh Tay Chào Cô ạ!' }, w: { v: { emoji: '🙈' }, l: 'Không chào ai cả' } },
    { q: 'Muốn mượn đồ chơi của bạn, bé nói thế nào thật lễ phép?', show: { icon: 'robot' }, r: { v: { emoji: '💬' }, l: 'Cho tớ chơi cùng nhé!' }, w: { v: { emoji: '😠' }, l: 'Giật luôn trên tay bạn' } },
    { q: 'Trước khi ăn cơm cùng ông bà bố mẹ, bé nói gì nào?', show: { icon: 'happy' }, r: { v: { emoji: '🍚' }, l: 'Con Mời Cả Nhà Ăn Cơm ạ!' }, w: { v: { emoji: '🏃' }, l: 'Ăn trước không mời' } },
  ],
  healthy_food: [
    { q: 'Món nào giàu chất xơ, vitamin giúp bé cao lớn khỏe mạnh?', show: { icon: 'hero-eco' }, r: { v: { icon: 'broccoli' }, l: 'Rau Bông Cải Xanh' }, w: { v: { icon: 'candy' }, l: 'Ăn Toàn Kẹo Ngọt' } },
    { q: 'Đồ uống nào giúp xương bé chắc khỏe mỗi ngày?', show: { icon: 'cow' }, r: { v: { icon: 'milk' }, l: 'Sữa Tươi Bổ Dưỡng' }, w: { v: { icon: 'candy' }, l: 'Nước Ngọt Nhiều Đường' } },
    { q: 'Chọn bữa phụ lành mạnh cho Siêu Nhân nhí nhé!', show: { icon: 'hero-flash' }, r: { v: { icon: 'apple' }, l: 'Quả Táo Tươi' }, w: { v: { icon: 'candy' }, l: 'Kẹo Mút' } },
    { q: 'Món nào cung cấp nhiều vitamin C giúp bé ít bị cảm?', show: { icon: 'capybara' }, r: { v: { icon: 'orange' }, l: 'Quả Cam Ngọt' }, w: { v: { icon: 'cupcake' }, l: 'Bánh Kem Quá Ngọt' } },
    { q: 'Buổi sáng bé ăn gì vừa ngon vừa đủ dinh dưỡng?', show: { icon: 'sun' }, r: { v: { icon: 'egg' }, l: 'Trứng & Sữa Tươi' }, w: { v: { icon: 'candy' }, l: 'Chỉ Ăn Kẹo' } },
  ],
  friend_gifts: [
    { q: 'Bạn Thỏ Ngọc thích cà rốt lắm! Bé chọn quà gì tặng sinh nhật bạn?', show: { icon: 'bunny' }, r: { v: { icon: 'carrot' }, l: 'Bó Cà Rốt Tươi' }, w: { v: { icon: 'plug' }, l: 'Ổ Cắm Điện' } },
    { q: 'Bạn Mèo Vũ Trụ thích âm nhạc du dương! Tặng bạn quà gì?', show: { icon: 'astro-cat' }, r: { v: { icon: 'piano' }, l: 'Đàn Piano Xinh' }, w: { v: { icon: 'broom' }, l: 'Cái Chổi' } },
    { q: 'Bạn Capybara mê quả cam trên đầu! Tặng bạn quà gì nào?', show: { icon: 'capybara' }, r: { v: { icon: 'orange' }, l: 'Giỏ Cam Vàng' }, w: { v: { icon: 'scissors' }, l: 'Cái Kéo Nhọn' } },
    { q: 'Bạn Cú Mèo thích đọc truyện cổ tích! Bé tặng quà gì?', show: { icon: 'owl' }, r: { v: { icon: 'book' }, l: 'Quyển Sách Hay' }, w: { v: { icon: 'fish' }, l: 'Con Cá Sống' } },
    { q: 'Tặng bạn thân món quà xinh xắn kèm lời chúc vui vẻ nhé!', show: { icon: 'unicorn' }, r: { v: { icon: 'gift' }, l: 'Hộp Quà Sinh Nhật' }, w: { v: { icon: 'angry' }, l: 'Mặt Nhăn Nhó' } },
  ],
  tidy_room: [
    { q: 'Quyển truyện đọc xong, bé cất về đâu cho gọn gàng?', show: { icon: 'book' }, r: { v: { emoji: '📚' }, l: 'Lên Kệ Sách Gọn' }, w: { v: { emoji: '🛏️' }, l: 'Vứt dưới gầm giường' } },
    { q: 'Rác vỏ kẹo ăn xong, bé bỏ vào đâu cho sạch phòng?', show: { icon: 'candy' }, r: { v: { emoji: '🗑️' }, l: 'Vào Thùng Rác' }, w: { v: { emoji: '🛋️' }, l: 'Nhét dưới ghế sofa' } },
    { q: 'Chú Robot đồ chơi chơi xong cần cất vào đâu?', show: { icon: 'robot' }, r: { v: { emoji: '📦' }, l: 'Vào Hộp Đồ Chơi' }, w: { v: { emoji: '🚪' }, l: 'Để giữa lối đi' } },
    { q: 'Áo khoác mặc về, bé giúp mẹ cất ở đâu nhé?', show: { icon: 'coat' }, r: { v: { emoji: '🧥' }, l: 'Treo Lên Móc Áo' }, w: { v: { emoji: '🧹' }, l: 'Vứt bừa ra sàn nhà' } },
    { q: 'Đôi dép đi về, bé xếp ngay ngắn ở đâu?', show: { icon: 'bear' }, r: { v: { emoji: '👟' }, l: 'Lên Kệ Giày Dép' }, w: { v: { emoji: '🛏️' }, l: 'Mang lên giường ngủ' } },
  ],
  home_safety: [
    { q: 'Đồ vật nào NGUY HIỂM bé tuyệt đối không thò tay nghịch?', show: { icon: 'hero-ice' }, r: { v: { icon: 'plug' }, l: 'Ổ Cắm Điện (Nguy hiểm!)' }, w: { v: { icon: 'book' }, l: 'Quyển Truyện Tranh' } },
    { q: 'Đồ vật nào sắc nhọn bé không được tự cầm chạy nhảy?', show: { icon: 'hero-ice' }, r: { v: { icon: 'scissors' }, l: 'Cái Kéo Sắc (Cẩn thận!)' }, w: { v: { icon: 'cloud-bunny' }, l: 'Thú Bông Mềm' } },
    { q: 'Khi thấy nồi nước sôi trên bếp, bé thông minh làm gì?', show: { emoji: '♨️' }, r: { v: { emoji: '🛡️' }, l: 'Tránh Xa & Gọi Mẹ' }, w: { v: { emoji: '🖐️' }, l: 'Thò tay chạm vào' } },
    { q: 'Nếu có người lạ không quen cho kẹo rủ đi chơi, bé làm gì?', show: { icon: 'hero-flash' }, r: { v: { emoji: '🙅' }, l: 'Từ Chối & Về Bên Bố Mẹ' }, w: { v: { emoji: '🚶' }, l: 'Đi theo người lạ' } },
    { q: 'Đồ vật nào AN TOÀN bé có thể chơi vui mỗi ngày?', show: { icon: 'capybara' }, r: { v: { icon: 'book' }, l: 'Sách Tranh & Xếp Hình' }, w: { v: { icon: 'plug' }, l: 'Dây Điện Hở' } },
  ],
};

function quizTokenKey(v) {
  if (!v) return '';
  if (v.icon) return `icon:${v.icon}`;
  if (v.shape) return `shape:${v.shape}`;
  if (v.swatch) return `swatch:${String(v.swatch).toLowerCase()}`;
  if (v.emoji) return `emoji:${v.emoji}`;
  if (v.text) return `text:${v.text}`;
  return JSON.stringify(v);
}

// Đáp án phụ theo gói: SAI với mọi câu hỏi trong gói
const QUIZ_PACK_EXTRAS = {
  basic_colors: [
    { v: { swatch: '#FB923C' }, l: 'Màu Cam' },
    { v: { swatch: '#EC4899' }, l: 'Màu Hồng' },
    { v: { swatch: '#92400E' }, l: 'Màu Nâu' },
  ],
  fruits_veggies: [
    { v: { icon: 'car' }, l: 'Xe Ô Tô' },
    { v: { icon: 'drum' }, l: 'Cái Trống' },
    { v: { icon: 'book' }, l: 'Quyển Sách' },
  ],
  vehicles: [
    { v: { icon: 'bed' }, l: 'Chiếc Giường' },
    { v: { icon: 'umbrella' }, l: 'Chiếc Ô' },
    { v: { icon: 'piano' }, l: 'Đàn Piano' },
  ],
  home_objects: [
    { v: { icon: 'piano' }, l: 'Đàn Piano' },
    { v: { icon: 'guitar' }, l: 'Đàn Guitar' },
    { v: { icon: 'balloon' }, l: 'Quả Bóng Bay' },
  ],
  weather: [
    { v: { icon: 'leaf' }, l: 'Chiếc Lá' },
    { v: { icon: 'balloon' }, l: 'Bóng Bay' },
    { v: { icon: 'cupcake' }, l: 'Bánh Kem' },
  ],
  instruments: [
    { v: { icon: 'book' }, l: 'Quyển Sách' },
    { v: { icon: 'broom' }, l: 'Cái Chổi' },
    { v: { icon: 'umbrella' }, l: 'Chiếc Ô' },
  ],
  jobs: [
    { v: { emoji: '👩‍🍳' }, l: 'Cô Đầu Bếp' },
    { v: { emoji: '🧑‍🏫' }, l: 'Cô Giáo' },
    { v: { emoji: '🧑‍🎨' }, l: 'Chú Họa Sĩ' },
  ],
  animal_sounds: [
    { v: { icon: 'lion' }, l: 'Sư Tử' },
    { v: { icon: 'elephant' }, l: 'Chú Voi' },
    { v: { icon: 'bee' }, l: 'Ong Vàng' },
  ],
  fly_swim: [
    { v: { icon: 'cat' }, l: 'Mèo Cam' },
    { v: { icon: 'cow' }, l: 'Bò Sữa' },
    { v: { emoji: '🐌' }, l: 'Ốc Sên' },
  ],
  animal_legs: [
    { v: { text: '1', color: '#0EA5E9', bg: '#F0F9FF', border: '#7DD3FC' }, l: '1 chân' },
    { v: { text: '3', color: '#16A34A', bg: '#F0FDF4', border: '#86EFAC' }, l: '3 chân' },
    { v: { text: '6', color: '#9333EA', bg: '#FAF5FF', border: '#D8B4FE' }, l: '6 chân' },
  ],
  animal_homes: [
    { v: { icon: 'car' }, l: 'Trong Xe Ô Tô' },
    { v: { icon: 'cupcake' }, l: 'Trong Bánh Kem' },
    { v: { icon: 'drum' }, l: 'Trong Cái Trống' },
  ],
  healthy_food: [
    { v: { emoji: '🍟' }, l: 'Khoai Tây Chiên' },
    { v: { emoji: '🥤' }, l: 'Nước Ngọt Có Ga' },
    { v: { emoji: '🍭' }, l: 'Kẹo Mút To' },
  ],
  hero_powers: [
    { v: { icon: 'candy' }, l: 'Viên Kẹo' },
    { v: { icon: 'bed' }, l: 'Chiếc Giường' },
    { v: { icon: 'balloon' }, l: 'Quả Bóng Bay' },
  ],
  season_clothes: [
    { v: { icon: 'drum' }, l: 'Cái Trống' },
    { v: { icon: 'book' }, l: 'Quyển Sách' },
    { v: { icon: 'piano' }, l: 'Đàn Piano' },
  ],
  real_shapes: [
    { v: { shape: 'heart', color: 'red' }, l: 'Hình Trái Tim' },
    { v: { shape: 'diamond', color: 'purple' }, l: 'Hình Thoi' },
    { v: { shape: 'star', color: 'yellow' }, l: 'Hình Ngôi Sao' },
  ],
};

// Đáp án phụ riêng cho từng câu (khi hai câu trong gói hỏi ngược nhau, ví dụ "dưới nước" và "trên cạn")
const QUIZ_ITEM_EXTRAS = {
  'Bạn nào sống dưới NƯỚC biển và bơi lội cực giỏi?': [
    { v: { icon: 'cow' }, l: 'Bò Sữa' },
    { v: { icon: 'bear' }, l: 'Gấu Nâu' },
  ],
  'Bạn nào sống trên CẠN và chạy nhảy trên đồng cỏ?': [
    { v: { icon: 'whale' }, l: 'Cá Voi' },
    { v: { emoji: '🐙' }, l: 'Bạch Tuộc' },
  ],
  'Trong hai bạn sau, bạn nào thở và bơi dưới NƯỚC?': [
    { v: { icon: 'lion' }, l: 'Sư Tử' },
    { v: { icon: 'cat' }, l: 'Mèo Cam' },
  ],
  'Bạn nào đi bằng 4 chân trên CẠN trong rừng xanh?': [
    { v: { icon: 'fish' }, l: 'Chú Cá Vàng' },
    { v: { icon: 'duck' }, l: 'Vịt Vàng (2 chân)' },
  ],
  'Bạn nào thích ngâm mình bơi lội dưới nước mát?': [
    { v: { icon: 'lion' }, l: 'Sư Tử' },
    { v: { icon: 'cow' }, l: 'Bò Sữa' },
  ],
  'Vật nào có mặt tròn trơn nên LĂN ĐƯỢC rất nhanh?': [
    { v: { icon: 'book' }, l: 'Quyển Sách Phẳng' },
    { v: { icon: 'bed' }, l: 'Chiếc Giường' },
  ],
  'Vật nào có mặt phẳng nên XẾP CHỒNG LÊN NHAU vững chắc?': [
    { v: { icon: 'egg' }, l: 'Quả Trứng Tròn' },
    { v: { emoji: '⚽' }, l: 'Quả Bóng Tròn' },
  ],
  'Hộp sữa hình khối chữ nhật đặt lên bàn có bị lăn đi không?': [
    { v: { emoji: '🎈' }, l: 'Bay lên trời' },
    { v: { emoji: '💧' }, l: 'Tan chảy thành nước' },
  ],
  'Quả trứng và quả bóng tròn giống nhau ở điểm nào?': [
    { v: { emoji: '🍫' }, l: 'Đều ăn được' },
    { v: { emoji: '🪽' }, l: 'Đều biết bay' },
  ],
};

// Câu "Giữa A và B" -> chế độ 4 đáp án đổi thành câu "nhất" kèm 2 đáp án phụ phù hợp
const QUIZ_QUAD_REWRITE = {
  'Giữa Tên Lửa và Thuyền Buồm, phương tiện nào bay NHANH HƠN?': {
    q4: 'Phương tiện nào đi NHANH NHẤT?',
    x: [{ v: { emoji: '🚲' }, l: 'Xe Đạp' }, { v: { emoji: '🐢' }, l: 'Bạn Rùa' }],
  },
  'Giữa Máy Bay và Xe Đạp, phương tiện nào đi NHANH HƠN?': {
    q4: 'Phương tiện nào đi NHANH NHẤT?',
    x: [{ v: { emoji: '🐌' }, l: 'Ốc Sên' }, { v: { icon: 'boat' }, l: 'Thuyền Buồm' }],
  },
  'Giữa Thỏ và Rùa, bạn nào chạy NHANH HƠN?': {
    q4: 'Bạn nào chạy NHANH NHẤT?',
    x: [{ v: { emoji: '🐌' }, l: 'Ốc Sên' }, { v: { icon: 'duck' }, l: 'Vịt Vàng' }],
  },
  'Giữa Ốc Sên và Ô Tô, ai đi CHẬM HƠN nhỉ?': {
    q4: 'Ai đi CHẬM NHẤT nhỉ?',
    x: [{ v: { icon: 'bunny' }, l: 'Bạn Thỏ' }, { v: { icon: 'plane' }, l: 'Máy Bay' }],
  },
  'Giữa Chú Voi và Chuột Nhắt, bạn nào TO KHỔNG LỒ hơn?': {
    q4: 'Bạn nào TO KHỔNG LỒ nhất?',
    x: [{ v: { icon: 'cat' }, l: 'Mèo Cam' }, { v: { icon: 'duck' }, l: 'Vịt Vàng' }],
  },
  'Giữa Cá Voi và Cá Vàng, bạn nào NHỎ TÍ HON hơn?': {
    q4: 'Bạn nào NHỎ TÍ HON nhất?',
    x: [{ v: { icon: 'elephant' }, l: 'Chú Voi' }, { v: { icon: 'bear' }, l: 'Gấu Nâu' }],
  },
  'Giữa Chuột Nhắt và Gấu Nâu, bạn nào TÍ HON hơn?': {
    q4: 'Bạn nào TÍ HON nhất?',
    x: [{ v: { icon: 'lion' }, l: 'Sư Tử' }, { v: { icon: 'cow' }, l: 'Bò Sữa' }],
  },
  'Giữa Khủng Long và Ong Vàng, bạn nào TO LỚN hơn nhiều?': {
    q4: 'Bạn nào TO LỚN nhất?',
    x: [{ v: { icon: 'cat' }, l: 'Mèo Cam' }, { v: { icon: 'bunny' }, l: 'Bạn Thỏ' }],
  },
  'Giữa Sư Tử và Gà Con, bạn nào BÉ XÍU hơn?': {
    q4: 'Bạn nào BÉ XÍU nhất?',
    x: [{ v: { icon: 'elephant' }, l: 'Chú Voi' }, { v: { icon: 'cow' }, l: 'Bò Sữa' }],
  },
  'Giữa Hình Tròn và Hình Vuông, hình nào lăn lông lốc được?': {
    q4: 'Hình nào lăn lông lốc được?',
    x: [{ v: { shape: 'triangle', color: 'yellow' }, l: 'Hình Tam Giác' }, { v: { shape: 'star', color: 'purple' }, l: 'Hình Ngôi Sao' }],
  },
};

function quizExtras(pack, it, packKey = '') {
  // Câu "Giữa A và B..." chỉ đích danh 2 đáp án -> giữ 2 lựa chọn
  const rw = QUIZ_QUAD_REWRITE[it.q];
  if (/^\s*Giữa |hai bạn sau/i.test(it.q) && !QUIZ_ITEM_EXTRAS[it.q] && !rw) return [];
  const rightKeys = new Set(pack.map((x) => quizTokenKey(x.r.v)));
  const rightLabels = new Set(pack.map((x) => x.r.l.toLowerCase()));
  const used = new Set([quizTokenKey(it.r.v), quizTokenKey(it.w.v)]);
  const usedLabels = new Set([it.r.l.toLowerCase(), it.w.l.toLowerCase()]);
  const out = [];
  const take = (tok, checkRights) => {
    if (out.length >= 2 || !tok) return;
    const k = quizTokenKey(tok.v);
    const l = tok.l.toLowerCase();
    if (used.has(k) || usedLabels.has(l)) return;
    if (checkRights && (rightKeys.has(k) || rightLabels.has(l))) return;
    used.add(k);
    usedLabels.add(l);
    out.push({ visual: renderVisualToken(tok.v, 80), label: tok.l, speak: tok.l });
  };
  (rw?.x || QUIZ_ITEM_EXTRAS[it.q] || []).forEach((tok) => take(tok, false));
  if (rw) return out;
  for (const other of shuffle(pack)) {
    if (other !== it) take(other.w, true);
  }
  shuffle(QUIZ_PACK_EXTRAS[packKey] || []).forEach((tok) => take(tok, true));
  return out;
}

function buildVisualQuiz(game) {
  const packKey = (game.params || {}).pack || 'basic_colors';
  const pack = QUIZ_PACKS[packKey] || QUIZ_PACKS.basic_colors;
  const items = shuffle(pack).slice(0, 5);
  return items.map((it) => {
    const pair = buildTwoChoice(
      { visual: renderVisualToken(it.r.v, 80), label: it.r.l, speak: it.r.l },
      { visual: renderVisualToken(it.w.v, 80), label: it.w.l, speak: it.w.l },
      quizExtras(pack, it, packKey)
    );
    const q4 = QUIZ_QUAD_REWRITE[it.q]?.q4;
    return {
      ...(q4
        ? {
            quadPrompt: q4,
            quadSpeakPrompt: q4,
            quadQuestionHtml: `<div class="garden-arena" style="gap:14px;">${renderVisualToken(it.show, 74)}<div style="font-weight:800;font-size:1.06rem;color:#1E293B;max-width:320px;text-align:left;">${q4}</div></div>`,
          }
        : {}),
      prompt: it.q,
      speakPrompt: it.q,
      hint: `Bé suy nghĩ một chút nha: đáp án đúng là "${it.r.l}" đó con!`,
      correctExplain: `Tuyệt vời ông mặt trời! Đáp án chính xác là "${it.r.l}"!`,
      questionHtml: `<div class="garden-arena" style="gap:14px;">${renderVisualToken(it.show, 74)}<div style="font-weight:800;font-size:1.06rem;color:#1E293B;max-width:320px;text-align:left;">${it.q}</div></div>`,
      ...pair,
    };
  });
}

/* =========================================================================
   PUBLIC DISPATCHER FOR ALL 82 TEMPLATE GAMES
   ========================================================================= */
export function buildTemplateGameRounds(game, childAge = 4) {
  if (!game) return [];
  switch (game.template) {
    case 'hero_count':
      return buildHeroCount(game, childAge);
    case 'number_seq':
      return buildNumberSeq(game, childAge);
    case 'math_op':
      return buildMathOp(game, childAge);
    case 'compare_scale':
      return buildCompareScale(game, childAge);
    case 'shape_logic':
      return buildShapeLogic(game, childAge);
    case 'pattern_sudoku':
      return buildPatternSudoku(game, childAge);
    case 'viet_abc':
      return buildVietAbc(game, childAge);
    case 'babilala_en':
      return buildBabilalaEn(game, childAge);
    case 'memory_eq':
      return buildMemoryEq(game, childAge);
    case 'visual_quiz':
      return buildVisualQuiz(game, childAge);
    default:
      return buildHeroCount(game, childAge);
  }
}
