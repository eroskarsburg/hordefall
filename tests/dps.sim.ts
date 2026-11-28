/**
 * Simulador de DPS por build (`npm run dps`): acha armas/builds fora da curva.
 * Cenário fixo: Kael parado no centro de um anel de 30 alvos imóveis com vida infinita, 20 s.
 * Mede: DPS em alvo único (chefe) e em grupo (horda). Grava `dps.log`.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { CHARACTER_BY_ID } from '../src/content/characters';
import { BASE_WEAPONS, WEAPONS } from '../src/content/weapons';
import { spawnEnemyById } from '../src/game/combat';
import { EMPTY_INPUT } from '../src/game/player';
import { World, TICK } from '../src/game/world';
import { addItem } from '../src/game/items';

interface Build { name: string; weapons: string[]; passives: [string, number][]; items?: string[] }

function makeWorld(b: Build): World {
  const w = new World({ seed: 1, character: CHARACTER_BY_ID.kael });
  w.godMode = true;
  w.player.weapons.length = 0;
  for (const id of b.weapons) {
    const def = WEAPONS.find((x) => x.id === id)!;
    const base = def.evolved ? WEAPONS.find((x) => x.evolution?.into === id)!.id : id;
    w.applyOption({ type: 'newWeapon', id: base, rarity: 0 });
    for (let k = 1; k < 5; k++) w.applyOption({ type: 'weaponUp', id: base, rarity: 0 });
    if (def.evolved) {
      // evolução herda o bônus de nível da arma base (como no jogo)
      const inst = w.player.weapons.find((x) => x.def.id === base)!;
      inst.def = def;
      inst.ver = -1;
    }
  }
  for (const [id, lv] of b.passives) {
    w.applyOption({ type: 'newPassive', id, rarity: 0 });
    for (let k = 1; k < lv; k++) w.applyOption({ type: 'passiveUp', id, rarity: 0 });
  }
  for (const it of b.items ?? []) addItem(w, it);
  w.spawner.update = () => {};
  return w;
}

function measure(b: Build, pack: number): number {
  const w = makeWorld(b);
  for (let k = 0; k < pack; k++) {
    const a = (k / pack) * Math.PI * 2;
    const d = pack === 1 ? 5 : 3 + (k % 5) * 1.6;
    const i = spawnEnemyById(w, 'abomination', Math.sin(a) * d, 20 + Math.cos(a) * d);
    w.enemies.hp[i] = w.enemies.maxHp[i] = 1e12;
    w.enemies.speed[i] = 0;
  }
  w.player.z = 20;
  const secs = 20;
  for (let k = 0; k < secs / TICK; k++) w.step(EMPTY_INPUT, TICK);
  return Object.values(w.damageBy).reduce((a, x) => a + x, 0) / secs;
}

const BUILDS: Build[] = [
  { name: 'Horda (AoE)', weapons: ['sun_halo', 'acid_pool', 'prism_beam', 'orbit_blades'], passives: [['area', 5], ['duration', 5], ['damage', 3]] },
  { name: 'Chefe (alvo único)', weapons: ['arcane_bolt', 'ricochet_disc', 'shard_rain', 'chain_spark'], passives: [['damage', 5], ['attackSpeed', 5], ['amount', 3]] },
  { name: 'Crítico', weapons: ['arcane_bolt', 'chain_spark', 'ricochet_disc'], passives: [['critChance', 5], ['critDamage', 5], ['fury', 3]], items: ['glass_eye', 'glass_eye', 'abyss_eye', 'wolf_fang'] },
  { name: 'Evoluída', weapons: ['arcane_storm', 'steel_cyclone', 'solar_crown', 'wrath_of_sky', 'eternal_prism', 'soul_swamp'], passives: [['damage', 3]] },
  { name: 'Novas evoluções', weapons: ['reaper_moon', 'living_inferno', 'corpse_garden', 'blade_sky'], passives: [['damage', 3]] },
  { name: 'Maldita (vidro)', weapons: ['arcane_bolt', 'shard_rain', 'sun_halo'], passives: [['fury', 3], ['glass', 3], ['sacrifice', 3], ['frenzy', 3]], items: ['blood_pact'] },
];

it('dps por arma e por build', () => {
  writeFileSync('dps.log', '');
  const rows: [string, number, number][] = [];
  for (const d of WEAPONS) {
    const b: Build = { name: d.id, weapons: [d.id], passives: [] };
    rows.push([d.id + (d.evolved ? '*' : ''), measure(b, 1), measure(b, 30)]);
  }
  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const baseRows = rows.filter((r) => BASE_WEAPONS.some((w) => w.id === r[0]));
  const m1 = med(baseRows.map((r) => r[1]));
  const m30 = med(baseRows.map((r) => r[2]));
  const flag = (v: number, m: number) => (v > m * 1.5 ? ' ▲ACIMA' : v < m * 0.5 ? ' ▼ABAIXO' : '');
  const out = ['ARMA (nv5; * = evolução com bônus herdado) | alvo único | grupo de 30'];
  for (const [id, a, b] of rows) out.push(`${id} | ${a.toFixed(0)}${flag(a, m1)} | ${b.toFixed(0)}${flag(b, m30)}`);
  out.push(`mediana base: alvo único ${m1.toFixed(0)} · grupo ${m30.toFixed(0)}`, '', 'BUILD | alvo único | grupo de 30');
  for (const b of BUILDS) out.push(`${b.name} | ${measure(b, 1).toFixed(0)} | ${measure(b, 30).toFixed(0)}`);
  appendFileSync('dps.log', out.join('\n') + '\n');
}, 600000);
