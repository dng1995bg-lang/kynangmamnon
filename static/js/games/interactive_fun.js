/**
 * Interactive Fun Engine — 30 High-Interaction Hands-On Games for Ages 2–5:
 *   1. feed_pet     — Cho Thú Cưng Ăn (chạm/thả đồ ăn bay vào miệng thú đang há to + đếm/màu/hình/Anh)
 *   2. catch_basket — Hứng Đồ Rơi Bằng Giỏ (kéo ngón tay / chuột / phím ← → mượt 60fps)
 *   3. dress_build  — Lắp Ghép Sáng Tạo (Robot, Xe Cứu Hỏa, Bánh Kem, Lâu Đài, Tên Lửa, Người Tuyết)
 *   4. garden_grow  — Gieo Hạt, Tưới Nước, Nở Hoa & Biến Hình Bướm (tương tác đa bước nhân-quả)
 *   5. rhythm_drums — Ban Nhạc Thú Cưng & Đánh Trống Bắt Nhịp (Simon-Says mầm non sống động)
 */

import { sound } from '../audio.js';
import { COACH_LINES, enSay, stripLangTags } from '../coach-lines.js';
import { confetti, showAnswerFx } from '../confetti.js';
import { escapeHtml } from '../curriculum.js';
import { renderTeacherSvg } from '../svg-art.js';
import { shuffle } from './engine.js';
import { makePlayId } from './touch_common.js';

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const FEED_PACKS = {
  bunny_count: {
    pet: '🐰', petName: 'Thỏ Trắng', bg: 'linear-gradient(180deg,#FFF1F2,#FFE4E6)',
    mode: 'count', food: { icon: '🥕', name: 'củ cà rốt' }, counts: [2, 3, 4, 5, 3],
  },
  capy_fruit: {
    pet: '🦫', petName: 'Capybara Cam', bg: 'linear-gradient(180deg,#FFF7ED,#FFEDD5)',
    mode: 'count', food: { icon: '🍊', name: 'quả cam' }, counts: [3, 4, 5, 6, 7],
  },
  bear_honey: {
    pet: '🐻', petName: 'Gấu Nâu', bg: 'linear-gradient(180deg,#FEFCE8,#FEF08A)',
    mode: 'count', food: { icon: '🍯', name: 'hũ mật ong' }, counts: [2, 4, 5, 3, 6],
  },
  dino_colors: {
    pet: '🦖', petName: 'Khủng Long Xanh', bg: 'linear-gradient(180deg,#ECFDF5,#D1FAE5)',
    mode: 'pick',
    items: [
      { id: 'red', icon: '🍓', label: 'Dâu Đỏ', speak: 'quả dâu màu đỏ', color: '#EF4444' },
      { id: 'yellow', icon: '🍌', label: 'Chuối Vàng', speak: 'quả chuối màu vàng', color: '#F59E0B' },
      { id: 'green', icon: '🍐', label: 'Lê Xanh', speak: 'quả lê màu xanh lá', color: '#22C55E' },
      { id: 'purple', icon: '🍇', label: 'Nho Tím', speak: 'chùm nho màu tím', color: '#A855F7' },
      { id: 'orange', icon: '🍊', label: 'Cam Tươi', speak: 'quả cam màu cam', color: '#F97316' },
    ],
  },
  cat_en: {
    pet: '🐱', petName: 'Mèo Con', bg: 'linear-gradient(180deg,#EFF6FF,#DBEAFE)',
    mode: 'pick_en',
    items: [
      { id: 'fish', icon: '🐟', label: 'FISH (Cá)', en: 'fish', vi: 'con cá', color: '#0EA5E9' },
      { id: 'milk', icon: '🥛', label: 'MILK (Sữa)', en: 'milk', vi: 'ly sữa', color: '#38BDF8' },
      { id: 'apple', icon: '🍎', label: 'APPLE (Táo)', en: 'apple', vi: 'quả táo', color: '#EF4444' },
      { id: 'cake', icon: '🧁', label: 'CAKE (Bánh)', en: 'cake', vi: 'chiếc bánh', color: '#EC4899' },
      { id: 'banana', icon: '🍌', label: 'BANANA (Chuối)', en: 'banana', vi: 'quả chuối', color: '#EAB308' },
    ],
  },
  whale_shapes: {
    pet: '🐳', petName: 'Cá Voi Xanh', bg: 'linear-gradient(180deg,#E0F2FE,#BAE6FD)',
    mode: 'pick',
    items: [
      { id: 'circle', icon: '🟡', label: 'Hình Tròn', speak: 'bánh hình tròn', color: '#F59E0B' },
      { id: 'square', icon: '🟦', label: 'Hình Vuông', speak: 'bánh hình vuông', color: '#3B82F6' },
      { id: 'triangle', icon: '🔺', label: 'Hình Tam Giác', speak: 'bánh hình tam giác', color: '#EF4444' },
      { id: 'star', icon: '⭐', label: 'Hình Ngôi Sao', speak: 'bánh hình ngôi sao', color: '#EAB308' },
      { id: 'heart', icon: '💖', label: 'Hình Trái Tim', speak: 'bánh hình trái tim', color: '#EC4899' },
    ],
  },
};

const CATCH_PACKS = {
  stars: {
    basket: '🧺', bg: 'linear-gradient(180deg,#1E3A8A,#38BDF8)', dark: true,
    goalCount: 5, hazard: '⛈️',
    targets: [{ icon: '⭐', label: 'Ngôi Sao Vàng', speak: 'ngôi sao vàng' }],
    decoys: [{ icon: '🌧️', label: 'Mây Mưa' }],
  },
  colors: {
    basket: '🚚', bg: 'linear-gradient(180deg,#E0F2FE,#F0FDF4)',
    goalCount: 4, hazard: '⛈️',
    targets: [
      { icon: '🔴', label: 'Bóng Đỏ', speak: 'quả bóng màu đỏ' },
      { icon: '🟡', label: 'Bóng Vàng', speak: 'quả bóng màu vàng' },
      { icon: '🔵', label: 'Bóng Xanh Dương', speak: 'quả bóng màu xanh dương' },
      { icon: '🟢', label: 'Bóng Xanh Lá', speak: 'quả bóng màu xanh lá' },
    ],
  },
  numbers: {
    basket: '🚂', bg: 'linear-gradient(180deg,#FEF3C7,#FDE68A)',
    goalCount: 4, hazard: '⛈️',
    targets: [
      { icon: '1️⃣', label: 'Số 1', speak: 'số một' },
      { icon: '2️⃣', label: 'Số 2', speak: 'số hai' },
      { icon: '3️⃣', label: 'Số 3', speak: 'số ba' },
      { icon: '4️⃣', label: 'Số 4', speak: 'số bốn' },
      { icon: '5️⃣', label: 'Số 5', speak: 'số năm' },
    ],
  },
  vn_letters: {
    basket: '🎒', bg: 'linear-gradient(180deg,#FDF2F8,#FCE7F3)',
    goalCount: 4, hazard: '⛈️',
    targets: [
      { icon: 'A', isText: true, color: '#EF4444', label: 'Chữ A', speak: 'chữ A' },
      { icon: 'B', isText: true, color: '#2563EB', label: 'Chữ B', speak: 'chữ Bờ' },
      { icon: 'C', isText: true, color: '#16A34A', label: 'Chữ C', speak: 'chữ Cờ' },
      { icon: 'O', isText: true, color: '#F59E0B', label: 'Chữ O', speak: 'chữ O' },
      { icon: 'M', isText: true, color: '#9333EA', label: 'Chữ M', speak: 'chữ Mờ' },
    ],
  },
  en_words: {
    basket: '🛸', bg: 'linear-gradient(180deg,#EDE9FE,#DBEAFE)',
    goalCount: 4, hazard: '⛈️',
    targets: [
      { icon: '🍎', label: 'APPLE', speak: `${enSay('apple')}, quả táo` },
      { icon: '⭐', label: 'STAR', speak: `${enSay('star')}, ngôi sao` },
      { icon: '☀️', label: 'SUN', speak: `${enSay('sun')}, ông mặt trời` },
      { icon: '🐟', label: 'FISH', speak: `${enSay('fish')}, con cá` },
      { icon: '❤️', label: 'HEART', speak: `${enSay('heart')}, trái tim` },
    ],
  },
  fruits: {
    basket: '🧺', bg: 'linear-gradient(180deg,#DCFCE7,#FEF9C3)',
    goalCount: 5, hazard: '🐛',
    targets: [
      { icon: '🍓', label: 'Dâu Tây', speak: 'quả dâu tây' },
      { icon: '🍉', label: 'Dưa Hấu', speak: 'miếng dưa hấu' },
      { icon: '🍍', label: 'Quả Dứa', speak: 'quả dứa vàng' },
      { icon: '🍇', label: 'Nho Tím', speak: 'chùm nho tím' },
    ],
  },
};

const BUILD_PACKS = {
  robot: {
    title: 'Robot Siêu Nhân', bg: 'linear-gradient(180deg,#EFF6FF,#E0E7FF)',
    finalIcon: '🤖',
    steps: [
      { id: 'body', icon: '🟦', label: 'Thân Robot', slot: 'Thân', speak: 'lắp thân Robot màu xanh', x: 50, y: 55 },
      { id: 'head', icon: '🤖', label: 'Đầu Robot', slot: 'Đầu', speak: 'lắp đầu Robot thông minh', x: 50, y: 24 },
      { id: 'arms', icon: '🦾', label: 'Cánh Tay Sắt', slot: 'Tay', speak: 'lắp cánh tay sắt siêu khỏe', x: 22, y: 54 },
      { id: 'shield', icon: '🛡️', label: 'Khiên Siêu Nhân', slot: 'Khiên', speak: 'gắn chiếc khiên bảo vệ', x: 78, y: 54 },
      { id: 'antenna', icon: '⚡', label: 'Ăng-ten Sấm Sét', slot: 'Năng lượng', speak: 'gắn tia chớp năng lượng lên đỉnh đầu', x: 50, y: 8 },
    ],
  },
  firetruck: {
    title: 'Xe Cứu Hỏa', bg: 'linear-gradient(180deg,#FEF2F2,#FFEDD5)',
    finalIcon: '🚒',
    steps: [
      { id: 'cabin', icon: '🟥', label: 'Thân Xe Đỏ', slot: 'Thân xe', speak: 'lắp thân xe cứu hỏa màu đỏ', x: 50, y: 54 },
      { id: 'wheels', icon: '🛞', label: 'Bánh Xe Tròn', slot: 'Bánh xe', speak: 'lắp bánh xe tròn chạy thật nhanh', x: 50, y: 80 },
      { id: 'ladder', icon: '🪜', label: 'Thang Cứu Hộ', slot: 'Thang', speak: 'gắn chiếc thang cứu hộ lên nóc', x: 32, y: 30 },
      { id: 'siren', icon: '🚨', label: 'Đèn Còi Hụ', slot: 'Đèn còi', speak: 'gắn đèn còi hụ màu đỏ', x: 70, y: 28 },
      { id: 'water', icon: '💦', label: 'Vòi Phun Nước', slot: 'Vòi nước', speak: 'gắn vòi phun nước chữa cháy', x: 84, y: 52 },
    ],
  },
  cake: {
    title: 'Bánh Sinh Nhật', bg: 'linear-gradient(180deg,#FDF2F8,#FFFBEB)',
    finalIcon: '🎂',
    steps: [
      { id: 'base', icon: '🍰', label: 'Đế Bánh Xốp', slot: 'Tầng 1', speak: 'đặt đế bánh bông lan thơm ngon', x: 50, y: 74 },
      { id: 'cream', icon: '🍦', label: 'Kem Tươi Ngọt', slot: 'Kem', speak: 'phủ lớp kem tươi trắng mịn', x: 50, y: 54 },
      { id: 'straw', icon: '🍓', label: 'Dâu Tây Đỏ', slot: 'Dâu tây', speak: 'trang trí quả dâu tây đỏ mọng', x: 30, y: 42 },
      { id: 'cherry', icon: '🍒', label: 'Quả Anh Đào', slot: 'Cherry', speak: 'thêm quả anh đào xinh xắn', x: 70, y: 42 },
      { id: 'candle', icon: '🕯️', label: 'Nến Lung Linh', slot: 'Nến', speak: 'cắm cây nến sinh nhật lung linh lên đỉnh', x: 50, y: 20 },
    ],
  },
  castle: {
    title: 'Lâu Đài Cổ Tích', bg: 'linear-gradient(180deg,#F5F3FF,#E0F2FE)',
    finalIcon: '🏰',
    steps: [
      { id: 'wall', icon: '🧱', label: 'Tường Vuông', slot: 'Tường', speak: 'xây bức tường hình vuông vững chắc', x: 50, y: 68 },
      { id: 'door', icon: '🚪', label: 'Cánh Cửa Lớn', slot: 'Cửa', speak: 'lắp cánh cửa lớn vào lâu đài', x: 50, y: 78 },
      { id: 'towerL', icon: '🗼', label: 'Tháp Trái', slot: 'Tháp trái', speak: 'dựng ngọn tháp bên trái', x: 24, y: 46 },
      { id: 'roof', icon: '🔺', label: 'Mái Tam Giác', slot: 'Mái nhọn', speak: 'đặt mái nhà hình tam giác lên trên', x: 50, y: 34 },
      { id: 'flag', icon: '🚩', label: 'Cờ Chiến Thắng', slot: 'Lá cờ', speak: 'cắm lá cờ tung bay trên đỉnh lâu đài', x: 50, y: 14 },
    ],
  },
  rocket: {
    title: 'Tên Lửa Vũ Trụ', bg: 'linear-gradient(180deg,#1E1B4B,#312E81)', dark: true,
    finalIcon: '🚀',
    steps: [
      { id: 'hull', icon: '⬜', label: 'Thân Tên Lửa', slot: 'Thân', speak: 'lắp thân tên lửa sáng bóng', x: 50, y: 52 },
      { id: 'window', icon: '🔵', label: 'Cửa Sổ Tròn', slot: 'Cửa sổ', speak: 'lắp cửa sổ hình tròn cho phi hành gia', x: 50, y: 48 },
      { id: 'nose', icon: '🔺', label: 'Mũi Tên Lửa', slot: 'Đầu nhọn', speak: 'gắn mũi nhọn lên đầu tên lửa', x: 50, y: 22 },
      { id: 'wings', icon: '🪽', label: 'Cánh Đuôi', slot: 'Cánh', speak: 'gắn đôi cánh giữ thăng bằng', x: 25, y: 68 },
      { id: 'fire', icon: '🔥', label: 'Động Cơ Lửa', slot: 'Lửa đẩy', speak: 'bật động cơ lửa để phóng lên vũ trụ', x: 50, y: 82 },
    ],
  },
  snowman: {
    title: 'Người Tuyết', bg: 'linear-gradient(180deg,#E0F2FE,#F8FAFC)',
    finalIcon: '⛄',
    steps: [
      { id: 'snow1', icon: '⚪', label: 'Cầu Tuyết To', slot: 'Thân', speak: 'lăn quả cầu tuyết to làm thân', x: 50, y: 70 },
      { id: 'snow2', icon: '⚪', label: 'Cầu Tuyết Nhỏ', slot: 'Đầu', speak: 'đặt quả cầu tuyết nhỏ làm đầu', x: 50, y: 42 },
      { id: 'carrot', icon: '🥕', label: 'Mũi Cà Rốt', slot: 'Mũi', speak: 'gắn củ cà rốt làm chiếc mũi xinh', x: 50, y: 44 },
      { id: 'scarf', icon: '🧣', label: 'Khăn Quàng Ấm', slot: 'Khăn', speak: 'quàng chiếc khăn ấm áp cho bạn tuyết', x: 50, y: 56 },
      { id: 'hat', icon: '🎩', label: 'Mũ Chóp Đẹp', slot: 'Mũ', speak: 'đội chiếc mũ thật bảnh lên đầu', x: 50, y: 18 },
    ],
  },
};

const GARDEN_PACKS = {
  sunflower: {
    bg: 'linear-gradient(180deg,#DBEAFE 0%,#DCFCE7 68%,#86EFAC 100%)',
    stages: [
      { art: '🕳️', tool: '🌱', toolLabel: 'Gieo Hạt', prompt: 'Chạm vào Hạt Giống để gieo xuống đất nhé!' },
      { art: '🌰', tool: '🚿', toolLabel: 'Tưới Nước', prompt: 'Chạm Bình Tưới Nước cho hạt nảy mầm nào!' },
      { art: '🌱', tool: '☀️', toolLabel: 'Gọi Mặt Trời', prompt: 'Chạm Ông Mặt Trời sưởi ấm cho mầm xanh lớn lên nhé!' },
      { art: '🌿', tool: '🚿', toolLabel: 'Tưới Thêm', prompt: 'Tưới thêm một chút nước mát để nụ hoa hé nở nào!' },
      { art: '🌻', tool: '🧺', toolLabel: 'Thu Hoạch', prompt: 'Oa! Hoa Hướng Dương nở rực rỡ rồi! Chạm Giỏ để tặng Cô Trang nhé!' },
    ],
  },
  appletree: {
    bg: 'linear-gradient(180deg,#E0F2FE 0%,#D1FAE5 68%,#A7F3D0 100%)',
    stages: [
      { art: '🕳️', tool: '🌰', toolLabel: 'Trồng Hạt Táo', prompt: 'Bé chạm Hạt Táo để gieo xuống khu vườn nhé!' },
      { art: '🌱', tool: '🚿', toolLabel: 'Tưới Nước', prompt: 'Tưới nước mát cho cây táo con mau lớn nào!' },
      { art: '🌳', tool: '☀️', toolLabel: 'Ánh Nắng', prompt: 'Gọi Ông Mặt Trời chiếu nắng để cây táo ra hoa kết trái nhé!' },
      { art: '🌳🍎', tool: '🍎', toolLabel: 'Hái Táo 1', prompt: 'Cây ra táo đỏ rồi! Bé chạm hái những quả táo chín nào!' },
      { art: '🧺🍎', tool: '⭐', toolLabel: 'Xếp Vào Giỏ', prompt: 'Giỏ táo đầy ắp thơm ngon quá! Chạm Ngôi Sao hoàn thành nhé!' },
    ],
  },
  rainbow_flowers: {
    bg: 'linear-gradient(180deg,#FEF3C7 0%,#ECFDF5 65%,#BBF7D0 100%)',
    stages: [
      { art: '🌱', tool: '🌹', toolLabel: 'Hoa Đỏ', prompt: 'Bé trồng bông Hoa Hồng Màu Đỏ cho khu vườn nhé!' },
      { art: '🌹', tool: '🌻', toolLabel: 'Hoa Vàng', prompt: 'Tiếp theo trồng bông Hoa Hướng Dương Màu Vàng nào!' },
      { art: '🌹🌻', tool: '🪻', toolLabel: 'Hoa Tím', prompt: 'Thêm bông Hoa Oải Hương Màu Tím thật thơm nhé!' },
      { art: '🌹🌻🪻', tool: '🚿', toolLabel: 'Tưới Mát', prompt: 'Chạm Bình Tưới phun nước lấp lánh cho cả vườn hoa nào!' },
      { art: '🌈💐', tool: '🦋', toolLabel: 'Gọi Bướm Xinh', prompt: 'Vườn hoa cầu vồng đẹp quá! Gọi bạn Bướm Xinh bay tới nhé!' },
    ],
  },
  carrot_farm: {
    bg: 'linear-gradient(180deg,#FEF9C3 0%,#FEF3C7 62%,#FDE68A 100%)',
    stages: [
      { art: '🟫', tool: '⛏️', toolLabel: 'Xới Đất', prompt: 'Chạm Xẻng nhỏ xới đất tơi xốp để trồng cà rốt nhé!' },
      { art: '🌱', tool: '🚿', toolLabel: 'Tưới Nước', prompt: 'Tưới nước đều cho luống cà rốt mau lớn nào!' },
      { art: '🌿🌿', tool: '☀️', toolLabel: 'Nắng Ấm', prompt: 'Ánh nắng ấm áp giúp củ cà rốt to tròn dưới đất đấy!' },
      { art: '🌿🥕', tool: '💪', toolLabel: 'Nhổ Cà Rốt', prompt: 'Cà rốt chín rồi! Bé chạm kéo củ cà rốt khổng lồ lên nào!' },
      { art: '🥕🥕🥕', tool: '🐰', toolLabel: 'Tặng Bạn Thỏ', prompt: 'Thu hoạch được 3 củ cà rốt siêu to! Tặng bạn Thỏ Trắng nhé!' },
    ],
  },
  en_garden: {
    bg: 'linear-gradient(180deg,#E0F2FE 0%,#DCFCE7 68%,#86EFAC 100%)',
    stages: [
      { art: '🕳️', tool: '🌱', toolLabel: 'SEED', prompt: `Hạt giống tiếng Anh là ${enSay('seed')}. Bé chạm ${enSay('seed')} nhé!` },
      { art: '🌰', tool: '💧', toolLabel: 'WATER', prompt: `Nước tiếng Anh là ${enSay('water')}. Bé chạm ${enSay('water')} tưới cây nhé!` },
      { art: '🌱', tool: '☀️', toolLabel: 'SUN', prompt: `Mặt trời tiếng Anh là ${enSay('sun')}. Bé chạm ${enSay('sun')} nhé!` },
      { art: '🌷', tool: '🌸', toolLabel: 'FLOWER', prompt: `Bông hoa tiếng Anh là ${enSay('flower')}. Bé chạm ${enSay('flower')} nhé!` },
      { art: '🌳', tool: '🌳', toolLabel: 'TREE', prompt: `Cái cây tiếng Anh là ${enSay('tree')}. Bé chạm ${enSay('tree')} hoàn thành khu vườn nhé!` },
    ],
  },
  butterfly: {
    bg: 'linear-gradient(180deg,#FDF4FF 0%,#DCFCE7 68%,#BBF7D0 100%)',
    stages: [
      { art: '🍃', tool: '🥚', toolLabel: 'Trứng Xinh', prompt: 'Trên chiếc lá xanh có quả trứng nhỏ! Bé chạm Quả Trứng xem ai chui ra nhé!' },
      { art: '🐛', tool: '🍃', toolLabel: 'Ăn Lá Xanh', prompt: 'Chú Sâu Xanh đói bụng rồi! Cho sâu ăn chiếc lá xanh ngon lành nào!' },
      { art: '🐛✨', tool: '🧶', toolLabel: 'Kéo Kén', prompt: 'Sâu ăn no rồi và bắt đầu cuộn mình ngủ trong chiếc Kén ấm áp!' },
      { art: '🫛', tool: '☀️', toolLabel: 'Nắng Sáng', prompt: 'Ánh nắng ban mai chiếu vào chiếc kén kỳ diệu, sắp có bất ngờ rồi!' },
      { art: '🦋', tool: '🌸', toolLabel: 'Bay Lượn', prompt: 'Woa! Sâu đã hóa thành bạn Bướm Xinh rực rỡ! Chạm Bông Hoa cho bướm bay nhé!' },
    ],
  },
};

const DRUM_PACKS = {
  animals: {
    bg: 'linear-gradient(180deg,#FFFBEB,#FEF3C7)',
    pads: [
      { icon: '🐻', sub: 'Trống', color: '#EF4444', freq: 261.63, speak: 'Gấu đánh trống' },
      { icon: '🐱', sub: 'Đàn', color: '#F59E0B', freq: 329.63, speak: 'Mèo gảy đàn' },
      { icon: '🦆', sub: 'Kèn', color: '#22C55E', freq: 392.0, speak: 'Vịt thổi kèn' },
      { icon: '🐰', sub: 'Chuông', color: '#3B82F6', freq: 523.25, speak: 'Thỏ lắc chuông' },
    ],
  },
  colors: {
    bg: 'linear-gradient(180deg,#1E293B,#334155)', dark: true,
    pads: [
      { icon: '🔴', sub: 'Đỏ', color: '#EF4444', freq: 293.66, speak: 'Đèn đỏ' },
      { icon: '🟡', sub: 'Vàng', color: '#EAB308', freq: 349.23, speak: 'Đèn vàng' },
      { icon: '🟢', sub: 'Xanh Lá', color: '#22C55E', freq: 440.0, speak: 'Đèn xanh lá' },
      { icon: '🔵', sub: 'Xanh Dương', color: '#3B82F6', freq: 523.25, speak: 'Đèn xanh dương' },
    ],
  },
  numbers: {
    bg: 'linear-gradient(180deg,#EFF6FF,#DBEAFE)',
    pads: [
      { icon: '1️⃣', sub: 'Một', color: '#EC4899', freq: 261.63, speak: 'Một' },
      { icon: '2️⃣', sub: 'Hai', color: '#F97316', freq: 329.63, speak: 'Hai' },
      { icon: '3️⃣', sub: 'Ba', color: '#10B981', freq: 392.0, speak: 'Ba' },
      { icon: '4️⃣', sub: 'Bốn', color: '#6366F1', freq: 523.25, speak: 'Bốn' },
    ],
  },
  superhero: {
    bg: 'linear-gradient(180deg,#FFF1F2,#E0F2FE)',
    pads: [
      { icon: '⚡', sub: 'Tia Chớp', color: '#F59E0B', freq: 329.63, speak: 'Tia Chớp' },
      { icon: '❄️', sub: 'Băng Giá', color: '#0EA5E9', freq: 392.0, speak: 'Băng Giá' },
      { icon: '🌿', sub: 'Rừng Xanh', color: '#22C55E', freq: 440.0, speak: 'Rừng Xanh' },
      { icon: '🔥', sub: 'Lửa Hồng', color: '#EF4444', freq: 587.33, speak: 'Lửa Hồng' },
    ],
  },
  en_beats: {
    bg: 'linear-gradient(180deg,#F5F3FF,#FCE7F3)',
    pads: [
      { icon: '🔴', sub: 'RED', color: '#EF4444', freq: 261.63, speak: enSay('red') },
      { icon: '🔵', sub: 'BLUE', color: '#3B82F6', freq: 329.63, speak: enSay('blue') },
      { icon: '🟡', sub: 'YELLOW', color: '#EAB308', freq: 392.0, speak: enSay('yellow') },
      { icon: '🟢', sub: 'GREEN', color: '#22C55E', freq: 523.25, speak: enSay('green') },
    ],
  },
  farm: {
    bg: 'linear-gradient(180deg,#ECFDF5,#FEF9C3)',
    pads: [
      { icon: '🐥', sub: 'Gà Con', color: '#F59E0B', freq: 349.23, speak: 'Gà con chiếp chiếp' },
      { icon: '🦆', sub: 'Vịt Vàng', color: '#0EA5E9', freq: 392.0, speak: 'Vịt cạp cạp' },
      { icon: '🐶', sub: 'Cún Con', color: '#F97316', freq: 293.66, speak: 'Cún gâu gâu' },
      { icon: '🐸', sub: 'Ếch Xanh', color: '#22C55E', freq: 493.88, speak: 'Ếch ộp ộp' },
    ],
  },
};

export class InteractiveFunRunner {
  constructor(container, { game, child, onComplete, onExit }) {
    this.container = container;
    this.game = game;
    this.child = child;
    this.onComplete = onComplete;
    this.onExit = onExit;
    this.playId = makePlayId();
    this.startedAt = Date.now();
    this.destroyed = false;
    this._finished = false;
    this._timers = [];
    this._cleanups = [];
    this._rafId = null;
    this._currentSpeak = '';
    this._promptSyncSeq = 0;
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter((t) => t !== id);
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

  destroy() {
    this.destroyed = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._timers.forEach((id) => clearTimeout(id));
    this._timers = [];
    this._cleanups.forEach((fn) => {
      try { fn(); } catch {}
    });
    this._cleanups = [];
    sound.setSpeechStateListener(null);
    sound.stopSpeech();
  }

  _finishGame(score = 5, total = 5, firstTryCorrect = 5) {
    if (this.destroyed || this._finished) return;
    this._finished = true;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    sound.playVictory();
    confetti.burst(115);
    const flowersEst = firstTryCorrect / Math.max(1, total) >= 0.8 ? 3 : 2;
    sound.speakPraise(COACH_LINES.victory(this.child.name, flowersEst));
    this._later(() => {
      this.onComplete({ playId: this.playId, score, total, firstTryCorrect, durationSec });
    }, 950);
  }

  _renderShell(innerHtml) {
    this.container.innerHTML = `
      <div class="game-stage touch-arcade-stage anim-pop">
        <div class="game-top-bar game-top-mini">
          <button type="button" class="icon-btn-big" id="fun-exit-btn" title="Thoát" aria-label="Thoát">🏠</button>
          <span class="score-pill-big" id="fun-score-pill">⭐ 0/5</span>
        </div>
        <div class="game-board touch-board">
          <div class="audio-sync-veil" aria-live="polite"><span class="audio-sync-pill">🎙️ Cô Trang đang mở câu hỏi...</span></div>
          <div class="prompt-bar touch-prompt-bar">
            <div class="prompt-mascot">${renderTeacherSvg(54)}</div>
            <div class="prompt-text" id="fun-prompt-text">Chào ${escapeHtml(this.child.name)}! Mình cùng chơi nhé!</div>
            <div class="prompt-actions">
              <button type="button" class="icon-btn-big" id="fun-replay-voice" title="Nghe lại" aria-label="Nghe lại">🔊</button>
            </div>
          </div>
          <div id="fun-arena" class="touch-arena">${innerHtml}</div>
          <div id="fun-feedback" class="feedback-banner"></div>
        </div>
      </div>
    `;
    this._on(this.container.querySelector('#fun-exit-btn'), 'click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });
    const replayBtn = this.container.querySelector('#fun-replay-voice');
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
    const el = this.container.querySelector('#fun-prompt-text');
    const board = this.container.querySelector('.touch-board');
    if (el) el.textContent = stripLangTags(text);
    if (!speak) {
      board?.classList.remove('is-audio-syncing');
      return Promise.resolve();
    }
    if (sound.hasReadySpeech(speak)) {
      board?.classList.remove('is-audio-syncing');
      sound.speakScript(speak, { gentle: false, interrupt: true });
      return Promise.resolve();
    }
    board?.classList.add('is-audio-syncing');
    return sound.prepareSpeech(speak, { maxWaitMs: 1800 }).then((prepState) => {
      if (this.destroyed || mySeq !== this._promptSyncSeq) return;
      board?.classList.remove('is-audio-syncing');
      if (prepState === 'cancelled') return;
      sound.speakScript(speak, { gentle: false, interrupt: prepState !== 'timeout' });
    });
  }

  _setScore(sc, total = 5) {
    const el = this.container.querySelector('#fun-score-pill');
    if (el) el.textContent = `⭐ ${sc}/${total}`;
  }

  _setFeedback(msg, kind = 'ok') {
    const el = this.container.querySelector('#fun-feedback');
    if (!el) return;
    if (!msg) {
      el.className = 'feedback-banner';
      el.textContent = '';
      return;
    }
    el.className = `feedback-banner visible ${kind}`;
    el.textContent = stripLangTags(msg);
    if (kind === 'ok' || kind === 'retry') {
      const arena = this.container.querySelector('#fun-arena') || el;
      showAnswerFx(arena, kind === 'ok', kind === 'ok' ? '✅ Đúng rồi! ⭐' : '❌ Thử lại nhé!');
    }
  }

  _cheerAndNext(praiseLine, nextFn, minMs = 650) {
    let advanced = false;
    const go = () => {
      if (advanced || this.destroyed) return;
      advanced = true;
      nextFn();
    };
    const started = Date.now();
    const safety = this._later(go, 4200);
    Promise.resolve(sound.speakPraise(praiseLine || sound.pickReadyPraise()))
      .catch(() => {})
      .finally(() => {
        clearTimeout(safety);
        const rem = Math.max(220, minMs - (Date.now() - started));
        this._later(go, rem);
      });
  }

  start() {
    this.startedAt = Date.now();
    sound.warmCoreClips();
    const kind = this.game.kind || 'feed_pet';
    if (kind === 'feed_pet') return this._mountFeedPet();
    if (kind === 'catch_basket') return this._mountCatchBasket();
    if (kind === 'dress_build') return this._mountDressBuild();
    if (kind === 'garden_grow') return this._mountGardenGrow();
    if (kind === 'rhythm_drums') return this._mountRhythmDrums();
    return this._mountFeedPet();
  }

  /* ==================== 1. FEED PET ==================== */
  _mountFeedPet() {
    const packKey = (this.game.params || {}).pack || 'bunny_count';
    const pack = FEED_PACKS[packKey] || FEED_PACKS.bunny_count;
    const total = 5;
    let roundIdx = 0;
    let firstTry = 0;
    let hadMiss = false;
    let fed = 0;
    let locked = false;

    this._renderShell(`
      <div class="fun-feed-stage" id="feed-stage" style="background:${pack.bg};">
        <div class="fun-pet-zone" id="feed-pet-zone">
          <div class="fun-pet-avatar" id="feed-pet-avatar">${pack.pet}</div>
          <div class="fun-pet-badge" id="feed-pet-badge">0</div>
          <div class="fun-pet-hearts" id="feed-pet-hearts" aria-hidden="true"></div>
        </div>
        <div class="fun-food-tray" id="feed-food-tray"></div>
      </div>
    `);

    const petAv = this.container.querySelector('#feed-pet-avatar');
    const badge = this.container.querySelector('#feed-pet-badge');
    const hearts = this.container.querySelector('#feed-pet-hearts');
    const tray = this.container.querySelector('#feed-food-tray');

    const chomp = (emoji) => {
      petAv.classList.remove('is-chomping');
      void petAv.offsetWidth;
      petAv.classList.add('is-chomping');
      const pop = document.createElement('span');
      pop.className = 'fun-float-pop';
      pop.textContent = `${emoji} 💖`;
      hearts.appendChild(pop);
      this._later(() => pop.remove(), 750);
    };

    const pickOrder = pack.items ? shuffle([...pack.items]).slice(0, total) : [];

    const setupRound = () => {
      if (this.destroyed) return;
      if (roundIdx >= total) return this._finishGame(total, total, firstTry);
      this._setScore(roundIdx, total);
      this._setFeedback('', 'ok');
      hadMiss = false;
      fed = 0;
      locked = false;

      if (pack.mode === 'count') {
        const target = pack.counts[roundIdx % pack.counts.length];
        badge.textContent = `🍽️ 0 / ${target}`;
        this._setPrompt(
          `Cho bạn ${pack.petName} ăn đúng ${target} ${pack.food.name} nhé!`,
          `Bé chạm cho bạn ${pack.petName} ăn đúng ${target} ${pack.food.name} nhé!`
        );
        const offerCount = Math.min(8, target + 2);
        tray.innerHTML = Array.from({ length: offerCount }, (_, i) => `
          <button type="button" class="fun-food-btn" data-food-idx="${i}">
            <span class="fun-food-ico">${pack.food.icon}</span>
          </button>
        `).join('');
        tray.querySelectorAll('.fun-food-btn').forEach((btn) => {
          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (locked || btn.disabled) return;
            sound.unlockFromGesture();
            btn.disabled = true;
            btn.classList.add('is-eaten');
            fed += 1;
            sound.playCount(fed);
            chomp(pack.food.icon);
            badge.textContent = `🍽️ ${fed} / ${target}`;
            if (fed >= target) {
              locked = true;
              if (!hadMiss) firstTry += 1;
              sound.playCorrect();
              confetti.burst(42);
              this._setFeedback(`🎉 Bạn ${pack.petName} đã ăn đủ ${target} ${pack.food.name} rồi!`, 'ok');
              this._cheerAndNext(sound.pickReadyPraise(), () => {
                roundIdx += 1;
                setupRound();
              });
            }
          });
        });
      } else {
        const target = pickOrder[roundIdx];
        const choices = shuffle([target, ...shuffle(pack.items.filter((x) => x.id !== target.id)).slice(0, 3)]);
        badge.textContent = pack.mode === 'pick_en' ? `🇬🇧 ${target.en.toUpperCase()}` : `🍽️ ${target.label}`;
        const speakTxt = pack.mode === 'pick_en'
          ? `Cho bạn ${pack.petName} ăn ${enSay(target.en)}, là ${target.vi} nhé!`
          : `Cho bạn ${pack.petName} ăn ${target.speak} nhé!`;
        const showTxt = pack.mode === 'pick_en'
          ? `🇬🇧 Cho ${pack.petName} ăn "${target.en.toUpperCase()}" (${target.vi}) nhé!`
          : `Cho ${pack.petName} ăn ${target.label} nhé!`;
        this._setPrompt(showTxt, speakTxt);
        tray.innerHTML = choices.map((it) => `
          <button type="button" class="fun-food-btn fun-food-card" data-id="${it.id}" style="border-color:${it.color};">
            <span class="fun-food-ico">${it.icon}</span>
            <span class="fun-food-lbl">${escapeHtml(it.label)}</span>
          </button>
        `).join('');
        tray.querySelectorAll('.fun-food-btn').forEach((btn) => {
          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (locked) return;
            sound.unlockFromGesture();
            if (btn.dataset.id === target.id) {
              locked = true;
              if (!hadMiss) firstTry += 1;
              btn.classList.add('is-eaten');
              sound.playCorrect();
              chomp(target.icon);
              confetti.burst(45);
              this._setFeedback(`😋 Măm măm! Ngon quá đi!`, 'ok');
              this._cheerAndNext(sound.pickReadyPraise(), () => {
                roundIdx += 1;
                setupRound();
              });
            } else {
              hadMiss = true;
              btn.classList.add('is-wrong');
              sound.playRetry();
              this._setFeedback(`Chưa đúng món bạn ${pack.petName} thích rồi, thử lại nhé!`, 'retry');
              sound.speakScript(sound.pickReadyRetry(), { gentle: true });
              this._later(() => btn.classList.remove('is-wrong'), 450);
            }
          });
        });
      }
    };
    setupRound();
  }

  /* ==================== 2. CATCH BASKET ==================== */
  _mountCatchBasket() {
    const packKey = (this.game.params || {}).pack || 'stars';
    const pack = CATCH_PACKS[packKey] || CATCH_PACKS.stars;
    const totalRounds = Math.min(4, Math.max(1, pack.targets.length));
    const roundTargets = shuffle([...pack.targets]).slice(0, totalRounds);
    let roundIdx = 0;
    let firstTry = 0;
    let hadMiss = false;
    let caught = 0;
    let basketX = 50; // percentage 10..90
    let drops = [];
    let spawnTimer = 0;
    let lastTs = 0;
    let running = false;

    this._renderShell(`
      <div class="fun-catch-stage ${pack.dark ? 'is-dark' : ''}" id="catch-stage" style="background:${pack.bg};">
        <div class="fun-catch-hud" id="catch-hud">🧺 0 / ${pack.goalCount}</div>
        <div class="fun-catch-layer" id="catch-layer"></div>
        <div class="fun-basket" id="catch-basket" style="left:50%;">${pack.basket}</div>
        <div class="fun-catch-pad">
          <button type="button" class="btn btn-ghost btn-sm" id="catch-left">⬅️ Sang trái</button>
          <span class="fun-catch-tip">Kéo giỏ hoặc bấm ⬅️ ➡️</span>
          <button type="button" class="btn btn-ghost btn-sm" id="catch-right">Sang phải ➡️</button>
        </div>
      </div>
    `);

    const stage = this.container.querySelector('#catch-stage');
    const layer = this.container.querySelector('#catch-layer');
    const basketEl = this.container.querySelector('#catch-basket');
    const hudEl = this.container.querySelector('#catch-hud');

    const setBasket = (pct) => {
      basketX = Math.max(10, Math.min(90, pct));
      basketEl.style.left = `${basketX}%`;
    };

    let dragging = false;
    const moveFromClientX = (clientX) => {
      const r = stage.getBoundingClientRect();
      if (r.width > 0) setBasket(((clientX - r.left) / r.width) * 100);
    };
    this._on(stage, 'pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      sound.unlockFromGesture();
      moveFromClientX(e.clientX);
    });
    this._on(stage, 'pointermove', (e) => {
      if (dragging || e.pointerType === 'mouse') moveFromClientX(e.clientX);
    });
    this._on(window, 'pointerup', () => { dragging = false; });
    this._on(this.container.querySelector('#catch-left'), 'pointerdown', () => setBasket(basketX - 15));
    this._on(this.container.querySelector('#catch-right'), 'pointerdown', () => setBasket(basketX + 15));
    this._on(window, 'keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); setBasket(basketX - 10); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setBasket(basketX + 10); }
    });

    const startRound = () => {
      if (this.destroyed) return;
      if (roundIdx >= totalRounds) return this._finishGame(totalRounds, totalRounds, firstTry);
      this._setScore(roundIdx, totalRounds);
      this._setFeedback('', 'ok');
      const target = roundTargets[roundIdx];
      caught = 0;
      hadMiss = false;
      drops.forEach((d) => d.el.remove());
      drops = [];
      hudEl.textContent = `${target.icon} 0 / ${pack.goalCount}`;
      this._setPrompt(
        `Di chuyển giỏ hứng ${pack.goalCount} ${target.label} nhé!`,
        `Bé di chuyển giỏ hứng đủ ${pack.goalCount} ${target.speak} nhé!`
      );
      running = true;
      lastTs = performance.now();
      spawnTimer = 250;

      const decoys = pack.targets.length > 1
        ? pack.targets.filter((x) => x.label !== target.label)
        : (pack.decoys || [{ icon: pack.hazard, label: 'Mây' }]);

      const spawnOne = () => {
        const isGood = Math.random() < 0.72;
        const item = isGood ? target : pickRandom(decoys);
        const el = document.createElement('div');
        el.className = `fun-drop-item ${isGood ? 'is-good' : 'is-bad'}`;
        el.textContent = item.icon;
        if (item.isText) {
          el.style.background = item.color || '#3B82F6';
          el.style.color = '#FFF';
          el.classList.add('is-letter-drop');
        }
        const x = 14 + Math.random() * 72;
        el.style.left = `${x}%`;
        el.style.top = '-48px';
        layer.appendChild(el);
        drops.push({ el, x, y: -48, speed: 95 + Math.random() * 45, isGood });
      };

      const tick = (now) => {
        if (this.destroyed || !running) return;
        const dt = Math.min(0.06, Math.max(0.01, (now - lastTs) / 1000));
        lastTs = now;
        spawnTimer -= dt * 1000;
        if (spawnTimer <= 0 && drops.length < 5) {
          spawnOne();
          spawnTimer = 850 + Math.random() * 450;
        }
        const h = stage.clientHeight || 300;
        const catchY = h - 98;
        const nextDrops = [];
        for (const d of drops) {
          d.y += d.speed * dt;
          d.el.style.top = `${d.y}px`;
          const hitBasket = d.y >= catchY - 26 && d.y <= catchY + 28 && Math.abs(d.x - basketX) < 13.5;
          if (hitBasket) {
            d.el.remove();
            if (d.isGood) {
              caught += 1;
              sound.playCorrect();
              hudEl.textContent = `${target.icon} ${caught} / ${pack.goalCount}`;
              basketEl.classList.remove('is-bounce');
              void basketEl.offsetWidth;
              basketEl.classList.add('is-bounce');
              if (caught >= pack.goalCount) {
                running = false;
                if (!hadMiss) firstTry += 1;
                drops.forEach((x) => x.el.remove());
                drops = [];
                confetti.burst(55);
                this._setFeedback(`🌟 Giỏi quá! Bé đã hứng đủ ${pack.goalCount} ${target.label}!`, 'ok');
                this._cheerAndNext(sound.pickReadyPraise(), () => {
                  roundIdx += 1;
                  startRound();
                });
                return;
              }
            } else {
              hadMiss = true;
              sound.playRetry();
              this._setFeedback(`Ối! Tránh đồ rơi nhầm nhé bé yêu!`, 'retry');
            }
          } else if (d.y > h + 20) {
            d.el.remove();
          } else {
            nextDrops.push(d);
          }
        }
        drops = nextDrops;
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
    };
    startRound();
  }

  /* ==================== 3. DRESS & BUILD ==================== */
  _mountDressBuild() {
    const packKey = (this.game.params || {}).pack || 'robot';
    const pack = BUILD_PACKS[packKey] || BUILD_PACKS.robot;
    const total = pack.steps.length;
    let stepIdx = 0;
    let firstTry = 0;
    let hadMiss = false;
    let locked = false;

    this._renderShell(`
      <div class="fun-build-layout">
        <div class="fun-build-canvas ${pack.dark ? 'is-dark' : ''}" id="build-canvas" style="background:${pack.bg};">
          ${pack.steps.map((s, i) => `
            <div class="fun-build-slot" data-slot-idx="${i}" style="left:${s.x}%;top:${s.y}%;">
              <span class="fun-slot-hint">${escapeHtml(s.slot)}</span>
            </div>
          `).join('')}
        </div>
        <div class="fun-build-parts" id="build-parts"></div>
      </div>
    `);

    const canvas = this.container.querySelector('#build-canvas');
    const partsBox = this.container.querySelector('#build-parts');

    const setupStep = () => {
      if (this.destroyed) return;
      if (stepIdx >= total) {
        canvas.innerHTML = `<div class="fun-build-complete"><div class="fun-complete-ico">${pack.finalIcon}</div><div class="fun-complete-txt">🎉 Hoàn thành ${escapeHtml(pack.title)}!</div></div>`;
        return this._finishGame(total, total, firstTry);
      }
      this._setScore(stepIdx, total);
      this._setFeedback('', 'ok');
      hadMiss = false;
      locked = false;

      const cur = pack.steps[stepIdx];
      canvas.querySelectorAll('.fun-build-slot').forEach((sl, i) => {
        sl.classList.toggle('is-active', i === stepIdx);
        sl.classList.toggle('is-placed', i < stepIdx);
      });
      this._setPrompt(
        `Bước ${stepIdx + 1}/${total}: Chọn "${cur.label}" để lắp ${pack.title} nhé!`,
        `Bé chạm chọn ${cur.label} để ${cur.speak} nhé!`
      );

      const others = shuffle(pack.steps.filter((s) => s.id !== cur.id)).slice(0, 3);
      const opts = shuffle([cur, ...others]);
      partsBox.innerHTML = opts.map((p) => `
        <button type="button" class="fun-part-btn" data-part="${p.id}">
          <span class="fun-part-ico">${p.icon}</span>
          <span class="fun-part-lbl">${escapeHtml(p.label)}</span>
        </button>
      `).join('');

      partsBox.querySelectorAll('.fun-part-btn').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (locked) return;
          sound.unlockFromGesture();
          if (btn.dataset.part === cur.id) {
            locked = true;
            if (!hadMiss) firstTry += 1;
            const slotEl = canvas.querySelector(`[data-slot-idx="${stepIdx}"]`);
            if (slotEl) {
              slotEl.classList.remove('is-active');
              slotEl.classList.add('is-placed');
              slotEl.innerHTML = `<span class="fun-placed-ico">${cur.icon}</span>`;
            }
            sound.playCorrect();
            confetti.burst(38);
            this._setFeedback(`✨ Lắp khớp ${cur.label} quá chuẩn luôn!`, 'ok');
            this._cheerAndNext(sound.pickReadyPraise(), () => {
              stepIdx += 1;
              setupStep();
            }, 500);
          } else {
            hadMiss = true;
            btn.classList.add('is-wrong');
            sound.playRetry();
            this._setFeedback(`Chưa phải ${cur.label} rồi, bé tìm đúng mảnh nhé!`, 'retry');
            sound.speakScript(sound.pickReadyRetry(), { gentle: true });
            this._later(() => btn.classList.remove('is-wrong'), 450);
          }
        });
      });
    };
    setupStep();
  }

  /* ==================== 4. GARDEN GROW ==================== */
  _mountGardenGrow() {
    const packKey = (this.game.params || {}).pack || 'sunflower';
    const pack = GARDEN_PACKS[packKey] || GARDEN_PACKS.sunflower;
    const total = pack.stages.length;
    let stepIdx = 0;
    let firstTry = 0;
    let hadMiss = false;
    let locked = false;

    this._renderShell(`
      <div class="fun-garden-stage" style="background:${pack.bg};">
        <div class="fun-garden-plant" id="garden-plant"></div>
        <div class="fun-garden-fx" id="garden-fx" aria-hidden="true"></div>
        <div class="fun-garden-tools" id="garden-tools"></div>
      </div>
    `);

    const plantEl = this.container.querySelector('#garden-plant');
    const fxEl = this.container.querySelector('#garden-fx');
    const toolsEl = this.container.querySelector('#garden-tools');

    const decoysPool = [
      { tool: '🪨', toolLabel: 'Viên Đá' },
      { tool: '👟', toolLabel: 'Chiếc Giày' },
      { tool: '🎸', toolLabel: 'Cây Đàn' },
      { tool: '🧊', toolLabel: 'Cục Đá Lạnh' },
    ];

    const setupStage = () => {
      if (this.destroyed) return;
      if (stepIdx >= total) return this._finishGame(total, total, firstTry);
      this._setScore(stepIdx, total);
      this._setFeedback('', 'ok');
      hadMiss = false;
      locked = false;

      const st = pack.stages[stepIdx];
      plantEl.innerHTML = `<div class="fun-plant-art anim-pop">${st.art}</div>`;
      this._setPrompt(st.prompt, st.prompt);

      const decoys = shuffle(decoysPool).slice(0, 2);
      const opts = shuffle([{ tool: st.tool, toolLabel: st.toolLabel, right: true }, ...decoys.map((d) => ({ ...d, right: false }))]);
      toolsEl.innerHTML = opts.map((o, idx) => `
        <button type="button" class="fun-tool-btn" data-right="${o.right ? '1' : '0'}" data-idx="${idx}">
          <span class="fun-tool-ico">${o.tool}</span>
          <span class="fun-tool-lbl">${escapeHtml(o.toolLabel)}</span>
        </button>
      `).join('');

      toolsEl.querySelectorAll('.fun-tool-btn').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (locked) return;
          sound.unlockFromGesture();
          if (btn.dataset.right === '1') {
            locked = true;
            if (!hadMiss) firstTry += 1;
            sound.playCorrect();
            fxEl.innerHTML = `<span class="fun-float-pop">${st.tool} ✨</span>`;
            confetti.burst(42);
            this._setFeedback(`🌿 Tuyệt vời! Khu vườn đang lớn nhanh quá!`, 'ok');
            this._cheerAndNext(sound.pickReadyPraise(), () => {
              fxEl.innerHTML = '';
              stepIdx += 1;
              setupStage();
            }, 520);
          } else {
            hadMiss = true;
            btn.classList.add('is-wrong');
            sound.playRetry();
            this._setFeedback(`Cây chưa cần món này đâu, bé chọn đúng dụng cụ nhé!`, 'retry');
            sound.speakScript(sound.pickReadyRetry(), { gentle: true });
            this._later(() => btn.classList.remove('is-wrong'), 450);
          }
        });
      });
    };
    setupStage();
  }

  /* ==================== 5. RHYTHM DRUMS (SIMON SAYS) ==================== */
  _mountRhythmDrums() {
    const packKey = (this.game.params || {}).pack || 'animals';
    const pack = DRUM_PACKS[packKey] || DRUM_PACKS.animals;
    const totalRounds = 4;
    const seqLengths = [2, 2, 3, 3];
    let roundIdx = 0;
    let firstTry = 0;
    let hadMiss = false;
    let seq = [];
    let userStep = 0;
    let playingDemo = true;

    this._renderShell(`
      <div class="fun-drum-stage ${pack.dark ? 'is-dark' : ''}" style="background:${pack.bg};">
        <div class="fun-drum-status" id="drum-status">👀 Bé nhìn và nghe nhịp trước nhé!</div>
        <div class="fun-drum-grid" id="drum-grid">
          ${pack.pads.map((p, i) => `
            <button type="button" class="fun-drum-pad" data-pad="${i}" style="--pad-col:${p.color};">
              <span class="fun-drum-ico">${p.icon}</span>
              <span class="fun-drum-sub">${escapeHtml(p.sub)}</span>
            </button>
          `).join('')}
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="drum-replay-demo" style="margin-top:10px;">🔁 Xem lại nhịp</button>
      </div>
    `);

    const statusEl = this.container.querySelector('#drum-status');
    const padBtns = [...this.container.querySelectorAll('.fun-drum-pad')];

    const flashPad = (idx, dur = 420) => {
      const p = pack.pads[idx];
      const btn = padBtns[idx];
      if (!btn || !p) return;
      btn.classList.add('is-lit');
      try {
        if (typeof sound.playXyloNote === 'function') sound.playXyloNote(p.freq);
        else sound.playTap();
      } catch {}
      this._later(() => btn.classList.remove('is-lit'), dur);
    };

    const playDemo = () => {
      playingDemo = true;
      userStep = 0;
      statusEl.textContent = '👀 Bé nhìn và nghe nhịp phát sáng nhé!';
      seq.forEach((padIdx, pos) => {
        this._later(() => flashPad(padIdx, 420), 450 + pos * 620);
      });
      this._later(() => {
        playingDemo = false;
        statusEl.textContent = `👆 Đến lượt bé chạm ${seq.length} nhịp theo đúng thứ tự!`;
      }, 450 + seq.length * 620 + 180);
    };

    this._on(this.container.querySelector('#drum-replay-demo'), 'click', () => {
      if (!playingDemo) {
        sound.unlockFromGesture();
        playDemo();
      }
    });

    padBtns.forEach((btn, idx) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (playingDemo) return;
        sound.unlockFromGesture();
        flashPad(idx, 260);
        if (idx === seq[userStep]) {
          userStep += 1;
          if (userStep >= seq.length) {
            playingDemo = true;
            if (!hadMiss) firstTry += 1;
            sound.playCorrect();
            confetti.burst(48);
            statusEl.textContent = '🎉 Đánh nhịp siêu chuẩn luôn!';
            this._setFeedback('🎵 Cả ban nhạc nhảy múa khen bé thật giỏi!', 'ok');
            this._cheerAndNext(sound.pickReadyPraise(), () => {
              roundIdx += 1;
              startRound();
            });
          }
        } else {
          hadMiss = true;
          playingDemo = true;
          sound.playRetry();
          this._setFeedback('Chưa đúng thứ tự rồi, cùng xem lại nhịp một lần nữa nhé!', 'retry');
          sound.speakScript(sound.pickReadyRetry(), { gentle: true });
          this._later(() => playDemo(), 1100);
        }
      });
    });

    const startRound = () => {
      if (this.destroyed) return;
      if (roundIdx >= totalRounds) return this._finishGame(totalRounds, totalRounds, firstTry);
      this._setScore(roundIdx, totalRounds);
      this._setFeedback('', 'ok');
      hadMiss = false;
      const len = seqLengths[roundIdx] || 2;
      seq = Array.from({ length: len }, () => Math.floor(Math.random() * pack.pads.length));
      const myRound = roundIdx;
      this._setPrompt(
        `Vòng ${roundIdx + 1}/${totalRounds}: Nhìn đèn sáng rồi chạm lại ${len} nhịp nhé!`,
        `Bé nhìn kỹ ban nhạc phát sáng rồi chạm lại đúng ${len} nhịp nhé!`
      ).then(() => {
        if (!this.destroyed && roundIdx === myRound) this._later(() => playDemo(), 450);
      });
    };
    startRound();
  }
}
