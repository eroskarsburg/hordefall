import * as THREE from 'three';
import { addRimLight } from './rim';

const N = 90;

/**
 * Corvos: pousados sobre lápides, cercas e postes; levantam voo grasnando quando o jogador chega
 * perto, circulam e somem no céu, e voltam ao poleiro depois de um tempo. Geometria low-poly
 * procedural (corpo + duas asas que batem), 3 InstancedMesh, sem alocação por frame.
 */
export class Ravens {
  readonly group = new THREE.Group();
  private readonly body: THREE.InstancedMesh;
  private readonly wingL: THREE.InstancedMesh;
  private readonly wingR: THREE.InstancedMesh;
  private readonly hx = new Float32Array(N);
  private readonly hy = new Float32Array(N);
  private readonly hz = new Float32Array(N);
  private readonly x = new Float32Array(N);
  private readonly y = new Float32Array(N);
  private readonly z = new Float32Array(N);
  private readonly vx = new Float32Array(N);
  private readonly vy = new Float32Array(N);
  private readonly vz = new Float32Array(N);
  private readonly yaw = new Float32Array(N);
  private readonly state = new Uint8Array(N); // 0 pousado · 1 voando
  private readonly t = new Float32Array(N);
  private n = 0;
  private readonly o = new THREE.Object3D();
  /** Chamado quando um bando levanta voo (som). */
  onTakeoff: (() => void) | null = null;

  constructor() {
    const mat = addRimLight(new THREE.MeshLambertMaterial({ color: 0x14121a }), 0x6a7aa8, 0.5);
    const bodyGeo = new THREE.ConeGeometry(0.16, 0.6, 5).rotateX(Math.PI / 2);
    const head = new THREE.SphereGeometry(0.12, 6, 5).translate(0, 0.1, 0.3);
    const beak = new THREE.ConeGeometry(0.04, 0.16, 4).rotateX(Math.PI / 2).translate(0, 0.08, 0.46);
    const tail = new THREE.ConeGeometry(0.1, 0.3, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.38);
    this.body = new THREE.InstancedMesh(mergeGeos([bodyGeo, head, beak, tail]), mat, N);
    const wing = (s: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, s * 0.55, 0, 0.02, 0, 0, -0.2, s * 0.55, 0, 0.02, s * 0.5, 0, -0.18, 0, 0, -0.2], 3));
      g.computeVertexNormals();
      return g;
    };
    const wmat = mat.clone();
    (wmat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    this.wingL = new THREE.InstancedMesh(wing(-1), wmat, N);
    this.wingR = new THREE.InstancedMesh(wing(1), wmat, N);
    for (const m of [this.body, this.wingL, this.wingR]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = true;
      this.group.add(m);
    }
  }

  /** Define os poleiros (topo de lápides, cercas, postes). */
  setPerches(perches: { x: number; y: number; z: number }[]): void {
    this.n = Math.min(N, perches.length);
    for (let i = 0; i < this.n; i++) {
      const p = perches[i];
      this.hx[i] = this.x[i] = p.x;
      this.hy[i] = this.y[i] = p.y;
      this.hz[i] = this.z[i] = p.z;
      this.yaw[i] = Math.random() * Math.PI * 2;
      this.state[i] = 0;
      this.t[i] = Math.random() * 10;
    }
    for (const m of [this.body, this.wingL, this.wingR]) m.count = this.n;
  }

  update(dt: number, time: number, px: number, pz: number): void {
    const o = this.o;
    let took = false;
    for (let i = 0; i < this.n; i++) {
      this.t[i] += dt;
      let flap = 0;
      if (this.state[i] === 0) {
        const dx = this.x[i] - px, dz = this.z[i] - pz;
        if (dx * dx + dz * dz < 49) {
          // espanta: voa para longe e para cima
          const l = Math.hypot(dx, dz) || 1;
          this.state[i] = 1;
          this.t[i] = 0;
          this.vx[i] = (dx / l) * 6 + (Math.random() - 0.5) * 3;
          this.vz[i] = (dz / l) * 6 + (Math.random() - 0.5) * 3;
          this.vy[i] = 4 + Math.random() * 2;
          took = true;
        } else {
          // ocioso: vira a cabeça e ajeita as asas de vez em quando
          if (Math.sin(this.t[i] * 0.7 + i) > 0.995) this.yaw[i] += (Math.random() - 0.5) * 1.5;
          flap = Math.sin(this.t[i] * 2 + i) > 0.97 ? 0.5 : 0.05;
        }
      } else {
        this.x[i] += this.vx[i] * dt;
        this.y[i] += this.vy[i] * dt;
        this.z[i] += this.vz[i] * dt;
        this.vy[i] = Math.max(1.2, this.vy[i] - 1.5 * dt);
        this.yaw[i] = Math.atan2(this.vx[i], this.vz[i]);
        flap = Math.sin(time * 18 + i) * 0.9;
        // depois de sumir no céu, volta ao poleiro
        if (this.t[i] > 18) {
          this.state[i] = 0;
          this.x[i] = this.hx[i];
          this.y[i] = this.hy[i];
          this.z[i] = this.hz[i];
        }
      }
      o.position.set(this.x[i], this.y[i], this.z[i]);
      o.rotation.set(this.state[i] ? -0.25 : 0.15, this.yaw[i], 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      this.body.setMatrixAt(i, o.matrix);
      o.rotation.set(this.state[i] ? -0.25 : 0.15, this.yaw[i], -flap);
      o.updateMatrix();
      this.wingL.setMatrixAt(i, o.matrix);
      o.rotation.set(this.state[i] ? -0.25 : 0.15, this.yaw[i], flap);
      o.updateMatrix();
      this.wingR.setMatrixAt(i, o.matrix);
    }
    this.body.instanceMatrix.needsUpdate = true;
    this.wingL.instanceMatrix.needsUpdate = true;
    this.wingR.instanceMatrix.needsUpdate = true;
    if (took) this.onTakeoff?.();
  }
}

function mergeGeos(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const p of parts) n += p.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  let off = 0;
  for (const p of parts) {
    const a = p.getAttribute('position').array as Float32Array;
    pos.set(a, off);
    off += a.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}
