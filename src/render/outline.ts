import * as THREE from 'three';

/**
 * Contorno de casco invertido: uma cópia da malha, só com as faces de trás, inflada ao longo das
 * normais e pintada de escuro. Funciona com SkinnedMesh (o deslocamento entra antes do skinning,
 * então o contorno acompanha a animação) e dá a silhueta marcada dos personagens.
 */
const cache = new Map<string, THREE.MeshBasicMaterial>();

export function outlineMaterial(color = 0x0b0709, width = 0.018): THREE.MeshBasicMaterial {
  const k = `${color}:${width}`;
  let m = cache.get(k);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed += normalize(normal) * ${width.toFixed(4)};`,
    );
  };
  m.customProgramCacheKey = () => `outline${width}`;
  cache.set(k, m);
  return m;
}

/** Acrescenta o contorno a cada malha (com esqueleto ou presa a osso) de `root`. */
export function addOutline(root: THREE.Object3D, width = 0.018, skip?: (m: THREE.Mesh) => boolean, minRadius = 0.07): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh || !m.visible || m.userData.outline || skip?.(m)) return;
    // peças miúdas (olhos, botões) ficariam borradas de preto com contorno
    m.geometry.computeBoundingSphere();
    if (m.geometry.boundingSphere!.radius < minRadius) return;
    meshes.push(m);
  });
  const mat = outlineMaterial(undefined, width);
  for (const m of meshes) {
    const sk = m as THREE.SkinnedMesh;
    let o: THREE.Mesh;
    if (sk.isSkinnedMesh) {
      const so = new THREE.SkinnedMesh(sk.geometry, mat);
      so.bind(sk.skeleton, sk.bindMatrix);
      o = so;
    } else o = new THREE.Mesh(m.geometry, mat);
    o.userData.outline = true;
    o.frustumCulled = false;
    o.castShadow = false;
    o.position.copy(m.position);
    o.quaternion.copy(m.quaternion);
    o.scale.copy(m.scale);
    m.parent!.add(o);
  }
}
