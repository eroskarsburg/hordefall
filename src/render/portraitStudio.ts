import * as THREE from 'three';
import { CATEGORY_INFO } from '../content/enemies';
import type { EnemyDef } from '../content/types';
import { ENEMY_ART } from './art';
import { bakedMaterial, makeHero, type Assets } from './assets';

/**
 * Renderiza retratos (PNG em data URL) dos modelos 3D para o bestiário e a seleção de heróis:
 * fundo transparente, luz principal quente, contraluz na cor da categoria e câmera levemente
 * de baixo para cima (deixa as criaturas mais ameaçadoras).
 */
export class PortraitStudio {
  private readonly r: THREE.WebGLRenderer;
  private readonly cache = new Map<string, string>();

  constructor(private readonly a: Assets) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.r.setPixelRatio(1);
    this.r.setClearColor(0x000000, 0);
    this.r.outputColorSpace = THREE.SRGBColorSpace;
  }

  private shoot(obj: THREE.Object3D, rim: number, w: number, h: number, bust: boolean): string {
    this.r.setSize(w, h, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0x8090c0, 0x200810, 1.1));
    const key = new THREE.DirectionalLight(0xffd8b0, 2.6);
    key.position.set(-2, 3, 4);
    const back = new THREE.DirectionalLight(rim, 4.5);
    back.position.set(2.5, 2, -4);
    const under = new THREE.PointLight(rim, 6, 10, 2);
    scene.add(key, back, under);
    scene.add(obj);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 200);
    const target = bust ? new THREE.Vector3(c.x, box.min.y + size.y * 0.7, c.z) : c;
    const span = bust ? size.y * 0.62 : Math.max(size.y, size.x * 0.9, size.z * 0.7);
    const dist = (span / 2) / Math.tan((cam.fov * Math.PI) / 360) * (bust ? 1.15 : 1.25);
    cam.position.set(target.x + dist * 0.42, target.y - span * 0.08, target.z + dist * 0.9);
    cam.lookAt(target);
    under.position.set(c.x, box.min.y - 0.2, c.z + size.z);
    this.r.render(scene, cam);
    return this.r.domElement.toDataURL('image/png');
  }

  enemy(def: EnemyDef): string {
    const k = 'e:' + def.id;
    let url = this.cache.get(k);
    if (url) return url;
    const art = ENEMY_ART[def.id] ?? ENEMY_ART.ghoul;
    const baked = this.a.bake(art.model, { ...art, frames: art.clip ? 8 : 1 });
    const g = new THREE.Group();
    const f = Math.min(2, baked.groups[0].frames.length - 1);
    for (const grp of baked.groups) g.add(new THREE.Mesh(grp.frames[f], bakedMaterial(grp)));
    g.rotation.y = -0.35;
    const rim = new THREE.Color(CATEGORY_INFO[def.category].color).getHex();
    url = this.shoot(g, rim, 220, 240, false);
    this.cache.set(k, url);
    return url;
  }

  /** `bust`: só tronco e rosto (abas); senão corpo inteiro (ficha do herói). */
  hero(id: string, color: number, bust = true): string {
    const k = `h:${id}:${bust}`;
    let url = this.cache.get(k);
    if (url) return url;
    const rig = makeHero(this.a, id);
    rig.play(bust ? 'Idle' : 'Cheer', 0);
    rig.mixer.update(bust ? 0.6 : 0.9);
    rig.root.rotation.y = -0.3;
    url = this.shoot(rig.root, color, bust ? 300 : 420, bust ? 330 : 520, bust);
    this.cache.set(k, url);
    return url;
  }
}
