import { VFX } from '../content/vfx';
import { weightedIndex } from '../core/rng';
import { affixLabel, adaptiveFor } from './scaling';
import { ALTARS, BOSS_WARNING_SEC, CHAMPION, DIRECTOR, ENDLESS, PRESTIGE, RUN, SPAWN, STILLNESS, TTK_TARGET } from '../content/balance';
import { ENEMIES, ENEMY_INDEX } from '../content/enemies';
import { segmentAt } from '../content/waves';
import type { WaveEvent } from '../content/types';
import { spawnArea, spawnEnemy } from './combat';
import { AR_TELEGRAPH, AS_HANDS, AS_METEOR, ENEMY_CAP } from './stores';
import { PLAY_HALF } from './terrain';
import type { World } from './world';

const tmp = { x: 0, z: 0 };
const NO_EVENTS: WaveEvent[] = [];

/** Ondas por tempo, eventos programados do ato, diretor de dificuldade e Mãos da Cova. */
export class Spawner {
  acc = 0;
  eventIdx = 0;
  director = 1;
  private directorT = 0;
  meteors = 0;
  private meteorT = 0;
  private hauntAcc = 0;
  private hauntTier = 0;
  private warnedIdx = -1;
  private handsT = 0;
  private clearT = 0;
  /** Para testes/performance: força N inimigos simultâneos. */
  stressTarget = 0;

  update(w: World, dt: number): void {
    const t = w.time;
    // a arena final não tem eventos: é só o chefe (e uma horda rala)
    const events = w.arena ? NO_EVENTS : w.stageDef.events;
    while (this.eventIdx < events.length && t >= events[this.eventIdx].at) this.runEvent(w, events[this.eventIdx++]);

    // Aviso antecipado dos grandes inimigos: sino + mensagem alguns segundos antes.
    for (let k = this.eventIdx; k < events.length; k++) {
      const ev = events[k];
      if (ev.at - t > BOSS_WARNING_SEC) break;
      if (k <= this.warnedIdx) continue;
      if (ev.type === 'villain' || ev.type === 'miniboss' || ev.type === 'boss') {
        this.warnedIdx = k;
        w.bossWarning = BOSS_WARNING_SEC;
        w.fx.toast(ev.type === 'boss' ? 'O chão treme. Algo enorme se aproxima…' : 'Um sino distante toca. Algo vem atrás de você…', 'warn');
        w.fx.sfx('bell');
      } else if (ev.type === 'horde') {
        this.warnedIdx = k;
        w.fx.toast('O chão vibra… um enxame se aproxima.', 'warn');
        w.fx.sfx('bell');
      }
    }

    // Enxame Final: além da horda que acelera, assombrações em marcos (+1, +6, +12 min), cada
    // marco com mais delas e mais elites. Não param até o jogador cair (ou atravessar o portal).
    if (w.endless) {
      const es = w.endlessSec();
      let tier = 0;
      while (tier < RUN.hauntAtSec.length && es >= RUN.hauntAtSec[tier]) tier++;
      if (tier > this.hauntTier) {
        this.hauntTier = tier;
        w.fx.toast(tier === 1 ? 'As assombrações chegaram.' : tier === 2 ? 'As assombrações ficam mais fortes!' : 'ASSOMBRAÇÕES RUBRAS!', 'boss');
        w.fx.sfx('bell');
      }
      if (tier > 0) {
        this.hauntAcc += RUN.hauntRate[tier - 1] * dt;
        const ghost = ENEMY_INDEX[w.stage === 2 ? 'ember_wraith' : 'shade'];
        while (this.hauntAcc >= 1) {
          this.hauntAcc -= 1;
          const [x, z] = this.ringPos(w, SPAWN.ringMin * 0.8, SPAWN.ringMax * 0.8);
          spawnEnemy(w, ghost, x, z, w.rng.next() < RUN.hauntElite[tier - 1]);
        }
      }
    }

    // Diretor: alivia quando o jogador está mal; aperta quando o DPS dele passa da linha de poder.
    this.directorT -= dt;
    if (this.directorT <= 0) {
      this.directorT = 1;
      const p = w.player;
      const ratio = p.hp / p.stats.get('maxHp');
      const sat = w.enemies.s.aliveCount / Math.max(1, segmentAt(t / 60, w.stageDef.waves).maxAlive);
      let target = 1;
      if (ratio < DIRECTOR.lowHp) target = DIRECTOR.rateMin;
      this.clearT = sat < DIRECTOR.clearFrac ? this.clearT + 1 : 0;
      if (ratio < DIRECTOR.lowHp) target = DIRECTOR.rateMin;
      else if (t / 60 >= DIRECTOR.activeFromMin && this.clearT >= DIRECTOR.clearHoldSec && ratio > DIRECTOR.highHp && w.bosses.length === 0) {
        target = DIRECTOR.rateMax;
      }
      this.director += (target - this.director) * DIRECTOR.lerpPerSec;
    }

    this.updateMeteors(w, dt);
    this.updateHands(w, dt);

    const seg = segmentAt(t / 60, w.stageDef.waves);
    // Campeões (minichefes) periódicos: elite de 2 afixos com vida de minichefe
    if (CHAMPION.enabled && t >= w.championT && w.bosses.length === 0) {
      w.championT = t + CHAMPION.everySec;
      const mix = seg.mix;
      const heavy = mix.reduce((a, b) => (ENEMIES[ENEMY_INDEX[b.id]].hp > ENEMIES[ENEMY_INDEX[a.id]].hp ? b : a));
      const [cx, cz] = this.ringPos(w, 24, 30);
      const ci = spawnEnemy(w, ENEMY_INDEX[heavy.id], cx, cz, 2);
      if (ci >= 0) {
        w.fx.toast(`Um CAMPEÃO surgiu: ${ENEMIES[ENEMY_INDEX[heavy.id]].name} ${affixLabel(w.enemies.affix[ci])}`, 'boss');
        w.fx.sfx('bell');
      }
    }

    let rate = seg.rate * this.director * adaptiveFor(w, 'rate') * (1 + w.curse * SPAWN.cursePerStack.rate) * (w.bloodMoon > 0 ? 1.4 : 1) * (1 + w.prestige * PRESTIGE.rate);
    if (w.endless) rate *= 1 + w.endlessSec() / ENDLESS.rateRampSec;
    if (w.bosses.length > 0) rate *= SPAWN.bossAliveRate;
    if (w.hordeT > 0) rate *= RUN.horde.rateMult;
    if (w.greedT > 0) rate *= 1 + ALTARS.greed.spawn;
    if (w.arena && !w.endless) rate *= SPAWN.arenaRate;
    let maxAlive = Math.min(ENEMY_CAP - 80, Math.floor(seg.maxAlive * (1 + w.curse * SPAWN.cursePerStack.maxAlive) + (w.endless ? (w.endlessSec() / 60) * RUN.nightMaxAlivePerMin : 0)));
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
      const [x, z] = this.ringPos(w, SPAWN.ringMin, SPAWN.ringMax);
      spawnEnemy(w, ENEMY_INDEX[m.id], x, z);
    }
  }

  /**
   * Mãos da Cova: quem fica parado é puxado pela terra (ver STILLNESS em balance.ts).
   * Círculos telegrafados surgem sob o jogador e a horda entra em frenesi.
   */
  private updateHands(w: World, dt: number): void {
    if (w.stillT < STILLNESS.graceSec) {
      this.handsT = 0;
      return;
    }
    this.handsT -= dt;
    if (this.handsT > 0) return;
    this.handsT = STILLNESS.interval;
    const p = w.player;
    if (!w.handsWarned) {
      w.handsWarned = true;
      w.fx.toast('A terra puxa quem fica parado! Mexa-se!', 'boss');
    }
    spawnArea(w, AR_TELEGRAPH, p.x, p.z, STILLNESS.radiusHit, 0.2, STILLNESS.telegraph, p.stats.get('maxHp') * STILLNESS.dmgPctMaxHp, -1, 0x8d6e63, { src: AS_HANDS, art: VFX.HANDS });
    w.fx.sfx('growl');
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
      case 'champion': {
        // campeão: elite de 2 afixos com vida de minichefe; solta relicário
        const [x, z] = this.ringPos(w, 24, 30);
        const ci = spawnEnemy(w, idx, x, z, 2);
        if (ci >= 0) w.fx.sfx('bell');
        break;
      }
      case 'horde': {
        // enxame: chega de todos os lados de uma vez e a taxa de spawn sobe por alguns segundos
        const a0 = w.rng.range(0, Math.PI * 2);
        for (let k = 0; k < count; k++) {
          const a = a0 + (k % 4) * (Math.PI / 2) + w.rng.range(-0.4, 0.4);
          const [x, z] = this.ringPos(w, 30, 42, a);
          spawnEnemy(w, idx, x, z);
        }
        w.hordeT = RUN.horde.sec;
        w.fx.sfx('growl');
        w.fx.shake(0.6);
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

  /** `phaseBoss`: chefe da fase — vida no TTK de chefe mesmo sendo um vilão/minichefe. */
  spawnVillain(w: World, idx: number, x: number, z: number, phaseBoss = false): number {
    const i = spawnEnemy(w, idx, x, z);
    const b = ENEMIES[idx].behavior;
    if (i >= 0 && phaseBoss && b !== 'boss') {
      const e = w.enemies;
      e.hp[i] = e.maxHp[i] = e.maxHp[i] * ((TTK_TARGET.boss * TTK_TARGET.focusShare.boss) / (TTK_TARGET.mini * TTK_TARGET.focusShare.mini));
      e.scale[i] *= 1.25;
      e.radius[i] *= 1.15;
    }
    if (i >= 0) w.addBoss(i, phaseBoss || b === 'boss' ? 'boss' : b === 'miniboss' ? 'miniboss' : 'villain');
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
    const dmg = 14 * (1 + w.time / 600) * w.stageDef.dmgMult;
    spawnArea(w, AR_TELEGRAPH, x, z, 3.6, 0.2, 1.4, dmg, -1, 0xff3d00, { hurtsEnemies: true, src: AS_METEOR, art: VFX.METEOR });
  }
}
