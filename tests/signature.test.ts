import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { CHARACTER_BY_ID } from '../src/content/characters';
import { BASE_WEAPONS, WEAPONS, WEAPON_BY_ID } from '../src/content/weapons';
import { VFX } from '../src/content/vfx';
import { damagePlayer, spawnEnemyById } from '../src/game/combat';
import { PK_BOUNCE } from '../src/game/stores';
import type { InputFrame } from '../src/game/player';
import { World } from '../src/game/world';
import { ClipHeroAnimator, type ClipInput } from '../src/render/clipHero';
import { ICON_PATHS } from '../src/ui/iconPaths';
import { iconSvg } from '../src/ui/icons';

const LOTE = ['capivarao', 'pombo', 'mumia', 'renato'];
const idle: InputFrame = { mx: 0, mz: 0, jump: false, jumpHeld: false, dash: false, dashHeld: false, slideHeld: false, interact: false, ability: false, aimX: 0, aimZ: 1 };

function arena(id: string, foes = 6, dist = 3.5, hp = 5000): World {
  const w = new World({ seed: 11, character: CHARACTER_BY_ID[id] });
  w.godMode = true;
  for (let k = 0; k < foes; k++) {
    const a = (k / foes) * Math.PI * 2;
    const i = spawnEnemyById(w, 'ghoul', w.player.x + Math.sin(a) * dist, w.player.z + Math.cos(a) * dist);
    w.enemies.hp[i] = w.enemies.maxHp[i] = hp;
  }
  return w;
}
const run = (w: World, secs: number, input = idle) => {
  for (let k = 0; k < secs * 60; k++) {
    if (w.state !== 'playing') w.choose(0);
    w.step(input, 1 / 60);
  }
};

describe('heróis do lote 1', () => {
  it('têm arma própria, que não cai no sorteio dos outros, com evolução e ícones', () => {
    for (const id of LOTE) {
      const c = CHARACTER_BY_ID[id];
      const d = WEAPON_BY_ID[c.weapon];
      expect(d.hero).toBe(id);
      expect(BASE_WEAPONS).not.toContain(d);
      expect(WEAPON_BY_ID[d.evolution!.into].evolved).toBe(true);
      for (const ic of [c.weapon, d.evolution!.into, c.ability.id, c.relic.id]) {
        const fallback = iconSvg('nao_existe', 0xffffff).length;
        expect(ICON_PATHS[ic] || iconSvg(ic, 0xffffff).length > fallback + 40, ic).toBeTruthy();
      }
    }
    expect(BASE_WEAPONS.length).toBe(WEAPONS.filter((w) => !w.evolved).length - LOTE.length);
  });

  it.each(LOTE)('%s: avisa o golpe e causa dano só depois da preparação', (id) => {
    const w = arena(id);
    const weapon = CHARACTER_BY_ID[id].weapon;
    let t0 = -1;
    for (let k = 0; k < 240 && !w.damageBy[weapon]; k++) {
      w.step(idle, 1 / 60);
      if (t0 < 0 && w.attackSeq > 0) t0 = w.time;
    }
    expect(w.damageBy[weapon]).toBeGreaterThan(0);
    expect(w.time - t0).toBeGreaterThan(0.1);
    run(w, 10);
    expect(w.attackSeq).toBeGreaterThan(6);
  });

  it('a bola do Renato quica em inimigos diferentes', () => {
    const w = arena('renato', 5, 6);
    const hit = new Set<number>();
    for (let k = 0; k < 90; k++) {
      w.step(idle, 1 / 60);
      for (let i = 0; i < w.proj.s.count; i++) if (w.proj.kind[i] === PK_BOUNCE && w.proj.last0[i] >= 0) hit.add(w.proj.last0[i]);
    }
    expect(hit.size).toBeGreaterThanOrEqual(3);
  });

  it('a bolha da Múmia sorteia os quatro sonhos', () => {
    const w = arena('mumia', 10, 5, 1e6);
    const seen = new Set<string>();
    w.fx = { ...w.fx, lightning: () => void seen.add('raio') } as World['fx'];
    for (let k = 0; k < 60 * 40; k++) {
      if (w.state !== 'playing') w.choose(0);
      w.step(idle, 1 / 60);
      for (let i = 0; i < w.proj.s.count; i++) if (w.proj.s.alive[i] && w.proj.art[i] === VFX.SHEEP) seen.add('ovelha');
      for (let i = 0; i < w.areas.s.count; i++) if (w.areas.s.alive[i]) seen.add(w.areas.art[i] === VFX.DREAM ? 'sono' : w.areas.color[i] === 0xff80ab ? 'explosao' : 'outro');
    }
    for (const k of ['raio', 'ovelha', 'sono', 'explosao']) expect(seen, k).toContain(k);
  });

  it('Preleção soma e depois devolve os atributos, mesmo renovada', () => {
    const w = arena('renato', 0);
    const base = w.player.stats.get('damage');
    for (const again of [false, true]) {
      w.abilityCd = 0;
      run(w, 0.1, { ...idle, ability: true });
      run(w, again ? 0.5 : 2);
      expect(w.player.stats.get('damage')).toBeCloseTo(base + 0.4, 5);
    }
    run(w, 7);
    expect(w.player.stats.get('damage')).toBeCloseTo(base, 5);
  });

  it.each(['capivarao', 'pombo', 'mumia'])('%s: a habilidade fere a horda', (id) => {
    const w = arena(id, 8, 6);
    w.abilityCd = 0;
    run(w, 1.2, { ...idle, ability: true });
    expect(w.castSeq).toBe(1);
    expect((w.damageBy.habilidade ?? 0) + (w.damageBy.ambiente ?? 0)).toBeGreaterThan(100);
  });

  it('relíquias: bloqueio, bocejo e entrega', () => {
    const c = arena('capivarao', 0);
    c.godMode = false;
    const hp = c.player.hp;
    damagePlayer(c, 20);
    expect(c.player.hp).toBe(hp);
    expect(c.blockSeq).toBe(1);
    c.player.iframes = 0;
    damagePlayer(c, 20);
    expect(c.player.hp).toBeLessThan(hp);

    const m = arena('mumia', 4, 2.5);
    m.godMode = false;
    damagePlayer(m, 5);
    m.godMode = true;
    run(m, 0.5);
    expect(m.enemies.slowT.some((v) => v > 0)).toBe(true);

    const p = arena('pombo', 0);
    run(p, 31);
    expect(p.deliveries).toBe(1);
  });
});

// ---------------- animação com os GLBs de verdade

async function clips(id: string) {
  const buf = readFileSync(`public/assets/models/lote1/${id}.glb`);
  // sem imagens: o Node não decodifica textura, e aqui só interessam ossos e clipes
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString());
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.emissiveTexture; }
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const bin = buf.subarray(20 + len);
  const head = Buffer.alloc(20);
  buf.copy(head, 0, 0, 20);
  head.writeUInt32LE(20 + j.length + bin.length, 8);
  head.writeUInt32LE(j.length, 12);
  const all = Buffer.concat([head, j, bin]);
  return new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer, '');
}

const LOOK = { scale: 1.6, stride: 2, hit: 0.2, cast: 0.5 };
const still: ClipInput = {
  onGround: true, vy: 0, speed: 0, runSpeed: 9, jumpV: 12, facing: 0, dashing: false, sliding: false, casting: false, dead: false, victory: false,
  attackSeq: 0, attackAng: 0, attackCd: 1, castSeq: 0, blockSeq: 0, hurt: 0, ability: 'sign_quake',
};

describe('ClipHeroAnimator', () => {
  it.each(LOTE)('%s: percorre os estados com os clipes do GLB', async (id) => {
    const g = await clips(id);
    const an = new ClipHeroAnimator(new THREE.AnimationMixer(g.scene), g.animations, { ...LOOK, full: id === 'renato' });
    const go = (s: Partial<ClipInput>, secs = 1 / 30) => {
      for (let k = 0; k < Math.max(1, Math.round(secs * 30)); k++) an.update(1 / 30, { ...still, ...s });
      return an.clip;
    };
    expect(go({}, 0.5)).toBe('idle');
    expect(go({ speed: 9 }, 0.3)).toBe('run');
    expect(go({ speed: 9, onGround: false, vy: 11 })).toBe('jump_start');
    expect(go({ speed: 9, onGround: false, vy: 2 }, 0.5)).toBe('jump_air');
    expect(go({ speed: 9, onGround: true })).toBe('run');
    expect(go({ speed: 9, sliding: true })).toBe('slide_start');
    expect(go({ speed: 9, sliding: true }, 0.5)).toBe('slide');
    expect(go({ speed: 9 })).toBe('slide_end');
    expect(go({ speed: 9 }, 0.5)).toBe('run');
    // golpe correndo: tronco na camada de cima (o chute do Renato usa o corpo todo)
    go({ speed: 9, attackSeq: 1 });
    expect([an.clip, an.overlay]).toEqual(id === 'renato' ? ['attack_basic', ''] : ['run', 'attack_basic']);
    expect(go({ speed: 9, attackSeq: 1 }, 1)).toBe('run');
    expect(an.overlay).toBe('');
    expect(go({ attackSeq: 1, castSeq: 1 }, 0.1)).toBe('attack_special');
    expect(go({ attackSeq: 1, castSeq: 1 }, 2)).toBe('idle');
    expect(go({ attackSeq: 1, castSeq: 1, dead: true }, 3)).toBe('death');
    // morto, fica no último quadro: o quadril não volta
    const hips = g.scene.getObjectByName('Hips')!;
    const y = hips.position.y;
    go({ attackSeq: 1, castSeq: 1, dead: true }, 1);
    expect(hips.position.y).toBeCloseTo(y, 5);
  });

  it('os ossos se mexem de verdade no golpe por cima da corrida', async () => {
    const g = await clips('pombo');
    const an = new ClipHeroAnimator(new THREE.AnimationMixer(g.scene), g.animations, LOOK);
    const arm = g.scene.getObjectByName('RightArm')!, leg = g.scene.getObjectByName('LeftUpLeg')!;
    const swing = (seq: number) => {
      let a = 0, l = 0;
      let pa = arm.quaternion.clone(), pl = leg.quaternion.clone();
      for (let k = 0; k < 10; k++) {
        an.update(1 / 30, { ...still, speed: 9, attackSeq: seq });
        a += pa.angleTo(arm.quaternion); l += pl.angleTo(leg.quaternion);
        pa = arm.quaternion.clone(); pl = leg.quaternion.clone();
      }
      return { a, l };
    };
    swing(0);
    const r = swing(1);
    expect(r.a).toBeGreaterThan(1);
    expect(r.l).toBeGreaterThan(1);
  });
});
