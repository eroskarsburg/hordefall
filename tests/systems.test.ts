import { describe, expect, it } from 'vitest';
import { ALTARS, FREEZE, PRESTIGE } from '../src/content/balance';
import { CHARACTER_BY_ID } from '../src/content/characters';
import { ENEMIES, ENEMY_INDEX } from '../src/content/enemies';
import { ITEMS } from '../src/content/items';
import { addItem, availableItems, itemDamageMult } from '../src/game/items';
import { itemWeightsAt } from '../src/game/upgrades';
import { DEFAULT_PILOT, autopilot } from '../src/game/autopilot';
import { spawnEnemy, killEnemy } from '../src/game/combat';
import { chillEnemy, useFreeze } from '../src/game/freeze';
import { EMPTY_INPUT } from '../src/game/player';
import { TICK, World } from '../src/game/world';

/** Inimigo de teste com vida altíssima (as armas automáticas não o matam). */
function tough(w: World, i: number): number {
  w.enemies.hp[i] = w.enemies.maxHp[i] = 1e7;
  return i;
}

function world(hero = 'kael'): World {
  const w = new World({ seed: 5, character: CHARACTER_BY_ID[hero] });
  w.godMode = true;
  w.abilityCd = 0;
  return w;
}

describe('congelamento', () => {
  it('congela inimigos comuns em volta: param de andar e, depois, ficam imunes por um tempo', () => {
    const w = world();
    const p = w.player;
    const i = tough(w, spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 4, p.z));
    w.step(EMPTY_INPUT, TICK);
    expect(useFreeze(w)).toBe(true);
    expect(w.enemies.frozenT[i]).toBeGreaterThan(0);
    const x0 = w.enemies.x[i];
    for (let k = 0; k < 30; k++) w.step(EMPTY_INPUT, TICK);
    expect(w.enemies.x[i]).toBeCloseTo(x0, 3);
    expect(w.abilityCd).toBeGreaterThan(FREEZE.cooldown - 2);
    for (let k = 0; k < Math.ceil(FREEZE.duration * 60); k++) w.step(EMPTY_INPUT, TICK);
    expect(w.enemies.frozenT[i]).toBeLessThanOrEqual(0);
    expect(w.enemies.freezeImmT[i]).toBeGreaterThan(0);
    // imune: um novo congelamento não pega
    w.abilityCd = 0;
    useFreeze(w);
    expect(w.enemies.frozenT[i]).toBeLessThanOrEqual(0);
  });

  it('chefes não congelam: ficam lentos', () => {
    const w = world();
    const p = w.player;
    const b = tough(w, w.spawner.spawnVillain(w, ENEMY_INDEX.devourer, p.x + 5, p.z));
    w.step(EMPTY_INPUT, TICK);
    useFreeze(w);
    expect(w.enemies.frozenT[b]).toBe(0);
    expect(w.enemies.slowAmt[b]).toBeGreaterThanOrEqual(FREEZE.bossSlow);
  });

  it('congelado que morre estilhaça e fere os vizinhos', () => {
    const w = world();
    const p = w.player;
    const a = tough(w, spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 4, p.z));
    const b = tough(w, spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 5, p.z));
    w.step(EMPTY_INPUT, TICK);
    useFreeze(w);
    w.enemies.maxHp[a] = 400; // estilhaço = 25% disto
    const hp = w.enemies.hp[b];
    killEnemy(w, a, -1);
    w.step(EMPTY_INPUT, TICK);
    expect(w.shatters).toBe(1);
    expect(w.enemies.hp[b]).toBeLessThan(hp);
  });

  it('Resfriado acumula e, no máximo, congela', () => {
    const w = world();
    const p = w.player;
    const i = spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 20, p.z);
    for (let k = 0; k < FREEZE.chillMax; k++) chillEnemy(w, i);
    expect(w.enemies.frozenT[i]).toBeGreaterThan(0);
  });

  it('variações por herói: Brann ganha redução de dano, Ezra cura', () => {
    const b = world('brann');
    useFreeze(b);
    expect(b.guardT).toBeGreaterThan(0);
    const e = world('ezra');
    e.player.hp = 10;
    useFreeze(e);
    expect(e.player.hp).toBeGreaterThan(10);
  });
});

describe('piloto automático', () => {
  it('foge de quem entra no raio de segurança e se aproxima de alvo distante', () => {
    const w = world();
    const p = w.player;
    const near = spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 1.5, p.z);
    let o = autopilot(w, { ...DEFAULT_PILOT, safety: 6 });
    expect(o.mx).toBeLessThan(0);
    w.enemies.s.release(near);
    spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 30, p.z);
    o = autopilot(w, { ...DEFAULT_PILOT, safety: 2, approach: 5 });
    expect(o.mx).toBeGreaterThan(0);
  });

  it('prioridade alta escolhe a elite mesmo com comuns mais perto', () => {
    const w = world();
    const p = w.player;
    spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 12, p.z);
    spawnEnemy(w, ENEMY_INDEX.ghoul, p.x, p.z - 25, true);
    const o = autopilot(w, { approach: 4, safety: 2, target: 100 });
    expect(o.mz).toBeLessThan(-0.3);
  });
});

describe('prestígio', () => {
  it('cada nível multiplica vida (×1,18) e dano (×1,10) dos inimigos, composto', () => {
    const a = new World({ seed: 5, character: CHARACTER_BY_ID.kael, prestige: 0 });
    const b = new World({ seed: 5, character: CHARACTER_BY_ID.kael, prestige: 3 });
    a.adaptiveOff = b.adaptiveOff = true;
    const ca = a.scalingCtx();
    const cb = b.scalingCtx();
    expect(cb.hpMult / ca.hpMult).toBeCloseTo(Math.pow(PRESTIGE.hpMul, 3), 5);
    expect(cb.dmgMult / ca.dmgMult).toBeCloseTo(Math.pow(PRESTIGE.dmgMul, 3), 5);
  });

  it('o nível é limitado ao máximo', () => {
    const w = new World({ seed: 5, character: CHARACTER_BY_ID.kael, prestige: 99 });
    expect(w.prestige).toBe(PRESTIGE.max);
  });
});

describe('itens', () => {
  it('28 itens em 4 raridades; o pool começa sem raros e libera lendários com o tempo', () => {
    expect(ITEMS.length).toBe(28);
    expect(new Set(ITEMS.map((i) => i.rarity))).toEqual(new Set([0, 1, 2, 4]));
    const early = itemWeightsAt(0.5, false, false, 0);
    expect(early[2] + early[3]).toBe(0);
    const late = itemWeightsAt(6, false, false, 0);
    expect(late[3]).toBeGreaterThan(0);
    const lucky = itemWeightsAt(6, false, false, 1);
    expect(lucky[0]).toBeLessThan(late[0]);
    expect(itemWeightsAt(1, false, true, 0)[0]).toBe(0); // premium: nada comum
  });

  it('Brasa Fria: congelado recebe mais dano; Pacto de Sangue cobra vida ao congelar', () => {
    const w = world();
    const p = w.player;
    const i = tough(w, spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 4, p.z));
    const def = ENEMIES[w.enemies.type[i]];
    const before = itemDamageMult(w, i, def);
    addItem(w, 'cold_ember');
    w.enemies.frozenT[i] = 2;
    expect(itemDamageMult(w, i, def)).toBeGreaterThan(before * 1.2);
    addItem(w, 'blood_pact');
    w.godMode = false;
    p.hp = 100;
    useFreeze(w);
    expect(p.hp).toBeLessThan(100);
  });

  it('Coroa do Eclipse: o piloto nunca chega a menos de 6 m', () => {
    const w = world();
    const p = w.player;
    spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 5, p.z);
    addItem(w, 'eclipse_crown');
    const o = autopilot(w, { approach: 3, safety: 1.5, target: 40 });
    expect(o.mx).toBeLessThan(0); // foge, mesmo com raio de segurança mínimo
  });

  it('itens bloqueados não aparecem no pool', () => {
    const w = world();
    w.lockedItems = new Set(['sharp_bone']);
    expect(availableItems(w).some((d) => d.id === 'sharp_bone')).toBe(false);
  });
});

describe('altares de risco', () => {
  function onShrine(w: World, kind: string): void {
    const s = w.terrain.shrines.find((x) => x.kind === kind && !x.used)!;
    w.player.x = w.player.px = s.x;
    w.player.z = w.player.pz = s.z;
  }
  const run = (w: World, sec: number) => {
    for (let k = 0; k < sec * 60; k++) {
      if (w.state !== 'playing') break;
      const s = w.terrain.shrines[w.activeShrine];
      if (s) { w.player.x = s.x; w.player.z = s.z; }
      w.step(EMPTY_INPUT, TICK);
    }
  };

  it('cada mapa tem 3 altares de cada tipo', () => {
    const w = world();
    for (const k of ['frost', 'greed', 'sacrifice']) expect(w.terrain.shrines.filter((s) => s.kind === k).length).toBeGreaterThanOrEqual(3);
  });

  it('Geada: só carrega com inimigos congelados por perto; cobra recarga e oferece gelo', () => {
    const w = world();
    onShrine(w, 'frost');
    run(w, ALTARS.frost.sec + 1);
    expect(w.shrinesUsed.frost).toBe(0);
    expect(w.shrineBlocked).toContain('congelados');
    const p = w.player;
    for (let k = 0; k < 6; k++) tough(w, spawnEnemy(w, ENEMY_INDEX.ghoul, p.x + 2 + k * 0.5, p.z + 1));
    w.step(EMPTY_INPUT, TICK);
    useFreeze(w);
    run(w, ALTARS.frost.sec + 0.5);
    expect(w.shrinesUsed.frost).toBe(1);
    expect(w.freezeCdPenalty).toBeGreaterThan(0);
    expect(w.state).toBe('shrine');
    expect(w.options.every((o) => o.type === 'item')).toBe(true);
  });

  it('Cobiça: ouro e baú grátis, mas a horda fica mais forte por 60 s', () => {
    const w = world();
    onShrine(w, 'greed');
    const g0 = w.player.gold;
    run(w, ALTARS.greed.sec + 0.5);
    expect(w.player.gold).toBeGreaterThan(g0);
    expect(w.nextChestFree).toBe(true);
    expect(w.chestCost('iron')).toBe(0);
    expect(w.greedT).toBeGreaterThan(50);
  });

  it('Sacrifício: perde vida máxima, ganha item raro e essência', () => {
    const w = world();
    const max0 = w.player.stats.get('maxHp');
    const items0 = w.itemCounts.reduce((a, b) => a + b, 0);
    onShrine(w, 'sacrifice');
    run(w, ALTARS.sacrifice.sec + 0.5);
    expect(w.player.stats.get('maxHp')).toBeLessThan(max0);
    expect(w.itemCounts.reduce((a, b) => a + b, 0)).toBeGreaterThan(items0);
    expect(w.sacrificeEssence).toBeGreaterThan(1);
  });
});
