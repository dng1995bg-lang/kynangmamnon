/**
 * Custom Hand-Crafted SVG Illustration Library for Preschool Math (4-5yo).
 * Crisp vector mascots, fruits, shapes, size props, time scenes, clocks, flowers & Phiếu Bé Ngoan certificates.
 *
 * ARTWORK POLICY: Every mascot, pattern and ornament in this file is ORIGINAL SVG artwork drawn
 * from scratch. It is only *inspired by* the cheerful colour palettes and playful, rounded shape
 * language of popular kids' content. It never uses any third-party logo, brand name, character
 * likeness or external image/font/asset. Do not add any.
 */

import { CERT_THEMES, formatDateVN } from './curriculum.js';

function esc(val) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapSvgLines(text, maxCharsPerLine, maxLines) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let current = '';

  const pushWord = (word) => {
    if (!current) {
      current = word;
      return;
    }
    if ((current + ' ' + word).length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  };

  for (const w of words) {
    if (w.length > maxCharsPerLine) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < w.length; i += maxCharsPerLine) {
        pushWord(w.slice(i, i + maxCharsPerLine));
      }
    } else {
      pushWord(w);
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = last.length > maxCharsPerLine - 1 ? `${last.slice(0, maxCharsPerLine - 1)}…` : `${last}…`;
  return kept;
}

export const SHAPE_COLORS = {
  red: { fill: '#FF5C5C', stroke: '#C82D2D', name: 'đỏ' },
  blue: { fill: '#2E9BFF', stroke: '#1269BE', name: 'xanh dương' },
  yellow: { fill: '#FFD028', stroke: '#CC9200', name: 'vàng' },
  green: { fill: '#28C77B', stroke: '#158C52', name: 'xanh lá' },
  purple: { fill: '#9470FA', stroke: '#623CD6', name: 'tím' },
  orange: { fill: '#FF8D3B', stroke: '#CC5B0F', name: 'cam' },
};

export function renderShapeSvg(shape, colorKey = 'red', size = 64, opts = {}) {
  const c = SHAPE_COLORS[colorKey] || SHAPE_COLORS.red;
  const fill = opts.silhouette ? '#26324D' : c.fill;
  const stroke = opts.silhouette ? '#1A2338' : c.stroke;
  const shine = opts.silhouette ? '' : '<circle cx="24" cy="22" r="4" fill="#FFF" opacity="0.45"/>';
  let body = '';
  switch (shape) {
    case 'circle':
      body = `<circle cx="32" cy="32" r="24" fill="${fill}" stroke="${stroke}" stroke-width="3.5"/>${shine}`;
      break;
    case 'square':
      body = `<rect x="10" y="10" width="44" height="44" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="3.5"/>${shine}`;
      break;
    case 'triangle':
      body = `<polygon points="32,7 57,54 7,54" stroke-linejoin="round" fill="${fill}" stroke="${stroke}" stroke-width="3.5"/>`;
      break;
    case 'star':
      body = `<polygon points="32,6 39,22 57,24 43,36 47,54 32,45 17,54 21,36 7,24 25,22" stroke-linejoin="round" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
      break;
    case 'heart':
      body = `<path d="M32 54 C14 42 7 31 7 21 C7 13 13 8 20 8 C25 8 29 11 32 15 C35 11 39 8 44 8 C51 8 57 13 57 21 C57 31 50 42 32 54 Z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
      break;
    case 'diamond':
      body = `<polygon points="32,6 56,32 32,58 8,32" stroke-linejoin="round" fill="${fill}" stroke="${stroke}" stroke-width="3.5"/>`;
      break;
    case 'rect':
      body = `<rect x="6" y="16" width="52" height="32" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="3.5"/>${shine}`;
      break;
    default:
      body = `<circle cx="32" cy="32" r="24" fill="${fill}" stroke="${stroke}" stroke-width="3.5"/>`;
  }
  const face = opts.cute && !opts.silhouette
    ? `<circle cx="25" cy="31" r="2.3" fill="#232B3E"/><circle cx="39" cy="31" r="2.3" fill="#232B3E"/><path d="M27 38 Q32 42 37 38" fill="none" stroke="#232B3E" stroke-width="2.2" stroke-linecap="round"/>`
    : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">${body}${face}</svg>`;
}

export function renderIconSvg(key, size = 56) {
  const map = {
    // ---- Cute Animals / Avatars ----
    bear: `
      <circle cx="17" cy="18" r="9" fill="#9C5D2F"/>
      <circle cx="47" cy="18" r="9" fill="#9C5D2F"/>
      <circle cx="17" cy="18" r="4.8" fill="#F4C294"/>
      <circle cx="47" cy="18" r="4.8" fill="#F4C294"/>
      <circle cx="32" cy="35" r="21" fill="#B5723F"/>
      <ellipse cx="32" cy="41" rx="12" ry="9" fill="#FCE2C4"/>
      <circle cx="24" cy="31" r="2.8" fill="#26180F"/><circle cx="25" cy="30" r="1" fill="#FFF"/>
      <circle cx="40" cy="31" r="2.8" fill="#26180F"/><circle cx="41" cy="30" r="1" fill="#FFF"/>
      <circle cx="18" cy="38" r="3.2" fill="#FF8FA3" opacity="0.55"/>
      <circle cx="46" cy="38" r="3.2" fill="#FF8FA3" opacity="0.55"/>
      <ellipse cx="32" cy="37.5" rx="3.8" ry="2.6" fill="#3D2212"/>
      <path d="M27 43 Q32 47 37 43" fill="none" stroke="#3D2212" stroke-width="2.2" stroke-linecap="round"/>`,
    bunny: `
      <ellipse cx="22" cy="17" rx="6.5" ry="15" transform="rotate(-10 22 17)" fill="#FFF5F8" stroke="#E8C2D2" stroke-width="2"/>
      <ellipse cx="22" cy="18" rx="3.4" ry="10" transform="rotate(-10 22 18)" fill="#FFA8C5"/>
      <ellipse cx="42" cy="17" rx="6.5" ry="15" transform="rotate(10 42 17)" fill="#FFF5F8" stroke="#E8C2D2" stroke-width="2"/>
      <ellipse cx="42" cy="18" rx="3.4" ry="10" transform="rotate(10 42 18)" fill="#FFA8C5"/>
      <circle cx="32" cy="39" r="19" fill="#FFFFFF" stroke="#E8C2D2" stroke-width="2"/>
      <circle cx="25" cy="36" r="2.8" fill="#261C2E"/><circle cx="26" cy="35" r="1" fill="#FFF"/>
      <circle cx="39" cy="36" r="2.8" fill="#261C2E"/><circle cx="40" cy="35" r="1" fill="#FFF"/>
      <circle cx="19" cy="42" r="3.5" fill="#FFB3CE" opacity="0.7"/>
      <circle cx="45" cy="42" r="3.5" fill="#FFB3CE" opacity="0.7"/>
      <polygon points="32,43 29,39.5 35,39.5" fill="#FF6B9D"/>
      <path d="M28 46 Q32 49.5 36 46" fill="none" stroke="#7A4B63" stroke-width="2" stroke-linecap="round"/>`,
    cat: `
      <polygon points="14,29 16,10 30,22" fill="#FF9E44" stroke="#DC761C" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="50,29 48,10 34,22" fill="#FF9E44" stroke="#DC761C" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="17,25 18,15 26,22" fill="#FFD0B0"/>
      <polygon points="47,25 46,15 38,22" fill="#FFD0B0"/>
      <circle cx="32" cy="37" r="19.5" fill="#FFA94D" stroke="#DC761C" stroke-width="2"/>
      <ellipse cx="32" cy="43" rx="10" ry="7.5" fill="#FFF2E0"/>
      <circle cx="24.5" cy="34" r="2.8" fill="#2A1F18"/><circle cx="39.5" cy="34" r="2.8" fill="#2A1F18"/>
      <polygon points="32,41 29,38 35,38" fill="#FF6B6B"/>
      <path d="M27 44 Q32 48 37 44" fill="none" stroke="#5C3A21" stroke-width="2" stroke-linecap="round"/>
      <path d="M11 38 L20 39 M11 43 L20 42 M53 38 L44 39 M53 43 L44 42" stroke="#9C561E" stroke-width="1.8" stroke-linecap="round"/>`,
    fox: `
      <polygon points="12,32 15,9 30,22" fill="#FF7833"/>
      <polygon points="52,32 49,9 34,22" fill="#FF7833"/>
      <polygon points="16,26 17,15 26,22" fill="#FFE0C2"/>
      <polygon points="48,26 47,15 38,22" fill="#FFE0C2"/>
      <path d="M12 34 C12 21 21 17 32 17 C43 17 52 21 52 34 C52 47 41 55 32 55 C23 55 12 47 12 34 Z" fill="#FF7833"/>
      <path d="M13 38 Q22 36 32 55 Q20 53 13 38 Z" fill="#FFF7EE"/>
      <path d="M51 38 Q42 36 32 55 Q44 53 51 38 Z" fill="#FFF7EE"/>
      <circle cx="24" cy="34" r="2.8" fill="#261A14"/><circle cx="40" cy="34" r="2.8" fill="#261A14"/>
      <circle cx="32" cy="44" r="3.4" fill="#261A14"/>`,
    owl: `
      <ellipse cx="32" cy="36" rx="20" ry="21" fill="#8C6FF7"/>
      <polygon points="14,22 15,11 25,18" fill="#6F4EE0"/>
      <polygon points="50,22 49,11 39,18" fill="#6F4EE0"/>
      <ellipse cx="32" cy="46" rx="12" ry="9" fill="#E9E2FF"/>
      <circle cx="23.5" cy="31" r="8.5" fill="#FFFFFF" stroke="#6F4EE0" stroke-width="2"/>
      <circle cx="40.5" cy="31" r="8.5" fill="#FFFFFF" stroke="#6F4EE0" stroke-width="2"/>
      <circle cx="24.5" cy="31" r="4" fill="#231942"/><circle cx="26" cy="29.5" r="1.4" fill="#FFF"/>
      <circle cx="39.5" cy="31" r="4" fill="#231942"/><circle cx="41" cy="29.5" r="1.4" fill="#FFF"/>
      <polygon points="32,42 28,36 36,36" fill="#FFB800"/>`,
    frog: `
      <circle cx="20" cy="19" r="9" fill="#34D37C"/>
      <circle cx="44" cy="19" r="9" fill="#34D37C"/>
      <circle cx="20" cy="19" r="5.5" fill="#FFF"/>
      <circle cx="44" cy="19" r="5.5" fill="#FFF"/>
      <circle cx="20" cy="19" r="2.8" fill="#182C25"/>
      <circle cx="44" cy="19" r="2.8" fill="#182C25"/>
      <ellipse cx="32" cy="38" rx="23" ry="18" fill="#34D37C"/>
      <ellipse cx="32" cy="44" rx="15" ry="9" fill="#C7F9CC"/>
      <circle cx="16" cy="38" r="3.4" fill="#FF8FA3" opacity="0.6"/>
      <circle cx="48" cy="38" r="3.4" fill="#FF8FA3" opacity="0.6"/>
      <path d="M22 39 Q32 47 42 39" fill="none" stroke="#145A32" stroke-width="2.6" stroke-linecap="round"/>`,
    duck: `
      <circle cx="32" cy="34" r="20" fill="#FFD93D"/>
      <path d="M27 14 Q32 8 36 14" fill="none" stroke="#F4B400" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="24" cy="31" r="2.8" fill="#262015"/><circle cx="25" cy="30" r="1" fill="#FFF"/>
      <circle cx="40" cy="31" r="2.8" fill="#262015"/><circle cx="41" cy="30" r="1" fill="#FFF"/>
      <ellipse cx="32" cy="40" rx="8.5" ry="5" fill="#FF8A2B" stroke="#D96200" stroke-width="1.5"/>
      <circle cx="17" cy="37" r="3.2" fill="#FF8FA3" opacity="0.5"/>
      <circle cx="47" cy="37" r="3.2" fill="#FF8FA3" opacity="0.5"/>`,
    bee: `
      <ellipse cx="22" cy="18" rx="9" ry="6" transform="rotate(-24 22 18)" fill="#E0F7FF" stroke="#8AD3F5" stroke-width="2"/>
      <ellipse cx="42" cy="18" rx="9" ry="6" transform="rotate(24 42 18)" fill="#E0F7FF" stroke="#8AD3F5" stroke-width="2"/>
      <ellipse cx="32" cy="37" rx="19" ry="16" fill="#FFD43B" stroke="#D99B00" stroke-width="2"/>
      <path d="M16 32 H48 M16 42 H48" stroke="#3B2B13" stroke-width="4.5"/>
      <circle cx="25" cy="35" r="2.5" fill="#22190B"/><circle cx="39" cy="35" r="2.5" fill="#22190B"/>
      <path d="M28 45 Q32 48 36 45" fill="none" stroke="#3B2B13" stroke-width="2" stroke-linecap="round"/>`,

    // ---- Counting Objects, Fruits, Vehicles, Nature ----
    apple: `
      <path d="M32 18 C32 11 38 8 42 10" fill="none" stroke="#7A4B22" stroke-width="3.5" stroke-linecap="round"/>
      <ellipse cx="40" cy="14" rx="7" ry="4" transform="rotate(-20 40 14)" fill="#34C759"/>
      <path d="M32 20 C22 14 11 22 12 35 C13 48 22 57 32 54 C42 57 51 48 52 35 C53 22 42 14 32 20 Z" fill="#FF4D5A" stroke="#C92A38" stroke-width="2.5"/>
      <ellipse cx="22" cy="30" rx="4" ry="8" transform="rotate(-18 22 30)" fill="#FFF" opacity="0.35"/>`,
    strawberry: `
      <path d="M32 56 C18 48 13 33 17 23 C20 17 44 17 47 23 C51 33 46 48 32 56 Z" fill="#FF4769" stroke="#C72546" stroke-width="2.5"/>
      <path d="M20 21 Q26 14 32 20 Q38 14 44 21 L38 25 L32 22 L26 25 Z" fill="#2AC769"/>
      <circle cx="25" cy="31" r="1.8" fill="#FFE66D"/><circle cx="33" cy="33" r="1.8" fill="#FFE66D"/><circle cx="40" cy="30" r="1.8" fill="#FFE66D"/>
      <circle cx="28" cy="42" r="1.8" fill="#FFE66D"/><circle cx="36" cy="42" r="1.8" fill="#FFE66D"/><circle cx="32" cy="49" r="1.8" fill="#FFE66D"/>`,
    orange: `
      <circle cx="32" cy="35" r="21" fill="#FF981A" stroke="#D97200" stroke-width="2.5"/>
      <ellipse cx="38" cy="14" rx="7" ry="4" transform="rotate(-18 38 14)" fill="#2AC769"/>
      <path d="M32 15 V9" stroke="#6E441E" stroke-width="3" stroke-linecap="round"/>
      <circle cx="23" cy="27" r="3.5" fill="#FFF" opacity="0.35"/>`,
    banana: `
      <path d="M14 44 C18 54 44 54 52 24 C54 17 49 11 45 14 C44 28 33 41 16 39 C12 39 12 42 14 44 Z" fill="#FFE03B" stroke="#D9A700" stroke-width="2.5"/>
      <path d="M47 12 L50 9" stroke="#7A4F1E" stroke-width="3.5" stroke-linecap="round"/>`,
    cupcake: `
      <path d="M16 36 H48 L43 56 H21 Z" fill="#FFB347" stroke="#D9821E" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M24 36 L26 55 M32 36 V55 M40 36 L38 55" stroke="#E5952E" stroke-width="2"/>
      <path d="M13 36 C12 24 22 18 32 18 C42 18 52 24 51 36 Z" fill="#FF7EB3" stroke="#D64C88" stroke-width="2.5"/>
      <circle cx="32" cy="15" r="5.5" fill="#FF4757"/>
      <circle cx="24" cy="28" r="2" fill="#FFF475"/><circle cx="39" cy="28" r="2" fill="#70D6FF"/><circle cx="32" cy="31" r="2" fill="#FFF"/>`,
    candy: `
      <polygon points="8,24 20,32 8,40" fill="#FF6B9D" stroke="#D43F73" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="56,24 44,32 56,40" fill="#FF6B9D" stroke="#D43F73" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="32" cy="32" r="15" fill="#FF85B3" stroke="#D43F73" stroke-width="2.5"/>
      <path d="M23 23 Q32 32 41 41 M23 41 Q32 32 41 23" stroke="#FFF" stroke-width="3" opacity="0.7" stroke-linecap="round"/>`,
    star_gold: `
      <polygon points="32,6 39,22 57,24 44,36 47,54 32,45 17,54 20,36 7,24 25,22" fill="#FFD43B" stroke="#E09B00" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="26" cy="30" r="2.2" fill="#5A3900"/><circle cx="38" cy="30" r="2.2" fill="#5A3900"/>
      <path d="M28 36 Q32 40 36 36" fill="none" stroke="#5A3900" stroke-width="2" stroke-linecap="round"/>`,
    rose: `
      <path d="M32 38 V58" stroke="#1E9E5A" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="24" cy="49" rx="7" ry="4" transform="rotate(-24 24 49)" fill="#2ECC71"/>
      <ellipse cx="40" cy="47" rx="7" ry="4" transform="rotate(24 40 47)" fill="#2ECC71"/>
      <circle cx="32" cy="24" r="15" fill="#FF4D79" stroke="#C81E4B" stroke-width="2.2"/>
      <circle cx="32" cy="24" r="10" fill="#FF7498"/>
      <path d="M27 24 C27 19 37 19 37 24 C37 28 29 29 29 24 C29 22 34 22 34 24" fill="none" stroke="#FFF" stroke-width="2.2" stroke-linecap="round"/>`,
    butterfly: `
      <ellipse cx="19" cy="26" rx="13" ry="11" fill="#4DB8FF" stroke="#1976D2" stroke-width="2"/>
      <ellipse cx="45" cy="26" rx="13" ry="11" fill="#4DB8FF" stroke="#1976D2" stroke-width="2"/>
      <ellipse cx="21" cy="41" rx="9" ry="8" fill="#80D4FF" stroke="#1976D2" stroke-width="2"/>
      <ellipse cx="43" cy="41" rx="9" ry="8" fill="#80D4FF" stroke="#1976D2" stroke-width="2"/>
      <ellipse cx="32" cy="34" rx="4" ry="15" fill="#3B2E5A"/>
      <path d="M30 20 Q25 11 22 13 M34 20 Q39 11 42 13" fill="none" stroke="#3B2E5A" stroke-width="2" stroke-linecap="round"/>`,
    fish: `
      <polygon points="44,32 58,20 58,44" fill="#FF8C42" stroke="#D46016" stroke-width="2" stroke-linejoin="round"/>
      <ellipse cx="28" cy="32" rx="19" ry="14" fill="#FFB347" stroke="#D46016" stroke-width="2.5"/>
      <circle cx="19" cy="29" r="3" fill="#FFF"/><circle cx="18.5" cy="29" r="1.6" fill="#1F2937"/>
      <path d="M29 21 Q33 32 29 43" fill="none" stroke="#FFF" stroke-width="3" opacity="0.65"/>`,
    car: `
      <rect x="8" y="30" width="48" height="16" rx="7" fill="#3B9BFF" stroke="#1668C4" stroke-width="2.5"/>
      <path d="M18 30 L24 18 H42 L48 30 Z" fill="#6EC1FF" stroke="#1668C4" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="20" cy="47" r="7" fill="#2A344B"/><circle cx="20" cy="47" r="3" fill="#CBD5E1"/>
      <circle cx="44" cy="47" r="7" fill="#2A344B"/><circle cx="44" cy="47" r="3" fill="#CBD5E1"/>`,
    balloon: `
      <path d="M32 45 Q30 53 34 59" fill="none" stroke="#8C99B0" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="32" cy="26" rx="17" ry="20" fill="#FF5C8A" stroke="#CC2B5E" stroke-width="2.5"/>
      <polygon points="32,45 28,49 36,49" fill="#FF5C8A"/>
      <ellipse cx="24" cy="20" rx="4" ry="7" transform="rotate(-18 24 20)" fill="#FFF" opacity="0.4"/>`,
    sun: `
      <g stroke="#FFA600" stroke-width="3.5" stroke-linecap="round">
        <line x1="32" y1="5" x2="32" y2="12"/><line x1="32" y1="52" x2="32" y2="59"/>
        <line x1="5" y1="32" x2="12" y2="32"/><line x1="52" y1="32" x2="59" y2="32"/>
        <line x1="13" y1="13" x2="18" y2="18"/><line x1="46" y1="46" x2="51" y2="51"/>
        <line x1="51" y1="13" x2="46" y2="18"/><line x1="18" y1="46" x2="13" y2="51"/>
      </g>
      <circle cx="32" cy="32" r="16" fill="#FFD43B" stroke="#F09800" stroke-width="2.5"/>
      <circle cx="27" cy="30" r="2" fill="#5A3900"/><circle cx="37" cy="30" r="2" fill="#5A3900"/>
      <path d="M27 36 Q32 40 37 36" fill="none" stroke="#5A3900" stroke-width="2" stroke-linecap="round"/>`,
    rainbow: `
      <path d="M10 46 A22 22 0 0 1 54 46" fill="none" stroke="#FF5C5C" stroke-width="5" stroke-linecap="round"/>
      <path d="M15 46 A17 17 0 0 1 49 46" fill="none" stroke="#FFD028" stroke-width="5" stroke-linecap="round"/>
      <path d="M20 46 A12 12 0 0 1 44 46" fill="none" stroke="#28C77B" stroke-width="5" stroke-linecap="round"/>
      <path d="M25 46 A7 7 0 0 1 39 46" fill="none" stroke="#2E9BFF" stroke-width="5" stroke-linecap="round"/>
      <circle cx="14" cy="48" r="6" fill="#FFF" stroke="#D5E4F7" stroke-width="2"/>
      <circle cx="50" cy="48" r="6" fill="#FFF" stroke="#D5E4F7" stroke-width="2"/>`,
    rocket: `
      <path d="M32 7 C43 16 45 31 42 44 H22 C19 31 21 16 32 7 Z" fill="#FFFFFF" stroke="#3B82F6" stroke-width="2.5"/>
      <path d="M22 33 L12 44 L22 44 Z" fill="#FF6B6B"/>
      <path d="M42 33 L52 44 L42 44 Z" fill="#FF6B6B"/>
      <circle cx="32" cy="26" r="6" fill="#70D6FF" stroke="#1D4ED8" stroke-width="2"/>
      <path d="M27 45 L32 57 L37 45 Z" fill="#FFB800"/>`,
    crown: `
      <path d="M10 46 L14 20 L25 32 L32 16 L39 32 L50 20 L54 46 Z" fill="#FFD43B" stroke="#D98B00" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="10" y="45" width="44" height="8" rx="3" fill="#FFB000" stroke="#D98B00" stroke-width="2"/>
      <circle cx="32" cy="14" r="3.2" fill="#FF4D79"/><circle cx="14" cy="18" r="2.8" fill="#2E9BFF"/><circle cx="50" cy="18" r="2.8" fill="#25C27A"/>`,
    train: `
      <rect x="10" y="24" width="38" height="22" rx="6" fill="#FF6B6B" stroke="#C92A2A" stroke-width="2.5"/>
      <rect x="34" y="14" width="16" height="14" rx="4" fill="#FFD43B" stroke="#D99B00" stroke-width="2"/>
      <rect x="16" y="15" width="7" height="10" rx="2" fill="#3B82F6"/>
      <circle cx="20" cy="48" r="6" fill="#2B3448"/><circle cx="40" cy="48" r="6" fill="#2B3448"/>`,
    clock_mini: `
      <circle cx="32" cy="34" r="22" fill="#FFF" stroke="#2E9BFF" stroke-width="4"/>
      <line x1="32" y1="34" x2="32" y2="19" stroke="#2E9BFF" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="32" y1="34" x2="43" y2="34" stroke="#FF5C5C" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="32" cy="34" r="3" fill="#1F2A44"/>`,
    giraffe_mini: `
      <rect x="27" y="20" width="10" height="36" rx="5" fill="#FFD04C" stroke="#D99500" stroke-width="2"/>
      <circle cx="32" cy="18" r="10" fill="#FFD04C" stroke="#D99500" stroke-width="2"/>
      <line x1="27" y1="9" x2="25" y2="4" stroke="#A66624" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="37" y1="9" x2="39" y2="4" stroke="#A66624" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="29" cy="17" r="2" fill="#2A1C12"/><circle cx="35" cy="17" r="2" fill="#2A1C12"/>
      <circle cx="31" cy="34" r="2.6" fill="#C97A2B"/><circle cx="34" cy="44" r="2.6" fill="#C97A2B"/>`,
    trophy: `
      <path d="M18 12 H46 V26 C46 35 40 40 32 40 C24 40 18 35 18 26 Z" fill="#FFD43B" stroke="#D98B00" stroke-width="2.5"/>
      <path d="M18 16 H10 C10 26 14 30 18 29 M46 16 H54 C54 26 50 30 46 29" fill="none" stroke="#D98B00" stroke-width="3"/>
      <rect x="28" y="40" width="8" height="9" fill="#F59E0B"/>
      <rect x="20" y="49" width="24" height="6" rx="3" fill="#D97706"/>`,
    unicorn: `
      <polygon points="32,4 27,20 37,20" fill="#FFD43B" stroke="#E09B00" stroke-width="2"/>
      <circle cx="32" cy="36" r="18" fill="#FFF" stroke="#E0C3FC" stroke-width="2.5"/>
      <path d="M18 24 Q25 14 38 20" fill="none" stroke="#FF7EB3" stroke-width="5" stroke-linecap="round"/>
      <circle cx="25" cy="35" r="2.5" fill="#2B2140"/><circle cx="39" cy="35" r="2.5" fill="#2B2140"/>
      <ellipse cx="32" cy="44" rx="9" ry="5" fill="#FFD6E8"/>`,
    castle: `
      <rect x="14" y="28" width="36" height="28" rx="3" fill="#C4B5FD" stroke="#7C3AED" stroke-width="2"/>
      <rect x="10" y="18" width="12" height="38" fill="#DDD6FE" stroke="#7C3AED" stroke-width="2"/>
      <rect x="42" y="18" width="12" height="38" fill="#DDD6FE" stroke="#7C3AED" stroke-width="2"/>
      <polygon points="10,18 16,7 22,18" fill="#FF6B9D"/><polygon points="42,18 48,7 54,18" fill="#FF6B9D"/>
      <path d="M26 56 V41 A6 6 0 0 1 38 41 V56 Z" fill="#7C3AED"/>`,
    diamond: `
      <polygon points="18,14 46,14 56,28 32,55 8,28" fill="#5EEAD4" stroke="#0D9488" stroke-width="2.5" stroke-linejoin="round"/>
      <polyline points="8,28 56,28" stroke="#0D9488" stroke-width="2"/>
      <polyline points="18,14 24,28 32,55 40,28 46,14" fill="none" stroke="#FFF" stroke-width="2" opacity="0.7"/>`,

    // ---- 2026 Hot Kid Characters & Superheroes ----
    'hero-flash': `
      <path d="M12 58 L20 34 H44 L52 58 Z" fill="#E11D48" stroke="#9F1239" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="32" cy="28" r="19" fill="#FF3B5C" stroke="#B91C1C" stroke-width="2.4"/>
      <path d="M16 25 Q32 20 48 25 L45 35 Q32 31 19 35 Z" fill="#FFF1F2"/>
      <ellipse cx="24.5" cy="29" rx="4" ry="3.2" fill="#1E293B"/><circle cx="25.5" cy="28" r="1.2" fill="#FFF"/>
      <ellipse cx="39.5" cy="29" rx="4" ry="3.2" fill="#1E293B"/><circle cx="40.5" cy="28" r="1.2" fill="#FFF"/>
      <path d="M27 39 Q32 43 37 39" fill="none" stroke="#7F1D1D" stroke-width="2.2" stroke-linecap="round"/>
      <polygon points="34,7 26,18 32,18 29,25 39,14 33,14" fill="#FFD43B" stroke="#B45309" stroke-width="1.3" stroke-linejoin="round"/>`,
    'hero-ice': `
      <path d="M12 58 L20 35 H44 L52 58 Z" fill="#0284C7" stroke="#0369A1" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="32" cy="28" r="19" fill="#38BDF8" stroke="#0284C7" stroke-width="2.4"/>
      <rect x="17" y="23" width="30" height="12" rx="6" fill="#E0F7FF" stroke="#0369A1" stroke-width="1.8"/>
      <circle cx="25" cy="29" r="3" fill="#0C4A6E"/><circle cx="26" cy="28" r="1" fill="#FFF"/>
      <circle cx="39" cy="29" r="3" fill="#0C4A6E"/><circle cx="40" cy="28" r="1" fill="#FFF"/>
      <path d="M27 40 Q32 43.5 37 40" fill="none" stroke="#0C4A6E" stroke-width="2.2" stroke-linecap="round"/>
      <g stroke="#FFF" stroke-width="2.2" stroke-linecap="round"><line x1="32" y1="9" x2="32" y2="19"/><line x1="27" y1="14" x2="37" y2="14"/><line x1="28.5" y1="10.5" x2="35.5" y2="17.5"/><line x1="35.5" y1="10.5" x2="28.5" y2="17.5"/></g>`,
    'hero-astro': `
      <path d="M13 58 L20 36 H44 L51 58 Z" fill="#7C3AED" stroke="#5B21B6" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="32" cy="28" r="20" fill="#EDE9FE" stroke="#7C3AED" stroke-width="2.5"/>
      <rect x="18" y="20" width="28" height="17" rx="8.5" fill="#312E81" stroke="#FBBF24" stroke-width="2"/>
      <circle cx="25.5" cy="28" r="2.7" fill="#38BDF8"/><circle cx="38.5" cy="28" r="2.7" fill="#38BDF8"/>
      <path d="M28 33 Q32 36 36 33" fill="none" stroke="#FDE047" stroke-width="2" stroke-linecap="round"/>
      <circle cx="32" cy="9" r="3.2" fill="#FBBF24"/>`,
    'hero-eco': `
      <path d="M12 58 L20 35 H44 L52 58 Z" fill="#10B981" stroke="#047857" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="32" cy="29" r="19" fill="#34D399" stroke="#059669" stroke-width="2.4"/>
      <path d="M16 26 Q32 21 48 26 L45 35 Q32 32 19 35 Z" fill="#ECFDF5"/>
      <circle cx="25" cy="30" r="2.8" fill="#064E3B"/><circle cx="39" cy="30" r="2.8" fill="#064E3B"/>
      <path d="M27 40 Q32 43.5 37 40" fill="none" stroke="#064E3B" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M32 6 C38 8 41 14 35 19 C29 18 26 12 32 6 Z" fill="#FACC15" stroke="#047857" stroke-width="1.6"/>`,
    capybara: `
      <ellipse cx="18" cy="24" rx="5.5" ry="6.5" fill="#8D5A36" stroke="#6B3F22" stroke-width="1.8"/>
      <ellipse cx="46" cy="24" rx="5.5" ry="6.5" fill="#8D5A36" stroke="#6B3F22" stroke-width="1.8"/>
      <rect x="13" y="21" width="38" height="33" rx="16" fill="#B67C4E" stroke="#7A4D2A" stroke-width="2.2"/>
      <ellipse cx="32" cy="42" rx="14" ry="9" fill="#D4A373"/>
      <path d="M21 33 H27 M37 33 H43" stroke="#3B2314" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="19" cy="39" r="3" fill="#FF9AA2" opacity="0.6"/><circle cx="45" cy="39" r="3" fill="#FF9AA2" opacity="0.6"/>
      <ellipse cx="32" cy="39" rx="3.4" ry="2.2" fill="#3B2314"/>
      <path d="M29 44 Q32 47 35 44" fill="none" stroke="#3B2314" stroke-width="2" stroke-linecap="round"/>
      <circle cx="32" cy="14" r="8.5" fill="#FF981A" stroke="#D97200" stroke-width="2"/>
      <ellipse cx="36" cy="7" rx="4.5" ry="2.5" transform="rotate(-22 36 7)" fill="#22C55E"/>`,
    'cloud-bunny': `
      <ellipse cx="21" cy="17" rx="7.5" ry="14" transform="rotate(-12 21 17)" fill="#FFE4F2" stroke="#F472B6" stroke-width="2.2"/>
      <ellipse cx="21" cy="18" rx="3.8" ry="8.5" transform="rotate(-12 21 18)" fill="#F9A8D4"/>
      <ellipse cx="43" cy="17" rx="7.5" ry="14" transform="rotate(12 43 17)" fill="#FFE4F2" stroke="#F472B6" stroke-width="2.2"/>
      <ellipse cx="43" cy="18" rx="3.8" ry="8.5" transform="rotate(12 43 18)" fill="#F9A8D4"/>
      <circle cx="20" cy="39" r="11" fill="#FFF0F7"/><circle cx="44" cy="39" r="11" fill="#FFF0F7"/>
      <circle cx="32" cy="39" r="19" fill="#FFF7FB" stroke="#F472B6" stroke-width="2.2"/>
      <circle cx="24.5" cy="37" r="3.3" fill="#2E1A47"/><circle cx="25.8" cy="35.6" r="1.2" fill="#FFF"/>
      <circle cx="39.5" cy="37" r="3.3" fill="#2E1A47"/><circle cx="40.8" cy="35.6" r="1.2" fill="#FFF"/>
      <circle cx="18" cy="42" r="3.4" fill="#FDA4AF" opacity="0.75"/><circle cx="46" cy="42" r="3.4" fill="#FDA4AF" opacity="0.75"/>
      <path d="M26 44 Q32 49 38 44" fill="none" stroke="#BE185D" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="32" cy="22" r="3" fill="#FDE047"/>`,
    'astro-cat': `
      <circle cx="32" cy="33" r="25" fill="#E0F2FE" stroke="#38BDF8" stroke-width="3"/>
      <polygon points="18,28 20,14 30,23" fill="#FFB347" stroke="#D97706" stroke-width="1.8"/>
      <polygon points="46,28 44,14 34,23" fill="#FFB347" stroke="#D97706" stroke-width="1.8"/>
      <circle cx="32" cy="35" r="15" fill="#FFC46B" stroke="#D97706" stroke-width="2"/>
      <circle cx="26.5" cy="33" r="2.5" fill="#1E293B"/><circle cx="37.5" cy="33" r="2.5" fill="#1E293B"/>
      <polygon points="32,39 29.5,36.5 34.5,36.5" fill="#FB7185"/>
      <path d="M28 42 Q32 45 36 42" fill="none" stroke="#78350F" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M14 22 Q20 12 30 11" fill="none" stroke="#FFF" stroke-width="3" opacity="0.7" stroke-linecap="round"/>`,
    dino: `
      <path d="M22 14 L26 8 L30 13 L36 9 L39 15 L45 14 L44 21" fill="#FF9F1C" stroke="#C2410C" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M16 42 C16 24 23 15 35 15 C47 15 53 23 53 31 C53 38 45 41 37 41 L35 55 H18 C16 51 16 47 16 42 Z" fill="#34D37C" stroke="#059669" stroke-width="2.4"/>
      <ellipse cx="24" cy="46" rx="7" ry="8" fill="#BBF7D0"/>
      <circle cx="37" cy="25" r="3" fill="#14532D"/><circle cx="38" cy="24" r="1.1" fill="#FFF"/>
      <path d="M40 34 Q46 36 50 32" fill="none" stroke="#14532D" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="29" cy="30" r="3" fill="#10B981"/>`,
    robot: `
      <line x1="32" y1="6" x2="32" y2="16" stroke="#475569" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="7" r="4.5" fill="#FACC15" stroke="#B45309" stroke-width="1.8"/>
      <rect x="8" y="27" width="6" height="14" rx="3" fill="#3B82F6"/>
      <rect x="50" y="27" width="6" height="14" rx="3" fill="#3B82F6"/>
      <rect x="13" y="16" width="38" height="36" rx="10" fill="#60A5FA" stroke="#1D4ED8" stroke-width="2.5"/>
      <rect x="19" y="23" width="26" height="15" rx="6" fill="#0F172A"/>
      <circle cx="26" cy="30.5" r="3.2" fill="#38BDF8"/><circle cx="38" cy="30.5" r="3.2" fill="#38BDF8"/>
      <path d="M25 44 H39" stroke="#FDE047" stroke-width="3" stroke-linecap="round"/>`,

    // ---- Extra Preschool & Babilala Props ----
    star: `
      <polygon points="32,6 39,22 57,24 44,36 47,54 32,45 17,54 20,36 7,24 25,22" fill="#FFD43B" stroke="#E09B00" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="26" cy="30" r="2.2" fill="#5A3900"/><circle cx="38" cy="30" r="2.2" fill="#5A3900"/>
      <path d="M28 36 Q32 40 36 36" fill="none" stroke="#5A3900" stroke-width="2" stroke-linecap="round"/>`,
    shield: `
      <path d="M32 7 L53 15 V32 C53 45 43 54 32 58 C21 54 11 45 11 32 V15 Z" fill="#2E9BFF" stroke="#1D4ED8" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="32,18 36,27 46,28 38,34 40,44 32,39 24,44 26,34 18,28 28,27" fill="#FFD43B"/>`,
    carrot: `
      <path d="M40 16 C44 10 50 10 52 14 M38 18 C40 10 44 7 47 9 M42 19 C49 16 54 18 54 22" fill="none" stroke="#22C55E" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M39 18 C46 25 32 47 14 55 C12 56 10 54 11 52 C19 34 32 13 39 18 Z" fill="#FF7A21" stroke="#C2410C" stroke-width="2.4"/>`,
    grape: `
      <path d="M32 14 C32 9 37 7 41 9" fill="none" stroke="#6E441E" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="39" cy="13" rx="6" ry="3.5" transform="rotate(-20 39 13)" fill="#22C55E"/>
      <g fill="#9333EA" stroke="#6B21A8" stroke-width="1.8">
        <circle cx="25" cy="24" r="7"/><circle cx="39" cy="24" r="7"/>
        <circle cx="20" cy="35" r="7"/><circle cx="32" cy="35" r="7"/><circle cx="44" cy="35" r="7"/>
        <circle cx="26" cy="46" r="7"/><circle cx="38" cy="46" r="7"/>
        <circle cx="32" cy="54" r="6"/>
      </g>`,
    watermelon: `
      <path d="M8 38 A24 24 0 0 0 56 38 Z" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/>
      <path d="M13 38 A19 19 0 0 0 51 38 Z" fill="#FB7185"/>
      <circle cx="24" cy="44" r="2" fill="#1F2937"/><circle cx="32" cy="47" r="2" fill="#1F2937"/><circle cx="40" cy="44" r="2" fill="#1F2937"/>`,
    broccoli: `
      <rect x="26" y="34" width="12" height="22" rx="5" fill="#86EFAC" stroke="#15803D" stroke-width="2.2"/>
      <circle cx="22" cy="28" r="11" fill="#22C55E" stroke="#15803D" stroke-width="2.2"/>
      <circle cx="42" cy="28" r="11" fill="#22C55E" stroke="#15803D" stroke-width="2.2"/>
      <circle cx="32" cy="20" r="12" fill="#16A34A" stroke="#15803D" stroke-width="2.2"/>`,
    milk: `
      <rect x="18" y="20" width="28" height="36" rx="5" fill="#FFFFFF" stroke="#38BDF8" stroke-width="2.6"/>
      <polygon points="18,20 24,10 40,10 46,20" fill="#E0F2FE" stroke="#38BDF8" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="18" y="32" width="28" height="13" fill="#38BDF8"/>
      <text x="32" y="42" text-anchor="middle" font-size="9" font-weight="900" fill="#FFF">MILK</text>`,
    egg: `
      <ellipse cx="32" cy="35" rx="18" ry="23" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/>
      <ellipse cx="25" cy="26" rx="4" ry="7" transform="rotate(-15 25 26)" fill="#FFF" opacity="0.65"/>`,
    plane: `
      <path d="M8 34 L54 20 L48 34 L56 44 L36 38 L24 50 L22 38 Z" fill="#38BDF8" stroke="#0369A1" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="38" cy="29" r="3" fill="#FFF"/>`,
    boat: `
      <polygon points="32,10 32,38 50,38" fill="#FF6B6B" stroke="#C81E4B" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="29,16 29,38 16,38" fill="#FFD43B" stroke="#D97706" stroke-width="2" stroke-linejoin="round"/>
      <path d="M10 40 H54 L46 53 H18 Z" fill="#2E9BFF" stroke="#1D4ED8" stroke-width="2.4" stroke-linejoin="round"/>`,
    'fire-truck': `
      <rect x="8" y="24" width="48" height="22" rx="6" fill="#EF4444" stroke="#991B1B" stroke-width="2.4"/>
      <rect x="38" y="28" width="13" height="10" rx="2" fill="#BAE6FD"/>
      <rect x="13" y="18" width="24" height="5" rx="2" fill="#FDE047" stroke="#B45309" stroke-width="1.5"/>
      <circle cx="20" cy="48" r="6.5" fill="#1E293B"/><circle cx="44" cy="48" r="6.5" fill="#1E293B"/>`,
    rain: `
      <path d="M18 34 H47 A9 9 0 0 0 46 17 A13 13 0 0 0 21 16 A9 9 0 0 0 18 34 Z" fill="#94A3B8" stroke="#475569" stroke-width="2.2"/>
      <path d="M22 42 L19 52 M32 42 L29 54 M42 42 L39 52" stroke="#0EA5E9" stroke-width="3.5" stroke-linecap="round"/>`,
    snow: `
      <g stroke="#38BDF8" stroke-width="3.4" stroke-linecap="round">
        <line x1="32" y1="8" x2="32" y2="56"/><line x1="8" y1="32" x2="56" y2="32"/>
        <line x1="15" y1="15" x2="49" y2="49"/><line x1="49" y1="15" x2="15" y2="49"/>
      </g><circle cx="32" cy="32" r="6" fill="#E0F2FE" stroke="#0284C7" stroke-width="2.5"/>`,
    cloud: `
      <path d="M16 44 H48 A11 11 0 0 0 47 23 A15 15 0 0 0 19 22 A11 11 0 0 0 16 44 Z" fill="#FFFFFF" stroke="#93C5FD" stroke-width="3"/>`,
    moon: `
      <path d="M39 10 A22 22 0 1 0 54 44 A17 17 0 1 1 39 10 Z" fill="#FDE047" stroke="#CA8A04" stroke-width="2.5"/>`,
    'traffic-red': `
      <rect x="20" y="7" width="24" height="50" rx="8" fill="#1E293B" stroke="#0F172A" stroke-width="2"/>
      <circle cx="32" cy="18" r="6.5" fill="#EF4444"/><circle cx="32" cy="32" r="5.5" fill="#475569"/><circle cx="32" cy="46" r="5.5" fill="#475569"/>`,
    'traffic-green': `
      <rect x="20" y="7" width="24" height="50" rx="8" fill="#1E293B" stroke="#0F172A" stroke-width="2"/>
      <circle cx="32" cy="18" r="5.5" fill="#475569"/><circle cx="32" cy="32" r="5.5" fill="#475569"/><circle cx="32" cy="46" r="6.5" fill="#22C55E"/>`,
    piano: `
      <rect x="8" y="16" width="48" height="34" rx="6" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.6"/>
      <line x1="20" y1="16" x2="20" y2="50" stroke="#94A3B8" stroke-width="1.8"/>
      <line x1="32" y1="16" x2="32" y2="50" stroke="#94A3B8" stroke-width="1.8"/>
      <line x1="44" y1="16" x2="44" y2="50" stroke="#94A3B8" stroke-width="1.8"/>
      <rect x="16" y="16" width="7" height="20" rx="2" fill="#1E293B"/>
      <rect x="29" y="16" width="7" height="20" rx="2" fill="#1E293B"/>
      <rect x="41" y="16" width="7" height="20" rx="2" fill="#1E293B"/>`,
    drum: `
      <ellipse cx="32" cy="24" rx="22" ry="9" fill="#FEF3C7" stroke="#D97706" stroke-width="2.4"/>
      <path d="M10 24 V44 A22 9 0 0 0 54 44 V24" fill="#FF5C5C" stroke="#B91C1C" stroke-width="2.4"/>
      <polyline points="12,30 22,42 32,30 42,42 52,30" fill="none" stroke="#FDE047" stroke-width="2.5"/>`,
    guitar: `
      <rect x="38" y="8" width="6" height="24" rx="2" transform="rotate(35 41 20)" fill="#92400E"/>
      <circle cx="24" cy="42" r="14" fill="#F59E0B" stroke="#B45309" stroke-width="2.4"/>
      <circle cx="33" cy="31" r="9" fill="#F59E0B" stroke="#B45309" stroke-width="2.4"/>
      <circle cx="26" cy="40" r="4.5" fill="#78350F"/>`,
    happy: `
      <circle cx="32" cy="32" r="24" fill="#FFD43B" stroke="#D97706" stroke-width="2.8"/>
      <circle cx="23" cy="26" r="3" fill="#1E293B"/><circle cx="41" cy="26" r="3" fill="#1E293B"/>
      <circle cx="17" cy="34" r="3.5" fill="#FB7185" opacity="0.55"/><circle cx="47" cy="34" r="3.5" fill="#FB7185" opacity="0.55"/>
      <path d="M21 36 Q32 48 43 36" fill="none" stroke="#78350F" stroke-width="3.2" stroke-linecap="round"/>`,
    sad: `
      <circle cx="32" cy="32" r="24" fill="#93C5FD" stroke="#2563EB" stroke-width="2.8"/>
      <circle cx="23" cy="27" r="3" fill="#1E293B"/><circle cx="41" cy="27" r="3" fill="#1E293B"/>
      <path d="M22 44 Q32 35 42 44" fill="none" stroke="#1E3A8A" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M44 33 C47 38 45 42 42 41 C40 40 41 36 44 33 Z" fill="#38BDF8"/>`,
    surprised: `
      <circle cx="32" cy="32" r="24" fill="#FDE68A" stroke="#D97706" stroke-width="2.8"/>
      <circle cx="23" cy="25" r="3.5" fill="#1E293B"/><circle cx="41" cy="25" r="3.5" fill="#1E293B"/>
      <ellipse cx="32" cy="42" rx="6" ry="8" fill="#B91C1C"/>`,
    angry: `
      <circle cx="32" cy="32" r="24" fill="#FCA5A5" stroke="#DC2626" stroke-width="2.8"/>
      <line x1="18" y1="22" x2="28" y2="26" stroke="#7F1D1D" stroke-width="3" stroke-linecap="round"/>
      <line x1="46" y1="22" x2="36" y2="26" stroke="#7F1D1D" stroke-width="3" stroke-linecap="round"/>
      <circle cx="23" cy="29" r="2.8" fill="#1E293B"/><circle cx="41" cy="29" r="2.8" fill="#1E293B"/>
      <path d="M23 44 Q32 37 41 44" fill="none" stroke="#7F1D1D" stroke-width="3" stroke-linecap="round"/>`,
    coat: `
      <path d="M20 14 L32 18 L44 14 L56 28 L47 34 L45 54 H19 L17 34 L8 28 Z" fill="#2563EB" stroke="#1E3A8A" stroke-width="2.4" stroke-linejoin="round"/>
      <line x1="32" y1="18" x2="32" y2="54" stroke="#93C5FD" stroke-width="2.5"/>`,
    tshirt: `
      <path d="M22 14 Q32 22 42 14 L55 24 L48 34 L44 31 V53 H20 V31 L16 34 L9 24 Z" fill="#FACC15" stroke="#CA8A04" stroke-width="2.4" stroke-linejoin="round"/>`,
    umbrella: `
      <path d="M10 34 A22 22 0 0 1 54 34 Z" fill="#EC4899" stroke="#BE185D" stroke-width="2.4"/>
      <path d="M32 34 V52 A4 4 0 0 1 24 52" fill="none" stroke="#475569" stroke-width="3.2" stroke-linecap="round"/>`,
    toothbrush: `
      <line x1="12" y1="50" x2="46" y2="16" stroke="#38BDF8" stroke-width="6" stroke-linecap="round"/>
      <rect x="40" y="9" width="14" height="9" rx="3" transform="rotate(-45 47 13)" fill="#FFF" stroke="#0284C7" stroke-width="2"/>`,
    book: `
      <path d="M10 16 Q21 12 32 18 Q43 12 54 16 V48 Q43 44 32 50 Q21 44 10 48 Z" fill="#FEF3C7" stroke="#2563EB" stroke-width="2.6"/>
      <line x1="32" y1="18" x2="32" y2="50" stroke="#2563EB" stroke-width="2.4"/>`,
    bed: `
      <rect x="8" y="34" width="48" height="14" rx="4" fill="#60A5FA" stroke="#1D4ED8" stroke-width="2.2"/>
      <rect x="10" y="25" width="14" height="9" rx="4" fill="#FFFFFF" stroke="#93C5FD" stroke-width="2"/>
      <line x1="10" y1="22" x2="10" y2="54" stroke="#92400E" stroke-width="4" stroke-linecap="round"/>
      <line x1="54" y1="34" x2="54" y2="54" stroke="#92400E" stroke-width="4" stroke-linecap="round"/>`,
    doctor: `
      <circle cx="32" cy="24" r="14" fill="#FFE0C8" stroke="#D97706" stroke-width="2"/>
      <path d="M14 56 C16 42 24 39 32 39 C40 39 48 42 50 56 Z" fill="#FFFFFF" stroke="#0EA5E9" stroke-width="2.4"/>
      <rect x="29" y="43" width="6" height="10" rx="1" fill="#EF4444"/><rect x="27" y="45" width="10" height="6" rx="1" fill="#EF4444"/>
      <circle cx="27" cy="23" r="2" fill="#1E293B"/><circle cx="37" cy="23" r="2" fill="#1E293B"/>`,
    firefighter: `
      <path d="M14 22 C16 10 48 10 50 22 Z" fill="#EF4444" stroke="#991B1B" stroke-width="2.4"/>
      <circle cx="32" cy="30" r="13" fill="#FFE0C8" stroke="#D97706" stroke-width="2"/>
      <path d="M14 56 C16 44 24 41 32 41 C40 41 48 44 50 56 Z" fill="#DC2626" stroke="#991B1B" stroke-width="2.2"/>
      <rect x="27" y="13" width="10" height="7" rx="2" fill="#FDE047"/>`,
    elephant: `
      <ellipse cx="14" cy="30" rx="9" ry="13" fill="#94A3B8" stroke="#475569" stroke-width="2"/>
      <ellipse cx="50" cy="30" rx="9" ry="13" fill="#94A3B8" stroke="#475569" stroke-width="2"/>
      <circle cx="32" cy="32" r="17" fill="#CBD5E1" stroke="#475569" stroke-width="2.2"/>
      <path d="M32 38 C32 49 36 55 43 52" fill="none" stroke="#94A3B8" stroke-width="7" stroke-linecap="round"/>
      <circle cx="25" cy="29" r="2.6" fill="#1E293B"/><circle cx="39" cy="29" r="2.6" fill="#1E293B"/>`,
    mouse: `
      <circle cx="17" cy="20" r="10" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
      <circle cx="47" cy="20" r="10" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/>
      <circle cx="17" cy="20" r="5" fill="#FDA4AF"/><circle cx="47" cy="20" r="5" fill="#FDA4AF"/>
      <circle cx="32" cy="37" r="16" fill="#E2E8F0" stroke="#64748B" stroke-width="2"/>
      <circle cx="26" cy="34" r="2.4" fill="#1E293B"/><circle cx="38" cy="34" r="2.4" fill="#1E293B"/>
      <circle cx="32" cy="42" r="3" fill="#FB7185"/>`,
    whale: `
      <path d="M10 38 C10 22 26 18 40 24 C46 27 50 32 54 26 L56 36 C50 48 18 52 10 38 Z" fill="#38BDF8" stroke="#0369A1" stroke-width="2.4"/>
      <circle cx="22" cy="34" r="2.5" fill="#0F172A"/>
      <path d="M28 18 Q28 10 22 10 M28 18 Q28 10 34 10" fill="none" stroke="#7DD3FC" stroke-width="2.8" stroke-linecap="round"/>`,
    chick: `
      <circle cx="32" cy="35" r="19" fill="#FDE047" stroke="#CA8A04" stroke-width="2.4"/>
      <circle cx="25" cy="32" r="2.6" fill="#1E293B"/><circle cx="39" cy="32" r="2.6" fill="#1E293B"/>
      <polygon points="32,42 27,36 37,36" fill="#F97316"/>`,
    cow: `
      <ellipse cx="14" cy="24" rx="7" ry="4" fill="#FFF" stroke="#334155" stroke-width="2"/>
      <ellipse cx="50" cy="24" rx="7" ry="4" fill="#FFF" stroke="#334155" stroke-width="2"/>
      <circle cx="32" cy="34" r="19" fill="#FFFFFF" stroke="#334155" stroke-width="2.2"/>
      <circle cx="22" cy="24" r="6" fill="#334155"/><circle cx="42" cy="27" r="5" fill="#334155"/>
      <ellipse cx="32" cy="43" rx="13" ry="8" fill="#FBCFE8" stroke="#DB2777" stroke-width="1.6"/>
      <circle cx="26" cy="32" r="2.4" fill="#1E293B"/><circle cx="38" cy="32" r="2.4" fill="#1E293B"/>`,
    dog: `
      <ellipse cx="14" cy="34" rx="7" ry="14" fill="#92400E"/>
      <ellipse cx="50" cy="34" rx="7" ry="14" fill="#92400E"/>
      <circle cx="32" cy="34" r="18" fill="#D97706" stroke="#92400E" stroke-width="2.2"/>
      <ellipse cx="32" cy="41" rx="10" ry="7" fill="#FEF3C7"/>
      <circle cx="25" cy="31" r="2.6" fill="#1E293B"/><circle cx="39" cy="31" r="2.6" fill="#1E293B"/>
      <ellipse cx="32" cy="38" rx="4" ry="2.8" fill="#1E293B"/>`,
    lion: `
      <circle cx="32" cy="34" r="24" fill="#EA580C" stroke="#9A3412" stroke-width="2.2"/>
      <circle cx="32" cy="34" r="16" fill="#FBBF24" stroke="#B45309" stroke-width="2"/>
      <circle cx="26" cy="31" r="2.5" fill="#1E293B"/><circle cx="38" cy="31" r="2.5" fill="#1E293B"/>
      <polygon points="32,39 28,35 36,35" fill="#7C2D12"/>`,
    bird: `
      <ellipse cx="32" cy="36" rx="18" ry="15" fill="#38BDF8" stroke="#0284C7" stroke-width="2.4"/>
      <ellipse cx="22" cy="37" rx="9" ry="6" fill="#7DD3FC"/>
      <polygon points="48,34 58,37 48,41" fill="#F59E0B"/>
      <circle cx="39" cy="31" r="2.6" fill="#0F172A"/>`,
    nest: `
      <path d="M12 34 Q32 58 52 34 Z" fill="#B45309" stroke="#78350F" stroke-width="2.4"/>
      <ellipse cx="26" cy="32" rx="6" ry="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/>
      <ellipse cx="38" cy="32" rx="6" ry="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/>`,
    heart: `
      <path d="M32 54 C14 42 7 31 7 21 C7 13 13 8 20 8 C25 8 29 11 32 15 C35 11 39 8 44 8 C51 8 57 13 57 21 C57 31 50 42 32 54 Z" fill="#FF4D79" stroke="#BE185D" stroke-width="2.6"/>`,
    leaf: `
      <path d="M14 50 C14 22 32 10 52 12 C52 34 38 52 14 50 Z" fill="#22C55E" stroke="#15803D" stroke-width="2.5"/>
      <path d="M14 50 L44 20" stroke="#DCFCE7" stroke-width="2.5" stroke-linecap="round"/>`,
    lightning: `
      <polygon points="36,6 15,35 30,35 26,58 49,27 34,27" fill="#FACC15" stroke="#B45309" stroke-width="2.4" stroke-linejoin="round"/>`,
    gift: `
      <rect x="12" y="24" width="40" height="32" rx="5" fill="#FF5DA2" stroke="#BE185D" stroke-width="2.4"/>
      <rect x="28" y="24" width="8" height="32" fill="#FDE047"/>
      <rect x="12" y="36" width="40" height="8" fill="#FDE047"/>
      <ellipse cx="25" cy="18" rx="8" ry="5" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>
      <ellipse cx="39" cy="18" rx="8" ry="5" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>`,
    water: `
      <path d="M32 8 C44 24 50 34 50 42 A18 18 0 0 1 14 42 C14 34 20 24 32 8 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="2.5"/>`,
    broom: `
      <line x1="46" y1="8" x2="26" y2="38" stroke="#92400E" stroke-width="4.5" stroke-linecap="round"/>
      <polygon points="20,34 34,42 22,56 10,48" fill="#FBBF24" stroke="#B45309" stroke-width="2.2" stroke-linejoin="round"/>`,
    plug: `
      <rect x="18" y="22" width="28" height="20" rx="6" fill="#EF4444" stroke="#991B1B" stroke-width="2.4"/>
      <line x1="25" y1="10" x2="25" y2="22" stroke="#64748B" stroke-width="4" stroke-linecap="round"/>
      <line x1="39" y1="10" x2="39" y2="22" stroke="#64748B" stroke-width="4" stroke-linecap="round"/>
      <path d="M32 42 V56" stroke="#1E293B" stroke-width="4" stroke-linecap="round"/>`,
    scissors: `
      <circle cx="20" cy="46" r="8" fill="none" stroke="#EF4444" stroke-width="4"/>
      <circle cx="44" cy="46" r="8" fill="none" stroke="#EF4444" stroke-width="4"/>
      <line x1="24" y1="39" x2="46" y2="12" stroke="#64748B" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="40" y1="39" x2="18" y2="12" stroke="#64748B" stroke-width="4.5" stroke-linecap="round"/>`,
  };
  const inner = map[key] || map.star_gold;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">${inner}</svg>`;
}

/**
 * Hoa Bé Ngoan flower rating icon (filled vs empty).
 */
export function renderFlowerBadge(filled = true, size = 28) {
  const petal = filled ? '#FF4D79' : '#E2E8F0';
  const stroke = filled ? '#C81E4B' : '#CBD5E1';
  const center = filled ? '#FFD43B' : '#F1F5F9';
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
    <g fill="${petal}" stroke="${stroke}" stroke-width="1.4">
      <circle cx="20" cy="10" r="6.5"/>
      <circle cx="29.5" cy="17" r="6.5"/>
      <circle cx="26" cy="28" r="6.5"/>
      <circle cx="14" cy="28" r="6.5"/>
      <circle cx="10.5" cy="17" r="6.5"/>
    </g>
    <circle cx="20" cy="20" r="6" fill="${center}" stroke="${stroke}" stroke-width="1.3"/>
  </svg>`;
}

/**
 * Scalable Size Comparison SVG Props (strictly proportional for preschool measurement games).
 */
export function renderSizedProp(kind, scale = 1.0, color = '#25C27A') {
  if (kind === 'tree') {
    const h = Math.round(54 + scale * 86);
    const w = Math.round(h * 0.72);
    return `<svg width="${w}" height="${h}" viewBox="0 0 80 120" aria-hidden="true">
      <rect x="33" y="92" width="14" height="24" rx="4" fill="#8B5A2B"/>
      <polygon points="40,8 72,56 8,56" fill="${color}" stroke="#16794B" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="40,32 76,82 4,82" fill="${color}" stroke="#16794B" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="40,56 78,100 2,100" fill="${color}" stroke="#16794B" stroke-width="3" stroke-linejoin="round"/>
    </svg>`;
  }
  if (kind === 'giraffe') {
    const h = Math.round(58 + scale * 88);
    const w = Math.round(h * 0.65);
    return `<svg width="${w}" height="${h}" viewBox="0 0 80 130" aria-hidden="true">
      <rect x="22" y="95" width="9" height="30" rx="4" fill="#F5B82E"/>
      <rect x="46" y="95" width="9" height="30" rx="4" fill="#F5B82E"/>
      <ellipse cx="38" cy="86" rx="22" ry="15" fill="#FFD04C" stroke="#C98A00" stroke-width="2.5"/>
      <rect x="44" y="24" width="13" height="58" rx="6" fill="#FFD04C" stroke="#C98A00" stroke-width="2.5"/>
      <circle cx="52" cy="22" r="12" fill="#FFD04C" stroke="#C98A00" stroke-width="2.5"/>
      <circle cx="55" cy="20" r="2.3" fill="#2A1C12"/>
      <circle cx="34" cy="84" r="4" fill="#C47420"/><circle cx="48" cy="54" r="3.5" fill="#C47420"/>
    </svg>`;
  }
  if (kind === 'pencil') {
    const w = Math.round(78 + scale * 135);
    return `<svg width="${w}" height="40" viewBox="0 0 220 40" preserveAspectRatio="none" aria-hidden="true">
      <rect x="6" y="8" width="22" height="24" rx="5" fill="#FF8FA3" stroke="#C84660" stroke-width="2.5"/>
      <rect x="28" y="8" width="144" height="24" fill="${color}" stroke="#334155" stroke-width="2.5"/>
      <polygon points="172,8 212,20 172,32" fill="#FDE6B1" stroke="#334155" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="198,15 212,20 198,25" fill="#1F2937"/>
    </svg>`;
  }
  if (kind === 'ball') {
    const d = Math.round(44 + scale * 66);
    return `<svg width="${d}" height="${d}" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="35" fill="${color}" stroke="#1E293B" stroke-width="3"/>
      <path d="M12 24 Q40 42 68 24" fill="none" stroke="#FFF" stroke-width="5" opacity="0.65"/>
      <circle cx="28" cy="24" r="7" fill="#FFF" opacity="0.4"/>
    </svg>`;
  }
  // Bear scaled
  const d = Math.round(52 + scale * 70);
  return renderIconSvg('bear', d);
}

/**
 * Illustrated Time-of-Day & Daily Routine Scenes.
 */
export function renderTimeScene(sceneKey, width = 180, height = 118) {
  const scenes = {
    morning: `
      <rect width="180" height="118" rx="18" fill="#C7ECFF"/>
      <circle cx="48" cy="76" r="24" fill="#FFD43B"/>
      <path d="M0 78 Q90 62 180 82 L180 118 L0 118 Z" fill="#63D471"/>
      <circle cx="132" cy="34" r="14" fill="#FFF"/><circle cx="146" cy="38" r="11" fill="#FFF"/>
      <text x="90" y="106" text-anchor="middle" font-size="14" font-weight="800" fill="#14532D">Mặt trời mọc</text>`,
    noon: `
      <rect width="180" height="118" rx="18" fill="#7CC8FF"/>
      <circle cx="90" cy="34" r="20" fill="#FFCA28" stroke="#FF9800" stroke-width="3"/>
      <path d="M0 84 Q90 76 180 84 L180 118 L0 118 Z" fill="#43B968"/>
      <text x="90" y="106" text-anchor="middle" font-size="14" font-weight="800" fill="#FFF">Nắng đứng bóng</text>`,
    afternoon: `
      <rect width="180" height="118" rx="18" fill="#FFB37B"/>
      <circle cx="138" cy="74" r="22" fill="#FF6B4A"/>
      <path d="M0 82 Q90 70 180 84 L180 118 L0 118 Z" fill="#4F9D69"/>
      <circle cx="48" cy="34" r="12" fill="#FFE8D6"/><circle cx="62" cy="38" r="10" fill="#FFE8D6"/>
      <text x="90" y="106" text-anchor="middle" font-size="14" font-weight="800" fill="#FFF">Hoàng hôn chiều</text>`,
    night: `
      <rect width="180" height="118" rx="18" fill="#1F2E5A"/>
      <path d="M58 24 A20 20 0 1 0 78 52 A15 15 0 1 1 58 24 Z" fill="#FFE566"/>
      <circle cx="118" cy="28" r="3" fill="#FFF"/><circle cx="144" cy="46" r="2.5" fill="#FFE566"/>
      <circle cx="102" cy="54" r="2.2" fill="#FFF"/><circle cx="28" cy="42" r="2.5" fill="#FFF"/>
      <path d="M0 86 Q90 78 180 88 L180 118 L0 118 Z" fill="#2A406F"/>
      <text x="90" y="106" text-anchor="middle" font-size="14" font-weight="800" fill="#E2E8F0">Trăng &amp; Sao</text>`,

    // Story sequence scenes
    seed: `<rect width="180" height="118" rx="18" fill="#E9F9FF"/><rect y="78" width="180" height="40" fill="#A66D3B"/><ellipse cx="90" cy="86" rx="14" ry="9" fill="#6E401A"/><text x="90" y="34" text-anchor="middle" font-size="15" font-weight="800" fill="#1F2A44">Gieo hạt giống</text>`,
    sprout: `<rect width="180" height="118" rx="18" fill="#E9F9FF"/><rect y="82" width="180" height="36" fill="#A66D3B"/><path d="M90 84 V56" stroke="#22A858" stroke-width="5" stroke-linecap="round"/><ellipse cx="78" cy="58" rx="12" ry="7" transform="rotate(-24 78 58)" fill="#34D37C"/><ellipse cx="102" cy="58" rx="12" ry="7" transform="rotate(24 102 58)" fill="#34D37C"/><text x="90" y="30" text-anchor="middle" font-size="15" font-weight="800" fill="#1F2A44">Nảy cây mầm</text>`,
    bloom: `<rect width="180" height="118" rx="18" fill="#E9F9FF"/><rect y="86" width="180" height="32" fill="#63C76A"/><path d="M90 88 V52" stroke="#1E9E5A" stroke-width="5"/><circle cx="90" cy="42" r="14" fill="#FF5DA2"/><circle cx="90" cy="42" r="7" fill="#FFD43B"/><text x="90" y="22" text-anchor="middle" font-size="14" font-weight="800" fill="#1F2A44">Hoa nở rực rỡ</text>`,

    egg: `<rect width="180" height="118" rx="18" fill="#FFF7E0"/><ellipse cx="90" cy="70" rx="22" ry="28" fill="#FFF" stroke="#D9A86C" stroke-width="3"/><text x="90" y="26" text-anchor="middle" font-size="15" font-weight="800" fill="#5A3900">Quả trứng tròn</text>`,
    crack: `<rect width="180" height="118" rx="18" fill="#FFF7E0"/><ellipse cx="90" cy="72" rx="22" ry="26" fill="#FFF" stroke="#D9A86C" stroke-width="3"/><polyline points="71,68 82,60 90,72 99,60 110,68" fill="none" stroke="#7A4F1E" stroke-width="3"/><text x="90" y="26" text-anchor="middle" font-size="15" font-weight="800" fill="#5A3900">Trứng tách vỏ</text>`,
    chick: `<rect width="180" height="118" rx="18" fill="#FFF7E0"/><circle cx="90" cy="70" r="22" fill="#FFD93D" stroke="#E09B00" stroke-width="2.5"/><circle cx="83" cy="66" r="2.6" fill="#222"/><circle cx="97" cy="66" r="2.6" fill="#222"/><polygon points="90,77 85,72 95,72" fill="#FF7B00"/><text x="90" y="26" text-anchor="middle" font-size="15" font-weight="800" fill="#5A3900">Gà con chào đời</text>`,

    dough: `<rect width="180" height="118" rx="18" fill="#FFF1F5"/><ellipse cx="90" cy="78" rx="34" ry="18" fill="#FDE6B1" stroke="#D4A359" stroke-width="3"/><text x="90" y="28" text-anchor="middle" font-size="15" font-weight="800" fill="#7A2444">Nhào bột bánh</text>`,
    bake: `<rect width="180" height="118" rx="18" fill="#FFF1F5"/><rect x="52" y="44" width="76" height="54" rx="10" fill="#FF9E44" stroke="#C9640E" stroke-width="3"/><rect x="64" y="56" width="52" height="30" rx="6" fill="#FFE082"/><text x="90" y="28" text-anchor="middle" font-size="15" font-weight="800" fill="#7A2444">Nướng trong lò</text>`,
    cake: `<rect width="180" height="118" rx="18" fill="#FFF1F5"/><rect x="58" y="64" width="64" height="32" rx="8" fill="#FF7EB3" stroke="#C93B77" stroke-width="2.5"/><rect x="87" y="44" width="6" height="20" fill="#3B82F6"/><circle cx="90" cy="40" r="5" fill="#FFB800"/><text x="90" y="26" text-anchor="middle" font-size="15" font-weight="800" fill="#7A2444">Bánh thơm ngon</text>`,
  };
  const inner = scenes[sceneKey] || scenes.morning;
  return `<svg width="${width}" height="${height}" viewBox="0 0 180 118" aria-hidden="true">${inner}</svg>`;
}

/**
 * Kid-friendly Analog Clock (Exact Hours: minute hand at 12, color-coded hour hand).
 */
export function renderAnalogClock(hour = 7, size = 176) {
  const h = ((hour - 1 + 12) % 12) + 1;
  const hourAngle = (h % 12) * 30;
  let numbers = '';
  for (let i = 1; i <= 12; i++) {
    const rad = ((i * 30 - 90) * Math.PI) / 180;
    const x = 100 + Math.cos(rad) * 70;
    const y = 100 + Math.sin(rad) * 70 + 6;
    const highlight = i === h ? '#E11D48' : '#1F2A44';
    const weight = i === h ? '900' : '700';
    numbers += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-family="Baloo 2, sans-serif" font-size="17" font-weight="${weight}" fill="${highlight}">${i}</text>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 200 200" aria-label="Đồng hồ chỉ ${h} giờ đúng">
    <circle cx="100" cy="100" r="92" fill="#FFFDF5" stroke="#2E9BFF" stroke-width="10"/>
    <circle cx="100" cy="100" r="84" fill="none" stroke="#DCEEFF" stroke-width="3"/>
    ${numbers}
    <!-- Minute hand pointing to 12 (Blue) -->
    <line x1="100" y1="100" x2="100" y2="38" stroke="#2E9BFF" stroke-width="6" stroke-linecap="round"/>
    <!-- Hour hand pointing to target hour (Red) -->
    <line x1="100" y1="100" x2="100" y2="56" stroke="#FF4D5A" stroke-width="8.5" stroke-linecap="round" transform="rotate(${hourAngle} 100 100)"/>
    <circle cx="100" cy="100" r="8" fill="#1F2A44"/>
    <circle cx="100" cy="100" r="3.5" fill="#FFD43B"/>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Animated mascots & certificate ornaments (original artwork, XML-clean)
// ---------------------------------------------------------------------------

let _svgSeq = 0;

const MASCOT_CSS = `.ctk-m-body,.ctk-bob{transform-box:fill-box;transform-origin:50% 100%;animation:ctk-bob 2.4s ease-in-out infinite}
.ctk-m-arm{transform-box:fill-box;transform-origin:10% 90%;animation:ctk-wave 1.8s ease-in-out infinite}
.ctk-m-eyes{transform-box:fill-box;transform-origin:50% 50%;animation:ctk-blink 4.2s infinite}
.ctk-m-note,.ctk-note{transform-box:fill-box;transform-origin:50% 50%;animation:ctk-float 3s ease-in-out infinite}
@keyframes ctk-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.5px)}}
@keyframes ctk-wave{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-16deg)}}
@keyframes ctk-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(0.1)}}
@keyframes ctk-float{0%,100%{transform:translateY(0);opacity:1}50%{transform:translateY(-4px);opacity:0.75}}
@media (prefers-reduced-motion: reduce){.ctk-m-body,.ctk-bob,.ctk-m-arm,.ctk-m-eyes,.ctk-m-note,.ctk-note{animation:none}}`;

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined' && !!window?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch {
    return false;
  }
}

function resolveAnimate(opt) {
  return opt !== false && !prefersReducedMotion();
}

function ensureMascotStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById('ctk-mascot-css')) return;
  const el = document.createElement('style');
  el.id = 'ctk-mascot-css';
  el.textContent = MASCOT_CSS;
  document.head.appendChild(el);
}

const fx = (v) => +Number(v).toFixed(2);

function mascotMarkup(id, a) {
  const c = (n) => (a ? ` class="${n}"` : '');
  const note = (x, y, col) =>
    `<g${c('ctk-m-note ctk-note')}><ellipse cx="${x}" cy="${y}" rx="4" ry="3" fill="${col}"/><path d="M${fx(x + 3.6)} ${y}V${y - 12}q5 1 5 6" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/></g>`;
  const spark = (x, y, s, col) =>
    `<g${c('ctk-m-note ctk-note')}><path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="${col}"/></g>`;
  const eyes = (pts, r = 3.2) =>
    `<g${c('ctk-m-eyes')}>${pts
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1F2A44"/><circle cx="${fx(x + r * 0.35)}" cy="${fx(y - r * 0.35)}" r="${fx(r * 0.35)}" fill="#FFFFFF"/>`)
      .join('')}</g>`;
  const cheeks = (pts, r = 4) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FF8FA3" opacity="0.6"/>`).join('');

  const shark = (tx, ty, s, col) => `<g transform="translate(${tx} ${ty}) scale(${s})"><g${c('ctk-m-body')}>
    <path d="M70 50L88 36L83 50L88 64Z" fill="${col}"/>
    <path d="M38 33L46 14L56 34Z" fill="${col}"/>
    <path d="M12 52Q18 30 44 32Q68 34 74 50Q68 68 44 68Q20 72 12 52Z" fill="${col}"/>
    <path d="M16 56Q40 68 70 54Q66 66 44 68Q24 70 16 56Z" fill="#E0F2FE"/>
    <g${c('ctk-m-arm')}><path d="M42 60Q50 76 38 78Q40 68 42 60Z" fill="#0369A1"/></g>
    ${eyes([[28, 46]], 3)}
    <circle cx="22" cy="55" r="3.4" fill="#FF8FA3" opacity="0.65"/>
    <path d="M24 58Q32 64 40 58" fill="none" stroke="#0C4A6E" stroke-width="2" stroke-linecap="round"/>
    <path d="M28 59.5L30 62L32 60.3M34 61L36 62.5L38 59.5" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="1.2"/>
  </g></g>`;

  const panda = (tx, ty, s) => `<g transform="translate(${tx} ${ty}) scale(${s})"><g${c('ctk-m-body')}>
    <ellipse cx="0" cy="24" rx="16" ry="14" fill="#FFFFFF" stroke="#1E293B" stroke-width="2"/>
    <ellipse cx="-15" cy="24" rx="5" ry="9" fill="#1E293B"/>
    <g${c('ctk-m-arm')}><ellipse cx="15" cy="24" rx="5" ry="9" fill="#1E293B"/></g>
    <circle cx="-15" cy="-14" r="7" fill="#1E293B"/><circle cx="15" cy="-14" r="7" fill="#1E293B"/>
    <circle cx="0" cy="0" r="20" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
    <ellipse cx="-8" cy="-2" rx="5.5" ry="7" transform="rotate(20 -8 -2)" fill="#1E293B"/>
    <ellipse cx="8" cy="-2" rx="5.5" ry="7" transform="rotate(-20 8 -2)" fill="#1E293B"/>
    <g${c('ctk-m-eyes')}><circle cx="-8" cy="-3" r="2" fill="#FFFFFF"/><circle cx="8" cy="-3" r="2" fill="#FFFFFF"/></g>
    <ellipse cx="0" cy="5" rx="3.2" ry="2.2" fill="#1E293B"/>
    <path d="M-4 9Q0 13 4 9" fill="none" stroke="#1E293B" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="-14" cy="8" r="3.4" fill="#FF8FA3" opacity="0.7"/><circle cx="14" cy="8" r="3.4" fill="#FF8FA3" opacity="0.7"/>
  </g></g>`;

  const kid = (cx, cap, cape, shirt, arm) => `<g${c('ctk-m-body')}>
    <path d="M${cx - 10} 58Q${cx - 24} 66 ${cx - 22} 84L${cx - 6} 76Z" fill="${cape}"/>
    <rect x="${cx - 8}" y="56" width="16" height="20" rx="6" fill="${shirt}"/>
    <ellipse cx="${cx - 4}" cy="80" rx="4.5" ry="3" fill="#1F2A44"/><ellipse cx="${cx + 4}" cy="80" rx="4.5" ry="3" fill="#1F2A44"/>
    ${arm ? `<g${c('ctk-m-arm')}><path d="M${cx + 7} 60L${cx + 16} 49" stroke="#FFD9B8" stroke-width="4.5" stroke-linecap="round" fill="none"/></g>` : ''}
    <circle cx="${cx}" cy="45" r="12" fill="#FFD9B8"/>
    <path d="M${cx - 12} 42Q${cx} 26 ${cx + 12} 42Z" fill="${cap}"/>
    <path d="M${cx - 1} 42H${cx + 16}" stroke="${cap}" stroke-width="4" stroke-linecap="round"/>
    ${eyes([[cx - 4.5, 47], [cx + 4.5, 47]], 1.9)}
    <path d="M${cx - 3.5} 52Q${cx} 55.5 ${cx + 3.5} 52" fill="none" stroke="#B83B5E" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="${cx - 8}" cy="51" r="2" fill="#FF8FA3" opacity="0.6"/><circle cx="${cx + 8}" cy="51" r="2" fill="#FF8FA3" opacity="0.6"/>
  </g>`;

  switch (id) {
    case 'twins':
      return `${kid(30, '#EF4444', '#3B82F6', '#2563EB', false)}${kid(66, '#2563EB', '#EF4444', '#F97316', true)}${spark(48, 18, 7, '#FACC15')}${spark(12, 30, 4, '#F97316')}${spark(84, 26, 4, '#38BDF8')}`;
    case 'shark':
      return `${shark(2, -6, 1, '#0EA5E9')}${shark(8, 66, 0.38, '#38BDF8')}${shark(50, 68, 0.38, '#22D3EE')}<g${c('ctk-m-note ctk-note')}><circle cx="80" cy="14" r="5" fill="none" stroke="#22D3EE" stroke-width="2"/><circle cx="70" cy="8" r="3" fill="none" stroke="#67E8F9" stroke-width="1.8"/><circle cx="86" cy="30" r="3" fill="none" stroke="#67E8F9" stroke-width="1.8"/></g>`;
    case 'panda':
      return `<rect x="84" y="10" width="5" height="78" rx="2" fill="#22C55E"/><path d="M84 34H89M84 60H89" stroke="#15803D" stroke-width="2"/><path d="M89 30Q96 24 95 16Q88 20 89 30ZM84 52Q76 48 76 40Q84 42 84 52Z" fill="#4ADE80"/>${panda(34, 44, 1)}${panda(64, 64, 0.68)}${spark(14, 14, 5, '#FACC15')}`;
    case 'sprout':
      return `<g${c('ctk-m-body')}>
    <path d="M48 36Q48 28 48 22" fill="none" stroke="#15803D" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M48 24Q30 8 22 26Q38 34 48 24Z" fill="#22C55E"/><path d="M48 24Q66 8 76 24Q60 34 48 24Z" fill="#4ADE80"/>
    <ellipse cx="38" cy="86" rx="7" ry="3.2" fill="#15803D"/><ellipse cx="58" cy="86" rx="7" ry="3.2" fill="#15803D"/>
    <ellipse cx="48" cy="60" rx="25" ry="25" fill="#86EFAC" stroke="#15803D" stroke-width="3"/>
    <path d="M60 34L69 29L68 40Z M60 34L51 29L52 40Z" fill="#EC4899"/><circle cx="60" cy="34" r="3" fill="#F9A8D4"/>
    <g${c('ctk-m-arm')}><path d="M71 64Q84 58 84 46" fill="none" stroke="#15803D" stroke-width="4" stroke-linecap="round"/><circle cx="84" cy="44" r="4" fill="#86EFAC" stroke="#15803D" stroke-width="2"/></g>
    ${eyes([[40, 58], [56, 58]], 3.2)}
    <ellipse cx="48" cy="69" rx="4.5" ry="5" fill="#B91C1C"/>
    ${cheeks([[32, 66], [64, 66]], 4.2)}
  </g>${note(12, 34, '#EC4899')}${note(16, 58, '#F59E0B')}`;
    case 'hero-flash':
      return `<path d="M34 54Q8 62 12 88L40 74Z" fill="#FACC15"/><path d="M62 54Q88 62 84 88L56 74Z" fill="#F59E0B"/><g${c('ctk-m-body')}>
    <rect x="39" y="78" width="8" height="10" rx="3" fill="#1D4ED8"/><rect x="49" y="78" width="8" height="10" rx="3" fill="#1D4ED8"/>
    <rect x="36" y="54" width="24" height="26" rx="8" fill="#EF4444"/>
    <path d="M50 56L42 68H48L45 78L55 64H49Z" fill="#FACC15"/>
    <g${c('ctk-m-arm')}><path d="M60 58L74 44" stroke="#FFD9B8" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="75" cy="42" r="4.5" fill="#FFD9B8"/></g>
    <circle cx="48" cy="36" r="17" fill="#FFD9B8"/>
    <path d="M31 31Q48 22 65 31L63 42Q48 36 33 42Z" fill="#EF4444"/>
    <path d="M31 30Q48 8 65 30Q48 22 31 30Z" fill="#EF4444"/>
    ${eyes([[41, 36], [55, 36]], 2.4)}
    <path d="M42 47Q48 52 54 47" fill="none" stroke="#B83B5E" stroke-width="2" stroke-linecap="round"/>
    ${cheeks([[35, 45], [61, 45]], 2.6)}
  </g>${spark(14, 24, 6, '#FACC15')}${spark(82, 18, 5, '#38BDF8')}`;
    case 'capybara':
      return `<g${c('ctk-m-body')}>
    <ellipse cx="48" cy="74" rx="30" ry="16" fill="#A8704A"/>
    <circle cx="30" cy="30" r="6" fill="#A8704A"/><circle cx="66" cy="30" r="6" fill="#A8704A"/>
    <rect x="28" y="26" width="40" height="38" rx="18" fill="#B9835A"/>
    <ellipse cx="48" cy="52" rx="15" ry="10" fill="#D9A878"/>
    <ellipse cx="42" cy="49" rx="2" ry="1.4" fill="#5B3A22"/><ellipse cx="54" cy="49" rx="2" ry="1.4" fill="#5B3A22"/>
    <path d="M43 55Q48 59 53 55" fill="none" stroke="#5B3A22" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="48" cy="22" r="7" fill="#FB923C"/><path d="M48 16Q52 10 57 13Q53 18 48 16Z" fill="#22C55E"/>
    <g${c('ctk-m-arm')}><ellipse cx="78" cy="68" rx="5" ry="8" transform="rotate(-20 78 68)" fill="#A8704A"/></g>
    ${eyes([[38, 40], [58, 40]], 2.6)}
    ${cheeks([[32, 52], [64, 52]], 3.4)}
  </g>${note(12, 30, '#F59E0B')}${spark(84, 22, 5, '#38BDF8')}`;
    case 'cloud-bunny': {
      const cl = '<circle cx="32" cy="64" r="16"/><circle cx="50" cy="56" r="20"/><circle cx="68" cy="65" r="14"/><rect x="32" y="62" width="36" height="18" rx="9"/>';
      return `<g${c('ctk-m-body')}>
    <ellipse cx="38" cy="24" rx="6" ry="16" fill="#FFFFFF" stroke="#93C5FD" stroke-width="2.5"/><ellipse cx="60" cy="24" rx="6" ry="16" fill="#FFFFFF" stroke="#93C5FD" stroke-width="2.5"/>
    <ellipse cx="38" cy="26" rx="2.8" ry="10" fill="#FBCFE8"/><ellipse cx="60" cy="26" rx="2.8" ry="10" fill="#FBCFE8"/>
    <g fill="#93C5FD" stroke="#93C5FD" stroke-width="5" stroke-linejoin="round">${cl}</g>
    <g fill="#FFFFFF">${cl}</g>
    <g${c('ctk-m-arm')}><circle cx="82" cy="58" r="5" fill="#FFFFFF" stroke="#93C5FD" stroke-width="2"/></g>
    ${eyes([[42, 58], [58, 58]], 3)}
    <path d="M46 64Q50 68 54 64" fill="none" stroke="#DB2777" stroke-width="1.8" stroke-linecap="round"/><circle cx="50" cy="62" r="1.8" fill="#F472B6"/>
    ${cheeks([[34, 64], [66, 64]], 3.6)}
  </g>${spark(12, 40, 5, '#FACC15')}${note(86, 30, '#60A5FA')}`;
    }
    case 'dino':
      return `<g${c('ctk-m-body')}>
    <path d="M32 28L36 14L42 26Z M43 24L48 8L54 24Z M55 26L60 14L65 28Z" fill="#FB923C"/>
    <ellipse cx="48" cy="76" rx="24" ry="14" fill="#22C55E"/><ellipse cx="48" cy="78" rx="14" ry="10" fill="#BBF7D0"/>
    <circle cx="48" cy="44" r="23" fill="#4ADE80" stroke="#15803D" stroke-width="2.5"/>
    <g${c('ctk-m-arm')}><path d="M70 72Q82 68 82 58" fill="none" stroke="#22C55E" stroke-width="6" stroke-linecap="round"/></g>
    ${eyes([[39, 40], [57, 40]], 3.2)}
    <ellipse cx="48" cy="52" rx="10" ry="6" fill="#BBF7D0"/><circle cx="45" cy="50" r="1.3" fill="#15803D"/><circle cx="51" cy="50" r="1.3" fill="#15803D"/>
    <path d="M42 55Q48 60 54 55" fill="none" stroke="#15803D" stroke-width="2" stroke-linecap="round"/>
    ${cheeks([[30, 50], [66, 50]], 3.6)}
  </g>${note(12, 32, '#EC4899')}${spark(84, 20, 5, '#FACC15')}`;
    case 'melon':
    default:
      return `<g${c('ctk-m-body')}>
    <path d="M48 24Q48 14 56 8" fill="none" stroke="#15803D" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="57" cy="8" r="3.2" fill="#FACC15"/><path d="M48 18Q58 16 60 22Q52 24 48 18Z" fill="#22C55E"/>
    <circle cx="48" cy="56" r="32" fill="#4ADE80" stroke="#15803D" stroke-width="3"/>
    <g fill="none" stroke="#16A34A" stroke-width="5" stroke-linecap="round" opacity="0.6"><path d="M48 25Q40 56 48 86"/><path d="M32 31Q22 56 32 82"/><path d="M64 31Q74 56 64 82"/></g>
    <g${c('ctk-m-arm')}><path d="M78 58Q90 50 89 38" fill="none" stroke="#15803D" stroke-width="4.5" stroke-linecap="round"/><circle cx="89" cy="36" r="4" fill="#4ADE80" stroke="#15803D" stroke-width="2"/></g>
    ${eyes([[38, 52], [58, 52]], 3.6)}
    <path d="M40 62Q48 73 56 62Z" fill="#B91C1C"/>
    ${cheeks([[30, 61], [66, 61]], 4.6)}
  </g>${note(10, 30, '#EF4444')}${note(14, 54, '#3B82F6')}${spark(82, 14, 4, '#FACC15')}`;
  }
}

const MASCOT_IDS = ['melon', 'twins', 'shark', 'panda', 'sprout', 'hero-flash', 'capybara', 'cloud-bunny', 'dino'];

/**
 * Animated (or static) mascot. 96x96 viewBox. Animation classes:
 * .ctk-m-body (bob) .ctk-m-arm (wave) .ctk-m-eyes (blink) .ctk-m-note (floating notes/sparkles).
 */
export function renderAnimatedMascot(mascotId, size = 72, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const id = MASCOT_IDS.includes(mascotId) ? mascotId : 'melon';
  const animate = resolveAnimate(opts.animate);
  if (animate) ensureMascotStyles();
  const px = Math.max(8, Number(size) || 72);
  const extra = opts.className ? ` ${String(opts.className).replace(/[^\w\- ]/g, '')}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 96 96" class="ctk-mascot-svg ctk-mascot-${id}${animate ? ' ctk-animated' : ''}${extra}" aria-hidden="true">${mascotMarkup(id, animate)}</svg>`;
}

function starPoints(cx, cy, R, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const ang = (-90 + i * 36) * (Math.PI / 180);
    const rad = i % 2 === 0 ? R : r;
    pts.push(`${fx(cx + Math.cos(ang) * rad)},${fx(cy + Math.sin(ang) * rad)}`);
  }
  return pts.join(' ');
}

// Small icons for the 4 classic themes (96x96 box)
function classicOrnament(themeId, a) {
  const c = (n) => (a ? ` class="${n}"` : '');
  switch (themeId) {
    case 'star':
      return `<g${c('ctk-m-note ctk-note')}><polygon points="${starPoints(48, 52, 32, 14)}" fill="#FFD43B" stroke="#D97706" stroke-width="3" stroke-linejoin="round"/></g><circle cx="42" cy="48" r="2.4" fill="#92400E"/><circle cx="54" cy="48" r="2.4" fill="#92400E"/><path d="M42 57Q48 62 54 57" fill="none" stroke="#92400E" stroke-width="2" stroke-linecap="round"/><path d="M14 20L16 14L18 20L24 22L18 24L16 30L14 24L8 22Z" fill="#FDE68A"/>`;
    case 'crown':
      return `<g${c('ctk-m-body')}><path d="M18 76L14 36L36 54L48 26L60 54L82 36L78 76Z" fill="#FACC15" stroke="#6D28D9" stroke-width="3.5" stroke-linejoin="round"/><rect x="18" y="68" width="60" height="10" rx="4" fill="#8B68F6" stroke="#6D28D9" stroke-width="2.5"/><circle cx="48" cy="26" r="5" fill="#EF4444"/><circle cx="14" cy="36" r="4.5" fill="#38BDF8"/><circle cx="82" cy="36" r="4.5" fill="#38BDF8"/><circle cx="48" cy="55" r="4" fill="#EC4899"/></g>`;
    case 'garden': {
      let petals = '';
      for (let i = 0; i < 8; i++) petals += `<ellipse cx="48" cy="26" rx="7" ry="12" transform="rotate(${i * 45} 48 42)" fill="#FFD43B" stroke="#D97706" stroke-width="1.5"/>`;
      return `<path d="M48 54V90" stroke="#059669" stroke-width="4" stroke-linecap="round"/><path d="M48 76Q64 66 72 74Q60 84 48 76Z" fill="#34D399"/><g${c('ctk-m-body')}>${petals}<circle cx="48" cy="42" r="10" fill="#92400E"/></g>`;
    }
    case 'rose':
    default:
      return `<g${c('ctk-m-body')}><path d="M48 62V92" stroke="#059669" stroke-width="4" stroke-linecap="round"/><path d="M48 80Q34 72 28 78Q38 88 48 80Z" fill="#34D399"/><circle cx="48" cy="40" r="26" fill="#FF7EB3" stroke="#E11D48" stroke-width="3"/><circle cx="48" cy="40" r="17" fill="#FF5DA2"/><path d="M48 40m-7 0a7 7 0 1 1 7 7a11 11 0 1 1 -11 -13" fill="none" stroke="#E11D48" stroke-width="2.5" stroke-linecap="round"/></g>`;
  }
}

/**
 * Official Collectible "Phiếu Bé Ngoan" Certificate SVG (Print & PNG Export Ready!).
 * Supports Admin custom background image, custom org/title/signer, and optional child photo medallion.
 */
export function renderCertificateSvg(cert, childName, customBgUrl = null, options = null) {
  const theme = CERT_THEMES[cert.theme] || CERT_THEMES.rose;
  const flowers = Math.max(1, Math.min(3, Number(cert.flowers || 3)));
  const dateStr = formatDateVN(cert.awarded_at) || formatDateVN(new Date().toISOString());
  const opts = options && typeof options === 'object' ? options : {};

  const rawOrg = String(opts.certOrg || '🌸 CÔ TRANG KIDS 🌸').trim();
  const orgSize = rawOrg.length > 28 ? 16 : rawOrg.length > 22 ? 19 : 22;

  const rawTitle = String(cert.title || opts.certTitle || 'PHIẾU BÉ NGOAN').trim();
  const titleSize = rawTitle.length > 34 ? 28 : rawTitle.length > 26 ? 33 : 39;

  const rawChild = String(childName || 'Bé Ngoan').trim();
  const childSize = rawChild.length > 24 ? 24 : rawChild.length > 18 ? 29 : 34;

  const rawReason = String(cert.reason || '').trim();
  const reasonSize = rawReason.length > 62 ? 15 : rawReason.length > 48 ? 17 : 19;

  const defaultSigner = opts.signerName
    ? opts.signerRole
      ? `${opts.signerName} • ${opts.signerRole}`
      : opts.signerName
    : 'Cô Trang Kids';
  const rawIssuer = String(cert.issuer_name || defaultSigner).trim();
  const issuerSize = rawIssuer.length > 32 ? 14 : rawIssuer.length > 24 ? 16 : 19;

  // Wrap praise note cleanly across up to 3 lines without cutting off user text silently
  const wrappedLines = wrapSvgLines(cert.praise_note || opts.defaultNote || '', 58, 3);
  const noteSize = wrappedLines.length >= 3 ? 14.5 : 16.5;
  const noteYPositions =
    wrappedLines.length === 1
      ? [386]
      : wrappedLines.length === 2
        ? [372, 398]
        : [364, 384, 404];
  const noteTexts = wrappedLines
    .map((ln, idx) => {
      const prefix = idx === 0 ? '“' : '';
      const suffix = idx === wrappedLines.length - 1 ? '”' : '';
      return `<text x="400" y="${noteYPositions[idx]}" text-anchor="middle" font-family="'Nunito', sans-serif" font-size="${noteSize}" font-weight="700" fill="#3E4C6A">${prefix}${esc(ln)}${suffix}</text>`;
    })
    .join('\n    ');

  let flowerRow = '';
  const startX = 338;
  for (let i = 0; i < 3; i++) {
    const cx = startX + i * 62;
    const filled = i < flowers;
    const pf = filled ? '#FF4D79' : '#E2E8F0';
    const ps = filled ? '#BE185D' : '#CBD5E1';
    flowerRow += `
      <g transform="translate(${cx}, 122)">
        <circle cx="0" cy="-11" r="7.5" fill="${pf}" stroke="${ps}" stroke-width="1.5"/>
        <circle cx="10.5" cy="-3.5" r="7.5" fill="${pf}" stroke="${ps}" stroke-width="1.5"/>
        <circle cx="6.5" cy="9" r="7.5" fill="${pf}" stroke="${ps}" stroke-width="1.5"/>
        <circle cx="-6.5" cy="9" r="7.5" fill="${pf}" stroke="${ps}" stroke-width="1.5"/>
        <circle cx="-10.5" cy="-3.5" r="7.5" fill="${pf}" stroke="${ps}" stroke-width="1.5"/>
        <circle cx="0" cy="0" r="6.8" fill="${filled ? '#FFD43B' : '#F8FAFC'}" stroke="${ps}" stroke-width="1.5"/>
      </g>`;
  }

  const cidKey = esc(cert.id || 'x');
  const u = `${cidKey}_${++_svgSeq}`;
  const animate = resolveAnimate(opts.animate);
  if (animate) ensureMascotStyles();
  const customBgLayer = customBgUrl
    ? `<clipPath id="certClip_${u}"><rect x="12" y="12" width="776" height="516" rx="30"/></clipPath>
       <image href="${esc(customBgUrl)}" x="12" y="12" width="776" height="516" preserveAspectRatio="xMidYMid slice" clip-path="url(#certClip_${u})" opacity="0.34"/>`
    : '';

  const childPhotoLayer = opts.childPhotoUrl
    ? `<clipPath id="childPhotoClip_${u}"><circle cx="104" cy="136" r="44"/></clipPath>
       <circle cx="104" cy="136" r="49" fill="#FFFFFF" stroke="#FFD43B" stroke-width="4.5"/>
       <image href="${esc(opts.childPhotoUrl)}" x="60" y="92" width="88" height="88" preserveAspectRatio="xMidYMid slice" clip-path="url(#childPhotoClip_${u})"/>`
    : '';

  const mascotThemes = ['melon', 'twins', 'shark', 'panda', 'sprout'];
  const deco = mascotThemes.includes(theme.id) ? mascotMarkup(theme.id, animate) : classicOrnament(theme.id, animate);
  const decoLayer = `<g${animate ? ' class="ctk-mascot"' : ''} transform="translate(30 198) scale(1.05)">${deco}</g>
    <g${animate ? ' class="ctk-mascot"' : ''} transform="translate(770 198) scale(-1.05 1.05)">${deco}</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 540" width="800" height="540">
    <defs>
      <linearGradient id="certBg_${u}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${theme.bg1}"/>
        <stop offset="100%" stop-color="${theme.bg2}"/>
      </linearGradient>
    </defs>
    <!-- Outer Card -->
    <rect x="8" y="8" width="784" height="524" rx="34" fill="url(#certBg_${u})" stroke="${theme.border}" stroke-width="8"/>
    ${customBgLayer}
    ${decoLayer}
    <rect x="24" y="24" width="752" height="492" rx="24" fill="none" stroke="${theme.border}" stroke-width="2.5" stroke-dasharray="10 7"/>

    <!-- Corner sparkles -->
    <circle cx="64" cy="64" r="14" fill="#FFD43B" opacity="0.55"/>
    <circle cx="736" cy="64" r="14" fill="#FFD43B" opacity="0.55"/>
    <circle cx="64" cy="476" r="14" fill="#FFD43B" opacity="0.55"/>
    <circle cx="736" cy="476" r="14" fill="#FFD43B" opacity="0.55"/>

    <!-- Top Ribbon -->
    <rect x="180" y="42" width="440" height="42" rx="21" fill="${theme.border}"/>
    <text x="400" y="69" text-anchor="middle" font-family="'Baloo 2', 'Arial Rounded MT Bold', sans-serif" font-size="${orgSize}" font-weight="800" fill="#FFFFFF">${esc(rawOrg)}</text>

    ${childPhotoLayer}

    <!-- 3 Hoa Bé Ngoan -->
    ${flowerRow}

    <!-- Main Title -->
    <text x="400" y="182" text-anchor="middle" font-family="'Baloo 2', 'Arial Rounded MT Bold', sans-serif" font-size="${titleSize}" font-weight="800" fill="${theme.accent}">${esc(rawTitle)}</text>

    <!-- Awarded To -->
    <text x="400" y="218" text-anchor="middle" font-family="'Nunito', sans-serif" font-size="19" font-weight="700" fill="#52607D">Thân tặng bạn nhỏ chăm ngoan:</text>
    <rect x="150" y="232" width="500" height="58" rx="29" fill="#FFFFFF" stroke="${theme.border}" stroke-width="3"/>
    <text x="400" y="271" text-anchor="middle" font-family="'Baloo 2', 'Arial Rounded MT Bold', sans-serif" font-size="${childSize}" font-weight="800" fill="#1F2A44">${esc(rawChild)}</text>

    <!-- Reason -->
    <text x="400" y="324" text-anchor="middle" font-family="'Nunito', sans-serif" font-size="${reasonSize}" font-weight="800" fill="#1F2A44">${esc(rawReason)}</text>

    <!-- Praise note box -->
    <rect x="76" y="340" width="648" height="80" rx="18" fill="rgba(255,255,255,0.84)" stroke="#E2E8F0" stroke-width="2"/>
    ${noteTexts}

    <!-- Footer Signatures & Official Seal -->
    <text x="95" y="458" font-family="'Nunito', sans-serif" font-size="15" font-weight="700" fill="#64748B">Ngày khen thưởng</text>
    <text x="95" y="484" font-family="'Baloo 2', sans-serif" font-size="20" font-weight="800" fill="#1F2A44">${esc(dateStr)}</text>

    <!-- Golden Seal Stamp -->
    <g transform="translate(400, 466)">
      <circle cx="0" cy="0" r="38" fill="${theme.seal}" stroke="#FFD43B" stroke-width="4"/>
      <circle cx="0" cy="0" r="30" fill="none" stroke="#FFF" stroke-width="1.8" stroke-dasharray="4 3"/>
      <text x="0" y="-4" text-anchor="middle" font-family="'Baloo 2', sans-serif" font-size="13" font-weight="800" fill="#FFF">BÉ NGOAN</text>
      <text x="0" y="14" text-anchor="middle" font-family="'Baloo 2', sans-serif" font-size="14" font-weight="800" fill="#FFE866">★ 100% ★</text>
    </g>

    <text x="705" y="458" text-anchor="end" font-family="'Nunito', sans-serif" font-size="15" font-weight="700" fill="#64748B">Người trao phiếu</text>
    <text x="705" y="484" text-anchor="end" font-family="'Baloo 2', sans-serif" font-size="${issuerSize}" font-weight="800" fill="#1F2A44">${esc(rawIssuer)}</text>
  </svg>`;
}

/**
 * Cute friendly Vietnamese kindergarten teacher portrait — Cô Trang.
 */
export function renderTeacherSvg(size = 56) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="#FFF0F6"/>
    <!-- Hair back -->
    <ellipse cx="32" cy="31" rx="22" ry="23" fill="#3B241A"/>
    <!-- Bun on top -->
    <circle cx="32" cy="11" r="8" fill="#3B241A"/>
    <path d="M24 14 Q32 18 40 14" fill="none" stroke="#FF5DA2" stroke-width="3" stroke-linecap="round"/>
    <!-- Shoulders / Ao dai collar -->
    <path d="M12 60 C14 48 22 45 32 45 C42 45 50 48 52 60 Z" fill="#FF7EB3"/>
    <path d="M26 45 L32 51 L38 45" fill="#FFF" opacity="0.85"/>
    <!-- Face -->
    <circle cx="32" cy="33" r="15.5" fill="#FFE0C8"/>
    <!-- Hair bangs -->
    <path d="M16 30 C18 19 28 17 35 19 C43 20 47 25 48 31 C43 26 37 24 31 24 C24 24 19 27 16 30 Z" fill="#3B241A"/>
    <!-- Warm smiling eyes -->
    <path d="M23 32 Q26 29.5 29 32" fill="none" stroke="#2B1A12" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M35 32 Q38 29.5 41 32" fill="none" stroke="#2B1A12" stroke-width="2.2" stroke-linecap="round"/>
    <!-- Rosy cheeks -->
    <circle cx="22" cy="36.5" r="2.8" fill="#FF8FA3" opacity="0.55"/>
    <circle cx="42" cy="36.5" r="2.8" fill="#FF8FA3" opacity="0.55"/>
    <!-- Gentle smile -->
    <path d="M27 38.5 Q32 43 37 38.5" fill="none" stroke="#B83B5E" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

/**
 * Hand showing 1 to 5 raised fingers (great for Tách & Gộp phạm vi 5!).
 */
export function renderHandFingersSvg(count = 3, size = 84) {
  const c = Math.max(1, Math.min(5, Number(count)));
  const positions = [
    { x: 16, y: 24, r: -14 },
    { x: 25, y: 12, r: -5 },
    { x: 34, y: 10, r: 0 },
    { x: 43, y: 13, r: 6 },
    { x: 51, y: 20, r: 14 },
  ];
  const fingers = positions
    .map((p, idx) => {
      const up = idx < c;
      if (up) {
        return `<rect x="${p.x - 4}" y="${p.y}" width="8" height="24" rx="4" transform="rotate(${p.r} ${p.x} ${p.y + 18})" fill="#FFD8B8" stroke="#C88B62" stroke-width="2"/>`;
      }
      return `<rect x="${p.x - 4}" y="34" width="8" height="10" rx="4" fill="#F2BE96" stroke="#C88B62" stroke-width="1.8"/>`;
    })
    .join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 68 68" aria-hidden="true">
    ${fingers}
    <rect x="16" y="34" width="36" height="24" rx="12" fill="#FFD8B8" stroke="#C88B62" stroke-width="2.2"/>
    <text x="34" y="51" text-anchor="middle" font-family="Baloo 2, sans-serif" font-size="16" font-weight="800" fill="#7A4520">${c}</text>
  </svg>`;
}

/**
 * Water glass (full vs half vs nearly empty) for measurement Đầy – Vơi.
 */
export function renderGlassSvg(level = 'full', size = 86) {
  const LEVELS = { full: 44, most: 34, half: 24, quarter: 16, low: 10, empty: 3 };
  const fillH = typeof level === 'number' ? Math.max(2, Math.min(46, level)) : LEVELS[level] ?? 10;
  const y = 62 - fillH;
  return `<svg width="${size}" height="${size}" viewBox="0 0 72 72" aria-hidden="true">
    <rect x="16" y="${y}" width="40" height="${fillH}" rx="4" fill="#4FC3F7"/>
    <ellipse cx="36" cy="${y}" rx="20" ry="4" fill="#81D4FA"/>
    <path d="M14 14 H58 L54 62 C54 64 52 65 50 65 H22 C20 65 18 64 18 62 Z" fill="none" stroke="#2E9BFF" stroke-width="3.5" stroke-linejoin="round"/>
    <line x1="22" y1="22" x2="22" y2="54" stroke="#FFF" stroke-width="3" opacity="0.55" stroke-linecap="round"/>
  </svg>`;
}

/**
 * Balance seesaw comparing heavy vs light objects.
 */
export function renderSeesawSvg(heavySide = 'left', leftIcon = 'bear', rightIcon = 'butterfly') {
  const tilt = heavySide === 'left' ? -13 : 13;
  return `<svg width="260" height="120" viewBox="0 0 260 120" aria-hidden="true">
    <polygon points="130,72 110,112 150,112" fill="#FF9F1C" stroke="#C77400" stroke-width="3" stroke-linejoin="round"/>
    <g transform="rotate(${tilt} 130 74)">
      <rect x="26" y="68" width="208" height="12" rx="6" fill="#2E9BFF" stroke="#1368B8" stroke-width="2.5"/>
      <g transform="translate(34, 16) scale(0.8)">${renderIconSvg(leftIcon, 64).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
      <g transform="translate(174, 16) scale(0.8)">${renderIconSvg(rightIcon, 64).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
    </g>
  </svg>`;
}

/**
 * Season / Weather scenes for Time & Nature games.
 */
export function renderSeasonScene(seasonKey, width = 164, height = 108) {
  const map = {
    spring: `<rect width="164" height="108" rx="16" fill="#E8F9EE"/><circle cx="38" cy="30" r="14" fill="#FFD43B"/><path d="M0 78 Q82 64 164 80 V108 H0 Z" fill="#52D17A"/><circle cx="62" cy="70" r="10" fill="#FF6B9D"/><circle cx="62" cy="70" r="4" fill="#FFD43B"/><circle cx="112" cy="68" r="10" fill="#FF85B3"/><circle cx="112" cy="68" r="4" fill="#FFD43B"/><text x="82" y="99" text-anchor="middle" font-size="13" font-weight="800" fill="#14532D">Mùa Xuân hoa nở</text>`,
    summer: `<rect width="164" height="108" rx="16" fill="#7CD4FF"/><circle cx="122" cy="28" r="18" fill="#FFD43B" stroke="#FF9800" stroke-width="3"/><path d="M0 76 Q82 66 164 76 V108 H0 Z" fill="#2E9BFF"/><path d="M0 88 Q82 80 164 90 V108 H0 Z" fill="#FDE68A"/><text x="82" y="101" text-anchor="middle" font-size="13" font-weight="800" fill="#7C4A00">Mùa Hè nắng biển</text>`,
    autumn: `<rect width="164" height="108" rx="16" fill="#FFF0DB"/><circle cx="40" cy="30" r="14" fill="#FFB347"/><path d="M0 80 Q82 70 164 82 V108 H0 Z" fill="#E89E4A"/><ellipse cx="76" cy="54" rx="11" ry="6" transform="rotate(-28 76 54)" fill="#FF6B35"/><ellipse cx="118" cy="46" rx="10" ry="6" transform="rotate(24 118 46)" fill="#F59E0B"/><text x="82" y="99" text-anchor="middle" font-size="13" font-weight="800" fill="#7C2D12">Mùa Thu lá vàng</text>`,
    winter: `<rect width="164" height="108" rx="16" fill="#D8ECFF"/><path d="M0 78 Q82 68 164 80 V108 H0 Z" fill="#FFFFFF"/><circle cx="44" cy="30" r="4" fill="#FFF"/><circle cx="96" cy="24" r="4.5" fill="#FFF"/><circle cx="132" cy="40" r="4" fill="#FFF"/><circle cx="82" cy="68" r="14" fill="#FFF" stroke="#93C5FD" stroke-width="2"/><circle cx="82" cy="48" r="10" fill="#FFF" stroke="#93C5FD" stroke-width="2"/><text x="82" y="100" text-anchor="middle" font-size="13" font-weight="800" fill="#1E3A8A">Mùa Đông lạnh giá</text>`,
  };
  return `<svg width="${width}" height="${height}" viewBox="0 0 164 108" aria-hidden="true">${map[seasonKey] || map.spring}</svg>`;
}
