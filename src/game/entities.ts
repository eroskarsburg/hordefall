import { ENEMIES } from '../content/enemies';
import { blastAround, damagePlayer, hitEnemy, hitReady, spawnPickup } from './combat';
import { PLAYER_RADIUS } from './player';
import {
  AR_BLAST, AR_MINE, AR_POOL, AR_STRIKE, AR_TELEGRAPH, AREA_SOURCE_NAMES, PK_BOOMERANG, PK_BOUNCE, PK_BUBBLE, PK_HOMING,
  PU_GOLD, PU_HEART, PU_MAGNET, PU_XP,
} from './stores';
import { dreamBurst } from './signature';
import { PLAY_HALF } from './terrain';
import { detonate } from './weapons';
import type { World } from './world';

const pbuf = new Int32Array(96);
const two = new Int32Array(2);
function lastTwo(a: number, b: number): Int32Array {
  two[0] = a;
  two[1] = b;
  return two;
}

export function updateProjectiles(w: World, dt: number): void {
  const pr = w.proj;
  const e = w.enemies;
  const pl = w.player;
  const t = w.terrain;

  for (let i = 0; i < pr.s.count; i++) {
    if (!pr.s.alive[i]) continue;
    pr.px[i] = pr.x[i];
    pr.py[i] = pr.y[i];
    pr.pz[i] = pr.z[i];
    pr.life[i] -= dt;
    pr.t[i] += dt;
    if (pr.life[i] <= 0) {
      pr.s.release(i);
      continue;
    }

    const kind = pr.kind[i];
    if (kind === PK_HOMING || kind === PK_BOUNCE || kind === PK_BUBBLE) {
      const tg = pr.target[i];
      if (tg >= 0 && e.s.alive[tg]) {
        let dx = e.x[tg] - pr.x[i];
        let dz = e.z[tg] - pr.z[i];
        const l = Math.hypot(dx, dz) || 1;
        dx = (dx / l) * pr.speed[i];
        dz = (dz / l) * pr.speed[i];
        const k = Math.min(1, (kind === PK_BOUNCE ? 22 : kind === PK_BUBBLE ? 5 : 9) * dt);
        pr.vx[i] += (dx - pr.vx[i]) * k;
        pr.vz[i] += (dz - pr.vz[i]) * k;
      } else pr.target[i] = -1;
    } else if (kind === PK_BOOMERANG) {
      if (pr.t[i] > pr.aux[i]) {
        let dx = pl.x - pr.x[i];
        let dz = pl.z - pr.z[i];
        const l = Math.hypot(dx, dz) || 1;
        if (l < 1.3) {
          pr.s.release(i);
          continue;
        }
        const sp = pr.speed[i] * 1.25;
        dx = (dx / l) * sp;
        dz = (dz / l) * sp;
        const k = Math.min(1, 6 * dt);
        pr.vx[i] += (dx - pr.vx[i]) * k;
        pr.vz[i] += (dz - pr.vz[i]) * k;
      }
    }

    pr.x[i] += pr.vx[i] * dt;
    pr.z[i] += pr.vz[i] * dt;
    if (Math.abs(pr.x[i]) > PLAY_HALF + 6 || Math.abs(pr.z[i]) > PLAY_HALF + 6) {
      pr.s.release(i);
      continue;
    }
    const gh = t.height(pr.x[i], pr.z[i]);
    const targetY = gh + (pr.owner[i] === 0 ? 1.1 : 1);
    pr.y[i] += (targetY - pr.y[i]) * Math.min(1, 10 * dt);

    if (pr.owner[i] === 1) {
      const dx = pl.x - pr.x[i];
      const dz = pl.z - pr.z[i];
      const rr = pr.radius[i] + PLAYER_RADIUS;
      if (dx * dx + dz * dz < rr * rr && Math.abs(pl.y + 1 - pr.y[i]) < 1.8) {
        damagePlayer(w, pr.dmg[i], 'projétil inimigo');
        pr.s.release(i);
      }
      continue;
    }

    const rad = pr.radius[i];
    const n = w.hash.query(pr.x[i], pr.z[i], rad + 3.4, pbuf);
    for (let k = 0; k < n; k++) {
      const j = pbuf[k];
      if (!e.s.alive[j] || j === pr.last0[i] || j === pr.last1[i]) continue;
      const dx = e.x[j] - pr.x[i];
      const dz = e.z[j] - pr.z[i];
      const rr = rad + e.radius[j];
      if (dx * dx + dz * dz > rr * rr) continue;
      if (Math.abs(e.y[j] + 0.6 - pr.y[i]) > 1.6 + e.radius[j]) continue;
      if (kind === PK_BOOMERANG) {
        if (!hitReady(w, j, pr.slot[i], 0.35)) continue;
      } else {
        pr.last1[i] = pr.last0[i];
        pr.last0[i] = j;
      }
      if (kind === PK_BUBBLE) {
        // a bolha estoura no primeiro que encosta (visual = quantos sonhos saem)
        const bx = pr.x[i], by = pr.y[i], bz = pr.z[i], area = pr.aux[i], slot = pr.slot[i], times = pr.visual[i];
        const dmg = pr.dmg[i], crit = pr.crit[i], kb = pr.kb[i];
        pr.s.release(i);
        dreamBurst(w, bx, by, bz, dmg, area, slot, crit, kb, times);
        break;
      }
      hitEnemy(w, j, pr.dmg[i], pr.slot[i], pr.kb[i], pr.x[i] - pr.vx[i], pr.z[i] - pr.vz[i], pr.crit[i]);
      if (kind !== PK_BOOMERANG) {
        pr.pierce[i]--;
        if (pr.pierce[i] < 0) {
          pr.s.release(i);
          break;
        }
        if (kind === PK_HOMING) pr.target[i] = w.nearestExcludingOne(pr.x[i], pr.z[i], 14, j);
        else if (kind === PK_BOUNCE) {
          // quica: sai na hora na direção do próximo (e o seguinte da fila só vale no próximo tick)
          const nt = w.nearestExcluding(pr.x[i], pr.z[i], 14, lastTwo(pr.last0[i], pr.last1[i]), 2);
          pr.target[i] = nt;
          if (nt >= 0) {
            const l = Math.hypot(e.x[nt] - pr.x[i], e.z[nt] - pr.z[i]) || 1;
            pr.vx[i] = ((e.x[nt] - pr.x[i]) / l) * pr.speed[i];
            pr.vz[i] = ((e.z[nt] - pr.z[i]) / l) * pr.speed[i];
          }
          break;
        }
      }
    }
  }
}

export function updateAreas(w: World, dt: number): void {
  const a = w.areas;
  const e = w.enemies;
  const pl = w.player;
  for (let i = 0; i < a.s.count; i++) {
    if (!a.s.alive[i]) continue;
    const kind = a.kind[i];
    if (a.delay[i] > 0) {
      a.delay[i] -= dt;
      if (a.delay[i] > 0) continue;
      // fim do atraso
      if (kind === AR_STRIKE || kind === AR_TELEGRAPH) w.fx.areaFired(kind, a.art[i], a.slot[i], a.x[i], a.y[i], a.z[i], a.r[i], a.color[i]);
      if (kind === AR_STRIKE) {
        detonate(w, a.x[i], a.z[i], a.r[i], a.dmg[i], a.slot[i], a.crit[i], a.kb[i], a.color[i]);
        a.s.release(i);
        continue;
      }
      if (kind === AR_TELEGRAPH) {
        if (a.dmg[i] > 0) {
          const dx = pl.x - a.x[i];
          const dz = pl.z - a.z[i];
          const rr = a.r[i] + PLAYER_RADIUS * 0.5;
          if (dx * dx + dz * dz < rr * rr) damagePlayer(w, a.dmg[i], AREA_SOURCE_NAMES[a.src[i]] ?? 'golpe de vilão', a.src[i] === 0);
          if (a.hurtsEnemies[i]) blastAround(w, a.x[i], a.z[i], a.r[i], a.dmg[i] * 3, 4, -1, 0, a.color[i]);
          else w.fx.burst(a.x[i], a.y[i] + 0.3, a.z[i], a.color[i], 16, 9);
          w.fx.sfx('explode');
          w.fx.shake(0.35);
        }
        a.s.release(i);
        continue;
      }
    }

    a.life[i] -= dt;
    if (a.life[i] <= 0) {
      a.s.release(i);
      continue;
    }

    if (kind === AR_POOL) {
      a.tickT[i] -= dt;
      if (a.tickT[i] > 0) continue;
      a.tickT[i] = 0.4;
      const n = w.queryEnemies(a.x[i], a.z[i], a.r[i] + 3.5);
      const buf = w.qbuf;
      for (let k = 0; k < n; k++) {
        const j = buf[k];
        if (!e.s.alive[j]) continue;
        if (ENEMIES[e.type[j]].behavior === 'flyer') continue;
        const dx = e.x[j] - a.x[i];
        const dz = e.z[j] - a.z[i];
        const rr = a.r[i] + e.radius[j];
        if (dx * dx + dz * dz > rr * rr) continue;
        hitEnemy(w, j, a.dmg[i], a.slot[i], 0, a.x[i], a.z[i], a.crit[i], 0, a.slow[i]);
      }
    } else if (kind === AR_MINE) {
      const n = w.queryEnemies(a.x[i], a.z[i], 1.6 + 3.5);
      const buf = w.qbuf;
      for (let k = 0; k < n; k++) {
        const j = buf[k];
        if (!e.s.alive[j]) continue;
        const dx = e.x[j] - a.x[i];
        const dz = e.z[j] - a.z[i];
        const rr = 1.6 + e.radius[j];
        if (dx * dx + dz * dz > rr * rr) continue;
        detonate(w, a.x[i], a.z[i], a.r[i], a.dmg[i], a.slot[i], a.crit[i], a.kb[i], a.color[i]);
        a.s.release(i);
        break;
      }
    } else if (kind === AR_BLAST) {
      // só visual
    }
  }
}

export function updatePickups(w: World, dt: number): void {
  const g = w.pickups;
  const p = w.player;
  const magnet = p.stats.get('magnet');
  const m2 = magnet * magnet;
  const xpGain = p.stats.get('xpGain');
  for (let i = 0; i < g.s.count; i++) {
    if (!g.s.alive[i]) continue;
    g.px[i] = g.x[i];
    g.py[i] = g.y[i];
    g.pz[i] = g.z[i];
    g.age[i] += dt;
    const dx = p.x - g.x[i];
    const dz = p.z - g.z[i];
    const dy = p.y + 0.8 - g.y[i];
    const d2 = dx * dx + dz * dz;
    if (!g.attract[i] && d2 < m2) g.attract[i] = 1;
    if (!g.attract[i]) continue;
    const d = Math.sqrt(d2 + dy * dy) || 0.001;
    if (d < 1.1) {
      collect(w, i, xpGain);
      continue;
    }
    g.vel[i] = Math.min(70, g.vel[i] + 55 * dt);
    const step = Math.min(d, (g.vel[i] + 4) * dt);
    g.x[i] += (dx / d) * step;
    g.z[i] += (dz / d) * step;
    g.y[i] += (dy / d) * step;
  }

  // Fusão de gemas: muitas no chão viram uma grande longe do jogador.
  w.mergeT -= dt;
  if (w.mergeT <= 0) {
    w.mergeT = 1.5;
    if (g.s.aliveCount > 450) mergeFarGems(w);
  }
}

function collect(w: World, i: number, xpGain: number): void {
  const g = w.pickups;
  const p = w.player;
  const v = g.value[i];
  switch (g.type[i]) {
    case PU_XP:
      w.addXp(v * xpGain);
      w.gemCombo = Math.min(w.gemCombo + 1, 24);
      w.gemComboT = 0.6;
      w.fx.sfx('gem', w.gemCombo);
      break;
    case PU_GOLD:
      p.gold += v;
      w.maxGold = Math.max(w.maxGold, p.gold);
      w.fx.sfx('gold');
      break;
    case PU_HEART:
      p.hp = Math.min(p.stats.get('maxHp'), p.hp + p.stats.get('maxHp') * 0.2);
      w.fx.sfx('heal');
      break;
    case PU_MAGNET:
      for (let k = 0; k < g.s.count; k++) if (g.s.alive[k] && g.type[k] === PU_XP) g.attract[k] = 1;
      w.fx.toast('Ímã! Toda a XP vem até você.', 'good');
      w.fx.sfx('levelup');
      break;
  }
  g.s.release(i);
}

function mergeFarGems(w: World): void {
  const g = w.pickups;
  const p = w.player;
  let total = 0;
  let fx = 0;
  let fz = 0;
  let merged = 0;
  for (let i = 0; i < g.s.count; i++) {
    if (!g.s.alive[i] || g.type[i] !== PU_XP || g.attract[i]) continue;
    const dx = g.x[i] - p.x;
    const dz = g.z[i] - p.z;
    if (dx * dx + dz * dz < 45 * 45) continue;
    if (merged === 0) {
      fx = g.x[i];
      fz = g.z[i];
    }
    total += g.value[i];
    merged++;
    g.s.release(i);
  }
  if (merged > 0) spawnPickup(w, PU_XP, fx, fz, total);
}
