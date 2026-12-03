import { FREEZE } from '../content/balance';
import { ENEMIES, isBossLike } from '../content/enemies';
import { VFX } from '../content/vfx';
import { spawnProj } from './combat';
import { onItemFreeze } from './items';
import { PK_STRAIGHT, PU_XP } from './stores';
import { PLAY_HALF } from './terrain';
import type { World } from './world';

/**
 * Congelamento ("Inverno Súbito") e Resfriado.
 * - congelado: não anda, não ataca, não causa dano de contato; ao morrer, estilhaça;
 * - chefes e vilões não congelam: ficam lentos (FREEZE.bossSlow);
 * - imunidade de FREEZE.immunity s após descongelar (sem congelamento eterno);
 * - Resfriado: acúmulos que tiram velocidade; no máximo, congelam.
 */

const tmp = { x: 0, z: 0 };

/** Congela (ou desacelera, se chefe) o inimigo i. Retorna true se congelou. */
export function freezeEnemy(w: World, i: number, durMult = 1): boolean {
  const e = w.enemies;
  if (!e.s.alive[i]) return false;
  const def = ENEMIES[e.type[i]];
  if (isBossLike(def)) {
    if (i === w.phaseBossIdx) w.bossFreezeHits++;
    e.slowT[i] = Math.max(e.slowT[i], FREEZE.bossSlowSec * durMult);
    e.slowAmt[i] = Math.max(e.slowAmt[i], FREEZE.bossSlow);
    return false;
  }
  if (e.frozenT[i] > 0 || e.freezeImmT[i] > 0) return false;
  e.frozenT[i] = (e.elite[i] ? FREEZE.eliteDuration : FREEZE.duration) * durMult * w.freezeDurMult();
  e.chill[i] = 0;
  w.frozenEvents++;
  return true;
}

/** Congela tudo num raio; retorna quantos congelaram. */
export function freezeArea(w: World, x: number, z: number, r: number, durMult = 1): number {
  const e = w.enemies;
  const n = w.queryEnemies(x, z, r + 3.5);
  let c = 0;
  for (let k = 0; k < n; k++) {
    const i = w.qbuf[k];
    if (!e.s.alive[i] || Math.hypot(e.x[i] - x, e.z[i] - z) > r + e.radius[i]) continue;
    if (freezeEnemy(w, i, durMult)) c++;
  }
  return c;
}

/** Adiciona acúmulos de Resfriado; no máximo, congela. */
export function chillEnemy(w: World, i: number, stacks = 1): void {
  const e = w.enemies;
  if (!e.s.alive[i] || e.frozenT[i] > 0) return;
  e.chill[i] = Math.min(FREEZE.chillMax, e.chill[i] + stacks);
  e.chillT[i] = FREEZE.chillDecaySec;
  if (e.chill[i] >= FREEZE.chillMax && freezeEnemy(w, i, FREEZE.chillFreezeSec / FREEZE.duration)) w.fx.burst(e.x[i], e.y[i] + 1, e.z[i], 0xb3e5fc, 8, 4);
}

/** Recarga atual do congelamento (itens e passivas reduzem; mínimo FREEZE.minCooldown). */
export function freezeCooldown(w: World): number {
  return Math.max(FREEZE.minCooldown, (FREEZE.cooldown - w.freezeCdFlat) * w.freezeCdMult() + w.freezeCdPenalty);
}

/** Habilidade ativa (tecla F): congela em volta e aplica a variação do herói. */
export function useFreeze(w: World): boolean {
  const p = w.player;
  if (w.abilityCd > 0 || w.state !== 'playing') return false;
  const ab = p.char.ability;
  const cd = freezeCooldown(w);
  w.abilityCd = cd;
  w.abilityCdMax = cd;
  w.abilityFlash = 0.6;
  w.freezesUsed++;
  onItemFreeze(w);
  const area = p.stats.get('area');
  let r = FREEZE.radius * Math.sqrt(area);
  if (ab.id === 'void_rune') r += 3;
  const frozen = freezeArea(w, p.x, p.z, r);
  w.fx.sfx('ability');
  w.fx.spell('void_rune', p.x, p.y, p.z, r, 0x80d8ff);
  w.fx.burst(p.x, p.y + 1, p.z, 0xe1f5fe, 60, 14);
  w.fx.shake(0.5);
  switch (ab.id) {
    case 'iron_wall':
      // Brann: congela o anel colado e ganha 40% de redução de dano por 3 s
      freezeArea(w, p.x, p.z, 4, 1.2);
      w.guardT = 3;
      w.wallT = 3;
      w.fx.spell('iron_wall', p.x, p.y, p.z, 4, 0xffcc80);
      break;
    case 'shadow_step': {
      // Lys: salta 8 m para longe do centro da horda
      const e = w.enemies;
      const n = w.queryEnemies(p.x, p.z, 14);
      let cx = 0;
      let cz = 0;
      let c = 0;
      for (let k = 0; k < n; k++) {
        const i = w.qbuf[k];
        if (!e.s.alive[i]) continue;
        cx += e.x[i];
        cz += e.z[i];
        c++;
      }
      let dx = c ? p.x - cx / c : Math.sin(p.facing);
      let dz = c ? p.z - cz / c : Math.cos(p.facing);
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      w.fx.spell('shadow_step', p.x, p.y, p.z, 4, 0x26c6da);
      const nx = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, p.x + dx * 8));
      const nz = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, p.z + dz * 8));
      w.terrain.pushOut(nx, nz, 0.6, tmp);
      p.x = p.px = tmp.x;
      p.z = p.pz = tmp.z;
      p.y = p.py = w.terrain.height(tmp.x, tmp.z);
      p.iframes = Math.max(p.iframes, 0.6);
      w.fx.spell('shadow_step_end', p.x, p.y, p.z, 4, 0x26c6da);
      break;
    }
    case 'consecrate': {
      // Ezra: cura 10% da vida máxima
      const max = p.stats.get('maxHp');
      p.hp = Math.min(max, p.hp + max * 0.1);
      w.fx.sfx('heal');
      break;
    }
    case 'thorn_waltz':
      // Duda: espiral de espinhos (dano 2× o de um espinho comum)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + p.facing;
        const pi = spawnProj(w, 0, PK_STRAIGHT, p.x, p.y + 1.1, p.z, Math.sin(a), Math.cos(a), 18, 44 * p.stats.get('damage'), 1.1, 0.5, 3, 7, 0xff4fa3, 0, 0.1, 3);
        if (pi >= 0) w.proj.art[pi] = VFX.THORN;
      }
      break;
  }
  if (frozen >= 15) w.fx.toast(`Inverno Súbito: ${frozen} congelados!`, 'good');
  return true;
}

/** Congelamento automático (opção): dispara quando a horda aperta ou a vida está baixa (Coração Glacial). */
export function updateAutoFreeze(w: World): void {
  if (w.abilityCd > 0) return;
  const p = w.player;
  const lowHp = w.glacialHeart && p.hp < p.stats.get('maxHp') * 0.35;
  if (!w.autoFreeze && !lowHp) return;
  const e = w.enemies;
  const n = w.queryEnemies(p.x, p.z, FREEZE.autoRange + 3.5);
  let c = 0;
  for (let k = 0; k < n; k++) {
    const i = w.qbuf[k];
    if (e.s.alive[i] && e.frozenT[i] <= 0 && Math.hypot(e.x[i] - p.x, e.z[i] - p.z) < FREEZE.autoRange) c++;
  }
  if (lowHp || c >= FREEZE.autoCount) useFreeze(w);
}

/**
 * Estilhaçar: chamado ao matar um inimigo congelado (antes de liberar o slot).
 * Explosão adiada (não aninha consultas espaciais) + efeitos de herói e itens.
 */
export function onShatter(w: World, i: number): void {
  const e = w.enemies;
  const x = e.x[i];
  const z = e.z[i];
  w.shatters++;
  const p = w.player;
  const ab = p.char.ability.id;
  let dmg = e.maxHp[i] * FREEZE.shatterPct;
  if (ab === 'funeral_pyre') dmg *= 1.4; // Mira: estilhaço em brasa
  w.deferBlast(x, z, FREEZE.shatterRadius, dmg, 3, 7, ab === 'funeral_pyre' ? 0xff8a50 : 0xb3e5fc);
  w.fx.burst(x, e.y[i] + 0.8, z, 0xe1f5fe, 14, 7);
  if (ab === 'soul_harvest') {
    // Morgana: o estilhaço puxa as almas (XP) em volta
    const g = w.pickups;
    for (let k = 0; k < g.s.count; k++) if (g.s.alive[k] && g.type[k] === PU_XP && Math.hypot(g.x[k] - x, g.z[k] - z) < 9) g.attract[k] = 1;
  }
  w.onShatterItems(x, z);
}
