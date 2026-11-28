import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyShape } from '../content/types';
import type { ChestKind } from '../game/terrain';

/** Parte de um modelo. `glow` = desenhada sem iluminação (olhos, runas, brasas). */
type Part = { g: THREE.BufferGeometry; color: number; glow?: boolean };

function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function merge(parts: Part[]): THREE.BufferGeometry {
  const gs = parts.map((p) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g;
    g.deleteAttribute('uv');
    return paint(g, p.color);
  });
  const out = mergeGeometries(gs, false)!;
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

/** Separa partes iluminadas das luminosas. */
export interface SplitModel {
  body: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
}

function split(parts: Part[]): SplitModel {
  const lit = parts.filter((p) => !p.glow);
  const glow = parts.filter((p) => p.glow);
  return { body: merge(lit), glow: glow.length ? merge(glow) : null };
}

const tr = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};

const shade = (color: number, k: number) => new THREE.Color(color).multiplyScalar(k).getHex();

// Primitivas curtas
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cone = (r: number, h: number, s = 5) => new THREE.ConeGeometry(r, h, s);
const cyl = (rt: number, rb: number, h: number, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);

const BONE = 0xd9cfb4;
const BONE_D = 0x9e937a;
const BLOOD = 0x5c0000;
const VOID = 0x0a0608;
const TEETH = 0xf2ead2;
const IRON = 0x3d3b40;

/** Par de olhos luminosos. */
const eyes = (y: number, z: number, glow: number, s = 0.08, gap = 0.13): Part[] => [
  { g: tr(ico(s, 0), -gap, y, z), color: glow, glow: true },
  { g: tr(ico(s, 0), gap, y, z), color: glow, glow: true },
];

/** Fileira de dentes (cones para baixo). */
const teeth = (y: number, z: number, w: number, n: number, h = 0.12, up = false): Part[] =>
  Array.from({ length: n }, (_, k) => ({
    g: tr(cone(0.035, h, 3), -w / 2 + (k + 0.5) * (w / n), y, z, 1, 1, 1, up ? 0 : Math.PI),
    color: TEETH,
  }));

/** Esqueleto humanoide básico (para esqueleto e arqueiro). */
function skeletonParts(glow: number, bone = BONE): Part[] {
  return [
    { g: tr(ico(0.24, 1), 0, 1.62, 0.02, 1, 1.05, 1.1), color: bone },
    { g: tr(box(0.24, 0.1, 0.18), 0, 1.42, 0.08), color: BONE_D },
    { g: tr(ico(0.07, 0), -0.09, 1.64, 0.22), color: VOID },
    { g: tr(ico(0.07, 0), 0.09, 1.64, 0.22), color: VOID },
    ...eyes(1.64, 0.25, glow, 0.04, 0.09),
    { g: tr(cyl(0.04, 0.04, 0.7), 0, 1.0, -0.04), color: BONE_D },
    ...[0, 1, 2].map((k) => ({ g: tr(new THREE.TorusGeometry(0.17 - k * 0.02, 0.025, 4, 10), 0, 1.25 - k * 0.12, 0, 1, 1, 0.8, Math.PI / 2), color: bone })),
    { g: tr(box(0.34, 0.12, 0.18), 0, 0.72, 0), color: bone },
    { g: tr(cyl(0.04, 0.035, 0.72), -0.12, 0.36, 0), color: bone },
    { g: tr(cyl(0.04, 0.035, 0.72), 0.12, 0.36, 0), color: bone },
    { g: tr(cyl(0.035, 0.03, 0.62), -0.27, 1.05, 0.1, 1, 1, 1, -0.5, 0, 0.25), color: bone },
    { g: tr(cyl(0.035, 0.03, 0.62), 0.27, 1.05, 0.1, 1, 1, 1, -0.5, 0, -0.25), color: bone },
  ];
}

/** Geometria por formato de inimigo (pés na origem, olhando para +Z). */
export function enemyModel(shape: EnemyShape, color: number, glow: number): SplitModel {
  const dark = shade(color, 0.55);
  const light = shade(color, 1.25);
  switch (shape) {
    case 'ghoul':
      return split([
        { g: tr(new THREE.CapsuleGeometry(0.3, 0.45, 3, 7), 0, 0.95, 0.08, 1, 1, 0.85, 0.45), color },
        { g: tr(ico(0.27, 1), 0, 1.45, 0.38, 0.95, 1.05, 1), color: light },
        { g: tr(box(0.26, 0.1, 0.16), 0, 1.3, 0.55), color: dark },
        ...teeth(1.35, 0.6, 0.2, 4, 0.07),
        ...eyes(1.5, 0.6, glow, 0.055, 0.1),
        { g: tr(box(0.12, 0.7, 0.12), -0.3, 1.05, 0.42, 1, 1, 1, -1.15, 0, 0.1), color },
        { g: tr(box(0.12, 0.7, 0.12), 0.3, 1.1, 0.42, 1, 1, 1, -1.3, 0, -0.1), color },
        { g: tr(box(0.22, 0.18, 0.05), 0.05, 0.95, 0.34), color: BLOOD },
        { g: tr(cyl(0.1, 0.08, 0.6), -0.15, 0.3, 0), color: dark },
        { g: tr(cyl(0.1, 0.08, 0.6), 0.15, 0.3, 0.05), color: dark },
      ]);
    case 'skeleton':
      return split(skeletonParts(glow, color));
    case 'archer':
      return split([
        ...skeletonParts(glow, color),
        { g: tr(new THREE.TorusGeometry(0.5, 0.03, 4, 12, Math.PI), -0.4, 1.1, 0.35, 1, 1, 1, 0, Math.PI / 2, Math.PI / 2), color: 0x4e342e },
        { g: tr(cyl(0.008, 0.008, 1.0, 3), -0.4, 1.1, 0.35), color: 0xbdbdbd },
        { g: tr(cyl(0.1, 0.08, 0.55), 0.12, 1.25, -0.2, 1, 1, 1, 0.3), color: 0x3e2723 },
        { g: tr(ico(0.06, 0), -0.4, 1.12, 0.6), color: glow, glow: true },
      ]);
    case 'abomination':
      return split([
        { g: tr(ico(0.72, 1), 0, 0.95, 0, 1.05, 0.95, 0.9), color },
        { g: tr(ico(0.4, 1), 0.25, 1.35, -0.3), color: shade(color, 0.85) },
        { g: tr(ico(0.2, 1), 0, 1.6, 0.42), color: light },
        ...eyes(1.64, 0.6, glow, 0.05, 0.08),
        { g: tr(box(0.5, 0.06, 0.05), 0, 1.1, 0.68, 1, 1, 1, 0, 0, 0.4), color: VOID },
        { g: tr(box(0.4, 0.06, 0.05), 0.1, 0.8, 0.7, 1, 1, 1, 0, 0, -0.3), color: VOID },
        { g: tr(ico(0.28, 0), 0, 0.85, 0.6, 1.2, 0.8, 0.4), color: BLOOD },
        ...teeth(0.95, 0.78, 0.35, 6, 0.1),
        { g: tr(box(0.4, 1.0, 0.4), -0.85, 0.75, 0.15, 1, 1, 1, -0.3, 0, 0.25), color: shade(color, 0.9) },
        { g: tr(box(0.55, 0.45, 0.5), -0.98, 0.25, 0.32), color: dark },
        { g: tr(cyl(0.12, 0.1, 0.7), 0.75, 0.95, 0.2, 1, 1, 1, -0.6, 0, -0.5), color },
        { g: tr(new THREE.TorusGeometry(0.2, 0.04, 4, 8, Math.PI * 1.3), 0.95, 0.65, 0.5, 1, 1, 1, 0, Math.PI / 2, 0), color: IRON },
        { g: tr(cyl(0.18, 0.15, 0.5), -0.3, 0.25, 0), color: dark },
        { g: tr(cyl(0.18, 0.15, 0.5), 0.3, 0.25, 0), color: dark },
      ]);
    case 'bloated':
      return split([
        { g: tr(ico(0.62, 1), 0, 0.85, 0, 1.1, 1, 1.05), color },
        { g: tr(ico(0.2, 1), 0, 1.55, 0.15), color: light },
        ...eyes(1.6, 0.32, glow, 0.04, 0.07),
        ...[[-0.35, 1.0, 0.45], [0.3, 0.75, 0.5], [0.45, 1.15, 0.2], [-0.5, 0.7, 0.15], [0.05, 1.3, 0.4], [-0.15, 0.55, 0.58]].map(([x, y, z]) => ({
          g: tr(ico(0.09, 0), x, y, z), color: glow, glow: true,
        })),
        { g: tr(box(0.6, 0.04, 0.04), 0.05, 0.9, 0.66, 1, 1, 1, 0, 0, 0.6), color: 0x3e2723 },
        { g: tr(cyl(0.13, 0.1, 0.35), -0.25, 0.15, 0), color: dark },
        { g: tr(cyl(0.13, 0.1, 0.35), 0.25, 0.15, 0), color: dark },
        { g: tr(cyl(0.07, 0.06, 0.45), -0.6, 0.95, 0.1, 1, 1, 1, 0, 0, 0.8), color },
        { g: tr(cyl(0.07, 0.06, 0.45), 0.6, 0.95, 0.1, 1, 1, 1, 0, 0, -0.8), color },
      ]);
    case 'wraith':
      return split([
        { g: tr(cone(0.42, 1.2, 7), 0, -0.25, 0, 1, 1, 1, Math.PI), color },
        { g: tr(ico(0.33, 1), 0, 0.42, -0.02, 1, 1.15, 1), color: shade(color, 0.8) },
        { g: tr(ico(0.24, 1), 0, 0.38, 0.12), color: VOID },
        ...eyes(0.42, 0.3, glow, 0.06, 0.09),
        ...[-0.25, 0, 0.25].map((x) => ({ g: tr(cone(0.1, 0.5, 4), x, -0.85, -0.05, 1, 1, 1, Math.PI + 0.3 * x), color: shade(color, 0.7) })),
        { g: tr(cone(0.08, 0.7, 4), -0.4, 0.05, 0.25, 1, 1, 1, -1.3, 0, 0.4), color },
        { g: tr(cone(0.08, 0.7, 4), 0.4, 0.05, 0.25, 1, 1, 1, -1.3, 0, -0.4), color },
      ]);
    case 'shade':
      return split([
        { g: tr(cone(0.38, 1.6, 6), 0, 0.8, 0), color },
        { g: tr(ico(0.26, 0), 0, 1.75, 0.05, 1, 1.3, 1), color },
        ...eyes(1.8, 0.26, glow, 0.05, 0.08),
        { g: tr(box(0.22, 0.03, 0.03), 0, 1.62, 0.24), color: glow, glow: true },
        { g: tr(box(0.08, 1.2, 0.08), -0.42, 1.0, 0.25, 1, 1, 1, -0.6, 0, 0.35), color },
        { g: tr(box(0.08, 1.2, 0.08), 0.42, 1.0, 0.25, 1, 1, 1, -0.6, 0, -0.35), color },
        ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => ({ g: tr(cone(0.025, 0.25, 3), s * (0.62 + k * 0.03), 0.55, 0.65 + k * 0.05, 1, 1, 1, 1.2), color: TEETH }))),
        ...[0, 1, 2, 3].map((k) => ({ g: tr(cone(0.1, 0.6, 3), Math.sin(k * 1.6) * 0.3, 1.45 + k * 0.05, -0.2, 1, 1, 1, -0.8 + k * 0.2, 0, Math.sin(k) * 0.4), color })),
      ]);
    case 'rat':
      return split([
        { g: tr(ico(0.35, 1), 0, 0.3, -0.05, 0.85, 0.75, 1.3), color },
        { g: tr(cone(0.2, 0.45, 6), 0, 0.33, 0.52, 1, 1, 1, Math.PI / 2), color: light },
        { g: tr(ico(0.05, 0), 0, 0.33, 0.76), color: 0xe57373 },
        ...eyes(0.42, 0.52, glow, 0.04, 0.09),
        { g: tr(cone(0.08, 0.14, 4), -0.12, 0.55, 0.38), color: 0xe8a0a0 },
        { g: tr(cone(0.08, 0.14, 4), 0.12, 0.55, 0.38), color: 0xe8a0a0 },
        ...teeth(0.24, 0.68, 0.06, 2, 0.08),
        { g: tr(cone(0.04, 0.9, 4), 0, 0.22, -0.85, 1, 1, 1, -Math.PI / 2 - 0.15), color: 0xc49a9a },
        { g: tr(box(0.2, 0.06, 0.12), 0.15, 0.28, 0.1), color: BLOOD },
      ]);
    case 'bat':
      return split([
        { g: tr(ico(0.22, 1), 0, 0, 0, 0.9, 1, 1.1), color },
        { g: tr(ico(0.15, 1), 0, 0.2, 0.18), color },
        { g: tr(cone(0.05, 0.16, 3), -0.08, 0.38, 0.15), color },
        { g: tr(cone(0.05, 0.16, 3), 0.08, 0.38, 0.15), color },
        ...eyes(0.24, 0.31, glow, 0.035, 0.055),
        ...teeth(0.12, 0.3, 0.06, 2, 0.07),
        { g: tr(cone(0.4, 0.75, 3), -0.48, 0.05, 0, 1, 0.12, 1, 0, 0, Math.PI / 2 + 0.2), color: dark },
        { g: tr(cone(0.4, 0.75, 3), 0.48, 0.05, 0, 1, 0.12, 1, 0, 0, -Math.PI / 2 - 0.2), color: dark },
      ]);
    case 'werewolf':
      return split([
        { g: tr(ico(0.48, 1), 0, 1.15, 0.1, 1, 1.1, 0.85), color },
        { g: tr(ico(0.4, 1), 0, 0.72, -0.05, 0.85, 0.8, 0.75), color: shade(color, 0.85) },
        { g: tr(ico(0.27, 1), 0, 1.62, 0.42), color },
        { g: tr(box(0.2, 0.18, 0.4), 0, 1.55, 0.72), color: light },
        { g: tr(ico(0.05, 0), 0, 1.62, 0.92), color: VOID },
        ...teeth(1.47, 0.8, 0.16, 4, 0.09),
        ...teeth(1.47, 0.8, 0.16, 4, 0.08, true),
        { g: tr(cone(0.1, 0.3, 4), -0.16, 1.92, 0.36), color: dark },
        { g: tr(cone(0.1, 0.3, 4), 0.16, 1.92, 0.36), color: dark },
        ...eyes(1.7, 0.66, glow, 0.045, 0.11),
        { g: tr(box(0.2, 0.9, 0.2), -0.55, 1.0, 0.3, 1, 1, 1, -0.5, 0, 0.3), color },
        { g: tr(box(0.2, 0.9, 0.2), 0.55, 1.0, 0.3, 1, 1, 1, -0.5, 0, -0.3), color },
        ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => ({ g: tr(cone(0.03, 0.22, 3), s * (0.72 + k * 0.04), 0.62, 0.62 + k * 0.03, 1, 1, 1, 1.3), color: TEETH }))),
        { g: tr(box(0.22, 0.65, 0.25), -0.22, 0.3, 0, 1, 1, 1, 0.3), color: dark },
        { g: tr(box(0.22, 0.65, 0.25), 0.22, 0.3, 0, 1, 1, 1, 0.3), color: dark },
        { g: tr(cone(0.1, 0.6, 4), 0, 0.85, -0.55, 1, 1, 1, -1.9), color: dark },
      ]);
    case 'hound':
      return split([
        { g: tr(box(0.55, 0.45, 1.1), 0, 0.72, 0), color },
        { g: tr(box(0.42, 0.38, 0.42), 0, 0.95, 0.68), color: shade(color, 1.1) },
        { g: tr(box(0.26, 0.2, 0.35), 0, 0.85, 0.98), color },
        { g: tr(box(0.24, 0.05, 0.3), 0, 0.76, 1.0), color: glow, glow: true },
        ...teeth(0.8, 1.14, 0.2, 4, 0.08),
        ...eyes(1.03, 0.9, glow, 0.05, 0.12),
        { g: tr(cone(0.07, 0.3, 4), -0.13, 1.25, 0.58, 1, 1, 1, -0.4), color: dark },
        { g: tr(cone(0.07, 0.3, 4), 0.13, 1.25, 0.58, 1, 1, 1, -0.4), color: dark },
        ...[-0.4, -0.1, 0.2].map((z) => ({ g: tr(cone(0.07, 0.3, 4), 0, 1.05, z), color: glow, glow: true })),
        ...[[-0.2, 0.4], [0.2, 0.4], [-0.2, -0.4], [0.2, -0.4]].map(([x, z]) => ({ g: tr(cyl(0.07, 0.05, 0.55, 5), x, 0.27, z), color: dark })),
        { g: tr(cone(0.06, 0.5, 4), 0, 0.85, -0.75, 1, 1, 1, -2), color: dark },
      ]);
    case 'spider': {
      const legs: Part[] = [];
      for (const s of [-1, 1])
        for (let k = 0; k < 4; k++) {
          const z = 0.35 - k * 0.22;
          legs.push({ g: tr(box(0.6, 0.05, 0.05), s * 0.42, 0.62, z, 1, 1, 1, 0, s * (0.35 - k * 0.25), s * 0.6), color });
          legs.push({ g: tr(box(0.05, 0.6, 0.05), s * 0.82, 0.33, z + s * 0 - (k - 1.5) * 0.06, 1, 1, 1, 0, 0, s * 0.25), color: dark });
        }
      return split([
        { g: tr(ico(0.42, 1), 0, 0.6, -0.45, 1, 0.85, 1.15), color },
        { g: tr(ico(0.08, 0), 0, 0.95, -0.4), color: BLOOD },
        { g: tr(ico(0.25, 1), 0, 0.55, 0.15), color: shade(color, 1.2) },
        ...[[-0.07, 0.65], [0.07, 0.65], [-0.13, 0.6], [0.13, 0.6], [-0.04, 0.58], [0.04, 0.58]].map(([x, y]) => ({ g: tr(ico(0.035, 0), x, y, 0.38), color: glow, glow: true })),
        ...teeth(0.45, 0.38, 0.12, 2, 0.12),
        ...legs,
      ]);
    }
    case 'eye':
      return split([
        { g: tr(ico(0.55, 1), 0, 1.1, 0), color: 0xd8c8a0 },
        ...[0, 1, 2, 3, 4].map((k) => ({ g: tr(box(0.5, 0.025, 0.025), Math.sin(k * 1.3) * 0.2, 1.1 + Math.cos(k * 2.1) * 0.3, 0.45, 1, 1, 1, 0, 0.5, k * 0.7), color: 0xb71c1c })),
        { g: tr(ico(0.3, 1), 0, 1.1, 0.33, 1, 1, 0.6), color: glow, glow: true },
        { g: tr(box(0.07, 0.42, 0.06), 0, 1.1, 0.55), color: VOID },
        { g: tr(ico(0.3, 1), 0, 1.55, -0.1, 1.4, 0.4, 1.2), color },
        ...[0, 1, 2, 3, 4, 5].map((k) => {
          const a = (k / 6) * Math.PI * 2;
          return { g: tr(cone(0.1, 0.8, 4), Math.sin(a) * 0.28, 0.4, Math.cos(a) * 0.28, 1, 1, 1, Math.PI + Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4), color };
        }),
      ]);
    case 'crawler':
      return split([
        { g: tr(ico(0.48, 1), -0.2, 0.45, 0), color },
        { g: tr(ico(0.42, 1), 0.25, 0.4, 0.1), color: shade(color, 0.85) },
        { g: tr(ico(0.32, 1), 0, 0.75, -0.15), color: light },
        ...[[-0.3, 0.7, 0.35], [0.1, 0.85, 0.25], [0.35, 0.55, 0.45], [-0.05, 0.5, 0.48], [0.25, 0.85, -0.05]].map(([x, y, z]) => ({ g: tr(ico(0.06, 0), x, y, z), color: glow, glow: true })),
        { g: tr(box(0.35, 0.12, 0.1), 0, 0.3, 0.5), color: VOID },
        ...teeth(0.35, 0.53, 0.3, 5, 0.09),
        ...teeth(0.25, 0.53, 0.3, 5, 0.08, true),
      ]);
    case 'larva':
      return split([
        { g: tr(ico(0.35, 1), 0, 0.32, 0.25), color },
        { g: tr(ico(0.32, 1), 0, 0.3, -0.15), color: shade(color, 0.9) },
        { g: tr(ico(0.26, 1), 0, 0.26, -0.5), color: shade(color, 0.8) },
        { g: tr(cyl(0.14, 0.14, 0.05, 8), 0, 0.33, 0.58, 1, 1, 1, Math.PI / 2), color: 0x4a0000 },
        ...teeth(0.41, 0.6, 0.2, 4, 0.07),
      ]);
    case 'cultist':
      return split([
        { g: tr(cone(0.55, 1.5, 7), 0, 0.75, 0), color },
        { g: tr(ico(0.3, 1), 0, 1.6, 0, 1, 1.1, 1), color: dark },
        { g: tr(cone(0.18, 0.4, 5), 0, 1.92, -0.15, 1, 1, 1, -0.5), color: dark },
        { g: tr(ico(0.2, 0), 0, 1.58, 0.15), color: VOID },
        ...eyes(1.62, 0.3, glow, 0.04, 0.07),
        { g: tr(new THREE.TorusGeometry(0.16, 0.025, 3, 5), 0, 1.15, 0.36), color: glow, glow: true },
        { g: tr(cyl(0.05, 0.05, 0.25), 0.35, 1.05, 0.38), color: 0xe0d6b0 },
        { g: tr(cone(0.04, 0.1, 4), 0.35, 1.23, 0.38), color: 0xffb74d, glow: true },
        { g: tr(cyl(0.025, 0.025, 1.9, 4), -0.48, 0.95, 0.15), color: 0x3e2723 },
        { g: tr(ico(0.12, 0), -0.48, 1.95, 0.15), color: BONE },
        { g: tr(ico(0.05, 0), -0.48, 1.97, 0.26), color: glow, glow: true },
      ]);
    case 'mimic':
      return split([
        { g: tr(box(1.3, 0.62, 0.85), 0, 0.31, 0), color },
        { g: tr(box(1.36, 0.1, 0.9), 0, 0.15, 0), color: IRON },
        { g: tr(box(1.36, 0.1, 0.9), 0, 0.55, 0), color: IRON },
        { g: tr(box(1.3, 0.35, 0.85), 0, 0.98, -0.25, 1, 1, 1, -0.65), color: shade(color, 1.1) },
        { g: tr(box(1.36, 0.08, 0.9), 0, 0.85, -0.2, 1, 1, 1, -0.65), color: IRON },
        { g: tr(box(1.0, 0.05, 0.6), 0, 0.64, 0.02), color: 0x4a0000 },
        ...teeth(0.6, 0.38, 1.1, 9, 0.18, true),
        ...teeth(0.82, 0.32, 1.1, 9, 0.16),
        { g: tr(box(0.22, 0.05, 0.6), 0, 0.7, 0.55, 1, 1, 1, 0.3), color: 0xc2185b },
        ...eyes(0.9, 0.1, glow, 0.07, 0.25),
      ]);
    case 'imp':
      return split([
        { g: tr(ico(0.28, 1), 0, 0.65, 0, 1, 1.2, 0.9), color },
        { g: tr(ico(0.24, 1), 0, 1.15, 0.05), color: light },
        { g: tr(cone(0.06, 0.3, 4), -0.13, 1.4, 0, 1, 1, 1, 0, 0, 0.5), color: VOID },
        { g: tr(cone(0.06, 0.3, 4), 0.13, 1.4, 0, 1, 1, 1, 0, 0, -0.5), color: VOID },
        ...eyes(1.18, 0.24, glow, 0.045, 0.08),
        { g: tr(box(0.16, 0.04, 0.04), 0, 1.04, 0.24), color: glow, glow: true },
        { g: tr(cone(0.3, 0.55, 3), -0.35, 0.85, -0.15, 1, 0.15, 1, 0, 0.4, 1.1), color: dark },
        { g: tr(cone(0.3, 0.55, 3), 0.35, 0.85, -0.15, 1, 0.15, 1, 0, -0.4, -1.1), color: dark },
        { g: tr(cone(0.04, 0.55, 3), 0, 0.45, -0.35, 1, 1, 1, -2.2), color: dark },
        { g: tr(cyl(0.06, 0.05, 0.4), -0.1, 0.2, 0), color: dark },
        { g: tr(cyl(0.06, 0.05, 0.4), 0.1, 0.2, 0), color: dark },
        { g: tr(ico(0.1, 0), 0.32, 0.75, 0.25), color: glow, glow: true },
      ]);
    case 'gravedigger':
      return split([
        { g: tr(cone(0.48, 1.2, 6), 0, 0.85, 0), color },
        { g: tr(box(0.6, 0.6, 0.38), 0, 1.4, 0), color: shade(color, 0.8) },
        { g: tr(ico(0.2, 1), 0, 1.9, 0.05, 0.9, 1.15, 1), color: 0xcfc6b0 },
        ...eyes(1.95, 0.22, glow, 0.04, 0.07),
        ...teeth(1.8, 0.2, 0.12, 4, 0.05),
        { g: tr(cyl(0.3, 0.3, 0.04, 10), 0, 2.08, 0), color: VOID },
        { g: tr(cyl(0.17, 0.19, 0.45, 8), 0, 2.32, 0), color: VOID },
        { g: tr(cyl(0.18, 0.18, 0.05, 8), 0, 2.15, 0), color: BLOOD },
        { g: tr(cyl(0.03, 0.03, 1.8, 4), 0.48, 1.1, 0.2, 1, 1, 1, 0.15, 0, -0.1), color: 0x5d4037 },
        { g: tr(box(0.3, 0.38, 0.04), 0.55, 0.22, 0.07, 1, 1, 1, 0.15), color: IRON },
        { g: tr(cyl(0.02, 0.02, 0.2, 4), -0.45, 1.05, 0.25), color: IRON },
        { g: tr(box(0.16, 0.22, 0.16), -0.45, 0.85, 0.25), color: IRON },
        { g: tr(box(0.1, 0.14, 0.1), -0.45, 0.85, 0.25), color: 0xffb74d, glow: true },
        { g: tr(box(0.12, 0.6, 0.12), -0.4, 1.3, 0.1, 1, 1, 1, -0.3, 0, 0.3), color: shade(color, 0.8) },
      ]);
    case 'butcher':
      return split([
        { g: tr(ico(0.62, 1), 0, 1.05, 0, 1.15, 1.1, 1), color },
        { g: tr(box(0.95, 0.95, 0.06), 0, 0.95, 0.56), color: 0xbcae9c },
        ...[[0.1, 1.1], [-0.2, 0.8], [0.25, 0.6], [-0.05, 1.25]].map(([x, y]) => ({ g: tr(box(0.22, 0.15, 0.02), x, y, 0.6), color: BLOOD })),
        { g: tr(ico(0.27, 1), 0, 1.85, 0.05, 1, 1.1, 1), color: 0x8d7b62 },
        { g: tr(box(0.4, 0.04, 0.3), 0, 1.72, 0.12), color: 0x5d4037 },
        ...eyes(1.9, 0.27, glow, 0.04, 0.08),
        { g: tr(box(0.25, 0.8, 0.25), 0.72, 1.05, 0.1, 1, 1, 1, 0, 0, -0.25), color },
        { g: tr(box(0.25, 0.8, 0.25), -0.72, 1.05, 0.1, 1, 1, 1, 0, 0, 0.25), color },
        { g: tr(cyl(0.04, 0.04, 0.45), 0.88, 0.55, 0.3), color: 0x3e2723 },
        { g: tr(box(0.08, 0.75, 0.6), 0.88, 0.2, 0.55, 1, 1, 1, 0.3), color: 0x9e9e9e },
        { g: tr(box(0.085, 0.25, 0.25), 0.88, -0.02, 0.7, 1, 1, 1, 0.3), color: BLOOD },
        { g: tr(new THREE.TorusGeometry(0.12, 0.03, 4, 8), -0.88, 0.5, 0.25), color: IRON },
        { g: tr(cyl(0.2, 0.18, 0.55), -0.28, 0.27, 0), color: shade(color, 0.7) },
        { g: tr(cyl(0.2, 0.18, 0.55), 0.28, 0.27, 0), color: shade(color, 0.7) },
      ]);
    case 'bride':
      return split([
        { g: tr(cone(0.7, 1.9, 8), 0, 0.95, 0), color },
        { g: tr(cyl(0.18, 0.24, 0.5, 7), 0, 1.9, 0), color },
        { g: tr(ico(0.2, 1), 0, 2.35, 0.03, 0.9, 1.15, 0.95), color: 0xd7e3ec },
        { g: tr(ico(0.06, 0), -0.07, 2.37, 0.2), color: VOID },
        { g: tr(ico(0.06, 0), 0.07, 2.37, 0.2), color: VOID },
        ...eyes(2.37, 0.22, glow, 0.03, 0.07),
        { g: tr(box(0.06, 0.12, 0.02), 0, 2.2, 0.2), color: VOID },
        { g: tr(cone(0.35, 1.8, 6), 0, 1.6, -0.15, 1, 1, 0.6), color: 0xf5f5ff },
        { g: tr(cone(0.22, 1.1, 5), 0, 1.85, -0.25, 1, 1, 0.5), color: 0x15101a },
        { g: tr(new THREE.TorusGeometry(0.2, 0.04, 4, 10), 0, 2.55, -0.02, 1, 1, 1, Math.PI / 2), color: 0x8d8d8d },
        { g: tr(cyl(0.06, 0.06, 0.75), -0.3, 1.6, 0.2, 1, 1, 1, -0.9, 0, 0.3), color },
        { g: tr(cyl(0.06, 0.06, 0.75), 0.3, 1.6, 0.2, 1, 1, 1, -0.9, 0, -0.3), color },
        ...[[-0.06, 0], [0.06, 0.02], [0, 0.08], [0.03, -0.05]].map(([x, y]) => ({ g: tr(ico(0.06, 0), x, 1.35 + y, 0.55), color: 0x3e0a14 })),
        ...[0, 1, 2, 3, 4].map((k) => ({ g: tr(ico(0.05, 0), Math.sin(k * 1.25) * 0.6, 0.15, Math.cos(k * 1.25) * 0.6), color: glow, glow: true })),
      ]);
    case 'witch':
      return split([
        { g: tr(cone(0.55, 1.3, 7), 0, 0.65, 0), color: 0x1d1a24 },
        { g: tr(ico(0.36, 1), 0, 1.35, -0.05, 1, 0.9, 1), color: 0x1d1a24 },
        { g: tr(ico(0.22, 1), 0, 1.6, 0.18), color },
        { g: tr(cone(0.05, 0.32, 4), 0, 1.57, 0.45, 1, 1, 1, 1.4), color },
        { g: tr(ico(0.04, 0), 0.04, 1.57, 0.58), color: shade(color, 0.6) },
        ...eyes(1.66, 0.36, glow, 0.035, 0.08),
        { g: tr(cyl(0.48, 0.48, 0.04, 12), 0, 1.8, 0.1), color: 0x111014 },
        { g: tr(cone(0.27, 0.9, 7), 0.05, 2.2, 0.02, 1, 1, 1, -0.25, 0, 0.15), color: 0x111014 },
        { g: tr(cyl(0.29, 0.29, 0.07, 8), 0, 1.88, 0.1), color: 0x4a148c },
        { g: tr(cyl(0.03, 0.035, 2.1, 4), 0.45, 1.05, 0.25), color: 0x4e342e },
        { g: tr(ico(0.14, 1), 0.45, 2.15, 0.25), color: glow, glow: true },
        { g: tr(ico(0.08, 0), -0.4, 0.3, 0.45), color: glow, glow: true },
        { g: tr(cyl(0.3, 0.22, 0.32, 8), -0.45, 0.16, 0.45), color: 0x212121 },
        { g: tr(cyl(0.26, 0.26, 0.03, 8), -0.45, 0.33, 0.45), color: glow, glow: true },
      ]);
    case 'reaper':
      return split([
        { g: tr(cone(0.6, 2.0, 7), 0, 1.0, 0), color },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ g: tr(cone(0.12, 0.5, 3), Math.sin(k) * 0.5, 0.05, Math.cos(k) * 0.5, 1, 1, 1, Math.PI), color })),
        { g: tr(ico(0.38, 1), 0, 2.05, -0.05, 1, 1.15, 1.05), color },
        { g: tr(ico(0.22, 1), 0, 2.02, 0.14, 0.95, 1.1, 1), color: BONE },
        { g: tr(ico(0.06, 0), -0.08, 2.06, 0.32), color: VOID },
        { g: tr(ico(0.06, 0), 0.08, 2.06, 0.32), color: VOID },
        ...eyes(2.06, 0.34, glow, 0.035, 0.08),
        ...teeth(1.9, 0.32, 0.14, 5, 0.05),
        { g: tr(cyl(0.03, 0.03, 3.0, 4), 0.55, 1.3, 0.3, 1, 1, 1, 0.12, 0, -0.08), color: 0x3e2723 },
        { g: tr(box(1.2, 0.08, 0.04), 0.05, 2.75, 0.45, 1, 1, 1, 0, 0, -0.25), color: 0xbdbdbd },
        { g: tr(box(1.05, 0.02, 0.05), 0.08, 2.69, 0.45, 1, 1, 1, 0, 0, -0.25), color: glow, glow: true },
        { g: tr(cyl(0.06, 0.06, 0.7), 0.35, 1.5, 0.25, 1, 1, 1, -0.7, 0, -0.4), color: BONE_D },
        { g: tr(new THREE.TorusGeometry(0.08, 0.02, 3, 6), -0.35, 1.0, 0.4), color: 0xffd54f, glow: true },
      ]);
    case 'boss':
      return split([
        { g: tr(ico(0.75, 1), 0, 1.1, 0, 1.1, 1.15, 0.95), color },
        { g: tr(ico(0.5, 1), 0, 1.55, 0.35, 1.1, 0.75, 0.8), color: shade(color, 1.3) },
        { g: tr(cyl(0.34, 0.34, 0.06, 12), 0, 1.4, 0.72, 1, 1, 1, Math.PI / 2), color: 0x2a0000 },
        ...teeth(1.6, 0.74, 0.6, 9, 0.16),
        ...teeth(1.2, 0.74, 0.6, 9, 0.14, true),
        { g: tr(cyl(0.22, 0.22, 0.02, 10), 0, 1.4, 0.76, 1, 1, 1, Math.PI / 2), color: glow, glow: true },
        ...[[-0.3, 1.95], [0.3, 1.95], [0, 2.1], [-0.5, 1.75], [0.5, 1.75]].map(([x, y]) => ({ g: tr(ico(0.07, 0), x, y, 0.55 - Math.abs(x) * 0.3), color: glow, glow: true })),
        ...[-1, 1].map((s) => ({ g: tr(cone(0.12, 0.8, 5), s * 0.45, 2.3, -0.05, 1, 1, 1, -0.3, 0, -s * 0.5), color: VOID })),
        { g: tr(new THREE.TorusGeometry(1.0, 0.07, 4, 24, Math.PI * 1.4), 0, 1.6, -0.6, 1, 1, 1, 0, 0, -0.5), color: 0xfff1c1, glow: true },
        ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => ({ g: tr(cone(0.11 - k * 0.025, 0.55, 5), s * (0.75 + k * 0.35), 1.3 - k * 0.3, 0.25, 1, 1, 1, 0, 0, s * (1.2 + k * 0.4)), color: shade(color, 0.8) }))),
        { g: tr(cyl(0.25, 0.35, 0.6, 5), -0.35, 0.3, 0), color: shade(color, 0.6) },
        { g: tr(cyl(0.25, 0.35, 0.6, 5), 0.35, 0.3, 0), color: shade(color, 0.6) },
      ]);
  }
}

/** Modelo de cada herói: corpo + partes luminosas + lanterna. */
export function playerModel(charId: string, color: number): THREE.Group {
  const skin = 0xe8cbb0;
  const d = shade(color, 0.55);
  const common: Part[] = [
    { g: tr(new THREE.CapsuleGeometry(0.38, 0.55, 3, 8), 0, 0.82, 0), color: d },
    { g: tr(ico(0.3, 1), 0, 1.58, 0.02), color: skin },
    { g: tr(ico(0.045, 0), -0.1, 1.62, 0.27), color: 0x111111 },
    { g: tr(ico(0.045, 0), 0.1, 1.62, 0.27), color: 0x111111 },
  ];
  let extra: Part[] = [];
  switch (charId) {
    case 'kael':
      extra = [
        { g: tr(cone(0.48, 1.2, 7), 0, 0.62, 0), color },
        { g: tr(cone(0.36, 0.6, 7), 0, 1.78, -0.04, 1, 1, 1, -0.15), color: d },
        { g: tr(cyl(0.035, 0.035, 2.0, 5), 0.45, 1.0, 0.15), color: 0x5d4037 },
        { g: tr(new THREE.OctahedronGeometry(0.15, 0), 0.45, 2.08, 0.15), color: 0x7fd4ff, glow: true },
        { g: tr(box(0.3, 0.38, 0.08), -0.3, 0.95, 0.3, 1, 1, 1, 0, 0.5), color: 0x4e342e },
        { g: tr(box(0.03, 0.3, 0.09), -0.3, 0.95, 0.31, 1, 1, 1, 0, 0.5, 0.4), color: 0x7fd4ff, glow: true },
      ];
      break;
    case 'mira':
      extra = [
        { g: tr(cone(0.5, 1.15, 8), 0, 0.6, 0), color: 0x3a0f0a },
        { g: tr(cyl(0.48, 0.48, 0.04, 12), 0, 1.82, 0), color: 0x1d1a24 },
        { g: tr(cone(0.26, 0.75, 7), 0.04, 2.18, -0.04, 1, 1, 1, -0.3, 0, 0.2), color: 0x1d1a24 },
        { g: tr(cyl(0.27, 0.27, 0.06, 8), 0, 1.88, 0), color },
        { g: tr(cone(0.13, 0.35, 5), 0.42, 1.25, 0.3), color: 0xffab40, glow: true },
        { g: tr(ico(0.09, 0), 0.42, 1.1, 0.3), color: 0xffee58, glow: true },
        { g: tr(cone(0.2, 0.7, 5), 0, 1.3, -0.3, 1, 1, 0.5, 0.2), color: 0xbf360c },
      ];
      break;
    case 'brann':
      extra = [
        { g: tr(box(0.85, 0.7, 0.55), 0, 1.05, 0), color: 0x78909c },
        { g: tr(box(0.95, 0.22, 0.62), 0, 1.35, 0), color: 0x90a4ae },
        { g: tr(cyl(0.3, 0.32, 0.38, 8), 0, 1.65, 0), color: 0x90a4ae },
        { g: tr(box(0.4, 0.05, 0.05), 0, 1.65, 0.31), color: 0xffcc80, glow: true },
        { g: tr(cyl(0.45, 0.45, 0.08, 6), -0.55, 1.0, 0.25, 1, 1, 1, Math.PI / 2, 0, 0.2), color: 0x5d4037 },
        { g: tr(box(0.08, 0.5, 0.1), -0.58, 1.0, 0.31, 1, 1, 1, 0, 0, 0.2), color: 0xffd54f, glow: true },
        { g: tr(box(0.3, 0.08, 0.1), -0.58, 1.08, 0.31, 1, 1, 1, 0, 0, 0.2), color: 0xffd54f, glow: true },
        { g: tr(cone(0.3, 1.2, 4), 0, 1.0, -0.35, 1, 1, 0.3, 0.15), color },
      ];
      break;
    case 'lys':
      extra = [
        { g: tr(cone(0.42, 1.0, 7), 0, 0.55, 0), color: 0x263238 },
        { g: tr(ico(0.34, 1), 0, 1.62, -0.06, 1, 1.1, 1), color: shade(color, 0.5) },
        { g: tr(box(0.42, 0.12, 0.05), 0, 1.5, 0.27), color: 0x212121 },
        { g: tr(box(0.05, 0.05, 0.6), 0.4, 0.95, 0.3), color: 0xeceff1 },
        { g: tr(box(0.05, 0.05, 0.6), -0.4, 0.95, 0.3), color: 0xeceff1 },
        { g: tr(box(0.02, 0.02, 0.5), 0.4, 0.98, 0.33), color: 0x80deea, glow: true },
        { g: tr(cone(0.35, 1.3, 4), 0, 1.0, -0.33, 1, 1, 0.25, 0.2), color },
      ];
      break;
    case 'ezra':
      extra = [
        { g: tr(cone(0.5, 1.25, 8), 0, 0.62, 0), color: 0x1a1a1a },
        { g: tr(box(0.08, 1.1, 0.04), 0, 0.85, 0.42), color: 0xeeeeee },
        { g: tr(box(0.08, 0.5, 0.06), 0, 1.25, 0.37), color },
        { g: tr(box(0.28, 0.07, 0.06), 0, 1.35, 0.37), color },
        { g: tr(cyl(0.3, 0.3, 0.05, 10), 0, 1.86, 0), color: 0x1a1a1a },
        { g: tr(cyl(0.2, 0.22, 0.25, 8), 0, 1.98, 0), color: 0x1a1a1a },
        { g: tr(cyl(0.012, 0.012, 0.5, 3), 0.42, 1.0, 0.3), color: 0x9e9e9e },
        { g: tr(ico(0.1, 0), 0.42, 0.7, 0.3), color: 0xffe082, glow: true },
      ];
      break;
    case 'morgana':
      extra = [
        { g: tr(cone(0.52, 1.3, 8), 0, 0.65, 0), color: 0x1b1029 },
        { g: tr(ico(0.36, 1), 0, 1.6, -0.08, 1, 1.15, 1), color: 0x1b1029 },
        { g: tr(cyl(0.03, 0.035, 2.1, 5), 0.45, 1.05, 0.15), color: 0x212121 },
        { g: tr(ico(0.15, 1), 0.45, 2.15, 0.15), color: BONE },
        { g: tr(ico(0.04, 0), 0.41, 2.17, 0.28), color: 0xb388ff, glow: true },
        { g: tr(ico(0.04, 0), 0.49, 2.17, 0.28), color: 0xb388ff, glow: true },
        { g: tr(new THREE.TorusGeometry(0.2, 0.02, 3, 12), 0, 1.25, 0.05, 1, 1, 1, Math.PI / 2), color },
        ...[0, 1, 2].map((k) => ({ g: tr(ico(0.05, 0), Math.sin(k * 2.1) * 0.55, 1.4 + k * 0.15, Math.cos(k * 2.1) * 0.55), color: 0x9575cd, glow: true })),
      ];
      break;
  }
  // lanterna presa à cintura (todos)
  const lantern: Part[] = [
    { g: tr(box(0.14, 0.2, 0.14), -0.36, 0.72, 0.18), color: 0x37474f },
    { g: tr(box(0.1, 0.14, 0.1), -0.36, 0.72, 0.18), color: 0xffcc80, glow: true },
  ];
  const m = split([...common, ...extra, ...lantern]);
  const g = new THREE.Group();
  const body = new THREE.Mesh(m.body, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  body.castShadow = true;
  g.add(body);
  if (m.glow) g.add(new THREE.Mesh(m.glow, new THREE.MeshBasicMaterial({ vertexColors: true })));
  return g;
}

// ---------------- Cenário ----------------

/** Geometrias de obstáculo, normalizadas para escala (r*k, h, r*k) no renderer. */
export function obstacleGeometries(): THREE.BufferGeometry[] {
  return [
    // rocha
    merge([{ g: new THREE.DodecahedronGeometry(1, 0), color: 0x55535a }]),
    // árvore morta (altura 1)
    merge([
      { g: tr(cyl(0.05, 0.11, 0.62, 5), 0, 0.31, 0), color: 0x2e2620 },
      { g: tr(cyl(0.02, 0.045, 0.35, 4), 0.1, 0.65, 0, 1, 1, 1, 0, 0, -0.7), color: 0x2e2620 },
      { g: tr(cyl(0.015, 0.04, 0.3, 4), -0.09, 0.72, 0.03, 1, 1, 1, 0.2, 0, 0.8), color: 0x2e2620 },
      { g: tr(cyl(0.012, 0.035, 0.3, 4), 0, 0.78, -0.08, 1, 1, 1, -0.7, 0, 0), color: 0x2e2620 },
      { g: tr(cyl(0.01, 0.03, 0.28, 4), 0.02, 0.85, 0.06, 1, 1, 1, 0.5, 0, -0.2), color: 0x2e2620 },
      { g: tr(cyl(0.008, 0.02, 0.2, 3), 0.21, 0.78, 0, 1, 1, 1, 0, 0, -0.2), color: 0x2e2620 },
      { g: tr(cyl(0.008, 0.02, 0.2, 3), -0.2, 0.84, 0.05, 1, 1, 1, 0, 0, 0.3), color: 0x2e2620 },
      { g: tr(cyl(0.01, 0.12, 0.1, 5), 0, 0.03, 0), color: 0x241d18 },
    ]),
    // pilar quebrado
    merge([
      { g: tr(cyl(0.85, 1, 0.08, 6), 0, 0.04, 0), color: 0x5f5b62 },
      { g: tr(cyl(0.6, 0.65, 0.84, 6), 0, 0.5, 0), color: 0x77737a },
      { g: tr(box(0.5, 0.1, 0.5), 0.2, 0.96, 0.1, 1, 1, 1, 0.3, 0, 0.2), color: 0x5f5b62 },
      { g: tr(box(0.08, 0.6, 0.02), 0.2, 0.5, 0.62), color: 0x2b2a2e },
    ]),
    // lápide (altura 1, raio ~1)
    merge([
      { g: tr(box(1.4, 0.75, 0.35), 0, 0.37, 0), color: 0x6d6a70 },
      { g: tr(new THREE.CylinderGeometry(0.7, 0.7, 0.35, 10, 1, false, 0, Math.PI), 0, 0.75, 0, 1, 0.45, 1, Math.PI / 2, 0, Math.PI / 2), color: 0x6d6a70 },
      { g: tr(box(0.12, 0.5, 0.05), 0, 0.55, 0.18), color: 0x403d44 },
      { g: tr(box(0.4, 0.1, 0.05), 0, 0.65, 0.18), color: 0x403d44 },
      { g: tr(box(1.5, 0.08, 0.9), 0, 0.02, 0.4), color: 0x2f2a22 },
    ]),
    // cripta (altura 1, raio 1)
    merge([
      { g: tr(box(1.7, 0.6, 1.7), 0, 0.3, 0), color: 0x56525a },
      { g: tr(cone(1.35, 0.32, 4), 0, 0.76, 0, 1, 1, 1, 0, Math.PI / 4), color: 0x3c383f },
      { g: tr(box(0.55, 0.45, 0.05), 0, 0.23, 0.86), color: 0x0d0a0e },
      { g: tr(box(0.06, 0.25, 0.06), 0, 1.02, 0), color: 0x3c383f },
      { g: tr(box(0.18, 0.05, 0.06), 0, 1.06, 0), color: 0x3c383f },
      ...[-1, 1].map((s) => ({ g: tr(cyl(0.1, 0.12, 0.6, 6), s * 0.72, 0.3, 0.88), color: 0x6d6a70 })),
    ]),
    // estátua de anjo chorando (altura 1, raio 1)
    merge([
      { g: tr(box(1.2, 0.18, 1.2), 0, 0.09, 0), color: 0x4e4b52 },
      { g: tr(cone(0.42, 0.55, 7), 0, 0.45, 0), color: 0x8a8790 },
      { g: tr(ico(0.13, 1), 0, 0.82, 0.05), color: 0x8a8790 },
      { g: tr(box(0.12, 0.25, 0.06), -0.06, 0.78, 0.16, 1, 1, 1, -0.4), color: 0x8a8790 },
      { g: tr(box(0.12, 0.25, 0.06), 0.06, 0.78, 0.16, 1, 1, 1, -0.4), color: 0x8a8790 },
      { g: tr(cone(0.38, 0.75, 3), -0.32, 0.72, -0.2, 0.35, 1, 1, 0, 0, 0.35), color: 0x7a7780 },
      { g: tr(cone(0.38, 0.75, 3), 0.32, 0.72, -0.2, 0.35, 1, 1, 0, 0, -0.35), color: 0x7a7780 },
      { g: tr(box(0.02, 0.3, 0.02), -0.05, 0.62, 0.2), color: 0x3a0000 },
    ]),
    // pilha de crânios (altura 1, raio 1)
    merge([
      ...[[0, 0.2, 0], [-0.4, 0.2, 0.2], [0.4, 0.2, 0.15], [0.1, 0.2, -0.4], [-0.25, 0.2, -0.3], [0.25, 0.2, 0.45],
        [-0.15, 0.55, 0.05], [0.2, 0.55, -0.05], [0.02, 0.85, 0]].map(([x, y, z], k) => ({ g: tr(ico(0.27, 0), x, y, z, 1, 1, 1, 0, k), color: k % 2 ? BONE : BONE_D })),
      ...[[-0.4, 0.22, 0.45], [0.4, 0.22, 0.4], [0.25, 0.22, 0.7], [0.02, 0.88, 0.25]].map(([x, y, z]) => ({ g: tr(ico(0.06, 0), x, y, z), color: VOID })),
      { g: tr(cyl(0.03, 0.03, 1.4, 4), 0, 0.7, -0.15), color: 0x3e2723 },
    ]),
  ];
}

/** Escala horizontal de cada tipo (multiplica o raio). */
export const OBSTACLE_SCALE = [1, 3.2, 1.4, 1.6, 1.15, 1.25, 1.15];

export interface ChestModel { group: THREE.Group; lid: THREE.Object3D; glow: THREE.Mesh }

const CHEST_STYLE: Record<ChestKind, { body: number; trim: number; beam: number; extra?: 'skull' | 'chain' }> = {
  wood: { body: 0x4e3524, trim: 0x2e241c, beam: 0xbcaaa4 },
  iron: { body: 0x3a3a40, trim: 0x8d8d95, beam: 0xcfd8dc, extra: 'chain' },
  mimic: { body: 0x3a3a40, trim: 0x8d8d95, beam: 0xffcdd2, extra: 'chain' },
  gold: { body: 0x6d4c1d, trim: 0xffc107, beam: 0xffd54f },
  blood: { body: 0x3b0a0a, trim: 0x8b0000, beam: 0xff1744, extra: 'skull' },
  elite: { body: 0x5a3a22, trim: 0xffc107, beam: 0xffecb3 },
};

export function chestModel(kind: ChestKind): ChestModel {
  const s = CHEST_STYLE[kind];
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const parts: Part[] = [
    { g: tr(box(1.4, 0.75, 0.9), 0, 0.37, 0), color: s.body },
    { g: tr(box(1.46, 0.12, 0.96), 0, 0.15, 0), color: s.trim },
    { g: tr(box(0.12, 0.76, 0.96), -0.5, 0.38, 0), color: s.trim },
    { g: tr(box(0.12, 0.76, 0.96), 0.5, 0.38, 0), color: s.trim },
    { g: tr(box(0.2, 0.25, 0.1), 0, 0.6, 0.47), color: s.trim },
  ];
  if (s.extra === 'skull') {
    parts.push({ g: tr(ico(0.18, 0), 0, 0.42, 0.5), color: BONE });
    parts.push({ g: tr(ico(0.04, 0), -0.06, 0.45, 0.66), color: VOID });
    parts.push({ g: tr(ico(0.04, 0), 0.06, 0.45, 0.66), color: VOID });
  }
  if (s.extra === 'chain') {
    for (let k = 0; k < 5; k++) parts.push({ g: tr(new THREE.TorusGeometry(0.06, 0.018, 3, 6), -0.3 + k * 0.15, 0.55, 0.47, 1, 1, 1, 0, k % 2 ? Math.PI / 2 : 0), color: 0x9e9e9e });
  }
  const base = new THREE.Mesh(merge(parts), mat);
  base.castShadow = true;
  const lidPivot = new THREE.Object3D();
  lidPivot.position.set(0, 0.75, -0.45);
  const lid = new THREE.Mesh(
    merge([
      { g: tr(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 8, 1, false, 0, Math.PI), 0, 0, 0.45, 1, 1, 1, 0, 0, Math.PI / 2), color: shade(s.body, 1.15) },
      { g: tr(box(1.46, 0.1, 0.1), 0, 0.02, 0.9), color: s.trim },
      ...(kind === 'mimic' ? teeth(0.0, 0.9, 1.2, 8, 0.07) : []),
    ]),
    mat,
  );
  lidPivot.add(lid);
  const glow = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, kind === 'gold' ? 14 : 7, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: s.beam, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  glow.position.y = kind === 'gold' ? 7 : 3.5;
  group.add(base, lidPivot, glow);
  return { group, lid: lidPivot, glow };
}

export function shrineModel(color: number): { group: THREE.Group; crystal: THREE.Mesh; fill: THREE.Mesh } {
  const group = new THREE.Group();
  const stone = new THREE.MeshLambertMaterial({ color: 0x4a4650, flatShading: true });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), stone);
    p.position.set(Math.sin(a) * 3.3, 1.1, Math.cos(a) * 3.3);
    p.rotation.z = (k % 2 ? 1 : -1) * 0.08;
    p.castShadow = true;
    group.add(p);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 5), new THREE.MeshBasicMaterial({ color }));
    flame.position.set(Math.sin(a) * 3.3, 2.4, Math.cos(a) * 3.3);
    group.add(flame);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.3, 3.5, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  ring.position.y = 0.12;
  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(3.3, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  fill.position.y = 0.1;
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.7, 0),
    new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.6, flatShading: true }),
  );
  crystal.position.y = 2.6;
  crystal.scale.y = 1.6;
  group.add(ring, fill, crystal);
  return { group, crystal, fill };
}

/** Fogueira (cura) — retorna o grupo e a chama para animar. */
export function campfireModel(): { group: THREE.Group; flame: THREE.Mesh } {
  const group = new THREE.Group();
  const logs = new THREE.Mesh(
    merge([
      ...[0, 1, 2, 3].map((k) => ({ g: tr(cyl(0.12, 0.12, 1.4, 5), 0, 0.15, 0, 1, 1, 1, Math.PI / 2, (k / 4) * Math.PI, 0.25), color: 0x3e2723 })),
      ...Array.from({ length: 9 }, (_, k) => {
        const a = (k / 9) * Math.PI * 2;
        return { g: tr(ico(0.22, 0), Math.sin(a) * 1.0, 0.1, Math.cos(a) * 1.0), color: 0x4a4650 };
      }),
    ]),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  const flame = new THREE.Mesh(
    merge([
      { g: tr(cone(0.45, 1.2, 6), 0, 0.75, 0), color: 0xff6d00 },
      { g: tr(cone(0.25, 0.8, 5), 0.05, 0.65, 0.05), color: 0xffd54f },
    ]),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  group.add(logs, flame);
  return { group, flame };
}

/** Altar de sangue. */
export function altarModel(): { group: THREE.Group; orb: THREE.Mesh } {
  const group = new THREE.Group();
  const stone = new THREE.Mesh(
    merge([
      { g: tr(box(2.2, 0.3, 1.4), 0, 0.15, 0), color: 0x2f2b33 },
      { g: tr(box(1.8, 0.8, 1.0), 0, 0.7, 0), color: 0x403a45 },
      { g: tr(box(2.0, 0.15, 1.2), 0, 1.15, 0), color: 0x2f2b33 },
      { g: tr(box(1.4, 0.04, 0.8), 0, 1.24, 0), color: 0x5c0000 },
      { g: tr(box(0.1, 0.6, 0.04), 0.5, 0.75, 0.52), color: 0x5c0000 },
      { g: tr(box(0.1, 0.4, 0.04), -0.4, 0.85, 0.52), color: 0x5c0000 },
      ...[-1, 1].flatMap((s) => [
        { g: tr(cyl(0.06, 0.06, 0.3, 5), s * 0.85, 1.38, 0.4), color: 0xe0d6b0 },
        { g: tr(ico(0.2, 0), s * 0.85, 1.35, -0.3), color: BONE },
      ]),
      ...[-1, 1].map((s) => ({ g: tr(cyl(0.04, 0.04, 2.4, 4), s * 1.3, 1.2, -0.5), color: 0x212121 })),
      ...[-1, 1].map((s) => ({ g: tr(ico(0.18, 0), s * 1.3, 2.45, -0.5), color: BONE })),
    ]),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  stone.castShadow = true;
  const orb = new THREE.Mesh(ico(0.3, 1), new THREE.MeshBasicMaterial({ color: 0xff1744 }));
  orb.position.y = 2.1;
  const flames = new THREE.Mesh(
    merge([-1, 1].map((s) => ({ g: tr(cone(0.05, 0.14, 4), s * 0.85, 1.6, 0.4), color: 0xff8a65 }))),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  group.add(stone, orb, flames);
  return { group, orb };
}

/** Covil de vilão: arco de ossos, estacas e um pilar de luz vermelha. */
export function lairModel(color: number): { group: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();
  const parts: Part[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    parts.push({ g: tr(cyl(0.08, 0.15, 2.6, 4), Math.sin(a) * 9, 1.1, Math.cos(a) * 9, 1, 1, 1, Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25), color: 0x3e2723 });
    parts.push({ g: tr(ico(0.3, 0), Math.sin(a) * 9.3, 2.5, Math.cos(a) * 9.3), color: BONE });
  }
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (k / 6);
    parts.push({ g: tr(ico(0.45, 0), Math.cos(a) * 3, Math.sin(a) * 3.8, -2, 1, 1.3, 1), color: k % 2 ? BONE : BONE_D });
  }
  parts.push({ g: tr(ico(0.6, 0), 0, 4.1, -2), color: BONE });
  parts.push({ g: tr(ico(0.12, 0), -0.2, 4.2, -1.5), color: VOID });
  parts.push({ g: tr(ico(0.12, 0), 0.2, 4.2, -1.5), color: VOID });
  const bones = new THREE.Mesh(merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  bones.castShadow = true;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(8.6, 9.2, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  ring.position.y = 0.15;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2, 2, 60, 16, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  beam.position.y = 30;
  group.add(bones, ring, beam);
  return { group, beam, ring };
}
