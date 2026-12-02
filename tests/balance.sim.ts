import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { CHARACTERS } from '../src/content/characters';
import { World, TICK } from '../src/game/world';
import { EMPTY_INPUT } from '../src/game/player';
import { bot, objective } from './simBot';

const prio = { weaponUp: 5, newWeapon: 4, passiveUp: 3, item: 3.5, newPassive: 2, statBuff: 1, heal: 0, gold: 0 } as const;

const SEEDS = (process.env.SIM_SEEDS ?? '1234').split(',').map(Number);
const CASES = CHARACTERS.flatMap((c) => SEEDS.map((s) => [c.id, s] as const));

/**
 * Run completa com o ritmo de fases: o bot joga a fase, vai ao portal com ~2 min restantes
 * (como os guias recomendam), derrota o chefe, atravessa e, na última fase, desce à arena.
 */
it.each(CASES)('balanceamento %s seed %i', (id, seed) => {
  const w = new World({ seed, character: CHARACTERS.find((c) => c.id === id)!, revives: 0 });
  const log: string[] = [];
  let lastMin = -1;
  let lastStage = '';
  // DPS instantâneo: dano dos últimos 30 s (a média desde o início engana)
  let dmgPrev = 0;
  let tPrev = 0;
  let dpsNow = 0;
  for (let k = 0; k < 45 * 60 * 60; k++) {
    if (w.state === 'levelup' || w.state === 'shrine') {
      let best = 0;
      w.options.forEach((o, i) => { if (prio[o.type] + o.rarity * 0.3 > prio[w.options[best].type] + w.options[best].rarity * 0.3) best = i; });
      w.choose(best);
      continue;
    }
    if (w.state === 'merchant') { w.skip(); continue; }
    if (w.state === 'victory') {
      log.push(`VITÓRIA na arena em ${(w.time / 60).toFixed(1)}min (total ${((w.totalTime + w.time) / 60).toFixed(1)}min)`);
      break;
    }
    if (w.state === 'dead') break;
    const where = `${w.arena ? 'arena' : 'fase ' + w.stage}`;
    if (where !== lastStage) {
      if (lastStage) log.push(`--> ${where}`);
      lastStage = where;
      lastMin = -1;
      tPrev = 0;
      dmgPrev = Object.values(w.damageBy).reduce((a, b) => a + b, 0);
    }
    const goal = objective(w);
    const { mx, mz } = bot(w, true, goal);
    const nearGoal = goal && Math.hypot(goal.x - w.player.x, goal.z - w.player.z) < 4;
    w.step({ ...EMPTY_INPUT, mx, mz, interact: k % 20 === 0 || !!nearGoal, aimX: mx, aimZ: mz, dash: k % 120 === 0, ability: k % 300 === 0 }, TICK);
    if (w.time - tPrev >= 30) {
      const dmg = Object.values(w.damageBy).reduce((a, b) => a + b, 0);
      dpsNow = (dmg - dmgPrev) / (w.time - tPrev);
      dmgPrev = dmg;
      tPrev = w.time;
    }
    const min = Math.floor(w.time / 60);
    if (min !== lastMin) {
      lastMin = min;
      const dps = Object.values(w.damageBy).reduce((a, b) => a + b, 0) / Math.max(1, w.time);
      log.push(`${min}min resta${Math.round(w.remaining)}s nv${w.player.level} hp${Math.round(w.player.hp)}/${Math.round(w.player.stats.get('maxHp'))} kills${w.player.kills} vivos${w.enemies.s.aliveCount} dps30s${Math.round(dpsNow)} dpsMédio${Math.round(dps)} ouro${Math.round(w.player.gold)} baús${w.chestsOpened} portal:${w.portalState} vilões${w.villainsKilled}${w.endless ? ' ENXAME-FINAL' : ''}`);
    }
  }
  log.push(`FIM: ${w.arena ? 'arena' : 'fase' + w.stage} ${w.state} t=${(w.time / 60).toFixed(1)}min total=${((w.totalTime + w.time) / 60).toFixed(1)}min fases=${w.actsCleared} itens=${w.itemCounts.reduce((a, b) => a + b, 0)} won=${w.won} morte=${w.lastHitBy} dano=${JSON.stringify(Object.fromEntries(Object.entries(w.damageFrom).map(([k,v])=>[k,Math.round(v)])))} mini=${w.minibossKilled} chefe=${w.bosses.map((b) => Math.round(w.enemies.hp[b.idx]) + '/' + Math.round(w.enemies.maxHp[b.idx])).join()} evo=${w.evolutions} armas=${w.player.weapons.map((x) => x.def.id + x.level).join(',')}`);
  appendFileSync('balance.log', `--- ${id} seed ${seed}\n` + log.join('\n') + '\n');
}, 900000);
