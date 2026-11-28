import * as THREE from 'three';
import { ENEMIES, isBossLike } from '../content/enemies';
import { ENEMY_CAP, PROJ_CAP, PICKUP_CAP, AREA_CAP, AR_BLAST, AR_MINE, AR_POOL, AR_STRIKE, AR_TELEGRAPH, PU_GOLD, PU_HEART, PU_MAGNET, PU_XP } from '../game/stores';
import { LIQUID_Y, MAP_HALF, OB_GRAVE, PLAY_HALF, type Terrain } from '../game/terrain';
import { CONE_HALF, auraRadius, laserLength, orbitRadius } from '../game/weapons';
import type { World } from '../game/world';
import { Cones, Lightning, Particles } from './effects';
import { InstanceBatch, hexToRgb } from './instancing';
import { altarModel, campfireModel, lairModel, shrineModel } from './models';
import { stageDef } from '../content/stages';
import { ENEMY_ART, OBSTACLE_ART, DECOR_ART } from './art';
import { bakedMaterial, makeHero, type Assets, type HeroRig } from './assets';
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
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

const SHRINE_COLORS = { power: 0x40c4ff, greed: 0xffd740, curse: 0xff1744 } as const;
const LAIR_COLORS: Record<string, number> = { butcher: 0xff1a1a, bride: 0x80d8ff, witch: 0x76ff03 };

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 900);
  yaw = 0;
  pitch = 0.42;
  dist = 14;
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
  private emberT = 0;
  private readonly tc1 = new THREE.Color();
  private readonly tc2 = new THREE.Color();
  /** Ondas de choque (level up, habilidades). */
  private waves: { x: number; y: number; z: number; t: number; c: number }[] = [];
  private readonly waveBatch: InstanceBatch;
  /** Rastros de projéteis e de coletáveis atraídos. */
  private readonly streaks: InstanceBatch;
  private coinBatches: InstanceBatch[] = [];
  private blood = 0;
  private fogK = 0;

  private world: World | null = null;
  private staticGroup = new THREE.Group();
  /** Visual de cada tipo de inimigo: batches[grupo][quadro da animação]. */
  private enemyVis: { frames: number; cycle: number; rate: number; batches: InstanceBatch[][]; glow: boolean[] }[] = [];
  assets: Assets | null = null;
  private hero: HeroRig | null = null;
  private readonly eliteRings: InstanceBatch;
  private readonly orbs: InstanceBatch;
  private readonly discs: InstanceBatch;
  private readonly gems: InstanceBatch;
  private readonly coins: InstanceBatch;
  private readonly areaFill: InstanceBatch;
  private readonly areaRing: InstanceBatch;
  private readonly mines: InstanceBatch;
  private readonly blades: InstanceBatch;
  private readonly beams: InstanceBatch;
  readonly particles = new Particles();
  readonly lightning = new Lightning();
  readonly cones = new Cones(CONE_HALF);
  private player: THREE.Object3D | null = null;
  private readonly aura: THREE.Mesh;
  private readonly wall: THREE.Mesh;
  private readonly blob: THREE.Mesh;
  private chests: ChestVis[] = [];
  private shrines: { group: THREE.Group; crystal: THREE.Mesh; fill: THREE.Mesh; used: boolean }[] = [];
  private sites: { group: THREE.Group; anim: THREE.Mesh; kind: 'campfire' | 'altar' | 'merchant'; used: boolean }[] = [];
  private lairs: { group: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh; state: number }[] = [];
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
    this.orbs = new InstanceBatch(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), PROJ_CAP);
    this.discs = new InstanceBatch(new THREE.CylinderGeometry(1, 1, 0.18, 12), new THREE.MeshBasicMaterial(), 256);
    this.gems = new InstanceBatch(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial(), PICKUP_CAP);
    this.coins = new InstanceBatch(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ emissive: 0x553300 }), PICKUP_CAP);
    this.areaFill = new InstanceBatch(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), alphaBlend(0.3), AREA_CAP);
    this.areaFill.mesh.renderOrder = -10;
    this.areaRing = new InstanceBatch(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), alphaBlend(0.85), AREA_CAP);
    this.areaRing.mesh.renderOrder = -10;
    this.mines = new InstanceBatch(new THREE.IcosahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial(), AREA_CAP);
    this.blades = new InstanceBatch(new THREE.ConeGeometry(0.28, 1.4, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), 64);
    this.beams = new InstanceBatch(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), alphaBlend(0.6, { depthTest: true }), 32);
    for (const b of [this.eliteRings, this.orbs, this.discs, this.gems, this.coins, this.areaFill, this.areaRing, this.mines, this.blades, this.beams]) this.scene.add(b.mesh);
    this.scene.add(this.particles.batch.mesh, this.lightning.lines, this.cones.batch.mesh);
    this.cones.batch.mesh.renderOrder = -10;

    this.aura = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), alphaBlend(0.2, { color: 0xffb347 }));
    this.aura.renderOrder = -10;
    this.aura.visible = false;
    this.wall = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 16, 10),
      new THREE.MeshBasicMaterial({ color: 0xffcc80, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.wall.visible = false;
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
    this.scene.add(this.aura, this.wall, this.blob);
    this.waveBatch = new InstanceBatch(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), alphaBlend(0.9), 16);
    this.waveBatch.mesh.renderOrder = -9;
    this.streaks = new InstanceBatch(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), 2048);
    this.scene.add(this.waveBatch.mesh, this.streaks.mesh);
    this.resize();
  }

  setQuality(q: Quality): void {
    this.quality = q;
    const pr = Math.min(window.devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.25 : 0.8);
    this.renderer.setPixelRatio(pr);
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

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  shake(amount: number): void {
    this.shakeT = Math.min(1.5, this.shakeT + amount * 0.35);
  }

  /** Recebe os modelos carregados e monta o visual dos inimigos (animações assadas). */
  setAssets(a: Assets): void {
    this.assets = a;
    // moeda 3D (KayKit) instanciada; o cilindro antigo fica como reserva
    const coin = a.bake('dg/coin.glb', { height: 0.55, center: true });
    this.coinBatches = coin.groups.map((g) => {
      const b = new InstanceBatch(g.frames[0], new THREE.MeshLambertMaterial({ vertexColors: true, map: g.map ?? null, emissive: 0x3a2500 }), PICKUP_CAP);
      this.scene.add(b.mesh);
      return b;
    });
    for (const v of this.enemyVis) for (const g of v.batches) for (const b of g) this.scene.remove(b.mesh);
    this.enemyVis = ENEMIES.map((d) => {
      const art = ENEMY_ART[d.id] ?? ENEMY_ART.ghoul;
      const baked = a.bake(art.model, { ...art, frames: art.clip ? 8 : 1 });
      // Bosses têm poucos; inimigos comuns se dividem entre os quadros da animação.
      const cap = isBossLike(d) ? 8 : Math.min(ENEMY_CAP, 420);
      const batches = baked.groups.map((g) => {
        const mat = bakedMaterial(g);
        return g.frames.map((geo) => {
          const b = new InstanceBatch(geo, mat, cap);
          b.mesh.castShadow = !g.glow;
          this.scene.add(b.mesh);
          return b;
        });
      });
      return { frames: baked.groups[0].frames.length, cycle: baked.cycle, rate: art.animRate ?? 1, batches, glow: baked.groups.map((g) => g.glow) };
    });
  }

  // ---------------- Montagem da cena por run ----------------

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
    this.buildTerrain(world.terrain);
    if (this.player) this.scene.remove(this.player);
    this.hero = makeHero(this.assets!, world.player.char.id);
    this.player = this.hero.root;
    this.scene.add(this.player);
    this.yaw = 0;
    this.camTarget.set(world.player.x, world.player.y + 1.5, world.player.z);
    this.setQuality(this.quality);
  }

  private buildTerrain(t: Terrain): void {
    const a = this.assets!;
    const seg = 460;
    const geo = new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const splat = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    // Tons por bioma (multiplicam a textura): leves, a textura faz o detalhe.
    const abyss = t.stage >= 2;
    const BIOME: Record<string, THREE.Color> = abyss
      ? { cemetery: new THREE.Color(0.75, 0.55, 0.5), forest: new THREE.Color(0.6, 0.42, 0.36), swamp: new THREE.Color(0.55, 0.3, 0.22), ruins: new THREE.Color(0.62, 0.5, 0.5) }
      : { cemetery: new THREE.Color(0.78, 0.82, 0.72), forest: new THREE.Color(0.8, 0.72, 0.6), swamp: new THREE.Color(0.62, 0.78, 0.62), ruins: new THREE.Color(0.82, 0.78, 0.8) };
    const edge = new THREE.Color(0.35, 0.22, 0.24);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = t.height(x, z);
      pos.setY(i, h);
      const slope = t.slopeAt(x, z);
      const biome = t.biomeAt(x, z);
      c.copy(BIOME[biome]);
      const border = Math.max(Math.abs(x), Math.abs(z));
      if (border > PLAY_HALF - 10) c.lerp(edge, Math.min(1, (border - PLAY_HALF + 10) / 30));
      const speck = 0.88 + ((i * 2654435761) % 1000) / 1000 * 0.24;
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
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, makeTerrainMaterial(a, abyss));
    ground.receiveShadow = true;
    ground.renderOrder = -20;
    this.staticGroup.add(ground);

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
    const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshLambertMaterial({ color: 0x3a3a22 }), 9000);
    let nt = 0;
    for (let i = 0; i < 12000 && nt < 9000; i++) {
      const [x, z] = randPos();
      if (!flat(x, z) || t.swampness(x, z) > 0.6) continue;
      tufts.setMatrixAt(nt++, at(x, z, rnd(0.6, 1.6)));
    }
    tufts.count = nt;
    this.staticGroup.add(tufts);

    // cogumelos luminosos (pântano e floresta)
    const mushGeo = new THREE.ConeGeometry(0.22, 0.25, 6).translate(0, 0.15, 0);
    const abyss = t.stage >= 2;
    const mush = new THREE.InstancedMesh(mushGeo, new THREE.MeshBasicMaterial({ color: abyss ? 0xff6d00 : 0x64ffda }), 1200);
    let nm = 0;
    for (let i = 0; i < 4000 && nm < 1200; i++) {
      const [x, z] = randPos();
      const b = t.biomeAt(x, z);
      if (b !== 'swamp' && b !== 'forest') continue;
      mush.setMatrixAt(nm++, at(x, z, rnd(0.7, 1.6)));
    }
    mush.count = nm;
    this.staticGroup.add(mush);

    const scatterModels = (paths: readonly string[], n: number, accept: (x: number, z: number) => boolean, scale: [number, number], glow?: (x: number, z: number, s: number) => void) => {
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

    // Câmera orbital suave + tremor.
    const k = 1 - Math.exp(-14 * dt);
    this.camTarget.x += (px - this.camTarget.x) * k;
    this.camTarget.y += (py + 1.6 - this.camTarget.y) * k;
    this.camTarget.z += (pz - this.camTarget.z) * k;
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
    this.sky.position.set(cx, 0, cz);

    this.moonLight.position.set(px - 30, py + 55, pz - 40);
    this.moonLight.target.position.set(px, py, pz);
    const flick = 1 + Math.sin(this.time * 13) * 0.04 + Math.sin(this.time * 7.3) * 0.05;
    this.lantern.position.set(px, py + 2.2, pz);
    this.lantern.intensity = 22 * flick * (w.abilityFlash > 0 ? 1 + w.abilityFlash * 3 : 1);

    // Jogador.
    const pl = this.player!;
    pl.position.set(px, py, pz);
    pl.rotation.y = p.facing;
    const squash = p.sliding ? 0.75 : 1;
    pl.scale.set(1, squash, 1);
    if (this.hero) {
      const spd = p.speed2d;
      const base = p.stats.get('moveSpeed');
      const anim =
        w.state === 'dead' ? 'Death_A'
          : w.state === 'victory' ? 'Cheer'
            : p.dashT > 0 ? 'Dodge_Forward'
              : !p.onGround ? 'Jump_Idle'
                : w.abilityFlash > 0.3 ? 'Spellcast_Shoot'
                  : spd > base * 0.55 ? 'Running_A'
                    : spd > 0.6 ? 'Walking_A' : 'Idle';
      this.hero.play(anim);
      this.hero.mixer.update(dt * (anim === 'Running_A' ? Math.max(0.8, spd / (base * 0.9)) : 1));
    }
    pl.visible = !(p.iframes > 0 && p.hurtFlash > 0 && Math.floor(this.time * 30) % 2 === 0);
    this.blob.position.set(px, w.terrain.height(px, pz) + 0.06, pz);
    this.wall.visible = w.wallT > 0;
    if (this.wall.visible) {
      this.wall.position.set(px, py + 1, pz);
      this.wall.scale.setScalar(1 + Math.sin(this.time * 10) * 0.05);
    }

    this.drawEnemies(w, alpha);
    this.drawProjectiles(w, alpha);
    this.drawPickups(w, alpha);
    this.streaks.end();
    this.drawWaves(dt);
    this.drawAmbient(w, dt, px, py, pz);
    this.drawAreas(w);
    this.drawWeapons(w, px, py, pz);
    this.drawProps(w);

    this.particles.update(dt);
    this.lightning.update(dt);
    this.cones.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private drawEnemies(w: World, alpha: number): void {
    const e = w.enemies;
    for (const v of this.enemyVis) for (const g of v.batches) for (const b of g) b.begin();
    this.eliteRings.begin();
    for (let i = 0; i < e.s.count; i++) {
      if (!e.s.alive[i]) continue;
      const t = e.type[i];
      const x = lerp(e.px[i], e.x[i], alpha);
      const y = lerp(e.py[i], e.y[i], alpha);
      const z = lerp(e.pz[i], e.z[i], alpha);
      const s = e.scale[i];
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
      const vis = this.enemyVis[t];
      if (vis) {
        // quadro da animação: fase própria + tempo; inimigos lentos (lentidão) animam mais devagar
        const k = (1 - e.slowAmt[i] * 0.7) * vis.rate;
        const f = Math.floor(((this.time * k) / vis.cycle + e.phase[i] / TAU) * vis.frames) % vis.frames;
        const breathe = vis.frames === 1 ? 1 + Math.sin(this.time * 6 + e.phase[i]) * 0.04 : 1;
        for (let gi = 0; gi < vis.batches.length; gi++) {
          if (vis.glow[gi]) {
            const pulse = 1.2 + Math.sin(this.time * 6 + e.phase[i]) * 0.3;
            vis.batches[gi][f].push(x, y, z, e.facing[i], s, s * breathe, s, pulse, pulse, pulse);
          } else vis.batches[gi][f].push(x, y, z, e.facing[i], s, s * breathe, s, r, g, bl);
        }
      }
      if (e.elite[i]) {
        const rr = e.radius[i] * 1.6;
        this.eliteRings.push(x, w.terrain.height(x, z) + 0.1, z, this.time, rr, 1, rr, 1, 0.2, 0.15);
      }
    }
    for (const v of this.enemyVis) for (const g of v.batches) for (const b of g) b.end();
    this.eliteRings.end();
  }

  private drawProjectiles(w: World, alpha: number): void {
    const pr = w.proj;
    this.streaks.begin();
    this.orbs.begin();
    this.discs.begin();
    for (let i = 0; i < pr.s.count; i++) {
      if (!pr.s.alive[i]) continue;
      const x = lerp(pr.px[i], pr.x[i], alpha);
      const y = lerp(pr.py[i], pr.y[i], alpha);
      const z = lerp(pr.pz[i], pr.z[i], alpha);
      const [r, g, b] = hexToRgb(pr.color[i]);
      const s = pr.radius[i];
      if (pr.owner[i] === 0 && pr.visual[i] !== 1) {
        const sp = Math.hypot(pr.vx[i], pr.vz[i]);
        this.streaks.push(x, y, z, Math.atan2(pr.vx[i], pr.vz[i]), s * 0.9, s * 0.9, Math.min(3, sp * 0.06), r * 0.7, g * 0.7, b * 0.7);
      }
      if (pr.visual[i] === 1) this.discs.push(x, y, z, pr.t[i] * 18, s, 1, s, r, g, b);
      else {
        const pulse = pr.owner[i] === 1 ? 1 + Math.sin(this.time * 20 + i) * 0.15 : 1;
        this.orbs.push(x, y, z, 0, s * pulse, s * pulse, s * pulse, r * 1.3, g * 1.3, b * 1.3);
      }
    }
    this.orbs.end();
    this.discs.end();
  }

  private drawPickups(w: World, alpha: number): void {
    const gp = w.pickups;
    this.gems.begin();
    this.coins.begin();
    for (const b of this.coinBatches) b.begin();
    for (let i = 0; i < gp.s.count; i++) {
      if (!gp.s.alive[i]) continue;
      const x = lerp(gp.px[i], gp.x[i], alpha);
      const y = lerp(gp.py[i], gp.y[i], alpha) + Math.sin(this.time * 4 + i) * 0.12;
      const z = lerp(gp.pz[i], gp.z[i], alpha);
      const rot = this.time * 2.5 + i;
      const type = gp.type[i];
      // rastro quando o ímã puxa (gemas e moedas)
      if (gp.attract[i] && gp.vel[i] > 6) {
        const dx = gp.x[i] - gp.px[i];
        const dz = gp.z[i] - gp.pz[i];
        const len = Math.min(2.4, Math.hypot(dx, dz) * 4 + 0.3);
        const col = type === PU_GOLD ? 0x6b4a10 : type === PU_XP ? 0x1a5a6a : 0x5a1a2a;
        this.streaks.push(x, y, z, Math.atan2(dx, dz), 0.12, 0.12, len, ((col >> 16) & 255) / 255, ((col >> 8) & 255) / 255, (col & 255) / 255);
      }
      if (type === PU_GOLD) {
        // moeda gira e quica ao cair (amortecido pela idade)
        const bounce = Math.abs(Math.sin(gp.age[i] * 9)) * 0.7 * Math.exp(-gp.age[i] * 2.5);
        if (this.coinBatches.length) for (const b of this.coinBatches) b.push(x, y + bounce, z, this.time * 4 + i, 1, 1, 1, 1.25, 1.1, 0.7);
        else this.coins.push(x, y + bounce, z, rot, 1, 1, 1, 1.2, 0.95, 0.3);
        continue;
      }
      // almas: azul-esverdeado (pequena), verde (média), carmesim (grande)
      let r = 0.35, g = 0.95, b = 1, s = 1;
      if (type === PU_XP) {
        const v = gp.value[i];
        if (v >= 25) { r = 1; g = 0.15; b = 0.3; s = 1.6; }
        else if (v >= 5) { r = 0.5; g = 1; b = 0.45; s = 1.25; }
        if (v >= 100) s = 2.2;
      } else if (type === PU_HEART) { r = 1; g = 0.1; b = 0.2; s = 1.5; }
      else if (type === PU_MAGNET) { r = 0.75; g = 0.4; b = 1; s = 1.6; }
      this.gems.push(x, y, z, rot, s * 0.8, s, s * 0.8, r, g, b);
    }
    this.gems.end();
    this.coins.end();
    for (const b of this.coinBatches) b.end();
  }

  private drawAreas(w: World): void {
    const a = w.areas;
    this.areaFill.begin();
    this.areaRing.begin();
    this.mines.begin();
    for (let i = 0; i < a.s.count; i++) {
      if (!a.s.alive[i]) continue;
      const kind = a.kind[i];
      const [r, g, b] = hexToRgb(a.color[i]);
      const y = a.y[i] + 0.15;
      const R = a.r[i];
      if (kind === AR_POOL) {
        const fade = Math.min(1, a.life[i] / 0.4, (a.maxLife[i] - a.life[i]) / 0.15);
        const s = R * (0.3 + 0.7 * fade) * (1 + Math.sin(this.time * 5 + i) * 0.02);
        this.areaFill.push(a.x[i], y, a.z[i], 0, s, 1, s, r, g, b);
        this.areaRing.push(a.x[i], y, a.z[i], 0, s, 1, s, r * 0.7, g * 0.7, b * 0.7);
      } else if (kind === AR_STRIKE || kind === AR_TELEGRAPH) {
        if (a.delay[i] <= 0) continue;
        const prog = 1 - a.delay[i] / a.maxDelay[i];
        this.areaFill.push(a.x[i], y, a.z[i], 0, R * prog, 1, R * prog, r, g, b);
        const blink = kind === AR_TELEGRAPH ? 0.75 + Math.sin(this.time * 25) * 0.25 : 1;
        this.areaRing.push(a.x[i], y, a.z[i], 0, R, 1, R, r * blink, g * blink, b * blink);
      } else if (kind === AR_MINE) {
        const armed = a.delay[i] <= 0;
        const blink = armed && Math.sin(this.time * 10 + i) > 0 ? 1.6 : 0.8;
        this.mines.push(a.x[i], y + 0.25, a.z[i], this.time, 1, 1, 1, r * blink, g * blink, b * blink);
      } else if (kind === AR_BLAST) {
        const prog = 1 - a.life[i] / a.maxLife[i];
        const s = R * (0.5 + prog * 0.6);
        this.areaRing.push(a.x[i], y, a.z[i], 0, s, 1, s, 1, 1, 1);
        if (prog < 0.5) this.areaFill.push(a.x[i], y, a.z[i], 0, s, 1, s, r, g, b);
      }
    }
    this.areaFill.end();
    this.areaRing.end();
    this.mines.end();
  }

  private drawWeapons(w: World, px: number, py: number, pz: number): void {
    this.blades.begin();
    this.beams.begin();
    this.aura.visible = false;
    for (const inst of w.player.weapons) {
      const st = inst.st;
      const [r, g, b] = hexToRgb(inst.def.color);
      if (inst.def.kind === 'orbit') {
        const n = Math.max(1, st.amount);
        const R = orbitRadius(st);
        for (let k = 0; k < n; k++) {
          const a = inst.angle + (k * TAU) / n;
          const s = st.area;
          this.blades.push(px + Math.sin(a) * R, py + 1, pz + Math.cos(a) * R, a + Math.PI / 2, s, s, s, r, g, b);
        }
      } else if (inst.def.kind === 'aura') {
        const R = auraRadius(st);
        this.aura.visible = true;
        this.aura.position.set(px, w.terrain.height(px, pz) + 0.2, pz);
        const pulse = 1 + Math.sin(this.time * 4) * 0.03;
        this.aura.scale.set(R * pulse, 1, R * pulse);
        (this.aura.material as THREE.MeshBasicMaterial).color.setHex(inst.def.color);
      } else if (inst.def.kind === 'laser' && inst.active > 0) {
        const n = Math.max(1, st.amount);
        const len = laserLength(st);
        const wid = 0.55 * Math.sqrt(st.area) * (0.8 + Math.sin(this.time * 30) * 0.2);
        for (let k = 0; k < n; k++) {
          const a = inst.angle + (k * TAU) / n;
          this.beams.push(px, py + 1.1, pz, a, wid, wid * 0.6, len, r, g, b);
        }
      }
    }
    this.blades.end();
    this.beams.end();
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

  private drawWaves(dt: number): void {
    this.waveBatch.begin();
    this.waves = this.waves.filter((wv) => (wv.t += dt) < 0.7);
    for (const wv of this.waves) {
      const k = wv.t / 0.7;
      const R = 1 + (1 - Math.pow(1 - k, 3)) * 16;
      const [r, g, b] = hexToRgb(wv.c);
      const fade = 1 - k;
      this.waveBatch.push(wv.x, wv.y + 0.2, wv.z, 0, R, 1, R, r * fade * 1.6, g * fade * 1.6, b * fade * 1.6);
    }
    this.waveBatch.end();
  }

  /** Ambiente: brasas caindo no Ato II e rastro do dash. */
  private drawAmbient(w: World, dt: number, px: number, py: number, pz: number): void {
    const p = w.player;
    if (w.stage >= 2) {
      this.emberT -= dt;
      if (this.emberT <= 0) {
        this.emberT = 0.06;
        this.particles.spawn(px + (Math.random() - 0.5) * 40, py + 14, pz + (Math.random() - 0.5) * 40, Math.random() < 0.5 ? 0xff6d00 : 0xffab40, 1, 0.5);
      }
    }
    if (p.dashT > 0) this.particles.spawn(px, py + 1, pz, w.player.char.color, 3, 1.5);
  }

  stats(): { calls: number; tris: number; particles: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, tris: info.triangles, particles: this.particles.active };
  }
}
