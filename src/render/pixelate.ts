import * as THREE from 'three';

/** Tamanho (px por ladrilho) das texturas de terreno e teto das texturas de modelo. */
export const TERRAIN_TEXELS = 32;
export const MODEL_MAX_TEXELS = 128;
/** Níveis por canal na posterização do terreno (paleta limitada). */
export const TERRAIN_LEVELS = 12;

type Img = CanvasImageSource & { width: number; height: number };

/** Amostragem crisp (vizinho mais próximo) com mip sem mistura, p/ não cintilar ao longe. */
export function setPixelSampling(t: THREE.Texture, anisotropy = 1): void {
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapNearestFilter;
  t.anisotropy = anisotropy;
  t.generateMipmaps = true;
  t.needsUpdate = true;
}

function toCanvas(img: Img, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high'; // cada texel é a média da região reduzida
  ctx.drawImage(img, 0, 0, w, h);
  return cv;
}

/** Reduz a textura para size×size, posteriza (levels por canal) e passa a amostrar sem filtro. */
export function pixelateTexture(t: THREE.Texture, size: number, levels = 0): THREE.Texture {
  const img = t.image as Img | undefined;
  if (img && img.width) {
    const cv = toCanvas(img, size, size);
    if (levels > 1) {
      const ctx = cv.getContext('2d')!;
      const data = ctx.getImageData(0, 0, size, size);
      const d = data.data;
      const k = levels - 1;
      for (let i = 0; i < d.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          // leve realce de contraste antes de posterizar, para o pixel art não ficar lavado
          const v = Math.min(1, Math.max(0, (d[i + c] / 255 - 0.5) * 1.12 + 0.5));
          d[i + c] = Math.round((Math.round(v * k) / k) * 255);
        }
      }
      ctx.putImageData(data, 0, 0);
    }
    t.image = cv;
  }
  setPixelSampling(t, 4);
  return t;
}

/** Texturas de modelo (glTF): nearest; as grandes são reduzidas a MODEL_MAX_TEXELS. */
export function pixelateModelTextures(root: THREE.Object3D): void {
  const seen = new Set<THREE.Texture>();
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats as THREE.MeshStandardMaterial[]) {
      for (const t of [m.map, m.emissiveMap]) {
        if (!t || seen.has(t)) continue;
        seen.add(t);
        const img = t.image as Img | undefined;
        if (img && Math.max(img.width, img.height) > MODEL_MAX_TEXELS) {
          const s = MODEL_MAX_TEXELS / Math.max(img.width, img.height);
          t.image = toCanvas(img, Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)));
        }
        setPixelSampling(t, 1);
      }
    }
  });
}

/** Texturas já pintadas em pixels: só amostragem sem filtro, no tamanho original. */
export function crispModelTextures(root: THREE.Object3D): void {
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
      for (const t of [m.map, m.emissiveMap]) if (t) setPixelSampling(t, 1);
    }
  });
}
