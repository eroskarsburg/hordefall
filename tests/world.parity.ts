/**
 * Runs "douradas" da simulação: o mundo TypeScript é dirigido por um roteiro determinístico
 * (entrada e escolhas em função do tick) e fotografado periodicamente. O C# repete o mesmo
 * roteiro (Tests/EditMode/WorldParityTests.cs) e precisa bater bit a bit.
 * Saída: unity/Assets/Hordefall/Tests/EditMode/Fixtures/WorldFixtures.g.cs — rodar: npm run parity
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'vitest';
import { CHARACTER_BY_ID } from '../src/content/characters';
import type { InputFrame } from '../src/game/player';
import { World } from '../src/game/world';

const OUT = resolve(__dirname, '../unity/Assets/Hordefall/Tests/EditMode/Fixtures/WorldFixtures.g.cs');

export interface Scenario {
  name: string;
  seed: number;
  character: string;
  ticks: number;
  nightmare?: number;
  revives?: number;
  god?: boolean;
  movetest?: boolean;
  /** Ações forçadas em ticks: 'arena' entra na arena, 'advance' abre o portal e desce de ato. */
  actions?: [number, 'arena' | 'advance' | 'endless' | 'evolve'][];
}

export const SCENARIOS: Scenario[] = [
  { name: 'kael_12min', seed: 1, character: 'kael', ticks: 12 * 3600, god: true, actions: [[20000, 'evolve']] },
  { name: 'renato_10min', seed: 2024, character: 'renato', ticks: 10 * 3600, god: true, actions: [[15000, 'evolve'], [30000, 'evolve']] },
  { name: 'mira_pesadelo', seed: 77, character: 'mira', ticks: 3 * 3600, nightmare: 2, god: true },
  { name: 'lys_morre', seed: 5, character: 'lys', ticks: 3 * 3600, revives: 1 },
  { name: 'duda_atos', seed: 9001, character: 'duda', ticks: 3 * 3600, god: true, actions: [[1800, 'advance'], [5400, 'advance'], [7200, 'endless']] },
  { name: 'brann_arena', seed: 42, character: 'brann', ticks: 2 * 3600, god: true, actions: [[600, 'arena']] },
  { name: 'pista', seed: 7, character: 'kael', ticks: 1800, movetest: true },
];

/** Entrada do roteiro no tick n (mesma fórmula no C#). */
export function scriptInput(n: number): InputFrame {
  const ang = n * 0.004 + Math.sin(n * 0.0013) * 2;
  const stop = n % 1500 >= 1380;
  return {
    mx: stop ? 0 : Math.sin(ang),
    mz: stop ? 0 : Math.cos(ang),
    jump: n % 97 === 0,
    jumpHeld: n % 97 < 20,
    dash: n % 263 === 0,
    dashHeld: n % 263 < 40 && n % 500 > 250,
    slideHeld: n % 410 < 60,
    interact: n % 31 === 0,
    ability: n % 900 === 450,
    aimX: Math.sin(n * 0.01),
    aimZ: Math.cos(n * 0.01),
  };
}

/** Decisões de menu do roteiro (mesma lógica no C#). */
export function scriptChoose(w: World, c: number): void {
  switch (w.state) {
    case 'levelup':
      if (c % 7 === 3) w.reroll();
      else if (c % 11 === 5) w.banish(1);
      else if (c % 13 === 6) w.skip();
      else w.choose(c % Math.max(1, w.options.length));
      break;
    case 'shrine':
      w.choose(c % Math.max(1, w.options.length));
      break;
    case 'merchant':
      if (c % 2 === 0) w.choose(c % 3);
      else w.closeMerchant();
      break;
    case 'victory':
      w.continueEndless();
      break;
  }
}

const STATES = ['playing', 'levelup', 'shrine', 'merchant', 'dead', 'victory'];

function f32hash(arr: Float32Array, alive: Uint8Array, count: number): number {
  const u = new Uint32Array(arr.buffer, arr.byteOffset, arr.length);
  let h = 0x811c9dc5;
  for (let i = 0; i < count; i++) {
    if (!alive[i]) continue;
    h = Math.imul(h ^ i, 16777619);
    h = Math.imul(h ^ u[i], 16777619);
  }
  return h >>> 0;
}

/** Fotografia do estado (mesma ordem de campos no C#). */
export function snapshot(w: World, n: number): number[] {
  const p = w.player;
  const e = w.enemies;
  const pr = w.proj;
  const g = w.pickups;
  const a = w.areas;
  return [
    n, w.time, STATES.indexOf(w.state), w.stage, p.x, p.y, p.z, p.vx, p.vy, p.vz, p.hp, p.xp, p.level, p.gold, p.kills,
    e.s.aliveCount, pr.s.aliveCount, g.s.aliveCount, a.s.aliveCount, w.rng.state,
    f32hash(e.x, e.s.alive, e.s.count), f32hash(e.hp, e.s.alive, e.s.count), f32hash(pr.x, pr.s.alive, pr.s.count),
    f32hash(g.z, g.s.alive, g.s.count), f32hash(a.r, a.s.alive, a.s.count),
    w.adaptive, w.powerIndex, w.spawner.director, w.chestsOpened, w.evolutions, p.weapons.length, p.passives.length,
    w.itemCounts.reduce((s, v) => s + v, 0), w.bosses.length, w.damageTaken, w.dpsEma,
  ];
}

export const SNAPSHOT_FIELDS = [
  'tick', 'time', 'state', 'stage', 'p.x', 'p.y', 'p.z', 'p.vx', 'p.vy', 'p.vz', 'p.hp', 'p.xp', 'p.level', 'p.gold', 'p.kills',
  'enemies', 'proj', 'pickups', 'areas', 'rng', 'hash(e.x)', 'hash(e.hp)', 'hash(proj.x)', 'hash(pickup.z)', 'hash(area.r)',
  'adaptive', 'powerIndex', 'director', 'chestsOpened', 'evolutions', 'weapons', 'passives', 'items', 'bosses', 'damageTaken', 'dpsEma',
];

const shouldSnap = (n: number) => (n < 600 ? n % 10 === 0 : n < 14400 ? n % 60 === 0 : n % 180 === 0);

function runScenario(s: Scenario): number[][] {
  const w = new World({
    seed: s.seed, character: CHARACTER_BY_ID[s.character], nightmare: s.nightmare ?? 0, revives: s.revives ?? 0, movetest: s.movetest,
  });
  w.godMode = !!s.god;
  const snaps: number[][] = [];
  let choices = 0;
  for (let n = 0; n < s.ticks; n++) {
    for (const [at, act] of s.actions ?? []) {
      if (at !== n) continue;
      if (act === 'arena') w.enterArena();
      else if (act === 'advance') {
        w.portalState = 'open';
        w.advanceStage();
      } else if (act === 'endless') w.time = w.duration - 1;
      else if (act === 'evolve') {
        // primeira arma com evolução: nível máximo + tomo exigido + relicário aos pés do jogador
        const inst = w.player.weapons.find((x) => x.def.evolution);
        if (inst && inst.def.evolution) {
          inst.level = inst.def.maxLevel;
          if (!w.player.passives.some((q) => q.id === inst.def.evolution!.requires)) w.applyOption({ type: 'newPassive', id: inst.def.evolution.requires, rarity: 0 });
        }
        w.addChest(w.player.x, w.player.z, true, 'gold');
        w.openChest(w.terrain.chests.length - 1);
      }
    }
    if (w.state !== 'playing' && w.state !== 'dead') scriptChoose(w, choices++);
    w.step(scriptInput(n));
    if (shouldSnap(n)) snaps.push(snapshot(w, n));
  }
  return snaps;
}

const lit = (x: number) => {
  if (!Number.isFinite(x)) throw new Error(`não finito: ${x}`);
  return String(x);
};

test('gera runs douradas do mundo', () => {
  const L: string[] = [];
  L.push('// <auto-generated> por tests/world.parity.ts (npm run parity). Não editar à mão. </auto-generated>');
  L.push('namespace Hordefall.Sim.Tests.Fixtures');
  L.push('{');
  L.push('    public static class WorldFixtures');
  L.push('    {');
  L.push(`        public static readonly string[] Fields = { ${SNAPSHOT_FIELDS.map((f) => JSON.stringify(f)).join(', ')} };`);
  L.push('        /// <summary>Cenário: nome|semente|personagem|ticks|pesadelo|revives|deus|pista|ações(tick:ação;…) e as fotos (uma por linha, valores separados por espaço).</summary>');
  L.push('        public static readonly (string header, string snaps)[] Runs =');
  L.push('        {');
  for (const s of SCENARIOS) {
    const t0 = performance.now();
    const snaps = runScenario(s);
    const header = [s.name, s.seed, s.character, s.ticks, s.nightmare ?? 0, s.revives ?? 0, s.god ? 1 : 0, s.movetest ? 1 : 0,
      (s.actions ?? []).map(([t, a]) => `${t}:${a}`).join(';')].join('|');
    const body = snaps.map((r) => r.map(lit).join(' ')).join('\n');
    L.push(`            (${JSON.stringify(header)}, @"${body}"),`);
    const last = snaps[snaps.length - 1];
    console.log(`${s.name}: ${snaps.length} fotos, ${(performance.now() - t0).toFixed(0)} ms, fim: nível ${last[12]}, abates ${last[14]}, inimigos ${last[15]}, estado ${STATES[last[2]]}, evol ${last[29]}, armas ${last[30]}, tomos ${last[31]}, itens ${last[32]}, baús ${last[28]}, chefes ${last[33]}, ato ${last[3]}`);
  }
  L.push('        };');
  L.push('    }');
  L.push('}');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, L.join('\n'));
});
