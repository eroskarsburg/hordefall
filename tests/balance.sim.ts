import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { CHARACTERS } from '../src/content/characters';
import { World, TICK } from '../src/game/world';
import { EMPTY_INPUT } from '../src/game/player';
import { AR_TELEGRAPH } from '../src/game/stores';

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
  // desvia de áreas telegrafadas (pancadas de chefe, brasas, Mãos da Cova) — um jogador médio faz isso
  const a = w.areas;
  for (let i = 0; i < a.s.count; i++) {
    if (!a.s.alive[i] || a.kind[i] !== AR_TELEGRAPH || a.dmg[i] <= 0) continue;
    const dx = p.x - a.x[i], dz = p.z - a.z[i];
    const d = Math.hypot(dx, dz) || 0.01;
    if (d < a.r[i] + 2.5) { ax += (dx / d) * 4; az += (dz / d) * 4; }
  }
  // com ouro, vai até o baú mais próximo (até 60 m)
  let best = -1, bd = 3600;
  for (let k = 0; k < w.terrain.chests.length; k++) {
    const ch = w.terrain.chests[k];
    if (ch.opened || ch.kind === 'blood' || p.gold < w.costOf(ch)) continue;
    const d = (ch.x - p.x) ** 2 + (ch.z - p.z) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  if (best >= 0) { const ch = w.terrain.chests[best]; const q = Math.sqrt(bd) || 1; ax += ((ch.x - p.x) / q) * 1.2; az += ((ch.z - p.z) / q) * 1.2; }
  // tangente + volta ao centro
  const l = Math.hypot(ax, az) || 1;
  let mx = ax / l + (-az / l) * 0.8 - p.x * 0.004;
  let mz = az / l + (ax / l) * 0.8 - p.z * 0.004;
  let m = Math.hypot(mx, mz) || 1;
  mx /= m; mz /= m;
  // contorna penhascos: se à frente sobe demais, gira até achar caminho
  for (let tries = 0; tries < 6; tries++) {
    const h0 = w.terrain.height(p.x, p.z);
    const h1 = w.terrain.height(p.x + mx * 2, p.z + mz * 2);
    if ((h1 - h0) / 2 < 0.9 && !w.terrain.isLava(p.x + mx * 3, p.z + mz * 3)) break;
    const ang = Math.atan2(mx, mz) + 0.6;
    mx = Math.sin(ang); mz = Math.cos(ang);
  }
  m = Math.hypot(mx, mz) || 1;
  return { mx: mx / m, mz: mz / m };
}

const prio = { weaponUp: 5, newWeapon: 4, passiveUp: 3, item: 3.5, newPassive: 2, statBuff: 1, heal: 0, gold: 0 } as const;

const SEEDS = (process.env.SIM_SEEDS ?? '1234').split(',').map(Number);
const CASES = CHARACTERS.flatMap((c) => SEEDS.map((s) => [c.id, s] as const));

it.each(CASES)('balanceamento %s seed %i', (id, seed) => {
  const w = new World({ seed, character: CHARACTERS.find((c) => c.id === id)!, revives: 0 });
  const log: string[] = [];
  let lastMin = -1;
  // DPS instantâneo: dano dos últimos 30 s (a média desde o início engana)
  let dmgPrev = 0;
  let tPrev = 0;
  let dpsNow = 0;
  for (let k = 0; k < 32 * 60 * 60; k++) {
    if (w.state === 'levelup' || w.state === 'shrine') {
      let best = 0;
      w.options.forEach((o, i) => { if (prio[o.type] + o.rarity * 0.3 > prio[w.options[best].type] + w.options[best].rarity * 0.3) best = i; });
      w.choose(best);
      continue;
    }
    if (w.state === 'merchant') { w.skip(); continue; }
    if (w.state === 'victory') {
      log.push(`VITÓRIA ato ${w.stage} em ${(w.time / 60).toFixed(1)}min`);
      if (w.hasNextStage) { w.advanceStage(); lastMin = -1; tPrev = 0; dmgPrev = Object.values(w.damageBy).reduce((a, b) => a + b, 0); log.push('--> ATO II'); }
      else w.continueEndless();
    }
    if (w.state === 'dead') break;
    const { mx, mz } = bot(w);
    w.step({ ...EMPTY_INPUT, mx, mz, interact: k % 20 === 0, aimX: mx, aimZ: mz, dash: k % 120 === 0, ability: k % 300 === 0 }, TICK);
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
      log.push(`${min}min nv${w.player.level} hp${Math.round(w.player.hp)}/${Math.round(w.player.stats.get('maxHp'))} kills${w.player.kills} vivos${w.enemies.s.aliveCount} dps30s${Math.round(dpsNow)} dpsMédio${Math.round(dps)} ouro${Math.round(w.player.gold)} baús${w.chestsOpened} danoSofrido${Math.round(w.damageTaken)} vilões${w.villainsKilled}`);
    }
  }
  log.push(`FIM: ato${w.stage} ${w.state} t=${(w.time / 60).toFixed(1)}min itens=${w.itemCounts.reduce((a, b) => a + b, 0)} won=${w.won} morte=${w.lastHitBy} dano=${JSON.stringify(Object.fromEntries(Object.entries(w.damageFrom).map(([k,v])=>[k,Math.round(v)])))} mini=${w.minibossKilled} chefe=${w.bosses.map((b) => Math.round(w.enemies.hp[b.idx]) + '/' + Math.round(w.enemies.maxHp[b.idx])).join()} evo=${w.evolutions} armas=${w.player.weapons.map((x) => x.def.id + x.level).join(',')}`);
  appendFileSync('balance.log', `--- ${id} seed ${seed}\n` + log.join('\n') + '\n');
}, 600000);
