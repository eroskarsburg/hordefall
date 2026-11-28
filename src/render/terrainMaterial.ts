import * as THREE from 'three';
import type { Assets } from './assets';

/**
 * Material do terreno: Lambert (aceita luz, névoa e sombra do Three) com o mapa de cor trocado
 * por uma mistura de 4 texturas CC0 (Poly Haven):
 * - chão de floresta (base), lama (pântano), cinzas (ruínas/manchas) — projetadas em XZ;
 * - rocha nas encostas, com projeção triplanar (não estica nos penhascos).
 * O atributo `splat` (rocha, lama, cinza) vem do gerador do terreno; `color` tinge por bioma.
 * Duas escalas de amostragem do chão quebram a repetição visível do ladrilho.
 */
export function makeTerrainMaterial(a: Assets, abyss = false): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    // Ato II: o chão vira cinza queimada; as manchas viram rocha calcinada
    sh.uniforms.tGround = { value: abyss ? a.tex.ash : a.tex.ground };
    sh.uniforms.tRock = { value: a.tex.rock };
    sh.uniforms.tMud = { value: a.tex.mud };
    sh.uniforms.tAsh = { value: abyss ? a.tex.rock : a.tex.ash };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 splat;\nvarying vec3 vSplat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvSplat = splat;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D tGround;\nuniform sampler2D tRock;\nuniform sampler2D tMud;\nuniform sampler2D tAsh;\nvarying vec3 vSplat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;',
      )
      .replace(
        '#include <map_fragment>',
        `
        vec2 p = vWPos.xz;
        vec3 ground = mix(texture2D(tGround, p * 0.12).rgb, texture2D(tGround, p * 0.027 + 0.37).rgb, 0.35);
        vec3 mud = texture2D(tMud, p * 0.1).rgb;
        vec3 ash = texture2D(tAsh, p * 0.09).rgb;
        vec3 n = abs(normalize(vWNrm));
        n = pow(n, vec3(4.0));
        n /= (n.x + n.y + n.z);
        vec3 rock = texture2D(tRock, vWPos.zy * 0.09).rgb * n.x
                  + texture2D(tRock, vWPos.xz * 0.09).rgb * n.y
                  + texture2D(tRock, vWPos.xy * 0.09).rgb * n.z;
        vec3 col = ground;
        col = mix(col, ash, clamp(vSplat.z, 0.0, 1.0) * 0.85);
        col = mix(col, mud, clamp(vSplat.y, 0.0, 1.0));
        col = mix(col, rock * 0.9, smoothstep(0.15, 0.75, vSplat.x));
        diffuseColor.rgb *= col * 0.95;
        `,
      );
  };
  return mat;
}
