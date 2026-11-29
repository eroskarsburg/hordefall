/**
 * Simulação de escala (Fase 1): mede, por perfil de build, DPS, TTK por categoria, dano recebido e
 * multiplicadores nos minutos 1, 3, 5, 10, 15, 20 e 25 (overtime). O herói não morre: cada "morte"
 * é contada (revive infinito) para medir o perigo até o fim.
 *   SIM_BUILDS=fraca,media,forte,quebrada  SIM_CHARS=kael  SIM_SEEDS=1234  npm run scaling
 */
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { CHARACTERS } from '../src/content/characters';
import { ITEMS } from '../src/content/items';
import { WEAPON_BY_ID } from '../src/content/weapons';
import { World, TICK } from '../src/game/world';
import { EMPTY_INPUT } from '../src/game/player';
import { makeWeapon } from '../src/game/weapons';
import { bot, pick } from './simBot';
import { itemScore, playerEhp } from '../src/game/scaling';

type Build = 'fraca' | 'media' | 'forte' | 'quebrada';
const BUILDS = (process.env.SIM_BUILDS ?? 'fraca,media,forte,quebrada').split(',') as Build[];
const CHARS = (process.env.SIM_CHARS ?? 'kael').split(',');
const SEEDS = (process.env.SIM_SEEDS ?? '1234').split(',').map(Number);
const MARKS = (process.env.SIM_MARKS ?? '1,3,5,10,15,20,25').split(',').map(Number);
const END_MIN = Number(process.env.SIM_END ?? 25);
const OUT = process.env.SIM_OUT ?? 'scaling.log';

function giveItem(w: World, rarity: number): void {
  const pool = ITEMS.filter((it) => it.rarity === rarity && (w.itemCounts[ITEMS.indexOf(it)] ?? 0) < 1);
  if (!pool.length) return;
  const it = pool[Math.floor(w.rng.next() * pool.length)];
  w.applyOption({ type: 'item', id: it.id, rarity: it.rarity as 0 });
}

function brokenStart(w: World): void {
  const ids = ['arcane_storm', 'solar_crown', 'wrath_of_sky', 'soul_swamp', 'eternal_prism', 'blade_sky'];
  w.player.weapons = ids.map((id, k) => {
    const inst = makeWeapon(WEAPON_BY_ID[id], k);
    const def = WEAPON_BY_ID[id];
    const bonus = inst.bonus as unknown as Record<string, number>;
    for (; inst.level < def.maxLevel; inst.level++) for (const [key, v] of Object.entries(def.perLevel)) bonus[key] = (bonus[key] ?? 0) + (v as number);
    return inst;
  });
  for (let k = 0; k < 4; k++) giveItem(w, 4);
  for (let k = 0; k < 4; k++) giveItem(w, 3);
}

const CASES = BUILDS.flatMap((b) => CHARS.flatMap((c) => SEEDS.map((s) => [b, c, s] as const)));

it.each(CASES)('escala %s %s seed %i', (build, charId, seed) => {
  const w = new World({ seed, character: CHARACTERS.find((c) => c.id === charId)!, revives: 0 });
  w.player.revives = 99999;
  if (process.env.SIM_ADAPTIVE === 'off') w.adaptiveOff = true;
  if (build === 'quebrada') brokenStart(w);
  const rows: string[] = [];
  let lastDmg = 0, lastTaken = 0, lastRev = w.player.revives;
  const lastTtkS = new Float64Array(4), lastTtkN = new Float64Array(4);
  let nextMark = 0;
  let granted = 0;
  let lcg = seed;
  const total = () => Object.values(w.damageBy).reduce((a, b) => a + b, 0);
  for (let k = 0; k < 32 * 60 * 60; k++) {
    if (w.state === 'levelup' || w.state === 'shrine') {
      // fraca = jogador iniciante: escolhe ao acaso, não abre baús, não usa habilidade
      if (build === 'fraca') { lcg = (lcg * 1103515245 + 12345) >>> 0; w.choose(lcg % w.options.length); } else w.choose(pick(w, 'best'));
      continue;
    }
    if (w.state === 'merchant') { w.skip(); continue; }
    if (w.state === 'victory') w.continueEndless();
    if (w.state === 'dead') break;
    const tm = w.totalTime + w.time;
    if (build === 'forte' && tm / 120 > granted) { granted++; giveItem(w, granted % 3 === 0 ? 4 : 3); }
    const { mx, mz } = bot(w, build !== 'fraca');
    w.step({ ...EMPTY_INPUT, mx, mz, interact: k % 20 === 0, aimX: mx, aimZ: mz, dash: k % 120 === 0, ability: build !== 'fraca' && k % 300 === 0 }, TICK);
    if (nextMark < MARKS.length && tm >= MARKS[nextMark] * 60) {
      const d = total();
      const taken = w.damageTaken;
      const maxHp = w.player.stats.get('maxHp');
      const ttk = [0, 1, 2, 3].map((c) => {
        const n = w.ttkN[c] - lastTtkN[c];
        const v = n > 0 ? (w.ttkSum[c] - lastTtkS[c]) / n : NaN;
        lastTtkN[c] = w.ttkN[c]; lastTtkS[c] = w.ttkSum[c];
        return Number.isNaN(v) ? '—' : v.toFixed(2);
      });
      const span = MARKS[nextMark] - (nextMark ? MARKS[nextMark - 1] : 0);
      let hpSum = 0, alive = 0;
      for (let i = 0; i < w.enemies.s.count; i++) if (w.enemies.s.alive[i]) { hpSum += w.enemies.maxHp[i]; alive++; }
      const ext = w as unknown as { adaptive?: number; powerIndex?: number; expectedPower?: number };
      rows.push(`| ${MARKS[nextMark]} | ${w.player.level} | ${Math.round((d - lastDmg) / (span * 60))} | ${ttk.join(' | ')} | ${Math.round((taken - lastTaken) / span / maxHp * 100)}% | ${lastRev - w.player.revives} | ${alive} | ${Math.round(hpSum / Math.max(1, alive))} | ${(ext.powerIndex ?? 0).toFixed(2)} | ${(ext.adaptive ?? w.directorHp).toFixed(2)} | ${Math.round(playerEhp(w))} | ${itemScore(w)} |`);
      lastDmg = d; lastTaken = taken; lastRev = w.player.revives;
      nextMark++;
    }
    if (tm >= END_MIN * 60 + 1) break;
  }
  const src = Object.entries(w.damageFrom).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${Math.round(v)}`).join(' · ');
  rows.push(`\n_dano recebido por fonte:_ ${src}`);
  appendFileSync(OUT, `\n### ${build} · ${charId} · seed ${seed}\n| min | nível | DPS | TTK comum | TTK elite | TTK mini | TTK chefe | dano recebido/min (% vida) | mortes | vivos | vida média | índice | mult. | EHP | itens |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
}, 1200000);
