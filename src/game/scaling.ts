/**
 * Escala da horda (Fase 1 do rebalanceamento):
 * - Camada A (tempo): vida derivada da linha de poder (content/waves.ts · enemyScaling), dano linear,
 *   velocidade com teto, densidade por ondas, elites e campeões ao longo do tempo, armadura e resistências.
 * - Camada B (adaptativa): Índice de Poder do Jogador comparado à linha esperada → multiplicador suave.
 * - Anti "modo deus": afixos de elite, campeões, chefes com vida pelo IP, overtime e soft caps.
 * Todos os números ficam em content/balance.ts.
 */
import {
  ADAPTIVE, AFFIXES, ARMOR, COMBAT, ELITE_SPAWN, POWER_INDEX, RESIST, WEAPON_ELEMENT, type Curve,
} from '../content/balance';
import { ENEMIES, ENEMY_INDEX, isBossLike } from '../content/enemies';
import { ITEMS } from '../content/items';
import type { EnemyDef } from '../content/types';
import { VFX } from '../content/vfx';
import type { World } from './world';
import { SOFT_CAPS } from '../content/balance';
import { STAT_SOFT_CAPS, type StatId } from '../core/stats';

// soft caps do balanceamento → ficha de atributos (uma vez, na carga do módulo)
for (const [k, v] of Object.entries(SOFT_CAPS)) STAT_SOFT_CAPS[k as StatId] = v;

export const AF_SHIELDED = 1;
export const AF_VOLATILE = 2;
export const AF_AURA = 4;
export const AF_SUMMONER = 8;
export const AF_WARDED = 16;
export const AFFIX_LIST = [AF_SHIELDED, AF_VOLATILE, AF_AURA, AF_SUMMONER, AF_WARDED] as const;
export const AFFIX_NAMES: Record<number, string> = {
  [AF_SHIELDED]: 'Escudado', [AF_VOLATILE]: 'Volátil', [AF_AURA]: 'Profanador', [AF_SUMMONER]: 'Invocador', [AF_WARDED]: 'Protegido',
};
/** Cor da aura do afixo (render). */
export const AFFIX_COLORS: Record<number, number> = {
  [AF_SHIELDED]: 0x4fc3f7, [AF_VOLATILE]: 0xff6d00, [AF_AURA]: 0xb388ff, [AF_SUMMONER]: 0x76ff03, [AF_WARDED]: 0xffd54f,
};

/** Nomes dos afixos de uma máscara, ex.: `(Escudado, Volátil)`. */
export function affixLabel(mask: number): string {
  const names = AFFIX_LIST.filter((a) => mask & a).map((a) => AFFIX_NAMES[a]);
  return names.length ? `(${names.join(', ')})` : '';
}

/** Valor da curva no minuto `m` (interpolação log-linear; extrapola pelo último trecho). */
export function curveAt(c: Curve, m: number): number {
  if (m <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (m <= c[i][0] || i === c.length - 1) {
      const [m0, v0] = c[i - 1];
      const [m1, v1] = c[i];
      const k = (m - m0) / (m1 - m0);
      return Math.exp(Math.log(v0) + k * (Math.log(v1) - Math.log(v0)));
    }
  }
  return c[c.length - 1][1];
}

/** Vida efetiva do jogador (sobrevivência). */
export function playerEhp(w: World): number {
  const s = w.player.stats;
  const max = s.get('maxHp');
  return max * (1 + Math.max(0, s.get('armor')) / COMBAT.armorK) * (1 + (20 * s.get('regen')) / max + 4 * s.get('lifesteal'));
}

/** Pontuação de itens: Σ cópias · (raridade + 1). */
export function itemScore(w: World): number {
  let s = 0;
  for (let k = 0; k < ITEMS.length; k++) s += (w.itemCounts[k] ?? 0) * (ITEMS[k].rarity + 1);
  return s;
}

/** Recalcula o Índice de Poder (1×/s) e interpola o multiplicador adaptativo. */
export function updatePowerIndex(w: World, dt: number): void {
  w.piT -= dt;
  if (w.piT > 0) return;
  const step = 1 - w.piT;
  w.piT = 1;
  const m = w.powerMinutes();
  const pi = w.pi;
  pi.dps = Math.max(0.01, w.dpsEma / curveAt(POWER_INDEX.expectedDps, m));
  pi.ehp = Math.max(0.05, playerEhp(w) / curveAt(POWER_INDEX.expectedEhp, m));
  pi.level = Math.max(0.05, w.player.level / curveAt(POWER_INDEX.expectedLevel, m));
  pi.items = (1 + itemScore(w)) / (1 + curveAt(POWER_INDEX.expectedItems, m));
  const wt = POWER_INDEX.weights;
  w.powerIndex = Math.pow(pi.dps, wt.dps) * Math.pow(pi.ehp, wt.ehp) * Math.pow(pi.level, wt.level) * Math.pow(pi.items, wt.items);
  let target = 1;
  if (!w.adaptiveOff && (w.time / 60 >= POWER_INDEX.activeFromMin || w.stage > 1)) {
    const A = ADAPTIVE;
    if (w.powerIndex > A.deadHi) target = 1 + (w.powerIndex - A.deadHi) * A.gainUp;
    else if (w.powerIndex < A.deadLo) target = 1 - (A.deadLo - w.powerIndex) * A.gainDown;
    target = Math.min(A.max, Math.max(A.min, target));
  }
  w.adaptiveTarget = target;
  const rate = target > w.adaptive ? ADAPTIVE.lerpUpPerSec : ADAPTIVE.lerpDownPerSec;
  w.adaptive += (target - w.adaptive) * Math.min(1, rate * step);
}

/** Multiplicador de um canal (vida, dano, spawn, elites). */
export function adaptiveFor(w: World, ch: keyof typeof ADAPTIVE.shares): number {
  return 1 + (w.adaptive - 1) * ADAPTIVE.shares[ch];
}

/** Multiplicador de chefes/vilões/elites: o IP direto, limitado (mira o TTK alvo). */
export function bossPowerMult(w: World): number {
  return Math.min(ADAPTIVE.bossMax, Math.max(ADAPTIVE.bossMin, w.powerIndex));
}

/** Chance de um spawn comum vir como elite. */
export function eliteChance(w: World): number {
  const m = w.time / 60;
  if (m < ELITE_SPAWN.fromMin) return 0;
  // Noite Sem Fim: +1%/min de elites (com teto)
  if (w.endless) return Math.min(ELITE_SPAWN.nightCap, ELITE_SPAWN.cap + ELITE_SPAWN.nightPerMin * (w.endlessSec() / 60)) * adaptiveFor(w, 'elite');
  return Math.min(ELITE_SPAWN.cap, ELITE_SPAWN.base + ELITE_SPAWN.perMin * (m - ELITE_SPAWN.fromMin)) * adaptiveFor(w, 'elite');
}

/** Armadura plana do inimigo. */
export function enemyArmor(w: World, def: EnemyDef, elite: number, commonHp: number): number {
  const m = w.powerMinutes();
  const ramp = Math.max(0, Math.min(1, (m - ARMOR.fromMin) / (ARMOR.fullAtMin - ARMOR.fromMin)));
  if (ramp <= 0) return 0;
  const cat = ARMOR.byCategory[def.category] ?? 1;
  const kind = def.behavior === 'boss' ? ARMOR.boss : elite ? ARMOR.elite : 1;
  return ramp * ARMOR.pctOfCommonHp * commonHp * cat * kind;
}

/** Elemento do dano que vem do slot (armas); itens e habilidades = 'none'. */
export function elementOfSlot(w: World, slot: number): string {
  if (slot < 0 || slot >= w.player.weapons.length) return 'none';
  return WEAPON_ELEMENT[w.player.weapons[slot].def.kind] ?? 'none';
}

export function resistOf(def: EnemyDef, el: string): number {
  return RESIST[def.category]?.[el] ?? 0;
}

/** Sorteia `n` afixos distintos para o elite `i`. */
export function rollAffixes(w: World, i: number, n: number): void {
  const e = w.enemies;
  let mask = 0;
  for (let k = 0; k < n; k++) {
    let a = AFFIX_LIST[Math.floor(w.rng.next() * AFFIX_LIST.length)];
    for (let tries = 0; tries < 6 && mask & a; tries++) a = AFFIX_LIST[Math.floor(w.rng.next() * AFFIX_LIST.length)];
    mask |= a;
  }
  e.affix[i] = mask;
  e.affixT[i] = 2;
  if (mask & AF_SHIELDED) e.shield[i] = e.shieldMax[i] = e.maxHp[i] * AFFIXES.shielded.shieldPct;
}

/** Comportamento dos afixos (chamado no loop dos inimigos). */
export function updateAffixes(w: World, i: number, dt: number): void {
  const e = w.enemies;
  const mask = e.affix[i];
  if (mask & AF_SHIELDED) {
    e.shieldT[i] += dt;
    if (e.shieldT[i] > AFFIXES.shielded.regenDelay && e.shield[i] < e.shieldMax[i]) {
      e.shield[i] = Math.min(e.shieldMax[i], e.shield[i] + e.shieldMax[i] * AFFIXES.shielded.regenPerSec * dt);
    }
  }
  if (e.immuneT[i] > 0) e.immuneT[i] -= dt;
  e.affixT[i] -= dt;
  if (e.affixT[i] > 0) return;
  e.affixT[i] = 0.5;
  if (mask & AF_AURA) {
    const n = w.queryEnemies(e.x[i], e.z[i], AFFIXES.aura.radius);
    for (let k = 0; k < n; k++) e.buffT[w.qbuf[k]] = 0.8;
  }
  if (mask & AF_WARDED) {
    e.wardT[i] -= 0.5;
    if (e.wardT[i] <= 0) {
      e.wardT[i] = AFFIXES.warded.every;
      e.immuneT[i] = AFFIXES.warded.duration;
      w.fx.burst(e.x[i], e.y[i] + 1.5, e.z[i], 0xffd54f, 12, 5);
    }
  }
  if (mask & AF_SUMMONER) {
    e.summonT[i] -= 0.5;
    if (e.summonT[i] <= 0) {
      e.summonT[i] = AFFIXES.summoner.every;
      const def = ENEMIES[e.type[i]];
      const sid = ENEMY_INDEX[def.summons ?? 'ghoul'] ?? ENEMY_INDEX.ghoul;
      w.deferSummon(sid, e.x[i], e.z[i], AFFIXES.summoner.count);
    }
  }
}

/** Afixo Volátil: explosão telegrafada onde o elite morreu. */
export function onAffixDeath(w: World, i: number, spawnTelegraph: (x: number, z: number, r: number, delay: number, dmg: number, color: number, art: number) => void): void {
  const e = w.enemies;
  if (e.affix[i] & AF_VOLATILE) {
    spawnTelegraph(e.x[i], e.z[i], AFFIXES.volatile.radius, AFFIXES.volatile.delay, e.dmg[i] * AFFIXES.volatile.dmgMult, 0xff6d00, VFX.SLAM);
  }
}

/** Dano depois das defesas do inimigo (imunidade, resistência, armadura, aura, escudo). Retorna o dano na vida. */
export function mitigate(w: World, i: number, dmg: number, slot: number, direct: boolean): number {
  const e = w.enemies;
  if (e.immuneT[i] > 0) return 0;
  const def = ENEMIES[e.type[i]];
  const res = resistOf(def, elementOfSlot(w, slot));
  if (res) dmg *= 1 - res;
  if (direct && e.armor[i] > 0) dmg = Math.max(dmg * ARMOR.minFrac, dmg - e.armor[i]);
  if (e.buffT[i] > 0) dmg *= AFFIXES.aura.dmgTaken;
  if (e.shield[i] > 0) {
    const a = Math.min(e.shield[i], dmg);
    e.shield[i] -= a;
    e.shieldT[i] = 0;
    w.recentDmg += a;
    dmg -= a;
  }
  return dmg;
}

export { isBossLike };
