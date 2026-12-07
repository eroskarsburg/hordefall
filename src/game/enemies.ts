import { VFX } from '../content/vfx';
import { AFFIXES, PLAYER, SPAWN, STILLNESS } from '../content/balance';
import { updateAffixes } from './scaling';
import { ENEMIES, ENEMY_INDEX, isBossLike } from '../content/enemies';
import { enemySpeedMult } from './items';
import { damagePlayer, hitEnemy, killEnemy, spawnArea, spawnEnemy, spawnEnemyShot } from './combat';
import { PLAYER_RADIUS } from './player';
import { AR_TELEGRAPH, ENEMY_CAP } from './stores';
import { PLAY_HALF } from './terrain';
import type { World } from './world';

const FLY_HEIGHT = 2.4;
const sepBuf = new Int32Array(24);
const tmp = { x: 0, z: 0 };
/** Velocidade desejada (comportamento) e quem anda neste tick, por índice de inimigo. */
const moveVx = new Float64Array(ENEMY_CAP);
const moveVz = new Float64Array(ENEMY_CAP);
const moving = new Uint8Array(ENEMY_CAP);
const BEHAVIOR_FLYER = ENEMIES.map((d) => d.behavior === 'flyer');

export function updateEnemies(w: World, dt: number): void {
  const e = w.enemies;
  const p = w.player;
  const t = w.terrain;
  const kbDecay = Math.exp(-7 * dt);
  // lua de sangue, Coroa do Eclipse e frenesi das Mãos da Cova aceleram a horda
  const globalSpeed = (w.bloodMoon > 0 ? 1.2 : 1) * enemySpeedMult(w) * (w.stillT >= STILLNESS.graceSec ? STILLNESS.frenzySpeed : 1);

  for (let i = 0; i < e.s.count; i++) {
    if (!e.s.alive[i]) continue;
    const def = ENEMIES[e.type[i]];
    e.px[i] = e.x[i];
    e.py[i] = e.y[i];
    e.pz[i] = e.z[i];
    e.flash[i] -= dt;
    e.atkT[i] -= dt;
    e.stateT[i] -= dt;
    if (e.buffT[i] > 0) e.buffT[i] -= dt;
    if (e.affix[i]) {
      updateAffixes(w, i, dt);
      if (!e.s.alive[i]) continue;
    }
    if (e.slowT[i] > 0) {
      e.slowT[i] -= dt;
      if (e.slowT[i] <= 0) e.slowAmt[i] = 0;
    }

    // Queimadura (dano a cada 0,5s, sem crítico).
    if (e.burnT[i] > 0) {
      e.burnT[i] -= dt;
      e.burnTick[i] -= dt;
      if (e.burnTick[i] <= 0) {
        e.burnTick[i] = 0.5;
        hitEnemy(w, i, e.burnDps[i] * 0.5, e.burnSlot[i], 0, e.x[i], e.z[i], 0, 0, 0, false);
        if (!e.s.alive[i]) continue;
      }
      if (e.burnT[i] <= 0) e.burnDps[i] = 0;
    }

    let dx = p.x - e.x[i];
    let dz = p.z - e.z[i];
    const dist = Math.hypot(dx, dz) || 0.001;
    dx /= dist;
    dz /= dist;

    // Inimigo muito para trás: reposiciona à frente do jogador.
    if (dist > SPAWN.leashDist && !isBossLike(def)) {
      const a = Math.atan2(p.vx, p.vz) + w.rng.range(-0.8, 0.8);
      const d = w.rng.range(36, 44);
      e.x[i] = e.px[i] = clamp(p.x + Math.sin(a) * d);
      e.z[i] = e.pz[i] = clamp(p.z + Math.cos(a) * d);
      continue;
    }

    let mvx = dx;
    let mvz = dz;
    let speedMul = 1;

    switch (def.behavior) {
      case 'ranged': {
        if (dist < 11) {
          mvx = -dx;
          mvz = -dz;
        } else if (dist < 18) {
          mvx = -dz * (e.phase[i] > Math.PI ? 1 : -1);
          mvz = dx * (e.phase[i] > Math.PI ? 1 : -1);
          speedMul = 0.6;
        }
        if (e.stateT[i] <= 0 && dist < 22) {
          e.stateT[i] = e.elite[i] ? 1.6 : 3.4;
          const shots = e.elite[i] ? 5 : 1;
          for (let k = 0; k < shots; k++) {
            const a = Math.atan2(dx, dz) + (k - (shots - 1) / 2) * 0.22;
            spawnEnemyShot(w, e.x[i], e.y[i] + 1, e.z[i], Math.sin(a), Math.cos(a), 10, e.dmg[i] * 0.6, def.glow ?? 0xff4fa0);
          }
        }
        break;
      }
      case 'charger': {
        if (e.state[i] === 0 && e.stateT[i] <= 0 && dist < 16 && dist > 3) {
          e.state[i] = 1;
          e.stateT[i] = e.elite[i] ? 0.45 : 0.65;
          w.fx.sfx('growl');
        }
        if (e.state[i] === 1) {
          speedMul = 0;
          e.flash[i] = Math.sin(e.stateT[i] * 40) > 0 ? 0.04 : 0;
          if (e.stateT[i] <= 0) {
            const sp = e.speed[i] * 3.4;
            e.dvx[i] = dx * sp;
            e.dvz[i] = dz * sp;
            e.dashT[i] = 0.5;
            e.state[i] = 0;
            e.stateT[i] = w.rng.range(3.2, 4.8);
          }
        }
        break;
      }
      case 'blinker': {
        if (e.stateT[i] <= 0 && dist > 7 && dist < 45) {
          e.stateT[i] = e.elite[i] ? 2.5 : w.rng.range(4, 6);
          w.fx.burst(e.x[i], e.y[i] + 1, e.z[i], def.glow ?? 0xff2a6d, 10, 5);
          const a = w.rng.range(0, Math.PI * 2);
          w.terrain.pushOut(clamp(p.x + Math.sin(a) * 4.5), clamp(p.z + Math.cos(a) * 4.5), e.radius[i], tmp);
          e.x[i] = e.px[i] = tmp.x;
          e.z[i] = e.pz[i] = tmp.z;
          e.y[i] = e.py[i] = t.height(tmp.x, tmp.z);
          e.atkT[i] = 0.35;
          w.fx.burst(tmp.x, e.y[i] + 1, tmp.z, def.glow ?? 0xff2a6d, 14, 6);
          w.fx.sfx('blink');
          continue;
        }
        break;
      }
      case 'bomber': {
        if (e.state[i] === 0 && dist < 3.4) {
          e.state[i] = 1;
          e.stateT[i] = 0.85;
          spawnArea(w, AR_TELEGRAPH, e.x[i], e.z[i], 3.6, 0.2, 0.85, 0, -1, 0xff5722, { art: VFX.SLAM });
          w.fx.sfx('warn');
        }
        if (e.state[i] === 1) {
          speedMul = 0;
          e.flash[i] = Math.sin(e.stateT[i] * 40) > 0 ? 0.05 : 0;
          if (e.stateT[i] <= 0) {
            explodeBomber(w, i);
            continue;
          }
        }
        break;
      }
      case 'flyer': {
        const s = Math.sin(w.time * 3 + e.phase[i]);
        mvx = dx + -dz * s * 0.6;
        mvz = dz + dx * s * 0.6;
        break;
      }
      case 'summoner': {
        if (dist < 15) {
          mvx = -dx;
          mvz = -dz;
          speedMul = 0.8;
        } else if (dist < 22) speedMul = 0;
        if (e.stateT[i] <= 0) {
          e.stateT[i] = e.elite[i] ? 3 : 6;
          const count = e.elite[i] ? 6 : 3;
          const sid = ENEMY_INDEX[def.summons ?? 'ghoul'];
          for (let k = 0; k < count; k++) {
            const a = w.rng.range(0, Math.PI * 2);
            spawnEnemy(w, sid, e.x[i] + Math.sin(a) * 2, e.z[i] + Math.cos(a) * 2);
          }
          w.fx.burst(e.x[i], e.y[i] + 1.5, e.z[i], def.color, 10, 5);
        }
        break;
      }
      default:
        break;
    }

    let vx: number;
    let vz: number;
    if (e.dashT[i] > 0) {
      e.dashT[i] -= dt;
      vx = e.dvx[i];
      vz = e.dvz[i];
    } else {
      const ml = Math.hypot(mvx, mvz) || 1;
      const sp = e.speed[i] * speedMul * (1 - e.slowAmt[i]) * globalSpeed * (e.buffT[i] > 0 ? AFFIXES.aura.speed : 1);
      vx = (mvx / ml) * sp;
      vz = (mvz / ml) * sp;
    }

    moveVx[i] = vx;
    moveVz[i] = vz;
    moving[i] = 1;
  }

  moveEnemies(w, dt, kbDecay);

  // Dano de contato (depois de todos andarem).
  for (let i = 0; i < e.s.count; i++) {
    if (!moving[i]) continue;
    moving[i] = 0;
    if (!e.s.alive[i] || e.atkT[i] > 0) continue;
    const def = ENEMIES[e.type[i]];
    const pdx = p.x - e.x[i];
    const pdz = p.z - e.z[i];
    const rr = e.radius[i] + PLAYER_RADIUS;
    if (pdx * pdx + pdz * pdz < rr * rr && Math.abs(p.y - e.y[i]) < 2 + e.radius[i]) {
      e.atkT[i] = 1;
      if (def.behavior === 'bomber') {
        explodeBomber(w, i);
        continue;
      }
      damagePlayer(w, e.dmg[i], def.name, e.elite[i] >= 1 || isBossLike(def));
    }
  }
}

/**
 * Movimento: separação, empurrão, escalada, obstáculos e altura. A separação usa as posições do
 * começo do tick (px/pz) dos vizinhos, então o resultado não depende da ordem dos inimigos
 * (a versão Godot faz este passo em C++ quando a extensão está disponível).
 */
function moveEnemies(w: World, dt: number, kbDecay: number): void {
  const e = w.enemies;
  const t = w.terrain;
  for (let i = 0; i < e.s.count; i++) {
    if (!moving[i] || !e.s.alive[i]) continue;
    const flyer = BEHAVIOR_FLYER[e.type[i]];
    let vx = moveVx[i];
    let vz = moveVz[i];
    const r = e.radius[i];
    const xi = e.x[i];
    const zi = e.z[i];
    const n = w.hash.query(xi, zi, r * 2 + 0.6, sepBuf);
    let sx = 0;
    let sz = 0;
    for (let k = 0; k < n; k++) {
      const j = sepBuf[k];
      if (j === i || !e.s.alive[j]) continue;
      const ox = xi - e.px[j];
      const oz = zi - e.pz[j];
      const min = r + e.radius[j];
      const d2 = ox * ox + oz * oz;
      if (d2 >= min * min || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / min;
      sx += (ox / d) * push;
      sz += (oz / d) * push;
    }
    vx += sx * 6 + e.kbx[i];
    vz += sz * 6 + e.kbz[i];
    e.kbx[i] *= kbDecay;
    e.kbz[i] *= kbDecay;

    let nx = xi + vx * dt;
    let nz = zi + vz * dt;
    // Inimigos escalam penhascos, mas devagar: subir num platô dá fôlego, não imunidade.
    if (!flyer) {
      const sl = Math.hypot(nx - xi, nz - zi);
      if (sl > 1e-5 && (t.height(nx, nz) - t.height(xi, zi)) / sl > 1.0) {
        nx = xi + (nx - xi) * PLAYER.enemyClimb;
        nz = zi + (nz - zi) * PLAYER.enemyClimb;
      }
      if (t.pushOut(nx, nz, r, tmp)) {
        nx = tmp.x;
        nz = tmp.z;
      }
    }
    e.x[i] = clamp(nx);
    e.z[i] = clamp(nz);
    const gh = t.height(e.x[i], e.z[i]);
    e.y[i] = flyer ? gh + FLY_HEIGHT + Math.sin(w.time * 2 + e.phase[i]) * 0.4 : gh;
    if (vx * vx + vz * vz > 0.05) e.facing[i] = Math.atan2(vx, vz);
  }
}

function explodeBomber(w: World, i: number): void {
  const e = w.enemies;
  const p = w.player;
  const x = e.x[i];
  const z = e.z[i];
  const r = e.elite[i] ? 6 : 3.6;
  if (Math.hypot(p.x - x, p.z - z) < r + PLAYER_RADIUS) damagePlayer(w, e.dmg[i], 'explosão de Cadáver Inchado');
  w.fx.burst(x, e.y[i] + 0.5, z, 0xa4c639, 28, 10);
  w.fx.sfx('explode');
  w.fx.shake(0.4);
  killEnemy(w, i, -1, true);
}

function clamp(v: number): number {
  return v < -PLAY_HALF ? -PLAY_HALF : v > PLAY_HALF ? PLAY_HALF : v;
}
