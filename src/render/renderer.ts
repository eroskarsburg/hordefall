import * as THREE from 'three';
import { ENEMIES, isBossLike } from '../content/enemies';
import { ENEMY_CAP, PROJ_CAP, PICKUP_CAP, AREA_CAP, AR_BLAST, AR_MINE, AR_POOL, AR_STRIKE, AR_TELEGRAPH, PU_GOLD, PU_HEART, PU_MAGNET, PU_XP } from '../game/stores';
import { MAP_HALF, OBSTACLE_KINDS, OB_GRAVE, PLAY_HALF, type Terrain } from '../game/terrain';
import { CONE_HALF, auraRadius, laserLength, orbitRadius } from '../game/weapons';
import type { World } from '../game/world';
import { Cones, Lightning, Particles } from './effects';
import { InstanceBatch, hexToRgb } from './instancing';
import {
  OBSTACLE_SCALE, altarModel, campfireModel, chestModel, enemyModel, lairModel, obstacleGeometries, playerModel, shrineModel,
  type ChestModel,
} from './models';

export type Quality = 'low' | 'medium' | 'high';

// Noite: céu quase preto, névoa arroxeada. A lua de sangue puxa tudo para o vermelho.
const SKY = new THREE.Color(0x0b0a14);
const SKY_BLOOD = new THREE.Color(0x2a0508);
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
  private blood = 0;
  private fogK = 0;

  private world: World | null = null;
  private staticGroup = new THREE.Group();
  private readonly enemyBatches: InstanceBatch[];
  private readonly enemyGlow: (InstanceBatch | null)[];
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
  private player: THREE.Group | null = null;
  private readonly aura: THREE.Mesh;
  private readonly wall: THREE.Mesh;
  private readonly blob: THREE.Mesh;
  private chests: (ChestModel & { opened: boolean })[] = [];
  private shrines: { group: THREE.Group; crystal: THREE.Mesh; fill: THREE.Mesh; used: boolean }[] = [];
  private sites: { group: THREE.Group; anim: THREE.Mesh; kind: 'campfire' | 'altar'; used: boolean }[] = [];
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

    this.hemi = new THREE.HemisphereLight(0x6f7fb0, 0x1a0f12, 1.25);
    this.scene.add(this.hemi);
    this.moonLight = new THREE.DirectionalLight(0xa8bcff, 1.5);
    this.moonLight.shadow.mapSize.set(2048, 2048);
    const sc = this.moonLight.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.near = 1;
    sc.far = 160;
    this.moonLight.shadow.bias = -0.0008;
    this.scene.add(this.moonLight, this.moonLight.target);
    // Lanterna do herói: a luz quente que segura a escuridão.
    this.lantern = new THREE.PointLight(0xffb36b, 40, 26, 1.6);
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

    const lambert = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const unlit = () => new THREE.MeshBasicMaterial({ vertexColors: true });
    this.enemyBatches = [];
    this.enemyGlow = [];
    for (const d of ENEMIES) {
      const cap = isBossLike(d) ? 8 : ENEMY_CAP;
      const m = enemyModel(d.shape, d.color, d.glow ?? 0xff1744);
      const b = new InstanceBatch(m.body, lambert(), cap);
      b.mesh.castShadow = true;
      this.scene.add(b.mesh);
      this.enemyBatches.push(b);
      if (m.glow) {
        const g = new InstanceBatch(m.glow, unlit(), cap);
        this.scene.add(g.mesh);
        this.enemyGlow.push(g);
      } else this.enemyGlow.push(null);
    }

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

  // ---------------- Montagem da cena por run ----------------

  attach(world: World): void {
    this.world = world;
    this.scene.remove(this.staticGroup);
    this.staticGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.staticGroup = new THREE.Group();
    this.scene.add(this.staticGroup);
    this.chests = [];
    this.shrines = [];
    this.sites = [];
    this.lairs = [];
    this.buildTerrain(world.terrain);
    if (this.player) this.scene.remove(this.player);
    this.player = playerModel(world.player.char.id, world.player.char.color);
    this.scene.add(this.player);
    this.yaw = 0;
    this.camTarget.set(world.player.x, world.player.y + 1.5, world.player.z);
    this.setQuality(this.quality);
  }

  private buildTerrain(t: Terrain): void {
    const seg = 345;
    const geo = new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const BIOME: Record<string, [THREE.Color, THREE.Color]> = {
      cemetery: [new THREE.Color(0x2f3a26), new THREE.Color(0x3d4430)],
      forest: [new THREE.Color(0x2a2a1e), new THREE.Color(0x3a3324)],
      swamp: [new THREE.Color(0x1f3326), new THREE.Color(0x2c4a2e)],
      ruins: [new THREE.Color(0x3a3638), new THREE.Color(0x4a4447)],
    };
    const mud = new THREE.Color(0x1d2a20);
    const rock = new THREE.Color(0x4a474d);
    const edge = new THREE.Color(0x1a0c10);
    const bloodSoil = new THREE.Color(0x3a1214);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = t.height(x, z);
      pos.setY(i, h);
      const slope = Math.hypot(t.gradX(x, z), t.gradZ(x, z));
      const n = Math.sin(x * 0.37 + z * 0.11) * Math.cos(z * 0.29 - x * 0.07) * 0.5 + 0.5;
      const [a, b] = BIOME[t.biomeAt(x, z)];
      c.copy(a).lerp(b, n * 0.8);
      const sw = t.swampness(x, z);
      if (sw > 0) c.lerp(mud, sw * 0.7);
      if (h < -3) c.lerp(mud, Math.min(1, (-3 - h) / 4));
      if (slope > 0.45) c.lerp(rock, Math.min(1, (slope - 0.45) * 2.5));
      // manchas de terra avermelhada
      const blotch = Math.sin(x * 0.05 + 3) * Math.sin(z * 0.06 - 1);
      if (blotch > 0.85) c.lerp(bloodSoil, (blotch - 0.85) * 4);
      const border = Math.max(Math.abs(x), Math.abs(z));
      if (border > PLAY_HALF - 10) c.lerp(edge, Math.min(1, (border - PLAY_HALF + 10) / 16));
      const speck = 0.9 + ((i * 2654435761) % 1000) / 1000 * 0.2;
      colors[i * 3] = c.r * speck;
      colors[i * 3 + 1] = c.g * speck;
      colors[i * 3 + 2] = c.b * speck;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    ground.receiveShadow = true;
    ground.renderOrder = -20;
    this.staticGroup.add(ground);

    // Água parada do pântano.
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x0f2418, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    water.position.y = -3.6;
    this.staticGroup.add(water);

    // Barreira: névoa vermelha.
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x8b0000, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let k = 0; k < 4; k++) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(PLAY_HALF * 2, 40), wallMat);
      const a = (k * Math.PI) / 2;
      wall.position.set(Math.sin(a) * (PLAY_HALF + 0.6), 14, Math.cos(a) * (PLAY_HALF + 0.6));
      wall.rotation.y = a;
      this.staticGroup.add(wall);
    }

    // Obstáculos instanciados.
    const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const kinds = obstacleGeometries();
    const counts = new Array(OBSTACLE_KINDS).fill(0);
    for (const o of t.obstacles) counts[o.kind]++;
    const meshes = kinds.map((g, k) => {
      const m = new THREE.InstancedMesh(g, lam(), Math.max(1, counts[k]));
      m.castShadow = true;
      m.receiveShadow = true;
      m.count = 0;
      this.staticGroup.add(m);
      return m;
    });
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (const o of t.obstacles) {
      const m = meshes[o.kind];
      const y = t.height(o.x, o.z);
      const k = OBSTACLE_SCALE[o.kind] * o.r;
      if (o.kind === 0) {
        e.set(o.rot * 0.3, o.rot, o.rot * 0.2);
        q.setFromEuler(e);
        mat.compose(v.set(o.x, y + o.h * 0.35, o.z), q, s.set(o.r, o.h, o.r));
      } else {
        // lápides levemente tortas
        if (o.kind === OB_GRAVE) {
          e.set(Math.sin(o.rot * 3) * 0.12, o.rot, Math.cos(o.rot * 5) * 0.1);
          q.setFromEuler(e);
        } else q.setFromAxisAngle(up, o.rot);
        mat.compose(v.set(o.x, y - 0.1, o.z), q, s.set(k, o.h, k));
      }
      m.setMatrixAt(m.count++, mat);
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;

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
      this.staticGroup.add(m.group);
      this.lairs.push({ ...m, state: 0 });
    }
    this.syncChests();
  }

  /** Grama seca, cogumelos luminosos, velas nas covas, ossos e abóboras. */
  private buildDecor(t: Terrain): void {
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const scatter = (mesh: THREE.InstancedMesh, n: number, place: (i: number) => [number, number, number] | null) => {
      let c = 0;
      for (let i = 0; i < n; i++) {
        const p = place(i);
        if (!p) continue;
        const [x, z, sc] = p;
        q.setFromAxisAngle(up, Math.random() * TAU);
        mat.compose(v.set(x, t.height(x, z), z), q, s.set(sc, sc, sc));
        mesh.setMatrixAt(c++, mat);
      }
      mesh.count = c;
      this.staticGroup.add(mesh);
    };
    const randPos = () => [rnd(-PLAY_HALF, PLAY_HALF), rnd(-PLAY_HALF, PLAY_HALF)] as const;

    const tuftGeo = new THREE.ConeGeometry(0.1, 0.7, 3).translate(0, 0.35, 0);
    scatter(new THREE.InstancedMesh(tuftGeo, new THREE.MeshLambertMaterial({ color: 0x4a4a2a }), 7000), 7000, () => {
      const [x, z] = randPos();
      return [x, z, rnd(0.6, 1.5)];
    });

    // cogumelos luminosos (pântano e floresta)
    const mushGeo = new THREE.ConeGeometry(0.22, 0.25, 6).translate(0, 0.15, 0);
    scatter(new THREE.InstancedMesh(mushGeo, new THREE.MeshBasicMaterial({ color: 0x64ffda }), 900), 2500, () => {
      const [x, z] = randPos();
      const b = t.biomeAt(x, z);
      if (b !== 'swamp' && b !== 'forest') return null;
      return [x, z, rnd(0.7, 1.6)];
    });

    // velas junto às lápides
    const graves = t.obstacles.filter((o) => o.kind === OB_GRAVE);
    const candleGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.25, 5).translate(0, 0.12, 0);
    const flameGeo = new THREE.ConeGeometry(0.04, 0.1, 4).translate(0, 0.3, 0);
    const candlePos: [number, number][] = [];
    for (const g of graves) if (Math.random() < 0.45) candlePos.push([g.x + Math.sin(g.rot) * 0.9, g.z + Math.cos(g.rot) * 0.9]);
    const cpos = (i: number): [number, number, number] | null => (i < candlePos.length ? [candlePos[i][0], candlePos[i][1], 1] : null);
    scatter(new THREE.InstancedMesh(candleGeo, new THREE.MeshLambertMaterial({ color: 0xe0d6b0 }), Math.max(1, candlePos.length)), candlePos.length, cpos);
    scatter(new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffb74d }), Math.max(1, candlePos.length)), candlePos.length, cpos);

    // ossos espalhados
    const boneGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.6, 4).rotateZ(Math.PI / 2).translate(0, 0.05, 0);
    scatter(new THREE.InstancedMesh(boneGeo, new THREE.MeshLambertMaterial({ color: 0xcfc6b0 }), 1200), 1200, () => {
      const [x, z] = randPos();
      return [x, z, rnd(0.7, 1.4)];
    });
    const skullGeo = new THREE.IcosahedronGeometry(0.2, 0).translate(0, 0.15, 0);
    scatter(new THREE.InstancedMesh(skullGeo, new THREE.MeshLambertMaterial({ color: 0xd9cfb4, flatShading: true }), 400), 400, () => {
      const [x, z] = randPos();
      return [x, z, rnd(0.8, 1.3)];
    });

    // abóboras com rosto aceso (cemitério)
    const pumpGeo = new THREE.SphereGeometry(0.4, 8, 6).scale(1, 0.75, 1).translate(0, 0.3, 0);
    const pumpFaceGeo = new THREE.BoxGeometry(0.3, 0.12, 0.05).translate(0, 0.3, 0.38);
    const pumps: [number, number][] = [];
    for (let i = 0; i < 900 && pumps.length < 140; i++) {
      const [x, z] = randPos();
      if (t.biomeAt(x, z) === 'cemetery') pumps.push([x, z]);
    }
    const ppos = (i: number): [number, number, number] | null => (i < pumps.length ? [pumps[i][0], pumps[i][1], rnd(0.8, 1.3)] : null);
    const pumpMesh = new THREE.InstancedMesh(pumpGeo, new THREE.MeshLambertMaterial({ color: 0xbf5a12, flatShading: true }), Math.max(1, pumps.length));
    const faceMesh = new THREE.InstancedMesh(pumpFaceGeo, new THREE.MeshBasicMaterial({ color: 0xffc400 }), Math.max(1, pumps.length));
    // mesma matriz para abóbora e rosto
    const mats: THREE.Matrix4[] = pumps.map((_, i) => {
      const p = ppos(i)!;
      q.setFromAxisAngle(up, Math.random() * TAU);
      return new THREE.Matrix4().compose(new THREE.Vector3(p[0], t.height(p[0], p[1]), p[1]), q.clone(), new THREE.Vector3(p[2], p[2], p[2]));
    });
    mats.forEach((m, i) => {
      pumpMesh.setMatrixAt(i, m);
      faceMesh.setMatrixAt(i, m);
    });
    pumpMesh.count = faceMesh.count = mats.length;
    this.staticGroup.add(pumpMesh, faceMesh);
  }

  private syncChests(): void {
    const w = this.world!;
    const t = w.terrain;
    while (this.chests.length < t.chests.length) {
      const c = t.chests[this.chests.length];
      const m = chestModel(c.kind);
      m.group.position.set(c.x, t.height(c.x, c.z), c.z);
      m.group.rotation.y = Math.random() * TAU;
      this.staticGroup.add(m.group);
      this.chests.push({ ...m, opened: false });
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
    const bg = this.scene.background as THREE.Color;
    bg.copy(SKY).lerp(SKY_BLOOD, this.blood);
    this.fog.color.copy(bg);
    this.renderer.setClearColor(bg);
    this.fog.near = lerp(FOG_NEAR, 8, this.fogK);
    this.fog.far = lerp(FOG_FAR, 48, this.fogK);
    (this.moon.material as THREE.MeshBasicMaterial).color.setRGB(lerp(0.95, 0.85, this.blood), lerp(0.92, 0.08, this.blood), lerp(0.84, 0.06, this.blood));
    this.hemi.color.setRGB(lerp(0.44, 0.46, this.blood), lerp(0.5, 0.16, this.blood), lerp(0.69, 0.18, this.blood));
    this.moonLight.color.setRGB(lerp(0.66, 0.8, this.blood), lerp(0.74, 0.22, this.blood), lerp(1, 0.2, this.blood));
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
    this.lantern.intensity = 40 * flick * (w.abilityFlash > 0 ? 1 + w.abilityFlash * 3 : 1);

    // Jogador.
    const pl = this.player!;
    pl.position.set(px, py, pz);
    pl.rotation.y = p.facing;
    const squash = p.sliding ? 0.6 : 1;
    pl.scale.set(1, squash, 1);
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
    for (const b of this.enemyBatches) b.begin();
    for (const b of this.enemyGlow) b?.begin();
    this.eliteRings.begin();
    for (let i = 0; i < e.s.count; i++) {
      if (!e.s.alive[i]) continue;
      const t = e.type[i];
      const x = lerp(e.px[i], e.x[i], alpha);
      const y = lerp(e.py[i], e.y[i], alpha);
      const z = lerp(e.pz[i], e.z[i], alpha);
      const s = e.scale[i];
      const bob = 1 + Math.sin(this.time * 9 + e.phase[i]) * 0.07;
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
      this.enemyBatches[t].push(x, y, z, e.facing[i], s, s * bob, s, r, g, bl);
      // olhos pulsam
      const pulse = 0.8 + Math.sin(this.time * 6 + e.phase[i]) * 0.2;
      this.enemyGlow[t]?.push(x, y, z, e.facing[i], s, s * bob, s, pulse, pulse, pulse);
      if (e.elite[i]) {
        const rr = e.radius[i] * 1.6;
        this.eliteRings.push(x, w.terrain.height(x, z) + 0.1, z, this.time, rr, 1, rr, 1, 0.2, 0.15);
      }
    }
    for (const b of this.enemyBatches) b.end();
    for (const b of this.enemyGlow) b?.end();
    this.eliteRings.end();
  }

  private drawProjectiles(w: World, alpha: number): void {
    const pr = w.proj;
    this.orbs.begin();
    this.discs.begin();
    for (let i = 0; i < pr.s.count; i++) {
      if (!pr.s.alive[i]) continue;
      const x = lerp(pr.px[i], pr.x[i], alpha);
      const y = lerp(pr.py[i], pr.y[i], alpha);
      const z = lerp(pr.pz[i], pr.z[i], alpha);
      const [r, g, b] = hexToRgb(pr.color[i]);
      const s = pr.radius[i];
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
    for (let i = 0; i < gp.s.count; i++) {
      if (!gp.s.alive[i]) continue;
      const x = lerp(gp.px[i], gp.x[i], alpha);
      const y = lerp(gp.py[i], gp.y[i], alpha) + Math.sin(this.time * 4 + i) * 0.12;
      const z = lerp(gp.pz[i], gp.z[i], alpha);
      const rot = this.time * 2.5 + i;
      const type = gp.type[i];
      if (type === PU_GOLD) {
        this.coins.push(x, y, z, rot, 1, 1, 1, 1.2, 0.95, 0.3);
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
        m.lid.rotation.x = -1.9;
        m.glow.visible = false;
        // o mímico vira inimigo: some o "baú"
        if (c.kind === 'mimic') m.group.visible = false;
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
      if (m.kind === 'campfire') {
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

  stats(): { calls: number; tris: number; particles: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, tris: info.triangles, particles: this.particles.active };
  }
}
