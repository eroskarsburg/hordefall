import type { Modifier } from '../core/stats';

export type WeaponKind =
  | 'bolt' | 'orbit' | 'aura' | 'chain' | 'pool' | 'boomerang' | 'cone' | 'mine' | 'rain' | 'laser'
  | 'swing' | 'bread' | 'bubble' | 'kick';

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
  /** Arma de assinatura (id do herói): só ele começa com ela; não entra no sorteio. */
  hero?: string;
}

export interface PassiveDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  perLevel: Modifier[];
  maxLevel: number;
  /** Tomo maldito: ganho forte com um custo (ex.: +dano, −vida). */
  cursed?: boolean;
}

export type EnemyBehavior =
  | 'chase' | 'ranged' | 'bomber' | 'flyer' | 'summoner' | 'splitter' | 'charger' | 'blinker'
  | 'miniboss' | 'villain' | 'boss';

export type EnemyShape =
  | 'ghoul' | 'skeleton' | 'abomination' | 'archer' | 'bloated' | 'wraith' | 'cultist' | 'crawler' | 'larva'
  | 'rat' | 'bat' | 'werewolf' | 'hound' | 'spider' | 'eye' | 'shade' | 'imp' | 'mimic'
  | 'gravedigger' | 'butcher' | 'bride' | 'witch' | 'reaper' | 'boss';

export type EnemyCategory = 'undead' | 'spirit' | 'beast' | 'aberration' | 'occult' | 'demon' | 'infernal' | 'villain' | 'boss';

export interface EnemyDef {
  id: string;
  name: string;
  category: EnemyCategory;
  /** Texto do bestiário. */
  lore: string;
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
  /** Inimigo invocado pelo `summoner` (padrão: carniçal). */
  summons?: string;
  /** Cor dos olhos/partes luminosas. */
  glow?: number;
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

export type WaveEventType =
  | 'elite' | 'ring' | 'meteors' | 'rush' | 'miniboss' | 'boss' | 'villain'
  | 'bloodmoon' | 'fog' | 'graves' | 'swarm' | 'horde';

export interface WaveEvent {
  at: number;
  type: WaveEventType;
  enemy?: string;
  count?: number;
  /** Duração (s) para eventos de clima (lua de sangue, névoa). */
  duration?: number;
  message: string;
}

export type AbilityId = 'void_rune' | 'funeral_pyre' | 'iron_wall' | 'shadow_step' | 'consecrate' | 'soul_harvest' | 'thorn_waltz'
  | 'sign_quake' | 'bread_batch' | 'nightmare' | 'pep_talk';
export type RelicId = 'cracked_grimoire' | 'ember_heart' | 'martyr_shield' | 'silver_dagger' | 'holy_rosary' | 'whispering_skull' | 'cursed_doll'
  | 'inner_peace' | 'express_bag' | 'heavy_sleep';

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  color: number;
  weapon: string;
  desc: string;
  lore: string;
  passiveDesc: string;
  mods: Modifier[];
  perLevel: Modifier[];
  dashCooldown: number;
  unlock: { cost?: number; achievement?: string };
  /** Objeto especial: efeito passivo único do herói. */
  relic: { id: RelicId; name: string; desc: string };
  /** Habilidade ativa (tecla F). */
  ability: { id: AbilityId; name: string; desc: string; cooldown: number };
  /** Notas 1..5 para a ficha do herói. */
  rating: { vida: number; dano: number; velocidade: number; controle: number };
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
