import { StatSheet } from '../core/stats';
import { PLAYER } from '../content/balance';
import { silverDagger, useAbility } from './abilities';
import { onItemJump } from './items';
import type { CharacterDef } from '../content/types';
import { PLAY_HALF } from './terrain';
import type { WeaponInst } from './weapons';
import type { World } from './world';

export interface InputFrame {
  /** Direção desejada no mundo (comprimento <= 1). */
  mx: number;
  mz: number;
  jump: boolean;
  jumpHeld: boolean;
  dash: boolean;
  dashHeld: boolean;
  interact: boolean;
  /** Habilidade ativa do herói. */
  ability: boolean;
  /** Direção para onde a câmera olha (mira manual). */
  aimX: number;
  aimZ: number;
}

export const EMPTY_INPUT: InputFrame = {
  mx: 0, mz: 0, jump: false, jumpHeld: false, dash: false, dashHeld: false, interact: false, ability: false, aimX: 0, aimZ: 1,
};

export const PLAYER_RADIUS = 0.6;
// Física (valores em content/balance.ts → PLAYER)
const GRAVITY = PLAYER.gravity;
const JUMP_V = PLAYER.jumpV;
const GROUND_RESPONSE = PLAYER.groundResponse;
const AIR_ACCEL = PLAYER.airAccel;
/** Inclinação (subida/unidade) a partir da qual a encosta vira parede (~49°). */
export const CLIFF_GRADE = PLAYER.cliffGrade;
const UPHILL_SLOW_FROM = PLAYER.uphillSlowFrom;

export interface OwnedPassive {
  id: string;
  level: number;
  maxLevel: number;
}

export class Player {
  x = 0;
  y = 0;
  z = 0;
  px = 0;
  py = 0;
  pz = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  onGround = true;
  sliding = false;
  facing = 0;
  hp: number;
  level = 1;
  xp = 0;
  xpNext: number;
  gold = 0;
  kills = 0;
  dashCd = 0;
  dashT = 0;
  iframes = 0;
  jumpBuffer = 0;
  coyote = 0;
  hurtFlash = 0;
  weapons: WeaponInst[] = [];
  passives: OwnedPassive[] = [];
  rerolls = 0;
  banishes = 0;
  skips = 0;
  revives = 0;

  constructor(readonly char: CharacterDef, readonly stats: StatSheet, xpNext: number) {
    this.hp = stats.get('maxHp');
    this.xpNext = xpNext;
  }

  get speed2d(): number {
    return Math.hypot(this.vx, this.vz);
  }
}

const tmp = { x: 0, z: 0 };

export function updatePlayer(w: World, input: InputFrame, dt: number): void {
  const p = w.player;
  const t = w.terrain;
  const spd = p.stats.get('moveSpeed');
  p.px = p.x;
  p.py = p.y;
  p.pz = p.z;
  p.dashCd -= dt;
  p.dashT -= dt;
  p.iframes -= dt;
  p.jumpBuffer -= dt;
  p.coyote -= dt;
  p.hurtFlash -= dt;

  let mx = input.mx;
  let mz = input.mz;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) {
    mx /= ml;
    mz /= ml;
  }

  if (input.jump) p.jumpBuffer = 0.14;

  if (input.dash && p.dashCd <= 0) {
    let dx = mx;
    let dz = mz;
    if (Math.hypot(dx, dz) < 0.1) {
      dx = Math.sin(p.facing);
      dz = Math.cos(p.facing);
    }
    const l = Math.hypot(dx, dz) || 1;
    const dashSpeed = Math.max(spd * PLAYER.dashSpeedMult, p.speed2d);
    p.vx = (dx / l) * dashSpeed;
    p.vz = (dz / l) * dashSpeed;
    p.dashT = PLAYER.dashTime;
    p.dashCd = p.char.dashCooldown;
    p.iframes = Math.max(p.iframes, PLAYER.dashIframes);
    w.fx.sfx('dash');
  }

  // Pulo (com buffer e coyote time). Pular no tick do pouso preserva o momentum (bhop).
  if (p.jumpBuffer > 0 && (p.onGround || p.coyote > 0)) {
    p.vy = JUMP_V;
    p.onGround = false;
    p.coyote = 0;
    p.jumpBuffer = 0;
    const s = p.speed2d;
    if (s > spd * 0.5) {
      const boost = Math.min(1.05, (spd * 2.4) / s);
      p.vx *= boost;
      p.vz *= boost;
    }
    w.fx.sfx('jump');
    onItemJump(w);
  }

  p.sliding = p.onGround && input.dashHeld && p.dashT <= 0 && p.speed2d > spd * 0.5;

  if (p.dashT > 0) {
    // mantém a velocidade do dash
  } else if (p.onGround) {
    if (p.sliding) {
      const gx = t.gradX(p.x, p.z);
      const gz = t.gradZ(p.x, p.z);
      p.vx -= gx * 30 * dt;
      p.vz -= gz * 30 * dt;
      const drag = 1 - 0.5 * dt;
      p.vx *= drag;
      p.vz *= drag;
      p.vx += mx * 6 * dt;
      p.vz += mz * 6 * dt;
    } else {
      const k = 1 - Math.exp(-GROUND_RESPONSE * dt);
      p.vx += (mx * spd - p.vx) * k;
      p.vz += (mz * spd - p.vz) * k;
    }
  } else {
    // Ar: mantém momentum, controle leve sem ultrapassar a velocidade atual.
    const before = Math.max(p.speed2d, spd);
    p.vx += mx * AIR_ACCEL * dt;
    p.vz += mz * AIR_ACCEL * dt;
    const after = p.speed2d;
    if (after > before) {
      p.vx *= before / after;
      p.vz *= before / after;
    }
  }

  const cap = spd * PLAYER.speedCapMult;
  const s2 = p.speed2d;
  if (s2 > cap) {
    p.vx *= cap / s2;
    p.vz *= cap / s2;
  }

  // Encostas: subida forte desacelera; penhasco (CLIFF_GRADE) bloqueia a caminhada.
  // No ar, não dá para "entrar" na parede: só passa se estiver acima do chão de destino.
  let mvx = p.vx * dt;
  let mvz = p.vz * dt;
  const stepLen = Math.hypot(mvx, mvz);
  if (stepLen > 1e-5) {
    const h0 = t.height(p.x, p.z);
    const h1 = t.height(p.x + mvx, p.z + mvz);
    const grade = (h1 - h0) / stepLen;
    const blocked = p.onGround ? grade > CLIFF_GRADE : h1 > p.y + 0.25;
    if (blocked) {
      // remove a componente morro acima e mantém o deslize lateral ao longo da parede
      let gx = t.gradX(p.x, p.z);
      let gz = t.gradZ(p.x, p.z);
      const gl = Math.hypot(gx, gz) || 1;
      gx /= gl;
      gz /= gl;
      const vn = p.vx * gx + p.vz * gz;
      if (vn > 0) {
        p.vx -= vn * gx;
        p.vz -= vn * gz;
      }
      mvx = p.vx * dt;
      mvz = p.vz * dt;
      if ((t.height(p.x + mvx, p.z + mvz) - h0) / (Math.hypot(mvx, mvz) || 1) > CLIFF_GRADE) mvx = mvz = 0;
    } else if (p.onGround && grade > UPHILL_SLOW_FROM) {
      const k = Math.max(0.5, 1 - (grade - UPHILL_SLOW_FROM) * 0.6);
      mvx *= k;
      mvz *= k;
    }
  }
  const nx = p.x + mvx;
  const nz = p.z + mvz;
  if (t.pushOut(nx, nz, PLAYER_RADIUS, tmp)) {
    const cx = tmp.x - nx;
    const cz = tmp.z - nz;
    const cl = Math.hypot(cx, cz);
    if (cl > 1e-5) {
      const ux = cx / cl;
      const uz = cz / cl;
      const vn = p.vx * ux + p.vz * uz;
      if (vn < 0) {
        p.vx -= vn * ux;
        p.vz -= vn * uz;
      }
    }
  }
  p.x = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, tmp.x));
  p.z = Math.max(-PLAY_HALF, Math.min(PLAY_HALF, tmp.z));

  // Vertical.
  const h = t.height(p.x, p.z);
  if (p.onGround) {
    if (p.y - h < 0.7 && p.vy <= 0) {
      p.y = h;
      p.vy = 0;
    } else {
      p.onGround = false;
      p.coyote = 0.1;
    }
  }
  if (!p.onGround) {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= h) {
      p.y = h;
      p.vy = 0;
      p.onGround = true;
    }
  }

  if (p.speed2d > 0.5) p.facing = Math.atan2(p.vx, p.vz);

  if (p.dashT > 0 && w.relic === 'silver_dagger') silverDagger(w);
  if (input.ability) useAbility(w);

  const regen = p.stats.get('regen');
  if (regen > 0) p.hp = Math.min(p.stats.get('maxHp'), p.hp + regen * dt);
}
