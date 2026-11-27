import { weightedIndex } from '../core/rng';
import { ENEMIES, ENEMY_INDEX } from '../content/enemies';
import { BOSS_TIME, EVENTS, segmentAt } from '../content/waves';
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
  /** Para testes/performance: força N inimigos simultâneos. */
  stressTarget = 0;

  update(w: World, dt: number): void {
    const t = w.time;
    while (this.eventIdx < EVENTS.length && t >= EVENTS[this.eventIdx].at) this.runEvent(w, EVENTS[this.eventIdx++]);

    if (w.endless) {
      this.endlessT -= dt;
      if (this.endlessT <= 0) {
        this.endlessT = 40;
        const pool = ['brute', 'spitter', 'bomber', 'summoner', 'splitter'];
        this.runEvent(w, { at: t, type: 'elite', enemy: w.rng.pick(pool), count: 2, message: 'Elites do vazio!' });
        this.runEvent(w, { at: t, type: 'ring', enemy: w.rng.pick(pool), count: 30, message: '' });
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
    let rate = seg.rate * this.director * (1 + w.curse * 0.15);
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
    if (ev.message) w.fx.toast(ev.message, ev.type === 'boss' || ev.type === 'miniboss' ? 'boss' : 'warn');
    const count = ev.count ?? 1;
    const idx = ev.enemy ? ENEMY_INDEX[ev.enemy] : -1;
    const p = w.player;
    switch (ev.type) {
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
        const i = spawnEnemy(w, idx, x, z);
        if (i >= 0) w.addBoss(i, ENEMIES[idx].behavior === 'boss' ? 'boss' : 'miniboss');
        w.fx.sfx('boss');
        w.fx.shake(1);
        break;
      }
    }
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
    spawnArea(w, AR_TELEGRAPH, x, z, 3.6, 0.2, 1.4, dmg, -1, 0xff9100, { hurtsEnemies: true });
  }
}
