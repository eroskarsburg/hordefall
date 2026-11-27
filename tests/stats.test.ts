import { describe, expect, it } from 'vitest';
import { computeStat, scaleModifier, StatSheet, BASE_STATS } from '../src/core/stats';
import { computeWeaponStats, emptyWeaponStats, addScaled } from '../src/game/weaponStats';
import { WEAPON_BY_ID } from '../src/content/weapons';

describe('modificadores de stats', () => {
  it('aplica (base + Σflat) × (1 + Σpct) × Πmult', () => {
    const mods = [
      { stat: 'damage' as const, flat: 1 },
      { stat: 'damage' as const, pct: 0.5 },
      { stat: 'damage' as const, pct: 0.5 },
      { stat: 'damage' as const, mult: 2 },
      { stat: 'area' as const, flat: 100 },
    ];
    expect(computeStat(1, mods, 'damage')).toBeCloseTo((1 + 1) * 2 * 2);
  });

  it('pct negativo não deixa o stat negativo', () => {
    expect(computeStat(10, [{ stat: 'moveSpeed', pct: -3 }], 'moveSpeed')).toBe(0);
  });

  it('StatSheet recalcula ao adicionar e incrementa a versão', () => {
    const s = new StatSheet({ ...BASE_STATS });
    const v0 = s.version;
    expect(s.get('maxHp')).toBe(100);
    s.add({ stat: 'maxHp', flat: 20 });
    s.add([{ stat: 'maxHp', pct: 0.1 }]);
    expect(s.get('maxHp')).toBeCloseTo(132);
    expect(s.version).toBe(v0 + 2);
  });

  it('StatSheet aplica pisos de segurança', () => {
    const s = new StatSheet({ ...BASE_STATS });
    s.add({ stat: 'moveSpeed', pct: -0.99 });
    expect(s.get('moveSpeed')).toBe(2);
  });

  it('scaleModifier escala flat/pct e a parte excedente de mult', () => {
    const m = scaleModifier({ stat: 'damage', flat: 2, pct: 0.1, mult: 1.2 }, 2);
    expect(m.flat).toBe(4);
    expect(m.pct).toBeCloseTo(0.2);
    expect(m.mult).toBeCloseTo(1.4);
  });
});

describe('stats de arma', () => {
  it('combina base, bônus e stats do jogador', () => {
    const def = WEAPON_BY_ID.arcane_bolt;
    const bonus = emptyWeaponStats();
    addScaled(bonus, def.perLevel, 2); // dois níveis comuns
    const s = { ...BASE_STATS, damage: 1.5, attackSpeed: 2, amount: 1 };
    const out = computeWeaponStats(def, bonus, s, emptyWeaponStats());
    expect(out.damage).toBeCloseTo((def.base.damage + 8) * 1.5);
    expect(out.cooldown).toBeCloseTo((def.base.cooldown - 0.12) / 2);
    expect(out.amount).toBe(1 + 1 + 1);
  });

  it('recarga nunca cai abaixo de 25% da base (antes da vel. de ataque)', () => {
    const def = WEAPON_BY_ID.chain_spark;
    const bonus = emptyWeaponStats();
    bonus.cooldown = -100;
    const out = computeWeaponStats(def, bonus, BASE_STATS, emptyWeaponStats());
    expect(out.cooldown).toBeCloseTo(def.base.cooldown * 0.25);
  });
});
