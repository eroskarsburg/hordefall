import { ENEMY_INDEX } from '../content/enemies';
import { spawnArea, spawnEnemy, spawnEnemyShot } from './combat';
import { AR_TELEGRAPH } from './stores';
import type { World } from './world';

export interface BossState {
  idx: number;
  kind: 'miniboss' | 'boss';
  atkT: number;
  pattern: number;
  windup: number;
  phase: number;
}

const TAU = Math.PI * 2;

/** Padrões de ataque telegrafados dos chefes (fases a 66% e 33% de vida). */
export function updateBosses(w: World, dt: number): void {
  const e = w.enemies;
  const p = w.player;
  for (const b of w.bosses) {
    const i = b.idx;
    if (!e.s.alive[i]) continue;
    const ratio = e.hp[i] / e.maxHp[i];
    const phase = ratio < 0.33 ? 2 : ratio < 0.66 ? 1 : 0;
    if (phase > b.phase) {
      b.phase = phase;
      w.fx.toast(b.kind === 'boss' ? 'O Colosso enfurece!' : 'O Guardião acelera!', 'boss');
      w.fx.sfx('boss');
      e.speed[i] *= 1.12;
    }

    if (b.windup > 0) {
      b.windup -= dt;
      e.flash[i] = Math.sin(b.windup * 30) > 0 ? 0.05 : 0;
      e.slowT[i] = 0.1;
      e.slowAmt[i] = 0.9;
      if (b.windup <= 0) {
        const dx = p.x - e.x[i];
        const dz = p.z - e.z[i];
        const l = Math.hypot(dx, dz) || 1;
        const sp = b.kind === 'boss' ? 30 : 24;
        e.dvx[i] = (dx / l) * sp;
        e.dvz[i] = (dz / l) * sp;
        e.dashT[i] = Math.min(1.1, l / sp + 0.25);
        e.slowAmt[i] = 0;
      }
      continue;
    }

    b.atkT -= dt * (1 + phase * 0.4);
    if (b.atkT > 0) continue;
    b.atkT = b.kind === 'boss' ? 2.4 : 3;
    const patterns = b.kind === 'boss' ? 4 : 3;
    const pat = b.pattern++ % patterns;
    const dmg = e.dmg[i];

    if (pat === 0) {
      // Pancadas: círculos no chão onde o jogador está (e ao redor nas fases altas).
      const n = 1 + phase * 3;
      for (let k = 0; k < n; k++) {
        const a = (k / Math.max(1, n - 1)) * TAU;
        const d = k === 0 ? 0 : 6;
        spawnArea(w, AR_TELEGRAPH, p.x + Math.sin(a) * d + p.vx * 0.4, p.z + Math.cos(a) * d + p.vz * 0.4, 4.5, 0.2, 1.1, dmg * 1.2, -1, 0xff1744);
      }
      w.fx.sfx('warn');
    } else if (pat === 1) {
      // Nova radial de projéteis.
      const n = 14 + phase * 8;
      const off = w.rng.range(0, TAU);
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * TAU;
        spawnEnemyShot(w, e.x[i], e.y[i] + 1.5, e.z[i], Math.sin(a), Math.cos(a), 11 + phase * 2, dmg * 0.6);
      }
      w.fx.sfx('shoot');
    } else if (pat === 2) {
      // Investida telegrafada.
      b.windup = 0.7;
      w.fx.sfx('warn');
    } else {
      // Invocação de lacaios.
      const n = 8 + phase * 4;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU;
        spawnEnemy(w, ENEMY_INDEX[k % 2 ? 'runner' : 'grunt'], e.x[i] + Math.sin(a) * 5, e.z[i] + Math.cos(a) * 5);
      }
      w.fx.burst(e.x[i], e.y[i] + 2, e.z[i], 0x7c4dff, 30, 8);
    }
  }
}
