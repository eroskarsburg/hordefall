import { VFX } from '../content/vfx';
import { blastAround, hitEnemy, hitReady, spawnArea, spawnProj } from './combat';
import { abilityCdMult } from './items';
import { AR_BLAST, AR_POOL, PK_STRAIGHT, PU_XP } from './stores';
import { CAST_WINDUP } from './signature';
import { PLAY_HALF } from './terrain';
import type { World } from './world';

const tmp = { x: 0, z: 0 };
/** Slot de cooldown de acerto reservado para a relíquia/habilidades (as armas usam 0..5). */
export const ABILITY_SLOT = 7;

/** Habilidade ativa do herói (tecla F). Retorna true se foi usada. */
export function useAbility(w: World): boolean {
  const p = w.player;
  if (w.abilityCd > 0 || w.state !== 'playing') return false;
  const ab = p.char.ability;
  const D = p.stats.get('damage');
  w.abilityCd = ab.cooldown * abilityCdMult(w);
  w.abilityCdMax = w.abilityCd;
  w.abilityFlash = 0.6;
  w.fx.sfx('ability');
  w.castSeq++;
  // habilidades com preparação: o efeito sai junto com o quadro de impacto (signature.ts)
  const wind = CAST_WINDUP[ab.id];
  if (wind) {
    w.castT = wind;
    return true;
  }
  switch (ab.id) {
    case 'void_rune':
      blastAround(w, p.x, p.z, 9, 45 * D, 14, -1, 0, 0x7c4dff);
      w.fx.spell('void_rune', p.x, p.y, p.z, 9, 0x7c4dff);
      w.fx.burst(p.x, p.y + 1, p.z, 0xb388ff, 50, 12);
      w.fx.shake(0.7);
      break;
    case 'funeral_pyre': {
      const R = 13 * p.stats.get('area');
      const n = w.queryEnemies(p.x, p.z, R + 3.5);
      const e = w.enemies;
      for (let k = 0; k < n; k++) {
        const i = w.qbuf[k];
        if (!e.s.alive[i] || Math.hypot(e.x[i] - p.x, e.z[i] - p.z) > R + e.radius[i]) continue;
        hitEnemy(w, i, 20 * D, ABILITY_SLOT, 4, p.x, p.z, 0, 18 * D);
      }
      spawnArea(w, AR_BLAST, p.x, p.z, R, 0.5, 0, 0, -1, 0xff6d00);
      w.fx.spell('funeral_pyre', p.x, p.y, p.z, R, 0xff6d00);
      w.fx.burst(p.x, p.y + 1, p.z, 0xff9100, 60, 14);
      w.fx.shake(0.6);
      break;
    }
    case 'iron_wall':
      p.iframes = Math.max(p.iframes, 3);
      w.wallT = 3;
      blastAround(w, p.x, p.z, 7, 20 * D, 25, -1, 0, 0xffcc80);
      w.fx.spell('iron_wall', p.x, p.y, p.z, 7, 0xffcc80);
      w.fx.shake(0.8);
      break;
    case 'shadow_step': {
      let dx = p.vx;
      let dz = p.vz;
      if (Math.hypot(dx, dz) < 0.5) {
        dx = Math.sin(p.facing);
        dz = Math.cos(p.facing);
      }
      const l = Math.hypot(dx, dz) || 1;
      blastAround(w, p.x, p.z, 5, 35 * D, 8, -1, 0, 0x26c6da);
      w.fx.spell('shadow_step', p.x, p.y, p.z, 5, 0x26c6da);
      const nx = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, p.x + (dx / l) * 12));
      const nz = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, p.z + (dz / l) * 12));
      w.terrain.pushOut(nx, nz, 0.6, tmp);
      p.x = p.px = tmp.x;
      p.z = p.pz = tmp.z;
      p.y = p.py = w.terrain.height(tmp.x, tmp.z);
      p.iframes = Math.max(p.iframes, 0.8);
      w.fx.spell('shadow_step_end', p.x, p.y, p.z, 5, 0x26c6da);
      break;
    }
    case 'consecrate': {
      const max = p.stats.get('maxHp');
      p.hp = Math.min(max, p.hp + max * 0.3);
      spawnArea(w, AR_POOL, p.x, p.z, 8 * p.stats.get('area'), 6, 0, 14 * D, -1, 0xffe082, { slow: 0.4, art: VFX.HOLY });
      w.fx.spell('consecrate', p.x, p.y, p.z, 8 * p.stats.get('area'), 0xffe082);
      w.fx.sfx('heal');
      break;
    }
    case 'soul_harvest': {
      const g = w.pickups;
      for (let k = 0; k < g.s.count; k++) if (g.s.alive[k] && g.type[k] === PU_XP) g.attract[k] = 1;
      const R = 10;
      const n = w.queryEnemies(p.x, p.z, R + 3.5);
      const e = w.enemies;
      let healed = 0;
      const max = p.stats.get('maxHp');
      for (let k = 0; k < n; k++) {
        const i = w.qbuf[k];
        if (!e.s.alive[i] || Math.hypot(e.x[i] - p.x, e.z[i] - p.z) > R + e.radius[i]) continue;
        w.fx.lightning(e.x[i], e.y[i] + 1, e.z[i], p.x, p.y + 1.2, p.z, 0x9575cd);
        hitEnemy(w, i, 30 * D, ABILITY_SLOT, 0, p.x, p.z);
        healed += 1.5;
      }
      p.hp = Math.min(max, p.hp + Math.min(healed, max * 0.25));
      w.fx.spell('soul_harvest', p.x, p.y, p.z, R, 0x9575cd);
      break;
    }
    case 'thorn_waltz': {
      // duas coroas de 16 espinhos, a segunda defasada meio passo
      for (let ring = 0; ring < 2; ring++) {
        for (let k = 0; k < 16; k++) {
          const a = ((k + ring * 0.5) / 16) * Math.PI * 2 + p.facing;
          const pi = spawnProj(w, 0, PK_STRAIGHT, p.x, p.y + 1.1, p.z, Math.sin(a), Math.cos(a), 20 - ring * 6, 22 * D, 1.1, 0.5, 3, ABILITY_SLOT, 0xff4fa3, 0, 0.1, 3);
          if (pi >= 0) w.proj.art[pi] = VFX.THORN;
        }
      }
      p.iframes = Math.max(p.iframes, 0.6);
      w.fx.spell('thorn_waltz', p.x, p.y, p.z, 8, 0xff4fa3);
      w.fx.shake(0.4);
      break;
    }
  }
  return true;
}

/** Relíquia da Lys: o dash corta quem estiver no caminho. */
export function silverDagger(w: World): void {
  const p = w.player;
  const e = w.enemies;
  const n = w.queryEnemies(p.x, p.z, 1.8 + 3.5);
  const D = p.stats.get('damage');
  for (let k = 0; k < n; k++) {
    const i = w.qbuf[k];
    if (!e.s.alive[i] || Math.hypot(e.x[i] - p.x, e.z[i] - p.z) > 1.8 + e.radius[i]) continue;
    if (!hitReady(w, i, ABILITY_SLOT, 0.4)) continue;
    hitEnemy(w, i, 18 * D, ABILITY_SLOT, 3, p.x, p.z, 0.15);
    w.fx.spell('silver_dagger', e.x[i], e.y[i], e.z[i], 1, 0xe0e0e0);
  }
}
