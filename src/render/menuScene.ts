import * as THREE from 'three';
import { bakedMaterial, makeHero, type Assets, type HeroRig } from './assets';
import { P_ADD, P_STRETCH } from './sprites';
import { CELL } from './vfxAtlas';
import { VfxArt } from './vfxStyles';

/**
 * Cena da tela inicial: o herói diante de uma catedral em ruínas, sob chuva, névoa, cinzas e
 * relâmpagos. Usa os mesmos modelos do jogo e o sistema de VFX (chuva/cinza/raios em sprites).
 */
export class MenuScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  private readonly vfx: VfxArt;
  private hero: HeroRig | null = null;
  private heroId = '';
  private readonly heroSlot = new THREE.Group();
  private readonly hemi: THREE.HemisphereLight;
  private readonly moon: THREE.DirectionalLight;
  private readonly torches: THREE.PointLight[] = [];
  private t = 0;
  private boltT = 3;
  private flash = 0;
  private readonly fog: THREE.FogExp2;
  /** Trovão (som), chamado a cada relâmpago. */
  onThunder: (() => void) | null = null;

  constructor(private readonly a: Assets) {
    this.fog = new THREE.FogExp2(0x0b0e16, 0.032);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x07080d);
    this.hemi = new THREE.HemisphereLight(0x6a7aa0, 0x1a0e0a, 0.7);
    // luz quente de recorte no herói (lanterna)
    const key = new THREE.PointLight(0xffb070, 14, 9, 1.4);
    key.position.set(4, 3.5, 3);
    this.scene.add(key);
    this.moon = new THREE.DirectionalLight(0x9fb4ff, 0.9);
    this.moon.position.set(-12, 20, -18);
    this.scene.add(this.hemi, this.moon, this.heroSlot);

    // chão: terra escura com a textura do terreno
    const tex = a.tex.ground.clone();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);
    tex.needsUpdate = true;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex, color: 0x6a6a72 }));
    this.scene.add(ground);

    const place = (path: string, x: number, z: number, s: number, ry = 0, rx = 0, rz = 0, tint?: number) => {
      const baked = a.bake(path, tint ? { tint } : {});
      for (const g of baked.groups) {
        const m = new THREE.Mesh(g.frames[0], bakedMaterial(g));
        m.position.set(x, 0, z);
        m.rotation.set(rx, ry, rz);
        m.scale.setScalar(s);
        this.scene.add(m);
      }
    };
    // catedral em ruínas: cripta grande ao fundo, arco à frente, colunas quebradas e tombadas
    place('hw/crypt.gltf', 1, -26, 2.4, 0);
    place('hw/arch.gltf', 2.5, -11, 2.1, 0);
    for (let k = 0; k < 6; k++) {
      const side = k % 2 ? 1 : -1;
      const z = -9 - Math.floor(k / 2) * 5;
      const broken = k === 3 || k === 4;
      place('dg/pillar_decorated.glb', 2.5 + side * 7, z, 1.5, Math.random() * 3, broken ? side * 0.5 : 0, broken ? 0.25 : 0, 0x8a8490);
    }
    place('dg/rubble_large.glb', 10, -8, 1.3, 1);
    place('dg/rubble_large.glb', -5, -11, 1.2, 2);
    for (let k = 0; k < 14; k++) {
      const x = (Math.random() - 0.5) * 30;
      const z = -2 - Math.random() * 22;
      if (Math.abs(x) < 4 && z > -12) continue;
      place(['hw/gravestone.gltf', 'hw/grave_A.gltf', 'hw/gravemarker_A.gltf', 'hw/grave_B.gltf'][k % 4], x, z, 1.2, (Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.15);
    }
    place('hw/tree_dead_large.gltf', -11, -9, 1.6, 0.5);
    place('hw/tree_dead_large_decorated.gltf', 12, -13, 1.7, 2);
    place('hw/tree_dead_medium.gltf', 9, -3, 1.4, 1);
    for (const [x, z] of [[0, -10], [5, -10], [1.2, -18], [3.8, -18]] as const) place('hw/candle_triple.gltf', x, z, 1.3, Math.random() * 3);
    place('hw/skull_candle.gltf', 5.2, -2.5, 1.1, 0.4);
    // tochas tremulando
    for (const x of [-0.7, 5.7]) {
      place('dg/torch_lit.glb', x, -10.6, 2.2);
      const l = new THREE.PointLight(0xff8a3a, 22, 20, 1.5);
      l.position.set(x, 2.4, -10.2);
      this.torches.push(l);
      this.scene.add(l);
    }
    // a lua
    const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: 0xd6e0ff, fog: false }));
    moonDisc.position.set(-30, 34, -90);
    this.scene.add(moonDisc);

    this.vfx = new VfxArt(this.scene);
    this.vfx.fx.density = 1;
  }

  /** Troca o herói em destaque (seleção de personagem). */
  setHero(id: string): void {
    if (id === this.heroId) return;
    this.heroId = id;
    this.heroSlot.clear();
    this.hero = makeHero(this.a, id);
    this.hero.root.position.set(2.6, 0, 0);
    this.hero.root.rotation.y = -0.35;
    this.heroSlot.add(this.hero.root);
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t;
    // câmera: dolly lento em arco, levemente abaixo, olhando o herói e a catedral
    const a = Math.sin(t * 0.07) * 0.18;
    this.camera.position.set(-1.5 + Math.sin(a) * 6, 2.8 + Math.sin(t * 0.11) * 0.2, 10.5);
    this.camera.lookAt(1.2, 2.6, -6);
    this.hero?.mixer.update(dt);
    if (this.hero && this.hero.current !== 'Idle') this.hero.play('Idle');

    for (const [k, l] of this.torches.entries()) l.intensity = 14 + Math.sin(t * 13 + k * 2) * 2 + Math.sin(t * 7.7 + k) * 2.5;

    // relâmpago: clarão + raio no horizonte + trovão
    this.boltT -= dt;
    if (this.boltT <= 0) {
      this.boltT = 4 + Math.random() * 6;
      this.flash = 1;
      const x = (Math.random() - 0.5) * 60;
      this.vfx.bolts.add(x, 40, -70, x + (Math.random() - 0.5) * 10, 0, -60, 0xc8d8ff, 4);
      this.vfx.bolts.add(x, 40, -70, x + (Math.random() - 0.5) * 18, 12, -64, 0xc8d8ff, 2.5);
      setTimeout(() => this.onThunder?.(), 300 + Math.random() * 600);
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const f = this.flash * (0.6 + Math.random() * 0.4);
    this.hemi.intensity = 0.7 + f * 2.5;
    (this.scene.background as THREE.Color).setRGB(0.027 + f * 0.25, 0.031 + f * 0.27, 0.05 + f * 0.33);
    this.fog.color.copy(this.scene.background as THREE.Color);

    // chuva, cinzas e névoa
    this.vfx.begin(t, null);
    for (let k = 0; k < 9; k++) {
      this.vfx.fx.emit(CELL.SPARK, P_ADD | P_STRETCH, (Math.random() - 0.5) * 34, 14, -12 + Math.random() * 22, -2, -32, 0, 0.6, 0.06, 0.06, 0x9fb4d8, 0x9fb4d8, 0.35);
    }
    if (Math.random() < 0.4) this.vfx.fx.emit(CELL.GLOW, 0, (Math.random() - 0.5) * 20, 6, -10 + Math.random() * 14, 0.3, -0.6, 0, 6, 0.12, 0.08, 0x9a9aa8, 0x9a9aa8, 0.6);
    if (Math.random() < 0.06) this.vfx.fx.emit(CELL.SMOKE, 0, (Math.random() - 0.5) * 24, 0.6, -14 + Math.random() * 18, 0.25, 0, 0, 9, 6, 11, 0x5a6478, 0x2a3040, 0.16, 0, 0, 0);
    // velas: brilho
    for (const [x, z] of [[0, -10], [5, -10], [1.2, -18], [3.8, -18], [5.2, -2.5]] as const) this.vfx.add.bill(CELL.GLOW, x, 0.9, z, 1.2 + Math.sin(t * 9 + x) * 0.1, 0, 0xffb74d, 0.55, 1.2);
    for (const x of [-0.7, 5.7]) this.vfx.add.bill(CELL.FLAME, x, 2.55, -10.55, 0.9 + Math.sin(t * 11 + x) * 0.12, Math.sin(t * 5 + x) * 0.15, 0xff9e40, 0.9, 1.4);
    this.vfx.end(dt);
  }
}
