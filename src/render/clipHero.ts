import * as THREE from 'three';
import { ATTACK_WINDUP, CAST_WINDUP } from '../game/signature';
import type { AbilityId } from '../content/types';
import { LEDGE_GRACE, Spring, type AnimInput, type HeroPose, type HeroState } from './heroAnimator';

/**
 * Animação dos heróis com clipes próprios (lote 1; mesma lógica de godot/game/render/clip_hero_view.gd).
 * Cada GLB traz run, jump_*, slide_*, idle, idle_fidget, attack_*, hit, death, victory (e block no
 * Capivarão), em poses em degraus. A base toca o corpo todo; uma segunda camada, só do tronco para
 * cima, toca o golpe enquanto as pernas correm. Os tempos são controlados aqui (mixer.update(0)).
 */
export interface ClipLook {
  /** Metros do modelo → unidades do jogo. */
  scale: number;
  /** Velocidade (m/s do modelo) em que a corrida não escorrega. */
  stride: number;
  /** Segundo do impacto no golpe básico e na especial. */
  hit: number;
  cast: number;
  /** O golpe usa o corpo todo (chute). */
  full?: boolean;
}

export interface ClipInput extends AnimInput {
  attackSeq: number;
  attackAng: number;
  attackCd: number;
  castSeq: number;
  blockSeq: number;
  hurt: number;
  ability: AbilityId;
}

const LOOPS = new Set(['run', 'jump_air', 'slide', 'idle', 'victory']);
const LOWER = new Set(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
  'Belly', 'LeftSole', 'RightSole', 'WrapHip', 'Prop_Bola']);
const OVERLAY = ['attack_basic', 'hit', 'block'];
const FIDGET_EVERY = 7;
const RUN_MAX = 2.1;
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const nodeOf = (track: string) => track.slice(0, track.lastIndexOf('.'));

interface Layer { name: string; t: number; speed: number }

export class ClipHeroAnimator {
  state: HeroState = 'locomotion';
  readonly pose: HeroPose = { scaleY: 1, scaleXZ: 1, pitch: 0, roll: 0 };
  /** Giro extra do corpo para o alvo do golpe (rad). */
  yaw = 0;
  /** Fase da passada (compatível com HeroAnimator). */
  readonly stridePhase = 0;
  private readonly acts = new Map<string, THREE.AnimationAction>();
  private readonly dur = new Map<string, number>();
  private base: Layer = { name: 'idle', t: 0, speed: 1 };
  private prev: Layer | null = null;
  private fade = 0;
  private fadeT = 0;
  private over: Layer | null = null;
  private once = '';
  private onceT = 0;
  private lock = 0;
  private seq: [number, number, number] | null = null;
  private hurt = 0;
  private idleT = 0;
  private airT = 0;
  private jumped = false;
  private wasSliding = false;
  private prevGround = true;
  private prevVy = 0;
  private prevFacing = 0;
  private atkAng = 0;
  private atkT = 0;
  private ballT = 0;
  private readonly squash = new Spring(1, 260, 0.42);
  private readonly bank = new Spring(0, 70, 0.9);
  private readonly ball: THREE.Object3D | undefined;

  constructor(private readonly mixer: THREE.AnimationMixer, clips: readonly THREE.AnimationClip[], private readonly look: ClipLook) {
    const root = mixer.getRoot() as THREE.Object3D;
    this.ball = root.getObjectByName('Prop_Bola');
    const add = (key: string, clip: THREE.AnimationClip) => {
      const a = mixer.clipAction(clip);
      a.setLoop(THREE.LoopRepeat, Infinity).play();
      a.setEffectiveTimeScale(0);
      a.setEffectiveWeight(0);
      this.acts.set(key, a);
    };
    for (const c of clips) {
      this.dur.set(c.name, c.duration);
      add(c.name, c);
      const part = (sfx: string, keep: (n: string) => boolean) =>
        add(c.name + sfx, new THREE.AnimationClip(c.name + sfx, c.duration, c.tracks.filter((t) => keep(nodeOf(t.name)))));
      part('#lo', (n) => LOWER.has(n));
      if (OVERLAY.includes(c.name)) part('#up', (n) => !LOWER.has(n));
    }
    this.apply();
  }

  /** Clipe da base em uso (testes e depuração). */
  get clip(): string {
    return this.base.name;
  }
  get overlay(): string {
    return this.over?.name ?? '';
  }

  private play(name: string, fade: number, speed = 1, restart = false): void {
    if (this.base.name === name && !restart) {
      this.base.speed = speed;
      return;
    }
    this.prev = fade > 0 && this.base.name !== name ? this.base : null;
    this.fade = this.fadeT = fade;
    this.base = { name, t: 0, speed };
  }

  private done(l: Layer): boolean {
    return !LOOPS.has(l.name) && l.t >= this.dur.get(l.name)! - 1e-4;
  }

  private shot(name: string, speed: number, moving: boolean, full: boolean, lock = 0): void {
    const d = this.dur.get(name);
    if (d === undefined) return;
    if (moving && !full) {
      this.once = '';
      this.over = { name, t: 0, speed };
      return;
    }
    this.over = null;
    this.once = name;
    this.onceT = d / speed;
    this.lock = lock;
    this.play(name, 0.04, speed, true);
  }

  private step(l: Layer, dt: number): void {
    const d = this.dur.get(l.name)!;
    l.t += dt * l.speed;
    if (LOOPS.has(l.name)) l.t %= d;
    else l.t = Math.min(l.t, d);
  }

  private apply(): void {
    for (const a of this.acts.values()) a.setEffectiveWeight(0);
    const sfx = this.over ? '#lo' : '';
    const k = this.prev && this.fade > 0 ? clamp(1 - this.fadeT / this.fade, 0, 1) : 1;
    const put = (key: string, l: Layer, w: number) => {
      const a = this.acts.get(key)!;
      a.time = Math.min(l.t, this.dur.get(l.name)! - 1e-3);
      a.setEffectiveWeight(w);
    };
    if (this.prev && k < 1) put(this.prev.name + sfx, this.prev, 1 - k);
    put(this.base.name + sfx, this.base, k);
    if (this.over) put(this.over.name + '#up', this.over, 1);
    this.mixer.update(0);
  }

  update(dt: number, s: ClipInput): void {
    const L = this.look;
    const r = s.runSpeed > 0 ? s.speed / s.runSpeed : 0;
    const moving = r >= 0.08 || !s.onGround;
    const tookOff = this.prevGround && !s.onGround;
    const landed = !this.prevGround && s.onGround;
    const airAgain = !tookOff && !s.onGround && s.vy - this.prevVy > 0.5 * s.jumpV;
    if (tookOff) {
      this.airT = 0;
      this.jumped = s.vy > 0.3 * s.jumpV;
    }
    if (!s.onGround) this.airT += dt;
    if (airAgain) this.jumped = true;
    const sliding = s.sliding && s.onGround;
    this.onceT -= dt;
    this.lock -= dt;
    this.ballT -= dt;
    this.atkT -= dt;

    // ---- golpes avisados pela simulação
    const seq: [number, number, number] = [s.attackSeq, s.castSeq, s.blockSeq];
    const old = this.seq ?? seq;
    const alive = !(s.dead || s.victory);
    const busy = (this.once === 'attack_special' || this.once === 'block') && this.onceT > 0;
    if (alive && seq[0] !== old[0] && !busy) {
      const full = !!L.full && !sliding;
      // o impacto do clipe cai junto com o acerto; e o golpe cabe na recarga
      const k = Math.max(L.hit / ATTACK_WINDUP, 0.5333 / Math.max(0.2, s.attackCd));
      this.shot('attack_basic', k, moving, full, full ? 0.36 / k : 0);
      this.atkAng = s.attackAng;
      this.atkT = 0.45 / k + 0.05;
      this.ballT = sliding ? 0 : 0.5333 / k;
    }
    if (alive && seq[1] !== old[1]) {
      const wind = CAST_WINDUP[s.ability] ?? 0.3;
      this.shot('attack_special', L.cast / wind, moving, true, wind + 0.12);
    }
    if (alive && seq[2] !== old[2]) this.shot('block', 1.2, moving, false);
    else if (alive && s.hurt > this.hurt + 0.05 && !busy && !this.over && this.onceT <= 0) this.shot('hit', 1.2, moving, false);
    this.seq = seq;
    this.hurt = s.hurt;

    // ---- base
    const hold = this.once !== '' && this.onceT > 0 && (!moving || this.lock > 0);
    if (this.once !== '' && !hold) {
      // saiu correndo no meio do golpe: as pernas soltam e o tronco termina o movimento
      if (this.onceT > 0.05 && this.once === 'attack_basic' && !L.full && this.base.name === this.once) this.over = { ...this.base };
      this.once = '';
    }
    const b = this.base;
    if (s.dead) this.play('death', 0.05);
    else if (s.victory) this.play('victory', 0.15);
    else if (hold) { /* o golpe segura o corpo todo */ }
    else if (!s.onGround) {
      if (this.jumped && (tookOff || airAgain)) this.play('jump_start', 0.03, 1.3, true);
      else if (b.name === 'jump_start' && !this.done(b)) { /* termina a decolagem */ }
      else if (this.jumped || this.airT > LEDGE_GRACE) this.play('jump_air', 0.06);
    } else if (sliding) {
      if (!this.wasSliding) this.play('slide_start', 0.04, 1.8, true);
      else if (b.name !== 'slide_start' || this.done(b)) this.play('slide', 0.05);
    } else if (landed && r < 0.5) this.play('jump_land', 0.03, 1.5, true);
    else if (b.name === 'jump_land' && !this.done(b) && r < 0.5) { /* termina o pouso */ }
    else if (this.wasSliding && r >= 0.3) this.play('slide_end', 0.04, 2, true);
    else if (b.name === 'slide_end' && !this.done(b) && r >= 0.08) { /* levanta e emenda na corrida */ }
    else if (r >= 0.08) this.play('run', 0.08, clamp(s.speed / (L.stride * L.scale), 0.55, RUN_MAX));
    else if (b.name === 'idle_fidget' && !this.done(b)) { /* mania em andamento */ }
    else {
      this.play('idle', 0.12);
      this.idleT += dt;
      if (this.idleT > FIDGET_EVERY) {
        this.idleT = 0;
        this.play('idle_fidget', 0.1);
      }
    }
    if (moving || this.once) this.idleT = 0;
    this.wasSliding = sliding;
    this.state = s.dead ? 'dead' : s.victory ? 'victory' : s.onGround ? 'locomotion' : 'jump';
    if (!alive) this.over = null;

    this.step(this.base, dt);
    if (this.prev) {
      this.step(this.prev, dt);
      this.fadeT -= dt;
      if (this.fadeT <= 0) this.prev = null;
    }
    if (this.over) {
      this.step(this.over, dt);
      if (this.done(this.over)) this.over = null;
    }
    this.apply();
    // chutou: a bola do pé some e a de verdade (projétil) assume
    if (this.ball) this.ball.visible = !(alive && this.ballT > 0 && this.once === 'attack_basic' && this.base.t >= 0.2);

    // ---- molas (as poses já trazem peso; aqui só um toque)
    if (tookOff && this.jumped) this.squash.x = 0.9;
    if (landed) this.squash.x = Math.min(this.squash.x, 1 - 0.1 * clamp(-this.prevVy / s.jumpV, 0, 1.5));
    const sy = this.squash.step(1, dt);
    this.pose.scaleY = sy;
    this.pose.scaleXZ = 1 / Math.sqrt(Math.max(0.5, sy));
    const turn = dt > 0 ? wrapPi(s.facing - this.prevFacing) / dt : 0;
    this.pose.roll = this.bank.step(clamp(-turn * Math.min(1, r) * 0.035, -0.14, 0.14), dt);
    const lim = !moving || L.full ? Math.PI : 0.9;
    const goal = this.atkT > 0 && alive ? clamp(wrapPi(this.atkAng - s.facing), -lim, lim) : 0;
    this.yaw += wrapPi(goal - this.yaw) * (1 - Math.exp(-(this.atkT > 0 ? 28 : 14) * dt));
    this.prevGround = s.onGround;
    this.prevVy = s.vy;
    this.prevFacing = s.facing;
  }
}
