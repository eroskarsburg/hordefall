import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyShape } from '../content/types';

type Part = { g: THREE.BufferGeometry; color: number };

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

const tr = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};

const shade = (color: number, k: number) => new THREE.Color(color).multiplyScalar(k).getHex();

/** Geometria low-poly por formato de inimigo (pés na origem, olhando para +Z). */
export function enemyGeometry(shape: EnemyShape, color: number): THREE.BufferGeometry {
  const dark = shade(color, 0.55);
  const eyeW = 0xffffff;
  const eyeB = 0x1a1a1a;
  const eyes = (y: number, z: number, s = 0.12, gap = 0.18): Part[] => [
    { g: tr(new THREE.IcosahedronGeometry(s, 0), -gap, y, z), color: eyeW },
    { g: tr(new THREE.IcosahedronGeometry(s, 0), gap, y, z), color: eyeW },
    { g: tr(new THREE.IcosahedronGeometry(s * 0.55, 0), -gap, y, z + s * 0.7), color: eyeB },
    { g: tr(new THREE.IcosahedronGeometry(s * 0.55, 0), gap, y, z + s * 0.7), color: eyeB },
  ];
  switch (shape) {
    case 'blob':
      return merge([
        { g: tr(new THREE.IcosahedronGeometry(0.62, 1), 0, 0.5, 0, 1, 0.82, 1), color },
        { g: tr(new THREE.ConeGeometry(0.18, 0.35, 5), 0, 1.05, -0.05), color: dark },
        ...eyes(0.62, 0.5),
      ]);
    case 'spike':
      return merge([
        { g: tr(new THREE.ConeGeometry(0.5, 1.2, 5), 0, 0.6, 0), color },
        { g: tr(new THREE.ConeGeometry(0.16, 0.6, 4), 0.35, 0.5, 0, 1, 1, 1, 0, 0, -1.2), color: dark },
        { g: tr(new THREE.ConeGeometry(0.16, 0.6, 4), -0.35, 0.5, 0, 1, 1, 1, 0, 0, 1.2), color: dark },
        { g: tr(new THREE.ConeGeometry(0.16, 0.6, 4), 0, 0.5, -0.35, 1, 1, 1, -1.2, 0, 0), color: dark },
        ...eyes(0.55, 0.3, 0.1, 0.14),
      ]);
    case 'cube':
      return merge([
        { g: tr(new THREE.BoxGeometry(1.1, 0.95, 1.0), 0, 0.55, 0), color },
        { g: tr(new THREE.BoxGeometry(1.18, 0.2, 1.08), 0, 0.3, 0), color: dark },
        { g: tr(new THREE.BoxGeometry(0.3, 0.45, 0.3), -0.38, 0.12, 0.05), color: dark },
        { g: tr(new THREE.BoxGeometry(0.3, 0.45, 0.3), 0.38, 0.12, 0.05), color: dark },
        ...eyes(0.75, 0.52, 0.11, 0.22),
      ]);
    case 'eye':
      return merge([
        { g: tr(new THREE.IcosahedronGeometry(0.55, 1), 0, 0.75, 0), color },
        { g: tr(new THREE.IcosahedronGeometry(0.34, 1), 0, 0.78, 0.33), color: eyeW },
        { g: tr(new THREE.IcosahedronGeometry(0.16, 0), 0, 0.78, 0.6), color: 0x6a1b9a },
        { g: tr(new THREE.ConeGeometry(0.12, 0.6, 4), 0, 0.25, 0, 1, 1, 1, Math.PI), color: dark },
      ]);
    case 'bomb':
      return merge([
        { g: tr(new THREE.IcosahedronGeometry(0.55, 1), 0, 0.6, 0), color: 0x37474f },
        { g: tr(new THREE.CylinderGeometry(0.58, 0.58, 0.15, 10), 0, 0.6, 0), color },
        { g: tr(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 5), 0, 1.25, 0), color: 0x8d6e63 },
        { g: tr(new THREE.IcosahedronGeometry(0.12, 0), 0, 1.5, 0), color: 0xffeb3b },
        ...eyes(0.7, 0.48, 0.1, 0.16),
      ]);
    case 'wisp':
      return merge([
        { g: tr(new THREE.IcosahedronGeometry(0.45, 0), 0, 0, 0), color },
        { g: tr(new THREE.ConeGeometry(0.3, 0.9, 5), 0, 0, -0.55, 1, 1, 1, -Math.PI / 2), color: shade(color, 0.8) },
        ...eyes(0.05, 0.36, 0.09, 0.14),
      ]);
    case 'totem':
      return merge([
        { g: tr(new THREE.CylinderGeometry(0.45, 0.55, 0.7, 6), 0, 0.35, 0), color: dark },
        { g: tr(new THREE.CylinderGeometry(0.42, 0.45, 0.6, 6), 0, 1.0, 0), color },
        { g: tr(new THREE.BoxGeometry(1.3, 0.12, 0.2), 0, 1.15, 0), color: dark },
        { g: tr(new THREE.ConeGeometry(0.3, 0.5, 6), 0, 1.55, 0), color: 0xffd54f },
        ...eyes(1.05, 0.42, 0.1, 0.17),
      ]);
    case 'split':
      return merge([
        { g: tr(new THREE.IcosahedronGeometry(0.45, 1), -0.22, 0.45, 0), color },
        { g: tr(new THREE.IcosahedronGeometry(0.45, 1), 0.22, 0.45, 0), color: shade(color, 0.85) },
        ...eyes(0.6, 0.38, 0.1, 0.2),
      ]);
    case 'mini':
      return merge([
        { g: tr(new THREE.BoxGeometry(1, 0.9, 0.7), 0, 0.85, 0), color },
        { g: tr(new THREE.BoxGeometry(0.6, 0.45, 0.55), 0, 1.5, 0.05), color: dark },
        { g: tr(new THREE.ConeGeometry(0.12, 0.5, 4), -0.25, 1.85, 0, 1, 1, 1, 0, 0, 0.4), color: 0xfff3e0 },
        { g: tr(new THREE.ConeGeometry(0.12, 0.5, 4), 0.25, 1.85, 0, 1, 1, 1, 0, 0, -0.4), color: 0xfff3e0 },
        { g: tr(new THREE.BoxGeometry(0.3, 0.8, 0.3), -0.7, 0.8, 0), color: dark },
        { g: tr(new THREE.BoxGeometry(0.3, 0.8, 0.3), 0.7, 0.8, 0), color: dark },
        { g: tr(new THREE.BoxGeometry(0.3, 0.5, 0.3), -0.25, 0.2, 0), color: dark },
        { g: tr(new THREE.BoxGeometry(0.3, 0.5, 0.3), 0.25, 0.2, 0), color: dark },
        { g: tr(new THREE.IcosahedronGeometry(0.07, 0), -0.13, 1.55, 0.33), color: 0xffeb3b },
        { g: tr(new THREE.IcosahedronGeometry(0.07, 0), 0.13, 1.55, 0.33), color: 0xffeb3b },
      ]);
    case 'boss':
      return merge([
        { g: tr(new THREE.DodecahedronGeometry(0.7, 0), 0, 1.1, 0, 1, 1.2, 0.9), color },
        { g: tr(new THREE.IcosahedronGeometry(0.38, 0), 0, 2.05, 0.1), color: dark },
        { g: tr(new THREE.TorusGeometry(0.75, 0.06, 4, 16), 0, 1.15, 0, 1, 1, 1, Math.PI / 2), color: 0xffd54f },
        ...[0, 1, 2, 3, 4].map((k) => ({
          g: tr(new THREE.ConeGeometry(0.08, 0.4, 4), Math.sin((k - 2) * 0.45) * 0.35, 2.45, Math.cos((k - 2) * 0.45) * 0.1, 1, 1, 1, 0, 0, -(k - 2) * 0.3),
          color: 0xffd54f,
        })),
        { g: tr(new THREE.BoxGeometry(0.35, 1.1, 0.35), -0.9, 1.1, 0, 1, 1, 1, 0, 0, 0.3), color: dark },
        { g: tr(new THREE.BoxGeometry(0.35, 1.1, 0.35), 0.9, 1.1, 0, 1, 1, 1, 0, 0, -0.3), color: dark },
        { g: tr(new THREE.CylinderGeometry(0.25, 0.35, 0.6, 5), -0.35, 0.3, 0), color: dark },
        { g: tr(new THREE.CylinderGeometry(0.25, 0.35, 0.6, 5), 0.35, 0.3, 0), color: dark },
        { g: tr(new THREE.IcosahedronGeometry(0.08, 0), -0.14, 2.1, 0.42), color: 0xff1744 },
        { g: tr(new THREE.IcosahedronGeometry(0.08, 0), 0.14, 2.1, 0.42), color: 0xff1744 },
      ]);
  }
}

export function playerModel(color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    merge([
      { g: tr(new THREE.CapsuleGeometry(0.42, 0.6, 3, 8), 0, 0.85, 0), color },
      { g: tr(new THREE.IcosahedronGeometry(0.34, 1), 0, 1.65, 0), color: 0xffe0bd },
      { g: tr(new THREE.ConeGeometry(0.42, 0.45, 6), 0, 2.0, 0), color: shade(color, 0.6) },
      { g: tr(new THREE.BoxGeometry(0.7, 0.12, 0.5), 0, 1.3, -0.05), color: 0xfff176 },
      { g: tr(new THREE.BoxGeometry(0.4, 0.7, 0.06), 0, 1.0, -0.42, 1, 1, 1, 0.25), color: shade(color, 0.75) },
      { g: tr(new THREE.IcosahedronGeometry(0.06, 0), -0.12, 1.7, 0.3), color: 0x212121 },
      { g: tr(new THREE.IcosahedronGeometry(0.06, 0), 0.12, 1.7, 0.3), color: 0x212121 },
    ]),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  body.castShadow = true;
  g.add(body);
  return g;
}

export function rockGeometry(): THREE.BufferGeometry {
  return merge([{ g: new THREE.DodecahedronGeometry(1, 0), color: 0x8a8f98 }]);
}

export function treeGeometry(): THREE.BufferGeometry {
  return merge([
    { g: tr(new THREE.CylinderGeometry(0.12, 0.18, 0.35, 5), 0, 0.17, 0), color: 0x6d4c41 },
    { g: tr(new THREE.ConeGeometry(0.5, 0.45, 6), 0, 0.5, 0), color: 0x2e7d32 },
    { g: tr(new THREE.ConeGeometry(0.4, 0.38, 6), 0, 0.72, 0), color: 0x388e3c },
    { g: tr(new THREE.ConeGeometry(0.28, 0.3, 6), 0, 0.92, 0), color: 0x43a047 },
  ]);
}

export function pillarGeometry(): THREE.BufferGeometry {
  return merge([
    { g: tr(new THREE.CylinderGeometry(0.85, 1, 0.08, 6), 0, 0.04, 0), color: 0x9e9e9e },
    { g: tr(new THREE.CylinderGeometry(0.6, 0.65, 0.84, 6), 0, 0.5, 0), color: 0xbdbdbd },
    { g: tr(new THREE.BoxGeometry(1.5, 0.08, 1.5), 0, 0.96, 0), color: 0x9e9e9e },
  ]);
}

export function chestModel(): { group: THREE.Group; lid: THREE.Object3D; glow: THREE.Mesh } {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const base = new THREE.Mesh(
    merge([
      { g: tr(new THREE.BoxGeometry(1.4, 0.75, 0.9), 0, 0.37, 0), color: 0x8d5524 },
      { g: tr(new THREE.BoxGeometry(1.46, 0.12, 0.96), 0, 0.15, 0), color: 0xffc107 },
      { g: tr(new THREE.BoxGeometry(0.2, 0.25, 0.1), 0, 0.6, 0.47), color: 0xffc107 },
    ]),
    mat,
  );
  base.castShadow = true;
  const lidPivot = new THREE.Object3D();
  lidPivot.position.set(0, 0.75, -0.45);
  const lid = new THREE.Mesh(
    merge([
      { g: tr(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 8, 1, false, 0, Math.PI), 0, 0, 0.45, 1, 1, 1, 0, 0, Math.PI / 2), color: 0xa0522d },
      { g: tr(new THREE.BoxGeometry(1.46, 0.1, 0.1), 0, 0.02, 0.9), color: 0xffc107 },
    ]),
    mat,
  );
  lidPivot.add(lid);
  const glow = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 6, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  glow.position.y = 3;
  group.add(base, lidPivot, glow);
  return { group, lid: lidPivot, glow };
}

export function shrineModel(color: number): { group: THREE.Group; crystal: THREE.Mesh; fill: THREE.Mesh } {
  const group = new THREE.Group();
  const stone = new THREE.MeshLambertMaterial({ color: 0x9e9e9e, flatShading: true });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), stone);
    p.position.set(Math.sin(a) * 3.3, 1.1, Math.cos(a) * 3.3);
    p.castShadow = true;
    group.add(p);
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
