import * as THREE from 'three';
import { ENEMIES } from '../content/enemies';
import { ENEMY_CAP, PROJ_CAP, PICKUP_CAP, AREA_CAP, AR_BLAST, AR_MINE, AR_POOL, AR_STRIKE, AR_TELEGRAPH, PU_GOLD, PU_HEART, PU_MAGNET, PU_XP } from '../game/stores';
import { MAP_HALF, PLAY_HALF, type Terrain } from '../game/terrain';
import { CONE_HALF, auraRadius, laserLength, orbitRadius } from '../game/weapons';
import type { World } from '../game/world';
import { Cones, Lightning, Particles } from './effects';
import { InstanceBatch, hexToRgb } from './instancing';
import { chestModel, enemyGeometry, pillarGeometry, playerModel, rockGeometry, shrineModel, treeGeometry } from './models';

export type Quality = 'low' | 'medium' | 'high';

const SKY = 0xa9d6f5;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

const SHRINE_COLORS = { power: 0x40c4ff, greed: 0xffd740, curse: 0xff1744 } as const;

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
  yaw = 0;
  pitch = 0.42;
  dist = 14;
  private shakeT = 0;
  shakeScale = 1;
  private readonly sun: THREE.DirectionalLight;
  private quality: Quality = 'medium';

  private world: World | null = null;
  private staticGroup = new THREE.Group();
  private readonly enemyBatches: InstanceBatch[];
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
  private readonly blob: THREE.Mesh;
  private chests: { group: THREE.Group; lid: THREE.Object3D; glow: THREE.Mesh; opened: boolean }[] = [];
  private shrines: { group: THREE.Group; crystal: THREE.Mesh; fill: THREE.Mesh; used: boolean }[] = [];
  private readonly camTarget = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(SKY);
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 70, 190);

    this.scene.add(new THREE.HemisphereLight(0xdff3ff, 0x5d7a3a, 1.6));
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.near = 1;
    sc.far = 160;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.staticGroup);

    const lambert = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.enemyBatches = ENEMIES.map((d) => {
      const isBoss = d.behavior === 'boss' || d.behavior === 'miniboss';
      const b = new InstanceBatch(enemyGeometry(d.shape, d.color), lambert(), isBoss ? 8 : ENEMY_CAP);
      b.mesh.castShadow = true;
      this.scene.add(b.mesh);
      return b;
    });

    // Mistura alfa "normal" fora da fila transparente: desenha antes dos inimigos, por cima do chão.
    const alphaBlend = (opacity: number, opts: THREE.MeshBasicMaterialParameters = {}) =>
      new THREE.MeshBasicMaterial({
        blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        transparent: false, opacity, depthWrite: false, depthTest: false, ...opts,
      });

    this.eliteRings = new InstanceBatch(new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2), alphaBlend(0.9), 64);
    this.eliteRings.mesh.renderOrder = -10;
    this.orbs = new InstanceBatch(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), PROJ_CAP);
    this.discs = new InstanceBatch(new THREE.CylinderGeometry(1, 1, 0.18, 12), new THREE.MeshBasicMaterial(), 256);
    this.gems = new InstanceBatch(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshLambertMaterial({ emissive: 0x222222 }), PICKUP_CAP);
    this.coins = new InstanceBatch(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ emissive: 0x332200 }), PICKUP_CAP);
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
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    this.scene.add(this.aura, this.blob);
    this.resize();
  }

  setQuality(q: Quality): void {
    this.quality = q;
    const pr = Math.min(window.devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.25 : 0.8);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = q === 'high';
    this.sun.castShadow = q === 'high';
    this.blob.visible = q !== 'high';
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
    this.buildTerrain(world.terrain);
    if (this.player) this.scene.remove(this.player);
    this.player = playerModel(world.player.char.color);
    this.scene.add(this.player);
    this.yaw = 0;
    this.camTarget.set(world.player.x, world.player.y + 1.5, world.player.z);
    this.setQuality(this.quality);
  }

  private buildTerrain(t: Terrain): void {
    const seg = 200;
    const geo = new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const grassA = new THREE.Color(0x7cb342);
    const grassB = new THREE.Color(0x9ccc65);
    const low = new THREE.Color(0x558b2f);
    const rock = new THREE.Color(0x8d8a7f);
    const edge = new THREE.Color(0x6d6875);
    const sand = new THREE.Color(0xd7c58b);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = t.height(x, z);
      pos.setY(i, h);
      const slope = Math.hypot(t.gradX(x, z), t.gradZ(x, z));
      const n = Math.sin(x * 0.37 + z * 0.11) * Math.cos(z * 0.29 - x * 0.07) * 0.5 + 0.5;
      c.copy(grassA).lerp(grassB, n * 0.7);
      if (h < -3) c.lerp(low, Math.min(1, (-3 - h) / 4));
      if (h > 6) c.lerp(sand, Math.min(0.5, (h - 6) / 10));
      if (slope > 0.45) c.lerp(rock, Math.min(1, (slope - 0.45) * 2.5));
      const border = Math.max(Math.abs(x), Math.abs(z));
      if (border > PLAY_HALF) c.lerp(edge, Math.min(1, (border - PLAY_HALF) / 6));
      const speck = 0.94 + ((i * 2654435761) % 1000) / 1000 * 0.12;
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

    // Barreira do mapa.
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x9fe3ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
    for (let k = 0; k < 4; k++) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(PLAY_HALF * 2, 30), wallMat);
      const a = (k * Math.PI) / 2;
      wall.position.set(Math.sin(a) * (PLAY_HALF + 0.6), 10, Math.cos(a) * (PLAY_HALF + 0.6));
      wall.rotation.y = a;
      this.staticGroup.add(wall);
    }

    // Obstáculos instanciados.
    const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const kinds = [rockGeometry(), treeGeometry(), pillarGeometry()];
    const counts = [0, 0, 0];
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
    for (const o of t.obstacles) {
      const m = meshes[o.kind];
      const y = t.height(o.x, o.z);
      if (o.kind === 0) {
        e.set(o.rot * 0.3, o.rot, o.rot * 0.2);
        q.setFromEuler(e);
        mat.compose(new THREE.Vector3(o.x, y + o.h * 0.35, o.z), q, new THREE.Vector3(o.r, o.h, o.r));
      } else if (o.kind === 1) {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.rot);
        mat.compose(new THREE.Vector3(o.x, y - 0.1, o.z), q, new THREE.Vector3(o.r * 4.5, o.h, o.r * 4.5));
      } else {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.rot);
        mat.compose(new THREE.Vector3(o.x, y, o.z), q, new THREE.Vector3(o.r * 1.4, o.h, o.r * 1.4));
      }
      m.setMatrixAt(m.count++, mat);
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;

    // Tufos de grama decorativos.
    const tuftGeo = new THREE.ConeGeometry(0.12, 0.6, 3);
    tuftGeo.translate(0, 0.3, 0);
    const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshLambertMaterial({ color: 0x689f38 }), 3000);
    for (let i = 0; i < 3000; i++) {
      const x = (Math.random() * 2 - 1) * PLAY_HALF;
      const z = (Math.random() * 2 - 1) * PLAY_HALF;
      const s = 0.6 + Math.random() * 0.9;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * TAU);
      mat.compose(new THREE.Vector3(x, t.height(x, z), z), q, new THREE.Vector3(s, s, s));
      tufts.setMatrixAt(i, mat);
    }
    this.staticGroup.add(tufts);

    for (const s of t.shrines) {
      const m = shrineModel(SHRINE_COLORS[s.kind]);
      m.group.position.set(s.x, t.height(s.x, s.z), s.z);
      this.staticGroup.add(m.group);
      this.shrines.push({ ...m, used: false });
    }
    this.syncChests();
  }

  private syncChests(): void {
    const w = this.world!;
    const t = w.terrain;
    while (this.chests.length < t.chests.length) {
      const c = t.chests[this.chests.length];
      const m = chestModel();
      m.group.position.set(c.x, t.height(c.x, c.z), c.z);
      m.group.rotation.y = Math.random() * TAU;
      if (!c.free) (m.glow.material as THREE.MeshBasicMaterial).color.set(0xfff8e1);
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

  render(alpha: number, dt: number): void {
    const w = this.world;
    this.time += dt;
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

    this.sun.position.set(px + 30, py + 55, pz + 18);
    this.sun.target.position.set(px, py, pz);

    // Jogador.
    const pl = this.player!;
    pl.position.set(px, py, pz);
    pl.rotation.y = p.facing;
    const squash = p.sliding ? 0.6 : 1;
    pl.scale.set(1, squash, 1);
    pl.visible = !(p.iframes > 0 && p.hurtFlash > 0 && Math.floor(this.time * 30) % 2 === 0);
    this.blob.position.set(px, w.terrain.height(px, pz) + 0.06, pz);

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
          r = 1.5; g = 1.25; bl = 0.6;
        }
        if (e.burnT[i] > 0) {
          r *= 1.5; g *= 0.85; bl *= 0.6;
        }
        if (e.slowT[i] > 0) {
          r *= 0.7; g *= 0.95; bl *= 1.6;
        }
      }
      this.enemyBatches[t].push(x, y, z, e.facing[i], s, s * bob, s, r, g, bl);
      if (e.elite[i]) {
        const rr = e.radius[i] * 1.6;
        this.eliteRings.push(x, w.terrain.height(x, z) + 0.1, z, this.time, rr, 1, rr, 1, 0.75, 0.2);
      }
    }
    for (const b of this.enemyBatches) b.end();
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
      let r = 0.3, g = 0.8, b = 1.2, s = 1;
      if (type === PU_XP) {
        const v = gp.value[i];
        if (v >= 25) { r = 1.3; g = 0.3; b = 0.4; s = 1.6; }
        else if (v >= 5) { r = 0.4; g = 1.3; b = 0.5; s = 1.25; }
        if (v >= 100) s = 2.2;
      } else if (type === PU_HEART) { r = 1.4; g = 0.2; b = 0.3; s = 1.5; }
      else if (type === PU_MAGNET) { r = 0.9; g = 0.4; b = 1.4; s = 1.6; }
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
      }
      if (!c.opened) {
        (m.glow.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(this.time * 3 + i) * 0.06;
        m.group.visible = true;
      }
    }
    for (let i = 0; i < this.shrines.length; i++) {
      const s = t.shrines[i];
      const m = this.shrines[i];
      if (s.used && !m.used) {
        m.used = true;
        (m.crystal.material as THREE.MeshLambertMaterial).emissiveIntensity = 0;
        (m.crystal.material as THREE.MeshLambertMaterial).color.set(0x616161);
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
  }

  stats(): { calls: number; tris: number; particles: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, tris: info.triangles, particles: this.particles.active };
  }
}
