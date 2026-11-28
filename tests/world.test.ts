import { describe, expect, it } from 'vitest';
import { SpatialHash } from '../src/core/spatial';
import { enemyScaling, xpForLevel, BOSS_TIME, EVENTS, WAVES, segmentAt, segmentAvgHp } from '../src/content/waves';
import { ENEMIES } from '../src/content/enemies';
import { ITEM_INDEX } from '../src/content/items';
import { addItem } from '../src/game/items';
import { CHARACTER_BY_ID, CHARACTERS } from '../src/content/characters';
import { World, TICK } from '../src/game/world';
import { EMPTY_INPUT, type InputFrame } from '../src/game/player';
import { migrate, defaultSave } from '../src/save/save';

describe('hash espacial', () => {
  it('encontra todos os pontos dentro do raio', () => {
    const n = 500;
    const xs = new Float32Array(n);
    const zs = new Float32Array(n);
    const alive = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      xs[i] = Math.sin(i * 12.9898) * 90;
      zs[i] = Math.cos(i * 78.233) * 90;
    }
    alive[7] = 0;
    const h = new SpatialHash(4, -100, -100, 200, 200, n);
    h.build(n, xs, zs, alive);
    const out = new Int32Array(n);
    const q = h.query(10, -5, 20, out);
    const found = new Set(Array.from(out.slice(0, q)));
    for (let i = 0; i < n; i++) {
      if (Math.hypot(xs[i] - 10, zs[i] + 5) <= 20 && alive[i]) expect(found.has(i)).toBe(true);
    }
    expect(found.has(7)).toBe(false);
  });
});

describe('escalonamento', () => {
  it('vida derivada da linha de poder: cresce com o tempo e no modo infinito', () => {
    const ctx = (t: number, endlessSec = 0) => ({ t, playerLevel: 1, endlessSec, waves: WAVES, hpMult: 1, dmgMult: 1 });
    const a = enemyScaling(ctx(0));
    const b = enemyScaling(ctx(600));
    const c = enemyScaling(ctx(BOSS_TIME + 300, 300));
    const d = enemyScaling(ctx(BOSS_TIME + 300));
    expect(a.hp).toBeCloseTo(1);
    expect(b.hp).toBeGreaterThan(3);
    expect(c.hp).toBeGreaterThan(d.hp * 1.5);
    expect(b.dmg).toBeGreaterThan(a.dmg);
  });

  it('sem degraus: a vida que entra por segundo sobe suavemente minuto a minuto', () => {
    let prev = 0;
    // a partir do minuto 3: antes disso a linha de poder cresce rápido de propósito (montagem da build)
    for (let m = 3; m <= 15; m++) {
      const s = segmentAt(m + 0.5, WAVES);
      const inflow = s.rate * segmentAvgHp(s) * enemyScaling({ t: (m + 0.5) * 60, playerLevel: 1, endlessSec: 0, waves: WAVES, hpMult: 1, dmgMult: 1 }).hp;
      if (prev) expect(inflow / prev).toBeLessThan(1.9);
      prev = inflow;
    }
  });

  it('curva de XP é crescente', () => {
    for (let l = 1; l < 60; l++) expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l));
  });
});

describe('save', () => {
  it('migra dados parciais', () => {
    const s = migrate({ essence: 50, options: { shake: 0 } });
    expect(s.essence).toBe(50);
    expect(s.options.shake).toBe(0);
    expect(s.options.sensitivity).toBe(1);
    expect(s.unlocked).toContain('kael');
  });

  it('dados inválidos viram save padrão', () => {
    expect(migrate('lixo')).toEqual(defaultSave());
  });
});

/** Bot simples: anda em círculos, dá dash e pula, escolhe a primeira opção. */
function simulate(world: World, seconds: number, moveScale = 1): void {
  const ticks = Math.round(seconds / TICK);
  for (let k = 0; k < ticks; k++) {
    const t = k * TICK;
    const input: InputFrame = {
      ...EMPTY_INPUT,
      mx: Math.sin(t * 0.4) * moveScale,
      mz: Math.cos(t * 0.4) * moveScale,
      jump: k % 90 === 0,
      dash: k % 150 === 0,
      interact: k % 30 === 0,
      aimX: Math.sin(t * 0.4),
      aimZ: Math.cos(t * 0.4),
    };
    if (world.state === 'levelup' || world.state === 'shrine') world.choose(0);
    if (world.state === 'victory') world.continueEndless();
    if (world.state === 'dead') return;
    world.step(input, TICK);
  }
}

describe('simulação da run', () => {
  it('roda alguns minutos sem quebrar, mata inimigos e sobe de nível', () => {
    const w = new World({ seed: 99, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    simulate(w, 240);
    expect(w.time).toBeGreaterThan(239);
    expect(w.player.kills).toBeGreaterThan(50);
    expect(w.player.level).toBeGreaterThan(5);
    expect(w.player.weapons.length).toBeGreaterThan(1);
    for (let i = 0; i < w.enemies.s.count; i++) {
      if (!w.enemies.s.alive[i]) continue;
      expect(Number.isFinite(w.enemies.x[i])).toBe(true);
      expect(Number.isFinite(w.enemies.hp[i])).toBe(true);
    }
    expect(Number.isFinite(w.player.x) && Number.isFinite(w.player.y)).toBe(true);
  });

  it('é determinística com a mesma seed', () => {
    const a = new World({ seed: 7, character: CHARACTER_BY_ID.kael });
    const b = new World({ seed: 7, character: CHARACTER_BY_ID.kael });
    a.godMode = b.godMode = true;
    simulate(a, 60);
    simulate(b, 60);
    expect(a.player.kills).toBe(b.player.kills);
    expect(a.player.x).toBe(b.player.x);
  });

  it('todas as armas e personagens funcionam', () => {
    for (const c of CHARACTERS) {
      const w = new World({ seed: 3, character: c });
      w.godMode = true;
      for (const id of ['orbit_blades', 'sun_halo', 'chain_spark', 'acid_pool', 'ricochet_disc', 'ember_breath', 'blast_seed', 'shard_rain', 'prism_beam', 'arcane_bolt']) {
        if (!w.player.weapons.some((x) => x.def.id === id) && w.player.weapons.length < 6) w.applyOption({ type: 'newWeapon', id, rarity: 0 });
      }
      simulate(w, 60, 0.15);
      expect(w.player.kills).toBeGreaterThan(20);
      expect(Object.keys(w.damageBy).length, `${c.id}: ${JSON.stringify(w.damageBy)} ${w.player.weapons.map((x) => x.def.id)}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('chefe final aparece e pode ser derrotado', () => {
    const w = new World({ seed: 11, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    w.time = BOSS_TIME - 1;
    w.spawner.eventIdx = EVENTS.findIndex((e) => e.type === 'boss');
    simulate(w, 2);
    expect(w.bosses.some((b) => b.kind === 'boss')).toBe(true);
    const b = w.bosses[0].idx;
    w.enemies.hp[b] = 1;
    // Parado (o bot de `simulate` pula+dá dash e, no mapa grande, sai voando com o embalo).
    for (let k = 0; k < 6000 && !w.won; k++) {
      if (w.state === 'levelup' || w.state === 'shrine') w.choose(0);
      w.step(EMPTY_INPUT, TICK);
    }
    expect(w.won).toBe(true);
    expect(w.state).toBe('victory');
    expect(w.hasNextStage).toBe(true);
  });

  it('vencer o Ato I leva ao Ato II com mapa e inimigos novos, mantendo a build', () => {
    const w = new World({ seed: 12, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    w.applyOption({ type: 'weaponUp', id: 'arcane_bolt', rarity: 0 });
    const oldTerrain = w.terrain;
    w.state = 'victory';
    w.advanceStage();
    expect(w.stage).toBe(2);
    expect(w.state).toBe('playing');
    expect(w.terrain).not.toBe(oldTerrain);
    expect(w.terrain.stage).toBe(2);
    expect(w.player.weapons[0].level).toBe(2);
    simulate(w, 30, 0.3);
    const ids = new Set<string>();
    for (let i = 0; i < w.enemies.s.count; i++) if (w.enemies.s.alive[i]) ids.add(ENEMIES[w.enemies.type[i]].id);
    expect([...ids].some((id) => ENEMIES.find((e) => e.id === id)!.category === 'infernal')).toBe(true);
  });

  it('continuar no modo infinito liga o escalonamento infinito', () => {
    const w = new World({ seed: 13, character: CHARACTER_BY_ID.kael });
    w.time = BOSS_TIME + 10;
    w.state = 'victory';
    w.continueEndless();
    expect(w.endless).toBe(true);
    expect(w.state).toBe('playing');
  });

  it('itens: baú dá item e o item muda o jogo (Coroa do Eclipse dobra o XP)', () => {
    const w = new World({ seed: 14, character: CHARACTER_BY_ID.kael });
    const xp0 = w.player.stats.get('xpGain');
    addItem(w, 'eclipse_crown');
    expect(w.player.stats.get('xpGain')).toBeGreaterThan(xp0 * 1.9);
    addItem(w, 'eclipse_crown');
    expect(w.itemCounts[ITEM_INDEX.eclipse_crown]).toBe(1);
    w.player.gold = 9999;
    w.addChest(20, 20, false, 'gold');
    const before = w.itemCounts.reduce((a, b) => a + b, 0);
    w.openChest(w.terrain.chests.length - 1);
    expect(w.itemCounts.reduce((a, b) => a + b, 0)).toBeGreaterThan(before);
  });

  it('Mãos da Cova: ficar parado faz a terra atacar', () => {
    const w = new World({ seed: 15, character: CHARACTER_BY_ID.brann });
    w.godMode = true;
    w.time = 150;
    let hands = 0;
    for (let k = 0; k < 10 * 60; k++) {
      w.step(EMPTY_INPUT, TICK);
      if (w.state !== 'playing') w.choose(0);
      for (let i = 0; i < w.areas.s.count; i++) if (w.areas.s.alive[i] && w.areas.src[i] === 2) hands++;
    }
    expect(w.stillT).toBeGreaterThan(3);
    expect(hands).toBeGreaterThan(0);
  });

  it('mercador vende itens por ouro', () => {
    const w = new World({ seed: 16, character: CHARACTER_BY_ID.kael });
    const idx = w.terrain.sites.findIndex((s) => s.kind === 'merchant');
    expect(idx).toBeGreaterThanOrEqual(0);
    w.player.gold = 5000;
    w.openMerchant(idx);
    expect(w.state).toBe('merchant');
    expect(w.options.length).toBe(3);
    w.choose(0);
    expect(w.options[0].sold).toBe(true);
    expect(w.player.gold).toBeLessThan(5000);
    w.skip();
    expect(w.state).toBe('playing');
  });

  it('evolui arma ao abrir baú com requisitos', () => {
    const w = new World({ seed: 5, character: CHARACTER_BY_ID.kael });
    const inst = w.player.weapons[0];
    for (let k = 0; k < 4; k++) w.applyOption({ type: 'weaponUp', id: 'arcane_bolt', rarity: 0 });
    expect(inst.level).toBe(5);
    w.applyOption({ type: 'newPassive', id: 'amount', rarity: 0 });
    w.addChest(0, 0, true);
    w.openChest(w.terrain.chests.length - 1);
    expect(inst.def.id).toBe('arcane_storm');
    expect(w.evolutions).toBe(1);
  });

  it('mapa tem ~3x a área, baús variados, covis e locais', () => {
    const w = new World({ seed: 21, character: CHARACTER_BY_ID.kael });
    const t = w.terrain;
    expect(t.obstacles.length).toBeGreaterThan(500);
    expect(t.lairs.length).toBe(3);
    expect(new Set(t.chests.map((c) => c.kind)).size).toBeGreaterThanOrEqual(4);
    expect(t.sites.some((s) => s.kind === 'campfire')).toBe(true);
    expect(t.sites.some((s) => s.kind === 'altar')).toBe(true);
  });

  it('covil desperta o vilão e derrotá-lo dá um relicário', () => {
    const w = new World({ seed: 8, character: CHARACTER_BY_ID.kael });
    w.godMode = true;
    const l = w.terrain.lairs[0];
    w.player.x = l.x + 20;
    w.player.z = l.z;
    simulate(w, 0.2, 0);
    expect(l.state).toBe(1);
    const b = w.bosses.find((x) => x.kind === 'villain')!;
    expect(b).toBeTruthy();
    const chests = w.terrain.chests.length;
    w.enemies.hp[b.idx] = 1;
    for (let k = 0; k < 100 && l.state !== 2; k++) simulate(w, 0.1, 0);
    expect(l.state).toBe(2);
    expect(w.villainsKilled).toBe(1);
    expect(w.terrain.chests.slice(chests).some((c) => c.kind === 'gold')).toBe(true);
  });

  it('mímico acorda ao abrir o baú', () => {
    const w = new World({ seed: 4, character: CHARACTER_BY_ID.kael });
    w.addChest(30, 30, false, 'mimic');
    const before = w.enemies.s.aliveCount;
    w.player.gold = 999;
    w.openChest(w.terrain.chests.length - 1);
    expect(w.enemies.s.aliveCount).toBe(before + 1);
  });

  it('todas as habilidades ativas funcionam', () => {
    for (const c of CHARACTERS) {
      const w = new World({ seed: 2, character: c });
      w.godMode = true;
      simulate(w, 20, 0.2);
      w.abilityCd = 0;
      simulate(w, 0.05, 0.2);
      const input = { ...EMPTY_INPUT, ability: true };
      w.step(input, TICK);
      expect(w.abilityCd, c.id).toBeGreaterThan(5);
    }
  });

  it('todo inimigo tem categoria e lore', () => {
    for (const e of ENEMIES) {
      expect(e.category).toBeTruthy();
      expect(e.lore.length).toBeGreaterThan(10);
    }
  });

  it('jogador morre sem god mode', () => {
    const w = new World({ seed: 1, character: CHARACTER_BY_ID.mira });
    w.player.hp = 1;
    w.time = 400;
    simulate(w, 120);
    expect(w.state).toBe('dead');
  });
});
