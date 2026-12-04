import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HeroAnimator, LEDGE_GRACE, type AnimInput } from '../src/render/heroAnimator';
import { JUMP_GRAVITY, JUMP_VELOCITY } from '../src/content/balance';

const CLIPS = ['Idle', 'Walking_A', 'Running_A', 'Jump_Idle', 'Dodge_Forward', 'Spellcast_Shoot', 'Death_A', 'Cheer'];

/** Ações reais do three com clipes de 1 s que só giram um osso (o suficiente para a mixer). */
function makeActions(): Map<string, THREE.AnimationAction> {
  const root = new THREE.Object3D();
  const bone = new THREE.Object3D();
  bone.name = 'b';
  root.add(bone);
  const mixer = new THREE.AnimationMixer(root);
  const m = new Map<string, THREE.AnimationAction>();
  for (const n of CLIPS) {
    const track = new THREE.NumberKeyframeTrack('b.position[x]', [0, 1], [0, 1]);
    m.set(n, mixer.clipAction(new THREE.AnimationClip(n, 1, [track])));
  }
  return m;
}

const RUN = 7;
const base = (o: Partial<AnimInput> = {}): AnimInput => ({
  onGround: true, vy: 0, speed: 0, runSpeed: RUN, jumpV: JUMP_VELOCITY, facing: 0,
  dashing: false, sliding: false, casting: false, dead: false, victory: false, ...o,
});
const DT = 1 / 60;
const sumWeights = (a: HeroAnimator) => CLIPS.reduce((s, n) => s + a.weightOf(n), 0);

describe('máquina de estados do herói', () => {
  it('parado → correndo mistura idle/andar/correr e os pesos somam 1', () => {
    const a = new HeroAnimator(makeActions());
    for (let i = 0; i < 60; i++) a.update(DT, base({ speed: 0 }));
    expect(a.weightOf('Idle')).toBeGreaterThan(0.95);
    // a meia velocidade, andar e correr dividem o peso
    for (let i = 0; i < 60; i++) a.update(DT, base({ speed: RUN * 0.5 }));
    expect(a.weightOf('Walking_A')).toBeGreaterThan(0.2);
    expect(a.weightOf('Running_A')).toBeGreaterThan(0.2);
    for (let i = 0; i < 60; i++) a.update(DT, base({ speed: RUN }));
    expect(a.weightOf('Running_A')).toBeGreaterThan(0.95);
    expect(sumWeights(a)).toBeCloseTo(1, 5);
  });

  it('pulo completo: jump → fall → land → locomoção, com a física do jogo', () => {
    const a = new HeroAnimator(makeActions());
    for (let i = 0; i < 30; i++) a.update(DT, base({ speed: RUN }));
    const seen: string[] = [];
    let vy = JUMP_VELOCITY, y = 0, onGround = false;
    for (let i = 0; i < 200; i++) {
      if (!onGround) {
        vy -= JUMP_GRAVITY * DT;
        y += vy * DT;
        if (y <= 0) { y = 0; onGround = true; }
      }
      a.update(DT, base({ speed: RUN, vy: onGround ? 0 : vy, onGround }));
      if (seen[seen.length - 1] !== a.state) seen.push(a.state);
    }
    expect(seen).toEqual(['jump', 'fall', 'land', 'locomotion']);
    expect(sumWeights(a)).toBeCloseTo(1, 5);
  });

  it('decolagem amassa (antecipação) e depois estica; pouso forte amassa mais', () => {
    const a = new HeroAnimator(makeActions());
    a.update(DT, base());
    a.update(DT, base({ onGround: false, vy: JUMP_VELOCITY }));
    expect(a.pose.scaleY).toBeLessThan(0.9);
    let max = 0;
    for (let i = 0; i < 20; i++) {
      a.update(DT, base({ onGround: false, vy: JUMP_VELOCITY * 0.8 }));
      max = Math.max(max, a.pose.scaleY);
    }
    expect(max).toBeGreaterThan(1.03);
    // pouso caindo rápido
    a.update(DT, base({ onGround: false, vy: -JUMP_VELOCITY }));
    a.update(DT, base({ onGround: true }));
    a.update(DT, base({ onGround: true }));
    expect(a.pose.scaleY).toBeLessThan(0.88);
    // volume conservado
    expect(a.pose.scaleXZ * a.pose.scaleXZ * a.pose.scaleY).toBeCloseTo(1, 2);
  });

  it('degrau ou rampa: sair do chão sem pular não troca para a queda antes do LEDGE_GRACE', () => {
    const a = new HeroAnimator(makeActions());
    for (let i = 0; i < 10; i++) a.update(DT, base({ speed: RUN }));
    let t = 0;
    while (t < LEDGE_GRACE - 2 * DT) {
      a.update(DT, base({ speed: RUN, onGround: false, vy: -1 }));
      t += DT;
    }
    expect(a.state).toBe('locomotion');
    for (let i = 0; i < 6; i++) a.update(DT, base({ speed: RUN, onGround: false, vy: -2 }));
    expect(a.state).toBe('fall');
  });

  it('pulo dentro do coyote time também entra em jump', () => {
    const a = new HeroAnimator(makeActions());
    a.update(DT, base({ speed: RUN }));
    a.update(DT, base({ speed: RUN, onGround: false, vy: -0.3 })); // saiu da borda
    a.update(DT, base({ speed: RUN, onGround: false, vy: JUMP_VELOCITY })); // pulou no coyote
    expect(a.state).toBe('jump');
  });

  it('dash e morte interrompem a locomoção', () => {
    const a = new HeroAnimator(makeActions());
    a.update(DT, base({ speed: RUN, dashing: true }));
    expect(a.state).toBe('dash');
    for (let i = 0; i < 30; i++) a.update(DT, base({ speed: RUN }));
    expect(a.state).toBe('locomotion');
    a.update(DT, base({ dead: true }));
    expect(a.state).toBe('dead');
  });
});
