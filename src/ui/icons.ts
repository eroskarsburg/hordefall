/**
 * Ícones vetoriais (SVG inline) para armas, tomos, habilidades, relíquias e loja.
 * Cada ícone = medalhão escuro com gradiente na cor do item + símbolo em osso com brilho.
 */

import { ICON_PATHS } from './iconPaths';

const BONE = '#f3e9d2';
const INK = '#120a10';

type Glyph = (c: string) => string;

const st = (c: string, w = 3) => `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
const fl = (c: string) => `fill="${c}"`;

/** Símbolos por id. `c` = cor de destaque. Área útil ~ 10..54 num viewBox 64. */
const GLYPHS: Record<string, Glyph> = {
  // ---------- Armas ----------
  arcane_bolt: (c) => `
    <path d="M14 50 L42 22" ${st(BONE, 4)}/>
    <path d="M44 14 L50 20 L40 30 L34 24 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M14 50 l-2 -8 M14 50 l8 2" ${st(BONE, 3)}/>
    <path d="M50 40 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2z" ${fl(BONE)}/>`,
  arcane_storm: (c) => `
    ${[0, 1, 2].map((k) => `<path d="M${10 + k * 8} ${52 - k * 3} L${36 + k * 8} ${22 - k * 3}" ${st(k === 1 ? BONE : c, 3.5)}/>
    <path d="M${38 + k * 8} ${16 - k * 3} l6 6 l-8 4z" ${fl(BONE)}/>`).join('')}`,
  orbit_blades: (c) => `
    <circle cx="32" cy="32" r="6" ${fl(c)}/>
    ${[0, 120, 240].map((a) => `<path transform="rotate(${a} 32 32)" d="M32 8 C44 10 50 20 48 28 C44 22 38 18 30 18 Z" ${fl(BONE)}/>`).join('')}`,
  steel_cyclone: (c) => `
    <path d="M32 32 m-4 0 a4 4 0 1 1 8 0 a8 8 0 1 1 -16 0 a12 12 0 1 1 24 0 a16 16 0 1 1 -32 0" ${st(c, 3)}/>
    ${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 32 32)" d="M32 6 l4 8 l-4 3 l-4 -3z" ${fl(BONE)}/>`).join('')}`,
  sun_halo: (c) => `
    <circle cx="32" cy="32" r="11" ${st(BONE, 4)}/>
    <circle cx="32" cy="32" r="5" ${fl(c)}/>
    ${Array.from({ length: 12 }, (_, k) => `<path transform="rotate(${k * 30} 32 32)" d="M32 9 L32 15" ${st(k % 2 ? c : BONE, 3)}/>`).join('')}`,
  solar_crown: (c) => `
    <path d="M12 44 L16 22 L24 34 L32 16 L40 34 L48 22 L52 44 Z" ${fl(BONE)} stroke="${c}" stroke-width="2"/>
    <rect x="12" y="44" width="40" height="6" rx="1" ${fl(c)}/>
    <circle cx="32" cy="38" r="3" ${fl(c)}/><circle cx="22" cy="40" r="2" ${fl(INK)}/><circle cx="42" cy="40" r="2" ${fl(INK)}/>`,
  chain_spark: (c) => `
    <path d="M36 8 L18 36 L30 36 L24 56 L46 26 L34 26 L40 8 Z" ${fl(BONE)} stroke="${c}" stroke-width="2"/>`,
  wrath_of_sky: (c) => `
    <path d="M16 30 a8 8 0 0 1 8 -10 a11 11 0 0 1 20 2 a7 7 0 0 1 4 12 H18 a6 6 0 0 1 -2 -4z" ${fl('#5c5470')} stroke="${BONE}" stroke-width="2"/>
    <path d="M30 34 L22 48 L30 48 L26 58 L40 42 L32 42 L36 34z" ${fl(c)}/>
    <path d="M44 36 L40 44 L44 44 L42 50" ${st(BONE, 2)}/>`,
  acid_pool: (c) => `
    <ellipse cx="32" cy="48" rx="20" ry="6" ${fl(c)}/>
    <circle cx="20" cy="42" r="3" ${fl(c)}/><circle cx="46" cy="40" r="2" ${fl(c)}/>
    <path d="M22 30 a10 10 0 1 1 20 0 v5 h-4 v4 h-12 v-4 h-4 z" ${fl(BONE)}/>
    <circle cx="28" cy="29" r="3" ${fl(INK)}/><circle cx="36" cy="29" r="3" ${fl(INK)}/>
    <path d="M30 37 v2 M34 37 v2" ${st(INK, 1.5)}/>`,
  ricochet_disc: (c) => `
    <circle cx="36" cy="30" r="14" ${fl(BONE)}/><circle cx="36" cy="30" r="5" ${fl(c)}/>
    ${[0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a} 36 30)" d="M36 16 l3 -4 l1 5z" ${fl(BONE)}/>`).join('')}
    <path d="M8 46 Q16 40 22 42 M10 54 Q20 46 28 48" ${st(c, 2.5)}/>`,
  ember_breath: (c) => `
    <path d="M32 6 C40 18 50 24 46 40 C44 50 36 56 32 56 C24 56 16 50 16 40 C16 30 24 26 24 18 C28 24 30 26 32 6 Z" ${fl(c)}/>
    <path d="M32 26 C36 34 42 38 38 46 C36 51 28 51 26 46 C24 40 30 36 32 26 Z" ${fl(BONE)}/>`,
  blast_seed: (c) => `
    <circle cx="28" cy="38" r="16" ${fl('#2b2430')} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M38 24 Q44 16 50 14" ${st(BONE, 3)}/>
    <path d="M50 8 l2 4 l4 -1 l-3 4 l3 3 l-4 0 l-2 4 l-1 -4 l-4 1 l3 -4 l-3 -3 l4 0z" ${fl(c)}/>
    <path d="M20 34 l4 4 M24 34 l-4 4" ${st(c, 2.5)}/><path d="M30 34 l4 4 M34 34 l-4 4" ${st(c, 2.5)}/>`,
  shard_rain: (c) => `
    ${[[18, 10], [34, 18], [48, 8], [26, 32], [42, 36]].map(([x, y], k) => `<path d="M${x} ${y} l5 9 l-5 9 l-5 -9z" ${fl(k % 2 ? c : BONE)}/>
    <path d="M${x} ${y - 2} v-6" ${st(c, 1.5)}/>`).join('')}
    <path d="M10 56 H54" ${st(BONE, 2)}/>`,
  prism_beam: (c) => `
    <path d="M32 10 L50 44 H14 Z" ${fl('none')} stroke="${BONE}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M4 30 L26 30" ${st(BONE, 3)}/>
    <path d="M40 30 L60 22 M40 32 L60 32 M40 34 L60 42" ${st(c, 3)}/>`,
  eternal_prism: (c) => `
    <path d="M32 8 L54 46 H10 Z" ${fl('#2b2430')} stroke="${BONE}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="32" cy="34" rx="10" ry="6" ${fl(BONE)}/><circle cx="32" cy="34" r="4" ${fl(c)}/><circle cx="32" cy="34" r="1.6" ${fl(INK)}/>
    ${[-1, 0, 1].map((k) => `<path d="M32 50 L${32 + k * 14} 60" ${st(c, 2.5)}/>`).join('')}`,

  // ---------- Tomos (passivas) ----------
  damage: (c) => `
    <path d="M44 8 L52 12 L26 42 L22 38 Z" ${fl(BONE)}/>
    <path d="M16 36 L28 48 M18 46 L14 50" ${st(c, 4)}/><circle cx="12" cy="52" r="3" ${fl(c)}/>`,
  attackSpeed: (c) => `
    <circle cx="32" cy="34" r="18" ${st(BONE, 3.5)}/>
    <path d="M32 34 L32 22 M32 34 L42 40" ${st(c, 3.5)}/>
    <path d="M26 12 h12 M32 12 v4" ${st(BONE, 3)}/>
    <path d="M8 26 h8 M6 34 h8 M8 42 h8" ${st(c, 2.5)}/>`,
  area: (c) => `
    <circle cx="32" cy="32" r="22" ${st(c, 2.5)} stroke-dasharray="4 4"/>
    <circle cx="32" cy="32" r="14" ${st(BONE, 3)}/><circle cx="32" cy="32" r="5" ${fl(c)}/>
    ${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 32 32)" d="M32 4 l-4 6 h8z" ${fl(BONE)}/>`).join('')}`,
  amount: (c) => `
    <circle cx="20" cy="40" r="8" ${fl(BONE)}/><circle cx="44" cy="40" r="8" ${fl(BONE)}/><circle cx="32" cy="20" r="8" ${fl(c)}/>
    <path d="M50 14 v10 M45 19 h10" ${st(c, 3)}/>`,
  moveSpeed: (c) => `
    <path d="M22 14 h12 v20 l14 6 v10 H18 Z" ${fl(BONE)}/>
    <path d="M18 50 H50" ${st(c, 3)}/>
    <path d="M4 22 h12 M2 32 h12 M6 42 h8" ${st(c, 3)}/>`,
  maxHp: (c) => `
    <path d="M32 54 C10 40 8 26 14 18 C20 10 30 12 32 20 C34 12 44 10 50 18 C56 26 54 40 32 54 Z" ${fl(c)} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M22 22 q4 -4 8 0" ${st(BONE, 2)}/>`,
  regen: (c) => `
    <path d="M26 10 h12 v16 h16 v12 H38 v16 H26 V38 H10 V26 h16 Z" ${fl(BONE)}/>
    <path d="M32 22 c4 6 6 9 6 12 a6 6 0 0 1 -12 0 c0 -3 2 -6 6 -12z" ${fl(c)}/>`,
  armor: (c) => `
    <path d="M32 8 L52 16 C52 36 44 48 32 56 C20 48 12 36 12 16 Z" ${fl(BONE)}/>
    <path d="M32 14 L46 20 C46 34 40 44 32 50 Z" ${fl(c)}/>
    <path d="M32 14 V50" ${st(INK, 2)}/>`,
  magnet: (c) => `
    <path d="M16 12 v20 a16 16 0 0 0 32 0 v-20 h-10 v20 a6 6 0 0 1 -12 0 v-20 z" ${fl(c)}/>
    <rect x="16" y="10" width="10" height="8" ${fl(BONE)}/><rect x="38" y="10" width="10" height="8" ${fl(BONE)}/>
    <path d="M8 52 l4 -4 M56 52 l-4 -4 M32 58 v-5" ${st(BONE, 2.5)}/>`,
  luck: (c) => `
    ${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a} 32 30)" d="M32 30 C24 22 24 12 32 14 C40 12 40 22 32 30 Z" ${fl(c)} stroke="${BONE}" stroke-width="1.5"/>`).join('')}
    <path d="M32 32 Q36 46 44 54" ${st(BONE, 3)}/>`,
  xpGain: (c) => `
    <path d="M10 16 Q22 10 32 16 Q42 10 54 16 V50 Q42 44 32 50 Q22 44 10 50 Z" ${fl(BONE)}/>
    <path d="M32 16 V50" ${st(INK, 2)}/>
    <ellipse cx="32" cy="32" rx="9" ry="5" ${fl(c)}/><circle cx="32" cy="32" r="2.5" ${fl(INK)}/>`,
  critChance: (c) => `
    <circle cx="32" cy="32" r="18" ${st(BONE, 3)}/><circle cx="32" cy="32" r="8" ${st(c, 3)}/>
    <path d="M32 6 v12 M32 46 v12 M6 32 h12 M46 32 h12" ${st(BONE, 3)}/><circle cx="32" cy="32" r="2.5" ${fl(c)}/>`,
  critDamage: (c) => `
    <path d="M18 14 L46 42 M14 18 L22 10" ${st(BONE, 4)}/>
    <path d="M40 36 C52 30 58 40 52 50 C48 44 44 42 40 36z" ${fl(c)}/>
    <path d="M30 8 l3 8 M38 12 l-2 6 M8 34 l8 -2" ${st(c, 2.5)}/>`,
  lifesteal: (c) => `
    <path d="M32 8 C40 22 48 30 48 40 a16 16 0 0 1 -32 0 C16 30 24 22 32 8 Z" ${fl(c)}/>
    <path d="M24 30 l3 8 l3 -8 M34 30 l3 8 l3 -8" ${fl(BONE)}/>
    <path d="M22 44 q10 6 20 0" ${st(BONE, 2)}/>`,
  duration: (c) => `
    <path d="M18 8 H46 M18 56 H46" ${st(BONE, 4)}/>
    <path d="M20 10 C20 24 32 28 32 32 C32 36 20 40 20 54 H44 C44 40 32 36 32 32 C32 28 44 24 44 10 Z" ${fl('none')} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M24 50 L40 50 L32 40 Z M26 16 H38 L32 24 Z" ${fl(c)}/>`,
  projSpeed: (c) => `
    <path d="M10 32 H46" ${st(BONE, 4)}/><path d="M42 22 L56 32 L42 42 Z" ${fl(BONE)}/>
    <path d="M10 22 H30 M14 42 H34" ${st(c, 3)}/>`,
  knockback: (c) => `
    <rect x="12" y="20" width="26" height="22" rx="4" ${fl(BONE)}/>
    <path d="M38 26 h6 M38 31 h8 M38 36 h6" ${st(INK, 2)}/>
    <path d="M46 18 Q56 32 46 46" ${st(c, 3)}/><path d="M52 14 Q64 32 52 50" ${st(c, 2)}/>`,
  goldGain: (c) => `
    <circle cx="28" cy="36" r="16" ${fl('#c9a227')} stroke="${BONE}" stroke-width="2"/>
    <circle cx="28" cy="36" r="10" ${st('#7a5c10', 2)}/>
    <circle cx="42" cy="22" r="10" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M28 30 v12 M24 33 h8" ${st('#7a5c10', 2)}/>`,

  // ---------- Habilidades ----------
  void_rune: (c) => `
    <circle cx="32" cy="32" r="22" ${st(c, 2.5)}/><circle cx="32" cy="32" r="15" ${st(BONE, 2)}/>
    <path d="M32 12 L20 44 H44 Z" ${st(BONE, 2.5)}/><circle cx="32" cy="34" r="4" ${fl(c)}/>
    ${[0, 72, 144, 216, 288].map((a) => `<circle transform="rotate(${a} 32 32)" cx="32" cy="8" r="2" ${fl(BONE)}/>`).join('')}`,
  funeral_pyre: (c) => `
    ${[-14, 0, 14].map((x, k) => `<path d="M${32 + x} ${12 + (k === 1 ? 0 : 8)} C${38 + x} 24 ${42 + x} 30 ${40 + x} 40 C${38 + x} 48 ${26 + x} 48 ${24 + x} 40 C${22 + x} 32 ${28 + x} 26 ${32 + x} ${12 + (k === 1 ? 0 : 8)}Z" ${fl(k === 1 ? BONE : c)}/>`).join('')}
    <path d="M10 52 L54 46 M10 46 L54 52" ${st('#5d4037', 4)}/>`,
  iron_wall: (c) => `
    <path d="M14 10 H50 V34 C50 46 40 54 32 58 C24 54 14 46 14 34 Z" ${fl(BONE)}/>
    <path d="M14 22 H50 M14 34 H50 M26 10 V22 M38 22 V34 M26 34 V48" ${st(INK, 2)}/>
    <path d="M32 26 l5 10 h-10z" ${fl(c)}/>`,
  shadow_step: (c) => `
    <path d="M40 14 a6 6 0 1 1 0.1 0" ${fl(BONE)}/>
    <path d="M38 24 L30 40 L40 48 M32 34 L22 36 M30 40 L24 54" ${st(BONE, 4)}/>
    <path d="M6 24 h14 M4 34 h12 M8 44 h10" ${st(c, 3)}/>`,
  consecrate: (c) => `
    ${Array.from({ length: 8 }, (_, k) => `<path transform="rotate(${k * 45} 32 30)" d="M32 4 L32 10" ${st(c, 3)}/>`).join('')}
    <path d="M28 12 h8 v12 h10 v8 H36 v22 h-8 V32 H18 v-8 h10 Z" ${fl(BONE)}/>
    <ellipse cx="32" cy="56" rx="18" ry="3" ${fl(c)}/>`,
  soul_harvest: (c) => `
    <path d="M44 8 L18 56" ${st('#6d4c41', 4)}/>
    <path d="M44 8 C30 6 16 14 12 26 C22 18 32 16 42 18 Z" ${fl(BONE)}/>
    ${[[44, 34], [50, 46], [36, 48]].map(([x, y]) => `<path d="M${x} ${y} c-4 -2 -4 -8 0 -10 c-1 4 3 5 3 8 c0 2 -2 3 -3 2z" ${fl(c)}/>`).join('')}`,

  thorn_waltz: (c) => `
    <circle cx="32" cy="32" r="20" ${st(c, 2.5)}/>
    ${Array.from({ length: 8 }, (_, k) => `<path transform="rotate(${k * 45} 32 32)" d="M32 6 C36 10 36 14 32 18 C28 14 28 10 32 6 Z" ${fl(k % 2 ? c : INK)} stroke="${BONE}" stroke-width="1"/>`).join('')}
    <path d="M32 26 C29 22 24 24 26 29 L32 36 L38 29 C40 24 35 22 32 26 Z" ${fl(c)}/>`,

  // ---------- Relíquias ----------
  cracked_grimoire: (c) => `
    <rect x="14" y="10" width="34" height="44" rx="3" ${fl('#4e342e')} stroke="${BONE}" stroke-width="2"/>
    <path d="M20 10 V54" ${st(BONE, 2)}/>
    <path d="M38 14 L32 26 L38 32 L30 46" ${st(c, 2.5)}/>
    <circle cx="34" cy="30" r="6" ${st(BONE, 2)}/>`,
  ember_heart: (c) => `
    <path d="M32 54 C10 40 8 26 14 18 C20 10 30 12 32 20 C34 12 44 10 50 18 C56 26 54 40 32 54 Z" ${fl('#3b0a0a')} stroke="${c}" stroke-width="2.5"/>
    <path d="M32 22 C38 30 42 34 40 42 C38 48 26 48 24 42 C22 36 28 30 32 22 Z" ${fl(c)}/>
    <path d="M32 32 C34 36 36 38 35 41 C34 44 30 44 29 41 C28 38 31 36 32 32 Z" ${fl(BONE)}/>`,
  martyr_shield: (c) => `
    <path d="M32 8 L52 16 C52 36 44 48 32 56 C20 48 12 36 12 16 Z" ${fl('#5d4037')} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M29 16 h6 v12 h10 v6 H35 v16 h-6 V34 H19 v-6 h10 Z" ${fl(c)}/>
    <path d="M18 20 L26 30" ${st(INK, 2)}/>`,
  silver_dagger: (c) => `
    <path d="M44 8 L50 14 L26 40 L22 36 Z" ${fl('#e0e6ec')} stroke="${BONE}" stroke-width="1.5"/>
    <path d="M16 34 L30 48" ${st(c, 4)}/>
    <path d="M22 42 L12 52" ${st('#4e342e', 5)}/><circle cx="10" cy="54" r="3" ${fl(c)}/>
    <path d="M46 12 L28 32" ${st('#ffffff', 1)}/>`,
  holy_rosary: (c) => `
    ${Array.from({ length: 11 }, (_, k) => {
      const a = (k / 11) * Math.PI * 1.7 - Math.PI * 1.35;
      return `<circle cx="${32 + Math.cos(a) * 16}" cy="${24 + Math.sin(a) * 14}" r="3" ${fl(BONE)}/>`;
    }).join('')}
    <path d="M32 38 v20 M25 44 h14" ${st(c, 4)}/>`,
  cursed_doll: (c) => `
    <path d="M20 58 L26 34 H38 L44 58 Z" ${fl(INK)} stroke="${c}" stroke-width="2"/>
    <circle cx="32" cy="24" r="11" ${fl('#f4e6ec')}/>
    <path d="M21 20 C22 10 42 10 43 20 L43 30 L38 22 H26 L21 30 Z" ${fl(INK)}/>
    <path d="M32 12 L24 6 L24 16 Z M32 12 L40 6 L40 16 Z" ${fl(c)}/><circle cx="32" cy="12" r="2.5" ${fl(c)}/>
    <circle cx="28" cy="25" r="2" ${fl(INK)}/><circle cx="36" cy="25" r="2" ${fl(INK)}/>
    <path d="M29 30 h6" ${st(c, 1.5)}/><path d="M36 28 l1 6" ${st('#8a0040', 1.2)}/>`,
  whispering_skull: (c) => `
    <path d="M18 30 a14 14 0 1 1 28 0 v8 h-5 v6 H23 v-6 h-5 z" ${fl(BONE)}/>
    <circle cx="26" cy="30" r="4.5" ${fl(c)}/><circle cx="38" cy="30" r="4.5" ${fl(c)}/>
    <path d="M29 44 v4 M32 44 v4 M35 44 v4" ${st(INK, 1.5)}/>
    <path d="M50 22 q6 4 0 8 M54 18 q8 8 0 16" ${st(c, 2)}/>`,

  // ---------- Heróis do lote 1 (assinaturas, habilidades e relíquias) ----------
  stop_sign: (c) => `
    <path d="M32 40 V58" ${st('#9e9e9e', 5)}/>
    <path d="M23 6 H41 L54 19 V31 L41 44 H23 L10 31 V19 Z" ${fl(c)} stroke="${BONE}" stroke-width="3"/>
    <rect x="17" y="21" width="30" height="8" rx="1" ${fl(BONE)}/>`,
  four_way_stop: (c) => `
    ${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 32 32)"><path d="M32 30 V20" ${st('#9e9e9e', 4)}/>
    <path d="M27 4 H37 L42 9 V15 L37 20 H27 L22 15 V9 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/></g>`).join('')}
    <circle cx="32" cy="32" r="5" ${fl(BONE)}/>`,
  french_bread: (c) => `
    <path d="M10 46 C6 38 34 8 46 10 C58 12 54 22 46 30 C36 42 16 56 10 46 Z" ${fl(c)} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M20 34 L30 40 M29 25 L39 31 M38 17 L47 22" ${st(BONE, 4)}/>`,
  baguette_storm: (c) => `
    ${[-38, 0, 38].map((a) => `<g transform="rotate(${a} 32 58)"><path d="M26 14 C26 6 38 6 38 14 V44 C38 52 26 52 26 44 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M28 20 l8 4 M28 30 l8 4" ${st(BONE, 3)}/></g>`).join('')}`,
  dream_bubble: (c) => `
    <circle cx="30" cy="28" r="19" ${fl(c)} fill-opacity="0.35" stroke="${BONE}" stroke-width="3"/>
    <path d="M20 22 C22 16 27 14 31 14" ${st('#ffffff', 4)}/>
    <path d="M26 26 h10 l-10 11 h10" ${st(BONE, 4)}/>
    <circle cx="48" cy="48" r="6" ${st(c, 3)}/><circle cx="56" cy="57" r="3" ${st(c, 2)}/>`,
  lucid_nightmare: (c) => `
    <circle cx="32" cy="32" r="23" ${fl(c)} fill-opacity="0.4" stroke="${BONE}" stroke-width="3"/>
    <path d="M14 32 C22 20 42 20 50 32 C42 44 22 44 14 32 Z" ${fl(BONE)}/>
    <circle cx="32" cy="32" r="7" ${fl(c)}/><path d="M32 26 V38" ${st(INK, 3)}/>`,
  golden_kick: (c) => `
    <circle cx="34" cy="30" r="20" ${fl(BONE)} stroke="${c}" stroke-width="2.5"/>
    <path d="M34 21 L43 27 L39 38 H29 L25 27 Z" ${fl(INK)}/>
    <path d="M34 21 V10 M43 27 L53 24 M39 38 L46 47 M29 38 L22 47 M25 27 L15 24" ${st(INK, 2.5)}/>
    <path d="M6 48 l8 -4 M8 58 l12 -7" ${st(c, 3)}/>`,
  cup_final: (c) => `
    <path d="M20 8 H44 V24 C44 34 38 38 32 38 C26 38 20 34 20 24 Z" ${fl(c)} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M20 13 H11 C11 23 15 27 21 28 M44 13 H53 C53 23 49 27 43 28" ${st(BONE, 3)}/>
    <path d="M32 38 V48 M22 54 H42" ${st(BONE, 6)}/>
    <path d="M32 14 l2.5 5 l5.5 .8 l-4 4 l1 5.5 l-5 -2.6 l-5 2.6 l1 -5.5 l-4 -4 l5.5 -.8z" ${fl(BONE)}/>`,
  sign_quake: (c) => `
    <path d="M32 26 V48" ${st('#9e9e9e', 5)}/>
    <path d="M26 5 H38 L46 13 V21 L38 29 H26 L18 21 V13 Z" ${fl(c)} stroke="${BONE}" stroke-width="2.5"/>
    <ellipse cx="32" cy="50" rx="13" ry="4" ${st(BONE, 3)}/><ellipse cx="32" cy="50" rx="25" ry="8" ${st(c, 3)}/>`,
  bread_batch: (c) => `
    ${[-60, -30, 0, 30, 60].map((a, k) => `<g transform="rotate(${a} 32 56)"><path d="M28 16 C28 10 36 10 36 16 V34 C36 40 28 40 28 34 Z" ${fl(k % 2 ? BONE : c)} stroke="${INK}" stroke-width="1.5"/></g>`).join('')}
    <circle cx="32" cy="56" r="5" ${fl(BONE)}/>`,
  nightmare: (c) => `
    <path d="M42 8 A24 24 0 1 0 56 40 A19 19 0 0 1 42 8 Z" ${fl(c)} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M18 32 l8 4 M36 36 l8 -4" ${st(BONE, 4)}/>
    <path d="M20 46 l4 -4 l4 4 l4 -4 l4 4 l4 -4" ${st(BONE, 3)}/>`,
  pep_talk: (c) => `
    <path d="M10 26 H20 L42 12 V50 L20 38 H10 Z" ${fl(BONE)} stroke="${c}" stroke-width="2"/>
    <path d="M16 38 L20 54 H27 L24 40" ${fl(c)}/>
    <path d="M48 24 q6 7 0 14 M54 17 q11 14 0 28" ${st(c, 3.5)}/>`,
  inner_peace: (c) => `
    <circle cx="32" cy="18" r="8" ${fl(BONE)}/>
    <path d="M32 27 C20 28 18 38 12 44 M32 27 C44 28 46 38 52 44" ${st(BONE, 5)}/>
    <path d="M10 52 C20 42 44 42 54 52 C44 58 20 58 10 52 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M32 28 V44" ${st(BONE, 10)}/>`,
  express_bag: (c) => `
    <rect x="12" y="18" width="40" height="36" rx="5" ${fl(c)} stroke="${BONE}" stroke-width="3"/>
    <path d="M23 18 V13 a4 4 0 0 1 4 -4 h10 a4 4 0 0 1 4 4 V18" ${st(BONE, 3.5)}/>
    <circle cx="32" cy="36" r="10" ${fl(BONE)}/><path d="M32 30 V36 L37 39" ${st(INK, 3)}/>`,
  heavy_sleep: (c) => `
    <path d="M10 38 h16 l-16 16 h16" ${st(c, 5)}/><path d="M28 22 h13 l-13 13 h13" ${st(BONE, 4.5)}/>
    <path d="M44 8 h10 l-10 10 h10" ${st(BONE, 3.5)}/>`,

  // ---------- Loja e diversos ----------
  hp: (c) => GLYPHS.maxHp(c),
  dmg: (c) => GLYPHS.damage(c),
  spd: (c) => GLYPHS.moveSpeed(c),
  xp: (c) => GLYPHS.xpGain(c),
  gold: (c) => GLYPHS.goldGain(c),
  reroll: (c) => `
    <path d="M48 26 A17 17 0 0 0 16 24" ${st(BONE, 4)}/><path d="M16 38 A17 17 0 0 0 48 40" ${st(c, 4)}/>
    <path d="M10 18 L16 26 L24 20" ${st(BONE, 4)}/><path d="M54 46 L48 38 L40 44" ${st(c, 4)}/>`,
  banish: (c) => `
    <circle cx="32" cy="32" r="20" ${st(c, 4)}/><path d="M18 46 L46 18" ${st(c, 4)}/>
    <path d="M26 30 a6 6 0 1 1 12 0 v4 h-3 v3 h-6 v-3 h-3z" ${fl(BONE)}/>`,
  skip: (c) => `
    <path d="M12 16 L32 32 L12 48 Z M30 16 L50 32 L30 48 Z" ${fl(BONE)}/>
    <path d="M52 14 V50" ${st(c, 4)}/>`,
  revive: (c) => `
    <path d="M26 54 V30 H14 V22 H26 V10 H38 V22 H50 V30 H38 V54 Z" ${fl(BONE)}/>
    <path d="M32 14 C40 24 44 28 44 34" ${st(c, 2)}/>
    <path d="M10 54 H54" ${st(c, 3)}/>`,
  heal: (c) => `
    <path d="M26 10 h12 v8 l8 10 v20 a6 6 0 0 1 -6 6 H24 a6 6 0 0 1 -6 -6 V28 l8 -10 z" ${fl(BONE)}/>
    <path d="M20 36 H44 V48 a4 4 0 0 1 -4 4 H24 a4 4 0 0 1 -4 -4 Z" ${fl(c)}/>
    <path d="M24 10 h16" ${st('#6d4c41', 4)}/>`,
  statBuff: (c) => `
    <path d="M32 6 L38 24 L56 24 L42 36 L48 54 L32 43 L16 54 L22 36 L8 24 L26 24 Z" ${fl(BONE)} stroke="${c}" stroke-width="2"/>
    <circle cx="32" cy="30" r="5" ${fl(c)}/>`,
  // ---------- Itens do modo Megabonk ----------
  grave_key: (c) => `
    <circle cx="22" cy="22" r="10" ${st(BONE, 5)}/>
    <circle cx="22" cy="22" r="3" ${fl(c)}/>
    <path d="M29 29 L52 52 M44 44 l6 -6 M50 50 l5 -5" ${st(BONE, 5)}/>`,
  rusty_pliers: (c) => `
    <path d="M14 54 L30 34 M50 54 L34 34" ${st(BONE, 5)}/>
    <path d="M30 34 C24 26 22 16 28 8 M34 34 C40 26 42 16 36 8" ${st(c, 5)}/>
    <circle cx="32" cy="32" r="4" ${fl(INK)} stroke="${BONE}" stroke-width="2"/>`,
  grave_beacon: (c) => `
    <path d="M24 54 H40 L38 46 H26 Z" ${fl(BONE)}/>
    <rect x="24" y="22" width="16" height="24" rx="3" ${fl(INK)} stroke="${BONE}" stroke-width="2.5"/>
    <path d="M32 26 C27 32 28 38 32 42 C36 38 37 32 32 26 Z" ${fl(c)}/>
    <path d="M26 22 L32 12 L38 22" ${st(BONE, 3)}/>
    <path d="M12 30 h6 M46 30 h6 M15 18 l5 4 M49 18 l-5 4" ${st(c, 3)}/>`,
  owl_quills: (c) => `
    ${[-14, 0, 14].map((a) => `<path transform="rotate(${a} 32 54)" d="M32 54 C24 40 24 22 32 8 C40 22 40 40 32 54 Z" ${fl(a === 0 ? BONE : c)} stroke="${INK}" stroke-width="1.5"/>
    <path transform="rotate(${a} 32 54)" d="M32 54 L32 14" ${st(INK, 1.5)}/>`).join('')}`,
  hanged_scarf: (c) => `
    <path d="M14 18 C24 26 40 26 50 18 L50 26 C40 34 24 34 14 26 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M38 28 L44 54 L36 52 L32 30" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M40 50 l2 6 M37 50 l-1 6" ${st(BONE, 2)}/>`,
  bat_wings: (c) => `
    <path d="M32 26 C26 18 14 14 6 20 C10 24 10 30 8 36 C14 32 18 36 20 40 C22 34 28 32 32 34 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M32 26 C38 18 50 14 58 20 C54 24 54 30 56 36 C50 32 46 36 44 40 C42 34 36 32 32 34 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <circle cx="32" cy="30" r="4" ${fl(INK)}/>`,
  jumpBuff: (c) => `
    <path d="M32 54 V22 M20 34 L32 22 L44 34" ${st(BONE, 5)}/>
    <path d="M14 14 H50" ${st(c, 4)}/>
    <path d="M22 54 H42" ${st(c, 3)}/>`,
  essence: (c) => `
    <path d="M32 6 L44 30 L32 58 L20 30 Z" ${fl(c)} stroke="${BONE}" stroke-width="2"/>
    <path d="M32 6 L32 58 M20 30 H44" ${st(BONE, 1.5)}/>`,
};

const FALLBACK: Glyph = (c) => `<circle cx="32" cy="32" r="14" ${fl(c)}/>`;

let uid = 0;

const shadeHex = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

export const toHex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/**
 * Ícone completo em SVG. `color` = cor do item; `frame` = cor da moldura (raridade).
 * `round` para tomos/passivas.
 */
export function iconSvg(id: string, color: number | string, opts: { size?: number; frame?: string; round?: boolean; bare?: boolean } = {}): string {
  const c = typeof color === 'number' ? toHex(color) : color;
  const size = opts.size ?? 48;
  const k = ++uid;
  const frame = opts.frame ?? shadeHex(c, 0.9);
  // Desenho de game-icons.net quando existe; senão, o glifo vetorial próprio.
  const art = ICON_PATHS[id];
  const glyph = art
    ? `<path transform="scale(0.125)" d="${art}" fill="url(#b${k})" stroke="rgba(0,0,0,0.55)" stroke-width="6" paint-order="stroke"/>`
    : (GLYPHS[id] ?? FALLBACK)(c);
  const boneGrad = `<linearGradient id="b${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="0.55" stop-color="${BONE}"/><stop offset="1" stop-color="${shadeHex(c, 1.1)}"/></linearGradient>`;
  if (opts.bare) {
    return `<svg class="ic" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs>${boneGrad}</defs>${glyph}</svg>`;
  }
  const shape = opts.round
    ? (fill: string, extra = '') => `<circle cx="32" cy="32" r="30" ${fill} ${extra}/>`
    : (fill: string, extra = '') => `<rect x="2" y="2" width="60" height="60" rx="12" ${fill} ${extra}/>`;
  return `<svg class="ic" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <radialGradient id="g${k}" cx="50%" cy="38%" r="70%">
        <stop offset="0" stop-color="${shadeHex(c, 0.55)}"/><stop offset="0.6" stop-color="${shadeHex(c, 0.2)}"/><stop offset="1" stop-color="#07040a"/>
      </radialGradient>
      ${boneGrad}
      <filter id="f${k}" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="b"/>
        <feFlood flood-color="${c}" flood-opacity="0.9"/><feComposite in2="b" operator="in" result="glow"/>
        <feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    ${shape(`fill="url(#g${k})"`)}
    ${shape('fill="none"', `stroke="${frame}" stroke-width="3"`)}
    ${shape('fill="none"', 'stroke="rgba(0,0,0,0.6)" stroke-width="1" transform="translate(32 32) scale(0.86) translate(-32 -32)"')}
    <g transform="translate(32 32) scale(${art ? 0.72 : 0.78}) translate(-32 -32)" filter="url(#f${k})">${glyph}</g>
  </svg>`;
}
