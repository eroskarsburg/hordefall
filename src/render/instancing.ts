import * as THREE from 'three';

/** InstancedMesh com escrita direta de matriz (rotação Y + escala) e cor, sem Object3D. */
export class InstanceBatch {
  readonly mesh: THREE.InstancedMesh;
  count = 0;
  private readonly m: Float32Array;
  private readonly c: Float32Array;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly cap: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.m = this.mesh.instanceMatrix.array as Float32Array;
    this.c = this.mesh.instanceColor!.array as Float32Array;
  }

  begin(): void {
    this.count = 0;
  }

  /** Adiciona instância; retorna false se lotado. */
  push(x: number, y: number, z: number, rotY: number, sx: number, sy: number, sz: number, r = 1, g = 1, b = 1): boolean {
    if (this.count >= this.cap) return false;
    const i = this.count++;
    const o = i * 16;
    const m = this.m;
    const cs = Math.cos(rotY);
    const sn = Math.sin(rotY);
    m[o] = cs * sx; m[o + 1] = 0; m[o + 2] = -sn * sx; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = sn * sz; m[o + 9] = 0; m[o + 10] = cs * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    const co = i * 3;
    this.c[co] = r;
    this.c[co + 1] = g;
    this.c[co + 2] = b;
    return true;
  }

  /** Instância com matriz arbitrária (rotações completas). */
  pushMatrix(mat: THREE.Matrix4, r = 1, g = 1, b = 1): boolean {
    if (this.count >= this.cap) return false;
    const i = this.count++;
    mat.toArray(this.m, i * 16);
    const co = i * 3;
    this.c[co] = r;
    this.c[co + 1] = g;
    this.c[co + 2] = b;
    return true;
  }

  end(): void {
    this.mesh.count = this.count;
    // lotes vazios não entram na fila de desenho (há um lote por quadro de animação)
    this.mesh.visible = this.count > 0;
    if (this.count > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, this.count * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.clearUpdateRanges();
      this.mesh.instanceColor!.addUpdateRange(0, this.count * 3);
      this.mesh.instanceColor!.needsUpdate = true;
    }
  }
}

export function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

/**
 * Lote estático com descarte por instância: guarda uma cópia das matrizes e, a cada quadro,
 * envia à GPU só as instâncias dentro da visão (e antes do fim da névoa). Um InstancedMesh
 * cobrindo o mapa inteiro tem esfera envolvente gigante e nunca é descartado pelo Three.
 */
export class StaticInstances {
  private readonly mats: Float32Array;
  private readonly cols: Float32Array | null;
  /** x, y, z, raio de cada instância. */
  private readonly spheres: Float32Array;
  private readonly n: number;
  private readonly sph = new THREE.Sphere();

  constructor(readonly mesh: THREE.InstancedMesh) {
    this.n = mesh.count;
    this.mats = (mesh.instanceMatrix.array as Float32Array).slice(0, this.n * 16);
    this.cols = mesh.instanceColor ? (mesh.instanceColor.array as Float32Array).slice(0, this.n * 3) : null;
    const geo = mesh.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const gs = geo.boundingSphere!;
    this.spheres = new Float32Array(this.n * 4);
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      m.fromArray(this.mats, i * 16);
      v.copy(gs.center).applyMatrix4(m);
      this.spheres[i * 4] = v.x;
      this.spheres[i * 4 + 1] = v.y;
      this.spheres[i * 4 + 2] = v.z;
      this.spheres[i * 4 + 3] = gs.radius * m.getMaxScaleOnAxis();
    }
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  /**
   * Mantém as instâncias na visão, mais as que estão a até `keepNear` de (px, pz) — com sombras,
   * quem está fora da tela ainda projeta sombra nela.
   */
  cull(frustum: THREE.Frustum, cx: number, cz: number, far: number, px: number, pz: number, keepNear: number): void {
    const dst = this.mesh.instanceMatrix.array as Float32Array;
    const dcol = this.mesh.instanceColor ? (this.mesh.instanceColor.array as Float32Array) : null;
    const s = this.spheres;
    const sph = this.sph;
    const far2 = far * far;
    const near2 = keepNear * keepNear;
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      const x = s[i * 4];
      const z = s[i * 4 + 2];
      const r = s[i * 4 + 3];
      const dc2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (dc2 > far2 + r * r) continue;
      const near = near2 > 0 && (x - px) * (x - px) + (z - pz) * (z - pz) < near2;
      if (!near) {
        sph.center.set(x, s[i * 4 + 1], z);
        sph.radius = r;
        if (!frustum.intersectsSphere(sph)) continue;
      }
      dst.set(this.mats.subarray(i * 16, i * 16 + 16), k * 16);
      if (dcol && this.cols) dcol.set(this.cols.subarray(i * 3, i * 3 + 3), k * 3);
      k++;
    }
    this.mesh.count = k;
    this.mesh.visible = k > 0;
    if (k > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, k * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) {
        this.mesh.instanceColor.clearUpdateRanges();
        this.mesh.instanceColor.addUpdateRange(0, k * 3);
        this.mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
