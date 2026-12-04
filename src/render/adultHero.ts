import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from '../content/palette';
import { addOutline } from './outline';
import { addRimLight } from './rim';

/**
 * Heróis em proporções adultas modelados no Blender (tools/blender/lowpoly.py): malha low-poly
 * com textura "pintada" (luz e oclusão assadas no Cycles, estilo PS2) e contorno escuro.
 * O esqueleto é o do KayKit (mesmas animações), já alongado no próprio arquivo.
 */

/**
 * Ajuste de pose por cima da animação: as animações KayKit foram feitas para um corpo chibi
 * (pernas abertas e dobradas, braços afastados de um tronco largo). No corpo adulto as pernas
 * voltam em parte para a pose reta e os braços descem para perto do corpo.
 */
const LEG_STRAIGHTEN = 0.7;
const ARM_DROP = 0.8;

/** Clipes feitos para o corpo adulto (tools/blender/lowpoly.py): dispensam a correção de pose. */
export const ADULT_CLIPS = ['Run_Real', 'Walk_Real', 'Idle_Real', 'Jump_Real', 'Fall_Real', 'Land_Real'];

export interface PoseFix {
  pre(): void;
  post(): void;
  /** Ações do herói: a correção diminui conforme os clipes adultos ganham peso. */
  actions?: Map<string, THREE.AnimationAction>;
}

export function bindPoseFix(model: THREE.Object3D): PoseFix {
  const legs = ['upperlegl', 'upperlegr', 'lowerlegl', 'lowerlegr', 'footl', 'footr']
    .map((n) => model.getObjectByName(n))
    .filter((b): b is THREE.Object3D => !!b)
    .map((b) => ({ b, rest: b.quaternion.clone(), anim: new THREE.Quaternion() }));
  const drop = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -ARM_DROP);
  const arms = ['upperarml', 'upperarmr']
    .map((n) => model.getObjectByName(n))
    .filter((b): b is THREE.Object3D => !!b)
    .map((b) => ({ b, anim: new THREE.Quaternion() }));
  const fix: PoseFix = {
    // devolve as rotações animadas antes da mixer, para a correção não se acumular
    pre() {
      for (const l of legs) l.b.quaternion.copy(l.anim);
      for (const a of arms) a.b.quaternion.copy(a.anim);
    },
    post() {
      let adult = 0;
      for (const n of ADULT_CLIPS) adult += fix.actions?.get(n)?.getEffectiveWeight() ?? 0;
      const k = 1 - Math.min(1, adult);
      const dropK = new THREE.Quaternion().slerp(drop, k);
      for (const l of legs) {
        l.anim.copy(l.b.quaternion);
        l.b.quaternion.slerp(l.rest, LEG_STRAIGHTEN * k);
      }
      for (const a of arms) {
        a.anim.copy(a.b.quaternion);
        a.b.quaternion.multiply(dropK);
      }
    },
  };
  return fix;
}

/** Monta o modelo: materiais chapados com rim light, contorno e altura final `height`. */
export function buildAdultModel(g: GLTF, height: number, show: string[], optional: string[], outline = true): THREE.Object3D {
  const model = SkeletonUtils.clone(g.scene) as THREE.Object3D;
  model.traverse((n) => {
    if (optional.includes(n.name)) n.visible = show.includes(n.name);
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    const src = mesh.material as THREE.MeshStandardMaterial;
    // faces chapadas vêm do arquivo (normais por face); cor por face levemente variada (COLOR_0)
    const m = new THREE.MeshLambertMaterial({ color: src.color, map: src.map, vertexColors: !!mesh.geometry.attributes.color });
    addRimLight(m, PALETTE.rimHero, 0.12);
    mesh.material = m;
    mesh.frustumCulled = false;
  });
  if (outline) addOutline(model, 0.014, (m) => !m.visible);
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((n) => {
    const sk = n as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh && sk.visible && !sk.userData.outline) {
      sk.computeBoundingBox();
      box.union(sk.boundingBox!.clone().applyMatrix4(sk.matrixWorld));
    }
  });
  const s = height / Math.max(1e-4, box.max.y - box.min.y);
  model.scale.setScalar(s);
  model.position.y = -box.min.y * s;
  return model;
}
