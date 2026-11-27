import type { Modifier } from '../core/stats';

export type WeaponKind =
  | 'bolt' | 'orbit' | 'aura' | 'chain' | 'pool' | 'boomerang' | 'cone' | 'mine' | 'rain' | 'laser';

export interface WeaponStats {
  damage: number;
  /** Segundos entre ativações (para órbita: não usado; aura/laser: intervalo de tick/descanso). */
  cooldown: number;
  amount: number;
  area: number;
  duration: number;
  speed: number;
  pierce: number;
  knockback: number;
  crit: number;
  /** Dano por segundo de queimadura aplicado. */
  burn: number;
  /** Fração de lentidão aplicada (0..0.8). */
  slow: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  kind: WeaponKind;
  color: number;
  base: WeaponStats;
  /** Somado a cada nível (multiplicado pela raridade). */
  perLevel: Partial<WeaponStats>;
  maxLevel: number;
  evolution?: { into: string; requires: string };
  evolved?: boolean;
}

export interface PassiveDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  perLevel: Modifier[];
  maxLevel: number;
}

export type EnemyBehavior =
  | 'chase' | 'ranged' | 'bomber' | 'flyer' | 'summoner' | 'splitter' | 'miniboss' | 'boss';

export type EnemyShape =
  | 'blob' | 'spike' | 'cube' | 'eye' | 'bomb' | 'wisp' | 'totem' | 'split' | 'mini' | 'boss';

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  behavior: EnemyBehavior;
  shape: EnemyShape;
  color: number;
  scale: number;
  /** 0 = sofre knockback total, 1 = imune. */
  kbResist: number;
  splitInto?: string;
}

export interface WaveSegment {
  /** Minuto inicial (inclusivo). */
  from: number;
  to: number;
  /** Inimigos por segundo. */
  rate: number;
  maxAlive: number;
  mix: { id: string; w: number }[];
}

export type WaveEventType = 'elite' | 'ring' | 'meteors' | 'rush' | 'miniboss' | 'boss';

export interface WaveEvent {
  at: number;
  type: WaveEventType;
  enemy?: string;
  count?: number;
  message: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  color: number;
  weapon: string;
  desc: string;
  passiveDesc: string;
  mods: Modifier[];
  perLevel: Modifier[];
  dashCooldown: number;
  unlock: { cost?: number; achievement?: string };
}

export interface ShopDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  mods?: Modifier[];
}
