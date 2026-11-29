import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS, CELL } from './vfxAtlas';

/** Modos de orientação do sprite. */
export const M_BILL = 0; // de frente para a câmera
export const M_FLAT = 1; // deitado no chão (decalque)
export const M_AXIS = 2; // alongado ao longo de uma direção 3D, largura virada para a câmera

const VERT = /* glsl */ `
attribute vec4 iA; // pos.xyz, rotação
attribute vec4 iB; // tamanho x/y, célula, modo
attribute vec4 iC; // cor rgba
attribute vec3 iD; // direção (modo eixo)
uniform vec2 uGrid;
varying vec2 vUv;
varying vec4 vCol;
varying float vDepth;
void main() {
  vec2 q = position.xy * iB.xy;
  float c = cos(iA.w), s = sin(iA.w);
  vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  vec4 mv;
  if (iB.w < 0.5) {
    mv = viewMatrix * vec4(iA.xyz, 1.0);
    mv.xy += r;
  } else if (iB.w < 1.5) {
    mv = viewMatrix * vec4(iA.x + r.x, iA.y, iA.z - r.y, 1.0);
  } else {
    mv = viewMatrix * vec4(iA.xyz, 1.0);
    vec3 d = (viewMatrix * vec4(iD, 0.0)).xyz;
    float l = length(d);
    d = l > 1e-5 ? d / l : vec3(0.0, 1.0, 0.0);
    vec3 n = cross(d, normalize(-mv.xyz));
    float nl = length(n);
    n = nl > 1e-5 ? n / nl : vec3(1.0, 0.0, 0.0);
    mv.xyz += d * q.y + n * q.x;
  }
  gl_Position = projectionMatrix * mv;
  float col = mod(iB.z, uGrid.x);
  float row = floor(iB.z / uGrid.x + 0.001);
  vUv = (vec2(col, uGrid.y - 1.0 - row) + uv) / uGrid;
  // cores de instância chegam em sRGB: converte para linear (o colorspace_fragment devolve na saída)
  vCol = vec4(pow(max(iC.rgb, vec3(0.0)), vec3(2.2)), iC.a);
  vDepth = -mv.z;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vUv;
varying vec4 vCol;
varying float vDepth;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float f = 1.0 - smoothstep(uFogNear, uFogFar, vDepth);
  float a = t.a * vCol.a * f;
  if (a < 0.004) discard;
  gl_FragColor = vec4(t.rgb * vCol.rgb, a);
  #include <colorspace_fragment>
}`;

/** Lote de sprites instanciados do atlas de VFX (1 draw call). */
export class SpriteBatch {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly a: Float32Array;
  private readonly b: Float32Array;
  private readonly c: Float32Array;
  private readonly d: Float32Array;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  count = 0;

  constructor(map: THREE.Texture, readonly cap: number, additive: boolean, ground: boolean) {
    const plane = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = plane.index;
    this.geo.setAttribute('position', plane.getAttribute('position'));
    this.geo.setAttribute('uv', plane.getAttribute('uv'));
    this.a = new Float32Array(cap * 4);
    this.b = new Float32Array(cap * 4);
    this.c = new Float32Array(cap * 4);
    this.d = new Float32Array(cap * 3);
    const mk = (arr: Float32Array, n: number, name: string) => {
      const at = new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, at);
      return at;
    };
    this.attrs = [mk(this.a, 4, 'iA'), mk(this.b, 4, 'iB'), mk(this.c, 4, 'iC'), mk(this.d, 3, 'iD')];
    this.geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uGrid: { value: new THREE.Vector2(ATLAS_COLS, ATLAS_ROWS) },
        uFogNear: { value: 60 },
        uFogFar: { value: 160 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: !ground,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ground ? -9 : additive ? 5 : 4;
  }

  setFog(near: number, far: number): void {
    this.mat.uniforms.uFogNear.value = near;
    this.mat.uniforms.uFogFar.value = far;
  }

  begin(): void {
    this.count = 0;
  }

  /** Sprite genérico. Cor em 0..1 (pode passar de 1 no aditivo = mais brilho). */
  push(mode: number, cell: number, x: number, y: number, z: number, sx: number, sy: number, rot: number,
    r: number, g: number, b: number, a: number, dx = 0, dy = 1, dz = 0): void {
    if (this.count >= this.cap || a <= 0.003) return;
    const i = this.count++;
    const o = i * 4;
    this.a[o] = x; this.a[o + 1] = y; this.a[o + 2] = z; this.a[o + 3] = rot;
    this.b[o] = sx; this.b[o + 1] = sy; this.b[o + 2] = cell; this.b[o + 3] = mode;
    this.c[o] = r; this.c[o + 1] = g; this.c[o + 2] = b; this.c[o + 3] = a;
    const p = i * 3;
    this.d[p] = dx; this.d[p + 1] = dy; this.d[p + 2] = dz;
  }

  /** Atalhos com cor hex. */
  bill(cell: number, x: number, y: number, z: number, size: number, rot: number, hex: number, a: number, bright = 1): void {
    this.push(M_BILL, cell, x, y, z, size, size, rot, ((hex >> 16) & 255) / 255 * bright, ((hex >> 8) & 255) / 255 * bright, (hex & 255) / 255 * bright, a);
  }

  flat(cell: number, x: number, y: number, z: number, size: number, rot: number, hex: number, a: number, bright = 1): void {
    this.push(M_FLAT, cell, x, y, z, size, size, rot, ((hex >> 16) & 255) / 255 * bright, ((hex >> 8) & 255) / 255 * bright, (hex & 255) / 255 * bright, a);
  }

  axis(cell: number, x: number, y: number, z: number, w: number, len: number, dx: number, dy: number, dz: number, hex: number, a: number, bright = 1): void {
    this.push(M_AXIS, cell, x, y, z, w, len, 0, ((hex >> 16) & 255) / 255 * bright, ((hex >> 8) & 255) / 255 * bright, (hex & 255) / 255 * bright, a, dx, dy, dz);
  }

  end(): void {
    this.geo.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    for (const at of this.attrs) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, this.count * at.itemSize);
      at.needsUpdate = true;
    }
  }
}

/** Os quatro lotes de VFX (aditivo/alfa × no ar/no chão). */
export interface FxBatches {
  add: SpriteBatch;
  alpha: SpriteBatch;
  gAdd: SpriteBatch;
  gAlpha: SpriteBatch;
}

const PCAP = 5000;
/** Flags das partículas. */
export const P_ADD = 1; // aditiva (senão alfa)
export const P_GROUND = 2; // decalque no chão (lote de chão)
export const P_STRETCH = 4; // alonga na direção da velocidade
export const P_FLAT = 8; // deitada (modo plano)
export const P_UP = 16; // coluna vertical (pilar de luz): largura = tamanho, altura = 3,5 × tamanho

/**
 * Partículas de sprite (SoA, pool fixo, sem alocação por frame).
 * Cada partícula tem célula do atlas, cor inicial→final, tamanho inicial→final, gravidade,
 * arrasto e giro. Servem para faíscas, fumaça, chamas, almas, runas que se expandem etc.
 */
export class SpriteFx {
  private n = 0;
  private readonly x = new Float32Array(PCAP);
  private readonly y = new Float32Array(PCAP);
  private readonly z = new Float32Array(PCAP);
  private readonly vx = new Float32Array(PCAP);
  private readonly vy = new Float32Array(PCAP);
  private readonly vz = new Float32Array(PCAP);
  private readonly life = new Float32Array(PCAP);
  private readonly max = new Float32Array(PCAP);
  private readonly s0 = new Float32Array(PCAP);
  private readonly s1 = new Float32Array(PCAP);
  private readonly rot = new Float32Array(PCAP);
  private readonly spin = new Float32Array(PCAP);
  private readonly grav = new Float32Array(PCAP);
  private readonly drag = new Float32Array(PCAP);
  private readonly cell = new Uint8Array(PCAP);
  private readonly flags = new Uint8Array(PCAP);
  private readonly c0 = new Float32Array(PCAP * 3);
  private readonly c1 = new Float32Array(PCAP * 3);
  private readonly a0 = new Float32Array(PCAP);
  /** Escala global de quantidade (qualidade gráfica). */
  density = 1;

  get active(): number {
    return this.n;
  }

  emit(cell: number, flags: number, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, s0: number, s1: number, color: number, color2: number, alpha: number,
    grav = 0, drag = 0, spin = 0, rot = Math.random() * 6.283): void {
    let i: number;
    if (this.n < PCAP) i = this.n++;
    else i = (Math.random() * PCAP) | 0;
    this.x[i] = x; this.y[i] = y; this.z[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = this.max[i] = life;
    this.s0[i] = s0; this.s1[i] = s1;
    this.rot[i] = rot; this.spin[i] = spin;
    this.grav[i] = grav; this.drag[i] = drag;
    this.cell[i] = cell; this.flags[i] = flags;
    const k = i * 3;
    this.c0[k] = ((color >> 16) & 255) / 255; this.c0[k + 1] = ((color >> 8) & 255) / 255; this.c0[k + 2] = (color & 255) / 255;
    this.c1[k] = ((color2 >> 16) & 255) / 255; this.c1[k + 1] = ((color2 >> 8) & 255) / 255; this.c1[k + 2] = (color2 & 255) / 255;
    this.a0[i] = alpha;
  }

  /** Explosão genérica (compatível com a API antiga): faíscas alongadas + brilhos + fumaça. */
  spawn(x: number, y: number, z: number, color: number, count: number, speed = 6): void {
    const n = Math.max(1, Math.round(count * this.density));
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283;
      const up = Math.random();
      const s = speed * (0.4 + Math.random() * 0.8);
      const vx = Math.cos(a) * s * (1 - up * 0.5);
      const vz = Math.sin(a) * s * (1 - up * 0.5);
      const vy = up * s * 1.1 + 2;
      const r = Math.random();
      if (r < 0.55) this.emit(CELL.SPARK, P_ADD | P_STRETCH, x, y, z, vx, vy, vz, 0.3 + Math.random() * 0.35, 0.22, 0.05, 0xffffff, color, 1, 18, 1.5);
      else if (r < 0.85) this.emit(CELL.GLOW, P_ADD, x, y, z, vx * 0.6, vy * 0.6, vz * 0.6, 0.35 + Math.random() * 0.3, 0.7, 0.1, color, color, 0.9, 10, 2);
      else this.emit(CELL.SMOKE, 0, x, y, z, vx * 0.2, 1 + Math.random(), vz * 0.2, 0.7 + Math.random() * 0.5, 0.8, 2.4, 0x2a2228, 0x0e0a0c, 0.45, -1, 1.5, (Math.random() - 0.5) * 2);
    }
  }

  update(dt: number, out: FxBatches): void {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const l = --this.n;
        if (i !== l) this.move(l, i);
        i--;
        continue;
      }
      const d = this.drag[i] > 0 ? Math.exp(-this.drag[i] * dt) : 1;
      this.vx[i] *= d; this.vz[i] *= d;
      this.vy[i] = this.vy[i] * d - this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.z[i] += this.vz[i] * dt;
      this.rot[i] += this.spin[i] * dt;
      const t = 1 - this.life[i] / this.max[i];
      const e = 1 - (1 - t) * (1 - t);
      const size = this.s0[i] + (this.s1[i] - this.s0[i]) * e;
      const fade = Math.min(1, t * 12) * (1 - t);
      const k = i * 3;
      const r = this.c0[k] + (this.c1[k] - this.c0[k]) * t;
      const g = this.c0[k + 1] + (this.c1[k + 1] - this.c0[k + 1]) * t;
      const b = this.c0[k + 2] + (this.c1[k + 2] - this.c0[k + 2]) * t;
      const f = this.flags[i];
      const batch = f & P_GROUND ? (f & P_ADD ? out.gAdd : out.gAlpha) : f & P_ADD ? out.add : out.alpha;
      const a = this.a0[i] * fade;
      if (f & P_UP) {
        batch.push(M_AXIS, this.cell[i], this.x[i], this.y[i], this.z[i], size, size * 3.5, 0, r, g, b, a, 0, 1, 0);
      } else if (f & P_STRETCH) {
        const sp = Math.hypot(this.vx[i], this.vy[i], this.vz[i]);
        batch.push(M_AXIS, this.cell[i], this.x[i], this.y[i], this.z[i], size, Math.max(size, sp * 0.06 + size), 0, r, g, b, a, this.vx[i], this.vy[i], this.vz[i]);
      } else {
        batch.push(f & P_FLAT ? M_FLAT : M_BILL, this.cell[i], this.x[i], this.y[i], this.z[i], size, size, this.rot[i], r, g, b, a);
      }
    }
  }

  private move(from: number, to: number): void {
    this.x[to] = this.x[from]; this.y[to] = this.y[from]; this.z[to] = this.z[from];
    this.vx[to] = this.vx[from]; this.vy[to] = this.vy[from]; this.vz[to] = this.vz[from];
    this.life[to] = this.life[from]; this.max[to] = this.max[from];
    this.s0[to] = this.s0[from]; this.s1[to] = this.s1[from];
    this.rot[to] = this.rot[from]; this.spin[to] = this.spin[from];
    this.grav[to] = this.grav[from]; this.drag[to] = this.drag[from];
    this.cell[to] = this.cell[from]; this.flags[to] = this.flags[from];
    this.a0[to] = this.a0[from];
    for (let q = 0; q < 3; q++) {
      this.c0[to * 3 + q] = this.c0[from * 3 + q];
      this.c1[to * 3 + q] = this.c1[from * 3 + q];
    }
  }
}

const BCAP = 160;
const BSEG = 8;

/** Raios: cadeia de segmentos com brilho (glow colorido + núcleo branco) e clarões nas pontas. */
export class Bolts {
  private readonly pts = new Float32Array(BCAP * (BSEG + 1) * 3);
  private readonly life = new Float32Array(BCAP);
  private readonly col = new Uint32Array(BCAP);
  private readonly width = new Float32Array(BCAP);
  private n = 0;

  add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, width = 1): void {
    const i = this.n < BCAP ? this.n++ : (Math.random() * BCAP) | 0;
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const o = i * (BSEG + 1) * 3;
    for (let k = 0; k <= BSEG; k++) {
      const t = k / BSEG;
      const j = k === 0 || k === BSEG ? 0 : len * 0.09;
      this.pts[o + k * 3] = x0 + (x1 - x0) * t + (Math.random() - 0.5) * j;
      this.pts[o + k * 3 + 1] = y0 + (y1 - y0) * t + (Math.random() - 0.5) * j;
      this.pts[o + k * 3 + 2] = z0 + (z1 - z0) * t + (Math.random() - 0.5) * j;
    }
    this.life[i] = 0.22;
    this.col[i] = color;
    this.width[i] = width;
  }

  update(dt: number, add: SpriteBatch): void {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const l = --this.n;
        if (i !== l) {
          this.life[i] = this.life[l];
          this.col[i] = this.col[l];
          this.width[i] = this.width[l];
          this.pts.copyWithin(i * (BSEG + 1) * 3, l * (BSEG + 1) * 3, (l + 1) * (BSEG + 1) * 3);
        }
        i--;
        continue;
      }
      const k = Math.min(1, this.life[i] / 0.14);
      const flick = 0.75 + Math.random() * 0.25;
      const o = i * (BSEG + 1) * 3;
      const w = this.width[i];
      const c = this.col[i];
      for (let s = 0; s < BSEG; s++) {
        const ax = this.pts[o + s * 3], ay = this.pts[o + s * 3 + 1], az = this.pts[o + s * 3 + 2];
        const bx = this.pts[o + s * 3 + 3], by = this.pts[o + s * 3 + 4], bz = this.pts[o + s * 3 + 5];
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const len = Math.hypot(dx, dy, dz) * 1.15;
        const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
        add.axis(CELL.BEAM, mx, my, mz, 0.9 * w, len, dx, dy, dz, c, k * flick * 0.8, 1.2);
        add.axis(CELL.BEAM, mx, my, mz, 0.28 * w, len, dx, dy, dz, 0xffffff, k * flick, 1);
      }
      const ex = this.pts[o + BSEG * 3], ey = this.pts[o + BSEG * 3 + 1], ez = this.pts[o + BSEG * 3 + 2];
      add.bill(CELL.STAR, ex, ey, ez, 2.2 * w, this.life[i] * 20, c, k, 1.4);
      add.bill(CELL.GLOW, this.pts[o], this.pts[o + 1], this.pts[o + 2], 1.6 * w, 0, c, k * 0.7, 1.2);
    }
  }
}
