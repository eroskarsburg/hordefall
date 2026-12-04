/**
 * Laboratório de heróis (só dev): `npm run dev` e abra /tools/herolab/?ids=lys,ezra,morgana
 * Parâmetros: ids (lista), view = front | game | turn, before (1 = pele pixelada desligada),
 * anim (Idle, Running_A, Cheer…), t (tempo da animação em s), w/h (tamanho do canvas).
 * Escreve window.__ready = true quando o quadro final estiver desenhado (para screenshots).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Assets, makeHero, HERO_LOOKS, type HeroAnim } from '../../src/render/assets';
import { pixelateModelTextures } from '../../src/render/pixelate';
import { pixelSkinState } from '../../src/render/pixelSkin';
import { CHARACTER_BY_ID } from '../../src/content/characters';
import { HeroAnimator } from '../../src/render/heroAnimator';
import { Dribble } from '../../src/render/dribble';
import { HERO_LOOKS as LOOKS } from '../../src/render/assets';
import { JUMP_GRAVITY, JUMP_VELOCITY, PLAYER } from '../../src/content/balance';

const q = new URLSearchParams(location.search);
const ids = (q.get('ids') ?? 'kael,mira,brann').split(',');
const view = q.get('view') ?? 'front';
const anim = (q.get('anim') ?? 'Idle') as HeroAnim;
const t = Number(q.get('t') ?? 0.5);
const W = Number(q.get('w') ?? 1200), H = Number(q.get('h') ?? 700);
const pair = q.get('pair') === '1'; // cada herói duas vezes: antes | depois
pixelSkinState.enabled = q.get('before') !== '1';

const a = new Assets();
const loader = new GLTFLoader();
const files = [...new Set(ids.map((id) => HERO_LOOKS[id]?.model ?? 'kk/Mage.glb'))];
await Promise.all(files.map(async (f) => {
  const g = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/models/${f}`);
  pixelateModelTextures(g.scene);
  a.gltf.set(f, g);
}));

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(1);
r.setSize(W, H);
r.outputColorSpace = THREE.SRGBColorSpace;
r.shadowMap.enabled = true;
document.body.appendChild(r.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(view === 'game' ? 0x0d1018 : 0x1b1622);
scene.add(new THREE.HemisphereLight(0x8090c0, 0x200810, view === 'game' ? 0.6 : 1.1));
const key = new THREE.DirectionalLight(0xffd8b0, view === 'game' ? 1.6 : 2.4);
key.position.set(-3, 6, 5);
key.castShadow = true;
scene.add(key);
const back = new THREE.DirectionalLight(0x9fb4ff, 2.2);
back.position.set(3, 3, -5);
scene.add(back);
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: view === 'game' ? 0x2a2a22 : 0x2b2533 }));
ground.receiveShadow = true;
scene.add(ground);

// colunas: em "turn" cada herói aparece de frente, 3/4 e perfil
const angles = view === 'turn' ? [0, -0.8, -Math.PI / 2, Math.PI] : [view === 'game' ? 0.3 : -0.25];
const gap = 2.4;
const slots: { id: string; x: number; label: string }[] = [];
const rigs: { rig: ReturnType<typeof makeHero>; ang: number }[] = [];
const variants = pair ? [false, true] : [pixelSkinState.enabled];
ids.forEach((id) => variants.forEach((after, vi) => angles.forEach((ang) => {
  const x = slots.length * gap + (pair && vi === 0 && slots.length ? 0.8 : 0);
  pixelSkinState.enabled = after;
  const rig = makeHero(a, id);
  rig.play(anim, 0);
  rig.mixer.update(t);
  rig.root.position.x = x;
  rig.root.rotation.y = ang;
  scene.add(rig.root);
  rigs.push({ rig, ang });
  const name = CHARACTER_BY_ID[id]?.name ?? id;
  slots.push({ id, x, label: angles.length > 1 && ang !== angles[0] ? '' : pair ? `${name} — ${after ? 'depois' : 'antes'}` : name });
})));
const mid = (slots[0].x + slots[slots.length - 1].x) / 2;
const cam = new THREE.PerspectiveCamera(view === 'game' ? 38 : 28, W / H, 0.1, 200);
const span = slots[slots.length - 1].x - slots[0].x + gap + 0.6;
if (view === 'game') {
  // câmera de jogo: alta e atrás, olhando para baixo
  cam.position.set(mid, 9, 10);
  cam.lookAt(mid, 1, 0);
} else {
  const dist = (span / 2) / Math.tan((cam.fov * Math.PI) / 360) / (W / H) * 1.05;
  cam.position.set(mid, 1.6, Math.max(dist, 7));
  cam.lookAt(mid, 1.35, 0);
}
r.render(scene, cam);

const lbl = document.getElementById('lbl')!;
for (const s of slots) {
  if (!s.label) continue;
  const p = new THREE.Vector3(s.x, -0.05, 0.6).project(cam);
  const d = document.createElement('div');
  d.textContent = s.label;
  d.style.left = `${(p.x * 0.5 + 0.5) * W}px`;
  d.style.top = `${(-p.y * 0.5 + 0.5) * H + 4}px`;
  lbl.appendChild(d);
}
/**
 * Demo de locomoção (?demo=1): roteiro parado → corre → pula → cai → pousa → corre → para, com a
 * física do jogo (aceleração, gravidade do pulo). Com ?compare=1, o primeiro herói usa a escolha
 * antiga de animação (lista de prioridades, mistura fixa) e o segundo a máquina de estados nova.
 */
const demo = q.get('demo') === '1';
const compare = q.get('compare') === '1';
const RUN = 7;
let simT = 0;
const sim = { speed: 0, y: 0, vy: 0, onGround: true, x: 0, z: 0, facing: Math.PI / 2 };
/** ?path=curve: corre em curva (a bola segue reta até o próximo toque, que a corrige). */
const curve = q.get('path') === 'curve';
const noJump = q.get('jump') === '0';
const follow = demo && !compare;
const dribbles = rigs.map(({ rig }, i) => {
  if (!demo || !LOOKS[ids[Math.min(i, ids.length - 1)]]?.dribble) return null;
  const d = new Dribble(() => 0);
  scene.add(d.ball);
  void rig;
  return d;
});
if (follow) {
  // chão com marcas para ler o deslocamento
  const grid = new THREE.GridHelper(400, 200, 0x3a3346, 0x2c2636);
  grid.position.y = 0.01;
  scene.add(grid);
}
const anims = rigs.map((x, i) => (compare && i === 0 ? null : new HeroAnimator(x.rig.actions)));
function simStep(dt: number): void {
  const t = simT;
  const wantRun = t > 0.6 && t < (curve ? 7.5 : 3.3);
  const target = wantRun ? RUN : 0;
  const acc = (wantRun ? PLAYER.groundAccel : 3.4) * RUN * dt;
  sim.speed += Math.max(-acc, Math.min(acc, target - sim.speed));
  if (!noJump && !curve && sim.onGround && t >= 1.5 && t - dt < 1.5) {
    sim.vy = JUMP_VELOCITY;
    sim.onGround = false;
  }
  if (!sim.onGround) {
    sim.vy -= JUMP_GRAVITY * dt;
    sim.y += sim.vy * dt;
    if (sim.y <= 0) { sim.y = 0; sim.vy = 0; sim.onGround = true; }
  }
  if (curve && t > 1.4) sim.facing += 0.75 * dt; // curva aberta para a esquerda
  if (follow) {
    sim.x += Math.sin(sim.facing) * sim.speed * dt;
    sim.z += Math.cos(sim.facing) * sim.speed * dt;
  }
  rigs.forEach(({ rig }, i) => {
    if (follow) rig.root.position.set(sim.x, sim.y, sim.z);
    else rig.root.position.y = sim.y;
    rig.root.rotation.order = 'YXZ';
    rig.root.rotation.y = sim.facing; // começa de perfil, correndo para a direita
    const an = anims[i];
    if (an) {
      an.update(dt, { onGround: sim.onGround, vy: sim.vy, speed: sim.speed, runSpeed: RUN, jumpV: JUMP_VELOCITY, facing: sim.facing,
        dashing: false, sliding: false, casting: false, dead: false, victory: false });
      rig.mixer.update(dt);
      rig.root.rotation.x = an.pose.pitch;
      rig.root.rotation.z = an.pose.roll;
      rig.root.scale.set(an.pose.scaleXZ, an.pose.scaleY, an.pose.scaleXZ);
      dribbles[i]?.update(dt, { x: rig.root.position.x, y: 0, z: rig.root.position.z, facing: sim.facing, speed: sim.speed, onGround: sim.onGround,
        phase: an.stridePhase, moving: an.state === 'locomotion' || an.state === 'land' });
    } else {
      // sistema antigo (renderer.ts antes da máquina de estados)
      const a = !sim.onGround ? 'Jump_Idle' : sim.speed > RUN * 0.55 ? 'Running_A' : sim.speed > 0.6 ? 'Walking_A' : 'Idle';
      rig.play(a as never);
      rig.mixer.update(dt * (a === 'Running_A' ? Math.max(0.8, sim.speed / (RUN * 0.9)) : 1));
    }
  });
  simT += dt;
}
if (demo && !follow) {
  // câmera mais aberta: o pulo sobe ~1,9 m
  cam.position.set(mid, 2.4, cam.position.z * 1.7);
  cam.lookAt(mid, 2.0, 0);
  lbl.querySelectorAll('div').forEach((d) => { d.style.top = `${H - 40}px`; });
}
if (follow) lbl.innerHTML = '';
if (compare) {
  // rótulos antes/depois
  lbl.querySelectorAll('div').forEach((d, i) => { d.textContent = i === 0 ? 'antes (lista de prioridades)' : 'depois (máquina de estados)'; });
}

/** Quadro para GIFs: tempo da animação e giro extra (rad) de todos os heróis. */
(window as unknown as { __frame: (t: number, yaw: number) => void }).__frame = (t, yaw) => {
  if (demo) {
    while (simT < t) simStep(1 / 120);
    if (follow) {
      // câmera acompanha o herói (de lado, ou de cima no modo jogo)
      const hx = sim.x, hz = sim.z;
      if (view === 'game') cam.position.set(hx + 3.6, 5.4, hz + 4.6);
      else cam.position.set(hx + 0.8, 2.0, hz + 7.5);
      cam.lookAt(hx, view === 'game' ? 1 : 1.7, hz);
    }
  } else {
    for (const { rig, ang } of rigs) {
      rig.mixer.setTime(t);
      rig.root.rotation.y = ang + yaw;
    }
  }
  r.render(scene, cam);
};
(window as unknown as { __ready: boolean }).__ready = true;

