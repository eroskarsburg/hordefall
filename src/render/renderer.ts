import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { ENEMIES, isBossLike } from '../content/enemies';
import { ENEMY_CAP, PICKUP_CAP, PU_GOLD, PU_HEART, PU_MAGNET, PU_XP } from '../game/stores';
import { LIQUID_Y, MAP_HALF, OB_GRAVE, PLAY_HALF, byArea, type Terrain } from '../game/terrain';
import { CONE_HALF, auraRadius, laserLength, orbitRadius } from '../game/weapons';
import type { World } from '../game/world';
import type { Bolts, SpriteFx } from './sprites';
import { VfxArt } from './vfxStyles';
import { MenuScene } from './menuScene';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Ravens } from './ravens';
import { addRimLight } from './rim';
import { CELL } from './vfxAtlas';
import { VFX, WEAPON_VFX, type SpellFx } from '../content/vfx';
import type { AreaView } from './vfxStyles';
import { InstanceBatch, StaticInstances, hexToRgb } from './instancing';
import { VatBatch, applyVat, lodIndices, vatTextures } from './vat';
import { altarModel, campfireModel, lairModel, shrineModel } from './models';
import { stageDef } from '../content/stages';
import { CAMERA, JUMP_VELOCITY } from '../content/balance';
import { ClipHeroAnimator } from './clipHero';
import { HeroAnimator } from './heroAnimator';
import { ENEMY_ART, OBSTACLE_ART, DECOR_ART } from './art';
import { bakedMaterial, HERO_LOOKS, makeHero, type Assets, type HeroRig } from './assets';
import { Dribble } from './dribble';
import { makeTerrainMaterial } from './terrainMaterial';

/**
 * Lava: as rachaduras (partes escuras da textura de rocha) viram magma incandescente e as
 * partes claras viram crosta. A cor do material (pulso) modula o brilho.
 */
function lavaMaterial(a: Assets): THREE.MeshBasicMaterial {
  const t = a.tex.rock.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(36, 36);
  t.needsUpdate = true;
  const m = new THREE.MeshBasicMaterial({ map: t, fog: true });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `vec4 lt = texture2D(map, vMapUv);
      float l = dot(lt.rgb, vec3(0.3, 0.59, 0.11));
      vec3 crust = vec3(0.16, 0.04, 0.025);
      vec3 glow = vec3(1.9, 0.55, 0.08);
      // só as fendas mais escuras brilham; o resto é crosta
      float k = smoothstep(0.035, 0.11, l);
      diffuseColor.rgb *= mix(glow, crust, k);`,
    );
  };
  return m;
}

/** Corrente pendurada: 7 elos (toros alternados) descendo a partir da origem. */
function chainGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let k = 0; k < 7; k++) {
    const g = new THREE.TorusGeometry(0.09, 0.024, 4, 8).rotateY(k % 2 ? Math.PI / 2 : 0).translate(0, -k * 0.15, 0).toNonIndexed();
    pos.push(...(g.getAttribute('position').array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

/** Moeda torneada com aro elevado (de pé, gira em Y). */
function coinGeometry(): THREE.BufferGeometry {
  const prof = [[0, 0.03], [0.2, 0.03], [0.23, 0.05], [0.29, 0.05], [0.32, 0.02], [0.32, -0.02], [0.29, -0.05], [0.23, -0.05], [0.2, -0.03], [0, -0.03]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(prof, 28).rotateX(Math.PI / 2);
}

/** Cristal de alma: bipirâmide hexagonal alongada (facetada). */
function soulCrystalGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.2, 0.2, 0.16, 6, 1, true);
  const top = new THREE.ConeGeometry(0.2, 0.3, 6, 1, true).translate(0, 0.23, 0);
  const bot = new THREE.ConeGeometry(0.2, 0.22, 6, 1, true).rotateX(Math.PI).translate(0, -0.19, 0);
  const parts = [g, top, bot].map((p) => p.toNonIndexed());
  let n = 0;
  for (const p of parts) n += p.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const a = p.getAttribute('position').array as Float32Array;
    pos.set(a, o);
    o += a.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

interface ChestVis { group: THREE.Group; lid: THREE.Object3D | null; glow: THREE.Mesh; opened: boolean; lidT: number }

const CHEST_LOOK: Record<string, { model: string; tint: number; beam: number }> = {
  wood: { model: 'dg/chest.glb', tint: 0x8a7060, beam: 0xbcaaa4 },
  iron: { model: 'dg/chest.glb', tint: 0x9aa0b0, beam: 0xcfd8dc },
  mimic: { model: 'dg/chest.glb', tint: 0x9aa0b0, beam: 0xffcdd2 },
  gold: { model: 'dg/chest_gold.glb', tint: 0xffe08a, beam: 0xffd54f },
  blood: { model: 'dg/chest.glb', tint: 0xd05050, beam: 0xff1744 },
  elite: { model: 'dg/chest_gold.glb', tint: 0xffffff, beam: 0xffecb3 },
};

export type Quality = 'low' | 'medium' | 'high';

// Noite: céu quase preto, névoa arroxeada. A lua de sangue puxa tudo para o vermelho.
const SKY = new THREE.Color(0x0b0a14);
const FOG_NEAR = 30;
const FOG_FAR = 135;
/** Terreno: segmentos por lado do mapa (1,5 m cada) e blocos por lado. */
const TERRAIN_SEG = 320;
const TERRAIN_TILES = 10;
/** Com sombras, instâncias a até esta distância do jogador ficam mesmo fora da tela (projetam sombra nela). */
const SHADOW_KEEP_NEAR = 30;
/** Distâncias da câmera (m) em que o inimigo passa à malha média e à simples, por qualidade. */
const ENEMY_LOD_DIST: Record<Quality, [number, number]> = { high: [20, 42], medium: [14, 32], low: [0, 24] };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

const SHRINE_COLORS = { power: 0x40c4ff, greed: 0xffd740, curse: 0xff1744 } as const;
const LAIR_COLORS: Record<string, number> = { butcher: 0xff1a1a, bride: 0x80d8ff, witch: 0x76ff03 };

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fovBase, 1, 0.1, 900);
  yaw = 0;
  pitch = 0.42;
  dist: number = CAMERA.distance;
  private shakeT = 0;
  shakeScale = 1;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly lantern: THREE.PointLight;
  private readonly fog: THREE.Fog;
  private readonly sky: THREE.Group;
  private readonly moon: THREE.Mesh;
  private quality: Quality = 'medium';
  /** Paleta do ato atual (céu, névoa, luz). */
  private pal = stageDef(1).palette;
  private liquid: THREE.Mesh | null = null;
  private readonly tc1 = new THREE.Color();
  private readonly tc2 = new THREE.Color();
  /** Ondas de choque (level up, habilidades). */
  private waves: { x: number; y: number; z: number; t: number; c: number }[] = [];
  private blood = 0;
  private fogK = 0;

  private world: World | null = null;
  private staticGroup = new THREE.Group();
  /** Visual de cada tipo de inimigo: lods[nível de detalhe][grupo de material]. */
  private enemyVis: {
    frames: number; cycle: number; rate: number; lods: VatBatch[][]; glow: boolean[];
    /** Raio da esfera envolvente (escala 1), para o descarte por visão. */
    bound: number;
  }[] = [];
  private lodReady = false;
  private prepared: Promise<void> = Promise.resolve();
  private readonly frustum = new THREE.Frustum();
  private terrainTiles: THREE.Mesh[] = [];
  /** Lotes estáticos (obstáculos e decoração) com descarte por instância. */
  private staticInst: StaticInstances[] = [];
  private readonly projView = new THREE.Matrix4();
  private readonly cullSphere = new THREE.Sphere();
  assets: Assets | null = null;
  private hero: HeroRig | null = null;
  private heroAnim: HeroAnimator | ClipHeroAnimator | null = null;
  /** Bola conduzida nos pés (heróis com `dribble` em HERO_LOOKS). */
  private dribble: Dribble | null = null;
  private readonly eliteRings: InstanceBatch;
  private readonly gems: InstanceBatch;
  private readonly coins: InstanceBatch;
  private readonly groundAt = (x: number, z: number) => (this.world ? this.world.terrain.height(x, z) : 0);
  /** Arte das habilidades, coletáveis e partículas (atlas procedural + sprites instanciados). */
  readonly vfx: VfxArt;
  /** Corvos pousados que voam quando o jogador chega perto. */
  readonly ravens = new Ravens();
  private readonly areaView: AreaView = { kind: 0, art: 0, x: 0, y: 0, z: 0, r: 0, life: 0, maxLife: 0, delay: 0, maxDelay: 0, color: 0, idx: 0 };
  get particles(): SpriteFx {
    return this.vfx.fx;
  }
  get lightning(): Bolts {
    return this.vfx.bolts;
  }
  /** Sopro de fogo em cone. */
  cone(x: number, y: number, z: number, a: number, r: number, color: number): void {
    this.vfx.cone(x, y, z, a, r, color, CONE_HALF);
  }
  private player: THREE.Object3D | null = null;
  private readonly blob: THREE.Mesh;
  private chests: ChestVis[] = [];
  private shrines: { group: THREE.Group; crystal: THREE.Mesh; fill: THREE.Mesh; used: boolean }[] = [];
  private sites: { group: THREE.Group; anim: THREE.Mesh; kind: 'campfire' | 'altar' | 'merchant'; used: boolean }[] = [];
  private lairs: { group: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh; state: number }[] = [];
  /** Portal do chefe: arco, redemoinho e coluna de luz (cor muda com o estado). */
  private portalView: { swirl: THREE.Mesh; beam: THREE.Mesh; ring: THREE.Mesh } | null = null;
  /** Altares da arena final (recriados a cada fase protegida do chefe). */
  private altarViews: { group: THREE.Group; crystal: THREE.Mesh }[] = [];
  private altarSrc: unknown = null;
  private readonly camTarget = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(SKY);
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = SKY.clone();
    this.fog = new THREE.Fog(SKY.getHex(), FOG_NEAR, FOG_FAR);
    this.scene.fog = this.fog;

    this.hemi = new THREE.HemisphereLight(0x6f7fb0, 0x1a0f12, 0.95);
    this.scene.add(this.hemi);
    this.moonLight = new THREE.DirectionalLight(0xa8bcff, 1.25);
    this.moonLight.shadow.mapSize.set(2048, 2048);
    const sc = this.moonLight.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.near = 1;
    sc.far = 160;
    this.moonLight.shadow.bias = -0.0008;
    this.scene.add(this.moonLight, this.moonLight.target);
    // Lanterna do herói: a luz quente que segura a escuridão.
    this.lantern = new THREE.PointLight(0xffb36b, 22, 24, 1.7);
    this.scene.add(this.lantern);
    this.scene.add(this.staticGroup);

    // Céu: lua + estrelas, preso à câmera (fora da névoa).
    this.sky = new THREE.Group();
    this.moon = new THREE.Mesh(new THREE.CircleGeometry(38, 40), new THREE.MeshBasicMaterial({ color: 0xf3ecd6, fog: false }));
    const halo = new THREE.Mesh(
      new THREE.CircleGeometry(80, 40),
      new THREE.MeshBasicMaterial({ color: 0xbfc8ff, transparent: true, opacity: 0.08, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    halo.position.z = -1;
    this.moon.add(halo);
    this.moon.position.set(-250, 300, -600);
    this.moon.lookAt(0, 0, 0);
    this.sky.add(this.moon);
    const starPos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * TAU;
      const e = 0.12 + Math.random() * 1.3;
      starPos[i * 3] = Math.cos(a) * Math.cos(e) * 700;
      starPos[i * 3 + 1] = Math.sin(e) * 700;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 700;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.sky.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xd0d8ff, size: 1.6, sizeAttenuation: false, fog: false })));
    this.scene.add(this.sky);


    const alphaBlend = (opacity: number, opts: THREE.MeshBasicMaterialParameters = {}) =>
      new THREE.MeshBasicMaterial({
        blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        transparent: false, opacity, depthWrite: false, depthTest: false, ...opts,
      });

    this.eliteRings = new InstanceBatch(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2), alphaBlend(0.9), 64);
    this.eliteRings.mesh.renderOrder = -10;
    const gemMat = new THREE.MeshPhongMaterial({ flatShading: true, shininess: 120, specular: 0xffffff });
    // o cristal brilha na própria cor (emissivo = cor da instância), as facetas dão o volume
    gemMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance += vColor * 0.45;\n#endif');
    };
    this.gems = new InstanceBatch(soulCrystalGeometry(), gemMat, PICKUP_CAP);
    this.coins = new InstanceBatch(coinGeometry(), new THREE.MeshPhongMaterial({ specular: 0xfff0b0, shininess: 110, emissive: 0x3a2200 }), PICKUP_CAP * 2);
    for (const b of [this.eliteRings, this.gems, this.coins]) this.scene.add(b.mesh);
    this.vfx = new VfxArt(this.scene);
    this.scene.add(this.ravens.group);

    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
    this.scene.add(this.blob);
    this.resize();
  }

  /** Escala de resolução interna (0,5–1): multiplica a densidade de pixels. */
  renderScale = 1;
  /** Escala da resolução dinâmica (1 = cheia), ajustada pelo tempo de quadro em main.ts. */
  private dynScale = 1;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomAmt = 0;
  /** Cena animada da tela inicial. */
  menu: MenuScene | null = null;

  /** Bloom moderado (só o que é muito brilhante — magia — floresce). 0 desliga. */
  setBloom(amount: number): void {
    this.bloomAmt = this.quality === 'low' ? 0 : amount;
    if (this.bloomAmt <= 0) {
      this.composer = null;
      this.bloomPass = null;
      return;
    }
    if (!this.composer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.82);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.resize();
    }
    this.bloomPass!.strength = 0.9 * this.bloomAmt;
  }

  /** Desenha a tela inicial (cena própria). */
  renderMenu(dt: number): void {
    if (!this.menu) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.menu.update(dt);
    this.renderer.render(this.menu.scene, this.menu.camera);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = q === 'high';
    this.moonLight.castShadow = q === 'high';
    this.blob.visible = q !== 'high';
    this.lantern.visible = q !== 'low';
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    this.resize();
  }

  private applyPixelRatio(): void {
    const q = this.quality;
    const pr = Math.min(window.devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.25 : 0.8) * this.renderScale * this.dynScale;
    this.renderer.setPixelRatio(pr);
  }

  /** Resolução dinâmica: muda só a escala de pixels (sem recompilar materiais). */
  setDynamicScale(s: number): void {
    if (Math.abs(s - this.dynScale) < 0.01) return;
    this.dynScale = s;
    this.applyPixelRatio();
    this.resize();
  }

  get dynamicScale(): number {
    return this.dynScale;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.menu?.resize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
  }

  shake(amount: number): void {
    this.shakeT = Math.min(1.5, this.shakeT + amount * 0.35);
  }

  /** Recebe os modelos carregados e monta o visual dos inimigos (animações assadas). */
  setAssets(a: Assets): void {
    this.assets = a;
    this.menu = new MenuScene(a);
    this.menu.resize(window.innerWidth, window.innerHeight);
    this.enemyVis.forEach((v) => v.lods.flat().forEach((b) => this.scene.remove(b.mesh)));
    this.enemyVis = [];
    this.prepared = this.prepareEnemies();
  }

  /**
   * Visual dos inimigos: poses em textura (vat.ts) e três malhas por distância. Monta um tipo por
   * vez, devolvendo o controle ao navegador entre eles; quem aparecer antes é montado na hora.
   */
  private async prepareEnemies(): Promise<void> {
    await MeshoptSimplifier.ready;
    this.lodReady = true;
    for (let t = 0; t < ENEMIES.length; t++) {
      if (this.prepareEnemy(t)) await new Promise((r) => setTimeout(r, 0));
    }
  }

  private prepareEnemy(t: number): boolean {
    if (this.enemyVis[t] || !this.assets || !this.lodReady) return false;
    const d = ENEMIES[t];
    const art = ENEMY_ART[d.id] ?? ENEMY_ART.ghoul;
    const baked = this.assets.bake(art.model, { ...art, frames: art.clip ? 8 : 1 });
    const cap = isBossLike(d) ? 8 : ENEMY_CAP;
    const lods: VatBatch[][] = [[], [], []];
    for (const g of baked.groups) {
      const tex = vatTextures(g.frames);
      const mats = [true, false].map((blend) => applyVat(bakedMaterial(g), tex, blend));
      const depth = g.glow ? null : applyVat(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tex, false);
      const idx = lodIndices(g.frames[0]);
      for (let l = 0; l < lods.length; l++) {
        const b = new VatBatch(g.frames[0], idx[l], mats[l === 0 ? 0 : 1], depth, cap);
        b.mesh.castShadow = !g.glow;
        this.scene.add(b.mesh);
        lods[l].push(b);
      }
    }
    this.enemyVis[t] = {
      frames: baked.groups[0].frames.length, cycle: baked.cycle, rate: art.animRate ?? 1, lods, glow: baked.groups.map((g) => g.glow),
      bound: Math.max(baked.height, baked.radius * 2),
    };
    return true;
  }

  // ---------------- Montagem da cena por run ----------------

  /**
   * Compila os shaders da partida ainda no carregamento (monta uma cena de mentira). O navegador só
   * compila cada um no primeiro uso, e isso prendia o primeiro quadro da partida.
   */
  async warmUp(world: World): Promise<void> {
    await this.prepared;
    this.attach(world);
    this.renderer.setRenderTarget(this.composer?.readBuffer ?? null);
    const done = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.composer?.render(0); // passes do bloom
    // se a pessoa já começou a jogar, a cena agora é a dela
    if (this.world === world) {
      this.world = null;
      this.scene.remove(this.staticGroup);
      if (this.player) this.scene.remove(this.player);
    }
    await done;
  }

  attach(world: World): void {
    this.world = world;
    this.pal = world.stageDef.palette;
    this.liquid = null;
    this.waves = [];
    this.scene.remove(this.staticGroup);
    this.staticGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !m.userData.shared) m.geometry.dispose();
    });
    this.staticGroup = new THREE.Group();
    this.scene.add(this.staticGroup);
    this.chests = [];
    this.shrines = [];
    this.sites = [];
    this.lairs = [];
    this.portalView = null;
    this.altarViews = [];
    this.altarSrc = null;
    this.buildTerrain(world.terrain);
    this.staticInst = [];
    this.staticGroup.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) this.staticInst.push(new StaticInstances(o as THREE.InstancedMesh));
    });
    if (this.player) this.scene.remove(this.player);
    this.hero = makeHero(this.assets!, world.player.char.id);
    const clipLook = HERO_LOOKS[world.player.char.id]?.clips;
    if (this.hero.clips) this.hero.mixer.stopAllAction();
    this.heroAnim = this.hero.clips && clipLook ? new ClipHeroAnimator(this.hero.mixer, this.hero.clips, clipLook) : new HeroAnimator(this.hero.actions);
    if (this.dribble) this.scene.remove(this.dribble.ball);
    this.dribble = null;
    if (HERO_LOOKS[world.player.char.id]?.dribble) {
      const terrain = world.terrain;
      this.dribble = new Dribble((x, z) => terrain.height(x, z));
      this.scene.add(this.dribble.ball);
    }
    this.player = this.hero.root;
    this.player.rotation.order = 'YXZ'; // giro do herói, depois inclinação (frente) e curva (lado)
    this.scene.add(this.player);
    this.yaw = 0;
    this.camTarget.set(world.player.x, world.player.y + 1.5, world.player.z);
    this.setQuality(this.quality);
  }

  private buildTerrain(t: Terrain): void {
    const a = this.assets!;
    // Terreno em blocos: o Three descarta os que estão fora da câmera, e os além da névoa somem
    // em updateTerrainCull. As normais vêm do mapa de altura, então não há emenda entre blocos.
    const tiles = TERRAIN_TILES;
    const tileSize = (MAP_HALF * 2) / tiles;
    const tileSeg = TERRAIN_SEG / tiles;
    const c = new THREE.Color();
    // Tons por bioma (multiplicam a textura): leves, a textura faz o detalhe.
    const abyss = t.abyss;
    const BIOME: Record<string, THREE.Color> = abyss
      ? { cemetery: new THREE.Color(0.75, 0.55, 0.5), forest: new THREE.Color(0.6, 0.42, 0.36), swamp: new THREE.Color(0.55, 0.3, 0.22), ruins: new THREE.Color(0.62, 0.5, 0.5) }
      : { cemetery: new THREE.Color(0.78, 0.82, 0.72), forest: new THREE.Color(0.8, 0.72, 0.6), swamp: new THREE.Color(0.62, 0.78, 0.62), ruins: new THREE.Color(0.82, 0.78, 0.8) };
    const edge = new THREE.Color(0.35, 0.22, 0.24);
    const mat = makeTerrainMaterial(a, abyss);
    this.terrainTiles = [];
    for (let tz = 0; tz < tiles; tz++) {
      for (let tx = 0; tx < tiles; tx++) {
        const ox = -MAP_HALF + (tx + 0.5) * tileSize;
        const oz = -MAP_HALF + (tz + 0.5) * tileSize;
        const geo = new THREE.PlaneGeometry(tileSize, tileSize, tileSeg, tileSeg).rotateX(-Math.PI / 2).translate(ox, 0, oz);
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const nrm = geo.attributes.normal as THREE.BufferAttribute;
        const colors = new Float32Array(pos.count * 3);
        const splat = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const h = t.height(x, z);
          pos.setY(i, h);
          const gx = t.gradX(x, z);
          const gz = t.gradZ(x, z);
          const nl = Math.hypot(gx, 1, gz);
          nrm.setXYZ(i, -gx / nl, 1 / nl, -gz / nl);
          const slope = Math.hypot(gx, gz);
          const biome = t.biomeAt(x, z);
          c.copy(BIOME[biome]);
          const border = Math.max(Math.abs(x), Math.abs(z));
          if (border > PLAY_HALF - 10) c.lerp(edge, Math.min(1, (border - PLAY_HALF + 10) / 30));
          // índice global do vértice (o mesmo nas bordas de blocos vizinhos): sem emenda de cor
          const gi = Math.round((z + MAP_HALF) / (tileSize / tileSeg)) * (TERRAIN_SEG + 1) + Math.round((x + MAP_HALF) / (tileSize / tileSeg));
          const speck = 0.88 + ((gi * 2654435761) % 1000) / 1000 * 0.24;
          colors[i * 3] = c.r * speck;
          colors[i * 3 + 1] = c.g * speck;
          colors[i * 3 + 2] = c.b * speck;
          // splat: rocha (encostas e cumes), lama (pântano/baixadas), cinza (ruínas e manchas)
          const rock = Math.min(1, Math.max(0, (slope - 0.45) * 2.2) + Math.max(0, (h - 18) / 10));
          const mud = Math.min(1, t.swampness(x, z) * 1.3 + Math.max(0, (-2 - h) / 3));
          const blotch = Math.sin(x * 0.05 + 3) * Math.sin(z * 0.06 - 1);
          const ash = abyss ? 0.85 : Math.min(1, (biome === 'ruins' ? 0.7 : 0) + Math.max(0, (blotch - 0.6) * 2.5));
          splat[i * 3] = rock;
          splat[i * 3 + 1] = mud;
          splat[i * 3 + 2] = ash;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('splat', new THREE.BufferAttribute(splat, 3));
        geo.computeBoundingSphere();
        const ground = new THREE.Mesh(geo, mat);
        ground.receiveShadow = true;
        ground.renderOrder = -20;
        this.staticGroup.add(ground);
        this.terrainTiles.push(ground);
      }
    }

    // Ato I: água parada do pântano (reflete a lua). Ato II: rios de lava que brilham no escuro.
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2).rotateX(-Math.PI / 2),
      abyss
        ? lavaMaterial(a)
        : new THREE.MeshPhongMaterial({ color: 0x0c1c14, specular: 0x6a7a90, shininess: 60, transparent: true, opacity: 0.82, depthWrite: false }),
    );
    water.position.y = LIQUID_Y;
    this.liquid = water;
    this.staticGroup.add(water);

    this.buildObstacles(t);
    this.buildDecor(t);

    for (const sh of t.shrines) {
      const m = shrineModel(SHRINE_COLORS[sh.kind]);
      m.group.position.set(sh.x, t.height(sh.x, sh.z), sh.z);
      this.staticGroup.add(m.group);
      this.shrines.push({ ...m, used: false });
    }
    for (const st of t.sites) {
      if (st.kind === 'campfire') {
        const m = campfireModel();
        m.group.position.set(st.x, t.height(st.x, st.z), st.z);
        this.staticGroup.add(m.group);
        this.sites.push({ group: m.group, anim: m.flame, kind: 'campfire', used: false });
      } else if (st.kind === 'merchant') {
        const g = new THREE.Group();
        const figure = this.propInstance('kk/Rogue_Hooded.glb', 2.3, 'height');
        figure.traverse((n) => {
          const mm = (n as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
          if (mm?.color) mm.color.multiply(new THREE.Color(0.38, 0.26, 0.42));
        });
        g.add(figure);
        const barrel = this.propInstance('dg/barrel_large.glb', 1.2, 'height');
        barrel.position.set(1.4, 0, 0.4);
        const banner = this.propInstance('dg/banner_patternA_red.glb', 3.2, 'height');
        banner.position.set(-1.3, 0, -0.6);
        const lamp = this.propInstance('hw/lantern_standing.gltf', 1.1, 'height');
        lamp.position.set(0.9, 0, 1.3);
        g.add(barrel, banner, lamp);
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.4, 16, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
        );
        beam.position.y = 8;
        g.add(beam);
        g.position.set(st.x, t.height(st.x, st.z), st.z);
        g.rotation.y = Math.atan2(-st.x, -st.z);
        this.staticGroup.add(g);
        this.sites.push({ group: g, anim: beam, kind: 'merchant', used: false });
      } else {
        const m = altarModel();
        m.group.position.set(st.x, t.height(st.x, st.z), st.z);
        m.group.rotation.y = Math.atan2(-st.x, -st.z);
        this.staticGroup.add(m.group);
        this.sites.push({ group: m.group, anim: m.orb, kind: 'altar', used: false });
      }
    }
    if (t.portal) {
      const g = new THREE.Group();
      g.position.set(t.portal.x, t.height(t.portal.x, t.portal.z), t.portal.z);
      g.rotation.y = Math.atan2(-t.portal.x, -t.portal.z);
      g.add(this.propInstance('hw/arch.gltf', 6.5, 'height'));
      const add = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const swirl = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), add(0xb388ff, 0.55));
      swirl.position.y = 2.7;
      const ring = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb388ff, transparent: true, opacity: 0.6, depthWrite: false }));
      ring.position.y = 0.15;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 80, 16, 1, true), add(0xb388ff, 0.16));
      beam.position.y = 40;
      g.add(swirl, ring, beam);
      this.staticGroup.add(g);
      this.portalView = { swirl, beam, ring };
    }
    for (const l of t.lairs) {
      const m = lairModel(LAIR_COLORS[l.villain] ?? 0xff1744);
      m.group.position.set(l.x, t.height(l.x, l.z), l.z);
      m.group.rotation.y = Math.atan2(-l.x, -l.z);
      // portão de pedra e postes com crânios
      const arch = this.propInstance('hw/arch.gltf', 4.2, 'height');
      arch.position.set(0, 0, 9);
      m.group.add(arch);
      for (let k = 0; k < 6; k++) {
        const p = this.propInstance('hw/post_skull.gltf', 3.4, 'height');
        const ang = (k / 6) * TAU + 0.3;
        p.position.set(Math.sin(ang) * 11, 0, Math.cos(ang) * 11);
        p.rotation.y = ang + Math.PI;
        m.group.add(p);
      }
      this.staticGroup.add(m.group);
      this.lairs.push({ ...m, state: 0 });
    }
    this.syncChests();
  }

  /** Cópia simples (não instanciada) de um modelo assado, para peças únicas. */
  private propInstance(path: string, size: number, fit: 'height' | 'radius'): THREE.Group {
    const baked = this.assets!.bake(path, {});
    const s = fit === 'height' ? size / Math.max(1e-3, baked.height) : size / Math.max(1e-3, baked.radius);
    const g = new THREE.Group();
    for (const grp of baked.groups) {
      const mesh = new THREE.Mesh(grp.frames[0], bakedMaterial(grp));
      mesh.userData.shared = true;
      mesh.castShadow = true;
      g.add(mesh);
    }
    g.scale.setScalar(s);
    return g;
  }

  /** Instancia um conjunto de posições para um modelo (um InstancedMesh por grupo de material). */
  private instanceModel(path: string, mats: THREE.Matrix4[], tint?: number): void {
    if (!mats.length) return;
    const baked = this.assets!.bake(path, tint ? { tint } : {});
    for (const grp of baked.groups) {
      const m = new THREE.InstancedMesh(grp.frames[0], bakedMaterial(grp), mats.length);
      m.userData.shared = true;
      m.castShadow = !grp.glow;
      m.receiveShadow = true;
      mats.forEach((mt, i) => m.setMatrixAt(i, mt));
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
      this.staticGroup.add(m);
    }
  }

  private buildObstacles(t: Terrain): void {
    const a = this.assets!;
    const byVariant = new Map<string, { art: (typeof OBSTACLE_ART)[number][number]; mats: THREE.Matrix4[] }>();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (const o of t.obstacles) {
      const variants = OBSTACLE_ART[o.kind];
      const art = variants[Math.floor(Math.abs(Math.sin(o.rot * 12.9898) * 43758.5453)) % variants.length];
      const baked = a.bake(art.model, art.tint ? { tint: art.tint } : {});
      const s = art.fit === 'height' ? o.h / Math.max(1e-3, baked.height) : (o.r * (art.k ?? 1)) / Math.max(1e-3, baked.radius);
      // lápides e árvores levemente tortas
      const tilt = o.kind === OB_GRAVE || o.kind === 1 ? 0.1 : 0;
      e.set(Math.sin(o.rot * 3) * tilt, o.rot, Math.cos(o.rot * 5) * tilt);
      q.setFromEuler(e);
      const mt = new THREE.Matrix4().compose(new THREE.Vector3(o.x, t.height(o.x, o.z) - 0.08, o.z), q, new THREE.Vector3(s, s, s));
      const key = art.model + (art.tint ?? '');
      let entry = byVariant.get(key);
      if (!entry) byVariant.set(key, (entry = { art, mats: [] }));
      entry.mats.push(mt);
    }
    for (const { art, mats } of byVariant.values()) this.instanceModel(art.model, mats, art.tint);
  }

  /** Decoração: grama seca, cogumelos, abóboras acesas, velas, ossos, lanternas, cercas e ruínas. */
  private buildDecor(t: Terrain): void {
    const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const at = (x: number, z: number, s: number, rot = Math.random() * TAU) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, t.height(x, z), z), q.setFromAxisAngle(up, rot).clone(), new THREE.Vector3(s, s, s));
    const randPos = () => [rnd(-PLAY_HALF, PLAY_HALF), rnd(-PLAY_HALF, PLAY_HALF)] as const;
    const flat = (x: number, z: number) => t.slopeAt(x, z) < 0.5;
    const glows: { x: number; y: number; z: number; s: number; c: number }[] = [];

    // grama seca (instanciada, primitiva — muito numerosa)
    const tuftGeo = new THREE.ConeGeometry(0.06, 0.45, 3).translate(0, 0.22, 0);
    const tuftMax = byArea(9000);
    const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshLambertMaterial({ color: 0x3a3a22 }), tuftMax);
    let nt = 0;
    for (let i = 0; i < tuftMax * 1.4 && nt < tuftMax; i++) {
      const [x, z] = randPos();
      if (!flat(x, z) || t.swampness(x, z) > 0.6) continue;
      tufts.setMatrixAt(nt++, at(x, z, rnd(0.6, 1.6)));
    }
    tufts.count = nt;
    this.staticGroup.add(tufts);

    // cogumelos luminosos (pântano e floresta)
    const mushGeo = new THREE.ConeGeometry(0.22, 0.25, 6).translate(0, 0.15, 0);
    const abyss = t.abyss;
    const mushMax = byArea(1200);
    const mush = new THREE.InstancedMesh(mushGeo, new THREE.MeshBasicMaterial({ color: abyss ? 0xff6d00 : 0x64ffda }), mushMax);
    let nm = 0;
    for (let i = 0; i < mushMax * 3.4 && nm < mushMax; i++) {
      const [x, z] = randPos();
      const b = t.biomeAt(x, z);
      if (b !== 'swamp' && b !== 'forest') continue;
      mush.setMatrixAt(nm++, at(x, z, rnd(0.7, 1.6)));
    }
    mush.count = nm;
    this.staticGroup.add(mush);

    const scatterModels = (paths: readonly string[], nFull: number, accept: (x: number, z: number) => boolean, scale: [number, number], glow?: (x: number, z: number, s: number) => void) => {
      const n = byArea(nFull);
      const buckets = paths.map(() => [] as THREE.Matrix4[]);
      for (let i = 0, placed = 0; i < n * 6 && placed < n; i++) {
        const [x, z] = randPos();
        if (!flat(x, z) || !accept(x, z)) continue;
        const s = rnd(scale[0], scale[1]);
        buckets[placed % paths.length].push(at(x, z, s));
        glow?.(x, z, s);
        placed++;
      }
      paths.forEach((p, k) => this.instanceModel(p, buckets[k]));
    };

    // abóboras acesas no cemitério
    if (!abyss) scatterModels(DECOR_ART.pumpkins, 160, (x, z) => t.biomeAt(x, z) === 'cemetery', [0.9, 1.4], (x, z, s) => {
      if (Math.random() < 0.7) glows.push({ x, y: t.height(x, z) + 0.4 * s, z, s: 0.22 * s, c: 0xff8a1a });
    });
    // ossos e crânios por toda parte
    scatterModels(DECOR_ART.bones, 700, () => true, [0.9, 1.5]);
    // ruínas espalhadas (barris, escudos quebrados, estandartes, bancos, caixões)
    scatterModels(DECOR_ART.ruins, 140, (x, z) => t.biomeAt(x, z) !== 'swamp', [0.9, 1.3]);
    // lanternas de pé (com brilho)
    if (abyss) scatterModels(['dg/torch_lit.glb'], 140, () => true, [1.6, 2.2], (x, z, s) => glows.push({ x, y: t.height(x, z) + 1.0 * s, z, s: 0.5, c: 0xff7a1a }));
    else scatterModels(DECOR_ART.lanterns, 90, () => true, [1.0, 1.3], (x, z, s) => glows.push({ x, y: t.height(x, z) + 0.75 * s, z, s: 0.32, c: 0xffc46b }));

    // velas e cercas em volta das lápides e criptas
    const candles: THREE.Matrix4[][] = DECOR_ART.candles.map(() => []);
    const fences: THREE.Matrix4[][] = DECOR_ART.fences.map(() => []);
    let ci = 0;
    for (const o of t.obstacles) {
      if (o.kind === OB_GRAVE && Math.random() < 0.35) {
        const x = o.x + Math.sin(o.rot) * 1.0;
        const z = o.z + Math.cos(o.rot) * 1.0;
        candles[ci++ % candles.length].push(at(x, z, 1));
        glows.push({ x, y: t.height(x, z) + 0.45, z, s: 0.16, c: 0xffb74d });
      } else if (o.kind === 4) {
        // cerca de ferro ao redor das criptas
        const R = o.r + 3;
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * TAU + o.rot;
          if (k === 0) continue; // portão aberto
          const x = o.x + Math.sin(ang) * R;
          const z = o.z + Math.cos(ang) * R;
          fences[k % 2 === 0 ? 0 : (k % 3 === 0 ? 1 : 0)].push(at(x, z, 0.9, ang + Math.PI / 2));
        }
      }
    }
    DECOR_ART.candles.forEach((p, k) => this.instanceModel(p, candles[k]));
    DECOR_ART.fences.forEach((p, k) => this.instanceModel(p, fences[k]));

    // estátuas e colunas tombadas, com entulho em volta (ruínas da catedral)
    const statues: THREE.Matrix4[] = [];
    const pillars: THREE.Matrix4[] = [];
    const rubble: THREE.Matrix4[] = [];
    for (let i = 0, n = 0; i < 800 && n < byArea(70); i++) {
      const [x, z] = randPos();
      if (!flat(x, z) || t.biomeAt(x, z) === 'swamp') continue;
      const s = rnd(1.1, 1.7);
      const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.35, 0.35), rnd(0, TAU), rnd(-0.35, 0.35)));
      (n % 2 ? pillars : statues).push(new THREE.Matrix4().compose(new THREE.Vector3(x, t.height(x, z) - 0.25, z), tilt, new THREE.Vector3(s, s, s)));
      rubble.push(at(x + rnd(-1.6, 1.6), z + rnd(-1.6, 1.6), rnd(0.45, 0.85)));
      n++;
    }
    this.instanceModel('dg/pillar_decorated.glb', statues, 0x9a948c);
    this.instanceModel('hw/pillar.gltf', pillars);
    this.instanceModel('dg/rubble_large.glb', rubble);
    // altares de velas e crânios com vela
    scatterModels(['hw/shrine_candles.gltf', 'hw/plaque_candles.gltf', 'hw/skull_candle.gltf'], abyss ? 40 : 90, (x, z) => t.biomeAt(x, z) !== 'swamp', [1, 1.3],
      (x, z, s) => glows.push({ x, y: t.height(x, z) + 0.6 * s, z, s: 0.25, c: 0xffb74d }));
    // postes de caveira com correntes penduradas (e poleiro de corvos)
    const posts: THREE.Matrix4[] = [];
    const chainMats: THREE.Matrix4[] = [];
    const perches: { x: number; y: number; z: number }[] = [];
    const postH = new THREE.Box3().setFromObject(this.assets!.get('hw/post_skull.gltf').scene).max.y;
    for (let i = 0, n = 0; i < 600 && n < byArea(60); i++) {
      const [x, z] = randPos();
      if (!flat(x, z)) continue;
      const s = rnd(1.1, 1.5);
      const rot = rnd(0, TAU);
      const y = t.height(x, z);
      posts.push(at(x, z, s, rot));
      const top = y + postH * s * 0.82;
      for (let k = 0; k < 2; k++) {
        const side = k ? -1 : 1;
        const cx = x + Math.sin(rot + side * 1.2) * 0.35 * s;
        const cz = z + Math.cos(rot + side * 1.2) * 0.35 * s;
        chainMats.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, top, cz), new THREE.Quaternion().setFromAxisAngle(up, rnd(0, TAU)), new THREE.Vector3(1, rnd(0.7, 1.2), 1)));
      }
      perches.push({ x, y: y + postH * s + 0.05, z });
      n++;
    }
    this.instanceModel('hw/post_skull.gltf', posts);
    if (chainMats.length) {
      const chain = new THREE.InstancedMesh(chainGeometry(), addRimLight(new THREE.MeshLambertMaterial({ color: 0x46434c }), 0x8fa3d9, 0.35), chainMats.length);
      chainMats.forEach((m, k) => chain.setMatrixAt(k, m));
      chain.castShadow = true;
      this.staticGroup.add(chain);
    }
    // corvos: nos postes e nas lápides
    for (const o of t.obstacles) if (o.kind === OB_GRAVE && perches.length < 90 && Math.random() < 0.12) perches.push({ x: o.x, y: t.height(o.x, o.z) + 1.25, z: o.z });
    this.ravens.setPerches(perches);

    // brilhos aditivos (chamas de vela, abóboras, lanternas)
    if (glows.length) {
      const gm = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1, 8, 6),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }),
        glows.length,
      );
      const col = new THREE.Color();
      glows.forEach((g, i) => {
        gm.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(g.x, g.y, g.z), new THREE.Quaternion(), new THREE.Vector3(g.s, g.s, g.s)));
        gm.setColorAt(i, col.setHex(g.c));
      });
      this.staticGroup.add(gm);
    }
  }

  private syncChests(): void {
    const w = this.world!;
    const t = w.terrain;
    while (this.chests.length < t.chests.length) {
      const c = t.chests[this.chests.length];
      const look = CHEST_LOOK[c.kind];
      const src = this.assets!.get(look.model).scene;
      const model = src.clone(true);
      let lid: THREE.Object3D | null = null;
      const tint = new THREE.Color(look.tint);
      model.traverse((n) => {
        if (/lid/i.test(n.name)) lid = n;
        const mesh = n as THREE.Mesh;
        if (mesh.isMesh) {
          const m = (mesh.material as THREE.MeshStandardMaterial).clone();
          m.color.multiply(tint);
          mesh.material = m;
          mesh.castShadow = true;
        }
      });
      const box = new THREE.Box3().setFromObject(model);
      const s = 1.45 / Math.max(1e-3, box.max.x - box.min.x);
      model.scale.setScalar(s);
      model.position.y = -box.min.y * s;
      const group = new THREE.Group();
      group.add(model);
      const glow = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.1, c.kind === 'gold' ? 14 : 7, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: look.beam, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
      );
      glow.position.y = c.kind === 'gold' ? 7 : 3.5;
      group.add(glow);
      group.position.set(c.x, t.height(c.x, c.z), c.z);
      group.rotation.y = Math.random() * TAU;
      this.staticGroup.add(group);
      this.chests.push({ group, lid, glow, opened: false, lidT: 0 });
    }
  }


  // ---------------- Câmera ----------------

  /** Vetor "para frente" no chão, a partir da câmera. */
  forward(): [number, number] {
    return [-Math.sin(this.yaw), -Math.cos(this.yaw)];
  }

  rotate(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = Math.max(0.08, Math.min(1.25, this.pitch + dy));
  }

  zoom(delta: number): void {
    this.dist = Math.max(7, Math.min(26, this.dist * (1 + delta)));
  }

  /** Projeta um ponto do mundo para pixels da tela; z>1 = atrás da câmera. */
  project(x: number, y: number, z: number, out: { x: number; y: number; behind: boolean }): void {
    this.tmpV.set(x, y, z).project(this.camera);
    out.behind = this.tmpV.z > 1;
    out.x = (this.tmpV.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-this.tmpV.y * 0.5 + 0.5) * window.innerHeight;
  }

  // ---------------- Frame ----------------

  private atmosphere(w: World | null, dt: number): void {
    const k = 1 - Math.exp(-1.5 * Math.max(dt, 0.016));
    this.blood += ((w && w.bloodMoon > 0 ? 1 : 0) - this.blood) * k;
    this.fogK += ((w && w.fogT > 0 ? 1 : 0) - this.fogK) * k;
    const P = this.pal;
    const bg = this.scene.background as THREE.Color;
    bg.setHex(P.sky).lerp(this.tc1.setHex(P.skyEvent), this.blood);
    this.fog.color.copy(bg);
    this.renderer.setClearColor(bg);
    this.fog.near = lerp(P.fogNear, 8, this.fogK);
    this.fog.far = lerp(P.fogFar, 48, this.fogK);
    const red = this.tc2.setRGB(0.85, 0.08, 0.06);
    (this.moon.material as THREE.MeshBasicMaterial).color.setHex(P.moonDisc).lerp(red, this.blood);
    this.hemi.color.setHex(P.hemiSky).lerp(this.tc1.setRGB(0.46, 0.16, 0.18), this.blood);
    this.hemi.groundColor.setHex(P.hemiGround);
    this.moonLight.color.setHex(P.moon).lerp(this.tc1.setRGB(0.8, 0.22, 0.2), this.blood);
    // lava pulsa
    if (this.liquid && (this.liquid.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      const pulse = 0.8 + Math.sin(this.time * 1.7) * 0.12 + Math.sin(this.time * 4.3) * 0.05;
      (this.liquid.material as THREE.MeshBasicMaterial).color.setRGB(pulse, pulse, pulse);
      const map = (this.liquid.material as THREE.MeshBasicMaterial).map;
      if (map) map.offset.set(Math.sin(this.time * 0.05) * 0.3, this.time * 0.004);
    }
  }

  /** Onda de choque expandindo no chão (level up, explosões grandes). */
  shockwave(x: number, y: number, z: number, color: number): void {
    if (this.waves.length > 8) this.waves.shift();
    this.waves.push({ x, y, z, t: 0, c: color });
  }

  render(alpha: number, dt: number): void {
    const w = this.world;
    this.time += dt;
    this.atmosphere(w, dt);
    this.sky.visible = !!w;
    if (!w) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const p = w.player;
    const px = lerp(p.px, p.x, alpha);
    const py = lerp(p.py, p.y, alpha);
    const pz = lerp(p.pz, p.z, alpha);

    // Câmera orbital suave + tremor. O vertical segue mais devagar (o pulo sobe na tela)
    // e afunda um pouco no pouso.
    const k = 1 - Math.exp(-CAMERA.followXZ * dt);
    const ky = 1 - Math.exp(-CAMERA.followY * dt);
    let dip = 0;
    if (p.onGround && p.groundT < CAMERA.landDipTime) {
      dip = Math.sin((Math.PI * p.groundT) / CAMERA.landDipTime) * Math.min(CAMERA.landDipMax, -p.landVy * CAMERA.landDip);
    }
    this.camTarget.x += (px - this.camTarget.x) * k;
    this.camTarget.y += (py + 1.6 - dip - this.camTarget.y) * ky;
    this.camTarget.z += (pz - this.camTarget.z) * k;
    // FOV abre com a velocidade
    const over = p.speed2d / p.stats.get('moveSpeed') - 1;
    const fov = CAMERA.fovBase + Math.min(CAMERA.fovMaxExtra, Math.max(0, over) * CAMERA.fovPerSpeed);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-CAMERA.fovLerp * dt));
      this.camera.updateProjectionMatrix();
    }
    const cp = Math.cos(this.pitch);
    let cx = this.camTarget.x + Math.sin(this.yaw) * cp * this.dist;
    let cy = this.camTarget.y + Math.sin(this.pitch) * this.dist;
    let cz = this.camTarget.z + Math.cos(this.yaw) * cp * this.dist;
    const ground = w.terrain.height(cx, cz) + 1;
    if (cy < ground) cy = ground;
    this.shakeT = Math.max(0, this.shakeT - dt * 2.5);
    const sh = this.shakeT * this.shakeT * this.shakeScale * 0.6;
    if (sh > 0) {
      cx += (Math.random() - 0.5) * sh;
      cy += (Math.random() - 0.5) * sh;
      cz += (Math.random() - 0.5) * sh;
    }
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.camTarget);
    this.updateCulling(cx, cz, px, pz);
    this.sky.position.set(cx, 0, cz);

    this.moonLight.position.set(px - 30, py + 55, pz - 40);
    this.moonLight.target.position.set(px, py, pz);
    const flick = 1 + Math.sin(this.time * 13) * 0.04 + Math.sin(this.time * 7.3) * 0.05;
    // lote 1: a lanterna fica acima da cabeça (na altura antiga ela cairia dentro do modelo e estouraria)
    const lampUp = this.hero?.clips ? 2.4 : 0;
    this.lantern.position.set(px, py + 2.2 + lampUp, pz);
    this.lantern.intensity = (lampUp ? 40 : 22) * flick * (w.abilityFlash > 0 ? 1 + w.abilityFlash * 3 : 1);

    // Jogador.
    const pl = this.player!;
    pl.position.set(px, py, pz);
    pl.rotation.y = p.facing;
    if (this.hero && this.heroAnim) {
      // máquina de estados (heroAnimator.ts): estado, mistura dos clipes e pose procedural
      const an = this.heroAnim;
      an.update(dt, {
        onGround: p.onGround,
        vy: p.vy,
        speed: p.speed2d,
        runSpeed: p.stats.get('moveSpeed'),
        jumpV: JUMP_VELOCITY,
        facing: p.facing,
        dashing: p.dashT > 0,
        sliding: p.sliding,
        casting: w.abilityFlash > 0.3,
        dead: w.state === 'dead',
        victory: w.state === 'victory',
        attackSeq: w.attackSeq, attackAng: w.attackAng, attackCd: w.attackCd, castSeq: w.castSeq, blockSeq: w.blockSeq,
        hurt: p.hurtFlash, ability: p.char.ability.id,
      });
      if (an instanceof ClipHeroAnimator) pl.rotation.y = p.facing + an.yaw;
      else this.hero.mixer.update(dt);
      pl.rotation.x = an.pose.pitch;
      pl.rotation.z = an.pose.roll;
      pl.scale.set(an.pose.scaleXZ, an.pose.scaleY, an.pose.scaleXZ);
      this.dribble?.update(dt, {
        x: px, y: py, z: pz, facing: p.facing, speed: p.speed2d, onGround: p.onGround,
        phase: an.stridePhase, moving: an.state === 'locomotion' || an.state === 'land',
      });
    }
    pl.visible = !(p.iframes > 0 && p.hurtFlash > 0 && Math.floor(this.time * 30) % 2 === 0);
    this.blob.position.set(px, w.terrain.height(px, pz) + 0.06, pz);

    this.vfx.begin(this.time, this.fog);
    this.drawEnemies(w, alpha);
    this.drawProjectiles(w, alpha);
    this.drawPickups(w, alpha);
    this.drawWaves(dt);
    this.drawAmbient(w, dt, px, py, pz);
    this.drawAreas(w);
    this.drawWeapons(w, px, py, pz);
    this.drawProps(w);
    this.ravens.update(dt, this.time, px, pz);

    this.vfx.end(dt);
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  /**
   * Descarte do quadro: frustum da câmera (também usado pelos inimigos), blocos de terreno além do
   * fim da névoa e instâncias estáticas fora da visão.
   */
  private updateCulling(cx: number, cz: number, px: number, pz: number): void {
    const cam = this.camera;
    cam.updateMatrixWorld();
    this.projView.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    const reach = FOG_FAR + ((MAP_HALF * 2) / TERRAIN_TILES) * 0.75;
    const r2 = reach * reach;
    for (const tile of this.terrainTiles) {
      const c = tile.geometry.boundingSphere!.center;
      tile.visible = (c.x - cx) * (c.x - cx) + (c.z - cz) * (c.z - cz) < r2;
    }
    const keepNear = this.renderer.shadowMap.enabled ? SHADOW_KEEP_NEAR : 0;
    for (const si of this.staticInst) si.cull(this.frustum, cx, cz, FOG_FAR + 5, px, pz, keepNear);
  }

  private drawEnemies(w: World, alpha: number): void {
    const e = w.enemies;
    this.enemyVis.forEach((v) => { for (const l of v.lods) for (const b of l) b.begin(); });
    this.eliteRings.begin();
    // Descarte por visão: só entra na fila quem está no campo da câmera e antes do fim da névoa.
    // Com sombras, a margem cresce para quem está fora da tela ainda projetar sombra nela.
    const cam = this.camera;
    const margin = this.renderer.shadowMap.enabled ? 6 : 0.5;
    const camX = cam.position.x;
    const camY = cam.position.y;
    const camZ = cam.position.z;
    const far2 = (FOG_FAR + 10) * (FOG_FAR + 10);
    const [near, mid] = ENEMY_LOD_DIST[this.quality];
    const near2 = near * near;
    const mid2 = mid * mid;
    const sph = this.cullSphere;
    for (let i = 0; i < e.s.count; i++) {
      if (!e.s.alive[i]) continue;
      const t = e.type[i];
      const x = lerp(e.px[i], e.x[i], alpha);
      const y = lerp(e.py[i], e.y[i], alpha);
      const z = lerp(e.pz[i], e.z[i], alpha);
      const s = e.scale[i];
      if (!this.enemyVis[t]) this.prepareEnemy(t);
      const vis = this.enemyVis[t];
      const d2 = (x - camX) * (x - camX) + (y - camY) * (y - camY) + (z - camZ) * (z - camZ);
      if (d2 > far2) continue;
      if (vis) {
        const r = vis.bound * s * 0.6 + margin;
        sph.center.set(x, y + vis.bound * s * 0.5, z);
        sph.radius = r;
        if (!this.frustum.intersectsSphere(sph)) continue;
      }
      let r = 1;
      let g = 1;
      let bl = 1;
      if (e.flash[i] > 0) {
        r = g = bl = 3.2;
      } else {
        if (e.elite[i]) {
          r = 1.5; g = 1.2; bl = 0.6;
        }
        if (e.burnT[i] > 0) {
          r *= 1.5; g *= 0.85; bl *= 0.6;
        }
        if (e.slowT[i] > 0) {
          r *= 0.7; g *= 0.95; bl *= 1.6;
        }
      }
      if (vis) {
        const batches = vis.lods[d2 < near2 ? 0 : d2 < mid2 ? 1 : 2];
        // pose da animação: fase própria + tempo; inimigos lentos (lentidão) animam mais devagar
        const k = (1 - e.slowAmt[i] * 0.7) * vis.rate;
        const f = ((this.time * k) / vis.cycle + e.phase[i] / TAU) % 1;
        const breathe = vis.frames === 1 ? 1 + Math.sin(this.time * 6 + e.phase[i]) * 0.04 : 1;
        for (let gi = 0; gi < batches.length; gi++) {
          const b = batches[gi];
          let ok: boolean;
          if (vis.glow[gi]) {
            const pulse = 1.2 + Math.sin(this.time * 6 + e.phase[i]) * 0.3;
            ok = b.push(x, y, z, e.facing[i], s, s * breathe, s, pulse, pulse, pulse);
          } else ok = b.push(x, y, z, e.facing[i], s, s * breathe, s, r, g, bl);
          if (ok) b.setPhase(f);
        }
      }
      if (e.elite[i]) {
        const rr = e.radius[i] * 1.6;
        this.eliteRings.push(x, w.terrain.height(x, z) + 0.1, z, this.time, rr, 1, rr, 1, 0.2, 0.15);
      }
    }
    this.enemyVis.forEach((v) => { for (const l of v.lods) for (const b of l) b.end(); });
    this.eliteRings.end();
  }

  /** Projéteis em 3D do lote 1 (pão, bola, ovelha): lotes criados com os modelos carregados. */
  private projModel(art: number): InstanceBatch | null {
    const f = art === VFX.BREAD ? 'pao' : art === VFX.BALL ? 'bola' : art === VFX.SHEEP ? 'ovelha' : null;
    if (!f || !this.assets) return null;
    let bs = this.projModels.get(art);
    if (!bs) {
      const bk = this.assets.bake(`lote1/${f}.glb`, { scale: 1, center: true });
      bs = bk.groups.map((g) => new InstanceBatch(g.frames[0], bakedMaterial(g), 256));
      for (const b of bs) this.scene.add(b.mesh);
      this.projModels.set(art, bs);
    }
    return bs[0];
  }
  private readonly projModels = new Map<number, InstanceBatch[]>();
  private readonly projM = new THREE.Matrix4();
  private readonly projE = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly projQ = new THREE.Quaternion();
  private readonly projP = new THREE.Vector3();
  private readonly projS = new THREE.Vector3();

  private drawProjectiles(w: World, alpha: number): void {
    const pr = w.proj;
    const weapons = w.player.weapons;
    for (const bs of this.projModels.values()) for (const b of bs) b.begin();
    for (let i = 0; i < pr.s.count; i++) {
      if (!pr.s.alive[i]) continue;
      const x = lerp(pr.px[i], pr.x[i], alpha);
      const y = lerp(pr.py[i], pr.y[i], alpha);
      const z = lerp(pr.pz[i], pr.z[i], alpha);
      let art = pr.art[i];
      if (!art) {
        if (pr.owner[i] === 1) art = VFX.HOSTILE;
        else {
          const slot = pr.slot[i];
          if (slot >= 0 && slot < weapons.length) art = WEAPON_VFX[weapons[slot].def.id] ?? 0;
          if (!art && pr.visual[i] === 1) art = VFX.DISC;
        }
      }
      this.vfx.projectile(art, i, x, y, z, pr.vx[i], pr.vz[i], pr.radius[i], pr.color[i], pr.owner[i]);
      if (this.projModel(art)) {
        const rs = pr.radius[i];
        const yaw = Math.atan2(pr.vx[i], pr.vz[i]);
        const hop = Math.sin(pr.t[i] * 9);
        if (art === VFX.BREAD) this.projE.set(0, this.time * 20 + i, 0);
        else this.projE.set(art === VFX.BALL ? pr.t[i] * 26 : hop * 0.4, yaw, 0);
        this.projP.set(x, art === VFX.SHEEP ? y - 0.3 + Math.abs(hop) * 0.8 : y, z);
        this.projM.compose(this.projP, this.projQ.setFromEuler(this.projE), this.projS.setScalar(rs * (art === VFX.BREAD ? 2.3 : art === VFX.BALL ? 1.2 : 1.7)));
        for (const b of this.projModels.get(art)!) b.pushMatrix(this.projM);
      }
    }
    for (const bs of this.projModels.values()) for (const b of bs) b.end();
  }

  private drawPickups(w: World, alpha: number): void {
    const gp = w.pickups;
    this.gems.begin();
    this.coins.begin();
    for (let i = 0; i < gp.s.count; i++) {
      if (!gp.s.alive[i]) continue;
      const x = lerp(gp.px[i], gp.x[i], alpha);
      const y = lerp(gp.py[i], gp.y[i], alpha) + Math.sin(this.time * 4 + i) * 0.12;
      const z = lerp(gp.pz[i], gp.z[i], alpha);
      const rot = this.time * 2.5 + i;
      const type = gp.type[i];
      // fora da visão ou depois da névoa não entra na fila
      const cdx = x - this.camera.position.x;
      const cdz = z - this.camera.position.z;
      if (cdx * cdx + cdz * cdz > FOG_FAR * FOG_FAR) continue;
      this.cullSphere.center.set(x, y, z);
      this.cullSphere.radius = type === PU_XP || type === PU_GOLD ? 3 : 7;
      if (!this.frustum.intersectsSphere(this.cullSphere)) continue;
      // rastro quando o ímã puxa (gemas e moedas)
      if (gp.attract[i] && gp.vel[i] > 6) {
        const dx = gp.x[i] - gp.px[i];
        const dz = gp.z[i] - gp.pz[i];
        const len = Math.min(2.4, Math.hypot(dx, dz) * 4 + 0.3);
        const col = type === PU_GOLD ? 0xffc94a : type === PU_XP ? 0x5ff0ff : 0xff4d6d;
        this.vfx.add.axis(CELL.SPARK, x - dx * len * 0.3, y, z - dz * len * 0.3, 0.3, len * 1.6, dx, 0, dz, col, 0.7, 1.2);
      }
      if (type === PU_GOLD) {
        // moeda gira e quica ao cair (amortecido pela idade)
        const bounce = Math.abs(Math.sin(gp.age[i] * 9)) * 0.7 * Math.exp(-gp.age[i] * 2.5);
        // moeda de ouro girando; valores altos viram uma pilha de 3 moedas
        const gv = gp.value[i];
        const cs = gv >= 25 ? 1.35 : gv >= 5 ? 1.15 : 0.95;
        const spin = this.time * 4 + i;
        this.coins.push(x, y + bounce, z, spin, cs, cs, cs, 1, 0.78, 0.26);
        if (gv >= 25) {
          this.coins.push(x + 0.25, y + bounce - 0.15, z + 0.1, spin + 1.3, cs * 0.85, cs * 0.85, cs * 0.85, 0.95, 0.72, 0.22);
          this.coins.push(x - 0.22, y + bounce - 0.12, z - 0.12, spin + 2.4, cs * 0.85, cs * 0.85, cs * 0.85, 0.95, 0.72, 0.22);
        }
        this.vfx.goldGlint(x, y + bounce, z, i);
        continue;
      }
      if (type === PU_HEART) {
        this.vfx.heart(x, y, z, w.terrain.height(x, z), i);
        continue;
      }
      if (type === PU_MAGNET) {
        this.vfx.magnet(x, y, z, w.terrain.height(x, z));
        continue;
      }
      // almas (XP): cristal azul-gelo (pequena), verde-espectral (média), carmesim com espírito (grande)
      let col = 0x5ff0ff, s = 1;
      const v = gp.value[i];
      if (v >= 25) { col = 0xff2a55; s = 1.6; }
      else if (v >= 5) { col = 0x7dff6a; s = 1.25; }
      if (v >= 100) s = 2.2;
      const [r, g, b] = hexToRgb(col);
      this.gems.push(x, y, z, rot, s * 0.8, s, s * 0.8, r, g, b);
      this.vfx.xpGem(x, y, z, s, col, v >= 25, i);
    }
    this.gems.end();
    this.coins.end();
  }

  private drawAreas(w: World): void {
    const a = w.areas;
    const weapons = w.player.weapons;
    const v = this.areaView;
    for (let i = 0; i < a.s.count; i++) {
      if (!a.s.alive[i]) continue;
      let art = a.art[i];
      if (!art) {
        const slot = a.slot[i];
        if (slot >= 0 && slot < weapons.length) art = WEAPON_VFX[weapons[slot].def.id] ?? 0;
      }
      v.kind = a.kind[i]; v.art = art; v.idx = i;
      v.x = a.x[i]; v.y = a.y[i]; v.z = a.z[i]; v.r = a.r[i];
      v.life = a.life[i]; v.maxLife = a.maxLife[i]; v.delay = a.delay[i]; v.maxDelay = a.maxDelay[i];
      v.color = a.color[i];
      this.vfx.area(v);
    }
  }

  private drawWeapons(w: World, px: number, py: number, pz: number): void {
    const gy = w.terrain.height(px, pz) + 0.15;
    if (w.wallT > 0) this.vfx.wall(px, py, pz, gy, w.wallT);
    if (w.relic === 'cursed_doll') this.vfx.doll(px, py, pz);
    if (w.pepT > 0) this.vfx.pep(px, py, pz, gy, w.pepT);
    for (const inst of w.player.weapons) {
      const st = inst.st;
      const evolved = !!inst.def.evolved;
      if (inst.def.kind === 'orbit') {
        const n = Math.max(1, st.amount);
        const R = orbitRadius(st);
        for (let k = 0; k < n; k++) {
          const a = inst.angle + (k * TAU) / n;
          this.vfx.orbitBlade(px + Math.sin(a) * R, py + 1, pz + Math.cos(a) * R, a, st.area, inst.def.color, evolved);
        }
      } else if (inst.def.kind === 'aura') {
        this.vfx.aura(px, gy, pz, auraRadius(st), inst.def.color, evolved);
      } else if (inst.def.kind === 'laser' && inst.active > 0) {
        const n = Math.max(1, st.amount);
        const len = laserLength(st);
        const wid = 0.55 * Math.sqrt(st.area) * (0.85 + Math.sin(this.time * 30) * 0.15);
        for (let k = 0; k < n; k++) this.vfx.laser(px, py + 1.1, pz, inst.angle + (k * TAU) / n, len, wid, inst.def.color);
      }
    }
  }

  private drawProps(w: World): void {
    this.syncChests();
    const t = w.terrain;
    for (let i = 0; i < this.chests.length; i++) {
      const c = t.chests[i];
      const m = this.chests[i];
      if (c.opened && !m.opened) {
        m.opened = true;
        m.glow.visible = false;
        // o mímico vira inimigo: some o "baú"
        if (c.kind === 'mimic') m.group.visible = false;
      }
      // tampa abre com uma leve sobrecarga (overshoot) e assenta
      if (m.opened && m.lid && m.lidT < 1) {
        m.lidT = Math.min(1, m.lidT + 0.05);
        const k = m.lidT;
        m.lid.rotation.x = -1.75 * (1 - Math.pow(1 - k, 3)) - Math.sin(k * Math.PI) * 0.25;
      }
      if (!c.opened) (m.glow.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(this.time * 3 + i) * 0.06;
    }
    for (let i = 0; i < this.shrines.length; i++) {
      const s = t.shrines[i];
      const m = this.shrines[i];
      if (s.used && !m.used) {
        m.used = true;
        (m.crystal.material as THREE.MeshLambertMaterial).emissiveIntensity = 0;
        (m.crystal.material as THREE.MeshLambertMaterial).color.set(0x424242);
        m.fill.visible = false;
      }
      if (!s.used) {
        m.crystal.rotation.y = this.time * 1.2;
        m.crystal.position.y = 2.6 + Math.sin(this.time * 2 + i) * 0.2;
        const prog = w.shrineProgress(i);
        m.fill.scale.setScalar(0.05 + prog * 0.95);
        (m.crystal.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.5 + prog * 1.5;
      }
    }
    for (let i = 0; i < this.sites.length; i++) {
      const s = t.sites[i];
      const m = this.sites[i];
      if (s.used && !m.used) {
        m.used = true;
        m.anim.visible = m.kind === 'altar';
        if (m.kind === 'altar') (m.anim.material as THREE.MeshBasicMaterial).color.set(0x311b1b);
      }
      if (s.used) continue;
      if (m.kind === 'merchant') {
        (m.anim.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(this.time * 2 + i) * 0.04;
      } else if (m.kind === 'campfire') {
        const f = 0.6 + s.charge / 0.6 * 0.4;
        m.anim.scale.set(f * (1 + Math.sin(this.time * 17 + i) * 0.08), f * (1 + Math.sin(this.time * 11 + i) * 0.15), f);
      } else {
        m.anim.position.y = 2.1 + Math.sin(this.time * 2 + i) * 0.15;
        m.anim.scale.setScalar(1 + Math.sin(this.time * 5) * 0.1);
      }
    }
    if (this.portalView) {
      const v = this.portalView;
      const col = w.portalState === 'open' ? 0x69f0ae : w.portalState === 'boss' ? 0xff1744 : 0xb388ff;
      for (const m of [v.swirl, v.beam, v.ring]) (m.material as THREE.MeshBasicMaterial).color.setHex(col);
      v.swirl.rotation.z = this.time * (w.portalState === 'open' ? 4 : 1.5);
      v.swirl.scale.setScalar(1 + Math.sin(this.time * 3) * 0.06);
      (v.beam.material as THREE.MeshBasicMaterial).opacity = (w.portalState === 'open' ? 0.3 : 0.14) + Math.sin(this.time * 2) * 0.04;
    }
    this.syncAltars(w);
    for (let i = 0; i < this.lairs.length; i++) {
      const l = t.lairs[i];
      const m = this.lairs[i];
      if (l.state !== m.state) {
        m.state = l.state;
        if (l.state === 2) {
          m.beam.visible = false;
          (m.ring.material as THREE.MeshBasicMaterial).color.set(0x424242);
        }
      }
      if (l.state === 0) (m.beam.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(this.time * 1.5 + i) * 0.04;
      else if (l.state === 1) (m.beam.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(this.time * 8) * 0.08;
    }
  }

  /** Altares da arena: um modelo por altar; somem quando tomados. */
  private syncAltars(w: World): void {
    if (this.altarSrc !== w.altars) {
      for (const a of this.altarViews) this.staticGroup.remove(a.group);
      this.altarViews = w.altars.map((a) => {
        const m = shrineModel(0xb388ff);
        m.group.position.set(a.x, w.terrain.height(a.x, a.z), a.z);
        this.staticGroup.add(m.group);
        return { group: m.group, crystal: m.crystal };
      });
      this.altarSrc = w.altars;
    }
    w.altars.forEach((a, k) => {
      const v = this.altarViews[k];
      if (!v) return;
      v.group.visible = !a.done;
      v.crystal.rotation.y = this.time * (1 + a.charge * 2);
      v.crystal.scale.setScalar(1 + a.charge * 0.25);
    });
  }

  /** Impacto de telegrafia / golpe do céu (a área já foi liberada na simulação). */
  areaFired(kind: number, art: number, slot: number, x: number, y: number, z: number, r: number, color: number): void {
    if (!art && this.world && slot >= 0 && slot < this.world.player.weapons.length) art = WEAPON_VFX[this.world.player.weapons[slot].def.id] ?? 0;
    this.vfx.fired(kind, art, x, y + 0.12, z, r, color);
  }

  /** Efeito de habilidade de herói. */
  spell(id: SpellFx, x: number, y: number, z: number, r: number, color: number): void {
    this.vfx.spell(id, x, y, z, r, color);
  }

  private drawWaves(dt: number): void {
    this.waves = this.waves.filter((wv) => (wv.t += dt) < 0.7);
    for (const wv of this.waves) {
      const k = wv.t / 0.7;
      const R = 1 + (1 - Math.pow(1 - k, 3)) * 16;
      const fade = 1 - k;
      // onda de choque: anel de luz + círculo rúnico girando
      this.vfx.gAdd.flat(CELL.RING, wv.x, wv.y + 0.2, wv.z, R * 2.1, 0, wv.c, fade, 1.4);
      this.vfx.gAdd.flat(CELL.RUNE, wv.x, wv.y + 0.22, wv.z, R * 1.7, wv.t * 3, wv.c, fade * 0.8, 1.3);
      if (wv.t < dt * 1.5) this.vfx.fx.spawn(wv.x, wv.y + 1, wv.z, wv.c, 30, 10);
    }
  }

  /** Ambiente: brasas caindo no Ato II e rastro do dash. */
  private drawAmbient(w: World, dt: number, px: number, py: number, pz: number): void {
    const p = w.player;
    this.vfx.ambient(w.stage, px, py, pz, dt, this.groundAt);
    if (p.dashT > 0) this.particles.spawn(px, py + 1, pz, w.player.char.color, 3, 1.5);
  }

  /** ?perf: soma todas as passadas do quadro (sombra, cena e pós), não só a última. */
  countWholeFrame(): void {
    this.renderer.info.autoReset = false;
  }

  resetStats(): void {
    this.renderer.info.reset();
  }

  stats(): { calls: number; tris: number; particles: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, tris: info.triangles, particles: this.particles.active };
  }
}
