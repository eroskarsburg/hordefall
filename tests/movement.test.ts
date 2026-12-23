import { describe, expect, it } from 'vitest';
import { JUMP_GRAVITY, JUMP_VELOCITY, PLAYER } from '../src/content/balance';
import { CHARACTERS } from '../src/content/characters';
import { EMPTY_INPUT, type InputFrame } from '../src/game/player';
import { MOVETEST, OB_GRAVE } from '../src/game/terrain';
import { TICK, World } from '../src/game/world';

/** Mundo da pista de movimento (`?movetest`): plano, rampas, sem inimigos. */
function track(): World {
  const w = new World({ seed: 7, character: CHARACTERS[0], movetest: true });
  w.godMode = true;
  return w;
}

const frame = (o: Partial<InputFrame> = {}): InputFrame => ({ ...EMPTY_INPUT, ...o });

function run(w: World, ticks: number, input: (t: number) => Partial<InputFrame> = () => ({})): void {
  for (let t = 0; t < ticks; t++) w.step(frame(input(t)), TICK);
}

describe('movimento: chão e pulo', () => {
  it('acelera em linha reta até a corrida em ~1/groundAccel s', () => {
    const w = track();
    const run0 = w.player.stats.get('moveSpeed');
    const ticks = Math.ceil(60 / PLAYER.groundAccel);
    run(w, ticks - 3, () => ({ mx: 1 }));
    expect(w.player.speed2d).toBeLessThan(run0);
    run(w, 4, () => ({ mx: 1 }));
    expect(w.player.speed2d).toBeCloseTo(run0, 5);
  });

  it('pulo parado é uma parábola simétrica com o tempo no ar configurado', () => {
    const w = track();
    expect(JUMP_VELOCITY / JUMP_GRAVITY).toBeCloseTo(PLAYER.jumpAirTime / 2, 5);
    w.step(frame({ jump: true }), TICK);
    let air = 1;
    let peak = 0;
    while (!w.player.onGround && air < 300) {
      w.step(frame(), TICK);
      peak = Math.max(peak, w.player.y);
      air++;
    }
    expect(air * TICK).toBeCloseTo(PLAYER.jumpAirTime, 1);
    expect(Math.abs(peak - PLAYER.jumpHeight) / PLAYER.jumpHeight).toBeLessThan(0.05);
  });
});

/** Pula, espera o pouso e aperta de novo assim que a trava deixa. Devolve a velocidade a cada pouso. */
function hopChain(w: World, hops: number, extra: Partial<InputFrame> = {}): number[] {
  const out: number[] = [];
  w.step(frame({ ...extra, jump: true }), TICK);
  for (let h = 0; h < hops; h++) {
    let guard = 0;
    while (!w.player.onGround && guard++ < 300) w.step(frame(extra), TICK);
    out.push(w.player.speed2d);
    // aperta a cada tick (jogador atento) até o pulo sair
    guard = 0;
    while (w.player.onGround && guard++ < 60) w.step(frame({ ...extra, jump: true }), TICK);
  }
  return out;
}

describe('movimento: bunny hop', () => {
  it('teto: pular em linha reta não acumula velocidade além de (1 + jumpBoost)× a corrida', () => {
    const w = track();
    const spd = w.player.stats.get('moveSpeed');
    run(w, 30, () => ({ mx: 1 }));
    let max = 0;
    w.step(frame({ mx: 1, jump: true }), TICK);
    for (let t = 0; t < 60 * 20; t++) {
      w.step(frame({ mx: 1, jump: w.player.onGround }), TICK);
      max = Math.max(max, w.player.speed2d);
    }
    expect(w.player.chain).toBeGreaterThan(10);
    expect(max).toBeLessThanOrEqual(spd * (1 + PLAYER.jumpBoost) + 1e-6);
  });

  it('teto de segurança: girar no ar e deslizar nos pousos nunca passa de speedCapMult', () => {
    const w = track();
    const spd = w.player.stats.get('moveSpeed');
    let ang = Math.PI / 2;
    let max = 0;
    run(w, 30, () => ({ mx: 1 }));
    for (let t = 0; t < 60 * 30; t++) {
      ang -= 2 * TICK; // giro de câmera constante
      const p = w.player;
      w.step(frame({ mx: Math.sin(ang), mz: Math.cos(ang), slideHeld: true, jump: p.onGround }), TICK);
      max = Math.max(max, p.speed2d);
    }
    expect(max).toBeGreaterThan(spd * 1.5);
    expect(max).toBeLessThanOrEqual(spd * PLAYER.speedCapMult + 1e-6);
  });

  it('janela: aperto no pouso não sai; dentro da janela conta como encadeado', () => {
    const w = track();
    w.step(frame({ jump: true }), TICK);
    while (!w.player.onGround) w.step(frame(), TICK);
    // aperto no pouso: o buffer expira antes de a trava acabar
    w.step(frame({ jump: true }), TICK);
    run(w, Math.ceil(PLAYER.jumpLockout * 60) + 2);
    expect(w.player.onGround).toBe(true);
    expect(w.player.chain).toBe(1);
    // ainda dentro da janela de encadeamento: o pulo sai e soma ao contador
    expect(w.player.groundT).toBeLessThan(PLAYER.chainWindow);
    w.step(frame({ jump: true }), TICK);
    expect(w.player.onGround).toBe(false);
    expect(w.player.chain).toBe(2);
    // fora da janela: o contador recomeça
    while (!w.player.onGround) w.step(frame(), TICK);
    run(w, Math.ceil(PLAYER.chainWindow * 60) + 2);
    expect(w.player.chain).toBe(0);
    w.step(frame({ jump: true }), TICK);
    expect(w.player.chain).toBe(1);
  });

  it('aperto no fim da trava fica guardado e sai assim que ela acaba', () => {
    const w = track();
    w.step(frame({ jump: true }), TICK);
    while (!w.player.onGround) w.step(frame(), TICK);
    const lock = Math.ceil(PLAYER.jumpLockout * 60);
    run(w, lock - 4);
    w.step(frame({ jump: true }), TICK);
    expect(w.player.onGround).toBe(true);
    run(w, 5);
    expect(w.player.onGround).toBe(false);
  });

  it('deslizar nos pousos preserva quase toda a velocidade; sem deslizar o atrito come o excedente', () => {
    const hops = (slide: boolean) => {
      const w = track();
      const spd = w.player.stats.get('moveSpeed');
      run(w, 30, () => ({ mx: 1 }));
      w.player.vx = spd * 2;
      w.player.vz = 0;
      return { spd, v: hopChain(w, 3, { mx: 1, slideHeld: slide }) };
    };
    const a = hops(true);
    const b = hops(false);
    expect(a.v[2]).toBeGreaterThan(a.spd * 1.7);
    // sem deslizar, cada pouso perde ~trava × groundDecel do excedente
    expect(b.v[2]).toBeLessThan(a.v[2] - b.spd * 0.4);
  });
});

describe('movimento: deslize e coyote time', () => {
  it('deslize no plano: impulso de entrada e perda linear', () => {
    const w = track();
    const spd = w.player.stats.get('moveSpeed');
    run(w, 30, () => ({ mx: 1 }));
    w.step(frame({ mx: 1, slideHeld: true }), TICK);
    expect(w.player.sliding).toBe(true);
    const v0 = w.player.speed2d;
    expect(v0).toBeCloseTo(spd * PLAYER.slideBoost, 0);
    run(w, 60, () => ({ mx: 1, slideHeld: true }));
    expect(v0 - w.player.speed2d).toBeCloseTo(spd * PLAYER.slideDecay, 0);
  });

  it('deslize em descida acelera; correndo, a velocidade fica na corrida', () => {
    const sl = MOVETEST.slopes[1];
    const go = (slide: boolean) => {
      const w = track();
      const p = w.player;
      p.x = sl.x;
      p.z = MOVETEST.slopeStartZ + MOVETEST.slopeHeight / sl.grade - 4; // perto do topo
      p.y = p.py = w.terrain.height(p.x, p.z);
      run(w, 20, () => ({ mz: -1 }));
      let max = 0;
      for (let t = 0; t < 90; t++) {
        w.step(frame({ mz: -1, slideHeld: slide }), TICK);
        max = Math.max(max, p.speed2d);
      }
      return { max, spd: p.stats.get('moveSpeed') };
    };
    const s = go(true);
    const r = go(false);
    expect(s.max).toBeGreaterThan(s.spd * 2.5);
    expect(r.max).toBeLessThan(r.spd * 1.2);
  });

  it('coyote time: ainda pula logo após sair da borda, mas não depois', () => {
    const ramp = MOVETEST.ramps[0];
    const edgeZ = MOVETEST.rampStartZ - MOVETEST.rampHeight / ramp.grade - MOVETEST.plateauLen;
    const leaveEdge = (lateTicks: number) => {
      const w = track();
      const p = w.player;
      p.x = ramp.x;
      p.z = edgeZ + 3;
      p.y = p.py = w.terrain.height(p.x, p.z);
      let guard = 0;
      while (p.onGround && guard++ < 200) w.step(frame({ mz: -1 }), TICK);
      run(w, lateTicks, () => ({ mz: -1 }));
      const vy0 = p.vy;
      w.step(frame({ mz: -1, jump: true }), TICK);
      return p.vy > vy0 + JUMP_VELOCITY * 0.5;
    };
    const coyoteTicks = Math.floor(PLAYER.coyoteTime * 60);
    expect(leaveEdge(0)).toBe(true);
    expect(leaveEdge(coyoteTicks - 2)).toBe(true);
    expect(leaveEdge(coyoteTicks + 3)).toBe(false);
  });
});

describe('movimento: agachar', () => {
  it('fim do deslize vira agachado (sem oscilar com a corrida); soltar volta a correr', () => {
    const w = track();
    const p = w.player;
    const spd = p.stats.get('moveSpeed');
    run(w, 30, () => ({ mx: 1 }));
    const states = new Set<string>();
    for (let t = 0; t < 60 * 5; t++) {
      w.step(frame({ mx: 1, slideHeld: true }), TICK);
      if (t > 60 * 3) states.add(p.moveState);
    }
    expect([...states]).toEqual(['agachado']);
    expect(p.speed2d).toBeCloseTo(spd * PLAYER.crouchSpeed, 5);
    run(w, 30, () => ({ mx: 1 }));
    expect(p.moveState).toBe('chão');
    expect(p.speed2d).toBeCloseTo(spd, 5);
  });

  it('agachar parado não desliza nem ganha impulso: anda devagar com pouca aceleração', () => {
    const w = track();
    const p = w.player;
    const spd = p.stats.get('moveSpeed');
    let max = 0;
    for (let t = 0; t < 120; t++) {
      w.step(frame({ mx: 1, slideHeld: true }), TICK);
      max = Math.max(max, p.speed2d);
      expect(p.sliding).toBe(false);
    }
    expect(p.moveState).toBe('agachado');
    expect(max).toBeCloseTo(spd * PLAYER.crouchSpeed, 5);
    // aceleração reduzida: leva crouchSpeed/crouchAccel s para chegar lá
    const w2 = track();
    run(w2, Math.floor((PLAYER.crouchSpeed / PLAYER.crouchAccel) * 60) - 3, () => ({ mx: 1, slideHeld: true }));
    expect(w2.player.speed2d).toBeLessThan(spd * PLAYER.crouchSpeed);
  });

  it('agachado no ar acelera bem menos (strafe), mas girar a câmera ainda ganha', () => {
    const strafe = (crouch: boolean) => {
      const w = track();
      run(w, 30, () => ({ mx: 1 }));
      w.step(frame({ mx: 1, jump: true }), TICK);
      const v0 = w.player.speed2d;
      run(w, 24, () => ({ mz: 1, slideHeld: crouch }));
      return w.player.speed2d - v0;
    };
    expect(strafe(true)).toBeLessThan(strafe(false) * 0.4);
  });

  it('agachado numa encosta íngreme escorrega e começa a deslizar', () => {
    const sl = MOVETEST.slopes[1];
    const w = track();
    const p = w.player;
    p.x = sl.x;
    p.z = MOVETEST.slopeStartZ + MOVETEST.slopeHeight / sl.grade - 4;
    p.y = p.py = w.terrain.height(p.x, p.z);
    run(w, 90, () => ({ slideHeld: true }));
    expect(p.sliding).toBe(true);
    expect(p.speed2d).toBeGreaterThan(p.stats.get('moveSpeed'));
  });
});

describe('movimento: topo dos obstáculos e rampas', () => {
  /** Lápide num trecho quase plano do mapa normal, sem outro obstáculo perto. */
  function graveWorld() {
    const w = new World({ seed: 7, character: CHARACTERS[0] });
    w.godMode = true;
    const t = w.terrain;
    const o = t.obstacles.find((a) => a.kind === OB_GRAVE && Math.hypot(t.gradX(a.x, a.z), t.gradZ(a.x, a.z)) < 0.08
      && t.obstacles.every((b) => b === a || Math.hypot(a.x - b.x, a.z - b.z) > 7))!;
    const p = w.player;
    p.x = p.px = o.x - 5;
    p.z = p.pz = o.z;
    p.y = p.py = t.height(p.x, p.z);
    return { w, p, o };
  }

  it('correndo no chão a lápide barra; pulando, o herói passa por cima', () => {
    const a = graveWorld();
    let bumped = false;
    run(a.w, 60, () => { bumped ||= Math.abs(a.p.z - a.o.z) > 0.02 || a.p.speed2d < 5; return { mx: 1 }; });
    expect(a.p.x < a.o.x || bumped).toBe(true);
    const b = graveWorld();
    run(b.w, 60, (t) => ({ mx: 1, jump: t === 8, jumpHeld: t >= 8 }));
    expect(b.p.x).toBeGreaterThan(b.o.x + 1);
    expect(Math.abs(b.p.z - b.o.z)).toBeLessThan(0.02);
  });

  it('dá para pousar e ficar em cima da lápide', () => {
    const { w, p, o } = graveWorld();
    p.x = p.px = o.x;
    p.y = p.py = w.terrain.height(o.x, o.z) + o.h + 1.5;
    p.onGround = false;
    run(w, 90);
    expect(p.onGround).toBe(true);
    expect(p.y).toBeCloseTo(w.terrain.height(o.x, o.z) + o.h, 5);
  });

  it('só decola na crista quem chega rápido', () => {
    const air = (mult: number) => {
      const w = track();
      const p = w.player;
      const r = MOVETEST.ramps[2];
      const spd = p.stats.get('moveSpeed');
      p.x = p.px = r.x;
      p.z = p.pz = MOVETEST.rampStartZ;
      p.y = p.py = w.terrain.height(p.x, p.z);
      let top = 0;
      for (let t = 0; t < 120; t++) {
        if (p.onGround) p.vz = -spd * mult;
        w.step(frame({ mz: -1 }), TICK);
        top = Math.max(top, p.y);
      }
      return top - MOVETEST.rampHeight;
    };
    expect(air(1)).toBeLessThan(0.05);
    expect(air(1.8)).toBeGreaterThan(0.5);
  });
});
