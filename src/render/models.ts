import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

const tr = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};
// Primitivas curtas
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cone = (r: number, h: number, s = 5) => new THREE.ConeGeometry(r, h, s);
const cyl = (rt: number, rb: number, h: number, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);

const BONE = 0xd9cfb4;
const BONE_D = 0x9e937a;
const VOID = 0x0a0608;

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
