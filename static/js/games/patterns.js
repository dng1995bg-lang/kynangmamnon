/**
 * Topic 6: Quy Luật & Ma Trận Logic — 5 Hands-Free 2-Choice Games (Cô Trang).
 * - pat-train: Đoàn Tàu Quy Luật ABAB
 * - pat-color-chain: Chuỗi Quy Luật AABB & ABC
 * - pat-matrix-2x2: Ma Trận 2×2 Kỳ Diệu (Hàng ngang × Cột dọc)
 * - pat-matrix-3x3: Ma Trận 3×3 Siêu Trí Tuệ (Hình dạng × Màu sắc)
 * - pat-symmetry: Sudoku Hình Ảnh 3×3 & Đối Xứng
 */

import { renderIconSvg, renderShapeSvg, SHAPE_COLORS } from '../svg-art.js';
import { shuffle, buildTwoChoice, pickDistinctItems } from './engine.js';

/** 2 hình sai cho ma trận: đúng MỘT trong hai dấu hiệu (hình dạng hoặc màu) so với đáp án. */
function matrixExtras(shapePool, colorPool, ansShape, ansColor, wrongShape, wrongColor, size) {
  const combos = [];
  for (const sh of shapePool) for (const c of colorPool) {
    if ((sh.key === ansShape.key) !== (c === ansColor)) combos.push({ sh, c });
  }
  return pickDistinctItems(combos, [`${wrongShape.key}-${wrongColor}`], 2, (x) => `${x.sh.key}-${x.c}`).map(({ sh, c }) => ({
    visual: renderShapeSvg(sh.key, c, size, { cute: true }),
    label: `${sh.name} ${SHAPE_COLORS[c].name}`,
    speak: `${sh.name} màu ${SHAPE_COLORS[c].name}`,
  }));
}

const TOKEN_BANK = [
  { id: 'apple', label: 'Quả táo', render: (sz) => renderIconSvg('apple', sz) },
  { id: 'banana', label: 'Quả chuối', render: (sz) => renderIconSvg('banana', sz) },
  { id: 'strawberry', label: 'Quả dâu', render: (sz) => renderIconSvg('strawberry', sz) },
  { id: 'star_gold', label: 'Ngôi sao', render: (sz) => renderIconSvg('star_gold', sz) },
  { id: 'butterfly', label: 'Bạn bướm', render: (sz) => renderIconSvg('butterfly', sz) },
  { id: 'cupcake', label: 'Bánh ngọt', render: (sz) => renderIconSvg('cupcake', sz) },
  { id: 'circle_red', label: 'Tròn đỏ', render: (sz) => renderShapeSvg('circle', 'red', sz) },
  { id: 'square_blue', label: 'Vuông xanh', render: (sz) => renderShapeSvg('square', 'blue', sz) },
  { id: 'tri_green', label: 'Tam giác xanh', render: (sz) => renderShapeSvg('triangle', 'green', sz) },
];

export function buildPatternMatrixRounds(gameId) {
  switch (gameId) {
    case 'pat-train':
      return buildTrainABAB();
    case 'pat-color-chain':
      return buildChainAABB_ABC();
    case 'pat-matrix-2x2':
      return buildMatrix2x2();
    case 'pat-matrix-3x3':
      return buildMatrix3x3();
    case 'pat-symmetry':
      return buildSudoku3x3();
    default:
      return buildTrainABAB();
  }
}

function buildTrainRounds(schemas) {
  return schemas.map((sch) => {
    const picked = shuffle(TOKEN_BANK).slice(0, 3);
    const ansIdx = sch.seq[sch.missingIdx];
    const ansTok = picked[ansIdx];
    const wrongTok = picked[(ansIdx + 1) % picked.length];

    const extraToks = [
      ...pickDistinctItems(picked, [ansTok.id, wrongTok.id], 1, (t) => t.id),
      ...pickDistinctItems(TOKEN_BANK, picked.map((t) => t.id), 1, (t) => t.id),
    ];
    const pair = buildTwoChoice(
      { visual: ansTok.render(84), label: ansTok.label, speak: ansTok.label },
      { visual: wrongTok.render(84), label: wrongTok.label, speak: wrongTok.label },
      extraToks.map((t) => ({ visual: t.render(84), label: t.label, speak: t.label }))
    );

    return {
      prompt: `Quan sát đoàn tàu quy luật ${sch.tag}! Toa dấu hỏi (?) là hình nào bé nhỉ?`,
      speakPrompt: `Con đọc nhẩm theo thứ tự các toa tàu từ trái sang phải nhé... toa dấu hỏi còn thiếu hình nào nhỉ?`,
      hint: `Quy luật lặp là ${sch.hintText}. Hình cần điền là ${ansTok.label.toLowerCase()} đó con!`,
      correctExplain: `Tu tu xình xịch! Đúng là ${ansTok.label.toLowerCase()}, đoàn tàu chạy tiếp thôi!`,
      questionHtml: `
        <div class="train-track" style="padding:14px 12px;width:100%;">
          <div style="font-size:1.9rem;">🚂</div>
          ${sch.seq
            .map((tIdx, i) =>
              i === sch.missingIdx
                ? `<div class="train-car mystery" style="width:68px;height:70px;font-size:1.8rem;">?</div>`
                : `<div class="train-car" style="width:68px;height:70px;">${picked[tIdx].render(44)}</div>`
            )
            .join('')}
        </div>
      `,
      ...pair,
    };
  });
}

/** 6.1 Đoàn Tàu Quy Luật ABAB */
function buildTrainABAB() {
  return buildTrainRounds([
    { tag: 'ABAB', hintText: 'xen kẽ từng đôi một', seq: [0, 1, 0, 1, 0, 1], missingIdx: 5 },
    { tag: 'ABAB', hintText: 'xen kẽ từng đôi một', seq: [0, 1, 0, 1, 0, 1], missingIdx: 4 },
    { tag: 'ABAB', hintText: 'xen kẽ từng đôi một', seq: [0, 1, 0, 1, 0, 1], missingIdx: 3 },
    { tag: 'ABAB', hintText: 'xen kẽ từng đôi một', seq: [1, 0, 1, 0, 1, 0], missingIdx: 5 },
    { tag: 'ABAB', hintText: 'xen kẽ từng đôi một', seq: [1, 0, 1, 0, 1, 0], missingIdx: 2 },
  ]);
}

/** 6.2 Chuỗi Quy Luật AABB & ABC */
function buildChainAABB_ABC() {
  return buildTrainRounds([
    { tag: 'AABB', hintText: 'hai hình giống nhau rồi đổi hai hình khác', seq: [0, 0, 1, 1, 0, 0], missingIdx: 5 },
    { tag: 'AABB', hintText: 'hai hình giống nhau rồi đổi hai hình khác', seq: [0, 0, 1, 1, 0, 0], missingIdx: 3 },
    { tag: 'ABC', hintText: 'lặp lại bộ ba hình liên tiếp', seq: [0, 1, 2, 0, 1, 2], missingIdx: 5 },
    { tag: 'ABC', hintText: 'lặp lại bộ ba hình liên tiếp', seq: [0, 1, 2, 0, 1, 2], missingIdx: 4 },
    { tag: 'ABC', hintText: 'lặp lại bộ ba hình liên tiếp', seq: [0, 1, 2, 0, 1, 2], missingIdx: 3 },
  ]);
}

/** 6.3 Ma Trận 2×2 Kỳ Diệu */
function buildMatrix2x2() {
  const allShapes = [
    { key: 'circle', name: 'Hình tròn' },
    { key: 'square', name: 'Hình vuông' },
    { key: 'triangle', name: 'Tam giác' },
    { key: 'star', name: 'Ngôi sao' },
    { key: 'heart', name: 'Trái tim' },
  ];
  const allColors = ['red', 'blue', 'yellow', 'green', 'purple'];
  const coords = shuffle([
    [1, 1], [1, 0], [0, 1], [1, 1], [0, 0],
  ]);

  return coords.map(([mRow, mCol], idx) => {
    const shapes = shuffle(allShapes).slice(0, 2);
    const colors = shuffle(allColors).slice(0, 2);
    const ansShape = shapes[mRow];
    const ansColor = colors[mCol];
    const otherShape = shapes[1 - mRow];
    const otherColor = colors[1 - mCol];
    const wrongShape = idx % 2 === 0 ? ansShape : otherShape;
    const wrongColor = idx % 2 === 0 ? otherColor : ansColor;

    const pair = buildTwoChoice(
      {
        visual: renderShapeSvg(ansShape.key, ansColor, 88, { cute: true }),
        label: `${ansShape.name} ${SHAPE_COLORS[ansColor].name}`,
        speak: `${ansShape.name} màu ${SHAPE_COLORS[ansColor].name}`,
      },
      {
        visual: renderShapeSvg(wrongShape.key, wrongColor, 88, { cute: true }),
        label: `${wrongShape.name} ${SHAPE_COLORS[wrongColor].name}`,
        speak: `${wrongShape.name} màu ${SHAPE_COLORS[wrongColor].name}`,
      },
      matrixExtras(allShapes, allColors, ansShape, ansColor, wrongShape, wrongColor, 88)
    );

    return {
      prompt: 'Gióng HÀNG NGANG (hình dạng) và CỘT DỌC (màu sắc) của Ma Trận 2×2 để chọn ô dấu hỏi (?)!',
      speakPrompt: 'Bé gióng hàng ngang xem là hình gì, gióng cột dọc xem là màu gì để điền vào ô dấu hỏi nhé!',
      hint: `Ô dấu hỏi nằm ở hàng ${ansShape.name.toLowerCase()} và cột màu ${SHAPE_COLORS[ansColor].name} đó con!`,
      correctExplain: `Siêu thông minh! Đúng là ${ansShape.name.toLowerCase()} màu ${SHAPE_COLORS[ansColor].name}!`,
      onHint(stage) {
        stage.querySelectorAll(`[data-r="${mRow}"], [data-c="${mCol}"]`).forEach((el) => el.classList.add('highlight-clue'));
      },
      questionHtml: `
        <div class="matrix-grid m2-labeled" style="padding:10px;gap:8px;">
          <div class="matrix-header-cell">2×2</div>
          ${colors
            .map(
              (c, ci) => `
            <div class="matrix-header-cell" data-c="${ci}">
              <span style="display:inline-block;width:24px;height:24px;border-radius:50%;background:${SHAPE_COLORS[c].fill};border:2.5px solid ${SHAPE_COLORS[c].stroke};"></span>
            </div>`
            )
            .join('')}
          ${shapes
            .map((sh, ri) => {
              const rh = `<div class="matrix-header-cell" data-r="${ri}">${renderShapeSvg(sh.key, 'red', 28, { silhouette: true })}</div>`;
              const cells = colors
                .map((c, ci) =>
                  ri === mRow && ci === mCol
                    ? `<div class="matrix-cell mystery" style="height:76px;font-size:1.9rem;" data-r="${ri}" data-c="${ci}">?</div>`
                    : `<div class="matrix-cell" style="height:76px;" data-r="${ri}" data-c="${ci}">${renderShapeSvg(sh.key, c, 52, { cute: true })}</div>`
                )
                .join('');
              return rh + cells;
            })
            .join('')}
        </div>
      `,
      ...pair,
    };
  });
}

/** 6.4 Ma Trận 3×3 Siêu Trí Tuệ */
function buildMatrix3x3() {
  const allShapes = [
    { key: 'circle', name: 'Hình tròn' },
    { key: 'square', name: 'Hình vuông' },
    { key: 'triangle', name: 'Tam giác' },
    { key: 'star', name: 'Ngôi sao' },
    { key: 'heart', name: 'Trái tim' },
  ];
  const allColors = ['red', 'blue', 'yellow', 'green', 'purple'];
  const coords = shuffle([
    [2, 2], [1, 2], [2, 1], [1, 1], [0, 2],
  ]);

  return coords.map(([mRow, mCol], idx) => {
    const shapes = shuffle(allShapes).slice(0, 3);
    const colors = shuffle(allColors).slice(0, 3);
    const ansShape = shapes[mRow];
    const ansColor = colors[mCol];
    const altShape = shapes[(mRow + 1) % 3];
    const altColor = colors[(mCol + 1) % 3];
    const wrongShape = idx % 2 === 0 ? ansShape : altShape;
    const wrongColor = idx % 2 === 0 ? altColor : ansColor;

    const pair = buildTwoChoice(
      {
        visual: renderShapeSvg(ansShape.key, ansColor, 86, { cute: true }),
        label: `${ansShape.name} ${SHAPE_COLORS[ansColor].name}`,
        speak: `${ansShape.name} màu ${SHAPE_COLORS[ansColor].name}`,
      },
      {
        visual: renderShapeSvg(wrongShape.key, wrongColor, 86, { cute: true }),
        label: `${wrongShape.name} ${SHAPE_COLORS[wrongColor].name}`,
        speak: `${wrongShape.name} màu ${SHAPE_COLORS[wrongColor].name}`,
      },
      matrixExtras(shapes, colors, ansShape, ansColor, wrongShape, wrongColor, 86)
    );

    return {
      prompt: 'Thử thách Ma Trận 3×3! Ô dấu hỏi (?) là hình nào khi gióng hàng ngang và cột dọc?',
      speakPrompt: 'Bảng ma trận ba nhân ba nè con! Gióng hàng ngang xem hình dạng và cột dọc xem màu sắc của ô dấu hỏi nhé!',
      hint: `Ô dấu hỏi nằm ở hàng ${ansShape.name.toLowerCase()} và cột màu ${SHAPE_COLORS[ansColor].name}!`,
      correctExplain: `Thiên tài nhí của cô Trang! Chinh phục Ma Trận 3×3 quá đỉnh!`,
      onHint(stage) {
        stage.querySelectorAll(`[data-r="${mRow}"], [data-c="${mCol}"]`).forEach((el) => el.classList.add('highlight-clue'));
      },
      questionHtml: `
        <div class="matrix-grid m3-labeled" style="padding:10px;gap:6px;">
          <div class="matrix-header-cell">3×3</div>
          ${colors
            .map(
              (c, ci) => `
            <div class="matrix-header-cell" data-c="${ci}">
              <span style="display:inline-block;width:20px;height:20px;border-radius:50%;background:${SHAPE_COLORS[c].fill};border:2px solid ${SHAPE_COLORS[c].stroke};"></span>
            </div>`
            )
            .join('')}
          ${shapes
            .map((sh, ri) => {
              const rh = `<div class="matrix-header-cell" data-r="${ri}">${renderShapeSvg(sh.key, 'red', 24, { silhouette: true })}</div>`;
              const cells = colors
                .map((c, ci) =>
                  ri === mRow && ci === mCol
                    ? `<div class="matrix-cell mystery" style="height:64px;font-size:1.7rem;" data-r="${ri}" data-c="${ci}">?</div>`
                    : `<div class="matrix-cell" style="height:64px;" data-r="${ri}" data-c="${ci}">${renderShapeSvg(sh.key, c, 44)}</div>`
                )
                .join('');
              return rh + cells;
            })
            .join('')}
        </div>
      `,
      ...pair,
    };
  });
}

/** 6.5 Sudoku Hình Ảnh 3×3 & Gương Đối Xứng */
function buildSudoku3x3() {
  const sets = shuffle([
    [
      { key: 'apple', name: 'Quả táo' },
      { key: 'banana', name: 'Quả chuối' },
      { key: 'strawberry', name: 'Quả dâu' },
    ],
    [
      { key: 'bear', name: 'Gấu Nâu' },
      { key: 'bunny', name: 'Thỏ Ngọc' },
      { key: 'cat', name: 'Mèo Cam' },
    ],
    [
      { key: 'butterfly', name: 'Bạn bướm' },
      { key: 'bee', name: 'Bạn ong' },
      { key: 'frog', name: 'Bạn ếch' },
    ],
  ]);

  const sudokuRounds = sets.map((set, idx) => {
    const perm = shuffle(set);
    const grid = [
      [perm[0], perm[1], perm[2]],
      [perm[1], perm[2], perm[0]],
      [perm[2], perm[0], perm[1]],
    ];
    const mRow = idx % 3;
    const mCol = (idx + 1) % 3;
    const ans = grid[mRow][mCol];
    const wrong = perm.find((x) => x.key !== ans.key);

    const others = sets.flat().filter((x) => !set.some((y) => y.key === x.key));
    const extraItems = [
      ...pickDistinctItems(set, [ans.key, wrong.key], 1, (x) => x.key),
      ...pickDistinctItems(others, [], 1, (x) => x.key),
    ];
    const pair = buildTwoChoice(
      { visual: renderIconSvg(ans.key, 86), label: ans.name, speak: ans.name },
      { visual: renderIconSvg(wrong.key, 86), label: wrong.name, speak: wrong.name },
      extraItems.map((x) => ({ visual: renderIconSvg(x.key, 86), label: x.name, speak: x.name }))
    );

    return {
      prompt: 'Bảng Sudoku 3×3! Mỗi hàng đều có đủ 3 bạn khác nhau. Ô dấu hỏi (?) thiếu bạn nào?',
      speakPrompt: 'Mỗi hàng ngang đều phải có đủ ba bạn khác nhau. Bé nhìn hàng có dấu hỏi xem còn thiếu bạn nào nhé!',
      hint: `Ở hàng có dấu hỏi, bạn ${wrong.name.toLowerCase()} đã xuất hiện rồi, nên bạn còn thiếu là ${ans.name.toLowerCase()}!`,
      correctExplain: `Quá giỏi! Ô dấu hỏi thiếu đúng ${ans.name.toLowerCase()}!`,
      onHint(stage) {
        stage.querySelectorAll(`[data-r="${mRow}"], [data-c="${mCol}"]`).forEach((el) => el.classList.add('highlight-clue'));
      },
      questionHtml: `
        <div class="matrix-grid m3" style="padding:10px;gap:8px;grid-template-columns:repeat(3,74px);">
          ${grid
            .map((row, ri) =>
              row
                .map((cell, ci) =>
                  ri === mRow && ci === mCol
                    ? `<div class="matrix-cell mystery" style="height:68px;font-size:1.8rem;" data-r="${ri}" data-c="${ci}">?</div>`
                    : `<div class="matrix-cell" style="height:68px;" data-r="${ri}" data-c="${ci}">${renderIconSvg(cell.key, 48)}</div>`
                )
                .join('')
            )
            .join('')}
        </div>
      `,
      ...pair,
    };
  });

  // 2 true Mirror Symmetry rounds (left half | mirror line | pick mirrored right half!)
  const mirrorPairs = [
    {
      top: { shape: 'circle', color: 'red' },
      bot: { shape: 'star', color: 'yellow' },
      wrongTop: { shape: 'square', color: 'blue' },
      wrongBot: { shape: 'star', color: 'yellow' },
    },
    {
      top: { shape: 'heart', color: 'purple' },
      bot: { shape: 'triangle', color: 'green' },
      wrongTop: { shape: 'heart', color: 'purple' },
      wrongBot: { shape: 'circle', color: 'orange' },
    },
  ];

  const halfColumn = (a, b) => `
    <div style="display:flex;flex-direction:column;gap:8px;align-items:center;background:#FFF;padding:10px 14px;border-radius:16px;border:2px solid #D5E4F7;">
      ${renderShapeSvg(a.shape, a.color, 48, { cute: true })}
      ${renderShapeSvg(b.shape, b.color, 48, { cute: true })}
    </div>`;

  const symmetryRounds = mirrorPairs.map((mp) => {
    const recolor = (x) => ({ ...x, color: x.color === 'blue' ? 'red' : 'blue' });
    const pair = buildTwoChoice(
      { visual: halfColumn(mp.top, mp.bot), label: 'Nửa gương này', speak: '' },
      { visual: halfColumn(mp.wrongTop, mp.wrongBot), label: 'Nửa gương này', speak: '' },
      [
        // Đảo ngược trên/dưới (sai thứ tự) và đổi màu hình dưới (sai màu)
        { visual: halfColumn(mp.bot, mp.top), label: 'Hình', speak: '' },
        { visual: halfColumn(mp.top, recolor(mp.bot)), label: 'Hình', speak: '' },
      ]
    );
    pair.leftChoice.label = 'Hình bên Trái';
    pair.rightChoice.label = 'Hình bên Phải';

    return {
      prompt: 'Soi Gương Đối Xứng! Nửa bên nào soi gương giống hệt nửa bên trái qua trục gương đứt nét?',
      speakPrompt: 'Bé soi gương đối xứng cùng cô Trang nhé... nửa bên trái hay bên phải giống hệt mẫu qua đường gương ở giữa nhỉ?',
      quadPrompt: 'Soi Gương Đối Xứng! Nửa nào soi gương giống hệt nửa mẫu qua trục gương đứt nét?',
      quadSpeakPrompt: 'Bé soi gương đối xứng cùng cô Trang nhé... nửa nào giống hệt nửa mẫu qua đường gương ở giữa nhỉ?',
      hint: 'Hình đối xứng phải có cả hình phía trên và hình phía dưới giống hệt nửa mẫu bên trái đó con!',
      correctExplain: 'Mắt bé tinh quá! Hai nửa soi gương đối xứng đẹp như đôi cánh bướm vậy!',
      questionHtml: `
        <div style="display:flex;align-items:center;gap:14px;">
          ${halfColumn(mp.top, mp.bot)}
          <div style="height:112px;border-left:4px dashed var(--pink-500);"></div>
          <div style="width:78px;height:112px;border-radius:16px;border:3px dashed var(--coral-500);background:#FFF1F1;display:grid;place-items:center;font-family:var(--font-display);font-size:2.1rem;font-weight:800;color:var(--coral-600);">?</div>
        </div>
      `,
      ...pair,
    };
  });

  return [...sudokuRounds, ...symmetryRounds];
}
