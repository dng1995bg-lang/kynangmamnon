/**
 * Cô Trang — Warm Vietnamese Kindergarten Teacher Dialogue & Voice Scripts.
 * Every spoken line uses natural commas & ellipses for unhurried, gentle prosody
 * and avoids emojis/symbols in TTS strings.
 */

export const TEACHER_NAME = 'Cô Trang';
export const TEACHER_SIGNATURE = 'Cô Trang • Cô Trang Kids';

export const VN_NUMBERS = [
  'không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'mười một', 'mười hai',
];

export function numberToWordVN(n) {
  const idx = Number(n);
  if (Number.isInteger(idx) && idx >= 0 && idx < VN_NUMBERS.length) {
    return VN_NUMBERS[idx];
  }
  return String(n);
}

export const COACH_LINES = {
  greetings: [
    (name) => `Chào ${name} yêu của cô nhé. Cô Trang đây... Hôm nay, mình cùng đến Cô Trang Kids, để khám phá các siêu nhân, và chơi thật nhiều trò chơi vui nha!`,
    (name) => `Cô Trang chào ${name} ngoan nè. Ở Cô Trang Kids, có siêu nhân, có bạn Thỏ Mây Bông, và có nhiều trò chơi đang đợi con đó. Mình cùng bắt đầu nhé!`,
    (name) => `Ôi, ${name} của cô đến rồi này. Mình chơi với nhau một chút nha, từ từ thôi, không vội đâu con.`,
    (name) => `Xin chào ${name} đáng yêu. Cô Trang rất vui khi gặp con... Hôm nay, mình cùng khám phá siêu nhân, và các trò chơi vui ở Cô Trang Kids nhé!`,
    (name) => `Chào buổi học vui nè, ${name} ơi. Con ngồi thật thoải mái, hít một hơi thật nhẹ... rồi mình cùng vào thế giới trò chơi của Cô Trang Kids nha!`,
  ],
  calibrateStart: 'Cô Trang đang nhìn thấy con rồi nè. Con ngồi thẳng đầu một xíu thôi, để cô căn giữa cho con nhé!',
  calibrateDone: 'Giỏi quá, cô căn xong rồi nè! Bây giờ, con nghiêng đầu sang trái, hoặc sang phải, để chọn đáp án nha!',
  cameraFallback: 'Không sao đâu con nhé. Con vẫn có thể nghiêng nhẹ người sang trái, hay sang phải, hoặc nhờ bố mẹ bấm phím mũi tên giúp con nha.',
  noFaceReminder: 'Bé yêu ơi, con ngồi dịch vào giữa màn hình một xíu nhé, để cô Trang nhìn thấy khuôn mặt xinh của con nha!',
  holdSteady: (side) => (side === 'left' ? 'Giữ nghiêng bên trái một xíu nhé...' : 'Giữ nghiêng bên phải một xíu nhé...'),
  centerReturn: 'Đúng rồi nè! Bây giờ con thẳng đầu lại, mình cùng xem câu tiếp theo nha.',
  praise: [
    'Ôi, giỏi quá! Cả lớp vỗ tay thật to khen con nhé!',
    'Đúng rồi bé ơi! Nghe tiếng vỗ tay vang lên không nè, mọi người khen con đó!',
    'Tuyệt vời quá! Con của cô thông minh lắm đó, hoan hô con!',
    'Hoan hô bé yêu! Con trả lời đúng rồi nè, cô Trang vui lắm!',
    'Con làm giỏi lắm! Cô Trang thương con thật nhiều, mình vỗ tay nào!',
    'Chính xác luôn! Cô thấy con suy nghĩ thật kỹ, cô vui lắm!',
    'Ôi, con của cô giỏi ghê! Cô tặng con một bông hoa bé ngoan nhé!',
    'Đúng rồi con ơi! Cô Trang tự hào về con lắm, hoan hô!',
    'Siêu quá, siêu nhân nhí của cô! Con làm đúng rồi, cả lớp reo lên nè!',
    'Giỏi lắm, giỏi lắm! Con cố gắng thật nhiều, cô khen con từ trái tim nhé!',
  ],
  gentleRetry: [
    'Không sao đâu con yêu. Mình nhìn kỹ lại một xíu, rồi thử bên kia nhé.',
    'Gần đúng rồi bé ơi. Con nghe cô gợi ý, rồi mình chọn lại nha.',
    'Chưa phải bên này đâu con ạ. Không sao hết, mình thử bên còn lại xem nào.',
    'Ồ, mình thử lại một lần nữa nhé. Cô tin là con làm được mà.',
    'Từ từ thôi con nhé, không vội đâu. Mình cùng đếm lại thật chậm nha.',
    'Không sao đâu bé ngoan. Ai cũng có lúc thử lại mà. Mình thử lần nữa nào.',
    'Con cứ thong thả nhé... Cô Trang ở đây với con. Mình cùng nhìn lại thật kỹ nha.',
    'Không sao, không sao đâu con. Thử lại cũng vui mà, cô đợi con nhé.',
  ],
  modelAnswer: (sideLabel) =>
    `Để cô Trang chỉ cho con nhé. Đáp án đúng ở ${sideLabel} đó con. Lần sau, con sẽ làm thật giỏi nha!`,
  idleFirst: 'Bé yêu ơi, cô Trang vẫn đang đợi con nè. Con nghiêng đầu sang trái, hoặc sang phải, để chọn nhé!',
  idleSecond: 'Mình cùng nghe cô gợi ý một xíu, để tìm đáp án thật dễ dàng nha con!',
  victory: (name, flowers) =>
    flowers >= 3
      ? `Hoan hô ${name}! Con hoàn thành giỏi quá! Cô Trang thưởng cho con Phiếu Bé Ngoan, với ba bông hoa hồng thật rực rỡ nhé!`
      : `Hoan hô ${name} chăm chỉ của cô! Cô Trang tặng con Phiếu Bé Ngoan thật đẹp nè! Con học ngoan lắm đó!`,
  voiceTestSample:
    'Xin chào bố mẹ và bé yêu. Cô là cô Trang, giáo viên mầm non của Cô Trang Kids... Hãy để bé phát triển toàn diện nhất. Mình cùng khám phá siêu nhân, và chơi thật nhiều trò chơi vui nhé!',
};

export function pickCoachLine(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const TENS_WORDS = ['', 'mười', 'hai mươi', 'ba mươi', 'bốn mươi', 'năm mươi'];

/** Minutes 1..59 read naturally for clock times (e.g. 15 -> "mười lăm"). */
function minutesToWordVN(m) {
  if (m <= 12) return VN_NUMBERS[m];
  const t = Math.floor(m / 10);
  const u = m % 10;
  if (u === 0) return TENS_WORDS[t];
  const unit = u === 5 ? 'lăm' : u === 1 && t > 1 ? 'mốt' : VN_NUMBERS[u];
  return `${TENS_WORDS[t]} ${unit}`;
}

function digitsToWordsVN(str) {
  return str.replace(/\d/g, (d) => ` ${VN_NUMBERS[Number(d)]} `);
}

function spellSmallNumbers(text) {
  return text
    // Clock times: 7:00 -> "bảy giờ đúng", 7:30 -> "bảy giờ rưỡi", 7:15 -> "bảy giờ mười lăm"
    .replace(/(?<![\d:.,])(\d{1,2}):([0-5]\d)(?![\d:])/g, (match, h, m) => {
      const hour = Number(h);
      if (hour > 12) return match;
      const minute = Number(m);
      const hw = VN_NUMBERS[hour];
      if (minute === 0) return ` ${hw} giờ đúng `;
      if (minute === 30) return ` ${hw} giờ rưỡi `;
      return ` ${hw} giờ ${minutesToWordVN(minute)} `;
    })
    // Decimals: 3.5 / 3,5 -> "ba phẩy năm"
    .replace(/(?<![\d.,])(\d{1,2})[.,](\d+)(?![\d])/g, (match, i, f) => {
      if (Number(i) > 12) return match;
      return ` ${VN_NUMBERS[Number(i)]} phẩy ${digitsToWordsVN(f).trim()} `;
    })
    // Standalone integers 0..12 (not glued to letters or longer numbers)
    .replace(/(?<![\p{L}\d.,:])(\d{1,2})(?![\p{L}\d]|[.,:]\d)/gu, (match, n) => {
      const num = Number(n);
      return num <= 12 ? ` ${VN_NUMBERS[num]} ` : match;
    });
}

export function stripLangTags(text) {
  return String(text || '')
    .replace(/\[\[\/?en\]\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function enSay(text) {
  const s = stripLangTags(text);
  return s ? `[[en]]${s}[[/en]]` : '';
}

export const VIET_LETTER_SPEECH = {
  A: { sound: 'chữ A', name: 'chữ A' },
  Ă: { sound: 'chữ Á có chiếc trăng ngược', name: 'chữ Ă' },
  Â: { sound: 'chữ Ớ đội chiếc mũ xinh', name: 'chữ Â' },
  B: { sound: 'chữ Bờ', name: 'chữ Bê' },
  C: { sound: 'chữ Cờ', name: 'chữ Xê' },
  D: { sound: 'chữ Dờ', name: 'chữ Dê' },
  Đ: { sound: 'chữ Đờ có nét gạch ngang', name: 'chữ Đê' },
  E: { sound: 'chữ E', name: 'chữ E' },
  Ê: { sound: 'chữ Ê đội chiếc mũ xinh', name: 'chữ Ê' },
  G: { sound: 'chữ Gờ', name: 'chữ Giê' },
  H: { sound: 'chữ Hờ', name: 'chữ Hát' },
  I: { sound: 'chữ I ngắn', name: 'chữ I' },
  K: { sound: 'chữ Ca', name: 'chữ Ca' },
  L: { sound: 'chữ Lờ', name: 'chữ E lờ' },
  M: { sound: 'chữ Mờ', name: 'chữ Em mờ' },
  N: { sound: 'chữ Nờ', name: 'chữ En nờ' },
  O: { sound: 'chữ O tròn', name: 'chữ O' },
  Ô: { sound: 'chữ Ô đội chiếc mũ xinh', name: 'chữ Ô' },
  Ơ: { sound: 'chữ Ơ có chiếc râu xinh', name: 'chữ Ơ' },
  P: { sound: 'chữ Pờ', name: 'chữ Pê' },
  Q: { sound: 'chữ Cu', name: 'chữ Quy' },
  R: { sound: 'chữ Rờ', name: 'chữ E rờ' },
  S: { sound: 'chữ Sờ', name: 'chữ Ét xì' },
  T: { sound: 'chữ Tờ', name: 'chữ Tê' },
  U: { sound: 'chữ U', name: 'chữ U' },
  Ư: { sound: 'chữ Ư có chiếc râu xinh', name: 'chữ Ư' },
  V: { sound: 'chữ Vờ', name: 'chữ Vê' },
  X: { sound: 'chữ Xờ', name: 'chữ Ích xì' },
  Y: { sound: 'chữ Y dài', name: 'chữ Y dài' },
  À: { sound: 'chữ A dấu huyền', name: 'chữ A dấu huyền' },
  Á: { sound: 'chữ A dấu sắc', name: 'chữ A dấu sắc' },
  Ả: { sound: 'chữ A dấu hỏi', name: 'chữ A dấu hỏi' },
  Ã: { sound: 'chữ A dấu ngã', name: 'chữ A dấu ngã' },
  Ạ: { sound: 'chữ A dấu nặng', name: 'chữ A dấu nặng' },
  Ắ: { sound: 'chữ Á trăng ngược dấu sắc', name: 'chữ Ă dấu sắc' },
  Ằ: { sound: 'chữ Á trăng ngược dấu huyền', name: 'chữ Ă dấu huyền' },
  Ấ: { sound: 'chữ Ớ đội mũ dấu sắc', name: 'chữ Â dấu sắc' },
  Ầ: { sound: 'chữ Ớ đội mũ dấu huyền', name: 'chữ Â dấu huyền' },
  È: { sound: 'chữ E dấu huyền', name: 'chữ E dấu huyền' },
  É: { sound: 'chữ E dấu sắc', name: 'chữ E dấu sắc' },
  Ế: { sound: 'chữ Ê đội mũ dấu sắc', name: 'chữ Ê dấu sắc' },
  Ề: { sound: 'chữ Ê đội mũ dấu huyền', name: 'chữ Ê dấu huyền' },
  Í: { sound: 'chữ I dấu sắc', name: 'chữ I dấu sắc' },
  Ì: { sound: 'chữ I dấu huyền', name: 'chữ I dấu huyền' },
  Ò: { sound: 'chữ O dấu huyền', name: 'chữ O dấu huyền' },
  Ó: { sound: 'chữ O dấu sắc', name: 'chữ O dấu sắc' },
  Ỏ: { sound: 'chữ O dấu hỏi', name: 'chữ O dấu hỏi' },
  Õ: { sound: 'chữ O dấu ngã', name: 'chữ O dấu ngã' },
  Ọ: { sound: 'chữ O dấu nặng', name: 'chữ O dấu nặng' },
  Ố: { sound: 'chữ Ô đội mũ dấu sắc', name: 'chữ Ô dấu sắc' },
  Ồ: { sound: 'chữ Ô đội mũ dấu huyền', name: 'chữ Ô dấu huyền' },
  Ớ: { sound: 'chữ Ơ râu dấu sắc', name: 'chữ Ơ dấu sắc' },
  Ờ: { sound: 'chữ Ơ râu dấu huyền', name: 'chữ Ơ dấu huyền' },
  Ú: { sound: 'chữ U dấu sắc', name: 'chữ U dấu sắc' },
  Ù: { sound: 'chữ U dấu huyền', name: 'chữ U dấu huyền' },
  Ứ: { sound: 'chữ Ư râu dấu sắc', name: 'chữ Ư dấu sắc' },
  Ừ: { sound: 'chữ Ư râu dấu huyền', name: 'chữ Ư dấu huyền' },
  Ý: { sound: 'chữ Y dấu sắc', name: 'chữ Y dấu sắc' },
};

export function speakVietLetter(ch, mode = 'sound') {
  const key = String(ch || '').trim().toUpperCase();
  const entry = VIET_LETTER_SPEECH[key];
  if (!entry) return `chữ ${key}`;
  return mode === 'name' ? entry.name : entry.sound;
}

export function cleanForSpeech(text) {
  const enSaved = [];
  let s = String(text ?? '').replace(/\[\[en\]\]([\s\S]*?)\[\[\/en\]\]/gi, (_, inner) => {
    const cleanInner = String(inner || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u{200D}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    const idx = enSaved.length;
    enSaved.push(cleanInner ? `[[en]]${cleanInner}[[/en]]` : '');
    // Chỗ giữ chỗ KHÔNG chứa chữ số — nếu không spellSmallNumbers sẽ đổi "0" thành "không" và làm mất từ tiếng Anh
    return ` \uE000${String.fromCharCode(0xe100 + idx)}\uE001 `;
  });

  const stripped = s
    .replace(/\[\[\/?en\]\]/gi, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[←→⬅➡✓✅❌⭐🌟🌸🏅🎁💡🔊🔇🎵🔕🔥⚡🚀🎮🗺]/gu, '')
    .replace(/\bz[ií]c[\s-]*z[aăắ]c\b/gi, 'dích dắc')
    .replace(/\bsudoku\b/gi, 'su đô ku')
    .replace(/\b(\d+)\s*cm\b/gi, (_, n) => `${numberToWordVN(Number(n))} xăng ti mét`)
    .replace(/\b(\d+)\s*kg\b/gi, (_, n) => `${numberToWordVN(Number(n))} ki lô gam`)
    .replace(/×/g, ' nhân ')
    .replace(/÷/g, ' chia ')
    // Range "2–5" (en dash glued between digits) -> "đến"; spaced or minus sign "5 − 2" -> "trừ"
    .replace(/(\d)[–-](?=\d)/g, '$1 đến ')
    .replace(/[−–]/g, ' trừ ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\+/g, ' cộng ')
    .replace(/=/g, ' bằng ')
    .replace(/[\[\]"“”()]/g, ' ');
  return spellSmallNumbers(stripped)
    .replace(/\uE000([\uE100-\uE8FF])\uE001/g, (_, ch) => enSaved[ch.charCodeAt(0) - 0xe100] || '')
    .replace(/\s+([,.!?…])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
