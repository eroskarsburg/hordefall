import { Rng, weightedIndex } from '../core/rng';
import { scaleModifier, type Modifier, type StatId } from '../core/stats';
import { ITEMS_PER_FILLER_LEVELUP, ITEM_RARITY_POOL, RARITY, UPGRADE_POOL } from '../content/balance';
import { ITEMS, ITEM_BY_ID, type ItemDef } from '../content/items';
import { BASE_WEAPONS, WEAPONS, WEAPON_BY_ID } from '../content/weapons';
import { PASSIVES, PASSIVE_BY_ID } from '../content/passives';
import type { WeaponStats } from '../content/types';

export type Rarity = 0 | 1 | 2 | 3 | 4;
export const RARITY_NAMES = RARITY.names;
export const RARITY_MULT = RARITY.mult;
export const RARITY_BASE_WEIGHTS = RARITY.baseWeights;
export const RARITY_COLORS = RARITY.colors;

export const MAX_WEAPONS = UPGRADE_POOL.maxWeapons;
export const MAX_PASSIVES = UPGRADE_POOL.maxPassives;

export type OptionType = 'newWeapon' | 'weaponUp' | 'newPassive' | 'passiveUp' | 'statBuff' | 'gold' | 'heal' | 'item';

export interface UpgradeOption {
  type: OptionType;
  id: string;
  rarity: Rarity;
  mod?: Modifier;
  /** Preço em ouro (ofertas do mercador). */
  price?: number;
  /** Já comprado (mercador). */
  sold?: boolean;
}

export interface Loadout {
  weapons: { id: string; level: number; maxLevel: number }[];
  passives: { id: string; level: number; maxLevel: number }[];
}

/** Arma base de cada evolução. */
export const EVOLVED_FROM: Record<string, string> = {};
for (const w of WEAPONS) if (w.evolution) EVOLVED_FROM[w.evolution.into] = w.id;

/** Pesos de raridade: a sorte multiplica as raridades altas exponencialmente (ver RARITY). */
export function rarityWeights(luck: number): number[] {
  const l = Math.max(0, luck);
  return RARITY_BASE_WEIGHTS.map((w, i) => w * Math.pow(1 + l * RARITY.luckGain, i));
}

export function rollRarity(rng: Rng, luck: number): Rarity {
  return Math.max(0, weightedIndex(rarityWeights(luck), rng.next())) as Rarity;
}

/** Sorteia um item (raridade pela sorte; se não houver item daquela raridade, desce). */
/** Raridades usadas pelos itens (índices de RARITY): Comum, Incomum, Raro, Lendário. */
export const ITEM_RARITIES = [0, 1, 2, 4] as const;

/** Pesos [C, I, R, L] para o minuto da rodada (ou Noite/premium), deslocados pela sorte. */
export function itemWeightsAt(minute: number, night: boolean, premium: boolean, luck: number): number[] {
  let base: readonly number[] = ITEM_RARITY_POOL.byMinute[0][1];
  for (const [m, wts] of ITEM_RARITY_POOL.byMinute) if (minute >= m) base = wts;
  if (night) base = ITEM_RARITY_POOL.night;
  if (premium) base = ITEM_RARITY_POOL.premium;
  const w = [...base];
  const shift = Math.min(w[0], Math.max(0, luck) * ITEM_RARITY_POOL.luckShift);
  w[0] -= shift;
  w[1] += shift * 0.5;
  w[2] += shift * 0.35;
  w[3] += shift * 0.15;
  return w;
}

/**
 * Sorteia um item: raridade pelos pesos (ou a padrão do início da rodada) e, se não houver
 * item daquela raridade disponível, desce até achar. `minRarity` é um índice de RARITY.
 */
export function rollItem(rng: Rng, luck: number, available: readonly ItemDef[], minRarity = 0, weights?: number[]): ItemDef | null {
  if (!available.length) return null;
  const wts = weights ?? itemWeightsAt(0, false, false, luck);
  let k = weightedIndex(wts, rng.next());
  while (k < ITEM_RARITIES.length - 1 && ITEM_RARITIES[k] < minRarity) k++;
  for (; k >= 0; k--) {
    const pool = available.filter((i) => i.rarity === ITEM_RARITIES[k]);
    if (pool.length) return rng.pick(pool);
  }
  return rng.pick(available);
}

interface Candidate {
  type: OptionType;
  id: string;
  w: number;
}

export function candidates(l: Loadout, banished: ReadonlySet<string>): Candidate[] {
  const out: Candidate[] = [];
  const W = UPGRADE_POOL.weights;
  const ownedBase = new Set<string>();
  for (const w of l.weapons) {
    ownedBase.add(w.id);
    if (EVOLVED_FROM[w.id]) ownedBase.add(EVOLVED_FROM[w.id]);
  }
  const ownedP = new Set(l.passives.map((p) => p.id));

  for (const w of l.weapons) if (w.level < w.maxLevel && !banished.has(w.id)) out.push({ type: 'weaponUp', id: w.id, w: W.weaponUp });
  if (l.weapons.length < MAX_WEAPONS)
    for (const d of BASE_WEAPONS) if (!ownedBase.has(d.id) && !banished.has(d.id)) out.push({ type: 'newWeapon', id: d.id, w: W.newWeapon });
  for (const p of l.passives) if (p.level < p.maxLevel && !banished.has(p.id)) out.push({ type: 'passiveUp', id: p.id, w: W.passiveUp });
  if (l.passives.length < MAX_PASSIVES)
    for (const d of PASSIVES)
      if (!ownedP.has(d.id) && !banished.has(d.id)) out.push({ type: 'newPassive', id: d.id, w: d.cursed ? W.cursedPassive : W.newPassive });
  return out;
}

/**
 * Sorteia até `count` opções distintas (sem reposição).
 * Se faltar opção (armas e tomos no máximo), completa com ITENS (quando `items` é dado) e só
 * depois com ouro/cura — assim o fim da run continua tendo decisões.
 */
export function rollOptions(
  rng: Rng,
  l: Loadout,
  banished: ReadonlySet<string>,
  luck: number,
  count = 3,
  exclude: ReadonlySet<string> = new Set(),
  items?: readonly ItemDef[],
  itemWeights?: number[],
): UpgradeOption[] {
  const pool = candidates(l, banished).filter((c) => !exclude.has(c.id));
  const out: UpgradeOption[] = [];
  while (out.length < count && pool.length > 0) {
    const k = weightedIndex(pool.map((c) => c.w), rng.next());
    const c = pool.splice(k, 1)[0];
    const isNew = c.type === 'newWeapon' || c.type === 'newPassive';
    out.push({ type: c.type, id: c.id, rarity: isNew ? 0 : rollRarity(rng, luck) });
  }
  if (items) {
    const avail = items.filter((i) => !exclude.has(i.id));
    let added = 0;
    for (let tries = 0; out.length < count && added < ITEMS_PER_FILLER_LEVELUP && tries < 12; tries++) {
      const it = rollItem(rng, luck, avail, 0, itemWeights);
      if (!it) break;
      if (out.some((o) => o.id === it.id)) continue;
      out.push({ type: 'item', id: it.id, rarity: it.rarity });
      added++;
    }
  }
  const fillers: OptionType[] = ['heal', 'gold'];
  while (out.length < count && fillers.length > 0) {
    const t = fillers.shift()!;
    if (!exclude.has(t)) out.push({ type: t, id: t, rarity: 0 });
  }
  return out;
}
export const ITEM_POOL = ITEMS;

const SHRINE_BUFFS: Modifier[] = [
  { stat: 'damage', pct: 0.08 },
  { stat: 'attackSpeed', pct: 0.07 },
  { stat: 'area', pct: 0.08 },
  { stat: 'moveSpeed', pct: 0.06 },
  { stat: 'maxHp', flat: 15 },
  { stat: 'armor', flat: 4 },
  { stat: 'critChance', flat: 0.04 },
  { stat: 'critDamage', flat: 0.15 },
  { stat: 'xpGain', pct: 0.1 },
  { stat: 'luck', flat: 0.06 },
  { stat: 'regen', flat: 0.4 },
  { stat: 'duration', pct: 0.08 },
  { stat: 'projSpeed', pct: 0.1 },
  { stat: 'magnet', pct: 0.2 },
];

export function rollShrineBuffs(rng: Rng, luck: number, count = 3): UpgradeOption[] {
  const pool = rng.shuffle([...SHRINE_BUFFS]).slice(0, count);
  return pool.map((m) => {
    const rarity = rollRarity(rng, luck + 0.3);
    return { type: 'statBuff', id: m.stat, rarity, mod: scaleModifier(m, RARITY_MULT[rarity]) };
  });
}

// ---------- Texto ----------

export const STAT_LABELS: Record<StatId, string> = {
  maxHp: 'vida máxima', regen: 'vida/s', armor: 'armadura', moveSpeed: 'velocidade', damage: 'dano',
  attackSpeed: 'vel. de ataque', area: 'área', amount: 'projéteis', duration: 'duração', projSpeed: 'vel. de projétil',
  critChance: 'chance de crítico', critDamage: 'dano crítico', lifesteal: 'roubo de vida', magnet: 'coleta',
  luck: 'sorte', xpGain: 'XP', goldGain: 'ouro', knockback: 'empurrão',
};

const PERCENT_FLAT: ReadonlySet<StatId> = new Set(['critChance', 'critDamage', 'lifesteal', 'luck']);

const num = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return (Number.isInteger(r) ? r.toString() : r.toFixed(r * 10 === Math.round(r * 10) ? 1 : 2)).replace('.', ',');
};
const pct = (v: number) => `${num(v * 100)}%`;
const sign = (v: number) => (v >= 0 ? '+' : '');

export function describeModifier(m: Modifier): string {
  const label = STAT_LABELS[m.stat];
  if (m.pct) return `${sign(m.pct)}${pct(m.pct)} ${label}`;
  if (m.flat) return PERCENT_FLAT.has(m.stat) ? `${sign(m.flat)}${pct(m.flat)} ${label}` : `${sign(m.flat)}${num(m.flat)} ${label}`;
  if (m.mult) return `×${num(m.mult)} ${label}`;
  return label;
}

export function describeWeaponGain(per: Partial<WeaponStats>, k: number): string[] {
  const lines: string[] = [];
  const f = (key: keyof WeaponStats) => (per[key] ?? 0) * k;
  if (f('damage')) lines.push(`+${num(f('damage'))} dano`);
  if (f('cooldown')) lines.push(`${num(f('cooldown'))}s recarga`);
  if (f('amount')) lines.push(`+${num(f('amount'))} quantidade`);
  if (f('area')) lines.push(`+${pct(f('area'))} área`);
  if (f('duration')) lines.push(`+${pct(f('duration'))} duração`);
  if (f('speed')) lines.push(`+${num(f('speed'))} velocidade`);
  if (f('pierce')) lines.push(`+${num(f('pierce'))} perfuração`);
  if (f('burn')) lines.push(`+${num(f('burn'))} queimadura/s`);
  if (f('crit')) lines.push(`+${pct(f('crit'))} crítico`);
  if (f('slow')) lines.push(`+${pct(f('slow'))} lentidão`);
  if (f('knockback')) lines.push(`+${num(f('knockback'))} empurrão`);
  return lines;
}

export interface OptionText {
  icon: string;
  title: string;
  tag: string;
  lines: string[];
}

export function describeOption(o: UpgradeOption, currentLevel = 0): OptionText {
  const k = RARITY_MULT[o.rarity];
  switch (o.type) {
    case 'newWeapon': {
      const d = WEAPON_BY_ID[o.id];
      return { icon: d.icon, title: d.name, tag: 'Nova arma', lines: [d.desc] };
    }
    case 'weaponUp': {
      const d = WEAPON_BY_ID[o.id];
      return { icon: d.icon, title: d.name, tag: `Nível ${currentLevel + 1}`, lines: describeWeaponGain(d.perLevel, k) };
    }
    case 'newPassive': {
      const d = PASSIVE_BY_ID[o.id];
      return { icon: d.icon, title: d.name, tag: d.cursed ? 'Tomo maldito' : 'Novo tomo', lines: d.perLevel.map(describeModifier) };
    }
    case 'passiveUp': {
      const d = PASSIVE_BY_ID[o.id];
      return { icon: d.icon, title: d.name, tag: `Nível ${currentLevel + 1}`, lines: d.perLevel.map((m) => describeModifier(scaleModifier(m, k))) };
    }
    case 'statBuff':
      return { icon: 'statBuff', title: 'Bênção do Santuário', tag: 'Permanente', lines: [describeModifier(o.mod!)] };
    case 'item': {
      const d = ITEM_BY_ID[o.id];
      return { icon: d.icon, title: d.name, tag: `Item `, lines: [d.desc] };
    }
    case 'gold':
      return { icon: 'goldGain', title: 'Bolsa de Ouro', tag: 'Recompensa', lines: [`+${UPGRADE_POOL.fillerGold} de ouro`] };
    case 'heal':
      return { icon: 'heal', title: 'Poção Vital', tag: 'Recompensa', lines: [`Recupera ${Math.round(UPGRADE_POOL.fillerHealPct * 100)}% da vida`] };
  }
}