import * as THREE from 'three';

/**
 * Máquina de estados de animação do herói (só visual: a física continua em game/player.ts).
 *
 *   Idle ⇄ Locomoção (blend parado/andar/correr pela velocidade)
 *     │ pulo                   │ saiu da borda (após LEDGE_GRACE)
 *     ▼                        ▼
 *   Jump (subida) ──ápice──▶ Fall (queda) ──chão──▶ Land ──▶ Locomoção
 *
 * Por cima de tudo: Dash, Cast (habilidade), Dead e Victory, que interrompem a locomoção.
 *
 * Como fica fluido:
 * - os pesos dos clipes se aproximam do alvo com tempos de mistura por transição (TRANSITIONS),
 *   em curva exponencial (sai rápido, assenta suave) e sempre somando 1;
 * - andar e correr tocam em fase: um único relógio de passada move os dois, então misturar os
 *   dois não "embaralha" os pés; a cadência acompanha a velocidade real;
 * - camada procedural (`pose`): antecipação e esticada na decolagem, esticada na subida/queda,
 *   amassada proporcional ao impacto no pouso (mola com leve sobressalto), inclinação para a frente
 *   ao acelerar e para dentro nas curvas. Os clipes KayKit não têm "preparar pulo" nem "pousar",
 *   então esses momentos vêm da mola.
 */

export type HeroState = 'locomotion' | 'jump' | 'fall' | 'land' | 'dash' | 'cast' | 'dead' | 'victory';

export interface AnimInput {
  onGround: boolean;
  /** Velocidade vertical (m/s, + sobe). */
  vy: number;
  /** Velocidade horizontal (m/s). */
  speed: number;
  /** Velocidade de corrida do herói (stat moveSpeed). */
  runSpeed: number;
  /** Velocidade inicial do pulo (para normalizar impacto e esticada). */
  jumpV: number;
  /** Direção para onde o herói olha (rad). */
  facing: number;
  dashing: boolean;
  sliding: boolean;
  casting: boolean;
  dead: boolean;
  victory: boolean;
}

/** Deformação procedural aplicada à raiz do herói (pés no chão como pivô). */
export interface HeroPose {
  /** Escala vertical (1 = normal); a horizontal compensa para manter o volume. */
  scaleY: number;
  scaleXZ: number;
  /** Inclinação para a frente (rad, + = tronco à frente). */
  pitch: number;
  /** Inclinação lateral nas curvas (rad). */
  roll: number;
}

// clipes KayKit
const AIR = 'Jump_Idle';
/** Corrida: a realista feita no Blender (heróis adultos) tem prioridade sobre a do KayKit. */
const RUN_CLIPS = ['Run_Real', 'Running_A'];
const DASH = 'Dodge_Forward', CAST = 'Spellcast_Shoot', DEATH = 'Death_A', CHEER = 'Cheer';
const ONE_SHOT = new Set([DASH, DEATH, CHEER]);

/** Tempo de mistura (s) por transição "de>para"; "*" vale para qualquer origem. */
export const TRANSITIONS: Record<string, number> = {
  '*>jump': 0.06, // decolagem seca: o pulo tem que responder na hora
  'locomotion>fall': 0.2,
  'jump>fall': 0.28, // ápice: troca lenta, sem "estalo"
  'jump>land': 0.05,
  'fall>land': 0.05,
  'land>locomotion': 0.14,
  '*>dash': 0.05,
  'dash>locomotion': 0.16,
  '*>cast': 0.1,
  'cast>locomotion': 0.2,
  '*>dead': 0.12,
  '*>victory': 0.25,
  '*>*': 0.18,
};

/** Sair do chão sem pular (degrau, rampa) só vira queda depois deste tempo no ar (s). */
export const LEDGE_GRACE = 0.12;
/** Fração da velocidade do pulo abaixo da qual a subida já mistura para a queda. */
const APEX_BLEND = 0.2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Mola amortecida (zeta < 1 = sobressalto leve, que dá o "quique" do pouso). */
export class Spring {
  v = 0;
  constructor(public x: number, private k: number, private zeta: number) {}
  step(target: number, dt: number): number {
    const c = 2 * this.zeta * Math.sqrt(this.k);
    // semi-implícito, em passos de no máximo 1/60 s: com quadros longos (PC lento) a mola explodiria
    const n = Math.min(15, Math.max(1, Math.ceil(dt * 60)));
    const h = Math.min(dt, 0.25) / n;
    for (let i = 0; i < n; i++) {
      this.v += (-(this.x - target) * this.k - this.v * c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export class HeroAnimator {
  state: HeroState = 'locomotion';
  /** Tempo no estado atual (s). */
  stateT = 0;
  private fade = TRANSITIONS['*>*'];
  private readonly weight = new Map<string, number>();
  private readonly target = new Map<string, number>();
  /** Fase da passada (0..1), compartilhada por andar e correr. */
  private stride = 0;
  private airT = 0;
  private jumped = false;
  private prevOnGround = true;
  private prevVy = 0;
  private prevSpeed = 0;
  private prevFacing = 0;
  private landFor = 0;
  private readonly squash = new Spring(1, 260, 0.42);
  private readonly lean = new Spring(0, 90, 0.9);
  private readonly bank = new Spring(0, 70, 0.9);
  readonly pose: HeroPose = { scaleY: 1, scaleXZ: 1, pitch: 0, roll: 0 };
  /** Clipes em uso (os adultos do Blender têm prioridade sobre os do KayKit). */
  readonly run: string;
  private readonly idle: string;
  private readonly walk: string;
  private readonly rise: string;
  private readonly fall: string;

  /** Fase da passada (0..1). No Run_Real, 0 = contato do pé direito. */
  get stridePhase(): number {
    return this.stride;
  }

  constructor(private readonly actions: Map<string, THREE.AnimationAction>) {
    this.run = RUN_CLIPS.find((n) => actions.has(n)) ?? 'Running_A';
    const RUN = this.run;
    const pick = (adult: string, kk: string) => (actions.has(adult) ? adult : kk);
    this.idle = pick('Idle_Real', 'Idle');
    this.walk = pick('Walk_Real', 'Walking_A');
    this.rise = pick('Jump_Real', AIR);
    this.fall = pick('Fall_Real', AIR);
    const IDLE = this.idle, WALK = this.walk;
    for (const [name, a] of actions) {
      a.reset();
      a.enabled = true;
      a.setEffectiveTimeScale(1);
      if (ONE_SHOT.has(name)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      const w = name === IDLE ? 1 : 0;
      if (/_Real$/.test(name) && name !== 'Land_Real') a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(w);
      this.weight.set(name, w);
      a.play();
    }
    // andar e correr são posicionados à mão pela fase da passada
    for (const n of [WALK, RUN]) actions.get(n)?.setEffectiveTimeScale(0);
    // a outra corrida fica fora da mistura
    // clipes substituídos ficam fora da mistura
    for (const n of [...RUN_CLIPS, 'Idle', 'Walking_A', AIR, 'Land_Real']) {
      if (n === RUN || n === IDLE || n === WALK || n === this.rise || n === this.fall) continue;
      actions.get(n)?.setEffectiveWeight(0);
      this.weight.delete(n);
    }
  }

  /** Peso atual de um clipe (0..1): útil para testes e para o debug. */
  weightOf(name: string): number {
    return this.weight.get(name) ?? 0;
  }

  private enter(next: HeroState): void {
    if (next === this.state) return;
    this.fade = TRANSITIONS[`${this.state}>${next}`] ?? TRANSITIONS[`*>${next}`] ?? TRANSITIONS['*>*'];
    this.state = next;
    this.stateT = 0;
    const restart = next === 'dash' ? DASH : next === 'dead' ? DEATH : next === 'victory' ? CHEER : next === 'jump' ? this.rise : null;
    if (restart) this.actions.get(restart)?.reset().play();
  }

  /** Decide o estado (eventos de chão/ar vêm da física) e atualiza pesos, fase e pose. */
  update(dt: number, s: AnimInput): void {
    const r = s.runSpeed > 0 ? s.speed / s.runSpeed : 0;
    const tookOff = this.prevOnGround && !s.onGround;
    const landed = !this.prevOnGround && s.onGround;
    if (tookOff) {
      this.airT = 0;
      // decolagem com velocidade de pulo = pulo; senão saiu de uma borda
      this.jumped = s.vy > 0.3 * s.jumpV;
      if (this.jumped) this.squash.x = 0.84; // antecipação: amassa e a mola lança na esticada
    }
    // pulo dentro do coyote time: já estava no ar, mas a velocidade vertical saltou para cima
    if (!tookOff && !s.onGround && s.vy - this.prevVy > 0.5 * s.jumpV) {
      this.jumped = true;
      this.squash.x = 0.84;
      this.actions.get(this.rise)?.reset().play();
    }
    if (!s.onGround) this.airT += dt;
    if (landed) {
      const impact = Math.min(1.5, Math.max(0, -this.prevVy / s.jumpV));
      this.squash.x = Math.min(this.squash.x, 1 - 0.2 * impact);
      // correndo, o pouso quase não segura: não mata o embalo
      this.landFor = r > 0.5 ? 0.06 : 0.08 + 0.14 * impact;
    }

    // ---- transições
    if (s.dead) this.enter('dead');
    else if (s.victory) this.enter('victory');
    else if (s.dashing) this.enter('dash');
    else if (!s.onGround) {
      if (this.jumped) this.enter(s.vy > APEX_BLEND * s.jumpV ? 'jump' : 'fall');
      else if (this.airT > LEDGE_GRACE) this.enter('fall');
    } else if (landed && (this.state === 'jump' || this.state === 'fall')) this.enter('land');
    else if (this.state === 'land' && this.stateT >= this.landFor) this.enter('locomotion');
    else if (s.casting && r < 0.5) this.enter('cast');
    else if (this.state !== 'land') this.enter('locomotion');
    this.stateT += dt;

    // ---- alvos de peso por estado
    for (const k of this.weight.keys()) this.target.set(k, 0);
    const set = (n: string, w: number) => this.target.has(n) && this.target.set(n, w);
    switch (this.state) {
      case 'dead': set(DEATH, 1); break;
      case 'victory': set(CHEER, 1); break;
      case 'dash': set(DASH, 1); break;
      case 'cast': set(CAST, 1); break;
      case 'jump': set(this.rise, 1); break;
      case 'fall': set(this.fall, 1); break;
      default: {
        // blend tree de locomoção (também no pouso: a mola faz o "peso" do pouso)
        const idle = 1 - smooth(0.02, 0.15, r);
        const run = smooth(0.35, 0.7, r);
        set(this.idle, idle);
        set(this.walk, (1 - idle) * (1 - run));
        set(this.run, (1 - idle) * run);
      }
    }
    // aproximação exponencial: ~98% do caminho em `fade` segundos
    const kf = 1 - Math.exp((-4 * dt) / Math.max(0.01, this.fade));
    let sum = 0;
    for (const [n, w] of this.weight) {
      const nw = w + (this.target.get(n)! - w) * kf;
      this.weight.set(n, nw);
      sum += nw;
    }
    for (const [n, w] of this.weight) this.actions.get(n)?.setEffectiveWeight(sum > 0 ? w / sum : 0);

    // ---- passada: um relógio para andar e correr (pés sincronizados no blend)
    const walk = this.actions.get(this.walk), runA = this.actions.get(this.run);
    if (walk && runA) {
      const dW = walk.getClip().duration, dR = runA.getClip().duration;
      const runMix = smooth(0.35, 0.7, r);
      // cadência: andar no ritmo do clipe a ~40% da corrida; correr acelera com a velocidade
      const rateW = (1 / dW) * Math.min(1.5, Math.max(0.6, r / 0.4));
      const rateR = (1 / dR) * Math.max(0.8, r / 0.9);
      this.stride = (this.stride + dt * (rateW + (rateR - rateW) * runMix)) % 1;
      walk.time = this.stride * dW;
      runA.time = this.stride * dR;
    }
    // no ar, a pose "flutua" mais devagar perto do ápice e acelera na queda
    if (this.rise === AIR) this.actions.get(AIR)?.setEffectiveTimeScale(this.state === 'fall' ? 1.2 : this.state === 'jump' ? 0.8 : 1);

    // ---- camada procedural
    const vyN = s.jumpV > 0 ? s.vy / s.jumpV : 0;
    let sqT = 1;
    if (!s.onGround) sqT = 1 + 0.07 * Math.min(1, Math.abs(vyN)); // estica no sentido do movimento
    if (s.sliding) sqT = 0.75;
    const sy = this.squash.step(sqT, dt);
    this.pose.scaleY = sy;
    this.pose.scaleXZ = 1 / Math.sqrt(Math.max(0.3, sy)); // conserva o volume

    const accel = dt > 0 ? (s.speed - this.prevSpeed) / dt : 0;
    let leanT = 0.055 * smooth(0.35, 0.9, r) + Math.max(-0.12, Math.min(0.12, (accel / Math.max(1, s.runSpeed)) * 0.05));
    if (!s.onGround) leanT = vyN > 0 ? -0.04 : 0.07; // sobe com o peito aberto, cai inclinado
    this.pose.pitch = this.lean.step(leanT, dt);

    const yawRate = dt > 0 ? wrapPi(s.facing - this.prevFacing) / dt : 0;
    const bankT = Math.max(-0.18, Math.min(0.18, -yawRate * 0.045 * Math.min(1.3, r)));
    this.pose.roll = this.bank.step(s.onGround ? bankT : 0, dt);

    this.prevOnGround = s.onGround;
    this.prevVy = s.vy;
    this.prevSpeed = s.speed;
    this.prevFacing = s.facing;
  }
}
