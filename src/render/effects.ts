import * as THREE from 'three';
import { InstanceBatch, hexToRgb } from './instancing';

const PCAP = 3000;

/** Partículas instanciadas (cubinhos com gravidade). */
export class Particles {
  readonly batch: InstanceBatch;
  private n = 0;
  private readonly x = new Float32Array(PCAP);
  private readonly y = new Float32Array(PCAP);
  private readonly z = new Float32Array(PCAP);
  private readonly vx = new Float32Array(PCAP);
  private readonly vy = new Float32Array(PCAP);
  private readonly vz = new Float32Array(PCAP);
  private readonly life = new Float32Array(PCAP);
  private readonly maxLife = new Float32Array(PCAP);
  private readonly size = new Float32Array(PCAP);
  private readonly col = new Float32Array(PCAP * 3);
  private readonly rot = new Float32Array(PCAP);

  constructor() {
    this.batch = new InstanceBatch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), PCAP);
  }

  spawn(x: number, y: number, z: number, color: number, count: number, speed = 6): void {
    const [r, g, b] = hexToRgb(color);
    for (let k = 0; k < count; k++) {
      let i: number;
      if (this.n < PCAP) i = this.n++;
      else i = (Math.random() * PCAP) | 0;
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      const s = speed * (0.4 + Math.random() * 0.8);
      this.x[i] = x;
      this.y[i] = y;
      this.z[i] = z;
      this.vx[i] = Math.cos(a) * s * (1 - up * 0.5);
      this.vz[i] = Math.sin(a) * s * (1 - up * 0.5);
      this.vy[i] = up * s * 1.2 + 2;
      this.maxLife[i] = this.life[i] = 0.35 + Math.random() * 0.45;
      this.size[i] = 0.12 + Math.random() * 0.2;
      this.rot[i] = Math.random() * 6;
      const v = 0.85 + Math.random() * 0.3;
      this.col[i * 3] = r * v;
      this.col[i * 3 + 1] = g * v;
      this.col[i * 3 + 2] = b * v;
    }
  }

  update(dt: number): void {
    const b = this.batch;
    b.begin();
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // compacta trocando com o último
        const last = --this.n;
        if (i !== last) {
          this.x[i] = this.x[last]; this.y[i] = this.y[last]; this.z[i] = this.z[last];
          this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.vz[i] = this.vz[last];
          this.life[i] = this.life[last]; this.maxLife[i] = this.maxLife[last]; this.size[i] = this.size[last];
          this.rot[i] = this.rot[last];
          this.col[i * 3] = this.col[last * 3]; this.col[i * 3 + 1] = this.col[last * 3 + 1]; this.col[i * 3 + 2] = this.col[last * 3 + 2];
          i--;
        }
        continue;
      }
      this.vy[i] -= 22 * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.z[i] += this.vz[i] * dt;
      this.rot[i] += dt * 8;
      const s = this.size[i] * (this.life[i] / this.maxLife[i]);
      b.push(this.x[i], this.y[i], this.z[i], this.rot[i], s, s, s, this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]);
    }
    b.end();
  }

  get active(): number {
    return this.n;
  }
}

const LCAP = 1200;

/** Raios: segmentos serrilhados que somem rápido. */
export class Lightning {
  readonly lines: THREE.LineSegments;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private bolts: { pts: number[]; life: number; color: [number, number, number] }[] = [];

  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(LCAP * 6);
    this.col = new Float32Array(LCAP * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.lines.frustumCulled = false;
  }

  add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number): void {
    if (this.bolts.length > 150) this.bolts.shift();
    const pts: number[] = [];
    const segs = 7;
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const j = k === 0 || k === segs ? 0 : len * 0.08;
      pts.push(
        x0 + (x1 - x0) * t + (Math.random() - 0.5) * j,
        y0 + (y1 - y0) * t + (Math.random() - 0.5) * j,
        z0 + (z1 - z0) * t + (Math.random() - 0.5) * j,
      );
    }
    this.bolts.push({ pts, life: 0.18, color: hexToRgb(color) });
  }

  update(dt: number): void {
    let n = 0;
    this.bolts = this.bolts.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bolts) {
      const k = Math.min(1, b.life / 0.12) * 1.6;
      for (let s = 0; s + 3 < b.pts.length && n < LCAP; s += 3) {
        const o = n * 6;
        for (let q = 0; q < 6; q++) this.pos[o + q] = b.pts[s + q];
        for (let q = 0; q < 2; q++) {
          this.col[o + q * 3] = b.color[0] * k;
          this.col[o + q * 3 + 1] = b.color[1] * k;
          this.col[o + q * 3 + 2] = b.color[2] * k;
        }
        n++;
      }
    }
    const g = this.lines.geometry;
    g.setDrawRange(0, n * 2);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}

/** Cones de fogo (setores) que somem. */
export class Cones {
  readonly batch: InstanceBatch;
  private list: { x: number; y: number; z: number; a: number; r: number; life: number; c: [number, number, number] }[] = [];

  constructor(halfAngle: number) {
    const g = new THREE.CircleGeometry(1, 18, Math.PI / 2 - halfAngle, halfAngle * 2).rotateX(-Math.PI / 2);
    // CircleGeometry começa no +X; após rotateX(-90°) o setor centrado em +90° aponta para -Z. Gira para +Z.
    g.rotateY(Math.PI);
    this.batch = new InstanceBatch(
      g,
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      64,
    );
  }

  add(x: number, y: number, z: number, a: number, r: number, color: number): void {
    if (this.list.length >= 64) this.list.shift();
    this.list.push({ x, y, z, a, r, life: 0.22, c: hexToRgb(color) });
  }

  update(dt: number): void {
    this.list = this.list.filter((c) => (c.life -= dt) > 0);
    const b = this.batch;
    b.begin();
    for (const c of this.list) {
      const k = c.life / 0.22;
      const s = c.r * (1.1 - k * 0.3);
      b.push(c.x, c.y, c.z, c.a, s, 1, s, c.c[0] * k * 0.45, c.c[1] * k * 0.3, c.c[2] * k * 0.2);
    }
    b.end();
  }
}
