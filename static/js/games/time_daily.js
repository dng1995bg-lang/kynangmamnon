/**
 * Topic 5: Thời Gian & Sinh Hoạt — 5 Hands-Free 2-Choice Games (Cô Trang).
 * - time-day-parts: Một Ngày Của Bé (Sáng – Trưa – Chiều – Tối)
 * - time-sequence: Việc Nào Xảy Ra Trước – Sau?
 * - time-clock-week: Đồng Hồ Giờ Đúng Của Bé (1h–12h)
 * - time-day-night: Ngày Nắng Hay Đêm Trăng?
 * - time-week-seasons: Lịch Tuần & Bốn Mùa Quanh Bé
 */

import { numberToWordVN } from '../coach-lines.js';
import { renderTimeScene, renderAnalogClock, renderSeasonScene } from '../svg-art.js';
import { shuffle, buildTwoChoice, pickDistinctNumbers, pickDistinctItems } from './engine.js';

const DAY_PARTS = [
  { scene: 'morning', label: 'Buổi Sáng' },
  { scene: 'noon', label: 'Buổi Trưa' },
  { scene: 'afternoon', label: 'Buổi Chiều' },
  { scene: 'night', label: 'Buổi Tối' },
];
const SEASONS = [
  { scene: 'spring', label: '🌸 Mùa Xuân' },
  { scene: 'summer', label: '☀️ Mùa Hè' },
  { scene: 'autumn', label: '🍂 Mùa Thu' },
  { scene: 'winter', label: '❄️ Mùa Đông' },
];
const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
const SCENE_LABELS = {
  seed: 'Gieo hạt giống', sprout: 'Nảy cây mầm xanh', bloom: 'Hoa nở rực rỡ',
  egg: 'Quả trứng tròn', crack: 'Vỏ trứng nứt ra', chick: 'Gà con chào đời',
  dough: 'Nhào bột bánh', bake: 'Nướng bánh trong lò', cake: 'Bánh kem thơm ngon',
  morning: 'Buổi Sáng', noon: 'Buổi Trưa', afternoon: 'Buổi Chiều', night: 'Buổi Tối',
};

export function buildTimeRounds(gameId) {
  switch (gameId) {
    case 'time-day-parts':
      return buildDayParts();
    case 'time-sequence':
      return buildTimeSequence();
    case 'time-clock-week':
      return buildClockGame();
    case 'time-day-night':
      return buildDayNight();
    case 'time-week-seasons':
      return buildWeekAndSeasons();
    default:
      return buildDayParts();
  }
}

/** 5.1 Một Ngày Của Bé (Sáng – Trưa – Chiều – Tối) */
function buildDayParts() {
  const bank = shuffle([
    {
      prompt: 'Ông mặt trời mọc, gà trống gáy vang, bé đánh răng đi học — là buổi nào?',
      good: { scene: 'morning', label: 'Buổi Sáng' },
      bad: { scene: 'night', label: 'Buổi Tối' },
      hint: 'Mặt trời mới mọc để bé đi học là Buổi Sáng đó con!',
    },
    {
      prompt: 'Mặt trời lên cao giữa bầu trời, bé ăn cơm và ngủ trưa ở lớp — là buổi nào?',
      good: { scene: 'noon', label: 'Buổi Trưa' },
      bad: { scene: 'night', label: 'Buổi Tối' },
      hint: 'Lúc mặt trời đứng bóng nắng rực rỡ là Buổi Trưa nha bé!',
    },
    {
      prompt: 'Hoàng hôn màu cam dịu nhẹ, bố mẹ đón bé tan trường về nhà — là buổi nào?',
      good: { scene: 'afternoon', label: 'Buổi Chiều' },
      bad: { scene: 'morning', label: 'Buổi Sáng' },
      hint: 'Mặt trời lặn màu cam khi tan học là Buổi Chiều đó con!',
    },
    {
      prompt: 'Bầu trời tối có trăng lưỡi liềm và ngôi sao lấp lánh, bé lên giường đi ngủ — là buổi nào?',
      good: { scene: 'night', label: 'Buổi Tối' },
      bad: { scene: 'noon', label: 'Buổi Trưa' },
      hint: 'Trăng và sao xuất hiện khi bé đi ngủ là Buổi Tối nha!',
    },
    {
      prompt: 'Ngủ dậy sau một đêm thật ngon, bé đón ánh bình minh ấm áp — bắt đầu buổi nào?',
      good: { scene: 'morning', label: 'Buổi Sáng' },
      bad: { scene: 'afternoon', label: 'Buổi Chiều' },
      hint: 'Bình minh bắt đầu ngày mới là Buổi Sáng tinh mơ đó bé!',
    },
  ]);

  return bank.map((q) => {
    const pair = buildTwoChoice(
      { visual: renderTimeScene(q.good.scene, 176, 114), label: q.good.label, speak: q.good.label },
      { visual: renderTimeScene(q.bad.scene, 176, 114), label: q.bad.label, speak: q.bad.label },
      pickDistinctItems(DAY_PARTS, [q.good.scene, q.bad.scene], 2, (x) => x.scene).map((x) => ({
        visual: renderTimeScene(x.scene, 176, 114),
        label: x.label,
        speak: x.label,
      }))
    );
    return {
      prompt: q.prompt,
      speakPrompt: q.prompt,
      hint: q.hint,
      correctExplain: `Chính xác! Đó chính là ${q.good.label}. Cô Trang khen bé!`,
      ...pair,
    };
  });
}

/** 5.2 Việc Nào Xảy Ra Trước – Sau? */
function buildTimeSequence() {
  const bank = shuffle([
    {
      prompt: 'Muốn có bông hoa đẹp, việc nào xảy ra TRƯỚC nhé bé?',
      good: { scene: 'seed', label: 'Gieo hạt giống' },
      bad: { scene: 'bloom', label: 'Hoa nở rực rỡ' },
      extra: ['sprout', 'cake'],
      hint: 'Đầu tiên mình phải gieo hạt giống xuống đất trước rồi hoa mới mọc lên được!',
    },
    {
      prompt: 'Trong câu chuyện gà con, hình nào xảy ra TRƯỚC?',
      good: { scene: 'egg', label: 'Quả trứng tròn' },
      bad: { scene: 'chick', label: 'Gà con chào đời' },
      extra: ['crack', 'bloom'],
      hint: 'Quả trứng có trước, sau đó gà con mới nở ra từ vỏ trứng đó con!',
    },
    {
      prompt: 'Khi làm bánh sinh nhật, việc nào làm SAU CÙNG?',
      good: { scene: 'cake', label: 'Bánh kem thơm ngon' },
      bad: { scene: 'dough', label: 'Nhào bột bánh' },
      extra: ['bake', 'seed'],
      hint: 'Nhào bột trước, nướng xong rồi mới có chiếc bánh kem hoàn chỉnh sau cùng!',
    },
    {
      prompt: 'Hạt giống đã gieo xuống đất, bước tiếp theo SAU ĐÓ là hình nào?',
      good: { scene: 'sprout', label: 'Nảy cây mầm xanh' },
      bad: { scene: 'egg', label: 'Quả trứng tròn' },
      extra: ['bloom', 'dough'],
      hint: 'Từ hạt giống sẽ nảy ra cây mầm xanh xinh xắn đó bé!',
    },
    {
      prompt: 'Trong một ngày, buổi nào đến TRƯỚC nhé bé?',
      good: { scene: 'morning', label: 'Buổi Sáng' },
      bad: { scene: 'night', label: 'Buổi Tối' },
      extra: ['noon', 'afternoon'],
      hint: 'Ngày mới bắt đầu từ Buổi Sáng, rồi mới đến Buổi Tối đi ngủ nha con!',
    },
  ]);

  return bank.map((q) => {
    const pair = buildTwoChoice(
      { visual: renderTimeScene(q.good.scene, 176, 114), label: q.good.label, speak: q.good.label },
      { visual: renderTimeScene(q.bad.scene, 176, 114), label: q.bad.label, speak: q.bad.label },
      (q.extra || []).map((sc) => ({ visual: renderTimeScene(sc, 176, 114), label: SCENE_LABELS[sc], speak: SCENE_LABELS[sc] }))
    );
    return {
      prompt: q.prompt,
      speakPrompt: q.prompt,
      hint: q.hint,
      correctExplain: `Tuyệt vời! ${q.good.label} là đáp án đúng rồi!`,
      ...pair,
    };
  });
}

/** 5.3 Đồng Hồ Giờ Đúng Của Bé (1h–12h) */
function buildClockGame() {
  const scenarios = shuffle([
    { hour: 7, wrong: 10, act: 'bé thức dậy đi học buổi sáng' },
    { hour: 12, wrong: 6, act: 'bé ăn cơm trưa ngon lành' },
    { hour: 3, wrong: 9, act: 'bé ăn bữa phụ buổi chiều' },
    { hour: 5, wrong: 2, act: 'bố mẹ đón bé tan học' },
    { hour: 9, wrong: 4, act: 'bé lên giường đi ngủ buổi tối' },
    { hour: 8, wrong: 11, act: 'bé học toán vui cùng Cô Trang' },
  ]).slice(0, 5);

  return scenarios.map((sc) => {
    const pair = buildTwoChoice(
      {
        visual: `<div style="font-family:var(--font-display);font-size:3.5rem;font-weight:800;color:var(--sky-600);">${sc.hour}:00</div>`,
        label: `${sc.hour} giờ đúng`,
        speak: `${numberToWordVN(sc.hour)} giờ đúng`,
      },
      {
        visual: `<div style="font-family:var(--font-display);font-size:3.5rem;font-weight:800;color:var(--pink-600);">${sc.wrong}:00</div>`,
        label: `${sc.wrong} giờ đúng`,
        speak: `${numberToWordVN(sc.wrong)} giờ đúng`,
      },
      pickDistinctNumbers([sc.hour, sc.wrong], 2, 1, 12).map((h, i) => ({
        visual: `<div style="font-family:var(--font-display);font-size:3.5rem;font-weight:800;color:${i ? 'var(--plum-500)' : 'var(--mint-600)'};">${h}:00</div>`,
        label: `${h} giờ đúng`,
        speak: `${numberToWordVN(h)} giờ đúng`,
      }))
    );

    return {
      prompt: `Nhìn kim ngắn màu đỏ trên đồng hồ! Lúc ${sc.act} là MẤY GIỜ đúng?`,
      speakPrompt: `Con nhìn kim ngắn màu đỏ trên đồng hồ xem... lúc ${sc.act} là mấy giờ đúng nhỉ?`,
      hint: `Kim dài màu xanh chỉ số mười hai, kim ngắn màu đỏ chỉ thẳng vào số ${numberToWordVN(sc.hour)} đó bé!`,
      correctExplain: `Giỏi quá! Đồng hồ chỉ đúng ${numberToWordVN(sc.hour)} giờ!`,
      questionHtml: renderAnalogClock(sc.hour, 152),
      ...pair,
    };
  });
}

/** 5.4 Ngày Nắng Hay Đêm Trăng? */
function buildDayNight() {
  const qs = shuffle([
    {
      prompt: 'Bé đi học mầm non và vui chơi ngoài sân nắng vào BAN NGÀY hay BAN ĐÊM?',
      isDay: true,
      hint: 'Bé đi học lúc trời sáng có ông mặt trời là Ban Ngày đó con!',
    },
    {
      prompt: 'Chị Hằng Nga và hàng ngàn ngôi sao lấp lánh xuất hiện vào BAN NGÀY hay BAN ĐÊM?',
      isDay: false,
      hint: 'Mặt trăng và ngôi sao tỏa sáng trên bầu trời tối là Ban Đêm nha!',
    },
    {
      prompt: 'Cả nhà tắt đèn đắp chăn ngủ một giấc thật dài vào BAN NGÀY hay BAN ĐÊM?',
      isDay: false,
      hint: 'Giấc ngủ dài buổi tối là vào Ban Đêm đó bé!',
    },
    {
      prompt: 'Các chú ong bay đi hút mật hoa dưới ánh nắng ấm áp vào BAN NGÀY hay BAN ĐÊM?',
      isDay: true,
      hint: 'Ánh nắng ấm áp tỏa sáng là vào Ban Ngày con nhé!',
    },
    {
      prompt: 'Bạn Cú Mèo mở to đôi mắt tròn hoạt động khi trời tối — là BAN NGÀY hay BAN ĐÊM?',
      isDay: false,
      hint: 'Trời tối có trăng sao là Ban Đêm đó bé yêu!',
    },
  ]);

  return qs.map((q) => {
    const dayOpt = { visual: renderTimeScene('morning', 176, 114), label: '☀️ Ban Ngày', speak: 'ban ngày' };
    const nightOpt = { visual: renderTimeScene('night', 176, 114), label: '🌙 Ban Đêm', speak: 'ban đêm' };
    const pair = buildTwoChoice(q.isDay ? dayOpt : nightOpt, q.isDay ? nightOpt : dayOpt);

    return {
      prompt: q.prompt,
      speakPrompt: q.prompt,
      hint: q.hint,
      correctExplain: `Đúng rồi! Đó là ${q.isDay ? 'Ban Ngày' : 'Ban Đêm'}. Cô Trang khen bé!`,
      ...pair,
    };
  });
}

/** 5.5 Lịch Tuần & Bốn Mùa Quanh Bé */
function buildWeekAndSeasons() {
  const weekQs = shuffle([
    {
      prompt: 'Hôm nay là THỨ BA. Vậy NGÀY MAI là thứ mấy nhé bé?',
      hint: 'Sau Thứ Ba là Thứ Tư đó con: Thứ Hai, Thứ Ba, rồi đến Thứ Tư!',
      good: { visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--sky-600);">📅 Thứ Tư</div>`, label: 'Ngày mai: Thứ Tư', speak: 'Thứ Tư' },
      bad: { visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--pink-600);">📅 Thứ Hai</div>`, label: 'Thứ Hai', speak: 'Thứ Hai' },
      banner: 'Thứ Hai → ⭐ Hôm nay: Thứ Ba → ❓ Ngày mai',
    },
    {
      prompt: 'Hôm nay là THỨ BẢY. Vậy NGÀY MAI (cuối tuần) là ngày nào?',
      hint: 'Sau Thứ Bảy là ngày Chủ Nhật cả nhà đi chơi đó bé!',
      good: { visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--mint-600);">🎉 Chủ Nhật</div>`, label: 'Ngày mai: Chủ Nhật', speak: 'Chủ Nhật' },
      bad: { visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--orange-500);">📅 Thứ Năm</div>`, label: 'Thứ Năm', speak: 'Thứ Năm' },
      banner: 'Thứ Sáu → ⭐ Hôm nay: Thứ Bảy → ❓ Ngày mai',
    },
    {
      prompt: 'Hôm nay là THỨ NĂM. Vậy HÔM QUA là thứ mấy bé ơi?',
      hint: 'Hôm qua đứng ngay trước Thứ Năm là Thứ Tư đó con!',
      good: { visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--plum-600);">📅 Thứ Tư</div>`, label: 'Hôm qua: Thứ Tư', speak: 'Thứ Tư' },
      bad: { visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:var(--coral-500);">📅 Thứ Sáu</div>`, label: 'Thứ Sáu', speak: 'Thứ Sáu' },
      banner: '❓ Hôm qua → ⭐ Hôm nay: Thứ Năm → Thứ Sáu',
    },
  ]).slice(0, 2);

  const seasonQs = shuffle([
    {
      prompt: 'Mùa nào trăm hoa đua nở, ấm áp có dịp Tết Nguyên Đán?',
      hint: 'Mùa Xuân trăm hoa đua nở rực rỡ đó bé!',
      good: { scene: 'spring', label: '🌸 Mùa Xuân' },
      bad: { scene: 'winter', label: '❄️ Mùa Đông' },
    },
    {
      prompt: 'Mùa nào nắng rực rỡ, bé được nghỉ hè đi tắm biển thật vui?',
      hint: 'Mùa Hè nắng vàng rực rỡ đi biển đó con!',
      good: { scene: 'summer', label: '☀️ Mùa Hè' },
      bad: { scene: 'winter', label: '❄️ Mùa Đông' },
    },
    {
      prompt: 'Mùa nào lá cây chuyển sang màu vàng cam rơi nhẹ, trời mát dịu?',
      hint: 'Mùa Thu lá vàng rơi và có Tết Trung Thu đó bé!',
      good: { scene: 'autumn', label: '🍂 Mùa Thu' },
      bad: { scene: 'summer', label: '☀️ Mùa Hè' },
    },
    {
      prompt: 'Mùa nào trời lạnh giá, bé cần mặc áo ấm và quàng khăn xinh?',
      hint: 'Mùa Đông lạnh giá phải mặc áo ấm con nhé!',
      good: { scene: 'winter', label: '❄️ Mùa Đông' },
      bad: { scene: 'spring', label: '🌸 Mùa Xuân' },
    },
  ]).slice(0, 3);

  const r1 = weekQs.map((w) => {
    const dayColors = ['var(--mint-600)', 'var(--orange-500)', 'var(--plum-600)', '#0EA5E9'];
    const pair = buildTwoChoice(
      w.good,
      w.bad,
      pickDistinctItems(WEEKDAYS, [w.good.speak, w.bad.speak], 2).map((d, i) => ({
        visual: `<div style="font-family:var(--font-display);font-size:2.4rem;font-weight:800;color:${dayColors[i]};">📅 ${d}</div>`,
        label: d,
        speak: d,
      }))
    );
    return {
      prompt: w.prompt,
      speakPrompt: w.prompt,
      hint: w.hint,
      correctExplain: `Xuất sắc! Đáp án là ${w.good.speak}!`,
      questionHtml: `<div class="pill pill-sun" style="font-size:1.05rem;padding:10px 18px;">${w.banner}</div>`,
      ...pair,
    };
  });

  const r2 = seasonQs.map((s) => {
    const pair = buildTwoChoice(
      { visual: renderSeasonScene(s.good.scene, 174, 112), label: s.good.label, speak: s.good.label },
      { visual: renderSeasonScene(s.bad.scene, 174, 112), label: s.bad.label, speak: s.bad.label },
      pickDistinctItems(SEASONS, [s.good.scene, s.bad.scene], 2, (x) => x.scene).map((x) => ({
        visual: renderSeasonScene(x.scene, 174, 112),
        label: x.label,
        speak: x.label,
      }))
    );
    return {
      prompt: s.prompt,
      speakPrompt: s.prompt,
      hint: s.hint,
      correctExplain: `Đúng rồi! Đó là ${s.good.label.replace(/^[^\s]+\s/, '')}!`,
      ...pair,
    };
  });

  return shuffle([...r1, ...r2]);
}
