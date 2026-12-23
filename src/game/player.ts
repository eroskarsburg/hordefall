import { StatSheet } from '../core/stats';
import { JUMP_GRAVITY, JUMP_VELOCITY, PLAYER } from '../content/balance';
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
  /** Tecla de deslizar segurada (segurar o dash também desliza). */
  slideHeld: boolean;
  interact: boolean;
  /** Habilidade ativa do herói. */
  ability: boolean;
  /** Direção para onde a câmera olha (mira manual). */
  aimX: number;
  aimZ: number;
}

export const EMPTY_INPUT: InputFrame = {
  mx: 0, mz: 0, jump: false, jumpHeld: false, dash: false, dashHeld: false, slideHeld: false, interact: false, ability: false, aimX: 0, aimZ: 1,
};

export const PLAYER_RADIUS = 0.6;
// Física (valores em content/balance.ts → PLAYER)
const GRAVITY = JUMP_GRAVITY;
const JUMP_V = JUMP_VELOCITY;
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
  /** Velocidade vertical do chão sob os pés no último passo (m/s): vira impulso na crista. */
  riseVy = 0;
  sliding = false;
  /** Tecla de deslizar segurada no chão: agachado (deslizando ou andando devagar). */
  crouched = false;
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
  /** Tempo no chão desde o último pouso (s). Começa alto: o primeiro pulo não espera a trava. */
  groundT = 99;
  /** Pulos encadeados seguidos (pouso → pulo dentro de PLAYER.chainWindow). */
  chain = 0;
  /** Velocidade vertical no último pouso (para a câmera). */
  landVy = 0;
  /** O pulo atual ainda pode ser cortado ao soltar a tecla (PLAYER.jumpCut). */
  jumpCutArmed = false;
  /** O próximo deslize ganha o impulso de entrada (rearma ao soltar a tecla). */
  slideArmed = true;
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

  get moveState(): 'chão' | 'ar' | 'deslize' | 'agachado' {
    return !this.onGround ? 'ar' : this.sliding ? 'deslize' : this.crouched ? 'agachado' : 'chão';
  }
}

/** Aproxima a velocidade horizontal de (tx, tz) com aceleração linear máxima `a`·dt. */
function approach(p: Player, tx: number, tz: number, a: number): void {
  const dx = tx - p.vx;
  const dz = tz - p.vz;
  const d = Math.hypot(dx, dz);
  if (d <= a) {
    p.vx = tx;
    p.vz = tz;
  } else {
    p.vx += (dx / d) * a;
    p.vz += (dz / d) * a;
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

  if (input.jump) p.jumpBuffer = PLAYER.jumpBuffer;
  if (p.onGround) p.groundT += dt;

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

  // Pulo: só depois da trava pós-pouso (no chão) ou dentro do coyote time (saiu da borda).
  // O buffer é mais curto que a trava, então apertar ainda no ar não encadeia sozinho.
  const canJump = (p.onGround && p.groundT >= PLAYER.jumpLockout) || (!p.onGround && p.coyote > 0);
  if (p.jumpBuffer > 0 && canJump) {
    p.chain = p.onGround && p.groundT <= PLAYER.chainWindow && p.chain > 0 ? p.chain + 1 : 1;
    // impulso perpendicular ao terreno: na descida o pulo lança para frente
    if (p.onGround) {
      const gx = t.gradX(p.x, p.z);
      const gz = t.gradZ(p.x, p.z);
      const nl = Math.hypot(gx, gz, 1);
      p.vx -= (gx / nl) * JUMP_V * PLAYER.slopeJump;
      p.vz -= (gz / nl) * JUMP_V * PLAYER.slopeJump;
    }
    if (!p.sliding) {
      p.vx *= 1 + PLAYER.jumpBoost;
      p.vz *= 1 + PLAYER.jumpBoost;
    }
    p.vy = JUMP_V;
    p.onGround = false;
    p.crouched = false;
    p.coyote = 0;
    p.jumpBuffer = 0;
    p.jumpCutArmed = true;
    w.fx.sfx('jump');
    onItemJump(w);
  }
  if (p.onGround && p.groundT > PLAYER.chainWindow) p.chain = 0;

  const slideKey = input.slideHeld || input.dashHeld;
  if (!slideKey) p.slideArmed = true;
  const wasSliding = p.sliding;
  // Agachado = tecla segurada no chão. Rápido, desliza; devagar (ou ao fim do deslize), anda
  // agachado. O deslize só começa acima de slideEnterSpeed, então o fim dele não oscila com a corrida.
  p.crouched = p.onGround && slideKey && p.dashT <= 0;
  p.sliding = p.crouched && p.speed2d > spd * (wasSliding ? PLAYER.slideMinSpeed : PLAYER.slideEnterSpeed);
  // agachar devagar gasta o impulso: ganhar velocidade depois (encosta) não dá o impulso de entrada
  if (p.crouched && !p.sliding) p.slideArmed = false;
  if (p.sliding && p.slideArmed) {
    // impulso de entrada: só uma vez por aperto (deslize encadeado no pulo não ganha de novo)
    p.slideArmed = false;
    const s = p.speed2d;
    const target = spd * PLAYER.slideBoost;
    if (s < target) {
      p.vx *= target / s;
      p.vz *= target / s;
    }
  }

  if (p.dashT > 0) {
    // mantém a velocidade do dash
  } else if (p.onGround) {
    if (p.sliding) {
      // perda linear no plano até a velocidade agachado; o declive acelera (ou freia na subida)
      let s = p.speed2d;
      let ux = p.vx / s;
      let uz = p.vz / s;
      s = Math.max(Math.min(s, spd * PLAYER.crouchSpeed), s - spd * PLAYER.slideDecay * dt);
      const along = -(t.gradX(p.x, p.z) * ux + t.gradZ(p.x, p.z) * uz);
      s = Math.max(0, s + along * PLAYER.slideSlopeAccel * dt);
      // virar deslizando: gira devagar e perde velocidade
      if (mx * mx + mz * mz > 0.01) {
        const da = Math.atan2(ux * mz - uz * mx, ux * mx + uz * mz);
        const turn = Math.sign(da) * Math.min(Math.abs(da), PLAYER.slideTurnRate * dt);
        const c = Math.cos(turn);
        const sn = Math.sin(turn);
        const nx = ux * c - uz * sn;
        uz = ux * sn + uz * c;
        ux = nx;
        s *= 1 - PLAYER.slideTurnLoss * Math.abs(turn);
      }
      p.vx = ux * s;
      p.vz = uz * s;
    } else if (p.crouched) {
      // agachado: anda devagar, com pouca aceleração
      const cs = spd * PLAYER.crouchSpeed;
      const moving = mx * mx + mz * mz > 0.01;
      approach(p, mx * cs, mz * cs, (moving ? PLAYER.crouchAccel : PLAYER.slideDecay) * spd * dt);
      // encosta íngreme: escorrega morro abaixo (passando de slideEnterSpeed, vira deslize)
      const gx = t.gradX(p.x, p.z);
      const gz = t.gradZ(p.x, p.z);
      const gl = Math.hypot(gx, gz);
      if (gl > PLAYER.crouchSlopeGrade) {
        const a = gl * PLAYER.slideSlopeAccel * dt;
        p.vx -= (gx / gl) * a;
        p.vz -= (gz / gl) * a;
      }
    } else {
      // aceleração linear até a corrida; acima dela o atrito tira o excedente
      const s = p.speed2d;
      const a = (s > spd ? PLAYER.groundDecel : mx * mx + mz * mz > 0.01 ? PLAYER.groundAccel : PLAYER.groundDecel) * spd * dt;
      approach(p, mx * spd, mz * spd, a);
    }
  } else if (mx * mx + mz * mz > 0.01) {
    const wl = Math.hypot(mx, mz);
    const wx = mx / wl;
    const wz = mz / wl;
    const wish = spd * Math.min(1, wl);
    let s = p.speed2d;
    // Ar 1: perto da direção desejada (girar a câmera), a trajetória acompanha o giro e cada
    // radiano acompanhado soma velocidade. Acima da corrida, um arrasto proporcional ao excedente
    // equilibra o ganho: cada taxa de giro tem sua velocidade de equilíbrio.
    if (s > 0.1) {
      const ux = p.vx / s;
      const uz = p.vz / s;
      const da = Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz);
      if (Math.abs(da) <= PLAYER.airSteerMaxAngle) {
        const turn = Math.sign(da) * Math.min(Math.abs(da), PLAYER.airTurnRate * dt);
        const c = Math.cos(turn);
        const sn = Math.sin(turn);
        s += PLAYER.airTurnGain * spd * Math.abs(turn);
        // o arrasto só age enquanto a trajetória gira: em linha reta a velocidade se mantém
        const over = s / spd;
        const rate = Math.abs(turn) / dt;
        const turning = Math.min(1, rate / PLAYER.airDragFullAt, PLAYER.airDragFadeFrom / Math.max(rate, 1e-6));
        if (over > 1) s = Math.max(spd, s - PLAYER.airDrag * (over - 1) ** PLAYER.airDragPow * turning * spd * dt);
        p.vx = (ux * c - uz * sn) * s;
        p.vz = (ux * sn + uz * c) * s;
      }
    }
    // Ar 2: aceleração na direção desejada só até a projeção da velocidade nela chegar à corrida
    // (inverter freia, strafe lateral parado ganha um pouco).
    const add = wish - (p.vx * wx + p.vz * wz);
    if (add > 0) {
      const a = Math.min(add, PLAYER.airAccel * (slideKey ? PLAYER.crouchAirAccel : 1) * wish * dt);
      p.vx += wx * a;
      p.vz += wz * a;
    }
  } else {
    // sem input no ar: freia
    const s = p.speed2d;
    if (s > 0) {
      const k = Math.max(0, s - PLAYER.airIdleDecel * spd * dt) / s;
      p.vx *= k;
      p.vz *= k;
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
  if (t.pushOut(nx, nz, PLAYER_RADIUS, tmp, p.y + PLAYER.stepUp)) {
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
  const h = t.floor(p.x, p.z, p.y + PLAYER.stepUp);
  const rise = p.riseVy;
  p.riseVy = 0;
  if (p.onGround) {
    // crista da subida: rápido, o chão "foge" dos pés e o herói decola com a velocidade da rampa
    const flies = rise > PLAYER.launchVy && p.speed2d > spd * PLAYER.launchSpeed && h < p.y + (rise * 0.5 - GRAVITY * dt) * dt;
    if (flies) {
      p.vy = Math.min(rise, JUMP_V * PLAYER.launchMax);
      p.onGround = false;
      p.crouched = false;
    } else if (p.y - h < 0.7 && p.vy <= 0) {
      p.riseVy = h - p.y < 0.4 ? (h - p.y) / dt : 0;
      p.y = h;
      p.vy = 0;
    } else {
      p.onGround = false;
      p.crouched = false;
      p.coyote = PLAYER.coyoteTime;
    }
  }
  if (!p.onGround) {
    // pulo variável: soltar a tecla na subida corta o impulso (uma vez por pulo)
    if (p.jumpCutArmed && !input.jumpHeld && p.vy > 0) {
      p.vy *= PLAYER.jumpCut;
      p.jumpCutArmed = false;
    }
    let g = GRAVITY;
    if (p.vy < 0) g *= PLAYER.fallGravity;
    if (Math.abs(p.vy) < PLAYER.apexBand * JUMP_V) g *= PLAYER.apexGravity;
    p.vy -= g * dt;
    p.y += p.vy * dt;
    if (p.y <= h) {
      p.y = h;
      p.landVy = p.vy;
      p.vy = 0;
      p.jumpCutArmed = false;
      p.onGround = true;
      p.groundT = 0;
      p.crouched = slideKey;
    }
  }

  if (p.speed2d > 0.5) p.facing = Math.atan2(p.vx, p.vz);

  if (p.dashT > 0 && w.relic === 'silver_dagger') silverDagger(w);
  if (input.ability) useAbility(w);

  const regen = p.stats.get('regen');
  if (regen > 0) p.hp = Math.min(p.stats.get('maxHp'), p.hp + regen * dt);
}
