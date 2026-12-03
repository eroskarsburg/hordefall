import { describe, expect, it } from 'vitest';
import { FREEZE, PRESTIGE } from '../src/content/balance';
import { CHARACTER_BY_ID } from '../src/content/characters';
import { ENEMY_INDEX } from '../src/content/enemies';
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
