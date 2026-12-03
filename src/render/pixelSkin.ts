import * as THREE from 'three';

/**
 * Pele pixelada dos heróis (visual "pixel art em low-poly"):
 * - texels quadrados presos ao corpo (espaço do objeto, pose de repouso, então acompanham a
 *   animação), cada um com uma leve variação de tom, como uma textura de 32–48 px;
 * - cores da roupa recoloridas por herói e posterizadas (paleta curta e saturada);
 * - luz em faixas (poucos degraus) em vez de degradê suave.
 * Não depende das UVs do modelo: funciona com as paletas em faixas dos modelos KayKit.
 */
export interface HeroPixelLook {
  /** Matiz (graus) da roupa; undefined mantém a cor original. */
  hue?: number;
  /** Multiplicador de saturação da roupa. */
  sat?: number;
  /** Multiplicador de luminosidade da roupa. */
  light?: number;
  /** Saturação mínima para um tom contar como tecido recolorível (padrão 0,28). */
  clothMinSat?: number;
  /** Texels na altura do corpo (maior = pixels menores). */
  cellsTall: number;
  /** Variação de tom por texel: cada texel fica −j, 0 ou +j (degraus, não ruído). */
  jitter: number;
  /** Níveis por canal das cores da paleta (posterizada em sRGB, no canvas). */
  levels: number;
  /** Degraus de luz (0 = luz normal). */
  lightSteps: number;
}

export const HERO_PIXEL: Record<string, HeroPixelLook> = {
  // Sentinela Arcano: manto azul-anil com detalhes ciano
  kael: { hue: 225, sat: 1.3, light: 1.1, cellsTall: 26, jitter: 0.2, levels: 6, lightSteps: 0 },
  // Piromante: manto vermelho-brasa
  mira: { hue: 6, sat: 1.45, light: 1.1, clothMinSat: 0.1, cellsTall: 26, jitter: 0.2, levels: 6, lightSteps: 0 },
  // Bastião: mantém couro, pele de urso e ferro; só a paleta fica mais curta e viva
  brann: { sat: 1.05, light: 1.05, cellsTall: 26, jitter: 0.2, levels: 6, lightSteps: 0 },
};

/** Heróis com a pele pixelada ligada (os lotes entram aqui conforme forem aprovados). */
export const PIXEL_HEROES = new Set<string>(['kael', 'mira', 'brann']);

/** Chave global para comparar antes/depois (ferramentas de dev; global para sobreviver ao HMR). */
export const pixelSkinState: { enabled: boolean } = ((globalThis as Record<string, unknown>).__hfPixelSkin ??= { enabled: true }) as { enabled: boolean };

export function heroPixelLook(id: string): HeroPixelLook | null {
  return pixelSkinState.enabled && PIXEL_HEROES.has(id) ? HERO_PIXEL[id] ?? null : null;
}

const recolorCache = new Map<string, THREE.Texture>();

/**
 * Recolore a paleta do modelo: pele (faixa do canto superior esquerdo), metal e branco ficam;
 * o resto vai para a matiz do herói, com saturação/luz ajustadas e posterizado.
 */
export function recolorPalette(src: THREE.Texture, look: HeroPixelLook, key: string): THREE.Texture {
  const ck = `${src.uuid}:${key}`;
  const hit = recolorCache.get(ck);
  if (hit) return hit;
  const img = src.image as CanvasImageSource & { width: number; height: number };
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const ctx = cv.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = data.data;
  const W = cv.width, skinW = cv.width / 8, skinH = cv.height / 4;
  const c = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  const q = (v: number) => Math.round(v * (look.levels - 1)) / (look.levels - 1);
  for (let i = 0; i < d.length; i += 4) {
    const px = (i >> 2) % W;
    const py = Math.floor((i >> 2) / W);
    c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    c.getHSL(hsl);
    const skin = px < skinW && py < skinH;
    // só tecidos já coloridos mudam de matiz; couro, metal, cinzas e pele ficam
    const cloth = !skin && hsl.s > (look.clothMinSat ?? 0.28) && hsl.l > 0.12 && hsl.l < 0.85;
    if (!skin) {
      if (cloth && look.hue !== undefined) hsl.h = look.hue / 360;
      hsl.s = Math.min(1, hsl.s * (look.sat ?? 1));
      hsl.l = Math.min(0.92, hsl.l * (look.light ?? 1));
      c.setHSL(hsl.h, hsl.s, hsl.l);
    }
    d[i] = q(c.r) * 255;
    d[i + 1] = q(c.g) * 255;
    d[i + 2] = q(c.b) * 255;
  }
  ctx.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = src.colorSpace;
  t.flipY = src.flipY;
  t.wrapS = src.wrapS;
  t.wrapT = src.wrapT;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  recolorCache.set(ck, t);
  return t;
}

/**
 * Injeta os texels e a luz em faixas no material (encadeia com outros onBeforeCompile, como a
 * rim light). `cell` está nas unidades do atributo `position` do modelo.
 */
export function applyPixelSkin(mat: THREE.Material, cell: number, look: HeroPixelLook): THREE.Material {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  const uCell = { value: cell };
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uPixCell = uCell;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPixPos;\nvarying vec3 vPixNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPixPos = position;\nvPixNrm = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPixCell;\nvarying vec3 vPixPos;\nvarying vec3 vPixNrm;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // texel no plano dominante da face: quadradinhos presos ao corpo
          vec3 an = abs(vPixNrm);
          vec2 pp = (an.x > an.y && an.x > an.z) ? vPixPos.zy : ((an.y > an.z) ? vPixPos.xz : vPixPos.xy);
          vec2 cid = floor(pp / uPixCell);
          float h = fract(sin(dot(cid, vec2(12.9898, 78.233))) * 43758.5453);
          // três tons por texel (escuro, base, claro): padrão de pixel art, sem ruído contínuo
          diffuseColor.rgb *= 1.0 + (floor(h * 3.0) - 1.0) * ${look.jitter.toFixed(3)};
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        look.lightSteps > 0
          ? `{
          // luz em faixas: poucos degraus de brilho, mantendo a cor
          float lum = max(1e-4, dot(outgoingLight, vec3(0.299, 0.587, 0.114)));
          float stepped = (floor(lum * ${look.lightSteps.toFixed(1)}) + 0.5) / ${look.lightSteps.toFixed(1)};
          outgoingLight *= clamp(stepped / lum, 0.0, 3.0);
        }
        #include <opaque_fragment>`
          : '#include <opaque_fragment>',
      );
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|pix${look.jitter}|${look.levels}|${look.lightSteps}`;
  return mat;
}
