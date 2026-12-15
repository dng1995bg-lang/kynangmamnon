/**
 * Pok Pok-Inspired Montessori Tactile Interactive Playroom (Vuihoccungcon v11.0)
 * 6 Distinct Tactile Engines × 5 Themed Packs = 30 Calm Open-Ended Interactive Toys:
 *   1. pok_cooking      — Nhà bếp Montessori (rửa, cho nguyên liệu, nấu/xay, khuấy, dọn cho bạn thú)
 *   2. pok_busyboard    — Bảng bận rộn STEM (công tắc bật đèn, bánh răng quay, pop-it, chuông cửa, nam châm)
 *   3. pok_town         — Thị trấn xanh & phương tiện (ngày/đêm, đèn giao thông, tàu hỏa, cứu hỏa, rửa xe)
 *   4. pok_musicbox     — Hộp nhạc Pentatonic êm dịu (6 phím cầu vồng / thú hát / chuông pha lê / biển xanh)
 *   5. pok_winter_space — Xứ tuyết mùa đông & Vũ trụ (đắp người tuyết, cây thông, phóng tên lửa, nối chòm sao)
 *   6. pok_dino_nature  — Thế giới khủng long & thiên nhiên (ấp trứng nở, vườn bướm, ao ếch, đảo rùa, nông trại)
 *
 * Core Montessori invariants:
 *   - ZERO harsh error states (every tap creates joyful sensory feedback + WebAudio foley)
 *   - 5-step tactile cause-and-effect chain per pack -> stars + Phiếu Bé Ngoan
 *   - Soft 6-second idle shimmer hint (never scolds)
 *   - 60×60px+ touch targets optimized for iPad, iPhone, Android, Mac & Windows
 */

import { sound } from '../audio.js';
import { stripLangTags } from '../coach-lines.js';
import { confetti } from '../confetti.js';
import { escapeHtml } from '../curriculum.js';
import { renderTeacherSvg } from '../svg-art.js';
import { makePlayId } from './touch_common.js';

const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/* -------------------- Self-Contained Tactile WebAudio Foley Synth -------------------- */
class PokFoley {
  constructor() {
    this.ctx = null;
  }

  _ensure() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensure();
  }

  dispose() {
    if (this.ctx) {
      try {
        this.ctx.close().catch(() => {});
      } catch {}
      this.ctx = null;
    }
  }

  play(name, idx = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      switch (name) {
        case 'pop': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const base = 320 + (idx % 6) * 55;
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.exponentialRampToValueAtTime(base * 2.1, now + 0.09);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.13);
          break;
        }
        case 'sizzle':
        case 'splash': {
          const dur = name === 'sizzle' ? 0.32 : 0.22;
          const len = Math.floor(ctx.sampleRate * dur);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const flt = ctx.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.setValueAtTime(name === 'sizzle' ? 2400 : 1100, now);
          flt.Q.value = name === 'sizzle' ? 1.2 : 2.5;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
          src.connect(flt).connect(gain).connect(ctx.destination);
          src.start(now);
          break;
        }
        case 'switchClick':
        case 'gearTick': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          const f = name === 'switchClick' ? 680 + (idx % 2) * 240 : 420 + (idx % 5) * 60;
          osc.frequency.setValueAtTime(f, now);
          osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.055);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.07);
          break;
        }
        case 'horn': {
          [349.23, 440.0].forEach((freq) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            const flt = ctx.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.value = 1200;
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.08, now + 0.03);
            gain.gain.setValueAtTime(0.08, now + 0.18);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
            osc.connect(flt).connect(gain).connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.3);
          });
          break;
        }
        case 'rocketWhoosh': {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.exponentialRampToValueAtTime(980, now + 0.42);
          gain.gain.setValueAtTime(0.01, now);
          gain.gain.linearRampToValueAtTime(0.16, now + 0.12);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.46);
          break;
        }
        case 'eggCrack': {
          [0, 0.07].forEach((offset, k) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(520 + k * 340, now + offset);
            osc.frequency.exponentialRampToValueAtTime(220 + k * 520, now + offset + 0.05);
            gain.gain.setValueAtTime(0.09, now + offset);
            gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
            osc.connect(gain).connect(ctx.destination);
            osc.start(now + offset);
            osc.stop(now + offset + 0.07);
          });
          break;
        }
        case 'sparkle':
        case 'bellChime': {
          const notes = name === 'sparkle' ? [523.25, 659.25, 783.99, 1046.5] : [PENTATONIC_HZ[idx % PENTATONIC_HZ.length], PENTATONIC_HZ[(idx + 2) % PENTATONIC_HZ.length]];
          notes.forEach((hz, k) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            const t = now + k * 0.07;
            osc.frequency.setValueAtTime(hz, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.36);
          });
          break;
        }
        case 'pentatonic':
        default: {
          const hz = PENTATONIC_HZ[Math.abs(idx) % PENTATONIC_HZ.length];
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(hz, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.19, now + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.4);
          break;
        }
      }
    } catch {
      /* ignore WebAudio edge errors */
    }
  }
}

/* -------------------- All 30 Montessori Playroom Packs (6 Engines × 5 Packs) -------------------- */
export const POK_PACKS = {
  pok_cooking: {
    rainbow_soup: {
      bg: 'linear-gradient(180deg,#FFF7ED 0%,#FEF3C7 100%)',
      vessel: '🍲', vesselName: 'Nồi Súp Cầu Vồng',
      guest: '🐰', guestName: 'Thỏ Trắng', guestJoy: '😋 Ngon tuyệt cú mèo!',
      steps: [
        { id: 'wash', icon: '🥕', label: 'Cho cà rốt', foley: 'splash', speak: 'Bé chạm củ cà rốt cho vào nồi súp cầu vồng nhé!', reaction: 'Rửa sạch cà rốt thả vào nồi nè!' },
        { id: 'veg', icon: '🥦', label: 'Thêm bông cải', foley: 'pop', speak: 'Tiếp theo cho bông cải xanh tươi vào nồi nào!', reaction: 'Bông cải xanh mướt nhảy vào nồi rồi!' },
        { id: 'heat', icon: '🔥', label: 'Bật bếp ấm', foley: 'sizzle', speak: 'Bé bấm nút lửa nhỏ đun nồi súp sôi sùng sục nhé!', reaction: 'Xèo xèo! Nồi súp đang bốc khói thơm phức!' },
        { id: 'stir', icon: '🥄', label: 'Khuấy đều tay', foley: 'splash', speak: 'Mình cầm muôi khuấy đều nồi súp thật khéo nào!', reaction: 'Khuấy tròn đều tay, súp sánh mịn rồi!' },
        { id: 'serve', icon: '🔔', label: 'Mời Thỏ Trắng', foley: 'bellChime', speak: 'Kính coong! Bé bấm chuông mời bạn Thỏ Trắng ăn súp nhé!', reaction: 'Bạn Thỏ Trắng ăn ngon lành và khen bé giỏi lắm!' },
      ],
    },
    mini_pizza: {
      bg: 'linear-gradient(180deg,#FFF1F2 0%,#FFEDD5 100%)',
      vessel: '🍕', vesselName: 'Khay Bánh Pizza',
      guest: '🐻', guestName: 'Gấu Nâu', guestJoy: '🤤 Pizza giòn rụm!',
      steps: [
        { id: 'dough', icon: '🫓', label: 'Nhào đế bánh', foley: 'pop', speak: 'Bé chạm nhào đế bánh pizza tròn xoe nhé!', reaction: 'Đế bánh tròn đều thật đẹp!' },
        { id: 'sauce', icon: '🍅', label: 'Phết sốt cà', foley: 'splash', speak: 'Mình phết sốt cà chua đỏ tươi lên bánh nào!', reaction: 'Sốt cà chua thơm lừng phủ kín mặt bánh!' },
        { id: 'cheese', icon: '🧀', label: 'Rải phô mai', foley: 'pop', speak: 'Bé rải phô mai vàng béo ngậy lên trên nhé!', reaction: 'Phô mai vàng óng phủ đầy hấp dẫn quá!' },
        { id: 'bake', icon: '🔥', label: 'Nướng vàng giòn', foley: 'sizzle', speak: 'Đưa bánh vào lò nướng cho chín vàng thơm phức nào!', reaction: 'Ting! Bánh pizza nướng chín thơm nức mũi!' },
        { id: 'serve', icon: '🔔', label: 'Mời Gấu Nâu', foley: 'bellChime', speak: 'Bé bấm chuông dọn pizza nóng hổi mời bạn Gấu Nâu nhé!', reaction: 'Bạn Gấu Nâu thích mê luôn, cảm ơn đầu bếp nhí!' },
      ],
    },
    fruit_smoothie: {
      bg: 'linear-gradient(180deg,#FDF2F8 0%,#E0F2FE 100%)',
      vessel: '🧃', vesselName: 'Máy Xay Sinh Tố',
      guest: '🦫', guestName: 'Capybara Cam', guestJoy: '😍 Mát lạnh quá!',
      steps: [
        { id: 'berry', icon: '🍓', label: 'Cho dâu tây', foley: 'pop', speak: 'Bé chọn những quả dâu tây đỏ mọng cho vào máy xay nhé!', reaction: 'Dâu tây ngọt lịm rơi tọt vào cối rồi!' },
        { id: 'banana', icon: '🍌', label: 'Thêm chuối chín', foley: 'pop', speak: 'Thêm lát chuối vàng thơm ngọt vào nào!', reaction: 'Chuối vàng quyện cùng dâu tây thật ngon!' },
        { id: 'milk', icon: '🥛', label: 'Đổ sữa tươi', foley: 'splash', speak: 'Bé rót thêm ly sữa tươi mát lành vào nhé!', reaction: 'Òc òc! Sữa tươi trắng ngần hòa quyện!' },
        { id: 'blend', icon: '🌪️', label: 'Bật máy xay', foley: 'sizzle', speak: 'Nhấn nút bật máy xay quay vù vù nào bé ơi!', reaction: 'Vù vù! Ly sinh tố hồng mịn màng xong rồi!' },
        { id: 'serve', icon: '🥤', label: 'Tặng Capybara', foley: 'bellChime', speak: 'Cắm ống hút xinh tặng bạn Capybara uống cho mát nhé!', reaction: 'Capybara uống một hơi ngon quá là ngon!' },
      ],
    },
    birthday_cake: {
      bg: 'linear-gradient(180deg,#FDF4FF 0%,#FCE7F3 100%)',
      vessel: '🎂', vesselName: 'Bánh Kem Sinh Nhật',
      guest: '🦄', guestName: 'Kỳ Lân Hồng', guestJoy: '🎉 Chúc mừng sinh nhật!',
      steps: [
        { id: 'mix', icon: '🥚', label: 'Đánh bột trứng', foley: 'splash', speak: 'Bé trộn bột mì với trứng gà làm cốt bánh xốp nhé!', reaction: 'Bột bánh bông xốp mịn như mây!' },
        { id: 'bake', icon: '🔥', label: 'Nướng cốt bánh', foley: 'sizzle', speak: 'Cho bánh vào lò nướng nở phồng thơm ngọt nào!', reaction: 'Bánh nở cao vàng ươm thật tuyệt!' },
        { id: 'cream', icon: '🍦', label: 'Phết kem hồng', foley: 'pop', speak: 'Mình phết lớp kem dâu màu hồng thật khéo lên bánh nhé!', reaction: 'Lớp kem hồng ngọt ngào xinh xắn quá!' },
        { id: 'candle', icon: '🕯️', label: 'Cắm nến sáng', foley: 'sparkle', speak: 'Bé cắm những cây nến lung linh lên đỉnh bánh nào!', reaction: 'Nến sinh nhật thắp sáng lung linh rồi!' },
        { id: 'party', icon: '🎉', label: 'Hát chúc mừng', foley: 'bellChime', speak: 'Chạm mở tiệc sinh nhật tặng bạn Kỳ Lân Hồng nhé!', reaction: 'Chúc mừng sinh nhật vui vẻ! Bé khéo tay quá!' },
      ],
    },
    magic_noodles: {
      bg: 'linear-gradient(180deg,#FEFCE8 0%,#FFEDD5 100%)',
      vessel: '🍝', vesselName: 'Chảo Mì Ý Thần Kỳ',
      guest: '🐱', guestName: 'Mèo Con', guestJoy: '😸 Xì xụp ngon quá!',
      steps: [
        { id: 'boil', icon: '💧', label: 'Đun nước sôi', foley: 'splash', speak: 'Bé đổ nước sạch vào nồi đun sôi luộc mì nhé!', reaction: 'Nước trong nồi sôi lăn tăn rồi!' },
        { id: 'pasta', icon: '🍜', label: 'Thả sợi mì', foley: 'pop', speak: 'Thả những sợi mì vàng óng vào nồi luộc mềm nào!', reaction: 'Sợi mì mềm mượt thơm lừng!' },
        { id: 'sauce', icon: '🥫', label: 'Rưới sốt cà', foley: 'splash', speak: 'Bé rưới nước sốt cà chua thịt bằm béo ngậy lên mì nhé!', reaction: 'Màu đỏ cam hấp dẫn quá đi mất!' },
        { id: 'egg', icon: '🍳', label: 'Thêm trứng ốp', foley: 'sizzle', speak: 'Đặt thêm miếng trứng ốp la xinh xắn lên trên nào!', reaction: 'Đĩa mì Ý nhìn như nhà hàng năm sao luôn!' },
        { id: 'serve', icon: '🔔', label: 'Mời Mèo Con', foley: 'bellChime', speak: 'Bấm chuông mời bạn Mèo Con thưởng thức đĩa mì nhé!', reaction: 'Bạn Mèo Con ăn sạch đĩa và vỗ tay khen bé!' },
      ],
    },
  },

  pok_busyboard: {
    switches_lights: {
      bg: 'linear-gradient(180deg,#FEF3C7 0%,#FDE68A 100%)',
      boardTitle: 'Bảng Công Tắc & Đèn Màu',
      centerIcon: '💡',
      steps: [
        { id: 'sw1', icon: '🔴', label: 'Bật đèn Đỏ', foley: 'switchClick', speak: 'Bé gạt công tắc màu đỏ thắp sáng bóng đèn đầu tiên nhé!', reaction: 'Tách! Bóng đèn đỏ sáng rực rỡ!' },
        { id: 'sw2', icon: '🟡', label: 'Bật đèn Vàng', foley: 'switchClick', speak: 'Gạt tiếp công tắc màu vàng ấm áp nào!', reaction: 'Tách! Ánh sáng vàng ấm tỏa ra thật đẹp!' },
        { id: 'sw3', icon: '🟢', label: 'Bật đèn Xanh', foley: 'switchClick', speak: 'Bé bật công tắc màu xanh lá tươi mát nhé!', reaction: 'Tách! Đèn xanh lá sáng lung linh!' },
        { id: 'dial', icon: '🎛️', label: 'Xoay nút tăng sáng', foley: 'gearTick', speak: 'Xoay nút tròn để đèn sáng rực cả bảng bận rộn nào!', reaction: 'Cả bảng gỗ phát sáng rực rỡ luôn!' },
        { id: 'rainbow', icon: '🌈', label: 'Bấm chuông cầu vồng', foley: 'sparkle', speak: 'Bấm nút cầu vồng cuối cùng xem điều kỳ diệu nhé!', reaction: 'Woa! Cầu vồng ánh sáng bung nở tuyệt đẹp!' },
      ],
    },
    spinning_gears: {
      bg: 'linear-gradient(180deg,#E0F2FE 0%,#BAE6FD 100%)',
      boardTitle: 'Xưởng Bánh Răng Liên Hoàn',
      centerIcon: '⚙️',
      steps: [
        { id: 'g1', icon: '⚙️', label: 'Xoay bánh răng lớn', foley: 'gearTick', speak: 'Bé chạm xoay bánh răng lớn đầu tiên nhé!', reaction: 'Cạch cạch! Bánh răng lớn bắt đầu quay đều!' },
        { id: 'g2', icon: '🟠', label: 'Lắp bánh răng cam', foley: 'gearTick', speak: 'Chạm lắp thêm bánh răng màu cam cho khớp răng nào!', reaction: 'Hai bánh răng ăn khớp xoay tròn nhịp nhàng!' },
        { id: 'g3', icon: '🟣', label: 'Lắp bánh răng tím', foley: 'gearTick', speak: 'Thêm bánh răng màu tím nhỏ xinh nữa nhé!', reaction: 'Cả ba bánh răng quay tít mù thật vui mắt!' },
        { id: 'lever', icon: '🕹️', label: 'Kéo cần tăng tốc', foley: 'switchClick', speak: 'Bé kéo cần gạt đỏ để cỗ máy chạy nhanh hơn nào!', reaction: 'Vù vù! Cỗ máy chạy êm ru!' },
        { id: 'windmill', icon: '🌬️', label: 'Quay cối xay gió', foley: 'sparkle', speak: 'Chạm bật cối xay gió trên đỉnh xưởng nhé!', reaction: 'Tuyệt vời! Cối xay gió quay tít thổi hoa bay!' },
      ],
    },
    popit_zipper: {
      bg: 'linear-gradient(180deg,#FCE7F3 0%,#E0E7FF 100%)',
      boardTitle: 'Bảng Pop-it & Khóa Kéo Diệu Kỳ',
      centerIcon: '🫧',
      steps: [
        { id: 'p1', icon: '🩷', label: 'Bóp bóng Hồng', foley: 'pop', speak: 'Bé bóp nổ nút bong bóng màu hồng êm tai nhé!', reaction: 'Póc! Nghe tiếng bóp bong bóng thích quá!' },
        { id: 'p2', icon: '🩵', label: 'Bóp bóng Xanh', foley: 'pop', speak: 'Bóp tiếp nút bong bóng xanh da trời nào!', reaction: 'Póc póc! Mềm mại và vui tai quá!' },
        { id: 'p3', icon: '💛', label: 'Bóp bóng Vàng', foley: 'pop', speak: 'Chạm nút bong bóng vàng óng nhé bé ơi!', reaction: 'Póc! Đủ ba bong bóng cầu vồng rồi!' },
        { id: 'zip', icon: '🤐', label: 'Kéo khóa mở túi', foley: 'gearTick', speak: 'Bé kéo chiếc khóa kéo thần kỳ mở túi ra xem có gì bên trong nhé!', reaction: 'Xoẹt! Chiếc khóa kéo mở toang rồi!' },
        { id: 'star', icon: '⭐', label: 'Lấy ngôi sao ẩn', foley: 'sparkle', speak: 'Ôi có ngôi sao vàng lấp lánh bên trong, bé chạm lấy nào!', reaction: 'Hoan hô! Bé tìm thấy kho báu ngôi sao rồi!' },
      ],
    },
    doorbell_clock: {
      bg: 'linear-gradient(180deg,#ECFDF5 0%,#D1FAE5 100%)',
      boardTitle: 'Ngôi Nhà Chuông Cửa & Đồng Hồ',
      centerIcon: '🏠',
      steps: [
        { id: 'bell', icon: '🔔', label: 'Bấm chuông cửa', foley: 'bellChime', speak: 'Kính coong! Bé bấm chuông cửa ngôi nhà gỗ nhỏ nhé!', reaction: 'Kính coong! Có tiếng bước chân vui vẻ bên trong!' },
        { id: 'win1', icon: '🐶', label: 'Mở cửa sổ Cún', foley: 'pop', speak: 'Chạm mở cửa sổ xem bạn nào đang vẫy tay kìa!', reaction: 'Gâu gâu! Bạn Cún Con thò đầu chào bé!' },
        { id: 'win2', icon: '🐱', label: 'Mở cửa sổ Mèo', foley: 'pop', speak: 'Mở tiếp ô cửa sổ mái ngói bên trên nhé!', reaction: 'Meo meo! Bạn Mèo Con cũng ló mặt ra cười!' },
        { id: 'clock', icon: '⏰', label: 'Xoay kim đồng hồ', foley: 'gearTick', speak: 'Bé chạm xoay kim đồng hồ nghe tiếng tích tắc vui tai nào!', reaction: 'Tích tắc tích tắc! Đồng hồ đổ chuông reo vang!' },
        { id: 'door', icon: '🚪', label: 'Mở cửa chính', foley: 'sparkle', speak: 'Chạm mở cánh cửa chính đón cả nhà ra chơi nhé!', reaction: 'Chào mừng bé đến chơi cùng ngôi nhà diệu kỳ!' },
      ],
    },
    magnet_lab: {
      bg: 'linear-gradient(180deg,#EFF6FF 0%,#EDE9FE 100%)',
      boardTitle: 'Bảng Nam Châm & Bi Lăn STEM',
      centerIcon: '🧲',
      steps: [
        { id: 'mag1', icon: '🧲', label: 'Bật nam châm', foley: 'switchClick', speak: 'Bé chạm kích hoạt thanh nam châm chữ U thần kỳ nhé!', reaction: 'Vù! Thanh nam châm phát ra lực hút kỳ diệu!' },
        { id: 'bolt', icon: '🔩', label: 'Hút ốc vít sáng', foley: 'pop', speak: 'Chạm xem nam châm hút chiếc ốc vít bay lại gần nào!', reaction: 'Tách! Ốc vít dính chặt vào nam châm rồi!' },
        { id: 'key', icon: '🗝️', label: 'Hút chìa khóa vàng', foley: 'bellChime', speak: 'Hút tiếp chiếc chìa khóa vàng mở ống bi lăn nhé!', reaction: 'Keng! Chìa khóa vàng mở khóa ống trượt rồi!' },
        { id: 'marble', icon: '🔮', label: 'Thả viên bi lăn', foley: 'gearTick', speak: 'Bé thả viên bi cầu vồng lăn xuống đường ống xoắn nào!', reaction: 'Lăn cọc cạch thật êm tai và đẹp mắt!' },
        { id: 'goal', icon: '🏆', label: 'Bi chạm chuông đích', foley: 'sparkle', speak: 'Bấm rung chuông đích chúc mừng thí nghiệm thành công nhé!', reaction: 'Hoan hô nhà khoa học nhí siêu giỏi!' },
      ],
    },
  },

  pok_town: {
    eco_traffic: {
      bgDay: 'linear-gradient(180deg,#BAE6FD 0%,#E0F2FE 60%,#BBF7D0 60%,#86EFAC 100%)',
      bgNight: 'linear-gradient(180deg,#1E1B4B 0%,#312E81 60%,#14532D 60%,#166534 100%)',
      vehicle: '🚌', vehicleName: 'Xe Buýt Trường Học', trackIcon: '🛣️',
      steps: [
        { id: 'horn', icon: '📣', label: 'Bấm còi xe buýt', foley: 'horn', speak: 'Bíp bíp! Bé bấm còi xe buýt chuẩn bị xuất phát nhé!', reaction: 'Bíp bíp! Các bạn nhỏ háo hức lên xe buýt!' },
        { id: 'red', icon: '🔴', label: 'Bật đèn Đỏ dừng', foley: 'switchClick', speak: 'Chạm đèn đỏ để xe buýt dừng lại nhường người đi bộ nhé!', reaction: 'Đèn đỏ dừng lại! Xe buýt rất ngoan và đúng luật!' },
        { id: 'walk', icon: '🚶', label: 'Vẫy chào qua đường', foley: 'pop', speak: 'Bé chạm vẫy chào các bạn nhỏ qua vạch kẻ đường an toàn nào!', reaction: 'Các bạn qua đường an toàn và vẫy tay cảm ơn bé!' },
        { id: 'green', icon: '🟢', label: 'Bật đèn Xanh đi', foley: 'bellChime', speak: 'Đèn xanh bật rồi! Bé chạm đèn xanh cho xe buýt chạy tiếp nhé!', reaction: 'Vù vù! Xe buýt bon bon chạy qua phố xanh!' },
        { id: 'school', icon: '🏫', label: 'Đến trường mầm non', foley: 'sparkle', speak: 'Chạm cổng trường mầm non đón các bạn xuống xe nào!', reaction: 'Đến trường rồi! Bé điều khiển giao thông giỏi quá!' },
      ],
    },
    forest_train: {
      bgDay: 'linear-gradient(180deg,#DBEAFE 0%,#DCFCE7 60%,#86EFAC 60%,#4ADE80 100%)',
      bgNight: 'linear-gradient(180deg,#0F172A 0%,#1E3A8A 60%,#064E3B 60%,#065F46 100%)',
      vehicle: '🚂', vehicleName: 'Tàu Hỏa Rừng Xanh', trackIcon: '🛤️',
      steps: [
        { id: 'ticket', icon: '🎟️', label: 'Đón bạn thú lên tàu', foley: 'pop', speak: 'Bé chạm đón bạn Thỏ và Gấu lên toa tàu hỏa nhé!', reaction: 'Các bạn thú ngồi ngay ngắn trên toa tàu rồi!' },
        { id: 'whistle', icon: '📯', label: 'Thổi còi Tu Tu', foley: 'horn', speak: 'Thổi còi tàu tu tu báo hiệu tàu sắp rời ga nào!', reaction: 'Tu tu xình xịch! Khói trắng bay lên trời!' },
        { id: 'switch', icon: '🔀', label: 'Gạt cần đường ray', foley: 'gearTick', speak: 'Bé gạt cần chuyển đường ray để tàu đi qua cầu gỗ nhé!', reaction: 'Cạch! Đường ray nối liền êm ru!' },
        { id: 'bridge', icon: '🌉', label: 'Qua cầu rừng xanh', foley: 'bellChime', speak: 'Chạm cây cầu cho tàu hỏa chạy vù qua khu rừng nào!', reaction: 'Xình xịch! Tàu chạy qua cầu ngắm suối mát!' },
        { id: 'station', icon: '🎪', label: 'Tới ga công viên', foley: 'sparkle', speak: 'Tàu tới ga công viên lễ hội rồi, bé bấm chuông dừng ga nhé!', reaction: 'Hoan hô bác lái tàu nhí xuất sắc!' },
      ],
    },
    fire_station: {
      bgDay: 'linear-gradient(180deg,#FEF3C7 0%,#FFE4E6 60%,#D1FAE5 60%,#A7F3D0 100%)',
      bgNight: 'linear-gradient(180deg,#1E1B4B 0%,#4C1D95 60%,#1E293B 60%,#0F172A 100%)',
      vehicle: '🚒', vehicleName: 'Xe Cứu Hỏa Anh Hùng', trackIcon: '🛣️',
      steps: [
        { id: 'alarm', icon: '🚨', label: 'Bấm còi cứu hỏa', foley: 'horn', speak: 'Ó e ó e! Bé bật còi đèn đỏ xe cứu hỏa lên nhé!', reaction: 'Đèn cứu hỏa nhấp nháy sẵn sàng lên đường!' },
        { id: 'garage', icon: '🚪', label: 'Mở cửa trạm xe', foley: 'gearTick', speak: 'Chạm mở cửa cuốn trạm cứu hỏa cho xe chạy ra nào!', reaction: 'Cửa trạm mở rộng, xe cứu hỏa lăn bánh!' },
        { id: 'drive', icon: '💨', label: 'Lái xe tới nơi', foley: 'pop', speak: 'Bé chạm giúp xe cứu hỏa chạy thật nhanh tới ngôi nhà nhé!', reaction: 'Vù vù! Xe cứu hỏa đã có mặt kịp lúc!' },
        { id: 'hose', icon: '💦', label: 'Phun tia nước mát', foley: 'splash', speak: 'Mình bấm vòi rồng phun nước mát dập tắt khói nào!', reaction: 'Ào ào! Tia nước mát lành dập sạch lửa rồi!' },
        { id: 'medal', icon: '🏅', label: 'Nhận huy hiệu anh hùng', foley: 'sparkle', speak: 'Bé chạm nhận huy hiệu lính cứu hỏa dũng cảm nhé!', reaction: 'Cả thị trấn vỗ tay cảm ơn lính cứu hỏa nhí!' },
      ],
    },
    bubble_carwash: {
      bgDay: 'linear-gradient(180deg,#E0F2FE 0%,#BAE6FD 60%,#CFFAFE 60%,#A5F3FC 100%)',
      bgNight: 'linear-gradient(180deg,#0F172A 0%,#1E3A8A 60%,#164E63 60%,#083344 100%)',
      vehicle: '🚗', vehicleName: 'Ô Tô Xinh Xắn', trackIcon: '💧',
      steps: [
        { id: 'enter', icon: '🚗', label: 'Lái xe vào trạm', foley: 'horn', speak: 'Bíp bíp! Bé chạm lái ô tô vào trạm rửa xe bọt tuyết nhé!', reaction: 'Ô tô đã đậu gọn gàng trong trạm rửa xe!' },
        { id: 'soap', icon: '🫧', label: 'Phun bọt xà phòng', foley: 'pop', speak: 'Phun thật nhiều bọt xà phòng cầu vồng lên xe nào!', reaction: 'Bọt tuyết trắng muốt nổi bong bóng thích quá!' },
        { id: 'brush', icon: '🧽', label: 'Xoay chổi mềm chà', foley: 'sizzle', speak: 'Bé bật chổi bông mềm xoay tròn làm sạch bụi bẩn nhé!', reaction: 'Chổi bông xoay tít, xe sạch tinh tươm!' },
        { id: 'rinse', icon: '🚿', label: 'Xả nước mát lành', foley: 'splash', speak: 'Mở vòi hoa sen xả sạch bọt xà phòng nào!', reaction: 'Ào ào! Dòng nước trong vắt cuốn trôi bọt!' },
        { id: 'dry', icon: '✨', label: 'Sấy khô sáng bóng', foley: 'sparkle', speak: 'Bấm máy sấy gió ấm làm xe sáng loáng như mới nhé!', reaction: 'Lấp lánh! Chiếc ô tô sạch bóng đẹp tuyệt vời!' },
      ],
    },
    day_night_city: {
      bgDay: 'linear-gradient(180deg,#7DD3FC 0%,#E0F2FE 60%,#BBF7D0 60%,#86EFAC 100%)',
      bgNight: 'linear-gradient(180deg,#0F172A 0%,#312E81 60%,#14532D 60%,#052E16 100%)',
      vehicle: '🚲', vehicleName: 'Xe Đạp Xanh', trackIcon: '🌿',
      steps: [
        { id: 'sun', icon: '☀️', label: 'Chào mặt trời sáng', foley: 'bellChime', speak: 'Bé chạm ông mặt trời tỏa nắng ấm đánh thức thị trấn nhé!', reaction: 'Ánh nắng vàng rực rỡ chiếu khắp thị trấn!' },
        { id: 'cloud', icon: '🌧️', label: 'Gọi mây tưới hoa', foley: 'splash', speak: 'Chạm đám mây nhỏ thả mưa xuân tưới mát vườn hoa nào!', reaction: 'Tí tách! Hoa trong công viên nở rộ tươi xanh!' },
        { id: 'bike', icon: '🚲', label: 'Đạp xe dạo phố', foley: 'pop', speak: 'Bé chạm giúp bạn đạp xe xanh dạo chơi qua phố nhé!', reaction: 'Kính coong! Xe đạp chạy thật vui vẻ!' },
        { id: 'moon', icon: '🌙', label: 'Đổi sang trời đêm', foley: 'sparkle', speak: 'Chạm chị Hằng Mặt Trăng đổi thị trấn sang buổi tối lung linh nào!', reaction: 'Bầu trời đêm đầy sao hiện ra êm dịu quá!' },
        { id: 'lamps', icon: '🏮', label: 'Thắp đèn ngôi nhà', foley: 'switchClick', speak: 'Bé bật đèn vàng ấm áp cho các ngôi nhà chúc ngủ ngon nhé!', reaction: 'Thị trấn đêm sáng lung linh thật bình yên!' },
      ],
    },
  },

  pok_musicbox: {
    rainbow_xylo: {
      bg: 'linear-gradient(180deg,#FFFBEB 0%,#FCE7F3 100%)',
      instrument: 'Đàn Gỗ Cầu Vồng Pentatonic',
      pads: [
        { icon: '🔴', label: 'Đô', color: '#EF4444' },
        { icon: '🟠', label: 'Rê', color: '#F97316' },
        { icon: '🟡', label: 'Mi', color: '#EAB308' },
        { icon: '🟢', label: 'Son', color: '#22C55E' },
        { icon: '🔵', label: 'La', color: '#3B82F6' },
        { icon: '🟣', label: 'Đô cao', color: '#A855F7' },
      ],
      steps: [
        { target: 0, speak: 'Bé gõ thanh gỗ màu Đỏ phát sáng đầu tiên nhé!', reaction: 'Tiếng đàn Đô trong trẻo quá!' },
        { target: 2, speak: 'Gõ tiếp thanh gỗ màu Vàng êm tai nào!', reaction: 'Thanh Mi ngân vang thật vui!' },
        { target: 3, speak: 'Chạm thanh gỗ màu Xanh Lá sáng lung linh nhé!', reaction: 'Giai điệu vang lên ngọt ngào quá!' },
        { target: 4, speak: 'Mình gõ thêm thanh màu Xanh Dương nữa nào!', reaction: 'Ôi tiếng đàn hòa âm thật êm dịu!' },
        { target: 5, speak: 'Gõ nốt thanh Tím cao vút hoàn thành bản nhạc nhé!', reaction: 'Tuyệt vời! Nhạc sĩ nhí chơi đàn siêu hay!' },
      ],
    },
    forest_blobs: {
      bg: 'linear-gradient(180deg,#ECFDF5 0%,#D1FAE5 100%)',
      instrument: 'Dàn Hợp Xướng Thú Bông Rừng Xanh',
      pads: [
        { icon: '🐻', label: 'Gấu', color: '#D97706' },
        { icon: '🐰', label: 'Thỏ', color: '#EC4899' },
        { icon: '🐸', label: 'Ếch', color: '#10B981' },
        { icon: '🐥', label: 'Vịt', color: '#F59E0B' },
        { icon: '🦊', label: 'Cáo', color: '#EA580C' },
        { icon: '🦉', label: 'Cú', color: '#6366F1' },
      ],
      steps: [
        { target: 1, speak: 'Bé chạm bạn Thỏ Hồng để bạn cất tiếng hát nhé!', reaction: 'Bạn Thỏ nhảy tưng tưng hát la la la!' },
        { target: 2, speak: 'Chạm tiếp bạn Ếch Xanh hòa giọng nào!', reaction: 'Bạn Ếch hát ộp ộp đúng nhịp luôn!' },
        { target: 3, speak: 'Mời bạn Vịt Vàng cùng ngân nga nhé!', reaction: 'Bạn Vịt lắc lư thật dễ thương!' },
        { target: 0, speak: 'Chạm bạn Gấu Nâu đệm giọng trầm ấm nào!', reaction: 'Cả khu rừng nhún nhảy theo tiếng hát!' },
        { target: 5, speak: 'Gọi thêm bạn Cú Mèo hát kết màn thật hay nhé!', reaction: 'Hoan hô dàn hợp xướng rừng xanh tuyệt đỉnh!' },
      ],
    },
    hero_synth: {
      bg: 'linear-gradient(180deg,#1E1B4B 0%,#312E81 100%)',
      dark: true,
      instrument: 'Bàn Phối Nhạc Ánh Sáng Siêu Nhân',
      pads: [
        { icon: '⚡', label: 'Tia Chớp', color: '#FACC15' },
        { icon: '❄️', label: 'Băng Giá', color: '#38BDF8' },
        { icon: '🌿', label: 'Rừng Xanh', color: '#34D399' },
        { icon: '🔥', label: 'Lửa Hồng', color: '#FB7185' },
        { icon: '⭐', label: 'Sao Băng', color: '#C084FC' },
        { icon: '🚀', label: 'Vũ Trụ', color: '#60A5FA' },
      ],
      steps: [
        { target: 0, speak: 'Bé chạm phím Tia Chớp Vàng phát sáng nhé!', reaction: 'Ánh sáng vàng bừng lên kèm tiếng nhạc!' },
        { target: 1, speak: 'Chạm phím Băng Giá Xanh phát giai điệu mát lành nào!', reaction: 'Hiệu ứng tuyết lấp lánh theo điệu nhạc!' },
        { target: 3, speak: 'Bấm phím Lửa Hồng rực rỡ nhé bé ơi!', reaction: 'Sân khấu ánh sáng đẹp quá đi!' },
        { target: 4, speak: 'Chạm phím Sao Băng Tím lung linh nào!', reaction: 'Nhịp điệu siêu nhân vang lên hào hứng quá!' },
        { target: 5, speak: 'Nhấn phím Vũ Trụ hoàn thiện bản phối siêu đỉnh nhé!', reaction: 'Quá tuyệt vời! DJ Siêu Nhân Nhí số một!' },
      ],
    },
    crystal_bells: {
      bg: 'linear-gradient(180deg,#F0F9FF 0%,#FDF2F8 100%)',
      instrument: 'Đàn Chuông Thủy Tinh Gió Xuân',
      pads: [
        { icon: '🎐', label: 'Chuông 1', color: '#F472B6' },
        { icon: '🔔', label: 'Chuông 2', color: '#FB923C' },
        { icon: '💎', label: 'Chuông 3', color: '#FBBF24' },
        { icon: '🌸', label: 'Chuông 4', color: '#34D399' },
        { icon: '🦋', label: 'Chuông 5', color: '#38BDF8' },
        { icon: '✨', label: 'Chuông 6', color: '#A78BFA' },
      ],
      steps: [
        { target: 0, speak: 'Bé rung nhẹ quả chuông gió màu hồng đầu tiên nhé!', reaction: 'Leng keng! Tiếng chuông pha lê trong vắt!' },
        { target: 3, speak: 'Rung tiếp chuông hoa đào xanh mát nào!', reaction: 'Cánh hoa mùa xuân bay nhẹ theo tiếng chuông!' },
        { target: 4, speak: 'Chạm chuông bướm xanh dịu dàng nhé!', reaction: 'Đàn bướm xinh bay lượn quanh chuông gió!' },
        { target: 2, speak: 'Rung chuông pha lê vàng lấp lánh nào!', reaction: 'Âm thanh trong trẻo như tiếng suối reo!' },
        { target: 5, speak: 'Rung chuông sao tím kết thúc khúc nhạc gió xuân nhé!', reaction: 'Bản nhạc mùa xuân thật êm dịu và tuyệt vời!' },
      ],
    },
    ocean_band: {
      bg: 'linear-gradient(180deg,#E0F2FE 0%,#67E8F9 100%)',
      instrument: 'Dàn Nhạc Đáy Đại Dương',
      pads: [
        { icon: '🐚', label: 'Vỏ Sò', color: '#F472B6' },
        { icon: '🐳', label: 'Cá Voi', color: '#0284C7' },
        { icon: '⭐', label: 'Sao Biển', color: '#F59E0B' },
        { icon: '🐙', label: 'Bạch Tuộc', color: '#A855F7' },
        { icon: '🐠', label: 'Cá Hề', color: '#F97316' },
        { icon: '🫧', label: 'Bong Bóng', color: '#06B6D4' },
      ],
      steps: [
        { target: 0, speak: 'Bé gõ chiếc vỏ sò hồng dưới đáy biển nhé!', reaction: 'Vỏ sò ngân lên tiếng đàn biển xanh!' },
        { target: 1, speak: 'Chạm chú Cá Voi Xanh hát vang thật êm nào!', reaction: 'Cá Voi phun nước cầu vồng và hát thật hay!' },
        { target: 2, speak: 'Gõ bạn Sao Biển Vàng sáng lấp lánh nhé!', reaction: 'Sao Biển xoay tròn theo điệu nhạc!' },
        { target: 3, speak: 'Mời bạn Bạch Tuộc Tím đánh nhịp tám tay nào!', reaction: 'Bạn Bạch Tuộc múa dẻo quá đi!' },
        { target: 5, speak: 'Chạm bong bóng biển xanh kết khúc ca đại dương nhé!', reaction: 'Tuyệt vời! Cả đại dương reo vui khen bé!' },
      ],
    },
  },

  pok_winter_space: {
    winter_snowman: {
      bg: 'linear-gradient(180deg,#BAE6FD 0%,#E0F2FE 68%,#FFFFFF 68%,#F1F5F9 100%)',
      mode: 'build',
      particles: '❄️',
      baseIcon: '⛄',
      titleScene: 'Xứ Tuyết Mùa Đông',
      steps: [
        { id: 'snow', icon: '⚪', label: 'Lăn cầu tuyết', foley: 'pop', speak: 'Bé chạm lăn quả cầu tuyết trắng tròn làm thân người tuyết nhé!', reaction: 'Quả cầu tuyết trắng muốt tròn xoe rồi!' },
        { id: 'nose', icon: '🥕', label: 'Gắn mũi cà rốt', foley: 'pop', speak: 'Mình gắn chiếc mũi cà rốt xinh xắn cho người tuyết nào!', reaction: 'Người tuyết có mũi cà rốt đáng yêu quá!' },
        { id: 'scarf', icon: '🧣', label: 'Quấn khăn ấm', foley: 'sparkle', speak: 'Bé quấn chiếc khăn len đỏ giữ ấm cổ cho bạn nhé!', reaction: 'Chiếc khăn len ấm áp thật nổi bật!' },
        { id: 'hat', icon: '🎩', label: 'Đội mũ mùa đông', foley: 'bellChime', speak: 'Đội thêm chiếc mũ xinh xắn lên đầu người tuyết nào!', reaction: 'Người tuyết bảnh bao quá đi mất!' },
        { id: 'magic', icon: '❄️', label: 'Gọi tuyết lấp lánh', foley: 'sparkle', speak: 'Chạm gọi bông tuyết rơi lung linh chúc mừng người tuyết nhé!', reaction: 'Người tuyết mỉm cười vẫy tay chào bé yêu!' },
      ],
    },
    winter_tree: {
      bg: 'linear-gradient(180deg,#1E3A8A 0%,#3B82F6 68%,#F8FAFC 68%,#E2E8F0 100%)',
      dark: true,
      mode: 'build',
      particles: '❄️',
      baseIcon: '🎄',
      titleScene: 'Cây Thông Mùa Đông',
      steps: [
        { id: 'balls', icon: '🔴', label: 'Treo quả châu', foley: 'pop', speak: 'Bé treo những quả châu đỏ rực rỡ lên cây thông nhé!', reaction: 'Những quả châu lấp lánh xinh quá!' },
        { id: 'ribbon', icon: '🎀', label: 'Quấn dải nơ', foley: 'pop', speak: 'Treo thêm chiếc nơ hồng xinh xắn quanh cành thông nào!', reaction: 'Cây thông được quấn nơ thật duyên dáng!' },
        { id: 'lights', icon: '💡', label: 'Bật dây đèn', foley: 'switchClick', speak: 'Bấm bật dây đèn vàng nhấp nháy lung linh nhé!', reaction: 'Ánh đèn vàng tỏa sáng ấm áp cả khu rừng!' },
        { id: 'gift', icon: '🎁', label: 'Đặt hộp quà', foley: 'bellChime', speak: 'Đặt những hộp quà bất ngờ dưới gốc cây thông nào!', reaction: 'Ôi nhiều quà đẹp quá bé ơi!' },
        { id: 'star', icon: '🌟', label: 'Gắn sao đỉnh cây', foley: 'sparkle', speak: 'Bé đặt ngôi sao vàng rực rỡ lên đỉnh cây thông nhé!', reaction: 'Cây thông sáng lung linh tuyệt đẹp! Bé khéo tay quá!' },
      ],
    },
    mars_rocket: {
      bg: 'linear-gradient(180deg,#0F172A 0%,#1E1B4B 68%,#7C2D12 68%,#9A3412 100%)',
      dark: true,
      mode: 'rocket',
      particles: '✨',
      baseIcon: '🚀',
      titleScene: 'Bệ Phóng Tên Lửa Sao Hỏa',
      steps: [
        { id: 'body', icon: '🛠️', label: 'Lắp thân tên lửa', foley: 'gearTick', speak: 'Bé chạm lắp thân tên lửa siêu khỏe lên bệ phóng nhé!', reaction: 'Thân tên lửa đứng hiên ngang sẵn sàng!' },
        { id: 'wing', icon: '🪽', label: 'Gắn cánh cân bằng', foley: 'pop', speak: 'Gắn hai cánh tên lửa giúp bay thật êm nào!', reaction: 'Cánh tên lửa khớp chuẩn xác luôn!' },
        { id: 'fuel', icon: '⭐', label: 'Nạp năng lượng sao', foley: 'sparkle', speak: 'Bé nạp năng lượng ngôi sao lấp lánh vào bình chứa nhé!', reaction: 'Năng lượng đầy ắp 100% rồi!' },
        { id: 'helmet', icon: '🧑‍🚀', label: 'Mời phi hành gia', foley: 'bellChime', speak: 'Chạm mời bạn phi hành gia nhí bước vào khoang lái nào!', reaction: 'Phi hành gia đã thắt dây an toàn!' },
        { id: 'launch', icon: '🔥', label: '3-2-1 Phóng tên lửa!', foley: 'rocketWhoosh', speak: 'Ba, hai, một! Bé nhấn nút phóng tên lửa bay lên Sao Hỏa nhé!', reaction: 'Vùuu! Tên lửa bay vút lên vũ trụ tuyệt vời!' },
      ],
    },
    space_station: {
      bg: 'linear-gradient(180deg,#020617 0%,#1E1B4B 55%,#312E81 100%)',
      dark: true,
      mode: 'constellation',
      particles: '✨',
      baseIcon: '🛸',
      titleScene: 'Trạm Vũ Trụ Không Trọng Lực',
      steps: [
        { id: 'p1', icon: '🪐', label: 'Chạm Sao Thổ', x: 20, y: 28, foley: 'bellChime', speak: 'Bé chạm hành tinh Sao Thổ có vòng tròn quay đẹp mắt nhé!', reaction: 'Sao Thổ xoay vòng phát sáng lung linh!' },
        { id: 'p2', icon: '🛰️', label: 'Bật Vệ Tinh', x: 75, y: 24, foley: 'switchClick', speak: 'Chạm bật cánh pin mặt trời của Vệ Tinh nào!', reaction: 'Vệ Tinh mở cánh gửi tín hiệu bíp bíp!' },
        { id: 'p3', icon: '🧑‍🚀', label: 'Phi Hành Gia bay', x: 48, y: 50, foley: 'pop', speak: 'Chạm bạn Phi Hành Gia xem bạn nhào lộn không trọng lực nhé!', reaction: 'Hihi! Bạn Phi Hành Gia bay lơ lửng thích quá!' },
        { id: 'p4', icon: '☄️', label: 'Đuổi Sao Chổi', x: 24, y: 74, foley: 'rocketWhoosh', speak: 'Bắt lấy ngôi sao chổi phát sáng rực rỡ nào!', reaction: 'Sao chổi kéo dải bụi vàng đẹp tuyệt!' },
        { id: 'p5', icon: '🌍', label: 'Vẫy chào Trái Đất', x: 78, y: 72, foley: 'sparkle', speak: 'Bé chạm vẫy chào Trái Đất xanh thân yêu của chúng mình nhé!', reaction: 'Trái Đất xanh tươi đẹp quá! Bé giỏi xuất sắc!' },
      ],
    },
    star_sky: {
      bg: 'linear-gradient(180deg,#020617 0%,#0F172A 55%,#1E293B 100%)',
      dark: true,
      mode: 'constellation',
      particles: '🌟',
      baseIcon: '🌙',
      titleScene: 'Bầu Trời Chòm Sao Băng',
      steps: [
        { id: 's1', icon: '⭐', label: 'Sao số 1', x: 18, y: 62, foley: 'pentatonic', speak: 'Bé chạm thắp sáng ngôi sao số một trên bầu trời đêm nhé!', reaction: 'Ngôi sao đầu tiên sáng rực rỡ!' },
        { id: 's2', icon: '⭐', label: 'Sao số 2', x: 35, y: 30, foley: 'pentatonic', speak: 'Nối tiếp tới ngôi sao số hai phát sáng nào!', reaction: 'Một tia sáng vàng nối liền hai ngôi sao!' },
        { id: 's3', icon: '⭐', label: 'Sao số 3', x: 52, y: 56, foley: 'pentatonic', speak: 'Chạm ngôi sao số ba ở giữa bầu trời nhé!', reaction: 'Chòm sao bắt đầu hiện hình đẹp quá!' },
        { id: 's4', icon: '⭐', label: 'Sao số 4', x: 70, y: 26, foley: 'pentatonic', speak: 'Nối tiếp ngôi sao số bốn lấp lánh nào!', reaction: 'Lung linh như dải ngân hà luôn!' },
        { id: 's5', icon: '🌙', label: 'Chạm Trăng Khuyết', x: 84, y: 60, foley: 'sparkle', speak: 'Chạm chị Hằng Trăng Khuyết hoàn thành chòm sao kỳ diệu nhé!', reaction: 'Tuyệt vời! Bầu trời đêm rực rỡ chòm sao của bé!' },
      ],
    },
  },

  pok_dino_nature: {
    dino_hatch: {
      bg: 'linear-gradient(180deg,#FEF3C7 0%,#DCFCE7 60%,#86EFAC 100%)',
      sceneTitle: 'Thung Lũng Trứng Khủng Long',
      steps: [
        { id: 'warm', icon: '☀️', label: 'Sưởi ấm ổ trứng', foley: 'bellChime', speak: 'Bé chạm ông mặt trời sưởi ấm cho quả trứng khủng long nhé!', reaction: 'Ổ trứng ấm áp bắt đầu rung rinh rồi!' },
        { id: 'tap1', icon: '🥚', label: 'Gõ nhẹ vỏ trứng', foley: 'eggCrack', speak: 'Cốc cốc! Bé gõ nhẹ lên quả trứng nghe tiếng khủng long con nào!', reaction: 'Rắc! Quả trứng nứt một đường nhỏ rồi kìa!' },
        { id: 'hatch', icon: '🦖', label: 'Đón khủng long nở', foley: 'sparkle', speak: 'Gõ thêm một cái nữa đón bé khủng long xanh chui ra nhé!', reaction: 'Òa! Bé khủng long xanh dễ thương chui ra vẫy đuôi!' },
        { id: 'feed', icon: '🌿', label: 'Cho ăn lá xanh', foley: 'pop', speak: 'Bé hái lá non xanh mướt cho khủng long con ăn nhé!', reaction: 'Nham nham! Bé khủng long ăn ngon lành và lớn nhanh!' },
        { id: 'play', icon: '🌋', label: 'Khám phá núi lửa vui', foley: 'sparkle', speak: 'Chạm ngọn núi lửa phun bong bóng hoa chúc mừng bé khủng long nào!', reaction: 'Hoan hô! Khủng long con yêu bé lắm luôn!' },
      ],
    },
    meadow_bugs: {
      bg: 'linear-gradient(180deg,#E0F2FE 0%,#ECFDF5 55%,#BBF7D0 100%)',
      sceneTitle: 'Khu Vườn Bọ Rùa & Bướm Xinh',
      steps: [
        { id: 'dew', icon: '💧', label: 'Tưới giọt sương', foley: 'splash', speak: 'Bé tưới giọt sương mai đánh thức nụ hoa nhỏ nhé!', reaction: 'Tí tách! Nụ hoa uống nước tươi tắn quá!' },
        { id: 'bloom', icon: '🌺', label: 'Nở bông hoa lớn', foley: 'pop', speak: 'Chạm nụ hoa để cánh hoa bung nở thơm ngát nào!', reaction: 'Bông hoa đỏ hồng nở xòe tuyệt đẹp!' },
        { id: 'ladybug', icon: '🐞', label: 'Gặp bạn Bọ Rùa', foley: 'bellChime', speak: 'Kìa bạn Bọ Rùa chấm đen, bé chạm chào bạn nhé!', reaction: 'Bọ Rùa bò quanh cánh hoa cười tít mắt!' },
        { id: 'bee', icon: '🐝', label: 'Ong vàng lấy mật', foley: 'pop', speak: 'Chạm bạn Ong Vàng bay tới hút mật ngọt nào!', reaction: 'Vo ve! Bạn Ong chăm chỉ cảm ơn bông hoa!' },
        { id: 'butterfly', icon: '🦋', label: 'Đàn bướm tung cánh', foley: 'sparkle', speak: 'Chạm gọi đàn bướm rực rỡ bay múa khắp khu vườn nhé!', reaction: 'Khu vườn mùa xuân sống động quá bé ơi!' },
      ],
    },
    frog_pond: {
      bg: 'linear-gradient(180deg,#DBEAFE 0%,#93C5FD 55%,#38BDF8 100%)',
      sceneTitle: 'Ao Sen Chú Ếch & Cá Vàng',
      steps: [
        { id: 'ripple', icon: '💧', label: 'Chạm gợn sóng nước', foley: 'splash', speak: 'Bé chạm mặt ao xanh tạo vòng sóng nước lăn tăn nhé!', reaction: 'Tõm! Vòng nước tròn lan rộng thật mát mắt!' },
        { id: 'pad1', icon: '🪷', label: 'Ếch nhảy lá sen 1', foley: 'pop', speak: 'Chạm lá sen hồng giúp chú Ếch Xanh nhảy qua nào!', reaction: 'Ộp ộp! Chú Ếch nhảy phóc lên lá sen thật gọn!' },
        { id: 'frog', icon: '🐸', label: 'Nghe Ếch hát vui', foley: 'bellChime', speak: 'Bé chạm chú Ếch Xanh nghe bạn hát bài ca ao sen nhé!', reaction: 'Ộp ộp ộp! Tiếng ếch hòa nhịp thật vui tai!' },
        { id: 'fish', icon: '🐠', label: 'Cho Cá Vàng ăn', foley: 'splash', speak: 'Thả hạt thức ăn gọi đàn Cá Vàng bơi tới nào!', reaction: 'Đàn Cá Vàng tung tăng vẫy đuôi lấp lánh!' },
        { id: 'duck', icon: '🦆', label: 'Vịt con bơi cùng', foley: 'sparkle', speak: 'Chạm gọi bạn Vịt Con bơi sang chơi cùng cả ao sen nhé!', reaction: 'Quạc quạc! Cả ao sen vui rộn ràng khen bé!' },
      ],
    },
    turtle_island: {
      bg: 'linear-gradient(180deg,#BAE6FD 0%,#38BDF8 58%,#FDE68A 58%,#FCD34D 100%)',
      sceneTitle: 'Đảo Rùa Biển & Vỏ Sò Ngũ Sắc',
      steps: [
        { id: 'dig', icon: '🏖️', label: 'Xới cát tìm sò', foley: 'sizzle', speak: 'Bé chạm xới cát vàng mịn trên bãi biển xem có gì ẩn nhé!', reaction: 'Ồ! Có chiếc vỏ sò lấp lánh dưới cát!' },
        { id: 'shell', icon: '🐚', label: 'Nhặt vỏ sò ngũ sắc', foley: 'bellChime', speak: 'Chạm nhặt chiếc vỏ sò xinh đưa lên tai nghe tiếng sóng nào!', reaction: 'Ào ào! Tiếng sóng biển rì rào thật êm!' },
        { id: 'crab', icon: '🦀', label: 'Chào bạn Cua Đỏ', foley: 'pop', speak: 'Chạm chào bạn Cua Đỏ đang đi ngang trên cát nhé!', reaction: 'Bạn Cua Đỏ giơ càng vẫy chào bé thật dễ thương!' },
        { id: 'turtle', icon: '🐢', label: 'Đưa Rùa Con ra biển', foley: 'splash', speak: 'Mình cổ vũ chú Rùa Biển Con bơi về làn nước xanh mát nào!', reaction: 'Rùa Con vẫy chân bơi ra sóng xanh vui vẻ!' },
        { id: 'gull', icon: '🌴', label: 'Vẫy chào hòn đảo', foley: 'sparkle', speak: 'Chạm hàng dừa xanh vẫy chào hòn đảo bình yên nhé!', reaction: 'Hòn đảo biển xanh cảm ơn bé yêu thiên nhiên!' },
      ],
    },
    happy_farm: {
      bg: 'linear-gradient(180deg,#FEF9C3 0%,#DCFCE7 60%,#86EFAC 100%)',
      sceneTitle: 'Nông Trại Sáng Sớm Vui Vẻ',
      steps: [
        { id: 'rooster', icon: '🐓', label: 'Gà trống gáy sáng', foley: 'horn', speak: 'Ò ó o! Bé chạm chú Gà Trống đánh thức nông trại nhé!', reaction: 'Ò ó o! Cả nông trại tỉnh giấc đón bình minh!' },
        { id: 'cow', icon: '🐄', label: 'Cho Bò ăn cỏ non', foley: 'pop', speak: 'Đưa bó cỏ xanh mướt cho bạn Bò Sữa ăn nào!', reaction: 'Ùm bò! Bò Sữa ăn ngon lành cho thật nhiều sữa!' },
        { id: 'egg', icon: '🥚', label: 'Nhặt trứng gà tươi', foley: 'eggCrack', speak: 'Bé chạm vào ổ rơm thu hoạch trứng gà sạch nhé!', reaction: 'Được giỏ trứng tròn xinh xắn quá!' },
        { id: 'water', icon: '🥕', label: 'Tưới vườn cà rốt', foley: 'splash', speak: 'Tưới nước mát cho luống rau củ lớn nhanh nào!', reaction: 'Luống cà rốt xanh mơn mởn luôn!' },
        { id: 'barn', icon: '🚜', label: 'Lái máy cày thu hoạch', foley: 'sparkle', speak: 'Chạm xe máy cày chở đầy nông sản về kho nhé!', reaction: 'Hoan hô bác nông dân nhí chăm chỉ nhất nhà!' },
      ],
    },
  },
};

/* -------------------- Runner Class -------------------- */
export class PokPokPlayroomRunner {
  constructor(container, config) {
    this.container = container;
    this.game = config.game;
    this.topic = config.topic;
    this.child = config.child || { name: 'Bé yêu', age: 4 };
    this.onExit = config.onExit;
    this.onComplete = config.onComplete;

    this.startedAt = Date.now();
    this.playId = makePlayId();
    this.destroyed = false;
    this.timers = new Set();
    this.cleanups = [];
    this.foley = new PokFoley();
    this._currentSpeak = '';
    this._promptSyncSeq = 0;
    this._idleTimer = null;
    this._stepIdx = 0;
    this._finishing = false;
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.destroyed) fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  _on(el, ev, fn, opts) {
    if (!el) return;
    el.addEventListener(ev, fn, opts);
    this.cleanups.push(() => el.removeEventListener(ev, fn, opts));
  }

  _clearIdleHint() {
    if (this._idleTimer) {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    }
    this.container?.querySelectorAll('.pok-hint-pulse').forEach((el) => el.classList.remove('pok-hint-pulse'));
  }

  _armIdleHint(selectorFn) {
    this._clearIdleHint();
    this._idleTimer = setTimeout(() => {
      if (this.destroyed || this._finishing) return;
      const target = typeof selectorFn === 'function' ? selectorFn() : this.container?.querySelector(selectorFn);
      if (target) target.classList.add('pok-hint-pulse');
    }, 6000);
  }

  destroy() {
    this.destroyed = true;
    this._clearIdleHint();
    this.timers.forEach((id) => clearTimeout(id));
    this.timers.clear();
    this.cleanups.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
    this.cleanups = [];
    this.foley.dispose();
    sound.setSpeechStateListener(null);
    sound.stopSpeech();
  }

  _renderShell(innerHtml) {
    this.container.innerHTML = `
      <div class="container game-shell pok-shell anim-pop">
        <div class="game-top-bar">
          <button type="button" class="btn btn-ghost btn-sm" id="pok-exit-btn">← Quay lại</button>
          <div class="game-title-pill">${escapeHtml(this.game.title)}</div>
          <span class="score-pill-big" id="pok-score-pill">⭐ 0/5</span>
        </div>
        <div class="game-board touch-board pok-board">
          <div class="audio-sync-veil" aria-live="polite"><span class="audio-sync-pill">🎙️ Cô Trang đang mở hộp đồ chơi...</span></div>
          <div class="prompt-bar touch-prompt-bar">
            <div class="prompt-mascot">${renderTeacherSvg(54)}</div>
            <div class="prompt-text" id="pok-prompt-text">Chào ${escapeHtml(this.child.name)}! Mình cùng khám phá nhé!</div>
            <div class="prompt-actions">
              <button type="button" class="icon-btn-big" id="pok-replay-voice" title="Nghe lại Cô Trang" aria-label="Nghe lại">🔊</button>
            </div>
          </div>
          <div id="pok-arena" class="pok-arena">${innerHtml}</div>
          <div id="pok-feedback" class="feedback-banner pok-reaction"></div>
        </div>
      </div>
    `;

    this._on(this.container.querySelector('#pok-exit-btn'), 'click', () => {
      this.foley.play('pop', 0);
      this.destroy();
      this.onExit();
    });
    const replayBtn = this.container.querySelector('#pok-replay-voice');
    this._on(replayBtn, 'click', () => {
      sound.unlockFromGesture();
      this.foley.unlock();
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
    const mySeq = ++this._promptSyncSeq;
    const el = this.container.querySelector('#pok-prompt-text');
    const board = this.container.querySelector('.pok-board');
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
    return sound.prepareSpeech(speak, { maxWaitMs: 1600 }).then((prepState) => {
      if (this.destroyed || mySeq !== this._promptSyncSeq) return;
      board?.classList.remove('is-audio-syncing');
      if (prepState === 'cancelled') return;
      sound.speakScript(speak, { gentle: false, interrupt: prepState !== 'timeout' });
    });
  }

  _setScore(doneCount, total = 5) {
    const el = this.container.querySelector('#pok-score-pill');
    if (el) el.textContent = `⭐ ${doneCount}/${total}`;
  }

  _setReaction(msg) {
    const el = this.container.querySelector('#pok-feedback');
    if (!el) return;
    if (!msg) {
      el.className = 'feedback-banner pok-reaction';
      el.textContent = '';
      return;
    }
    el.className = 'feedback-banner visible ok pok-reaction';
    el.textContent = stripLangTags(msg);
  }

  _spawnBurst(anchorEl, emoji = '✨') {
    const stage = this.container.querySelector('.pok-stage') || this.container.querySelector('#pok-arena');
    if (!stage) return;
    const sRect = stage.getBoundingClientRect();
    let cx = sRect.width / 2;
    let cy = sRect.height / 2;
    if (anchorEl && anchorEl.getBoundingClientRect) {
      const r = anchorEl.getBoundingClientRect();
      cx = r.left - sRect.left + r.width / 2;
      cy = r.top - sRect.top + r.height / 2;
    }
    for (let i = 0; i < 4; i++) {
      const span = document.createElement('span');
      span.className = 'pok-float-particle';
      span.textContent = i === 0 ? emoji : ['✨', '⭐', '💫', '🌸'][i % 4];
      span.style.left = `${Math.max(16, Math.min(sRect.width - 24, cx + (Math.random() - 0.5) * 60))}px`;
      span.style.top = `${Math.max(16, Math.min(sRect.height - 24, cy + (Math.random() - 0.5) * 30))}px`;
      stage.appendChild(span);
      this._later(() => span.remove(), 950);
    }
  }

  _completePlayroom() {
    if (this._finishing || this.destroyed) return;
    this._finishing = true;
    this._clearIdleHint();
    this._setScore(5, 5);
    sound.playCorrect();
    confetti.burst(72);
    const durationSec = Math.max(5, Math.round((Date.now() - this.startedAt) / 1000));
    const praise = sound.pickReadyPraise();
    let done = false;
    const finish = () => {
      if (done || this.destroyed) return;
      done = true;
      this.destroy();
      this.onComplete({
        playId: this.playId,
        score: 5,
        total: 5,
        firstTryCorrect: 5,
        durationSec,
      });
    };
    this._later(finish, 3400);
    Promise.resolve(sound.speakPraise(praise))
      .catch(() => {})
      .finally(() => this._later(finish, 750));
  }

  start() {
    const kind = this.game.kind;
    const packKey = this.game.params?.pack;
    const packMap = POK_PACKS[kind] || POK_PACKS.pok_cooking;
    const pack = packMap[packKey] || Object.values(packMap)[0];

    if (kind === 'pok_cooking') return this._runCooking(pack);
    if (kind === 'pok_busyboard') return this._runBusyBoard(pack);
    if (kind === 'pok_town') return this._runTown(pack);
    if (kind === 'pok_musicbox') return this._runMusicBox(pack);
    if (kind === 'pok_winter_space') return this._runWinterSpace(pack);
    return this._runDinoNature(pack);
  }

  /* ==================== ENGINE 1: POK COOKING ==================== */
  _runCooking(pack) {
    const steps = pack.steps;
    this._renderShell(`
      <div class="pok-stage pok-kitchen" style="background:${pack.bg};">
        <div class="pok-step-dots" id="pok-dots">
          ${steps.map((_, i) => `<span class="pok-dot" data-dot="${i}">${i + 1}</span>`).join('')}
        </div>
        <div class="pok-kitchen-scene">
          <button type="button" class="pok-guest-box" id="pok-guest-btn" aria-label="${escapeHtml(pack.guestName)}">
            <span class="pok-guest-emoji" id="pok-guest-emoji">${pack.guest}</span>
            <span class="pok-guest-tag" id="pok-guest-tag">${escapeHtml(pack.guestName)} đang chờ</span>
          </button>
          <button type="button" class="pok-vessel-box" id="pok-vessel-btn" aria-label="${escapeHtml(pack.vesselName)}">
            <div class="pok-steam-wrap" id="pok-steam"></div>
            <div class="pok-vessel-items" id="pok-vessel-items"></div>
            <span class="pok-vessel-emoji">${pack.vessel}</span>
            <span class="pok-vessel-label">${escapeHtml(pack.vesselName)}</span>
          </button>
        </div>
        <div class="pok-tray" id="pok-tray">
          ${steps
            .map(
              (st, idx) => `
            <button type="button" class="pok-toy-btn" data-step="${idx}">
              <span class="pok-toy-icon">${st.icon}</span>
              <span class="pok-toy-lbl">${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    `);

    const itemsWrap = this.container.querySelector('#pok-vessel-items');
    const steamEl = this.container.querySelector('#pok-steam');
    const vesselBtn = this.container.querySelector('#pok-vessel-btn');
    const guestBtn = this.container.querySelector('#pok-guest-btn');
    const guestTag = this.container.querySelector('#pok-guest-tag');
    const btns = Array.from(this.container.querySelectorAll('[data-step]'));

    // Open-ended tactile delight on vessel & guest anytime!
    this._on(vesselBtn, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      this.foley.play('splash', this._stepIdx);
      vesselBtn.classList.remove('pok-bounce');
      void vesselBtn.offsetWidth;
      vesselBtn.classList.add('pok-bounce');
      this._spawnBurst(vesselBtn, '🫧');
    });
    this._on(guestBtn, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      this.foley.play('pop', 4);
      guestBtn.classList.remove('pok-bounce');
      void guestBtn.offsetWidth;
      guestBtn.classList.add('pok-bounce');
      this._spawnBurst(guestBtn, '💖');
    });

    const announceStep = () => {
      if (this._stepIdx >= steps.length) return this._completePlayroom();
      const st = steps[this._stepIdx];
      btns.forEach((b, i) => {
        b.classList.toggle('is-next', i === this._stepIdx);
        b.classList.toggle('is-done', i < this._stepIdx);
      });
      this.container.querySelectorAll('[data-dot]').forEach((d, i) => {
        d.classList.toggle('is-done', i < this._stepIdx);
        d.classList.toggle('is-now', i === this._stepIdx);
      });
      this._setScore(this._stepIdx, steps.length);
      this._setPrompt(`Bước ${this._stepIdx + 1}/5: ${st.label}`, st.speak);
      this._armIdleHint(() => btns[this._stepIdx]);
    };

    btns.forEach((btn, idx) => {
      this._on(btn, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        this.foley.unlock();
        if (this._finishing) return;
        const st = steps[idx];
        this.foley.play(st.foley, idx);
        btn.classList.remove('pok-bounce');
        void btn.offsetWidth;
        btn.classList.add('pok-bounce');
        this._spawnBurst(btn, st.icon);

        if (idx === this._stepIdx) {
          this._clearIdleHint();
          const chip = document.createElement('span');
          chip.className = 'pok-in-pot';
          chip.textContent = st.icon;
          itemsWrap?.appendChild(chip);
          if (idx >= 2 && steamEl) {
            steamEl.innerHTML = '<span>💨</span><span>✨</span><span>💨</span>';
            vesselBtn?.classList.add('is-cooking');
          }
          if (idx === steps.length - 1 && guestTag) {
            guestTag.textContent = pack.guestJoy;
            guestBtn?.classList.add('is-happy');
          }
          this._setReaction(`✨ ${st.reaction}`);
          this._stepIdx += 1;
          this._later(() => announceStep(), idx === steps.length - 1 ? 600 : 850);
        } else {
          // Montessori gentle discovery — never punish!
          const cur = steps[this._stepIdx];
          this._setReaction(`💡 Mình chạm "${cur.label}" (${cur.icon}) trước để món ăn thật ngon nha!`);
          btns[this._stepIdx]?.classList.add('pok-hint-pulse');
        }
      });
    });

    announceStep();
  }

  /* ==================== ENGINE 2: POK BUSY BOARD (STEM) ==================== */
  _runBusyBoard(pack) {
    const steps = pack.steps;
    this._renderShell(`
      <div class="pok-stage pok-busyboard" style="background:${pack.bg};">
        <div class="pok-board-screws"><span>🔩</span><strong>${escapeHtml(pack.boardTitle)}</strong><span>🔩</span></div>
        <div class="pok-step-dots">
          ${steps.map((_, i) => `<span class="pok-dot" data-dot="${i}">${i + 1}</span>`).join('')}
        </div>
        <div class="pok-busy-hero" id="pok-busy-hero">
          <span class="pok-busy-center-icon" id="pok-busy-center">${pack.centerIcon}</span>
          <div class="pok-busy-leds" id="pok-busy-leds">
            ${steps.map((_, i) => `<span class="pok-led" data-led="${i}"></span>`).join('')}
          </div>
        </div>
        <div class="pok-gadget-grid">
          ${steps
            .map(
              (st, idx) => `
            <button type="button" class="pok-gadget-card" data-gadget="${idx}">
              <span class="pok-gadget-switch"><span class="pok-switch-knob"></span></span>
              <span class="pok-gadget-icon">${st.icon}</span>
              <span class="pok-gadget-lbl">${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    `);

    const cards = Array.from(this.container.querySelectorAll('[data-gadget]'));
    const centerEl = this.container.querySelector('#pok-busy-center');
    const heroBox = this.container.querySelector('#pok-busy-hero');

    this._on(heroBox, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      this.foley.play('gearTick', this._stepIdx);
      centerEl?.classList.remove('pok-spin-once');
      void centerEl?.offsetWidth;
      centerEl?.classList.add('pok-spin-once');
      this._spawnBurst(heroBox, '✨');
    });

    const announceStep = () => {
      if (this._stepIdx >= steps.length) return this._completePlayroom();
      const st = steps[this._stepIdx];
      cards.forEach((c, i) => {
        c.classList.toggle('is-next', i === this._stepIdx);
        c.classList.toggle('is-on', i < this._stepIdx);
      });
      this.container.querySelectorAll('[data-led]').forEach((l, i) => l.classList.toggle('is-lit', i < this._stepIdx));
      this.container.querySelectorAll('[data-dot]').forEach((d, i) => {
        d.classList.toggle('is-done', i < this._stepIdx);
        d.classList.toggle('is-now', i === this._stepIdx);
      });
      this._setScore(this._stepIdx, steps.length);
      this._setPrompt(`Khám phá ${this._stepIdx + 1}/5: ${st.label}`, st.speak);
      this._armIdleHint(() => cards[this._stepIdx]);
    };

    cards.forEach((card, idx) => {
      this._on(card, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        this.foley.unlock();
        if (this._finishing) return;
        const st = steps[idx];
        this.foley.play(st.foley, idx);
        card.classList.remove('pok-bounce');
        void card.offsetWidth;
        card.classList.add('pok-bounce');
        this._spawnBurst(card, st.icon);

        if (idx === this._stepIdx) {
          this._clearIdleHint();
          card.classList.add('is-on');
          centerEl?.classList.add('pok-spin-active');
          this._setReaction(`⚙️ ${st.reaction}`);
          this._stepIdx += 1;
          this._later(() => announceStep(), 750);
        } else {
          const cur = steps[this._stepIdx];
          this._setReaction(`✨ Vui quá! Bây giờ bé thử bật "${cur.label}" (${cur.icon}) xem nhé!`);
          cards[this._stepIdx]?.classList.add('pok-hint-pulse');
        }
      });
    });

    announceStep();
  }

  /* ==================== ENGINE 3: POK TOWN & VEHICLES ==================== */
  _runTown(pack) {
    const steps = pack.steps;
    let isNight = false;
    this._renderShell(`
      <div class="pok-stage pok-town" id="pok-town-stage" style="background:${pack.bgDay};">
        <div class="pok-town-sky-bar">
          <div class="pok-step-dots">
            ${steps.map((_, i) => `<span class="pok-dot" data-dot="${i}">${i + 1}</span>`).join('')}
          </div>
          <button type="button" class="pok-sky-toggle" id="pok-sky-btn" title="Đổi Ngày / Đêm">☀️ Ban ngày</button>
        </div>
        <div class="pok-town-track">
          <div class="pok-town-scenery"><span>🏡</span><span>🌳</span><span>🏫</span><span>🌳</span><span>🎪</span></div>
          <div class="pok-road">
            <button type="button" class="pok-vehicle" id="pok-vehicle-btn" style="left:6%;" aria-label="${escapeHtml(pack.vehicleName)}">
              <span class="pok-vehicle-emoji">${pack.vehicle}</span>
            </button>
          </div>
        </div>
        <div class="pok-tray">
          ${steps
            .map(
              (st, idx) => `
            <button type="button" class="pok-toy-btn" data-tstep="${idx}">
              <span class="pok-toy-icon">${st.icon}</span>
              <span class="pok-toy-lbl">${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    `);

    const stage = this.container.querySelector('#pok-town-stage');
    const skyBtn = this.container.querySelector('#pok-sky-btn');
    const vehBtn = this.container.querySelector('#pok-vehicle-btn');
    const btns = Array.from(this.container.querySelectorAll('[data-tstep]'));

    const applySky = () => {
      if (!stage || !skyBtn) return;
      stage.style.background = isNight ? pack.bgNight : pack.bgDay;
      stage.classList.toggle('is-night', isNight);
      skyBtn.textContent = isNight ? '🌙 Ban đêm' : '☀️ Ban ngày';
    };

    this._on(skyBtn, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      isNight = !isNight;
      applySky();
      this.foley.play('sparkle', 0);
      this._spawnBurst(skyBtn, isNight ? '🌙' : '☀️');
    });

    this._on(vehBtn, 'pointerdown', (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      this.foley.play('horn', 0);
      vehBtn.classList.remove('pok-bounce');
      void vehBtn.offsetWidth;
      vehBtn.classList.add('pok-bounce');
      this._spawnBurst(vehBtn, '💨');
    });

    const announceStep = () => {
      if (this._stepIdx >= steps.length) return this._completePlayroom();
      const st = steps[this._stepIdx];
      btns.forEach((b, i) => {
        b.classList.toggle('is-next', i === this._stepIdx);
        b.classList.toggle('is-done', i < this._stepIdx);
      });
      this.container.querySelectorAll('[data-dot]').forEach((d, i) => {
        d.classList.toggle('is-done', i < this._stepIdx);
        d.classList.toggle('is-now', i === this._stepIdx);
      });
      if (vehBtn) vehBtn.style.left = `${6 + this._stepIdx * 18}%`;
      this._setScore(this._stepIdx, steps.length);
      this._setPrompt(`Trạm ${this._stepIdx + 1}/5: ${st.label}`, st.speak);
      this._armIdleHint(() => btns[this._stepIdx]);
    };

    btns.forEach((btn, idx) => {
      this._on(btn, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        this.foley.unlock();
        if (this._finishing) return;
        const st = steps[idx];
        this.foley.play(st.foley, idx);
        this._spawnBurst(btn, st.icon);
        if (st.id === 'moon') {
          isNight = true;
          applySky();
        } else if (st.id === 'sun') {
          isNight = false;
          applySky();
        }
        if (idx === this._stepIdx) {
          this._clearIdleHint();
          if (vehBtn) vehBtn.style.left = `${6 + (idx + 1) * 17}%`;
          this._setReaction(`🚦 ${st.reaction}`);
          this._stepIdx += 1;
          this._later(() => announceStep(), 820);
        } else {
          const cur = steps[this._stepIdx];
          this._setReaction(`🚌 Tiếp theo mình chạm "${cur.label}" (${cur.icon}) cho xe chạy nhé!`);
          btns[this._stepIdx]?.classList.add('pok-hint-pulse');
        }
      });
    });

    announceStep();
  }

  /* ==================== ENGINE 4: POK MUSIC BOX (PENTATONIC) ==================== */
  _runMusicBox(pack) {
    const steps = pack.steps;
    this._renderShell(`
      <div class="pok-stage pok-music ${pack.dark ? 'is-dark' : ''}" style="background:${pack.bg};">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;width:100%;">
          <span class="pill pill-sun" style="font-size:0.8rem;">🎵 ${escapeHtml(pack.instrument)}</span>
          <div class="pok-step-dots">
            ${steps.map((_, i) => `<span class="pok-dot" data-dot="${i}">${i + 1}</span>`).join('')}
          </div>
        </div>
        <p style="font-size:0.85rem;font-weight:800;margin:6px 0 10px;opacity:0.86;">
          🎹 Bé có thể chạm tự do phím nào cũng hay — rồi gõ phím đang phát sáng để hoàn thành bản nhạc!
        </p>
        <div class="pok-music-grid">
          ${pack.pads
            .map(
              (p, i) => `
            <button type="button" class="pok-note-pad" data-pad="${i}" style="--pad-color:${p.color};">
              <span class="pok-note-icon">${p.icon}</span>
              <span class="pok-note-lbl">${escapeHtml(p.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    `);

    const pads = Array.from(this.container.querySelectorAll('[data-pad]'));

    const announceStep = () => {
      if (this._stepIdx >= steps.length) return this._completePlayroom();
      const st = steps[this._stepIdx];
      pads.forEach((p, i) => p.classList.toggle('is-next', i === st.target));
      this.container.querySelectorAll('[data-dot]').forEach((d, i) => {
        d.classList.toggle('is-done', i < this._stepIdx);
        d.classList.toggle('is-now', i === this._stepIdx);
      });
      this._setScore(this._stepIdx, steps.length);
      const padInfo = pack.pads[st.target];
      this._setPrompt(`Nốt ${this._stepIdx + 1}/5: Chạm ${padInfo.icon} ${padInfo.label}`, st.speak);
      this._armIdleHint(() => pads[st.target]);
    };

    pads.forEach((pad, idx) => {
      this._on(pad, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        this.foley.unlock();
        if (this._finishing) return;
        this.foley.play('pentatonic', idx);
        pad.classList.remove('pok-note-ring');
        void pad.offsetWidth;
        pad.classList.add('pok-note-ring');
        this._spawnBurst(pad, idx % 2 === 0 ? '🎵' : '🎶');

        const cur = steps[this._stepIdx];
        if (cur && idx === cur.target) {
          this._clearIdleHint();
          this._setReaction(`🎶 ${cur.reaction}`);
          this._stepIdx += 1;
          this._later(() => announceStep(), 680);
        } else if (cur) {
          this._setReaction(`🎵 Tiếng đàn hay quá! Chạm thêm phím phát sáng ${pack.pads[cur.target].icon} nhé!`);
        }
      });
    });

    announceStep();
  }

  /* ==================== ENGINE 5: POK WINTER & SPACE ==================== */
  _runWinterSpace(pack) {
    const steps = pack.steps;
    const isConstellation = pack.mode === 'constellation';
    const isRocket = pack.mode === 'rocket';

    const stageBody = isConstellation
      ? `
        <div class="pok-cosmos-canvas" id="pok-cosmos">
          <svg class="pok-const-svg" viewBox="0 0 100 100" preserveAspectRatio="none" id="pok-const-svg"></svg>
          ${steps
            .map(
              (st, idx) => `
            <button type="button" class="pok-star-node" data-wstep="${idx}" style="left:${st.x}%;top:${st.y}%;">
              <span class="pok-star-ico">${st.icon}</span>
              <span class="pok-star-lbl">${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      `
      : `
        <div class="pok-winter-hero" id="pok-w-hero">
          <div class="pok-hero-figure ${isRocket ? 'is-rocket' : ''}" id="pok-w-fig">
            <span class="pok-hero-base">${pack.baseIcon}</span>
            <div class="pok-hero-deco" id="pok-w-deco"></div>
          </div>
        </div>
        <div class="pok-tray">
          ${steps
            .map(
              (st, idx) => `
            <button type="button" class="pok-toy-btn" data-wstep="${idx}">
              <span class="pok-toy-icon">${st.icon}</span>
              <span class="pok-toy-lbl">${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      `;

    this._renderShell(`
      <div class="pok-stage pok-ws ${pack.dark ? 'is-dark' : ''}" style="background:${pack.bg};">
        <div class="pok-ambient-flakes" aria-hidden="true">
          ${Array.from({ length: 8 }, (_, k) => `<span style="left:${10 + k * 11}%;animation-delay:${k * 0.6}s;">${pack.particles}</span>`).join('')}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;position:relative;z-index:2;">
          <span class="pill pill-sky" style="font-size:0.8rem;">${pack.baseIcon} ${escapeHtml(pack.titleScene)}</span>
          <div class="pok-step-dots">
            ${steps.map((_, i) => `<span class="pok-dot" data-dot="${i}">${i + 1}</span>`).join('')}
          </div>
        </div>
        ${stageBody}
      </div>
    `);

    const btns = Array.from(this.container.querySelectorAll('[data-wstep]'));
    const decoWrap = this.container.querySelector('#pok-w-deco');
    const figEl = this.container.querySelector('#pok-w-fig');
    const svgEl = this.container.querySelector('#pok-const-svg');

    const drawConstellationLines = (count) => {
      if (!svgEl) return;
      let lines = '';
      for (let i = 0; i < count - 1; i++) {
        const a = steps[i];
        const b = steps[i + 1];
        lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#FDE047" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="2 1.2" />`;
      }
      svgEl.innerHTML = lines;
    };

    const announceStep = () => {
      if (this._stepIdx >= steps.length) return this._completePlayroom();
      const st = steps[this._stepIdx];
      btns.forEach((b, i) => {
        b.classList.toggle('is-next', i === this._stepIdx);
        b.classList.toggle('is-done', i < this._stepIdx);
      });
      this.container.querySelectorAll('[data-dot]').forEach((d, i) => {
        d.classList.toggle('is-done', i < this._stepIdx);
        d.classList.toggle('is-now', i === this._stepIdx);
      });
      this._setScore(this._stepIdx, steps.length);
      this._setPrompt(`Bước ${this._stepIdx + 1}/5: ${st.label}`, st.speak);
      this._armIdleHint(() => btns[this._stepIdx]);
    };

    btns.forEach((btn, idx) => {
      this._on(btn, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        this.foley.unlock();
        if (this._finishing) return;
        const st = steps[idx];
        this.foley.play(st.foley, idx);
        this._spawnBurst(btn, st.icon);

        if (idx === this._stepIdx) {
          this._clearIdleHint();
          if (decoWrap) {
            const sp = document.createElement('span');
            sp.className = 'pok-deco-chip';
            sp.textContent = st.icon;
            decoWrap.appendChild(sp);
          }
          if (isConstellation) drawConstellationLines(idx + 1);
          if (isRocket && idx === steps.length - 1 && figEl) {
            figEl.classList.add('is-launching');
          }
          this._setReaction(`✨ ${st.reaction}`);
          this._stepIdx += 1;
          this._later(() => announceStep(), isRocket && idx === steps.length - 1 ? 1050 : 760);
        } else {
          const cur = steps[this._stepIdx];
          this._setReaction(`🌟 Lấp lánh quá! Bây giờ bé chạm "${cur.label}" (${cur.icon}) nha!`);
          btns[this._stepIdx]?.classList.add('pok-hint-pulse');
        }
      });
    });

    announceStep();
  }

  /* ==================== ENGINE 6: POK DINO & NATURE DISCOVERY ==================== */
  _runDinoNature(pack) {
    const steps = pack.steps;
    this._renderShell(`
      <div class="pok-stage pok-nature" style="background:${pack.bg};">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
          <span class="pill pill-mint" style="font-size:0.8rem;">🌿 ${escapeHtml(pack.sceneTitle)}</span>
          <div class="pok-step-dots">
            ${steps.map((_, i) => `<span class="pok-dot" data-dot="${i}">${i + 1}</span>`).join('')}
          </div>
        </div>
        <div class="pok-nature-meadow" id="pok-meadow">
          ${steps
            .map(
              (st, idx) => `
            <button type="button" class="pok-nature-spot" data-nstep="${idx}">
              <span class="pok-spot-badge">${idx + 1}</span>
              <span class="pok-spot-icon">${st.icon}</span>
              <span class="pok-spot-lbl">${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>
    `);

    const spots = Array.from(this.container.querySelectorAll('[data-nstep]'));

    const announceStep = () => {
      if (this._stepIdx >= steps.length) return this._completePlayroom();
      const st = steps[this._stepIdx];
      spots.forEach((s, i) => {
        s.classList.toggle('is-next', i === this._stepIdx);
        s.classList.toggle('is-done', i < this._stepIdx);
      });
      this.container.querySelectorAll('[data-dot]').forEach((d, i) => {
        d.classList.toggle('is-done', i < this._stepIdx);
        d.classList.toggle('is-now', i === this._stepIdx);
      });
      this._setScore(this._stepIdx, steps.length);
      this._setPrompt(`Khám phá ${this._stepIdx + 1}/5: ${st.label}`, st.speak);
      this._armIdleHint(() => spots[this._stepIdx]);
    };

    spots.forEach((spot, idx) => {
      this._on(spot, 'pointerdown', (e) => {
        e.preventDefault();
        sound.unlockFromGesture();
        this.foley.unlock();
        if (this._finishing) return;
        const st = steps[idx];
        this.foley.play(st.foley, idx);
        spot.classList.remove('pok-bounce');
        void spot.offsetWidth;
        spot.classList.add('pok-bounce');
        this._spawnBurst(spot, st.icon);

        if (idx === this._stepIdx) {
          this._clearIdleHint();
          this._setReaction(`🌱 ${st.reaction}`);
          this._stepIdx += 1;
          this._later(() => announceStep(), 780);
        } else {
          const cur = steps[this._stepIdx];
          this._setReaction(`🌿 Đáng yêu quá! Tiếp theo bé chạm "${cur.label}" (${cur.icon}) nhé!`);
          spots[this._stepIdx]?.classList.add('pok-hint-pulse');
        }
      });
    });

    announceStep();
  }
}
