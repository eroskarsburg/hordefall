/**
 * Exporta todos os dados de src/content (e as constantes de balanceamento) para a versão Godot,
 * e grava valores de referência das funções de conteúdo e do núcleo para os testes de paridade.
 * Saídas: godot/data/content.json e godot/tests/fixtures/content.json — rodar: npm run parity
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'vitest';
import { Rng, hashString, weightedIndex } from '../src/core/rng';
import { SpatialHash } from '../src/core/spatial';
import { Slots } from '../src/core/slots';
import { BASE_STATS, STAT_IDS, StatSheet, computeStat, scaleModifier, softCap, type Modifier } from '../src/core/stats';
import * as achievements from '../src/content/achievements';
import { ACHIEVEMENTS, type RunSummary } from '../src/content/achievements';
import * as balance from '../src/content/balance';
import { expectedDps, powerOffsetForStage, pressureAt, xpForLevelFormula } from '../src/content/balance';
import * as characters from '../src/content/characters';
import * as enemies from '../src/content/enemies';
import { ENEMIES, isBossLike } from '../src/content/enemies';
import * as items from '../src/content/items';
import * as meta from '../src/content/meta';
import { SHOP, essenceFromRun, shopCost } from '../src/content/meta';
import * as palette from '../src/content/palette';
import * as passives from '../src/content/passives';
import * as stages from '../src/content/stages';
import { STAGES, markSec, stageDef } from '../src/content/stages';
import * as tips from '../src/content/tips';
import * as vfx from '../src/content/vfx';
import * as waves from '../src/content/waves';
import { WAVES, WAVES_ACT2, WAVES_ACT3, enemyScaling, segmentAt, segmentAvgHp, xpForLevel } from '../src/content/waves';
import * as weapons from '../src/content/weapons';

const DATA = resolve(__dirname, '../godot/data/content.json');
const FIX = resolve(__dirname, '../godot/tests/fixtures/content.json');

const MODULES: Record<string, Record<string, unknown>> = {
  balance, characters, enemies, items, meta, stages, passives, tips, waves, weapons, vfx, palette, achievements,
};
/** Índices derivados: a versão Godot monta os seus ao carregar. */
const SKIP = /_BY_ID$|^(ITEM_INDEX|ENEMY_INDEX)$/;

/**
 * O parser de JSON do Godot não arredonda decimais corretamente (erra o último bit em ~40% dos
 * casos), então números não inteiros vão como o padrão de bits em hexadecimal ("f:3fb999999999999a")
 * e o Godot decodifica exatamente (Js.decode_tree).
 */
const bits = new DataView(new ArrayBuffer(8));
export function encNum(v: number): number | string {
  if (!Number.isFinite(v)) throw new Error(`não finito: ${v}`);
  if (Number.isInteger(v) && Math.abs(v) <= 2 ** 53 && !Object.is(v, -0)) return v;
  bits.setFloat64(0, v);
  return 'f:' + bits.getUint32(0).toString(16).padStart(8, '0') + bits.getUint32(4).toString(16).padStart(8, '0');
}

export function clean(v: unknown): unknown {
  if (typeof v === 'function') return undefined;
  if (typeof v === 'number') return encNum(v);
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const c = clean(x);
      if (c !== undefined) o[k] = c;
    }
    return o;
  }
  return v;
}

function write(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
}

test('exporta o conteúdo para o Godot', () => {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [mod, ns] of Object.entries(MODULES)) {
    out[mod] = {};
    for (const [name, value] of Object.entries(ns)) {
      if (SKIP.test(name) || typeof value === 'function' || value === undefined) continue;
      out[mod][name] = clean(value);
    }
  }
  write(DATA, out);
});

test('valores de referência (núcleo e conteúdo)', () => {
  const F: Record<string, unknown> = {};

  // ---------- Rng
  const seeds = [0, 1, 42, 123456789, 0xdeadbeef, -7, 2 ** 40 + 5, 3.75];
  F.rngSeeds = seeds;
  F.rngSeqs = seeds.map((s) => {
    const r = new Rng(s);
    return Array.from({ length: 64 }, () => r.next());
  });
  const r = new Rng(2024);
  const mixed: number[] = [];
  for (let i = 0; i < 40; i++) {
    mixed.push(r.range(-3.5, 9.25), r.int(-5, 17), r.chance(0.3) ? 1 : 0, r.pick([10, 20, 30, 40, 50, 60, 70]));
  }
  const arr = Array.from({ length: 25 }, (_, i) => i);
  r.shuffle(arr);
  mixed.push(...arr, r.state);
  F.rngMixed = mixed;

  const wr = new Rng(99);
  const wsets = [[1, 2, 3], [0, 0, 5], [-1, 2, 0, 3], [0, 0, 0], [0.25, 0.25, 0.5, 1e-9], [7]];
  const wc: [number[], number, number][] = [];
  for (const ws of wsets) for (let k = 0; k < 6; k++) {
    const x = k === 5 ? 0.999999999 : wr.next();
    wc.push([ws, x, weightedIndex(ws, x)]);
  }
  F.weightedIndex = wc;
  F.hashString = ['', 'a', 'kael', 'Ato I — Cemitério', 'çãõ€😀', 'enemy:ghoul:42'].map((s) => [s, hashString(s)]);

  // ---------- stats
  const ids = STAT_IDS as readonly string[];
  const sr = new Rng(7);
  const mods: Modifier[] = [];
  for (let i = 0; i < 60; i++) {
    const stat = ids[sr.int(0, ids.length - 1)] as Modifier['stat'];
    const m: Modifier = { stat };
    const kind = sr.int(0, 6);
    if (kind & 1) m.flat = Math.round(sr.range(-20, 40) * 100) / 100;
    if (kind & 2) m.pct = Math.round(sr.range(-0.6, 1.2) * 1000) / 1000;
    if (kind & 4) m.mult = Math.round(sr.range(0.5, 1.8) * 1000) / 1000;
    if (sr.chance(0.1)) m.flat = 0;
    mods.push(m);
  }
  F.mods = mods;
  const sheet = new StatSheet({ ...BASE_STATS });
  const sheetSnaps: number[][] = [];
  for (let i = 0; i < mods.length; i += 6) {
    sheet.add(mods.slice(i, i + 6));
    sheetSnaps.push(ids.map((id) => sheet.get(id as Modifier['stat'])));
  }
  F.sheetSnaps = sheetSnaps;
  F.computeStat = ids.map((id) => computeStat(BASE_STATS[id as Modifier['stat']], mods, id as Modifier['stat']));
  F.scaleModifier = mods.slice(0, 12).map((m) => scaleModifier(m, 0.37));
  F.softCap = [[0.5, 1, 2], [1, 1, 2], [1.5, 1, 2], [10, 1, 2], [3.2, 0.6, 0.9], [55, 40, 80], [1e6, 0.5, 0.75]].map(([v, k, m]) => [v, k, m, softCap(v, k, m)]);

  // ---------- hash espacial
  const cap = 400;
  const xs = new Float32Array(cap);
  const zs = new Float32Array(cap);
  const alive = new Uint8Array(cap);
  const pr = new Rng(31337);
  for (let i = 0; i < cap; i++) {
    xs[i] = pr.range(-70, 70);
    zs[i] = pr.range(-55, 60);
    alive[i] = pr.chance(0.8) ? 1 : 0;
  }
  const hash = new SpatialHash(4, -64, -64, 128, 128, cap);
  hash.build(cap, xs, zs, alive);
  const q: [number, number, number][] = [[0, 0, 3], [10.5, -4.25, 7], [-63, -63, 2], [70, 70, 12], [0, 0, 100], [33.3, 12.1, 0.5]];
  const buf = new Int32Array(64);
  F.spatial = { xs: Array.from(xs), zs: Array.from(zs), alive: Array.from(alive), queries: q, results: q.map(([x, z, rr]) => Array.from(buf.subarray(0, hash.query(x, z, rr, buf)))) };

  // ---------- slots
  const slots = new Slots(16);
  const slotLog: number[] = [];
  const sl = new Rng(5);
  for (let i = 0; i < 80; i++) {
    if (sl.chance(0.6)) slotLog.push(slots.alloc());
    else {
      const j = sl.int(0, 15);
      slots.release(j);
      slotLog.push(-100 - j);
    }
  }
  slotLog.push(slots.count, slots.aliveCount);
  F.slots = slotLog;

  // ---------- balanço, fases, ondas
  const ms = Array.from({ length: 120 }, (_, i) => -1.5 + i * 0.3711);
  F.minutes = ms;
  F.expectedDps = ms.map(expectedDps);
  F.pressureAt = ms.map(pressureAt);
  F.powerOffsetForStage = [0, 1, 2, 3, 4, 5].map(powerOffsetForStage);
  const lv = Array.from({ length: 90 }, (_, i) => i);
  F.xpForLevelFormula = lv.map(xpForLevelFormula);
  F.xpForLevel = lv.map(xpForLevel);
  const fracs = [0, 0.1, 0.25, 1 / 3, 0.5, 0.625, 0.75, 0.9, 1];
  F.fracs = fracs;
  F.markSec = [1, 2, 3].map((s) => fracs.map((f) => markSec(s, f)));
  F.stageDefIndex = [-2, -1, 0, 1, 2, 3, 4, 9].map((n) => [n, STAGES.indexOf(stageDef(n))]);
  const tables = [WAVES, WAVES_ACT2, WAVES_ACT3];
  const mins = Array.from({ length: 90 }, (_, i) => i * 0.5 - 1);
  F.segMinutes = mins;
  F.segmentAt = tables.map((t) => mins.map((m) => t.indexOf(segmentAt(m, t))));
  F.segmentAvgHp = tables.map((t) => t.map(segmentAvgHp));
  const er = new Rng(77);
  const sc: number[][] = [];
  for (let i = 0; i < 240; i++) {
    const ti = er.int(0, 2);
    const ctx = {
      t: er.range(0, 1500), playerLevel: er.int(1, 60), endlessSec: er.chance(0.4) ? er.range(1, 900) : 0,
      waves: tables[ti], hpMult: er.range(0.5, 3), dmgMult: er.range(0.5, 3),
      powerOffsetSec: er.chance(0.5) ? er.pick([0, 480, 900]) : undefined,
    };
    const o = enemyScaling(ctx);
    sc.push([ti, ctx.t, ctx.playerLevel, ctx.endlessSec, ctx.hpMult, ctx.dmgMult, ctx.powerOffsetSec ?? -1, o.hp, o.dmg]);
  }
  F.enemyScaling = sc;

  // ---------- inimigos, loja, essência, conquistas
  F.isBossLike = ENEMIES.map(isBossLike);
  F.shopCost = SHOP.map((s) => Array.from({ length: s.maxLevel + 1 }, (_, l) => shopCost(s, l)));
  const xr = new Rng(88);
  const es: number[][] = [];
  for (let i = 0; i < 150; i++) {
    const g = xr.range(0, 4000), k = xr.int(0, 6000), s = xr.range(0, 2400), won = xr.chance(0.5);
    es.push([g, k, s, won ? 1 : 0, essenceFromRun(g, k, s, won)]);
  }
  F.essenceFromRun = es;
  const ar = new Rng(99);
  const runs: [RunSummary, boolean[]][] = [];
  for (let i = 0; i < 120; i++) {
    const rs: RunSummary = {
      character: 'renato', seconds: ar.range(0, 1500), overtimeSec: 0, kills: ar.int(0, 3000), level: ar.int(1, 45),
      gold: ar.int(0, 500), maxGold: ar.int(0, 600), won: ar.chance(0.3), minibossKilled: ar.chance(0.4),
      evolutions: ar.int(0, 2), villains: ar.int(0, 4), reaperKilled: ar.chance(0.1), acts: ar.int(0, 3), stage: ar.int(1, 3),
      nightmare: ar.int(0, 3), items: ar.int(0, 16),
      killsByEnemy: ar.chance(0.3) ? { mimic: ar.int(0, 2) } : {},
      killsByWeapon: ar.chance(0.5) ? { sun_halo: ar.int(0, 800), solar_crown: ar.int(0, 600) } : {},
      damageByWeapon: {},
    };
    runs.push([rs, ACHIEVEMENTS.map((a) => a.check(rs))]);
  }
  F.achievementIds = ACHIEVEMENTS.map((a) => a.id);
  F.achievements = runs;
  write(FIX, clean(F));
});
