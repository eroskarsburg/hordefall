import * as THREE from 'three';

/**
 * Rim light (contorno fresnel) para legibilidade no escuro: as bordas de personagens e monstros
 * recebem um brilho frio/quente, então a silhueta se destaca do chão. Funciona com materiais
 * Lambert/Standard (usa `normal` e `vViewPosition` do shader padrão).
 * A cor/força podem ser alteradas depois em `mat.userData.rim` (uniform compartilhado).
 */
export function addRimLight(mat: THREE.Material, color: number, strength = 0.55, power = 2.6): THREE.Material {
  const uRim = { value: new THREE.Color(color).multiplyScalar(strength) };
  mat.userData.rim = uRim;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uRim = uRim;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uRim;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uRim * pow(rimF, ${power.toFixed(2)});`,
      );
  };
  mat.customProgramCacheKey = () => `rim${power.toFixed(2)}`;
  return mat;
}
