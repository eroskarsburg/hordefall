import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { CHARACTERS } from '../src/content/characters';
import { World, TICK } from '../src/game/world';
import { EMPTY_INPUT } from '../src/game/player';

function bot(w: World): { mx: number; mz: number } {
  const p = w.player;
  const e = w.enemies;
  let ax = 0, az = 0;
  for (let i = 0; i < e.s.count; i++) {
    if (!e.s.alive[i]) continue;
    const dx = p.x - e.x[i], dz = p.z - e.z[i];
    const d2 = dx * dx + dz * dz;
    if (d2 > 144) continue;
    const k = 1 / (d2 + 1);
    ax += dx * k; az += dz * k;
  }
  // busca a gema mais próxima quando há folga
  const g = w.pickups;
  let gx = 0, gz = 0, gd = 1e9;
  for (let i = 0; i < g.s.count; i++) {
    if (!g.s.alive[i]) continue;
    const d = (g.x[i] - p.x) ** 2 + (g.z[i] - p.z) ** 2;
    if (d < gd) { gd = d; gx = g.x[i] - p.x; gz = g.z[i] - p.z; }
  }
  if (gd < 900) { const q = Math.sqrt(gd) || 1; ax += (gx / q) * 0.6; az += (gz / q) * 0.6; }
  // tangente + volta ao centro
  const l = Math.hypot(ax, az) || 1;
  let mx = ax / l + (-az / l) * 0.8 - p.x * 0.004;
  let mz = az / l + (ax / l) * 0.8 - p.z * 0.004;
  const m = Math.hypot(mx, mz) || 1;
  return { mx: mx / m, mz: mz / m };
}

const prio = { weaponUp: 5, newWeapon: 4, passiveUp: 3, newPassive: 2, statBuff: 1, heal: 0, gold: 0 } as const;

it.each(CHARACTERS.map((c) => c.id))('balanceamento %s', (id) => {
  const w = new World({ seed: 1234, character: CHARACTERS.find((c) => c.id === id)!, revives: 0 });
  const log: string[] = [];
  let lastMin = -1;
  for (let k = 0; k < 20 * 60 * 60; k++) {
    if (w.state === 'levelup' || w.state === 'shrine') {
      let best = 0;
      w.options.forEach((o, i) => { if (prio[o.type] + o.rarity * 0.3 > prio[w.options[best].type] + w.options[best].rarity * 0.3) best = i; });
      w.choose(best);
      continue;
    }
    if (w.state === 'victory') { log.push(`VITÓRIA em ${(w.time / 60).toFixed(1)}min`); w.continueEndless(); }
    if (w.state === 'dead') break;
    const { mx, mz } = bot(w);
    w.step({ ...EMPTY_INPUT, mx, mz, interact: k % 20 === 0, aimX: mx, aimZ: mz, dash: k % 120 === 0, ability: k % 300 === 0 }, TICK);
    const min = Math.floor(w.time / 60);
    if (min !== lastMin) {
      lastMin = min;
      const dps = Object.values(w.damageBy).reduce((a, b) => a + b, 0) / Math.max(1, w.time);
      log.push(`${min}min nv${w.player.level} hp${Math.round(w.player.hp)}/${Math.round(w.player.stats.get('maxHp'))} kills${w.player.kills} vivos${w.enemies.s.aliveCount} dpsMédio${Math.round(dps)} ouro${Math.round(w.player.gold)} baús${w.chestsOpened} danoSofrido${Math.round(w.damageTaken)} vilões${w.villainsKilled}`);
    }
  }
  log.push(`FIM: ${w.state} t=${(w.time / 60).toFixed(1)}min won=${w.won} morte=${w.lastHitBy} dano=${JSON.stringify(Object.fromEntries(Object.entries(w.damageFrom).map(([k,v])=>[k,Math.round(v)])))} mini=${w.minibossKilled} chefe=${w.bosses.map((b) => Math.round(w.enemies.hp[b.idx]) + '/' + Math.round(w.enemies.maxHp[b.idx])).join()} evo=${w.evolutions} armas=${w.player.weapons.map((x) => x.def.id + x.level).join(',')}`);
  appendFileSync('balance.log', `--- ${id}\n` + log.join('\n') + '\n');
}, 600000);
