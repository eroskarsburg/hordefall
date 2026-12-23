import { addRimLight } from './rim';
import { PALETTE } from '../content/palette';
import * as THREE from 'three';
import { crispModelTextures, pixelateModelTextures, pixelateTexture, TERRAIN_LEVELS, TERRAIN_TEXELS } from './pixelate';
import { applyPixelSkin, heroPixelLook, recolorPalette } from './pixelSkin';
import type { ClipLook } from './clipHero';
import { bindPoseFix, buildAdultModel } from './adultHero';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Carregamento e "assamento" dos modelos 3D (KayKit e Quaternius, CC0/CC-BY).
 *
 * Inimigos aparecem às centenas, então não usam esqueleto em tempo real: cada animação de andar é
 * amostrada em N quadros e cada quadro vira uma geometria estática. O renderer desenha cada quadro
 * com InstancedMesh, escolhendo o quadro de cada inimigo pela fase da animação. Resultado: hordas
 * animadas com poucas chamadas de desenho.
 */

const BASE = `${import.meta.env.BASE_URL}assets/`;

/** Todos os arquivos usados pelo jogo (pré-carregados na abertura). */
export const MODEL_FILES = [
  // monstros (Quaternius)
  'q/zombie_a.glb', 'q/yeti_a.glb', 'q/blob.glb', 'q/ghost.glb', 'q/ghost_skull.glb', 'q/rat.glb', 'q/bat.glb',
  'q/wolf_a.glb', 'q/alien.glb', 'q/spiky_blob.glb', 'q/enemy_small.glb', 'q/spider.glb', 'q/mimic.glb',
  'q/demon_a.glb', 'q/orc.glb', 'q/witch.glb', 'q/dragon_evolved.glb', 'q/rock.glb', 'q/twisted_tree.glb',
  // personagens (KayKit)
  'kk/Skeleton_Minion.glb', 'kk/Skeleton_Rogue.glb', 'kk/Skeleton_Warrior.glb', 'kk/Skeleton_Mage.glb',
  'kk/Mage.glb', 'kk/Knight.glb', 'kk/Rogue.glb', 'kk/Rogue_Hooded.glb', 'kk/Barbarian.glb',
  // heróis adultos feitos no Blender (tools/blender/lowpoly.py)
  'adult/kael.glb', 'adult/mira.glb', 'adult/brann.glb', 'adult/lys.glb', 'adult/ezra.glb', 'adult/duda.glb',
  'adult/morgana.glb',
  // lote 1: personagens com clipes próprios (clipHero.ts) e os projéteis deles
  'lote1/renato.glb', 'lote1/capivarao.glb', 'lote1/pombo.glb', 'lote1/mumia.glb', 'lote1/pao.glb', 'lote1/bola.glb', 'lote1/ovelha.glb',
  // masmorra (KayKit)
  'dg/chest.glb', 'dg/chest_gold.glb', 'dg/torch_lit.glb', 'dg/candle_triple.glb', 'dg/pillar_decorated.glb',
  'dg/barrel_large.glb', 'dg/rubble_large.glb', 'dg/banner_patternA_red.glb', 'dg/sword_shield_broken.glb',
  // cemitério (KayKit Halloween)
  ...['arch', 'bone_A', 'bone_B', 'candle_triple', 'coffin', 'coffin_decorated', 'crypt', 'fence', 'fence_broken', 'fence_pillar',
    'grave_A', 'grave_A_destroyed', 'grave_B', 'gravemarker_A', 'gravemarker_B', 'gravestone', 'lantern_standing', 'pillar',
    'plaque_candles', 'post_lantern', 'post_skull', 'pumpkin_orange_jackolantern', 'pumpkin_yellow_jackolantern', 'pumpkin_orange',
    'ribcage', 'shrine', 'shrine_candles', 'skull', 'skull_candle', 'tree_dead_large', 'tree_dead_large_decorated',
    'tree_dead_medium', 'tree_dead_small', 'bench_decorated', 'floor_dirt_grave'].map((n) => `hw/${n}.gltf`),
] as const;

export const TEXTURE_FILES = {
  ground: 'textures/forrest_ground_01_diff.jpg',
  rock: 'textures/rock_face_diff.jpg',
  mud: 'textures/brown_mud_leaves_01_diff.jpg',
  ash: 'textures/burned_ground_01_diff.jpg',
} as const;

export class Assets {
  readonly gltf = new Map<string, GLTF>();
  readonly tex: Record<keyof typeof TEXTURE_FILES, THREE.Texture> = {} as never;
  private readonly bakeCache = new Map<string, BakedModel>();

  get(path: string): GLTF {
    const g = this.gltf.get(path);
    if (!g) throw new Error(`asset não carregado: ${path}`);
    return g;
  }

  /** Modelo assado (com cache pela combinação de opções). */
  bake(path: string, opts: BakeOptions = {}): BakedModel {
    const key = path + JSON.stringify(opts, (_k, v) => (v instanceof RegExp ? v.source : v));
    let m = this.bakeCache.get(key);
    if (!m) {
      m = bakeModel(this.get(path), opts);
      this.bakeCache.set(key, m);
    }
    return m;
  }
}

/** Carrega tudo com progresso 0..1. */
export async function loadAssets(onProgress: (p: number) => void): Promise<Assets> {
  const a = new Assets();
  const loader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const total = MODEL_FILES.length + Object.keys(TEXTURE_FILES).length;
  let done = 0;
  const tick = () => onProgress(++done / total);
  await Promise.all([
    ...MODEL_FILES.map(async (f) => {
      const g = await loader.loadAsync(BASE + 'models/' + f);
      // lote 1: a textura já é pintada em pixels, então só desliga o filtro (sem reduzir)
      if (f.startsWith('lote1/')) crispModelTextures(g.scene);
      else pixelateModelTextures(g.scene);
      a.gltf.set(f, g);
      tick();
    }),
    ...(Object.entries(TEXTURE_FILES) as [keyof typeof TEXTURE_FILES, string][]).map(async ([k, f]) => {
      const t = await texLoader.loadAsync(BASE + f);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      a.tex[k] = pixelateTexture(t, TERRAIN_TEXELS, TERRAIN_LEVELS);
      tick();
    }),
  ]);
  return a;
}

// ---------------- Assamento ----------------

export interface BakeOptions {
  /** Animação amostrada (regex no nome sem prefixo). Sem isso: pose de repouso. */
  clip?: RegExp;
  frames?: number;
  /** Altura final (unidades do jogo). Alternativa: `scale`. */
  height?: number;
  scale?: number;
  /** Centraliza no eixo Y (voadores) em vez de apoiar os pés no chão. */
  center?: boolean;
  /** Multiplica a cor (vertex color) de tudo. */
  tint?: number;
  /** Oculta nós cujo nome casa com a regex. */
  hide?: RegExp;
  /** Rotação extra em Y (rad) para corrigir a frente do modelo. */
  yaw?: number;
}

export interface BakedGroup {
  map: THREE.Texture | null;
  /** Partes emissivas (olhos dos esqueletos): desenhadas sem iluminação. */
  glow: boolean;
  frames: THREE.BufferGeometry[];
}

export interface BakedModel {
  groups: BakedGroup[];
  height: number;
  /** Raio horizontal (para encaixar obstáculos). */
  radius: number;
  /** Duração do ciclo da animação (s). */
  cycle: number;
}

const tmpV = new THREE.Vector3();
const tmpC = new THREE.Color();

function visibleInTree(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

function bakeModel(g: GLTF, o: BakeOptions): BakedModel {
  const root = SkeletonUtils.clone(g.scene);
  if (o.hide) root.traverse((n) => { if (o.hide!.test(n.name)) n.visible = false; });
  let mixer: THREE.AnimationMixer | null = null;
  let clip: THREE.AnimationClip | null = null;
  if (o.clip) {
    clip = g.animations.find((c) => o.clip!.test(c.name.split('|').pop()!)) ?? null;
    if (clip) {
      mixer = new THREE.AnimationMixer(root);
      mixer.clipAction(clip).play();
    }
  }
  const frames = clip ? Math.max(1, o.frames ?? 8) : 1;
  const tint = new THREE.Color(o.tint ?? 0xffffff);

  // Coleta as malhas visíveis e agrupa por textura/brilho.
  interface Piece { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; key: string }
  const pieces: Piece[] = [];
  root.updateMatrixWorld(true);
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh || !visibleInTree(mesh)) return;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const glow = /glow/i.test(mat.name) || (mat.emissive && mat.emissive.getHex() !== 0 && !mat.map);
    pieces.push({ mesh, mat, key: `${mat.map?.uuid ?? 'none'}|${glow ? 1 : 0}` });
  });
  const keys = [...new Set(pieces.map((p) => p.key))];

  const rawFrames: { key: string; pos: Float32Array; col: Float32Array; uv: Float32Array | null; idx: number[] }[][] = [];
  for (let f = 0; f < frames; f++) {
    if (mixer && clip) {
      mixer.setTime((clip.duration * f) / frames);
      root.updateMatrixWorld(true);
    }
    const out = keys.map((key) => {
      const ps = pieces.filter((p) => p.key === key);
      let nv = 0;
      for (const p of ps) nv += p.mesh.geometry.attributes.position.count;
      const pos = new Float32Array(nv * 3);
      const col = new Float32Array(nv * 3);
      const hasMap = ps[0].mat.map != null;
      const uv = hasMap ? new Float32Array(nv * 2) : null;
      const idx: number[] = [];
      let off = 0;
      for (const p of ps) {
        const geo = p.mesh.geometry;
        const pa = geo.attributes.position;
        const ua = geo.attributes.uv;
        const ca = p.mat.vertexColors ? geo.attributes.color : undefined;
        const skinned = (p.mesh as THREE.SkinnedMesh).isSkinnedMesh ? (p.mesh as THREE.SkinnedMesh) : null;
        tmpC.copy(p.mat.color).multiply(tint);
        for (let i = 0; i < pa.count; i++) {
          tmpV.fromBufferAttribute(pa, i);
          if (skinned) skinned.applyBoneTransform(i, tmpV);
          tmpV.applyMatrix4(p.mesh.matrixWorld);
          const o3 = (off + i) * 3;
          pos[o3] = tmpV.x;
          pos[o3 + 1] = tmpV.y;
          pos[o3 + 2] = tmpV.z;
          let r = tmpC.r, gg = tmpC.g, b = tmpC.b;
          if (ca) {
            r *= ca.getX(i);
            gg *= ca.getY(i);
            b *= ca.getZ(i);
          }
          col[o3] = r;
          col[o3 + 1] = gg;
          col[o3 + 2] = b;
          if (uv) {
            uv[(off + i) * 2] = ua ? ua.getX(i) : 0;
            uv[(off + i) * 2 + 1] = ua ? ua.getY(i) : 0;
          }
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) idx.push(geo.index.getX(i) + off);
        else for (let i = 0; i < pa.count; i++) idx.push(i + off);
        off += pa.count;
      }
      return { key, pos, col, uv, idx };
    });
    rawFrames.push(out);
  }

  // Normaliza pela caixa do quadro 0: centro em XZ, pés em y=0 (ou centro), altura/escala pedida.
  const box = new THREE.Box3();
  for (const part of rawFrames[0]) for (let i = 0; i < part.pos.length; i += 3) box.expandByPoint(tmpV.set(part.pos[i], part.pos[i + 1], part.pos[i + 2]));
  const size = box.getSize(new THREE.Vector3());
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const s = o.height ? o.height / Math.max(1e-4, size.y) : o.scale ?? 1;
  const y0 = o.center ? (box.min.y + box.max.y) / 2 : box.min.y;
  const yaw = o.yaw ?? 0;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  const groups: BakedGroup[] = keys.map((key, gi) => {
    const p0 = pieces.find((p) => p.key === key)!;
    return {
      map: p0.mat.map ?? null,
      glow: key.endsWith('|1'),
      frames: rawFrames.map((fr) => {
        const part = fr[gi];
        for (let i = 0; i < part.pos.length; i += 3) {
          const x = (part.pos[i] - cx) * s;
          const z = (part.pos[i + 2] - cz) * s;
          part.pos[i] = x * cy + z * sy;
          part.pos[i + 1] = (part.pos[i + 1] - y0) * s;
          part.pos[i + 2] = -x * sy + z * cy;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(part.col, 3));
        if (part.uv) geo.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
        geo.setIndex(part.idx);
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        return geo;
      }),
    };
  });

  return {
    groups,
    height: size.y * s,
    radius: (Math.max(size.x, size.z) / 2) * s,
    cycle: clip ? clip.duration : 1,
  };
}

/** Material padrão para um grupo assado. */
export function bakedMaterial(g: BakedGroup): THREE.Material {
  if (g.glow) return new THREE.MeshBasicMaterial({ vertexColors: true });
  // rim light frio: a silhueta do monstro se destaca do chão escuro (legibilidade)
  return addRimLight(new THREE.MeshLambertMaterial({ vertexColors: true, map: g.map ?? null }), PALETTE.rimEnemy, 0.5);
}

// ---------------- Heróis animados ----------------

export interface HeroRig {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  /** Ações por nome do clipe (para a máquina de estados em heroAnimator.ts). */
  actions: Map<string, THREE.AnimationAction>;
  play(name: HeroAnim, fade?: number): void;
  current: HeroAnim;
  /** Clipes próprios (heróis do lote 1): use ClipHeroAnimator em vez de HeroAnimator. */
  clips?: THREE.AnimationClip[];
}

export type HeroAnim = 'Idle' | 'Walking_A' | 'Running_A' | 'Jump_Idle' | 'Dodge_Forward' | 'Hit_A' | 'Death_A' | 'Spellcast_Shoot' | 'Cheer';

export interface HeroLook {
  model: string;
  /** Nós visíveis entre as peças opcionais (armas/escudos/livros). */
  show: string[];
  /** Peças opcionais do modelo (o que não estiver em `show` some). */
  optional: string[];
  tint?: number;
  /** Repinta a textura: 'goth' = roupa preta e rosa (pele e metal preservados). */
  recolor?: 'goth';
  height: number;
  /** Modelo adulto do Blender (adultHero.ts): sem pele pixelada, chapado, com contorno. */
  adult?: boolean;
  /** Conduz uma bola nos pés ao correr (dribble.ts). */
  dribble?: boolean;
  /** Clipes próprios do lote 1 (escala fixa, textura pintada). */
  clips?: ClipLook;
  /** Contorno escuro (padrão: sim). A folha do Renato é low-poly chapado, sem contorno. */
  outline?: boolean;
}

const MAGE_OPT = ['Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff'];
const ROGUE_OPT = ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'];
const KNIGHT_OPT = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword'];

/**
 * Heróis estilizados de ~5,5 cabeças (tools/blender/stylized.py). `height` é a altura da malha
 * inteira (chapéu, laço e capuz incluídos): todos ficam com o alto da cabeça perto de 2,5.
 */
export const HERO_LOOKS: Record<string, HeroLook> = {
  kael: { model: 'adult/kael.glb', show: ['2H_Staff'], optional: MAGE_OPT, height: 2.85, adult: true, outline: false },
  mira: { model: 'adult/mira.glb', show: ['1H_Wand', 'Spellbook_open'], optional: MAGE_OPT, height: 2.52, adult: true, outline: false },
  brann: { model: 'adult/brann.glb', show: ['1H_Axe', 'Barbarian_Round_Shield'], optional: ['1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug'], height: 2.6, adult: true, outline: false },
  lys: { model: 'adult/lys.glb', show: ['Knife', 'Knife_Offhand'], optional: ROGUE_OPT, height: 2.48, adult: true, outline: false },
  ezra: { model: 'adult/ezra.glb', show: ['2H_Sword'], optional: KNIGHT_OPT, height: 2.52, adult: true, outline: false },
  duda: { model: 'adult/duda.glb', show: ['Knife', 'Throwable'], optional: ROGUE_OPT, height: 2.45, adult: true, outline: false },
  // lote 1 (docs/ANIMACAO.md): mesmos números em godot/game/render/game_assets.gd
  renato: { model: 'lote1/renato.glb', show: [], optional: [], height: 2.8, clips: { scale: 1.6, stride: 3.3, hit: 0.2, cast: 0.4, full: true } },
  capivarao: { model: 'lote1/capivarao.glb', show: [], optional: [], height: 2.7, clips: { scale: 1.7, stride: 1.27, hit: 0.2, cast: 0.533 } },
  pombo: { model: 'lote1/pombo.glb', show: [], optional: [], height: 2.3, clips: { scale: 1.6, stride: 2.4, hit: 0.267, cast: 0.667 } },
  mumia: { model: 'lote1/mumia.glb', show: [], optional: [], height: 2.65, clips: { scale: 1.6, stride: 1.62, hit: 0.267, cast: 0.667 } },
  morgana: { model: 'adult/morgana.glb', show: ['Knife'], optional: ROGUE_OPT, height: 2.6, adult: true, outline: false },
};

const gothCache = new Map<string, THREE.Texture>();

/**
 * Repinta a textura de um herói em preto e rosa. As texturas KayKit são paletas 8×4 de faixas em
 * degradê; a faixa da pele é a do canto superior esquerdo e fica intacta, assim como metal/branco.
 * Tons escuros viram preto-ameixa e os médios/claros viram rosa-choque, preservando o sombreado.
 */
function gothTexture(src: THREE.Texture): THREE.Texture {
  const hit = gothCache.get(src.uuid);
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
  for (let i = 0; i < d.length; i += 4) {
    const px = (i >> 2) % W;
    const py = Math.floor((i >> 2) / W);
    if (px < skinW && py < skinH) continue; // pele
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
    if (s < 0.12 && l > 0.62) continue; // metal e branco
    if (l < 0.45) {
      // preto-ameixa
      const v = 14 + l * 70;
      d[i] = v; d[i + 1] = v * 0.62; d[i + 2] = v * 0.8;
    } else {
      // rosa-choque, mantendo o sombreado
      const k = Math.min(1.2, 0.78 + (l - 0.45) * 1.1);
      d[i] = Math.min(255, 255 * k); d[i + 1] = Math.min(255, 70 * k); d[i + 2] = Math.min(255, 160 * k);
    }
  }
  ctx.putImageData(data, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.flipY = src.flipY;
  t.colorSpace = src.colorSpace;
  t.wrapS = src.wrapS;
  t.wrapT = src.wrapT;
  t.magFilter = src.magFilter;
  t.minFilter = src.minFilter;
  t.needsUpdate = true;
  gothCache.set(src.uuid, t);
  return t;
}

/** Herói animado (um só na cena: usa esqueleto de verdade). */
export function makeHero(a: Assets, charId: string): HeroRig {
  const look = HERO_LOOKS[charId] ?? HERO_LOOKS.kael;
  const g = a.get(look.model);
  if (look.clips) {
    const model = SkeletonUtils.clone(g.scene) as THREE.Object3D;
    model.scale.setScalar(look.clips.scale);
    model.traverse((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const src = mesh.material as THREE.MeshStandardMaterial;
      mesh.material = addRimLight(new THREE.MeshLambertMaterial({
        // um pouco de luz própria: a textura pintada continua legível no cenário escuro
        map: src.map, side: src.side, emissiveMap: src.emissiveMap ?? src.map, emissive: src.emissiveMap ? 0xffffff : 0x4a4a4a,
      }), PALETTE.rimHero, 0.3);
    });
    return { ...rigFrom(model, g.animations, null), clips: g.animations };
  }
  if (look.adult) {
    const model = buildAdultModel(g, look.height, look.show, look.optional, look.outline ?? true);
    return rigFrom(model, g.animations, bindPoseFix(model));
  }
  const model = SkeletonUtils.clone(g.scene) as THREE.Object3D;
  // Pele pixelada (pixelSkin.ts): tamanho do texel pela altura do corpo, nas unidades do modelo.
  const pix = heroPixelLook(charId);
  let bodyH = 0;
  if (pix) {
    model.traverse((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox!;
      bodyH = Math.max(bodyH, b.max.y - b.min.y);
    });
  }
  model.traverse((n) => {
    if (look.optional.includes(n.name)) n.visible = look.show.includes(n.name);
    const mesh = n as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      // ordem: cor (recolor/tint) → rim light → pele pixelada (clone() não copia onBeforeCompile)
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (pix && m.map) m.map = recolorPalette(look.recolor && m.map ? gothTexture(m.map) : m.map, pix, charId);
      else if (look.recolor && m.map) m.map = gothTexture(m.map);
      if (look.tint && !(pix && pix.hue !== undefined)) m.color.multiply(new THREE.Color(look.tint));
      addRimLight(m, PALETTE.rimHero, 0.45);
      if (pix && bodyH > 0) applyPixelSkin(m, bodyH / pix.cellsTall, pix);
      mesh.material = m;
    }
  });
  const box = new THREE.Box3().setFromObject(model);
  const s = look.height / Math.max(1e-4, box.max.y - box.min.y);
  model.scale.setScalar(s);
  model.position.y = -box.min.y * s;
  return rigFrom(model, g.animations, null);
}

/** Mixer, ações e troca de animação; `pose` corrige a pose a cada quadro (heróis adultos). */
function rigFrom(model: THREE.Object3D, animations: THREE.AnimationClip[], pose: { pre(): void; post(): void; actions?: Map<string, THREE.AnimationAction> } | null): HeroRig {
  const root = new THREE.Group();
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  if (pose) {
    const update = mixer.update.bind(mixer);
    mixer.update = (dt: number) => {
      pose.pre();
      update(dt);
      pose.post();
      return mixer;
    };
  }
  const actions = new Map<string, THREE.AnimationAction>();
  for (const c of animations) actions.set(c.name.split('|').pop()!, mixer.clipAction(c));
  if (pose) pose.actions = actions;
  // modelos só com clipes adultos (Renato detalhado): "Idle" do menu/retratos cai no Idle_Real
  const get = (n: string) => actions.get(n) ?? (n === 'Idle' ? actions.get('Idle_Real') ?? actions.get('idle') : n === 'Cheer' ? actions.get('victory') : undefined);
  const rig: HeroRig = {
    root,
    mixer,
    actions,
    current: 'Idle',
    play(name, fade = 0.18) {
      if (name === rig.current && get(name)?.isRunning()) return;
      const next = get(name);
      if (!next) return;
      const prev = get(rig.current);
      next.reset();
      if (name === 'Death_A' || name === 'Cheer') {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      }
      next.play();
      if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
      rig.current = name;
    },
  };
  get('Idle')?.play();
  return rig;
}
