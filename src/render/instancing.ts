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
