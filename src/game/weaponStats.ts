import type { StatBlock } from '../core/stats';
import { COMBAT } from '../content/balance';
import type { WeaponDef, WeaponStats } from '../content/types';

export const WEAPON_STAT_KEYS: (keyof WeaponStats)[] = [
  'damage', 'cooldown', 'amount', 'area', 'duration', 'speed', 'pierce', 'knockback', 'crit', 'burn', 'slow',
];

export function emptyWeaponStats(): WeaponStats {
  return { damage: 0, cooldown: 0, amount: 0, area: 0, duration: 0, speed: 0, pierce: 0, knockback: 0, crit: 0, burn: 0, slow: 0 };
}

export function addScaled(into: WeaponStats, add: Partial<WeaponStats>, k: number): void {
  for (const key of WEAPON_STAT_KEYS) {
    const v = add[key];
    if (v) into[key] += v * k;
  }
}

/**
 * Stats efetivos de uma arma = (base + bônus de nível) combinados com os stats do jogador.
 * - dano × damage; recarga ÷ attackSpeed (mínimo 25% da base)
 * - quantidade = piso(base + bônus + amount do jogador)
 * - área × area; duração × duration; velocidade × projSpeed; empurrão × knockback
 * - crítico = crit da arma (somado ao critChance do jogador no acerto)
 */
export function computeWeaponStats(def: WeaponDef, bonus: WeaponStats, s: Readonly<StatBlock>, out: WeaponStats): WeaponStats {
  const b = def.base;
  out.damage = Math.max(0, b.damage + bonus.damage) * s.damage;
  out.cooldown = Math.max(b.cooldown * COMBAT.minCooldownFrac, b.cooldown + bonus.cooldown) / s.attackSpeed;
  out.amount = Math.max(0, Math.floor(b.amount + bonus.amount + s.amount + 1e-6));
  out.area = Math.max(0.2, b.area + bonus.area) * s.area;
  out.duration = Math.max(0.1, b.duration + bonus.duration) * s.duration;
  out.speed = Math.max(0, b.speed + bonus.speed) * (def.kind === 'orbit' || def.kind === 'laser' ? 1 : s.projSpeed);
  out.pierce = Math.max(0, Math.floor(b.pierce + bonus.pierce + 1e-6));
  out.knockback = Math.max(0, b.knockback + bonus.knockback) * s.knockback;
  out.crit = b.crit + bonus.crit;
  out.burn = Math.max(0, b.burn + bonus.burn) * s.damage;
  out.slow = Math.min(COMBAT.maxSlow, Math.max(0, b.slow + bonus.slow));
  return out;
}
