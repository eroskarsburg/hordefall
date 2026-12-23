import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { InstanceBatch } from './instancing';

/**
 * Animação em textura (VAT): todas as poses de um inimigo ficam em duas texturas (posição e
 * normal) e a placa escolhe a pose de cada instância pelo `aPhase` (0..1). Sem isso cada pose era
 * uma malha com o seu desenho: 8 poses × 25 inimigos × níveis de detalhe.
 * Mesma ideia de godot/game/render/vat_model.gd.
 */
const WIDTH = 256;
/** Teto de triângulos por nível: perto, médio, longe (iguais aos do Godot). */
export const LOD_BUDGET = [3000, 1000, 520];

export interface VatTextures { pos: THREE.DataTexture; nrm: THREE.DataTexture; frames: number; rows: number }

export function vatTextures(frames: THREE.BufferGeometry[]): VatTextures {
  const n = frames[0].attributes.position.count;
  const rows = Math.ceil(n / WIDTH);
  const pos = new Float32Array(WIDTH * rows * frames.length * 4);
  const nrm = new Uint8Array(WIDTH * rows * frames.length * 4);
  frames.forEach((g, f) => {
    const p = g.attributes.position.array;
    const m = g.attributes.normal.array;
    let o = f * rows * WIDTH * 4;
    for (let i = 0; i < n; i++, o += 4) {
      for (let k = 0; k < 3; k++) {
        pos[o + k] = p[i * 3 + k];
        nrm[o + k] = Math.round((m[i * 3 + k] * 0.5 + 0.5) * 255);
      }
    }
  });
  const tex = (data: Float32Array | Uint8Array, type: THREE.TextureDataType) => {
    const t = new THREE.DataTexture(data as Float32Array<ArrayBuffer>, WIDTH, rows * frames.length, THREE.RGBAFormat, type);
    t.needsUpdate = true;
    return t;
  };
  return { pos: tex(pos, THREE.FloatType), nrm: tex(nrm, THREE.UnsignedByteType), frames: frames.length, rows };
}

/** Faz o material ler a pose da textura. `blend` mistura duas poses (perto); longe usa a pose seca. */
export function applyVat<T extends THREE.Material>(mat: T, v: VatTextures, blend: boolean): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.vatPos = { value: v.pos };
    sh.uniforms.vatNrm = { value: v.nrm };
    sh.uniforms.vatDim = { value: new THREE.Vector2(v.frames, v.rows) };
    const mix = (tex: string, dec: string) => (blend
      ? `mix(texelFetch(${tex}, vatUv(vf0), 0).xyz, texelFetch(${tex}, vatUv((vf0 + 1) % int(vatDim.x)), 0).xyz, vfk)${dec}`
      : `texelFetch(${tex}, vatUv(vf0), 0).xyz${dec}`);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `attribute float aPhase;
uniform highp sampler2D vatPos;
uniform sampler2D vatNrm;
uniform vec2 vatDim;
ivec2 vatUv(int f) { return ivec2(gl_VertexID % ${WIDTH}, gl_VertexID / ${WIDTH} + f * int(vatDim.y)); }
void main() {
  float vff = fract(aPhase) * vatDim.x;
  int vf0 = int(vff) % int(vatDim.x);
  float vfk = fract(vff);`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(${mix('vatNrm', ' * 2.0 - 1.0')});`)
      .replace('#include <begin_vertex>', `vec3 transformed = ${mix('vatPos', '')};`);
  };
  mat.customProgramCacheKey = () => `${prevKey}|vat${blend ? 1 : 0}`;
  return mat;
}

/** Índices de cada nível de detalhe, simplificados a partir da pose 0 (os vértices não mudam). */
export function lodIndices(geo: THREE.BufferGeometry, budgets = LOD_BUDGET): THREE.BufferAttribute[] {
  const full = new Uint32Array(geo.index!.array);
  const pos = geo.attributes.position.array as Float32Array;
  let last: THREE.BufferAttribute | null = null;
  return budgets.map((tris) => {
    if (full.length <= tris * 3) return (last ??= new THREE.BufferAttribute(full, 1));
    const [out] = MeshoptSimplifier.simplify(full, pos, 3, tris * 3, 0.08, ['Permissive', 'Prune']);
    return (last = new THREE.BufferAttribute(out, 1));
  });
}

/** Lote instanciado com a fase da animação por instância. */
export class VatBatch extends InstanceBatch {
  private readonly phase: THREE.InstancedBufferAttribute;

  constructor(src: THREE.BufferGeometry, index: THREE.BufferAttribute, mat: THREE.Material, depth: THREE.Material | null, cap: number) {
    const geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) geo.setAttribute(name, attr);
    geo.setIndex(index);
    geo.boundingSphere = src.boundingSphere;
    const phase = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPhase', phase);
    super(geo, mat, cap);
    this.phase = phase;
    if (depth) this.mesh.customDepthMaterial = depth;
  }

  /** Fase da última instância adicionada com `push`. */
  setPhase(p: number): void {
    (this.phase.array as Float32Array)[this.count - 1] = p;
  }

  override end(): void {
    super.end();
    if (this.count === 0) return;
    this.phase.clearUpdateRanges();
    this.phase.addUpdateRange(0, this.count);
    this.phase.needsUpdate = true;
  }
}
