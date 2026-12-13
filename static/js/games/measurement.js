/**
 * Topic 4: Kích Thước & Đo Lường — 5 Hands-Free 2-Choice Games (Cô Trang).
 * - meas-compare: So Sánh Cao – Dài – To
 * - meas-order: Hàng Nào Xếp Đúng Thứ Tự?
 * - meas-blocks: Đo Bút Chì Bằng Khối Vuông (Exact 48x48px flush blocks!)
 * - meas-heavy-light: Nặng Hơn Hay Nhẹ Hơn? (Bập bênh vui)
 * - meas-full-empty: Cốc Nào Đầy Hơn – Vơi Hơn?
 */

import { numberToWordVN } from '../coach-lines.js';
import { renderSizedProp, renderGlassSvg, renderSeesawSvg, renderIconSvg } from '../svg-art.js';
import { shuffle, buildTwoChoice, pickDistinctNumbers, pickDistinctItems } from './engine.js';

export function buildMeasurementRounds(gameId) {
  switch (gameId) {
    case 'meas-compare':
      return buildCompareSize();
    case 'meas-order':
      return buildOrderSize();
    case 'meas-blocks':
      return buildMeasureBlocks();
    case 'meas-heavy-light':
      return buildHeavyLight();
    case 'meas-full-empty':
      return buildFullEmpty();
    default:
      return buildCompareSize();
  }
}

/** 4.1 So Sánh Cao – Dài – To */
function buildCompareSize() {
  const bank = shuffle([
    {
      prompt: 'Bé nhìn 2 bạn Hươu Cao Cổ! Bạn bên nào CAO hơn nhé?',
      quad: 'Bé nhìn các bạn Hươu Cao Cổ! Bạn nào CAO nhất nhé?',
      hint: 'Bạn hươu cao hơn có cái cổ vươn cao lên trời đó con!',
      kind: 'giraffe',
      good: { scale: 0.96, color: '#FFD04C', label: 'Hươu cao' },
      bad: { scale: 0.28, color: '#FFD04C', label: 'Hươu thấp' },
    },
    {
      prompt: 'Cây thông bên nào THẤP hơn nhỉ bé ơi?',
      quad: 'Cây thông nào THẤP nhất nhỉ bé ơi?',
      hint: 'Con tìm cây thông nhỏ xinh thấp hơn nha!',
      kind: 'tree',
      good: { scale: 0.25, color: '#28C77B', label: 'Cây thấp' },
      bad: { scale: 0.95, color: '#1B8F56', label: 'Cây cao' },
    },
    {
      prompt: 'Chiếc bút chì bên nào DÀI hơn?',
      quad: 'Chiếc bút chì nào DÀI nhất?',
      hint: 'So sánh chiều ngang của hai chiếc bút chì xem bên nào dài hơn nhé!',
      kind: 'pencil',
      good: { scale: 0.96, color: '#FFB800', label: 'Bút dài' },
      bad: { scale: 0.2, color: '#FF6B6B', label: 'Bút ngắn' },
    },
    {
      prompt: 'Quả bóng bên nào TO hơn?',
      quad: 'Quả bóng nào TO nhất?',
      hint: 'Quả bóng to hơn tròn lớn hơn hẳn quả bóng nhỏ đó con!',
      kind: 'ball',
      good: { scale: 0.96, color: '#2E9BFF', label: 'Bóng to' },
      bad: { scale: 0.2, color: '#FF6B6B', label: 'Bóng nhỏ' },
    },
    {
      prompt: 'Bạn Gấu Nâu bên nào NHỎ hơn?',
      quad: 'Bạn Gấu Nâu nào NHỎ nhất?',
      hint: 'Tìm bạn Gấu Em nhỏ nhắn hơn bạn Gấu Bố nhé!',
      kind: 'bear',
      good: { scale: 0.2, color: '#B5723F', label: 'Gấu nhỏ' },
      bad: { scale: 0.95, color: '#B5723F', label: 'Gấu to' },
    },
  ]);

  return bank.map((q) => {
    const pair = buildTwoChoice(
      {
        visual: `<div style="display:flex;align-items:flex-end;justify-content:center;min-height:142px;">${renderSizedProp(q.kind, q.good.scale, q.good.color)}</div>`,
        label: '',
        speak: '',
      },
      {
        visual: `<div style="display:flex;align-items:flex-end;justify-content:center;min-height:142px;">${renderSizedProp(q.kind, q.bad.scale, q.bad.color)}</div>`,
        label: '',
        speak: '',
      },
      // Đáp án phụ: luôn nằm giữa -> đáp án đúng vẫn là cao/dài/to NHẤT (hoặc thấp/ngắn/nhỏ NHẤT)
      (q.good.scale > q.bad.scale ? [0.5, 0.68] : [0.5, 0.72]).map((sc) => ({
        visual: `<div style="display:flex;align-items:flex-end;justify-content:center;min-height:142px;">${renderSizedProp(q.kind, sc, q.bad.color)}</div>`,
        label: '',
        speak: '',
      }))
    );
    pair.leftChoice.label = 'Bên Trái';
    pair.rightChoice.label = 'Bên Phải';

    return {
      quadPrompt: q.quad,
      quadSpeakPrompt: q.quad,
      prompt: q.prompt,
      speakPrompt: q.prompt,
      hint: q.hint,
      correctExplain: 'Mắt bé so sánh kích thước chuẩn quá! Cô Trang khen bé nhé!',
      ...pair,
    };
  });
}

/** 4.2 Hàng Nào Xếp Đúng Thứ Tự? (Ascending vs Scrambled) */
function buildOrderSize() {
  const cases = shuffle([
    { kind: 'tree', dir: 'asc', color: '#25C27A', prompt: 'Hàng nào xếp 3 cây thông đúng từ THẤP đến CAO?' },
    { kind: 'ball', dir: 'asc', color: '#2E9BFF', prompt: 'Hàng nào xếp 3 quả bóng đúng từ NHỎ đến TO?' },
    { kind: 'bear', dir: 'desc', color: '#B5723F', prompt: 'Hàng nào xếp gia đình Gấu đúng từ TO đến NHỎ?' },
    { kind: 'giraffe', dir: 'desc', color: '#FFD04C', prompt: 'Hàng nào xếp 3 bạn Hươu đúng từ CAO đến THẤP?' },
    { kind: 'ball', dir: 'desc', color: '#FF6B6B', prompt: 'Hàng nào xếp 3 quả bóng đúng từ TO đến NHỎ?' },
  ]);

  const rowOf = (kind, scales, color) => `
    <div style="display:flex;align-items:flex-end;justify-content:center;gap:8px;min-height:110px;">
      ${scales.map((s) => renderSizedProp(kind, s * 0.56, color)).join('')}
    </div>`;

  return cases.map((c) => {
    const goodScales = c.dir === 'asc' ? [0.16, 0.56, 1.0] : [1.0, 0.56, 0.16];
    const badScales = c.dir === 'asc' ? [0.98, 0.18, 0.62] : [0.22, 0.98, 0.56];
    // Đáp án phụ: hàng xếp ngược chiều + một hàng lộn xộn khác
    const extraRows = c.dir === 'asc' ? [[1.0, 0.56, 0.16], [0.56, 0.16, 1.0]] : [[0.16, 0.56, 1.0], [0.56, 1.0, 0.16]];
    const pair = buildTwoChoice(
      { visual: rowOf(c.kind, goodScales, c.color), label: 'Hàng này', speak: '' },
      { visual: rowOf(c.kind, badScales, c.color), label: 'Hàng này', speak: '' },
      extraRows.map((sc) => ({ visual: rowOf(c.kind, sc, c.color), label: 'Hàng', speak: '' }))
    );
    pair.leftChoice.label = 'Hàng bên Trái';
    pair.rightChoice.label = 'Hàng bên Phải';

    return {
      prompt: c.prompt,
      speakPrompt: `${c.prompt} Bé nhìn từ trái sang phải nhé!`,
      hint:
        c.dir === 'asc'
          ? 'Hàng đúng sẽ bắt đầu bằng bạn bé nhất rồi lớn dần lên như bậc thang đó con!'
          : 'Hàng đúng sẽ bắt đầu bằng bạn to cao nhất rồi nhỏ dần xuống đó con!',
      correctExplain: 'Xuất sắc! Bé nhận ra hàng xếp đúng thứ tự ngay lập tức!',
      ...pair,
    };
  });
}

/** 4.3 Đo Bút Chì Bằng Khối Vuông (Exact 48x48px flush blocks) */
function buildMeasureBlocks() {
  const blockColors = ['#FF6B6B', '#FFB800', '#25C27A', '#2E9BFF', '#8B68F6', '#FF5DA2', '#FF8A3D'];
  const lengths = shuffle([2, 3, 4, 5, 6, 7]).slice(0, 5);
  const pencils = shuffle([
    { name: 'bút chì xanh', color: '#2E9BFF' },
    { name: 'bút chì đỏ', color: '#FF6B6B' },
    { name: 'bút chì vàng', color: '#FFB800' },
    { name: 'bút chì tím', color: '#8B68F6' },
    { name: 'bút chì xanh lá', color: '#25C27A' },
  ]);

  return lengths.map((len, idx) => {
    const pen = pencils[idx % pencils.length];
    const totalPx = len * 48;
    const tipX = totalPx - 1.25;
    const wrong = len >= 6 ? len - 1 : len + 1;

    const pair = buildTwoChoice(
      {
        visual: `<div style="font-family:var(--font-display);font-size:4rem;font-weight:800;color:var(--mint-600);">${len}</div>`,
        label: `${len} khối vuông`,
        speak: `${numberToWordVN(len)} khối vuông`,
      },
      {
        visual: `<div style="font-family:var(--font-display);font-size:4rem;font-weight:800;color:var(--orange-500);">${wrong}</div>`,
        label: `${wrong} khối vuông`,
        speak: `${numberToWordVN(wrong)} khối vuông`,
      },
      pickDistinctNumbers([len, wrong], 2, 1, 9, len).map((n, i) => ({
        visual: `<div style="font-family:var(--font-display);font-size:4rem;font-weight:800;color:${i ? 'var(--plum-500)' : '#0EA5E9'};">${n}</div>`,
        label: `${n} khối vuông`,
        speak: `${numberToWordVN(n)} khối vuông`,
      }))
    );

    return {
      prompt: `Bé đếm các khối vuông bên dưới xem chiếc ${pen.name} dài bằng mấy khối vuông nhé!`,
      speakPrompt: `Con đếm các khối vuông xếp khít ngay dưới chiếc ${pen.name} xem bút chì dài bằng mấy khối vuông nhỉ?`,
      hint: `Mình đếm lần lượt từng ô vuông màu từ trái sang phải là ${numberToWordVN(len)} khối vuông đó con!`,
      correctExplain: `Đúng rồi! Chiếc ${pen.name} dài đúng bằng ${numberToWordVN(len)} khối vuông!`,
      questionHtml: `
        <div class="measure-stage" style="padding:14px 18px;">
          <svg width="${totalPx}" height="44" viewBox="0 0 ${totalPx} 44" aria-hidden="true">
            <rect x="1.25" y="7" width="22.75" height="30" rx="6" fill="#FF8FA3" stroke="#C84660" stroke-width="2.5"/>
            <rect x="24" y="7" width="${totalPx - 54}" height="30" fill="${pen.color}" stroke="#1F2A44" stroke-width="2.5"/>
            <polygon points="${totalPx - 30},7 ${tipX},22 ${totalPx - 30},37" fill="#FDE6B1" stroke="#1F2A44" stroke-width="2.5" stroke-linejoin="round"/>
            <polygon points="${totalPx - 12},16 ${tipX},22 ${totalPx - 12},28" fill="#1F2A44"/>
          </svg>
          <div class="unit-blocks-row">
            ${Array.from({ length: len })
              .map((_, i) => `<div class="unit-block" style="background:${blockColors[i % blockColors.length]};">${i + 1}</div>`)
              .join('')}
          </div>
        </div>
      `,
      ...pair,
    };
  });
}

/** 4.4 Nặng Hơn Hay Nhẹ Hơn? (Seesaw balance) */
function buildHeavyLight() {
  const rounds = shuffle([
    {
      heavySide: 'left',
      leftIcon: 'bear',
      leftName: 'Bạn Gấu Nâu',
      rightIcon: 'butterfly',
      rightName: 'Bạn Bướm Xanh',
      askHeavy: true,
    },
    {
      heavySide: 'right',
      leftIcon: 'bee',
      leftName: 'Bạn Ong Vàng',
      rightIcon: 'car',
      rightName: 'Xe Ô Tô',
      askHeavy: true,
    },
    {
      heavySide: 'left',
      leftIcon: 'train',
      leftName: 'Đoàn Tàu',
      rightIcon: 'balloon',
      rightName: 'Quả Bóng Bay',
      askHeavy: false,
    },
    {
      heavySide: 'right',
      leftIcon: 'strawberry',
      leftName: 'Quả Dâu Tây',
      rightIcon: 'bear',
      rightName: 'Bạn Gấu Nâu',
      askHeavy: false,
    },
    {
      heavySide: 'left',
      leftIcon: 'car',
      leftName: 'Xe Ô Tô',
      rightIcon: 'rose',
      rightName: 'Bông Hoa Hồng',
      askHeavy: true,
    },
  ]);

  return rounds.map((r) => {
    const heavyItem = r.heavySide === 'left'
      ? { icon: r.leftIcon, name: r.leftName }
      : { icon: r.rightIcon, name: r.rightName };
    const lightItem = r.heavySide === 'left'
      ? { icon: r.rightIcon, name: r.rightName }
      : { icon: r.leftIcon, name: r.leftName };
    const target = r.askHeavy ? heavyItem : lightItem;
    const other = r.askHeavy ? lightItem : heavyItem;

    // Keep left card matching left side of seesaw, right card matching right side!
    const correctSide = r.askHeavy ? r.heavySide : r.heavySide === 'left' ? 'right' : 'left';
    const LIGHT_POOL = [
      { icon: 'butterfly', name: 'Bạn Bướm Xanh' },
      { icon: 'bee', name: 'Bạn Ong Vàng' },
      { icon: 'rose', name: 'Bông Hoa Hồng' },
      { icon: 'strawberry', name: 'Quả Dâu Tây' },
      { icon: 'leaf', name: 'Chiếc Lá' },
    ];
    const HEAVY_POOL = [
      { icon: 'car', name: 'Xe Ô Tô' },
      { icon: 'train', name: 'Đoàn Tàu' },
      { icon: 'elephant', name: 'Bạn Voi' },
      { icon: 'whale', name: 'Cá Voi' },
      { icon: 'bear', name: 'Bạn Gấu Nâu' },
    ];
    const extraChoices = pickDistinctItems(r.askHeavy ? LIGHT_POOL : HEAVY_POOL, [r.leftIcon, r.rightIcon], 2, (x) => x.icon).map(
      (x) => ({ visual: renderIconSvg(x.icon, 82), label: x.name, speak: x.name })
    );
    return {
      extraChoices,
      quadPrompt: r.askHeavy
        ? 'Nhìn chiếc bập bênh kìa! Bạn nào trên bập bênh NẶNG hơn nên làm bập bênh nghiêng xuống thấp?'
        : 'Nhìn chiếc bập bênh kìa! Bạn nào trên bập bênh NHẸ hơn nên được nâng bổng lên cao?',
      prompt: r.askHeavy
        ? 'Nhìn chiếc bập bênh kìa! Bạn nào NẶNG hơn nên làm bập bênh nghiêng xuống thấp?'
        : 'Nhìn chiếc bập bênh kìa! Bạn nào NHẸ hơn nên được nâng bổng lên cao?',
      speakPrompt: r.askHeavy
        ? 'Bé nhìn chiếc bập bênh ở trên nhé... bạn nào nặng hơn nên ấn đầu bập bênh xuống thấp nhỉ?'
        : 'Bé nhìn chiếc bập bênh ở trên nhé... bạn nào nhẹ hơn nên bay bổng lên cao nhỉ?',
      hint: r.askHeavy
        ? 'Bên nào nặng hơn thì đầu bập bênh bên đó sẽ chúi xuống sát mặt đất đó con!'
        : 'Bên nào nhẹ hơn thì đầu bập bênh bên đó sẽ nâng cao lên trời đó con!',
      correctExplain: `Giỏi quá! ${target.name} ${r.askHeavy ? 'nặng hơn' : 'nhẹ hơn'} ${other.name}!`,
      questionHtml: renderSeesawSvg(r.heavySide, r.leftIcon, r.rightIcon),
      leftChoice: {
        visual: renderIconSvg(r.leftIcon, 82),
        label: r.leftName,
        speak: r.leftName,
      },
      rightChoice: {
        visual: renderIconSvg(r.rightIcon, 82),
        label: r.rightName,
        speak: r.rightName,
      },
      correctSide,
    };
  });
}

/** 4.5 Cốc Nào Đầy Hơn – Vơi Hơn? */
function buildFullEmpty() {
  // extra: 2 cốc phụ luôn VƠI hơn cốc đúng (hỏi đầy nhất) hoặc ĐẦY hơn cốc đúng (hỏi vơi nhất)
  const qs = shuffle([
    { askFull: true, a: 'full', b: 'low', extra: ['half', 'quarter'], prompt: 'Cốc nước bên nào ĐẦY hơn bé nhỉ?' },
    { askFull: false, a: 'low', b: 'full', extra: ['half', 'most'], prompt: 'Cốc nước bên nào VƠI (ít nước) hơn?' },
    { askFull: true, a: 'full', b: 'half', extra: ['quarter', 'low'], prompt: 'Bé chọn cốc nước ĐẦY hơn cho bạn Thỏ uống nhé!' },
    { askFull: false, a: 'low', b: 'half', extra: ['most', 'full'], prompt: 'Cốc nước nào có ÍT nước (vơi) hơn?' },
    { askFull: true, a: 'half', b: 'low', extra: ['quarter', 'empty'], prompt: 'Trong hai cốc này, cốc bên nào NHIỀU nước hơn?' },
  ]);

  return qs.map((q) => {
    const pair = buildTwoChoice(
      { visual: renderGlassSvg(q.a, 108), label: '', speak: '' },
      { visual: renderGlassSvg(q.b, 108), label: '', speak: '' },
      q.extra.map((lv) => ({ visual: renderGlassSvg(lv, 108), label: 'Cốc', speak: '' }))
    );
    pair.leftChoice.label = 'Cốc bên Trái';
    pair.rightChoice.label = 'Cốc bên Phải';

    return {
      quadPrompt: q.askFull ? 'Cốc nước nào ĐẦY (nhiều nước) nhất bé nhỉ?' : 'Cốc nước nào VƠI (ít nước) nhất bé nhỉ?',
      prompt: q.prompt,
      speakPrompt: q.prompt,
      hint: q.askFull
        ? 'Cốc đầy hơn có mực nước xanh dâng lên cao hơn đó bé!'
        : 'Cốc vơi hơn có mực nước xanh ở thấp hơn dưới đáy đó bé!',
      correctExplain: `Chính xác! Bé nhận biết ${q.askFull ? 'đầy hơn' : 'vơi hơn'} rất nhanh!`,
      ...pair,
    };
  });
}
