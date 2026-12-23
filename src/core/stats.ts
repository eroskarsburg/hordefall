export const STAT_IDS = [
  'maxHp', 'regen', 'armor', 'moveSpeed', 'damage', 'attackSpeed', 'area', 'amount',
  'duration', 'projSpeed', 'critChance', 'critDamage', 'lifesteal', 'magnet', 'luck',
  'xpGain', 'goldGain', 'knockback',
] as const;

export type StatId = (typeof STAT_IDS)[number];

/**
 * Modificador de atributo. Fórmula final de cada stat:
 *   final = (base + Σflat) × (1 + Σpct) × Πmult
 */
export interface Modifier {
  stat: StatId;
  flat?: number;
  pct?: number;
  mult?: number;
}

export type StatBlock = Record<StatId, number>;

export const BASE_STATS: StatBlock = {
  maxHp: 100,
  regen: 0,
  armor: 0,
  moveSpeed: 10.6,
  damage: 1,
  attackSpeed: 1,
  area: 1,
  amount: 0,
  duration: 1,
  projSpeed: 1,
  critChance: 0.05,
  critDamage: 1.5,
  lifesteal: 0,
  magnet: 4,
  luck: 0,
  xpGain: 1,
  goldGain: 1,
  knockback: 1,
};

export function computeStat(base: number, mods: readonly Modifier[], stat: StatId): number {
  let flat = 0;
  let pct = 0;
  let mult = 1;
  for (const m of mods) {
    if (m.stat !== stat) continue;
    if (m.flat) flat += m.flat;
    if (m.pct) pct += m.pct;
    if (m.mult !== undefined) mult *= m.mult;
  }
  return (base + flat) * Math.max(0, 1 + pct) * mult;
}

export function scaleModifier(m: Modifier, k: number): Modifier {
  const out: Modifier = { stat: m.stat };
  if (m.flat !== undefined) out.flat = m.flat * k;
  if (m.pct !== undefined) out.pct = m.pct * k;
  if (m.mult !== undefined) out.mult = 1 + (m.mult - 1) * k;
  return out;
}

/** Soft caps globais (configurados a partir de content/balance.ts): stat → [joelho, máximo]. */
export const STAT_SOFT_CAPS: Partial<Record<StatId, [number, number]>> = {};

/** Retorno decrescente acima do joelho: aproxima-se do máximo sem passar. */
export function softCap(v: number, knee: number, max: number): number {
  if (v <= knee) return v;
  const span = max - knee;
  return knee + span * (1 - Math.exp(-(v - knee) / span));
}

/** Ficha de atributos com cache; `version` muda a cada alteração. */
export class StatSheet {
  readonly mods: Modifier[] = [];
  private cache: StatBlock;
  private dirty = true;
  version = 0;

  constructor(readonly base: StatBlock = { ...BASE_STATS }) {
    this.cache = { ...base };
  }

  add(m: Modifier | readonly Modifier[]): void {
    if (Array.isArray(m)) this.mods.push(...(m as Modifier[]));
    else this.mods.push(m as Modifier);
    this.dirty = true;
    this.version++;
  }

  /** Tira modificadores adicionados antes (mesma referência). Para efeitos temporários. */
  remove(ms: readonly Modifier[]): void {
    for (const m of ms) {
      const k = this.mods.indexOf(m);
      if (k >= 0) this.mods.splice(k, 1);
    }
    this.dirty = true;
    this.version++;
  }

  get(id: StatId): number {
    if (this.dirty) this.recompute();
    return this.cache[id];
  }

  all(): Readonly<StatBlock> {
    if (this.dirty) this.recompute();
    return this.cache;
  }

  private recompute(): void {
    for (const id of STAT_IDS) this.cache[id] = computeStat(this.base[id], this.mods, id);
    this.cache.critChance = Math.max(0, this.cache.critChance);
    this.cache.attackSpeed = Math.max(0.1, this.cache.attackSpeed);
    this.cache.moveSpeed = Math.max(2, this.cache.moveSpeed);
    // piso: tomos malditos + Pacto de Sangue não podem zerar a vida
    this.cache.maxHp = Math.max(20, this.cache.maxHp);
    for (const id in STAT_SOFT_CAPS) {
      const c = STAT_SOFT_CAPS[id as StatId]!;
      this.cache[id as StatId] = softCap(this.cache[id as StatId], c[0], c[1]);
    }
    this.dirty = false;
  }
}
