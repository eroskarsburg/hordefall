import * as THREE from 'three';
import { addOutline } from './outline';

/**
 * Condução de bola (só visual). A bola não fica presa ao pé: ela tem posição e velocidade próprias
 * no chão, perde velocidade por atrito e o pé direito a toca de novo quando a passada passa pelo
 * ponto de chute e ela está ao alcance. Entre os toques ela rola à frente, então a distância até
 * o pé abre e fecha como numa condução de verdade.
 *
 * - Toque: a bola sai na direção do olhar com a velocidade do herói + `KICK`, mirando um pouco à
 *   direita (frente do pé direito). Em curva, a bola segue reta até o próximo toque, que a corrige.
 * - Parado: a bola desacelera e é puxada de leve para meio passo à frente (pé "segurando" a bola).
 * - Longe demais (dash, teleporte): volta rolando rápido para a frente dos pés.
 */

/** Medidas em unidades do jogo (o Renato tem 2,9 de altura ≈ 1,8 m: 1 m ≈ 1,6 u). */
export const BALL = {
  radius: 0.18,
  /** Desaceleração por atrito ao rolar (u/s²). */
  friction: 3.4,
  /** Velocidade extra máxima do toque, além da do herói (u/s). */
  kick: 4.5,
  /** Ciclos de passada entre um toque e o próximo (o toque é dosado para a bola voltar ao pé). */
  cycles: 2,
  /** Distância à frente em que o próximo toque deve encontrar a bola (u). */
  touchAt: 0.8,
  /** Fase da passada em que o pé direito passa pela bola (0 = contato do pé direito no Run_Real). */
  touchPhase: 0.9,
  /** Distância à frente (u) em que o pé alcança a bola. */
  reachMin: 0.25,
  reachMax: 1.3,
  /** Deslocamento lateral do alvo do toque (u, + = direita do herói). */
  side: 0.16,
  /** Distância de repouso quando o herói para (u). */
  rest: 0.95,
  /** Acima desta distância a bola volta para os pés. */
  leash: 4.5,
};

function ballGeometry(r: number): THREE.BufferGeometry {
  // icosaedro subdividido: gomos pretos em volta dos 12 vértices originais
  const g = new THREE.IcosahedronGeometry(r, 2).toNonIndexed();
  const bp = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const corners: THREE.Vector3[] = [];
  for (let i = 0; i < bp.count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(bp, i).normalize());
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    a.fromBufferAttribute(pos, f); b.fromBufferAttribute(pos, f + 1); c.fromBufferAttribute(pos, f + 2);
    const n = a.add(b).add(c).normalize();
    const v = corners.some((k) => k.dot(n) > 0.975) ? 0.05 : 0.92;
    for (let k = 0; k < 3; k++) col.set([v, v, v], (f + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

export interface DribbleInput {
  /** Posição dos pés do herói. */
  x: number;
  y: number;
  z: number;
  facing: number;
  /** Velocidade horizontal do herói (u/s). */
  speed: number;
  onGround: boolean;
  /** Fase da passada (HeroAnimator.stridePhase). */
  phase: number;
  /** Peso da corrida na mistura (só conduz de verdade correndo/andando). */
  moving: boolean;
}

export class Dribble {
  readonly ball = new THREE.Group();
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  /** Altura acima do chão (pulinho do toque). */
  h = 0;
  vh = 0;
  /** Toques dados (para testes e debug). */
  touches = 0;
  private prevPhase = 0;
  /** Ciclos de passada por segundo (suavizado), para dosar o toque. */
  private rate = 1.3;
  /** Perdeu o controle (arrancada, dash): rola de volta até ficar à frente dos pés. */
  private recovering = false;
  private placed = false;
  private readonly spin = new THREE.Quaternion();
  private readonly mesh: THREE.Mesh;

  constructor(private readonly ground: (x: number, z: number) => number) {
    this.mesh = new THREE.Mesh(ballGeometry(BALL.radius), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.mesh.castShadow = true;
    this.ball.add(this.mesh);
    addOutline(this.ball, 0.012, undefined, 0);
  }

  /** Coloca a bola em repouso à frente do herói. */
  place(s: DribbleInput): void {
    const fx = Math.sin(s.facing), fz = Math.cos(s.facing);
    const rx = -Math.cos(s.facing), rz = Math.sin(s.facing);
    this.x = s.x + fx * BALL.rest + rx * BALL.side;
    this.z = s.z + fz * BALL.rest + rz * BALL.side;
    this.vx = this.vz = 0;
    this.placed = true;
  }

  update(dt: number, s: DribbleInput): void {
    if (!this.placed) this.place(s);
    const fx = Math.sin(s.facing), fz = Math.cos(s.facing);
    const rx = -Math.cos(s.facing), rz = Math.sin(s.facing);
    const dx = this.x - s.x, dz = this.z - s.z;
    const ahead = dx * fx + dz * fz;
    const lateral = dx * rx + dz * rz;
    const dist = Math.hypot(dx, dz);

    // ---- toque do pé direito: a passada cruzou o ponto de chute e a bola está ao alcance
    const crossed = this.prevPhase < BALL.touchPhase && s.phase >= BALL.touchPhase
      || (this.prevPhase > s.phase && (s.phase >= BALL.touchPhase || this.prevPhase < BALL.touchPhase));
    if (dt > 0) {
      const dp = (s.phase - this.prevPhase + 1) % 1;
      if (dp < 0.5) this.rate += (dp / dt - this.rate) * Math.min(1, dt * 4);
    }
    this.prevPhase = s.phase;
    const ballSpeed = Math.hypot(this.vx, this.vz);
    const along = this.vx * fx + this.vz * fz;
    if (crossed && s.onGround && s.moving && s.speed > 1 && ahead > BALL.reachMin && ahead < BALL.reachMax && Math.abs(lateral) < 0.8
      && along < s.speed + 0.2) {
      // mira um ponto à frente do pé direito: corrige o desvio lateral acumulado na curva
      const corr = (BALL.side - lateral) * 2.2;
      // dosagem: com atrito f, a bola deve voltar a `touchAt` à frente daqui a `cycles` passadas
      // d + (u − v)·T − f·T²/2 = touchAt  →  u − v = (touchAt − d + f·T²/2) / T
      const T = BALL.cycles / Math.max(0.3, this.rate);
      const rel = (BALL.touchAt - ahead + (BALL.friction * T * T) / 2) / T;
      const v = s.speed + Math.min(BALL.kick, Math.max(0.8, rel));
      this.vx = fx * v + rx * corr;
      this.vz = fz * v + rz * corr;
      this.vh = 1.1; // pulinho do toque
      this.touches++;
    }

    // ---- atrito de rolamento
    if (ballSpeed > 0) {
      const ns = Math.max(0, ballSpeed - BALL.friction * dt);
      this.vx *= ns / ballSpeed;
      this.vz *= ns / ballSpeed;
    }

    // ---- fora de controle (arrancada, dash, ficou para trás): rola de volta para a frente dos
    // pés acompanhando o herói. Parado: o pé domina a bola e a deixa a meio passo. Nos dois casos
    // a velocidade se aproxima de um alvo (amortecido), sem acumular.
    const tx = s.x + fx * BALL.rest + rx * BALL.side, tz = s.z + fz * BALL.rest + rz * BALL.side;
    const ox = tx - this.x, oz = tz - this.z;
    if (dist > BALL.leash || (ahead < 0 && s.speed > 1)) this.recovering = true;
    if (this.recovering && (ahead > BALL.touchAt || s.speed < 0.8)) this.recovering = false;
    if (this.recovering) {
      const k = 1 - Math.exp(-dt * 6);
      this.vx += (fx * s.speed + ox * 3 - this.vx) * k;
      this.vz += (fz * s.speed + oz * 3 - this.vz) * k;
    } else if (s.speed < 0.8 && s.onGround) {
      const k = 1 - Math.exp(-dt * 4);
      this.vx += (ox * 2.2 - this.vx) * k;
      this.vz += (oz * 2.2 - this.vz) * k;
    }
    const vmax = s.speed + BALL.kick + 2;
    const vs = Math.hypot(this.vx, this.vz);
    if (vs > vmax) {
      this.vx *= vmax / vs;
      this.vz *= vmax / vs;
    }

    // ---- integra, quica de leve e gira rolando
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.vh -= 22 * dt;
    this.h += this.vh * dt;
    if (this.h <= 0) {
      this.h = 0;
      this.vh = this.vh < -1 ? -this.vh * 0.35 : 0;
    }
    const sp = Math.hypot(this.vx, this.vz);
    if (sp > 1e-3) {
      const axis = new THREE.Vector3(this.vz / sp, 0, -this.vx / sp);
      this.spin.setFromAxisAngle(axis, (sp * dt) / BALL.radius);
      this.mesh.quaternion.premultiply(this.spin);
    }
    this.ball.position.set(this.x, this.ground(this.x, this.z) + BALL.radius + this.h, this.z);
  }
}
