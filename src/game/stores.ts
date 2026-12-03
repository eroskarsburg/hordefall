import { Slots } from '../core/slots';

export const ENEMY_CAP = 1400;
export const PROJ_CAP = 2400;
export const PICKUP_CAP = 1600;
export const AREA_CAP = 400;
/** Slots de cooldown de acerto por inimigo (um por arma equipada). */
export const HIT_SLOTS = 8;

export class EnemyStore {
  readonly s = new Slots(ENEMY_CAP);
  readonly type = new Int16Array(ENEMY_CAP);
  readonly x = new Float32Array(ENEMY_CAP);
  readonly y = new Float32Array(ENEMY_CAP);
  readonly z = new Float32Array(ENEMY_CAP);
  readonly px = new Float32Array(ENEMY_CAP);
  readonly py = new Float32Array(ENEMY_CAP);
  readonly pz = new Float32Array(ENEMY_CAP);
  /** Knockback. */
  readonly kbx = new Float32Array(ENEMY_CAP);
  readonly kbz = new Float32Array(ENEMY_CAP);
  /** Dash (chefes). */
  readonly dvx = new Float32Array(ENEMY_CAP);
  readonly dvz = new Float32Array(ENEMY_CAP);
  readonly dashT = new Float32Array(ENEMY_CAP);
  readonly hp = new Float32Array(ENEMY_CAP);
  readonly maxHp = new Float32Array(ENEMY_CAP);
  readonly dmg = new Float32Array(ENEMY_CAP);
  readonly speed = new Float32Array(ENEMY_CAP);
  readonly radius = new Float32Array(ENEMY_CAP);
  readonly scale = new Float32Array(ENEMY_CAP);
  readonly flash = new Float32Array(ENEMY_CAP);
  readonly burnT = new Float32Array(ENEMY_CAP);
  readonly burnDps = new Float32Array(ENEMY_CAP);
  readonly burnTick = new Float32Array(ENEMY_CAP);
  readonly burnSlot = new Int8Array(ENEMY_CAP);
  readonly slowT = new Float32Array(ENEMY_CAP);
  readonly slowAmt = new Float32Array(ENEMY_CAP);
  /** Recarga do ataque de contato. */
  readonly atkT = new Float32Array(ENEMY_CAP);
  /** Timer genérico de comportamento (tiro, invocação, pavio). */
  readonly stateT = new Float32Array(ENEMY_CAP);
  readonly state = new Uint8Array(ENEMY_CAP);
  readonly facing = new Float32Array(ENEMY_CAP);
  readonly phase = new Float32Array(ENEMY_CAP);
  readonly elite = new Uint8Array(ENEMY_CAP);
  /** Instante do primeiro acerto (-1 = intacto): mede o TTK. */
  readonly hit0 = new Float32Array(ENEMY_CAP);
  /** Armadura plana (subtrai de cada acerto direto). */
  readonly armor = new Float32Array(ENEMY_CAP);
  /** Afixos de elite (máscara AF_* em game/scaling.ts) e seus estados. */
  readonly affix = new Uint8Array(ENEMY_CAP);
  readonly shield = new Float32Array(ENEMY_CAP);
  readonly shieldMax = new Float32Array(ENEMY_CAP);
  readonly shieldT = new Float32Array(ENEMY_CAP);
  readonly immuneT = new Float32Array(ENEMY_CAP);
  readonly affixT = new Float32Array(ENEMY_CAP);
  readonly wardT = new Float32Array(ENEMY_CAP);
  readonly summonT = new Float32Array(ENEMY_CAP);
  /** Buff da aura de um elite Profanador (s restantes). */
  readonly buffT = new Float32Array(ENEMY_CAP);
  /** Congelamento (s restantes), imunidade após descongelar e acúmulos de Resfriado. */
  readonly frozenT = new Float32Array(ENEMY_CAP);
  readonly freezeImmT = new Float32Array(ENEMY_CAP);
  readonly chill = new Uint8Array(ENEMY_CAP);
  readonly chillT = new Float32Array(ENEMY_CAP);
  readonly hitCd = new Float32Array(ENEMY_CAP * HIT_SLOTS);
}

export const PK_STRAIGHT = 0;
export const PK_HOMING = 1;
export const PK_BOOMERANG = 2;

export class ProjStore {
  readonly s = new Slots(PROJ_CAP);
  readonly x = new Float32Array(PROJ_CAP);
  readonly y = new Float32Array(PROJ_CAP);
  readonly z = new Float32Array(PROJ_CAP);
  readonly px = new Float32Array(PROJ_CAP);
  readonly py = new Float32Array(PROJ_CAP);
  readonly pz = new Float32Array(PROJ_CAP);
  readonly vx = new Float32Array(PROJ_CAP);
  readonly vz = new Float32Array(PROJ_CAP);
  readonly speed = new Float32Array(PROJ_CAP);
  readonly dmg = new Float32Array(PROJ_CAP);
  readonly crit = new Float32Array(PROJ_CAP);
  readonly kb = new Float32Array(PROJ_CAP);
  readonly life = new Float32Array(PROJ_CAP);
  readonly t = new Float32Array(PROJ_CAP);
  /** Parâmetro extra por tipo (bumerangue: tempo de ida). */
  readonly aux = new Float32Array(PROJ_CAP);
  readonly radius = new Float32Array(PROJ_CAP);
  readonly pierce = new Int16Array(PROJ_CAP);
  /** 0 = jogador, 1 = inimigo */
  readonly owner = new Uint8Array(PROJ_CAP);
  readonly kind = new Uint8Array(PROJ_CAP);
  readonly slot = new Int8Array(PROJ_CAP);
  readonly target = new Int32Array(PROJ_CAP);
  readonly last0 = new Int32Array(PROJ_CAP);
  readonly last1 = new Int32Array(PROJ_CAP);
  readonly color = new Uint32Array(PROJ_CAP);
  /** 0 orbe, 1 disco */
  readonly visual = new Uint8Array(PROJ_CAP);
  /** Arte (VFX.*, src/content/vfx.ts); 0 = derivada da arma do slot. */
  readonly art = new Uint8Array(PROJ_CAP);
}

export const PU_XP = 0;
export const PU_GOLD = 1;
export const PU_HEART = 2;
export const PU_MAGNET = 3;

export class PickupStore {
  readonly s = new Slots(PICKUP_CAP);
  readonly x = new Float32Array(PICKUP_CAP);
  readonly y = new Float32Array(PICKUP_CAP);
  readonly z = new Float32Array(PICKUP_CAP);
  readonly px = new Float32Array(PICKUP_CAP);
  readonly py = new Float32Array(PICKUP_CAP);
  readonly pz = new Float32Array(PICKUP_CAP);
  readonly value = new Float32Array(PICKUP_CAP);
  readonly type = new Uint8Array(PICKUP_CAP);
  readonly attract = new Uint8Array(PICKUP_CAP);
  readonly vel = new Float32Array(PICKUP_CAP);
  readonly age = new Float32Array(PICKUP_CAP);
}

export const AR_POOL = 0;
export const AR_STRIKE = 1;
export const AR_MINE = 2;
export const AR_TELEGRAPH = 3;
export const AR_BLAST = 4;

/** Origem das áreas que ferem o jogador. */
export const AS_BOSS = 0;
export const AS_METEOR = 1;
export const AS_HANDS = 2;
export const AREA_SOURCE_NAMES = ['golpe de vilão', 'brasa infernal', 'Mãos da Cova'] as const;

export class AreaStore {
  readonly s = new Slots(AREA_CAP);
  readonly x = new Float32Array(AREA_CAP);
  readonly z = new Float32Array(AREA_CAP);
  readonly y = new Float32Array(AREA_CAP);
  readonly r = new Float32Array(AREA_CAP);
  readonly life = new Float32Array(AREA_CAP);
  readonly maxLife = new Float32Array(AREA_CAP);
  readonly delay = new Float32Array(AREA_CAP);
  readonly maxDelay = new Float32Array(AREA_CAP);
  readonly dmg = new Float32Array(AREA_CAP);
  readonly crit = new Float32Array(AREA_CAP);
  readonly kb = new Float32Array(AREA_CAP);
  readonly tickT = new Float32Array(AREA_CAP);
  readonly slow = new Float32Array(AREA_CAP);
  readonly burn = new Float32Array(AREA_CAP);
  readonly kind = new Uint8Array(AREA_CAP);
  readonly slot = new Int8Array(AREA_CAP);
  readonly color = new Uint32Array(AREA_CAP);
  /** Telegrafia que também fere inimigos (meteoros). */
  readonly hurtsEnemies = new Uint8Array(AREA_CAP);
  /** Origem (AS_*): define o nome da causa da morte. */
  readonly src = new Uint8Array(AREA_CAP);
  /** Arte (VFX.*); 0 = derivada da arma do slot. */
  readonly art = new Uint8Array(AREA_CAP);
}
