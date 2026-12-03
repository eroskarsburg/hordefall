import { appendFileSync } from 'node:fs';
import { afterAll, it } from 'vitest';
import { CHARACTERS } from '../src/content/characters';
import { World, TICK } from '../src/game/world';
import { EMPTY_INPUT } from '../src/game/player';
import { bot } from './simBot';
import { SHOP } from '../src/content/meta';
import { scaleModifier, type Modifier } from '../src/core/stats';

/**
 * Progressão permanente esperada de quem chega à fase N: ~N−1 níveis em cada upgrade básico da
 * loja (vida, dano, velocidade, XP, regeneração, coleta). Premissa da simulação, não do jogo.
 */
function metaFor(phase: number): Modifier[] {
  const mods: Modifier[] = [];
  for (const s of SHOP) {
    if (!s.mods || !['hp', 'dmg', 'spd', 'xp', 'regen', 'magnet'].includes(s.id)) continue;
    const lvl = Math.min(s.maxLevel, phase - 1);
    if (lvl > 0) for (const m of s.mods) mods.push(scaleModifier(m, lvl));
  }
  return mods;
}

const prio = { weaponUp: 5, newWeapon: 4, passiveUp: 3, item: 3.5, newPassive: 2, statBuff: 1, heal: 0, gold: 0 } as const;

const SEEDS = (process.env.SIM_SEEDS ?? '1234').split(',').map(Number);
const PHASES = (process.env.SIM_PHASES ?? '1,3,6').split(',').map(Number);
const PRESTIGE = Number(process.env.SIM_PRESTIGE ?? 0);
const CASES = CHARACTERS.flatMap((c) => PHASES.flatMap((ph) => SEEDS.map((s) => [c.id, ph, s] as const)));

/** Vitórias por fase (resumo no fim do arquivo balance.log). */
const wins: Record<number, [number, number]> = {};

/**
 * Rodada completa no modo companheiro: o bot É o piloto automático com os sliders padrão,
 * usa o congelamento automático, vai ao portal com ~2 min restantes e, na fase 6, toma os
 * altares da arena. Metas (docs/DESIGN-SISTEMAS.md 5.2): fase 1 ≈ 70–80%, fase 6 ≈ 20–30%.
 */
it.each(CASES)('balanceamento %s fase %i seed %i', (id, phase, seed) => {
  const w = new World({ seed, character: CHARACTERS.find((c) => c.id === id)!, revives: 0, phase, nightmare: PRESTIGE, metaMods: metaFor(phase) });
  w.autoFreeze = true;
  const log: string[] = [];
  let lastMin = -1;
  let dmgPrev = 0;
  let tPrev = 0;
  let dpsNow = 0;
  for (let k = 0; k < 20 * 60 * 60; k++) {
    if (w.state === 'levelup' || w.state === 'shrine') {
      let best = 0;
      w.options.forEach((o, i) => { if (prio[o.type] + o.rarity * 0.3 > prio[w.options[best].type] + w.options[best].rarity * 0.3) best = i; });
      w.choose(best);
      continue;
    }
    if (w.state === 'merchant') { w.skip(); continue; }
    if (w.state === 'victory' || w.state === 'dead') break;
    const { mx, mz, dash } = bot(w);
    const pt = w.terrain.portal;
    const nearPortal = pt && Math.hypot(pt.x - w.player.x, pt.z - w.player.z) < 4;
    w.step({ ...EMPTY_INPUT, mx, mz, interact: k % 20 === 0 || !!nearPortal, aimX: mx, aimZ: mz, dash }, TICK);
    if (w.time - tPrev >= 30) {
      const dmg = Object.values(w.damageBy).reduce((a, b) => a + b, 0);
      dpsNow = (dmg - dmgPrev) / (w.time - tPrev);
      dmgPrev = dmg;
      tPrev = w.time;
    }
    const min = Math.floor(w.time / 60);
    if (min !== lastMin) {
      lastMin = min;
      log.push(`${w.arena ? 'arena ' : ''}${min}min resta${Math.round(w.remaining)}s nv${w.player.level} hp${Math.round(w.player.hp)}/${Math.round(w.player.stats.get('maxHp'))} kills${w.player.kills} vivos${w.enemies.s.aliveCount} dps30s${Math.round(dpsNow)} ouro${Math.round(w.player.gold)} baús${w.chestsOpened} gelo${w.freezesUsed}/estilhaços${w.shatters} portal:${w.portalState}${w.endless ? ' NOITE' : ''}`);
    }
  }
  const won = w.won;
  wins[phase] ??= [0, 0];
  wins[phase][1]++;
  if (won) wins[phase][0]++;
  log.push(`FIM: fase${phase}${w.arena ? '/arena' : ''} ${w.state} t=${((w.totalTime + w.time) / 60).toFixed(1)}min won=${won}${w.nightWin ? ' (na Noite)' : ''} nv${w.player.level} morte=${w.lastHitBy} chefe=${w.bosses.map((b) => Math.round(w.enemies.hp[b.idx]) + '/' + Math.round(w.enemies.maxHp[b.idx])).join()} itens=${w.itemCounts.reduce((a, b) => a + b, 0)} armas=${w.player.weapons.map((x) => x.def.id + x.level).join(',')}`);
  appendFileSync('balance.log', `--- ${id} fase ${phase} seed ${seed}\n` + log.join('\n') + '\n');
}, 900000);

afterAll(() => {
  const lines = Object.entries(wins).map(([ph, [w, n]]) => `fase ${ph}: ${w}/${n} vitórias (${Math.round((w / n) * 100)}%)`);
  appendFileSync('balance.log', `=== RESUMO (prestígio ${PRESTIGE})\n${lines.join('\n')}\n`);
});
