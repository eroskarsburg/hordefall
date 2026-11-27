import { describe, expect, it } from 'vitest';
import { Rng, weightedIndex } from '../src/core/rng';
import {
  MAX_WEAPONS, candidates, rarityWeights, rollOptions, rollRarity, describeOption, type Loadout,
} from '../src/game/upgrades';
import { BASE_WEAPONS } from '../src/content/weapons';

describe('RNG com seed', () => {
  it('é reproduzível', () => {
    const a = new Rng(1234);
    const b = new Rng(1234);
    const sa = Array.from({ length: 50 }, () => a.next());
    const sb = Array.from({ length: 50 }, () => b.next());
    expect(sa).toEqual(sb);
    expect(new Set(sa).size).toBe(50);
    for (const v of sa) expect(v >= 0 && v < 1).toBe(true);
  });

  it('seeds diferentes divergem', () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('int é inclusivo', () => {
    const r = new Rng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });
});

describe('sorteio ponderado', () => {
  it('respeita os pesos', () => {
    const r = new Rng(42);
    const counts = [0, 0, 0];
    for (let i = 0; i < 20000; i++) counts[weightedIndex([1, 3, 0], r.next())]++;
    expect(counts[2]).toBe(0);
    expect(counts[1] / counts[0]).toBeGreaterThan(2.6);
    expect(counts[1] / counts[0]).toBeLessThan(3.4);
  });

  it('retorna -1 sem pesos válidos', () => {
    expect(weightedIndex([0, -1], 0.5)).toBe(-1);
  });

  it('sorte aumenta raridades altas', () => {
    const w0 = rarityWeights(0);
    const w1 = rarityWeights(1);
    expect(w1[3] / w1[0]).toBeGreaterThan(w0[3] / w0[0]);
    const r = new Rng(7);
    let lucky = 0;
    let unlucky = 0;
    for (let i = 0; i < 5000; i++) {
      if (rollRarity(r, 1) >= 2) lucky++;
      if (rollRarity(r, 0) >= 2) unlucky++;
    }
    expect(lucky).toBeGreaterThan(unlucky * 2);
  });
});

describe('opções de level-up', () => {
  const base: Loadout = {
    weapons: [{ id: 'arcane_bolt', level: 1, maxLevel: 5 }],
    passives: [],
  };

  it('sorteia 3 opções distintas', () => {
    const r = new Rng(5);
    for (let k = 0; k < 100; k++) {
      const opts = rollOptions(r, base, new Set(), 0);
      expect(opts).toHaveLength(3);
      expect(new Set(opts.map((o) => o.id)).size).toBe(3);
    }
  });

  it('não oferece armas novas com os slots cheios', () => {
    const full: Loadout = {
      weapons: BASE_WEAPONS.slice(0, MAX_WEAPONS).map((w) => ({ id: w.id, level: 5, maxLevel: 5 })),
      passives: [],
    };
    const c = candidates(full, new Set());
    expect(c.some((x) => x.type === 'newWeapon' || x.type === 'weaponUp')).toBe(false);
  });

  it('banir remove do pool', () => {
    const c = candidates(base, new Set(['arcane_bolt', 'orbit_blades']));
    expect(c.some((x) => x.id === 'arcane_bolt' || x.id === 'orbit_blades')).toBe(false);
  });

  it('não oferece a arma base depois de evoluída', () => {
    const evolved: Loadout = { weapons: [{ id: 'arcane_storm', level: 5, maxLevel: 5 }], passives: [] };
    expect(candidates(evolved, new Set()).some((x) => x.id === 'arcane_bolt')).toBe(false);
  });

  it('completa com ouro/cura quando o pool esgota', () => {
    const opts = rollOptions(new Rng(1), base, new Set(), 0, 3, new Set(candidates(base, new Set()).map((c) => c.id)));
    expect(opts.map((o) => o.type)).toEqual(['heal', 'gold']);
  });

  it('gera texto para todas as opções', () => {
    const opts = rollOptions(new Rng(3), base, new Set(), 0.5, 3);
    for (const o of opts) {
      const t = describeOption(o, 1);
      expect(t.title.length).toBeGreaterThan(0);
      expect(t.lines.length).toBeGreaterThan(0);
    }
  });
});
