import { CATEGORY_INFO } from '../content/enemies';
import type { CharacterDef, EnemyDef } from '../content/types';
import { toHex } from './icons';

/**
 * Retratos em SVG para o bestiário e a seleção de heróis.
 * viewBox 100x110: fundo com névoa na cor da categoria, criatura em primeiro plano, olhos com brilho.
 */

const BONE = '#e9dfc6';
const BONE_D = '#a89c80';
const VOID = '#07030a';
const BLOOD = '#7a0010';

let uid = 0;

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

interface Ctx {
  c: string;
  d: string;
  l: string;
  g: string;
  glow: string; // id do filtro de brilho
}

const eyes = (x: Ctx, cx1: number, cy: number, cx2: number, r = 3) =>
  `<g filter="url(#${x.glow})"><circle cx="${cx1}" cy="${cy}" r="${r}" fill="${x.g}"/><circle cx="${cx2}" cy="${cy}" r="${r}" fill="${x.g}"/></g>
   <circle cx="${cx1}" cy="${cy}" r="${r * 0.35}" fill="#fff"/><circle cx="${cx2}" cy="${cy}" r="${r * 0.35}" fill="#fff"/>`;

const teeth = (x0: number, y: number, w: number, n: number, h = 5, up = false) =>
  Array.from({ length: n }, (_, k) => {
    const tw = w / n;
    const a = x0 + k * tw;
    return `<path d="M${a} ${y} L${a + tw / 2} ${y + (up ? -h : h)} L${a + tw} ${y} Z" fill="${BONE}"/>`;
  }).join('');

const drip = (x: number, y: number, len: number, c = BLOOD) =>
  `<path d="M${x - 1.5} ${y} Q${x - 1.5} ${y + len} ${x} ${y + len + 2} Q${x + 1.5} ${y + len} ${x + 1.5} ${y} Z" fill="${c}"/>`;

/** Caveira genérica. */
const skull = (x: Ctx, cx: number, cy: number, s: number, bone = BONE) => `
  <path d="M${cx - 14 * s} ${cy + 2 * s} C${cx - 16 * s} ${cy - 18 * s} ${cx + 16 * s} ${cy - 18 * s} ${cx + 14 * s} ${cy + 2 * s}
           L${cx + 10 * s} ${cy + 8 * s} L${cx + 9 * s} ${cy + 14 * s} L${cx - 9 * s} ${cy + 14 * s} L${cx - 10 * s} ${cy + 8 * s} Z" fill="${bone}"/>
  <path d="M${cx - 10 * s} ${cy - 2 * s} q5 -5 9 0 q-1 6 -5 6 q-4 0 -4 -6z" transform="translate(0 0)" fill="${VOID}"/>
  <path d="M${cx + 1 * s} ${cy - 2 * s} q5 -5 9 0 q0 6 -4 6 q-4 0 -5 -6z" fill="${VOID}"/>
  ${eyes(x, cx - 5.5 * s, cy, cx + 5.5 * s, 2 * s)}
  <path d="M${cx} ${cy + 4 * s} l-2 4 h4 z" fill="${VOID}"/>
  ${[-6, -3, 0, 3, 6].map((o) => `<path d="M${cx + o * s} ${cy + 9 * s} v5" stroke="${VOID}" stroke-width="1"/>`).join('')}`;

type Art = (x: Ctx) => string;

const ART: Record<string, Art> = {
  ghoul: (x) => `
    <path d="M22 110 C24 80 34 66 50 64 C66 66 76 80 78 110 Z" fill="${x.d}"/>
    <path d="M30 60 C26 34 74 34 70 60 C70 72 60 80 50 80 C40 80 30 72 30 60 Z" fill="${x.c}"/>
    <path d="M36 50 q6 -4 11 1 M53 51 q6 -5 11 -1" stroke="${x.d}" stroke-width="3" fill="none"/>
    ${eyes(x, 42, 55, 58, 3.4)}
    <path d="M38 66 Q50 78 62 66 L60 72 Q50 82 40 72 Z" fill="${VOID}"/>
    ${teeth(40, 67, 20, 6, 4)}
    <path d="M56 40 l6 8 l-3 2" stroke="${BLOOD}" stroke-width="2" fill="none"/>
    ${drip(45, 74, 10)}${drip(57, 73, 6)}
    <path d="M14 110 L24 84 L18 78 M86 110 L76 84 L84 76" stroke="${x.c}" stroke-width="7" stroke-linecap="round" fill="none"/>`,
  skeleton: (x) => `
    <path d="M38 110 L40 84 M62 110 L60 84 M34 92 H66 M36 100 H64" stroke="${BONE_D}" stroke-width="4" stroke-linecap="round"/>
    <path d="M50 80 V110" stroke="${BONE_D}" stroke-width="5"/>
    ${skull(x, 50, 50, 1.6)}`,
  archer: (x) => `
    <path d="M14 20 Q-2 60 14 100" stroke="#5d4037" stroke-width="4" fill="none"/>
    <path d="M14 20 L14 100" stroke="#bdbdbd" stroke-width="1"/>
    <path d="M14 58 H40" stroke="${BONE_D}" stroke-width="2"/><path d="M40 58 l-6 -3 v6z" fill="${x.g}"/>
    <path d="M44 110 L46 86 M70 110 L68 86 M42 94 H72" stroke="${BONE_D}" stroke-width="4" stroke-linecap="round"/>
    ${skull(x, 58, 52, 1.4)}
    <path d="M78 30 L84 90" stroke="#3e2723" stroke-width="8" stroke-linecap="round"/>
    ${[0, 1, 2].map((k) => `<path d="M${78 + k * 3} 30 l-2 -10" stroke="${BONE_D}" stroke-width="2"/>`).join('')}`,
  abomination: (x) => `
    <path d="M8 110 C6 70 22 46 50 44 C78 46 94 70 92 110 Z" fill="${x.c}"/>
    <path d="M20 70 L44 80 M60 62 L84 74 M30 92 L70 96" stroke="${VOID}" stroke-width="2" stroke-dasharray="3 3"/>
    <ellipse cx="50" cy="86" rx="14" ry="10" fill="${BLOOD}"/>${teeth(38, 80, 24, 7, 6)}${teeth(38, 92, 24, 7, 5, true)}
    <circle cx="50" cy="40" r="12" fill="${x.l}"/>
    ${eyes(x, 45, 39, 56, 2.6)}
    <path d="M44 46 h12" stroke="${VOID}" stroke-width="2"/>
    <rect x="70" y="26" width="18" height="34" rx="6" fill="${x.d}"/>
    <path d="M78 26 V12 M74 12 h8" stroke="#757575" stroke-width="3"/>
    ${drip(60, 98, 8)}${drip(42, 99, 6)}`,
  bloated: (x) => `
    <ellipse cx="50" cy="82" rx="40" ry="34" fill="${x.c}"/>
    ${[[30, 70, 5], [64, 66, 6], [70, 92, 4], [36, 96, 5], [52, 104, 3], [80, 78, 3]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="${x.g}" filter="url(#${x.glow})"/>`).join('')}
    <path d="M20 80 Q40 74 46 90 M60 86 Q72 70 86 84" stroke="#3e2723" stroke-width="1.5" fill="none"/>
    <circle cx="50" cy="40" r="13" fill="${x.l}"/>
    ${eyes(x, 45, 38, 56, 2.4)}
    <path d="M44 47 q6 4 12 0" stroke="${VOID}" stroke-width="2.5" fill="none"/>
    ${drip(50, 50, 6, x.g)}`,
  wraith: (x) => `
    <path d="M18 110 C22 70 26 30 50 22 C74 30 78 70 82 110 L72 98 L64 110 L56 96 L50 110 L44 96 L36 110 L28 98 Z" fill="${x.c}" opacity="0.85"/>
    <path d="M30 56 C30 30 70 30 70 56 C70 70 62 76 50 76 C38 76 30 70 30 56 Z" fill="${VOID}"/>
    ${eyes(x, 42, 52, 58, 4)}
    <path d="M42 66 Q50 74 58 66" stroke="${x.g}" stroke-width="2" fill="none" filter="url(#${x.glow})"/>
    <path d="M18 70 L4 86 M82 70 L96 86" stroke="${x.c}" stroke-width="5" stroke-linecap="round" opacity="0.7"/>`,
  shade: (x) => `
    <path d="M26 110 C24 70 34 34 50 20 C66 34 76 70 74 110 Z" fill="${x.c}"/>
    ${[0, 1, 2, 3, 4].map((k) => `<path d="M${30 + k * 10} 30 L${26 + k * 12} ${8 + (k % 2) * 6}" stroke="${x.c}" stroke-width="4" stroke-linecap="round"/>`).join('')}
    ${eyes(x, 42, 44, 58, 3.6)}
    <path d="M36 58 Q50 68 64 58" stroke="${x.g}" stroke-width="2.5" fill="none" filter="url(#${x.glow})"/>
    <path d="M24 74 L6 98 M76 74 L94 98" stroke="${x.c}" stroke-width="5" stroke-linecap="round"/>
    ${[0, 1, 2].map((k) => `<path d="M${6 + k * 3} 98 l-2 8 M${94 - k * 3} 98 l2 8" stroke="${BONE}" stroke-width="1.5"/>`).join('')}`,
  rat: (x) => `
    <path d="M90 100 Q100 60 76 70" stroke="#c49a9a" stroke-width="3" fill="none"/>
    <ellipse cx="56" cy="84" rx="32" ry="22" fill="${x.c}"/>
    <path d="M14 64 C24 46 52 46 56 66 C50 78 26 80 14 64 Z" fill="${x.l}"/>
    <circle cx="13" cy="64" r="3" fill="#e57373"/>
    <circle cx="44" cy="46" r="8" fill="#e8a0a0"/><circle cx="54" cy="48" r="7" fill="#d88c8c"/>
    ${eyes(x, 32, 58, 42, 2.6)}
    ${teeth(18, 70, 6, 2, 6)}
    ${drip(22, 76, 6)}`,
  bat: (x) => `
    <path d="M50 54 L8 30 L14 46 L4 52 L16 60 L10 72 L36 66 Z M50 54 L92 30 L86 46 L96 52 L84 60 L90 72 L64 66 Z" fill="${x.d}"/>
    <ellipse cx="50" cy="64" rx="15" ry="20" fill="${x.c}"/>
    <path d="M40 46 L38 30 L46 42 M60 46 L62 30 L54 42" fill="${x.c}"/>
    <circle cx="50" cy="54" r="12" fill="${x.c}"/>
    ${eyes(x, 45, 52, 55, 2.6)}
    <path d="M45 60 l2 7 l2 -6 M51 61 l2 6 l2 -7" fill="${BONE}"/>
    ${drip(48, 66, 5)}`,
  werewolf: (x) => `
    <path d="M10 110 C12 80 28 66 50 66 C72 66 88 80 90 110 Z" fill="${x.c}"/>
    <path d="M26 22 L34 46 L24 40 Z M74 22 L66 46 L76 40 Z" fill="${x.d}"/>
    <path d="M30 40 C30 30 70 30 70 40 L70 56 C70 66 62 70 60 72 L58 88 C54 94 46 94 42 88 L40 72 C38 70 30 66 30 56 Z" fill="${x.c}"/>
    <path d="M38 64 L46 92 H54 L62 64 Z" fill="${x.l}"/>
    <ellipse cx="50" cy="66" rx="5" ry="3" fill="${VOID}"/>
    <path d="M42 82 Q50 96 58 82" fill="${VOID}"/>${teeth(42, 82, 16, 5, 5)}
    ${eyes(x, 40, 50, 60, 3.4)}
    <path d="M34 44 l10 4 M66 44 l-10 4" stroke="${VOID}" stroke-width="3"/>
    <path d="M8 96 l6 -14 M14 100 l8 -14 M92 96 l-6 -14" stroke="${BONE}" stroke-width="2.5"/>`,
  hound: (x) => `
    <path d="M8 110 C12 82 32 72 50 72 C68 72 88 82 92 110 Z" fill="${x.c}"/>
    <path d="M28 34 L24 14 L40 30 M72 34 L76 14 L60 30" fill="${x.d}"/>
    <path d="M26 40 C30 26 70 26 74 40 L72 64 L60 84 H40 L28 64 Z" fill="${x.c}"/>
    <path d="M36 72 Q50 92 64 72 Z" fill="${x.g}" filter="url(#${x.glow})"/>
    ${teeth(36, 72, 28, 7, 6)}${teeth(40, 84, 20, 5, 5, true)}
    ${eyes(x, 38, 48, 62, 4)}
    ${[0, 1, 2, 3].map((k) => `<path d="M${30 + k * 13} 74 l${2 + k} -14" stroke="${x.g}" stroke-width="2" opacity="0.6" filter="url(#${x.glow})"/>`).join('')}`,
  spider: (x) => `
    ${[-1, 1].map((s) => [0, 1, 2, 3].map((k) => `<path d="M${50 + s * 10} ${60 + k * 6} L${50 + s * (30 + k * 4)} ${36 + k * 12} L${50 + s * (44 + k * 2)} ${76 + k * 8}" stroke="${x.c}" stroke-width="4" fill="none" stroke-linejoin="round"/>`).join('')).join('')}
    <ellipse cx="50" cy="92" rx="22" ry="18" fill="${x.c}"/>
    <path d="M44 86 l6 -6 l6 6 l-6 10z" fill="${BLOOD}"/>
    <circle cx="50" cy="60" r="16" fill="${x.l}"/>
    <g filter="url(#${x.glow})">${[[44, 54, 3], [56, 54, 3], [40, 60, 2], [60, 60, 2], [47, 48, 1.8], [53, 48, 1.8], [50, 62, 1.6], [38, 52, 1.4]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="${x.g}"/>`).join('')}</g>
    <path d="M44 70 q-2 8 2 10 M56 70 q2 8 -2 10" stroke="${BONE}" stroke-width="3" fill="none"/>`,
  eye: (x) => `
    ${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${30 + k * 8} 80 Q${20 + k * 12} 96 ${26 + k * 10} 110" stroke="${x.c}" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}
    <circle cx="50" cy="52" r="32" fill="#d8c8a0"/>
    ${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${20 + k * 2} ${40 + k * 5} Q${30} ${50} 36 ${52}" stroke="#b71c1c" stroke-width="1.2" fill="none" transform="rotate(${k * 60} 50 52)"/>`).join('')}
    <circle cx="50" cy="52" r="17" fill="${x.g}" filter="url(#${x.glow})"/>
    <ellipse cx="50" cy="52" rx="4" ry="14" fill="${VOID}"/>
    <path d="M18 40 Q50 4 82 40 Q50 22 18 40 Z" fill="${x.c}"/>
    ${drip(50, 84, 8)}`,
  crawler: (x) => `
    <ellipse cx="50" cy="80" rx="44" ry="30" fill="${x.c}"/>
    <ellipse cx="34" cy="62" rx="20" ry="18" fill="${x.l}"/><ellipse cx="68" cy="66" rx="18" ry="16" fill="${x.d}"/>
    <g filter="url(#${x.glow})">${[[28, 58, 3.4], [40, 52, 2.4], [66, 60, 3], [74, 72, 2], [20, 76, 2.2], [56, 50, 1.8], [84, 84, 2]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="${x.g}"/>`).join('')}</g>
    <path d="M30 88 Q50 104 70 88 Q50 96 30 88 Z" fill="${VOID}"/>${teeth(32, 88, 36, 9, 5)}
    ${drip(40, 100, 6)}${drip(62, 98, 8)}`,
  larva: (x) => `
    <ellipse cx="66" cy="90" rx="26" ry="18" fill="${shade(x.c, 0.8)}"/>
    <ellipse cx="50" cy="72" rx="26" ry="20" fill="${shade(x.c, 0.9)}"/>
    <circle cx="38" cy="54" r="22" fill="${x.c}"/>
    <circle cx="32" cy="50" r="12" fill="#3a0000"/>
    ${Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * Math.PI * 2;
      return `<path d="M${32 + Math.cos(a) * 12} ${50 + Math.sin(a) * 12} L${32 + Math.cos(a) * 6} ${50 + Math.sin(a) * 6}" stroke="${BONE}" stroke-width="2"/>`;
    }).join('')}
    <path d="M48 80 q4 4 0 8 M62 86 q4 4 0 8" stroke="${shade(x.c, 0.6)}" stroke-width="1.5" fill="none"/>`,
  cultist: (x) => `
    <path d="M14 110 C18 70 30 30 50 18 C70 30 82 70 86 110 Z" fill="${x.c}"/>
    <path d="M32 56 C32 30 68 30 68 56 C68 70 60 76 50 76 C40 76 32 70 32 56 Z" fill="${VOID}"/>
    ${eyes(x, 43, 54, 57, 2.8)}
    <g filter="url(#${x.glow})" stroke="${x.g}" stroke-width="1.6" fill="none">
      <circle cx="50" cy="94" r="10"/><path d="M50 84 L56 102 L41 91 H59 L44 102 Z"/>
    </g>
    <path d="M84 110 V22" stroke="#3e2723" stroke-width="3"/>
    <circle cx="84" cy="20" r="6" fill="${BONE}"/>
    <rect x="12" y="74" width="6" height="16" fill="#e0d6b0"/><path d="M15 74 q-3 -6 0 -10 q3 4 0 10" fill="#ffb74d" filter="url(#${x.glow})"/>
    ${drip(15, 90, 6, '#e0d6b0')}`,
  mimic: (x) => `
    <path d="M10 70 H90 V108 H10 Z" fill="${x.c}"/>
    <path d="M10 76 H90 M10 100 H90" stroke="#8d8d95" stroke-width="5"/>
    <path d="M10 60 L16 22 H84 L90 60 Z" fill="${x.l}"/>
    <path d="M14 30 H86" stroke="#8d8d95" stroke-width="5"/>
    <path d="M14 60 H86 L86 70 H14 Z" fill="#3a0000"/>
    ${teeth(14, 60, 72, 12, 9)}${teeth(14, 70, 72, 12, 8, true)}
    <path d="M44 66 Q50 92 64 98 Q58 84 56 66 Z" fill="#c2185b"/>
    ${eyes(x, 30, 44, 70, 4)}
    ${drip(26, 106, 4)}`,
  imp: (x) => `
    <path d="M20 60 L2 36 L10 56 L0 66 Z M80 60 L98 36 L90 56 L100 66 Z" fill="${x.d}"/>
    <path d="M26 110 C28 84 38 74 50 74 C62 74 72 84 74 110 Z" fill="${x.c}"/>
    <path d="M34 34 L26 8 L42 30 Z M66 34 L74 8 L58 30 Z" fill="${VOID}"/>
    <circle cx="50" cy="52" r="22" fill="${x.l}"/>
    ${eyes(x, 41, 48, 59, 4)}
    <path d="M36 60 Q50 72 64 60" stroke="${x.g}" stroke-width="2.4" fill="${VOID}" filter="url(#${x.glow})"/>
    ${teeth(40, 61, 20, 6, 4)}
    <path d="M84 104 q8 -10 4 -20 l6 2" stroke="${x.d}" stroke-width="3" fill="none"/>`,
  gravedigger: (x) => `
    <path d="M14 110 C16 78 30 68 50 68 C70 68 84 78 86 110 Z" fill="${x.c}"/>
    <path d="M30 34 H70 V12 H30 Z" fill="${VOID}"/><rect x="30" y="28" width="40" height="5" fill="${BLOOD}"/><rect x="20" y="33" width="60" height="4" fill="${VOID}"/>
    <path d="M36 40 C36 36 64 36 64 40 L62 62 C58 70 42 70 38 62 Z" fill="#cfc6b0"/>
    ${eyes(x, 44, 48, 56, 2.6)}
    <path d="M40 60 H60" stroke="${VOID}" stroke-width="2"/>${teeth(41, 60, 18, 6, 3)}
    <path d="M88 110 V30" stroke="#5d4037" stroke-width="4"/><path d="M80 22 h16 v14 q-8 6 -16 0 z" fill="#757575"/>
    <rect x="8" y="78" width="12" height="16" fill="#37474f"/><rect x="10" y="81" width="8" height="10" fill="#ffb74d" filter="url(#${x.glow})"/>`,
  butcher: (x) => `
    <path d="M4 110 C4 72 22 56 50 56 C78 56 96 72 96 110 Z" fill="${x.c}"/>
    <path d="M24 70 H76 V110 H24 Z" fill="#bcae9c"/>
    ${[[34, 80], [60, 92], [44, 100], [66, 76]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="6" ry="4" fill="${BLOOD}"/>`).join('')}
    <path d="M34 20 C34 10 66 10 66 20 L64 50 C58 58 42 58 36 50 Z" fill="#8d7b62"/>
    <path d="M34 34 H66" stroke="#5d4037" stroke-width="2"/>
    ${eyes(x, 43, 30, 57, 3)}
    <path d="M42 44 l2 4 l2 -4 l2 4 l2 -4 l2 4 l2 -4 l2 4 l2 -4" stroke="${VOID}" stroke-width="1.5" fill="none"/>
    <path d="M84 30 H100 V80 L84 70 Z" fill="#9e9e9e"/><path d="M84 60 H100 V80 L84 70 Z" fill="${BLOOD}"/>
    <path d="M90 80 V104" stroke="#3e2723" stroke-width="5"/>${drip(92, 80, 10)}`,
  bride: (x) => `
    <path d="M10 110 C20 70 30 40 50 30 C70 40 80 70 90 110 Z" fill="#f5f5ff" opacity="0.6"/>
    <path d="M22 110 C26 80 36 64 50 64 C64 64 74 80 78 110 Z" fill="${x.c}"/>
    <path d="M30 26 C30 10 70 10 70 26 L72 70 L62 56 L58 74 L50 60 L42 74 L38 56 L28 70 Z" fill="#15101a"/>
    <path d="M38 34 C38 24 62 24 62 34 L60 52 C56 58 44 58 40 52 Z" fill="#d7e3ec"/>
    <ellipse cx="44" cy="40" rx="4" ry="5" fill="${VOID}"/><ellipse cx="56" cy="40" rx="4" ry="5" fill="${VOID}"/>
    ${eyes(x, 44, 41, 56, 1.8)}
    <ellipse cx="50" cy="51" rx="3" ry="4" fill="${VOID}"/>
    ${drip(44, 45, 8, '#222')}${drip(56, 45, 6, '#222')}
    <circle cx="50" cy="18" r="10" fill="none" stroke="#9e9e9e" stroke-width="2"/>
    ${[[42, 88], [50, 84], [58, 88], [46, 94], [54, 94]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4" fill="#3e0a14"/>`).join('')}`,
  witch: (x) => `
    <path d="M18 110 C20 80 32 66 50 66 C68 66 80 80 82 110 Z" fill="#1d1a24"/>
    <path d="M14 34 H86 L78 38 H22 Z" fill="#111014"/>
    <path d="M32 34 L54 0 L60 8 L68 34 Z" fill="#111014"/><rect x="32" y="28" width="36" height="5" fill="#4a148c"/>
    <path d="M36 38 C36 36 64 36 64 38 L62 58 C58 66 42 66 38 58 Z" fill="${x.c}"/>
    <path d="M50 46 L56 60 L50 58 Z" fill="${shade(x.c, 0.7)}"/>
    ${eyes(x, 43, 46, 57, 2.6)}
    <path d="M42 62 Q50 58 58 62" stroke="${VOID}" stroke-width="2" fill="none"/>
    <path d="M86 110 V40" stroke="#4e342e" stroke-width="3"/><circle cx="86" cy="36" r="7" fill="${x.g}" filter="url(#${x.glow})"/>
    <path d="M6 96 H34 L30 110 H10 Z" fill="#212121"/><ellipse cx="20" cy="96" rx="14" ry="3" fill="${x.g}" filter="url(#${x.glow})"/>`,
  reaper: (x) => `
    <path d="M10 110 C14 70 24 24 50 16 C76 24 86 70 90 110 Z" fill="${x.c}"/>
    <path d="M32 46 C32 26 68 26 68 46 C68 62 60 72 50 72 C40 72 32 62 32 46 Z" fill="${VOID}"/>
    ${skull(x, 50, 48, 1.05)}
    <path d="M90 110 L72 8" stroke="#3e2723" stroke-width="4"/>
    <path d="M72 8 C52 0 26 6 14 24 C34 14 52 12 70 16 Z" fill="#cfd8dc"/>
    <path d="M70 15 C52 10 34 14 18 22" stroke="${x.g}" stroke-width="1.5" fill="none" filter="url(#${x.glow})"/>`,
  boss: (x) => `
    <circle cx="50" cy="40" r="40" fill="none" stroke="#fff1c1" stroke-width="5" stroke-dasharray="140 60" filter="url(#${x.glow})"/>
    <path d="M2 110 C2 60 24 30 50 30 C76 30 98 60 98 110 Z" fill="${x.c}"/>
    <path d="M30 34 L20 6 L38 28 Z M70 34 L80 6 L62 28 Z" fill="${VOID}"/>
    <ellipse cx="50" cy="76" rx="30" ry="22" fill="#2a0000"/>
    <circle cx="50" cy="78" r="12" fill="${x.g}" filter="url(#${x.glow})"/>
    ${teeth(20, 62, 60, 12, 10)}${teeth(22, 92, 56, 11, 9, true)}
    <g filter="url(#${x.glow})">${[[34, 46, 3.5], [66, 46, 3.5], [50, 40, 4.5], [24, 56, 2.4], [76, 56, 2.4], [42, 36, 2], [58, 36, 2]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="${x.g}"/>`).join('')}</g>
    ${drip(36, 96, 8)}${drip(60, 96, 10)}`,
};

/** Retrato de um inimigo. `hidden` = silhueta (ainda não descoberto). */
export function enemyPortrait(def: EnemyDef, hidden = false): string {
  const k = ++uid;
  const cat = CATEGORY_INFO[def.category];
  const c = toHex(def.color);
  const ctx: Ctx = { c, d: shade(c, 0.6), l: shade(c, 1.3), g: toHex(def.glow ?? 0xff1744), glow: `pg${k}` };
  const art = (ART[def.shape] ?? ART.ghoul)(ctx);
  return `<svg class="portrait" viewBox="0 0 100 110" aria-hidden="true">
    <defs>
      <radialGradient id="bg${k}" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="${cat.color}" stop-opacity="0.35"/><stop offset="0.55" stop-color="#140a12"/><stop offset="1" stop-color="#050307"/></radialGradient>
      <linearGradient id="fog${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2a2030" stop-opacity="0.9"/></linearGradient>
      <filter id="pg${k}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="sil${k}"><feColorMatrix type="matrix" values="0 0 0 0 0.03  0 0 0 0 0.02  0 0 0 0 0.04  0 0 0 1 0"/></filter>
    </defs>
    <rect width="100" height="110" fill="url(#bg${k})"/>
    <g ${hidden ? `filter="url(#sil${k})"` : ''}>${art}</g>
    <rect width="100" height="110" fill="url(#fog${k})"/>
    ${hidden ? '<text x="50" y="66" text-anchor="middle" font-size="30" fill="#5a4a5e" font-family="serif">?</text>' : ''}
  </svg>`;
}

const HERO_ART: Record<string, (c: string, d: string) => string> = {
  kael: (c, d) => `
    <path d="M10 130 C14 92 30 76 60 74 C90 76 106 92 110 130 Z" fill="${c}"/>
    <path d="M60 74 L50 130 M60 74 L70 130" stroke="${d}" stroke-width="2"/>
    <path d="M28 64 C26 20 94 20 92 64 L86 70 C80 40 40 40 34 70 Z" fill="${d}"/>
    <path d="M40 48 C40 34 80 34 80 48 L78 68 C74 80 46 80 42 68 Z" fill="#e8cbb0"/>
    <path d="M48 56 h8 M64 56 h8" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/>
    <path d="M52 70 q8 3 16 0" stroke="#7a4a3a" stroke-width="2" fill="none"/>
    <path d="M104 130 V30" stroke="#5d4037" stroke-width="5"/>
    <path d="M104 12 L112 26 L104 40 L96 26 Z" fill="#7fd4ff" filter="url(#hg)"/>`,
  mira: (c, d) => `
    <path d="M10 130 C14 92 30 78 60 76 C90 78 106 92 110 130 Z" fill="#3a0f0a"/>
    <path d="M36 80 L60 130 L84 80" fill="${c}" opacity="0.6"/>
    <path d="M14 42 H106 L96 48 H24 Z" fill="#1d1a24"/><path d="M36 42 L66 2 L72 10 L84 42 Z" fill="#1d1a24"/>
    <rect x="36" y="36" width="48" height="6" fill="${c}"/>
    <path d="M40 50 C40 46 80 46 80 50 L78 70 C74 82 46 82 42 70 Z" fill="#e8cbb0"/>
    <path d="M30 48 C24 70 30 90 38 96 L42 60 Z M90 48 C96 70 90 90 82 96 L78 60 Z" fill="#bf360c"/>
    <path d="M49 60 h7 M64 60 h7" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/>
    <path d="M54 72 q6 2 12 0" stroke="#7a3a2a" stroke-width="2" fill="none"/>
    <path d="M100 104 C108 90 112 84 106 70 C104 80 98 80 100 70 C92 80 92 96 100 104 Z" fill="#ffab40" filter="url(#hg)"/>`,
  brann: (c, d) => `
    <path d="M8 130 C10 90 28 78 60 78 C92 78 110 90 112 130 Z" fill="#78909c"/>
    <path d="M14 96 H106" stroke="#90a4ae" stroke-width="8"/>
    <path d="M34 72 C30 20 90 20 86 72 Z" fill="#90a4ae"/>
    <rect x="40" y="46" width="40" height="6" fill="#263238"/>
    <path d="M44 49 H76" stroke="#ffcc80" stroke-width="2.5" filter="url(#hg)"/>
    <path d="M60 24 V72" stroke="#607d8b" stroke-width="3"/>
    <path d="M0 74 L26 66 L32 108 L12 124 Z" fill="#5d4037" stroke="#3e2723" stroke-width="2"/>
    <path d="M16 78 V114 M8 92 H26" stroke="#ffd54f" stroke-width="4" filter="url(#hg)"/>
    <path d="M60 78 L50 130 M60 78 L70 130" stroke="${c}" stroke-width="5"/>`,
  lys: (c, d) => `
    <path d="M10 130 C14 92 30 78 60 76 C90 78 106 92 110 130 Z" fill="#263238"/>
    <path d="M60 76 L40 130 H80 Z" fill="${c}" opacity="0.5"/>
    <path d="M30 70 C24 18 96 18 90 70 L84 80 L76 56 H44 L36 80 Z" fill="${d}"/>
    <path d="M42 50 C42 40 78 40 78 50 L76 70 C72 80 48 80 44 70 Z" fill="#e8cbb0"/>
    <rect x="40" y="58" width="40" height="7" fill="#212121"/>
    <path d="M49 54 h7 M64 54 h7" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/>
    <path d="M18 128 L34 92" stroke="#eceff1" stroke-width="4"/><path d="M102 128 L86 92" stroke="#eceff1" stroke-width="4"/>
    <path d="M34 92 L31 99 M86 92 L89 99" stroke="#80deea" stroke-width="3" filter="url(#hg)"/>`,
  ezra: (c, d) => `
    <path d="M10 130 C14 92 30 78 60 76 C90 78 106 92 110 130 Z" fill="#1a1a1a"/>
    <rect x="56" y="78" width="8" height="52" fill="#eee"/>
    <path d="M56 92 H48 V100 H56 V122 H64 V100 H72 V92 H64 V84 H56 Z" fill="${c}" filter="url(#hg)"/>
    <path d="M26 40 H94 L90 44 H30 Z" fill="#1a1a1a"/><rect x="40" y="22" width="40" height="18" fill="#1a1a1a"/>
    <path d="M40 46 C40 44 80 44 80 46 L78 68 C74 80 46 80 42 68 Z" fill="#e8cbb0"/>
    <path d="M48 56 h8 M64 56 h8" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/>
    <path d="M44 70 q16 12 32 0 v8 q-16 10 -32 0 z" fill="#5d4037"/>
    <path d="M104 74 V100" stroke="#9e9e9e" stroke-width="1.5"/><circle cx="104" cy="106" r="7" fill="#ffe082" filter="url(#hg)"/>`,
  duda: (c) => `
    <path d="M10 130 C14 92 30 78 60 76 C90 78 106 92 110 130 Z" fill="#120810"/>
    <path d="M44 84 L60 104 L76 84" fill="none" stroke="${c}" stroke-width="4"/>
    <path d="M22 92 C20 50 30 18 60 16 C90 18 100 50 98 92 L86 70 L34 70 Z" fill="#120810"/>
    <path d="M42 44 C42 36 78 36 78 44 L76 66 C72 78 48 78 44 66 Z" fill="#f2e4ea"/>
    <path d="M42 44 C44 30 76 30 78 44 L70 38 L60 44 L50 38 Z" fill="#120810"/>
    <path d="M48 54 h8 M64 54 h8" stroke="#120810" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M47 58 l3 6 M73 58 l-3 6" stroke="${c}" stroke-width="1.5"/>
    <path d="M54 70 q6 3 12 0" stroke="${c}" stroke-width="3" fill="none"/>
    <path d="M60 20 L42 8 L42 30 Z M60 20 L78 8 L78 30 Z" fill="${c}" filter="url(#hg)"/><circle cx="60" cy="20" r="5" fill="${c}"/>
    <circle cx="102" cy="84" r="8" fill="#f2e4ea"/><path d="M95 94 L98 112 H106 L109 94 Z" fill="#120810" stroke="${c}" stroke-width="1.5"/>
    ${[[18, 40], [104, 60], [14, 74]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2.5" fill="${c}" filter="url(#hg)"/>`).join('')}`,
  morgana: (c, d) => `
    <path d="M10 130 C14 92 30 78 60 76 C90 78 106 92 110 130 Z" fill="#1b1029"/>
    <path d="M24 78 C18 40 30 10 60 10 C90 10 102 40 96 78 L84 60 L36 60 Z" fill="#1b1029"/>
    <path d="M42 46 C42 38 78 38 78 46 L76 68 C72 78 48 78 44 68 Z" fill="#d9cfe0"/>
    <path d="M48 54 l8 2 M72 54 l-8 2" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/>
    <path d="M52 70 q8 -2 16 0" stroke="#4a148c" stroke-width="2.5" fill="none"/>
    <circle cx="60" cy="96" r="12" fill="none" stroke="${c}" stroke-width="2" filter="url(#hg)"/>
    <path d="M106 130 V34" stroke="#212121" stroke-width="5"/>
    <path d="M96 28 C96 14 116 14 116 28 V34 H112 V38 H100 V34 H96 Z" fill="#e9dfc6"/>
    <circle cx="101" cy="27" r="2.6" fill="#b388ff" filter="url(#hg)"/><circle cx="111" cy="27" r="2.6" fill="#b388ff" filter="url(#hg)"/>
    ${[[20, 40], [14, 70], [100, 60]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3" fill="#9575cd" filter="url(#hg)"/>`).join('')}`,
};

/** Retrato do herói (cartão de seleção). */
export function heroPortrait(c: CharacterDef, locked = false): string {
  const col = toHex(c.color);
  const art = (HERO_ART[c.id] ?? HERO_ART.kael)(col, shade(col, 0.5));
  return `<svg class="hero-portrait" viewBox="0 0 120 130" aria-hidden="true">
    <defs>
      <radialGradient id="hb${c.id}" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${col}" stop-opacity="0.45"/><stop offset="0.6" stop-color="#120a12"/><stop offset="1" stop-color="#040205"/></radialGradient>
      <filter id="hg" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect width="120" height="130" fill="url(#hb${c.id})"/>
    <circle cx="92" cy="22" r="10" fill="#f3ecd6" opacity="0.18"/>
    <g ${locked ? 'opacity="0.25"' : ''}>${art}</g>
    <rect y="100" width="120" height="30" fill="url(#hb${c.id})" opacity="0.5"/>
  </svg>`;
}
