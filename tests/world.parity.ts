/**
 * Runs "douradas" da simulação: o mundo TypeScript é dirigido por um roteiro determinístico
 * (entrada e escolhas em função do tick) e fotografado periodicamente. A versão Godot repete o
 * mesmo roteiro (godot/tests/world_parity.gd) e compara as fotos.
 * Saída: godot/tests/fixtures/world.json — rodar: npm run parity
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'vitest';
import { CHARACTER_BY_ID } from '../src/content/characters';
import type { InputFrame } from '../src/game/player';
import { World } from '../src/game/world';
import { encNum } from './godot-json';

const OUT = resolve(__dirname, '../godot/tests/fixtures/world.json');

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
  { name: 'capivarao_3min', seed: 31, character: 'capivarao', ticks: 3 * 3600, revives: 3, actions: [[7200, 'evolve']] },
  { name: 'pombo_3min', seed: 32, character: 'pombo', ticks: 3 * 3600, god: true, actions: [[7200, 'evolve']] },
  { name: 'mumia_3min', seed: 33, character: 'mumia', ticks: 3 * 3600, revives: 3, actions: [[7200, 'evolve']] },
  { name: 'pista', seed: 7, character: 'kael', ticks: 1800, movetest: true },
];

/** Entrada do roteiro no tick n (mesma fórmula no GDScript). */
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

/** Decisões de menu do roteiro (mesma lógica no GDScript). */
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

/** Fotografia do estado (mesma ordem de campos no GDScript). */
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

/** Runs curtas de várias sementes para comparar distribuições (Kael, modo deus). */
// 16 sementes: depois que as runs se separam (caos), uma escolha diferente muda tudo; com 8 a média oscilava ~20%
export const STAT_SEEDS = Array.from({ length: 16 }, (_, k) => 100 + k);
export const STAT_TICKS = 20000;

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

test('gera runs douradas do mundo', () => {
  const runs: unknown[] = [];
  for (const s of SCENARIOS) {
    const t0 = performance.now();
    const snaps = runScenario(s);
    runs.push({ ...s, snaps: snaps.map((r) => r.map(encNum)) });
    const last = snaps[snaps.length - 1];
    console.log(`${s.name}: ${snaps.length} fotos, ${(performance.now() - t0).toFixed(0)} ms, fim: nível ${last[12]}, abates ${last[14]}, inimigos ${last[15]}, estado ${STATES[last[2]]}, evol ${last[29]}, armas ${last[30]}, tomos ${last[31]}, itens ${last[32]}, baús ${last[28]}, chefes ${last[33]}, ato ${last[3]}`);
  }
  // Estatística: a simulação Godot usa a matemática do sistema (não a da V8) e as runs longas
  // se separam por caos; o que precisa bater é a distribuição (nível e abates médios).
  const stats: number[][] = [];
  for (const seed of STAT_SEEDS) {
    const w = new World({ seed, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    let c = 0;
    for (let n = 0; n < STAT_TICKS; n++) {
      if (w.state !== 'playing' && w.state !== 'dead') scriptChoose(w, c++);
      w.step(scriptInput(n));
    }
    stats.push([seed, w.player.level, w.player.kills]);
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ fields: SNAPSHOT_FIELDS, runs, statTicks: STAT_TICKS, stats }));
});
