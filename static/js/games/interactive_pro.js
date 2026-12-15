/**
 * Vuihoccungcon v7 — Interactive Pro Game Engine (iPad, iPhone, Windows & MacBook)
 * Inspired by Bimi Boo, Vkids, Timpy, KidsUP, Monkey Junior, Duolingo ABC,
 * Lingokids, ICANKid, Khan Academy Kids, Basic Mouse Skills & Typing Fingers.
 *
 * 6 New Interactive Mechanics (`kind`):
 *  - puzzle  : 2×2 (4-tile) & 3×2 (6-tile) magnetic drag-drop + 1-tap jigsaw puzzles
 *  - match   : 4-pair & 6-pair memory flip cards (identical & conceptual pairs)
 *  - phonics : 14 EN & VN phonics/vocabulary/spelling/syllable packs
 *  - mouse   : Basic Mouse Skills (click targets, hover-magic reveal, drag-drop, rainbow path, double-click)
 *  - typing  : Typing Fingers (physical PC/Mac keyboard + glowing touch QWERTY/0–9 keyboard)
 *  - story   : 10 3-step interactive MOET social & good-habit stories
 *
 * Lifecycle contract matches TouchArcadeRunner & GameSessionRunner: { start(), destroy() }
 */

import { sound, randomPraise } from '../audio.js';
import { COACH_LINES, enSay, speakVietLetter, stripLangTags } from '../coach-lines.js';
import { confetti, showAnswerFx } from '../confetti.js';
import { escapeHtml } from '../curriculum.js';
import { renderIconSvg, renderTeacherSvg } from '../svg-art.js';
import { shuffle } from './engine.js';
import { formatChildLabel, makePlayId, setupHiDpiCanvas } from './touch_common.js';

const PUZZLE_THEMES = {
  animals: { title: 'Bạn Capybara & Thỏ Mây', bg1: '#FEF3C7', bg2: '#A7F3D0', icons: ['🍊', '🦫', '🐰', '🌻'], accent: '#10B981' },
  fruits: { title: 'Giỏ Hoa Quả Ngọt Ngào', bg1: '#FFE4E6', bg2: '#FEF08A', icons: ['🍎', '🍓', '🍊', '🍇'], accent: '#F43F5E' },
  vehicles: { title: 'Biệt Đội Xe Vui Nhộn', bg1: '#DBEAFE', bg2: '#BAE6FD', icons: ['🚒', '🚗', '🚌', '🚀'], accent: '#0284C7' },
  heroes: { title: 'Biệt Đội Siêu Nhân 2026', bg1: '#EDE9FE', bg2: '#FBCFE8', icons: ['⚡', '🦸', '🐱', '⭐'], accent: '#7C3AED' },
  shapes: { title: 'Lâu Đài Hình Khối Cầu Vồng', bg1: '#E0F2FE', bg2: '#FCE7F3', icons: ['🔴', '🟨', '🔷', '⭐'], accent: '#EC4899' },
  nature: { title: 'Khu Rừng Cầu Vồng', bg1: '#DCFCE7', bg2: '#BAE6FD', icons: ['☀️', '🌈', '🌳', '🦋', '🌸', '🐦'], accent: '#16A34A' },
  ocean: { title: 'Đại Dương Cá Voi Xanh', bg1: '#CFFAFE', bg2: '#BFDBFE', icons: ['🐳', '🐙', '🐠', '🦀', '🪸', '🐚'], accent: '#0EA5E9' },
  dino: { title: 'Công Viên Khủng Long', bg1: '#FEF9C3', bg2: '#BBF7D0', icons: ['🦕', '🦖', '🌴', '🌋', '🥚', '☀️'], accent: '#65A30D' },
  space: { title: 'Mèo Vũ Trụ Du Hành', bg1: '#1E1B4B', bg2: '#312E81', icons: ['🚀', '🪐', '🌙', '⭐', '🐱', '☄️'], accent: '#818CF8', dark: true },
  castle: { title: 'Lâu Đài Kỳ Lân Cổ Tích', bg1: '#FCE7F3', bg2: '#E0E7FF', icons: ['🏰', '🦄', '🌈', '👑', '✨', '🌸'], accent: '#DB2777' },
};

const MATCH_PACKS = {
  animals: [
    { id: 'bear', a: '🐻', b: '🐻', label: 'Bạn Gấu' },
    { id: 'bunny', a: '🐰', b: '🐰', label: 'Bạn Thỏ' },
    { id: 'cat', a: '🐱', b: '🐱', label: 'Bạn Mèo' },
    { id: 'duck', a: '🦆', b: '🦆', label: 'Bạn Vịt' },
    { id: 'lion', a: '🦁', b: '🦁', label: 'Bạn Sư Tử' },
    { id: 'panda', a: '🐼', b: '🐼', label: 'Gấu Trúc' },
  ],
  colors: [
    { id: 'red', a: '❤️', b: '🍎', label: 'Màu Đỏ', bg: '#FEE2E2' },
    { id: 'yellow', a: '💛', b: '🍌', label: 'Màu Vàng', bg: '#FEF9C3' },
    { id: 'green', a: '💚', b: '🐸', label: 'Màu Xanh Lá', bg: '#DCFCE7' },
    { id: 'blue', a: '💙', b: '🐳', label: 'Màu Xanh Dương', bg: '#DBEAFE' },
    { id: 'purple', a: '💜', b: '🍇', label: 'Màu Tím', bg: '#F3E8FF' },
    { id: 'orange', a: '🧡', b: '🍊', label: 'Màu Cam', bg: '#FFEDD5' },
  ],
  num_qty: [
    { id: 'n1', a: '1', b: '🍎', label: 'Số 1 - Một quả táo' },
    { id: 'n2', a: '2', b: '⭐⭐', label: 'Số 2 - Hai ngôi sao' },
    { id: 'n3', a: '3', b: '🍓🍓🍓', label: 'Số 3 - Ba quả dâu' },
    { id: 'n4', a: '4', b: '🌸🌸🌸🌸', label: 'Số 4 - Bốn bông hoa' },
    { id: 'n5', a: '5', b: '🎈🎈🎈🎈🎈', label: 'Số 5 - Năm bóng bay' },
    { id: 'n6', a: '6', b: '🐝🐝🐝\n🐝🐝🐝', label: 'Số 6 - Sáu bạn ong' },
  ],
  shapes: [
    { id: 'circle', a: '⭕ Tròn', b: '⚽', label: 'Hình Tròn' },
    { id: 'square', a: '🟦 Vuông', b: '🎁', label: 'Hình Vuông' },
    { id: 'tri', a: '🔺 Tam giác', b: '🍕', label: 'Hình Tam Giác' },
    { id: 'heart', a: '💖 Trái tim', b: '💝', label: 'Hình Trái Tim' },
    { id: 'star', a: '⭐ Ngôi sao', b: '🌟', label: 'Hình Ngôi Sao' },
    { id: 'rect', a: '▭ Chữ nhật', b: '📘', label: 'Hình Chữ Nhật' },
  ],
  bilingual: [
    { id: 'cat', a: '🐱 Mèo', b: 'CAT', label: 'Cat - Con mèo', speak: `${enSay('Cat')}, con mèo` },
    { id: 'dog', a: '🐶 Cún', b: 'DOG', label: 'Dog - Con cún', speak: `${enSay('Dog')}, con cún` },
    { id: 'sun', a: '☀️ Mặt trời', b: 'SUN', label: 'Sun - Mặt trời', speak: `${enSay('Sun')}, mặt trời` },
    { id: 'star', a: '⭐ Ngôi sao', b: 'STAR', label: 'Star - Ngôi sao', speak: `${enSay('Star')}, ngôi sao` },
    { id: 'bee', a: '🐝 Con ong', b: 'BEE', label: 'Bee - Con ong', speak: `${enSay('Bee')}, con ong` },
    { id: 'car', a: '🚗 Ô tô', b: 'CAR', label: 'Car - Xe ô tô', speak: `${enSay('Car')}, xe ô tô` },
  ],
  heroes: [
    { id: 'h1', a: '🦸', b: '🦸', label: 'Siêu Nhân Chớp' },
    { id: 'h2', a: '🤖', b: '🤖', label: 'Robot Thông Minh' },
    { id: 'h3', a: '🦄', b: '🦄', label: 'Kỳ Lân Cầu Vồng' },
    { id: 'h4', a: '🦫', b: '🦫', label: 'Capybara Cam' },
    { id: 'h5', a: '🚀', b: '🚀', label: 'Tên Lửa Vũ Trụ' },
    { id: 'h6', a: '🦕', b: '🦕', label: 'Khủng Long Nhí' },
  ],
  opposites: [
    { id: 'day', a: '☀️ Ngày', b: '🌙 Đêm', label: 'Ngày và Đêm' },
    { id: 'hot', a: '🔥 Nóng', b: '❄️ Lạnh', label: 'Nóng và Lạnh' },
    { id: 'big', a: '🐘 To', b: '🐜 Nhỏ', label: 'To và Nhỏ' },
    { id: 'happy', a: '😄 Vui', b: '😢 Buồn', label: 'Vui và Buồn' },
    { id: 'fast', a: '🐇 Nhanh', b: '🐢 Chậm', label: 'Nhanh và Chậm' },
    { id: 'up', a: '⬆️ Lên', b: '⬇️ Xuống', label: 'Lên và Xuống' },
  ],
  math5: [
    { id: 'm1', a: '1 + 1', b: '= 2', label: 'Một cộng một bằng hai' },
    { id: 'm2', a: '2 + 1', b: '= 3', label: 'Hai cộng một bằng ba' },
    { id: 'm3', a: '2 + 2', b: '= 4', label: 'Hai cộng hai bằng bốn' },
    { id: 'm4', a: '3 + 2', b: '= 5', label: 'Ba cộng hai bằng năm' },
    { id: 'm5', a: '1 + 3', b: '= 4', label: 'Một cộng ba bằng bốn' },
    { id: 'm6', a: '4 + 1', b: '= 5', label: 'Bốn cộng một bằng năm' },
  ],
};

const PHONICS_PACKS = {
  // English packs
  abc_am: [
    { key: 'A', emoji: '🍎', word: 'Apple', speak: `Bé chạm vào chữ ${enSay('A')}, ${enSay('A for Apple')} quả táo nhé!` },
    { key: 'B', emoji: '🐻', word: 'Bear', speak: `Bé tìm chữ ${enSay('B')}, ${enSay('B for Bear')} bạn gấu nhé!` },
    { key: 'C', emoji: '🐱', word: 'Cat', speak: `Bé chạm vào chữ ${enSay('C')}, ${enSay('C for Cat')} bạn mèo nhé!` },
    { key: 'D', emoji: '🐶', word: 'Dog', speak: `Bé chọn chữ ${enSay('D')}, ${enSay('D for Dog')} bạn cún nhé!` },
    { key: 'E', emoji: '🐘', word: 'Elephant', speak: `Bé chạm chữ ${enSay('E')}, ${enSay('E for Elephant')} bạn voi nhé!` },
    { key: 'F', emoji: '🐸', word: 'Frog', speak: `Bé tìm chữ ${enSay('F')}, ${enSay('F for Frog')} bạn ếch xanh nhé!` },
    { key: 'G', emoji: '🍇', word: 'Grapes', speak: `Bé chạm chữ ${enSay('G')}, ${enSay('G for Grapes')} chùm nho nhé!` },
    { key: 'H', emoji: '🏠', word: 'House', speak: `Bé tìm chữ ${enSay('H')}, ${enSay('H for House')} ngôi nhà nhé!` },
    { key: 'L', emoji: '🦁', word: 'Lion', speak: `Bé chạm chữ ${enSay('L')}, ${enSay('L for Lion')} bạn sư tử nhé!` },
    { key: 'M', emoji: '🌙', word: 'Moon', speak: `Bé tìm chữ ${enSay('M')}, ${enSay('M for Moon')} mặt trăng nhé!` },
  ],
  abc_nz: [
    { key: 'N', emoji: '🪺', word: 'Nest', speak: `Bé tìm chữ ${enSay('N')}, ${enSay('N for Nest')} tổ chim nhé!` },
    { key: 'O', emoji: '🍊', word: 'Orange', speak: `Bé chạm chữ ${enSay('O')}, ${enSay('O for Orange')} quả cam nhé!` },
    { key: 'P', emoji: '🐼', word: 'Panda', speak: `Bé tìm chữ ${enSay('P')}, ${enSay('P for Panda')} gấu trúc nhé!` },
    { key: 'Q', emoji: '👑', word: 'Queen', speak: `Bé chọn chữ ${enSay('Q')}, ${enSay('Q for Queen')} nữ hoàng nhé!` },
    { key: 'R', emoji: '🌈', word: 'Rainbow', speak: `Bé chạm chữ ${enSay('R')}, ${enSay('R for Rainbow')} cầu vồng nhé!` },
    { key: 'S', emoji: '☀️', word: 'Sun', speak: `Bé chọn chữ ${enSay('S')}, ${enSay('S for Sun')} mặt trời nhé!` },
    { key: 'T', emoji: '🐯', word: 'Tiger', speak: `Bé tìm chữ ${enSay('T')}, ${enSay('T for Tiger')} bạn hổ nhé!` },
    { key: 'U', emoji: '☂️', word: 'Umbrella', speak: `Bé chạm chữ ${enSay('U')}, ${enSay('U for Umbrella')} chiếc ô nhé!` },
    { key: 'W', emoji: '🐳', word: 'Whale', speak: `Bé tìm chữ ${enSay('W')}, ${enSay('W for Whale')} cá voi nhé!` },
    { key: 'Z', emoji: '🦓', word: 'Zebra', speak: `Bé chạm chữ ${enSay('Z')}, ${enSay('Z for Zebra')} ngựa vằn nhé!` },
  ],
  animals: [
    { key: '🐱', word: 'Cat', sub: 'Con mèo', speak: `${enSay('Cat')}! Bé chọn bạn ${enSay('Cat')}, con mèo đáng yêu nhé!` },
    { key: '🐶', word: 'Dog', sub: 'Con cún', speak: `${enSay('Dog')}! Bé chạm vào bạn ${enSay('Dog')}, chú cún con nhé!` },
    { key: '🦆', word: 'Duck', sub: 'Con vịt', speak: `${enSay('Duck')}! Bé chọn bạn ${enSay('Duck')}, chú vịt vàng nhé!` },
    { key: '🐸', word: 'Frog', sub: 'Con ếch', speak: `${enSay('Frog')}! Bé chạm bạn ${enSay('Frog')}, chú ếch xanh nhé!` },
    { key: '🦁', word: 'Lion', sub: 'Sư tử', speak: `${enSay('Lion')}! Bé chọn bạn ${enSay('Lion')}, chú sư tử oai phong nhé!` },
    { key: '🐻', word: 'Bear', sub: 'Con gấu', speak: `${enSay('Bear')}! Bé chạm vào bạn ${enSay('Bear')}, chú gấu nâu nhé!` },
    { key: '🐰', word: 'Rabbit', sub: 'Con thỏ', speak: `${enSay('Rabbit')}! Bé chọn bạn ${enSay('Rabbit')}, chú thỏ trắng nhé!` },
  ],
  colors_fruit: [
    { key: '🍎', word: 'Red Apple', sub: 'Táo đỏ', speak: `${enSay('Red Apple')}! Bé chọn quả táo màu đỏ ${enSay('Red Apple')} nhé!` },
    { key: '🍌', word: 'Yellow Banana', sub: 'Chuối vàng', speak: `${enSay('Yellow Banana')}! Bé chọn quả chuối vàng ${enSay('Yellow Banana')} nhé!` },
    { key: '🐳', word: 'Blue Whale', sub: 'Cá voi xanh', speak: `${enSay('Blue Whale')}! Bé chạm bạn cá voi xanh ${enSay('Blue Whale')} nhé!` },
    { key: '🍇', word: 'Purple Grapes', sub: 'Nho tím', speak: `${enSay('Purple Grapes')}! Bé chọn chùm nho tím ${enSay('Purple Grapes')} nhé!` },
    { key: '🍊', word: 'Orange', sub: 'Quả cam', speak: `${enSay('Orange')}! Bé chạm vào quả cam màu cam ${enSay('Orange')} nhé!` },
    { key: '🐸', word: 'Green Frog', sub: 'Ếch xanh lá', speak: `${enSay('Green Frog')}! Bé chọn bạn ếch xanh lá ${enSay('Green Frog')} nhé!` },
  ],
  family: [
    { key: '👩', word: 'Mum', sub: 'Mẹ yêu', speak: `${enSay('Mum')}! Bé chọn thẻ ${enSay('Mum')} là mẹ yêu của bé nhé!` },
    { key: '👨', word: 'Dad', sub: 'Bố yêu', speak: `${enSay('Dad')}! Bé chọn thẻ ${enSay('Dad')} là bố yêu của bé nhé!` },
    { key: '👶', word: 'Baby', sub: 'Em bé', speak: `${enSay('Baby')}! Bé chạm vào em bé ${enSay('Baby')} dễ thương nhé!` },
    { key: '😄', word: 'Happy', sub: 'Vui vẻ', speak: `${enSay('Happy')}! Bé chọn khuôn mặt cười ${enSay('Happy')} vui vẻ nhé!` },
    { key: '❤️', word: 'Love', sub: 'Yêu thương', speak: `${enSay('Love')}! Bé chọn trái tim ${enSay('Love')} yêu thương nhé!` },
    { key: '🤝', word: 'Friend', sub: 'Bạn thân', speak: `${enSay('Friend')}! Bé chạm vào bạn thân ${enSay('Friend')} nhé!` },
  ],
  first_letter: [
    { key: 'A', emoji: '🍎', word: 'Apple', speak: `${enSay('Apple')} bắt đầu bằng chữ cái nào nhỉ? ${enSay('A, Apple')}!` },
    { key: 'B', emoji: '🐝', word: 'Bee', speak: `${enSay('Bee')}, con ong, bắt đầu bằng chữ cái nào bé ơi? ${enSay('B, Bee')}!` },
    { key: 'C', emoji: '🚗', word: 'Car', speak: `${enSay('Car')}, chiếc ô tô, bắt đầu bằng chữ cái nào nhỉ? ${enSay('C, Car')}!` },
    { key: 'D', emoji: '🦆', word: 'Duck', speak: `${enSay('Duck')}, bạn vịt, bắt đầu bằng chữ cái nào nhỉ? ${enSay('D, Duck')}!` },
    { key: 'S', emoji: '⭐', word: 'Star', speak: `${enSay('Star')}, ngôi sao, bắt đầu bằng chữ cái nào bé ơi? ${enSay('S, Star')}!` },
    { key: 'F', emoji: '🐟', word: 'Fish', speak: `${enSay('Fish')}, bạn cá, bắt đầu bằng chữ cái nào nhỉ? ${enSay('F, Fish')}!` },
  ],
  // Vietnamese packs
  vowels: [
    { key: 'A', emoji: '🍎', word: 'A - Quả na', speak: `Bé chạm vào ${speakVietLetter('A')} tròn rõ nhé!` },
    { key: 'Ă', emoji: '🌙', word: 'Ă - Mặt trăng', speak: `Bé tìm ${speakVietLetter('Ă')} nha!` },
    { key: 'Â', emoji: '🍄', word: 'Â - Cây nấm', speak: `Bé chạm vào ${speakVietLetter('Â')} nha!` },
    { key: 'E', emoji: '👶', word: 'E - Em bé', speak: `Bé tìm ${speakVietLetter('E')} trong từ em bé nào!` },
    { key: 'Ê', emoji: '🐸', word: 'Ê - Con ếch', speak: `Bé chọn ${speakVietLetter('Ê')} trong từ con ếch nhé!` },
    { key: 'O', emoji: '🐝', word: 'O - Con ong', speak: 'Chữ O tròn như quả trứng gà! Bé chạm chữ O nhé!' },
    { key: 'Ô', emoji: '🚗', word: 'Ô - Xe ô tô', speak: `Bé chọn ${speakVietLetter('Ô')} trong từ ô tô nhé!` },
    { key: 'Ơ', emoji: '🚩', word: 'Ơ - Lá cờ', speak: `Bé chạm vào ${speakVietLetter('Ơ')} nhé!` },
    { key: 'Ư', emoji: '🦁', word: 'Ư - Sư tử', speak: `Bé chọn ${speakVietLetter('Ư')} trong từ sư tử nhé!` },
  ],
  consonants: [
    { key: 'B', emoji: '⚽', word: 'B - Quả bóng', speak: `Bé tìm ${speakVietLetter('B')} trong từ quả bóng nhé!` },
    { key: 'C', emoji: '🐟', word: 'C - Con cá', speak: `Bé chọn ${speakVietLetter('C')} trong từ con cá nhé!` },
    { key: 'D', emoji: '🍉', word: 'D - Dưa hấu', speak: `Bé chạm ${speakVietLetter('D')} trong từ dưa hấu nhé!` },
    { key: 'Đ', emoji: '🏮', word: 'Đ - Đèn lồng', speak: `Bé chọn ${speakVietLetter('Đ')} trong từ đèn lồng nhé!` },
    { key: 'G', emoji: '🐔', word: 'G - Con gà', speak: `Bé tìm ${speakVietLetter('G')} trong từ con gà nhé!` },
    { key: 'H', emoji: '🌸', word: 'H - Bông hoa', speak: `Bé chọn ${speakVietLetter('H')} trong từ bông hoa nhé!` },
    { key: 'M', emoji: '🐱', word: 'M - Con mèo', speak: `Bé chạm ${speakVietLetter('M')} trong từ con mèo nhé!` },
  ],
  tones: [
    { key: 'CÁ', emoji: '🐟', word: 'Dấu sắc (´)', speak: 'Con cá có dấu sắc đi lên! Bé chạm vào từ cá nhé!' },
    { key: 'CÀ', emoji: '🍅', word: 'Dấu huyền (`)', speak: 'Quả cà có dấu huyền đi xuống! Bé chạm vào từ cà nhé!' },
    { key: 'CỎ', emoji: '🌿', word: 'Dấu hỏi (̉)', speak: 'Bụi cỏ có dấu hỏi cong xinh! Bé chạm vào từ cỏ nhé!' },
    { key: 'NGÃ', emoji: '🎀', word: 'Dấu ngã (~)', speak: 'Dấu ngã uốn lượn như con sóng! Bé chọn từ ngã nhé!' },
    { key: 'MẸ', emoji: '👩', word: 'Dấu nặng (.)', speak: 'Mẹ yêu có dấu nặng chấm tròn bên dưới! Bé chọn từ mẹ nhé!' },
    { key: 'GÀ', emoji: '🐔', word: 'Dấu huyền (`)', speak: 'Con gà có dấu huyền! Bé chọn từ gà nhé!' },
  ],
  first_sound: [
    { key: '⚽', word: 'Bóng', sub: 'Chữ B', speak: `Hình nào bắt đầu bằng ${speakVietLetter('B')}? Bé chọn quả bóng nhé!` },
    { key: '🐟', word: 'Cá', sub: 'Chữ C', speak: `Hình nào bắt đầu bằng ${speakVietLetter('C')}? Bé chọn con cá nhé!` },
    { key: '🐔', word: 'Gà', sub: 'Chữ G', speak: `Hình nào bắt đầu bằng ${speakVietLetter('G')}? Bé chọn con gà nhé!` },
    { key: '🐱', word: 'Mèo', sub: 'Chữ M', speak: `Hình nào bắt đầu bằng ${speakVietLetter('M')}? Bé chọn con mèo nhé!` },
    { key: '🌸', word: 'Hoa', sub: 'Chữ H', speak: `Hình nào bắt đầu bằng ${speakVietLetter('H')}? Bé chọn bông hoa nhé!` },
    { key: '🍎', word: 'Táo', sub: 'Chữ T', speak: `Hình nào bắt đầu bằng ${speakVietLetter('T')}? Bé chọn quả táo nhé!` },
  ],
  word_picture: [
    { key: '🐱', word: 'CON MÈO', speak: 'Bé đọc cùng cô: con mèo! Bé chạm hình con mèo nhé!' },
    { key: '🌸', word: 'BÔNG HOA', speak: 'Bé đọc cùng cô: bông hoa! Bé chọn hình bông hoa nhé!' },
    { key: '☀️', word: 'MẶT TRỜI', speak: 'Bé đọc cùng cô: mặt trời! Bé chạm ông mặt trời nhé!' },
    { key: '🍎', word: 'QUẢ TÁO', speak: 'Bé đọc cùng cô: quả táo! Bé chạm quả táo đỏ nhé!' },
    { key: '🚗', word: 'XE Ô TÔ', speak: 'Bé đọc cùng cô: xe ô tô! Bé chọn chiếc ô tô nhé!' },
    { key: '🦆', word: 'CON VỊT', speak: 'Bé đọc cùng cô: con vịt! Bé chạm bạn vịt nhé!' },
  ],
};

const SPELL_PACKS = {
  spell3: [
    { emoji: '🐱', target: 'CAT', hint: 'Con mèo (tiếng Anh)', speak: `Bé ghép ba chữ cái ${enSay('C, A, T')} để tạo từ ${enSay('Cat')}, con mèo nhé!` },
    { emoji: '🐶', target: 'DOG', hint: 'Con cún (tiếng Anh)', speak: `Bé ghép ba chữ cái ${enSay('D, O, G')} để tạo từ ${enSay('Dog')}, bạn cún nhé!` },
    { emoji: '☀️', target: 'SUN', hint: 'Mặt trời (tiếng Anh)', speak: `Bé ghép ba chữ cái ${enSay('S, U, N')} để tạo từ ${enSay('Sun')}, mặt trời nhé!` },
    { emoji: '🐝', target: 'BEE', hint: 'Con ong (tiếng Anh)', speak: `Bé ghép ba chữ cái ${enSay('B, E, E')} để tạo từ ${enSay('Bee')}, con ong nhé!` },
    { emoji: '🚗', target: 'CAR', hint: 'Xe ô tô (tiếng Anh)', speak: `Bé ghép ba chữ cái ${enSay('C, A, R')} để tạo từ ${enSay('Car')}, ô tô nhé!` },
  ],
  syllables: [
    { emoji: '👨', target: 'BA', hint: 'Bờ - A - BA', speak: `Bé ghép ${speakVietLetter('B')} với ${speakVietLetter('A')} để đánh vần tiếng ba nhé!` },
    { emoji: '🐟', target: 'CÁ', hint: 'Cờ - Á - CÁ', speak: `Bé ghép ${speakVietLetter('C')} với ${speakVietLetter('Á')} để tạo tiếng cá nhé!` },
    { emoji: '👩', target: 'MẸ', hint: 'Mờ - Ẹ - MẸ', speak: `Bé ghép ${speakVietLetter('M')} với chữ E dấu nặng để tạo tiếng mẹ nhé!` },
    { emoji: '👶', target: 'BÉ', hint: 'Bờ - É - BÉ', speak: `Bé ghép ${speakVietLetter('B')} với ${speakVietLetter('É')} để tạo tiếng bé nhé!` },
    { emoji: '🐔', target: 'GÀ', hint: 'Gờ - À - GÀ', speak: `Bé ghép ${speakVietLetter('G')} với ${speakVietLetter('À')} để tạo tiếng gà nhé!` },
  ],
  missing_letter: [
    { emoji: '🍎', prefix: 'QUẢ T', missing: 'Á', suffix: 'O', pool: ['Á', 'Ô', 'Ư', 'Ê'], speak: `Trong từ quả táo còn thiếu chữ nào nhỉ? Bé chọn ${speakVietLetter('Á')}, tiếng táo nhé!` },
    { emoji: '🐻', prefix: 'CON G', missing: 'Ấ', suffix: 'U', pool: ['Ấ', 'Ó', 'Ê', 'Ă'], speak: `Trong từ con gấu còn thiếu chữ nào nhỉ? Bé chọn ${speakVietLetter('Ấ')}, tiếng gấu nhé!` },
    { emoji: '🌸', prefix: 'BÔNG H', missing: 'O', suffix: 'A', pool: ['O', 'U', 'I', 'E'], speak: `Trong từ bông hoa còn thiếu chữ nào nhỉ? Bé chọn ${speakVietLetter('O')}, tiếng hoa nhé!` },
    { emoji: '🐱', prefix: 'CON M', missing: 'È', suffix: 'O', pool: ['È', 'À', 'Ò', 'Ù'], speak: `Trong từ con mèo còn thiếu chữ nào nhỉ? Bé chọn ${speakVietLetter('È')}, tiếng mèo nhé!` },
    { emoji: '🐟', prefix: 'CON C', missing: 'Á', suffix: '', pool: ['Á', 'Ó', 'Ú', 'É'], speak: `Trong từ con cá còn thiếu chữ nào nhỉ? Bé chọn ${speakVietLetter('Á')}, tiếng cá nhé!` },
  ],
};

const STORIES = {
  morning: {
    title: 'Buổi Sáng Tự Lập Của Bé Bông',
    steps: [
      {
        scene: '🌅🛏️',
        prompt: 'Ông mặt trời thức dậy rồi! Sau khi tỉnh giấc, Bé Bông nên làm gì đầu tiên?',
        speak: 'Ông mặt trời thức dậy rồi! Bé Bông nên gấp chăn gọn gàng hay nằm chơi thêm trên giường nhỉ?',
        choices: [
          { emoji: '🛏️✨', label: 'Gấp chăn gọn gàng & chào bố mẹ', ok: true, reply: 'Tuyệt vời! Bé tự gấp chăn và chào buổi sáng thật ngoan!' },
          { emoji: '😴📱', label: 'Nằm ỳ xem điện thoại', ok: false, reply: 'Ồ không, buổi sáng bé nên dậy sớm gấp chăn để khỏe mạnh nha!' },
        ],
      },
      {
        scene: '🪥💧',
        prompt: 'Tiếp theo, để hàm răng trắng xinh thơm tho, Bé Bông cần làm gì nhỉ?',
        speak: 'Để hàm răng trắng xinh và hết sâu răng, Bé Bông cần làm gì trước khi ăn sáng nhỉ?',
        choices: [
          { emoji: '🪥😁', label: 'Đánh răng & rửa mặt sạch sẽ', ok: true, reply: 'Đúng rồi! Đánh răng sạch sẽ giúp bé có nụ cười tỏa nắng!' },
          { emoji: '🍬🙅', label: 'Ăn kẹo ngay không đánh răng', ok: false, reply: 'Chưa đúng rồi bé ơi, ăn kẹo khi chưa đánh răng dễ bị sâu răng lắm!' },
        ],
      },
      {
        scene: '👕🎒',
        prompt: 'Chuẩn bị đi lớp gặp Cô Trang rồi! Bé Bông mặc đồ và mang gì nào?',
        speak: 'Chuẩn bị đi học gặp Cô Trang rồi! Bé Bông tự mặc quần áo đẹp và đeo ba lô nhé!',
        choices: [
          { emoji: '🎒😄', label: 'Tự mặc đồ gọn & đeo ba lô đi học', ok: true, reply: 'Hoan hô! Bé Bông siêu tự lập, xứng đáng nhận Phiếu Bé Ngoan!' },
          { emoji: '🧸🛋️', label: 'Mặc đồ ngủ đi chơi luôn', ok: false, reply: 'Mình thay quần áo gọn gàng rồi mới đi học cho đẹp bé nhé!' },
        ],
      },
    ],
  },
  handwash: {
    title: '6 Bước Rửa Tay Diệt Vi Khuẩn',
    steps: [
      {
        scene: '🖐️🦠',
        prompt: 'Trước khi ăn cơm hoặc sau khi chơi đồ chơi, tay Thỏ Mây có vi khuẩn nhỏ xíu. Bé làm gì trước?',
        speak: 'Trước khi ăn cơm, tay bạn Thỏ Mây cần làm gì đầu tiên để sạch vi khuẩn nhỉ?',
        choices: [
          { emoji: '💧🧼', label: 'Làm ướt tay và lấy xà phòng', ok: true, reply: 'Chuẩn rồi! Nước sạch và xà phòng giúp đánh bay vi khuẩn!' },
          { emoji: '🍽️🖐️', label: 'Ăn luôn không cần rửa tay', ok: false, reply: 'Ôi cẩn thận đau bụng bé ơi, mình nhớ rửa tay bằng xà phòng trước khi ăn nhé!' },
        ],
      },
      {
        scene: '🫧👐',
        prompt: 'Có bọt xà phòng thơm rồi! Bé xoa tay như thế nào cho thật sạch?',
        speak: 'Bây giờ có bọt xà phòng thơm rồi, bé xoa lòng bàn tay và các kẽ ngón tay thật kỹ nhé!',
        choices: [
          { emoji: '🫧✨', label: 'Xoa kỹ lòng bàn tay, mu tay & kẽ ngón', ok: true, reply: 'Giỏi quá! Vi khuẩn sợ chạy trốn hết rồi!' },
          { emoji: '⚡🚿', label: 'Nhúng nước 1 giây rồi chạy đi', ok: false, reply: 'Nhanh quá vi khuẩn chưa trôi hết đâu, mình xoa kỹ 20 giây bé nhé!' },
        ],
      },
      {
        scene: '🚰🧻',
        prompt: 'Rửa sạch bọt xà phòng dưới vòi nước xong, bé làm gì tiếp theo?',
        speak: 'Rửa sạch xà phòng xong, bé nhớ khóa vòi nước tiết kiệm và lau khô tay bằng khăn sạch nhé!',
        choices: [
          { emoji: '🧻💧', label: 'Khóa vòi nước & lau khô bằng khăn sạch', ok: true, reply: 'Xuất sắc! Tay bé thơm tho sạch bóng và rất tiết kiệm nước!' },
          { emoji: '👕💦', label: 'Bỏ vòi nước chảy và chùi tay vào áo', ok: false, reply: 'Mình nhớ khóa vòi nước và dùng khăn sạch lau tay nhé!' },
        ],
      },
    ],
  },
  sharing: {
    title: 'Chia Sẻ Đồ Chơi Với Bạn Thân',
    steps: [
      {
        scene: '🧸👧👦',
        prompt: 'Bạn Nhím rất thích chiếc xe cứu hỏa mà bé đang chơi. Bé sẽ làm gì cho thật hòa đồng?',
        speak: 'Bạn Nhím muốn chơi chung chiếc xe cứu hỏa với bé. Bé sẽ làm gì cho thật đáng yêu nhỉ?',
        choices: [
          { emoji: '🤝🚒', label: 'Mời bạn chơi chung & thay phiên nhau', ok: true, reply: 'Ấm áp quá! Chơi chung với bạn vui gấp đôi luôn!' },
          { emoji: '😠🙅', label: 'Giật lại và không cho bạn chơi', ok: false, reply: 'Nếu thế bạn Nhím sẽ buồn lắm, mình cùng chia sẻ chơi chung nhé!' },
        ],
      },
      {
        scene: '🎨🖍️',
        prompt: 'Trong giờ tô màu, bạn làm rơi hộp bút sáp. Bé nên làm gì nhỉ?',
        speak: 'Bạn làm rơi hộp bút sáp màu xuống đất rồi! Bé nên giúp bạn như thế nào nhỉ?',
        choices: [
          { emoji: '💛🖍️', label: 'Nhặt giúp bạn & mỉm cười thân thiện', ok: true, reply: 'Bé thật tốt bụng! Bạn rất vui và cảm ơn bé đấy!' },
          { emoji: '🙈🚶', label: 'Cười trêu bạn rồi bỏ đi', ok: false, reply: 'Chúng mình luôn giúp đỡ bạn khi bạn gặp khó khăn bé nha!' },
        ],
      },
      {
        scene: '🍪🎉',
        prompt: 'Khi bạn chia cho bé một chiếc bánh quy ngon, bé nhớ nói gì nào?',
        speak: 'Khi bạn tặng bé một chiếc bánh quy thơm ngon, bé nhớ nói lời kỳ diệu gì nào?',
        choices: [
          { emoji: '🙏😊', label: 'Cảm ơn bạn nhiều lắm!', ok: true, reply: 'Đúng rồi! Lời cảm ơn làm ai nghe cũng thấy hạnh phúc!' },
          { emoji: '🤐🍪', label: 'Cầm lấy ăn luôn không nói gì', ok: false, reply: 'Mình nhớ nói cảm ơn bạn để thật lịch sự và đáng yêu bé nhé!' },
        ],
      },
    ],
  },
  polite: {
    title: 'Lời Nói Kỳ Diệu: Xin Chào & Cảm Ơn',
    steps: [
      {
        scene: '🏫👩‍🏫',
        prompt: 'Sáng đến lớp gặp Cô Trang ở cổng trường, bé làm gì thật lễ phép?',
        speak: 'Buổi sáng đến lớp gặp Cô Trang ở cổng trường, bé sẽ chào cô thế nào nhỉ?',
        choices: [
          { emoji: '🙏💐', label: 'Khoanh tay: "Con chào Cô Trang ạ!"', ok: true, reply: 'Cô Trang yêu bé quá! Bé chào thật lễ phép và tươi cười!' },
          { emoji: '🏃💨', label: 'Chạy thẳng vào lớp không chào cô', ok: false, reply: 'Gặp cô giáo và người lớn, bé nhớ đứng lại khoanh tay chào nha!' },
        ],
      },
      {
        scene: '👴👵🎁',
        prompt: 'Ông bà tặng bé một hộp quà xinh xắn. Bé nhận quà bằng cách nào?',
        speak: 'Ông bà tặng bé một hộp quà xinh xắn! Bé sẽ nhận quà thế nào cho thật ngoan?',
        choices: [
          { emoji: '🙌❤️', label: 'Đón bằng hai tay: "Con cảm ơn ông bà ạ!"', ok: true, reply: 'Tuyệt vời! Nhận bằng hai tay và cảm ơn làm ông bà rất vui!' },
          { emoji: '✋😐', label: 'Cầm bằng một tay rồi mở ngay', ok: false, reply: 'Mình đón quà bằng hai tay và cảm ơn ông bà thật lễ phép bé nhé!' },
        ],
      },
      {
        scene: '🧸💥',
        prompt: 'Nếu lỡ tay làm đổ tháp xếp hình của bạn, bé nên nói lời gì?',
        speak: 'Nếu bé lỡ tay làm đổ tháp xếp hình của bạn, bé nên nói lời kỳ diệu gì nhỉ?',
        choices: [
          { emoji: '💐🤝', label: '"Mình xin lỗi bạn! Để mình xếp lại cùng bạn nhé!"', ok: true, reply: 'Bé thật dũng cảm và lịch sự! Biết xin lỗi là em bé cực ngoan!' },
          { emoji: '🏃🙈', label: 'Chạy trốn không nhận lỗi', ok: false, reply: 'Khi lỡ làm sai, bé dũng cảm nói xin lỗi và sửa cùng bạn nhé!' },
        ],
      },
    ],
  },
  emotions: {
    title: 'Nhận Biết & Làm Dịu Cảm Xúc',
    steps: [
      {
        scene: '😢🐻',
        prompt: 'Bạn Gấu bị vấp ngã nên đang khóc buồn. Bé nhìn thấy khuôn mặt đó là cảm xúc gì?',
        speak: 'Bạn Gấu đang rơi nước mắt vì bị ngã. Bé hãy giúp an ủi bạn Gấu nhé!',
        choices: [
          { emoji: '🤗💛', label: 'Bạn đang buồn — mình ôm & hỏi thăm bạn', ok: true, reply: 'Đúng rồi! Cái ôm ấm áp của bé làm bạn Gấu bớt đau ngay!' },
          { emoji: '😝👆', label: 'Bạn đang vui — mình trêu bạn', ok: false, reply: 'Bạn đang buồn đấy bé ơi, mình cần vỗ về và an ủi bạn nhé!' },
        ],
      },
      {
        scene: '😤🌬️',
        prompt: 'Khi bé thấy hơi bực tức vì xếp hình mãi chưa xong, bé làm gì để bình tĩnh lại?',
        speak: 'Khi bé thấy hơi giận hoặc bực bội, cách nào giúp trái tim bé bình tĩnh và vui trở lại?',
        choices: [
          { emoji: '🌬️🌸', label: 'Hít thở sâu 3 nhịp & nhờ bố mẹ hướng dẫn', ok: true, reply: 'Siêu giỏi! Hít thở sâu như thổi bông hoa giúp cơn giận bay biến!' },
          { emoji: '😡💥', label: 'Ném đồ chơi và la hét thật to', ok: false, reply: 'Ném đồ chơi dễ làm hỏng đồ và đau người đấy, mình hít thở sâu bé nha!' },
        ],
      },
      {
        scene: '😄🌈',
        prompt: 'Khi hoàn thành bài học và được Cô Trang khen, bé cảm thấy thế nào?',
        speak: 'Khi bé cố gắng hết sức và hoàn thành bài học thật tốt, khuôn mặt bé sẽ thế nào nhỉ?',
        choices: [
          { emoji: '😄🌟', label: 'Vui vẻ, tự hào & nở nụ cười rạng rỡ!', ok: true, reply: 'Chính xác! Nụ cười của bé là điều tuyệt vời nhất!' },
          { emoji: '😠🌧️', label: 'Cau có khó chịu', ok: false, reply: 'Khi làm tốt, bé sẽ thấy thật vui và tự hào đúng không nào!' },
        ],
      },
    ],
  },
  tidy: {
    title: 'Dọn Góc Đồ Chơi Gọn Gàng',
    steps: [
      {
        scene: '📚🧸',
        prompt: 'Chơi xong rồi! Những quyển truyện tranh đang nằm trên sàn nên cất vào đâu nhỉ?',
        speak: 'Chơi xong rồi, những quyển sách truyện nên cất vào đâu cho ngay ngắn bé ơi?',
        choices: [
          { emoji: '📚✨', label: 'Xếp ngay ngắn lên giá sách', ok: true, reply: 'Gọn gàng quá! Sách lên giá sẽ luôn mới và dễ tìm!' },
          { emoji: '🛏️🙈', label: 'Đá xuống gầm giường', ok: false, reply: 'Để dưới gầm giường sách sẽ bị bụi bẩn đấy, mình xếp lên kệ nhé!' },
        ],
      },
      {
        scene: '🧱📦',
        prompt: 'Các khối xếp hình Lego nhiều màu nên thu dọn vào đâu để không giẫm phải?',
        speak: 'Các khối xếp hình rơi trên sàn nên cất vào đâu để cả nhà không bị vấp ngã nhỉ?',
        choices: [
          { emoji: '📦👍', label: 'Cất gọn vào hộp đồ chơi', ok: true, reply: 'Tuyệt vời! Sàn nhà sạch bóng an toàn rồi!' },
          { emoji: '🛋️🌀', label: 'Để nguyên giữa lối đi', ok: false, reply: 'Để giữa lối đi dễ giẫm đau chân lắm, mình cất vào hộp nhé!' },
        ],
      },
      {
        scene: '🍌🗑️',
        prompt: 'Ăn xong quả chuối thơm ngon, vỏ chuối bé bỏ vào đâu cho sạch nhà?',
        speak: 'Ăn chuối xong, bé nhớ bỏ vỏ chuối vào đâu để nhà cửa sạch đẹp và không bị trơn trượt nhỉ?',
        choices: [
          { emoji: '🗑️✅', label: 'Bỏ đúng vào thùng rác', ok: true, reply: 'Hoan hô! Robot Thông Minh tặng bé 5 sao ngăn nắp!' },
          { emoji: '🏠❌', label: 'Vứt ngay ra sàn nhà', ok: false, reply: 'Vỏ chuối trên sàn rất trơn dễ ngã, bé nhớ bỏ vào thùng rác nha!' },
        ],
      },
    ],
  },
  traffic: {
    title: 'Bé Đi Qua Đường An Toàn',
    steps: [
      {
        scene: '🚦🔴',
        prompt: 'Đèn giao thông bật màu ĐỎ sáng rực! Xe cộ và bé cần làm gì nhỉ?',
        speak: 'Đèn giao thông đang bật màu đỏ! Bé nhớ đèn đỏ thì chúng mình làm gì nào?',
        choices: [
          { emoji: '🛑✋', label: 'Dừng lại chờ đèn xanh', ok: true, reply: 'Chuẩn luôn! Đèn đỏ dừng lại để mọi người cùng an toàn!' },
          { emoji: '🏃🚗', label: 'Vẫn chạy băng qua đường', ok: false, reply: 'Nguy hiểm lắm bé ơi! Đèn đỏ tuyệt đối phải dừng lại nhé!' },
        ],
      },
      {
        scene: '🛵🪖',
        prompt: 'Khi ngồi sau xe máy cùng bố mẹ đi chơi, bé cần đội gì để bảo vệ đầu?',
        speak: 'Trước khi ngồi lên xe máy cùng bố mẹ, bé cần đội chiếc mũ gì nhỉ?',
        choices: [
          { emoji: '🪖😊', label: 'Đội mũ bảo hiểm & cài quai chắc chắn', ok: true, reply: 'Siêu chuẩn! Đội mũ bảo hiểm vừa đẹp vừa bảo vệ bé an toàn!' },
          { emoji: '🎩💨', label: 'Không cần đội mũ gì cả', ok: false, reply: 'Đi xe máy bé luôn nhớ đội mũ bảo hiểm cài quai chắc chắn nha!' },
        ],
      },
      {
        scene: '🚸👨‍👩‍👧',
        prompt: 'Khi đi bộ qua vạch kẻ đường, bé nên đi cùng ai và đi như thế nào?',
        speak: 'Khi sang đường ở vạch kẻ trắng, bé nhớ nắm chặt tay ai nào?',
        choices: [
          { emoji: '🤝🚸', label: 'Nắm chặt tay bố mẹ & nhìn hai bên', ok: true, reply: 'Xuất sắc! Bé là công dân nhí am hiểu luật giao thông!' },
          { emoji: '⚽🏃', label: 'Tự chạy đuổi theo quả bóng ra đường', ok: false, reply: 'Không bao giờ chạy một mình ra lòng đường bé nhé, luôn nắm tay bố mẹ!' },
        ],
      },
    ],
  },
  healthy: {
    title: 'Bữa Ăn Đủ Chất Siêu Khỏe Mạnh',
    steps: [
      {
        scene: '🥦🥕',
        prompt: 'Để đôi mắt sáng tinh anh và cơ thể cao lớn, bé nên chọn món nào cho bữa trưa?',
        speak: 'Bữa trưa đến rồi! Bé chọn đĩa cơm có rau xanh, cà rốt, thịt cá hay chỉ ăn bim bim nhỉ?',
        choices: [
          { emoji: '🍚🥦🐟', label: 'Cơm, rau xanh, cá thịt đủ chất', ok: true, reply: 'Ngon quá! Ăn đủ rau và thịt cá giúp bé khỏe mạnh như siêu nhân!' },
          { emoji: '🍟🍬', label: 'Chỉ ăn kẹo ngọt và bim bim', ok: false, reply: 'Ăn nhiều kẹo thay cơm bé sẽ nhanh mệt đấy, mình ăn cơm và rau xanh nhé!' },
        ],
      },
      {
        scene: '💧🥤',
        prompt: 'Chơi đùa xong bé thấy khát nước. Thức uống nào tốt nhất cho cơ thể bé?',
        speak: 'Bé khát nước rồi! Bé nên uống nước lọc tinh khiết, sữa tươi hay nước ngọt có ga nhỉ?',
        choices: [
          { emoji: '💧🥛', label: 'Nước lọc sạch hoặc sữa tươi', ok: true, reply: 'Đúng rồi! Nước lọc và sữa giúp cơ thể bé tràn đầy năng lượng!' },
          { emoji: '🥤🧊', label: 'Uống thật nhiều nước ngọt có ga lạnh', ok: false, reply: 'Nước ngọt nhiều đường không tốt bằng nước lọc và sữa đâu bé ơi!' },
        ],
      },
      {
        scene: '🍎🍌',
        prompt: 'Buổi chiều ăn nhẹ tráng miệng, bé chọn món nào giàu vitamin nhé?',
        speak: 'Giờ ăn nhẹ buổi chiều, bé chọn hoa quả tươi giàu vitamin nào!',
        choices: [
          { emoji: '🍎🍊🍇', label: 'Hoa quả tươi (táo, cam, nho)', ok: true, reply: 'Tuyệt vời! Hoa quả tươi chứa đầy vitamin giúp bé ít ốm vặt!' },
          { emoji: '🍭🍩', label: 'Ăn 5 chiếc kẹo mút liên tiếp', ok: false, reply: 'Hoa quả tươi ngọt tự nhiên và tốt cho răng hơn nhiều bé nhé!' },
        ],
      },
    ],
  },
  eco: {
    title: 'Siêu Nhân Xanh Bảo Vệ Trái Đất',
    steps: [
      {
        scene: '💡🚪',
        prompt: 'Khi đi ra khỏi phòng ngủ không còn ai ở trong, Siêu Nhân Xanh sẽ làm gì?',
        speak: 'Khi đi ra khỏi phòng, Siêu Nhân Xanh nhớ làm gì với đèn và quạt để tiết kiệm điện nhỉ?',
        choices: [
          { emoji: '🔌✨', label: 'Tắt đèn & quạt để tiết kiệm điện', ok: true, reply: 'Hoan hô Siêu Nhân Xanh! Trái Đất cảm ơn bé rất nhiều!' },
          { emoji: '💡😴', label: 'Để đèn sáng cả ngày cho vui', ok: false, reply: 'Ra khỏi phòng nhớ tắt điện giúp tiết kiệm năng lượng cho Trái Đất bé nhé!' },
        ],
      },
      {
        scene: '♻️🧴',
        prompt: 'Chai nhựa uống hết nước có thể tái chế được. Bé bỏ vào thùng rác nào?',
        speak: 'Chai nhựa sạch có thể tái chế thành đồ dùng mới! Bé chọn thùng rác tái chế nhé!',
        choices: [
          { emoji: '♻️🟦', label: 'Thùng rác tái chế (màu xanh)', ok: true, reply: 'Quá chuẩn! Phân loại rác tái chế giúp giảm rác thải nhựa!' },
          { emoji: '🌊❌', label: 'Vứt xuống dòng sông', ok: false, reply: 'Vứt rác xuống sông làm đau các bạn cá đấy, bé bỏ vào thùng tái chế nha!' },
        ],
      },
      {
        scene: '🌱🌳',
        prompt: 'Để không khí trong lành nhiều bóng mát, bé cùng bố mẹ nên làm gì cho cây xanh?',
        speak: 'Cây xanh giúp Trái Đất mát mẻ! Bé cùng chăm sóc cây xanh thế nào nhỉ?',
        choices: [
          { emoji: '💧🌱', label: 'Tưới nước & bảo vệ cây hoa', ok: true, reply: 'Tuyệt vời! Cây xanh lớn lên nhờ bàn tay yêu thương của bé!' },
          { emoji: '✂️🥀', label: 'Bẻ cành và ngắt hết lá cây', ok: false, reply: 'Cây cũng biết đau đấy bé ơi, mình yêu quý và tưới nước cho cây nhé!' },
        ],
      },
    ],
  },
  safety: {
    title: 'Kỹ Năng An Toàn Khi Ở Nhà & Đi Chơi',
    steps: [
      {
        scene: '🔌⚡',
        prompt: 'Bé nhìn thấy ổ cắm điện ở trên tường. Bé có được chọc tay hay đồ chơi vào không?',
        speak: 'Ổ cắm điện rất nguy hiểm! Bé nên làm gì khi thấy ổ cắm điện ở gần mình nhỉ?',
        choices: [
          { emoji: '🚫⚡', label: 'Tránh xa & tuyệt đối không chạm vào ổ điện', ok: true, reply: 'Rất thông minh! Tránh xa ổ điện giúp bé luôn an toàn!' },
          { emoji: '👆🔌', label: 'Thò ngón tay vào nghịch thử', ok: false, reply: 'Nguy hiểm lắm bé ơi! Không bao giờ chạm tay vào ổ cắm điện nhé!' },
        ],
      },
      {
        scene: '🍬🕵️',
        prompt: 'Ở công viên, một người lạ cho bé kẹo và rủ bé đi theo xem chú cún. Bé làm gì ngay?',
        speak: 'Nếu người lạ không quen cho kẹo và rủ bé đi theo, bé phải làm gì ngay lập tức?',
        choices: [
          { emoji: '🗣️🏃', label: 'Từ chối to "KHÔNG!" & chạy ngay về phía bố mẹ', ok: true, reply: 'Xuất sắc! Không nhận quà và không đi theo người lạ là quy tắc vàng!' },
          { emoji: '🍭🚶', label: 'Nhận kẹo và đi theo người lạ luôn', ok: false, reply: 'Tuyệt đối không đi theo người lạ bé nhé, chạy ngay lại chỗ bố mẹ hoặc cô giáo!' },
        ],
      },
      {
        scene: '🔥🔪',
        prompt: 'Trong nhà bếp có dao sắc và nồi canh đang sôi nóng. Bé nên làm gì?',
        speak: 'Trong bếp có dao sắc và bếp lửa nóng, bé nên giữ khoảng cách an toàn thế nào nhỉ?',
        choices: [
          { emoji: '🛡️👩‍🍳', label: 'Đứng xa bếp nóng & chỉ phụ mẹ việc an toàn', ok: true, reply: 'Giỏi lắm! Bé biết giữ an toàn cho bản thân nên bố mẹ và Cô Trang rất yên tâm!' },
          { emoji: '🖐️🍲', label: 'Tự chạm tay vào nồi đang sôi', ok: false, reply: 'Nồi đang sôi dễ làm bỏng tay lắm, bé luôn đứng xa bếp lửa nhé!' },
        ],
      },
    ],
  },
};

const QWERTY_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const PUZZLE_SCENES = { ocean: 'sea', space: 'space' };

/** Prototype-safe lookup: only own string keys resolve, everything else falls back. */
const own = (map, key, fallback) => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : fallback);

/** Returns the element whose (padded) rect contains the point; nearest centre wins on overlap. */
const hitTest = (els, x, y, pad = 8) => {
  let best = null;
  let bestDist = Infinity;
  els.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return;
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bestDist) {
      best = el;
      bestDist = d;
    }
  });
  return best;
};

const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

export class InteractiveProRunner {
  constructor(container, config) {
    this.container = container;
    this.game = config.game || {};
    this.topic = config.topic;
    this.child = config.child || { name: '' };
    this.onExit = typeof config.onExit === 'function' ? config.onExit : () => {};
    this.onComplete = typeof config.onComplete === 'function' ? config.onComplete : () => {};
    this._anims = [];

    this.playId = makePlayId();
    this.startedAt = Date.now();
    this.destroyed = false;
    this._cleanups = [];
    this._timers = [];
    this._rafId = null;
    this._finished = false;
    this._currentSpeak = '';
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      if (!this.destroyed) fn();
    }, ms);
    this._timers.push(id);
    return id;
  }

  _on(el, evt, fn, opts) {
    if (!el) return;
    el.addEventListener(evt, fn, opts);
    this._cleanups.push(() => el.removeEventListener(evt, fn, opts));
  }

  /** Web Animations helper: tracked for cleanup, silently skipped when unsupported / reduced-motion. */
  _anim(el, frames, opts) {
    try {
      if (!el || typeof el.animate !== 'function') return null;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
      const a = el.animate(frames, opts);
      this._anims.push(a);
      return a;
    } catch {
      return null;
    }
  }

  /**
   * Safe pointer drag: primary pointer only, capture/release guarded, tap vs drag threshold,
   * animated snap-back. Hooks: canStart(), onMove(e), onDrop(e), onTap(), onEnd().
   */
  _bindDrag(el, { canStart, onMove, onDrop, onTap, onEnd } = {}) {
    let pid = null;
    let sx = 0;
    let sy = 0;
    let lx = 0;
    let ly = 0;
    let moved = false;
    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';

    this._on(el, 'pointerdown', (e) => {
      if (pid !== null || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (canStart && !canStart()) return;
      e.preventDefault();
      sound.unlockFromGesture();
      pid = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      lx = 0;
      ly = 0;
      moved = false;
      try {
        el.setPointerCapture(pid);
      } catch {}
      el.classList.add('is-dragging');
      el.style.zIndex = '30';
    });

    this._on(el, 'pointermove', (e) => {
      if (pid === null || e.pointerId !== pid) return;
      e.preventDefault();
      lx = e.clientX - sx;
      ly = e.clientY - sy;
      if (!moved && Math.hypot(lx, ly) > 10) moved = true;
      if (!moved) return;
      el.style.transform = `translate3d(${lx}px, ${ly}px, 0) scale(1.08)`;
      if (onMove) onMove(e);
    });

    const finish = (e, cancelled) => {
      if (pid === null || e.pointerId !== pid) return;
      const id = pid;
      pid = null;
      try {
        if (el.hasPointerCapture && el.hasPointerCapture(id)) el.releasePointerCapture(id);
      } catch {}
      el.classList.remove('is-dragging');
      el.style.zIndex = '';
      el.style.transform = '';
      if (onEnd) onEnd();
      if (!moved) {
        if (!cancelled && onTap) onTap();
        return;
      }
      if (!cancelled && onDrop) onDrop(e);
      this._anim(
        el,
        [{ transform: `translate3d(${lx}px, ${ly}px, 0) scale(1.08)` }, { transform: 'translate3d(0,0,0) scale(1)' }],
        { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1.2)' }
      );
    };
    this._on(el, 'pointerup', (e) => finish(e, false));
    this._on(el, 'pointercancel', (e) => finish(e, true));
    this._on(el, 'lostpointercapture', (e) => finish(e, true));
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._anims.forEach((a) => {
      try {
        a.cancel();
      } catch {}
    });
    this._anims = [];
    this._timers.forEach((id) => clearTimeout(id));
    this._timers = [];
    this._cleanups.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
    this._cleanups = [];
    sound.setSpeechStateListener(null);
    sound.stopSpeech();
  }

  _finishGame(score = 5, total = 5, firstTryCorrect = 5) {
    if (this.destroyed || this._finished) return;
    this._finished = true;
    const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    sound.playVictory();
    confetti.burst(110);
    const flowersEst = firstTryCorrect / Math.max(1, total) >= 0.8 ? 3 : 2;
    sound.speakPraise(COACH_LINES.victory(this.child.name, flowersEst));
    this._later(() => {
      this.onComplete({
        playId: this.playId,
        score,
        total,
        firstTryCorrect,
        durationSec,
      });
    }, 950);
  }

  _renderShell(innerHtml, subtitle = '📱💻 Chơi mượt trên iPad, iPhone, Windows & MacBook') {
    const refBadge = this.game.appRef ? `<span class="pill pill-mint" style="font-size:0.72rem;">✨ ${escapeHtml(this.game.appRef)}</span>` : '';
    this.container.innerHTML = `
      <div class="game-stage touch-arcade-stage anim-pop">
        <div class="game-top-bar game-top-mini">
          <button type="button" class="icon-btn-big" id="pro-exit-btn" title="Thoát" aria-label="Thoát">🏠</button>
          <span class="score-pill-big" id="pro-score-pill">⭐ 0/5</span>
        </div>

        <div class="game-board touch-board">
          <div class="audio-sync-veil" aria-live="polite"><span class="audio-sync-pill">🎙️ Cô Trang đang mở câu hỏi...</span></div>
          <div class="prompt-bar touch-prompt-bar">
            <div class="prompt-mascot">${renderTeacherSvg(54)}</div>
            <div class="prompt-text" id="pro-prompt-text">Chào ${escapeHtml(this.child.name)}! Mình cùng chơi nhé!</div>
            <div class="prompt-actions">
              <button type="button" class="icon-btn-big" id="pro-replay-voice" title="Nghe lại" aria-label="Nghe lại">🔊</button>
            </div>
          </div>

          <div id="pro-arena" class="touch-arena">
            ${innerHtml}
          </div>

          <div id="pro-feedback" class="feedback-banner"></div>
        </div>
      </div>
    `;

    this._on(this.container.querySelector('#pro-exit-btn'), 'click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });
    const replayBtn = this.container.querySelector('#pro-replay-voice');
    this._on(replayBtn, 'click', () => {
      sound.unlockFromGesture();
      if (this._currentSpeak) sound.speakScript(this._currentSpeak, { force: true, gentle: false });
    });
    sound.setSpeechStateListener((st) => {
      if (!replayBtn || !replayBtn.isConnected) return;
      replayBtn.classList.toggle('is-speaking', st === 'playing');
      replayBtn.classList.toggle('is-loading', st === 'loading');
      replayBtn.textContent = st === 'loading' ? '⏳' : st === 'blocked' ? '🔇' : '🔊';
    });
  }

  _setPrompt(text, speak = text) {
    this._currentSpeak = speak;
    const mySeq = (this._promptSyncSeq = (this._promptSyncSeq || 0) + 1);
    const el = this.container.querySelector('#pro-prompt-text');
    const board = this.container.querySelector('.touch-board');
    if (el) el.textContent = stripLangTags(text);
    if (!speak) {
      board?.classList.remove('is-audio-syncing');
      return;
    }
    if (sound.hasReadySpeech(speak)) {
      board?.classList.remove('is-audio-syncing');
      sound.speakScript(speak, { gentle: false, interrupt: true });
      return;
    }
    board?.classList.add('is-audio-syncing');
    sound.prepareSpeech(speak, { maxWaitMs: 1800 }).then((prepState) => {
      if (this.destroyed || mySeq !== this._promptSyncSeq) return;
      board?.classList.remove('is-audio-syncing');
      if (prepState === 'cancelled') return;
      sound.speakScript(speak, { gentle: false, interrupt: prepState !== 'timeout' });
    });
  }

  /** Khen bé thật phấn khởi rồi mới chuyển câu để không bao giờ bị mất câu hỏi tiếp theo! */
  _cheerAndNext(praiseLine, nextFn, minMs = 700) {
    let advanced = false;
    const go = () => {
      if (advanced || this.destroyed) return;
      advanced = true;
      nextFn();
    };
    const started = Date.now();
    const safety = this._later(go, 4500);
    Promise.resolve(sound.speakPraise(praiseLine || sound.pickReadyPraise()))
      .catch(() => {})
      .finally(() => {
        clearTimeout(safety);
        const rem = Math.max(250, minMs - (Date.now() - started));
        this._later(go, rem);
      });
  }

  _setScore(sc, total = 5) {
    const el = this.container.querySelector('#pro-score-pill');
    if (el) el.textContent = `⭐ ${sc}/${total}`;
  }

  _setFeedback(msg, kind = 'ok') {
    const el = this.container.querySelector('#pro-feedback');
    if (!el) return;
    if (!msg) {
      el.className = 'feedback-banner';
      el.textContent = '';
      return;
    }
    el.className = `feedback-banner visible ${kind}`;
    el.textContent = stripLangTags(msg);
    if (kind === 'ok' || kind === 'retry') {
      const arena = this.container.querySelector('#pro-arena') || el;
      showAnswerFx(arena, kind === 'ok', kind === 'ok' ? '✅ Đúng rồi! ⭐' : '❌ Chưa đúng, thử lại nhé!');
    }
  }

  start() {
    sound.unlockFromGesture();
    sound.warmCoreClips();
    const kind = this.game.kind || 'puzzle';
    if (kind === 'puzzle') return this._mountPuzzle();
    if (kind === 'match') return this._mountMatch();
    if (kind === 'phonics') return this._mountPhonics();
    if (kind === 'mouse') return this._mountMouse();
    if (kind === 'typing') return this._mountTyping();
    if (kind === 'story') return this._mountStory();
    return this._mountPuzzle();
  }

  /* =====================================================================
     1. PUZZLE (2×2 & 3×2 Drag-Drop + 1-Tap Magnetic Jigsaw — Bimi Boo / Vkids)
     ===================================================================== */
  _renderPuzzleMasterCanvas(theme, cols, rows, scene = 'meadow') {
    const W = cols === 3 ? 480 : 360;
    const H = 320;
    const S = 2; // render 2× so tiles stay crisp on Retina iPad / MacBook
    const cv = document.createElement('canvas');
    cv.width = W * S;
    cv.height = H * S;
    const ctx = cv.getContext('2d');
    ctx.scale(S, S);

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, theme.bg1);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const dot = (x, y, r, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const cloud = (x, y, s) => {
      [[0, 0, 16], [16, -9, 20], [36, 0, 16], [18, 5, 18]].forEach(([dx, dy, r]) => dot(x + dx * s, y + dy * s, r * s, 'rgba(255,255,255,0.82)'));
    };

    ctx.save();
    // Soft bubbles / bokeh backdrop
    for (let i = 0; i < 12; i++) {
      dot(((i * 89) % (W - 40)) + 20, ((i * 57) % (H - 40)) + 20, 8 + (i % 4) * 7, theme.dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.35)');
    }
    // Soft rainbow ribbon (3 warm bands)
    ctx.globalAlpha = 0.22;
    ctx.lineCap = 'round';
    ['#FF6B6B', '#FDBA3B', theme.accent].forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(W / 2, H + 50, W * 0.46 - i * 17, Math.PI, 0);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;

    if (scene === 'space') {
      for (let i = 0; i < 28; i++) {
        dot((i * 53) % W, (i * 37) % H, 1 + (i % 3) * 0.8, 'rgba(255,255,255,0.85)');
      }
      dot(W - 56, 52, 26, '#FDE68A');
      dot(W - 46, 46, 22, theme.bg1);
    } else if (scene === 'sea') {
      cloud(40, 44, 0.9);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = `rgba(14,165,233,${0.16 + k * 0.08})`;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 10) ctx.lineTo(x, H - 34 - k * 22 + Math.sin(x / 26 + k * 1.7) * 8);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Warm sun with rays
      ctx.strokeStyle = 'rgba(253,186,59,0.65)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(W - 50 + Math.cos(a) * 30, 46 + Math.sin(a) * 30);
        ctx.lineTo(W - 50 + Math.cos(a) * 40, 46 + Math.sin(a) * 40);
        ctx.stroke();
      }
      dot(W - 50, 46, 24, '#FDE047');
      cloud(34, 40, 0.9);
      cloud(W * 0.5, 26, 0.7);
      // Rolling hills + tiny flowers
      dot(W * 0.2, H + 46, W * 0.42, 'rgba(74,222,128,0.34)');
      dot(W * 0.8, H + 58, W * 0.46, 'rgba(34,197,94,0.30)');
      for (let i = 0; i < 9; i++) {
        const fx = 18 + ((i * 71) % (W - 36));
        const fy = H - 12 - ((i * 29) % 26);
        dot(fx, fy, 5, ['#FB7185', '#FBBF24', '#F9A8D4'][i % 3]);
        dot(fx, fy, 2, '#FFFFFF');
      }
    }
    ctx.restore();

    // Draw distinct icon in each cell so every piece is unmistakably recognizable for ages 2-5
    const cellW = W / cols;
    const cellH = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cx = c * cellW + cellW / 2;
        const cy = r * cellH + cellH / 2;
        ctx.save();
        ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.68)';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(cellW, cellH) * 0.36, 0, Math.PI * 2);
        ctx.fill();

        const emoji = theme.icons[idx % theme.icons.length];
        ctx.font = `${Math.round(Math.min(cellW, cellH) * 0.48)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(emoji, cx, cy + 4);

        // Dashed per-tile outline so each piece has a clear, friendly edge cue
        ctx.strokeStyle = theme.accent;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 3;
        ctx.setLineDash([9, 7]);
        ctx.strokeRect(c * cellW + 6, r * cellH + 6, cellW - 12, cellH - 12);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Corner number guide badge (tiny, gentle)
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.arc(c * cellW + 20, r * cellH + 20, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillText(String(idx + 1), c * cellW + 20, r * cellH + 21);
        ctx.restore();
      }
    }

    // Center heart/frame unifying artwork across borders
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.restore();

    return { cv, cellW, cellH, scale: S };
  }

  _mountPuzzle() {
    const params = this.game.params || {};
    const pack = typeof params.pack === 'string' ? params.pack : 'animals';
    const cols = params.grid === 3 ? 3 : 2;
    const rows = 2;
    const total = cols * rows;
    const theme = own(PUZZLE_THEMES, pack, PUZZLE_THEMES.animals);
    const scene = own(PUZZLE_SCENES, pack, 'meadow');

    const { cv: master, cellW, cellH, scale } = this._renderPuzzleMasterCanvas(theme, cols, rows, scene);
    const tileUrls = [];
    for (let i = 0; i < total; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const tCv = document.createElement('canvas');
      tCv.width = Math.round(cellW * scale);
      tCv.height = Math.round(cellH * scale);
      const tCtx = tCv.getContext('2d');
      tCtx.drawImage(master, c * cellW * scale, r * cellH * scale, cellW * scale, cellH * scale, 0, 0, tCv.width, tCv.height);
      tileUrls.push(tCv.toDataURL('image/png'));
    }

    const order = shuffle(Array.from({ length: total }, (_, i) => i));
    const placed = new Set();
    let selectedTile = null;
    let mistakes = 0;
    let showHint = true;

    this._renderShell(
      `
      <div class="pro-puzzle-wrap">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <span class="pill pill-sky">🖼️ ${escapeHtml(theme.title)} (${total} mảnh)</span>
          <button type="button" class="btn btn-ghost btn-sm" id="puz-hint-btn">💡 Gợi ý mờ: Đang bật</button>
        </div>

        <div class="pro-puzzle-board cols-${cols}" id="puz-board">
          ${Array.from({ length: total }, (_, idx) => `
            <button type="button" class="pro-puzzle-slot" data-slot="${idx}">
              <img src="${tileUrls[idx]}" alt="" class="pro-puzzle-ghost" />
              <span class="pro-puzzle-slot-num">${idx + 1}</span>
            </button>
          `).join('')}
        </div>

        <div class="pro-puzzle-tray-label">👇 Kéo mảnh ghép lên khung hoặc chạm 1 mảnh rồi chạm ô đúng:</div>
        <div class="pro-puzzle-tray" id="puz-tray">
          ${order.map((idx) => `
            <button type="button" class="pro-puzzle-piece" data-piece="${idx}">
              <img src="${tileUrls[idx]}" alt="Mảnh ${idx + 1}" draggable="false" />
            </button>
          `).join('')}
        </div>
      </div>
      `,
      '🧩 Ghép tranh nam châm (Bimi Boo / Vkids): Kéo thả hoặc chạm để ghép!'
    );

    const childLabel = formatChildLabel(this.child.name);
    this._setScore(0, total);
    this._setPrompt(
      `${childLabel} ghép đủ ${total} mảnh tranh "${theme.title}" nhé!`,
      `${childLabel} ơi, hãy kéo thả hoặc chạm từng mảnh ghép vào đúng vị trí để hoàn thiện bức tranh ${theme.title} nhé!`
    );

    const boardEl = this.container.querySelector('#puz-board');
    const trayEl = this.container.querySelector('#puz-tray');
    const hintBtn = this.container.querySelector('#puz-hint-btn');

    this._on(hintBtn, 'click', () => {
      sound.playTap();
      showHint = !showHint;
      boardEl.classList.toggle('hide-ghost', !showHint);
      hintBtn.textContent = showHint ? '💡 Gợi ý mờ: Đang bật' : '💡 Gợi ý mờ: Đã tắt';
    });

    const clearSelection = () => {
      selectedTile = null;
      trayEl.querySelectorAll('.pro-puzzle-piece').forEach((p) => p.classList.remove('selected'));
      boardEl.querySelectorAll('.pro-puzzle-slot').forEach((s) => s.classList.remove('drop-hover'));
    };

    const tryPlace = (pieceIdx, slotIdx) => {
      if (placed.has(slotIdx) || placed.has(pieceIdx)) return;
      if (pieceIdx === slotIdx) {
        placed.add(slotIdx);
        sound.playCorrect();
        confetti.burst(28);
        const slotEl = boardEl.querySelector(`[data-slot="${slotIdx}"]`);
        const pieceEl = trayEl.querySelector(`[data-piece="${pieceIdx}"]`);
        if (slotEl) {
          slotEl.classList.add('is-placed');
          slotEl.innerHTML = `<img src="${tileUrls[slotIdx]}" alt="Đã ghép" class="pro-puzzle-placed-img anim-pop" />`;
          // Magnetic snap celebration: squish → bounce → soft glow ring
          this._anim(
            slotEl,
            [
              { transform: 'scale(0.86)', boxShadow: `0 0 0 0 ${theme.accent}` },
              { transform: 'scale(1.08)', boxShadow: `0 0 0 12px ${theme.accent}33`, offset: 0.55 },
              { transform: 'scale(1)', boxShadow: `0 0 0 0 ${theme.accent}00` },
            ],
            { duration: 560, easing: 'ease-out' }
          );
        }
        if (pieceEl) pieceEl.remove();
        clearSelection();
        this._setScore(placed.size, total);
        this._setFeedback(`🌟 Chuẩn xác! Bé ghép xong ${placed.size}/${total} mảnh rồi!`, 'ok');

        if (placed.size >= total) {
          boardEl.classList.add('is-complete');
          this._setFeedback(`🎉 Xuất sắc! Bức tranh "${theme.title}" hoàn thiện đẹp quá!`, 'ok');
          this._finishGame(total, total, Math.max(1, total - mistakes));
        } else {
          sound.speakPraise(sound.pickReadyPraise());
        }
      } else {
        mistakes += 1;
        sound.playRetry();
        sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
        this._anim(
          trayEl.querySelector(`[data-piece="${pieceIdx}"]`),
          [{ translate: '0 0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0 0' }],
          { duration: 320 }
        );
        this._setFeedback('💡 Chưa khớp ô này rồi bé ơi! Con nhìn số nhỏ góc trái hoặc hình mờ để đặt đúng ô nhé!', 'retry');
      }
    };

    // Tap slot when a piece is selected
    boardEl.querySelectorAll('[data-slot]').forEach((slotEl) => {
      this._on(slotEl, 'click', () => {
        sound.unlockFromGesture();
        const slotIdx = Number(slotEl.dataset.slot);
        if (selectedTile !== null) {
          tryPlace(selectedTile, slotIdx);
        } else if (!placed.has(slotIdx)) {
          sound.playTap();
          this._setFeedback('👆 Bé chạm chọn 1 mảnh ghép ở bên dưới trước, rồi chạm vào ô này nha!', 'hint');
        }
      });
    });

    // Pointer drag-and-drop + 1-tap select for each piece
    trayEl.querySelectorAll('[data-piece]').forEach((pieceEl) => {
      const pieceIdx = Number(pieceEl.dataset.piece);
      const slotEls = Array.from(boardEl.querySelectorAll('[data-slot]'));
      const clearHover = () => slotEls.forEach((s) => s.classList.remove('drop-hover'));

      this._bindDrag(pieceEl, {
        canStart: () => !placed.has(pieceIdx),
        onMove: (e) => {
          const hit = hitTest(slotEls, e.clientX, e.clientY);
          slotEls.forEach((s) => s.classList.toggle('drop-hover', s === hit && !placed.has(Number(s.dataset.slot))));
        },
        onEnd: clearHover,
        onDrop: (e) => {
          const hit = hitTest(slotEls, e.clientX, e.clientY);
          if (hit) tryPlace(pieceIdx, Number(hit.dataset.slot));
        },
        onTap: () => {
          sound.playTap();
          if (selectedTile === pieceIdx) {
            clearSelection();
          } else {
            clearSelection();
            selectedTile = pieceIdx;
            pieceEl.classList.add('selected');
            this._setFeedback('✨ Giờ bé chạm vào ô phù hợp trên khung tranh nhé!', 'hint');
          }
        },
      });
    });
  }

  /* =====================================================================
     2. MEMORY MATCH (4-pair & 6-pair Flip Cards — Bimi Boo / KidsUP / Lingokids)
     ===================================================================== */
  _mountMatch() {
    const params = this.game.params || {};
    const pairCount = Math.min(6, Math.max(4, Number(params.pairs) || 4));
    const source = own(MATCH_PACKS, params.pack, MATCH_PACKS.animals);
    const chosen = shuffle(source).slice(0, pairCount);

    const deck = shuffle(
      chosen.flatMap((pair) => [
        { pairId: pair.id, face: pair.a, label: pair.label, speak: pair.speak || pair.label, bg: pair.bg || '#FFFDF7' },
        { pairId: pair.id, face: pair.b, label: pair.label, speak: pair.speak || pair.label, bg: pair.bg || '#FFFDF7' },
      ])
    );

    let firstCard = null;
    let locked = false;
    let matchedPairs = 0;
    let mistakes = 0;

    this._renderShell(
      `
      <div class="pro-match-grid pairs-${pairCount}" id="match-grid">
        ${deck
          .map(
            (card, i) => `
          <button type="button" class="pro-match-card" data-idx="${i}" aria-label="Thẻ số ${i + 1}">
            <div class="pro-match-inner">
              <div class="pro-match-back">⭐</div>
              <div class="pro-match-front" style="background:${card.bg};">
                <span class="pro-match-face">${escapeHtml(card.face).replace(/\n/g, '<br/>')}</span>
              </div>
            </div>
          </button>
        `
          )
          .join('')}
      </div>
      `,
      `🃏 Lật mở tìm đủ ${pairCount} cặp thẻ giống nhau hoặc ghép đôi thông minh!`
    );

    const childLabel = formatChildLabel(this.child.name);
    this._setScore(0, pairCount);
    this._setPrompt(
      `${childLabel} lật từng cặp 2 thẻ để tìm đủ ${pairCount} đôi khớp nhau nhé!`,
      `${childLabel} ơi, hãy lật hai thẻ bất kỳ để tìm các cặp giống nhau thật nhanh nhé!`
    );

    const gridEl = this.container.querySelector('#match-grid');
    gridEl.querySelectorAll('.pro-match-card').forEach((btn) => {
      this._on(btn, 'click', () => {
        if (locked || btn.classList.contains('is-flipped') || btn.classList.contains('is-matched')) return;
        sound.unlockFromGesture();
        sound.playTap();
        const idx = Number(btn.dataset.idx);
        const card = deck[idx];
        btn.classList.add('is-flipped');

        if (!firstCard) {
          firstCard = { btn, card };
          return;
        }

        locked = true;
        if (firstCard.card.pairId === card.pairId) {
          const prevBtn = firstCard.btn;
          firstCard = null;
          matchedPairs += 1;
          sound.playCorrect();
          confetti.burst(34);
          prevBtn.classList.add('is-matched');
          btn.classList.add('is-matched');
          this._setScore(matchedPairs, pairCount);
          this._setFeedback(`🌟 Tuyệt vời! Bé tìm được đôi "${stripLangTags(card.label)}"!`, 'ok');
          if (matchedPairs >= pairCount) {
            this._later(() => {
              this._finishGame(pairCount, pairCount, Math.max(1, pairCount - Math.floor(mistakes / 2)));
            }, 500);
          } else {
            sound.speakPraise(`Hoan hô! ${card.speak || card.label}!`);
            this._later(() => {
              locked = false;
            }, 420);
          }
        } else {
          mistakes += 1;
          const prevBtn = firstCard.btn;
          firstCard = null;
          sound.playRetry();
          this._setFeedback('💡 Chưa khớp rồi! Bé nhớ vị trí hai thẻ này để lật lại nhé!', 'retry');
          this._later(() => {
            prevBtn.classList.remove('is-flipped');
            btn.classList.remove('is-flipped');
            locked = false;
          }, 820);
        }
      });
    });
  }

  /* =====================================================================
     3. PHONICS (14 EN & VN packs — Monkey Junior / Duolingo ABC / Bé Học Chữ)
     ===================================================================== */
  _mountPhonics() {
    const params = this.game.params || {};
    const pack = typeof params.pack === 'string' ? params.pack : 'abc_am';
    const lang = params.lang === 'vi' ? 'vi' : 'en';

    // Builder packs: spell3, syllables, missing_letter
    if (pack === 'spell3' || pack === 'syllables' || pack === 'missing_letter') {
      return this._mountPhonicsBuilder(pack, lang);
    }

    const pool = own(PHONICS_PACKS, pack, PHONICS_PACKS.abc_am);
    const rounds = shuffle(pool).slice(0, Math.min(5, pool.length));
    let roundIdx = 0;
    let firstTry = 0;
    let triedWrong = false;
    let locked = false;

    this._renderShell(
      `<div id="phonics-stage" class="pro-phonics-stage"></div>`,
      lang === 'en' ? '🇬🇧 Song ngữ Monkey Junior / Duolingo ABC: Nghe phát âm & chạm đáp án!' : '🇻🇳 Tiếng Việt chuẩn mầm non: Nghe Cô Trang đọc & chọn thẻ đúng!'
    );

    const stage = this.container.querySelector('#phonics-stage');
    const renderRound = () => {
      const target = rounds[roundIdx];
      triedWrong = false;
      locked = false;
      const distractors = shuffle(pool.filter((x) => x.key !== target.key)).slice(0, 3);
      const options = shuffle([target, ...distractors]);

      this._setScore(roundIdx, rounds.length);
      this._setFeedback('', 'ok');
      const bannerTitle =
        pack === 'first_letter'
          ? `${target.emoji} ${target.word} — Chữ cái đầu là gì?`
          : pack === 'word_picture'
            ? `📖 Đọc từ: "${target.word}"`
            : pack === 'first_sound'
              ? `🔤 Tìm hình bắt đầu bằng ${target.sub}`
              : `${target.emoji || ''} ${target.word}${target.sub ? ` (${target.sub})` : ''}`;

      this._setPrompt(bannerTitle, target.speak);

      stage.innerHTML = `
        <div class="pro-phonics-hero anim-pop">
          <div class="pro-phonics-cue">${escapeHtml(bannerTitle)}</div>
          <button type="button" class="btn btn-sun btn-sm" id="ph-say-btn">🔊 Nghe phát âm lại</button>
        </div>
        <div class="pro-phonics-options">
          ${options
            .map(
              (opt, idx) => `
            <button type="button" class="pro-phonics-card" data-opt="${idx}">
              <span class="pro-ph-main">${escapeHtml(opt.key)}</span>
              ${
                pack === 'abc_am' || pack === 'abc_nz' || pack === 'vowels' || pack === 'consonants'
                  ? `<span class="pro-ph-sub">${escapeHtml(opt.emoji || '')}</span>`
                  : pack === 'tones'
                    ? `<span class="pro-ph-sub">${escapeHtml(opt.emoji || '')}</span>`
                    : ''
              }
            </button>
          `
            )
            .join('')}
        </div>
      `;

      this._on(stage.querySelector('#ph-say-btn'), 'click', () => {
        sound.unlockFromGesture();
        sound.speakScript(target.speak, { force: true, gentle: false });
      });

      stage.querySelectorAll('[data-opt]').forEach((btn) => {
        this._on(btn, 'click', () => {
          if (locked) return;
          sound.unlockFromGesture();
          const chosen = options[Number(btn.dataset.opt)];
          if (chosen.key === target.key) {
            locked = true;
            if (!triedWrong) firstTry += 1;
            btn.classList.add('is-correct');
            sound.playCorrect();
            confetti.burst(38);
            this._setScore(roundIdx + 1, rounds.length);
            const cheer = sound.pickReadyPraise();
            this._setFeedback(`🌟 Chuẩn quá! ${target.word} (${target.key})!`, 'ok');
            this._cheerAndNext(cheer, () => {
              roundIdx += 1;
              if (roundIdx >= rounds.length) {
                this._finishGame(rounds.length, rounds.length, firstTry);
              } else {
                renderRound();
              }
            }, 750);
          } else {
            triedWrong = true;
            btn.classList.add('is-wrong');
            sound.playRetry();
            this._setFeedback('💡 Chưa đúng thẻ này rồi! Bé nghe lại Cô Trang đọc và chọn lại nhé!', 'retry');
            sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
            this._later(() => btn.classList.remove('is-wrong'), 500);
          }
        });
      });
    };

    renderRound();
  }

  _mountPhonicsBuilder(pack, lang) {
    const items = shuffle(own(SPELL_PACKS, pack, SPELL_PACKS.spell3)).slice(0, 5);
    let roundIdx = 0;
    let firstTry = 0;
    let triedWrong = false;
    let built = [];

    this._renderShell(
      `<div id="spell-stage" class="pro-phonics-stage"></div>`,
      lang === 'en' ? '🔤 Ghép chữ tạo từ tiếng Anh kiểu Monkey Junior!' : '🔤 Ghép vần & điền chữ Tiếng Việt chuẩn lớp Lá!'
    );

    const stage = this.container.querySelector('#spell-stage');
    const renderRound = () => {
      const item = items[roundIdx];
      triedWrong = false;
      built = [];
      this._setScore(roundIdx, items.length);
      this._setFeedback('', 'ok');

      if (pack === 'missing_letter') {
        const opts = shuffle(item.pool);
        this._setPrompt(`${item.emoji} Điền chữ cái còn thiếu: ${item.prefix}_${item.suffix}`, item.speak);
        stage.innerHTML = `
          <div class="pro-phonics-hero anim-pop">
            <div style="font-size:3.2rem;line-height:1.1;">${escapeHtml(item.emoji)}</div>
            <div class="pro-spell-word">${escapeHtml(item.prefix)}<span class="pro-spell-blank" id="miss-slot">?</span>${escapeHtml(item.suffix)}</div>
          </div>
          <div class="pro-phonics-options">
            ${opts.map((ch) => `<button type="button" class="pro-phonics-card" data-ch="${escapeHtml(ch)}"><span class="pro-ph-main">${escapeHtml(ch)}</span></button>`).join('')}
          </div>
        `;
        let locked = false;
        stage.querySelectorAll('[data-ch]').forEach((btn) => {
          this._on(btn, 'click', () => {
            if (locked) return;
            sound.unlockFromGesture();
            const ch = btn.dataset.ch;
            if (ch === item.missing) {
              locked = true;
              if (!triedWrong) firstTry += 1;
              btn.classList.add('is-correct');
              const sl = stage.querySelector('#miss-slot');
              if (sl) {
                sl.textContent = ch;
                sl.classList.add('filled');
              }
              sound.playCorrect();
              confetti.burst(42);
              this._setScore(roundIdx + 1, items.length);
              const cheer = sound.pickReadyPraise();
              this._setFeedback(`🌟 Giỏi quá! Từ hoàn chỉnh là "${item.prefix}${item.missing}${item.suffix}"!`, 'ok');
              this._cheerAndNext(cheer, () => {
                roundIdx += 1;
                if (roundIdx >= items.length) this._finishGame(items.length, items.length, firstTry);
                else renderRound();
              }, 750);
            } else {
              triedWrong = true;
              btn.classList.add('is-wrong');
              sound.playRetry();
              this._setFeedback('💡 Chưa phải chữ này bé ơi, thử chữ khác nhé!', 'retry');
              sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
              this._later(() => btn.classList.remove('is-wrong'), 480);
            }
          });
        });
        return;
      }

      const letters = Array.from(item.target);
      const extraPool = lang === 'en' ? ['M', 'P', 'R', 'L', 'T'] : ['H', 'M', 'O', 'U', 'N'];
      const extra = extraPool.find((x) => !letters.includes(x)) || 'K';
      const tiles = shuffle([...letters, extra]).map((ch, i) => ({ id: i, ch }));

      this._setPrompt(`${item.emoji} Ghép chữ tạo từ "${item.target}" (${item.hint})`, item.speak);
      stage.innerHTML = `
        <div class="pro-phonics-hero anim-pop">
          <div style="font-size:3.2rem;line-height:1.1;">${escapeHtml(item.emoji)}</div>
          <div style="font-weight:800;color:var(--ink-600);margin-bottom:6px;">${escapeHtml(item.hint)}</div>
          <div class="pro-spell-slots" id="spell-slots">
            ${letters.map((_, i) => `<span class="pro-spell-blank" data-s="${i}">_</span>`).join('')}
          </div>
        </div>
        <div class="pro-phonics-options" id="spell-tiles">
          ${tiles.map((t) => `<button type="button" class="pro-phonics-card" data-tid="${t.id}" data-ch="${escapeHtml(t.ch)}"><span class="pro-ph-main">${escapeHtml(t.ch)}</span></button>`).join('')}
        </div>
      `;

      let locked = false;
      stage.querySelectorAll('[data-tid]').forEach((btn) => {
        this._on(btn, 'click', () => {
          if (locked || btn.disabled) return;
          sound.unlockFromGesture();
          const expected = letters[built.length];
          const ch = btn.dataset.ch;
          if (ch === expected) {
            sound.playTap();
            const sl = stage.querySelector(`[data-s="${built.length}"]`);
            if (sl) {
              sl.textContent = ch;
              sl.classList.add('filled');
            }
            built.push(ch);
            btn.disabled = true;
            btn.classList.add('is-correct');
            if (built.length >= letters.length) {
              locked = true;
              if (!triedWrong) firstTry += 1;
              sound.playCorrect();
              confetti.burst(46);
              this._setScore(roundIdx + 1, items.length);
              const cheer = sound.pickReadyPraise();
              this._setFeedback(`🌟 Hoan hô! Bé ghép xong từ "${item.target}" rồi!`, 'ok');
              this._cheerAndNext(cheer, () => {
                roundIdx += 1;
                if (roundIdx >= items.length) this._finishGame(items.length, items.length, firstTry);
                else renderRound();
              }, 800);
            }
          } else {
            triedWrong = true;
            btn.classList.add('is-wrong');
            sound.playRetry();
            this._setFeedback(`💡 Chữ tiếp theo cần tìm là "${expected}" đó bé ơi!`, 'retry');
            sound.speakScript('Chưa đúng rồi, bé thử lại nhé!', { gentle: true });
            this._later(() => btn.classList.remove('is-wrong'), 480);
          }
        });
      });
    };

    renderRound();
  }

  /* =====================================================================
     4. BASIC MOUSE SKILLS (Click, Hover Reveal, Drag-Drop, Follow Path, Double-Click)
     ===================================================================== */
  _mountMouse() {
    const params = this.game.params || {};
    const mode = typeof params.mode === 'string' ? params.mode : 'click_targets';
    const theme = typeof params.theme === 'string' ? params.theme : 'stars';

    if (mode === 'hover_reveal') return this._mountMouseHoverReveal();
    if (mode === 'drag_drop') return this._mountMouseDragDrop(theme);
    if (mode === 'follow_path') return this._mountMouseFollowPath();
    if (mode === 'double_click') return this._mountMouseDoubleClick();
    return this._mountMouseClickTargets(theme);
  }

  _mountMouseClickTargets(theme) {
    const goal = 8;
    let hits = 0;
    const sprite = theme === 'butterflies' ? '🦋' : '⭐';
    const bg = theme === 'butterflies' ? 'linear-gradient(180deg, #DCFCE7 0%, #FEF9C3 100%)' : 'linear-gradient(180deg, #1E1B4B 0%, #312E81 100%)';

    this._renderShell(
      `
      <div class="pro-mouse-arena" id="mouse-click-arena" style="background:${bg};">
        <button type="button" class="pro-mouse-target anim-pop" id="mouse-target-btn">${sprite}</button>
      </div>
      `,
      '🖱️ Basic Mouse Skills: Di chuột & click (hoặc chạm tay trên iPad) thật chính xác!'
    );

    const childLabel = formatChildLabel(this.child.name);
    this._setScore(0, goal);
    this._setPrompt(
      `${childLabel} bắt đủ ${goal} ${theme === 'butterflies' ? 'bạn bướm xinh' : 'ngôi sao lấp lánh'} nhé!`,
      `${childLabel} ơi, di chuyển chuột hoặc chạm thật nhanh vào ${theme === 'butterflies' ? 'các bạn bướm bay' : 'các ngôi sao lấp lánh'} nhé!`
    );

    const arena = this.container.querySelector('#mouse-click-arena');
    const btn = this.container.querySelector('#mouse-target-btn');

    let prev = null;
    let lastHitAt = 0;
    btn.style.touchAction = 'manipulation';
    btn.style.transition = 'left 0.38s cubic-bezier(.2,.9,.3,1.1), top 0.38s cubic-bezier(.2,.9,.3,1.1)';

    // Gentle float (+ butterfly wing-wobble) via individual transform props, so it never fights layout transforms
    this._anim(btn, [{ translate: '0 0' }, { translate: '0 -8px' }, { translate: '0 0' }], { duration: 2000, iterations: Infinity, easing: 'ease-in-out' });
    if (theme === 'butterflies') {
      this._anim(btn, [{ rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '-8deg' }], { duration: 900, iterations: Infinity, easing: 'ease-in-out' });
    } else {
      this._anim(btn, [{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 1300, iterations: Infinity, easing: 'ease-in-out' });
    }

    const moveTarget = () => {
      let left = 12;
      let top = 14;
      // Never respawn on (or right next to) the previous spot
      for (let tries = 0; tries < 12; tries++) {
        left = 12 + Math.random() * 72;
        top = 14 + Math.random() * 68;
        if (!prev || Math.hypot(left - prev.left, top - prev.top) >= 24) break;
      }
      prev = { left, top };
      btn.style.left = `${left}%`;
      btn.style.top = `${top}%`;
    };
    moveTarget();

    this._on(btn, 'pointerdown', (e) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastHitAt < 160) return; // ignore bounce / double-fire
      lastHitAt = now;
      sound.unlockFromGesture();
      hits += 1;
      sound.playCorrect();
      confetti.burst(22);
      this._setScore(hits, goal);
      this._setFeedback(`🌟 Bắt trúng rồi! (${hits}/${goal})`, 'ok');
      if (hits >= goal) {
        btn.style.display = 'none';
        this._finishGame(goal, goal, goal);
      } else {
        moveTarget();
      }
    });
  }

  _mountMouseHoverReveal() {
    this._renderShell(
      `
      <div class="pro-hover-wrap" id="hover-wrap">
        <div class="pro-hover-under">
          <div class="pro-hover-friends">
            ${renderIconSvg('capybara', 100)}
            ${renderIconSvg('hero-flash', 100)}
            ${renderIconSvg('unicorn', 100)}
          </div>
          <div style="font-family:var(--font-display);font-weight:900;font-size:1.3rem;color:#7C3AED;">🎉 Chào Bé Yêu! Biệt Đội 2026 Đã Xuất Hiện!</div>
        </div>
        <canvas id="hover-fog-canvas" class="pro-hover-canvas"></canvas>
      </div>
      <div style="text-align:center;margin-top:10px;font-weight:800;color:var(--ink-600);" id="hover-pct">☁️ Đã xóa mây: 0% (Mục tiêu: 65%)</div>
      `,
      '🪄 Basic Mouse Skills: Rê chuột nhẹ (hoặc lướt ngón tay trên iPad) xóa sạch đám mây!'
    );

    const childLabel = formatChildLabel(this.child.name);
    this._setScore(0, 100);
    this._setPrompt(
      `${childLabel} rê chuột (hoặc vuốt tay) qua màn mây trắng để làm hiện ra Biệt Đội Siêu Nhân nhé!`,
      `${childLabel} ơi, di chuyển chuột nhẹ nhàng hoặc lướt ngón tay xóa đám mây trắng để tìm các bạn siêu nhân đang trốn bên dưới nhé!`
    );

    const wrap = this.container.querySelector('#hover-wrap');
    const cv = this.container.querySelector('#hover-fog-canvas');
    const pctEl = this.container.querySelector('#hover-pct');
    const W = Math.min(680, Math.max(300, (wrap.clientWidth || 560) - 4));
    const H = 300;
    const { ctx } = setupHiDpiCanvas(cv, W, H);

    // Draw dreamy cloud blanket
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#DBEAFE');
    g.addColorStop(0.5, '#E0E7FF');
    g.addColorStop(1, '#FCE7F3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☁️ ☁️ Rê chuột / Lướt tay xóa sương mù! ☁️ ☁️', W / 2, H / 2);

    const cols = 16;
    const rows = 8;
    const cleared = new Uint8Array(cols * rows);
    let clearedCount = 0;
    let done = false;

    let last = null;
    cv.style.touchAction = 'none';

    const eraseAt = (clientX, clientY) => {
      if (done) return;
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // Map CSS pixels → canvas logical pixels (safe when the canvas is CSS-scaled)
      const x = ((clientX - r.left) / r.width) * W;
      const y = ((clientY - r.top) / r.height) * H;
      if (x < 0 || y < 0 || x > W || y > H) {
        last = null;
        return;
      }

      // Smooth continuous stroke from the previous point so fast swipes leave no gaps
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineWidth = 84;
      ctx.beginPath();
      ctx.moveTo(last ? last.x : x, last ? last.y : y);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const markAt = (px, py) => {
        const c0 = Math.max(0, Math.floor(((px - 36) / W) * cols));
        const c1 = Math.min(cols - 1, Math.floor(((px + 36) / W) * cols));
        const r0 = Math.max(0, Math.floor(((py - 36) / H) * rows));
        const r1 = Math.min(rows - 1, Math.floor(((py + 36) / H) * rows));
        for (let rr = r0; rr <= r1; rr++) {
          for (let cc = c0; cc <= c1; cc++) {
            const idx = rr * cols + cc;
            if (!cleared[idx]) {
              cleared[idx] = 1;
              clearedCount += 1;
            }
          }
        }
      };
      const steps = last ? Math.max(1, Math.ceil(Math.hypot(x - last.x, y - last.y) / 24)) : 1;
      for (let s = 1; s <= steps; s++) {
        markAt(last ? last.x + ((x - last.x) * s) / steps : x, last ? last.y + ((y - last.y) * s) / steps : y);
      }
      last = { x, y };
      const pct = Math.min(100, Math.round((clearedCount / (cols * rows)) * 100));
      this._setScore(pct, 100);
      if (pctEl) pctEl.textContent = `☁️ Đã xóa mây: ${pct}% (Mục tiêu: 65%)`;
      if (pct >= 65) {
        done = true;
        ctx.clearRect(0, 0, W, H);
        this._setScore(100, 100);
        if (pctEl) pctEl.textContent = '🎉 Đã mở ra toàn bộ Biệt Đội Siêu Nhân!';
        this._setFeedback('✨ Đũa thần của bé siêu quá! Các bạn đã hiện ra chào bé rồi!', 'ok');
        this._finishGame(5, 5, 5);
      }
    };

    // Works on mouse hover WITHOUT pressing button, AND on touch drag!
    this._on(cv, 'pointermove', (e) => {
      if (e.pointerType === 'touch') e.preventDefault();
      eraseAt(e.clientX, e.clientY);
    });
    this._on(cv, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      last = null;
      eraseAt(e.clientX, e.clientY);
    });
    const resetStroke = () => {
      last = null;
    };
    this._on(cv, 'pointerup', resetStroke);
    this._on(cv, 'pointercancel', resetStroke);
    this._on(cv, 'pointerleave', resetStroke);
    this._on(cv, 'touchmove', (e) => e.preventDefault(), { passive: false });
  }

  _mountMouseDragDrop(theme) {
    const configs = {
      apples: {
        prompt: 'Kéo thả đủ 5 quả táo chín đỏ vào chiếc giỏ mây nhé!',
        zones: [{ id: 'basket', emoji: '🧺', label: 'Giỏ Đựng Táo', color: '#FEF3C7' }],
        items: [
          { id: 'a1', emoji: '🍎', label: 'Táo đỏ 1', target: 'basket' },
          { id: 'a2', emoji: '🍏', label: 'Táo xanh 2', target: 'basket' },
          { id: 'a3', emoji: '🍎', label: 'Táo đỏ 3', target: 'basket' },
          { id: 'a4', emoji: '🍓', label: 'Dâu tây 4', target: 'basket' },
          { id: 'a5', emoji: '🍎', label: 'Táo đỏ 5', target: 'basket' },
        ],
      },
      cars: {
        prompt: 'Kéo từng chiếc xe đỗ đúng vào Gara cùng màu sắc nhé!',
        zones: [
          { id: 'red', emoji: '🏠', label: 'Gara Đỏ', color: '#FEE2E2' },
          { id: 'blue', emoji: '🏠', label: 'Gara Xanh', color: '#DBEAFE' },
          { id: 'yellow', emoji: '🏠', label: 'Gara Vàng', color: '#FEF9C3' },
        ],
        items: [
          { id: 'c1', emoji: '🚒', label: 'Xe Cứu Hỏa Đỏ', target: 'red' },
          { id: 'c2', emoji: '🚓', label: 'Xe Cảnh Sát Xanh', target: 'blue' },
          { id: 'c3', emoji: '🚕', label: 'Xe Taxi Vàng', target: 'yellow' },
          { id: 'c4', emoji: '🚗', label: 'Xe Đua Đỏ', target: 'red' },
          { id: 'c5', emoji: '🚌', label: 'Xe Buýt Vàng', target: 'yellow' },
        ],
      },
      rocket: {
        prompt: 'Kéo lắp 5 linh kiện tên lửa vào đúng vị trí để phóng lên Mặt Trăng!',
        zones: [
          { id: 'nose', emoji: '🔺', label: '1. Đầu Tên Lửa', color: '#FCE7F3' },
          { id: 'window', emoji: '🪟', label: '2. Khoang Lái', color: '#E0F2FE' },
          { id: 'engine', emoji: '🔥', label: '3. Động Cơ Đẩy', color: '#FEF3C7' },
        ],
        items: [
          { id: 'r1', emoji: '🔺', label: 'Mũi Tên Lửa', target: 'nose' },
          { id: 'r2', emoji: '👨‍🚀', label: 'Phi Hành Gia', target: 'window' },
          { id: 'r3', emoji: '🛰️', label: 'Ra-đa Vũ Trụ', target: 'window' },
          { id: 'r4', emoji: '🔋', label: 'Pin Năng Lượng', target: 'engine' },
          { id: 'r5', emoji: '🔥', label: 'Lửa Phản Lực', target: 'engine' },
        ],
      },
    };
    const cfg = own(configs, theme, configs.apples);
    const total = cfg.items.length;
    let placed = 0;
    let mistakes = 0;
    let selectedId = null;

    this._renderShell(
      `
      <div class="pro-drag-layout">
        <div class="pro-drag-items" id="drag-items">
          ${cfg.items
            .map(
              (it) => `
            <button type="button" class="pro-drag-token" data-id="${escapeHtml(it.id)}" data-target="${escapeHtml(it.target)}">
              <span style="font-size:2.4rem;">${escapeHtml(it.emoji)}</span>
              <small>${escapeHtml(it.label)}</small>
            </button>
          `
            )
            .join('')}
        </div>

        <div class="pro-drag-zones" id="drag-zones">
          ${cfg.zones
            .map(
              (z) => `
            <button type="button" class="pro-drag-zone" data-zone="${escapeHtml(z.id)}" style="background:${escapeHtml(z.color)};">
              <div style="font-size:2.6rem;">${escapeHtml(z.emoji)}</div>
              <strong>${escapeHtml(z.label)}</strong>
              <div class="pro-zone-items" data-zone-list="${escapeHtml(z.id)}"></div>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
      `,
      '🖱️ Kéo thả bằng chuột hoặc ngón tay (hoặc chạm đồ vật rồi chạm đích)!'
    );

    this._setScore(0, total);
    this._setPrompt(cfg.prompt, `${formatChildLabel(this.child.name)} ơi, ${cfg.prompt}`);

    const itemsEl = this.container.querySelector('#drag-items');
    const zonesEl = this.container.querySelector('#drag-zones');

    const tryDrop = (tokenEl, zoneId) => {
      if (!tokenEl || tokenEl.dataset.done === '1') return;
      if (tokenEl.dataset.target === zoneId) {
        tokenEl.dataset.done = '1';
        placed += 1;
        sound.playCorrect();
        confetti.burst(30);
        const emoji = tokenEl.querySelector('span')?.textContent || '⭐';
        const zList = zonesEl.querySelector(`[data-zone-list="${zoneId}"]`);
        if (zList) zList.insertAdjacentHTML('beforeend', `<span class="anim-pop" style="font-size:1.8rem;">${escapeHtml(emoji)}</span>`);
        this._anim(zonesEl.querySelector(`[data-zone="${zoneId}"]`), [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
        tokenEl.remove();
        selectedId = null;
        this._setScore(placed, total);
        this._setFeedback(`🌟 Quá chuẩn! Bé đã kéo thả đúng ${placed}/${total}!`, 'ok');
        if (placed >= total) {
          this._finishGame(total, total, Math.max(1, total - mistakes));
        }
      } else {
        mistakes += 1;
        sound.playRetry();
        this._setFeedback('💡 Chưa đúng ô này rồi bé ơi! Mình kéo sang ô phù hợp hơn nhé!', 'retry');
      }
    };

    zonesEl.querySelectorAll('[data-zone]').forEach((zEl) => {
      this._on(zEl, 'click', () => {
        if (!selectedId) return;
        const tok = itemsEl.querySelector(`[data-id="${selectedId}"]`);
        tryDrop(tok, zEl.dataset.zone);
      });
    });

    itemsEl.querySelectorAll('[data-id]').forEach((tok) => {
      const zoneEls = Array.from(zonesEl.querySelectorAll('[data-zone]'));
      const clearHover = () => zoneEls.forEach((z) => z.classList.remove('drop-hover'));
      this._bindDrag(tok, {
        canStart: () => tok.dataset.done !== '1',
        onMove: (e) => {
          const hit = hitTest(zoneEls, e.clientX, e.clientY);
          zoneEls.forEach((z) => z.classList.toggle('drop-hover', z === hit));
        },
        onEnd: clearHover,
        onDrop: (e) => {
          const hit = hitTest(zoneEls, e.clientX, e.clientY);
          if (hit) tryDrop(tok, hit.dataset.zone);
        },
        onTap: () => {
          sound.playTap();
          itemsEl.querySelectorAll('[data-id]').forEach((t) => t.classList.remove('selected'));
          selectedId = tok.dataset.id;
          tok.classList.add('selected');
          this._setFeedback('✨ Giờ bé chạm vào ô đích bên dưới để thả vào nhé!', 'hint');
        },
      });
    });
  }

  _mountMouseFollowPath() {
    this._renderShell(
      `
      <div class="pro-path-wrap" id="path-wrap">
        <canvas id="path-canvas" class="touch-canvas"></canvas>
      </div>
      `,
      '🐝 Basic Mouse Skills: Kéo bạn Ong Vàng bay dọc theo đường cầu vồng tới hũ mật!'
    );

    const childLabel = formatChildLabel(this.child.name);
    const wrap = this.container.querySelector('#path-wrap');
    const cv = this.container.querySelector('#path-canvas');
    const W = Math.min(680, Math.max(300, (wrap.clientWidth || 560) - 4));
    const H = 300;
    const { ctx } = setupHiDpiCanvas(cv, W, H);

    const pts = [];
    const totalPts = 10;
    for (let i = 0; i < totalPts; i++) {
      const t = i / (totalPts - 1);
      const x = 48 + t * (W - 96);
      const y = H * 0.55 - Math.sin(t * Math.PI) * (H * 0.34);
      pts.push({ x, y, hit: i === 0 });
    }
    let nextIdx = 1;
    let bee = { x: pts[0].x, y: pts[0].y }; // raw pointer-driven target
    const beeVis = { x: pts[0].x, y: pts[0].y }; // eased on-screen position
    let snapUntil = 0;
    let snapPt = null;
    const rings = [];
    let dragging = false;
    cv.style.touchAction = 'none';

    this._setScore(0, totalPts - 1);
    this._setPrompt(
      `${childLabel} kéo bạn Ong Vàng 🐝 bay qua các ngôi sao cầu vồng đến hũ mật 🍯 nhé!`,
      `${childLabel} ơi, giữ chuột hoặc ngón tay đưa bạn ong vàng bay theo đường cầu vồng đến hũ mật nhé!`
    );

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#E0F2FE');
      g.addColorStop(1, '#FEF9C3');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // Rainbow curve
      const colors = ['#FF4D6D', '#FF9F1C', '#FFD43B', '#25C27A', '#3B82F6'];
      colors.forEach((col, ci) => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 38 - ci * 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.restore();
      });

      // Checkpoints
      pts.forEach((p, idx) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, idx === nextIdx ? 18 : 12, 0, Math.PI * 2);
        ctx.fillStyle = p.hit ? '#22C55E' : idx === nextIdx ? '#FFFFFF' : 'rgba(255,255,255,0.65)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = idx === nextIdx ? '#F59E0B' : '#FFFFFF';
        ctx.stroke();
        ctx.restore();
      });

      const now = performance.now();

      // Pulsing guidance ring + bobbing arrow pointing along the path toward the next checkpoint
      const nxt = pts[nextIdx];
      if (nxt) {
        const from = pts[nextIdx - 1];
        const pulse = (Math.sin(now / 240) + 1) / 2;
        ctx.save();
        ctx.strokeStyle = `rgba(245,158,11,${0.35 + pulse * 0.45})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(nxt.x, nxt.y, 22 + pulse * 8, 0, Math.PI * 2);
        ctx.stroke();
        const ang = Math.atan2(nxt.y - from.y, nxt.x - from.x);
        const back = 40 + pulse * 8;
        ctx.translate(nxt.x - Math.cos(ang) * back, nxt.y - Math.sin(ang) * back);
        ctx.rotate(ang);
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-4, -12);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-14, -5);
        ctx.lineTo(-14, 5);
        ctx.lineTo(-4, 5);
        ctx.lineTo(-4, 12);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }

      // Expanding sparkle rings where checkpoints just lit up
      for (let i = rings.length - 1; i >= 0; i--) {
        const age = (now - rings[i].t0) / 520;
        if (age >= 1) {
          rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = `rgba(34,197,94,${1 - age})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(rings[i].x, rings[i].y, 14 + age * 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Bee glides toward the pointer, and gently snaps onto a checkpoint as it lights up
      const goal = snapPt && now < snapUntil ? snapPt : bee;
      beeVis.x += (goal.x - beeVis.x) * 0.35;
      beeVis.y += (goal.y - beeVis.y) * 0.35;

      // Goal honey pot
      ctx.font = '36px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🍯', pts[totalPts - 1].x, pts[totalPts - 1].y - 34);
      ctx.fillText('🐝', beeVis.x, beeVis.y + Math.sin(now / 160) * 2);
    };

    const loop = () => {
      if (this.destroyed) return;
      draw();
      this._rafId = requestAnimationFrame(loop);
    };
    loop();

    const handleMove = (clientX, clientY, fresh = false) => {
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = ((clientX - r.left) / r.width) * W;
      const y = ((clientY - r.top) / r.height) * H;
      const nextPos = { x: Math.max(20, Math.min(W - 20, x)), y: Math.max(20, Math.min(H - 20, y)) };
      const prevPos = fresh ? nextPos : bee; // a fresh touch never "sweeps" from the old spot
      bee = nextPos;

      // Test the whole swept segment so fast swipes never skip a checkpoint (in order)
      while (nextIdx < totalPts) {
        const target = pts[nextIdx];
        if (segDist(target.x, target.y, prevPos.x, prevPos.y, bee.x, bee.y) > 36) break;
        target.hit = true;
        sound.playTap();
        rings.push({ x: target.x, y: target.y, t0: performance.now() });
        snapPt = { x: target.x, y: target.y };
        snapUntil = performance.now() + 170;
        nextIdx += 1;
        this._setScore(nextIdx - 1, totalPts - 1);
        if (nextIdx >= totalPts) {
          dragging = false;
          this._setFeedback('🍯 Hoan hô! Bạn Ong Vàng đã bay qua cầu vồng lấy được mật ngọt!', 'ok');
          this._finishGame(totalPts - 1, totalPts - 1, totalPts - 1);
        }
      }
    };

    let activePid = null;
    const endDrag = (e) => {
      if (activePid === null || e.pointerId !== activePid) return;
      try {
        if (cv.hasPointerCapture && cv.hasPointerCapture(activePid)) cv.releasePointerCapture(activePid);
      } catch {}
      activePid = null;
      dragging = false;
    };
    this._on(cv, 'pointerdown', (e) => {
      if (activePid !== null || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      sound.unlockFromGesture();
      activePid = e.pointerId;
      dragging = true;
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {}
      handleMove(e.clientX, e.clientY, true);
    });
    this._on(cv, 'pointermove', (e) => {
      if (!dragging || e.pointerId !== activePid) return;
      e.preventDefault();
      handleMove(e.clientX, e.clientY);
    });
    this._on(cv, 'pointerup', endDrag);
    this._on(cv, 'pointercancel', endDrag);
    this._on(cv, 'lostpointercapture', endDrag);
    this._on(cv, 'touchmove', (e) => e.preventDefault(), { passive: false });
  }

  _mountMouseDoubleClick() {
    const goal = 5;
    const treasures = ['💎', '👑', '🦄', '🚀', '🏆'];
    let opened = 0;

    this._renderShell(
      `
      <div class="pro-chest-grid" id="chest-grid">
        ${treasures
          .map(
            (tr, i) => `
          <button type="button" class="pro-chest-card" data-chest="${i}">
            <span class="pro-chest-icon">🧰</span>
            <strong class="pro-chest-lbl">Rương ${i + 1}</strong>
            <small class="pro-chest-hint">Nhấn đúp 2 lần!</small>
          </button>
        `
          )
          .join('')}
      </div>
      `,
      '🖱️ Basic Mouse Skills: Nhấn đúp 2 lần liên tiếp (Double-Click / Chạm đúp) để mở kho báu!'
    );

    const childLabel = formatChildLabel(this.child.name);
    this._setScore(0, goal);
    this._setPrompt(
      `${childLabel} nhấn đúp 2 lần nhanh (Click-Click!) vào từng rương kho báu để mở nhé!`,
      `${childLabel} ơi, hãy bấm hai lần liên tiếp thật nhanh vào mỗi rương kho báu để mở ra viên kim cương lấp lánh nhé!`
    );

    const lastTap = new Map();
    this.container.querySelectorAll('[data-chest]').forEach((btn) => {
      // Prevent iPad double-tap zoom & PC text selection from hijacking the double-click
      btn.style.touchAction = 'manipulation';
      btn.style.userSelect = 'none';
      btn.style.webkitUserSelect = 'none';
      this._on(btn, 'dblclick', (e) => e.preventDefault());
      this._on(btn, 'click', () => {
        if (btn.classList.contains('is-opened')) return;
        sound.unlockFromGesture();
        const idx = Number(btn.dataset.chest);
        const now = performance.now();
        const prev = lastTap.get(idx) || -Infinity;
        if (now - prev < 60) return; // ignore contact bounce / duplicate synthetic click
        if (now - prev <= 500) {
          lastTap.delete(idx);
          btn.classList.add('is-opened');
          btn.querySelector('.pro-chest-icon').textContent = treasures[idx];
          btn.querySelector('.pro-chest-hint').textContent = '✨ Đã mở khóa!';
          opened += 1;
          sound.playCorrect();
          confetti.burst(34);
          this._setScore(opened, goal);
          this._setFeedback(`🎉 Tuyệt vời! Bé mở được kho báu ${treasures[idx]} (${opened}/${goal})!`, 'ok');
          if (opened >= goal) this._finishGame(goal, goal, goal);
        } else {
          lastTap.set(idx, now);
          sound.playTap();
          btn.classList.add('is-nudged');
          this._setFeedback('👆 Nhấn thêm 1 cái nhanh nữa để mở rương nhé!', 'hint');
          this._later(() => btn.classList.remove('is-nudged'), 360);
        }
      });
    });
  }

  /* =====================================================================
     5. TYPING FINGERS (PC/Mac Physical Keyboard + Glowing iPad Touch Keyboard)
     ===================================================================== */
  _mountTyping() {
    const params = this.game.params || {};
    const isWords = params.mode === 'words';
    // Sanitize configured words / keys: only A–Z / 0–9 can ever be typed on the on-screen keyboard
    const cleanWords = (Array.isArray(params.words) ? params.words : [])
      .map((w) => String(w).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
      .filter(Boolean);
    const cleanKeys = (Array.isArray(params.keys) ? params.keys : []).map((k) => String(k).toUpperCase()).filter((k) => /^[A-Z0-9]$/.test(k));
    const queue = isWords
      ? shuffle(cleanWords.length ? cleanWords : ['CAT', 'DOG', 'SUN', 'BEE', 'CAR']).slice(0, 5)
      : Array.from({ length: 8 }, () => {
          const pool = cleanKeys.length ? cleanKeys : ['A', 'S', 'D', 'F', 'J', 'K', 'L'];
          return pool[Math.floor(Math.random() * pool.length)];
        });
    const totalChars = queue.reduce((sum, w) => sum + String(w).length, 0);

    let roundIdx = 0;
    let charIdx = 0;
    let typedChars = 0;
    let mistakes = 0;
    let locked = false;

    this._renderShell(
      `
      <div class="pro-typing-wrap">
        <div class="pro-typing-progress" id="typing-progress" aria-hidden="true" style="position:relative;height:26px;max-width:440px;margin:4px auto 14px;border-radius:999px;background:rgba(255,255,255,0.75);box-shadow:inset 0 0 0 2px rgba(124,58,237,0.18);">
          <div id="typing-progress-fill" style="height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#FDE68A,#FB923C);transition:width 0.3s ease;"></div>
          <span id="typing-rocket" style="position:absolute;top:50%;left:0%;font-size:1.5rem;line-height:1;transform:translate(-20%,-52%);transition:left 0.3s ease;">🚀</span>
          <span style="position:absolute;right:6px;top:50%;font-size:1.2rem;line-height:1;transform:translateY(-50%);">⭐</span>
        </div>
        <div class="pro-typing-display anim-pop" id="typing-display"></div>
        <div class="pro-keyboard" id="pro-keyboard">
          ${QWERTY_ROWS.map(
            (row) => `
            <div class="pro-kb-row">
              ${row.map((k) => `<button type="button" class="pro-kb-key" data-key="${k}">${k}</button>`).join('')}
            </div>
          `
          ).join('')}
        </div>
      </div>
      `,
      '⌨️ Typing Fingers: Gõ phím thật trên máy tính Windows/MacBook HOẶC chạm phím phát sáng trên iPad!'
    );

    const displayEl = this.container.querySelector('#typing-display');
    const kbEl = this.container.querySelector('#pro-keyboard');
    const fillEl = this.container.querySelector('#typing-progress-fill');
    const rocketEl = this.container.querySelector('#typing-rocket');

    const updateProgress = () => {
      const pct = totalChars ? Math.min(100, Math.round((typedChars / totalChars) * 100)) : 0;
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (rocketEl) rocketEl.style.left = `calc(${pct}% - ${Math.round((pct / 100) * 22)}px)`;
    };

    const updateView = (announce = true) => {
      const targetStr = String(queue[roundIdx] || 'A');
      const expected = targetStr[charIdx];
      this._setScore(roundIdx, queue.length);

      displayEl.innerHTML = `
        <div style="font-size:0.86rem;font-weight:800;color:var(--ink-500);margin-bottom:6px;">
          ${isWords ? `Gõ từng chữ cái theo đèn vàng (${roundIdx + 1}/${queue.length})` : `Gõ phím đang phát sáng (${roundIdx + 1}/${queue.length})`}
        </div>
        <div class="pro-typing-chars">
          ${Array.from(targetStr)
            .map(
              (ch, i) => `
            <span class="pro-typing-ch ${i < charIdx ? 'done' : i === charIdx ? 'current' : ''}">${escapeHtml(ch)}</span>
          `
            )
            .join('')}
        </div>
      `;

      kbEl.querySelectorAll('.pro-kb-key').forEach((btn) => {
        btn.classList.toggle('is-target', btn.dataset.key === expected);
      });

      if (announce) {
        const displayMsg = isWords ? `Bé gõ từ ${targetStr}, bắt đầu bằng phím ${expected} nhé!` : `Bé tìm và gõ phím ${expected} đang phát sáng nhé!`;
        const sayExpected = /^[A-Z]$/.test(expected) ? `phím ${enSay(expected)}` : `phím số ${expected}`;
        const speakMsg = isWords
          ? `Bé gõ từ ${enSay(targetStr)}, bắt đầu bằng ${sayExpected} nhé!`
          : `Bé tìm và gõ ${sayExpected} đang phát sáng nhé!`;
        this._setPrompt(displayMsg, speakMsg);
      }
    };

    const handleKeyInput = (rawKey) => {
      if (locked || this._finished) return;
      const key = String(rawKey || '').trim().toUpperCase();
      if (!/^[A-Z0-9]$/.test(key)) return;
      sound.unlockFromGesture();

      const targetStr = String(queue[roundIdx] || '');
      const expected = targetStr[charIdx];
      const keyBtn = kbEl.querySelector(`[data-key="${key}"]`);
      const right = key === expected;
      if (keyBtn) {
        const cls = right ? 'is-pressed' : 'is-wrong';
        keyBtn.classList.add(cls);
        if (!right) keyBtn.style.background = '#FF8A80'; // coral flash even if CSS lacks .is-wrong
        this._later(() => {
          keyBtn.classList.remove(cls);
          if (!right) keyBtn.style.background = '';
        }, right ? 180 : 360);
      }

      if (right) {
        sound.playTap();
        charIdx += 1;
        typedChars += 1;
        updateProgress();
        if (charIdx >= targetStr.length) {
          locked = true;
          sound.playCorrect();
          confetti.burst(34);
          this._setScore(roundIdx + 1, queue.length);
          const cheer = sound.pickReadyPraise();
          this._setFeedback(`🌟 Siêu tốc! Bé gõ chuẩn "${targetStr}" rồi!`, 'ok');
          this._cheerAndNext(cheer, () => {
            roundIdx += 1;
            charIdx = 0;
            locked = false;
            if (roundIdx >= queue.length) {
              this._finishGame(queue.length, queue.length, Math.max(1, queue.length - Math.floor(mistakes / 2)));
            } else {
              updateView(true);
            }
          }, 620);
        } else {
          updateView(false);
        }
      } else {
        mistakes += 1;
        sound.playRetry();
        this._setFeedback(`💡 Bé nhìn phím màu vàng "${expected}" đang nhấp nháy nhé!`, 'retry');
      }
    };

    kbEl.querySelectorAll('[data-key]').forEach((btn) => {
      btn.style.touchAction = 'manipulation';
      this._on(btn, 'pointerdown', (e) => {
        if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault();
        handleKeyInput(btn.dataset.key);
      });
    });

    this._on(window, 'keydown', (e) => {
      if (this.destroyed || e.repeat || e.isComposing || e.keyCode === 229) return; // IME composition / key auto-repeat
      if (e.ctrlKey || e.metaKey || e.altKey) return; // shortcuts & modifier combos
      if (document.getElementById('break-overlay-bg') || document.getElementById('math-gate-bg')) return; // paused during screen-time break
      const t = e.target;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      if (typeof e.key === 'string' && /^[a-zA-Z0-9]$/.test(e.key)) {
        e.preventDefault();
        handleKeyInput(e.key);
      }
    });

    updateProgress();
    updateView(true);
  }

  /* =====================================================================
     6. INTERACTIVE STORIES & GOOD HABITS (10 3-Step MOET Social Stories)
     ===================================================================== */
  _mountStory() {
    const story = own(STORIES, (this.game.params || {}).storyId, STORIES.morning);
    let stepIdx = 0;
    let firstTry = 0;
    let triedWrong = false;
    let locked = false;

    this._renderShell(
      `<div id="story-stage" class="pro-story-stage"></div>`,
      '📖 Kể chuyện tương tác chuẩn Bộ GD&ĐT (Khan Kids / ICANKid): Bé chọn hành động ngoan!'
    );

    const stage = this.container.querySelector('#story-stage');
    const renderStep = () => {
      const st = story.steps[stepIdx];
      triedWrong = false;
      locked = false;
      const choices = shuffle(st.choices);

      this._setScore(stepIdx, story.steps.length);
      this._setFeedback('', 'ok');
      this._setPrompt(st.prompt, st.speak);

      stage.innerHTML = `
        <div class="pro-story-card anim-pop">
          <div class="pro-story-step-badge">📖 Trang ${stepIdx + 1} / ${story.steps.length} • ${escapeHtml(story.title)}</div>
          <div class="pro-story-scene">${escapeHtml(st.scene)}</div>
          <p class="pro-story-text">${escapeHtml(st.prompt)}</p>
        </div>
        <div class="pro-story-choices">
          ${choices
            .map(
              (c, i) => `
            <button type="button" class="pro-story-choice-btn" data-choice="${i}">
              <span class="pro-story-choice-emoji">${escapeHtml(c.emoji)}</span>
              <span class="pro-story-choice-label">${escapeHtml(c.label)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      `;

      stage.querySelectorAll('[data-choice]').forEach((btn) => {
        this._on(btn, 'click', () => {
          if (locked) return;
          sound.unlockFromGesture();
          const chosen = choices[Number(btn.dataset.choice)];
          if (chosen.ok) {
            locked = true;
            if (!triedWrong) firstTry += 1;
            btn.classList.add('is-correct');
            sound.playCorrect();
            confetti.burst(42);
            this._setScore(stepIdx + 1, story.steps.length);
            this._setFeedback(`🌟 ${chosen.reply}`, 'ok');
            this._cheerAndNext(sound.pickReadyPraise(), () => {
              stepIdx += 1;
              if (stepIdx >= story.steps.length) {
                this._finishGame(story.steps.length, story.steps.length, firstTry);
              } else {
                renderStep();
              }
            }, 950);
          } else {
            triedWrong = true;
            btn.classList.add('is-wrong');
            sound.playRetry();
            this._setFeedback(`💡 ${chosen.reply}`, 'retry');
            sound.speakScript(chosen.reply, { gentle: true, interrupt: true });
            this._later(() => btn.classList.remove('is-wrong'), 600);
          }
        });
      });
    };

    renderStep();
  }
}
