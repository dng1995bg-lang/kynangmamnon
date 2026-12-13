/**
 * Topic 1: Số & Lượng trong phạm vi 10 — 5 Hands-Free 2-Choice Games (Cô Trang).
 * - num-count-garden: Đếm Quả Vườn Xanh (1–10)
 * - num-fill-jar: Giỏ Kẹo Đúng Số (1–10)
 * - num-compare: Giỏ Nào Nhiều Hơn – Ít Hơn?
 * - num-find-group: Chữ Số Nào Khớp Hình? (1–10)
 * - num-more-less-one: Thêm Một – Bớt Một (1–10)
 */

import { numberToWordVN } from '../coach-lines.js';
import { renderIconSvg } from '../svg-art.js';
import { shuffle, pickRandom, buildTwoChoice, pickDistinctNumbers } from './engine.js';

const EXTRA_NUM_COLORS = ['var(--mint-600)', 'var(--orange-500)', 'var(--plum-500)', '#0EA5E9'];

function bigNumberChoice(n, color, size = '4.4rem', suffix = '') {
  return {
    visual: `<div style="font-family:var(--font-display);font-size:${size};font-weight:800;color:${color};line-height:1;">${n}</div>`,
    label: suffix ? `${n} ${suffix}` : `Số ${n} (${numberToWordVN(n)})`,
    speak: suffix ? `${numberToWordVN(n)} ${suffix}` : `số ${numberToWordVN(n)}`,
  };
}

const COUNT_ITEMS = [
  { key: 'apple', label: 'quả táo' },
  { key: 'strawberry', label: 'quả dâu tây' },
  { key: 'orange', label: 'quả cam' },
  { key: 'banana', label: 'quả chuối' },
  { key: 'butterfly', label: 'bạn bướm' },
  { key: 'star_gold', label: 'ngôi sao' },
  { key: 'fish', label: 'chú cá vàng' },
  { key: 'balloon', label: 'quả bóng bay' },
  { key: 'rose', label: 'bông hoa hồng' },
];

const TARGETS_1_TO_10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function pickDistractorNumber(target, min = 1, max = 10) {
  const candidates = [];
  for (let d = -2; d <= 2; d++) {
    const n = target + d;
    if (d !== 0 && n >= min && n <= max) candidates.push(n);
  }
  return pickRandom(candidates);
}

function renderItemCluster(iconKey, count, iconSize = 46) {
  return `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;max-width:300px;">
    ${Array.from({ length: count }).map(() => renderIconSvg(iconKey, iconSize)).join('')}
  </div>`;
}

export function buildNumberGameRounds(gameId) {
  switch (gameId) {
    case 'num-count-garden':
      return buildCountGarden();
    case 'num-fill-jar':
      return buildFillJar();
    case 'num-compare':
      return buildCompareBaskets();
    case 'num-find-group':
      return buildFindGroup();
    case 'num-more-less-one':
      return buildMoreLessOne();
    default:
      return buildCountGarden();
  }
}

/** 1.1 Đếm Quả Vườn Xanh (1–10) */
function buildCountGarden() {
  const targets = shuffle(TARGETS_1_TO_10).slice(0, 5);
  const items = shuffle(COUNT_ITEMS);

  return targets.map((target, idx) => {
    const item = items[idx % items.length];
    const wrong = pickDistractorNumber(target, 1, 10);
    const pair = buildTwoChoice(
      {
        visual: `<div style="font-family:var(--font-display);font-size:4.4rem;font-weight:800;color:var(--sky-600);line-height:1;">${target}</div>`,
        label: `Số ${target} (${numberToWordVN(target)})`,
        speak: `số ${numberToWordVN(target)}`,
      },
      {
        visual: `<div style="font-family:var(--font-display);font-size:4.4rem;font-weight:800;color:var(--pink-600);line-height:1;">${wrong}</div>`,
        label: `Số ${wrong} (${numberToWordVN(wrong)})`,
        speak: `số ${numberToWordVN(wrong)}`,
      },
      pickDistinctNumbers([target, wrong], 2, 1, 10, target).map((n, i) => bigNumberChoice(n, EXTRA_NUM_COLORS[i]))
    );

    return {
      prompt: `Bé đếm cùng Cô Trang xem trong vườn có mấy ${item.label} nhé?`,
      speakPrompt: `Bé yêu nhìn lên màn hình và đếm thật chậm cùng cô Trang nhé... có tất cả mấy ${item.label} nhỉ?`,
      hint: `Mình đếm từ từ từ một đến ${numberToWordVN(target)} nha con!`,
      correctExplain: `Giỏi quá! Trong vườn có đúng ${numberToWordVN(target)} ${item.label}. Cô Trang khen bé nhé!`,
      questionHtml: `<div class="garden-arena" style="width:100%;min-height:110px;padding:14px;">${renderItemCluster(item.key, target, 52)}</div>`,
      ...pair,
    };
  });
}

/** 1.2 Giỏ Kẹo Đúng Số (Pick the basket with exact count 1–10) */
function buildFillJar() {
  const targets = shuffle(TARGETS_1_TO_10).slice(0, 5);
  const items = shuffle(COUNT_ITEMS);

  return targets.map((target, idx) => {
    const item = items[idx % items.length];
    const wrong = pickDistractorNumber(target, 1, 10);
    const pair = buildTwoChoice(
      {
        visual: renderItemCluster(item.key, target, 42),
        label: `Giỏ này`,
        speak: `giỏ có ${numberToWordVN(target)} ${item.label}`,
      },
      {
        visual: renderItemCluster(item.key, wrong, 42),
        label: `Giỏ này`,
        speak: `giỏ có ${numberToWordVN(wrong)} ${item.label}`,
      },
      pickDistinctNumbers([target, wrong], 2, 1, 10, target).map((n) => ({
        visual: renderItemCluster(item.key, n, 42),
        label: 'Giỏ',
        speak: `giỏ có ${numberToWordVN(n)} ${item.label}`,
      }))
    );
    // Keep visible & spoken labels distinct and neutral so Cô Trang doesn't give away the answer!
    pair.leftChoice.label = 'Giỏ bên Trái';
    pair.rightChoice.label = 'Giỏ bên Phải';
    pair.leftChoice.speak = 'giỏ bên trái';
    pair.rightChoice.speak = 'giỏ bên phải';

    return {
      prompt: `Bạn Gấu cần đúng ${target} ${item.label}. Giỏ nào có đúng ${target} nhỉ?`,
      speakPrompt: `Bạn Gấu nhờ bé chọn giỏ có đúng ${numberToWordVN(target)} ${item.label}. Bé đếm hai giỏ bên dưới nhé!`,
      hint: `Con đếm từng giỏ một xem giỏ nào có đúng ${numberToWordVN(target)} ${item.label} nha!`,
      correctExplain: `Đúng rồi! Giỏ này có vừa tròn ${numberToWordVN(target)} ${item.label}. Cô Trang vỗ tay khen bé!`,
      questionHtml: `
        <div style="display:flex;align-items:center;gap:16px;">
          ${renderIconSvg('bear', 64)}
          <div style="background:#FFF8DF;border:3px solid var(--sun-500);border-radius:20px;padding:10px 26px;text-align:center;">
            <div style="font-size:0.82rem;font-weight:800;color:#8A5200;">CẦN ĐÚNG SỐ</div>
            <div style="font-family:var(--font-display);font-size:3rem;font-weight:800;color:var(--sky-600);line-height:1;">${target}</div>
          </div>
          ${renderIconSvg(item.key, 54)}
        </div>
      `,
      ...pair,
    };
  });
}

/** 1.3 Giỏ Nào Nhiều Hơn – Ít Hơn? */
function buildCompareBaskets() {
  const modes = shuffle(['more', 'less', 'more', 'less', 'more']);
  const items = shuffle(COUNT_ITEMS);

  return modes.map((mode, idx) => {
    const item = items[idx % items.length];
    const askMore = mode === 'more';
    const small = pickRandom([1, 2, 3, 4, 5, 6]);
    const diff = pickRandom([3, 4]);
    const big = Math.min(10, small + diff);
    const correctNum = askMore ? big : small;
    const wrongNum = askMore ? small : big;
    // Chế độ 4 đáp án: giỏ phụ luôn ÍT hơn giỏ đúng (hỏi nhiều nhất) hoặc NHIỀU hơn giỏ đúng (hỏi ít nhất)
    const extraNums = askMore
      ? pickDistinctNumbers([big, small], 2, 1, big - 1)
      : pickDistinctNumbers([big, small], 2, small + 1, 10);

    const pair = buildTwoChoice(
      {
        visual: renderItemCluster(item.key, correctNum, 42),
        label: `Giỏ A`,
        speak: '',
      },
      {
        visual: renderItemCluster(item.key, wrongNum, 42),
        label: `Giỏ B`,
        speak: '',
      },
      extraNums.map((n, i) => ({ visual: renderItemCluster(item.key, n, 42), label: i ? '🐱 Giỏ Mèo' : '🐶 Giỏ Cún', speak: '' }))
    );
    pair.leftChoice.label = '🐰 Giỏ Thỏ (Trái)';
    pair.rightChoice.label = '🐻 Giỏ Gấu (Phải)';

    return {
      quadPrompt: askMore ? `Giỏ nào có NHIỀU ${item.label} nhất?` : `Giỏ nào có ÍT ${item.label} nhất?`,
      quadSpeakPrompt: askMore
        ? `Cô Trang đố bé... trong bốn giỏ, giỏ nào có nhiều ${item.label} nhất nhỉ?`
        : `Cô Trang đố bé... trong bốn giỏ, giỏ nào có ít ${item.label} nhất nhỉ?`,
      prompt: askMore
        ? `Bé nhìn xem giỏ bên nào có NHIỀU ${item.label} hơn nhé?`
        : `Bé nhìn xem giỏ bên nào có ÍT ${item.label} hơn nhé?`,
      speakPrompt: askMore
        ? `Cô Trang đố bé... giỏ bên trái hay giỏ bên phải có nhiều ${item.label} hơn nhỉ?`
        : `Cô Trang đố bé... giỏ bên trái hay giỏ bên phải có ít ${item.label} hơn nhỉ?`,
      hint: `Con so sánh số lượng hai giỏ xem bên nào ${askMore ? 'nhiều' : 'ít'} hơn nhé!`,
      correctExplain: `Tuyệt vời! Bé so sánh ${askMore ? 'nhiều hơn' : 'ít hơn'} cực kỳ tinh mắt!`,
      ...pair,
    };
  });
}

/** 1.4 Chữ Số Nào Khớp Hình? (Visual card match) */
function buildFindGroup() {
  const targets = shuffle(TARGETS_1_TO_10).slice(0, 5);
  const items = shuffle(COUNT_ITEMS);

  return targets.map((target, idx) => {
    const item = items[idx % items.length];
    const wrong = pickDistractorNumber(target, 1, 10);
    const pair = buildTwoChoice(
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <div style="font-family:var(--font-display);font-size:3.8rem;font-weight:800;color:var(--mint-600);line-height:1;">${target}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:190px;">${Array.from({ length: target }).map(() => '<span style="width:14px;height:14px;border-radius:50%;background:var(--mint-500);display:inline-block;"></span>').join('')}</div>
        </div>`,
        label: `Số ${target}`,
        speak: `số ${numberToWordVN(target)}`,
      },
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <div style="font-family:var(--font-display);font-size:3.8rem;font-weight:800;color:var(--orange-500);line-height:1;">${wrong}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:190px;">${Array.from({ length: wrong }).map(() => '<span style="width:14px;height:14px;border-radius:50%;background:var(--orange-500);display:inline-block;"></span>').join('')}</div>
        </div>`,
        label: `Số ${wrong}`,
        speak: `số ${numberToWordVN(wrong)}`,
      },
      pickDistinctNumbers([target, wrong], 2, 1, 10, target).map((n, i) => ({
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <div style="font-family:var(--font-display);font-size:3.8rem;font-weight:800;color:${EXTRA_NUM_COLORS[i + 2]};line-height:1;">${n}</div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;max-width:190px;">${Array.from({ length: n }).map(() => `<span style="width:14px;height:14px;border-radius:50%;background:${EXTRA_NUM_COLORS[i + 2]};display:inline-block;"></span>`).join('')}</div>
        </div>`,
        label: `Số ${n}`,
        speak: `số ${numberToWordVN(n)}`,
      }))
    );

    return {
      prompt: `Có bao nhiêu ${item.label} ở khung trên? Bé nghiêng đầu chọn thẻ số chấm tròn khớp nhé!`,
      speakPrompt: `Con đếm xem ở trên có mấy ${item.label}, rồi chọn thẻ số đúng nhé!`,
      hint: `Mỗi chấm tròn ứng với một ${item.label}, bé đếm cùng cô Trang là ra ngay!`,
      correctExplain: `Chính xác! ${numberToWordVN(target)} ${item.label} ứng với số ${numberToWordVN(target)}!`,
      questionHtml: `<div class="garden-arena" style="width:100%;min-height:104px;padding:12px;">${renderItemCluster(item.key, target, 48)}</div>`,
      ...pair,
    };
  });
}

/** 1.5 Thêm Một – Bớt Một (1–10) */
function buildMoreLessOne() {
  const scenarios = shuffle([
    { base: 3, delta: 1 },
    { base: 5, delta: 1 },
    { base: 7, delta: 1 },
    { base: 4, delta: -1 },
    { base: 6, delta: -1 },
    { base: 8, delta: -1 },
    { base: 9, delta: 1 },
  ]).slice(0, 5);
  const items = shuffle(COUNT_ITEMS);

  return scenarios.map((sc, idx) => {
    const item = items[idx % items.length];
    const ans = sc.base + sc.delta;
    const isAdd = sc.delta > 0;
    const wrong = isAdd ? Math.max(1, sc.base - 1) : Math.min(10, sc.base + 1);

    const pair = buildTwoChoice(
      {
        visual: `<div style="font-family:var(--font-display);font-size:4.2rem;font-weight:800;color:var(--sky-600);">${ans}</div>`,
        label: `${ans} ${item.label}`,
        speak: `${numberToWordVN(ans)} ${item.label}`,
      },
      {
        visual: `<div style="font-family:var(--font-display);font-size:4.2rem;font-weight:800;color:var(--coral-500);">${wrong}</div>`,
        label: `${wrong} ${item.label}`,
        speak: `${numberToWordVN(wrong)} ${item.label}`,
      },
      pickDistinctNumbers([ans, wrong], 2, 1, 10, ans).map((n, i) =>
        bigNumberChoice(n, EXTRA_NUM_COLORS[i], '4.2rem', item.label)
      )
    );

    return {
      prompt: isAdd
        ? `Có ${sc.base} ${item.label}, cô Trang THÊM 1 cái nữa thì được mấy?`
        : `Có ${sc.base} ${item.label}, bạn Gấu ăn BỚT 1 cái thì còn lại mấy?`,
      speakPrompt: isAdd
        ? `Có ${numberToWordVN(sc.base)} ${item.label}... nếu cô Trang thêm một cái nữa thì thành tất cả mấy nhỉ?`
        : `Có ${numberToWordVN(sc.base)} ${item.label}... nếu bớt đi một cái thì còn lại mấy nhỉ?`,
      hint: isAdd
        ? `${numberToWordVN(sc.base)} thêm một là số đứng ngay sau số ${numberToWordVN(sc.base)} đó con!`
        : `${numberToWordVN(sc.base)} bớt một là số đứng ngay trước số ${numberToWordVN(sc.base)} đó con!`,
      correctExplain: isAdd
        ? `Đúng rồi! ${numberToWordVN(sc.base)} thêm một bằng ${numberToWordVN(ans)}. Bé giỏi quá!`
        : `Chính xác! ${numberToWordVN(sc.base)} bớt một còn ${numberToWordVN(ans)}. Cô Trang khen bé!`,
      questionHtml: `
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center;">
          <div style="padding:10px 14px;border-radius:18px;background:#FFF;border:2px solid var(--border-soft);">${renderItemCluster(item.key, sc.base, 38)}</div>
          <span class="pill ${isAdd ? 'pill-mint' : 'pill-pink'}" style="font-size:1.15rem;">${isAdd ? '➕ Thêm 1' : '➖ Bớt 1'}</span>
          ${renderIconSvg(item.key, 44)}
        </div>
      `,
      ...pair,
    };
  });
}
