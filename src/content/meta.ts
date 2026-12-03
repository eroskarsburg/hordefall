import type { ShopDef } from './types';

/** Passivas de prestígio: 1 Selo por nível, até 3 níveis cada. Aplicadas no início da rodada (main.ts). */
export interface PrestigePerk { id: string; name: string; desc: string; max: number }
export const PRESTIGE_PERKS: PrestigePerk[] = [
  { id: 'early_winter', name: 'Inverno Precoce', desc: '−1,5 s na recarga do congelamento', max: 3 },
  { id: 'ancestral_luck', name: 'Sorte Ancestral', desc: '+8% de sorte', max: 3 },
  { id: 'rich_start', name: 'Começo Abastado', desc: '+40 de ouro inicial', max: 3 },
  { id: 'second_wind', name: 'Fôlego', desc: '+1 reroll por rodada', max: 3 },
  { id: 'trained_eye', name: 'Olho Treinado', desc: '+6% de XP', max: 3 },
  { id: 'fine_pilot', name: 'Piloto Fino', desc: '+2 m no alcance dos sliders de aproximação e segurança', max: 3 },
];

export const SHOP: ShopDef[] = [
  { id: 'hp', name: 'Vitalidade', icon: '♥', desc: '+6% de vida máxima', maxLevel: 5, baseCost: 25, mods: [{ stat: 'maxHp', pct: 0.06 }] },
  { id: 'dmg', name: 'Poder', icon: '⚔', desc: '+5% de dano', maxLevel: 5, baseCost: 35, mods: [{ stat: 'damage', pct: 0.05 }] },
  { id: 'spd', name: 'Agilidade', icon: '➶', desc: '+3% de velocidade', maxLevel: 5, baseCost: 25, mods: [{ stat: 'moveSpeed', pct: 0.03 }] },
  { id: 'xp', name: 'Sabedoria', icon: '✎', desc: '+6% de XP', maxLevel: 5, baseCost: 30, mods: [{ stat: 'xpGain', pct: 0.06 }] },
  { id: 'gold', name: 'Ganância', icon: '🪙', desc: '+10% de ouro', maxLevel: 5, baseCost: 20, mods: [{ stat: 'goldGain', pct: 0.1 }] },
  { id: 'luck', name: 'Fortuna', icon: '☘', desc: '+4% de sorte', maxLevel: 5, baseCost: 40, mods: [{ stat: 'luck', flat: 0.04 }] },
  { id: 'magnet', name: 'Atração', icon: '⊕', desc: '+10% de raio de coleta', maxLevel: 3, baseCost: 25, mods: [{ stat: 'magnet', pct: 0.1 }] },
  { id: 'regen', name: 'Recuperação', icon: '✚', desc: '+0,2 de vida/s', maxLevel: 3, baseCost: 40, mods: [{ stat: 'regen', flat: 0.2 }] },
  { id: 'reroll', name: 'Reroll', icon: '↻', desc: '+1 reroll por run', maxLevel: 3, baseCost: 50 },
  { id: 'banish', name: 'Banir', icon: '⊘', desc: '+1 banimento por run', maxLevel: 3, baseCost: 50 },
  { id: 'skip', name: 'Pular', icon: '⇥', desc: '+1 pulo de escolha por run', maxLevel: 3, baseCost: 30 },
  { id: 'revive', name: 'Segunda Chance', icon: '✟', desc: 'Revive uma vez com 50% de vida', maxLevel: 1, baseCost: 250 },
];

export const SHOP_BY_ID: Record<string, ShopDef> = Object.fromEntries(SHOP.map((s) => [s.id, s]));

export function shopCost(def: ShopDef, level: number): number {
  return Math.round(def.baseCost * Math.pow(level + 1, 1.4));
}

export const BASE_REROLLS = 2;
export const BASE_BANISHES = 1;
export const BASE_SKIPS = 1;

/** Essência ganha no fim da run. */
export function essenceFromRun(gold: number, kills: number, seconds: number, won: boolean): number {
  // Ouro pesava demais (runs longas davam >1500 de essência só com ouro acumulado).
  const raw = Math.min(gold, 1500) * 0.2 + kills / 30 + (seconds / 60) * 6;
  return Math.floor(raw * (won ? 1.5 : 1));
}
