/**
 * Topic 2: Tách & Gộp trong phạm vi 5 — 5 Hands-Free 2-Choice Games (Cô Trang).
 * - sm-share-cakes: Chia Bánh Cho Thỏ & Mèo (Tách số 3–5)
 * - sm-magic-merge: Cỗ Máy Gộp Số Diệu Kỳ (Gộp ≤ 5)
 * - sm-number-house: Ngôi Nhà Số Bí Ẩn (3, 4, 5)
 * - sm-five-fingers: Bàn Tay Tròn Năm (Ghép ngón tay đủ 5)
 * - sm-hidden-box: Hộp Quà Bí Mật (Tìm phần trốn trong hộp)
 */

import { numberToWordVN } from '../coach-lines.js';
import { renderIconSvg, renderHandFingersSvg } from '../svg-art.js';
import { shuffle, buildTwoChoice, pickDistinctNumbers, pickDistinctItems } from './engine.js';

const SM_EXTRA_COLORS = ['var(--plum-600)', '#0EA5E9', 'var(--mint-600)', 'var(--orange-500)'];

function numberStack(iconKey, n, color, iconSize = 40, numSize = '2.4rem') {
  return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">${miniRow(iconKey, n, iconSize)}<span style="font-family:var(--font-display);font-size:${numSize};font-weight:800;color:${color};">${n}</span></div>`;
}

const SM_ITEMS = [
  { key: 'cupcake', label: 'chiếc bánh' },
  { key: 'apple', label: 'quả táo' },
  { key: 'candy', label: 'viên kẹo' },
  { key: 'strawberry', label: 'quả dâu' },
  { key: 'star_gold', label: 'ngôi sao' },
];

function miniRow(iconKey, count, sz = 36) {
  return `<div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;">${Array.from({ length: count }).map(() => renderIconSvg(iconKey, sz)).join('')}</div>`;
}

export function buildSplitMergeRounds(gameId) {
  switch (gameId) {
    case 'sm-share-cakes':
      return buildShareCakes();
    case 'sm-magic-merge':
      return buildMagicMerge();
    case 'sm-number-house':
      return buildNumberHouse();
    case 'sm-five-fingers':
      return buildFiveFingers();
    case 'sm-hidden-box':
      return buildHiddenBox();
    default:
      return buildShareCakes();
  }
}

/** 2.1 Chia Bánh Cho Thỏ & Mèo (Chọn cách tách đúng đủ tổng số 3–5) */
function buildShareCakes() {
  const puzzles = shuffle([
    { total: 4, good: [1, 3], bad: [1, 2] },
    { total: 4, good: [2, 2], bad: [2, 3] },
    { total: 5, good: [2, 3], bad: [2, 2] },
    { total: 5, good: [1, 4], bad: [1, 3] },
    { total: 3, good: [1, 2], bad: [2, 2] },
    { total: 5, good: [3, 2], bad: [3, 1] },
  ]).slice(0, 5);
  const items = shuffle(SM_ITEMS);

  return puzzles.map((pz, idx) => {
    const item = items[idx % items.length];
    const plateBox = (a, b) => `
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="background:#FFF5F8;border:2px solid #FFA8C5;border-radius:16px;padding:8px 10px;text-align:center;">
          <div style="font-size:0.78rem;font-weight:800;">🐰 ${a}</div>
          ${miniRow(item.key, a, 32)}
        </div>
        <span style="font-weight:900;color:var(--ink-500);">+</span>
        <div style="background:#FFF8EB;border:2px solid #FFC470;border-radius:16px;padding:8px 10px;text-align:center;">
          <div style="font-size:0.78rem;font-weight:800;">🐱 ${b}</div>
          ${miniRow(item.key, b, 32)}
        </div>
      </div>`;

    const pair = buildTwoChoice(
      {
        visual: plateBox(pz.good[0], pz.good[1]),
        label: `Tách ${pz.good[0]} và ${pz.good[1]}`,
        speak: `tách ${numberToWordVN(pz.good[0])} và ${numberToWordVN(pz.good[1])}`,
      },
      {
        visual: plateBox(pz.bad[0], pz.bad[1]),
        label: `Tách ${pz.bad[0]} và ${pz.bad[1]}`,
        speak: `tách ${numberToWordVN(pz.bad[0])} và ${numberToWordVN(pz.bad[1])}`,
      },
      (() => {
        // Cách chia sai: tổng KHÁC ${pz.total}, không trùng cách chia đã có
        const all = [];
        for (let x = 1; x <= 4; x++) for (let y = 1; y <= 4; y++) if (x + y !== pz.total) all.push([x, y]);
        return pickDistinctItems(all, [pz.bad.join('-'), pz.good.join('-')], 2, (v) => v.join('-')).map(([x, y]) => ({
          visual: plateBox(x, y),
          label: `Tách ${x} và ${y}`,
          speak: `tách ${numberToWordVN(x)} và ${numberToWordVN(y)}`,
        }));
      })()
    );

    return {
      prompt: `Có tất cả ${pz.total} ${item.label}. Cách chia nào cho Thỏ và Mèo dùng VỪA ĐỦ ${pz.total} cái?`,
      speakPrompt: `Cô Trang có ${numberToWordVN(pz.total)} ${item.label}. Cách chia nào ra hai đĩa có tổng vừa đủ ${numberToWordVN(pz.total)} nhỉ?`,
      hint: `Con đếm gộp cả đĩa Thỏ và đĩa Mèo xem bên nào cộng lại đúng bằng ${numberToWordVN(pz.total)} nha!`,
      correctExplain: `Giỏi lắm! ${numberToWordVN(pz.total)} tách thành ${numberToWordVN(pz.good[0])} và ${numberToWordVN(pz.good[1])}!`,
      questionHtml: `
        <div style="display:flex;align-items:center;gap:14px;">
          <div class="bond-circle total" style="width:66px;height:66px;font-size:1.9rem;">${pz.total}</div>
          ${miniRow(item.key, pz.total, 46)}
        </div>
      `,
      ...pair,
    };
  });
}

/** 2.2 Cỗ Máy Gộp Số Diệu Kỳ (a + b <= 5) */
function buildMagicMerge() {
  const pairs = shuffle([
    [1, 1], [1, 2], [2, 1], [2, 2], [1, 3], [3, 1], [2, 3], [3, 2], [1, 4], [4, 1],
  ]).slice(0, 5);
  const items = shuffle(SM_ITEMS);

  return pairs.map(([a, b], idx) => {
    const sum = a + b;
    const item = items[idx % items.length];
    const wrong = sum === 5 ? 4 : sum + 1;
    const pair = buildTwoChoice(
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
          <div style="font-family:var(--font-display);font-size:3.6rem;font-weight:800;color:var(--mint-600);line-height:1;">${sum}</div>
          ${miniRow(item.key, sum, 34)}
        </div>`,
        label: `Tất cả ${sum}`,
        speak: `${numberToWordVN(sum)} ${item.label}`,
      },
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
          <div style="font-family:var(--font-display);font-size:3.6rem;font-weight:800;color:var(--orange-500);line-height:1;">${wrong}</div>
          ${miniRow(item.key, wrong, 34)}
        </div>`,
        label: `Tất cả ${wrong}`,
        speak: `${numberToWordVN(wrong)} ${item.label}`,
      },
      pickDistinctNumbers([sum, wrong], 2, 1, 7, sum).map((n, i) => ({
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
          <div style="font-family:var(--font-display);font-size:3.6rem;font-weight:800;color:${SM_EXTRA_COLORS[i]};line-height:1;">${n}</div>
          ${miniRow(item.key, n, 34)}
        </div>`,
        label: `Tất cả ${n}`,
        speak: `${numberToWordVN(n)} ${item.label}`,
      }))
    );

    return {
      prompt: `Gộp ${a} ${item.label} với ${b} ${item.label} lại thành tất cả bao nhiêu?`,
      speakPrompt: `Mình gộp ${numberToWordVN(a)} ${item.label} với ${numberToWordVN(b)} ${item.label} lại thì được tất cả mấy nhỉ?`,
      hint: `Con đếm tất cả các hình ở hai giỏ trên màn hình lại cùng cô Trang nhé!`,
      correctExplain: `Xuất sắc! ${numberToWordVN(a)} gộp với ${numberToWordVN(b)} bằng ${numberToWordVN(sum)}!`,
      questionHtml: `
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center;">
          <div style="background:#FFF8E7;border:2.5px solid #FFD470;border-radius:18px;padding:10px 14px;text-align:center;">
            ${miniRow(item.key, a, 42)}
            <div style="font-family:var(--font-display);font-weight:800;font-size:1.3rem;">${a}</div>
          </div>
          <span style="font-size:2rem;font-weight:900;color:var(--mint-600);">➕</span>
          <div style="background:#EBF8FF;border:2.5px solid #94D0FF;border-radius:18px;padding:10px 14px;text-align:center;">
            ${miniRow(item.key, b, 42)}
            <div style="font-family:var(--font-display);font-weight:800;font-size:1.3rem;">${b}</div>
          </div>
          <span style="font-size:2rem;font-weight:900;color:var(--ink-500);">= ?</span>
        </div>
      `,
      ...pair,
    };
  });
}

/** 2.3 Ngôi Nhà Số Bí Ẩn (3, 4, 5) */
function buildNumberHouse() {
  const puzzles = shuffle([
    { total: 3, known: 1, missing: 2 },
    { total: 3, known: 2, missing: 1 },
    { total: 4, known: 1, missing: 3 },
    { total: 4, known: 2, missing: 2 },
    { total: 4, known: 3, missing: 1 },
    { total: 5, known: 1, missing: 4 },
    { total: 5, known: 2, missing: 3 },
    { total: 5, known: 3, missing: 2 },
    { total: 5, known: 4, missing: 1 },
  ]).slice(0, 5);
  const items = shuffle(SM_ITEMS);

  return puzzles.map((pz, idx) => {
    const item = items[idx % items.length];
    const wrong = pz.missing === 1 ? 2 : pz.missing - 1;
    const pair = buildTwoChoice(
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">${miniRow(item.key, pz.missing, 40)}<span style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--sky-600);">${pz.missing}</span></div>`,
        label: `Thêm ${pz.missing}`,
        speak: `số ${numberToWordVN(pz.missing)}`,
      },
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">${miniRow(item.key, wrong, 40)}<span style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--pink-600);">${wrong}</span></div>`,
        label: `Thêm ${wrong}`,
        speak: `số ${numberToWordVN(wrong)}`,
      },
      pickDistinctNumbers([pz.missing, wrong], 2, 1, 5, pz.missing).map((n, i) => ({
        visual: numberStack(item.key, n, SM_EXTRA_COLORS[i]),
        label: `Thêm ${n}`,
        speak: `số ${numberToWordVN(n)}`,
      }))
    );

    return {
      prompt: `Ngôi nhà số ${pz.total} đã có ${pz.known}. Ô dấu hỏi (?) cần mấy để đủ ${pz.total}?`,
      speakPrompt: `Ngôi nhà số ${numberToWordVN(pz.total)} có một cửa sổ là ${numberToWordVN(pz.known)}. Cửa sổ dấu hỏi cần thêm mấy để gộp lại bằng ${numberToWordVN(pz.total)} nhỉ?`,
      hint: `Con xòe ${numberToWordVN(pz.total)} ngón tay, gập bớt ${numberToWordVN(pz.known)} ngón xem còn mấy ngón nha!`,
      correctExplain: `Đúng rồi! ${numberToWordVN(pz.known)} và ${numberToWordVN(pz.missing)} tạo thành ngôi nhà số ${numberToWordVN(pz.total)}!`,
      questionHtml: `
        <div class="number-house" style="margin:0;width:270px;">
          <div class="house-roof" style="font-size:1.75rem;padding:10px;">🏠 Số ${pz.total}</div>
          <div class="house-body" style="padding:12px;">
            <div class="house-window" style="min-height:84px;padding:8px;">
              ${miniRow(item.key, pz.known, 30)}
              <strong style="font-family:var(--font-display);font-size:1.4rem;color:var(--sky-600);">${pz.known}</strong>
            </div>
            <div class="house-window mystery" style="min-height:84px;padding:8px;">
              <span style="font-family:var(--font-display);font-size:2.2rem;color:var(--coral-600);">?</span>
            </div>
          </div>
        </div>
      `,
      ...pair,
    };
  });
}

/** 2.4 Bàn Tay Tròn Năm (Ghép ngón tay đủ 5) */
function buildFiveFingers() {
  const splits = shuffle([
    { shown: 1, need: 4, wrong: 3 },
    { shown: 2, need: 3, wrong: 2 },
    { shown: 3, need: 2, wrong: 3 },
    { shown: 4, need: 1, wrong: 2 },
    { shown: 2, need: 3, wrong: 1 },
  ]);

  return splits.map((sp) => {
    const pair = buildTwoChoice(
      {
        visual: renderHandFingersSvg(sp.need, 96),
        label: `${sp.need} ngón tay`,
        speak: `${numberToWordVN(sp.need)} ngón tay`,
      },
      {
        visual: renderHandFingersSvg(sp.wrong, 96),
        label: `${sp.wrong} ngón tay`,
        speak: `${numberToWordVN(sp.wrong)} ngón tay`,
      },
      pickDistinctNumbers([sp.need, sp.wrong], 2, 1, 5, sp.need).map((n) => ({
        visual: renderHandFingersSvg(n, 96),
        label: `${n} ngón tay`,
        speak: `${numberToWordVN(n)} ngón tay`,
      }))
    );

    return {
      prompt: `Cô Trang giơ ${sp.shown} ngón tay. Cần ghép thêm bàn tay mấy ngón để tròn 5 ngón nhé?`,
      speakPrompt: `Cô Trang đang giơ ${numberToWordVN(sp.shown)} ngón tay xinh. Mình ghép thêm bàn tay mấy ngón để đủ năm ngón nhỉ?`,
      hint: `${numberToWordVN(sp.shown)} cộng thêm ${numberToWordVN(sp.need)} sẽ vừa tròn năm ngón tay đó con!`,
      correctExplain: `Hoan hô! ${numberToWordVN(sp.shown)} ngón và ${numberToWordVN(sp.need)} ngón là vừa tròn năm ngón tay!`,
      questionHtml: `
        <div style="display:flex;align-items:center;gap:14px;">
          ${renderHandFingersSvg(sp.shown, 90)}
          <span style="font-family:var(--font-display);font-size:1.8rem;font-weight:800;color:var(--mint-600);">➕ ? = 🖐️ 5</span>
        </div>
      `,
      ...pair,
    };
  });
}

/** 2.5 Hộp Quà Bí Mật */
function buildHiddenBox() {
  const cases = shuffle([
    { total: 4, outside: 2, inside: 2, wrong: 1 },
    { total: 5, outside: 3, inside: 2, wrong: 3 },
    { total: 5, outside: 1, inside: 4, wrong: 3 },
    { total: 3, outside: 2, inside: 1, wrong: 2 },
    { total: 4, outside: 1, inside: 3, wrong: 2 },
  ]);
  const items = shuffle(SM_ITEMS);

  return cases.map((c, idx) => {
    const item = items[idx % items.length];
    const pair = buildTwoChoice(
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">${miniRow(item.key, c.inside, 40)}<span style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--plum-600);">${c.inside}</span></div>`,
        label: `${c.inside} cái trong hộp`,
        speak: `${numberToWordVN(c.inside)} cái`,
      },
      {
        visual: `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">${miniRow(item.key, c.wrong, 40)}<span style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--coral-500);">${c.wrong}</span></div>`,
        label: `${c.wrong} cái trong hộp`,
        speak: `${numberToWordVN(c.wrong)} cái`,
      },
      pickDistinctNumbers([c.inside, c.wrong], 2, 1, 5, c.inside).map((n, i) => ({
        visual: numberStack(item.key, n, SM_EXTRA_COLORS[i]),
        label: `${n} cái trong hộp`,
        speak: `${numberToWordVN(n)} cái`,
      }))
    );

    return {
      prompt: `Tất cả có ${c.total} ${item.label}. Bên ngoài có ${c.outside} cái, vậy trong Hộp Quà 🎁 có mấy cái?`,
      speakPrompt: `Cô Trang có ${numberToWordVN(c.total)} ${item.label}. Ở ngoài đã thấy ${numberToWordVN(c.outside)} cái rồi. Vậy mấy cái đang trốn trong hộp quà bí mật nhỉ?`,
      hint: `Con đếm tiếp từ ${numberToWordVN(c.outside)} đến ${numberToWordVN(c.total)} xem thiếu mấy nhé!`,
      correctExplain: `Thông minh quá! Trong hộp quà giấu đúng ${numberToWordVN(c.inside)} ${item.label}!`,
      questionHtml: `
        <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;justify-content:center;">
          <div class="pill pill-sun" style="font-size:1.05rem;">Tổng: ${c.total}</div>
          <div style="padding:10px 14px;border-radius:18px;background:#FFF;border:2px solid var(--border-soft);">
            <div style="font-size:0.78rem;font-weight:800;text-align:center;margin-bottom:4px;">Ở ngoài (${c.outside})</div>
            ${miniRow(item.key, c.outside, 40)}
          </div>
          <div style="padding:12px 18px;border-radius:20px;background:#FFF1F6;border:3px dashed var(--pink-500);text-align:center;">
            <div style="font-size:2.4rem;">🎁</div>
            <div style="font-weight:900;color:var(--pink-600);">Mấy cái?</div>
          </div>
        </div>
      `,
      ...pair,
    };
  });
}
