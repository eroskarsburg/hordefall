import { VFX } from '../content/vfx';
import { ENEMIES, ENEMY_INDEX } from '../content/enemies';
import { spawnArea, spawnEnemy, spawnEnemyShot } from './combat';
import { AR_TELEGRAPH } from './stores';
import { PLAY_HALF } from './terrain';
import type { World } from './world';

export type BossKind = 'miniboss' | 'boss' | 'villain';

export interface BossState {
  idx: number;
  kind: BossKind;
  atkT: number;
  pattern: number;
  windup: number;
  phase: number;
}

const TAU = Math.PI * 2;

// Padrões: 0 pancada · 1 nova radial · 2 investida · 3 invocação · 4 teleporte · 5 espiral dupla · 6 chuva de pancadas
const P_SLAM = 0;
const P_NOVA = 1;
const P_CHARGE = 2;
const P_SUMMON = 3;
const P_BLINK = 4;
const P_SPIRAL = 5;
const P_SCATTER = 6;

interface BossKit {
  patterns: number[];
  summon: string[];
  cooldown: number;
  chargeSpeed: number;
}

const KITS: Record<string, BossKit> = {
  gravedigger: { patterns: [P_SLAM, P_CHARGE, P_SUMMON, P_NOVA], summon: ['skeleton', 'ghoul'], cooldown: 3, chargeSpeed: 24 },
  devourer: { patterns: [P_SLAM, P_NOVA, P_CHARGE, P_SUMMON, P_SPIRAL], summon: ['ghoul', 'skeleton', 'shade'], cooldown: 2.4, chargeSpeed: 30 },
  butcher: { patterns: [P_CHARGE, P_SLAM, P_CHARGE, P_NOVA], summon: ['ghoul'], cooldown: 2.6, chargeSpeed: 28 },
  bride: { patterns: [P_BLINK, P_NOVA, P_SUMMON, P_SPIRAL], summon: ['wraith'], cooldown: 2.6, chargeSpeed: 22 },
  witch: { patterns: [P_SCATTER, P_SUMMON, P_NOVA, P_SCATTER], summon: ['rat', 'spider'], cooldown: 2.8, chargeSpeed: 20 },
  reaper: { patterns: [P_BLINK, P_SLAM, P_CHARGE, P_SPIRAL, P_SCATTER], summon: ['shade'], cooldown: 2.2, chargeSpeed: 32 },
  crowned_reaper: { patterns: [P_BLINK, P_SLAM, P_SPIRAL, P_SUMMON, P_CHARGE, P_NOVA, P_SCATTER], summon: ['shade', 'wraith', 'ember_wraith'], cooldown: 2, chargeSpeed: 34 },
  // Ato II
  ash_knight: { patterns: [P_CHARGE, P_SLAM, P_SCATTER, P_CHARGE, P_SUMMON], summon: ['husk', 'magma_hound'], cooldown: 2.6, chargeSpeed: 30 },
  flayed_lord: { patterns: [P_CHARGE, P_CHARGE, P_SLAM, P_NOVA], summon: ['flayed'], cooldown: 2.4, chargeSpeed: 30 },
  cinder_witch: { patterns: [P_SCATTER, P_SPIRAL, P_SUMMON, P_BLINK], summon: ['ember_wraith', 'ash_spider'], cooldown: 2.5, chargeSpeed: 22 },
  ash_mother: { patterns: [P_SCATTER, P_SUMMON, P_SPIRAL, P_BLINK, P_SLAM, P_NOVA], summon: ['husk', 'ember_wraith', 'horned_demon'], cooldown: 2.1, chargeSpeed: 30 },
};

const kitFor = (id: string): BossKit => KITS[id] ?? KITS.gravedigger;
const clamp = (v: number) => Math.max(-PLAY_HALF, Math.min(PLAY_HALF, v));

/** Padrões de ataque telegrafados dos chefes e vilões (fases a 66% e 33% de vida). */
export function updateBosses(w: World, dt: number): void {
  const e = w.enemies;
  const p = w.player;
  for (const b of w.bosses) {
    const i = b.idx;
    if (!e.s.alive[i]) continue;
    const def = ENEMIES[e.type[i]];
    const kit = kitFor(def.id);
    const ratio = e.hp[i] / e.maxHp[i];
    const phase = ratio < 0.33 ? 2 : ratio < 0.66 ? 1 : 0;
    if (phase > b.phase) {
      b.phase = phase;
      w.fx.toast(`${def.name} enfurece!`, 'boss');
      w.fx.sfx('boss');
      e.speed[i] *= 1.12;
      // chefe final: a cada fase, fica protegido até o jogador tomar os altares da arena
      if (b.kind === 'boss' && w.arena) w.wardBoss(i);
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
        const sp = kit.chargeSpeed;
        e.dvx[i] = (dx / l) * sp;
        e.dvz[i] = (dz / l) * sp;
        e.dashT[i] = Math.min(1.1, l / sp + 0.25);
        e.slowAmt[i] = 0;
      }
      continue;
    }

    // Vilões só atacam quando o jogador está por perto.
    const dist = Math.hypot(p.x - e.x[i], p.z - e.z[i]);
    if (dist > 60) continue;

    b.atkT -= dt * (1 + phase * 0.4);
    if (b.atkT > 0) continue;
    b.atkT = kit.cooldown;
    const pat = kit.patterns[b.pattern++ % kit.patterns.length];
    const dmg = e.dmg[i];

    switch (pat) {
      case P_SLAM: {
        const n = 1 + phase * 3;
        const r = def.id === 'reaper' ? 6 : 4.5;
        for (let k = 0; k < n; k++) {
          const a = (k / Math.max(1, n - 1)) * TAU;
          const d = k === 0 ? 0 : 6;
          spawnArea(w, AR_TELEGRAPH, p.x + Math.sin(a) * d + p.vx * 0.4, p.z + Math.cos(a) * d + p.vz * 0.4, r, 0.2, 1.1, dmg * 1.2, -1, def.glow ?? 0xff1744, { art: VFX.BOSS_SLAM });
        }
        w.fx.sfx('warn');
        break;
      }
      case P_NOVA: {
        const n = 14 + phase * 8;
        const off = w.rng.range(0, TAU);
        for (let k = 0; k < n; k++) {
          const a = off + (k / n) * TAU;
          spawnEnemyShot(w, e.x[i], e.y[i] + 1.5, e.z[i], Math.sin(a), Math.cos(a), 11 + phase * 2, dmg * 0.6, def.glow, VFX.BOSS_SHOT);
        }
        w.fx.sfx('shoot');
        break;
      }
      case P_CHARGE:
        b.windup = 0.7;
        w.fx.sfx('growl');
        break;
      case P_SUMMON: {
        const n = 6 + phase * 4;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU;
          const id = kit.summon[k % kit.summon.length];
          spawnEnemy(w, ENEMY_INDEX[id], e.x[i] + Math.sin(a) * 5, e.z[i] + Math.cos(a) * 5);
        }
        w.fx.burst(e.x[i], e.y[i] + 2, e.z[i], def.glow ?? 0x7c4dff, 30, 8);
        w.fx.sfx('bell');
        break;
      }
      case P_BLINK: {
        w.fx.burst(e.x[i], e.y[i] + 2, e.z[i], def.glow ?? 0xffffff, 24, 7);
        const a = Math.atan2(-p.vx, -p.vz) + w.rng.range(-0.6, 0.6);
        const nx = clamp(p.x + Math.sin(a) * 7);
        const nz = clamp(p.z + Math.cos(a) * 7);
        e.x[i] = e.px[i] = nx;
        e.z[i] = e.pz[i] = nz;
        e.y[i] = e.py[i] = w.terrain.height(nx, nz);
        w.fx.burst(nx, e.y[i] + 2, nz, def.glow ?? 0xffffff, 24, 7);
        w.fx.sfx('blink');
        b.atkT = 0.9; // emenda logo outro ataque
        break;
      }
      case P_SPIRAL: {
        const n = 10 + phase * 4;
        const off = w.rng.range(0, TAU);
        for (let ring = 0; ring < 3; ring++) {
          for (let k = 0; k < n; k++) {
            const a = off + (k / n) * TAU + ring * 0.2;
            spawnEnemyShot(w, e.x[i], e.y[i] + 1.5, e.z[i], Math.sin(a), Math.cos(a), 6 + ring * 3, dmg * 0.5, def.glow, VFX.BOSS_SHOT);
          }
        }
        w.fx.sfx('shoot');
        break;
      }
      case P_SCATTER: {
        const n = 6 + phase * 3;
        for (let k = 0; k < n; k++) {
          const a = w.rng.range(0, TAU);
          const d = k === 0 ? 0 : w.rng.range(3, 11);
          spawnArea(w, AR_TELEGRAPH, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 3.2, 0.2, 1.0 + k * 0.08, dmg, -1, def.glow ?? 0x76ff03, { art: VFX.BOSS_SLAM });
        }
        w.fx.sfx('warn');
        break;
      }
    }
  }
}
