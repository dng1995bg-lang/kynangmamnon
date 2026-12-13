/**
 * Topic 3: Toán Tư Duy & Logic — 5 Hands-Free 2-Choice Games (Cô Trang).
 * - think-odd-one: Ai Khác Biệt Nhỉ?
 * - think-sort-baskets: Chọn Đúng Giỏ Phân Loại
 * - think-clue-detective: Thám Tử 2 Dấu Hiệu (Màu + Hình)
 * - think-shadow-match: Ghép Bóng Hình Bí Ẩn
 * - think-logic-pair: Cặp Đôi Ăn Ý
 */

import { renderIconSvg, renderShapeSvg, SHAPE_COLORS } from '../svg-art.js';
import { shuffle, buildTwoChoice, pickDistinctItems } from './engine.js';

export function buildThinkingRounds(gameId) {
  switch (gameId) {
    case 'think-odd-one':
      return buildOddOneOut();
    case 'think-sort-baskets':
      return buildSortBaskets();
    case 'think-clue-detective':
      return buildClueDetective();
    case 'think-shadow-match':
      return buildShadowMatch();
    case 'think-logic-pair':
      return buildLogicPairs();
    default:
      return buildOddOneOut();
  }
}

/** 3.1 Ai Khác Biệt Nhỉ? (Show a group of 2-3 matching friends above; pick the 1 friend below who does NOT belong!) */
function buildOddOneOut() {
  const bank = shuffle([
    {
      prompt: 'Khung trên là nhóm TRÁI CÂY. Trong 2 hình bên dưới, hình nào KHÁC NHÓM (không phải trái cây)?',
      hint: 'Xe ô tô dùng để chạy trên đường, không phải trái cây ăn được con nhé!',
      explain: 'Đúng rồi! Xe ô tô là phương tiện giao thông, khác với nhóm trái cây!',
      groupHtml: `${renderIconSvg('apple', 52)}${renderIconSvg('banana', 52)}${renderIconSvg('strawberry', 52)}`,
      odd: { visual: renderIconSvg('car', 86), label: 'Xe ô tô', speak: 'xe ô tô' },
      same: { visual: renderIconSvg('orange', 86), label: 'Quả cam', speak: 'quả cam' },
      extra: [{ visual: renderIconSvg('banana', 86), label: 'Quả chuối', speak: 'quả chuối' }, { visual: renderIconSvg('grape', 86), label: 'Chùm nho', speak: 'chùm nho' }],
    },
    {
      prompt: 'Khung trên là các bạn BIẾT BAY trên bầu trời. Bạn nào bên dưới KHÔNG BIẾT BAY?',
      hint: 'Chú cá vàng bơi dưới nước, không có cánh để bay trên trời đâu con!',
      explain: 'Chính xác! Chú cá vàng sống dưới nước, khác với các bạn biết bay!',
      groupHtml: `${renderIconSvg('butterfly', 52)}${renderIconSvg('bee', 52)}${renderIconSvg('owl', 52)}`,
      odd: { visual: renderIconSvg('fish', 86), label: 'Chú cá vàng', speak: 'chú cá vàng' },
      same: { visual: renderIconSvg('butterfly', 86), label: 'Bạn bướm', speak: 'bạn bướm' },
      extra: [{ visual: renderIconSvg('bee', 86), label: 'Bạn ong', speak: 'bạn ong' }, { visual: renderIconSvg('owl', 86), label: 'Bạn cú mèo', speak: 'bạn cú mèo' }],
    },
    {
      prompt: 'Khung trên toàn là hình MÀU ĐỎ. Hình nào bên dưới có MÀU KHÁC?',
      hint: 'Con tìm hình có màu xanh dương, khác với màu đỏ ở trên nhé!',
      explain: 'Mắt bé tinh quá! Hình xanh dương khác màu với nhóm màu đỏ!',
      groupHtml: `${renderShapeSvg('circle', 'red', 52)}${renderShapeSvg('square', 'red', 52)}${renderShapeSvg('star', 'red', 52)}`,
      odd: { visual: renderShapeSvg('circle', 'blue', 86, { cute: true }), label: 'Tròn xanh dương', speak: 'hình tròn xanh dương' },
      same: { visual: renderShapeSvg('heart', 'red', 86, { cute: true }), label: 'Trái tim đỏ', speak: 'trái tim đỏ' },
      extra: [
        { visual: renderShapeSvg('square', 'red', 86, { cute: true }), label: 'Hình vuông đỏ', speak: 'hình vuông đỏ' },
        { visual: renderShapeSvg('star', 'red', 86, { cute: true }), label: 'Ngôi sao đỏ', speak: 'ngôi sao đỏ' },
      ],
    },
    {
      prompt: 'Khung trên toàn là HÌNH VUÔNG. Hình nào bên dưới KHÔNG PHẢI hình vuông?',
      hint: 'Hình tròn không có góc nhọn, khác với các hình vuông có bốn góc!',
      explain: 'Chuẩn luôn! Hình tròn khác với nhóm hình vuông!',
      groupHtml: `${renderShapeSvg('square', 'yellow', 52)}${renderShapeSvg('square', 'green', 52)}${renderShapeSvg('square', 'purple', 52)}`,
      odd: { visual: renderShapeSvg('circle', 'orange', 86, { cute: true }), label: 'Hình tròn', speak: 'hình tròn' },
      same: { visual: renderShapeSvg('square', 'blue', 86, { cute: true }), label: 'Vuông xanh dương', speak: 'hình vuông xanh dương' },
      extra: [
        { visual: renderShapeSvg('square', 'green', 86, { cute: true }), label: 'Vuông xanh lá', speak: 'hình vuông xanh lá' },
        { visual: renderShapeSvg('square', 'red', 86, { cute: true }), label: 'Vuông đỏ', speak: 'hình vuông đỏ' },
      ],
    },
    {
      prompt: 'Khung trên là các bạn ĐỘNG VẬT. Hình nào bên dưới KHÔNG PHẢI động vật?',
      hint: 'Đoàn tàu là đồ chơi và phương tiện giao thông, không phải con vật!',
      explain: 'Giỏi quá! Đoàn tàu không phải bạn động vật đâu nhé!',
      groupHtml: `${renderIconSvg('bear', 52)}${renderIconSvg('bunny', 52)}${renderIconSvg('fox', 52)}`,
      odd: { visual: renderIconSvg('train', 86), label: 'Đoàn tàu', speak: 'đoàn tàu' },
      same: { visual: renderIconSvg('cat', 86), label: 'Mèo Cam', speak: 'bạn mèo cam' },
      extra: [{ visual: renderIconSvg('frog', 86), label: 'Ếch xanh', speak: 'bạn ếch xanh' }, { visual: renderIconSvg('duck', 86), label: 'Vịt vàng', speak: 'bạn vịt vàng' }],
    },
  ]);

  return bank.map((q) => {
    const pair = buildTwoChoice(q.odd, q.same, q.extra);
    return {
      quadPrompt: q.prompt.replace(/Trong 2 hình/g, 'Trong các hình'),
      prompt: q.prompt,
      speakPrompt: q.prompt,
      hint: q.hint,
      correctExplain: q.explain,
      questionHtml: `<div style="display:flex;gap:14px;align-items:center;">${q.groupHtml}</div>`,
      ...pair,
    };
  });
}

/** 3.2 Chọn Đúng Giỏ Phân Loại */
function buildSortBaskets() {
  const items = shuffle([
    {
      itemSvg: renderShapeSvg('circle', 'red', 78, { cute: true }),
      itemName: 'Hình tròn đỏ',
      prompt: 'Hình tròn đỏ này xếp vào giỏ nào cho đúng nhé bé?',
      hint: 'Hình tròn không có cạnh thẳng, bỏ vào giỏ Hình Tròn nha con!',
      good: { visual: renderShapeSvg('circle', 'blue', 76), label: 'Giỏ Hình Tròn', speak: 'giỏ hình tròn' },
      bad: { visual: renderShapeSvg('square', 'orange', 76), label: 'Giỏ Hình Vuông', speak: 'giỏ hình vuông' },
      extra: [{ visual: renderShapeSvg('triangle', 'green', 76), label: 'Giỏ Tam Giác', speak: 'giỏ hình tam giác' }, { visual: renderShapeSvg('star', 'yellow', 76), label: 'Giỏ Ngôi Sao', speak: 'giỏ ngôi sao' }],
    },
    {
      itemSvg: renderIconSvg('strawberry', 78),
      itemName: 'Quả dâu tây',
      prompt: 'Quả dâu tây ngon ngọt thuộc giỏ nào nhỉ?',
      hint: 'Dâu tây là loại quả ăn được, bỏ vào giỏ Trái Cây nha bé!',
      good: { visual: renderIconSvg('apple', 76), label: 'Giỏ Trái Cây', speak: 'giỏ trái cây' },
      bad: { visual: renderIconSvg('car', 76), label: 'Giỏ Xe Cộ', speak: 'giỏ xe cộ' },
      extra: [{ visual: renderIconSvg('bear', 76), label: 'Giỏ Con Vật', speak: 'giỏ con vật' }, { visual: renderIconSvg('drum', 76), label: 'Giỏ Nhạc Cụ', speak: 'giỏ nhạc cụ' }],
    },
    {
      itemSvg: renderIconSvg('bunny', 78),
      itemName: 'Bạn Thỏ Ngọc',
      prompt: 'Bạn Thỏ Ngọc về ngôi nhà nào cho đúng nhóm nhỉ?',
      hint: 'Thỏ Ngọc là bạn động vật dễ thương đó con!',
      good: { visual: renderIconSvg('bear', 76), label: 'Nhà Động Vật', speak: 'nhà động vật' },
      bad: { visual: renderIconSvg('cupcake', 76), label: 'Giỏ Bánh Kẹo', speak: 'giỏ bánh kẹo' },
      extra: [{ visual: renderIconSvg('car', 76), label: 'Giỏ Xe Cộ', speak: 'giỏ xe cộ' }, { visual: renderIconSvg('leaf', 76), label: 'Giỏ Cây Lá', speak: 'giỏ cây lá' }],
    },
    {
      itemSvg: renderShapeSvg('star', 'blue', 78, { cute: true }),
      itemName: 'Ngôi sao xanh dương',
      prompt: 'Phân loại theo MÀU SẮC: Ngôi sao xanh dương vào giỏ màu nào?',
      hint: 'Ngôi sao có màu xanh dương giống giỏ Màu Xanh Dương đó bé!',
      good: { visual: renderShapeSvg('heart', 'blue', 76), label: 'Giỏ Màu Xanh Dương', speak: 'giỏ màu xanh dương' },
      bad: { visual: renderShapeSvg('heart', 'red', 76), label: 'Giỏ Màu Đỏ', speak: 'giỏ màu đỏ' },
      extra: [{ visual: renderShapeSvg('heart', 'yellow', 76), label: 'Giỏ Màu Vàng', speak: 'giỏ màu vàng' }, { visual: renderShapeSvg('heart', 'purple', 76), label: 'Giỏ Màu Tím', speak: 'giỏ màu tím' }],
    },
    {
      itemSvg: renderIconSvg('train', 78),
      itemName: 'Đoàn tàu hỏa',
      prompt: 'Đoàn tàu hỏa xếp vào nhóm nào cho đúng bé ơi?',
      hint: 'Đoàn tàu dùng để chở khách đi lại, thuộc nhóm Phương Tiện nhé!',
      good: { visual: renderIconSvg('car', 76), label: 'Nhóm Phương Tiện', speak: 'nhóm phương tiện' },
      bad: { visual: renderIconSvg('rose', 76), label: 'Nhóm Hoa Lá', speak: 'nhóm hoa lá' },
      extra: [{ visual: renderIconSvg('cat', 76), label: 'Nhóm Con Vật', speak: 'nhóm con vật' }, { visual: renderIconSvg('apple', 76), label: 'Nhóm Trái Cây', speak: 'nhóm trái cây' }],
    },
  ]);

  return items.map((it) => {
    const pair = buildTwoChoice(it.good, it.bad, it.extra);
    return {
      prompt: it.prompt,
      speakPrompt: it.prompt,
      hint: it.hint,
      correctExplain: `Tuyệt vời! ${it.itemName} đã về đúng ${it.good.label.toLowerCase()} rồi!`,
      questionHtml: `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;">${it.itemSvg}<span class="pill pill-sun">${it.itemName}</span></div>`,
      ...pair,
    };
  });
}

/** 3.3 Thám Tử 2 Dấu Hiệu (Shape + Color) */
function buildClueDetective() {
  const shapes = shuffle([
    { key: 'circle', name: 'Hình tròn' },
    { key: 'square', name: 'Hình vuông' },
    { key: 'triangle', name: 'Hình tam giác' },
    { key: 'star', name: 'Ngôi sao' },
    { key: 'heart', name: 'Trái tim' },
  ]);
  const colors = shuffle(['red', 'blue', 'yellow', 'green', 'purple']);

  return shapes.map((sh, i) => {
    const col = colors[i];
    const altShape = shapes[(i + 1) % shapes.length];
    const altCol = colors[(i + 1) % colors.length];
    // Alternate between same-shape-wrong-color and wrong-shape-same-color distractors
    const wrongShape = i % 2 === 0 ? sh : altShape;
    const wrongCol = i % 2 === 0 ? altCol : col;

    const pair = buildTwoChoice(
      {
        visual: renderShapeSvg(sh.key, col, 94, { cute: true }),
        label: `${sh.name} ${SHAPE_COLORS[col].name}`,
        speak: `${sh.name} màu ${SHAPE_COLORS[col].name}`,
      },
      {
        visual: renderShapeSvg(wrongShape.key, wrongCol, 94, { cute: true }),
        label: `${wrongShape.name} ${SHAPE_COLORS[wrongCol].name}`,
        speak: `${wrongShape.name} màu ${SHAPE_COLORS[wrongCol].name}`,
      },
      (() => {
        const combos = [];
        for (const s2 of shapes) for (const c2 of colors) {
          const sameShape = s2.key === sh.key;
          const sameCol = c2 === col;
          // Chỉ đúng MỘT dấu hiệu -> đáp án sai nhưng hợp lý
          if (sameShape !== sameCol) combos.push({ s2, c2 });
        }
        return pickDistinctItems(combos, [`${wrongShape.key}-${wrongCol}`], 2, (x) => `${x.s2.key}-${x.c2}`).map(({ s2, c2 }) => ({
          visual: renderShapeSvg(s2.key, c2, 94, { cute: true }),
          label: `${s2.name} ${SHAPE_COLORS[c2].name}`,
          speak: `${s2.name} màu ${SHAPE_COLORS[c2].name}`,
        }));
      })()
    );

    return {
      prompt: `Thám tử nhí tìm giúp Cô Trang: ${sh.name.toUpperCase()} màu ${SHAPE_COLORS[col].name.toUpperCase()}!`,
      speakPrompt: `Con nghe hai dấu hiệu nhé... vừa là ${sh.name}, vừa có màu ${SHAPE_COLORS[col].name}. Là hình bên nào nhỉ?`,
      quadSpeakPrompt: `Con nghe hai dấu hiệu nhé... vừa là ${sh.name}, vừa có màu ${SHAPE_COLORS[col].name}. Là hình nào nhỉ?`,
      hint: `Kiểm tra đủ hai điều: đúng ${sh.name.toLowerCase()} và đúng màu ${SHAPE_COLORS[col].name} nha con!`,
      correctExplain: `Siêu thám tử của cô Trang! Đúng là ${sh.name.toLowerCase()} màu ${SHAPE_COLORS[col].name}!`,
      questionHtml: `
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <span class="pill pill-sky">🔎 Hình: ${sh.name}</span>
          <span class="pill pill-pink">🎨 Màu: ${SHAPE_COLORS[col].name}</span>
        </div>
      `,
      ...pair,
    };
  });
}

/** 3.4 Ghép Bóng Hình Bí Ẩn */
function buildShadowMatch() {
  const shapes = shuffle([
    { key: 'star', name: 'Ngôi sao' },
    { key: 'heart', name: 'Trái tim' },
    { key: 'triangle', name: 'Hình tam giác' },
    { key: 'diamond', name: 'Hình thoi' },
    { key: 'circle', name: 'Hình tròn' },
  ]);
  const colors = ['yellow', 'red', 'green', 'blue', 'purple'];

  return shapes.map((sh, i) => {
    const alt = shapes[(i + 1) % shapes.length];
    const pair = buildTwoChoice(
      {
        visual: renderShapeSvg(sh.key, 'red', 92, { silhouette: true }),
        label: 'Bóng này',
        speak: '',
      },
      {
        visual: renderShapeSvg(alt.key, 'red', 92, { silhouette: true }),
        label: 'Bóng này',
        speak: '',
      },
      pickDistinctItems(shapes, [sh.key, alt.key], 2, (x) => x.key).map((o) => ({
        visual: renderShapeSvg(o.key, 'red', 92, { silhouette: true }),
        label: 'Bóng',
        speak: '',
      }))
    );
    pair.leftChoice.label = 'Bóng bên Trái';
    pair.rightChoice.label = 'Bóng bên Phải';

    return {
      prompt: 'Bé nghiêng đầu chọn chiếc BÓNG ĐEN giống hệt hình mẫu ở trên nhé!',
      speakPrompt: `Con nhìn đường viền của ${sh.name} ở trên rồi chọn chiếc bóng đen giống hệt bên trái hay bên phải nhé!`,
      quadSpeakPrompt: `Con nhìn đường viền của ${sh.name} ở trên rồi chạm vào chiếc bóng đen giống hệt nhé!`,
      hint: `Hình mẫu là ${sh.name.toLowerCase()}, chiếc bóng cũng có đúng hình dáng đó nha con!`,
      correctExplain: `Mắt bé tinh quá! Đúng là chiếc bóng của ${sh.name.toLowerCase()} rồi!`,
      questionHtml: `<div style="background:#FFF9E6;border:3px solid #FAD564;border-radius:22px;padding:12px 26px;">${renderShapeSvg(sh.key, colors[i], 82, { cute: true })}</div>`,
      ...pair,
    };
  });
}

/** 3.5 Cặp Đôi Ăn Ý (Logical associations for 4–5yo) */
function buildLogicPairs() {
  const pairs = shuffle([
    {
      cue: { svg: renderIconSvg('bee', 80), name: 'Bạn Ong Vàng' },
      prompt: 'Bạn Ong Vàng thích bay đến tìm gì để hút mật ngọt nhỉ?',
      hint: 'Ong vàng hút mật từ bông hoa thơm đó con!',
      good: { visual: renderIconSvg('rose', 86), label: 'Bông hoa hồng', speak: 'bông hoa hồng' },
      bad: { visual: renderIconSvg('car', 86), label: 'Xe ô tô', speak: 'xe ô tô' },
      extra: [{ visual: renderIconSvg('train', 86), label: 'Đoàn tàu', speak: 'đoàn tàu' }, { visual: renderIconSvg('drum', 86), label: 'Cái trống', speak: 'cái trống' }],
    },
    {
      cue: { svg: renderIconSvg('trophy', 80), name: 'Vô địch Toán Nhí' },
      prompt: 'Bạn nhỏ làm toán giỏi được trao Cúp Vàng và món quà nào đi cùng nhỉ?',
      hint: 'Vương miện vàng đi cùng chiếc cúp vô địch thật oai đó bé!',
      good: { visual: renderIconSvg('crown', 86), label: 'Vương miện vàng', speak: 'vương miện vàng' },
      bad: { visual: renderIconSvg('banana', 86), label: 'Quả chuối', speak: 'quả chuối' },
      extra: [{ visual: renderIconSvg('frog', 86), label: 'Bạn ếch', speak: 'bạn ếch' }, { visual: renderIconSvg('umbrella', 86), label: 'Chiếc ô', speak: 'chiếc ô' }],
    },
    {
      cue: { svg: renderIconSvg('rocket', 80), name: 'Tên Lửa Bay Cao' },
      prompt: 'Tên lửa bay lên bầu trời sẽ gặp bạn nào lấp lánh trên cao?',
      hint: 'Ngôi sao lấp lánh ở trên bầu trời cao cùng tên lửa đó con!',
      good: { visual: renderIconSvg('star_gold', 86), label: 'Ngôi sao trên trời', speak: 'ngôi sao' },
      bad: { visual: renderIconSvg('fish', 86), label: 'Chú cá dưới nước', speak: 'chú cá vàng' },
      extra: [{ visual: renderIconSvg('carrot', 86), label: 'Củ cà rốt', speak: 'củ cà rốt' }, { visual: renderIconSvg('car', 86), label: 'Xe ô tô', speak: 'xe ô tô' }],
    },
    {
      cue: { svg: renderIconSvg('cupcake', 80), name: 'Tiệc Sinh Nhật' },
      prompt: 'Bữa tiệc sinh nhật có Bánh Kem thì thường trang trí thêm gì cho rực rỡ?',
      hint: 'Những quả bóng bay đầy màu sắc rất hợp với tiệc sinh nhật đó con!',
      good: { visual: renderIconSvg('balloon', 86), label: 'Bóng bay rực rỡ', speak: 'bóng bay' },
      bad: { visual: renderIconSvg('frog', 86), label: 'Bạn ếch xanh', speak: 'bạn ếch xanh' },
      extra: [{ visual: renderIconSvg('toothbrush', 86), label: 'Bàn chải', speak: 'bàn chải đánh răng' }, { visual: renderIconSvg('leaf', 86), label: 'Chiếc lá', speak: 'chiếc lá' }],
    },
    {
      cue: { svg: renderIconSvg('sun', 80), name: 'Mặt Trời Sau Cơn Mưa' },
      prompt: 'Khi mưa tạnh và ông Mặt Trời tỏa nắng, trên bầu trời hay xuất hiện gì tuyệt đẹp?',
      hint: 'Cầu vồng bảy sắc lung linh hiện ra sau cơn mưa có nắng đó bé!',
      good: { visual: renderIconSvg('rainbow', 86), label: 'Cầu vồng bảy sắc', speak: 'cầu vồng' },
      bad: { visual: renderIconSvg('train', 86), label: 'Đoàn tàu hỏa', speak: 'đoàn tàu' },
      extra: [{ visual: renderIconSvg('cupcake', 86), label: 'Bánh kem', speak: 'bánh kem' }, { visual: renderIconSvg('bed', 86), label: 'Chiếc giường', speak: 'chiếc giường' }],
    },
  ]);

  return pairs.map((p) => {
    const pair = buildTwoChoice(p.good, p.bad, p.extra);
    return {
      prompt: p.prompt,
      speakPrompt: p.prompt,
      hint: p.hint,
      correctExplain: `Đúng rồi! ${p.cue.name} và ${p.good.label.toLowerCase()} là cặp đôi cực kỳ ăn ý!`,
      questionHtml: `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;">${p.cue.svg}<span class="pill pill-plum">${p.cue.name}</span></div>`,
      ...pair,
    };
  });
}
