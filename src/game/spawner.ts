import { weightedIndex } from '../core/rng';
import { ENEMIES, ENEMY_INDEX } from '../content/enemies';
import { BOSS_TIME, EVENTS, REAPER_TIME, segmentAt } from '../content/waves';
import type { WaveEvent } from '../content/types';
import { spawnArea, spawnEnemy } from './combat';
import { AR_TELEGRAPH, ENEMY_CAP } from './stores';
import { PLAY_HALF } from './terrain';
import type { World } from './world';

const tmp = { x: 0, z: 0 };

/** Ondas por tempo, eventos programados e diretor de dificuldade. */
export class Spawner {
  acc = 0;
  eventIdx = 0;
  director = 1;
  private directorT = 0;
  meteors = 0;
  private meteorT = 0;
  private endlessT = 30;
  private reaperSent = false;
  /** Para testes/performance: força N inimigos simultâneos. */
  stressTarget = 0;

  update(w: World, dt: number): void {
    const t = w.time;
    while (this.eventIdx < EVENTS.length && t >= EVENTS[this.eventIdx].at) this.runEvent(w, EVENTS[this.eventIdx++]);

    if (w.endless) {
      this.endlessT -= dt;
      if (this.endlessT <= 0) {
        this.endlessT = 40;
        const pool = ['abomination', 'bone_archer', 'bloated', 'cultist', 'crawler', 'werewolf', 'shade', 'hellhound'];
        this.runEvent(w, { at: t, type: 'elite', enemy: w.rng.pick(pool), count: 2, message: 'Elites do vazio!' });
        this.runEvent(w, { at: t, type: 'ring', enemy: w.rng.pick(pool), count: 30, message: '' });
        if (w.rng.next() < 0.35) this.runEvent(w, { at: t, type: 'bloodmoon', duration: 40, message: 'A lua sangra outra vez…' });
      }
      if (!this.reaperSent && t >= REAPER_TIME) {
        this.reaperSent = true;
        this.runEvent(w, { at: t, type: 'villain', enemy: 'reaper', message: 'O CEIFADOR VEIO BUSCAR VOCÊ.' });
      }
    }

    // Diretor: alivia quando o jogador está mal, aperta quando sobra.
    this.directorT -= dt;
    if (this.directorT <= 0) {
      this.directorT = 1;
      const p = w.player;
      const ratio = p.hp / p.stats.get('maxHp');
      const seg = segmentAt(t / 60);
      let target = 1;
      if (ratio < 0.3) target = 0.6;
      else if (ratio > 0.8 && w.enemies.s.aliveCount < seg.maxAlive * 0.6) target = 1.4;
      this.director += (target - this.director) * 0.25;
    }

    this.updateMeteors(w, dt);

    const seg = segmentAt(t / 60);
    let rate = seg.rate * this.director * (1 + w.curse * 0.15) * (w.bloodMoon > 0 ? 1.4 : 1);
    if (w.endless) rate *= 1 + (t - BOSS_TIME) / 120;
    if (w.bosses.length > 0) rate *= 0.55;
    let maxAlive = Math.min(ENEMY_CAP - 80, Math.floor(seg.maxAlive * (1 + w.curse * 0.1)));
    if (this.stressTarget > 0) {
      maxAlive = Math.min(ENEMY_CAP - 80, this.stressTarget);
      rate = 400;
    }
    this.acc += rate * dt;
    const weights = seg.mix.map((m) => m.w);
    while (this.acc >= 1) {
      this.acc -= 1;
      if (w.enemies.s.aliveCount >= maxAlive) {
        this.acc = 0;
        break;
      }
      const m = seg.mix[weightedIndex(weights, w.rng.next())];
      const [x, z] = this.ringPos(w, 34, 44);
      spawnEnemy(w, ENEMY_INDEX[m.id], x, z);
    }
  }

  ringPos(w: World, dmin: number, dmax: number, angle?: number): [number, number] {
    const p = w.player;
    const a = angle ?? w.rng.range(0, Math.PI * 2);
    const d = w.rng.range(dmin, dmax);
    let x = p.x + Math.sin(a) * d;
    let z = p.z + Math.cos(a) * d;
    x = Math.max(-PLAY_HALF + 1, Math.min(PLAY_HALF - 1, x));
    z = Math.max(-PLAY_HALF + 1, Math.min(PLAY_HALF - 1, z));
    w.terrain.pushOut(x, z, 1.2, tmp);
    return [tmp.x, tmp.z];
  }

  runEvent(w: World, ev: WaveEvent): void {
    const loud = ev.type === 'boss' || ev.type === 'miniboss' || ev.type === 'villain' || ev.type === 'bloodmoon';
    if (ev.message) w.fx.toast(ev.message, loud ? 'boss' : 'warn');
    const count = ev.count ?? 1;
    const idx = ev.enemy ? ENEMY_INDEX[ev.enemy] : -1;
    const p = w.player;
    switch (ev.type) {
      case 'villain': {
        const [x, z] = this.ringPos(w, 30, 36);
        this.spawnVillain(w, idx, x, z);
        break;
      }
      case 'bloodmoon':
        w.bloodMoon = Math.max(w.bloodMoon, ev.duration ?? 60);
        w.fx.sfx('bell');
        break;
      case 'fog':
        w.fogT = Math.max(w.fogT, ev.duration ?? 45);
        break;
      case 'graves': {
        const graves = w.terrain.gravesNear(p.x, p.z, 45, count);
        for (const g of graves) {
          const a = w.rng.range(0, Math.PI * 2);
          const x = g.x + Math.sin(a) * (g.r + 1);
          const z = g.z + Math.cos(a) * (g.r + 1);
          spawnEnemy(w, idx, x, z);
          w.fx.burst(x, w.terrain.height(x, z) + 0.3, z, 0x4e342e, 6, 4);
        }
        for (let k = graves.length; k < count; k++) {
          const [x, z] = this.ringPos(w, 18, 30);
          spawnEnemy(w, idx, x, z);
        }
        w.fx.sfx('bell');
        break;
      }
      case 'swarm': {
        const a0 = w.rng.range(0, Math.PI * 2);
        for (let k = 0; k < count; k++) {
          const a = a0 + (k % 2) * Math.PI + w.rng.range(-0.5, 0.5);
          const [x, z] = this.ringPos(w, 32, 42, a);
          spawnEnemy(w, idx, x, z);
        }
        break;
      }
      case 'ring':
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2;
          const x = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, p.x + Math.sin(a) * 26));
          const z = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, p.z + Math.cos(a) * 26));
          spawnEnemy(w, idx, x, z);
        }
        break;
      case 'rush': {
        const a = w.rng.range(0, Math.PI * 2);
        for (let k = 0; k < count; k++) {
          const [x, z] = this.ringPos(w, 38, 46, a + w.rng.range(-0.35, 0.35));
          spawnEnemy(w, idx, x, z);
        }
        break;
      }
      case 'elite':
        for (let k = 0; k < count; k++) {
          const [x, z] = this.ringPos(w, 28, 34);
          spawnEnemy(w, idx, x, z, true);
        }
        break;
      case 'meteors':
        this.meteors += count;
        this.meteorT = 0;
        break;
      case 'miniboss':
      case 'boss': {
        const [x, z] = this.ringPos(w, 26, 30);
        this.spawnVillain(w, idx, x, z);
        break;
      }
    }
  }

  spawnVillain(w: World, idx: number, x: number, z: number): number {
    const i = spawnEnemy(w, idx, x, z);
    const b = ENEMIES[idx].behavior;
    if (i >= 0) w.addBoss(i, b === 'boss' ? 'boss' : b === 'miniboss' ? 'miniboss' : 'villain');
    w.fx.sfx('boss');
    w.fx.shake(1);
    return i;
  }

  private updateMeteors(w: World, dt: number): void {
    if (this.meteors <= 0) return;
    this.meteorT -= dt;
    if (this.meteorT > 0) return;
    this.meteorT = 0.45;
    this.meteors--;
    const p = w.player;
    const a = w.rng.range(0, Math.PI * 2);
    const d = w.rng.next() < 0.35 ? 0 : w.rng.range(3, 14);
    const x = p.x + Math.sin(a) * d + p.vx * 0.6;
    const z = p.z + Math.cos(a) * d + p.vz * 0.6;
    const dmg = 14 * (1 + w.time / 600);
    spawnArea(w, AR_TELEGRAPH, x, z, 3.6, 0.2, 1.4, dmg, -1, 0xff3d00, { hurtsEnemies: true });
  }
}
